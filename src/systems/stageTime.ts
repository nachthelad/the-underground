export const TIME_BONUS_PAR_SECONDS = 150;
export const TIME_BONUS_PER_SECOND = 50;

export function getElapsedSeconds(clockMs: number): number {
  if (!Number.isFinite(clockMs)) {
    return 0;
  }
  return Math.max(0, Math.floor(clockMs / 1000));
}

/**
 * Computes the stage-clear time bonus:
 * max(0, TIME_BONUS_PAR_SECONDS - getElapsedSeconds(clockMs)) * TIME_BONUS_PER_SECOND
 * (integer in [0, 7500]; returns 0 for non-finite inputs).
 */
export function computeTimeBonus(clockMs: number): number {
  if (!Number.isFinite(clockMs)) {
    return 0;
  }
  return (
    Math.max(0, TIME_BONUS_PAR_SECONDS - getElapsedSeconds(clockMs)) *
    TIME_BONUS_PER_SECOND
  );
}
