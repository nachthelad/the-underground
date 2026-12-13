const HIGH_SCORE_STORAGE_KEY = 'the_underground_high_score';

/**
 * Lightweight localStorage persistence for the arcade HIGH SCORE.
 * Gracefully falls back to in-memory storage if localStorage is unavailable.
 */
export class HighScoreManager {
  private cachedHighScore: number | null = null;

  public getHighScore(): number {
    if (this.cachedHighScore !== null) {
      return this.cachedHighScore;
    }

    let loaded = 0;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
        if (raw !== null) {
          const parsed = Number.parseInt(raw, 10);
          if (Number.isFinite(parsed) && parsed > 0) {
            loaded = parsed;
          }
        }
      }
    } catch {
      // Ignore storage errors (e.g. private browsing restrictions)
    }

    this.cachedHighScore = loaded;
    return loaded;
  }

  /**
   * Submits a run score. Persists and returns true if it beats the stored HIGH SCORE.
   */
  public submitScore(score: number): boolean {
    const normalized = Math.max(0, Math.floor(score));
    const current = this.getHighScore();
    if (normalized <= 0 || normalized <= current) {
      return false;
    }

    this.cachedHighScore = normalized;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(normalized));
      }
    } catch {
      // Ignore storage write errors
    }

    return true;
  }
}

export const highScoreManager = new HighScoreManager();
