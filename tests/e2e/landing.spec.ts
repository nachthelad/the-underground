import { expect, test } from '@playwright/test';

test.describe('Official website landing page (/)', () => {
  test('renders cleanly in Spanish on desktop, switches to English with persistence, and supports interactive sections', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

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
