import {
  CONVOY_BOSS_CONFIG,
  CONVOY_SECTORS,
  CONVOY_STEAM_VALVE_TIMING,
  type ConvoySectorDef,
} from '../config/convoy.ts';
import { INCENDIARY_BURN_MS, type ConvoyHazardKind, type ConvoyPhase } from './convoyCombat.ts';
import type { ConvoyDeck, ConvoyDeckId } from './convoyMotion.ts';

export const CONVOY_PLAYER_MOVE_SPEED = 145;
export const CONVOY_HURT_KNOCKBACK_PX = 24;
export const CONVOY_DECK_EDGE_MARGIN = 10;

export const LOCOMOTIVE_PHASE_TIMING = {
  1: { bombWarnMs: 920, incendiaryWarnMs: 1_200, bombRadius: 20 },
  2: { bombWarnMs: 780, incendiaryWarnMs: 1_200, bombRadius: 24 },
} as const;

export interface CommittedLocomotiveStrike {
  readonly kind: ConvoyHazardKind;
  readonly phase: ConvoyPhase;
  readonly deckId: ConvoyDeckId;
  readonly offset: number;
  readonly radius: number;
  readonly warningMs: number;
  readonly impactAt: number;
}

export interface CoreHitQuery {
  readonly hitX: number;
  readonly hitY: number;
  readonly vx?: number;
  readonly vy?: number;
}

export interface EscapePocketResult {
  readonly safe: boolean;
  readonly deckId: ConvoyDeckId | null;
  readonly safeX: number;
  readonly escapeDistPx: number;
  readonly travelMs: number;
  readonly reactionMarginMs: number;
}

export type SteamValvePhase = 'ready' | 'venting' | 'recharging';

