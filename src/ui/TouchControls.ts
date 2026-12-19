import type Phaser from 'phaser';
import { HUD_EVENTS } from '../config/constants';
import { controlScheme } from '../systems/ControlScheme';
import { inputManager } from '../systems/InputManager';
import { soundManager } from '../systems/SoundManager';
import {
  getControlSchemeConfig,
  type ControlSchemeId,
} from './controlSchemes';
import {
  JOYSTICK_DEFAULT_RADIUS,
  clampJoystickOrigin,
  computeJoystickRadius,
  computeJoystickState,
} from './joystickMath';
import {
  TouchInputModel,
  type TouchActionSnapshot,
} from './touchInputModel';

const STYLE_ELEMENT_ID = 'underground-touch-styles';
const CONTROLS_ROOT_ID = 'touch-controls';
const MENU_ROOT_ID = 'touch-menu-overlay';
const ORIENTATION_ROOT_ID = 'orientation-overlay';

export interface TouchMenuCallbacks {
  onResume: () => void;
  onToggleSfx: () => void;
  onToggleMusic: () => void;
  onRestartStage: () => void;
  onExitToTitle: () => void;
  onAcceptContinue: () => void;
  onGiveUpContinue: () => void;
  onRetryFromGameOver: () => void;
  onSaveRanking?: () => void;
}

type ActiveMenuMode = 'none' | 'pause' | 'continue' | 'gameover';

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
}

