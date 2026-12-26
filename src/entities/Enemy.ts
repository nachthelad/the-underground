import Phaser from 'phaser';
import {
  DEPTHS,
  ENEMY_CONFIG,
  GAME_CONFIG,
} from '../config/constants';
import type { Player } from './Player';
import type { EnemyShot } from '../systems/CombatSamples';

export type DamageKind = 'bullet' | 'pellet' | 'rocket' | 'laser' | 'explosion' | 'melee';

export interface DamageSource {
  kind: DamageKind;
  hitX: number;
  hitY: number;
  vx?: number;
  vy?: number;
}

export type HitResult = 'damaged' | 'killed' | 'blocked' | 'ignored';

export interface EnemyFireRequest {
  sound: EnemyShot;
  x: number;
  y: number;
  angleRad: number;
  speed: number;
  textureKey: string;
}

export interface EnemyCallbacks {
  onFire: (req: EnemyFireRequest) => void;
  onKilled: (enemy: Enemy) => void;
  onShieldBlock: (x: number, y: number) => void;
  onSmoke?: (x: number, y: number) => void;
}

export abstract class Enemy extends Phaser.Physics.Arcade.Sprite {
  public hp: number;
  public readonly maxHp: number;
  public readonly scoreValue: number;
  public readonly dealsContactDamage: boolean = true;

  protected readonly callbacks: EnemyCallbacks;
  protected isActivated = false;
  protected isDead = false;
  protected facing: 1 | -1 = -1;
  protected waveOwned = false;
  protected clampToCamera = true;
  protected baseTint: number | null = null;
  protected useDamageTint = true;
  private rappelling = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    textureKey: string,
    maxHp: number,
    scoreValue: number,
    callbacks: EnemyCallbacks
  ) {
    super(scene, x, y, textureKey);
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.scoreValue = scoreValue;
    this.callbacks = callbacks;

    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTHS.ENEMIES);
  }

  public getIsDead(): boolean {
    return this.isDead;
  }

  public getFacing(): 1 | -1 {
    return this.facing;
  }

  public isRappelling(): boolean {
    return this.rappelling;
  }

  public setRappelling(flag: boolean): void {
    this.rappelling = flag;
  }

  public forceActivate(time: number, waveOwned = true): void {
    this.waveOwned = waveOwned;
    if (!this.isActivated) {
      this.isActivated = true;
      this.onActivated(time);
    }
  }

  /**
   * Override in subclasses (e.g. ShieldTrooper) to deflect specific hits.
   */
  protected isHitBlocked(_source: DamageSource): boolean {
    return false;
  }

  public takeDamage(amount: number, source: DamageSource): HitResult {
    if (this.isDead || !this.active) {
      return 'ignored';
    }

    if (this.isHitBlocked(source)) {
      this.callbacks.onShieldBlock(source.hitX, source.hitY);
      return 'blocked';
    }

    this.hp -= amount;

    if (this.hp <= 0) {
      this.isDead = true;
      this.callbacks.onKilled(this);
      this.destroy();
      return 'killed';
    }

    if (this.useDamageTint) {
      this.setTintFill(0xffffff);
      this.scene.time.delayedCall(70, () => {
        if (this.active && !this.isDead) {
          this.restoreBaseTint();
        }
      });
    }

    return 'damaged';
  }

  /** Let a white hit flash finish before showing the current charge color. */
  protected setChargeTint(heat: number): void {
    const tint = heat > 0 ? Phaser.Display.Color.GetColor(
      255, 255 - Math.round(148 * heat), 255 - Math.round(161 * heat)
    ) : null;
    if (this.baseTint === tint) return;
    this.baseTint = tint;
    if (!this.tintFill) this.restoreBaseTint();
  }

  protected restoreBaseTint(): void {
    if (this.baseTint !== null) {
      this.setTint(this.baseTint);
    } else {
      this.clearTint();
    }
  }

  public updateEnemy(
    time: number,
    delta: number,
    player: Player,
    cameraScrollX: number
  ): void {
    if (this.isDead || !this.active) return;

    if (!this.isActivated) {
      if (
        this.x <=
        cameraScrollX + GAME_CONFIG.WIDTH + ENEMY_CONFIG.ACTIVATION_MARGIN
      ) {
        this.isActivated = true;
        this.onActivated(time);
      } else {
        return;
      }
    }

    // Clean up non-wave stragglers far behind locked camera left edge
    if (!this.waveOwned && this.x < cameraScrollX - 90) {
      this.isDead = true;
      this.destroy();
      return;
    }

    this.updateAI(time, delta, player, cameraScrollX);

    // Anti-softlock clamp: keep wave-owned non-boss enemies inside the locked viewport
    if (this.waveOwned && this.clampToCamera && this.active && !this.isDead) {
      const minX = cameraScrollX + 14;
      const maxX = cameraScrollX + GAME_CONFIG.WIDTH - 14;
      if (this.x < minX) {
        this.x = minX;
      } else if (this.x > maxX) {
        this.x = maxX;
      }
    }
  }

  protected onActivated(_time: number): void {
    // Optional hook for subclasses
  }

  protected abstract updateAI(
    time: number,
    delta: number,
    player: Player,
    cameraScrollX: number
  ): void;
}
