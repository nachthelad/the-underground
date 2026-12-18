export interface FoundrySectorDef {
  readonly start: number;
  readonly sign: number;
  readonly name: string;
  readonly tint: number;
  readonly lamp: number;
}

export const CRUCIBLE_TIMING = {
  warnMs: 520,
  pourMs: 1350,
  streamWidth: 56,
  originY: 112,
  pourSpeedPxPerMs: 0.68,
} as const;

export const CRYO_TIMING = {
  suppressMs: 7500,
  ventMs: 1400,
} as const;

export const MAGMA_GEYSER_GRAVITY = 520;

export type CruciblePhase = 'idle' | 'tilting' | 'pouring' | 'spent';

/** Smooth overhead rail travel while latched; locks in place once latch breaks. */
export function crucibleX(center: number, travel: number, now: number): number {
  return center + Math.round(travel * Math.sin(now / 980));
}

export function cruciblePhase(elapsed: number): CruciblePhase {
  if (elapsed < 0) return 'idle';
  if (elapsed < CRUCIBLE_TIMING.warnMs) return 'tilting';
  if (elapsed < CRUCIBLE_TIMING.warnMs + CRUCIBLE_TIMING.pourMs) return 'pouring';
  return 'spent';
}

export function crucibleTiltAngle(elapsed: number): number {
  if (elapsed <= 0) return 0;
  if (elapsed < CRUCIBLE_TIMING.warnMs) {
    const t = elapsed / CRUCIBLE_TIMING.warnMs;
    return 0.52 * (1 - Math.cos(t * Math.PI)) * 0.5;
  }
  const pourElapsed = elapsed - CRUCIBLE_TIMING.warnMs;
  if (pourElapsed < CRUCIBLE_TIMING.pourMs) return 0.52;
  const settle = Math.min(1, (pourElapsed - CRUCIBLE_TIMING.pourMs) / 420);
  return 0.52 * (1 - settle);
}

/** Deterministic descending molten slag stream front, independent of frame rate. */
export function crucibleStreamBottom(
  originY: number,
  elapsed: number,
  floorY: number
): number {
  const pourElapsed = elapsed - CRUCIBLE_TIMING.warnMs;
  if (pourElapsed <= 0) return originY;
  return Math.min(floorY, originY + pourElapsed * CRUCIBLE_TIMING.pourSpeedPxPerMs);
}

export interface MagmaGeyserTiming {
  readonly intervalMs: number;
  readonly initialDelayMs: number;
  readonly warnMs: number;
  readonly peakHeight: number;
}

export type MagmaGeyserPhase = 'cooled' | 'idle' | 'warning' | 'erupting';

export interface MagmaGeyserState {
  readonly phase: MagmaGeyserPhase;
  readonly orbY: number;
  readonly orbVy: number;
  readonly warnProgress: number;
}

export function magmaEruptDurationMs(
  peakHeight: number,
  gravity: number = MAGMA_GEYSER_GRAVITY
): number {
  const launchVy = Math.sqrt(2 * gravity * peakHeight);
  return (2 * launchVy / gravity) * 1000;
}

export function magmaOrbKinematics(
  elapsedEruptMs: number,
  peakHeight: number,
  lavaSurfaceY: number,
  gravity: number = MAGMA_GEYSER_GRAVITY
): { y: number; vy: number; active: boolean } {
  const launchVy = -Math.sqrt(2 * gravity * peakHeight);
  const t = Math.max(0, elapsedEruptMs) / 1000;
  const startY = lavaSurfaceY + 4;
  const y = startY + launchVy * t + 0.5 * gravity * t * t;
  const vy = launchVy + gravity * t;
  const active = !(vy > 0 && y > startY + 2);
  return { y, vy, active };
}

/**
 * Pure pausable GameClock geyser state.
 * Frame-rate independent and always grants a full warning window after cryo thaw.
 */
export function sampleMagmaGeyser(
  now: number,
  def: MagmaGeyserTiming,
  lavaSurfaceY: number,
  suppressedUntilMs = 0,
  gravity: number = MAGMA_GEYSER_GRAVITY
): MagmaGeyserState {
  if (suppressedUntilMs > 0 && now < suppressedUntilMs) {
    return {
      phase: 'cooled',
      orbY: lavaSurfaceY + 24,
      orbVy: 0,
      warnProgress: 0,
    };
  }

  const origin = Math.max(def.initialDelayMs, suppressedUntilMs);
  if (now < origin) {
    return {
      phase: 'idle',
      orbY: lavaSurfaceY + 24,
      orbVy: 0,
      warnProgress: 0,
    };
  }

  const eruptMs = magmaEruptDurationMs(def.peakHeight, gravity);
  const cycleMs = def.warnMs + eruptMs + def.intervalMs;
  const phaseMs = (now - origin) % cycleMs;

  if (phaseMs < def.warnMs) {
    return {
      phase: 'warning',
      orbY: lavaSurfaceY + 4,
      orbVy: 0,
      warnProgress: phaseMs / Math.max(1, def.warnMs),
    };
  }

  if (phaseMs < def.warnMs + eruptMs) {
    const k = magmaOrbKinematics(
      phaseMs - def.warnMs,
      def.peakHeight,
      lavaSurfaceY,
      gravity
    );
    return {
      phase: 'erupting',
      orbY: k.y,
      orbVy: k.vy,
      warnProgress: 1,
    };
  }

  return {
    phase: 'idle',
    orbY: lavaSurfaceY + 24,
    orbVy: 0,
    warnProgress: 0,
  };
}

export function foundrySectorAt<T extends FoundrySectorDef>(
  x: number,
  sectors: ReadonlyArray<T>
): T {
  return sectors.reduce<T>(
    (last, sector) => (sector.start <= x ? sector : last),
    sectors[0]
  );
}

/** Smooth RGB interpolation across Stage 2 foundry zones as camera advances. */
export function foundryZoneTint(
  scrollX: number,
  sectors: ReadonlyArray<FoundrySectorDef>
): number {
  const probe = scrollX + 180;
  let idx = 0;
  for (let i = 0; i < sectors.length; i++) {
    if (sectors[i].start <= probe) idx = i;
  }
  const current = sectors[idx];
  const prev = sectors[Math.max(0, idx - 1)];
  if (idx === 0) return current.tint;

  const dist = probe - current.start;
  const blendSpan = 320;
  if (dist >= blendSpan) return current.tint;
  const t = Math.max(0, Math.min(1, dist / blendSpan));

  const lerpChannel = (shift: number): number =>
    Math.round(
      ((prev.tint >> shift) & 255) +
        (((current.tint >> shift) & 255) - ((prev.tint >> shift) & 255)) * t
    );

  return (lerpChannel(16) << 16) | (lerpChannel(8) << 8) | lerpChannel(0);
}
