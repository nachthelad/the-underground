import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CORE_MAX_HP, ConvoyCombat, INCENDIARY_BURN_MS, type ConvoyEvent,
} from '../src/systems/convoyCombat.ts';

function expectEvent<T extends ConvoyEvent['type']>(
  events: ConvoyEvent[],
  type: T
): Extract<ConvoyEvent, { type: T }> {
  assert.equal(events.length, 1);
  assert.equal(events[0].type, type);
  return events[0] as Extract<ConvoyEvent, { type: T }>;
}

test('convoy starts with one ground soldier and waits for room and progression before adding another', () => {
  const combat = new ConvoyCombat();
  const step = (t: number, progress = 1, active = 0) => combat.advance(t, progress, 100, 170, active);
  assert.deepEqual(step(0), []);
  assert.deepEqual(step(1_199), []);
  assert.deepEqual(expectEvent(step(1_200), 'spawn'), {
    type: 'spawn', kind: 'rifleman', side: 'right', x: 354,
  });
  assert.deepEqual(step(3_400, 0.01), []);
  assert.deepEqual(step(3_400, 0.10, 4), []);
  assert.deepEqual(expectEvent(step(3_400, 0.10, 3), 'spawn'), {
    type: 'spawn', kind: 'rifleman', side: 'left', x: 115,
  });
  assert.deepEqual(step(3_400), []);
  assert.deepEqual(step(3_399), []);
});

test('convoy runs two distinct pursuit sectors with finite non-overlapping waves and warnings', () => {
  const combat = new ConvoyCombat();
  let pending: number | null = null;
  let spawnCount = 0;
  let bombCount = 0;
  const sides = new Set<string>();

  const runSector = (startT: number, endT: number) => {
    for (let t = startT; t <= endT; t += 20) {
      const events = combat.advance(t, Math.min(1, (t - startT) / 32_000), 0, 126);
      assert.ok(events.length <= 1);
      for (const event of events) {
        if (event.type === 'spawn') {
          assert.equal(pending, null);
          spawnCount += 1;
          sides.add(event.side);
        }
        if (event.type === 'telegraph') {
          assert.equal(pending, null);
          assert.ok(event.impactAt - t >= 750);
          pending = event.id;
        }
        if (event.type === 'impact') {
          assert.equal(event.id, pending);
          pending = null;
          bombCount += 1;
        }
      }
    }
  };

  // Sector 1 (16 waves, 2 bombardiers)
  runSector(0, 42_000);
  assert.equal(spawnCount, 16);
  assert.equal(bombCount, 2);
  assert.equal(combat.isSectorComplete(), true);
  assert.equal(combat.isPursuitComplete(), false);

  // Transition to Sector 2 (17 waves, 3 bombardiers)
  combat.startSector2(43_000);
  assert.equal(combat.isSectorComplete(), false);
  runSector(43_000, 90_000);
  assert.equal(spawnCount, 33);
  assert.equal(bombCount, 5);
  assert.equal(pending, null);
  assert.deepEqual(sides, new Set(['left', 'right', 'above']));
  assert.equal(combat.isSectorComplete(), true);
  assert.equal(combat.isPursuitComplete(), true);
});

test('shooting a jet before release removes its pending bomb without ending the sector early', () => {
  const combat = new ConvoyCombat();
  const step = (t: number) => combat.advance(t, 1, 0, 100);
  step(0);
  step(1_200);
  step(3_400);
  expectEvent(step(5_800), 'spawn');
  combat.cancelBombardierDrop();
  assert.deepEqual(step(7_650), []);
  assert.equal(combat.isSectorComplete(), false);
  expectEvent(step(8_400), 'spawn');
});

test('a marked bomb stays in its original lane and waits for the advancing gameplay clock', () => {
  const combat = new ConvoyCombat();
  const step = (t: number, x: number) => combat.advance(t, 1, 500, x);
  step(0, 520);
  step(1_200, 520);
  step(3_400, 520);
  assert.equal(expectEvent(step(5_800, 520), 'spawn').kind, 'bombardier');
  assert.deepEqual(step(7_649, 520), []);
  const warning = expectEvent(step(7_650, 520), 'telegraph');
  assert.equal(warning.x, 542);
  assert.deepEqual(step(7_650, 700), []);
  assert.deepEqual(step(warning.impactAt - 1, 700), []);
  const impact = expectEvent(step(warning.impactAt, 700), 'impact');
  assert.deepEqual(impact, { ...warning, type: 'impact' });
  assert.deepEqual(step(warning.impactAt, 700), []);
});

