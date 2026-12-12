import type { WeaponId } from '../config/weapons';

/**
 * Lightweight 16-bit procedural retro synthesizer using pure Web Audio API.
 * Includes per-sound cooldown throttling and a dynamics compressor so
 * simultaneous explosions/ricochets never clip or distort.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterOut: AudioNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlockBound = false;
  private readonly lastPlayedAt = new Map<string, number>();

  public bindAutoUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;

    const unlock = (): void => {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          // Ignore autoplay resume rejections until next gesture
        });
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(flag: boolean): void {
    this.muted = flag;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public playWeaponFire(weaponId: WeaponId): void {
    switch (weaponId) {
      case 'SHOTGUN':
        this.playShotgun();
        break;
      case 'ROCKET':
        this.playRocket();
        break;
      case 'LASER':
        this.playLaser();
        break;
      case 'PISTOL':
      default:
        this.playPistol();
        break;
    }
  }

  public playPistol(): void {
    const ctx = this.getThrottledContext('pistol', 45);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'square', 760, 190, 0.065, 0.11, now);
    this.playNoise(ctx, 0.045, 0.06, 1800, 'highpass', now);
  }

  public playShotgun(): void {
    const ctx = this.getThrottledContext('shotgun', 80);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 240, 58, 0.12, 0.15, now);
    this.playNoise(ctx, 0.16, 0.17, 950, 'bandpass', now);
  }

  public playRocket(): void {
    const ctx = this.getThrottledContext('rocket', 90);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 160, 390, 0.09, 0.11, now);
    this.playTone(ctx, 'triangle', 320, 110, 0.18, 0.1, now + 0.06);
    this.playNoise(ctx, 0.22, 0.13, 700, 'bandpass', now);
  }

  public playLaser(): void {
    const ctx = this.getThrottledContext('laser', 45);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 1520, 340, 0.11, 0.1, now);
    this.playTone(ctx, 'sine', 960, 260, 0.09, 0.07, now);
  }

  public playExplosion(heavy = false): void {
    const ctx = this.getThrottledContext(
      heavy ? 'explosion_heavy' : 'explosion',
      heavy ? 75 : 60
    );
    if (!ctx) return;
    const now = ctx.currentTime;

    const dur = heavy ? 0.4 : 0.25;
    const vol = heavy ? 0.2 : 0.14;
    this.playNoise(ctx, dur, vol, heavy ? 320 : 480, 'lowpass', now);
    this.playTone(
      ctx,
      'sine',
      heavy ? 115 : 135,
      heavy ? 24 : 34,
      dur,
      heavy ? 0.18 : 0.13,
      now
    );
  }

  public playShieldBlock(): void {
    const ctx = this.getThrottledContext('shield_block', 55);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'square', 1780, 1340, 0.07, 0.085, now);
    this.playTone(ctx, 'triangle', 2680, 2120, 0.09, 0.065, now);
  }

  public playPickup(): void {
    const ctx = this.getThrottledContext('pickup', 65);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'square', 523, 523, 0.065, 0.09, now);
    this.playTone(ctx, 'square', 784, 880, 0.1, 0.1, now + 0.065);
  }

  public playAllyRescue(): void {
    const ctx = this.getThrottledContext('ally_rescue', 100);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'square', 523, 523, 0.06, 0.09, now);
    this.playTone(ctx, 'square', 659, 659, 0.06, 0.09, now + 0.065);
    this.playTone(ctx, 'square', 1046, 1046, 0.13, 0.1, now + 0.13);
  }

  public playPlayerHurt(): void {
    const ctx = this.getThrottledContext('player_hurt', 140);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 320, 82, 0.2, 0.15, now);
    this.playNoise(ctx, 0.12, 0.09, 650, 'lowpass', now);
  }

  public playGoAlert(): void {
    const ctx = this.getThrottledContext('go_alert', 250);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'square', 880, 880, 0.07, 0.09, now);
    this.playTone(ctx, 'square', 1175, 1175, 0.11, 0.09, now + 0.09);
  }

  public playBossWarning(): void {
    const ctx = this.getThrottledContext('boss_warning', 500);
    if (!ctx) return;
    const now = ctx.currentTime;

    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.28;
      this.playTone(ctx, 'sawtooth', 440, 210, 0.22, 0.12, t);
    }
  }

  public playBossMortar(): void {
    const ctx = this.getThrottledContext('boss_mortar', 90);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'triangle', 190, 80, 0.14, 0.13, now);
    this.playNoise(ctx, 0.12, 0.1, 520, 'lowpass', now);
  }

  public playBossLaserCharge(): void {
    const ctx = this.getThrottledContext('boss_laser_charge', 250);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 180, 920, 0.72, 0.09, now);
    this.playTone(ctx, 'sine', 360, 1440, 0.72, 0.06, now);
  }

  public playBossLaserFire(): void {
    const ctx = this.getThrottledContext('boss_laser_fire', 250);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 620, 140, 0.55, 0.13, now);
    this.playNoise(ctx, 0.55, 0.13, 1400, 'bandpass', now);
  }

  public playMissionComplete(): void {
    const ctx = this.getThrottledContext('mission_complete', 500);
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [
      { freq: 523.25, t: 0.0, dur: 0.11 },
      { freq: 659.25, t: 0.12, dur: 0.11 },
      { freq: 783.99, t: 0.24, dur: 0.11 },
      { freq: 1046.5, t: 0.36, dur: 0.22 },
      { freq: 783.99, t: 0.6, dur: 0.11 },
      { freq: 1046.5, t: 0.72, dur: 0.42 },
    ];

    for (const n of notes) {
      this.playTone(ctx, 'square', n.freq, n.freq, n.dur, 0.11, now + n.t);
      this.playTone(
        ctx,
        'triangle',
        n.freq * 0.5,
        n.freq * 0.5,
        n.dur,
        0.08,
        now + n.t
      );
    }
  }

  private getThrottledContext(key: string, minIntervalMs: number): AudioContext | null {
    const ctx = this.getPlayableContext();
    if (!ctx) return null;

    const nowMs = performance.now();
    const last = this.lastPlayedAt.get(key) ?? 0;
    if (nowMs - last < minIntervalMs) {
      return null;
    }
    this.lastPlayedAt.set(key, nowMs);
    return ctx;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.8;

      if (typeof ctx.createDynamicsCompressor === 'function') {
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.knee.value = 18;
        compressor.ratio.value = 8;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.12;
        masterGain.connect(compressor);
        compressor.connect(ctx.destination);
      } else {
        masterGain.connect(ctx.destination);
      }

      this.ctx = ctx;
      this.masterOut = masterGain;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
    } catch {
      this.ctx = null;
      this.masterOut = null;
    }
    return this.ctx;
  }

  private getPlayableContext(): AudioContext | null {
    if (this.muted) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterOut) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Still locked by autoplay policy; skip safely
      });
      return null;
    }
    return ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private playTone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    startTime: number
  ): void {
    if (!this.masterOut) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, startTime);
      if (endFreq !== startFreq) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, endFreq),
          startTime + duration
        );
      }

      gain.gain.setValueAtTime(volume, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc.connect(gain);
      gain.connect(this.masterOut);

      osc.start(startTime);
      osc.stop(startTime + duration + 0.01);
    } catch {
      // Never propagate audio errors to gameplay loop
    }
  }

  private playNoise(
    ctx: AudioContext,
    duration: number,
    volume: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    startTime: number
  ): void {
    if (!this.noiseBuffer || !this.masterOut) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, startTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterOut);

      src.start(startTime);
      src.stop(startTime + duration + 0.01);
    } catch {
      // Never propagate audio errors to gameplay loop
    }
  }
}

export const soundManager = new SoundManager();
