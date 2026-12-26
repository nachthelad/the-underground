import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { it } from 'node:test';
import { STAGE_5, FUEL_SITES, SHELL_SITES } from '../src/config/citadel.ts';
import { STAGE_4 } from '../src/config/abyss.ts';
import { STAGE_1, getStageConfig } from '../src/config/levels.ts';
import { ASSET_KEYS, ANIM_KEYS, IMAGE_ASSETS, SPRITESHEET_ASSETS } from '../src/config/assets.ts';
import { formatStageCode, parseStoredRankingEntry } from '../src/systems/ranking.ts';
import { GameClock } from '../src/systems/GameClock.ts';
import { CitadelTimeline, BARRAGE, shellAt, gustAt, SIGHT_MS, trackAngle, muzzle, sniperAim, crossesBody } from '../src/systems/citadelMath.ts';
import { PLAYER_CONFIG as player } from '../src/config/constants.ts';

it('hands the abyss to the final citadel and retains the fallback stage', () => {
  assert.equal(STAGE_4.nextStageId, 5);
  assert.equal(getStageConfig(5), STAGE_5);
  assert.equal(STAGE_5.nextStageId, null);
  for (const id of [undefined, 0, 3, 6, 99]) assert.equal(getStageConfig(id), STAGE_1);
  assert.equal(STAGE_5.worldWidth, 4800);
  assert.equal(STAGE_5.boss.arenaLeftX, 4320);
  assert.equal(new Set(FUEL_SITES).size, 4);
  assert.equal(STAGE_5.waveZones.filter((z) => z.waves.length).length, 4);
  for (const z of STAGE_5.waveZones)
    for (const e of z.waves.flat()) {
      if (e.kind === 'SNIPER' || e.kind === 'WALL_TURRET')
        assert.ok(
          STAGE_5.platforms.some(
            (p) =>
              p.y === e.y &&
              z.lockScrollX + e.offsetX >= p.x &&
              z.lockScrollX + e.offsetX <= p.x + p.width,
          ),
        );
    }
});

it('freezes spawns and repeating supplies and cancels pending waves on warp', () => {
  const clock = new GameClock();
  const timeline = new CitadelTimeline(clock);
  const seen: number[] = [];
  timeline.schedule(500, () => seen.push(clock.now), 500);
  const wave = timeline.schedule(600, () => assert.fail('cancelled wave spawned'));
  clock.advance(500);
  timeline.update();
  wave.remove();
  for (let frame = 0; frame < 120; frame++) timeline.update();
  assert.deepEqual(seen, [500]);
  clock.advance(500);
  timeline.update();
  assert.deepEqual(seen, [500, 1000]);
});

it('round trips every stored stage and CLEAR', () => {
  for (const n of [1, 2, 3, 4, 5]) {
    const stage = 'ST-' + n;
    assert.equal(formatStageCode(n), stage);
    assert.equal(formatStageCode(n, true), 'CLEAR');
    for (const code of [stage, 'CLEAR'])
      assert.equal(parseStoredRankingEntry({ id: 'run', score: 10, stage: code })?.stage, code);
  }
});

it('samples shells and gusts from paused stage time at 30/60/120 Hz', () => {
  for (const fps of [30, 60, 120]) {
    const clock = new GameClock();
    for (let f = 0; f < fps * 12; f++) {
      const t = clock.advance(1000 / fps);
      const exact = ((f + 1) * 1000) / fps;
      for (let i = 0; i < SHELL_SITES.length; i++) {
        const phase = shellAt(t, i);
        assert.deepEqual(phase, shellAt(exact, i));
        assert.deepEqual(phase, shellAt(clock.advance(0), i));
      }
      assert.equal(gustAt(t, 2800), gustAt(exact, 2800));
    }
  }
  assert.equal(shellAt(0, 0).phase, 'warn');
  assert.equal(shellAt(1300, 0).phase, 'fall');
  assert.equal(shellAt(1510, 0).progress, 0.25);
  assert.equal(shellAt(1720, 0).phase, 'spent');
  assert.equal(shellAt(3100, 0).cycle, 1);
  assert.equal(gustAt(1200, 2800), 'warn');
  assert.equal(gustAt(1300, 2800), 'active');
  assert.equal(gustAt(1300, 4320), 'off');
  assert.ok(
    ((BARRAGE.period - BARRAGE.warning - BARRAGE.flight) * player.CROUCH_MOVE_SPEED) / 1000 > 80,
  );
  for (const ms of Object.values(SIGHT_MS)) {
    assert.ok(ms >= 950);
    assert.ok(((ms - 350) * player.MOVE_SPEED) / 1000 > player.STAND_BODY_W * 3);
  }
});

it('tracks through the angle wrap at the same speed and projects muzzle positions', () => {
  for (const fps of [30, 60, 120]) {
    let angle = Math.PI - 0.5;
    for (let i = 0; i < fps / 5; i++) angle = trackAngle(angle, -Math.PI + 0.6, 1000 / fps);
    assert.ok(Math.abs(angle - Math.PI - 0.3) < 1e-8);
    assert.equal(trackAngle(angle, 0, 0), angle);
    const tip = muzzle(100, 60, angle, 31);
    assert.ok(tip.x < 100 && tip.y < 60);
    assert.ok(Math.abs(Math.hypot(100 - tip.x, 60 - tip.y) - 31) < 1e-8);
  }
});

it('sweeps through the full shell path above and below pass-through platforms', () => {
  for (const y of [128, 182, 238]) {
    const body = { left: 90, right: 110, top: y - 32, bottom: y };
    assert.ok(crossesBody(100, 60, 229, body));
    assert.ok(!crossesBody(130, 60, 229, body));
    assert.ok(!crossesBody(100, 20, 50, body));
  }
});

it('keeps the scope, muzzle and locked tracer collinear on both sides of a perch', () => {
  for (const x of [10, 240, 460]) {
    for (const y of [42, 224]) {
      const { shoulder, tip, angle } = sniperAim(240, 143, x, y);
      assert.ok(Math.abs(Math.hypot(tip.x - shoulder.x, tip.y - shoulder.y) - 34) < 1e-8);
      const hit = muzzle(tip.x, tip.y, angle, Math.hypot(x - tip.x, y - tip.y));
      assert.ok(Math.hypot(hit.x - x, hit.y - y) < 1e-8);
    }
  }
});

it('checks every citadel PNG, manifest key, animation and frame', () => {
  const assets = [...IMAGE_ASSETS, ...SPRITESHEET_ASSETS].filter((a) =>
    a.path.startsWith('assets/citadel/'),
  );
  const dir = new URL('../public/assets/citadel/', import.meta.url);
  assert.equal(assets.length, 22);
  assert.deepEqual(assets.map((a) => a.path.split('/').pop()).sort(), readdirSync(dir).sort());
  for (const a of assets) {
    const png = readFileSync(new URL('../public/' + a.path, import.meta.url));
    assert.ok(Object.values(ASSET_KEYS).includes(a.key));
    const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
    if ('frameWidth' in a) {
      const rows = a.key === ASSET_KEYS.S5_BASTION ? 3 : 1;
      assert.deepEqual(size, [a.expectedFrames / rows * a.frameWidth, rows * a.frameHeight]);
      const frames = [];
      for (const anim of a.animations) {
        assert.ok(Object.values(ANIM_KEYS).some((k) => k === anim.key));
        for (let i = anim.start; i <= anim.end; i++) frames.push(i);
      }
      assert.deepEqual(
        frames,
        Array.from({ length: a.expectedFrames }, (_, i) => i),
      );
    } else assert.deepEqual(size, [a.width, a.height]);
  }
});
