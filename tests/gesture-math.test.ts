import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SWIPE_UP_MAX_DURATION_MS,
  SWIPE_UP_MIN_DISTANCE_PX,
  createGestureState,
  updateGesture,
} from '../src/ui/gestureMath.ts';

describe('Right-half gesture math', () => {
  it('exports thresholds within the tuned swipe-up bounds', () => {
    assert.ok(
      SWIPE_UP_MIN_DISTANCE_PX >= 28 && SWIPE_UP_MIN_DISTANCE_PX <= 40,
      `expected threshold in [28, 40], got ${SWIPE_UP_MIN_DISTANCE_PX}`
    );
    assert.equal(SWIPE_UP_MAX_DURATION_MS, 250);
  });

  it('treats a quick tap with no movement as shoot only (no jump)', () => {
    const start = createGestureState(640, 260, 1000);
    assert.equal(start.jumpTriggered, false);

    const end = updateGesture(start, 640, 260, 1045);
    assert.equal(end.triggeredJump, false);
    assert.equal(end.state.jumpTriggered, false);
  });

  it('treats a stationary hold as continuous shoot with no jump', () => {
    let state = createGestureState(640, 260, 1000);
    for (const dt of [50, 150, 300, 800, 1500]) {
      const res = updateGesture(state, 640, 260, 1000 + dt);
      assert.equal(res.triggeredJump, false);
      assert.equal(res.state.jumpTriggered, false);
      state = res.state;
    }
  });

  it('triggers jump once on an upward swipe beyond threshold within the time window', () => {
    let state = createGestureState(650, 280, 1000);

    const step1 = updateGesture(state, 652, 262, 1040);
    assert.equal(step1.triggeredJump, false);
    assert.equal(step1.state.jumpTriggered, false);
    state = step1.state;

    const step2 = updateGesture(
      state,
      655,
      280 - SWIPE_UP_MIN_DISTANCE_PX,
      1090
    );
    assert.equal(step2.triggeredJump, true);
    assert.equal(step2.state.jumpTriggered, true);
    state = step2.state;

    // Further upward motion on the same touch must not trigger a second jump
    const step3 = updateGesture(state, 655, 180, 1140);
    assert.equal(step3.triggeredJump, false);
    assert.equal(step3.state.jumpTriggered, true);
  });

  it('does not trigger jump on small finger jitter while shooting', () => {
    let state = createGestureState(620, 240, 1000);
    const jitterSamples: Array<[number, number, number]> = [
      [622, 236, 1020],
      [618, 233, 1045],
      [621, 225, 1080],
      [619, 240 - (SWIPE_UP_MIN_DISTANCE_PX - 1), 1120],
    ];

    for (const [x, y, t] of jitterSamples) {
      const res = updateGesture(state, x, y, t);
      assert.equal(res.triggeredJump, false);
      assert.equal(res.state.jumpTriggered, false);
      state = res.state;
    }
  });

  it('does not trigger jump on a late or slow upward drag outside the time window', () => {
    let state = createGestureState(640, 280, 1000);

    const mid = updateGesture(state, 640, 260, 1200);
    assert.equal(mid.triggeredJump, false);
    state = mid.state;

    const late = updateGesture(
      state,
      640,
      280 - SWIPE_UP_MIN_DISTANCE_PX - 10,
      1000 + SWIPE_UP_MAX_DURATION_MS + 1
    );
    assert.equal(late.triggeredJump, false);
    assert.equal(late.state.jumpTriggered, false);
  });

  it('triggers at the exact time window boundary and ignores mostly-horizontal drags', () => {
    const start = createGestureState(640, 280, 1000);

    // Exact boundary: dt === maxDurationMs, dy === -minDistancePx, dx === 0
    const atBoundary = updateGesture(
      start,
      640,
      280 - SWIPE_UP_MIN_DISTANCE_PX,
      1000 + SWIPE_UP_MAX_DURATION_MS
    );
    assert.equal(atBoundary.triggeredJump, true);

    // Mostly horizontal drag (|dx| >= |dy|) must not trigger jump
    const horizontalRight = updateGesture(start, 720, 240, 1080);
    assert.equal(horizontalRight.triggeredJump, false);

    const horizontalLeft = updateGesture(start, 560, 240, 1080);
    assert.equal(horizontalLeft.triggeredJump, false);

    // Exact 45-degree diagonal (|dx| === |dy|) must not trigger jump (requires |dy| > |dx|)
    const diagonal45 = updateGesture(start, 680, 240, 1080);
    assert.equal(diagonal45.triggeredJump, false);
  });

  it('ignores downward swipes', () => {
    const start = createGestureState(640, 200, 1000);
    const down = updateGesture(start, 640, 280, 1080);
    assert.equal(down.triggeredJump, false);
    assert.equal(down.state.jumpTriggered, false);
  });

  it('tracks independent gesture states concurrently for multitouch pointers', () => {
    // TouchControls stores one GestureState per pointerId in a Map
    let pointerA = createGestureState(600, 260, 1000);
    let pointerB = createGestureState(720, 280, 1120);

    // Pointer A holds stationary (continuous fire) while pointer B swipes up to jump
    const resA1 = updateGesture(pointerA, 602, 258, 1180);
    const resB1 = updateGesture(pointerB, 722, 236, 1180);

    assert.equal(resA1.triggeredJump, false);
    assert.equal(resA1.state.jumpTriggered, false);
    assert.equal(resB1.triggeredJump, true);
    assert.equal(resB1.state.jumpTriggered, true);

    pointerA = resA1.state;
    pointerB = resB1.state;

    // Pointer A still has not jumped; pointer B does not double-trigger
    const resA2 = updateGesture(pointerA, 601, 257, 1300);
    const resB2 = updateGesture(pointerB, 722, 200, 1300);
    assert.equal(resA2.triggeredJump, false);
    assert.equal(resB2.triggeredJump, false);
  });

  it('handles non-finite or out-of-order timestamps safely', () => {
    const start = createGestureState(640, 280, 1000);
    assert.equal(updateGesture(start, NaN, 200, 1050).triggeredJump, false);
    assert.equal(updateGesture(start, 640, Infinity, 1050).triggeredJump, false);
    assert.equal(updateGesture(start, 640, 200, NaN).triggeredJump, false);
    assert.equal(updateGesture(start, 640, 200, 999).triggeredJump, false);
  });
});
