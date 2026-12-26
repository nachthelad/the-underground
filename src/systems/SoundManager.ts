import type { WeaponId } from '../config/weapons';
import { audioSettings } from './AudioSettings.ts';
import { CombatSamples, type EnemyShot } from './CombatSamples.ts';

export type MusicTrackId = 'title' | 'stage1' | 'stage2' | 'stage3' | 'stage4' | 'stage5' | 'boss' | 'victory';

interface MusicPattern {
  readonly bpm: number;
  readonly leadWave: OscillatorType;
  readonly bassWave: OscillatorType;
  readonly leadVol: number;
  readonly bassVol: number;
  readonly drumVol: number;
  /** MIDI note numbers per 16th-note step; 0 = rest */
  readonly lead: ReadonlyArray<number>;
  /** MIDI note numbers per 16th-note step; 0 = rest */
  readonly bass: ReadonlyArray<number>;
  /** Optional percussion hits: 0 = none, 1 = kick, 2 = snare, 3 = hi-hat */
  readonly drums: ReadonlyArray<0 | 1 | 2 | 3>;
}

const MUSIC_VOLUME = 0.2;
const LOOKAHEAD_MS = 40;
const SCHEDULE_AHEAD_SEC = 0.14;
const BASTION_SFX_INTERVAL_MS = {
  tracks: 145, cannon: 150, burst: 55, breach: 90, vent: 400,
} as const;

