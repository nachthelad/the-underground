export const RIFLEMAN_MELEE = {
  TRIGGER_RANGE: 25,
  HIT_RANGE: 33,
  MAX_VERTICAL_GAP: 14,
  WINDUP_MS: 280,
  SWING_MS: 140,
  COOLDOWN_MS: 1400,
} as const;

export function isInRiflemanMeleeArc(
  dx: number,
  dy: number,
  facing: 1 | -1,
  range: number = RIFLEMAN_MELEE.HIT_RANGE
): boolean {
  const forward = dx * facing;
  return forward >= 0 && forward <= range && Math.abs(dy) <= RIFLEMAN_MELEE.MAX_VERTICAL_GAP;
}
