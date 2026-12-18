import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  ANIM_KEYS,
  ASSET_KEYS,
  IMAGE_ASSETS,
  SPRITESHEET_ASSETS,
} from '../src/config/assets.ts';
import {
  FOUNDRY_CONDENSERS,
  FOUNDRY_CRUCIBLES,
  FOUNDRY_CRYO_VALVES,
  FOUNDRY_GROUND_SEGMENTS,
  FOUNDRY_GROUND_Y,
  FOUNDRY_LAVA_PITS,
  FOUNDRY_LAVA_SURFACE_Y,
  FOUNDRY_MAGMA_HAZARDS,
  FOUNDRY_SECTORS,
  FOUNDRY_SOLID_BRIDGES,
  FOUNDRY_ZONE_LOCKS,
} from '../src/config/foundry.ts';
import { GameClock } from '../src/systems/GameClock.ts';
import {
  CRUCIBLE_TIMING,
  CRYO_TIMING,
  cruciblePhase,
  crucibleStreamBottom,
  crucibleTiltAngle,
  crucibleX,
  foundryZoneTint,
  magmaEruptDurationMs,
  sampleMagmaGeyser,
} from '../src/systems/foundryMath.ts';

const VIEW_WIDTH = 480;
const BOSS_ARENA_LEFT = 4320;

