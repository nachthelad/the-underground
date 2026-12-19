import { highScoreManager } from './HighScoreManager.ts';
import {
  mergeRankingEntries,
  normalizeScore,
  parseStoredRankingEntry,
  RANKING_DEFAULT_LIMIT,
  RANKING_MAX_LOCAL_ENTRIES,
  sanitizeTag,
  sortRankingEntries,
  type LeaderboardProvider,
  type RankingEntry,
  type RankingSubmitInput,
} from './ranking.ts';
import { canPersistScoreForMode, type RunMode } from './runMode.ts';

export const DEVICE_ID_STORAGE_KEY = 'the_underground_device_id';
export const PLAYER_TAG_STORAGE_KEY = 'the_underground_player_tag';
export const RANKING_STORAGE_KEY = 'the_underground_ranking_v1';

function generateUuid(): string {
  try {
    if (
      typeof globalThis.crypto !== 'undefined' &&
      typeof globalThis.crypto.randomUUID === 'function'
    ) {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // Fallback below
  }
  const rand = (): string =>
    Math.floor(Math.random() * 0x10000)
      .toString(16)
      .padStart(4, '0');
  return `${rand()}${rand()}-${rand()}-4${rand().slice(1)}-a${rand().slice(1)}-${rand()}${rand()}${rand()}`;
}

function safeGetItem(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Ignore storage errors (private browsing, quota, etc.)
  }
  return null;
}

function safeSetItem(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage errors
  }
}

export class RankingManager {
  private cachedDeviceId: string | null = null;
  private cachedLastTag: string | null | undefined = undefined;
  private cachedEntries: RankingEntry[] | null = null;
  private remoteProvider: LeaderboardProvider | null = null;
  private inFlightSubmissions = new Map<string, Promise<boolean>>();

  public getDeviceId(): string {
    if (this.cachedDeviceId) {
      return this.cachedDeviceId;
    }

    const stored = safeGetItem(DEVICE_ID_STORAGE_KEY);
    if (stored && stored.trim().length >= 8) {
      this.cachedDeviceId = stored.trim();
      return this.cachedDeviceId;
    }

    const created = generateUuid();
    this.cachedDeviceId = created;
    safeSetItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  }

  public getLastTag(): string | null {
    if (this.cachedLastTag !== undefined) {
      return this.cachedLastTag;
    }
    const raw = safeGetItem(PLAYER_TAG_STORAGE_KEY);
    this.cachedLastTag = raw ? sanitizeTag(raw) : null;
    return this.cachedLastTag;
  }

  public setLastTag(tag: string): string {
    const clean = sanitizeTag(tag);
    this.cachedLastTag = clean;
    safeSetItem(PLAYER_TAG_STORAGE_KEY, clean);
    return clean;
  }

  public getLocalEntries(limit = RANKING_DEFAULT_LIMIT): RankingEntry[] {
    const entries = this.loadLocalEntries();
    return entries.slice(0, Math.max(1, limit));
  }

  public getUnsyncedEntries(): RankingEntry[] {
    return this.loadLocalEntries().filter((entry) => !entry.synced);
  }

  public hasRemoteProvider(): boolean {
    return this.remoteProvider !== null && this.remoteProvider.isRemote;
  }

  public setRemoteProvider(provider: LeaderboardProvider | null): void {
    this.remoteProvider = provider;
  }

  /**
   * Records a finished run into the local device leaderboard (and remote provider
   * if configured). Strictly ignored in practice mode or for 0-point runs.
   */
  public submitRun(
    mode: RunMode,
    input: RankingSubmitInput,
    nowIso = new Date().toISOString()
  ): RankingEntry | null {
    if (!canPersistScoreForMode(mode)) {
      return null;
    }

    const score = normalizeScore(input.score);
    if (score <= 0) {
      return null;
    }

    const cleanTag = this.setLastTag(input.tag);
    const entry: RankingEntry = {
      id: generateUuid(),
      deviceId: this.getDeviceId(),
      userId: null,
      tag: cleanTag,
      score,
      characterId: input.characterId,
      stage: input.stage,
      createdAt: nowIso,
      synced: false,
    };

    const next = sortRankingEntries([...this.loadLocalEntries(), entry]).slice(
      0,
      RANKING_MAX_LOCAL_ENTRIES
    );
    this.saveLocalEntries(next);

    // Keep legacy scalar HIGH SCORE in sync with TitleScene & HUD
    highScoreManager.submitScore(score);

    // Fire-and-forget remote sync when a cloud provider (Supabase) is attached
    if (this.remoteProvider) {
      void this.pushSingleEntry(entry);
    }

    return entry;
  }

