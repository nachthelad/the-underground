import { JET_DROP_MS } from './convoyMotion.ts';

export type ConvoyMode = 'gauntlet' | 'locomotive' | 'defeated';
export type ConvoyPhase = 1 | 2;
export type ConvoyEnemy = 'rifleman' | 'shield' | 'bombardier';
export type ConvoySide = 'left' | 'right' | 'above';
export type ConvoyHazardKind = 'bomb' | 'incendiary';

export const INCENDIARY_BURN_MS = 2_400;

interface ConvoyHazard {
  readonly kind: ConvoyHazardKind;
  readonly id: number;
  readonly x: number;
  readonly radius: number;
  readonly impactAt: number;
}

export type ConvoyEvent =
  | { readonly type: 'spawn'; readonly kind: ConvoyEnemy; readonly side: ConvoySide | 'support'; readonly x: number }
  | ({ readonly type: 'telegraph' } & ConvoyHazard)
  | ({ readonly type: 'impact' } & ConvoyHazard)
  | { readonly type: 'coreOpen' }
  | { readonly type: 'coreClosed' };

export interface ConvoySnapshot {
  readonly mode: ConvoyMode;
  readonly coreHp: number;
  readonly coreMaxHp: number;
  readonly coreOpen: boolean;
  readonly coreX: number;
  readonly phase: ConvoyPhase;
  readonly sector: 1 | 2;
}

export interface ConvoyCoreHit {
  readonly accepted: boolean;
  readonly hp: number;
  readonly phase: ConvoyPhase;
  readonly defeated: boolean;
}

interface WaveEntry {
  readonly after: number;
  readonly progress: number;
  readonly kind: ConvoyEnemy;
  readonly side: ConvoySide;
}

// Sector 1: Cavern Viaduct
const SECTOR_1_WAVES: readonly WaveEntry[] = [
  { after: 1_200, progress: 0, kind: 'rifleman', side: 'right' },
  { after: 3_400, progress: 0.06, kind: 'rifleman', side: 'left' },
  { after: 5_800, progress: 0.14, kind: 'bombardier', side: 'above' },
  { after: 8_400, progress: 0.22, kind: 'shield', side: 'right' },
  { after: 10_600, progress: 0.28, kind: 'rifleman', side: 'left' },
  { after: 12_100, progress: 0.33, kind: 'rifleman', side: 'right' },
  { after: 13_600, progress: 0.38, kind: 'rifleman', side: 'left' },
  { after: 15_800, progress: 0.45, kind: 'bombardier', side: 'above' },
  { after: 18_800, progress: 0.54, kind: 'shield', side: 'left' },
  { after: 20_300, progress: 0.59, kind: 'rifleman', side: 'right' },
  { after: 21_800, progress: 0.64, kind: 'rifleman', side: 'left' },
  { after: 23_300, progress: 0.69, kind: 'rifleman', side: 'right' },
  { after: 24_800, progress: 0.74, kind: 'rifleman', side: 'left' },
  { after: 26_400, progress: 0.79, kind: 'shield', side: 'right' },
  { after: 27_900, progress: 0.84, kind: 'rifleman', side: 'left' },
  { after: 29_400, progress: 0.89, kind: 'rifleman', side: 'right' },
];

// Sector 2: Deep Foundry Tunnels
const SECTOR_2_WAVES: readonly WaveEntry[] = [
  { after: 1_000, progress: 0, kind: 'shield', side: 'right' },
  { after: 2_800, progress: 0.06, kind: 'rifleman', side: 'left' },
  { after: 4_300, progress: 0.11, kind: 'rifleman', side: 'right' },
  { after: 6_000, progress: 0.16, kind: 'bombardier', side: 'above' },
  { after: 9_000, progress: 0.25, kind: 'shield', side: 'left' },
  { after: 10_500, progress: 0.30, kind: 'rifleman', side: 'right' },
  { after: 12_000, progress: 0.35, kind: 'rifleman', side: 'left' },
  { after: 13_600, progress: 0.40, kind: 'shield', side: 'left' },
  { after: 15_100, progress: 0.45, kind: 'rifleman', side: 'right' },
  { after: 16_800, progress: 0.50, kind: 'bombardier', side: 'above' },
  { after: 19_800, progress: 0.59, kind: 'rifleman', side: 'left' },
  { after: 21_300, progress: 0.64, kind: 'shield', side: 'right' },
  { after: 22_800, progress: 0.69, kind: 'rifleman', side: 'left' },
  { after: 24_300, progress: 0.74, kind: 'rifleman', side: 'right' },
  { after: 25_800, progress: 0.79, kind: 'rifleman', side: 'left' },
  { after: 27_400, progress: 0.84, kind: 'rifleman', side: 'right' },
  { after: 29_000, progress: 0.89, kind: 'bombardier', side: 'above' },
];

