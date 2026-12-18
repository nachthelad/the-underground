/**
 * Pure headless tactical planner, weak-point geometry, and fairness math
 * for Stage 2 boss MAGMA-CRUSHER "VULCAN-02".
 */

export interface ArenaDeck {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly solid?: boolean;
}

export const VULCAN_ARENA_LEFT = 4320;
export const VULCAN_ARENA_WIDTH = 480;

/** Broken metal decks over Vulcan-02's lava lake (4320..4800). */
export const VULCAN_ARENA_DECKS: ReadonlyArray<ArenaDeck> = [
  { x: 4328, y: 204, width: 148, solid: true },
  { x: 4506, y: 204, width: 84, solid: true },
  { x: 4334, y: 148, width: 88, solid: false },
  { x: 4478, y: 148, width: 102, solid: false },
] as const;

/** Native sprite anchor offsets relative to Vulcan's bottom-center (70, 132) on 140x132 frames. */
export const VULCAN_PORTS = {
  core: { x: 10, y: -61 },
  shoulder: { x: -50, y: -55 },
  beamEmitter: { x: -8, y: -61 },
  pods: [
    { x: -25, y: -114 },
    { x: 5, y: -114 },
  ],
} as const;

export const VULCAN_BANDS = {
  upperY: 136,
  lowerY: 192,
  clawHalfH: 12,
  beamHalfH: 11,
  fireballBlastRadius: 22,
  missileBlastRadius: 22,
  playerBlastPadding: 10,
} as const;

export type VulcanAttackKind =
  | 'claw'
  | 'fusion_fireballs'
  | 'fusion_beam'
  | 'missile';

export interface VulcanAttackPlan {
  readonly kind: VulcanAttackKind;
  readonly enraged: boolean;
  readonly targetBandY: number;
  readonly chargeMs: number;
  readonly activeMs: number;
  readonly shotIntervalMs: number;
  readonly targetsX: ReadonlyArray<number>;
  readonly targetDeckY: number;
}

const ATTACK_CYCLE: ReadonlyArray<VulcanAttackKind> = [
  'claw',
  'fusion_fireballs',
  'missile',
  'claw',
  'fusion_beam',
  'missile',
];

/**
 * Compute evenly-spaced, deterministic column targets covering `playerX`
 * with guaranteed safe refuge pockets on solid platforms (never clumping).
 */
export function planVulcanColumns(
  playerX: number,
  count: number,
  arenaLeftX: number = VULCAN_ARENA_LEFT
): number[] {
  const minX = arenaLeftX + 24; // 4344
  const maxX = arenaLeftX + 252; // 4572
  const span = maxX - minX; // 228
  const clampedPlayer = Math.max(minX, Math.min(maxX, Math.round(playerX)));
  const step = count >= 4 ? 74 : 84;

  // Build evenly spaced grid anchored at playerX, wrapping neatly inside [minX, maxX]
  // while maintaining >= step spacing between all adjacent columns.
  const offset = (clampedPlayer - minX) % step;
  const candidates: number[] = [];
  for (let x = minX + offset; x <= maxX; x += step) {
    candidates.push(x);
  }

  // Ensure exact count without clumping: if fewer than count, pull a boundary point >= step away
  while (candidates.length < count) {
    const first = candidates[0];
    const last = candidates[candidates.length - 1];
    if (first - minX >= maxX - last && first - step >= minX - 8) {
      candidates.unshift(Math.max(minX, first - step));
    } else if (last + step <= maxX + 8) {
      candidates.push(Math.min(maxX, last + step));
    } else {
      break;
    }
  }

  // Keep player's locked column first so firing begins at player's position
  const selected = candidates.slice(0, count);
  if (!selected.includes(clampedPlayer) && selected.length > 0) {
    // Replace nearest entry only if clampedPlayer wasn't in slice
    let nearest = 0;
    for (let i = 1; i < selected.length; i++) {
      if (
        Math.abs(selected[i] - clampedPlayer) <
        Math.abs(selected[nearest] - clampedPlayer)
      ) {
        nearest = i;
      }
    }
    selected[nearest] = clampedPlayer;
  }

  // Sort with player's locked column first, then left-to-right for readable cascade
  const rest = selected
    .filter((x) => x !== clampedPlayer)
    .sort((a, b) => a - b);
  // Guarantee span sanity
  return [clampedPlayer, ...rest].slice(0, Math.min(count, Math.floor(span / 60) + 1));
}

/**
 * Commit an entire Vulcan-02 attack plan BEFORE starting the telegraph.
 * Crossing 50% HP (Phase 2) never mutates an already-telegraphed attack.
 */
