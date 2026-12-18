import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SoundManager } from '../src/systems/SoundManager.ts';

interface FakeGainParam {
  value: number;
  setTargetAtTime(target: number): void;
  setValueAtTime(val: number): void;
  exponentialRampToValueAtTime(val: number): void;
}

interface FakeAudioContext {
  state: 'running' | 'suspended';
  currentTime: number;
  sampleRate: number;
  suspendCount: number;
  resumeCount: number;
  gains: Array<{ gain: FakeGainParam }>;
  destination: object;
  suspend(): Promise<void>;
  resume(): Promise<void>;
  createGain(): { gain: FakeGainParam; connect(): void };
  createBuffer(channels: number, length: number): { getChannelData(): Float32Array };
  createOscillator(): {
    type: string;
    frequency: FakeGainParam;
    connect(): void;
    start(): void;
    stop(): void;
  };
}

function createFakeAudioContext(): FakeAudioContext {
  const ctx: FakeAudioContext = {
    state: 'running',
    currentTime: 1,
    sampleRate: 44100,
    suspendCount: 0,
    resumeCount: 0,
    gains: [],
    destination: {},
    async suspend() {
      this.suspendCount++;
      this.state = 'suspended';
    },
    async resume() {
      this.resumeCount++;
      this.state = 'running';
    },
    createGain() {
      const node = {
        gain: {
          value: 1,
          setTargetAtTime(target: number) {
            this.value = target;
          },
          setValueAtTime(val: number) {
            this.value = val;
          },
          exponentialRampToValueAtTime(val: number) {
            this.value = val;
          },
        },
        connect() {},
      };
      ctx.gains.push(node);
      return node;
    },
    createBuffer(_channels: number, length: number) {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
    createOscillator() {
      return {
        type: 'square',
        frequency: {
          value: 440,
          setTargetAtTime(v: number) {
            this.value = v;
          },
          setValueAtTime(v: number) {
            this.value = v;
          },
          exponentialRampToValueAtTime(v: number) {
            this.value = v;
          },
        },
        connect() {},
        start() {},
        stop() {},
      };
    },
  };
  return ctx;
}

function withFakeBrowserEnv(fn: (ctx: FakeAudioContext) => Promise<void> | void): Promise<void> {
  const fakeCtx = createFakeAudioContext();
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const timers = new Map<number, () => void>();
  let nextTimerId = 1;

  (globalThis as Record<string, unknown>).window = {
    AudioContext: function FakeAudioCtx() {
      return fakeCtx;
    },
    setInterval(cb: () => void) {
      const id = nextTimerId++;
      timers.set(id, cb);
      return id;
    },
    clearInterval(id: number) {
      timers.delete(id);
    },
    addEventListener() {},
    removeEventListener() {},
  };

  return Promise.resolve()
    .then(() => fn(fakeCtx))
    .finally(() => {
      timers.clear();
      if (prevWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = prevWindow;
      }
    });
}

describe('SoundManager background suspension', () => {
  it('suspends AudioContext and mutes gains when app goes to background, then resumes cleanly on foreground', async () => {
    await withFakeBrowserEnv(async (ctx) => {
      const sm = new SoundManager();
      sm.setMuted(false);
      sm.playMusic('stage1');

      assert.equal(sm.isBackgroundSuspended(), false);
      assert.equal(ctx.state, 'running');
      // gains[0] = masterGain, gains[1] = musicGain, gains[2] = sfxGain
      assert.ok(ctx.gains[1].gain.value > 0, 'musicGain should be audible');
      assert.ok(ctx.gains[2].gain.value > 0, 'sfxGain should be audible');

      sm.setBackgroundSuspended(true);
      assert.equal(sm.isBackgroundSuspended(), true);
      assert.equal(ctx.suspendCount, 1);
      assert.equal(ctx.state, 'suspended');
      assert.equal(ctx.gains[1].gain.value, 0, 'musicGain must be 0 in background');
      assert.equal(ctx.gains[2].gain.value, 0, 'sfxGain must be 0 in background');

      // Calling unlock() while still backgrounded must NOT resume audio
      sm.unlock();
      assert.equal(ctx.resumeCount, 0);

      // Returning to foreground resumes AudioContext and restores music + sfx gain
      sm.setBackgroundSuspended(false);
      await Promise.resolve();
      assert.equal(sm.isBackgroundSuspended(), false);
      assert.equal(ctx.resumeCount, 1);
      assert.equal(ctx.state, 'running');
      assert.ok(ctx.gains[1].gain.value > 0, 'musicGain should restore on foreground');
      assert.ok(ctx.gains[2].gain.value > 0, 'sfxGain should restore on foreground');

      sm.stopMusic();
    });
  });

  it('keeps music paused on foreground return if gameplay was manually paused before backgrounding', async () => {
    await withFakeBrowserEnv(async (ctx) => {
      const sm = new SoundManager();
      sm.setMuted(false);
      sm.playMusic('stage2');
      sm.pauseMusic();
      assert.equal(ctx.gains[1].gain.value, 0);

      sm.setBackgroundSuspended(true);
      sm.setBackgroundSuspended(false);
      await Promise.resolve();

      assert.equal(
        ctx.gains[1].gain.value,
        0,
        'musicGain must remain 0 because gameplay is still paused'
      );

      sm.resumeMusic();
      assert.ok(
        ctx.gains[1].gain.value > 0,
        'musicGain restores once gameplay is explicitly unpaused'
      );

      sm.stopMusic();
    });
  });

  it('defers playMusic triggered while backgrounded until returning to foreground', async () => {
    await withFakeBrowserEnv(async (ctx) => {
      const sm = new SoundManager();
      sm.setMuted(false);
      sm.setBackgroundSuspended(true);

      sm.playMusic('boss');
      assert.equal(ctx.resumeCount, 0, 'must not resume AudioContext while backgrounded');

      sm.setBackgroundSuspended(false);
      await Promise.resolve();
      assert.equal(sm.getCurrentTrack(), 'boss');
      assert.ok(ctx.gains[1].gain.value > 0);

      sm.stopMusic();
    });
  });
});