  /**
   * Pushes any unsynced local entries to the remote provider (idempotent by UUID).
   * Returns how many entries were successfully synced during this pass.
   */
  public async syncPendingEntries(): Promise<number> {
    if (!this.remoteProvider) return 0;
    const pending = this.getUnsyncedEntries();
    if (pending.length === 0) return 0;

    const results = await Promise.all(
      pending.map((entry) => this.pushSingleEntry(entry))
    );
    return results.filter(Boolean).length;
  }

  /**
   * Fetches top entries from the remote provider if attached, flushing any
   * pending local scores first; falls back cleanly to local entries offline.
   */
  public async fetchTop(limit = RANKING_DEFAULT_LIMIT): Promise<{
    entries: RankingEntry[];
    source: 'local' | 'remote';
  }> {
    if (!this.remoteProvider) {
      return {
        entries: this.loadLocalEntries().slice(0, Math.max(1, limit)),
        source: 'local',
      };
    }

    // Best-effort upload of unsynced local scores so they show up in Global immediately
    await this.syncPendingEntries();
    const local = this.loadLocalEntries();

    try {
      const remote = await this.remoteProvider.fetchTop(limit);
      return {
        entries: mergeRankingEntries(local, remote, limit),
        source: 'remote',
      };
    } catch {
      return {
        entries: local.slice(0, Math.max(1, limit)),
        source: 'local',
      };
    }
  }

  private pushSingleEntry(entry: RankingEntry): Promise<boolean> {
    const provider = this.remoteProvider;
    if (!provider) return Promise.resolve(false);

    const existing = this.inFlightSubmissions.get(entry.id);
    if (existing) return existing;

    const promise = provider
      .submit(entry)
      .then((saved) => {
        this.markEntriesSynced([saved.id], saved.userId);
        return true;
      })
      .catch(() => false)
      .finally(() => {
        this.inFlightSubmissions.delete(entry.id);
      });

    this.inFlightSubmissions.set(entry.id, promise);
    return promise;
  }

  public markEntriesSynced(
    ids: readonly string[],
    userId: string | null = null
  ): void {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const current = this.loadLocalEntries();
    let changed = false;
    const updated = current.map((entry) => {
      if (!idSet.has(entry.id)) return entry;
      changed = true;
      return {
        ...entry,
        synced: true,
        userId: userId ?? entry.userId,
      };
    });
    if (changed) {
      this.saveLocalEntries(updated);
    }
  }

  private loadLocalEntries(): RankingEntry[] {
    if (this.cachedEntries !== null) {
      return this.cachedEntries;
    }

    const raw = safeGetItem(RANKING_STORAGE_KEY);
    if (!raw) {
      this.cachedEntries = [];
      return this.cachedEntries;
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        this.cachedEntries = [];
        return this.cachedEntries;
      }
      const valid: RankingEntry[] = [];
      for (const item of parsed) {
        const entry = parseStoredRankingEntry(item);
        if (entry) valid.push(entry);
      }
      this.cachedEntries = sortRankingEntries(valid).slice(
        0,
        RANKING_MAX_LOCAL_ENTRIES
      );
      return this.cachedEntries;
    } catch {
      this.cachedEntries = [];
      return this.cachedEntries;
    }
  }

  private saveLocalEntries(entries: RankingEntry[]): void {
    this.cachedEntries = entries;
    safeSetItem(RANKING_STORAGE_KEY, JSON.stringify(entries));
  }
}

export const rankingManager = new RankingManager();
