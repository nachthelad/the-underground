import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SoundManager } from '../src/systems/SoundManager.ts';
import { COMBAT_CLIPS, type CombatClip } from '../src/systems/CombatSamples.ts';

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
  it('uses the SFX bus for all combat clips, throttles fans and cancels samples on pause', async t => {
    await withFakeBrowserEnv(async ctx => {
      const shots: CombatClip[] = [];
      let stopped = 0;
      let time = 0;
      t.mock.method(performance, 'now', () => time);
      t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array(10)));
      Object.assign(ctx, {
        async decodeAudioData() { return { duration: 13 }; },
        createBufferSource() {
          return {
            playbackRate: { value: 1 },
            connect(level: { connect: (dest: unknown) => void }) {
              level.connect = dest => assert.equal(dest, ctx.gains[2]);
            },
            start(_now: number, offset: number, duration: number) {
              const key = (Object.keys(COMBAT_CLIPS) as CombatClip[]).find(
                id => offset === COMBAT_CLIPS[id].startMs / 1000
              );
              assert.ok(key);
              assert.equal(duration, COMBAT_CLIPS[key].lengthMs / 1000);
              shots.push(key);
            },
            stop() { stopped++; },
          };
        },
      });
      const sm = new SoundManager();
      sm.setMuted(false);
      sm.unlock();
      await new Promise(resolve => setImmediate(resolve));
      for (const weapon of ['PISTOL', 'SHOTGUN', 'ROCKET', 'LASER'] as const) sm.playWeaponFire(weapon);
      for (const id of ['rifle', 'sidearm', 'sniper', 'turret', 'drone', 'walker', 'orb', 'orbFan', 'cannon', 'burst'] as const) {
        sm.playEnemyFire(id);
        sm.playEnemyFire(id);
        assert.equal(shots.at(-1), id);
      }
      for (const id of ['grenade', 'strike', 'stomp', 'dive', 'drop', 'fireball', 'missile'] as const) sm.playAttack(id);
      sm.playCitadel('bolt');
      sm.playExplosion(false);
      sm.playExplosion(true);
      sm.playMelee();
      sm.playShieldBlock();
      sm.playBossMortar();
      sm.playBossLaserCharge();
      sm.playBossLaserFire('terra');
      sm.playClawSlam();
      sm.playDischarge();
      sm.playSonar();
      sm.playTankRam();
      time += 300;
      sm.playBossLaserFire('leviathan');
      assert.deepEqual([...shots].sort(), Object.keys(COMBAT_CLIPS).sort());

      sm.pauseMusic();
      assert.equal(stopped, shots.length);
      sm.playBastion('cannon');
      sm.playEnemyFire('burst');
      time += 100;
      sm.playEnemyFire('burst');
      assert.deepEqual(shots.slice(-3), ['cannon', 'burst', 'burst']);
      sm.setBackgroundSuspended(true);
      assert.equal(stopped, shots.length);
      const count = shots.length;
      sm.playWeaponFire('PISTOL');
      sm.setBackgroundSuspended(false);
      sm.setSfxMuted(true);
      sm.playEnemyFire('rifle');
      assert.equal(shots.length, count);
      sm.setSfxMuted(false);
    });
  });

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
