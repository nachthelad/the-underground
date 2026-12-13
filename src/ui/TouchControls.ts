import type Phaser from 'phaser';
import { HUD_EVENTS } from '../config/constants';
import { inputManager } from '../systems/InputManager';
import { soundManager } from '../systems/SoundManager';

const STYLE_ELEMENT_ID = 'underground-touch-styles';
const CONTROLS_ROOT_ID = 'touch-controls';
const ORIENTATION_ROOT_ID = 'orientation-overlay';

const TOUCH_STYLES = `
#${CONTROLS_ROOT_ID} {
  position: fixed;
  inset: 0;
  z-index: 20;
  pointer-events: none;
  display: none;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  font-family: 'Courier New', Courier, monospace;
}

#${CONTROLS_ROOT_ID}.tc-visible {
  display: block;
}

#${CONTROLS_ROOT_ID}.tc-modal-open .tc-gameplay-pads {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}

#${CONTROLS_ROOT_ID}.tc-modal-open .tc-dpad,
#${CONTROLS_ROOT_ID}.tc-modal-open .tc-action-btn {
  pointer-events: none;
}

.tc-top-bar {
  position: absolute;
  top: max(8px, env(safe-area-inset-top));
  left: max(10px, env(safe-area-inset-left));
  right: max(10px, env(safe-area-inset-right));
  display: flex;
  justify-content: space-between;
  align-items: center;
  pointer-events: none;
}

.tc-util-btn {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 32px;
  padding: 0;
  border-radius: 6px;
  border: 2px solid rgba(148, 163, 184, 0.7);
  background: rgba(9, 11, 16, 0.85);
  color: #e2e8f0;
  font-family: inherit;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  opacity: 0.55;
  box-shadow: 0 2px 0 rgba(0, 0, 0, 0.75), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  transition: opacity 70ms ease, transform 70ms ease, border-color 70ms ease, color 70ms ease;
  touch-action: none;
  cursor: pointer;
}

.tc-util-btn svg {
  width: 16px;
  height: 16px;
  display: block;
  flex-shrink: 0;
}

.tc-util-btn.is-pressed {
  opacity: 0.9;
  transform: scale(0.94);
  border-color: #facc15;
  color: #facc15;
}

.tc-util-btn.is-muted {
  border-color: rgba(248, 113, 113, 0.85);
  color: #fca5a5;
}

.tc-gameplay-pads {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transition: opacity 100ms ease;
}

/* Left D-Pad */
.tc-dpad {
  position: absolute;
  left: max(12px, env(safe-area-inset-left));
  bottom: max(14px, env(safe-area-inset-bottom));
  width: clamp(122px, 34vmin, 154px);
  height: clamp(122px, 34vmin, 154px);
  pointer-events: auto;
  touch-action: none;
  opacity: 0.55;
  transition: opacity 70ms ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tc-dpad.is-active {
  opacity: 0.9;
}

.tc-dpad-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(15, 23, 42, 0.86) 0%, rgba(9, 11, 16, 0.72) 72%, rgba(9, 11, 16, 0.4) 100%);
  border: 2px solid rgba(100, 116, 139, 0.65);
  box-shadow: inset 0 0 12px rgba(0, 0, 0, 0.75), 0 3px 10px rgba(0, 0, 0, 0.55);
}

.tc-dpad.is-active .tc-dpad-ring {
  border-color: rgba(250, 204, 21, 0.85);
}

.tc-dpad-cross {
  position: relative;
  width: 82%;
  height: 82%;
  pointer-events: none;
}

.tc-dpad-arm {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(30, 41, 59, 0.92);
  border: 2px solid rgba(148, 163, 184, 0.55);
  color: #cbd5e1;
  transition: background-color 60ms ease, border-color 60ms ease, color 60ms ease, box-shadow 60ms ease;
}

.tc-dpad-arm svg {
  width: 44%;
  height: 44%;
  display: block;
}

.tc-dpad-arm[data-dir="up"] {
  top: 0;
  left: 32%;
  width: 36%;
  height: 38%;
  border-radius: 6px 6px 2px 2px;
  border-bottom: none;
}

.tc-dpad-arm[data-dir="down"] {
  bottom: 0;
  left: 32%;
  width: 36%;
  height: 38%;
  border-radius: 2px 2px 6px 6px;
  border-top: none;
}

.tc-dpad-arm[data-dir="left"] {
  left: 0;
  top: 32%;
  width: 38%;
  height: 36%;
  border-radius: 6px 2px 2px 6px;
  border-right: none;
}

.tc-dpad-arm[data-dir="right"] {
  right: 0;
  top: 32%;
  width: 38%;
  height: 36%;
  border-radius: 2px 6px 6px 2px;
  border-left: none;
}

.tc-dpad-arm.is-lit {
  background: rgba(249, 115, 22, 0.85);
  border-color: #facc15;
  color: #fef08a;
  box-shadow: 0 0 10px rgba(250, 204, 21, 0.55);
}

.tc-dpad-hub {
  position: absolute;
  left: 33%;
  top: 33%;
  width: 34%;
  height: 34%;
  background: rgba(15, 23, 42, 0.96);
  border: 2px solid rgba(71, 85, 105, 0.75);
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tc-dpad-nub {
  width: 42%;
  height: 42%;
  border-radius: 50%;
  background: #64748b;
  transition: transform 50ms ease, background-color 60ms ease;
}

.tc-dpad.is-active .tc-dpad-nub {
  background: #facc15;
}

/* Right Action Buttons */
.tc-actions {
  position: absolute;
  right: max(12px, env(safe-area-inset-right));
  bottom: max(14px, env(safe-area-inset-bottom));
  display: flex;
  align-items: flex-end;
  gap: clamp(10px, 2.8vw, 18px);
  pointer-events: none;
}

.tc-action-btn {
  pointer-events: auto;
  touch-action: none;
  border-radius: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font-family: inherit;
  font-weight: 900;
  letter-spacing: 0.08em;
  opacity: 0.55;
  box-shadow: 0 4px 0 rgba(0, 0, 0, 0.8), inset 0 2px 0 rgba(255, 255, 255, 0.22);
  transition: opacity 60ms ease, transform 60ms ease, box-shadow 60ms ease;
  cursor: pointer;
}

.tc-action-btn.is-pressed {
  opacity: 0.9;
  transform: scale(0.92);
}

.tc-btn-bomb {
  width: clamp(58px, 16.5vmin, 74px);
  height: clamp(58px, 16.5vmin, 74px);
  margin-bottom: 12px;
  background: radial-gradient(circle at 35% 30%, #365314, #14280a 78%);
  border: 3px solid #a3e635;
  color: #ecfccb;
  font-size: clamp(10px, 2.8vmin, 12px);
}

.tc-btn-bomb.is-pressed {
  background: radial-gradient(circle at 35% 30%, #65a30d, #1a2e05 82%);
  box-shadow: 0 0 16px rgba(163, 230, 53, 0.7), inset 0 2px 0 rgba(255, 255, 255, 0.35);
}

.tc-btn-fire {
  width: clamp(72px, 20.5vmin, 92px);
  height: clamp(72px, 20.5vmin, 92px);
  background: radial-gradient(circle at 35% 30%, #c2410c, #431407 78%);
  border: 3px solid #facc15;
  color: #fef08a;
  font-size: clamp(12px, 3.2vmin, 15px);
}

.tc-btn-fire.is-pressed {
  background: radial-gradient(circle at 35% 30%, #f97316, #7c2d12 82%);
  box-shadow: 0 0 18px rgba(250, 204, 21, 0.75), inset 0 2px 0 rgba(255, 255, 255, 0.4);
}

.tc-action-sub {
  font-size: 9px;
  opacity: 0.85;
  letter-spacing: 0.06em;
}

/* Portrait Orientation Lock Overlay */
#${ORIENTATION_ROOT_ID} {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(9, 11, 16, 0.96);
  color: #f8fafc;
  font-family: 'Courier New', Courier, monospace;
  text-align: center;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

#${ORIENTATION_ROOT_ID}.is-visible {
  display: flex;
}

.tc-orient-card {
  width: min(320px, 90vw);
  padding: 24px 20px;
  background: #0f172a;
  border: 2px solid #f97316;
  box-shadow: 0 0 28px rgba(249, 115, 22, 0.25);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.tc-orient-stripe {
  width: 100%;
  height: 6px;
  background: repeating-linear-gradient(
    -45deg,
    #facc15,
    #facc15 8px,
    #18181b 8px,
    #18181b 16px
  );
}

.tc-orient-icon {
  width: 64px;
  height: 64px;
  color: #facc15;
  animation: tc-rotate-phone 2s ease-in-out infinite;
}

@keyframes tc-rotate-phone {
  0%, 15% { transform: rotate(0deg); }
  50%, 75% { transform: rotate(-90deg); }
  100% { transform: rotate(0deg); }
}

.tc-orient-title {
  font-size: 16px;
  font-weight: 900;
  letter-spacing: 0.08em;
  color: #facc15;
  line-height: 1.35;
}

.tc-orient-sub {
  font-size: 11px;
  color: #94a3b8;
  letter-spacing: 0.1em;
}
`;