const PHASES = {
  1: { warning: 920, gap: 620, open: 3_200 },
  2: { warning: 780, gap: 540, open: 2_800 },
} as const;

export const CORE_MAX_HP = 105;
const CART_MIN_X = 42;
const CART_MAX_X = 226;
const MIN_SPAWN_GAP = 1_450;
const MAX_ACTIVE_ENEMIES = 4;
const ATTACKS_BEFORE_EXPOSURE = 2;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class ConvoyCombat {
  private mode: ConvoyMode = 'gauntlet';
  private phase: ConvoyPhase = 1;
  private sector: 1 | 2 = 1;
  private coreHp = CORE_MAX_HP;
  private coreX = 380;
  private openAt = Infinity;
  private openUntil = -Infinity;
  private lastTime = -Infinity;
  private startedAt: number | null = null;
  private waveIndex = 0;
  private nextSpawnAt = 0;
  private bombardierReadyAt = Infinity;
  private nextHazardId = 1;
  private pending: ConvoyHazard | null = null;
  private bossStrikes = 0;
  private incendiaryCount = 0;
  private nextBossActionAt = Infinity;

  private currentWaves(): readonly WaveEntry[] {
    return this.sector === 1 ? SECTOR_1_WAVES : SECTOR_2_WAVES;
  }

  public isSectorComplete(): boolean {
    return (
      this.waveIndex === this.currentWaves().length &&
      this.bombardierReadyAt === Infinity &&
      this.pending === null
    );
  }

  public isPursuitComplete(): boolean {
    return this.sector === 2 && this.isSectorComplete();
  }

  public startSector2(now: number): void {
    if (this.mode !== 'gauntlet' || this.sector === 2 || !this.acceptsTime(now)) return;
    this.sector = 2;
    this.startedAt = now;
    this.lastTime = now;
    this.waveIndex = 0;
    this.nextSpawnAt = now;
    this.bombardierReadyAt = Infinity;
    this.pending = null;
  }

  public cancelBombardierDrop(): void {
    this.bombardierReadyAt = Infinity;
  }

  public snapshot(now: number): ConvoySnapshot {
    return {
      mode: this.mode,
      coreHp: this.coreHp,
      coreMaxHp: CORE_MAX_HP,
      coreOpen: this.mode === 'locomotive' && now >= this.openAt && now < this.openUntil,
      coreX: this.coreX,
      phase: this.phase,
      sector: this.sector,
    };
  }

  public startLocomotive(now: number, worldX: number): void {
    if (this.mode !== 'gauntlet' || !this.acceptsTime(now)) return;

    this.mode = 'locomotive';
    this.coreX = Number.isFinite(worldX) ? worldX : this.coreX;
    this.lastTime = now;
    this.pending = null;
    this.nextBossActionAt = now + 1_050;
  }

  public hitCore(now: number, amount: number): ConvoyCoreHit {
    const accepted =
      this.acceptsTime(now) &&
      this.snapshot(now).coreOpen &&
      Number.isFinite(amount) &&
      amount > 0;
    if (accepted) {
      this.lastTime = now;
      this.coreHp = Math.max(0, this.coreHp - amount);
      if (this.coreHp <= CORE_MAX_HP / 2) this.phase = 2;
      if (this.coreHp === 0) {
        this.mode = 'defeated';
        this.pending = null;
      }
    }

    return {
      accepted,
      hp: this.coreHp,
      phase: this.phase,
      defeated: this.mode === 'defeated',
    };
  }

  public advance(
    now: number,
    progress: number,
    cameraX: number,
    playerX: number,
    activeEnemyCount = 0
  ): ConvoyEvent[] {
    if (!this.acceptsTime(now) || this.mode === 'defeated') return [];
    this.lastTime = now;
    this.startedAt ??= now;
    if (this.pending) {
      if (now < this.pending.impactAt) return [];

      const impact = this.pending;
      this.pending = null;
      const events: ConvoyEvent[] = [{ type: 'impact', ...impact }];
      if (this.mode === 'locomotive') {
        this.bossStrikes += 1;
        const phase = PHASES[this.phase];
        const recovery = impact.kind === 'incendiary' ? INCENDIARY_BURN_MS + 250 : phase.gap;
        this.nextBossActionAt = now + recovery;
        if (impact.kind === 'incendiary' && ++this.incendiaryCount % 2 === 0) {
          events.push({
            type: 'spawn', kind: this.phase === 1 ? 'rifleman' : 'shield',
            side: 'support', x: cameraX - 54,
          });
        }
      } else {
        this.nextSpawnAt = Math.max(this.nextSpawnAt, now + 420);
      }
      return events;
    }

    const target = this.laneX(cameraX, playerX);
    if (this.mode === 'locomotive') return this.advanceLocomotive(now, target);
    return this.advanceGauntlet(now, progress, cameraX, target, activeEnemyCount);
  }

  private acceptsTime(now: number): boolean {
    return Number.isFinite(now) && now >= 0 && now >= this.lastTime;
  }

  private laneX(cameraX: number, playerX: number): number {
    return (
      cameraX +
      clamp(
        Number.isFinite(playerX) ? playerX - cameraX : (CART_MIN_X + CART_MAX_X) / 2,
        CART_MIN_X,
        CART_MAX_X
      )
    );
  }

  private warn(
    now: number,
    kind: ConvoyHazardKind,
    x: number,
    radius: number,
    warningMs: number
  ): ConvoyEvent[] {
    this.pending = { kind, id: this.nextHazardId++, x, radius, impactAt: now + warningMs };
    return [{ type: 'telegraph', ...this.pending }];
  }

  private advanceGauntlet(
    now: number,
    progress: number,
    cameraX: number,
    target: number,
    activeEnemyCount: number
  ): ConvoyEvent[] {
    if (now >= this.bombardierReadyAt) {
      this.bombardierReadyAt = Infinity;
      return this.warn(now, 'bomb', target, 21, 970);
    }

    const wave = this.currentWaves()[this.waveIndex];
    if (
      !wave ||
      now < this.nextSpawnAt ||
      now - (this.startedAt ?? now) < wave.after ||
      progress < wave.progress ||
      activeEnemyCount >= MAX_ACTIVE_ENEMIES
    )
      return [];

    this.waveIndex += 1;
    this.nextSpawnAt = now + MIN_SPAWN_GAP;
    if (wave.kind === 'bombardier') this.bombardierReadyAt = now + JET_DROP_MS;
    const x =
      wave.side === 'left'
        ? cameraX + 15
        : wave.side === 'right'
          ? cameraX + 254
          : Math.min(cameraX + 260, target + 35);

    return [{ type: 'spawn', kind: wave.kind, side: wave.side, x }];
  }

  private advanceLocomotive(now: number, target: number): ConvoyEvent[] {
    const phase = PHASES[this.phase];
    if (Number.isFinite(this.openUntil)) {
      if (now < this.openUntil) return [];
      this.openAt = Infinity;
      this.openUntil = -Infinity;
      this.bossStrikes = 0;
      this.nextBossActionAt = now + phase.gap;
      return [{ type: 'coreClosed' }];
    }
    if (now < this.nextBossActionAt) return [];
    if (this.bossStrikes >= ATTACKS_BEFORE_EXPOSURE) {
      this.openAt = now;
      this.openUntil = now + phase.open;
      return [{ type: 'coreOpen' }];
    }
    if (this.bossStrikes === 0) {
      return this.warn(now, 'bomb', target, this.phase === 1 ? 20 : 24, phase.warning);
    }
    return this.warn(now, 'incendiary', target, 0, 1_200);
  }
}
