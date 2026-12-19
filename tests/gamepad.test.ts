import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectGamepadStyle,
  formatGamepadLabel,
  GAMEPAD_BUTTON,
  GamepadStateTracker,
  getGamepadConnectionInfo,
  readGamepadRawState,
  type GamepadLike,
} from '../src/systems/gamepad.ts';

function makePad(overrides?: {
  id?: string;
  connected?: boolean;
  pressed?: number[];
  axes?: number[];
}): GamepadLike {
  const pressedSet = new Set(overrides?.pressed ?? []);
  const buttons = Array.from({ length: 16 }, (_, idx) => ({
    pressed: pressedSet.has(idx),
    value: pressedSet.has(idx) ? 1 : 0,
  }));
  return {
    id: overrides?.id ?? 'Xbox 360 Controller (XInput STANDARD GAMEPAD)',
    connected: overrides?.connected ?? true,
    mapping: 'standard',
    buttons,
    axes: overrides?.axes ?? [0, 0, 0, 0],
  };
}

describe('Gamepad mapping (Xbox / PlayStation standard layout)', () => {
  it('maps face buttons, start/select, bumpers, D-pad, and left stick accurately', () => {
    // Bottom face (Xbox A / PS X) -> Jump + Confirm
    const jumpState = readGamepadRawState([
      makePad({ pressed: [GAMEPAD_BUTTON.SOUTH] }),
    ]);
    assert.equal(jumpState.connected, true);
    assert.equal(jumpState.jump, true);
    assert.equal(jumpState.confirm, true);
    assert.equal(jumpState.shoot, false);
    assert.equal(jumpState.bomb, false);

    // Left face (Xbox X / PS Square) -> Shoot
    const shootState = readGamepadRawState([
      makePad({ pressed: [GAMEPAD_BUTTON.WEST] }),
    ]);
    assert.equal(shootState.shoot, true);
    assert.equal(shootState.jump, false);
    assert.equal(shootState.bomb, false);

    // Right face (Xbox B / PS Circle) -> Bomb + Back
    const bombState = readGamepadRawState([
      makePad({ pressed: [GAMEPAD_BUTTON.EAST] }),
    ]);
    assert.equal(bombState.bomb, true);
    assert.equal(bombState.back, true);
    assert.equal(bombState.jump, false);

    // Top face (Xbox Y / PS Triangle) -> Free / Unassigned
    const northState = readGamepadRawState([
      makePad({ pressed: [GAMEPAD_BUTTON.NORTH] }),
    ]);
    assert.equal(northState.jump, false);
    assert.equal(northState.shoot, false);
    assert.equal(northState.bomb, false);
    assert.equal(northState.pause, false);

    // Start -> Pause, Select -> Mute, LB/RB -> Tabs
    const sysState = readGamepadRawState([
      makePad({
        pressed: [
          GAMEPAD_BUTTON.START,
          GAMEPAD_BUTTON.SELECT,
          GAMEPAD_BUTTON.LB,
          GAMEPAD_BUTTON.RB,
        ],
      }),
    ]);
    assert.equal(sysState.pause, true);
    assert.equal(sysState.mute, true);
    assert.equal(sysState.tabPrev, true);
    assert.equal(sysState.tabNext, true);
  });

  it('applies analog stick deadzone and supports D-Pad movement', () => {
    const insideDeadzone = readGamepadRawState([
      makePad({ axes: [0.2, -0.3] }),
    ]);
    assert.equal(insideDeadzone.left, false);
    assert.equal(insideDeadzone.right, false);
    assert.equal(insideDeadzone.up, false);
    assert.equal(insideDeadzone.down, false);

    const stickMove = readGamepadRawState([
      makePad({ axes: [-0.8, 0.7] }),
    ]);
    assert.equal(stickMove.left, true);
    assert.equal(stickMove.down, true);
    assert.equal(stickMove.right, false);
    assert.equal(stickMove.up, false);

    const dpadMove = readGamepadRawState([
      makePad({ pressed: [GAMEPAD_BUTTON.DPAD_RIGHT, GAMEPAD_BUTTON.DPAD_UP] }),
    ]);
    assert.equal(dpadMove.right, true);
    assert.equal(dpadMove.up, true);

    // Opposing directions cancel out cleanly
    const opposing = readGamepadRawState([
      makePad({
        pressed: [GAMEPAD_BUTTON.DPAD_LEFT, GAMEPAD_BUTTON.DPAD_RIGHT],
      }),
    ]);
    assert.equal(opposing.left, false);
    assert.equal(opposing.right, false);
  });

  it('supports controllers in non-zero slots (ignoring idle/phantom slot 0)', () => {
    const idleSlot0 = makePad({ id: 'Virtual Device', pressed: [] });
    const realXboxSlot1 = makePad({
      id: 'Xbox Wireless Controller (STANDARD GAMEPAD)',
      pressed: [GAMEPAD_BUTTON.WEST],
    });

    const tracker = new GamepadStateTracker();
    const gp = tracker.pollGameplay([idleSlot0, realXboxSlot1]);
    assert.equal(gp.connected, true);
    assert.equal(gp.shoot, true);

    const info = tracker.getConnectionInfo([idleSlot0, realXboxSlot1]);
    assert.equal(info.connected, true);
    assert.equal(info.count, 2);
    assert.equal(info.style, 'xbox');
    assert.equal(info.label, 'XBOX CONTROLLER');
  });

  it('keeps gameplay and menu rising edges independent and syncs cleanly on unpause', () => {
    const tracker = new GamepadStateTracker();
    const idle = [makePad()];
    const pressStart = [makePad({ pressed: [GAMEPAD_BUTTON.START] })];
    const pressJump = [makePad({ pressed: [GAMEPAD_BUTTON.SOUTH] })];

    tracker.pollGameplay(idle);
    tracker.pollMenu(idle, 0);

    // Pressing Start fires pauseJustPressed in gameplay AND pause in menu independently
    const gp1 = tracker.pollGameplay(pressStart);
    const menu1 = tracker.pollMenu(pressStart, 16);
    assert.equal(gp1.pauseJustPressed, true);
    assert.equal(menu1.pause, true);

    // Holding Start on next frame does not re-trigger rising edge
    const gp2 = tracker.pollGameplay(pressStart);
    const menu2 = tracker.pollMenu(pressStart, 32);
    assert.equal(gp2.pauseJustPressed, false);
    assert.equal(menu2.pause, false);

    // Confirming RESUME with South (A/X) + calling syncGameplayEdges prevents accidental jump
    const menuConfirm = tracker.pollMenu(pressJump, 48);
    assert.equal(menuConfirm.confirm, true);
    tracker.syncGameplayEdges(pressJump);
    const gpAfterResume = tracker.pollGameplay(pressJump);
    assert.equal(gpAfterResume.jump, true);
    assert.equal(gpAfterResume.jumpJustPressed, false);
  });

  it('handles directional menu auto-repeat with initial delay and interval', () => {
    const tracker = new GamepadStateTracker();
    const holdDown = [makePad({ pressed: [GAMEPAD_BUTTON.DPAD_DOWN] })];

    assert.equal(tracker.pollMenu(holdDown, 100).down, true); // initial press
    assert.equal(tracker.pollMenu(holdDown, 250).down, false); // still within 340ms delay
    assert.equal(tracker.pollMenu(holdDown, 440).down, true); // first repeat (>= 440ms)
    assert.equal(tracker.pollMenu(holdDown, 500).down, false); // within 135ms interval
    assert.equal(tracker.pollMenu(holdDown, 580).down, true); // second repeat (>= 575ms)
  });

  it('detects Xbox vs PlayStation style and outputs PixelFont-safe ASCII labels', () => {
    assert.equal(detectGamepadStyle('Xbox 360 Controller (XInput)'), 'xbox');
    assert.equal(
      detectGamepadStyle('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c)'),
      'playstation'
    );
    assert.equal(
      detectGamepadStyle('Sony Interactive Entertainment Wireless Controller'),
      'playstation'
    );

    const labels = [
      formatGamepadLabel('Xbox 360 Controller (XInput STANDARD GAMEPAD)'),
      formatGamepadLabel('DualSense Wireless Controller (Vendor: 054c)'),
      formatGamepadLabel('Wireless Controller (STANDARD GAMEPAD Vendor: 054c)'),
      formatGamepadLabel('8BitDo Pro 2 — Wired™'),
      formatGamepadLabel(''),
    ];

    for (const lbl of labels) {
      assert.ok(lbl.length > 0 && lbl.length <= 22, `Invalid label length: ${lbl}`);
      assert.match(lbl, /^[\x20-\x7E]+$/, `Non-ASCII label: ${lbl}`);
    }

    assert.equal(getGamepadConnectionInfo([null, undefined]).connected, false);
  });
});
