import { expect, test, type Page } from '@playwright/test';

async function meleeHintVisible(page: Page): Promise<boolean> {
  const screenshot = await page.screenshot();
  return page.evaluate(async (png) => {
    const response = await fetch('data:image/png;base64,' + png);
    const image = await createImageBitmap(await response.blob());
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is unavailable');
    context.drawImage(image, 0, 0);
    const x = Math.floor(image.width / 2);
    const y = Math.round(240 * image.height / 270);
    const data = context.getImageData(x, y - 2, 1, 5).data;
    return [0, 4, 8, 12, 16].some((i) =>
      data[i] === 251 && data[i + 1] === 191 && data[i + 2] === 36
    );
  }, screenshot.toString('base64'));
}

test('introduces the shield punch on approach and retires the cue after the encounter', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  await page.clock.install();
  await page.goto('/play');
  await page.clock.runFor(1200);
  await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
  await page.keyboard.press('Enter');
  await page.clock.runFor(600);
  await expect(page.locator('html')).toHaveAttribute('data-scene', 'CharacterSelectScene');
  await page.keyboard.press('Enter');
  await page.clock.runFor(600);
  await expect(page.locator('html')).toHaveAttribute('data-stage', '1');
  expect(await meleeHintVisible(page)).toBe(false);

  await page.keyboard.down('d');
  await page.keyboard.down('j');
  await page.clock.runFor(900);
  expect(await meleeHintVisible(page)).toBe(true);

  await page.clock.runFor(1750);
  await page.keyboard.up('d');
  await page.clock.runFor(650);
  await page.keyboard.up('j');
  expect(await meleeHintVisible(page)).toBe(false);
});
