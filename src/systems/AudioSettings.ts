export const AUDIO_SETTINGS_STORAGE_KEY = 'the_underground_audio_settings';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface AudioSettingsState {
  readonly musicVolume: number;
  readonly sfxVolume: number;
  readonly musicMuted: boolean;
  readonly sfxMuted: boolean;
}

type AudioSettingsListener = (state: AudioSettingsState) => void;

const DEFAULT_AUDIO_SETTINGS: AudioSettingsState = {
  musicVolume: 1,
  sfxVolume: 1,
  musicMuted: false,
  sfxMuted: false,
};

const UNMUTE_RECOVERY_VOLUME = 0.5;

function clampVolume(value: unknown, fallback = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.max(0, Math.min(1, value));
  return Math.round(clamped * 10) / 10;
}

function normalizeState(raw: unknown): AudioSettingsState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const musicVolume = clampVolume(obj.musicVolume, 1);
  const sfxVolume = clampVolume(obj.sfxVolume, 1);
  const musicMuted =
    typeof obj.musicMuted === 'boolean' ? obj.musicMuted : musicVolume === 0;
  const sfxMuted =
    typeof obj.sfxMuted === 'boolean' ? obj.sfxMuted : sfxVolume === 0;

  return {
    musicVolume,
    sfxVolume,
    musicMuted: musicMuted || musicVolume === 0,
    sfxMuted: sfxMuted || sfxVolume === 0,
  };
}

function statesEqual(a: AudioSettingsState, b: AudioSettingsState): boolean {
  return (
    a.musicVolume === b.musicVolume &&
    a.sfxVolume === b.sfxVolume &&
    a.musicMuted === b.musicMuted &&
    a.sfxMuted === b.sfxMuted
  );
}

function resolveDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export class AudioSettingsManager {
  private readonly injectedStorage: StorageLike | null | undefined;
  private cached: AudioSettingsState | null = null;
  private readonly listeners = new Set<AudioSettingsListener>();

  constructor(storage?: StorageLike | null) {
    this.injectedStorage = storage;
  }

  private getStorage(): StorageLike | null {
    if (this.injectedStorage !== undefined) {
      return this.injectedStorage;
    }
    return resolveDefaultStorage();
  }

  public get(): AudioSettingsState {
    if (this.cached !== null) {
      return this.cached;
    }

    let loaded: AudioSettingsState = { ...DEFAULT_AUDIO_SETTINGS };
    try {
      const storage = this.getStorage();
      const raw = storage?.getItem(AUDIO_SETTINGS_STORAGE_KEY);
      if (raw) {
        loaded = normalizeState(JSON.parse(raw));
      }
    } catch {
      loaded = { ...DEFAULT_AUDIO_SETTINGS };
    }

    this.cached = loaded;
    return loaded;
  }

  private commit(next: AudioSettingsState): AudioSettingsState {
    const prev = this.get();
    this.cached = next;

    try {
      const storage = this.getStorage();
      storage?.setItem(AUDIO_SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // In-memory fallback when storage is unavailable
    }

    if (!statesEqual(prev, next)) {
      for (const listener of this.listeners) {
        listener(next);
      }
    }

    return next;
  }

  public setMusicVolume(volume: number): AudioSettingsState {
    const cur = this.get();
    const clamped = clampVolume(volume, cur.musicVolume);
    return this.commit({
      ...cur,
      musicVolume: clamped,
      musicMuted: clamped === 0,
    });
  }

  public stepMusicVolume(delta: number): AudioSettingsState {
    const cur = this.get();
    const base = cur.musicMuted && delta > 0 ? 0 : cur.musicVolume;
    return this.setMusicVolume(base + delta);
  }

  public setSfxVolume(volume: number): AudioSettingsState {
    const cur = this.get();
    const clamped = clampVolume(volume, cur.sfxVolume);
    return this.commit({
      ...cur,
      sfxVolume: clamped,
      sfxMuted: clamped === 0,
    });
  }

  public stepSfxVolume(delta: number): AudioSettingsState {
    const cur = this.get();
    const base = cur.sfxMuted && delta > 0 ? 0 : cur.sfxVolume;
    return this.setSfxVolume(base + delta);
  }

  public setMusicMuted(flag: boolean): AudioSettingsState {
    const cur = this.get();
    const nextVol = !flag && cur.musicVolume === 0 ? UNMUTE_RECOVERY_VOLUME : cur.musicVolume;
    return this.commit({
      ...cur,
      musicVolume: nextVol,
      musicMuted: flag,
    });
  }

  public setSfxMuted(flag: boolean): AudioSettingsState {
    const cur = this.get();
    const nextVol = !flag && cur.sfxVolume === 0 ? UNMUTE_RECOVERY_VOLUME : cur.sfxVolume;
    return this.commit({
      ...cur,
      sfxVolume: nextVol,
      sfxMuted: flag,
    });
  }

  public isMuted(): boolean {
    const cur = this.get();
    return cur.musicMuted && cur.sfxMuted;
  }

  public setMuted(flag: boolean): AudioSettingsState {
    const cur = this.get();
    const nextMusicVol =
      !flag && cur.musicVolume === 0 ? UNMUTE_RECOVERY_VOLUME : cur.musicVolume;
    const nextSfxVol =
      !flag && cur.sfxVolume === 0 ? UNMUTE_RECOVERY_VOLUME : cur.sfxVolume;
    return this.commit({
      musicVolume: nextMusicVol,
      sfxVolume: nextSfxVol,
      musicMuted: flag,
      sfxMuted: flag,
    });
  }

  public toggleMute(): boolean {
    const nextMuted = !this.isMuted();
    this.setMuted(nextMuted);
    return nextMuted;
  }

  public subscribe(listener: AudioSettingsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const audioSettings = new AudioSettingsManager();
