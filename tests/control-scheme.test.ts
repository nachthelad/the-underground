import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CONTROL_SCHEME_STORAGE_KEY,
  ControlSchemeManager,
  type StorageLike,
} from '../src/systems/ControlScheme.ts';
import {
  CONTROL_SCHEMES,
  CONTROL_SCHEME_IDS,
  DEFAULT_CONTROL_SCHEME,
  getNextControlSchemeId,
  isControlSchemeId,
} from '../src/ui/controlSchemes.ts';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(key: string): string | null {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
  };
}

describe('Control scheme config and persistence', () => {
  it('defines the three schemes with button-tap as default and expected flags', () => {
    assert.deepEqual(CONTROL_SCHEME_IDS, ['button-tap', 'gestures', 'classic']);
    assert.equal(DEFAULT_CONTROL_SCHEME, 'button-tap');

    assert.equal(CONTROL_SCHEMES['button-tap'].label, 'BOTON + TOQUE');
    assert.deepEqual(CONTROL_SCHEMES['button-tap'].flags, {
      jumpButton: true,
      fireButton: false,
      rightZoneFire: true,
      swipeJump: false,
    });

    assert.equal(CONTROL_SCHEMES.gestures.label, 'GESTOS');
    assert.deepEqual(CONTROL_SCHEMES.gestures.flags, {
      jumpButton: false,
      fireButton: false,
      rightZoneFire: true,
      swipeJump: true,
    });

    assert.equal(CONTROL_SCHEMES.classic.label, 'CLASICO');
    assert.deepEqual(CONTROL_SCHEMES.classic.flags, {
      jumpButton: true,
      fireButton: true,
      rightZoneFire: false,
      swipeJump: false,
    });

    assert.equal(isControlSchemeId('button-tap'), true);
    assert.equal(isControlSchemeId('gestures'), true);
    assert.equal(isControlSchemeId('classic'), true);
    assert.equal(isControlSchemeId(''), false);
    assert.equal(isControlSchemeId('unknown'), false);
    assert.equal(isControlSchemeId(null), false);
    assert.equal(getNextControlSchemeId('button-tap'), 'gestures');
    assert.equal(getNextControlSchemeId('gestures'), 'classic');
    assert.equal(getNextControlSchemeId('classic'), 'button-tap');
  });

  it('defaults to button-tap when storage key is missing, empty, unknown, or corrupt', () => {
    assert.equal(new ControlSchemeManager(createMemoryStorage()).get(), 'button-tap');
    assert.equal(
      new ControlSchemeManager(
        createMemoryStorage({ [CONTROL_SCHEME_STORAGE_KEY]: '' })
      ).get(),
      'button-tap'
    );
    assert.equal(
      new ControlSchemeManager(
        createMemoryStorage({ [CONTROL_SCHEME_STORAGE_KEY]: 'invalid-mode' })
      ).get(),
      'button-tap'
    );
    assert.equal(
      new ControlSchemeManager(
        createMemoryStorage({ [CONTROL_SCHEME_STORAGE_KEY]: '{corrupt' })
      ).get(),
      'button-tap'
    );
  });

  it('round-trips every valid scheme through storage and notifies subscribers', () => {
    const storage = createMemoryStorage();
    const mgr = new ControlSchemeManager(storage);
    const seen: string[] = [];
    const unsubscribe = mgr.subscribe((scheme) => seen.push(scheme));

    for (const id of ['gestures', 'classic', 'button-tap'] as const) {
      assert.equal(mgr.set(id), id);
      assert.equal(storage.data.get(CONTROL_SCHEME_STORAGE_KEY), id);
      assert.equal(new ControlSchemeManager(storage).get(), id);
    }

    assert.deepEqual(seen, ['gestures', 'classic', 'button-tap']);

    // Unsubscribed listener receives no more notifications; invalid set falls back to default
    unsubscribe();
    assert.equal(mgr.cycle(), 'gestures');
    assert.equal(mgr.set('bogus'), 'button-tap');
    assert.equal(storage.data.get(CONTROL_SCHEME_STORAGE_KEY), 'button-tap');
    assert.deepEqual(seen, ['gestures', 'classic', 'button-tap']);
  });

  it('falls back to in-memory state when storage throws errors', () => {
    const throwingStorage: StorageLike = {
      getItem(): string | null {
        throw new Error('Quota / private mode');
      },
      setItem(): void {
        throw new Error('Quota / private mode');
      },
    };

    const mgr = new ControlSchemeManager(throwingStorage);
    assert.equal(mgr.get(), 'button-tap');
    assert.equal(mgr.set('classic'), 'classic');
    assert.equal(mgr.get(), 'classic');
    assert.equal(mgr.cycle(), 'button-tap');
    assert.equal(mgr.get(), 'button-tap');
  });
});
