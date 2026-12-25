import type { CharacterId } from '../config/characters';

export const RANKING_TAG_LENGTH = 5;
export const RANKING_DEFAULT_LIMIT = 10;
export const RANKING_MAX_LOCAL_ENTRIES = 25;
export const RANKING_LOADER_STEP_MS = 280;
export const RANKING_LOADER_MAX_DOTS = 3;

export type RankingScope = 'global' | 'local';
export type RemoteRankingStatus = 'idle' | 'loading' | 'live' | 'offline';
export type RankingTableState = 'loading' | 'rows' | 'empty';

/**
 * Classic arcade character wheel for 5-letter tags.
 * Covers A-Z, 0-9, hyphen, dot, and space (all crisp in PixelFont).
 */
export const ARCADE_TAG_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-. ';

export type RankingStageCode = 'ST-1' | 'ST-2' | 'ST-3' | 'ST-4' | 'ST-5' | 'CLEAR';

export interface RankingEntry {
  readonly id: string;
  readonly deviceId: string;
  readonly userId: string | null;
  readonly tag: string;
  readonly score: number;
  readonly characterId: CharacterId;
  readonly stage: RankingStageCode;
  readonly createdAt: string;
  readonly synced: boolean;
}

export interface NewRankingRun {
  readonly score: number;
  readonly characterId: CharacterId;
  readonly stage: RankingStageCode;
  readonly isNewHighScore?: boolean;
}

export interface RankingSubmitInput {
  readonly tag: string;
  readonly score: number;
  readonly characterId: CharacterId;
  readonly stage: RankingStageCode;
}

/**
 * Cloud-ready provider contract.
 * Phase 1 uses LocalStorage inside RankingManager; Phase 2 plugs in Supabase
 * (and Phase 3 links Google Auth) without touching RankingScene.
 */
export interface LeaderboardProvider {
  readonly id: string;
  readonly isRemote: boolean;
  fetchTop(limit: number): Promise<RankingEntry[]>;
  submit(entry: RankingEntry): Promise<RankingEntry>;
}

const VALID_CHARACTER_IDS = new Set<CharacterId>([
  'nacho_cheese',
  'ken_burgees',
  'slot_3',
  'slot_4',
]);

const VALID_STAGE_CODES = new Set<RankingStageCode>([
  'ST-1',
  'ST-2',
  'ST-3',
  'ST-4',
  'ST-5',
  'CLEAR',
]);

export function isAllowedTagChar(ch: string): boolean {
  return ch.length === 1 && ARCADE_TAG_CHARS.includes(ch);
}

/**
 * Steps a single arcade wheel slot forward (+1) or backward (-1).
 */
export function stepTagChar(current: string, delta: 1 | -1): string {
  const upper = current.toUpperCase();
  const idx = ARCADE_TAG_CHARS.indexOf(upper);
  const len = ARCADE_TAG_CHARS.length;
  if (idx === -1) {
    return delta > 0 ? ARCADE_TAG_CHARS[0] : ARCADE_TAG_CHARS[len - 1];
  }
  const next = (idx + delta + len) % len;
  return ARCADE_TAG_CHARS[next];
}

/**
 * Normalizes any raw player tag into 1..5 valid uppercase arcade characters.
 */
export function sanitizeTag(raw: string, fallback = 'ANON'): string {
  const upper = String(raw ?? '').toUpperCase();
  let filtered = '';
  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i];
    if (ARCADE_TAG_CHARS.includes(ch)) {
      filtered += ch;
    }
  }
  const trimmed = filtered.trim().slice(0, RANKING_TAG_LENGTH);
  if (trimmed.length > 0) {
    return trimmed;
  }
  const safeFallback = fallback
    .toUpperCase()
    .split('')
    .filter((ch) => ARCADE_TAG_CHARS.includes(ch))
    .join('')
    .trim()
    .slice(0, RANKING_TAG_LENGTH);
  return safeFallback.length > 0 ? safeFallback : 'ANON';
}

/**
 * Expands a tag into an exact 5-slot array padded with spaces for the arcade tumbler.
 */
export function tagToSlots(tag: string): string[] {
  const normalized = sanitizeTag(tag, 'A');
  const slots: string[] = [];
  for (let i = 0; i < RANKING_TAG_LENGTH; i++) {
    const ch = normalized[i] ?? ' ';
    slots.push(ARCADE_TAG_CHARS.includes(ch) ? ch : ' ');
  }
  return slots;
}

/**
 * Collapses 5 tumbler slots into a sanitized stored tag (1..5 chars).
 */
export function slotsToTag(slots: readonly string[], fallback = 'ANON'): string {
  return sanitizeTag(slots.join(''), fallback);
}

export function getDefaultTagForCharacter(characterId: CharacterId): string {
  switch (characterId) {
    case 'ken_burgees':
      return 'KEN';
    case 'nacho_cheese':
    default:
      return 'NACHO';
  }
}

export function formatCharacterShortLabel(characterId: CharacterId): string {
  switch (characterId) {
    case 'ken_burgees':
      return 'KEN';
    case 'nacho_cheese':
    default:
      return 'NACHO';
  }
}

