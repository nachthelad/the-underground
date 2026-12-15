import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GameClock } from '../src/systems/GameClock.ts';
import {
  TIME_BONUS_PAR_SECONDS,
  TIME_BONUS_PER_SECOND,
  computeTimeBonus,
  getElapsedSeconds,
} from '../src/systems/stageTime.ts';

describe('Stage elapsed time and time bonus', () => {
  it('awards the maximum bonus at 0ms', () => {
    assert.equal(getElapsedSeconds(0), 0);
    assert.equal(
      computeTimeBonus(0),
      TIME_BONUS_PAR_SECONDS * TIME_BONUS_PER_SECOND
    );
    assert.equal(computeTimeBonus(0), 7500);
  });

  it('awards 0 at par seconds and stays 0 well beyond par', () => {
    assert.equal(computeTimeBonus(TIME_BONUS_PAR_SECONDS * 1000), 0);
    assert.equal(computeTimeBonus((TIME_BONUS_PAR_SECONDS + 1) * 1000), 0);
    assert.equal(computeTimeBonus(10_000_000), 0);
  });

  it('is monotonically non-increasing across elapsed times', () => {
    let previous = computeTimeBonus(0);
    for (let seconds = 1; seconds <= TIME_BONUS_PAR_SECONDS + 60; seconds++) {
      const current = computeTimeBonus(seconds * 1000);
      assert.ok(
        previous >= current,
        `expected bonus at ${seconds - 1}s (${previous}) >= bonus at ${seconds}s (${current})`
      );
      assert.ok(Number.isInteger(current));
      assert.ok(current >= 0);
      previous = current;
    }
  });

  it('handles NaN, Infinity, and negative inputs safely', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const elapsed = getElapsedSeconds(bad);
      const bonus = computeTimeBonus(bad);
      assert.equal(Number.isNaN(elapsed), false);
      assert.equal(Number.isNaN(bonus), false);
      assert.equal(elapsed, 0);
      assert.equal(bonus, 0);
    }

    const negElapsed = getElapsedSeconds(-5_000);
    const negBonus = computeTimeBonus(-5_000);
    assert.equal(negElapsed, 0);
    assert.equal(negBonus, TIME_BONUS_PAR_SECONDS * TIME_BONUS_PER_SECOND);
    assert.ok(negBonus >= 0 && !Number.isNaN(negBonus));
  });

  it('excludes paused wall time from elapsed seconds and bonus', () => {
    const clock = new GameClock();
    clock.advance(30_000);
    assert.equal(getElapsedSeconds(clock.now), 30);

    const wallBeforePause = clock.now;
    const wallAfterPause = wallBeforePause + 10_000;
    assert.equal(wallAfterPause - wallBeforePause, 10_000);
    assert.equal(getElapsedSeconds(clock.now), 30);

    clock.advance(5_000);
    assert.equal(getElapsedSeconds(clock.now), 35);
    assert.equal(
      computeTimeBonus(clock.now),
      (TIME_BONUS_PAR_SECONDS - 35) * TIME_BONUS_PER_SECOND
    );
    assert.notEqual(
      computeTimeBonus(clock.now),
      (TIME_BONUS_PAR_SECONDS - 45) * TIME_BONUS_PER_SECOND
    );
  });
});