const TOUCH_STYLES = `
#${CONTROLS_ROOT_ID} {
  --tc-sat: env(safe-area-inset-top, 0px);
  --tc-sar: env(safe-area-inset-right, 0px);
  --tc-sab: env(safe-area-inset-bottom, 0px);
  --tc-sal: env(safe-area-inset-left, 0px);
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

#${CONTROLS_ROOT_ID}.tc-enabled {
  display: block;
}

#${CONTROLS_ROOT_ID}:not(.tc-gameplay) .tc-gameplay-only {
  display: none;
}

#${CONTROLS_ROOT_ID}.tc-modal-open .tc-gameplay-pads {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}

#${CONTROLS_ROOT_ID}.tc-modal-open .tc-joystick-zone,
#${CONTROLS_ROOT_ID}.tc-modal-open .tc-gesture-zone,
#${CONTROLS_ROOT_ID}.tc-modal-open .tc-action-btn {
  pointer-events: none;
}

.tc-top-bar {
  position: absolute;
  z-index: 5;
  top: max(8px, env(safe-area-inset-top));
  left: max(10px, env(safe-area-inset-left));
  right: max(10px, env(safe-area-inset-right));
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  pointer-events: none;
}

.tc-top-left-stack {
  display: flex;
  flex-direction: column;
  gap: 6px;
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
  border: 2px solid rgba(148, 163, 184, 0.72);
  background: rgba(9, 11, 16, 0.86);
  color: #e2e8f0;
  font-family: inherit;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  opacity: 0.58;
  box-shadow: 0 2px 0 rgba(0, 0, 0, 0.75), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  transition: opacity 70ms ease, transform 70ms ease, border-color 70ms ease, color 70ms ease;
  touch-action: none;
  cursor: pointer;
}

.tc-util-btn[hidden] {
  display: none;
}

.tc-util-btn svg {
  width: 16px;
  height: 16px;
  display: block;
  flex-shrink: 0;
}

.tc-util-btn.is-pressed {
  opacity: 0.92;
  transform: scale(0.94);
  border-color: #facc15;
  color: #facc15;
}

.tc-util-btn.is-muted {
  border-color: rgba(248, 113, 113, 0.85);
  color: #fca5a5;
}

.tc-util-btn.is-fullscreen {
  border-color: rgba(56, 189, 248, 0.85);
  color: #7dd3fc;
}

.tc-fs-tip {
  position: fixed;
  top: calc(10px + var(--tc-sat));
  left: 50%;
  transform: translateX(-50%);
  z-index: 65;
  display: none;
  max-width: min(86vw, 420px);
  padding: 8px 14px;
  background: rgba(15, 23, 42, 0.96);
  border: 2px solid #facc15;
  box-shadow: 0 0 0 2px #08121f, 0 8px 20px rgba(0, 0, 0, 0.65);
  color: #fef08a;
  font-family: 'Courier New', Courier, monospace;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-align: center;
  text-transform: uppercase;
  pointer-events: auto;
}

.tc-fs-tip.is-visible {
  display: block;
}

.tc-gameplay-pads {
  position: absolute;
  z-index: 1;
  inset: 0;
  pointer-events: none;
  transition: opacity 100ms ease;
}

.tc-joystick-zone {
  position: absolute;
  z-index: 2;
  left: 0;
  top: max(46px, calc(env(safe-area-inset-top) + 42px));
  bottom: 0;
  width: 50%;
  pointer-events: auto;
  touch-action: none;
}

.tc-joystick {
  position: absolute;
  z-index: 3;
  left: 0;
  top: 0;
  width: calc(var(--tc-stick-radius, 48px) * 2);
  height: calc(var(--tc-stick-radius, 48px) * 2);
  pointer-events: none;
  touch-action: none;
  opacity: 0;
  visibility: hidden;
  will-change: transform, opacity;
  transition: opacity 110ms ease, visibility 110ms ease;
}

.tc-joystick.is-active {
  opacity: 0.92;
  visibility: visible;
  transition: opacity 40ms ease, visibility 0ms;
}

.tc-joystick-base {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(15, 23, 42, 0.72) 0%,
    rgba(9, 11, 16, 0.56) 68%,
    rgba(9, 11, 16, 0.34) 100%
  );
  border: 2px solid rgba(148, 163, 184, 0.72);
  box-shadow: inset 0 0 14px rgba(0, 0, 0, 0.75), 0 4px 14px rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
}

.tc-joystick.is-engaged .tc-joystick-base {
  border-color: rgba(250, 204, 21, 0.88);
  box-shadow:
    inset 0 0 14px rgba(0, 0, 0, 0.75),
    0 0 14px rgba(250, 204, 21, 0.28),
    0 4px 14px rgba(0, 0, 0, 0.55);
}

.tc-joystick-deadzone {
  position: absolute;
  width: 32%;
  height: 32%;
  border-radius: 50%;
  border: 1px solid rgba(148, 163, 184, 0.24);
  pointer-events: none;
}

.tc-joystick-dir {
  position: absolute;
  width: 12px;
  height: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(148, 163, 184, 0.58);
  pointer-events: none;
  transition: color 50ms ease, transform 50ms ease;
}

.tc-joystick-dir svg {
  width: 10px;
  height: 10px;
  display: block;
}

.tc-joystick-dir[data-dir="up"] {
  top: 5px;
  left: 50%;
  transform: translateX(-50%);
}

.tc-joystick-dir[data-dir="down"] {
  bottom: 5px;
  left: 50%;
  transform: translateX(-50%);
}

.tc-joystick-dir[data-dir="left"] {
  left: 5px;
  top: 50%;
  transform: translateY(-50%);
}

.tc-joystick-dir[data-dir="right"] {
  right: 5px;
  top: 50%;
  transform: translateY(-50%);
}

.tc-joystick-dir.is-lit {
  color: #facc15;
  filter: drop-shadow(0 0 4px rgba(250, 204, 21, 0.85));
}

.tc-joystick-knob {
  position: relative;
  width: 44%;
  height: 44%;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #475569 0%, #1e293b 58%, #090b10 100%);
  border: 2px solid #cbd5e1;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(255, 255, 255, 0.3);
  pointer-events: none;
  will-change: transform;
}

.tc-joystick.is-engaged .tc-joystick-knob {
  background: radial-gradient(circle at 35% 30%, #fb923c 0%, #c2410c 64%, #431407 100%);
  border-color: #facc15;
  box-shadow:
    0 0 12px rgba(250, 204, 21, 0.65),
    0 3px 8px rgba(0, 0, 0, 0.8),
    inset 0 1px 0 rgba(255, 255, 255, 0.42);
}

.tc-gesture-zone {
  position: absolute;
  z-index: 2;
  left: 50%;
  right: 0;
  top: max(46px, calc(env(safe-area-inset-top) + 42px));
  bottom: 0;
  pointer-events: auto;
  touch-action: none;
}

.tc-gesture-zone[hidden] {
  display: none;
  pointer-events: none;
}

.tc-gesture-fx {
  position: absolute;
  z-index: 3;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.tc-fx-ripple {
  position: absolute;
  width: 30px;
  height: 30px;
  margin-left: -15px;
  margin-top: -15px;
  border-radius: 50%;
  border: 2px solid rgba(253, 224, 71, 0.78);
  box-shadow: 0 0 8px rgba(250, 204, 21, 0.35);
  pointer-events: none;
  animation: tc-fx-ripple-out 200ms ease-out forwards;
}

@keyframes tc-fx-ripple-out {
  0% { transform: scale(0.55); opacity: 0.75; }
  100% { transform: scale(1.45); opacity: 0; }
}

.tc-fx-jump {
  position: absolute;
  width: 24px;
  height: 24px;
  margin-left: -12px;
  margin-top: -12px;
  color: #7dd3fc;
  filter: drop-shadow(0 0 6px rgba(56, 189, 248, 0.75));
  pointer-events: none;
  animation: tc-fx-jump-up 240ms ease-out forwards;
}

.tc-fx-jump svg {
  width: 100%;
  height: 100%;
  display: block;
}

@keyframes tc-fx-jump-up {
  0% { transform: translateY(4px) scale(0.85); opacity: 0.9; }
  100% { transform: translateY(-20px) scale(1.1); opacity: 0; }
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
  letter-spacing: 0.06em;
  line-height: 1;
  opacity: 0.78;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.95);
  box-shadow:
    0 3px 0 rgba(0, 0, 0, 0.85),
    0 0 10px rgba(0, 0, 0, 0.45),
    inset 0 2px 0 rgba(255, 255, 255, 0.28);
  transition: opacity 60ms ease, transform 60ms ease, box-shadow 60ms ease;
  cursor: pointer;
}

.tc-action-btn[hidden] {
  display: none;
}

.tc-action-btn svg {
  width: 34%;
  height: 34%;
  display: block;
  flex-shrink: 0;
  filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.85));
}

.tc-action-btn.is-pressed {
  opacity: 0.98;
  transform: scale(0.92);
}

.tc-actions-bottom {
  position: absolute;
  z-index: 4;
  right: max(14px, env(safe-area-inset-right));
  bottom: max(14px, env(safe-area-inset-bottom));
  display: flex;
  align-items: flex-end;
  gap: clamp(12px, 2.6vw, 18px);
  pointer-events: none;
}

.tc-btn-jump {
  width: clamp(66px, 18.5vmin, 80px);
  height: clamp(66px, 18.5vmin, 80px);
  background: radial-gradient(circle at 35% 30%, #0369a1, #082f49 78%);
  border: 3px solid #38bdf8;
  color: #e0f2fe;
  font-size: clamp(11px, 2.8vmin, 13px);
}

.tc-btn-jump.is-pressed {
  background: radial-gradient(circle at 35% 30%, #0ea5e9, #0c4a6e 82%);
  box-shadow: 0 0 18px rgba(56, 189, 248, 0.8), inset 0 2px 0 rgba(255, 255, 255, 0.4);
}

.tc-btn-fire {
  width: clamp(70px, 19.5vmin, 84px);
  height: clamp(70px, 19.5vmin, 84px);
  background: radial-gradient(circle at 35% 30%, #c2410c, #431407 78%);
  border: 3px solid #facc15;
  color: #fef08a;
  font-size: clamp(11px, 3vmin, 14px);
}

.tc-btn-fire.is-pressed {
  background: radial-gradient(circle at 35% 30%, #f97316, #7c2d12 82%);
  box-shadow: 0 0 18px rgba(250, 204, 21, 0.8), inset 0 2px 0 rgba(255, 255, 255, 0.42);
}

.tc-btn-bomb {
  position: absolute;
  z-index: 4;
  right: calc(max(14px, env(safe-area-inset-right)) + clamp(88px, 20vmin, 98px));
  bottom: calc(max(14px, env(safe-area-inset-bottom)) + clamp(30px, 8vmin, 40px));
  width: clamp(48px, 13.5vmin, 58px);
  height: clamp(48px, 13.5vmin, 58px);
  background: radial-gradient(circle at 35% 30%, #4d7c0f, #1a2e05 78%);
  border: 2.5px solid #bef264;
  color: #f7fee7;
  font-size: clamp(9px, 2.3vmin, 11px);
}

#touch-controls[data-scheme='classic'] .tc-btn-bomb {
  right: calc(max(14px, env(safe-area-inset-right)) + clamp(70px, 19.5vmin, 84px) + clamp(12px, 2.6vw, 18px) + clamp(28px, 7vmin, 34px));
  bottom: calc(max(14px, env(safe-area-inset-bottom)) + clamp(66px, 18.5vmin, 80px) + 14px);
}

#touch-controls .tc-btn-bomb.tc-bomb-in-gutter {
  right: max(10px, env(safe-area-inset-right));
  bottom: calc(max(14px, env(safe-area-inset-bottom)) + 94px);
}

.tc-btn-bomb:not(.tc-bomb-in-gutter):not(.is-pressed):not(:focus-visible) {
  opacity: 0.48;
  box-shadow: none;
}

.tc-btn-bomb.is-pressed {
  background: radial-gradient(circle at 35% 30%, #84cc16, #365314 82%);
  box-shadow: 0 0 18px rgba(163, 230, 53, 0.8), inset 0 2px 0 rgba(255, 255, 255, 0.42);
}

/* Large Touch-Friendly Arcade Menu Overlay (PAUSED / CONTINUE? / GAME OVER) */
#${MENU_ROOT_ID} {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: none;
  align-items: center;
  justify-content: center;
  padding: max(10px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  background: rgba(6, 8, 14, 0.84);
  font-family: 'Courier New', Courier, monospace;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

#${MENU_ROOT_ID}.is-visible {
  display: flex;
}

.tm-card {
  width: min(460px, 88vw);
  max-height: 92dvh;
  background: #111622;
  border: 2px solid #64748b;
  outline: 2px solid #090b10;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.8), inset 0 0 0 1px rgba(217, 119, 6, 0.65);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.tm-card.tm-theme-blue {
  border-color: #38bdf8;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.8), 0 0 22px rgba(56, 189, 248, 0.22);
}

.tm-card.tm-theme-red {
  border-color: #ef4444;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.8), 0 0 22px rgba(239, 68, 68, 0.24);
}

.tm-stripe {
  height: 6px;
  width: 100%;
  background: repeating-linear-gradient(
    -45deg,
    #eab308,
    #eab308 8px,
    #14161b 8px,
    #14161b 16px
  );
  flex-shrink: 0;
}

.tm-header {
  padding: 10px 16px 8px;
  background: #1a2030;
  border-bottom: 1px solid rgba(245, 158, 11, 0.7);
  text-align: center;
}

.tm-title {
  font-size: clamp(18px, 5vmin, 24px);
  font-weight: 900;
  letter-spacing: 0.12em;
  color: #facc15;
  text-shadow: 2px 2px 0 #9a3412;
  line-height: 1.1;
}

.tm-theme-blue .tm-title {
  color: #38bdf8;
  text-shadow: 2px 2px 0 #0c4a6e;
}

.tm-theme-red .tm-title {
  color: #ef4444;
  text-shadow: 2px 2px 0 #450a0a;
}

.tm-subtitle {
  margin-top: 3px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #94a3b8;
}

.tm-body {
  padding: 10px 14px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tm-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.tm-btn {
  width: 100%;
  min-height: clamp(40px, 11vmin, 48px);
  padding: 6px 12px;
  border-radius: 6px;
  border: 2px solid #475569;
  background: #1e293b;
  color: #f8fafc;
  font-family: inherit;
  font-size: clamp(12px, 3.3vmin, 14px);
  font-weight: 900;
  letter-spacing: 0.08em;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  box-shadow: 0 3px 0 #090b10, inset 0 1px 0 rgba(255, 255, 255, 0.14);
  cursor: pointer;
  touch-action: none;
  transition: transform 60ms ease, background-color 70ms ease, border-color 70ms ease;
}

.tm-btn:active,
.tm-btn.is-pressed {
  transform: translateY(2px) scale(0.98);
  box-shadow: 0 1px 0 #090b10;
}

.tm-btn-primary {
  background: linear-gradient(180deg, #d97706 0%, #b45309 100%);
  border-color: #facc15;
  color: #fefce8;
}

.tm-btn-blue {
  background: linear-gradient(180deg, #0284c7 0%, #0369a1 100%);
  border-color: #7dd3fc;
  color: #f0f9ff;
}

.tm-btn-toggle-on {
  background: #172536;
  border-color: #38bdf8;
  color: #e0f2fe;
}

.tm-btn-toggle-off {
  background: #27151b;
  border-color: #ef4444;
  color: #fca5a5;
}

.tm-btn-danger {
  background: #2b1419;
  border-color: #dc2626;
  color: #fecaca;
}

.tm-btn-scheme {
  background: #132234;
  border-color: #f59e0b;
  color: #fef3c7;
}

.tm-badge {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 0;
  background: rgba(9, 11, 16, 0.6);
}

.tm-continue-meta {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
  padding: 2px 0;
}

.tm-countdown {
  font-size: clamp(40px, 12vmin, 54px);
  font-weight: 900;
  line-height: 1;
  color: #facc15;
  text-shadow: 3px 3px 0 #78350f;
}

.tm-countdown.is-urgent {
  color: #ef4444;
  text-shadow: 3px 3px 0 #450a0a;
}

.tm-credits {
  font-size: 13px;
  font-weight: 800;
  color: #fbbf24;
  letter-spacing: 0.08em;
}

.tm-scores {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 2px 0 4px;
}

.tm-score-line {
  font-size: 14px;
  font-weight: 900;
  letter-spacing: 0.08em;
  color: #fbbf24;
}

.tm-score-sub {
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #cbd5e1;
}

.tm-new-record {
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.1em;
  color: #facc15;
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

.tc-orient-hint {
  font-size: 11px;
  font-weight: 700;
  color: #e2e8f0;
  letter-spacing: 0.06em;
  line-height: 1.4;
  text-align: center;
  max-width: 260px;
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

function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as FullscreenDocument;
  return (
    doc.fullscreenElement ??
    doc.webkitFullscreenElement ??
    doc.msFullscreenElement ??
    null
  );
}

function supportsFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as FullscreenElement;
  return Boolean(
    el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen
  );
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1)
  );
}

function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  if (typeof window.matchMedia === 'function') {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches
    );
  }
  return false;
}

export class TouchControls {
  private game: Phaser.Game | null = null;
  private mounted = false;
  private touchEnabled = false;
  private gameplayVisible = false;
  private modalOverlayOpen = false;
  private portraitLocked = false;
  private activeMenuMode: ActiveMenuMode = 'none';
  private menuCallbacks: TouchMenuCallbacks | null = null;

  private rootEl: HTMLDivElement | null = null;
  private menuRootEl: HTMLDivElement | null = null;
  private orientationEl: HTMLDivElement | null = null;
  private joystickZoneEl: HTMLDivElement | null = null;
  private joystickEl: HTMLDivElement | null = null;
  private joystickKnobEl: HTMLDivElement | null = null;
  private joystickDirs: Partial<Record<'up' | 'down' | 'left' | 'right', HTMLElement>> =
    {};
  private gestureZoneEl: HTMLDivElement | null = null;
  private gestureFxEl: HTMLDivElement | null = null;
  private jumpBtn: HTMLButtonElement | null = null;
  private fireBtn: HTMLButtonElement | null = null;
  private bombBtn: HTMLButtonElement | null = null;
  private pauseBtn: HTMLButtonElement | null = null;
  private muteBtn: HTMLButtonElement | null = null;
  private muteIconEl: HTMLSpanElement | null = null;
  private fullscreenBtn: HTMLButtonElement | null = null;
  private fullscreenIconEl: HTMLSpanElement | null = null;
  private fsTipEl: HTMLDivElement | null = null;
  private fsTipTimer: number | null = null;

  private readonly inputModel = new TouchInputModel(controlScheme.get());
  private stickOriginX = 0;
  private stickOriginY = 0;
  private stickRadius = JOYSTICK_DEFAULT_RADIUS;
  private firstTapHandled = false;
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

    controlScheme.subscribe((scheme) => {
      this.applyControlScheme(scheme);
    });
    this.applyControlScheme(controlScheme.get());

    this.syncMuteState(soundManager.isMuted());
    this.syncFullscreenState();
    this.updateOrientationState();
    this.updateOverlayVisibility();
  }

  public isTouchEnabled(): boolean {
    return this.touchEnabled;
  }

  public isPortraitLocked(): boolean {
    return this.portraitLocked;
  }

  public setMenuCallbacks(callbacks: TouchMenuCallbacks | null): void {
    this.menuCallbacks = callbacks;
  }

  public setGameplayVisible(visible: boolean): void {
    this.gameplayVisible = visible;
    if (!visible) {
      this.modalOverlayOpen = false;
      this.hideMenu();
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

  // ---------------------------------------------------------------------------
  // Large Touch-Friendly Modal Menus (PAUSED / CONTINUE? / GAME OVER)
  // ---------------------------------------------------------------------------

  public showPauseMenu(
    sfxMuted: boolean,
    musicMuted: boolean,
    isPractice = false
  ): void {
    if (!this.touchEnabled || !this.menuRootEl) return;
    this.activeMenuMode = 'pause';
    const subtitle = isPractice ? 'PRACTICA' : 'EN PAUSA';
    const exitLabel = 'SALIR';
    this.menuRootEl.innerHTML = `
      <div class="tm-card" role="dialog" aria-modal="true" aria-label="Menú de pausa">
        <div class="tm-stripe"></div>
        <div class="tm-header">
          <div class="tm-title">PAUSA</div>
          <div class="tm-subtitle">${subtitle}</div>
        </div>
        <div class="tm-body">
          <button type="button" class="tm-btn tm-btn-primary" data-tm-action="resume">
            CONTINUAR
          </button>
          <div class="tm-row">
            <button type="button" class="tm-btn" id="tm-btn-sfx" data-tm-action="toggle-sfx"></button>
            <button type="button" class="tm-btn" id="tm-btn-music" data-tm-action="toggle-music"></button>
          </div>
          <button type="button" class="tm-btn tm-btn-scheme" id="tm-btn-scheme" data-tm-action="cycle-scheme"></button>
          <div class="tm-row">
            <button type="button" class="tm-btn" data-tm-action="restart-stage">
              REINICIAR NIVEL
            </button>
            <button type="button" class="tm-btn tm-btn-danger" data-tm-action="exit-title">
              ${exitLabel}
            </button>
          </div>
        </div>
      </div>
    `;
    this.updatePauseAudioState(sfxMuted, musicMuted);
    this.updatePauseControlSchemeLabel(controlScheme.get());
    this.bindMenuButtons();
    this.updateOverlayVisibility();
  }

  public updatePauseControlSchemeLabel(schemeId: ControlSchemeId): void {
    if (this.activeMenuMode !== 'pause' || !this.menuRootEl) return;
    const schemeBtn =
      this.menuRootEl.querySelector<HTMLButtonElement>('#tm-btn-scheme');
    if (!schemeBtn) return;
    const label = getControlSchemeConfig(schemeId).label;
    schemeBtn.innerHTML = `CONTROLES: <span class="tm-badge">${label}</span>`;
  }

  public updatePauseAudioState(sfxMuted: boolean, musicMuted: boolean): void {
    if (this.activeMenuMode !== 'pause' || !this.menuRootEl) return;
    const sfxBtn = this.menuRootEl.querySelector<HTMLButtonElement>('#tm-btn-sfx');
    const musicBtn = this.menuRootEl.querySelector<HTMLButtonElement>('#tm-btn-music');

    if (sfxBtn) {
      sfxBtn.classList.toggle('tm-btn-toggle-on', !sfxMuted);
      sfxBtn.classList.toggle('tm-btn-toggle-off', sfxMuted);
      sfxBtn.innerHTML = `SONIDO <span class="tm-badge">${sfxMuted ? 'OFF' : 'ON'}</span>`;
    }
    if (musicBtn) {
      musicBtn.classList.toggle('tm-btn-toggle-on', !musicMuted);
      musicBtn.classList.toggle('tm-btn-toggle-off', musicMuted);
      musicBtn.innerHTML = `MUSICA <span class="tm-badge">${musicMuted ? 'OFF' : 'ON'}</span>`;
    }
  }

  public showContinueMenu(remaining: number, credits: number): void {
    if (!this.touchEnabled || !this.menuRootEl) return;
    this.activeMenuMode = 'continue';
    const creditsStr = String(credits).padStart(2, '0');
    this.menuRootEl.innerHTML = `
      <div class="tm-card tm-theme-blue" role="dialog" aria-modal="true" aria-label="Continuar partida">
        <div class="tm-stripe"></div>
        <div class="tm-header">
          <div class="tm-title">CONTINUE?</div>
          <div class="tm-subtitle">RESETS SCORE TO 000000</div>
        </div>
        <div class="tm-body">
          <div class="tm-continue-meta">
            <div class="tm-countdown" id="tm-continue-count">${remaining}</div>
            <div class="tm-credits">CREDITS LEFT: ${creditsStr}</div>
          </div>
          <button type="button" class="tm-btn tm-btn-blue" data-tm-action="continue-accept">
            CONTINUE NOW
          </button>
          <button type="button" class="tm-btn tm-btn-danger" data-tm-action="continue-giveup">
            GIVE UP
          </button>
        </div>
      </div>
    `;
    this.updateContinueCountdown(remaining);
    this.bindMenuButtons();
    this.updateOverlayVisibility();
  }

  public updateContinueCountdown(remaining: number): void {
    if (this.activeMenuMode !== 'continue' || !this.menuRootEl) return;
    const el = this.menuRootEl.querySelector<HTMLDivElement>('#tm-continue-count');
    if (!el) return;
    el.textContent = String(Math.max(0, remaining));
    el.classList.toggle('is-urgent', remaining <= 3);
  }

  public showGameOverMenu(
    finalScore: number,
    highScore: number,
    isNewHighScore: boolean,
    canSaveRanking = false
  ): void {
    if (!this.touchEnabled || !this.menuRootEl) return;
    this.activeMenuMode = 'gameover';
    const pad6 = (v: number): string =>
      String(Math.max(0, Math.floor(v))).padStart(6, '0');
    const saveBtn =
      canSaveRanking && finalScore > 0
        ? `
          <div class="tm-row">
            <button type="button" class="tm-btn tm-btn-primary" data-tm-action="gameover-ranking">
              GUARDAR EN RANKING
            </button>
          </div>
        `
        : '';
    this.menuRootEl.innerHTML = `
      <div class="tm-card tm-theme-red" role="dialog" aria-modal="true" aria-label="Fin del juego">
        <div class="tm-stripe"></div>
        <div class="tm-header">
          <div class="tm-title">GAME OVER</div>
        </div>
        <div class="tm-body">
          <div class="tm-scores">
            <div class="tm-score-line">FINAL SCORE: ${pad6(finalScore)}</div>
            <div class="tm-score-sub">HIGH SCORE: ${pad6(highScore)}</div>
            ${isNewHighScore ? '<div class="tm-new-record">*** NEW HIGH SCORE! ***</div>' : ''}
          </div>
          ${saveBtn}
          <div class="tm-row">
            <button type="button" class="tm-btn ${canSaveRanking && finalScore > 0 ? '' : 'tm-btn-primary'}" data-tm-action="gameover-retry">
              RETRY STAGE 1
            </button>
            <button type="button" class="tm-btn tm-btn-danger" data-tm-action="exit-title">
              EXIT TO TITLE
            </button>
          </div>
        </div>
      </div>
    `;
    this.bindMenuButtons();
    this.updateOverlayVisibility();
  }

  public hideMenu(): void {
    this.activeMenuMode = 'none';
    if (this.menuRootEl) {
      this.menuRootEl.classList.remove('is-visible');
      this.menuRootEl.innerHTML = '';
    }
  }

  private bindMenuButtons(): void {
    if (!this.menuRootEl) return;
    const buttons =
      this.menuRootEl.querySelectorAll<HTMLButtonElement>('[data-tm-action]');
    buttons.forEach((btn) => {
      const action = btn.dataset.tmAction;
      btn.addEventListener(
        'pointerdown',
        (e) => {
          if (this.portraitLocked) return;
          e.preventDefault();
          e.stopPropagation();
          soundManager.unlock();
          btn.classList.add('is-pressed');
          this.dispatchMenuAction(action);
        },
        { passive: false }
      );
      const release = (): void => {
        btn.classList.remove('is-pressed');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    });
  }

  private dispatchMenuAction(action: string | undefined): void {
    if (!action) return;
    if (action === 'cycle-scheme') {
      controlScheme.cycle();
      soundManager.playMenuConfirm();
      return;
    }

    const cb = this.menuCallbacks;
    if (!cb) return;

    switch (action) {
      case 'resume':
        cb.onResume();
        break;
      case 'toggle-sfx':
        cb.onToggleSfx();
        break;
      case 'toggle-music':
        cb.onToggleMusic();
        break;
      case 'restart-stage':
        cb.onRestartStage();
        break;
      case 'exit-title':
        cb.onExitToTitle();
        break;
      case 'continue-accept':
        cb.onAcceptContinue();
        break;
      case 'continue-giveup':
        cb.onGiveUpContinue();
        break;
      case 'gameover-retry':
        cb.onRetryFromGameOver();
        break;
      case 'gameover-ranking':
        cb.onSaveRanking?.();
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // DOM Construction & Event Wiring
  // ---------------------------------------------------------------------------

  private injectStyles(): void {
    if (document.getElementById(STYLE_ELEMENT_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = TOUCH_STYLES;
    document.head.appendChild(style);
  }

  private buildDom(): void {
    document.getElementById(CONTROLS_ROOT_ID)?.remove();
    document.getElementById(MENU_ROOT_ID)?.remove();
    document.getElementById(ORIENTATION_ROOT_ID)?.remove();

    const root = document.createElement('div');
    root.id = CONTROLS_ROOT_ID;
    root.setAttribute('aria-label', 'Controles táctiles');
    root.innerHTML = `
      <div class="tc-top-bar">
        <div class="tc-top-left-stack">
          <button type="button" class="tc-util-btn" id="tc-btn-mute" aria-label="Silenciar audio">
            <span class="tc-mute-icon"></span>
          </button>
          <button type="button" class="tc-util-btn" id="tc-btn-fullscreen" aria-label="Pantalla completa">
            <span class="tc-fs-icon"></span>
          </button>
        </div>
        <button type="button" class="tc-util-btn tc-gameplay-only" id="tc-btn-pause" aria-label="Pausar juego">
          <svg viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="5" height="16"/><rect x="14" y="4" width="5" height="16"/></svg>
        </button>
      </div>
      <div class="tc-fs-tip" id="tc-fs-tip" role="status" aria-live="polite"></div>
      <div class="tc-gameplay-pads tc-gameplay-only">
        <div class="tc-joystick-zone" id="tc-joystick-zone" role="group" aria-label="Pad direccional"></div>
        <div class="tc-joystick" id="tc-joystick" aria-hidden="true">
          <div class="tc-joystick-base">
            <div class="tc-joystick-deadzone"></div>
            <div class="tc-joystick-dir" data-dir="up">
              <svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 3L14 12H2L8 3z"/></svg>
            </div>
            <div class="tc-joystick-dir" data-dir="down">
              <svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 13L2 4H14L8 13z"/></svg>
            </div>
            <div class="tc-joystick-dir" data-dir="left">
              <svg viewBox="0 0 16 16" fill="currentColor"><path d="M3 8L12 2V14L3 8z"/></svg>
            </div>
            <div class="tc-joystick-dir" data-dir="right">
              <svg viewBox="0 0 16 16" fill="currentColor"><path d="M13 8L4 14V2L13 8z"/></svg>
            </div>
            <div class="tc-joystick-knob" id="tc-joystick-knob"></div>
          </div>
        </div>
        <div class="tc-gesture-zone" id="tc-gesture-zone" role="group" aria-label="Disparar y saltar"></div>
        <div class="tc-gesture-fx" id="tc-gesture-fx" aria-hidden="true"></div>
        <button type="button" class="tc-action-btn tc-btn-bomb" id="tc-btn-bomb" aria-label="Lanzar granada">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true">
            <circle cx="11" cy="14" r="6" fill="currentColor" fill-opacity="0.28"/>
            <path d="M15 9l3-3M17 4l3 3"/>
          </svg>
          <span>BOMB</span>
        </button>
        <div class="tc-actions-bottom">
          <button type="button" class="tc-action-btn tc-btn-jump" id="tc-btn-jump" aria-label="Saltar">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 4l7.5 8.5H15V20H9v-7.5H4.5L12 4z"/>
            </svg>
            <span>JUMP</span>
          </button>
          <button type="button" class="tc-action-btn tc-btn-fire" id="tc-btn-fire" aria-label="Disparar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true">
              <circle cx="12" cy="12" r="5"/>
              <path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>
            </svg>
            <span>FIRE</span>
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(root);

    const menuRoot = document.createElement('div');
    menuRoot.id = MENU_ROOT_ID;
    document.body.appendChild(menuRoot);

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
        <div class="tc-orient-title">GIRA EL CELULAR</div>
        <div class="tc-orient-hint">SI NO GIRA, ACTIVA LA ROTACION AUTOMATICA</div>
        <div class="tc-orient-stripe"></div>
      </div>
    `;
    document.body.appendChild(orient);

    this.rootEl = root;
    this.menuRootEl = menuRoot;
    this.orientationEl = orient;
    this.joystickZoneEl = root.querySelector<HTMLDivElement>('#tc-joystick-zone');
    this.joystickEl = root.querySelector<HTMLDivElement>('#tc-joystick');
    this.joystickKnobEl = root.querySelector<HTMLDivElement>('#tc-joystick-knob');
    this.joystickDirs = {
      up: root.querySelector<HTMLElement>('.tc-joystick-dir[data-dir="up"]') ?? undefined,
      down:
        root.querySelector<HTMLElement>('.tc-joystick-dir[data-dir="down"]') ?? undefined,
      left:
        root.querySelector<HTMLElement>('.tc-joystick-dir[data-dir="left"]') ?? undefined,
      right:
        root.querySelector<HTMLElement>('.tc-joystick-dir[data-dir="right"]') ?? undefined,
    };
    this.gestureZoneEl = root.querySelector<HTMLDivElement>('#tc-gesture-zone');
    this.gestureFxEl = root.querySelector<HTMLDivElement>('#tc-gesture-fx');
    this.jumpBtn = root.querySelector<HTMLButtonElement>('#tc-btn-jump');
    this.fireBtn = root.querySelector<HTMLButtonElement>('#tc-btn-fire');
    this.bombBtn = root.querySelector<HTMLButtonElement>('#tc-btn-bomb');
    this.pauseBtn = root.querySelector<HTMLButtonElement>('#tc-btn-pause');
    this.muteBtn = root.querySelector<HTMLButtonElement>('#tc-btn-mute');
    this.muteIconEl = root.querySelector<HTMLSpanElement>('.tc-mute-icon');
    this.fullscreenBtn = root.querySelector<HTMLButtonElement>('#tc-btn-fullscreen');
    this.fullscreenIconEl = root.querySelector<HTMLSpanElement>('.tc-fs-icon');
    this.fsTipEl = root.querySelector<HTMLDivElement>('#tc-fs-tip');

    if (this.fsTipEl) {
      this.fsTipEl.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.hideIosFullscreenTip();
      });
    }

    const showIosFallback = isIosDevice() && !isStandaloneDisplay();
    if (this.fullscreenBtn && !supportsFullscreen() && !showIosFallback) {
      this.fullscreenBtn.hidden = true;
    }
  }

  private bindGlobalGuards(): void {
    const preventEvent = (e: Event): void => {
      e.preventDefault();
    };

    window.addEventListener('contextmenu', preventEvent);
    this.rootEl?.addEventListener('contextmenu', preventEvent);
    this.rootEl?.addEventListener('selectstart', preventEvent);

    window.addEventListener('gesturestart', preventEvent, { passive: false });
    window.addEventListener('gesturechange', preventEvent, { passive: false });
    window.addEventListener('gestureend', preventEvent, { passive: false });
    window.addEventListener(
      'dblclick',
      (e) => {
        if (this.touchEnabled) {
          e.preventDefault();
        }
      },
      { passive: false }
    );

    const onFirstTouchGesture = (e: PointerEvent): void => {
      if (this.firstTapHandled || !this.touchEnabled) return;
      this.firstTapHandled = true;
      window.removeEventListener('pointerup', onFirstTouchGesture, true);
      const target = e.target as Element | null;
      if (target?.closest?.('#tc-btn-fullscreen')) return;
      this.requestFullscreenAndLandscape();
    };
    window.addEventListener('pointerup', onFirstTouchGesture, {
      capture: true,
      passive: true,
    });

    window.addEventListener('blur', () => {
      this.releaseAllPointers();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.releaseAllPointers();
      }
    });

    const onViewportChange = (): void => {
      this.touchEnabled = isTouchDeviceOrForced();
      this.updateOrientationState();
      this.updateOverlayVisibility();
      this.scheduleScaleRefresh();
    };

    const onFullscreenChange = (): void => {
      this.syncFullscreenState();
      this.scheduleScaleRefresh();
    };

    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', onViewportChange);
    window.screen?.orientation?.addEventListener?.('change', onViewportChange);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);

    const coarseMq = window.matchMedia?.('(pointer: coarse)');
    coarseMq?.addEventListener?.('change', onViewportChange);
  }

  private scheduleScaleRefresh(): void {
    if (this.resizeRefreshTimer !== null) {
      window.clearTimeout(this.resizeRefreshTimer);
    }
    this.resizeRefreshTimer = window.setTimeout(() => {
      this.resizeRefreshTimer = null;
      this.game?.scale.refresh();
      this.updateBombPlacement();
    }, 80);
  }

  private updateBombPlacement(): void {
    if (!this.rootEl || !this.bombBtn || !this.game?.canvas || !this.gameplayVisible) return;

    const width = this.bombBtn.offsetWidth;
    if (!width) return;

    const topBar = this.rootEl.querySelector<HTMLElement>('.tc-top-bar');
    const inset = topBar ? parseFloat(getComputedStyle(topBar).right) || 10 : 10;
    const gutter = this.rootEl.getBoundingClientRect().right -
      this.game.canvas.getBoundingClientRect().right;
    this.bombBtn.classList.toggle('tc-bomb-in-gutter', gutter >= width + inset + 6);
  }

  private bindGameEvents(game: Phaser.Game): void {
    game.events.on(HUD_EVENTS.MUTE_CHANGED, (muted: boolean) => {
      this.syncMuteState(muted);
      this.updatePauseAudioState(
        soundManager.isSfxMuted(),
        soundManager.isMusicMuted()
      );
    });
    game.events.on(HUD_EVENTS.OVERLAY_STATE_CHANGED, (open: boolean) => {
      this.setModalOverlayOpen(open);
    });
  }

  private bindControlEvents(): void {
    this.bindJoystickEvents();
    this.bindRightZoneEvents();
    this.bindHoldActionButton(this.jumpBtn, 'jumpButton');
    this.bindHoldActionButton(this.fireBtn, 'fireButton');
    this.bindHoldActionButton(this.bombBtn, 'bombButton');
    this.bindUtilityButtons();
  }

  public applyControlScheme(schemeId: ControlSchemeId): void {
    this.releaseAllPointers();
    this.inputModel.setScheme(schemeId);

    const { flags } = getControlSchemeConfig(schemeId);
    if (this.jumpBtn) {
      this.jumpBtn.hidden = !flags.jumpButton;
    }
    if (this.fireBtn) {
      this.fireBtn.hidden = !flags.fireButton;
    }
    if (this.gestureZoneEl) {
      this.gestureZoneEl.hidden = !(flags.rightZoneFire || flags.swipeJump);
    }
    if (this.rootEl) {
      this.rootEl.dataset.scheme = schemeId;
    }
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.controlScheme = schemeId;
    }
    this.updatePauseControlSchemeLabel(schemeId);
  }

  private applyModelSnapshot(
    snapshot: TouchActionSnapshot,
    fxX?: number,
    fxY?: number
  ): void {
    this.jumpBtn?.classList.toggle('is-pressed', snapshot.jumpButtonPressed);
    this.fireBtn?.classList.toggle('is-pressed', snapshot.fireButtonPressed);
    this.bombBtn?.classList.toggle('is-pressed', snapshot.bombButtonPressed);

    if (snapshot.jumpTriggered) {
      inputManager.pressTouchJump();
    } else {
      inputManager.setTouchAction('jump', snapshot.jump);
    }
    inputManager.setTouchAction('shoot', snapshot.shoot);
    inputManager.setTouchAction('bomb', snapshot.bomb);

    if (snapshot.fx && fxX !== undefined && fxY !== undefined) {
      this.spawnGestureFx(snapshot.fx, fxX, fxY);
    }
  }

  private readSafeAreaInsets(): {
    top: number;
    right: number;
    bottom: number;
    left: number;
  } {
    if (!this.rootEl || typeof window === 'undefined') {
      return { top: 0, right: 0, bottom: 0, left: 0 };
    }
    const styles = window.getComputedStyle(this.rootEl);
    const parse = (prop: string): number => {
      const value = Number.parseFloat(styles.getPropertyValue(prop));
      return Number.isFinite(value) && value > 0 ? value : 0;
    };
    return {
      top: parse('--tc-sat'),
      right: parse('--tc-sar'),
      bottom: parse('--tc-sab'),
      left: parse('--tc-sal'),
    };
  }

  private bindJoystickEvents(): void {
    const zone = this.joystickZoneEl;
    if (!zone) return;

    const handleDown = (e: PointerEvent): void => {
      if (
        !this.touchEnabled ||
        !this.gameplayVisible ||
        this.portraitLocked ||
        this.modalOverlayOpen
      ) {
        return;
      }
      const beforeStick = this.inputModel.getSnapshot().stickPointerId;
      if (beforeStick !== null && beforeStick !== e.pointerId) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      soundManager.unlock();

      const snapshot = this.inputModel.handlePointer({
        pointerId: e.pointerId,
        region: 'stick',
        phase: 'down',
      });
      if (snapshot.stickPointerId !== e.pointerId) {
        return;
      }
      try {
        zone.setPointerCapture(e.pointerId);
      } catch {}

      this.stickRadius = computeJoystickRadius(window.innerHeight);
      const insets = this.readSafeAreaInsets();
      const origin = clampJoystickOrigin(
        e.clientX,
        e.clientY,
        window.innerWidth,
        window.innerHeight,
        this.stickRadius + 6,
        insets
      );
      this.stickOriginX = origin.x;
      this.stickOriginY = origin.y;

      if (this.joystickEl) {
        this.joystickEl.style.setProperty(
          '--tc-stick-radius',
          `${this.stickRadius.toFixed(1)}px`
        );
        const left = this.stickOriginX - this.stickRadius;
        const top = this.stickOriginY - this.stickRadius;
        this.joystickEl.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
        this.joystickEl.classList.add('is-active');
      }

      this.applyJoystickPointer(e.clientX, e.clientY);
    };

    const handleMove = (e: PointerEvent): void => {
      if (e.pointerId !== this.inputModel.getSnapshot().stickPointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.applyJoystickPointer(e.clientX, e.clientY);
    };

    const handleRelease = (e: PointerEvent): void => {
      if (e.pointerId !== this.inputModel.getSnapshot().stickPointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.inputModel.handlePointer({
        pointerId: e.pointerId,
        region: 'stick',
        phase: 'up',
      });
      this.clearJoystick();
    };

    zone.addEventListener('pointerdown', handleDown, { passive: false });
    zone.addEventListener('pointermove', handleMove, { passive: false });
    zone.addEventListener('pointerup', handleRelease, { passive: false });
    zone.addEventListener('pointercancel', handleRelease, { passive: false });
    zone.addEventListener('lostpointercapture', handleRelease);
  }

  private applyJoystickPointer(clientX: number, clientY: number): void {
    const sample = computeJoystickState(
      this.stickOriginX,
      this.stickOriginY,
      clientX,
      clientY,
      this.stickRadius
    );
    const { left, right, up, down } = sample.directions;

    inputManager.setTouchDpad(left, right, up, down);

    const engaged = left || right || up || down;
    this.joystickEl?.classList.toggle('is-engaged', engaged);
    this.joystickDirs.left?.classList.toggle('is-lit', left);
    this.joystickDirs.right?.classList.toggle('is-lit', right);
    this.joystickDirs.up?.classList.toggle('is-lit', up);
    this.joystickDirs.down?.classList.toggle('is-lit', down);

    if (this.joystickKnobEl) {
      this.joystickKnobEl.style.transform = `translate3d(${sample.offsetX.toFixed(1)}px, ${sample.offsetY.toFixed(1)}px, 0)`;
    }
  }

  private clearJoystick(): void {
    inputManager.setTouchDpad(false, false, false, false);
    this.joystickEl?.classList.remove('is-active', 'is-engaged');
    this.joystickDirs.left?.classList.remove('is-lit');
    this.joystickDirs.right?.classList.remove('is-lit');
    this.joystickDirs.up?.classList.remove('is-lit');
    this.joystickDirs.down?.classList.remove('is-lit');
    if (this.joystickKnobEl) {
      this.joystickKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
    }
  }

  private bindRightZoneEvents(): void {
    const zone = this.gestureZoneEl;
    if (!zone) return;

    const handleDown = (e: PointerEvent): void => {
      if (
        !this.touchEnabled ||
        !this.gameplayVisible ||
        this.portraitLocked ||
        this.modalOverlayOpen ||
        zone.hidden
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      soundManager.unlock();

      try {
        zone.setPointerCapture(e.pointerId);
      } catch {}

      const snapshot = this.inputModel.handlePointer({
        pointerId: e.pointerId,
        region: 'rightZone',
        phase: 'down',
        x: e.clientX,
        y: e.clientY,
        timeMs: performance.now(),
      });
      this.applyModelSnapshot(snapshot, e.clientX, e.clientY);
    };

    const handleMove = (e: PointerEvent): void => {
      if (zone.hidden) return;
      const snapshot = this.inputModel.handlePointer({
        pointerId: e.pointerId,
        region: 'rightZone',
        phase: 'move',
        x: e.clientX,
        y: e.clientY,
        timeMs: performance.now(),
      });
      if (snapshot.shoot || snapshot.jump) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (snapshot.fx === 'jump' || snapshot.jumpTriggered) {
        this.applyModelSnapshot(snapshot, e.clientX, e.clientY);
      }
    };

    const handleRelease = (e: PointerEvent): void => {
      const snapshot = this.inputModel.handlePointer({
        pointerId: e.pointerId,
        region: 'rightZone',
        phase: 'up',
      });
      this.applyModelSnapshot(snapshot);
    };

    zone.addEventListener('pointerdown', handleDown, { passive: false });
    zone.addEventListener('pointermove', handleMove, { passive: false });
    zone.addEventListener('pointerup', handleRelease, { passive: false });
    zone.addEventListener('pointercancel', handleRelease, { passive: false });
    zone.addEventListener('lostpointercapture', handleRelease);
  }

  private spawnGestureFx(kind: 'ripple' | 'jump', x: number, y: number): void {
    const layer = this.gestureFxEl;
    if (!layer) return;

    while (layer.childElementCount >= 8) {
      layer.firstElementChild?.remove();
    }

    const node = document.createElement('div');
    node.className = kind === 'jump' ? 'tc-fx-jump' : 'tc-fx-ripple';
    node.style.left = `${x.toFixed(1)}px`;
    node.style.top = `${y.toFixed(1)}px`;
    if (kind === 'jump') {
      node.innerHTML =
        '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 4l8 9h-5v7H9v-7H4l8-9z"/></svg>';
    }

    const cleanup = (): void => {
      node.remove();
    };
    node.addEventListener('animationend', cleanup, { once: true });
    window.setTimeout(cleanup, 320);
    layer.appendChild(node);
  }

  private bindHoldActionButton(
    btn: HTMLButtonElement | null,
    region: 'jumpButton' | 'fireButton' | 'bombButton'
  ): void {
    if (!btn) return;

    const handleDown = (e: PointerEvent): void => {
      if (
        !this.touchEnabled ||
        !this.gameplayVisible ||
        this.portraitLocked ||
        this.modalOverlayOpen ||
        btn.hidden
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      soundManager.unlock();

      try {
        btn.setPointerCapture(e.pointerId);
      } catch {}
      const snapshot = this.inputModel.handlePointer({
        pointerId: e.pointerId,
        region,
        phase: 'down',
      });
      this.applyModelSnapshot(snapshot);
    };

    const handleRelease = (e: PointerEvent): void => {
      e.preventDefault();
      e.stopPropagation();
      const snapshot = this.inputModel.handlePointer({
        pointerId: e.pointerId,
        region,
        phase: 'up',
      });
      this.applyModelSnapshot(snapshot);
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
          this.updatePauseAudioState(
            soundManager.isSfxMuted(),
            soundManager.isMusicMuted()
          );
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

    if (this.fullscreenBtn) {
      const btn = this.fullscreenBtn;
      btn.addEventListener(
        'pointerdown',
        (e) => {
          if (this.portraitLocked) return;
          e.preventDefault();
          e.stopPropagation();
          soundManager.unlock();
          btn.classList.add('is-pressed');
          this.toggleFullscreen();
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

  private lockLandscapeOrientation(): void {
    try {
      const orientation = window.screen?.orientation as
        | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
        | undefined;
      if (orientation?.lock) {
        void Promise.resolve(orientation.lock('landscape')).catch(() => {});
      }
    } catch {}
  }

  private requestFullscreenAndLandscape(): void {
    const root = document.documentElement as FullscreenElement;

    try {
      if (getFullscreenElement()) {
        this.lockLandscapeOrientation();
        return;
      }
      const reqFn =
        root.requestFullscreen ??
        root.webkitRequestFullscreen ??
        root.msRequestFullscreen;
      if (reqFn) {
        void Promise.resolve(reqFn.call(root))
          .then(() => {
            this.lockLandscapeOrientation();
          })
          .catch(() => {
            this.lockLandscapeOrientation();
          });
      } else {
        this.lockLandscapeOrientation();
      }
    } catch {
      this.lockLandscapeOrientation();
    }
  }

  private toggleFullscreen(): void {
    if (!supportsFullscreen()) {
      if (isIosDevice() && !isStandaloneDisplay()) {
        this.showIosFullscreenTip();
      }
      return;
    }

    const doc = document as FullscreenDocument;

    try {
      if (getFullscreenElement()) {
        const exitFn =
          doc.exitFullscreen ??
          doc.webkitExitFullscreen ??
          doc.msExitFullscreen;
        if (exitFn) {
          void Promise.resolve(exitFn.call(doc)).catch(() => {});
        }
      } else {
        this.requestFullscreenAndLandscape();
      }
    } catch {}
  }

  private showIosFullscreenTip(): void {
    if (!this.fsTipEl) return;
    const isOtherIosBrowser = /CriOS|FxiOS|OPiOS|EdgiOS/i.test(
      navigator.userAgent || ''
    );
    this.fsTipEl.textContent = isOtherIosBrowser
      ? 'EN IPHONE SIN INSTALARLA NO HAY PANTALLA COMPLETA: ABRI EN SAFARI -> COMPARTIR -> AGREGAR A INICIO'
      : 'EN IPHONE SIN INSTALARLA NO HAY PANTALLA COMPLETA: TOCA COMPARTIR -> AGREGAR A INICIO';
    this.fsTipEl.classList.add('is-visible');
    if (this.fsTipTimer !== null) {
      window.clearTimeout(this.fsTipTimer);
    }
    this.fsTipTimer = window.setTimeout(() => {
      this.hideIosFullscreenTip();
    }, 4500);
  }

  private hideIosFullscreenTip(): void {
    if (this.fsTipTimer !== null) {
      window.clearTimeout(this.fsTipTimer);
      this.fsTipTimer = null;
    }
    this.fsTipEl?.classList.remove('is-visible');
  }

  private syncFullscreenState(): void {
    if (!this.fullscreenBtn || !this.fullscreenIconEl) return;
    const active = Boolean(getFullscreenElement());
    this.fullscreenBtn.classList.toggle('is-fullscreen', active);
    this.fullscreenBtn.setAttribute('aria-pressed', String(active));
    this.fullscreenBtn.setAttribute(
      'aria-label',
      active ? 'Salir de pantalla completa' : 'Pantalla completa'
    );
    this.fullscreenIconEl.innerHTML = active
      ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="square"><path d="M8 3v5H3M16 3v5h5M8 21v-5H3M16 21v-5h5"/></svg>`
      : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="square"><path d="M3 8V3h5M21 8V3h-5M3 16v5h5M21 16v5h-5"/></svg>`;
  }

  private releaseAllPointers(): void {
    this.clearJoystick();
    this.inputModel.reset();
    if (this.gestureFxEl) {
      this.gestureFxEl.innerHTML = '';
    }
    this.jumpBtn?.classList.remove('is-pressed');
    this.fireBtn?.classList.remove('is-pressed');
    this.bombBtn?.classList.remove('is-pressed');
    this.pauseBtn?.classList.remove('is-pressed');
    this.muteBtn?.classList.remove('is-pressed');
    this.fullscreenBtn?.classList.remove('is-pressed');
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
    if (this.rootEl) {
      const enabled = this.touchEnabled && !this.portraitLocked;
      this.rootEl.classList.toggle('tc-enabled', enabled);
      this.rootEl.classList.toggle('tc-gameplay', this.gameplayVisible);
      this.rootEl.classList.toggle('tc-modal-open', this.modalOverlayOpen);
      if (enabled && this.gameplayVisible) this.updateBombPlacement();
    }
    if (this.menuRootEl) {
      const showMenu =
        this.touchEnabled &&
        !this.portraitLocked &&
        this.activeMenuMode !== 'none';
      this.menuRootEl.classList.toggle('is-visible', showMenu);
    }
  }
}

export const touchControls = new TouchControls();
