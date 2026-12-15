export type StageTallyLineKind =
  | 'start'
  | 'kills'
  | 'boss'
  | 'other'
  | 'time'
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
}

export interface StageTally {
  readonly lines: readonly StageTallyLine[];
  readonly scoreBeforeTimeBonus: number;
  readonly timeBonus: number;
  readonly elapsedSeconds: number;
  readonly totalScore: number;
}

export interface VictoryTallyInput {
  /** Pre-time-bonus score for backward-compatible callers without stageTally. */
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
  readonly stageScoreBeforeTimeBonus: number;
  readonly timeBonus: number;
  readonly elapsedSeconds: number;
  readonly rescueBonus: number;
  readonly livesBonus: number;
  readonly totalScore: number;
}

export interface TimeBonusGuardState {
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
 * Invariant: sum(lines.map(l => l.points)) === totalScore === scoreBeforeTimeBonus + timeBonus.
 */
export function buildStageTally(input: StageTallyInput): StageTally {
  const startScore = sanitizeNonNegativeInt(input.startScore);
  const killsCount = sanitizeNonNegativeInt(input.killsCount);
  const killsScore = sanitizeNonNegativeInt(input.killsScore);
  const bossScore = sanitizeNonNegativeInt(input.bossScore);
  const otherScore = sanitizeNonNegativeInt(input.otherScore);
  const elapsedSeconds = sanitizeNonNegativeInt(input.elapsedSeconds);
  const timeBonus = sanitizeNonNegativeInt(input.timeBonus);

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

  const scoreBeforeTimeBonus = startScore + killsScore + bossScore + otherScore;
  const totalScore = scoreBeforeTimeBonus + timeBonus;

  return {
    lines,
    scoreBeforeTimeBonus,
    timeBonus,
    elapsedSeconds,
    totalScore,
  };
}

/**
 * Builds the final VictoryScreen breakdown combining the final stage's tally
 * (including its time bonus) with end-of-run rescue and lives bonuses.
 * Backward compatible when `stageTally` is omitted.
 */
export function buildVictoryTally(input: VictoryTallyInput): VictoryTally {
  const rescuedAllies = sanitizeNonNegativeInt(input.rescuedAllies);
  const livesRemaining = sanitizeNonNegativeInt(input.livesRemaining);
  const rescueBonusPerAlly = sanitizeNonNegativeInt(input.rescueBonusPerAlly);
  const livesBonusPerLife = sanitizeNonNegativeInt(input.livesBonusPerLife);
  const rescueBonus = rescuedAllies * rescueBonusPerAlly;
  const livesBonus = livesRemaining * livesBonusPerLife;

  const lines: StageTallyLine[] = [];
  let stageScoreBeforeTimeBonus: number;
  let timeBonus: number;
  let elapsedSeconds: number;

  if (input.stageTally) {
    const stage = buildStageTally(input.stageTally);
    lines.push(...stage.lines);
    stageScoreBeforeTimeBonus = stage.scoreBeforeTimeBonus;
    timeBonus = stage.timeBonus;
    elapsedSeconds = stage.elapsedSeconds;
  } else {
    stageScoreBeforeTimeBonus = sanitizeNonNegativeInt(input.stageScore);
    timeBonus = 0;
    elapsedSeconds = 0;
    lines.push({
      kind: 'stage_score',
      label: 'STAGE SCORE',
      points: stageScoreBeforeTimeBonus,
    });
  }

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

  const totalScore =
    stageScoreBeforeTimeBonus + timeBonus + rescueBonus + livesBonus;

  return {
    lines,
    stageScoreBeforeTimeBonus,
    timeBonus,
    elapsedSeconds,
    rescueBonus,
    livesBonus,
    totalScore,
  };
}

/**
 * Creates a one-shot guard for applying a stage time bonus to a score.
 */
export function createTimeBonusGuard(initialScore: number): TimeBonusGuardState {
  return {
    score: sanitizeNonNegativeInt(initialScore),
    applied: false,
    appliedAmount: 0,
  };
}

/**
 * Applies `timeBonus` to `state.score` at most once.
 * Any subsequent call returns 0 and leaves `state.score` unchanged.
 */
export function applyTimeBonusOnce(
  state: TimeBonusGuardState,
  timeBonus: number
): number {
  if (state.applied) {
    return 0;
  }
  const amount = sanitizeNonNegativeInt(timeBonus);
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
