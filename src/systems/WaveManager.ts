import Phaser from 'phaser';
import type { Enemy } from '../entities/Enemy';

export type WaveEnemyKind = 'SHIELD_TROOPER' | 'SPIDER_DRONE' | 'MECH_WALKER';

export interface WaveEnemySpawn {
  readonly kind: WaveEnemyKind;
  /** X offset relative to the zone's lockScrollX */
  readonly offsetX: number;
  readonly y: number;
  readonly delayMs?: number;
  readonly patrolMinOffset?: number;
  readonly patrolMaxOffset?: number;
}

export interface WaveZoneDef {
  readonly id: string;
  readonly triggerX: number;
  readonly lockScrollX: number;
  readonly waves: ReadonlyArray<ReadonlyArray<WaveEnemySpawn>>;
  readonly isBossArena?: boolean;
}

export interface WaveManagerCallbacks {
  spawnEnemy: (spawn: WaveEnemySpawn, lockScrollX: number) => Enemy;
  onZoneLocked: (zone: WaveZoneDef) => void;
  onZoneCleared: (zone: WaveZoneDef) => void;
  onBossArenaEntered: (zone: WaveZoneDef) => void;
}

export class WaveManager {
  private readonly scene: Phaser.Scene;
  private readonly zones: ReadonlyArray<WaveZoneDef>;
  private readonly callbacks: WaveManagerCallbacks;

  private nextZoneIndex = 0;
  private activeZone: WaveZoneDef | null = null;
  private currentSubWaveIndex = 0;
  private pendingSpawns = 0;
  private readonly activeEnemies = new Set<Enemy>();
  private readonly spawnTimers: Phaser.Time.TimerEvent[] = [];

  constructor(
    scene: Phaser.Scene,
    zones: ReadonlyArray<WaveZoneDef>,
    callbacks: WaveManagerCallbacks
  ) {
    this.scene = scene;
    this.zones = zones;
    this.callbacks = callbacks;
  }

  public isLocked(): boolean {
    return this.activeZone !== null;
  }

  public isInBossArena(): boolean {
    return this.activeZone?.isBossArena === true;
  }

  public getLockScrollX(): number | null {
    return this.activeZone ? this.activeZone.lockScrollX : null;
  }

  public getActiveZoneId(): string | null {
    return this.activeZone ? this.activeZone.id : null;
  }

  public notifyEnemyKilled(enemy: Enemy): void {
    this.activeEnemies.delete(enemy);
  }

  public update(playerX: number): void {
    if (!this.activeZone) {
      if (this.nextZoneIndex >= this.zones.length) {
        return;
      }
      const nextZone = this.zones[this.nextZoneIndex];
      if (playerX >= nextZone.triggerX) {
        this.activateZone(nextZone);
      }
      return;
    }

    if (this.activeZone.isBossArena) {
      return;
    }

    // Prune any enemies that became inactive or destroyed
    for (const enemy of [...this.activeEnemies]) {
      if (!enemy.active || enemy.getIsDead()) {
        this.activeEnemies.delete(enemy);
      }
    }

    if (this.pendingSpawns === 0 && this.activeEnemies.size === 0) {
      const nextWaveIdx = this.currentSubWaveIndex + 1;
      if (nextWaveIdx < this.activeZone.waves.length) {
        this.currentSubWaveIndex = nextWaveIdx;
        this.spawnSubWave(this.activeZone, nextWaveIdx);
      } else {
        const cleared = this.activeZone;
        this.activeZone = null;
        this.callbacks.onZoneCleared(cleared);
      }
    }
  }

  public destroy(): void {
    for (const timer of this.spawnTimers) {
      timer.remove(false);
    }
    this.spawnTimers.length = 0;
    this.activeEnemies.clear();
    this.pendingSpawns = 0;
  }

  private activateZone(zone: WaveZoneDef): void {
    this.nextZoneIndex += 1;
    this.activeZone = zone;
    this.currentSubWaveIndex = 0;
    this.activeEnemies.clear();
    this.pendingSpawns = 0;

    if (zone.isBossArena) {
      this.callbacks.onBossArenaEntered(zone);
      return;
    }

    this.callbacks.onZoneLocked(zone);
    if (zone.waves.length > 0) {
      this.spawnSubWave(zone, 0);
    } else {
      this.activeZone = null;
      this.callbacks.onZoneCleared(zone);
    }
  }

  private spawnSubWave(zone: WaveZoneDef, waveIndex: number): void {
    const spawns = zone.waves[waveIndex];
    for (const spawn of spawns) {
      const delay = spawn.delayMs ?? 0;
      if (delay <= 0) {
        const enemy = this.callbacks.spawnEnemy(spawn, zone.lockScrollX);
        this.activeEnemies.add(enemy);
      } else {
        this.pendingSpawns += 1;
        const timer = this.scene.time.delayedCall(delay, () => {
          this.pendingSpawns = Math.max(0, this.pendingSpawns - 1);
          if (!this.activeZone || this.activeZone.id !== zone.id) return;
          const enemy = this.callbacks.spawnEnemy(spawn, zone.lockScrollX);
          this.activeEnemies.add(enemy);
        });
        this.spawnTimers.push(timer);
      }
    }
  }
}
