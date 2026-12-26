import assert from 'node:assert/strict';
import { it } from 'node:test';
import { STAGE_5 } from '../src/config/citadel.ts';
import { PLAYER_CONFIG as player } from '../src/config/constants.ts';
import {
  hullPosition,
  cannonMount,
  cannonPose,
  trackFrame,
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

it('registers the bore and recoil at both elevations and restores it before each shell', () => {
  for (const frame of [0, 12]) {
    const angle = frame * 0.06;
    const rested = cannonMount(100, 100, angle, 0);
    assert.equal(rested.frame, frame);
    assert.deepEqual(rested.pivot, { x: 57, y: 45 });
    const kicked = cannonMount(100, 100, angle, 9);
    for (const mount of [rested, kicked]) {
      assert.ok(Math.abs(mount.tip.x + 48 * Math.cos(angle) - mount.pivot.x) < 1e-6);
      assert.ok(Math.abs(mount.tip.y + 48 * Math.sin(angle) - mount.pivot.y) < 1e-6);
    }
    assert.ok(Math.abs(Math.hypot(kicked.tip.x - rested.tip.x, kicked.tip.y - rested.tip.y) - 9) < 1e-6);
  }
  const siege = plan(55, 0, left + 55);
  for (let i = 0; i < siege.targets.length; i++) {
    const time = i * STAGGER_MS;
    assert.equal(cannonPose(siege, time).kick, 0);
    assert.equal(cannonPose(siege, time).angle, 0.72);
    assert.equal(cannonPose(siege, time + 42).kick, 9);
    assert.equal(cannonPose(siege, time + 230).kick, 0);
  }
});

it('samples the gun and track motion at 30/60/120 Hz without drifting through a ram', () => {
  const edge = Math.max(...STAGE_5.platforms.map((p) => p.x + p.width)) - left;
  for (const attack of [plan(55, 0, left + 55), plan(135, 2, left + 80)]) {
    const poses = (fps: number) => {
      const results = [];
      for (let i = 0; i <= fps * 2; i++) {
        const elapsed = i * 1000 / fps;
        const x = hullPosition(attack, elapsed);
        const { angle, kick } = cannonPose(attack, elapsed);
        const mount = cannonMount(x, 238, angle, kick);
        assert.ok(mount.frame >= 0 && mount.frame <= 12);
        assert.ok(mount.tip.x - 5 > edge);
        assert.equal(trackFrame(x), trackFrame(x + 6));
        if (i % (fps / 30) === 0) results.push([mount, trackFrame(x)]);
      }
      return results;
    };
    assert.deepEqual(poses(60), poses(30));
    assert.deepEqual(poses(120), poses(30));
  }
});