export function planVulcanAttack(
  cycleIndex: number,
  enraged: boolean,
  playerX: number,
  playerFeetY: number,
  arenaLeftX: number = VULCAN_ARENA_LEFT
): VulcanAttackPlan {
  const kind = ATTACK_CYCLE[cycleIndex % ATTACK_CYCLE.length];
  const onUpperTier = playerFeetY <= 168;
  const targetBandY = onUpperTier ? VULCAN_BANDS.upperY : VULCAN_BANDS.lowerY;
  const targetDeckY = onUpperTier ? 148 : 204;

  if (kind === 'claw') {
    return {
      kind,
      enraged,
      targetBandY,
      chargeMs: enraged ? 700 : 820,
      activeMs: enraged ? 540 : 620,
      shotIntervalMs: 0,
      targetsX: [],
      targetDeckY,
    };
  }

  if (kind === 'fusion_beam') {
    return {
      kind,
      enraged,
      targetBandY,
      chargeMs: enraged ? 780 : 900,
      activeMs: 680,
      shotIntervalMs: 0,
      targetsX: [],
      targetDeckY,
    };
  }

  if (kind === 'fusion_fireballs') {
    const count = enraged ? 4 : 3;
    return {
      kind,
      enraged,
      targetBandY,
      chargeMs: enraged ? 760 : 880,
      activeMs: 0,
      shotIntervalMs: enraged ? 230 : 290,
      targetsX: planVulcanColumns(playerX, count, arenaLeftX),
      targetDeckY,
    };
  }

  // 'missile'
  const count = enraged ? 4 : 3;
  return {
    kind,
    enraged,
    targetBandY,
    chargeMs: enraged ? 680 : 780,
    activeMs: 0,
    shotIntervalMs: enraged ? 195 : 240,
    targetsX: planVulcanColumns(playerX, count, arenaLeftX),
    targetDeckY: 204,
  };
}

/** AABB overlap test for Vulcan's horizontal claw sweep or thermal beam lane. */
export function touchesVulcanBand(
  bandY: number,
  halfH: number,
  leftX: number,
  rightX: number,
  body: { left: number; right: number; top: number; bottom: number }
): boolean {
  return (
    body.right > leftX &&
    body.left < rightX &&
    body.bottom > bandY - halfH &&
    body.top < bandY + halfH
  );
}

/**
 * Ray-projected weak-point test for Vulcan-02's central Fusion Reactor Core.
 * Accepts direct impacts and aligned frontal shots aimed cleanly at the core.
 */
export function vulcanCoreHit(
  coreX: number,
  coreY: number,
  hit: { hitX: number; hitY: number; vx?: number; vy?: number },
  radius = 22
): boolean {
  const dx = coreX - hit.hitX;
  const dy = coreY - hit.hitY;
  const vx = hit.vx ?? 0;
  const vy = hit.vy ?? 0;
  const v2 = vx * vx + vy * vy;
  const t = v2 > 0 ? Math.max(0, (dx * vx + dy * vy) / v2) : 0;
  return Math.hypot(dx - vx * t, dy - vy * t) <= radius;
}

/**
 * Horizontal displacement of a player hurt hop (`vx = 85`, `vy = -140`, `g = 820`).
 * `flightTime = 2 * 140 / 820 ≈ 0.341s` -> `dx ≈ 29px`.
 */
export const HURT_KNOCKBACK_DRIFT_PX = Math.ceil((85 * (2 * 140)) / 820);

/**
 * Checks whether landing at `x` from `fromY` will land on a solid/safe deck
 * (never dropping into the lava lake below).
 */
export function isSafeArenaFooting(
  x: number,
  fromY: number,
  decks: ReadonlyArray<ArenaDeck> = VULCAN_ARENA_DECKS,
  edgeMargin = 5
): boolean {
  return decks.some(
    (d) =>
      d.y >= fromY - 6 &&
      x >= d.x + edgeMargin &&
      x <= d.x + d.width - edgeMargin
  );
}

/**
 * Adjusts knockback origin X on split lava platforms so taking a hit from
 * Vulcan-02 never pushes the player off a platform edge into the lava lake.
 */
export function safeKnockbackFromX(
  playerX: number,
  playerFeetY: number,
  hazardX: number,
  decks: ReadonlyArray<ArenaDeck> = VULCAN_ARENA_DECKS
): number {
  const defaultDir: -1 | 1 = playerX < hazardX ? -1 : 1;
  const defaultLandX = playerX + defaultDir * HURT_KNOCKBACK_DRIFT_PX;
  if (isSafeArenaFooting(defaultLandX, playerFeetY, decks)) {
    return hazardX;
  }

  // Flip knockback direction inward if the opposite direction lands safely on a deck
  const flippedDir: -1 | 1 = defaultDir === -1 ? 1 : -1;
  const flippedLandX = playerX + flippedDir * HURT_KNOCKBACK_DRIFT_PX;
  if (isSafeArenaFooting(flippedLandX, playerFeetY, decks)) {
    return playerX - flippedDir * 32;
  }

  // Fallback: push toward the center of the deck the player is currently standing on
  const currentDeck = decks.find(
    (d) =>
      Math.abs(d.y - playerFeetY) <= 18 &&
      playerX >= d.x - 8 &&
      playerX <= d.x + d.width + 8
  );
  if (currentDeck) {
    const center = currentDeck.x + currentDeck.width / 2;
    return playerX <= center ? playerX - 32 : playerX + 32;
  }

  return hazardX;
}
