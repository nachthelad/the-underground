import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import {
  ARCADE_TAG_CHARS,
  canQualifyForRanking,
  formatLoadingLabel,
  formatStageCode,
  getDefaultTagForCharacter,
  getLoadingDotCount,
  mergeRankingEntries,
  parseStoredRankingEntry,
  RANKING_LOADER_MAX_DOTS,
  RANKING_LOADER_STEP_MS,
  RANKING_TAG_LENGTH,
  resolveRankingTableState,
  sanitizeTag,
  slotsToTag,
  sortRankingEntries,
  stepTagChar,
  tagToSlots,
  type LeaderboardProvider,
  type RankingEntry,
} from '../src/systems/ranking.ts';
import {
  DEVICE_ID_STORAGE_KEY,
  PLAYER_TAG_STORAGE_KEY,
  RANKING_STORAGE_KEY,
  RankingManager,
} from '../src/systems/RankingManager.ts';
import {
  buildSupabaseHeaders,
  createSupabaseLeaderboardProviderFromEnv,
  isLegacySupabaseJwt,
  resolveSupabaseConfig,
  SupabaseLeaderboardProvider,
} from '../src/systems/SupabaseLeaderboardProvider.ts';

function withMockLocalStorage(
  initial: Record<string, string>,
  fn: (store: Map<string, string>) => Promise<void> | void
): Promise<void> | void {
  const store = new Map<string, string>(Object.entries(initial));
  const fakeLocalStorage = {
    getItem(key: string): string | null {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
  };
  const originalWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = { localStorage: fakeLocalStorage };

  const restore = (): void => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  };

  try {
    const result = fn(store);
    if (result && typeof (result as Promise<void>).then === 'function') {
      return (result as Promise<void>).finally(restore);
    }
    restore();
    return undefined;
  } catch (err) {
    restore();
    throw err;
  }
}

describe('Arcade 5-letter tag wheel & sanitization', () => {
  it('wraps cleanly forward and backward across the full arcade charset', () => {
    assert.equal(stepTagChar('A', 1), 'B');
    assert.equal(stepTagChar('Z', 1), '0');
    assert.equal(stepTagChar(' ', 1), 'A');
    assert.equal(stepTagChar('A', -1), ' ');
    assert.equal(stepTagChar(' ', -1), '.');
    assert.equal(stepTagChar('?', 1), ARCADE_TAG_CHARS[0]);
    assert.equal(
      stepTagChar('?', -1),
      ARCADE_TAG_CHARS[ARCADE_TAG_CHARS.length - 1]
    );
  });

  it('sanitizes tags to 1..5 uppercase arcade characters and round-trips 5 slots', () => {
    assert.equal(sanitizeTag('nacho'), 'NACHO');
    assert.equal(sanitizeTag('  ken!  '), 'KEN');
    assert.equal(sanitizeTag('abcdefg'), 'ABCDE');
    assert.equal(sanitizeTag('   ', 'KEN'), 'KEN');
    assert.equal(sanitizeTag('@@@'), 'ANON');

    const slots = tagToSlots('ken');
    assert.equal(slots.length, RANKING_TAG_LENGTH);
    assert.deepEqual(slots, ['K', 'E', 'N', ' ', ' ']);
    assert.equal(slotsToTag(slots), 'KEN');

    assert.equal(getDefaultTagForCharacter('nacho_cheese'), 'NACHO');
    assert.equal(getDefaultTagForCharacter('ken_burgees'), 'KEN');
    assert.equal(formatStageCode(1, false), 'ST-1');
    assert.equal(formatStageCode(3, false), 'ST-3');
    assert.equal(formatStageCode(4, true), 'CLEAR');
  });
});