export function isTouchDeviceOrForced(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const forced = params.get('touch');
  if (forced === '1') return true;
  if (forced === '0') return false;

  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarse || 'ontouchstart' in window;
}

export class TouchControls {
  private game: Phaser.Game | null = null;
  private mounted = false;
  private touchEnabled = false;
  private gameplayVisible = false;
  private modalOverlayOpen = false;
  private portraitLocked = false;

  private rootEl: HTMLDivElement | null = null;
  private orientationEl: HTMLDivElement | null = null;
  private dpadEl: HTMLDivElement | null = null;
  private dpadNubEl: HTMLDivElement | null = null;
  private dpadArms: Partial<Record<'up' | 'down' | 'left' | 'right', HTMLElement>> =
    {};
  private fireBtn: HTMLButtonElement | null = null;
  private bombBtn: HTMLButtonElement | null = null;
  private pauseBtn: HTMLButtonElement | null = null;
  private muteBtn: HTMLButtonElement | null = null;
  private muteIconEl: HTMLSpanElement | null = null;

  private dpadPointerId: number | null = null;
  private readonly firePointers = new Set<number>();
  private readonly bombPointers = new Set<number>();
  private resizeRefreshTimer: number | null = null;

  public mount(game: Phaser.Game): void {
    this.game = game;
    if (this.mounted || typeof document === 'undefined') {
      this.syncMuteState(soundManager.isMuted());
      return;
    }
    this.mounted = true;
    this.touchEnabled = isTouchDeviceOrForced();

    this.injectStyles();
    this.buildDom();
    this.bindGlobalGuards();
    this.bindControlEvents();
    this.bindGameEvents(game);

    this.syncMuteState(soundManager.isMuted());
    this.updateOrientationState();
    this.updateOverlayVisibility();
  }