test('the locomotive opens the core after the upper deck fire ends in each phase', () => {
  assert.equal(CORE_MAX_HP, 105);
  const combat = new ConvoyCombat();
  const step = (t: number, x = 192) => combat.advance(t, 1, 0, x);
  step(0);
  step(1_200);
  step(3_400);
  step(5_800);
  const oldHazard = expectEvent(step(7_650), 'telegraph');
  const start = 11_000;
  combat.startLocomotive(start, 380);
  assert.equal(combat.snapshot(start).mode, 'locomotive');
  assert.equal(combat.snapshot(start).coreMaxHp, 105);
  assert.deepEqual(step(oldHazard.impactAt), []);
  assert.equal(combat.hitCore(start, 100).accepted, false);

  const first = expectEvent(step(start + 1_050), 'telegraph');
  assert.equal(first.kind, 'bomb');
  assert.notEqual(first.id, oldHazard.id);
  assert.equal(combat.hitCore(start + 1_100, 100).accepted, false);
  assert.deepEqual(step(first.impactAt - 1, 60), []);
  assert.equal(expectEvent(step(first.impactAt, 60), 'impact').x, 192);

  const second = expectEvent(step(first.impactAt + 620, 60), 'telegraph');
  assert.equal(second.kind, 'incendiary');
  assert.deepEqual(step(second.impactAt - 1), []);
  assert.equal(expectEvent(step(second.impactAt), 'impact').id, second.id);

  const extinguishedAt = second.impactAt + INCENDIARY_BURN_MS;
  assert.deepEqual(step(extinguishedAt - 1), []);
  assert.equal(combat.snapshot(extinguishedAt - 1).coreOpen, false);
  const openedAt = extinguishedAt + 250;
  expectEvent(step(openedAt), 'coreOpen');
  assert.equal(combat.snapshot(openedAt).coreOpen, true);
  assert.equal(combat.hitCore(openedAt, 0).accepted, false);
  assert.equal(combat.hitCore(openedAt, Infinity).accepted, false);
  assert.deepEqual(combat.hitCore(openedAt, 55), {
    accepted: true, hp: 50, phase: 2, defeated: false,
  });

  const closedAt = openedAt + 3_200;
  expectEvent(step(closedAt), 'coreClosed');
  assert.equal(combat.hitCore(closedAt, 20).accepted, false);

  const phaseTwo = expectEvent(step(closedAt + 540), 'telegraph');
  assert.equal(phaseTwo.kind, 'bomb');
  assert.equal(phaseTwo.impactAt - (closedAt + 540), 780);
  expectEvent(step(phaseTwo.impactAt), 'impact');

  const finalBomb = expectEvent(step(phaseTwo.impactAt + 540), 'telegraph');
  assert.equal(finalBomb.kind, 'incendiary');
  assert.equal(finalBomb.impactAt - (phaseTwo.impactAt + 540), 1_200);
  assert.deepEqual(step(finalBomb.impactAt), [
    { ...finalBomb, type: 'impact' },
    { type: 'spawn', kind: 'shield', side: 'support', x: -54 },
  ]);
  assert.deepEqual(step(finalBomb.impactAt), []);

  const finalExposure = finalBomb.impactAt + INCENDIARY_BURN_MS + 250;
  expectEvent(step(finalExposure), 'coreOpen');
  assert.deepEqual(combat.hitCore(finalExposure, 500), {
    accepted: true, hp: 0, phase: 2, defeated: true,
  });
  assert.equal(combat.snapshot(finalExposure).coreOpen, false);
  assert.deepEqual(step(finalExposure + 60_000), []);
});

test('a late update cannot give the player an unannounced boss hit or fast-forward an attack sequence', () => {
  const combat = new ConvoyCombat();
  combat.startLocomotive(0, 380);
  const step = (t: number): ConvoyEvent[] => combat.advance(t, 1, 0, 150);
  const warning = expectEvent(step(20_000), 'telegraph');
  assert.ok(warning.impactAt > 20_000);
  assert.deepEqual(step(20_000), []);
  assert.deepEqual(step(-1), []);
  assert.deepEqual(step(Number.NaN), []);
  assert.equal(expectEvent(step(45_000), 'impact').id, warning.id);
  assert.deepEqual(step(45_000), []);
  assert.equal(combat.snapshot(45_000).coreOpen, false);
});