describe('Leaderboard sorting, qualification, and cloud merge', () => {
  const makeEntry = (overrides: Partial<RankingEntry>): RankingEntry => ({
    id: overrides.id ?? 'e1',
    deviceId: overrides.deviceId ?? 'dev-1',
    userId: overrides.userId ?? null,
    tag: overrides.tag ?? 'NACHO',
    score: overrides.score ?? 10000,
    characterId: overrides.characterId ?? 'nacho_cheese',
    stage: overrides.stage ?? 'ST-1',
    createdAt: overrides.createdAt ?? '2026-01-01T00:00:00.000Z',
    synced: overrides.synced ?? false,
  });

  it('sorts descending by score and breaks ties with earliest timestamp first', () => {
    const sorted = sortRankingEntries([
      makeEntry({ id: 'b', score: 15000, createdAt: '2026-01-02T00:00:00.000Z' }),
      makeEntry({ id: 'a', score: 15000, createdAt: '2026-01-01T00:00:00.000Z' }),
      makeEntry({ id: 'c', score: 25000, createdAt: '2026-01-03T00:00:00.000Z' }),
    ]);

    assert.deepEqual(
      sorted.map((e) => e.id),
      ['c', 'a', 'b']
    );
  });

  it('evaluates Top 10 qualification accurately', () => {
    const full = Array.from({ length: 10 }, (_, idx) =>
      makeEntry({ id: `id-${idx}`, score: (10 - idx) * 1000 })
    );
    assert.equal(canQualifyForRanking(0, []), false);
    assert.equal(canQualifyForRanking(500, full.slice(0, 5), 10), true);
    assert.equal(canQualifyForRanking(1000, full, 10), false);
    assert.equal(canQualifyForRanking(1001, full, 10), true);
  });

  it('deduplicates local and remote entries preferring synced cloud records', () => {
    const local = [
      makeEntry({ id: 'shared', score: 20000, synced: false, userId: null }),
      makeEntry({ id: 'local-only', score: 18000, synced: false }),
    ];
    const remote = [
      makeEntry({ id: 'shared', score: 20000, synced: true, userId: 'google-1' }),
      makeEntry({ id: 'remote-top', score: 42000, synced: true, tag: 'BOSS1' }),
    ];

    const merged = mergeRankingEntries(local, remote, 10);
    assert.deepEqual(
      merged.map((e) => e.id),
      ['remote-top', 'shared', 'local-only']
    );
    assert.equal(merged[1].synced, true);
    assert.equal(merged[1].userId, 'google-1');
  });

  it('defensively rejects malformed stored entries', () => {
    assert.equal(parseStoredRankingEntry(null), null);
    assert.equal(parseStoredRankingEntry({ id: 'x', score: 0 }), null);
    const parsed = parseStoredRankingEntry({
      id: 'ok-1',
      deviceId: 'dev-9',
      tag: '  n@cho!! ',
      score: 12345.9,
      characterId: 'unknown',
      stage: 'BAD',
    });
    assert.ok(parsed);
    assert.equal(parsed.tag, 'NCHO');
    assert.equal(parsed.score, 12345);
    assert.equal(parsed.characterId, 'nacho_cheese');
    assert.equal(parsed.stage, 'ST-1');
  });
});

