import {
  parseStoredRankingEntry,
  sortRankingEntries,
  type LeaderboardProvider,
  type RankingEntry,
} from './ranking.ts';

export const SUPABASE_RANKING_TABLE = 'ranking_scores';
const DEFAULT_TIMEOUT_MS = 6000;

export interface SupabaseEnvLike {
  readonly NEXT_PUBLIC_SUPABASE_URL?: string;
  readonly NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

export interface SupabaseConfig {
  readonly url: string;
  readonly apiKey: string;
}

export interface SupabaseProviderOptions {
  readonly table?: string;
  readonly timeoutMs?: number;
  readonly fetchImpl?: typeof fetch;
}

interface SupabaseRankingRow {
  readonly id: string;
  readonly device_id: string;
  readonly user_id: string | null;
  readonly tag: string;
  readonly score: number;
  readonly character_id: string;
  readonly stage: string;
  readonly created_at: string;
}

export function isLegacySupabaseJwt(apiKey: string): boolean {
  const trimmed = apiKey.trim();
  return trimmed.startsWith('eyJ') && trimmed.split('.').length === 3;
}

export function resolveSupabaseConfig(
  env: SupabaseEnvLike | undefined | null
): SupabaseConfig | null {
  if (!env) return null;

  const rawUrl = (
    env.NEXT_PUBLIC_SUPABASE_URL ??
    env.VITE_SUPABASE_URL ??
    ''
  ).trim();
  const rawKey = (
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    env.VITE_SUPABASE_PUBLISHABLE_KEY ??
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    env.VITE_SUPABASE_ANON_KEY ??
    ''
  ).trim();

  if (!rawUrl || !rawKey) return null;
  if (!/^https?:\/\//i.test(rawUrl)) return null;

  return {
    url: rawUrl.replace(/\/+$/, ''),
    apiKey: rawKey,
  };
}

/**
 * Builds PostgREST headers compatible with both modern `sb_publishable_...` keys
 * (sent via `apikey` only, NOT `Authorization: Bearer`) and legacy `anon` JWTs.
 */
export function buildSupabaseHeaders(
  apiKey: string,
  extra: Record<string, string> = {},
  userAccessToken?: string | null
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: apiKey,
    Accept: 'application/json',
    ...extra,
  };

  if (userAccessToken && userAccessToken.trim().length > 0) {
    headers.Authorization = `Bearer ${userAccessToken.trim()}`;
  } else if (isLegacySupabaseJwt(apiKey)) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  return headers;
}

export function mapSupabaseRowToEntry(row: unknown): RankingEntry | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  return parseStoredRankingEntry({
    id: r.id,
    deviceId: r.device_id,
    userId: r.user_id ?? null,
    tag: r.tag,
    score: typeof r.score === 'string' ? Number.parseInt(r.score, 10) : r.score,
    characterId: r.character_id,
    stage: r.stage,
    createdAt: r.created_at,
    synced: true,
  });
}

export function mapEntryToSupabaseRow(entry: RankingEntry): SupabaseRankingRow {
  return {
    id: entry.id,
    device_id: entry.deviceId,
    user_id: entry.userId,
    tag: entry.tag,
    score: entry.score,
    character_id: entry.characterId,
    stage: entry.stage,
    created_at: entry.createdAt,
  };
}

export class SupabaseLeaderboardProvider implements LeaderboardProvider {
  public readonly id = 'supabase';
  public readonly isRemote = true;

  private readonly url: string;
  private readonly apiKey: string;
  private readonly table: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(config: SupabaseConfig, options: SupabaseProviderOptions = {}) {
    this.url = config.url.replace(/\/+$/, '');
    this.apiKey = config.apiKey;
    this.table = options.table ?? SUPABASE_RANKING_TABLE;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  public async fetchTop(limit: number): Promise<RankingEntry[]> {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    const endpoint =
      `${this.url}/rest/v1/${this.table}` +
      `?select=id,device_id,user_id,tag,score,character_id,stage,created_at` +
      `&order=score.desc,created_at.asc&limit=${safeLimit}`;

    const res = await this.fetchWithTimeout(endpoint, {
      method: 'GET',
      headers: buildSupabaseHeaders(this.apiKey),
    });

    if (!res.ok) {
      throw new Error(`Supabase fetchTop failed (${res.status})`);
    }

    const payload: unknown = await res.json();
    if (!Array.isArray(payload)) {
      return [];
    }

    const entries: RankingEntry[] = [];
    for (const row of payload) {
      const mapped = mapSupabaseRowToEntry(row);
      if (mapped) entries.push(mapped);
    }
    return sortRankingEntries(entries).slice(0, safeLimit);
  }

  public async submit(entry: RankingEntry): Promise<RankingEntry> {
    const endpoint = `${this.url}/rest/v1/${this.table}?on_conflict=id`;
    const body = JSON.stringify(mapEntryToSupabaseRow(entry));

    const res = await this.fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: buildSupabaseHeaders(this.apiKey, {
        'Content-Type': 'application/json',
        Prefer: 'resolution=ignore-duplicates,return=representation',
      }),
      body,
    });

    if (!res.ok) {
      throw new Error(`Supabase submit failed (${res.status})`);
    }

    return {
      ...entry,
      synced: true,
    };
  }

  private async fetchWithTimeout(
    input: string,
    init: RequestInit
  ): Promise<Response> {
    if (typeof AbortController === 'undefined') {
      return this.fetchImpl(input, init);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      return await this.fetchImpl(input, {
        ...init,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createSupabaseLeaderboardProviderFromEnv(
  env: SupabaseEnvLike | undefined | null,
  options?: SupabaseProviderOptions
): SupabaseLeaderboardProvider | null {
  const config = resolveSupabaseConfig(env);
  if (!config) return null;
  return new SupabaseLeaderboardProvider(config, options);
}
