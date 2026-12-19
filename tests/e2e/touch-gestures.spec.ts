import { expect, test } from '@playwright/test';

test.describe('Mobile right-half touch gestures and bomb controls', () => {
  test('hides jump/fire buttons, handles right-half tap/swipe/bomb, and keeps pause menu clickable', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 844, height: 390 },
      deviceScaleFactor: 3,
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.localStorage.setItem('the_underground_control_scheme', 'gestures');
    });
    const cdp = await context.newCDPSession(page);
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    await expect(page.locator('#tc-btn-jump')).toBeHidden();
    await expect(page.locator('#tc-btn-fire')).toBeHidden();
    await expect(page.locator('#tc-gesture-zone')).toBeHidden();
    await expect(page.locator('#tc-btn-bomb')).toBeHidden();

    // Tap NEW GAME button on TitleScene (game coords 240, 124 -> viewport 422, 179)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 422, y: 179, id: 1 }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'CharacterSelectScene'
    );
    await page.waitForTimeout(200);

    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'GameScene');

    await expect(page.locator('#tc-joystick-zone')).toBeVisible();
    await expect(page.locator('#tc-gesture-zone')).toBeVisible();
    await expect(page.locator('#tc-btn-jump')).toBeHidden();
    await expect(page.locator('#tc-btn-fire')).toBeHidden();
    await expect(page.locator('#tc-btn-bomb')).toBeVisible();
    await expect(page.locator('#tc-btn-pause')).toBeVisible();

    const layout = await page.evaluate(() => {
      const rect = (id: string) => {
        const r = document.getElementById(id)!.getBoundingClientRect();
        return {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        };
      };
      return {
        joy: rect('tc-joystick-zone'),
        gesture: rect('tc-gesture-zone'),
        pause: rect('tc-btn-pause'),
        bomb: rect('tc-btn-bomb'),
      };
    });

    expect(layout.gesture.left).toBeGreaterThanOrEqual(layout.joy.right - 1);
    expect(layout.gesture.top).toBeGreaterThanOrEqual(layout.pause.bottom);
    // BOMB sits in the lower-right thumb area, left of / above the JUMP button
    expect(layout.bomb.top).toBeGreaterThan(layout.gesture.top + layout.gesture.height / 2);
    expect(layout.bomb.bottom).toBeLessThanOrEqual(390);
    expect(layout.bomb.right).toBeLessThanOrEqual(844);
    expect(layout.bomb.width).toBeGreaterThanOrEqual(44);
    expect(layout.bomb.height).toBeGreaterThanOrEqual(44);

    // Tap right half -> ripple FX, bomb untouched
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 640, y: 260, id: 10 }],
    });
    await expect(page.locator('#tc-gesture-fx .tc-fx-ripple')).toHaveCount(1);
    await expect(page.locator('#tc-btn-bomb')).not.toHaveClass(/is-pressed/);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });

    // Swipe up on right half -> jump FX appears
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 640, y: 280, id: 11 }],
    });
    await page.waitForTimeout(30);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 642, y: 220, id: 11 }],
    });
    await expect(page.locator('#tc-gesture-fx .tc-fx-jump')).toHaveCount(1);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });

    // Wait for FX animations to clear, then tap bomb button -> bomb pressed, no gesture FX
    await page.waitForTimeout(360);
    const bombCenter = {
      x: Math.round(layout.bomb.left + layout.bomb.width / 2),
      y: Math.round(layout.bomb.top + layout.bomb.height / 2),
    };
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: bombCenter.x, y: bombCenter.y, id: 12 }],
    });
    await expect(page.locator('#tc-btn-bomb')).toHaveClass(/is-pressed/);
    await expect(page.locator('#tc-gesture-fx .tc-fx-ripple')).toHaveCount(0);
    await expect(page.locator('#tc-gesture-fx .tc-fx-jump')).toHaveCount(0);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect(page.locator('#tc-btn-bomb')).not.toHaveClass(/is-pressed/);

    // Pause button opens modal menu and disables gesture zone pointer events; resume works
    const pauseCenter = {
      x: Math.round(layout.pause.left + layout.pause.width / 2),
      y: Math.round(layout.pause.top + layout.pause.height / 2),
    };
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: pauseCenter.x, y: pauseCenter.y, id: 13 }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });

    await expect(page.locator('#touch-menu-overlay')).toHaveClass(/is-visible/);
    const gesturePe = await page.evaluate(
      () => getComputedStyle(document.getElementById('tc-gesture-zone')!).pointerEvents
    );
    expect(gesturePe).toBe('none');

    const resumeBtn = page.locator('[data-tm-action="resume"]');
    await expect(resumeBtn).toBeVisible();
    const resumeBox = await resumeBtn.boundingBox();
    expect(resumeBox).not.toBeNull();
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        {
          x: Math.round(resumeBox!.x + resumeBox!.width / 2),
          y: Math.round(resumeBox!.y + resumeBox!.height / 2),
          id: 14,
        },
      ],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect(page.locator('#touch-menu-overlay')).not.toHaveClass(/is-visible/);

    expect(pageErrors).toEqual([]);
    await context.close();
  });

  test('keeps touch controls disabled on desktop viewports', async ({ page }) => {
    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('#touch-controls')).not.toHaveClass(/tc-enabled/);
  });
});