describe('RankingManager persistence & remote provider readiness', () => {
  it('persists deviceId, lastTag, and ranked entries while ignoring practice runs', () => {
    withMockLocalStorage({}, (store) => {
      const mgr = new RankingManager();
      const deviceId = mgr.getDeviceId();
      assert.ok(deviceId.length >= 8);
      assert.equal(store.get(DEVICE_ID_STORAGE_KEY), deviceId);

      // Practice mode and zero-score runs must never persist
      assert.equal(
        mgr.submitRun('practice', {
          tag: 'CHEAT',
          score: 99999,
          characterId: 'nacho_cheese',
          stage: 'CLEAR',
        }),
        null
      );
      assert.equal(
        mgr.submitRun('arcade', {
          tag: 'ZERO',
          score: 0,
          characterId: 'nacho_cheese',
          stage: 'ST-1',
        }),
        null
      );
      assert.equal(mgr.getLocalEntries().length, 0);

      const e1 = mgr.submitRun(
        'arcade',
        {
          tag: 'nacho',
          score: 18500,
          characterId: 'nacho_cheese',
          stage: 'ST-2',
        },
        '2026-01-01T10:00:00.000Z'
      );
      const e2 = mgr.submitRun(
        'arcade',
        {
          tag: 'ken1',
          score: 32000,
          characterId: 'ken_burgees',
          stage: 'CLEAR',
        },
        '2026-01-01T11:00:00.000Z'
      );

      assert.ok(e1 && e2);
      assert.equal(store.get(PLAYER_TAG_STORAGE_KEY), 'KEN1');
      assert.equal(mgr.getLastTag(), 'KEN1');

      // Reload from fresh manager instance using same localStorage
      const reloaded = new RankingManager();
      assert.equal(reloaded.getDeviceId(), deviceId);
      const top = reloaded.getLocalEntries(10);
      assert.deepEqual(
        top.map((e) => [e.tag, e.score, e.stage]),
        [
          ['KEN1', 32000, 'CLEAR'],
          ['NACHO', 18500, 'ST-2'],
        ]
      );
      assert.equal(reloaded.getUnsyncedEntries().length, 2);
      assert.ok(store.has(RANKING_STORAGE_KEY));
    });
  });

  it('merges remote LeaderboardProvider entries and falls back cleanly offline', async () => {
    await withMockLocalStorage({}, async () => {
      const mgr = new RankingManager();
      const localEntry = mgr.submitRun(
        'arcade',
        {
          tag: 'LOC1',
          score: 12000,
          characterId: 'nacho_cheese',
          stage: 'ST-1',
        },
        '2026-01-01T10:00:00.000Z'
      );
      assert.ok(localEntry);

      const onlineProvider: LeaderboardProvider = {
        id: 'mock-supabase',
        isRemote: true,
        async fetchTop() {
          return [
            {
              id: 'cloud-1',
              deviceId: 'other-device',
              userId: 'google-uid-1',
              tag: 'PRO99',
              score: 55000,
              characterId: 'ken_burgees',
              stage: 'CLEAR',
              createdAt: '2026-01-01T09:00:00.000Z',
              synced: true,
            },
          ];
        },
        async submit(entry) {
          return { ...entry, synced: true };
        },
      };

      mgr.setRemoteProvider(onlineProvider);
      const res = await mgr.fetchTop(10);
      assert.equal(res.source, 'remote');
      assert.deepEqual(
        res.entries.map((e) => e.tag),
        ['PRO99', 'LOC1']
      );

      // Offline fallback returns local entries without throwing
      mgr.setRemoteProvider({
        id: 'offline-supabase',
        isRemote: true,
        async fetchTop() {
          throw new Error('Network unreachable');
        },
        async submit() {
          throw new Error('Network unreachable');
        },
      });
      const fallback = await mgr.fetchTop(10);
      assert.equal(fallback.source, 'local');
      assert.deepEqual(
        fallback.entries.map((e) => e.tag),
        ['LOC1']
      );
    });
  });

  it('flushes pending unsynced local entries automatically when fetching global top', async () => {
    await withMockLocalStorage({}, async () => {
      const mgr = new RankingManager();
      const offlineRun = mgr.submitRun(
        'arcade',
        {
          tag: 'OFFLN',
          score: 22000,
          characterId: 'nacho_cheese',
          stage: 'ST-2',
        },
        '2026-01-01T10:00:00.000Z'
      );
      assert.ok(offlineRun);
      assert.equal(mgr.getUnsyncedEntries().length, 1);

      const submittedIds: string[] = [];
      mgr.setRemoteProvider({
        id: 'mock-supabase',
        isRemote: true,
        async submit(entry) {
          submittedIds.push(entry.id);
          return { ...entry, synced: true };
        },
        async fetchTop() {
          return [{ ...offlineRun, synced: true }];
        },
      });

      const res = await mgr.fetchTop(10);
      assert.equal(res.source, 'remote');
      assert.deepEqual(submittedIds, [offlineRun.id]);
      assert.equal(mgr.getUnsyncedEntries().length, 0);
    });
  });
});

