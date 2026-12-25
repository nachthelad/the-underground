import assert from 'node:assert/strict';
import { it } from 'node:test';
import { STAGE_5 } from '../src/config/citadel.ts';
import { PLAYER_CONFIG as player, GAME_CONFIG } from '../src/config/constants.ts';
import {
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
const floor = GAME_CONFIG.GROUND_Y;
const plan = (hp: number, index: number, x: number) =>
  planAttack(phaseFor(hp, 180), index, x, left, STAGE_5.platforms, floor);

it('keeps the announced attack intact through both armor breaks', () => {
  assert.deepEqual(
    [180, 119, 118, 60, 59].map((hp) => phaseFor(hp, 180)),
    [1, 1, 2, 2, 3],
  );
  for (const hp of [119, 60]) {
    const attack = plan(hp, 1, left + 42);
    const snapshot = structuredClone(attack);
    const next = plan(hp - 1, 0, left + 245);
    assert.notEqual(attack.phase, next.phase);
    assert.ok(Object.isFrozen(attack) && Object.isFrozen(attack.impact));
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
  assert.equal(plan(180, 0, left + 54).impact.y, 182);
  assert.equal(plan(180, 0, left + 150).impact.y, 128);
  assert.equal(plan(180, 0, left + 235).impact.y, floor);
  for (let x = left + 8; x <= left + 472; x++) {
    const a = plan(55, 0, x);
    assert.ok(a.burst && a.mortar);
    assert.ok(a.recovery > plan(180, 1, x).recovery);
    const reach = ((a.warning - 400) * player.CROUCH_MOVE_SPEED) / 1000;
    assert.ok(
      [x - reach, x + reach].some(
        (end) => end >= left + 8 && end <= left + 472 && Math.abs(end - a.impact.x) > BLAST + 11,
      ),
    );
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
    const ram = plan(90, 2, left + 290);
    assert.equal(ram.kind, 'ram');
    assert.ok(((ram.warning - 350) * player.MOVE_SPEED) / 1000 > HOME - STOP + 22);
  }
});
