/**
 * Pausable gameplay clock that advances only while active gameplay ticks run.
 * Keeps player, enemy, boss, and hazard timers frozen across pause, continue,
 * orientation lock, and hitstop.
 */
export class GameClock {
  private elapsedMs = 0;

  public get now(): number {
    return this.elapsedMs;
  }

  public advance(deltaMs: number): number {
    if (deltaMs > 0) {
      this.elapsedMs += deltaMs;
    }
    return this.elapsedMs;
  }

  public reset(): void {
    this.elapsedMs = 0;
  }
}
