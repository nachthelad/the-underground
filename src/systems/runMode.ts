export type RunMode = 'arcade' | 'practice';

export interface RunModeRules {
  readonly mode: RunMode;
  readonly isPractice: boolean;
  readonly canLoseLives: boolean;
  readonly canGameOver: boolean;
  readonly canPersistHighScore: boolean;
  readonly canProgressStage: boolean;
  readonly canUseCarryOver: boolean;
  readonly exitTarget: 'title' | 'controls';
}

export interface ScoreSubmitter {
  submitScore(score: number): boolean;
}

const ARCADE_RULES: RunModeRules = {
  mode: 'arcade',
  isPractice: false,
  canLoseLives: true,
  canGameOver: true,
  canPersistHighScore: true,
  canProgressStage: true,
  canUseCarryOver: true,
  exitTarget: 'title',
};

const PRACTICE_RULES: RunModeRules = {
  mode: 'practice',
  isPractice: true,
  canLoseLives: false,
  canGameOver: false,
  canPersistHighScore: false,
  canProgressStage: false,
  canUseCarryOver: false,
  exitTarget: 'controls',
};

export function resolveRunMode(practice?: boolean): RunMode {
  return practice === true ? 'practice' : 'arcade';
}

export function getRunModeRules(mode: RunMode): RunModeRules {
  return mode === 'practice' ? PRACTICE_RULES : ARCADE_RULES;
}

export function canPersistScoreForMode(mode: RunMode): boolean {
  return getRunModeRules(mode).canPersistHighScore;
}

export function canLoseLivesForMode(mode: RunMode): boolean {
  return getRunModeRules(mode).canLoseLives;
}

export function submitScoreForMode(
  mode: RunMode,
  score: number,
  submitter: ScoreSubmitter
): boolean {
  if (!canPersistScoreForMode(mode)) {
    return false;
  }
  return submitter.submitScore(score);
}
