import { expect, test } from '@playwright/test';

test.describe('Gamepad navigation, Joystick controls view, and Desktop PC bridge', () => {
  test('switches between Teclado/Mouse and Joystick tabs in ControlsScene and detects connected Xbox gamepad', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));
    await page.route('**/rest/v1/ranking_scores*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );

    // Inject controllable virtual Xbox controller into navigator.getGamepads
    await page.addInitScript(() => {
      const state = {
        connected: false,
        pressed: new Set<number>(),
      };
      (window as unknown as { __virtualPad?: typeof state }).__virtualPad = state;

      navigator.getGamepads = () => {
        if (!state.connected) return [null, null, null, null];
        const buttons = Array.from({ length: 16 }, (_, idx) => ({
          pressed: state.pressed.has(idx),
          touched: state.pressed.has(idx),
          value: state.pressed.has(idx) ? 1 : 0,
        }));
        return [
          {
            id: 'Xbox Wireless Controller (XInput STANDARD GAMEPAD)',
            index: 0,
            connected: true,
            timestamp: performance.now(),
            mapping: 'standard',
            axes: [0, 0, 0, 0],
            buttons,
            vibrationActuator: null,
            hapticActuators: [],
          } as unknown as Gamepad,
          null,
          null,
          null,
        ];
      };
    });

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    // Navigate to CONFIGURACION -> CONTROLES via keyboard first (no gamepad connected)
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'SettingsScene');

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'ControlsScene');
    await expect(page.locator('html')).toHaveAttribute('data-controls-tab', 'keyboard');
    await expect(page.locator('html')).toHaveAttribute(
      'data-gamepad-connected',
      'false'
    );

    // Switch to JOYSTICK tab with Tab key
    await page.keyboard.press('Tab');
    await expect(page.locator('html')).toHaveAttribute('data-controls-tab', 'joystick');

    // Connect virtual Xbox gamepad live and verify status updates automatically
    await page.evaluate(() => {
      const pad = (
        window as unknown as {
          __virtualPad: { connected: boolean; pressed: Set<number> };
        }
      ).__virtualPad;
      pad.connected = true;
      window.dispatchEvent(new Event('gamepadconnected'));
    });

    await expect(page.locator('html')).toHaveAttribute(
      'data-gamepad-connected',
      'true'
    );

    // Press RB (button 5) to switch back to keyboard, then LB (button 4) back to joystick
    await page.evaluate(() => {
      const pad = (
        window as unknown as {
          __virtualPad: { connected: boolean; pressed: Set<number> };
        }
      ).__virtualPad;
      pad.pressed.add(5);
    });
    await expect(page.locator('html')).toHaveAttribute('data-controls-tab', 'keyboard');
    await page.evaluate(() => {
      const pad = (
        window as unknown as {
          __virtualPad: { connected: boolean; pressed: Set<number> };
        }
      ).__virtualPad;
      pad.pressed.delete(5);
      pad.pressed.add(4);
    });
    await expect(page.locator('html')).toHaveAttribute('data-controls-tab', 'joystick');

    // Release LB and press A/X (button 0) on default focused PROBAR -> enters practice Stage 1
    await page.evaluate(() => {
      const pad = (
        window as unknown as {
          __virtualPad: { connected: boolean; pressed: Set<number> };
        }
      ).__virtualPad;
      pad.pressed.delete(4);
      pad.pressed.add(0);
    });
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'GameScene');
    await expect(page.locator('html')).toHaveAttribute('data-practice', 'true');

    expect(pageErrors).toEqual([]);
  });

  test('enables PC desktop quit and fullscreen controls when desktop bridge is present', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));
    await page.route('**/rest/v1/ranking_scores*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );

    await page.addInitScript(() => {
      let fullscreen = false;
      (window as unknown as { __desktopQuitCalled?: boolean }).__desktopQuitCalled =
        false;
      (
        window as unknown as {
          undergroundDesktop: {
            platform: string;
            quit: () => void;
            toggleFullscreen: () => Promise<boolean>;
            isFullscreen: () => Promise<boolean>;
          };
        }
      ).undergroundDesktop = {
        platform: 'win32',
        quit() {
          (
            window as unknown as { __desktopQuitCalled?: boolean }
          ).__desktopQuitCalled = true;
        },
        async toggleFullscreen() {
          fullscreen = !fullscreen;
          return fullscreen;
        },
        async isFullscreen() {
          return fullscreen;
        },
      };
    });

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    // Navigate to 4th menu item -> quit (replaces PWA install in desktop build)
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('html')).toHaveAttribute('data-menu-focus', 'quit');
    await page.keyboard.press('Enter');

    const quitCalled = await page.evaluate(
      () =>
        (window as unknown as { __desktopQuitCalled?: boolean })
          .__desktopQuitCalled
    );
    expect(quitCalled).toBe(true);
    expect(pageErrors).toEqual([]);
  });

  test('detects available GitHub release update in desktop mode and opens download on U key', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));
    await page.route('**/rest/v1/ranking_scores*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );

    const expectedUrl =
      'https://github.com/nachthelad/the-underground/releases/download/v0.3.0/The.Underground.Setup.0.3.0.exe';

    await page.addInitScript((downloadUrl) => {
      (window as unknown as { __openedUpdateUrl?: string | null }).__openedUpdateUrl =
        null;
      (
        window as unknown as {
          undergroundDesktop: Record<string, unknown>;
        }
      ).undergroundDesktop = {
        platform: 'win32',
        quit() {},
        async toggleFullscreen() {
          return false;
        },
        async isFullscreen() {
          return false;
        },
        async getVersion() {
          return '0.2.0';
        },
        async checkUpdate() {
          return {
            status: 'available',
            currentVersion: '0.2.0',
            latestVersion: '0.3.0',
            downloadUrl,
            releaseUrl:
              'https://github.com/nachthelad/the-underground/releases/tag/v0.3.0',
          };
        },
        async openUpdate(url: string | null) {
          (
            window as unknown as { __openedUpdateUrl?: string | null }
          ).__openedUpdateUrl = url;
          return true;
        },
      };
    }, expectedUrl);

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('html')).toHaveAttribute(
      'data-desktop-update',
      'available'
    );
    await expect(page.locator('html')).toHaveAttribute(
      'data-desktop-latest-version',
      '0.3.0'
    );

    await page.keyboard.press('KeyU');
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as { __openedUpdateUrl?: string | null })
              .__openedUpdateUrl
        )
      )
      .toBe(expectedUrl);
    expect(pageErrors).toEqual([]);
  });
});
