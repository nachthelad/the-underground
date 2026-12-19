import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  getDesktopFullscreen,
  isDesktopApp,
  quitDesktopApp,
  subscribeDesktopFullscreen,
  toggleDesktopFullscreen,
  type DesktopBridgeApi,
} from '../src/systems/desktopBridge.ts';

const require = createRequire(import.meta.url);
const { resolveAppAssetPath } = require('../electron/protocolPath.cjs') as {
  resolveAppAssetPath: (distDir: string, requestUrl: string) => string | null;
};

describe('Desktop bridge & Electron protocol path safety', () => {
  it('safely detects non-desktop environments and falls back cleanly', async () => {
    assert.equal(isDesktopApp({}), false);
    assert.equal(isDesktopApp(undefined), false);
    assert.equal(quitDesktopApp({}), false);
    assert.equal(await toggleDesktopFullscreen({}), false);
    assert.equal(await getDesktopFullscreen({}), false);

    const unsub = subscribeDesktopFullscreen(() => {}, {});
    assert.equal(typeof unsub, 'function');
    unsub();
  });

  it('delegates quit, fullscreen, and events when undergroundDesktop bridge is present', async () => {
    let quitCalled = false;
    let fullscreen = false;
    let listenerRef: ((fs: boolean) => void) | null = null;

    const bridge: DesktopBridgeApi = {
      platform: 'win32',
      quit() {
        quitCalled = true;
      },
      async toggleFullscreen() {
        fullscreen = !fullscreen;
        listenerRef?.(fullscreen);
        return fullscreen;
      },
      async isFullscreen() {
        return fullscreen;
      },
      onFullscreenChanged(cb) {
        listenerRef = cb;
        return () => {
          listenerRef = null;
        };
      },
    };

    const fakeWindow = { undergroundDesktop: bridge };
    assert.equal(isDesktopApp(fakeWindow), true);

    const seen: boolean[] = [];
    const unsub = subscribeDesktopFullscreen((fs) => seen.push(fs), fakeWindow);
    assert.equal(await getDesktopFullscreen(fakeWindow), false);
    assert.equal(await toggleDesktopFullscreen(fakeWindow), true);
    assert.equal(await getDesktopFullscreen(fakeWindow), true);
    assert.deepEqual(seen, [true]);

    unsub();
    assert.equal(await toggleDesktopFullscreen(fakeWindow), false);
    assert.deepEqual(seen, [true]);

    assert.equal(quitDesktopApp(fakeWindow), true);
    assert.equal(quitCalled, true);
  });

  it('resolves valid app:// asset paths inside dist and blocks traversal attacks', () => {
    const distDir = path.resolve('/app/dist');

    assert.equal(
      resolveAppAssetPath(distDir, 'app://the-underground/'),
      path.join(distDir, 'index.html')
    );
    assert.equal(
      resolveAppAssetPath(distDir, 'app://the-underground/index.html'),
      path.join(distDir, 'index.html')
    );
    assert.equal(
      resolveAppAssetPath(distDir, 'app://the-underground/assets/ui/app_emblem.png'),
      path.join(distDir, 'assets', 'ui', 'app_emblem.png')
    );

    // Reject path traversal & invalid schemes
    assert.equal(
      resolveAppAssetPath(distDir, 'app://the-underground/../../etc/passwd'),
      null
    );
    assert.equal(
      resolveAppAssetPath(distDir, 'app://the-underground/%2e%2e/package.json'),
      null
    );
    assert.equal(
      resolveAppAssetPath(distDir, 'file:///C:/Windows/win.ini'),
      null
    );
    assert.equal(
      resolveAppAssetPath(distDir, 'https://example.com/index.html'),
      null
    );
    assert.equal(
      resolveAppAssetPath(distDir, 'app://the-underground/index.html%00.png'),
      null
    );
  });
});
