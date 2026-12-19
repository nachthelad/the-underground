import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  checkDesktopUpdate,
  getDesktopFullscreen,
  getDesktopVersion,
  isDesktopApp,
  openDesktopUpdate,
  quitDesktopApp,
  subscribeDesktopFullscreen,
  toggleDesktopFullscreen,
  type DesktopBridgeApi,
  type DesktopUpdateInfo,
} from '../src/systems/desktopBridge.ts';

const require = createRequire(import.meta.url);
const { resolveAppAssetPath } = require('../electron/protocolPath.cjs') as {
  resolveAppAssetPath: (distDir: string, requestUrl: string) => string | null;
};
const {
  compareSemver,
  isAllowedReleaseUrl,
  parseGitHubRelease,
  REPO_RELEASES_URL,
} = require('../electron/updateCheck.cjs') as {
  compareSemver: (a: string, b: string) => number;
  isAllowedReleaseUrl: (url: string) => boolean;
  parseGitHubRelease: (
    payload: unknown,
    currentVersion: string
  ) => DesktopUpdateInfo;
  REPO_RELEASES_URL: string;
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

  it('compares semver accurately and parses GitHub release payloads safely', () => {
    assert.equal(compareSemver('v0.2.0', '0.1.0'), 1);
    assert.equal(compareSemver('0.10.0', '0.2.0'), 1);
    assert.equal(compareSemver('v0.2.0', '0.2.0'), 0);
    assert.equal(compareSemver('0.1.9', '0.2.0'), -1);

    // Allowed release URL whitelist
    assert.equal(
      isAllowedReleaseUrl(
        'https://github.com/nachthelad/the-underground/releases/download/v0.3.0/The.Underground.Setup.0.3.0.exe'
      ),
      true
    );
    assert.equal(isAllowedReleaseUrl('https://evil.example.com/setup.exe'), false);
    assert.equal(isAllowedReleaseUrl('http://github.com/nachthelad/the-underground/releases'), false);

    // Update available -> prefers .exe installer asset
    const avail = parseGitHubRelease(
      {
        tag_name: 'v0.3.0',
        html_url: 'https://github.com/nachthelad/the-underground/releases/tag/v0.3.0',
        assets: [
          {
            name: 'latest.yml',
            browser_download_url:
              'https://github.com/nachthelad/the-underground/releases/download/v0.3.0/latest.yml',
          },
          {
            name: 'The.Underground.Setup.0.3.0.exe',
            browser_download_url:
              'https://github.com/nachthelad/the-underground/releases/download/v0.3.0/The.Underground.Setup.0.3.0.exe',
          },
        ],
      },
      '0.2.0'
    );
    assert.equal(avail.status, 'available');
    assert.equal(avail.currentVersion, '0.2.0');
    assert.equal(avail.latestVersion, '0.3.0');
    assert.equal(
      avail.downloadUrl,
      'https://github.com/nachthelad/the-underground/releases/download/v0.3.0/The.Underground.Setup.0.3.0.exe'
    );

    // Already on latest version
    const current = parseGitHubRelease({ tag_name: 'v0.2.0', assets: [] }, '0.2.0');
    assert.equal(current.status, 'up-to-date');
    assert.equal(current.downloadUrl, null);

    // Malformed payload -> graceful error fallback
    const bad = parseGitHubRelease(null, '0.2.0');
    assert.equal(bad.status, 'error');
    assert.equal(bad.releaseUrl, REPO_RELEASES_URL);
  });

  it('delegates version check and update launch through desktop bridge safely', async () => {
    assert.equal(await getDesktopVersion({}), null);
    assert.equal(await checkDesktopUpdate({}), null);
    assert.equal(await openDesktopUpdate('https://github.com/nachthelad/the-underground/releases/latest', {}), false);

    let openedUrl: string | null | undefined = null;
    const fakeWindow = {
      undergroundDesktop: {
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
        async checkUpdate(): Promise<DesktopUpdateInfo> {
          return {
            status: 'available',
            currentVersion: '0.2.0',
            latestVersion: '0.3.0',
            downloadUrl:
              'https://github.com/nachthelad/the-underground/releases/download/v0.3.0/The.Underground.Setup.0.3.0.exe',
            releaseUrl:
              'https://github.com/nachthelad/the-underground/releases/tag/v0.3.0',
          };
        },
        async openUpdate(url?: string | null) {
          openedUrl = url;
          return true;
        },
      } satisfies DesktopBridgeApi,
    };

    assert.equal(await getDesktopVersion(fakeWindow), '0.2.0');
    const info = await checkDesktopUpdate(fakeWindow);
    assert.equal(info?.status, 'available');
    assert.equal(await openDesktopUpdate(info?.downloadUrl, fakeWindow), true);
    assert.equal(
      openedUrl,
      'https://github.com/nachthelad/the-underground/releases/download/v0.3.0/The.Underground.Setup.0.3.0.exe'
    );
  });
});
