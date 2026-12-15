import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import { ENEMY_CONFIG, TEXTURE_KEYS } from '../config/constants';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import { Enemy, type EnemyCallbacks } from './Enemy';
import type { Player } from './Player';

export interface RiflemanOptions {
  patrolMinX?: number;
  patrolMaxX?: number;
}

/**
 * Unshielded grunt: fragile (dies to a couple of pistol shots or one punch)
 * and fires a single pistol round after a short telegraph.
 */
export class Rifleman extends Enemy {
  private readonly patrolMinX: number | null;
  private readonly patrolMaxX: number | null;
  private readonly usesRealSheet: boolean;

  private nextShotAt = 0;
  private telegraphUntil = 0;
  private shootAnimUntil = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    callbacks: EnemyCallbacks,
    options?: RiflemanOptions
  ) {
    const usesRealSheet = isRealAssetLoaded(ASSET_KEYS.RIFLEMAN_SHEET);
    super(
      scene,
      x,
      y,
      usesRealSheet ? ASSET_KEYS.RIFLEMAN_SHEET : TEXTURE_KEYS.ENEMY_RIFLEMAN,
      ENEMY_CONFIG.RIFLEMAN.HP,
      ENEMY_CONFIG.RIFLEMAN.SCORE,
      callbacks
    );

    this.usesRealSheet = usesRealSheet;
    this.patrolMinX = options?.patrolMinX ?? null;
    this.patrolMaxX = options?.patrolMaxX ?? null;

    this.setOrigin(0.5, 1);
    applyAnchoredHitbox(this, usesRealSheet ? 20 : 18, usesRealSheet ? 44 : 28, 'bottom');
    (this.body as Phaser.Physics.Arcade.Body).setCollideWorldBounds(true);

    this.facing = -1;
    this.setFlipX(true);
    if (usesRealSheet) safePlay(this, ANIM_KEYS.RIFLEMAN_IDLE);
  }

  protected override onActivated(time: number): void {
    this.nextShotAt = time + 900;
  }

  protected override updateAI(
    time: number,
    _delta: number,
    player: Player,
    cameraScrollX: number
  ): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const cfg = ENEMY_CONFIG.RIFLEMAN;

    if (player.getIsDead()) {
      body.setVelocityX(0);
      if (this.usesRealSheet) safePlay(this, ANIM_KEYS.RIFLEMAN_IDLE);
      return;
    }

    const dx = player.x - this.x;
    const absDx = Math.abs(dx);
    const aiming = time < this.telegraphUntil;

    if (!aiming && absDx > 10) {
      this.facing = dx >= 0 ? 1 : -1;
      this.setFlipX(this.facing === -1);
    }

    let vx = 0;
    if (this.waveOwned && this.x > cameraScrollX + 452) {
      vx = -cfg.SPEED * 1.35;
    } else if (this.waveOwned && this.x < cameraScrollX + 28) {
      vx = cfg.SPEED * 1.35;
    } else if (!aiming && absDx > cfg.ENGAGE_DISTANCE) {
      vx = this.facing * cfg.SPEED;
    }
    if (this.patrolMinX !== null && this.x <= this.patrolMinX && vx < 0) vx = 0;
    if (this.patrolMaxX !== null && this.x >= this.patrolMaxX && vx > 0) vx = 0;
    body.setVelocityX(vx);

    // Single-shot: telegraph (flash) -> one bullet -> long cooldown
    if (
      this.telegraphUntil === 0 &&
      time >= this.nextShotAt &&
      absDx <= cfg.FIRE_RANGE
    ) {
      this.telegraphUntil = time + cfg.TELEGRAPH_MS;
      this.setTintFill(0xffe08a);
      body.setVelocityX(0);
    }


    if (this.telegraphUntil > 0 && time >= this.telegraphUntil) {
      this.telegraphUntil = 0;
      this.restoreBaseTint();
      this.callbacks.onFire({
        x: this.x + this.facing * (this.usesRealSheet ? 20 : 12),
        y: this.y - (this.usesRealSheet ? 27 : 14),
        angleRad: this.facing === 1 ? 0 : Math.PI,
        speed: cfg.BULLET_SPEED,
        textureKey: TEXTURE_KEYS.ENEMY_BULLET,
      });
      this.shootAnimUntil = time + 180;
      this.nextShotAt = time + cfg.FIRE_COOLDOWN_MS;
      if (this.usesRealSheet) safePlay(this, ANIM_KEYS.RIFLEMAN_SHOOT, false);
    }

    if (this.usesRealSheet && time >= this.shootAnimUntil) {
      if (Math.abs(vx) > 1) {
        safePlay(this, ANIM_KEYS.RIFLEMAN_WALK);
      } else {
        safePlay(this, ANIM_KEYS.RIFLEMAN_IDLE);
      }
    }
  }
}