describe('Stage 2 Foundry — mechanics, kinematics & manifest', () => {
  it('places 5 optional Thermal Condensers inside reachable combat zones', () => {
    assert.equal(FOUNDRY_CONDENSERS.length, 5);
    assert.equal(FOUNDRY_ZONE_LOCKS.length, 4);

    // Every locked combat zone contains one shootable condenser well inside viewport
    for (const lockX of FOUNDRY_ZONE_LOCKS) {
      assert.ok(
        FOUNDRY_CONDENSERS.some(
          ([x, y]) => x > lockX + 24 && x < lockX + 456 && y >= 84 && y <= 140
        ),
        `Locked arena at ${lockX} should contain a Thermal Condenser`
      );
    }

    // All 5 condensers sit cleanly above ground-fire clutter and below ceiling
    for (const [x, y] of FOUNDRY_CONDENSERS) {
      assert.ok(x > 100 && x < BOSS_ARENA_LEFT - 100);
      assert.ok(y >= 84 && y <= 140);
    }
  });

  it('keeps hanging crucibles within locked arenas over enemy killzones and pours deterministically across FPS', () => {
    const [zone2Crucible, zone3Crucible, zone4Crucible] = FOUNDRY_CRUCIBLES;
    const z2Lock = FOUNDRY_ZONE_LOCKS[1];
    const z3Lock = FOUNDRY_ZONE_LOCKS[2];
    const z4Lock = FOUNDRY_ZONE_LOCKS[3];

    // All three crucibles stay strictly inside their locked arenas and clear of condensers
    const z2Positions: number[] = [];
    const z3Positions: number[] = [];
    const z4Positions: number[] = [];
    for (let now = 0; now < 7000; now += 16) {
      const x2 = crucibleX(zone2Crucible.x, zone2Crucible.travel, now);
      const x3 = crucibleX(zone3Crucible.x, zone3Crucible.travel, now);
      const x4 = crucibleX(zone4Crucible.x, zone4Crucible.travel, now);
      assert.ok(x2 - 28 >= z2Lock && x2 + 28 <= z2Lock + VIEW_WIDTH);
      assert.ok(x3 - 28 >= z3Lock && x3 + 28 <= z3Lock + VIEW_WIDTH);
      assert.ok(x4 - 28 >= z4Lock && x4 + 28 <= z4Lock + VIEW_WIDTH);
      z2Positions.push(x2);
      z3Positions.push(x3);
      z4Positions.push(x4);
    }

    // Fixed-travel helper stays exact when travel is 0
    assert.equal(crucibleX(3200, 0, 1234), 3200);

    // Crucibles sweep across the right-side enemy engagement & MechWalker zones
    assert.ok(Math.min(...z2Positions) <= z2Lock + 330);
    assert.ok(Math.max(...z2Positions) >= z2Lock + 425);
    assert.ok(Math.min(...z3Positions) <= z3Lock + 380);
    assert.ok(Math.max(...z3Positions) >= z3Lock + 435);
    assert.ok(Math.min(...z4Positions) <= z4Lock + 310);
    assert.ok(Math.max(...z4Positions) >= z4Lock + 410);

    // No Thermal Condenser sits inside a crucible's overhead rail sweep
    for (const c of FOUNDRY_CRUCIBLES) {
      for (const [cx] of FOUNDRY_CONDENSERS) {
        assert.ok(
          Math.abs(cx - c.x) > c.travel + 48,
          `Condenser at x=${cx} crowds crucible at x=${c.x}`
        );
      }
    }

    // Frame-rate independence at 30 / 60 / 120 FPS
    for (const fps of [30, 60, 120]) {
      const clock = new GameClock();
      const dt = 1000 / fps;
      let sawTilt = false;
      let sawPour = false;
      let reachedFloor = false;
      while (clock.now < CRUCIBLE_TIMING.warnMs + CRUCIBLE_TIMING.pourMs + 500) {
        const elapsed = clock.now;
        const phase = cruciblePhase(elapsed);
        if (phase === 'tilting') sawTilt = true;
        if (phase === 'pouring') {
          sawPour = true;
          const bottom = crucibleStreamBottom(
            CRUCIBLE_TIMING.originY,
            elapsed,
            FOUNDRY_GROUND_Y
          );
          if (bottom >= FOUNDRY_GROUND_Y) reachedFloor = true;
        }
        clock.advance(dt);
      }
      assert.ok(sawTilt && sawPour && reachedFloor, `Failed at ${fps} FPS`);
    }

    assert.equal(cruciblePhase(-1), 'idle');
    assert.equal(cruciblePhase(CRUCIBLE_TIMING.warnMs - 1), 'tilting');
    assert.equal(cruciblePhase(CRUCIBLE_TIMING.warnMs), 'pouring');
    assert.equal(
      cruciblePhase(CRUCIBLE_TIMING.warnMs + CRUCIBLE_TIMING.pourMs),
      'spent'
    );
    assert.equal(crucibleTiltAngle(0), 0);
    assert.ok(crucibleTiltAngle(CRUCIBLE_TIMING.warnMs) > 0.5);
  });

  it('places every cryo valve on solid ground covering adjacent geysers and keeps geysers FPS-independent', () => {
    const lavaY = FOUNDRY_LAVA_SURFACE_Y;

    // Every cryo valve stands firmly on a solid ground segment and covers >= 1 geyser
    for (const valve of FOUNDRY_CRYO_VALVES) {
      const onSolidGround = FOUNDRY_GROUND_SEGMENTS.some(
        (seg) => valve.x >= seg.x + 12 && valve.x <= seg.x + seg.width - 12
      );
      assert.ok(onSolidGround, `Cryo valve at x=${valve.x} must sit on solid ground`);

      const covered = FOUNDRY_MAGMA_HAZARDS.filter(
        (g) => Math.abs(g.x - valve.x) <= valve.radius
      );
      assert.ok(
        covered.length >= 1,
        `Cryo valve at x=${valve.x} must cover at least one magma geyser`
      );
    }

    // Every magma geyser sits in a lava pit gap (never inside solid ground or solid bridges)
    // and provides at least 850ms warning before erupting
    for (const geyser of FOUNDRY_MAGMA_HAZARDS) {
      assert.ok(geyser.warnMs >= 850, `Geyser at x=${geyser.x} needs >= 850ms warning`);
      const inLavaPit = FOUNDRY_LAVA_PITS.some(
        (pit) => geyser.x > pit.x && geyser.x < pit.x + pit.width
      );
      assert.ok(inLavaPit, `Geyser at x=${geyser.x} must be inside a lava pit`);

      const clipsSolidBridge = FOUNDRY_SOLID_BRIDGES.some(
        (p) => geyser.x > p.x + 4 && geyser.x < p.x + p.width - 4
      );
      assert.ok(
        !clipsSolidBridge,
        `Geyser at x=${geyser.x} must sit in a gap rather than inside a solid bridge`
      );
    }

    // Exact FPS independence (30/60/120 FPS) and pause invariance
    const sampleDef = FOUNDRY_MAGMA_HAZARDS[0];
    const eruptDur = magmaEruptDurationMs(sampleDef.peakHeight);
    const apexAt = sampleDef.initialDelayMs + sampleDef.warnMs + eruptDur / 2;

    for (const fps of [30, 60, 120]) {
      const clock = new GameClock();
      const dt = 1000 / fps;
      let minOrbY = Infinity;
      while (clock.now < sampleDef.initialDelayMs + sampleDef.warnMs + eruptDur + 200) {
        const s = sampleMagmaGeyser(clock.now, sampleDef, lavaY, 0);
        if (s.phase === 'erupting') {
          minOrbY = Math.min(minOrbY, s.orbY);
        }
        clock.advance(dt);
      }
      const expectedApexY = lavaY + 4 - sampleDef.peakHeight;
      assert.ok(
        Math.abs(minOrbY - expectedApexY) < 4,
        `Apex drift too high at ${fps} FPS: got ${minOrbY}, expected ~${expectedApexY}`
      );
    }

    // Pause invariance: advancing by 0ms keeps identical state
    const frozen = sampleMagmaGeyser(apexAt, sampleDef, lavaY, 0);
    assert.equal(frozen.phase, 'erupting');
    assert.deepEqual(sampleMagmaGeyser(apexAt, sampleDef, lavaY, 0), frozen);

    // Cryo valve suppression cools immediately and guarantees a FULL warnMs window after thaw
    const suppressedUntil = 1500 + CRYO_TIMING.suppressMs;
    assert.equal(
      sampleMagmaGeyser(1500, sampleDef, lavaY, suppressedUntil).phase,
      'cooled'
    );
    assert.equal(
      sampleMagmaGeyser(suppressedUntil - 1, sampleDef, lavaY, suppressedUntil).phase,
      'cooled'
    );
    assert.equal(
      sampleMagmaGeyser(suppressedUntil, sampleDef, lavaY, suppressedUntil).phase,
      'warning'
    );
    assert.equal(
      sampleMagmaGeyser(
        suppressedUntil + sampleDef.warnMs - 1,
        sampleDef,
        lavaY,
        suppressedUntil
      ).phase,
      'warning'
    );
    assert.equal(
      sampleMagmaGeyser(
        suppressedUntil + sampleDef.warnMs + 10,
        sampleDef,
        lavaY,
        suppressedUntil
      ).phase,
      'erupting'
    );
  });

  it('orders foundry sectors progressively and interpolates zone tints cleanly', () => {
    for (let i = 1; i < FOUNDRY_SECTORS.length; i++) {
      assert.ok(FOUNDRY_SECTORS[i].start > FOUNDRY_SECTORS[i - 1].start);
      assert.ok(FOUNDRY_SECTORS[i].sign > FOUNDRY_SECTORS[i - 1].sign);
    }
    assert.equal(foundryZoneTint(0, FOUNDRY_SECTORS), FOUNDRY_SECTORS[0].tint);
    assert.equal(
      foundryZoneTint(4320, FOUNDRY_SECTORS),
      FOUNDRY_SECTORS[FOUNDRY_SECTORS.length - 1].tint
    );
  });

  it('ships every declared foundry PNG at exact native resolution with 100% mapped frames', () => {
    const foundryFiles = [...IMAGE_ASSETS, ...SPRITESHEET_ASSETS].filter((a) =>
      a.path.startsWith('assets/foundry/')
    );
    assert.equal(foundryFiles.length, 23);

    for (const file of foundryFiles) {
      assert.ok(
        Object.values(ASSET_KEYS).includes(file.key),
        `Missing ASSET_KEYS entry for ${file.key}`
      );
      const png = readFileSync(
        new URL(`../public/${file.path}`, import.meta.url)
      );
      const dimensions = [png.readUInt32BE(16), png.readUInt32BE(20)];

      if ('frameWidth' in file) {
        assert.deepEqual(
          dimensions,
          [file.frameWidth * file.expectedFrames, file.frameHeight],
          `Spritesheet dimensions mismatch for ${file.path}`
        );
        const mapped = new Set<number>();
        for (const anim of file.animations) {
          assert.ok(
            Object.values(ANIM_KEYS).some((k) => k === anim.key),
            `Animation key ${anim.key} missing from ANIM_KEYS`
          );
          for (let f = anim.start; f <= anim.end; f++) {
            mapped.add(f);
          }
        }
        assert.deepEqual(
          [...mapped].sort((a, b) => a - b),
          Array.from({ length: file.expectedFrames }, (_, i) => i),
          `Unmapped spritesheet frames in ${file.path}`
        );
      } else {
        assert.deepEqual(
          dimensions,
          [file.width, file.height],
          `Image dimensions mismatch for ${file.path}`
        );
      }
    }
  });
});
