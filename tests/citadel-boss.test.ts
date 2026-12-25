import assert from 'node:assert/strict';
import { it } from 'node:test';
import { STAGE_5 } from '../src/config/citadel.ts';
import { PLAYER_CONFIG as player } from '../src/config/constants.ts';
import {
  hullPosition,
  FALL_MS,
  STAGGER_MS,
  phaseFor,
  planAttack,
  ramOffset,
  shieldBlocks,
  GUN_HEIGHT,
  roundsDue,
  BURST_ROUNDS,
  BLAST,
  HOME,
  STOP,
  HALF_WIDTH,
  FAN,
} from '../src/entities/citadelPattern.ts';

const left = STAGE_5.boss.arenaLeftX;
const plan = (hp: number, index: number, x: number) =>
  planAttack(phaseFor(hp, STAGE_5.boss.maxHp), index, x, left);

it('keeps the announced attack intact through both armor breaks', () => {
  assert.deepEqual(
    [270, 179, 178, 90, 89].map((hp) => phaseFor(hp, STAGE_5.boss.maxHp)),
    [1, 1, 2, 2, 3],
  );
  for (const hp of [179, 90]) {
    const attack = plan(hp, 1, left + 42);
    const snapshot = structuredClone(attack);
    const next = plan(hp - 1, 0, left + 245);
    assert.notEqual(attack.phase, next.phase);
    assert.ok(Object.isFrozen(attack) && Object.isFrozen(attack.targets));
    assert.deepEqual(attack, snapshot);
  }
  assert.ok(shieldBlocks(1, false, -52, -48, 200));
  assert.ok(!shieldBlocks(1, false, 52, -48, -200));
  assert.ok(!shieldBlocks(1, false, -4, -101, 0, 200));
  assert.ok(!shieldBlocks(1, true, -52, -48, 200));
  assert.ok(!shieldBlocks(2, false, -52, -48, 200));
});

it('lets crouching players clear the burst and walk out of every siege blast', () => {
  // Real weapon sheets use taller bodies than the procedural fallback.
  assert.ok(GUN_HEIGHT - 5 > Math.max(26, player.CROUCH_BODY_H));
  assert.ok(GUN_HEIGHT - 5 < player.STAND_BODY_H);
  assert.ok(FAN.every((angle) => angle > 0 && angle < Math.PI / 2));
  assert.equal(STAGE_5.boss.maxHp, 270);
  for (const x of [54, 150, 235]) assert.equal(plan(270, 0, left + x).targets[0], left + x);
  for (let x = left + 8; x <= left + 472; x++) {
    for (const hp of [270, 135, 55]) {
      for (let i = 0; i < 5; i++) {
        const a = plan(hp, i, x);
        if (!a.mortar) continue;
        for (const x of a.targets.slice(1)) assert.ok(x < left + hullPosition(a, 0) - 70);
        assert.ok(a.active >= FALL_MS + (a.targets.length - 1) * STAGGER_MS);
        const reach = ((a.warning - 400) * player.CROUCH_MOVE_SPEED) / 1000;
        // A player can stop between blasts before reaching maximum walking distance.
        const steps = Array.from({ length: Math.floor(reach) }, (_, n) => n + 1);
        assert.ok(steps.some((step) => [x - step, x + step].some(
          (end) => end >= left + 8 && end <= left + 472 &&
            a.targets.every((tx) => Math.abs(end - tx) > BLAST + 11),
        )));
      }
    }
  }
});

it('presses forward, returns smoothly and escalates the barrage', () => {
  assert.equal(plan(270, 0, left + 60).targets.length, 2);
  assert.equal(plan(55, 2, left + 60).targets.length, 3);
  assert.ok(plan(55, 0, left + 60).burst);
  assert.equal(plan(55, 0, left + 60).targets.length, 3);
  assert.notDeepEqual(plan(270, 0, left + 60).targets, plan(270, 2, left + 60).targets);
  assert.ok(plan(55, 0, left + 60).recovery < plan(270, 0, left + 60).recovery);
  for (let i = 0; i < 5; i++) {
    const a = plan(55, i, left + 128);
    assert.equal(hullPosition(a, -a.warning), HOME);
    assert.equal(hullPosition(a, a.active + a.recovery), HOME);
    if (a.mortar) assert.ok(hullPosition(a, 0) < HOME);
    for (let ms = -a.warning; ms < a.active + a.recovery; ms += 10)
      assert.ok(hullPosition(a, ms) >= STOP);
  }
});

it('fires exactly six machine gun rounds at every frame rate', () => {
  for (const fps of [30, 60, 120]) {
    let fired = 0;
    const shots: number[] = [];
    for (let frame = 0; frame < fps; frame++) {
      const ms = (frame * 1000) / fps;
      while (fired < roundsDue(ms)) {
        fired++;
        shots.push(ms);
      }
    }
    assert.equal(shots.length, BURST_ROUNDS);
    assert.deepEqual(shots, [0, 100, 200, 300, 400, 500]);
  }
});

it('keeps the ram clear of both scaffolds and leaves time to retreat', () => {
  const edge = Math.max(...STAGE_5.platforms.map((p) => p.x + p.width)) - left;
  assert.ok(STOP - HALF_WIDTH > edge);
  assert.equal(ramOffset(420), STOP);
  assert.equal(ramOffset(1150), HOME);
  for (const fps of [30, 60, 120]) {
    for (let i = 0; i < fps * 1.2; i++) assert.ok(ramOffset((i * 1000) / fps) - HALF_WIDTH > edge);
    const ram = plan(135, 2, left + 290);
    assert.equal(ram.kind, 'ram');
    assert.ok(((ram.warning - 350) * player.MOVE_SPEED) / 1000 > HOME - STOP + 22);
  }
});
