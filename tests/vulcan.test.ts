import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  HURT_KNOCKBACK_DRIFT_PX,
  VULCAN_ARENA_DECKS,
  VULCAN_ARENA_LEFT,
  VULCAN_BANDS,
  VULCAN_PORTS,
  isSafeArenaFooting,
  planVulcanAttack,
  planVulcanColumns,
  safeKnockbackFromX,
  touchesVulcanBand,
  vulcanCoreHit,
} from '../src/entities/vulcanPattern.ts';

// Physics constants matching GAME_CONFIG & PLAYER_CONFIG
const GRAVITY = 820;
const JUMP_VELOCITY = -335;
const MOVE_SPEED = 145;
const STAND_W = 14;
const STAND_H = 28;
const CROUCH_W = 16;
const CROUCH_H = 16;

const LOWER_Y = 204;
const UPPER_Y = 148;
const SOLID_DECKS = VULCAN_ARENA_DECKS.filter((d) => d.solid);

function playerBody(x: number, feetY: number, crouching = false) {
  const halfW = (crouching ? CROUCH_W : STAND_W) / 2;
  const h = crouching ? CROUCH_H : STAND_H;
  return { left: x - halfW, right: x + halfW, top: feetY - h, bottom: feetY };
}

describe('Vulcan-02 — fairness proofs & combat geometry', () => {
  it('commits immutable attack plans before telegraphing and upgrades cleanly in Phase 2', () => {
    for (const enraged of [false, true]) {
      const cycle = [0, 1, 2, 3, 4, 5].map((i) =>
        planVulcanAttack(i, enraged, 4410, LOWER_Y, VULCAN_ARENA_LEFT)
      );
      assert.deepEqual(
        cycle.map((p) => p.kind),
        ['claw', 'fusion_fireballs', 'missile', 'claw', 'fusion_beam', 'missile']
      );
      assert.equal(cycle[1].targetsX.length, enraged ? 4 : 3);
      assert.equal(cycle[2].targetsX.length, enraged ? 4 : 3);
      assert.deepEqual(
        planVulcanAttack(6, enraged, 4410, LOWER_Y, VULCAN_ARENA_LEFT),
        cycle[0]
      );
    }

    // A committed Phase 1 plan is unaffected if boss subsequently crosses 50% HP
    const committed = planVulcanAttack(4, false, 4400, UPPER_Y, VULCAN_ARENA_LEFT);
    const phase2Next = planVulcanAttack(4, true, 4400, UPPER_Y, VULCAN_ARENA_LEFT);
    assert.equal(committed.enraged, false);
    assert.ok(committed.chargeMs > phase2Next.chargeMs);
  });

  it('always leaves the alternate tier completely safe with generous transition margin for claw & beam', () => {
    const jumpRiseToUpperMs =
      ((-JUMP_VELOCITY -
        Math.sqrt(JUMP_VELOCITY ** 2 - 2 * GRAVITY * (LOWER_Y - UPPER_Y))) /
        GRAVITY) *
      1000;
    const dropToLowerMs = Math.sqrt((2 * (LOWER_Y - UPPER_Y)) / GRAVITY) * 1000;

    // Verify player can comfortably jump 56px from Lower (204) to Upper (148)
    assert.ok(jumpRiseToUpperMs < 260);
    assert.ok(dropToLowerMs < 380);

    for (const enraged of [false, true]) {
      for (const turn of [0, 4]) {
        // 0 = claw, 4 = fusion_beam
        const halfH =
          turn === 0 ? VULCAN_BANDS.clawHalfH : VULCAN_BANDS.beamHalfH;

        for (const feetY of [UPPER_Y, LOWER_Y]) {
          const plan = planVulcanAttack(
            turn,
            enraged,
            4400,
            feetY,
            VULCAN_ARENA_LEFT
          );
          const escapeFeetY = feetY === UPPER_Y ? LOWER_Y : UPPER_Y;
          const transitionMs =
            feetY === UPPER_Y ? dropToLowerMs : jumpRiseToUpperMs;

          // Targeted tier hits a stationary player
          assert.ok(
            touchesVulcanBand(
              plan.targetBandY,
              halfH,
              VULCAN_ARENA_LEFT,
              4712,
              playerBody(4400, feetY)
            )
          );

          // Alternate tier is 100% untouched
          assert.ok(
            !touchesVulcanBand(
              plan.targetBandY,
              halfH,
              VULCAN_ARENA_LEFT,
              4712,
              playerBody(4400, escapeFeetY)
            )
          );

          // At least 320ms pure reaction margin BEFORE even starting to jump/drop
          assert.ok(
            plan.chargeMs - transitionMs >= 320,
            `Insufficient reaction margin (${plan.chargeMs - transitionMs}ms) for ${plan.kind}`
          );
        }
      }
    }

    // Upper center drop gap (4422..4478) sits cleanly over solid Lower Left (4328..4476)
    const upperLeft = VULCAN_ARENA_DECKS[2];
    const upperRight = VULCAN_ARENA_DECKS[3];
    const lowerLeft = VULCAN_ARENA_DECKS[0];
    assert.ok(upperLeft.x + upperLeft.width >= lowerLeft.x);
    assert.ok(upperRight.x <= lowerLeft.x + lowerLeft.width + 2);
  });

  it('always leaves a reachable safe refuge on the current solid deck for fireballs & missiles', () => {
    const hazardRadius =
      VULCAN_BANDS.missileBlastRadius + VULCAN_BANDS.playerBlastPadding; // 32px

    for (const enraged of [false, true]) {
      for (const turn of [1, 2]) {
        // 1 = fusion_fireballs, 2 = missile
        const flightMs = turn === 1 ? 920 : 1140;
        for (const deck of SOLID_DECKS) {
          for (let px = deck.x + 8; px <= deck.x + deck.width - 8; px++) {
            const plan = planVulcanAttack(
              turn,
              enraged,
              px,
              deck.y,
              VULCAN_ARENA_LEFT
            );
            const cols = plan.targetsX;

            // Never random clumps: all distinct columns >= 66px apart
            const sorted = [...cols].sort((a, b) => a - b);
            for (let i = 1; i < sorted.length; i++) {
              assert.ok(
                sorted[i] - sorted[i - 1] >= 66,
                `Columns too close (${sorted[i] - sorted[i - 1]}px) at playerX=${px}`
              );
            }

            // Find a safe standing spot on the SAME solid deck (no lava jump required!)
            let minEscapeDist = Infinity;
            for (let sx = deck.x + 8; sx <= deck.x + deck.width - 8; sx++) {
              const safe = cols.every((cx) => Math.abs(sx - cx) > hazardRadius);
              if (safe) {
                minEscapeDist = Math.min(minEscapeDist, Math.abs(sx - px));
              }
            }

            assert.ok(
              Number.isFinite(minEscapeDist),
              `No safe pocket on deck [${deck.x}..${deck.x + deck.width}] at px=${px}`
            );

            const moveMs = (minEscapeDist / MOVE_SPEED) * 1000;
            const totalWarningMs = plan.chargeMs + flightMs;
            assert.ok(
              totalWarningMs - moveMs >= 500,
              `Tight escape (${totalWarningMs - moveMs}ms) at px=${px}`
            );
          }
        }
      }
    }

    // First column always targets player's clamped X to force active repositioning
    const cols = planVulcanColumns(4400, 4, VULCAN_ARENA_LEFT);
    assert.equal(cols[0], 4400);
  });

  it('never knocks the player off a split platform into the lava lake', () => {
    for (const deck of VULCAN_ARENA_DECKS) {
      for (let px = deck.x + 6; px <= deck.x + deck.width - 6; px++) {
        for (const hazardX of [px - 80, px + 80, 4712, 4340]) {
          const safeOrigin = safeKnockbackFromX(
            px,
            deck.y,
            hazardX,
            VULCAN_ARENA_DECKS
          );
          const pushDir = px < safeOrigin ? -1 : 1;
          const landingX = px + pushDir * HURT_KNOCKBACK_DRIFT_PX;

          assert.ok(
            isSafeArenaFooting(landingX, deck.y, VULCAN_ARENA_DECKS),
            `Knockback from ${hazardX} at (${px},${deck.y}) landed unsafe at x=${landingX}`
          );
        }
      }
    }
  });

  it('registers precision x2 critical hits on the central Fusion Reactor Core', () => {
    const coreX = 4712 + VULCAN_PORTS.core.x;
    const coreY = 256 + VULCAN_PORTS.core.y;

    // Direct hit on core center
    assert.ok(vulcanCoreHit(coreX, coreY, { hitX: coreX, hitY: coreY }));
    // Frontal horizontal round aligned with core Y
    assert.ok(
      vulcanCoreHit(coreX, coreY, {
        hitX: coreX - 58,
        hitY: coreY + 4,
        vx: 380,
        vy: 0,
      })
    );
    // High miss over the core (hitting upper missile rack)
    assert.ok(
      !vulcanCoreHit(coreX, coreY, {
        hitX: coreX - 58,
        hitY: coreY - 46,
        vx: 380,
        vy: 0,
      })
    );
    // Retreating shot traveling away from core
    assert.ok(
      !vulcanCoreHit(coreX, coreY, {
        hitX: coreX - 58,
        hitY: coreY,
        vx: -380,
        vy: 0,
      })
    );
  });
});
