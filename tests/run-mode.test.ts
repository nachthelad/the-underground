import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HighScoreManager } from '../src/systems/HighScoreManager.ts';
import {
  canLoseLivesForMode,
  canPersistScoreForMode,
  getRunModeRules,
  resolveRunMode,
  submitScoreForMode,
} from '../src/systems/runMode.ts';

describe('Run mode rules and practice mode guards', () => {
  it('resolves run modes and exposes non-cheatable rules for practice vs arcade', () => {
    assert.equal(resolveRunMode(undefined), 'arcade');
    assert.equal(resolveRunMode(false), 'arcade');
    assert.equal(resolveRunMode(true), 'practice');

    const arcade = getRunModeRules('arcade');
    assert.equal(arcade.isPractice, false);
    assert.equal(arcade.canLoseLives, true);
    assert.equal(arcade.canGameOver, true);
    assert.equal(arcade.canPersistHighScore, true);
    assert.equal(arcade.canProgressStage, true);
    assert.equal(arcade.canUseCarryOver, true);
    assert.equal(arcade.exitTarget, 'title');

    const practice = getRunModeRules('practice');
    assert.equal(practice.isPractice, true);
    assert.equal(practice.canLoseLives, false);
    assert.equal(practice.canGameOver, false);
    assert.equal(practice.canPersistHighScore, false);
    assert.equal(practice.canProgressStage, false);
    assert.equal(practice.canUseCarryOver, false);
    assert.equal(practice.exitTarget, 'controls');

    assert.equal(canLoseLivesForMode('practice'), false);
    assert.equal(canLoseLivesForMode('arcade'), true);
    assert.equal(canPersistScoreForMode('practice'), false);
    assert.equal(canPersistScoreForMode('arcade'), true);
  });

  it('never invokes the score submitter in practice mode', () => {
    let calls = 0;
    const spy = {
      submitScore(): boolean {
        calls += 1;
        return true;
      },
    };

    assert.equal(submitScoreForMode('practice', 999999, spy), false);
    assert.equal(calls, 0);

    assert.equal(submitScoreForMode('arcade', 12000, spy), true);
    assert.equal(calls, 1);
  });

  it('never modifies HighScoreManager or localStorage high score during practice', () => {
    const store = new Map<string, string>([
      ['the_underground_high_score', '15000'],
    ]);
    let setItemCalls = 0;
    const fakeLocalStorage = {
      getItem(key: string): string | null {
        return store.has(key) ? store.get(key)! : null;
      },
      setItem(key: string, value: string): void {
        setItemCalls += 1;
        store.set(key, value);
      },
    };

    const originalWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: fakeLocalStorage,
    };

    try {
      const hs = new HighScoreManager();
      assert.equal(hs.getHighScore(), 15000);

      // Practice submission must be ignored even for a huge score
      assert.equal(submitScoreForMode('practice', 999999, hs), false);
      assert.equal(hs.getHighScore(), 15000);
      assert.equal(store.get('the_underground_high_score'), '15000');
      assert.equal(setItemCalls, 0);

      // Arcade submission still works and persists under the unchanged key
      assert.equal(submitScoreForMode('arcade', 25000, hs), true);
      assert.equal(hs.getHighScore(), 25000);
      assert.equal(store.get('the_underground_high_score'), '25000');
      assert.equal(setItemCalls, 1);
    } finally {
      if (originalWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = originalWindow;
      }
    }
  });
});
