import { expect, test } from '@playwright/test';

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

interface WebManifest {
  name: string;
  short_name: string;
  description?: string;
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

test.describe('PWA manifest, icons, and offline service worker', () => {
  test('links manifest and apple-touch-icon and serves valid manifest & PNG icons', async ({
    page,
    request,
  }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');

    const manifestHref = await page
      .locator('link[rel="manifest"]')
      .getAttribute('href');
    expect(manifestHref).toBe('./manifest.webmanifest');

    const appleIconHref = await page
      .locator('link[rel="apple-touch-icon"]')
      .getAttribute('href');
    expect(appleIconHref).toBe('./icons/apple-touch-icon.png');

    const themeColor = await page
      .locator('meta[name="theme-color"]')
      .getAttribute('content');
    expect(themeColor).toBe('#090b10');

    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as WebManifest;

    expect(manifest.name).toBe('The Underground');
    expect(manifest.short_name).toBe('Underground');
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.display).toBe('fullscreen');
    expect(manifest.display_override).toEqual(['fullscreen', 'standalone']);
    expect(manifest.orientation).toBe('landscape');
    expect(manifest.theme_color).toBe('#090b10');
    expect(manifest.background_color).toBe('#090b10');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

    const has192 = manifest.icons.some(
      (i) => i.sizes === '192x192' && i.purpose === 'any'
    );
    const has512 = manifest.icons.some(
      (i) => i.sizes === '512x512' && i.purpose === 'any'
    );
    const hasMaskable = manifest.icons.some(
      (i) => i.sizes === '512x512' && i.purpose === 'maskable'
    );
    expect(has192).toBe(true);
    expect(has512).toBe(true);
    expect(hasMaskable).toBe(true);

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

    await page.goto('/');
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

    await context.setOffline(true);

    const offlineAssetOk = await page.evaluate(async () => {
      const res = await fetch('./assets/ui/portrait_1p.png');
      return {
        ok: res.ok,
        status: res.status,
        contentType: res.headers.get('content-type') ?? '',
      };
    });
    expect(offlineAssetOk.ok).toBe(true);
    expect(offlineAssetOk.status).toBe(200);
    expect(offlineAssetOk.contentType).toContain('image/png');

    const offlineBoss = await page.evaluate(async () => {
      const res = await fetch('./assets/abyss/leviathan.png');
      const sprite = await createImageBitmap(await res.blob());
      return [sprite.width, sprite.height];
    });
    expect(offlineBoss).toEqual([192 * 16, 152]);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-scene', 'TitleScene');
    await expect(page.locator('html')).toHaveAttribute('data-high-score', '054321');

    await context.setOffline(false);
    expect(pageErrors).toEqual([]);
  });
});