export function formatStageCode(
  stageNumber: number,
  cleared = false
): RankingStageCode {
  if (cleared) return 'CLEAR';
  if (stageNumber <= 1) return 'ST-1';
  if (stageNumber === 2) return 'ST-2';
  if (stageNumber === 3) return 'ST-3';
  return stageNumber === 5 ? 'ST-5' : 'ST-4';
}

export function normalizeScore(score: number): number {
  if (!Number.isFinite(score) || score <= 0) return 0;
  return Math.floor(score);
}

/**
 * Sorts entries descending by score; ties preserve the earlier record first.
 */
export function sortRankingEntries(
  entries: readonly RankingEntry[]
): RankingEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.createdAt !== b.createdAt) {
      return a.createdAt < b.createdAt ? -1 : 1;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * Merges local and remote entries without duplicates, preferring synced entries.
 */
export function mergeRankingEntries(
  local: readonly RankingEntry[],
  remote: readonly RankingEntry[],
  limit = RANKING_MAX_LOCAL_ENTRIES
): RankingEntry[] {
  const byId = new Map<string, RankingEntry>();
  for (const entry of local) {
    byId.set(entry.id, entry);
  }
  for (const entry of remote) {
    const existing = byId.get(entry.id);
    if (!existing || entry.synced) {
      byId.set(entry.id, entry);
    }
  }
  return sortRankingEntries(Array.from(byId.values())).slice(0, Math.max(1, limit));
}

/**
 * Checks whether a run score qualifies for a leaderboard of `maxEntries` slots.
 */
export function canQualifyForRanking(
  score: number,
  entries: readonly RankingEntry[],
  maxEntries = RANKING_DEFAULT_LIMIT
): boolean {
  const normalized = normalizeScore(score);
  if (normalized <= 0) return false;
  const sorted = sortRankingEntries(entries);
  if (sorted.length < maxEntries) return true;
  return normalized > sorted[maxEntries - 1].score;
}

/**
 * Validates and coerces untrusted JSON records read from localStorage or a remote API.
 */
export function parseStoredRankingEntry(raw: unknown): RankingEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim().length > 0 ? obj.id.trim() : null;
  const deviceId =
    typeof obj.deviceId === 'string' && obj.deviceId.trim().length > 0
      ? obj.deviceId.trim()
      : 'local-device';
  const score = typeof obj.score === 'number' ? normalizeScore(obj.score) : 0;
  if (!id || score <= 0) return null;

  const tag = sanitizeTag(typeof obj.tag === 'string' ? obj.tag : 'ANON');
  const rawChar = obj.characterId as CharacterId;
  const characterId: CharacterId = VALID_CHARACTER_IDS.has(rawChar)
    ? rawChar
    : 'nacho_cheese';
  const rawStage = obj.stage as RankingStageCode;
  const stage: RankingStageCode = VALID_STAGE_CODES.has(rawStage)
    ? rawStage
    : 'ST-1';
  const createdAt =
    typeof obj.createdAt === 'string' && obj.createdAt.length > 0
      ? obj.createdAt
      : '1970-01-01T00:00:00.000Z';
  const userId =
    typeof obj.userId === 'string' && obj.userId.trim().length > 0
      ? obj.userId.trim()
      : null;
  const synced = obj.synced === true;

  return {
    id,
    deviceId,
    userId,
    tag,
    score,
    characterId,
    stage,
    createdAt,
    synced,
  };
}

/**
 * Resolves whether the leaderboard table should show the loading indicator,
 * score rows, or the empty state so first-open global fetches never flash
 * "SIN REGISTROS TODAVIA" before the remote response arrives.
 */
export function resolveRankingTableState(
  scope: RankingScope,
  remoteStatus: RemoteRankingStatus,
  remoteEntries: readonly RankingEntry[] | null,
  localEntryCount: number
): RankingTableState {
  if (scope === 'global') {
    if (remoteStatus === 'loading' && remoteEntries === null) {
      return 'loading';
    }
    const count =
      remoteEntries !== null ? remoteEntries.length : localEntryCount;
    return count > 0 ? 'rows' : 'empty';
  }
  return localEntryCount > 0 ? 'rows' : 'empty';
}

/**
 * Steps the 16-bit loading ellipsis from 0 to `maxDots` (0 -> 1 -> 2 -> 3 -> 0)
 * so dots appear one by one at a crisp arcade cadence.
 */
export function getLoadingDotCount(
  elapsedMs: number,
  stepMs = RANKING_LOADER_STEP_MS,
  maxDots = RANKING_LOADER_MAX_DOTS
): number {
  const safeStep = Math.max(1, stepMs);
  const safeMax = Math.max(1, Math.floor(maxDots));
  const safeElapsed =
    Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  return Math.floor(safeElapsed / safeStep) % (safeMax + 1);
}

/**
 * Formats a monospace loading label with trailing space padding so centered or
 * right-aligned pixel text stays rock-steady as each dot appears.
 */
export function formatLoadingLabel(
  baseLabel: string,
  dotCount: number,
  maxDots = RANKING_LOADER_MAX_DOTS
): string {
  const safeMax = Math.max(1, Math.floor(maxDots));
  const clamped = Math.max(0, Math.min(safeMax, Math.floor(dotCount)));
  return `${baseLabel}${'.'.repeat(clamped)}${' '.repeat(safeMax - clamped)}`;
}
