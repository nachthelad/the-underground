import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConvoyCombat, type ConvoyEvent } from '../src/systems/convoyCombat.ts';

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
  assert.deepEqual(step(1_499), []);
  assert.deepEqual(expectEvent(step(1_500), 'spawn'), {
    type: 'spawn', kind: 'rifleman', side: 'right', x: 354,
  });
  assert.deepEqual(step(4_900, 0.01), []);
  assert.deepEqual(step(4_900, 0.10, 3), []);
  assert.deepEqual(expectEvent(step(4_900, 0.10, 2), 'spawn'), {
    type: 'spawn', kind: 'rifleman', side: 'left', x: 115,
  });
  assert.deepEqual(step(4_900), []);
  assert.deepEqual(step(4_899), []);
});

test('convoy waves are finite and no two lane warnings overlap', () => {
  const combat = new ConvoyCombat();
  let pending: number | null = null;
  let spawnCount = 0;
  let bombCount = 0;
  const sides = new Set<string>();
  for (let t = 0; t <= 54_000; t += 20) {
    const events = combat.advance(t, Math.min(1, t / 32_000), 0, 126);
    assert.ok(events.length <= 1);
    for (const event of events) {
      if (event.type === 'spawn') {
        assert.equal(pending, null);
        spawnCount += 1;
        sides.add(event.side);
      }
      if (event.type === 'telegraph') {
        assert.equal(pending, null);
        assert.ok(event.impactAt - t >= 800);
        pending = event.id;
      }
      if (event.type === 'impact') {
        assert.equal(event.id, pending);
        pending = null;
        bombCount += 1;
      }
    }
  }
  assert.equal(spawnCount, 8);
  assert.equal(bombCount, 3);
  assert.equal(pending, null);
  assert.deepEqual(sides, new Set(['left', 'right', 'above']));
  assert.deepEqual(combat.advance(100_000, 1, 0, 126), []);
  assert.equal(combat.isPursuitComplete(), true);
});

test('shooting a jet before release removes its pending bomb without ending the pursuit early', () => {
  const combat = new ConvoyCombat();
  const step = (t: number) => combat.advance(t, 1, 0, 100);
  step(0);
  step(1500);
  step(4900);
  expectEvent(step(8700), 'spawn');
  combat.cancelBombardierDrop();
  assert.deepEqual(step(10550), []);
  assert.equal(combat.isPursuitComplete(), false);
  expectEvent(step(12500), 'spawn');
});

test('a marked bomb stays in its original lane and waits for the advancing gameplay clock', () => {
  const combat = new ConvoyCombat();
  const step = (t: number, x: number) => combat.advance(t, 1, 500, x);
  step(0, 520);
  step(1_500, 520);
  step(4_900, 520);
  assert.equal(expectEvent(step(8_700, 520), 'spawn').kind, 'bombardier');
  assert.deepEqual(step(10_549, 520), []);
  const warning = expectEvent(step(10_550, 520), 'telegraph');
  assert.equal(warning.x, 542);
  assert.deepEqual(step(10_550, 700), []);
  assert.deepEqual(step(warning.impactAt - 1, 700), []);
  const impact = expectEvent(step(warning.impactAt, 700), 'impact');
  assert.deepEqual(impact, { ...warning, type: 'impact' });
  assert.deepEqual(step(warning.impactAt, 700), []);
});

test('boarding cancels an outstanding gauntlet blast and the locomotive reopens only after two full warnings', () => {
  const combat = new ConvoyCombat();
  const step = (t: number, x = 192) => combat.advance(t, 1, 0, x);
  step(0);
  step(1_500);
  step(4_900);
  step(8_700);
  const oldHazard = expectEvent(step(10_550), 'telegraph');
  const start = 11_000;
  combat.startLocomotive(start, 380);
  assert.equal(combat.snapshot(start).mode, 'locomotive');
  assert.equal(combat.snapshot(start).coreX, 380);
  assert.deepEqual(step(oldHazard.impactAt), []);
  assert.equal(combat.hitCore(start, 100).accepted, false);
  const first = expectEvent(step(start + 1_050), 'telegraph');
  assert.equal(first.kind, 'bomb');
  assert.notEqual(first.id, oldHazard.id);
  assert.equal(combat.hitCore(start + 1_100, 100).accepted, false);
  assert.deepEqual(step(first.impactAt - 1, 60), []);
  assert.equal(expectEvent(step(first.impactAt, 60), 'impact').x, 192);
  const second = expectEvent(step(first.impactAt + 650, 60), 'telegraph');
  assert.equal(second.kind, 'sweep');
  assert.equal(expectEvent(step(second.impactAt), 'impact').id, second.id);
  const openedAt = second.impactAt + 730;
  expectEvent(step(openedAt), 'coreOpen');
  assert.equal(combat.snapshot(openedAt).coreOpen, true);
  assert.equal(combat.hitCore(openedAt, 0).accepted, false);
  assert.equal(combat.hitCore(openedAt, Infinity).accepted, false);
  assert.deepEqual(combat.hitCore(openedAt, 14), { accepted: true, hp: 14, phase: 2, defeated: false });
  const closedAt = openedAt + 2_800;
  expectEvent(step(closedAt), 'coreClosed');
  assert.equal(combat.hitCore(closedAt, 14).accepted, false);

  const phaseTwo = expectEvent(step(closedAt + 570), 'telegraph');
  assert.equal(phaseTwo.kind, 'sweep');
  assert.equal(phaseTwo.impactAt - (closedAt + 570), 810);
  expectEvent(step(phaseTwo.impactAt), 'impact');
  const finalBomb = expectEvent(step(phaseTwo.impactAt + 570), 'telegraph');
  expectEvent(step(finalBomb.impactAt), 'impact');
  const finalExposure = finalBomb.impactAt + 610;
  expectEvent(step(finalExposure), 'coreOpen');
  assert.deepEqual(combat.hitCore(finalExposure, 500), { accepted: true, hp: 0, phase: 2, defeated: true });
  assert.equal(combat.snapshot(finalExposure).coreOpen, false);
  assert.deepEqual(step(finalExposure + 60_000), []);
  assert.equal(combat.hitCore(finalExposure + 60_000, 20).accepted, false);
  combat.startLocomotive(finalExposure + 60_000, 380);
  assert.equal(combat.snapshot(finalExposure + 60_000).mode, 'defeated');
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
