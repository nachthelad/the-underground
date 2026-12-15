import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TouchInputModel } from '../src/ui/touchInputModel.ts';

describe('TouchInputModel across control schemes', () => {
  it('supports 3 simultaneous pointers in button-tap (stick + jump button + right-zone fire)', () => {
    const model = new TouchInputModel('button-tap');

    // Finger 1: left joystick
    const s1 = model.handlePointer({ pointerId: 1, region: 'stick', phase: 'down' });
    assert.equal(s1.stickPointerId, 1);
    assert.equal(s1.jump, false);
    assert.equal(s1.shoot, false);

    // Finger 2: hold JUMP button -> jumps, NEVER fires
    const s2 = model.handlePointer({
      pointerId: 2,
      region: 'jumpButton',
      phase: 'down',
    });
    assert.equal(s2.stickPointerId, 1);
    assert.equal(s2.jump, true);
    assert.equal(s2.jumpButtonPressed, true);
    assert.equal(s2.jumpTriggered, true);
    assert.equal(s2.shoot, false);
    assert.equal(s2.fx, null);

    // Finger 3: tap/hold right zone -> fires while stick + jump remain active
    const s3 = model.handlePointer({
      pointerId: 3,
      region: 'rightZone',
      phase: 'down',
      x: 610,
      y: 220,
      timeMs: 1000,
    });
    assert.equal(s3.stickPointerId, 1);
    assert.equal(s3.jump, true);
    assert.equal(s3.jumpTriggered, false);
    assert.equal(s3.shoot, true);
    assert.equal(s3.shootTriggered, true);
    assert.equal(s3.fx, 'ripple');

    // Release fire (finger 3) -> stick + jump stay held
    const s4 = model.handlePointer({
      pointerId: 3,
      region: 'rightZone',
      phase: 'up',
    });
    assert.equal(s4.stickPointerId, 1);
    assert.equal(s4.jump, true);
    assert.equal(s4.shoot, false);

    // Release jump (finger 2) -> stick stays held
    const s5 = model.handlePointer({
      pointerId: 2,
      region: 'jumpButton',
      phase: 'up',
    });
    assert.equal(s5.stickPointerId, 1);
    assert.equal(s5.jump, false);
    assert.equal(s5.jumpButtonPressed, false);

    // Release stick (finger 1) -> everything clear
    const s6 = model.handlePointer({ pointerId: 1, region: 'stick', phase: 'up' });
    assert.equal(s6.stickPointerId, null);
    assert.equal(s6.jump, false);
    assert.equal(s6.shoot, false);
    assert.equal(s6.bomb, false);
  });

  it('never fires on jumpButton or bombButton and disables swipe-jump in button-tap', () => {
    const model = new TouchInputModel('button-tap');

    const bomb = model.handlePointer({
      pointerId: 10,
      region: 'bombButton',
      phase: 'down',
    });
    assert.equal(bomb.bomb, true);
    assert.equal(bomb.bombButtonPressed, true);
    assert.equal(bomb.shoot, false);
    assert.equal(bomb.jump, false);
    model.handlePointer({ pointerId: 10, region: 'bombButton', phase: 'up' });

    // Upward swipe in rightZone must fire only and NEVER jump in button-tap
    const down = model.handlePointer({
      pointerId: 11,
      region: 'rightZone',
      phase: 'down',
      x: 640,
      y: 280,
      timeMs: 1000,
    });
    assert.equal(down.shoot, true);
    assert.equal(down.jump, false);

    const swipe = model.handlePointer({
      pointerId: 11,
      region: 'rightZone',
      phase: 'move',
      x: 642,
      y: 200,
      timeMs: 1080,
    });
    assert.equal(swipe.shoot, true);
    assert.equal(swipe.jump, false);
    assert.equal(swipe.jumpTriggered, false);
    assert.equal(swipe.fx, null);

    // fireButton is inactive in button-tap
    const ignoredFire = model.handlePointer({
      pointerId: 12,
      region: 'fireButton',
      phase: 'down',
    });
    assert.equal(ignoredFire.fireButtonPressed, false);
  });

  it('triggers swipe-up jump and tap/hold fire in gestures scheme', () => {
    const model = new TouchInputModel('gestures');

    // jumpButton/fireButton ignored in gestures
    const ignoredJump = model.handlePointer({
      pointerId: 1,
      region: 'jumpButton',
      phase: 'down',
    });
    assert.equal(ignoredJump.jump, false);
    assert.equal(ignoredJump.jumpButtonPressed, false);

    const down = model.handlePointer({
      pointerId: 2,
      region: 'rightZone',
      phase: 'down',
      x: 650,
      y: 290,
      timeMs: 1000,
    });
    assert.equal(down.shoot, true);
    assert.equal(down.jump, false);
    assert.equal(down.fx, 'ripple');

    const swipe = model.handlePointer({
      pointerId: 2,
      region: 'rightZone',
      phase: 'move',
      x: 652,
      y: 230,
      timeMs: 1060,
    });
    assert.equal(swipe.shoot, true);
    assert.equal(swipe.jump, true);
    assert.equal(swipe.jumpTriggered, true);
    assert.equal(swipe.fx, 'jump');

    const release = model.handlePointer({
      pointerId: 2,
      region: 'rightZone',
      phase: 'up',
    });
    assert.equal(release.shoot, false);
    assert.equal(release.jump, false);
  });

  it('uses dedicated JUMP and FIRE buttons and ignores rightZone in classic scheme', () => {
    const model = new TouchInputModel('classic');

    // Right-zone tap/swipe does nothing in classic
    const zoneTap = model.handlePointer({
      pointerId: 1,
      region: 'rightZone',
      phase: 'down',
      x: 620,
      y: 250,
      timeMs: 1000,
    });
    assert.equal(zoneTap.shoot, false);
    assert.equal(zoneTap.jump, false);
    assert.equal(zoneTap.fx, null);

    const jumpDown = model.handlePointer({
      pointerId: 2,
      region: 'jumpButton',
      phase: 'down',
    });
    assert.equal(jumpDown.jump, true);
    assert.equal(jumpDown.shoot, false);

    const fireDown = model.handlePointer({
      pointerId: 3,
      region: 'fireButton',
      phase: 'down',
    });
    assert.equal(fireDown.jump, true);
    assert.equal(fireDown.shoot, true);
    assert.equal(fireDown.fireButtonPressed, true);

    // Switching scheme clears all held pointers cleanly (no stuck inputs)
    const afterSwitch = model.setScheme('button-tap');
    assert.equal(afterSwitch.schemeId, 'button-tap');
    assert.equal(afterSwitch.stickPointerId, null);
    assert.equal(afterSwitch.jump, false);
    assert.equal(afterSwitch.shoot, false);
    assert.equal(afterSwitch.bomb, false);
    assert.equal(afterSwitch.jumpButtonPressed, false);
    assert.equal(afterSwitch.fireButtonPressed, false);
    assert.equal(afterSwitch.bombButtonPressed, false);
  });
});
