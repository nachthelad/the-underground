import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getTerraIdleNextActionAt,
  isActionDue,
  selectNextTerraAttack,
  stepTerraTelegraph,
} from '../src/entities/bossTiming.ts';
import { GameClock } from '../src/systems/GameClock.ts';
import {
  computeTimeBonus,
  getElapsedSeconds,
} from '../src/systems/stageTime.ts';

describe('Pausable GameClock & TerraDreadnought boss timing', () => {
  it('preserves exact remaining telegraph time after a 10s pause', () => {
    const clock = new GameClock();
    const beamChargeMs = 1000;
    const beamActiveMs = 1200;

    // Advance into active combat
    clock.advance(5000);

    // Select the 3rd attack in TerraDreadnought's cycle: beam_charge (index 2)
    const attack = selectNextTerraAttack(clock.now, 2, false, beamChargeMs);
    assert.equal(attack.aiState, 'beam_charge');
    assert.equal(attack.nextActionAt, 6000);

    // Advance 400ms into the 1000ms telegraph -> 600ms remaining
    for (let i = 0; i < 25; i++) {
      clock.advance(16);
    }
    assert.equal(clock.now, 5400);
    assert.equal(
      stepTerraTelegraph('beam_charge', clock.now, attack.nextActionAt, beamActiveMs)
        .transitioned,
      false
    );

    // Simulate a 10,000ms wall-clock pause (scene is paused: update/advance does not run)
    const wallClockBeforePause = 5400;
    const wallClockAfterPause = wallClockBeforePause + 10_000;
    assert.equal(wallClockAfterPause - wallClockBeforePause, 10_000);
    assert.equal(clock.now, 5400);

    // First frame after resume (+16ms): must NOT fire immediately
    clock.advance(16);
    const firstFrame = stepTerraTelegraph(
      'beam_charge',
      clock.now,
      attack.nextActionAt,
      beamActiveMs
    );
    assert.equal(firstFrame.transitioned, false);
    assert.equal(firstFrame.aiState, 'beam_charge');

    // Advance 580ms more (596ms total after resume, 4ms still remaining): must NOT fire yet
    clock.advance(580);
    const almostDue = stepTerraTelegraph(
      'beam_charge',
      clock.now,
      attack.nextActionAt,
      beamActiveMs
    );
    assert.equal(almostDue.transitioned, false);

    // Advance final 4ms (exact 600ms remaining elapsed): transitions to beam_fire
    clock.advance(4);
    const due = stepTerraTelegraph(
      'beam_charge',
      clock.now,
      attack.nextActionAt,
      beamActiveMs
    );
    assert.equal(due.transitioned, true);
    assert.equal(due.aiState, 'beam_fire');
    assert.equal(due.nextActionAt, clock.now + beamActiveMs);
  });

  it('preserves idle cooldown across a 10s continue-screen pause', () => {
    const clock = new GameClock();
    clock.advance(2000);

    const idleEndsAt = getTerraIdleNextActionAt(clock.now, false);
    assert.equal(idleEndsAt, 3220);

    // Advance 500ms (720ms remaining)
    clock.advance(500);
    assert.equal(isActionDue(clock.now, idleEndsAt), false);

    // Pause for 10s (continue screen): clock does not advance
    assert.equal(clock.now, 2500);

    // Resume: 700ms later still not due; 20ms later (exact 720ms remaining) becomes due
    clock.advance(700);
    assert.equal(isActionDue(clock.now, idleEndsAt), false);
    clock.advance(20);
    assert.equal(isActionDue(clock.now, idleEndsAt), true);
  });

  it('ignores non-positive deltas and resets cleanly', () => {
    const clock = new GameClock();
    clock.advance(100);
    clock.advance(0);
    clock.advance(-50);
    assert.equal(clock.now, 100);
    clock.reset();
    assert.equal(clock.now, 0);
  });

  it('freezes both enemy action scheduling and elapsed TIME across a 10s pause', () => {
    const clock = new GameClock();
    clock.advance(12_000);
    assert.equal(getElapsedSeconds(clock.now), 12);

    const dueAt = clock.now + 1_500;
    clock.advance(1_000);
    assert.equal(getElapsedSeconds(clock.now), 13);
    assert.equal(isActionDue(clock.now, dueAt), false);

    const wallBeforePause = clock.now;
    const wallAfterPause = wallBeforePause + 10_000;
    assert.equal(wallAfterPause - wallBeforePause, 10_000);
    assert.equal(clock.now, 13_000);
    assert.equal(getElapsedSeconds(clock.now), 13);
    assert.equal(isActionDue(clock.now, dueAt), false);

    clock.advance(499);
    assert.equal(getElapsedSeconds(clock.now), 13);
    assert.equal(isActionDue(clock.now, dueAt), false);

    clock.advance(1);
    assert.equal(isActionDue(clock.now, dueAt), true);

    clock.advance(500);
    assert.equal(getElapsedSeconds(clock.now), 14);
    assert.equal(computeTimeBonus(clock.now), computeTimeBonus(14_000));
  });
});
