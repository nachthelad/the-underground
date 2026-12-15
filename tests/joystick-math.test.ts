import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  JOYSTICK_DEADZONE_RATIO,
  JOYSTICK_DEFAULT_RADIUS,
  JOYSTICK_MAX_RADIUS,
  JOYSTICK_MIN_RADIUS,
  clampJoystickOrigin,
  computeJoystickRadius,
  computeJoystickState,
} from '../src/ui/joystickMath.ts';

function legacyDirectionMapping(
  dx: number,
  dy: number,
  radius: number
): { left: boolean; right: boolean; up: boolean; down: boolean } {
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

  return { left, right, up, down };
}

describe('Floating joystick math', () => {
  const originX = 120;
  const originY = 220;
  const radius = 50;

  it('maps all 8 directions and neutral accurately from origin and drag', () => {
    const cases: Array<{
      label: string;
      deg: number | null;
      expected: { left: boolean; right: boolean; up: boolean; down: boolean };
    }> = [
      { label: 'neutral', deg: null, expected: { left: false, right: false, up: false, down: false } },
      { label: 'right', deg: 0, expected: { left: false, right: true, up: false, down: false } },
      { label: 'down-right', deg: 45, expected: { left: false, right: true, up: false, down: true } },
      { label: 'down', deg: 90, expected: { left: false, right: false, up: false, down: true } },
      { label: 'down-left', deg: 135, expected: { left: true, right: false, up: false, down: true } },
      { label: 'left', deg: 180, expected: { left: true, right: false, up: false, down: false } },
      { label: 'up-left', deg: -135, expected: { left: true, right: false, up: true, down: false } },
      { label: 'up', deg: -90, expected: { left: false, right: false, up: true, down: false } },
      { label: 'up-right', deg: -45, expected: { left: false, right: true, up: true, down: false } },
    ];

    for (const tc of cases) {
      if (tc.deg === null) {
        const sample = computeJoystickState(originX, originY, originX, originY, radius);
        assert.deepEqual(sample.directions, tc.expected, tc.label);
        assert.equal(sample.magnitude, 0);
        assert.equal(sample.offsetX, 0);
        assert.equal(sample.offsetY, 0);
      } else {
        const rad = (tc.deg * Math.PI) / 180;
        const px = originX + Math.cos(rad) * radius;
        const py = originY + Math.sin(rad) * radius;
        const sample = computeJoystickState(originX, originY, px, py, radius);
        assert.deepEqual(sample.directions, tc.expected, tc.label);
        assert.ok(Math.abs(sample.magnitude - 1) < 1e-9, tc.label);
      }
    }
  });

  it('respects the exact deadzone boundary (radius * 0.16)', () => {
    const deadzone = radius * JOYSTICK_DEADZONE_RATIO;
    assert.equal(deadzone, 8);

    const inside = computeJoystickState(originX, originY, originX + deadzone - 0.5, originY, radius);
    assert.deepEqual(inside.directions, { left: false, right: false, up: false, down: false });
    assert.ok(inside.magnitude > 0 && inside.magnitude < JOYSTICK_DEADZONE_RATIO);

    const onBoundary = computeJoystickState(originX, originY, originX + deadzone, originY, radius);
    assert.deepEqual(onBoundary.directions, { left: false, right: false, up: false, down: false });
    assert.ok(Math.abs(onBoundary.magnitude - JOYSTICK_DEADZONE_RATIO) < 1e-9);

    const outside = computeJoystickState(originX, originY, originX + deadzone + 0.01, originY, radius);
    assert.deepEqual(outside.directions, { left: false, right: true, up: false, down: false });
  });

  it('clamps knob offset magnitude to maxRadius while preserving drag direction', () => {
    const dx = 180;
    const dy = -90;
    const sample = computeJoystickState(originX, originY, originX + dx, originY + dy, radius);

    const clampedLen = Math.hypot(sample.offsetX, sample.offsetY);
    assert.ok(clampedLen <= radius + 1e-9);
    assert.ok(Math.abs(clampedLen - radius) < 1e-9);
    assert.equal(sample.magnitude, 1);

    const inputAngle = Math.atan2(dy, dx);
    const outputAngle = Math.atan2(sample.offsetY, sample.offsetX);
    assert.ok(Math.abs(inputAngle - outputAngle) < 1e-9);
  });

  it('matches legacy applyDpadPointer angle-to-booleans mapping across sectors and overlaps', () => {
    const angles = [
      -180, -179.9, -157.6, -157.5, -157.4, -135, -112.6, -112.5, -112.4,
      -90, -67.6, -67.5, -67.4, -45, -22.6, -22.5, -22.4, 0,
      22.4, 22.5, 22.6, 45, 67.4, 67.5, 67.6, 90,
      112.4, 112.5, 112.6, 135, 157.4, 157.5, 157.6, 179.9, 180,
    ];

    for (const deg of angles) {
      const rad = (deg * Math.PI) / 180;
      const px = originX + Math.cos(rad) * 32;
      const py = originY + Math.sin(rad) * 32;
      const sample = computeJoystickState(originX, originY, px, py, radius);
      const legacy = legacyDirectionMapping(px - originX, py - originY, radius);
      assert.deepEqual(sample.directions, legacy, `angle ${deg} deg`);
    }

    const diagDownRight = computeJoystickState(
      originX,
      originY,
      originX + Math.cos((30 * Math.PI) / 180) * 30,
      originY + Math.sin((30 * Math.PI) / 180) * 30,
      radius
    );
    assert.deepEqual(diagDownRight.directions, { left: false, right: true, up: false, down: true });

    const diagUpLeft = computeJoystickState(
      originX,
      originY,
      originX + Math.cos((-150 * Math.PI) / 180) * 30,
      originY + Math.sin((-150 * Math.PI) / 180) * 30,
      radius
    );
    assert.deepEqual(diagUpLeft.directions, { left: true, right: false, up: true, down: false });
  });

  it('handles zero-distance, negative/zero radius, and NaN/Infinity inputs safely', () => {
    const neutral = {
      offsetX: 0,
      offsetY: 0,
      magnitude: 0,
      directions: { left: false, right: false, up: false, down: false },
    };

    assert.deepEqual(computeJoystickState(10, 20, 10, 20, radius), neutral);
    assert.deepEqual(computeJoystickState(NaN, 0, 50, 0, radius), neutral);
    assert.deepEqual(computeJoystickState(0, Infinity, 50, 0, radius), neutral);
    assert.deepEqual(computeJoystickState(0, 0, -Infinity, 10, radius), neutral);
    assert.deepEqual(computeJoystickState(0, 0, 10, NaN, radius), neutral);
    assert.deepEqual(computeJoystickState(0, 0, 10, 10, 0), neutral);
    assert.deepEqual(computeJoystickState(0, 0, 10, 10, -20), neutral);
    assert.deepEqual(computeJoystickState(0, 0, 10, 10, NaN), neutral);
    assert.deepEqual(computeJoystickState(0, 0, 10, 10, Infinity), neutral);
  });

  it('scales joystick radius cleanly within [44, 52] and clamps origin to safe viewport bounds', () => {
    assert.equal(computeJoystickRadius(280), JOYSTICK_MIN_RADIUS);
    assert.equal(computeJoystickRadius(600), JOYSTICK_MAX_RADIUS);
    assert.equal(computeJoystickRadius(NaN), JOYSTICK_DEFAULT_RADIUS);
    const r390 = computeJoystickRadius(390);
    assert.ok(r390 >= JOYSTICK_MIN_RADIUS && r390 <= JOYSTICK_MAX_RADIUS);

    const clamped = clampJoystickOrigin(10, 385, 844, 390, 48, {
      left: 20,
      bottom: 12,
      top: 0,
      right: 20,
    });
    assert.equal(clamped.x, 68);
    assert.equal(clamped.y, 330);

    const center = clampJoystickOrigin(180, 240, 844, 390, 48, {
      left: 20,
      bottom: 12,
    });
    assert.equal(center.x, 180);
    assert.equal(center.y, 240);
  });
});
