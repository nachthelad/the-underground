import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeInstallStatus,
  detectInstallPlatform,
  getInstallGuide,
  shouldAutoPromptInstall,
  type PwaInstallStatus,
} from '../src/pwa/installState.ts';

describe('PWA install state detection and guides', () => {
  it('detects iOS Safari (iPhone and iPadOS desktop UA with touch)', () => {
    assert.equal(
      detectInstallPlatform({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
        maxTouchPoints: 5,
      }),
      'ios-safari'
    );

    // iPadOS reports Macintosh in UA with maxTouchPoints > 1
    assert.equal(
      detectInstallPlatform({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
        maxTouchPoints: 5,
      }),
      'ios-safari'
    );
  });

  it('detects non-Safari browsers on iOS (Chrome/Firefox)', () => {
    assert.equal(
      detectInstallPlatform({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.0.0 Mobile/15E148 Safari/604.1',
        maxTouchPoints: 5,
      }),
      'ios-other'
    );

    assert.equal(
      detectInstallPlatform({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/125.0 Mobile/15E148 Safari/605.1.15',
        maxTouchPoints: 5,
      }),
      'ios-other'
    );
  });

  it('detects Android manual and Desktop manual platforms', () => {
    assert.equal(
      detectInstallPlatform({
        userAgent:
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
        maxTouchPoints: 5,
      }),
      'android-manual'
    );

    assert.equal(
      detectInstallPlatform({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        maxTouchPoints: 0,
      }),
      'desktop-manual'
    );
  });

  it('prioritizes installed over prompt-ready over platform fallback', () => {
    const androidUa =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36';

    assert.equal(
      computeInstallStatus({
        isStandalone: true,
        installedEventFired: false,
        hasDeferredPrompt: true,
        userAgent: androidUa,
        maxTouchPoints: 5,
      }),
      'installed'
    );

    assert.equal(
      computeInstallStatus({
        isStandalone: false,
        installedEventFired: true,
        hasDeferredPrompt: false,
        userAgent: androidUa,
        maxTouchPoints: 5,
      }),
      'installed'
    );

    assert.equal(
      computeInstallStatus({
        isStandalone: false,
        installedEventFired: false,
        hasDeferredPrompt: true,
        userAgent: androidUa,
        maxTouchPoints: 5,
      }),
      'prompt-ready'
    );

    assert.equal(
      computeInstallStatus({
        isStandalone: false,
        installedEventFired: false,
        hasDeferredPrompt: false,
        userAgent: androidUa,
        maxTouchPoints: 5,
      }),
      'android-manual'
    );
  });

  it('auto-prompts only on non-installed iOS browsers and includes fullscreen warning', () => {
    assert.equal(shouldAutoPromptInstall('ios-safari'), true);
    assert.equal(shouldAutoPromptInstall('ios-other'), true);
    assert.equal(shouldAutoPromptInstall('android-manual'), false);
    assert.equal(shouldAutoPromptInstall('desktop-manual'), false);
    assert.equal(shouldAutoPromptInstall('prompt-ready'), false);
    assert.equal(shouldAutoPromptInstall('installed'), false);

    for (const status of ['ios-safari', 'ios-other'] as const) {
      const guide = getInstallGuide(status);
      assert.ok(guide.warning && guide.warning.includes('PANTALLA COMPLETA'));
      assert.match(guide.warning, /^[\x20-\x7E]+$/);
      assert.match(guide.dismissLabel, /^[\x20-\x7E]+$/);
    }
  });

  it('provides non-empty ASCII arcade install guide steps for every status', () => {
    const statuses: PwaInstallStatus[] = [
      'installed',
      'prompt-ready',
      'ios-safari',
      'ios-other',
      'android-manual',
      'desktop-manual',
    ];

    for (const status of statuses) {
      const guide = getInstallGuide(status);
      assert.ok(guide.title.length > 0, `Empty title for ${status}`);
      assert.equal(guide.steps.length, 3, `Expected 3 steps for ${status}`);
      for (const step of guide.steps) {
        assert.ok(step.length > 0, `Empty step for ${status}`);
        // PixelFont uses printable ASCII; ensure no unrendered glyphs slip into guides
        assert.match(step, /^[\x20-\x7E]+$/, `Non-ASCII char in ${status}: ${step}`);
      }
    }
  });
});
