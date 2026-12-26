import { expect, test } from '@playwright/test';

test.describe('Production preview smoke & security checks', () => {
  test('loads title screen with zero 404s (including favicon) and enters Stage 1 without pageerror', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    const notFoundUrls: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err));
    page.on('response', (res) => {
      if (res.status() === 404) {
        notFoundUrls.push(res.url());
      }
    });

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    // Enter Character Select -> confirm Nacho Cheese -> enter Stage 1
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'CharacterSelectScene'
    );

    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'GameScene');
    await expect(page.locator('html')).toHaveAttribute('data-stage', '1');

    // Let a few frames tick in gameplay
    await page.waitForTimeout(300);

    expect(notFoundUrls, `Unexpected 404 responses: ${notFoundUrls.join(', ')}`).toEqual(
      []
    );
    expect(pageErrors, `Unexpected page errors: ${pageErrors.map((e) => e.message).join('; ')}`).toEqual(
      []
    );
  });

  test('resolves assets from the root on a cold /play/ navigation', async ({ page }) => {
    const nestedRequests: string[] = [];
    page.on('request', request => {
      if (new URL(request.url()).pathname.startsWith('/play/assets/')) {
        nestedRequests.push(request.url());
      }
    });

    await page.goto('/play/?stage=2&check=a%2Fb#x');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page).toHaveURL('/play?stage=2&check=a%2Fb#x');
    expect(nestedRequests).toEqual([]);
  });

  test('displays pre-existing localStorage high score on the title screen', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('the_underground_high_score', '12345');
    });

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('html')).toHaveAttribute('data-high-score', '012345');

    const stored = await page.evaluate(() =>
      window.localStorage.getItem('the_underground_high_score')
    );
    expect(stored).toBe('12345');
  });

  test('ignores stage query parameters and F2–F4 and F6 debug shortcuts in production build', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // ?stage=2 must NOT bypass TitleScene or jump to Stage 2
    await page.goto('/play?stage=2');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await page.goto('/play?stage=3');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await page.goto('/play?stage=4');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await page.goto('/play?stage=5');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await page.goto('/play?preview=convoy');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    // Enter Stage 1 normally
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'CharacterSelectScene'
    );
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'GameScene');
    await expect(page.locator('html')).toHaveAttribute('data-stage', '1');
    await expect(page.locator('html')).toHaveAttribute('data-boss-arena', 'false');

    // Debug keys for Stage 2, boss arenas, and Convoy must do nothing in production
    await page.keyboard.press('F2');
    await page.waitForTimeout(250);
    await expect(page.locator('html')).toHaveAttribute('data-stage', '1');

    await page.keyboard.press('F3');
    await page.keyboard.press('F4');
    await page.keyboard.press('F6');
    await page.waitForTimeout(250);
    await expect(page.locator('html')).toHaveAttribute('data-stage', '1');
    await expect(page.locator('html')).toHaveAttribute('data-boss-arena', 'false');

    expect(pageErrors).toEqual([]);
  });
});
