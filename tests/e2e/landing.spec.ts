import { expect, test } from '@playwright/test';

test.describe('Official website landing page (/)', () => {
  test('all four boss previews animate and respect reduced motion', async ({ page }) => {
    await page.goto('/');
    const previews = page.locator('canvas.boss-preview');
    await expect(previews).toHaveCount(4);
    for (const preview of await previews.all()) {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await preview.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const snapshot = () => preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
      const first = await snapshot();
      await expect.poll(async () => (await snapshot()) !== first).toBe(true);
      const next = await snapshot();
      await expect.poll(async () => (await snapshot()) !== next).toBe(true);

      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.waitForTimeout(100);
      const still = await snapshot();
      await page.waitForTimeout(350);
      expect((await snapshot()) === still).toBe(true);
    }
  });

  test('renders cleanly in Spanish on desktop, loads real media without 404s, switches language, and navigates to /play', async ({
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

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Wait for hero gameplay reel to decode and expose its pause control
    await expect(page.locator('[data-video-toggle="hero"]')).toBeVisible({
      timeout: 10_000,
    });

    // Spanish default
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('h1')).toHaveText('THE UNDERGROUND');
    await expect(page.locator('[data-cta-play="hero"]')).toHaveAttribute(
      'href',
      './play'
    );
    await expect(page.locator('[data-cta-windows="hero"]')).toHaveAttribute(
      'href',
      'https://github.com/nachthelad/the-underground/releases/latest'
    );
    await expect(page.locator('[data-cta-windows="hero"]')).toHaveAttribute(
      'target',
      '_blank'
    );
    await expect(page.locator('.footer-author-link')).toHaveAttribute(
      'href',
      'https://nachthelad.com.ar'
    );

    // Zero horizontal overflow on desktop
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(desktopOverflow).toBe(false);

    // Switch language to English and verify persistence across reload
    await page.locator('[data-lang-btn="en"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[data-cta-play="hero"] .cta-main')).toHaveText(
      'Play online'
    );

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[data-cta-play="hero"] .cta-main')).toHaveText(
      'Play online'
    );

    // Switch back to Spanish
    await page.locator('[data-lang-btn="es"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');

    // Interactive Operative Dossier: switch Nacho -> Ken + Laser + Shoot
    await page.locator('[data-operative-tab="ken_burgees"]').click();
    await expect(page.locator('.dossier-name')).toHaveText('KEN BURGEES');
    await expect(page.locator('.dossier-codename')).toHaveText('TECH SPECIALIST');

    await page.locator('[data-weapon-preview="laser"]').click();
    await expect(page.locator('[data-weapon-preview="laser"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    await page.locator('[data-pose-preview="shoot"]').click();
    await expect(page.locator('.sprite-actor')).toHaveAttribute(
      'data-pose',
      'shoot'
    );

    // Controls Tabs: switch to Gamepad and Mobile
    await page.locator('[data-control-tab="gamepad"]').click();
    await expect(page.locator('[data-control-tab="gamepad"]')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(page.locator('.controls-rows')).toContainText('Plug & Play');

    await page.locator('[data-control-tab="mobile"]').click();
    await expect(page.locator('.controls-rows')).toContainText('Botón + Toque');

    // Gallery Lightbox open, step next with keyboard, close with Escape
    await page.locator('[data-gallery-index="0"]').click();
    const lightbox = page.locator('[data-lightbox="true"]');
    await expect(lightbox).toBeVisible();
    await expect(page.locator('[data-lightbox-counter="true"]')).toContainText(
      '1 / 8'
    );

    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-lightbox-counter="true"]')).toContainText(
      '2 / 8'
    );

    await page.keyboard.press('Escape');
    await expect(lightbox).toBeHidden();

    // Clicking Play Online navigates cleanly to /play and boots Phaser TitleScene
    await page.locator('[data-cta-play="hero"]').click();
    await expect(page).toHaveURL(/\/play(?:\.html)?$/);
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    expect(
      notFoundUrls,
      `Unexpected 404 responses on landing: ${notFoundUrls.join(', ')}`
    ).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('adapts cleanly to mobile viewport (390x844) with zero horizontal overflow', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('[data-lang-btn="en"]')).toBeVisible();
    await expect(page.locator('[data-cta-play="hero"]')).toBeVisible();

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileOverflow).toBe(false);
    expect(pageErrors).toEqual([]);
  });
});