describe('SupabaseLeaderboardProvider (REST + publishable key compatibility)', () => {
  it('resolves NEXT_PUBLIC_* and VITE_* env vars and formats headers properly', () => {
    assert.equal(resolveSupabaseConfig({}), null);
    assert.equal(
      resolveSupabaseConfig({
        NEXT_PUBLIC_SUPABASE_URL: 'not-a-url',
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abc',
      }),
      null
    );

    const cfg = resolveSupabaseConfig({
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co/',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test123',
    });
    assert.deepEqual(cfg, {
      url: 'https://demo.supabase.co',
      apiKey: 'sb_publishable_test123',
    });

    // Publishable keys MUST use apikey only (no Authorization Bearer)
    assert.equal(isLegacySupabaseJwt('sb_publishable_test123'), false);
    const pubHeaders = buildSupabaseHeaders('sb_publishable_test123');
    assert.equal(pubHeaders.apikey, 'sb_publishable_test123');
    assert.equal(pubHeaders.Authorization, undefined);

    // Legacy anon JWTs include Authorization Bearer
    const fakeJwt = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.sig';
    assert.equal(isLegacySupabaseJwt(fakeJwt), true);
    const jwtHeaders = buildSupabaseHeaders(fakeJwt);
    assert.equal(jwtHeaders.apikey, fakeJwt);
    assert.equal(jwtHeaders.Authorization, `Bearer ${fakeJwt}`);

    // Authenticated Google user JWT overrides Authorization cleanly even with sb_publishable_
    const authHeaders = buildSupabaseHeaders('sb_publishable_test123', {}, fakeJwt);
    assert.equal(authHeaders.apikey, 'sb_publishable_test123');
    assert.equal(authHeaders.Authorization, `Bearer ${fakeJwt}`);
  });

  it('fetches sorted rows and submits idempotently to PostgREST', async () => {
    const calls: Array<{ url: string; method: string; headers: Record<string, string>; body?: string }> = [];

    const mockFetch: typeof fetch = (async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({
        url,
        method,
        headers,
        body: typeof init?.body === 'string' ? init.body : undefined,
      });

      if (method === 'GET') {
        return new Response(
          JSON.stringify([
            {
              id: 'uuid-1',
              device_id: 'dev-1',
              user_id: null,
              tag: 'NACHO',
              score: 54000,
              character_id: 'nacho_cheese',
              stage: 'CLEAR',
              created_at: '2026-01-01T00:00:00.000Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify([]), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const provider = createSupabaseLeaderboardProviderFromEnv(
      {
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_key_xyz',
      },
      { fetchImpl: mockFetch }
    );
    assert.ok(provider instanceof SupabaseLeaderboardProvider);

    const top = await provider.fetchTop(10);
    assert.equal(top.length, 1);
    assert.equal(top[0].tag, 'NACHO');
    assert.equal(top[0].score, 54000);
    assert.equal(top[0].synced, true);
    assert.ok(calls[0].url.includes('/rest/v1/ranking_scores?'));
    assert.equal(calls[0].headers.apikey, 'sb_publishable_key_xyz');
    assert.equal(calls[0].headers.Authorization, undefined);

    const saved = await provider.submit({
      id: 'uuid-2',
      deviceId: 'dev-2',
      userId: null,
      tag: 'KEN99',
      score: 31000,
      characterId: 'ken_burgees',
      stage: 'ST-4',
      createdAt: '2026-01-02T00:00:00.000Z',
      synced: false,
    });
    assert.equal(saved.synced, true);
    assert.equal(calls[1].method, 'POST');
    assert.ok(calls[1].url.includes('on_conflict=id'));
    assert.ok(calls[1].headers.Prefer?.includes('ignore-duplicates'));
    assert.ok(calls[1].body?.includes('"character_id":"ken_burgees"'));
  });
});

describe('RankingScene one-shot entryRun lifecycle guard', () => {
  it('clears cached Phaser scene settings data and passes empty data from TitleScene', () => {
    const titleSrc = fs.readFileSync('src/scenes/TitleScene.ts', 'utf8');
    const rankingSrc = fs.readFileSync('src/scenes/RankingScene.ts', 'utf8');

    assert.match(
      titleSrc,
      /this\.scene\.start\(SCENE_KEYS\.RANKING,\s*\{\s*\}\)/,
      'TitleScene must pass an explicit empty object {} when starting RankingScene so Phaser does not replay a previous run entryRun'
    );

    assert.match(
      rankingSrc,
      /this\.sys\.settings\.data\s*=\s*\{\s*\}/,
      'RankingScene must clear this.sys.settings.data after consuming entryRun'
    );
  });

  it('sets remoteStatus to loading before rendering leaderboard rows on initial open', () => {
    const rankingSrc = fs.readFileSync('src/scenes/RankingScene.ts', 'utf8');
    const buildIdx = rankingSrc.indexOf('private buildViewMode(');
    assert.ok(buildIdx >= 0);
    const buildBody = rankingSrc.slice(buildIdx, buildIdx + 3000);
    const loadingAssignIdx = buildBody.indexOf("this.remoteStatus = 'loading'");
    const renderRowsIdx = buildBody.indexOf('this.renderLeaderboardRows(');

    assert.ok(
      loadingAssignIdx >= 0 && renderRowsIdx > loadingAssignIdx,
      'RankingScene must enter loading state before calling renderLeaderboardRows so first-open never flashes SIN REGISTROS TODAVIA'
    );
  });
});

describe('Ranking 16-bit loading state & animated ellipsis', () => {
  const sampleEntry: RankingEntry = {
    id: 'e-load-1',
    deviceId: 'dev-1',
    userId: null,
    tag: 'NACHO',
    score: 25000,
    characterId: 'nacho_cheese',
    stage: 'CLEAR',
    createdAt: '2026-01-01T00:00:00.000Z',
    synced: true,
  };

  it('resolves loading, rows, and empty table states cleanly across scopes', () => {
    // Global loading always shows loader until remote results arrive (even with 0 or N local scores)
    assert.equal(resolveRankingTableState('global', 'loading', null, 0), 'loading');
    assert.equal(resolveRankingTableState('global', 'loading', null, 3), 'loading');

    // Once resolved, displays rows or empty state accurately
    assert.equal(resolveRankingTableState('global', 'live', [sampleEntry], 0), 'rows');
    assert.equal(resolveRankingTableState('global', 'live', [], 0), 'empty');
    assert.equal(resolveRankingTableState('global', 'offline', [], 0), 'empty');
    assert.equal(resolveRankingTableState('global', 'offline', [sampleEntry], 1), 'rows');

    // Local scope is synchronous and never blocks behind the remote loader
    assert.equal(resolveRankingTableState('local', 'loading', null, 0), 'empty');
    assert.equal(resolveRankingTableState('local', 'loading', null, 2), 'rows');
  });

  it('steps dots one by one (0 -> 1 -> 2 -> 3 -> 0) with constant-width monospace padding', () => {
    const step = RANKING_LOADER_STEP_MS;
    assert.equal(getLoadingDotCount(0), 0);
    assert.equal(getLoadingDotCount(step - 1), 0);
    assert.equal(getLoadingDotCount(step), 1);
    assert.equal(getLoadingDotCount(step * 2), 2);
    assert.equal(getLoadingDotCount(step * 3), 3);
    assert.equal(getLoadingDotCount(step * 4), 0);
    assert.equal(getLoadingDotCount(-100), 0);
    assert.equal(getLoadingDotCount(Number.NaN), 0);

    const frames = [0, 1, 2, 3].map((n) => formatLoadingLabel('CARGANDO', n));
    assert.deepEqual(frames, [
      'CARGANDO   ',
      'CARGANDO.  ',
      'CARGANDO.. ',
      'CARGANDO...',
    ]);
    // Identical length across all frames keeps centered PixelFont text rock-steady
    const expectedLen = 'CARGANDO'.length + RANKING_LOADER_MAX_DOTS;
    for (const frame of frames) {
      assert.equal(frame.length, expectedLen);
    }

    // Clamps out-of-bounds dot counts safely
    assert.equal(formatLoadingLabel('CARGANDO', -5), 'CARGANDO   ');
    assert.equal(formatLoadingLabel('CARGANDO', 99), 'CARGANDO...');
  });
});
