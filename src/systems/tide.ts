/** Stage 4 motion uses elapsed play time, in milliseconds, everywhere. */
export const TIDE = {
  period: 10400,
  low: 182,
  high: 96,
  swimGravity: 350,
  strokeVelocity: -247,
  strokeInterval: 370,
  sinkSpeed: 105,
  diveSpeed: 210,
  pulseRadius: 108,
} as const;

export function waterlineAt(now: number): number {
  const phase = Math.PI * 2 * now / TIDE.period;
  const rise = (1 - Math.cos(phase)) / 2;
  return TIDE.low - (TIDE.low - TIDE.high) * rise;
}

/** Measure from the boots so crouching doesn't switch the grenade type. */
export function inWater(feetY: number, surfaceY: number): boolean {
  return feetY - 14 >= surfaceY;
}

export function swimVelocity(
  velocity: number, stroke: boolean, diving: boolean, delta: number
): number {
  if (stroke) return TIDE.strokeVelocity;
  if (diving) return Math.min(TIDE.diveSpeed, velocity + 0.72 * delta);
  return Math.min(TIDE.sinkSpeed, velocity);
}

export const ARC_REACH = 110;
export const ARC_HEIGHT = 30;
const CYCLE_MS = 3900;
const CHARGE_START_MS = 1650;
const DISCHARGE_MS = 2810;

export function dynamoPhase(elapsed: number): 'idle' | 'charge' | 'arc' {
  // A full warning is guaranteed on the first approach.
  const t = elapsed % CYCLE_MS;
  return t < CHARGE_START_MS ? 'idle' : t < DISCHARGE_MS ? 'charge' : 'arc';
}

export function dynamoCharge(elapsed: number): number {
  const ms = elapsed % CYCLE_MS - CHARGE_START_MS;
  return Math.max(0, Math.min(1, ms / (DISCHARGE_MS - CHARGE_START_MS)));
}
