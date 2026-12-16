import { SCENE_KEYS } from '../config/constants';

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  let hadController = Boolean(navigator.serviceWorker.controller);
  let reloadTriggered = false;
  let pendingReload = false;

  const performReload = (): void => {
    if (reloadTriggered) return;
    reloadTriggered = true;
    window.location.reload();
  };

  const isInActiveGameplay = (): boolean => {
    const scene = document.documentElement.dataset.scene;
    return scene === SCENE_KEYS.GAME || scene === SCENE_KEYS.CONVOY;
  };

  const flushPendingReload = (): void => {
    if (!pendingReload || reloadTriggered) return;
    if (!isInActiveGameplay()) {
      performReload();
    }
  };

  const scheduleUpdateReload = (): void => {
    if (reloadTriggered) return;
    if (!isInActiveGameplay()) {
      performReload();
      return;
    }
    pendingReload = true;
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    scheduleUpdateReload();
  });

  document.addEventListener('visibilitychange', () => {
    if (pendingReload && !document.hidden) {
      performReload();
    }
  });

  const sceneObserver = new MutationObserver(() => {
    flushPendingReload();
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
