import { expect, test } from '@playwright/test';

test('portrait overlay asks to rotate and mentions auto-rotation lock', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto('/play');

  const overlay = page.locator('#orientation-overlay');
  await expect(overlay).toBeVisible();
  await expect(page.locator('.tc-orient-title')).toHaveText('GIRA EL CELULAR');
  const hint = page.locator('.tc-orient-hint');
  await expect(hint).toHaveText('SI NO GIRA, ACTIVA LA ROTACION AUTOMATICA');
  await expect(hint).toBeVisible();

  const box = await hint.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  await context.close();
});
