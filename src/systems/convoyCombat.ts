import { JET_DROP_MS } from './convoyMotion.ts';

export type ConvoyMode = 'gauntlet' | 'locomotive' | 'defeated';
export type ConvoyPhase = 1 | 2;
export type ConvoyEnemy = 'rifleman' | 'shield' | 'bombardier';
export type ConvoySide = 'left' | 'right' | 'above';
export type ConvoyHazardKind = 'bomb' | 'sweep';

interface ConvoyHazard {
  readonly kind: ConvoyHazardKind;
  readonly id: number;
  readonly x: number;
  readonly radius: number;
  readonly impactAt: number;
}

export type ConvoyEvent =
  | { readonly type: 'spawn'; readonly kind: ConvoyEnemy; readonly side: ConvoySide; readonly x: number }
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
}

export interface ConvoyCoreHit {
  readonly accepted: boolean;
  readonly hp: number;
  readonly phase: ConvoyPhase;
  readonly defeated: boolean;
}

const WAVES: readonly {
  readonly after: number;
  readonly progress: number;
  readonly kind: ConvoyEnemy;
  readonly side: ConvoySide;
}[] = [
  { after: 1_500, progress: 0, kind: 'rifleman', side: 'right' },
  { after: 4_900, progress: 0.08, kind: 'rifleman', side: 'left' },
  { after: 8_700, progress: 0.18, kind: 'bombardier', side: 'above' },
  { after: 12_500, progress: 0.30, kind: 'shield', side: 'right' },
  { after: 16_700, progress: 0.42, kind: 'rifleman', side: 'left' },
  { after: 20_600, progress: 0.54, kind: 'bombardier', side: 'above' },
  { after: 25_700, progress: 0.67, kind: 'shield', side: 'right' },
  { after: 29_300, progress: 0.79, kind: 'bombardier', side: 'above' },
];

const PHASES = {
  1: { warning: 930, gap: 650, recovery: 730, open: 2_800 },
  2: { warning: 810, gap: 570, recovery: 610, open: 2_450 },
} as const;

const CORE_MAX_HP = 28;
const CART_MIN_X = 42;
const CART_MAX_X = 226;
const MIN_SPAWN_GAP = 1_850;
const MAX_ACTIVE_ENEMIES = 3;
const ATTACKS_BEFORE_EXPOSURE = 2;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export class ConvoyCombat {
  private mode: ConvoyMode = 'gauntlet';
  private phase: ConvoyPhase = 1;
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
  private nextBossActionAt = Infinity;

  public isPursuitComplete(): boolean {
    return this.waveIndex === WAVES.length && this.bombardierReadyAt === Infinity && this.pending === null;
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
    const accepted = this.acceptsTime(now) && this.snapshot(now).coreOpen &&
      Number.isFinite(amount) && amount > 0;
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
      if (this.mode === 'locomotive') {
        this.bossStrikes += 1;
        const phase = PHASES[this.phase];
        this.nextBossActionAt = now + (
          this.bossStrikes === ATTACKS_BEFORE_EXPOSURE ? phase.recovery : phase.gap
        );
      } else {
        this.nextSpawnAt = Math.max(this.nextSpawnAt, now + 420);
      }
      return [{ type: 'impact', ...impact }];
    }

    const target = this.laneX(cameraX, playerX);
    if (this.mode === 'locomotive') return this.advanceLocomotive(now, target);
    return this.advanceGauntlet(now, progress, cameraX, target, activeEnemyCount);
  }

  private acceptsTime(now: number): boolean {
    return Number.isFinite(now) && now >= 0 && now >= this.lastTime;
  }

  private laneX(cameraX: number, playerX: number): number {
    return cameraX + clamp(
      Number.isFinite(playerX) ? playerX - cameraX : (CART_MIN_X + CART_MAX_X) / 2,
      CART_MIN_X,
      CART_MAX_X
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

    const wave = WAVES[this.waveIndex];
    if (
      !wave ||
      now < this.nextSpawnAt ||
      now - (this.startedAt ?? now) < wave.after ||
      progress < wave.progress ||
      activeEnemyCount >= MAX_ACTIVE_ENEMIES
    ) return [];

    this.waveIndex += 1;
    this.nextSpawnAt = now + MIN_SPAWN_GAP;
    if (wave.kind === 'bombardier') this.bombardierReadyAt = now + JET_DROP_MS;
    const x = wave.side === 'left' ? cameraX + 15
      : wave.side === 'right' ? cameraX + 254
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
    const kind = (this.bossStrikes === 0) === (this.phase === 1) ? 'bomb' : 'sweep';
    const radius = kind === 'bomb' ? (this.phase === 1 ? 20 : 24) : (this.phase === 1 ? 42 : 49);
    return this.warn(now, kind, target, radius, phase.warning);
  }
}
