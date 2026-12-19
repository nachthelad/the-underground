import { SCENE_KEYS } from '../config/constants';
import { isDesktopApp } from '../systems/desktopBridge';
import { mountPwaUpdateBanner } from './updateBanner';
import {
  PwaUpdateController,
  pwaUpdateManager,
  UPDATE_CHECK_COOLDOWN_MS,
} from './updateState';

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (
    isDesktopApp() ||
    window.location.protocol === 'app:' ||
    window.location.protocol === 'file:'
  ) {
    return;
  }

  mountPwaUpdateBanner();

  let registrationRef: ServiceWorkerRegistration | null = null;
  let lastUpdateCheckAt = 0;

  const isInActiveGameplay = (): boolean => {
    const scene = document.documentElement.dataset.scene;
    return scene === SCENE_KEYS.GAME || scene === SCENE_KEYS.CONVOY;
  };

  const controller = new PwaUpdateController({
    hadInitialController: Boolean(navigator.serviceWorker.controller),
    isInActiveGameplay,
    scheduleTimeout: (fn, ms) => window.setTimeout(fn, ms),
    reload: () => window.location.reload(),
    onStatusChange: (status) => {
      pwaUpdateManager.setStatus(status);
    },
  });

  const checkForUpdates = (): void => {
    if (!registrationRef) return;
    const now = Date.now();
    if (now - lastUpdateCheckAt < UPDATE_CHECK_COOLDOWN_MS) return;
    lastUpdateCheckAt = now;
    void registrationRef.update().catch(() => {});
  };

  const watchInstallingWorker = (worker: ServiceWorker | null): void => {
    if (!worker) return;
    controller.onUpdateFound();
    worker.addEventListener('statechange', () => {
      if (worker.state === 'redundant') {
        controller.onInstallFailed();
      }
    });
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    controller.onControllerChange();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      controller.onVisible();
      if (!isInActiveGameplay()) {
        checkForUpdates();
      }
    }
  });

  const sceneObserver = new MutationObserver(() => {
    controller.onSceneChanged();
    if (document.documentElement.dataset.scene === SCENE_KEYS.TITLE) {
      checkForUpdates();
    }
  });
  sceneObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-scene'],
  });

  const register = (): void => {
    try {
      const swUrl = new URL('./sw.js', window.location.href).href;
      const scopeUrl = new URL('./', window.location.href).href;
      void navigator.serviceWorker
        .register(swUrl, { scope: scopeUrl })
        .then((registration) => {
          registrationRef = registration;
          lastUpdateCheckAt = Date.now();

          if (registration.installing) {
            watchInstallingWorker(registration.installing);
          }

          registration.addEventListener('updatefound', () => {
            watchInstallingWorker(registration.installing);
          });

          void registration.update().catch(() => {});
        })
        .catch(() => {});
    } catch {}
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
