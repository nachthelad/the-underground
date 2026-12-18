import { SCENE_KEYS } from '../config/constants';
import {
  getUpdateBannerMessage,
  pwaUpdateManager,
  type PwaUpdateStatus,
} from './updateState';

const BANNER_ID = 'pwa-update-banner';
const STYLE_ID = 'pwa-update-banner-style';

/**
 * Lightweight Neo Geo–styled DOM banner shown on non-Title menu scenes
 * (Settings, Controls, Character Select, Victory) while a PWA update is
 * downloading or about to auto-reload. TitleScene renders the same notice
 * natively in-canvas with PixelFont, so this overlay stays hidden there
 * and during active gameplay.
 */
export function mountPwaUpdateBanner(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(BANNER_ID)) return;

  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${BANNER_ID} {
        position: fixed;
        left: 50%;
        bottom: max(12px, env(safe-area-inset-bottom, 0px));
        transform: translateX(-50%);
        z-index: 9999;
        display: none;
        align-items: center;
        gap: 8px;
        padding: 7px 14px;
        background: rgba(15, 23, 42, 0.96);
        border: 2px solid #38bdf8;
        box-shadow: 0 0 0 2px #08121f, 0 6px 18px rgba(0, 0, 0, 0.65);
        color: #f8fafc;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        pointer-events: none;
        user-select: none;
        white-space: nowrap;
      }
      #${BANNER_ID}.is-visible {
        display: flex;
      }
      #${BANNER_ID}.is-updating {
        border-color: #facc15;
        color: #fef08a;
      }
      #${BANNER_ID} .pwa-update-dot {
        width: 8px;
        height: 8px;
        background: #38bdf8;
        flex-shrink: 0;
      }
      #${BANNER_ID}.is-updating .pwa-update-dot {
        background: #facc15;
      }
    `;
    document.head.appendChild(style);
  }

  const el = document.createElement('div');
  el.id = BANNER_ID;
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');

  const dot = document.createElement('span');
  dot.className = 'pwa-update-dot';
  const text = document.createElement('span');
  el.append(dot, text);
  document.body.appendChild(el);

  const render = (status: PwaUpdateStatus): void => {
    const scene = document.documentElement.dataset.scene;
    const msg = getUpdateBannerMessage(status);
    const shouldShow =
      Boolean(msg) &&
      scene !== SCENE_KEYS.TITLE &&
      scene !== SCENE_KEYS.GAME &&
      scene !== SCENE_KEYS.CONVOY;

    if (!shouldShow || !msg) {
      el.classList.remove('is-visible', 'is-updating');
      return;
    }

    text.textContent = msg;
    el.classList.toggle('is-updating', status === 'updating');
    el.classList.add('is-visible');
  };

  pwaUpdateManager.subscribe(render);

  const observer = new MutationObserver(() => {
    render(pwaUpdateManager.getStatus());
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-scene'],
  });

  render(pwaUpdateManager.getStatus());
}
