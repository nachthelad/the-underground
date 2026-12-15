import {
  DEFAULT_CONTROL_SCHEME,
  getNextControlSchemeId,
  isControlSchemeId,
  type ControlSchemeId,
} from '../ui/controlSchemes.ts';

export const CONTROL_SCHEME_STORAGE_KEY = 'the_underground_control_scheme';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

type ControlSchemeListener = (scheme: ControlSchemeId) => void;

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

export class ControlSchemeManager {
  private readonly injectedStorage: StorageLike | null | undefined;
  private cached: ControlSchemeId | null = null;
  private readonly listeners = new Set<ControlSchemeListener>();

  constructor(storage?: StorageLike | null) {
    this.injectedStorage = storage;
  }

  private getStorage(): StorageLike | null {
    if (this.injectedStorage !== undefined) {
      return this.injectedStorage;
    }
    return resolveDefaultStorage();
  }

  public get(): ControlSchemeId {
    if (this.cached !== null) {
      return this.cached;
    }

    let loaded: ControlSchemeId = DEFAULT_CONTROL_SCHEME;
    try {
      const storage = this.getStorage();
      const raw = storage?.getItem(CONTROL_SCHEME_STORAGE_KEY);
      if (isControlSchemeId(raw)) {
        loaded = raw;
      }
    } catch {
      loaded = DEFAULT_CONTROL_SCHEME;
    }

    this.cached = loaded;
    return loaded;
  }

  public set(scheme: unknown): ControlSchemeId {
    const validated: ControlSchemeId = isControlSchemeId(scheme)
      ? scheme
      : DEFAULT_CONTROL_SCHEME;
    const prev = this.get();
    this.cached = validated;

    try {
      const storage = this.getStorage();
      storage?.setItem(CONTROL_SCHEME_STORAGE_KEY, validated);
    } catch {
      // In-memory fallback when storage is unavailable
    }

    if (validated !== prev) {
      for (const listener of this.listeners) {
        listener(validated);
      }
    }

    return validated;
  }

  public cycle(): ControlSchemeId {
    return this.set(getNextControlSchemeId(this.get()));
  }

  public subscribe(listener: ControlSchemeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const controlScheme = new ControlSchemeManager();