export interface DeckFireStatus {
  readonly active: boolean;
  readonly extinguishedEarly: boolean;
  readonly remainingMs: number;
  readonly fade: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function lerpHex(from: number, to: number, t: number): number {
  const k = clamp(t, 0, 1);
  const lerpChannel = (shift: number): number =>
    Math.round(((from >> shift) & 255) + (((to >> shift) & 255) - ((from >> shift) & 255)) * k);
  return (lerpChannel(16) << 16) | (lerpChannel(8) << 8) | lerpChannel(0);
}

/**
 * Resolves the active narrative Convoy sector definition for progressive visuals & signage.
 */
export function convoySectorAt(
  sector: 1 | 2 | 3,
  sectorProgress: number,
  boss: boolean,
  sectors: ReadonlyArray<ConvoySectorDef> = CONVOY_SECTORS
): ConvoySectorDef {
  if (boss) {
    return sectors[sectors.length - 1];
  }
  const p = clamp(sectorProgress, 0, 1);
  let match = sectors[0];
  for (const def of sectors) {
    if (def.id === 'locomotive') continue;
    if (def.sector < sector || (def.sector === sector && def.progressStart <= p)) {
      match = def;
    }
  }
  return match;
}

/**
 * Smooth progressive RGB tint interpolation across Stage 3 tunnel zones:
 * Cool Industrial Tunnel -> Amber Cargo Viaduct -> Incandescent Boiler Tunnel -> Locomotive Zone.
 */
export function convoyAtmosphereTint(
  sector: 1 | 2 | 3,
  sectorProgress: number,
  boss: boolean,
  sectors: ReadonlyArray<ConvoySectorDef> = CONVOY_SECTORS
): {
  readonly farTint: number;
  readonly nearTint: number;
  readonly railTint: number;
  readonly lampTint: number;
  readonly hazeTint: number;
  readonly hazeAlpha: number;
} {
  if (boss) {
    const b = sectors[sectors.length - 1];
    return {
      farTint: b.farTint,
      nearTint: b.nearTint,
      railTint: b.railTint,
      lampTint: b.lampTint,
      hazeTint: b.hazeTint,
      hazeAlpha: b.hazeAlpha,
    };
  }

  const p = clamp(sectorProgress, 0, 1);
  if (sector === 1) {
    const s0 = sectors[0];
    const s1 = sectors[1];
    // Blend smoothly from Tunnel -> Viaduct between progress 0.35 and 0.72
    const t = clamp((p - 0.35) / 0.37, 0, 1);
    return {
      farTint: lerpHex(s0.farTint, s1.farTint, t),
      nearTint: lerpHex(s0.nearTint, s1.nearTint, t),
      railTint: lerpHex(s0.railTint, s1.railTint, t),
      lampTint: lerpHex(s0.lampTint, s1.lampTint, t),
      hazeTint: lerpHex(s0.hazeTint, s1.hazeTint, t),
      hazeAlpha: s0.hazeAlpha + (s1.hazeAlpha - s0.hazeAlpha) * t,
    };
  }

  if (sector === 2) {
    const s2 = sectors[2];
    const bossDef = sectors[sectors.length - 1];
    // Gradually heat up toward incandescent boiler glow across Sector 2
    const t = clamp(p * 0.45, 0, 0.45);
    return {
      farTint: lerpHex(s2.farTint, bossDef.farTint, t),
      nearTint: lerpHex(s2.nearTint, bossDef.nearTint, t),
      railTint: lerpHex(s2.railTint, bossDef.railTint, t),
      lampTint: lerpHex(s2.lampTint, bossDef.lampTint, t),
      hazeTint: lerpHex(s2.hazeTint, bossDef.hazeTint, t),
      hazeAlpha: s2.hazeAlpha + (bossDef.hazeAlpha - s2.hazeAlpha) * t,
    };
  }

  const s3 = sectors[3];
  return {
    farTint: s3.farTint,
    nearTint: s3.nearTint,
    railTint: s3.railTint,
    lampTint: s3.lampTint,
    hazeTint: s3.hazeTint,
    hazeAlpha: s3.hazeAlpha,
  };
}

/**
 * Commits an immutable Armored Locomotive strike plan BEFORE telegraphing begins.
 * Crossing 50% HP after committing a strike never mutates the already-telegraphed attack.
 */
export function planLocomotiveStrike(
  kind: ConvoyHazardKind,
  phase: ConvoyPhase,
  now: number,
  decks: readonly ConvoyDeck[],
  playerDeck: ConvoyDeckId,
  playerX: number
): CommittedLocomotiveStrike {
  const cfg = LOCOMOTIVE_PHASE_TIMING[phase];
  const targetDeckId: ConvoyDeckId = kind === 'incendiary' ? 'rescue' : playerDeck;
  const wagon = decks.find((d) => d.id === targetDeckId) ?? decks[0];
  const warningMs = kind === 'incendiary' ? cfg.incendiaryWarnMs : cfg.bombWarnMs;
  const radius = kind === 'incendiary' ? wagon.width / 2 : cfg.bombRadius;
  const offset =
    kind === 'incendiary'
      ? wagon.width / 2
      : clamp(playerX - wagon.x, 12, wagon.width - 12);

  return Object.freeze({
    kind,
    phase,
    deckId: wagon.id,
    offset,
    radius,
    warningMs,
    impactAt: now + warningMs,
  });
}

/**
 * Checks whether a horizontal coordinate sits safely inside a railcar deck with edge margin.
 */
export function isSafeConvoyFooting(
  x: number,
  deck: ConvoyDeck,
  margin: number = CONVOY_DECK_EDGE_MARGIN
): boolean {
  return x >= deck.x + margin && x <= deck.x + deck.width - margin;
}

/**
 * Computes a safe horizontal knockback target when the player takes damage on a railcar.
 * Guarantees hurt knockback NEVER pushes the player off a wagon edge into the void.
 */
export function safeConvoyKnockbackX(
  playerX: number,
  hazardX: number,
  deck: ConvoyDeck,
  driftPx: number = CONVOY_HURT_KNOCKBACK_PX
): number {
  const minX = deck.x + CONVOY_DECK_EDGE_MARGIN;
  const maxX = deck.x + deck.width - CONVOY_DECK_EDGE_MARGIN;
  const preferredDir = playerX < hazardX ? -1 : 1;
  const preferred = playerX + preferredDir * driftPx;
  if (preferred >= minX && preferred <= maxX) {
    return preferred;
  }
  const opposite = playerX - preferredDir * driftPx;
  if (opposite >= minX && opposite <= maxX) {
    return opposite;
  }
  return clamp(preferred, minX, maxX);
}

/**
 * Evaluates whether a player on `playerDeck` at `playerX` has a clean, reachable escape pocket
 * against an Armored Locomotive strike (including active deckFire on `rescue`).
 * Used both as a fairness invariant and in deterministic mathematical proofs.
 */
export function findEscapePocketOnDecks(
  decks: readonly ConvoyDeck[],
  strike: CommittedLocomotiveStrike,
  deckFireActive: boolean,
  playerDeck: ConvoyDeckId,
  playerX: number,
  playerPaddingPx = 8
): EscapePocketResult {
  const home = decks.find((d) => d.id === 'home')!;
  const rescue = decks.find((d) => d.id === 'rescue')!;
  const hazardWagon = decks.find((d) => d.id === strike.deckId) ?? home;
  const hazardX = hazardWagon.x + strike.offset;
  const clearance = strike.radius + playerPaddingPx;

  const dropToHomeMs = 260;
  const jumpToRescueMs = 240;

  let best: EscapePocketResult = {
    safe: false,
    deckId: null,
    safeX: playerX,
    escapeDistPx: Infinity,
    travelMs: Infinity,
    reactionMarginMs: -Infinity,
  };

  // Candidate 1: Stay on or drop to `home` deck (always accessible and never on fire)
  const homeMin = home.x + CONVOY_DECK_EDGE_MARGIN;
  const homeMax = home.x + home.width - CONVOY_DECK_EDGE_MARGIN;
  for (let sx = Math.ceil(homeMin); sx <= Math.floor(homeMax); sx++) {
    const blockedByStrike = strike.deckId === 'home' && Math.abs(sx - hazardX) <= clearance;
    if (blockedByStrike) continue;

    const dist = Math.abs(sx - playerX);
    const horizontalMs = (dist / CONVOY_PLAYER_MOVE_SPEED) * 1000;
    const travelMs = playerDeck === 'home' ? horizontalMs : Math.max(dropToHomeMs, horizontalMs);
    const reactionMarginMs = strike.warningMs - travelMs;
    if (reactionMarginMs > best.reactionMarginMs) {
      best = {
        safe: true,
        deckId: 'home',
        safeX: sx,
        escapeDistPx: dist,
        travelMs,
        reactionMarginMs,
      };
    }
  }

  // Candidate 2: `rescue` deck if aligned and not burning or targeted by incendiary
  if (rescue.aligned && !deckFireActive && strike.kind !== 'incendiary') {
    const rescueMin = rescue.x + CONVOY_DECK_EDGE_MARGIN;
    const rescueMax = rescue.x + rescue.width - CONVOY_DECK_EDGE_MARGIN;
    for (let sx = Math.ceil(rescueMin); sx <= Math.floor(rescueMax); sx++) {
      const blockedByStrike = strike.deckId === 'rescue' && Math.abs(sx - hazardX) <= clearance;
      if (blockedByStrike) continue;

      const dist = Math.abs(sx - playerX);
      const horizontalMs = (dist / CONVOY_PLAYER_MOVE_SPEED) * 1000;
      const travelMs = playerDeck === 'rescue' ? horizontalMs : Math.max(jumpToRescueMs, horizontalMs);
      const reactionMarginMs = strike.warningMs - travelMs;
      if (reactionMarginMs > best.reactionMarginMs) {
        best = {
          safe: true,
          deckId: 'rescue',
          safeX: sx,
          escapeDistPx: dist,
          travelMs,
          reactionMarginMs,
        };
      }
    }
  }

  return best;
}

/**
 * Precision x2 weak-point check for the Armored Locomotive's exposed central reactor core.
 * Rewards direct shots entering the glowing core aperture while rejecting closed-hatch,
 * off-axis, or retreating projectiles.
 */
export function isLocomotiveCoreCrit(
  coreX: number,
  coreY: number,
  coreOpen: boolean,
  hit: CoreHitQuery
): boolean {
  if (!coreOpen) return false;
  if (hit.vx !== undefined && hit.vx < 0) return false;

  const dx = Math.abs(hit.hitX - coreX);
  const dy = Math.abs(hit.hitY - coreY);
  if (dx <= CONVOY_BOSS_CONFIG.coreCritRadiusX && dy <= CONVOY_BOSS_CONFIG.coreCritRadiusY) {
    return true;
  }

  // Forward horizontal round aligned cleanly with the open core aperture
  if (hit.vx !== undefined && hit.vx > 0 && hit.hitX <= coreX && coreX - hit.hitX <= 42) {
    const dt = (coreX - hit.hitX) / hit.vx;
    const projectedY = hit.hitY + (hit.vy ?? 0) * dt;
    return Math.abs(projectedY - coreY) <= CONVOY_BOSS_CONFIG.coreCritRadiusY - 4;
  }

  return false;
}

/**
 * Fair contact-damage rule for Convoy guards:
 * Passive flying bombardiers, leaping/spawning guards, and steam-stunned guards
 * NEVER deal contact damage.
 */
export function guardDealsContactDamage(
  side: 'left' | 'right' | 'above' | 'support' | 'rescue' | 'guard',
  landed: boolean,
  stunnedUntil: number,
  now: number
): boolean {
  if (side === 'above' || side === 'support') return false;
  if (!landed) return false;
  if (now < stunnedUntil) return false;
  return true;
}

/**
 * Exact frame-rate-independent horizontal position for passing tunnel props
 * (Signal Relays, Fuel Drum bogies), invariant under 0ms pause.
 */
export function samplePassingPropX(
  startX: number,
  speedPxPerSec: number,
  elapsedMs: number
): number {
  return startX - (Math.max(0, elapsedMs) / 1000) * speedPxPerSec;
}

/**
 * Pure GameClock state machine for the shootable tunnel steam valve.
 */
export function steamValvePhase(elapsedSinceTriggerMs: number): SteamValvePhase {
  if (elapsedSinceTriggerMs < 0) return 'ready';
  if (elapsedSinceTriggerMs < CONVOY_STEAM_VALVE_TIMING.ventMs) return 'venting';
  if (elapsedSinceTriggerMs < CONVOY_STEAM_VALVE_TIMING.rechargeMs) return 'recharging';
  return 'ready';
}

/**
 * Pure GameClock state for upper-deck incendiary fire, supporting both normal expiry
 * and immediate suppression by shooting a Steam Valve or Fuel Drum.
 */
export function deckFireState(
  startedAt: number | null,
  now: number,
  extinguishedAt: number | null = null
): DeckFireStatus {
  if (startedAt === null || now < startedAt) {
    return { active: false, extinguishedEarly: false, remainingMs: 0, fade: 0 };
  }
  if (extinguishedAt !== null && extinguishedAt >= startedAt && now >= extinguishedAt) {
    return { active: false, extinguishedEarly: true, remainingMs: 0, fade: 0 };
  }
  const elapsed = now - startedAt;
  if (elapsed >= INCENDIARY_BURN_MS) {
    return { active: false, extinguishedEarly: false, remainingMs: 0, fade: 0 };
  }
  const remainingMs = INCENDIARY_BURN_MS - elapsed;
  const fade = clamp(remainingMs / 360, 0, 1);
  return { active: true, extinguishedEarly: false, remainingMs, fade };
}
