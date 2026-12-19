import { expect, test } from '@playwright/test';

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

interface WebManifest {
  id?: string;
  name: string;
  short_name: string;
  description?: string;
  lang?: string;
  dir?: string;
  categories?: string[];
  prefer_related_applications?: boolean;
  start_url: string;
  scope: string;
  display: string;
  display_override?: string[];
  orientation: string;
  theme_color: string;
  background_color: string;
  icons: ManifestIcon[];
}

function readPngDimensions(buffer: Buffer): { width: number; height: number } {
  const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(buffer.subarray(0, 8).equals(pngSig)).toBe(true);
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

test.describe('PWA manifest, icons, main menu, settings, and offline service worker', () => {
  test('links manifest, favicons, and apple-touch-icon and serves valid manifest & PNG icons', async ({
    page,
    request,
  }) => {
    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    const manifestHref = await page
      .locator('link[rel="manifest"]')
      .getAttribute('href');
    expect(manifestHref).toBe('./manifest.webmanifest');

    const appleIconHref = await page
      .locator('link[rel="apple-touch-icon"]')
      .getAttribute('href');
    expect(appleIconHref).toBe('./icons/apple-touch-icon.png');

    const favicon48Href = await page
      .locator('link[rel="icon"][sizes="48x48"]')
      .getAttribute('href');
    expect(favicon48Href).toBe('./icons/favicon-48.png');

    const themeColor = await page
      .locator('meta[name="theme-color"]')
      .getAttribute('content');
    expect(themeColor).toBe('#090b10');

    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as WebManifest;

    expect(manifest.id).toBe('./play.html');
    expect(manifest.name).toBe('The Underground');
    expect(manifest.short_name).toBe('The Underground');
    expect(manifest.lang).toBe('es');
    expect(manifest.categories).toContain('games');
    expect(manifest.prefer_related_applications).toBe(false);
    expect(manifest.start_url).toBe('./play.html');
    expect(manifest.scope).toBe('./');
    expect(manifest.display).toBe('fullscreen');
    expect(manifest.display_override).toEqual(['fullscreen', 'standalone']);
    expect(manifest.orientation).toBe('landscape');
    expect(manifest.theme_color).toBe('#090b10');
    expect(manifest.background_color).toBe('#090b10');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(4);

    const has192Any = manifest.icons.some(
      (i) => i.sizes === '192x192' && i.purpose === 'any'
    );
    const has192Maskable = manifest.icons.some(
      (i) => i.sizes === '192x192' && i.purpose === 'maskable'
    );
    const has512Any = manifest.icons.some(
      (i) => i.sizes === '512x512' && i.purpose === 'any'
    );
    const has512Maskable = manifest.icons.some(
      (i) => i.sizes === '512x512' && i.purpose === 'maskable'
    );
    expect(has192Any).toBe(true);
    expect(has192Maskable).toBe(true);
    expect(has512Any).toBe(true);
    expect(has512Maskable).toBe(true);

    for (const icon of manifest.icons) {
      const url = new URL(icon.src, page.url()).pathname;
      const res = await request.get(url);
      expect(res.status(), `icon ${url}`).toBe(200);
      expect(res.headers()['content-type']).toContain('image/png');
      const dims = readPngDimensions(await res.body());
      const [expW, expH] = icon.sizes.split('x').map(Number);
      expect(dims).toEqual({ width: expW, height: expH });
    }

    const appleRes = await request.get('/icons/apple-touch-icon.png');
    expect(appleRes.status()).toBe(200);
    expect(appleRes.headers()['content-type']).toContain('image/png');
    expect(readPngDimensions(await appleRes.body())).toEqual({
      width: 180,
      height: 180,
    });
  });

  test('navigates Main Menu -> Configuracion (persisting audio) -> Desktop Controls + Practice, Ranking, and PWA Install modal', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));
    await page.route('**/rest/v1/ranking_scores*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('html')).toHaveAttribute(
      'data-pwa-state',
      'desktop-manual'
    );

    // 1. Navigate to CONFIGURACION (index 1)
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'SettingsScene'
    );
    await expect(page.locator('html')).toHaveAttribute('data-music-volume', '100');
    await expect(page.locator('html')).toHaveAttribute('data-sfx-volume', '100');

    // Adjust Music down 3 steps -> 70%, SFX down 4 steps -> 60%
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('html')).toHaveAttribute('data-music-volume', '70');

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('html')).toHaveAttribute('data-sfx-volume', '60');

    // Navigate to CONTROLES (index 3 -> down from SFX(1) -> MUTE(2) -> CONTROLES(3))
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'ControlsScene'
    );

    // On desktop ControlsScene, PROBAR is focused by default -> press Enter to enter practice mode
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'GameScene');
    await expect(page.locator('html')).toHaveAttribute('data-practice', 'true');

    // Reload and verify audio settings persisted in SettingsScene
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'SettingsScene'
    );
    await expect(page.locator('html')).toHaveAttribute('data-music-volume', '70');
    await expect(page.locator('html')).toHaveAttribute('data-sfx-volume', '60');

    // Escape returns to TitleScene
    await page.keyboard.press('Escape');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    // 2. Activate RANKING (index 2) — opens RankingScene and returns via Escape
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

    await page.keyboard.press('Escape');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    // 3. Activate DESCARGAR AL CEL (index 3) — opens manual install guide modal
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute(
      'data-install-modal',
      'open'
    );

    // Dismiss modal with Escape
    await page.keyboard.press('Escape');
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-install-modal',
      'open'
    );

    expect(pageErrors).toEqual([]);
  });

  test('triggers native beforeinstallprompt and transitions to installed state', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));
    await page.route('**/rest/v1/ranking_scores*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    // Dispatch synthetic beforeinstallprompt event to verify capture + native prompt execution
    await page.evaluate(() => {
      (window as unknown as { __promptCalled?: boolean }).__promptCalled = false;
      const evt = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
        platforms: string[];
        userChoice: Promise<{ outcome: 'accepted'; platform: string }>;
        prompt: () => Promise<void>;
      };
      evt.platforms = ['web'];
      evt.prompt = async () => {
        (window as unknown as { __promptCalled?: boolean }).__promptCalled = true;
      };
      evt.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
      window.dispatchEvent(evt);
    });

    await expect(page.locator('html')).toHaveAttribute(
      'data-pwa-state',
      'prompt-ready'
    );

    // Select DESCARGAR AL CEL (index 3) and activate
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');

    await expect(page.locator('html')).toHaveAttribute(
      'data-pwa-state',
      'installed'
    );
    const promptCalled = await page.evaluate(
      () => (window as unknown as { __promptCalled?: boolean }).__promptCalled
    );
    expect(promptCalled).toBe(true);
    expect(pageErrors).toEqual([]);
  });

  test('captures beforeinstallprompt even when fired before Phaser boots and invokes prompt on pointerup tap', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // Simulate Chrome Android firing beforeinstallprompt during HTML parsing (before main.ts runs)
    await page.addInitScript(() => {
      (window as unknown as { __earlyPromptCalled?: boolean }).__earlyPromptCalled =
        false;
      document.addEventListener('DOMContentLoaded', () => {
        const evt = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
          platforms: string[];
          userChoice: Promise<{ outcome: 'accepted'; platform: string }>;
          prompt: () => Promise<void>;
        };
        evt.platforms = ['web'];
        evt.prompt = async () => {
          (
            window as unknown as { __earlyPromptCalled?: boolean }
          ).__earlyPromptCalled = true;
        };
        evt.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
        window.dispatchEvent(evt);
      });
    });

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('html')).toHaveAttribute(
      'data-pwa-state',
      'prompt-ready'
    );

    // Click DESCARGAR AL CEL button at game coords (240, 229)
    const pt = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      if (!canvas) throw new Error('canvas not found');
      const r = canvas.getBoundingClientRect();
      return {
        x: Math.round(r.left + (240 / 480) * r.width),
        y: Math.round(r.top + (229 / 270) * r.height),
      };
    });
    await page.mouse.click(pt.x, pt.y);

    await expect(page.locator('html')).toHaveAttribute(
      'data-pwa-state',
      'installed'
    );
    const earlyCalled = await page.evaluate(
      () =>
        (window as unknown as { __earlyPromptCalled?: boolean })
          .__earlyPromptCalled
    );
    expect(earlyCalled).toBe(true);
    expect(pageErrors).toEqual([]);
  });

  test('auto-opens fullscreen install modal once per session on iPhone Safari', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    });
    const page = await context.newPage();
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));
    await page.route('**/rest/v1/ranking_scores*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('html')).toHaveAttribute(
      'data-pwa-state',
      'ios-safari'
    );
    await expect(page.locator('html')).toHaveAttribute(
      'data-install-modal',
      'open'
    );

    // Dismiss modal -> stays closed if navigating to Settings and back in same session
    await page.keyboard.press('Escape');
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-install-modal',
      'open'
    );

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute(
      'data-scene',
      'SettingsScene'
    );
    await page.keyboard.press('Escape');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-install-modal',
      'open'
    );

    expect(pageErrors).toEqual([]);
    await context.close();
  });

  test('activates service worker, boots offline from cache, and preserves localStorage high score', async ({
    page,
    context,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.addInitScript(() => {
      if (!window.localStorage.getItem('the_underground_high_score')) {
        window.localStorage.setItem('the_underground_high_score', '54321');
      }
    });

    await page.goto('/play');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('html')).toHaveAttribute('data-high-score', '054321');

    const swState = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      const active = reg.active;
      if (active && active.state !== 'activated') {
        await new Promise<void>((resolve) => {
          const onStateChange = (): void => {
            if (active.state === 'activated') {
              active.removeEventListener('statechange', onStateChange);
              resolve();
            }
          };
          active.addEventListener('statechange', onStateChange);
        });
      }
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolve) => {
          navigator.serviceWorker.addEventListener(
            'controllerchange',
            () => resolve(),
            { once: true }
          );
        });
      }
      return {
        state: reg.active?.state ?? null,
        hasController: Boolean(navigator.serviceWorker.controller),
      };
    });

    expect(swState.state).toBe('activated');
    expect(swState.hasController).toBe(true);

    const cachedPaths = await page.evaluate(async () => {
      const cachesByName = await Promise.all((await caches.keys()).map(name => caches.open(name)));
      const requests = await Promise.all(cachesByName.map(cache => cache.keys()));
      return requests.flat().map(req => new URL(req.url).pathname);
    });
    expect(cachedPaths).toContain('/play.html');
    expect(cachedPaths).not.toContain('/index.html');
    expect(cachedPaths.some(path => path.startsWith('/site/'))).toBe(false);

    await context.setOffline(true);

    const offlineEmblemOk = await page.evaluate(async () => {
      const res = await fetch('./assets/ui/app_emblem.png');
      return {
        ok: res.ok,
        status: res.status,
        contentType: res.headers.get('content-type') ?? '',
      };
    });
    expect(offlineEmblemOk.ok).toBe(true);
    expect(offlineEmblemOk.status).toBe(200);
    expect(offlineEmblemOk.contentType).toContain('image/png');

    const offlineBoss = await page.evaluate(async () => {
      const res = await fetch('./assets/abyss/leviathan.png');
      const sprite = await createImageBitmap(await res.blob());
      return [sprite.width, sprite.height];
    });
    expect(offlineBoss).toEqual([192 * 16, 152]);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('html')).toHaveAttribute('data-high-score', '054321');

    for (const path of ['/play.html', '/play/?stage=2', '/play?stage=4']) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
      expect(new URL(page.url()).search).toBe(new URL(path, page.url()).search);
    }

    await context.setOffline(false);
    const home = await page.goto('/');
    expect(home?.fromServiceWorker()).toBe(false);
    expect(pageErrors).toEqual([]);
  });
});
