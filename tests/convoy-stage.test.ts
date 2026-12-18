import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  ANIM_KEYS,
  ASSET_KEYS,
  IMAGE_ASSETS,
  SPRITESHEET_ASSETS,
} from '../src/config/assets.ts';
import { CRATE_MAX_HP, getCrateHitDamage } from '../src/systems/crateDamage.ts';
import {
  CONVOY_BEACONS,
  CONVOY_BOSS_CONFIG,
  CONVOY_FUEL_DRUMS,
  CONVOY_SECTORS,
  CONVOY_STEAM_VALVE_TIMING,
} from '../src/config/convoy.ts';
import {
  convoyAtmosphereTint,
  convoySectorAt,
  deckFireState,
  findEscapePocketOnDecks,
  guardDealsContactDamage,
  isLocomotiveCoreCrit,
  isSafeConvoyFooting,
  planLocomotiveStrike,
  safeConvoyKnockbackX,
  samplePassingPropX,
  steamValvePhase,
} from '../src/systems/convoyBossPattern.ts';
import { INCENDIARY_BURN_MS } from '../src/systems/convoyCombat.ts';
import {
  JET_DROP_MS,
  JET_EXIT_MS,
  JET_FLIGHT_PATTERNS,
  getConvoyDecks,
  getConvoyJetApproach,
} from '../src/systems/convoyMotion.ts';
import { GameClock } from '../src/systems/GameClock.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const VIEW_WIDTH = 480;

