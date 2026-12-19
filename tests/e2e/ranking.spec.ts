import { expect, test } from '@playwright/test';

test.describe('Arcade RankingScene', () => {
  test('renders seeded local Top 10 entries and returns cleanly to TitleScene', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.route('**/rest/v1/ranking_scores*', async (route) => {
      const method = route.request().method();
      if (method === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: '[]',
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: '00000000-0000-4000-8000-000000000001',
            device_id: 'remote-dev-1',
            user_id: null,
            tag: 'CLOUD',
            score: 62000,
            character_id: 'nacho_cheese',
            stage: 'CLEAR',
            created_at: '2026-01-01T00:00:00.000Z',
          },
        ]),
      });
    });

    await page.addInitScript(() => {
      window.localStorage.setItem(
        'the_underground_ranking_v1',
        JSON.stringify([
          {
            id: '00000000-0000-4000-8000-000000000011',
            deviceId: 'dev-e2e',
            userId: null,
            tag: 'NACHO',
            score: 48500,
            characterId: 'nacho_cheese',
            stage: 'CLEAR',
            createdAt: '2026-01-01T00:00:00.000Z',
            synced: true,
          },
          {
            id: '00000000-0000-4000-8000-000000000012',
            deviceId: 'dev-e2e',
            userId: null,
            tag: 'KEN99',
            score: 31200,
            characterId: 'ken_burgees',
            stage: 'ST-4',
            createdAt: '2026-01-01T01:00:00.000Z',
            synced: true,
          },
          {
            id: '00000000-0000-4000-8000-000000000013',
            deviceId: 'dev-e2e',
            userId: null,
            tag: 'ARC-1',
            score: 19400,
            characterId: 'nacho_cheese',
            stage: 'ST-3',
            createdAt: '2026-01-01T02:00:00.000Z',
            synced: true,
          },
        ])
      );
    });

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    // Navigate to RANKING (index 2)
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');

    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'RankingScene'
    );
    await expect(page.locator('html')).toHaveAttribute(
      'data-ranking-mode',
      'view'
    );

    // If Supabase env is configured, Global merges remote + local (4) and Tab switches to local (3)
    const scope = await page.locator('html').getAttribute('data-ranking-scope');
    if (scope === 'global') {
      await expect(page.locator('html')).toHaveAttribute(
        'data-ranking-count',
        '4'
      );
      await page.keyboard.press('Tab');
      await expect(page.locator('html')).toHaveAttribute(
        'data-ranking-scope',
        'local'
      );
      await expect(page.locator('html')).toHaveAttribute(
        'data-ranking-count',
        '3'
      );
    } else {
      await expect(page.locator('html')).toHaveAttribute(
        'data-ranking-count',
        '3'
      );
    }

    // Return to TitleScene with Enter
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    expect(pageErrors).toEqual([]);
  });

  test('shows loading state before remote global results arrive on a fresh device', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    let releaseRemoteFetch: (() => void) | null = null;
    const remoteFetchPending = new Promise<void>((resolve) => {
      releaseRemoteFetch = resolve;
    });

    await page.route('**/rest/v1/ranking_scores*', async (route) => {
      await remoteFetchPending;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: '00000000-0000-4000-8000-000000000099',
            device_id: 'remote-dev-first',
            user_id: null,
            tag: 'FIRST',
            score: 77700,
            character_id: 'nacho_cheese',
            stage: 'CLEAR',
            created_at: '2026-01-01T00:00:00.000Z',
          },
        ]),
      });
    });

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');

    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'RankingScene'
    );

    const scope = await page.locator('html').getAttribute('data-ranking-scope');
    if (scope === 'global') {
      await expect(page.locator('html')).toHaveAttribute(
        'data-ranking-status',
        'loading'
      );
      await expect(page.locator('html')).toHaveAttribute(
        'data-ranking-count',
        '0'
      );

      releaseRemoteFetch?.();

      await expect(page.locator('html')).toHaveAttribute(
        'data-ranking-status',
        'live'
      );
      await expect(page.locator('html')).toHaveAttribute(
        'data-ranking-count',
        '1'
      );
    } else {
      releaseRemoteFetch?.();
      await expect(page.locator('html')).toHaveAttribute(
        'data-ranking-status',
        'local'
      );
    }

    expect(pageErrors).toEqual([]);
  });
});
