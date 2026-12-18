import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIO_SETTINGS_STORAGE_KEY,
  AudioSettingsManager,
  type StorageLike,
} from '../src/systems/AudioSettings.ts';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem(key: string): string | null {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key: string, value: string): void {
      data[key] = value;
    },
  };
}

describe('AudioSettingsManager', () => {
  it('defaults to full volume and unmuted when storage is empty', () => {
    const store = createMemoryStorage();
    const mgr = new AudioSettingsManager(store);
    const state = mgr.get();

    assert.deepEqual(state, {
      musicVolume: 1,
      sfxVolume: 1,
      musicMuted: false,
      sfxMuted: false,
    });
    assert.equal(mgr.isMuted(), false);
  });

  it('persists stepped music and sfx volumes clamped to 0..1 in 0.1 increments', () => {
    const store = createMemoryStorage();
    const mgr = new AudioSettingsManager(store);

    mgr.stepMusicVolume(-0.3);
    mgr.stepSfxVolume(-0.4);
    assert.equal(mgr.get().musicVolume, 0.7);
    assert.equal(mgr.get().sfxVolume, 0.6);

    // Clamp at bounds
    mgr.setMusicVolume(1.9);
    assert.equal(mgr.get().musicVolume, 1);
    mgr.setSfxVolume(-0.5);
    assert.equal(mgr.get().sfxVolume, 0);
    assert.equal(mgr.get().sfxMuted, true);

    // Reload from same storage verifies persistence
    const reloaded = new AudioSettingsManager(store);
    assert.deepEqual(reloaded.get(), {
      musicVolume: 1,
      sfxVolume: 0,
      musicMuted: false,
      sfxMuted: true,
    });
  });

  it('syncs volume=0 with mute and recovers to 0.5 when unmuting from 0%', () => {
    const store = createMemoryStorage();
    const mgr = new AudioSettingsManager(store);

    mgr.setMusicVolume(0);
    mgr.setSfxVolume(0);
    assert.equal(mgr.isMuted(), true);

    // Unmuting globally recovers both channels to 0.5 so sound is audible
    const nextMuted = mgr.toggleMute();
    assert.equal(nextMuted, false);
    assert.equal(mgr.get().musicMuted, false);
    assert.equal(mgr.get().sfxMuted, false);
    assert.equal(mgr.get().musicVolume, 0.5);
    assert.equal(mgr.get().sfxVolume, 0.5);

    // Raising a muted channel above 0 unmutes that channel
    mgr.setMusicMuted(true);
    mgr.setMusicVolume(0.3);
    assert.equal(mgr.get().musicMuted, false);
    assert.equal(mgr.get().musicVolume, 0.3);
  });

  it('notifies subscribers on change and stops notifying after unsubscribe', () => {
    const store = createMemoryStorage();
    const mgr = new AudioSettingsManager(store);
    const seen: number[] = [];
    const unsub = mgr.subscribe((s) => seen.push(s.musicVolume));

    mgr.setMusicVolume(0.4);
    mgr.setMusicVolume(0.4); // no-op should not notify
    unsub();
    mgr.setMusicVolume(0.8);

    assert.deepEqual(seen, [0.4]);
  });

  it('falls back cleanly on corrupt JSON or throwing storage', () => {
    const corrupt = createMemoryStorage({
      [AUDIO_SETTINGS_STORAGE_KEY]: '{not valid json',
    });
    const mgrCorrupt = new AudioSettingsManager(corrupt);
    assert.deepEqual(mgrCorrupt.get(), {
      musicVolume: 1,
      sfxVolume: 1,
      musicMuted: false,
      sfxMuted: false,
    });

    const throwingStorage: StorageLike = {
      getItem(): string | null {
        throw new Error('QuotaBlocked');
      },
      setItem(): void {
        throw new Error('QuotaBlocked');
      },
    };
    const mgrThrow = new AudioSettingsManager(throwingStorage);
    assert.equal(mgrThrow.setSfxVolume(0.5).sfxVolume, 0.5);
    assert.equal(mgrThrow.get().sfxVolume, 0.5);
  });
});