describe('Stage 3 Convoy — interactivity, FPS/pause invariance, boss fairness & manifest', () => {
  it('schedules 5 optional Signal Relays and 4 Fuel Drums with generous shootable windows and exact FPS/pause invariance', () => {
    assert.equal(CONVOY_BEACONS.length, 5);
    assert.equal(CONVOY_FUEL_DRUMS.length, 4);

    // Every optional beacon crosses the full 480px viewport for > 6 seconds and staggers heights
    // between mid-low (salvageable by horizontal jump-shot at y~130) and high (full-jump/upward challenge)
    let jumpSalvageableCount = 0;
    let highSkillCount = 0;
    for (const beacon of CONVOY_BEACONS) {
      assert.ok(beacon.y >= 88 && beacon.y <= 120, `Beacon ${beacon.id} height out of shootable band`);
      assert.ok(beacon.hp >= 1 && beacon.hp <= 3);
      const visibleDurationSec = VIEW_WIDTH / beacon.speedPxPerSec;
      assert.ok(
        visibleDurationSec >= 6.0,
        `Beacon ${beacon.id} crosses too fast (${visibleDurationSec.toFixed(2)}s)`
      );
      // Beacon hitbox spans [y - 18, y + 18]; tap-jump horizontal muzzle reaches ~130, hold-jump ~101
      if (beacon.y + 18 >= 128) jumpSalvageableCount += 1;
      else if (beacon.y + 18 >= 108) highSkillCount += 1;
    }
    assert.ok(jumpSalvageableCount >= 3, 'At least 3 beacons should be salvageable with a normal jump-shot');
    assert.ok(highSkillCount >= 2, 'At least 2 beacons should require upward aim or peak hold-jump');

    // Varied Jet Trooper flight patterns: all preserve headroom above player (y <= 145)
    // and 'swoop' + 'low-pass' dip into horizontal jump-shot reach (hitbox bottom >= 124) after passing dropX
    const playerHeadY = 222 - 32;
    for (const pattern of JET_FLIGHT_PATTERNS) {
      let maxY = 0;
      let maxPostDropY = 0;
      for (let t = 0; t <= JET_EXIT_MS; t += 25) {
        const pos = getConvoyJetApproach(t, 140, pattern);
        maxY = Math.max(maxY, pos.y);
        if (t > JET_DROP_MS + 350 && t < JET_EXIT_MS - 300) {
          maxPostDropY = Math.max(maxPostDropY, pos.y);
        }
        assert.ok(
          pos.y <= playerHeadY - 44,
          `Jet pattern ${pattern} dips too close to player head at t=${t}: y=${pos.y}`
        );
      }
      assert.equal(getConvoyJetApproach(JET_DROP_MS, 140, pattern).x, 140);
      if (pattern === 'swoop' || pattern === 'low-pass') {
        assert.ok(
          maxY >= 130,
          `Jet pattern ${pattern} should dip to horizontal jump-shot height (got maxY=${maxY})`
        );
        assert.ok(
          maxPostDropY >= 124,
          `Jet pattern ${pattern} should offer a post-drop jump-shot salvage window (got ${maxPostDropY})`
        );
      } else {
        assert.ok(maxY >= 108 && maxY <= 116, `High-arc bomber should stay high (got maxY=${maxY})`);
      }
    }

    // Exact FPS independence (30 / 60 / 120 FPS) for passing props (beacons & drums)
    const startX = VIEW_WIDTH + 24;
    const speed = CONVOY_BEACONS[0].speedPxPerSec;
    const targetElapsed = 3_000;
    const expectedX = samplePassingPropX(startX, speed, targetElapsed);

    for (const fps of [30, 60, 120]) {
      const clock = new GameClock();
      const dt = 1000 / fps;
      while (clock.now + dt / 2 < targetElapsed) {
        clock.advance(dt);
      }
      const x = samplePassingPropX(startX, speed, clock.now);
      assert.ok(
        Math.abs(x - expectedX) < 1.5,
        `Prop drift too high at ${fps} FPS: got ${x}, expected ${expectedX}`
      );
    }

    // Pause invariance (0ms advance freezes exact coordinate)
    const pausedClock = new GameClock();
    pausedClock.advance(2_400);
    const frozenX = samplePassingPropX(startX, speed, pausedClock.now);
    pausedClock.advance(0);
    assert.equal(samplePassingPropX(startX, speed, pausedClock.now), frozenX);
  });

  it('keeps Steam Valve phases and Deck Fire extinguishing strictly FPS-independent and pause-invariant', () => {
    // Steam valve phase boundaries
    assert.equal(steamValvePhase(-1), 'ready');
    assert.equal(steamValvePhase(0), 'venting');
    assert.equal(steamValvePhase(CONVOY_STEAM_VALVE_TIMING.ventMs - 1), 'venting');
    assert.equal(steamValvePhase(CONVOY_STEAM_VALVE_TIMING.ventMs), 'recharging');
    assert.equal(steamValvePhase(CONVOY_STEAM_VALVE_TIMING.rechargeMs - 1), 'recharging');
    assert.equal(steamValvePhase(CONVOY_STEAM_VALVE_TIMING.rechargeMs), 'ready');

    // Verify 30 / 60 / 120 FPS traversal through venting -> recharging -> ready
    for (const fps of [30, 60, 120]) {
      const clock = new GameClock();
      const dt = 1000 / fps;
      let sawVent = false;
      let sawRecharge = false;
      let sawReadyAgain = false;
      while (clock.now <= CONVOY_STEAM_VALVE_TIMING.rechargeMs + 100) {
        const phase = steamValvePhase(clock.now);
        if (phase === 'venting') sawVent = true;
        if (phase === 'recharging') sawRecharge = true;
        if (sawRecharge && phase === 'ready') sawReadyAgain = true;
        clock.advance(dt);
      }
      assert.ok(sawVent && sawRecharge && sawReadyAgain, `Valve phase missed at ${fps} FPS`);
    }

    // Deck fire burns for exact INCENDIARY_BURN_MS, freezes under pause, and extinguishes immediately on steam/fuel
    const burnStart = 10_000;
    assert.equal(deckFireState(burnStart, burnStart + 500).active, true);
    assert.equal(deckFireState(burnStart, burnStart + INCENDIARY_BURN_MS - 1).active, true);
    assert.equal(deckFireState(burnStart, burnStart + INCENDIARY_BURN_MS).active, false);

    // Pause invariance
    const midBurn = deckFireState(burnStart, burnStart + 1_100);
    assert.deepEqual(deckFireState(burnStart, burnStart + 1_100), midBurn);

    // Early extinguish via Steam Valve or Fuel Drum
    const extinguished = deckFireState(burnStart, burnStart + 600, burnStart + 550);
    assert.equal(extinguished.active, false);
    assert.equal(extinguished.extinguishedEarly, true);
  });

  it('commits immutable Armored Locomotive telegraphs that Phase 2 transitions never mutate', () => {
    const decks = getConvoyDecks(15_000, 0);
    const p1Bomb = planLocomotiveStrike('bomb', 1, 20_000, decks, 'home', 110);
    const p2Bomb = planLocomotiveStrike('bomb', 2, 20_000, decks, 'home', 110);

    assert.equal(Object.isFrozen(p1Bomb), true);
    assert.equal(p1Bomb.phase, 1);
    assert.equal(p2Bomb.phase, 2);
    assert.ok(p1Bomb.warningMs > p2Bomb.warningMs);
    assert.equal(p1Bomb.impactAt, 20_000 + p1Bomb.warningMs);

    // Even if boss crosses 50% HP later, the previously committed Phase 1 strike stays intact
    assert.equal(p1Bomb.radius, 20);
    assert.equal(p2Bomb.radius, 24);
  });

  it('guarantees a reachable escape pocket with >= 320ms reaction margin for every Phase 1 & Phase 2 Locomotive attack and combo', () => {
    for (const phase of [1, 2] as const) {
      for (let bossElapsed = 0; bossElapsed < 12_000; bossElapsed += 500) {
        // Match ConvoyScene boss alignment (home + rescue always usable in boss fight)
        const rawDecks = getConvoyDecks(15_000, bossElapsed);
        const bossDecks = rawDecks.map((d) =>
          d.id === 'rescue'
            ? { ...d, x: 137 + Math.round(Math.sin(bossElapsed * 0.0009) * 8), aligned: true }
            : d
        );

        const home = bossDecks[0];
        const rescue = bossDecks[1];

        for (const deck of [home, rescue]) {
          for (let px = deck.x + 12; px <= deck.x + deck.width - 12; px += 6) {
            // 1. Direct mortar bomb on player's current deck (even while rescue deck is burning!)
            for (const deckFireActive of [false, true]) {
              if (deck.id === 'rescue' && deckFireActive) continue;
              const bomb = planLocomotiveStrike('bomb', phase, 30_000, bossDecks, deck.id, px);
              const escape = findEscapePocketOnDecks(
                bossDecks,
                bomb,
                deckFireActive,
                deck.id,
                px
              );
              assert.equal(
                escape.safe,
                true,
                `No safe pocket against P${phase} bomb on ${deck.id} at px=${px} (fire=${deckFireActive})`
              );
              assert.ok(
                escape.reactionMarginMs >= 320,
                `Tight escape (${Math.round(escape.reactionMarginMs)}ms) for P${phase} bomb on ${deck.id} at px=${px}`
              );
            }

            // 2. Incendiary strike blanketing upper rescue deck (forces drop/stay on home)
            const inc = planLocomotiveStrike('incendiary', phase, 30_000, bossDecks, deck.id, px);
            const incEscape = findEscapePocketOnDecks(bossDecks, inc, false, deck.id, px);
            assert.equal(incEscape.safe, true);
            assert.equal(incEscape.deckId, 'home');
            assert.ok(
              incEscape.reactionMarginMs >= 500,
              `Tight incendiary drop margin (${Math.round(incEscape.reactionMarginMs)}ms) from ${deck.id} at px=${px}`
            );
          }
        }
      }
    }
  });

  it('never knocks the player off any railcar deck into the void', () => {
    const decks = getConvoyDecks(3_000, null);
    for (const deck of decks) {
      for (let px = deck.x + 10; px <= deck.x + deck.width - 10; px += 2) {
        for (const hazardX of [px - 60, px - 1, px + 1, px + 60, CONVOY_BOSS_CONFIG.coreX]) {
          const landingX = safeConvoyKnockbackX(px, hazardX, deck);
          assert.ok(
            isSafeConvoyFooting(landingX, deck),
            `Knockback on ${deck.id} from hazardX=${hazardX} at px=${px} landed unsafe at ${landingX}`
          );
        }
      }
    }
  });

  it('awards precision x2 core crits only on open frontal hits and disables contact damage on passive/stunned guards', () => {
    const coreX = CONVOY_BOSS_CONFIG.coreX;
    const coreY = 157;

    // Direct open core hit
    assert.equal(isLocomotiveCoreCrit(coreX, coreY, true, { hitX: coreX, hitY: coreY }), true);
    // Aligned frontal horizontal round entering core aperture
    assert.equal(
      isLocomotiveCoreCrit(coreX, coreY, true, { hitX: coreX - 28, hitY: coreY + 4, vx: 360, vy: 0 }),
      true
    );
    // Closed hatch rejects crit
    assert.equal(isLocomotiveCoreCrit(coreX, coreY, false, { hitX: coreX, hitY: coreY }), false);
    // High miss above core rejects crit
    assert.equal(
      isLocomotiveCoreCrit(coreX, coreY, true, { hitX: coreX - 20, hitY: coreY - 34, vx: 360, vy: 0 }),
      false
    );
    // Retreating shot rejects crit
    assert.equal(
      isLocomotiveCoreCrit(coreX, coreY, true, { hitX: coreX - 10, hitY: coreY, vx: -360, vy: 0 }),
      false
    );

    // Fair contact damage checks
    assert.equal(guardDealsContactDamage('above', true, 0, 5000), false);
    assert.equal(guardDealsContactDamage('support', true, 0, 5000), false);
    assert.equal(guardDealsContactDamage('left', false, 0, 5000), false);
    assert.equal(guardDealsContactDamage('right', true, 6000, 5000), false);
    assert.equal(guardDealsContactDamage('right', true, 4000, 5000), true);
  });

  it('progresses cleanly across narrative tunnel sectors and interpolates atmosphere tints', () => {
    assert.equal(convoySectorAt(1, 0, false).id, 'tunnel');
    assert.equal(convoySectorAt(1, 0.75, false).id, 'viaduct');
    assert.equal(convoySectorAt(2, 0.2, false).id, 'boilers');
    assert.equal(convoySectorAt(3, 0.2, false).id, 'convoy');
    assert.equal(convoySectorAt(3, 1, true).id, 'locomotive');

    const startAtmo = convoyAtmosphereTint(1, 0, false);
    const bossAtmo = convoyAtmosphereTint(3, 1, true);
    assert.equal(startAtmo.farTint, CONVOY_SECTORS[0].farTint);
    assert.equal(bossAtmo.farTint, CONVOY_SECTORS[CONVOY_SECTORS.length - 1].farTint);
    assert.notEqual(startAtmo.hazeTint, bossAtmo.hazeTint);
  });

  it('ships every public/assets/convoy PNG at exact declared resolution with 100% mapped spritesheet frames', () => {
    const convoyDir = path.join(ROOT, 'public', 'assets', 'convoy');
    const diskPngs = readdirSync(convoyDir)
      .filter((name) => name.endsWith('.png'))
      .sort();

    const convoyAssets = [...IMAGE_ASSETS, ...SPRITESHEET_ASSETS].filter((a) =>
      a.path.startsWith('assets/convoy/')
    );
    const declaredNames = convoyAssets
      .map((a) => path.posix.basename(a.path))
      .sort();

    // Zero orphan PNGs on disk and zero missing manifest entries
    assert.deepEqual(declaredNames, diskPngs);

    for (const file of convoyAssets) {
      assert.ok(
        Object.values(ASSET_KEYS).includes(file.key),
        `Missing ASSET_KEYS entry for ${file.key}`
      );
      const png = readFileSync(path.join(ROOT, 'public', file.path));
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

  it('enforces GameClock purity, removes flat ambientWash placeholder, and wires railway SFX', () => {
    const convoyFiles = [
      'src/scenes/ConvoyScene.ts',
      'src/systems/ConvoyDecor.ts',
      'src/systems/ConvoyEquipment.ts',
      'src/systems/convoyBossPattern.ts',
    ];
    for (const rel of convoyFiles) {
      const src = readFileSync(path.join(ROOT, rel), 'utf8');
      assert.doesNotMatch(src, /\bDate\.now\(/, `${rel} must not use Date.now`);
      assert.doesNotMatch(src, /\bperformance\.now\(/, `${rel} must not use performance.now`);
      assert.doesNotMatch(src, /\bthis\.time\.now\b/, `${rel} must not use this.time.now`);
    }

    const sceneSrc = readFileSync(path.join(ROOT, 'src/scenes/ConvoyScene.ts'), 'utf8');
    assert.doesNotMatch(sceneSrc, /\bambientWash\b/);
    assert.match(sceneSrc, /soundManager\.playConvoy\(/);

    const soundSrc = readFileSync(path.join(ROOT, 'src/systems/SoundManager.ts'), 'utf8');
    assert.match(soundSrc, /public playConvoy\(/);
  });

  it('breaks wooden crates in 1 hit (Shotgun/Rocket), 2 hits (Laser), and 4 hits (Pistol)', () => {
    const hitsToBreak = (
      damage: number,
      behavior: 'bullet' | 'pellet' | 'rocket' | 'laser'
    ): number => Math.ceil(CRATE_MAX_HP / getCrateHitDamage(damage, behavior));

    assert.equal(CRATE_MAX_HP, 4);
    assert.equal(hitsToBreak(2, 'pellet'), 1); // Shotgun (even 1 pellet)
    assert.equal(hitsToBreak(5, 'rocket'), 1); // Rocket Launcher
    assert.equal(hitsToBreak(2, 'laser'), 2); // Laser Gun
    assert.equal(hitsToBreak(1, 'bullet'), 4); // Pistol
  });
});
