/**
 * Pure, Phaser-free Gamepad API reader and state tracker.
 *
 * Uses W3C Standard Gamepad button indices (shared by Xbox XInput and
 * PlayStation DualShock / DualSense controllers):
 *   - 0 (Xbox A / PS X):        Jump / Confirm
 *   - 2 (Xbox X / PS Square):   Shoot / Auto-Melee
 *   - 1 (Xbox B / PS Circle):   Bomb (Grenade / Sonar) / Back
 *   - 3 (Xbox Y / PS Triangle): Free / Unassigned
 *   - 4 / 5 (LB / RB):          Previous / Next tab in menus
 *   - 8 (Back / Select):        Toggle Mute
 *   - 9 (Start / Options):      Pause / Resume
 *   - 12-15 (D-Pad) + Axes 0/1: Move & Aim
 */

export type GamepadStyle = 'xbox' | 'playstation';

export const GAMEPAD_BUTTON = {
  SOUTH: 0,
  EAST: 1,
  WEST: 2,
  NORTH: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  SELECT: 8,
  START: 9,
  DPAD_UP: 12,
  DPAD_DOWN: 13,
  DPAD_LEFT: 14,
  DPAD_RIGHT: 15,
} as const;

export const GAMEPAD_STICK_DEADZONE = 0.35;
const MENU_REPEAT_DELAY_MS = 340;
const MENU_REPEAT_INTERVAL_MS = 135;

export interface GamepadButtonLike {
  readonly pressed: boolean;
  readonly value?: number;
}

export interface GamepadLike {
  readonly id: string;
  readonly connected: boolean;
  readonly mapping?: string;
  readonly buttons: ReadonlyArray<GamepadButtonLike | null | undefined>;
  readonly axes: ReadonlyArray<number>;
}

export interface GamepadConnectionInfo {
  readonly connected: boolean;
  readonly count: number;
  readonly style: GamepadStyle;
  readonly label: string;
  readonly rawId: string;
}

export interface GamepadRawState {
  readonly connected: boolean;
  readonly left: boolean;
  readonly right: boolean;
  readonly up: boolean;
  readonly down: boolean;
  readonly jump: boolean;
  readonly shoot: boolean;
  readonly bomb: boolean;
  readonly pause: boolean;
  readonly mute: boolean;
  readonly confirm: boolean;
  readonly back: boolean;
  readonly tabPrev: boolean;
  readonly tabNext: boolean;
  readonly anyPressed: boolean;
}

export interface GamepadGameplayState {
  readonly connected: boolean;
  readonly left: boolean;
  readonly right: boolean;
  readonly up: boolean;
  readonly down: boolean;
  readonly jump: boolean;
  readonly jumpJustPressed: boolean;
  readonly shoot: boolean;
  readonly bomb: boolean;
  readonly bombJustPressed: boolean;
  readonly pause: boolean;
  readonly pauseJustPressed: boolean;
  readonly muteJustPressed: boolean;
}

export interface GamepadMenuState {
  readonly connected: boolean;
  readonly up: boolean;
  readonly down: boolean;
  readonly left: boolean;
  readonly right: boolean;
  readonly confirm: boolean;
  readonly back: boolean;
  readonly pause: boolean;
  readonly mute: boolean;
  readonly tabPrev: boolean;
  readonly tabNext: boolean;
  readonly anyPressed: boolean;
}

type RepeatDirection = 'up' | 'down' | 'left' | 'right';

export function detectGamepadStyle(id: string): GamepadStyle {
  if (/xbox|xinput|045e/i.test(id)) {
    return 'xbox';
  }
  if (/playstation|dualshock|dualsense|sony|054c|wireless controller/i.test(id)) {
    return 'playstation';
  }
  return 'xbox';
}

/**
 * Formats a raw browser Gamepad.id string into a clean printable ASCII label
 * compatible with the game's arcade PixelFont.
 */
export function formatGamepadLabel(id: string): string {
  const style = detectGamepadStyle(id);
  const cleaned = id
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

  if (!cleaned) {
    return style === 'playstation' ? 'PLAYSTATION PAD' : 'XBOX CONTROLLER';
  }
  if (/XINPUT|XBOX/i.test(cleaned)) {
    return 'XBOX CONTROLLER';
  }
  if (/DUALSENSE/i.test(cleaned)) {
    return 'DUALSENSE PAD';
  }
  if (/DUALSHOCK|PLAYSTATION|WIRELESS CONTROLLER/i.test(cleaned)) {
    return 'PLAYSTATION PAD';
  }
  return cleaned.length > 22 ? `${cleaned.slice(0, 22).trim()}` : cleaned;
}

function isButtonPressed(
  pad: GamepadLike,
  index: number,
  threshold = 0.5
): boolean {
  const btn = pad.buttons[index];
  if (!btn) return false;
  if (btn.pressed) return true;
  return typeof btn.value === 'number' && btn.value >= threshold;
}

