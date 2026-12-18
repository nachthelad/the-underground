import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GameClock } from '../src/systems/GameClock.ts';
import {
  applyStageBonusOnce,
  buildStageTally,
  buildVictoryTally,
  createStageBonusGuard,
  formatElapsedTimeLabel,
  sumTallyLines,
} from '../src/systems/stageTally.ts';
import { computeTimeBonus, getElapsedSeconds } from '../src/systems/stageTime.ts';

describe('Stage tally breakdown and once-only stage bonuses', () => {
  it('builds Stage 1 breakdown without START/OTHER when zero and closes arithmetic', () => {
    const clock = new GameClock();
    clock.advance(13_400);
    const elapsedSeconds = getElapsedSeconds(clock.now);
    const timeBonus = computeTimeBonus(clock.now);

    const tally = buildStageTally({
      startScore: 0,
      killsCount: 12,
      killsScore: 3600,
      bossScore: 5000,
      otherScore: 0,
      elapsedSeconds,
      timeBonus,
      creditsRemaining: 0,
    });

    assert.deepEqual(
      tally.lines.map((l) => l.kind),
      ['kills', 'boss', 'time', 'credits']
    );
    assert.equal(tally.lines[0].label, 'KILLS 12');
    assert.equal(tally.lines[0].points, 3600);
    assert.equal(tally.lines[1].label, 'BOSS');
    assert.equal(tally.lines[1].points, 5000);
    assert.equal(tally.lines[2].label, 'TIME 013S');
    assert.equal(tally.lines[2].points, 6850);
    assert.equal(tally.creditBonus, 0);
    assert.equal(tally.scoreBeforeBonuses, 8600);
    assert.equal(tally.totalScore, 15450);
    assert.equal(sumTallyLines(tally.lines), tally.totalScore);
  });

  it('includes START and OTHER lines when non-zero and closes arithmetic', () => {
    const tally = buildStageTally({
      startScore: 15450,
      killsCount: 7,
      killsScore: 2700,
      bossScore: 8000,
      otherScore: 1250, // e.g. 1 ally (1000) + 1 crate (100) + 1 melee bonus (150)
      elapsedSeconds: 45,
      timeBonus: computeTimeBonus(45_000),
      creditsRemaining: 2,
    });

    assert.deepEqual(
      tally.lines.map((l) => l.kind),
      ['start', 'kills', 'boss', 'other', 'time', 'credits']
    );
    assert.equal(tally.scoreBeforeBonuses, 15450 + 2700 + 8000 + 1250);
    assert.equal(tally.timeBonus, 5250);
    assert.equal(tally.creditBonus, 5000);
    assert.equal(tally.totalScore, 37650);
    assert.equal(sumTallyLines(tally.lines), tally.totalScore);
  });

  for (const credits of [0, 1, 2]) {
    it(`awards 2500 per unused continue with ${credits} left, even after par`, () => {
      const tally = buildStageTally({
        startScore: 0,
        killsCount: 0,
        killsScore: 0,
        bossScore: 5000,
        otherScore: 0,
        elapsedSeconds: 200,
        timeBonus: computeTimeBonus(200_000),
        creditsRemaining: credits,
      });
      assert.deepEqual(tally.lines.at(-1), {
        kind: 'credits',
        label: `CREDIT BONUS x${credits}`,
        points: credits * 2500,
        isBonus: true,
      });
      const guard = createStageBonusGuard(tally.scoreBeforeBonuses);
      const bonus = tally.timeBonus + tally.creditBonus;
      assert.equal(applyStageBonusOnce(guard, bonus), credits * 2500);
      assert.equal(applyStageBonusOnce(guard, bonus), 0);
      assert.equal(guard.score, 5000 + credits * 2500);
      assert.equal(guard.score, tally.totalScore);
      assert.equal(sumTallyLines(tally.lines), tally.totalScore);
    });
  }

  it('includes the last stage credit bonus in the victory total', () => {
    const victory = buildVictoryTally({
      stageScore: 27400,
      rescuedAllies: 2,
      livesRemaining: 3,
      rescueBonusPerAlly: 2000,
      livesBonusPerLife: 10000,
      stageTally: {
        startScore: 15450,
        killsCount: 7,
        killsScore: 2700,
        bossScore: 8000,
        otherScore: 1250,
        elapsedSeconds: 45,
        timeBonus: computeTimeBonus(45_000),
        creditsRemaining: 1,
      },
    });

    assert.deepEqual(
      victory.lines.map((l) => l.kind),
      ['start', 'kills', 'boss', 'other', 'time', 'credits', 'rescue', 'lives']
    );
    assert.equal(victory.stageScoreBeforeBonuses, 27400);
    assert.equal(victory.timeBonus, 5250);
    assert.equal(victory.creditBonus, 2500);
    assert.equal(victory.rescueBonus, 4000);
    assert.equal(victory.livesBonus, 30000);
    assert.equal(victory.totalScore, 27400 + 5250 + 2500 + 4000 + 30000);
    assert.equal(sumTallyLines(victory.lines), victory.totalScore);
  });

  it('keeps VictoryScene tally backward compatible when stageTally is omitted', () => {
    const victory = buildVictoryTally({
      stageScore: 12000,
      rescuedAllies: 1,
      livesRemaining: 2,
      rescueBonusPerAlly: 2000,
      livesBonusPerLife: 10000,
    });

    assert.deepEqual(
      victory.lines.map((l) => l.kind),
      ['stage_score', 'rescue', 'lives']
    );
    assert.equal(victory.timeBonus, 0);
    assert.equal(victory.creditBonus, 0);
    assert.equal(victory.totalScore, 12000 + 2000 + 20000);
    assert.equal(sumTallyLines(victory.lines), victory.totalScore);
  });

  it('applies the time bonus at most once even under repeated double-apply attempts', () => {
    const guard = createStageBonusGuard(8600);
    assert.equal(guard.applied, false);
    assert.equal(guard.score, 8600);

    const first = applyStageBonusOnce(guard, 6850);
    assert.equal(first, 6850);
    assert.equal(guard.applied, true);
    assert.equal(guard.appliedAmount, 6850);
    assert.equal(guard.score, 15450);

    // Double-apply attempt with same bonus
    const second = applyStageBonusOnce(guard, 6850);
    assert.equal(second, 0);
    assert.equal(guard.score, 15450);

    // Triple-apply attempt with a different bonus
    const third = applyStageBonusOnce(guard, 9999);
    assert.equal(third, 0);
    assert.equal(guard.score, 15450);
    assert.equal(guard.appliedAmount, 6850);
  });

  it('locks the guard even when the applied time bonus is 0 (beyond par)', () => {
    const guard = createStageBonusGuard(5000);
    const first = applyStageBonusOnce(guard, computeTimeBonus(200_000));
    assert.equal(first, 0);
    assert.equal(guard.applied, true);
    assert.equal(guard.score, 5000);

    const second = applyStageBonusOnce(guard, 7500);
    assert.equal(second, 0);
    assert.equal(guard.score, 5000);
  });

  it('sanitizes negative and non-finite inputs safely', () => {
    const tally = buildStageTally({
      startScore: Number.NaN,
      killsCount: -3,
      killsScore: Number.POSITIVE_INFINITY,
      bossScore: 5000.9,
      otherScore: -100,
      elapsedSeconds: Number.NaN,
      timeBonus: Number.NEGATIVE_INFINITY,
      creditsRemaining: -1,
    });

    assert.equal(tally.scoreBeforeBonuses, 5000);
    assert.equal(tally.timeBonus, 0);
    assert.equal(tally.totalScore, 5000);
    assert.equal(sumTallyLines(tally.lines), 5000);
    assert.equal(formatElapsedTimeLabel(1234), 'TIME 999S');
    assert.equal(formatElapsedTimeLabel(-5), 'TIME 000S');
  });
});