  public isTouchEnabled(): boolean {
    return this.touchEnabled;
  }

  public isPortraitLocked(): boolean {
    return this.portraitLocked;
  }

  public setGameplayVisible(visible: boolean): void {
    this.gameplayVisible = visible;
    if (!visible) {
      this.modalOverlayOpen = false;
      this.releaseAllPointers();
    }
    this.updateOverlayVisibility();
  }

  public setModalOverlayOpen(open: boolean): void {
    this.modalOverlayOpen = open;
    if (open) {
      this.releaseAllPointers();
    }
    this.updateOverlayVisibility();
  }

  public syncMuteState(muted: boolean): void {
    if (!this.muteBtn || !this.muteIconEl) return;
    this.muteBtn.classList.toggle('is-muted', muted);
    this.muteBtn.setAttribute('aria-pressed', String(muted));
    this.muteBtn.setAttribute('aria-label', muted ? 'Activar audio' : 'Silenciar audio');
    this.muteIconEl.innerHTML = muted
      ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>`
      : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>`;
  }

  private injectStyles(): void {
    if (document.getElementById(STYLE_ELEMENT_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = TOUCH_STYLES;
    document.head.appendChild(style);
  }

  private buildDom(): void {
    const existingRoot = document.getElementById(CONTROLS_ROOT_ID);
    existingRoot?.remove();
    const existingOrient = document.getElementById(ORIENTATION_ROOT_ID);
    existingOrient?.remove();

    const root = document.createElement('div');
    root.id = CONTROLS_ROOT_ID;
    root.setAttribute('aria-label', 'Controles táctiles');
    root.innerHTML = `
      <div class="tc-top-bar">
        <button type="button" class="tc-util-btn" id="tc-btn-mute" aria-label="Silenciar audio">
          <span class="tc-mute-icon"></span>
        </button>
        <button type="button" class="tc-util-btn" id="tc-btn-pause" aria-label="Pausar juego">
          <svg viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="5" height="16"/><rect x="14" y="4" width="5" height="16"/></svg>
        </button>
      </div>
      <div class="tc-gameplay-pads">
        <div class="tc-dpad" id="tc-dpad" role="group" aria-label="Pad direccional">
          <div class="tc-dpad-ring"></div>
          <div class="tc-dpad-cross">
            <div class="tc-dpad-arm" data-dir="up">
              <svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 3L14 12H2L8 3z"/></svg>
            </div>
            <div class="tc-dpad-arm" data-dir="down">
              <svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 13L2 4H14L8 13z"/></svg>
            </div>
            <div class="tc-dpad-arm" data-dir="left">
              <svg viewBox="0 0 16 16" fill="currentColor"><path d="M3 8L12 2V14L3 8z"/></svg>
            </div>
            <div class="tc-dpad-arm" data-dir="right">
              <svg viewBox="0 0 16 16" fill="currentColor"><path d="M13 8L4 14V2L13 8z"/></svg>
            </div>
            <div class="tc-dpad-hub">
              <div class="tc-dpad-nub" id="tc-dpad-nub"></div>
            </div>
          </div>
        </div>
        <div class="tc-actions">
          <button type="button" class="tc-action-btn tc-btn-bomb" id="tc-btn-bomb" aria-label="Lanzar granada">
            <span>BOMB</span>
          </button>
          <button type="button" class="tc-action-btn tc-btn-fire" id="tc-btn-fire" aria-label="Disparar">
            <span>FIRE</span>
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(root);

    const orient = document.createElement('div');
    orient.id = ORIENTATION_ROOT_ID;
    orient.setAttribute('role', 'dialog');
    orient.setAttribute('aria-modal', 'true');
    orient.setAttribute('aria-label', 'Orientación horizontal requerida');
    orient.innerHTML = `
      <div class="tc-orient-card">
        <div class="tc-orient-stripe"></div>
        <svg class="tc-orient-icon" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3">
          <rect x="20" y="8" width="24" height="44" rx="4" fill="#1e293b" stroke="#facc15"/>
          <line x1="28" y1="13" x2="36" y2="13" stroke="#94a3b8" stroke-width="2"/>
          <circle cx="32" cy="46" r="2" fill="#facc15" stroke="none"/>
          <path d="M12 22c-3 6-3 14 0 20" stroke="#f97316" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M52 22c3 6 3 14 0 20" stroke="#f97316" stroke-width="2.5" stroke-linecap="round"/>
        </svg>
        <div class="tc-orient-title">GIRÁ EL TELÉFONO PARA JUGAR</div>
        <div class="tc-orient-sub">THE UNDERGROUND // 16:9 HORIZONTAL</div>
        <div class="tc-orient-stripe"></div>
      </div>
    `;
    document.body.appendChild(orient);

    this.rootEl = root;
    this.orientationEl = orient;
    this.dpadEl = root.querySelector<HTMLDivElement>('#tc-dpad');
    this.dpadNubEl = root.querySelector<HTMLDivElement>('#tc-dpad-nub');
    this.dpadArms = {
      up: root.querySelector<HTMLElement>('.tc-dpad-arm[data-dir="up"]') ?? undefined,
      down:
        root.querySelector<HTMLElement>('.tc-dpad-arm[data-dir="down"]') ?? undefined,
      left:
        root.querySelector<HTMLElement>('.tc-dpad-arm[data-dir="left"]') ?? undefined,
      right:
        root.querySelector<HTMLElement>('.tc-dpad-arm[data-dir="right"]') ?? undefined,
    };
    this.fireBtn = root.querySelector<HTMLButtonElement>('#tc-btn-fire');
    this.bombBtn = root.querySelector<HTMLButtonElement>('#tc-btn-bomb');
    this.pauseBtn = root.querySelector<HTMLButtonElement>('#tc-btn-pause');
    this.muteBtn = root.querySelector<HTMLButtonElement>('#tc-btn-mute');
    this.muteIconEl = root.querySelector<HTMLSpanElement>('.tc-mute-icon');
  }

  private bindGlobalGuards(): void {
    // Prevent long-press context menu and accidental iOS gesture zoom
    window.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    const preventGesture = (e: Event): void => {
      e.preventDefault();
    };
    window.addEventListener('gesturestart', preventGesture, { passive: false });
    window.addEventListener('gesturechange', preventGesture, { passive: false });
    window.addEventListener('gestureend', preventGesture, { passive: false });

    // Prevent stuck touch buttons when app is backgrounded or loses focus
    window.addEventListener('blur', () => {
      this.releaseAllPointers();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.releaseAllPointers();
      }
    });

    // React dynamically to viewport resize, rotation, and DevTools device-mode toggles
    const onViewportChange = (): void => {
      this.touchEnabled = isTouchDeviceOrForced();
      this.updateOrientationState();
      this.updateOverlayVisibility();

      if (this.resizeRefreshTimer !== null) {
        window.clearTimeout(this.resizeRefreshTimer);
      }
      this.resizeRefreshTimer = window.setTimeout(() => {
        this.resizeRefreshTimer = null;
        this.game?.scale.refresh();
      }, 80);
    };

    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', onViewportChange);
    window.screen?.orientation?.addEventListener?.('change', onViewportChange);

    const coarseMq = window.matchMedia?.('(pointer: coarse)');
    coarseMq?.addEventListener?.('change', onViewportChange);
  }

  private bindGameEvents(game: Phaser.Game): void {
    game.events.on(HUD_EVENTS.MUTE_CHANGED, (muted: boolean) => {
      this.syncMuteState(muted);
    });
    game.events.on(HUD_EVENTS.OVERLAY_STATE_CHANGED, (open: boolean) => {
      this.setModalOverlayOpen(open);
    });
  }

  private bindControlEvents(): void {
    this.bindDpadEvents();
    this.bindHoldActionButton(this.fireBtn, this.firePointers, 'shoot');
    this.bindHoldActionButton(this.bombBtn, this.bombPointers, 'bomb');
    this.bindUtilityButtons();
  }

  private bindDpadEvents(): void {
    const dpad = this.dpadEl;
    if (!dpad) return;

    const handleDown = (e: PointerEvent): void => {
      if (this.portraitLocked || this.modalOverlayOpen) return;
      if (this.dpadPointerId !== null && this.dpadPointerId !== e.pointerId) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      soundManager.unlock();

      this.dpadPointerId = e.pointerId;
      try {
        dpad.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic PointerEvents without active pointer capture support
      }
      this.applyDpadPointer(e.clientX, e.clientY);
    };

    const handleMove = (e: PointerEvent): void => {
      if (e.pointerId !== this.dpadPointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.applyDpadPointer(e.clientX, e.clientY);
    };

    const handleRelease = (e: PointerEvent): void => {
      if (e.pointerId !== this.dpadPointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.clearDpad();
    };

    dpad.addEventListener('pointerdown', handleDown, { passive: false });
    dpad.addEventListener('pointermove', handleMove, { passive: false });
    dpad.addEventListener('pointerup', handleRelease, { passive: false });
    dpad.addEventListener('pointercancel', handleRelease, { passive: false });
    dpad.addEventListener('lostpointercapture', handleRelease);
  }

  private applyDpadPointer(clientX: number, clientY: number): void {
    const dpad = this.dpadEl;
    if (!dpad) return;

    const rect = dpad.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const radius = Math.min(rect.width, rect.height) * 0.5;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const deadzone = radius * 0.16;

    let left = false;
    let right = false;
    let up = false;
    let down = false;

    if (dist > deadzone) {
      const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      right = deg >= -67.5 && deg <= 67.5;
      left = deg <= -112.5 || deg >= 112.5;
      up = deg <= -22.5 && deg >= -157.5;
      down = deg >= 22.5 && deg <= 157.5;
    }

    inputManager.setTouchDpad(left, right, up, down);
    this.renderDpadFeedback(left, right, up, down, dx, dy, radius);
  }

  private renderDpadFeedback(
    left: boolean,
    right: boolean,
    up: boolean,
    down: boolean,
    dx: number,
    dy: number,
    radius: number
  ): void {
    const active = left || right || up || down;
    this.dpadEl?.classList.toggle('is-active', active || this.dpadPointerId !== null);
    this.dpadArms.left?.classList.toggle('is-lit', left);
    this.dpadArms.right?.classList.toggle('is-lit', right);
    this.dpadArms.up?.classList.toggle('is-lit', up);
    this.dpadArms.down?.classList.toggle('is-lit', down);

    if (this.dpadNubEl) {
      const maxShift = Math.max(4, radius * 0.12);
      const dist = Math.hypot(dx, dy);
      if (dist > 1) {
        const clamped = Math.min(dist, radius) / radius;
        const nx = (dx / dist) * maxShift * clamped;
        const ny = (dy / dist) * maxShift * clamped;
        this.dpadNubEl.style.transform = `translate(${nx.toFixed(1)}px, ${ny.toFixed(1)}px)`;
      } else {
        this.dpadNubEl.style.transform = 'translate(0px, 0px)';
      }
    }
  }

  private clearDpad(): void {
    this.dpadPointerId = null;
    inputManager.setTouchDpad(false, false, false, false);
    this.dpadEl?.classList.remove('is-active');
    this.dpadArms.left?.classList.remove('is-lit');
    this.dpadArms.right?.classList.remove('is-lit');
    this.dpadArms.up?.classList.remove('is-lit');
    this.dpadArms.down?.classList.remove('is-lit');
    if (this.dpadNubEl) {
      this.dpadNubEl.style.transform = 'translate(0px, 0px)';
    }
  }

  private bindHoldActionButton(
    btn: HTMLButtonElement | null,
    pointerSet: Set<number>,
    action: 'shoot' | 'bomb'
  ): void {
    if (!btn) return;

    const handleDown = (e: PointerEvent): void => {
      if (this.portraitLocked || this.modalOverlayOpen) return;
      e.preventDefault();
      e.stopPropagation();
      soundManager.unlock();

      pointerSet.add(e.pointerId);
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic PointerEvents without capture
      }
      btn.classList.add('is-pressed');
      inputManager.setTouchAction(action, true);
    };

    const handleRelease = (e: PointerEvent): void => {
      if (!pointerSet.has(e.pointerId)) return;
      e.preventDefault();
      e.stopPropagation();
      pointerSet.delete(e.pointerId);
      if (pointerSet.size === 0) {
        btn.classList.remove('is-pressed');
        inputManager.setTouchAction(action, false);
      }
    };

    btn.addEventListener('pointerdown', handleDown, { passive: false });
    btn.addEventListener('pointerup', handleRelease, { passive: false });
    btn.addEventListener('pointercancel', handleRelease, { passive: false });
    btn.addEventListener('lostpointercapture', handleRelease);
  }

  private bindUtilityButtons(): void {
    if (this.pauseBtn) {
      const btn = this.pauseBtn;
      btn.addEventListener(
        'pointerdown',
        (e) => {
          if (this.portraitLocked) return;
          e.preventDefault();
          e.stopPropagation();
          soundManager.unlock();
          btn.classList.add('is-pressed');
          inputManager.triggerPause();
        },
        { passive: false }
      );
      const release = (): void => {
        btn.classList.remove('is-pressed');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    }

    if (this.muteBtn) {
      const btn = this.muteBtn;
      btn.addEventListener(
        'pointerdown',
        (e) => {
          if (this.portraitLocked) return;
          e.preventDefault();
          e.stopPropagation();
          soundManager.unlock();
          btn.classList.add('is-pressed');
          const muted = soundManager.toggleMute();
          this.syncMuteState(muted);
          this.game?.events.emit(HUD_EVENTS.MUTE_CHANGED, muted);
        },
        { passive: false }
      );
      const release = (): void => {
        btn.classList.remove('is-pressed');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    }
  }

  private releaseAllPointers(): void {
    this.clearDpad();
    this.firePointers.clear();
    this.bombPointers.clear();
    this.fireBtn?.classList.remove('is-pressed');
    this.bombBtn?.classList.remove('is-pressed');
    this.pauseBtn?.classList.remove('is-pressed');
    this.muteBtn?.classList.remove('is-pressed');
    inputManager.resetTouchState();
  }

  private updateOrientationState(): void {
    const isPortrait = window.innerHeight > window.innerWidth;
    const shouldLock = this.touchEnabled && isPortrait;

    this.orientationEl?.classList.toggle('is-visible', shouldLock);

    if (shouldLock !== this.portraitLocked) {
      this.portraitLocked = shouldLock;
      if (shouldLock) {
        this.releaseAllPointers();
      }
      this.game?.events.emit(HUD_EVENTS.ORIENTATION_LOCKED, shouldLock);
    }
  }

  private updateOverlayVisibility(): void {
    if (!this.rootEl) return;
    const show = this.touchEnabled && this.gameplayVisible && !this.portraitLocked;
    this.rootEl.classList.toggle('tc-visible', show);
    this.rootEl.classList.toggle('tc-modal-open', this.modalOverlayOpen);
  }
}

export const touchControls = new TouchControls();