function readAxis(pad: GamepadLike, index: number): number {
  const value = pad.axes[index];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function padHasActivity(pad: GamepadLike, deadzone: number): boolean {
  for (let i = 0; i < pad.buttons.length; i++) {
    if (isButtonPressed(pad, i)) return true;
  }
  return (
    Math.abs(readAxis(pad, 0)) >= deadzone ||
    Math.abs(readAxis(pad, 1)) >= deadzone
  );
}

export function getGamepadConnectionInfo(
  pads: ReadonlyArray<GamepadLike | null | undefined>,
  preferredId?: string | null
): GamepadConnectionInfo {
  const connectedPads = pads.filter(
    (pad): pad is GamepadLike => Boolean(pad && pad.connected)
  );
  if (connectedPads.length === 0) {
    return {
      connected: false,
      count: 0,
      style: 'xbox',
      label: '',
      rawId: '',
    };
  }

  const chosen =
    (preferredId
      ? connectedPads.find((pad) => pad.id === preferredId)
      : undefined) ?? connectedPads[0];

  return {
    connected: true,
    count: connectedPads.length,
    style: detectGamepadStyle(chosen.id),
    label: formatGamepadLabel(chosen.id),
    rawId: chosen.id,
  };
}

/**
 * Merges all connected standard gamepads into a single logical controller state.
 * Merging avoids Windows slot-0 virtual device issues (vJoy/RGB hubs occupying
 * index 0 while the real Xbox controller is on index 1).
 */
export function readGamepadRawState(
  pads: ReadonlyArray<GamepadLike | null | undefined>,
  deadzone = GAMEPAD_STICK_DEADZONE
): GamepadRawState {
  let connected = false;
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let jump = false;
  let shoot = false;
  let bomb = false;
  let pause = false;
  let mute = false;
  let tabPrev = false;
  let tabNext = false;

  for (const pad of pads) {
    if (!pad || !pad.connected) continue;
    connected = true;

    const ax = readAxis(pad, 0);
    const ay = readAxis(pad, 1);

    if (isButtonPressed(pad, GAMEPAD_BUTTON.DPAD_LEFT) || ax <= -deadzone) {
      left = true;
    }
    if (isButtonPressed(pad, GAMEPAD_BUTTON.DPAD_RIGHT) || ax >= deadzone) {
      right = true;
    }
    if (isButtonPressed(pad, GAMEPAD_BUTTON.DPAD_UP) || ay <= -deadzone) {
      up = true;
    }
    if (isButtonPressed(pad, GAMEPAD_BUTTON.DPAD_DOWN) || ay >= deadzone) {
      down = true;
    }

    if (isButtonPressed(pad, GAMEPAD_BUTTON.SOUTH)) jump = true;
    if (isButtonPressed(pad, GAMEPAD_BUTTON.WEST)) shoot = true;
    if (isButtonPressed(pad, GAMEPAD_BUTTON.EAST)) bomb = true;
    if (isButtonPressed(pad, GAMEPAD_BUTTON.START)) pause = true;
    if (isButtonPressed(pad, GAMEPAD_BUTTON.SELECT)) mute = true;
    if (isButtonPressed(pad, GAMEPAD_BUTTON.LB)) tabPrev = true;
    if (isButtonPressed(pad, GAMEPAD_BUTTON.RB)) tabNext = true;
  }

  // Cancel opposing directions cleanly
  if (left && right) {
    left = false;
    right = false;
  }
  if (up && down) {
    up = false;
    down = false;
  }

  const confirm = jump;
  const back = bomb;
  const anyPressed =
    left ||
    right ||
    up ||
    down ||
    jump ||
    shoot ||
    bomb ||
    pause ||
    mute ||
    tabPrev ||
    tabNext;

  return {
    connected,
    left,
    right,
    up,
    down,
    jump,
    shoot,
    bomb,
    pause,
    mute,
    confirm,
    back,
    tabPrev,
    tabNext,
    anyPressed,
  };
}

function createEmptyRaw(): GamepadRawState {
  return {
    connected: false,
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    shoot: false,
    bomb: false,
    pause: false,
    mute: false,
    confirm: false,
    back: false,
    tabPrev: false,
    tabNext: false,
    anyPressed: false,
  };
}

/**
 * Stateful edge-detector with independent gameplay and menu latches so
 * HudScene (pause/menus) and Player/ConvoyScene (gameplay) never steal
 * rising edges from one another.
 */
export class GamepadStateTracker {
  private prevGameplay: GamepadRawState = createEmptyRaw();
  private prevMenu: GamepadRawState = createEmptyRaw();
  private lastActivePadId: string | null = null;
  private readonly dirNextRepeatAt: Record<RepeatDirection, number> = {
    up: 0,
    down: 0,
    left: 0,
    right: 0,
  };

  public getConnectionInfo(
    pads: ReadonlyArray<GamepadLike | null | undefined>
  ): GamepadConnectionInfo {
    this.updateLastActivePad(pads);
    return getGamepadConnectionInfo(pads, this.lastActivePadId);
  }

  public syncGameplayEdges(
    pads: ReadonlyArray<GamepadLike | null | undefined>
  ): void {
    this.prevGameplay = readGamepadRawState(pads);
  }

  public syncMenuEdges(
    pads: ReadonlyArray<GamepadLike | null | undefined>,
    nowMs?: number
  ): void {
    const raw = readGamepadRawState(pads);
    this.prevMenu = raw;
    const nextAt =
      nowMs !== undefined ? nowMs + MENU_REPEAT_DELAY_MS : Number.POSITIVE_INFINITY;
    this.dirNextRepeatAt.up = raw.up ? nextAt : 0;
    this.dirNextRepeatAt.down = raw.down ? nextAt : 0;
    this.dirNextRepeatAt.left = raw.left ? nextAt : 0;
    this.dirNextRepeatAt.right = raw.right ? nextAt : 0;
  }

  public pollGameplay(
    pads: ReadonlyArray<GamepadLike | null | undefined>
  ): GamepadGameplayState {
    this.updateLastActivePad(pads);
    const raw = readGamepadRawState(pads);
    const prev = this.prevGameplay;
    this.prevGameplay = raw;

    return {
      connected: raw.connected,
      left: raw.left,
      right: raw.right,
      up: raw.up,
      down: raw.down,
      jump: raw.jump,
      jumpJustPressed: raw.jump && !prev.jump,
      shoot: raw.shoot,
      bomb: raw.bomb,
      bombJustPressed: raw.bomb && !prev.bomb,
      pause: raw.pause,
      pauseJustPressed: raw.pause && !prev.pause,
      muteJustPressed: raw.mute && !prev.mute,
    };
  }

  public pollMenu(
    pads: ReadonlyArray<GamepadLike | null | undefined>,
    nowMs: number
  ): GamepadMenuState {
    this.updateLastActivePad(pads);
    const raw = readGamepadRawState(pads);
    const prev = this.prevMenu;
    this.prevMenu = raw;

    const up = this.evalRepeatDirection('up', raw.up, prev.up, nowMs);
    const down = this.evalRepeatDirection('down', raw.down, prev.down, nowMs);
    const left = this.evalRepeatDirection('left', raw.left, prev.left, nowMs);
    const right = this.evalRepeatDirection('right', raw.right, prev.right, nowMs);

    return {
      connected: raw.connected,
      up,
      down,
      left,
      right,
      confirm: raw.confirm && !prev.confirm,
      back: raw.back && !prev.back,
      pause: raw.pause && !prev.pause,
      mute: raw.mute && !prev.mute,
      tabPrev: raw.tabPrev && !prev.tabPrev,
      tabNext: raw.tabNext && !prev.tabNext,
      anyPressed: raw.anyPressed,
    };
  }

  private evalRepeatDirection(
    dir: RepeatDirection,
    held: boolean,
    wasHeld: boolean,
    nowMs: number
  ): boolean {
    if (!held) {
      this.dirNextRepeatAt[dir] = 0;
      return false;
    }
    if (!wasHeld) {
      this.dirNextRepeatAt[dir] = nowMs + MENU_REPEAT_DELAY_MS;
      return true;
    }
    if (nowMs >= this.dirNextRepeatAt[dir]) {
      this.dirNextRepeatAt[dir] = nowMs + MENU_REPEAT_INTERVAL_MS;
      return true;
    }
    return false;
  }

  private updateLastActivePad(
    pads: ReadonlyArray<GamepadLike | null | undefined>
  ): void {
    for (const pad of pads) {
      if (pad && pad.connected && padHasActivity(pad, GAMEPAD_STICK_DEADZONE)) {
        this.lastActivePadId = pad.id;
        return;
      }
    }
  }
}

export function readBrowserGamepads(): ReadonlyArray<GamepadLike | null> {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.getGamepads !== 'function'
  ) {
    return [];
  }
  try {
    return Array.from(navigator.getGamepads() ?? []);
  } catch {
    return [];
  }
}

class BrowserGamepadManager {
  private readonly tracker = new GamepadStateTracker();

  public getConnectionInfo(): GamepadConnectionInfo {
    return this.tracker.getConnectionInfo(readBrowserGamepads());
  }

  public isConnected(): boolean {
    return this.getConnectionInfo().connected;
  }

  public pollGameplay(): GamepadGameplayState {
    return this.tracker.pollGameplay(readBrowserGamepads());
  }

  public pollMenu(nowMs: number): GamepadMenuState {
    return this.tracker.pollMenu(readBrowserGamepads(), nowMs);
  }

  public syncGameplayEdges(): void {
    this.tracker.syncGameplayEdges(readBrowserGamepads());
  }

  public syncMenuEdges(nowMs?: number): void {
    this.tracker.syncMenuEdges(readBrowserGamepads(), nowMs);
  }
}

export const gamepadManager = new BrowserGamepadManager();