const MUSIC_PATTERNS: Record<MusicTrackId, MusicPattern> = {
  // Atmospheric dark subterranean synth arpeggio (D minor, 104 BPM)
  title: {
    bpm: 104,
    leadWave: 'square',
    bassWave: 'triangle',
    leadVol: 0.22,
    bassVol: 0.38,
    drumVol: 0.12,
    lead: [
      62, 0, 65, 0, 69, 0, 74, 0, 72, 0, 69, 0, 65, 0, 0, 0,
      60, 0, 64, 0, 67, 0, 72, 0, 70, 0, 69, 0, 65, 0, 64, 0,
    ],
    bass: [
      38, 0, 0, 0, 38, 0, 45, 0, 38, 0, 0, 0, 41, 0, 45, 0,
      36, 0, 0, 0, 36, 0, 43, 0, 34, 0, 0, 0, 33, 0, 40, 0,
    ],
    drums: [
      1, 0, 3, 0, 0, 0, 3, 0, 1, 0, 3, 0, 2, 0, 3, 0,
      1, 0, 3, 0, 0, 0, 3, 0, 1, 0, 3, 0, 2, 0, 3, 3,
    ],
  },

  // Driving industrial arcade march (E minor, 138 BPM)
  stage1: {
    bpm: 138,
    leadWave: 'square',
    bassWave: 'triangle',
    leadVol: 0.24,
    bassVol: 0.42,
    drumVol: 0.2,
    lead: [
      64, 0, 67, 0, 71, 0, 67, 64, 62, 0, 64, 0, 67, 0, 0, 0,
      71, 0, 72, 0, 71, 0, 67, 64, 66, 0, 64, 0, 62, 0, 59, 0,
    ],
    bass: [
      40, 52, 40, 52, 40, 52, 43, 40, 38, 50, 38, 50, 43, 0, 45, 0,
      40, 52, 40, 52, 47, 0, 43, 0, 38, 50, 36, 48, 35, 0, 38, 0,
    ],
    drums: [
      1, 3, 3, 3, 2, 3, 1, 3, 1, 3, 3, 3, 2, 3, 3, 1,
      1, 3, 3, 3, 2, 3, 1, 3, 1, 3, 2, 3, 2, 1, 2, 3,
    ],
  },

  // Faster tense volcanic run & gun rhythm (F# minor / Phrygian, 154 BPM)
  stage2: {
    bpm: 154,
    leadWave: 'sawtooth',
    bassWave: 'triangle',
    leadVol: 0.19,
    bassVol: 0.44,
    drumVol: 0.22,
    lead: [
      66, 0, 67, 66, 69, 0, 66, 0, 73, 0, 71, 69, 67, 0, 66, 0,
      66, 0, 69, 0, 73, 0, 74, 73, 71, 0, 69, 67, 66, 0, 61, 0,
    ],
    bass: [
      42, 42, 54, 42, 43, 42, 45, 42, 42, 42, 54, 42, 49, 0, 47, 45,
      42, 42, 54, 42, 45, 42, 47, 42, 43, 43, 45, 43, 42, 0, 37, 42,
    ],
    drums: [
      1, 3, 1, 3, 2, 3, 1, 3, 1, 3, 3, 1, 2, 3, 1, 3,
      1, 3, 1, 3, 2, 3, 1, 3, 1, 1, 2, 3, 2, 2, 1, 3,
    ],
  },

  // Relentless runaway-train industrial chase (A minor, 160 BPM, 4-bar loop)
  stage3: {
    bpm: 160,
    leadWave: 'square',
    bassWave: 'triangle',
    leadVol: 0.23,
    bassVol: 0.44,
    drumVol: 0.23,
    lead: [
      69, 0, 72, 0, 76, 0, 72, 69, 74, 0, 72, 0, 69, 0, 64, 0,
      65, 0, 69, 0, 72, 0, 76, 74, 71, 0, 74, 0, 79, 0, 76, 0,
      81, 0, 79, 76, 72, 0, 76, 0, 79, 0, 76, 72, 74, 0, 72, 0,
      74, 0, 76, 74, 72, 0, 69, 0, 71, 0, 76, 0, 79, 76, 74, 71,
    ],
    bass: [
      45, 45, 57, 45, 45, 45, 55, 45, 45, 45, 57, 45, 52, 0, 50, 48,
      41, 41, 53, 41, 41, 41, 52, 41, 43, 43, 55, 43, 50, 0, 52, 43,
      45, 45, 57, 45, 48, 48, 60, 48, 45, 45, 57, 45, 55, 0, 52, 48,
      50, 50, 62, 50, 48, 48, 60, 48, 47, 47, 59, 47, 40, 44, 47, 52,
    ],
    drums: [
      1, 3, 3, 1, 2, 3, 1, 3, 1, 3, 3, 1, 2, 3, 3, 3,
      1, 3, 3, 1, 2, 3, 1, 3, 1, 3, 2, 3, 2, 3, 1, 3,
      1, 3, 3, 1, 2, 3, 1, 3, 1, 3, 3, 1, 2, 3, 1, 3,
      1, 3, 1, 3, 2, 3, 1, 3, 1, 2, 1, 2, 2, 2, 1, 3,
    ],
  },

  // Undertow: B minor, rolling 12/8. High sonar answers over a descending bass.
  stage4: {
    bpm: 144,
    leadWave: 'triangle',
    bassWave: 'square',
    leadVol: 0.45,
    bassVol: 0.22,
    drumVol: 0.19,
    lead: [
      71, 0, 78, 0, 74, 0, 71, 0, 0, 83, 0, 0,  0, 0, 78, 76, 0, 74, 73, 0, 0, 66, 0, 0,
      67, 0, 74, 0, 71, 0, 67, 0, 0, 79, 0, 0,  0, 0, 74, 73, 0, 71, 69, 0, 0, 64, 0, 0,
      71, 0, 78, 0, 74, 0, 71, 0, 0, 83, 0, 0,  86, 0, 0, 85, 0, 83, 81, 0, 0, 78, 0, 0,
      76, 0, 71, 0, 67, 0, 64, 0, 0, 71, 0, 0,  73, 0, 78, 0, 73, 0, 70, 0, 66, 70, 0, 73,
    ],
    bass: [
      35, 0, 0, 47, 0, 42, 35, 0, 42, 47, 0, 0,  33, 0, 0, 45, 0, 40, 33, 0, 40, 45, 0, 0,
      31, 0, 0, 43, 0, 38, 31, 0, 38, 43, 0, 0,  33, 0, 0, 45, 0, 40, 33, 0, 40, 45, 0, 0,
      35, 0, 0, 47, 0, 42, 35, 0, 42, 47, 0, 0,  38, 0, 0, 50, 0, 45, 38, 0, 45, 50, 0, 0,
      40, 0, 0, 52, 0, 47, 40, 0, 47, 52, 0, 0,  42, 0, 0, 49, 0, 42, 46, 0, 49, 46, 0, 42,
    ],
    drums: [
      1, 0, 3, 3, 0, 1, 2, 0, 3, 1, 0, 3,  1, 0, 3, 3, 0, 1, 2, 0, 3, 3, 0, 3,
      1, 0, 3, 3, 0, 1, 2, 0, 3, 1, 0, 3,  1, 0, 3, 3, 0, 1, 2, 0, 3, 2, 3, 3,
      1, 0, 3, 3, 0, 1, 2, 0, 3, 1, 0, 3,  1, 0, 3, 3, 0, 1, 2, 0, 3, 3, 0, 3,
      1, 0, 3, 3, 0, 1, 2, 0, 3, 1, 0, 3,  1, 0, 3, 1, 0, 3, 2, 0, 2, 2, 3, 2,
    ],
  },

  // Last Front, F# minor. Low brass and a marching snare.
  stage5: {
    bpm: 134, leadWave: 'sawtooth', bassWave: 'triangle',
    leadVol: 0.21, bassVol: 0.4, drumVol: 0.28,
    lead: [
      54,0,61,0,66,0,0,66, 69,0,68,0,66,0,61,0,
      62,0,0,62,66,0,69,0, 73,0,0,0,69,0,66,0,
      59,0,66,0,71,0,0,71, 74,0,73,0,71,0,66,0,
      68,0,0,65,61,0,68,0, 73,0,71,0,68,0,65,0,
    ],
    bass: [
      30,0,42,30,0,37,42,0, 30,0,42,30,0,37,42,0,
      38,0,45,38,0,33,45,0, 38,0,45,38,0,33,45,0,
      35,0,47,35,0,42,47,0, 35,0,47,35,0,42,47,0,
      37,0,49,37,0,44,49,0, 37,0,44,37,41,44,49,0,
    ],
    drums: Array(4).fill([1,0,3,0,2,0,2,2, 1,0,3,0,2,2,3,2]).flat(),
  },

  // High-intensity boss battle ostinato (C minor chromatic, 168 BPM)
  boss: {
    bpm: 168,
    leadWave: 'square',
    bassWave: 'sawtooth',
    leadVol: 0.24,
    bassVol: 0.22,
    drumVol: 0.24,
    lead: [
      72, 0, 75, 0, 74, 72, 71, 0, 72, 0, 78, 0, 79, 0, 75, 0,
      74, 0, 75, 74, 72, 0, 70, 0, 68, 0, 70, 0, 71, 0, 74, 0,
    ],
    bass: [
      36, 36, 48, 36, 36, 36, 47, 36, 36, 36, 48, 36, 43, 42, 39, 36,
      38, 38, 50, 38, 36, 36, 46, 36, 32, 32, 44, 32, 35, 35, 47, 35,
    ],
    drums: [
      1, 3, 1, 3, 2, 1, 1, 3, 1, 3, 1, 1, 2, 3, 1, 2,
      1, 3, 1, 3, 2, 1, 1, 3, 1, 1, 2, 1, 2, 2, 2, 1,
    ],
  },

  // Heroic arcade victory fanfare (C major, 132 BPM)
  victory: {
    bpm: 132,
    leadWave: 'square',
    bassWave: 'triangle',
    leadVol: 0.24,
    bassVol: 0.38,
    drumVol: 0.16,
    lead: [
      72, 0, 76, 0, 79, 0, 84, 0, 84, 0, 81, 0, 79, 0, 0, 0,
      77, 0, 76, 0, 74, 0, 79, 0, 76, 0, 79, 0, 84, 0, 0, 0,
    ],
    bass: [
      48, 0, 55, 0, 48, 0, 55, 0, 45, 0, 52, 0, 48, 0, 55, 0,
      41, 0, 48, 0, 43, 0, 50, 0, 48, 0, 52, 0, 48, 0, 55, 0,
    ],
    drums: [
      1, 0, 3, 0, 2, 0, 3, 0, 1, 0, 3, 0, 2, 0, 1, 3,
      1, 0, 3, 0, 2, 0, 3, 0, 1, 0, 2, 0, 1, 3, 2, 3,
    ],
  },
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Web Audio combat samples, procedural fallback voices and BGM sequencer.
 * Includes per-sound cooldown throttling and a dynamics compressor so
 * simultaneous explosions/ricochets never clip or distort.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterOut: AudioNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private combat?: CombatSamples;
  private noiseBuffer: AudioBuffer | null = null;
  private sfxMuted: boolean;
  private musicMuted: boolean;
  private musicVolume: number;
  private sfxVolume: number;
  private unlockBound = false;
  private readonly lastPlayedAt = new Map<string, number>();

  constructor() {
    const initial = audioSettings.get();
    this.musicVolume = initial.musicVolume;
    this.sfxVolume = initial.sfxVolume;
    this.musicMuted = initial.musicMuted;
    this.sfxMuted = initial.sfxMuted;

    audioSettings.subscribe((state) => {
      this.musicVolume = state.musicVolume;
      this.sfxVolume = state.sfxVolume;
      this.musicMuted = state.musicMuted;
      this.sfxMuted = state.sfxMuted;
      if (this.sfxMuted) this.combat?.stopAll();
      this.syncMusicGain();
      this.syncSfxGain();
    });
  }

  // Procedural chiptune BGM sequencer state
  private currentTrack: MusicTrackId | null = null;
  private desiredTrack: MusicTrackId | null = null;
  private musicPaused = false;
  private backgroundSuspended = false;
  private musicTimerId: number | null = null;
  private musicStepIndex = 0;
  private musicNextNoteTime = 0;

  public bindAutoUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;

    const handleGesture = (): void => {
      this.unlock();
    };

    const handleVisibilityChange = (): void => {
      if (typeof document === 'undefined') return;
      this.setBackgroundSuspended(document.hidden || document.visibilityState !== 'visible');
    };

    const handlePageHide = (): void => {
      this.setBackgroundSuspended(true);
    };

    const handlePageShow = (): void => {
      if (typeof document !== 'undefined' && document.hidden) return;
      this.setBackgroundSuspended(false);
    };

    const handleBlur = (): void => {
      this.setBackgroundSuspended(true);
    };

    const handleFocus = (): void => {
      if (typeof document !== 'undefined' && document.hidden) return;
      this.setBackgroundSuspended(false);
    };

    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
      if (document.hidden) {
        this.setBackgroundSuspended(true);
      }
    }
  }

  public isBackgroundSuspended(): boolean {
    return this.backgroundSuspended;
  }

  public setBackgroundSuspended(suspended: boolean): void {
    if (this.backgroundSuspended === suspended) return;
    this.backgroundSuspended = suspended;

    if (suspended) {
      this.combat?.stopAll();
      this.clearMusicInterval();
      this.syncMusicGain(true);
      this.syncSfxGain(true);
      if (this.ctx && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
        void this.ctx.suspend().catch(() => {
          // Ignore suspend rejections
        });
      }
      return;
    }

    // Returning to foreground
    const resumeActiveAudio = (): void => {
      if (this.backgroundSuspended) return;
      this.syncMusicGain();
      this.syncSfxGain();
      if (!this.musicPaused) {
        this.tryStartPendingMusic();
      }
    };

    const ctx = this.ctx ?? (this.desiredTrack && !this.musicPaused ? this.ensureContext() : null);
    if (!ctx) return;

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      void ctx
        .resume()
        .then(() => {
          resumeActiveAudio();
        })
        .catch(() => {
          // Will resume on next user gesture via unlock()
        });
    } else {
      resumeActiveAudio();
    }
  }

  public unlock(): void {
    if (this.backgroundSuspended) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (!this.backgroundSuspended) {
            this.syncMusicGain();
            this.syncSfxGain();
            this.tryStartPendingMusic();
          }
        })
        .catch(() => {
          // Ignore autoplay resume rejections until next gesture
        });
    } else {
      this.syncMusicGain();
      this.syncSfxGain();
      this.tryStartPendingMusic();
    }
  }

  public getMusicVolume(): number {
    return this.musicMuted ? 0 : this.musicVolume;
  }

  public setMusicVolume(volume: number): number {
    const state = audioSettings.setMusicVolume(volume);
    return state.musicMuted ? 0 : state.musicVolume;
  }

  public stepMusicVolume(delta: number): number {
    const state = audioSettings.stepMusicVolume(delta);
    return state.musicMuted ? 0 : state.musicVolume;
  }

  public getSfxVolume(): number {
    return this.sfxMuted ? 0 : this.sfxVolume;
  }

  public setSfxVolume(volume: number): number {
    const state = audioSettings.setSfxVolume(volume);
    return state.sfxMuted ? 0 : state.sfxVolume;
  }

  public stepSfxVolume(delta: number): number {
    const state = audioSettings.stepSfxVolume(delta);
    return state.sfxMuted ? 0 : state.sfxVolume;
  }

  public isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  public setSfxMuted(flag: boolean): void {
    audioSettings.setSfxMuted(flag);
  }

  public toggleSfxMute(): boolean {
    const state = audioSettings.setSfxMuted(!this.sfxMuted);
    return state.sfxMuted;
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public setMusicMuted(flag: boolean): void {
    audioSettings.setMusicMuted(flag);
  }

  public toggleMusicMute(): boolean {
    const state = audioSettings.setMusicMuted(!this.musicMuted);
    return state.musicMuted;
  }

  public isMuted(): boolean {
    return this.sfxMuted && this.musicMuted;
  }

  public setMuted(flag: boolean): void {
    audioSettings.setMuted(flag);
  }

  public toggleMute(): boolean {
    return audioSettings.toggleMute();
  }

  // ---------------------------------------------------------------------------
  // Procedural BGM Sequencer API
  // ---------------------------------------------------------------------------

  public playMusic(track: MusicTrackId): void {
    this.desiredTrack = track;
    this.musicPaused = false;

    if (this.backgroundSuspended) {
      return;
    }

    // Already playing this exact track
    if (this.currentTrack === track && this.musicTimerId !== null) {
      this.syncMusicGain();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          this.tryStartPendingMusic();
        })
        .catch(() => {
          // Will auto-start on first user gesture via unlock()
        });
      return;
    }

    this.startSequencer(track, ctx);
  }

  public stopMusic(): void {
    this.desiredTrack = null;
    this.currentTrack = null;
    this.musicPaused = false;
    this.musicStepIndex = 0;
    this.clearMusicInterval();
    this.syncMusicGain();
  }

  public pauseMusic(): void {
    this.combat?.stopAll();
    if (!this.currentTrack || this.musicPaused) return;
    this.musicPaused = true;
    this.clearMusicInterval();
    this.syncMusicGain();
  }

  public resumeMusic(): void {
    if (!this.musicPaused) return;
    this.musicPaused = false;
    this.syncMusicGain();

    if (this.backgroundSuspended) return;

    const track = this.currentTrack ?? this.desiredTrack;
    if (!track) return;

    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    this.musicNextNoteTime = ctx.currentTime + 0.05;
    this.startMusicInterval();
  }

  public getCurrentTrack(): MusicTrackId | null {
    return this.currentTrack;
  }

  private tryStartPendingMusic(): void {
    if (!this.desiredTrack || this.musicPaused || this.backgroundSuspended) return;
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (this.currentTrack === this.desiredTrack) {
      this.syncMusicGain();
      if (this.musicTimerId === null) {
        this.musicNextNoteTime = this.ctx.currentTime + 0.05;
        this.startMusicInterval();
      }
      return;
    }
    this.startSequencer(this.desiredTrack, this.ctx);
  }

  private startSequencer(track: MusicTrackId, ctx: AudioContext): void {
    this.clearMusicInterval();
    this.currentTrack = track;
    this.musicPaused = false;
    this.musicStepIndex = 0;
    this.musicNextNoteTime = ctx.currentTime + 0.05;
    this.syncMusicGain();
    this.startMusicInterval();
  }

  private startMusicInterval(): void {
    if (typeof window === 'undefined') return;
    this.clearMusicInterval();
    this.musicTimerId = window.setInterval(() => {
      this.tickMusicScheduler();
    }, LOOKAHEAD_MS);
  }

  private clearMusicInterval(): void {
    if (this.musicTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  private syncMusicGain(immediate = false): void {
    if (!this.ctx || !this.musicGain) return;
    const target =
      this.backgroundSuspended ||
      this.musicMuted ||
      this.musicPaused ||
      !this.currentTrack
        ? 0
        : MUSIC_VOLUME * this.musicVolume;
    try {
      if (immediate) {
        this.musicGain.gain.setValueAtTime(target, this.ctx.currentTime);
      } else {
        this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
      }
    } catch {
      this.musicGain.gain.value = target;
    }
  }

  private syncSfxGain(immediate = false): void {
    if (!this.ctx || !this.sfxGain) return;
    const target = this.backgroundSuspended || this.sfxMuted ? 0 : this.sfxVolume;
    try {
      if (immediate) {
        this.sfxGain.gain.setValueAtTime(target, this.ctx.currentTime);
      } else {
        this.sfxGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
      }
    } catch {
      this.sfxGain.gain.value = target;
    }
  }

  private tickMusicScheduler(): void {
    if (
      this.backgroundSuspended ||
      !this.ctx ||
      !this.musicGain ||
      !this.currentTrack ||
      this.musicPaused ||
      this.ctx.state !== 'running'
    ) {
      return;
    }

    const pattern = MUSIC_PATTERNS[this.currentTrack];
    const stepDur = 60 / pattern.bpm / 4; // 16th-note duration in seconds
    const now = this.ctx.currentTime;

    // Recover cleanly if tab was backgrounded and audio clock jumped forward
    if (this.musicNextNoteTime < now - 0.25) {
      this.musicNextNoteTime = now + 0.04;
    }

    while (this.musicNextNoteTime < now + SCHEDULE_AHEAD_SEC) {
      if (!this.musicMuted) {
        this.scheduleMusicStep(
          this.ctx,
          pattern,
          this.musicStepIndex,
          this.musicNextNoteTime,
          stepDur
        );
      }
      this.musicNextNoteTime += stepDur;
      this.musicStepIndex = (this.musicStepIndex + 1) % pattern.lead.length;
    }
  }

  private scheduleMusicStep(
    ctx: AudioContext,
    pattern: MusicPattern,
    step: number,
    time: number,
    stepDur: number
  ): void {
    if (!this.musicGain) return;

    const leadMidi = pattern.lead[step];
    if (leadMidi > 0) {
      const freq = midiToFreq(leadMidi);
      this.playToneTo(
        ctx,
        this.musicGain,
        pattern.leadWave,
        freq,
        freq,
        stepDur * 0.85,
        pattern.leadVol,
        time
      );
    }

    const bassMidi = pattern.bass[step];
    if (bassMidi > 0) {
      const freq = midiToFreq(bassMidi);
      this.playToneTo(
        ctx,
        this.musicGain,
        pattern.bassWave,
        freq,
        freq,
        stepDur * 0.92,
        pattern.bassVol,
        time
      );
    }

    const drum = pattern.drums[step];
    if (drum === 1) {
      // Punchy retro kick
      this.playToneTo(
        ctx,
        this.musicGain,
        'triangle',
        125,
        38,
        0.075,
        pattern.drumVol * 1.15,
        time
      );
    } else if (drum === 2) {
      // Crisp chiptune snare
      this.playNoiseTo(
        ctx,
        this.musicGain,
        0.065,
        pattern.drumVol * 0.75,
        1500,
        'bandpass',
        time
      );
    } else if (drum === 3) {
      // Light hi-hat tick
      this.playNoiseTo(
        ctx,
        this.musicGain,
        0.028,
        pattern.drumVol * 0.35,
        4200,
        'highpass',
        time
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Arcade UI / Flow SFX
  // ---------------------------------------------------------------------------

  public playCoinStart(): void {
    const ctx = this.getThrottledContext('coin_start', 150);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'square', 987.77, 987.77, 0.08, 0.12, now);
    this.playTone(ctx, 'square', 1318.51, 1318.51, 0.24, 0.12, now + 0.08);
    this.playTone(ctx, 'triangle', 659.25, 659.25, 0.24, 0.08, now + 0.08);
  }

  public playMenuMove(): void {
    const ctx = this.getThrottledContext('menu_move', 45);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'square', 660, 740, 0.04, 0.075, now);
  }

  public playMenuConfirm(): void {
    const ctx = this.getThrottledContext('menu_confirm', 80);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'square', 784, 784, 0.055, 0.09, now);
    this.playTone(ctx, 'square', 1046.5, 1046.5, 0.11, 0.095, now + 0.06);
  }

  public playMenuBlocked(): void {
    const ctx = this.getThrottledContext('menu_blocked', 110);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'triangle', 320, 260, 0.06, 0.08, now);
    this.playTone(ctx, 'triangle', 260, 210, 0.08, 0.075, now + 0.06);
  }

  public playLockedError(): void {
    const ctx = this.getThrottledContext('locked_error', 110);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 190, 150, 0.075, 0.11, now);
    this.playTone(ctx, 'sawtooth', 145, 105, 0.11, 0.11, now + 0.08);
  }

  public playCountdownTick(urgent = false): void {
    const ctx = this.getThrottledContext('countdown_tick', 150);
    if (!ctx) return;
    const now = ctx.currentTime;

    const freq = urgent ? 620 : 440;
    this.playTone(ctx, 'square', freq, freq * 0.92, 0.08, 0.1, now);
  }

  public playScoreTick(): void {
    const ctx = this.getThrottledContext('score_tick', 40);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'square', 1120, 1280, 0.032, 0.065, now);
  }

  public playGameOver(): void {
    const ctx = this.getThrottledContext('game_over', 400);
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [
      { freq: 392.0, t: 0.0, dur: 0.18 },
      { freq: 349.23, t: 0.2, dur: 0.18 },
      { freq: 329.63, t: 0.4, dur: 0.18 },
      { freq: 261.63, t: 0.6, dur: 0.46 },
    ];
    for (const n of notes) {
      this.playTone(ctx, 'sawtooth', n.freq, n.freq * 0.96, n.dur, 0.11, now + n.t);
      this.playTone(
        ctx,
        'triangle',
        n.freq * 0.5,
        n.freq * 0.48,
        n.dur,
        0.09,
        now + n.t
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Gameplay SFX
  // ---------------------------------------------------------------------------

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
    if (!ctx || this.combat?.play('pistol')) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'square', 760, 190, 0.065, 0.11, now);
    this.playNoise(ctx, 0.045, 0.06, 1800, 'highpass', now);
  }

  public playShotgun(): void {
    const ctx = this.getThrottledContext('shotgun', 80);
    if (!ctx || this.combat?.play('shotgun')) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 240, 58, 0.12, 0.15, now);
    this.playNoise(ctx, 0.16, 0.17, 950, 'bandpass', now);
  }

  public playRocket(): void {
    const ctx = this.getThrottledContext('rocket', 90);
    if (!ctx || this.combat?.play('rocket')) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 160, 390, 0.09, 0.11, now);
    this.playTone(ctx, 'triangle', 320, 110, 0.18, 0.1, now + 0.06);
    this.playNoise(ctx, 0.22, 0.13, 700, 'bandpass', now);
  }

  public playLaser(): void {
    const ctx = this.getThrottledContext('laser', 45);
    if (!ctx || this.combat?.play('laser')) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 1520, 340, 0.11, 0.1, now);
    this.playTone(ctx, 'sine', 960, 260, 0.09, 0.07, now);
  }

  public playEnemyFire(shot: EnemyShot): void {
    // Independent cooldowns keep simultaneous fire distinct and collapse a
    // multi-projectile fan into a single report.
    if (shot === 'burst') return this.playBastion('burst');
    if (shot === 'turret') return this.playCitadel('burst');
    const ctx = this.getThrottledContext(shot, 55);
    if (!ctx || this.combat?.play(shot)) return;
    const heavy = shot === 'cannon' || shot === 'walker';
    const energy = shot === 'orb' || shot === 'orbFan' || shot === 'drone';
    const duration = heavy ? 0.18 : 0.09;
    this.playTone(ctx, 'triangle', energy ? 1200 : heavy ? 170 : 460,
      energy ? 320 : 50, duration, 0.1, ctx.currentTime);
    this.playNoise(ctx, duration, 0.09, heavy ? 680 : 2200, 'bandpass', ctx.currentTime);
  }

  public playAttack(kind: 'grenade' | 'strike' | 'stomp' | 'dive' | 'drop' | 'fireball' | 'missile'): void {
    const ctx = this.getThrottledContext(kind, 75);
    if (!ctx || this.combat?.play(kind)) return;
    const t = ctx.currentTime;
    if (kind === 'strike') {
      this.playTone(ctx, 'triangle', 340, 80, 0.13, 0.11, t);
      this.playNoise(ctx, 0.08, 0.085, 900, 'bandpass', t);
    } else if (kind === 'grenade') {
      this.playNoise(ctx, 0.12, 0.075, 3200, 'highpass', t);
    } else if (kind === 'dive' || kind === 'drop') {
      this.playTone(ctx, 'sine', 1120, 190, 0.38, 0.085, t);
    } else {
      this.playTone(ctx, 'triangle', 160, 36, 0.2, 0.14, t);
      this.playNoise(ctx, 0.23, 0.11, kind === 'stomp' ? 460 : 1300, 'bandpass', t);
    }
  }

  public playExplosion(heavy = false): void {
    const ctx = this.getThrottledContext(
      heavy ? 'explosion_heavy' : 'explosion',
      heavy ? 75 : 60
    );
    if (!ctx || this.combat?.play(heavy ? 'explosion' : 'blast')) return;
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

  public playMelee(): void {
    const ctx = this.getThrottledContext('melee', 80);
    if (!ctx || this.combat?.play('melee')) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 520, 140, 0.08, 0.09, now);
    this.playTone(ctx, 'square', 120, 60, 0.07, 0.1, now + 0.03);
  }

  public playShieldBlock(): void {
    const ctx = this.getThrottledContext('shield_block', 55);
    if (!ctx || this.combat?.play('shield')) return;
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

  public playExtraLife(): void {
    const ctx = this.getThrottledContext('extra_life', 160);
    if (!ctx) return;
    const now = ctx.currentTime;

    // Classic ascending arcade 1UP fanfare
    const notes = [659, 784, 1318, 1046, 1175, 1568];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.06;
      const dur = idx === notes.length - 1 ? 0.16 : 0.055;
      this.playTone(ctx, 'square', freq, freq, dur, 0.095, start);
    });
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
    if (!ctx || this.combat?.play('mortar')) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'triangle', 190, 80, 0.14, 0.13, now);
    this.playNoise(ctx, 0.12, 0.1, 520, 'lowpass', now);
  }

  public playBossLaserCharge(): void {
    const ctx = this.getThrottledContext('boss_laser_charge', 250);
    if (!ctx || this.combat?.play('charge')) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 180, 920, 0.72, 0.09, now);
    this.playTone(ctx, 'sine', 360, 1440, 0.72, 0.06, now);
  }

  public playBossLaserFire(boss: 'terra' | 'vulcan' | 'leviathan'): void {
    const ctx = this.getThrottledContext('boss_laser_fire', 250);
    if (!ctx || this.combat?.play(boss === 'leviathan' ? 'abyss' : 'beam',
      boss === 'terra' ? 0.92 : 1.1)) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 620, 140, 0.55, 0.13, now);
    this.playNoise(ctx, 0.55, 0.13, 1400, 'bandpass', now);
  }

  public playMachinery(kind: 'step' | 'vent' | 'gate' | 'alarm' | 'chain'): void {
    const ctx = this.getThrottledContext(kind, 160);
    if (!ctx) return;
    const t = ctx.currentTime;
    if (kind === 'step') {
      this.playTone(ctx, 'triangle', 112, 35, 0.2, 0.22, t);
      this.playNoise(ctx, 0.15, 0.1, 410, 'lowpass', t);
    } else if (kind === 'vent') {
      this.playNoise(ctx, 0.68, 0.16, 2350, 'bandpass', t);
    } else if (kind === 'alarm') {
      this.playTone(ctx, 'triangle', 380, 740, 0.34, 0.11, t);
      this.playTone(ctx, 'triangle', 740, 380, 0.28, 0.1, t+0.34);
    } else if (kind === 'gate') {
      this.playNoise(ctx, 0.87, 0.11, 650, 'bandpass', t);
      this.playTone(ctx, 'sawtooth', 43, 79, 0.68, 0.045, t);
    } else {
      for (let i = 0; i < 4; i++) this.playTone(ctx, 'triangle', 1320 - 170*i, 520, 0.08, 0.09, t+i*0.065);
    }
  }

  public playSwim(): void {
    const ctx = this.getThrottledContext('swim', 250);
    if (!ctx) return;
    this.playNoise(ctx, 0.15, 0.048, 760, 'bandpass', ctx.currentTime);
    this.playTone(ctx, 'sine', 320, 640, 0.09, 0.055, ctx.currentTime + 0.03);
  }

  public playDischarge(): void {
    const ctx = this.getThrottledContext('discharge', 190);
    if (!ctx || this.combat?.play('arc')) return;
    this.playTone(ctx, 'sawtooth', 880, 100, 0.24, 0.09, ctx.currentTime);
    this.playNoise(ctx, 0.32, 0.1, 1950, 'bandpass', ctx.currentTime);
  }

  public playCitadel(kind: 'incoming' | 'bolt' | 'wind' | 'burst'): void {
    const ctx = this.getThrottledContext('citadel-' + kind, kind === 'burst' ? 70 : 220);
    if (!ctx) return;
    if (kind === 'incoming' && this.combat?.play('drop', 0.82)) return;
    if (kind === 'bolt' && this.combat?.play('bolt')) return;
    if (kind === 'burst' && this.combat?.play('turret')) return;
    if (kind === 'wind') this.playNoise(ctx, 0.8, 0.13, 1350, 'bandpass', ctx.currentTime);
    else if (kind === 'incoming') this.playTone(ctx, 'sine', 1280, 240, 1.25, 0.09, ctx.currentTime);
    else if (kind === 'burst') {
      this.playNoise(ctx, 0.11, 0.18, 1900, 'lowpass', ctx.currentTime);
      this.playTone(ctx, 'triangle', 160, 46, 0.09, 0.19, ctx.currentTime);
    } else {
      this.playNoise(ctx, 0.08, 0.15, 2450, 'bandpass', ctx.currentTime);
      this.playNoise(ctx, 0.09, 0.11, 1420, 'bandpass', ctx.currentTime + 0.14);
    }
  }

  public playTankRam(): void {
    const ctx = this.getThrottledContext('ram', 420);
    if (!ctx || this.combat?.play('ram')) return;
    const t = ctx.currentTime;
    this.playTone(ctx, 'sawtooth', 49, 154, 0.48, 0.12, t);
    this.playTone(ctx, 'sawtooth', 78, 186, 0.32, 0.065, t + 0.14);
    this.playNoise(ctx, 0.32, 0.13, 920, 'bandpass', t + 0.18);
  }

  public playBastion(kind: keyof typeof BASTION_SFX_INTERVAL_MS): void {
    // Keep the two guns independent during a siege. Consecutive shells are
    // 260 ms apart, while the coaxial gun fires every 100 ms.
    const ctx = this.getThrottledContext('bastion-' + kind, BASTION_SFX_INTERVAL_MS[kind]);
    if (!ctx) return;
    if ((kind === 'cannon' || kind === 'burst') &&
        this.combat?.play(kind, kind === 'cannon' ? 0.84 : 1)) return;
    const t = ctx.currentTime;
    if (kind === 'tracks') {
      // Each engine pulse carries a pair of tread links. Short tails let
      // the tank fall silent on pause, destruction or a stationary reload.
      this.playTone(ctx, 'sawtooth', 58, 39, 0.24, 0.065, t);
      this.playNoise(ctx, 0.12, 0.11, 530, 'lowpass', t);
      this.playNoise(ctx, 0.06, 0.055, 1470, 'bandpass', t + 0.068);
    } else if (kind === 'cannon') {
      // Sharp report, pressure wave, then the breech sliding home.
      this.playNoise(ctx, 0.09, 0.21, 2600, 'bandpass', t);
      this.playTone(ctx, 'triangle', 126, 32, 0.44, 0.26, t + 0.008);
      this.playNoise(ctx, 0.48, 0.27, 680, 'lowpass', t + 0.012);
      this.playNoise(ctx, 0.08, 0.105, 1650, 'bandpass', t + 0.165);
      this.playTone(ctx, 'square', 370, 149, 0.065, 0.05, t + 0.176);
    } else if (kind === 'burst') {
      this.playNoise(ctx, 0.085, 0.19, 2950, 'lowpass', t);
      this.playTone(ctx, 'triangle', 228, 68, 0.11, 0.16, t);
      this.playNoise(ctx, 0.04, 0.075, 1770, 'bandpass', t + 0.058);
    } else if (kind === 'vent') {
      // Latch release followed by a short pressure hiss.
      this.playTone(ctx, 'square', 460, 180, 0.07, 0.07, t);
      this.playNoise(ctx, 0.54, 0.105, 3500, 'highpass', t + 0.04);
      this.playNoise(ctx, 0.36, 0.115, 1200, 'bandpass', t + 0.13);
    } else {
      // The explosion is handled by the scene. Layer torn steel and
      // loose armor fragments above it so the phase change cuts through.
      this.playNoise(ctx, 0.32, 0.14, 3200, 'highpass', t);
      this.playTone(ctx, 'sawtooth', 1160, 205, 0.29, 0.075, t + 0.026);
      this.playTone(ctx, 'triangle', 1780, 1130, 0.18, 0.08, t + 0.11);
      this.playNoise(ctx, 0.13, 0.13, 930, 'bandpass', t + 0.26);
      this.playTone(ctx, 'square', 560, 138, 0.105, 0.065, t + 0.27);
    }
  }

  public playSonar(): void {
    const ctx = this.getThrottledContext('sonar', 210);
    if (!ctx || this.combat?.play('sonar')) return;
    this.playTone(ctx, 'sine', 1300, 988, 0.26, 0.15, ctx.currentTime);
    this.playTone(ctx, 'sine', 1000, 988, 0.37, 0.08, ctx.currentTime + 0.13);
  }

  public playLavaSplash(): void {
    const ctx = this.getThrottledContext('lava_splash', 120);
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'sawtooth', 165, 52, 0.24, 0.14, now);
    this.playNoise(ctx, 0.28, 0.14, 900, 'bandpass', now);
  }

  public playClawSlam(): void {
    const ctx = this.getThrottledContext('claw_slam', 150);
    if (!ctx || this.combat?.play('claw')) return;
    const now = ctx.currentTime;

    this.playTone(ctx, 'square', 140, 36, 0.28, 0.17, now);
    this.playNoise(ctx, 0.26, 0.16, 420, 'lowpass', now);
  }

  public playFoundry(kind: 'hydraulic' | 'cryo' | 'slag' | 'condenser'): void {
    const ctx = this.getThrottledContext(`foundry_${kind}`, 150);
    if (!ctx) return;
    const t = ctx.currentTime;
    if (kind === 'hydraulic') {
      this.playTone(ctx, 'sawtooth', 98, 165, 0.18, 0.11, t);
      this.playNoise(ctx, 0.22, 0.1, 1200, 'bandpass', t + 0.04);
    } else if (kind === 'cryo') {
      this.playNoise(ctx, 0.56, 0.14, 3200, 'highpass', t);
      this.playTone(ctx, 'sine', 1240, 420, 0.34, 0.1, t);
      this.playTone(ctx, 'triangle', 880, 660, 0.28, 0.07, t + 0.08);
    } else if (kind === 'slag') {
      this.playNoise(ctx, 0.52, 0.15, 760, 'bandpass', t);
      this.playTone(ctx, 'sawtooth', 155, 62, 0.42, 0.12, t);
    } else {
      this.playTone(ctx, 'square', 520, 210, 0.16, 0.11, t);
      this.playTone(ctx, 'triangle', 1040, 440, 0.22, 0.09, t + 0.04);
    }
  }

  public playConvoy(kind: 'clack' | 'horn' | 'brake' | 'steam' | 'coupling'): void {
    const minInterval = kind === 'clack' ? 280 : kind === 'horn' ? 450 : 150;
    const ctx = this.getThrottledContext(`convoy_${kind}`, minInterval);
    if (!ctx) return;
    const t = ctx.currentTime;
    if (kind === 'clack') {
      this.playNoise(ctx, 0.045, 0.055, 920, 'bandpass', t);
      this.playNoise(ctx, 0.045, 0.045, 740, 'bandpass', t + 0.075);
    } else if (kind === 'horn') {
      this.playTone(ctx, 'sawtooth', 185, 180, 0.48, 0.11, t);
      this.playTone(ctx, 'triangle', 233, 228, 0.48, 0.1, t);
      this.playTone(ctx, 'square', 92.5, 90, 0.46, 0.06, t);
    } else if (kind === 'brake') {
      this.playNoise(ctx, 0.34, 0.085, 2900, 'bandpass', t);
      this.playTone(ctx, 'sawtooth', 1420, 760, 0.28, 0.055, t);
    } else if (kind === 'steam') {
      this.playNoise(ctx, 0.52, 0.14, 2600, 'highpass', t);
      this.playTone(ctx, 'sine', 640, 210, 0.28, 0.07, t);
    } else {
      this.playTone(ctx, 'square', 460, 190, 0.14, 0.1, t);
      this.playTone(ctx, 'triangle', 980, 420, 0.18, 0.085, t + 0.04);
      this.playNoise(ctx, 0.08, 0.08, 1650, 'bandpass', t);
    }
  }

  public playStageClear(): void {
    const ctx = this.getThrottledContext('stage_clear', 400);
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [
      { freq: 523.25, t: 0.0, dur: 0.1 },
      { freq: 659.25, t: 0.11, dur: 0.1 },
      { freq: 783.99, t: 0.22, dur: 0.1 },
      { freq: 1046.5, t: 0.34, dur: 0.3 },
    ];
    for (const n of notes) {
      this.playTone(ctx, 'square', n.freq, n.freq, n.dur, 0.1, now + n.t);
    }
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

  // ---------------------------------------------------------------------------
  // Internal Audio Helpers
  // ---------------------------------------------------------------------------

  private getThrottledContext(key: string, minIntervalMs: number): AudioContext | null {
    const ctx = this.getPlayableContext();
    if (!ctx) return null;

    const nowMs = performance.now();
    const last = this.lastPlayedAt.get(key) ?? -Infinity;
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

      const musicGain = ctx.createGain();
      musicGain.gain.value =
        this.backgroundSuspended || this.musicMuted
          ? 0
          : MUSIC_VOLUME * this.musicVolume;
      musicGain.connect(masterGain);

      const sfxGain = ctx.createGain();
      sfxGain.gain.value =
        this.backgroundSuspended || this.sfxMuted ? 0 : this.sfxVolume;
      sfxGain.connect(masterGain);

      this.ctx = ctx;
      this.masterOut = masterGain;
      this.musicGain = musicGain;
      this.sfxGain = sfxGain;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
      this.combat = new CombatSamples(ctx, sfxGain);
      void this.combat.load();
    } catch {
      this.ctx = null;
      this.masterOut = null;
      this.musicGain = null;
      this.sfxGain = null;
    }
    return this.ctx;
  }

  private getPlayableContext(): AudioContext | null {
    if (this.backgroundSuspended || this.sfxMuted) return null;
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
    const dest = this.sfxGain ?? this.masterOut;
    if (!dest) return;
    this.playToneTo(
      ctx,
      dest,
      type,
      startFreq,
      endFreq,
      duration,
      volume,
      startTime
    );
  }

  private playToneTo(
    ctx: AudioContext,
    destination: AudioNode,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    startTime: number
  ): void {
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
      gain.connect(destination);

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
    const dest = this.sfxGain ?? this.masterOut;
    if (!dest) return;
    this.playNoiseTo(
      ctx,
      dest,
      duration,
      volume,
      filterFreq,
      filterType,
      startTime
    );
  }

  private playNoiseTo(
    ctx: AudioContext,
    destination: AudioNode,
    duration: number,
    volume: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    startTime: number
  ): void {
    if (!this.noiseBuffer) return;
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
      gain.connect(destination);

      src.start(startTime);
      src.stop(startTime + duration + 0.01);
    } catch {
      // Never propagate audio errors to gameplay loop
    }
  }
}

export const soundManager = new SoundManager();
