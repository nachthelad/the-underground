const POINTS_PER_UNUSED_CREDIT = 2500;

export type StageTallyLineKind =
  | 'start'
  | 'kills'
  | 'boss'
  | 'other'
  | 'time'
  | 'credits'
  | 'rescue'
  | 'lives'
  | 'stage_score';

export interface StageTallyLine {
  readonly kind: StageTallyLineKind;
  readonly label: string;
  readonly points: number;
  readonly isBonus?: boolean;
}

export interface StageTallyInput {
  /** Score carried into the start of this stage (0 on Stage 1, >0 on Stage 2). */
  startScore: number;
  /** Number of non-boss enemies killed in this stage since stage start or continue. */
  killsCount: number;
  /** Points earned from non-boss enemy kills in this stage. */
  killsScore: number;
  /** Points earned from defeating this stage's boss. */
  bossScore: number;
  /** Points earned from other in-stage sources (allies, crates, melee bonus). */
  otherScore: number;
  /** Elapsed stage seconds derived from pausable GameClock. */
  elapsedSeconds: number;
  /** Stage clear time bonus computed via computeTimeBonus(gameClock.now). */
  timeBonus: number;
  /** Unspent continues in the stage just cleared, before the next stage's refill. */
  creditsRemaining: number;
}

export interface StageTally {
  readonly lines: readonly StageTallyLine[];
  readonly scoreBeforeBonuses: number;
  readonly timeBonus: number;
  readonly creditBonus: number;
  readonly elapsedSeconds: number;
  readonly totalScore: number;
}

export interface VictoryTallyInput {
  /** Pre-bonus score for backward-compatible callers without stageTally. */
  stageScore: number;
  rescuedAllies: number;
  livesRemaining: number;
  rescueBonusPerAlly: number;
  livesBonusPerLife: number;
  /** Optional detailed breakdown for the final stage. */
  stageTally?: StageTallyInput;
}

export interface VictoryTally {
  readonly lines: readonly StageTallyLine[];
  readonly stageScoreBeforeBonuses: number;
  readonly timeBonus: number;
  readonly creditBonus: number;
  readonly elapsedSeconds: number;
  readonly rescueBonus: number;
  readonly livesBonus: number;
  readonly totalScore: number;
}

export interface StageBonusGuardState {
  score: number;
  applied: boolean;
  appliedAmount: number;
}

function sanitizeNonNegativeInt(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.floor(value));
}

export function formatElapsedTimeLabel(elapsedSeconds: number): string {
  const clamped = Math.min(999, sanitizeNonNegativeInt(elapsedSeconds));
  return `TIME ${String(clamped).padStart(3, '0')}S`;
}

/**
 * Builds a Metal Slug style breakdown for a cleared stage.
 * The lines sum to the carried score plus combat points and both stage bonuses.
 */
export function buildStageTally(input: StageTallyInput): StageTally {
  const startScore = sanitizeNonNegativeInt(input.startScore);
  const killsCount = sanitizeNonNegativeInt(input.killsCount);
  const killsScore = sanitizeNonNegativeInt(input.killsScore);
  const bossScore = sanitizeNonNegativeInt(input.bossScore);
  const otherScore = sanitizeNonNegativeInt(input.otherScore);
  const elapsedSeconds = sanitizeNonNegativeInt(input.elapsedSeconds);
  const timeBonus = sanitizeNonNegativeInt(input.timeBonus);
  const credits = sanitizeNonNegativeInt(input.creditsRemaining);
  const creditBonus = credits * POINTS_PER_UNUSED_CREDIT;

  const lines: StageTallyLine[] = [];

  if (startScore > 0) {
    lines.push({
      kind: 'start',
      label: 'START',
      points: startScore,
    });
  }

  lines.push({
    kind: 'kills',
    label: `KILLS ${killsCount}`,
    points: killsScore,
  });

  lines.push({
    kind: 'boss',
    label: 'BOSS',
    points: bossScore,
  });

  if (otherScore > 0) {
    lines.push({
      kind: 'other',
      label: 'OTHER',
      points: otherScore,
    });
  }

  lines.push({
    kind: 'time',
    label: formatElapsedTimeLabel(elapsedSeconds),
    points: timeBonus,
    isBonus: true,
  });

  lines.push({
    kind: 'credits',
    label: `CREDIT BONUS x${credits}`,
    points: creditBonus,
    isBonus: true,
  });

  const scoreBeforeBonuses = startScore + killsScore + bossScore + otherScore;
  const totalScore = scoreBeforeBonuses + timeBonus + creditBonus;

  return {
    lines,
    scoreBeforeBonuses,
    timeBonus,
    creditBonus,
    elapsedSeconds,
    totalScore,
  };
}

/**
 * Builds the final VictoryScreen breakdown combining the final stage's tally
 * (including time and credit bonuses) with end-of-run rescue and lives bonuses.
 * Backward compatible when `stageTally` is omitted.
 */
export function buildVictoryTally(input: VictoryTallyInput): VictoryTally {
  const rescuedAllies = sanitizeNonNegativeInt(input.rescuedAllies);
  const livesRemaining = sanitizeNonNegativeInt(input.livesRemaining);
  const rescueBonusPerAlly = sanitizeNonNegativeInt(input.rescueBonusPerAlly);
  const livesBonusPerLife = sanitizeNonNegativeInt(input.livesBonusPerLife);
  const rescueBonus = rescuedAllies * rescueBonusPerAlly;
  const livesBonus = livesRemaining * livesBonusPerLife;

  const stage = input.stageTally && buildStageTally(input.stageTally);
  const stageScoreBeforeBonuses =
    stage?.scoreBeforeBonuses ?? sanitizeNonNegativeInt(input.stageScore);
  const lines: StageTallyLine[] = stage
    ? [...stage.lines]
    : [{ kind: 'stage_score', label: 'STAGE SCORE', points: stageScoreBeforeBonuses }];

  lines.push({
    kind: 'rescue',
    label: `RESCUE x${rescuedAllies}`,
    points: rescueBonus,
    isBonus: true,
  });

  lines.push({
    kind: 'lives',
    label: `LIVES x${livesRemaining}`,
    points: livesBonus,
    isBonus: true,
  });

  const totalScore = (stage?.totalScore ?? stageScoreBeforeBonuses) + rescueBonus + livesBonus;

  return {
    lines,
    stageScoreBeforeBonuses,
    timeBonus: stage?.timeBonus ?? 0,
    creditBonus: stage?.creditBonus ?? 0,
    elapsedSeconds: stage?.elapsedSeconds ?? 0,
    rescueBonus,
    livesBonus,
    totalScore,
  };
}

/**
 * Creates a one-shot guard for applying stage bonuses to a score.
 */
export function createStageBonusGuard(initialScore: number): StageBonusGuardState {
  return {
    score: sanitizeNonNegativeInt(initialScore),
    applied: false,
    appliedAmount: 0,
  };
}

/**
 * Applies `bonus` to `state.score` at most once.
 * Any subsequent call returns 0 and leaves `state.score` unchanged.
 */
export function applyStageBonusOnce(
  state: StageBonusGuardState,
  bonus: number
): number {
  if (state.applied) {
    return 0;
  }
  const amount = sanitizeNonNegativeInt(bonus);
  state.applied = true;
  state.appliedAmount = amount;
  state.score += amount;
  return amount;
}

/**
 * Sums all line points in a tally to verify arithmetic closure.
 */
export function sumTallyLines(lines: readonly StageTallyLine[]): number {
  let total = 0;
  for (const line of lines) {
    total += sanitizeNonNegativeInt(line.points);
  }
  return total;
}
