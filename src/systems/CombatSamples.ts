// One mono PCM sprite. Offsets refer to the original buffer, before playbackRate.
// See docs/combat-audio.md for the ElevenLabs takes behind each mix.
export const COMBAT_CLIPS = {
  pistol: { startMs: 0, lengthMs: 155, gain: 0.28 },
  shotgun: { startMs: 167, lengthMs: 410, gain: 0.36 },
  rocket: { startMs: 589, lengthMs: 485, gain: 0.32 },
  laser: { startMs: 1086, lengthMs: 130, gain: 0.2 },
  melee: { startMs: 1228, lengthMs: 225, gain: 0.26 },
  grenade: { startMs: 1465, lengthMs: 230, gain: 0.16 },
  sonar: { startMs: 1707, lengthMs: 805, gain: 0.26 },
  rifle: { startMs: 2524, lengthMs: 210, gain: 0.18 },
  sidearm: { startMs: 2746, lengthMs: 168, gain: 0.17 },
  sniper: { startMs: 2926, lengthMs: 495, gain: 0.25 },
  turret: { startMs: 3433, lengthMs: 160, gain: 0.18 },
  drone: { startMs: 3605, lengthMs: 213, gain: 0.16 },
  walker: { startMs: 3830, lengthMs: 202, gain: 0.22 },
  stomp: { startMs: 4044, lengthMs: 440, gain: 0.3 },
  shield: { startMs: 4496, lengthMs: 170, gain: 0.14 },
  orb: { startMs: 4678, lengthMs: 234, gain: 0.18 },
  dive: { startMs: 4924, lengthMs: 410, gain: 0.2 },
  arc: { startMs: 5346, lengthMs: 367, gain: 0.19 },
  cannon: { startMs: 5725, lengthMs: 458, gain: 0.32 },
  mortar: { startMs: 6195, lengthMs: 405, gain: 0.235 },
  ram: { startMs: 6612, lengthMs: 615, gain: 0.26 },
  charge: { startMs: 7239, lengthMs: 717, gain: 0.135 },
  beam: { startMs: 7968, lengthMs: 629, gain: 0.25 },
  claw: { startMs: 8609, lengthMs: 482, gain: 0.285 },
  missile: { startMs: 9103, lengthMs: 334, gain: 0.205 },
  fireball: { startMs: 9449, lengthMs: 392, gain: 0.226 },
  drop: { startMs: 9853, lengthMs: 590, gain: 0.17 },
  abyss: { startMs: 10455, lengthMs: 558, gain: 0.27 },
  burst: { startMs: 11025, lengthMs: 118, gain: 0.2 },
  blast: { startMs: 11155, lengthMs: 281, gain: 0.206 },
  explosion: { startMs: 11448, lengthMs: 610, gain: 0.28 },
  strike: { startMs: 12070, lengthMs: 156, gain: 0.198 },
  bolt: { startMs: 12238, lengthMs: 311, gain: 0.152 },
  orbFan: { startMs: 12561, lengthMs: 388, gain: 0.226 },
} as const;

export type CombatClip = keyof typeof COMBAT_CLIPS;

export type EnemyShot =
  | 'rifle' | 'sidearm' | 'sniper' | 'turret' | 'drone' | 'walker'
  | 'orb' | 'orbFan' | 'cannon' | 'burst';

/** Shares the game's context, SFX gain and master compressor. Never queue late shots. */
export class CombatSamples {
  private buffer?: AudioBuffer;
  private readonly active = new Set<AudioBufferSourceNode>();
  private readonly ctx: AudioContext;
  private readonly output: AudioNode;

  constructor(ctx: AudioContext, output: AudioNode) {
    this.ctx = ctx;
    this.output = output;
  }

  async load(): Promise<void> {
    if (!this.ctx.decodeAudioData) return;
    try {
      const response = await fetch(new URL('../audio/combat.wav', import.meta.url));
      if (!response.ok) return;
      this.buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
    } catch {
      // Keep the procedural voices available offline or after a decode failure.
    }
  }

  play(id: CombatClip, rate = 1): boolean {
    const clip = COMBAT_CLIPS[id];
    if (!this.buffer || this.buffer.duration * 1000 < clip.startMs + clip.lengthMs) return false;
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer;
    source.playbackRate.value = rate;
    const level = this.ctx.createGain();
    level.gain.value = clip.gain;
    source.connect(level);
    level.connect(this.output);
    source.onended = () => {
      this.active.delete(source);
      source.disconnect();
      level.disconnect();
    };
    source.start(this.ctx.currentTime, clip.startMs / 1000, clip.lengthMs / 1000);
    this.active.add(source);
    return true;
  }

  stopAll(): void {
    for (const source of this.active) source.stop();
    this.active.clear();
  }
}
