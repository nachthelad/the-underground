import { expect, test, type CDPSession, type Page } from '@playwright/test';

async function tapCanvasGamePoint(
  page: Page,
  cdp: CDPSession,
  gx: number,
  gy: number,
  pointerId: number
): Promise<void> {
  const pt = await page.evaluate(
    ({ x, y }) => {
      const canvas = document.querySelector('canvas');
      if (!canvas) throw new Error('canvas not found');
      const r = canvas.getBoundingClientRect();
      return {
        vx: Math.round(r.left + (x / 480) * r.width),
        vy: Math.round(r.top + (y / 270) * r.height),
      };
    },
    { x: gx, y: gy }
  );

  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: pt.vx, y: pt.vy, id: pointerId }],
  });
  await page.waitForTimeout(30);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
}

async function tapElement(
  page: Page,
  cdp: CDPSession,
  selector: string,
  pointerId: number
): Promise<void> {
  const loc = page.locator(selector);
  await expect(loc).toBeVisible();
  const box = await loc.boundingBox();
  expect(box).not.toBeNull();
  const x = Math.round(box!.x + box!.width / 2);
  const y = Math.round(box!.y + box!.height / 2);

  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: pointerId }],
  });
  await page.waitForTimeout(30);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
}

test.describe('Touch control schemes selection, persistence, and practice mode', () => {
  test('switches schemes with reload persistence, runs practice mode, and protects high score', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 844, height: 390 },
      deviceScaleFactor: 3,
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // Seed an existing high score (only if missing so reload preserves state)
    await page.addInitScript(() => {
      if (window.localStorage.getItem('the_underground_high_score') === null) {
        window.localStorage.setItem('the_underground_high_score', '12345');
      }
    });

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('html')).toHaveAttribute(
      'data-control-scheme',
      'button-tap'
    );
    await expect(page.locator('html')).not.toHaveAttribute('data-practice', 'true');

    // Open CONFIGURACION -> CONTROLES from TitleScene
    await tapCanvasGamePoint(page, cdp, 240, 159, 1);
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'SettingsScene'
    );
    await tapCanvasGamePoint(page, cdp, 240, 182, 11);
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'ControlsScene'
    );
    await expect(page.locator('html')).toHaveAttribute(
      'data-control-scheme',
      'button-tap'
    );

    // Select CLASICO (3rd card centered at game coords 240, 171)
    await tapCanvasGamePoint(page, cdp, 240, 171, 2);
    await expect(page.locator('html')).toHaveAttribute(
      'data-control-scheme',
      'classic'
    );
    const storedAfterSelect = await page.evaluate(() =>
      window.localStorage.getItem('the_underground_control_scheme')
    );
    expect(storedAfterSelect).toBe('classic');

    // Reload and confirm persistence in localStorage, ControlsScene, and in-game controls
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('html')).toHaveAttribute(
      'data-control-scheme',
      'classic'
    );
    const storedAfterReload = await page.evaluate(() =>
      window.localStorage.getItem('the_underground_control_scheme')
    );
    expect(storedAfterReload).toBe('classic');

    // Re-open CONFIGURACION -> CONTROLES -> verify classic still active -> enter PROBAR
    await tapCanvasGamePoint(page, cdp, 240, 159, 3);
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'SettingsScene'
    );
    await tapCanvasGamePoint(page, cdp, 240, 182, 12);
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'ControlsScene'
    );
    await expect(page.locator('html')).toHaveAttribute(
      'data-control-scheme',
      'classic'
    );

    // PROBAR button (right button centered at game coords 343, 228)
    await tapCanvasGamePoint(page, cdp, 343, 228, 4);
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'GameScene');
    await expect(page.locator('html')).toHaveAttribute('data-practice', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-stage', '1');

    // Classic scheme controls visible in-game: JUMP + FIRE + BOMB visible, gesture zone hidden
    await expect(page.locator('#tc-btn-jump')).toBeVisible();
    await expect(page.locator('#tc-btn-fire')).toBeVisible();
    await expect(page.locator('#tc-btn-bomb')).toBeVisible();
    await expect(page.locator('#tc-gesture-zone')).toBeHidden();

    // Open Pause menu -> verify live CONTROLES switcher and SALIR button in practice
    await tapElement(page, cdp, '#tc-btn-pause', 5);
    await expect(page.locator('#touch-menu-overlay')).toHaveClass(/is-visible/);
    await expect(page.locator('#tm-btn-scheme')).toContainText('CONTROLES:');
    await expect(page.locator('#tm-btn-scheme')).toContainText('CLASICO');
    await expect(page.locator('[data-tm-action="exit-title"]')).toHaveText('SALIR');

    // Cycle scheme live: classic -> button-tap
    await tapElement(page, cdp, '#tm-btn-scheme', 6);
    await expect(page.locator('#tm-btn-scheme')).toContainText('BOTON + TOQUE');
    await expect(page.locator('html')).toHaveAttribute(
      'data-control-scheme',
      'button-tap'
    );

    // Resume and verify button-tap layout: JUMP + gesture zone + BOMB visible, FIRE hidden
    await tapElement(page, cdp, '[data-tm-action="resume"]', 7);
    await expect(page.locator('#touch-menu-overlay')).not.toHaveClass(/is-visible/);
    await expect(page.locator('#tc-btn-jump')).toBeVisible();
    await expect(page.locator('#tc-btn-fire')).toBeHidden();
    await expect(page.locator('#tc-gesture-zone')).toBeVisible();
    await expect(page.locator('#tc-btn-bomb')).toBeVisible();

    // Pause -> SALIR returns to ControlsScene and clears data-practice
    await tapElement(page, cdp, '#tc-btn-pause', 8);
    await expect(page.locator('#touch-menu-overlay')).toHaveClass(/is-visible/);
    await tapElement(page, cdp, '[data-tm-action="exit-title"]', 9);
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'ControlsScene'
    );
    await expect(page.locator('html')).not.toHaveAttribute('data-practice', 'true');

    // High score key must be completely untouched
    const hsAfterPractice = await page.evaluate(() =>
      window.localStorage.getItem('the_underground_high_score')
    );
    expect(hsAfterPractice).toBe('12345');

    // VOLVER (left button centered at game coords 137, 228) returns to SettingsScene, then VOLVER returns to TitleScene
    await tapCanvasGamePoint(page, cdp, 137, 228, 10);
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'SettingsScene'
    );
    await tapCanvasGamePoint(page, cdp, 240, 229, 13);
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('html')).toHaveAttribute('data-high-score', '012345');

    expect(pageErrors).toEqual([]);
    await context.close();
  });

  test('keeps BOMB out of the canvas when possible without shrinking its touch target', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await tapCanvasGamePoint(page, cdp, 240, 159, 1);
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'SettingsScene');
    await tapCanvasGamePoint(page, cdp, 240, 182, 11);
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'ControlsScene');
    await tapCanvasGamePoint(page, cdp, 343, 228, 2);
    await expect(page.locator('html')).toHaveAttribute('data-practice', 'true');
    const bomb = page.locator('#tc-btn-bomb');
    const canvas = page.locator('canvas');
    await expect(bomb).toHaveClass(/tc-bomb-in-gutter/);
    await expect.poll(async () => {
      const [frame, button] = await Promise.all([canvas.boundingBox(), bomb.boundingBox()]);
      return button!.x - (frame!.x + frame!.width);
    }).toBeGreaterThanOrEqual(6);

    await page.evaluate(async () => {
      if (document.fullscreenElement) await document.exitFullscreen();
    });
    await page.setViewportSize({ width: 700, height: 390 });
    await expect(bomb).not.toHaveClass(/tc-bomb-in-gutter/);
    const button = (await bomb.boundingBox())!;
    expect(button.width).toBeGreaterThanOrEqual(48);
    expect(button.height).toBeGreaterThanOrEqual(48);

    const point = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ ...point, id: 3 }],
    });
    await expect(bomb).toHaveClass(/is-pressed/);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(bomb).not.toHaveClass(/is-pressed/);
    await context.close();
  });

  test('keeps desktop flow unchanged without touch controls or practice param', async ({
    page,
  }) => {
    await page.goto('/play?practice=1');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('#touch-controls')).not.toHaveClass(/tc-enabled/);

    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'CharacterSelectScene'
    );
    await page.waitForTimeout(200);
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'GameScene');
    await expect(page.locator('html')).not.toHaveAttribute('data-practice', 'true');
  });
});
