import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import { ENEMY_CONFIG, TEXTURE_KEYS } from '../config/constants';
import type { ShieldTrooperVariant } from '../systems/WaveManager';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import {
  Enemy,
  type DamageSource,
  type HitResult,
  type EnemyCallbacks,
} from './Enemy';
import type { Player } from './Player';

export interface ShieldTrooperOptions {
  patrolMinX?: number;
  patrolMaxX?: number;
  variant?: ShieldTrooperVariant;
  firstShotDelayMs?: number;
}

export class ShieldTrooper extends Enemy {
  private readonly patrolMinX: number | null;
  private readonly patrolMaxX: number | null;
  private readonly usesRealSheet: boolean;
  private readonly firstShotDelayMs: number;
  public readonly variant: ShieldTrooperVariant;
  public override readonly dealsContactDamage = false;

  private burstRemaining = 0;
  private nextActionAt = 0;
  private shootAnimUntil = 0;
  private dent?: Phaser.GameObjects.Image;
  private recoil = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    callbacks: EnemyCallbacks,
    options?: ShieldTrooperOptions
  ) {
    const variant: ShieldTrooperVariant = options?.variant ?? 'standard';
    const isThermal = variant === 'thermal';
    const usesRealSheet = isRealAssetLoaded(ASSET_KEYS.TROOPER_SHEET);
    const textureKey = usesRealSheet
      ? ASSET_KEYS.TROOPER_SHEET
      : isThermal
        ? TEXTURE_KEYS.ENEMY_SHIELD_TROOPER_THERMAL
        : TEXTURE_KEYS.ENEMY_SHIELD_TROOPER;
    super(
      scene,
      x,
      y,
      textureKey,
      isThermal
        ? ENEMY_CONFIG.SHIELD_TROOPER.THERMAL_HP
        : ENEMY_CONFIG.SHIELD_TROOPER.HP,
      isThermal
        ? ENEMY_CONFIG.SHIELD_TROOPER.THERMAL_SCORE
        : ENEMY_CONFIG.SHIELD_TROOPER.SCORE,
      callbacks
    );

    this.usesRealSheet = usesRealSheet;
    this.firstShotDelayMs = options?.firstShotDelayMs ?? 650;
    this.variant = variant;
    this.patrolMinX = options?.patrolMinX ?? null;
    this.patrolMaxX = options?.patrolMaxX ?? null;

    if (usesRealSheet && isThermal) {
      this.baseTint = 0xffa87a;
      this.setTint(this.baseTint);
    }

    this.setOrigin(0.5, 1);
    applyAnchoredHitbox(
      this,
      this.usesRealSheet ? 24 : 20,
      this.usesRealSheet ? 44 : 28,
      'bottom'
    );
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCollideWorldBounds(true);

    // Face left by default toward advancing player
    this.facing = -1;
    this.setFlipX(true);

    if (this.usesRealSheet) {
      safePlay(this, ANIM_KEYS.TROOPER_IDLE);
    }
  }

  protected override onActivated(time: number): void {
    this.nextActionAt = time + this.firstShotDelayMs;
  }

  public override takeDamage(amount: number, source: DamageSource): HitResult {
    const result = super.takeDamage(amount, source);
    if (result === 'blocked' && this.usesRealSheet) {
      if (!this.dent) {
        this.dent = this.scene.add.image(this.x + this.facing*15, this.y-22, ASSET_KEYS.MINE_DENT)
          .setDepth(this.depth+0.1).setScale(0.68);
        this.once(Phaser.GameObjects.Events.DESTROY, () => this.dent?.destroy());
      }
      this.recoil = 105;
    }
    return result;
  }

  protected override isHitBlocked(source: DamageSource): boolean {
    // Explosions, Laser and melee strikes always bypass the riot shield
    if (
      source.kind === 'explosion' ||
      source.kind === 'laser' ||
      source.kind === 'melee'
    ) {
      return false;
    }

    const body = this.body as Phaser.Physics.Arcade.Body;

    // Shots coming from above bypass the front shield
    if ((source.vy ?? 0) > 60 || source.hitY < this.y - body.height * 0.75) {
      return false;
    }

    // Check if projectile approaches or hits from the shielded front side
    const vx = source.vx ?? 0;
    if (this.facing === -1) {
      // Facing left: shield faces left -> blocks rightward shots or impacts on left half
      return vx > 0 || (vx === 0 && source.hitX <= this.x);
    } else {
      // Facing right: shield faces right -> blocks leftward shots or impacts on right half
      return vx < 0 || (vx === 0 && source.hitX >= this.x);
    }
  }

  protected override updateAI(
    time: number,
    _delta: number,
    player: Player,
    cameraScrollX: number
  ): void {
    const body = this.body as Phaser.Physics.Arcade.Body;

    if (this.dent) {
      this.recoil = Math.max(0,this.recoil-_delta);
      const kick = Math.sin(this.recoil / 105 * Math.PI);
      this.angle = -this.facing * kick * 4;
      this.dent.setPosition(this.x+this.facing*(15-2*kick),this.y-22).setFlipX(this.flipX);
    }

    if (player.getIsDead()) {
      body.setVelocityX(0);
      if (this.usesRealSheet) {
        safePlay(this, ANIM_KEYS.TROOPER_IDLE);
      }
      return;
    }

    const dx = player.x - this.x;
    const absDx = Math.abs(dx);
    const cfg = ENEMY_CONFIG.SHIELD_TROOPER;

    // Orient toward player when not mid-burst
    if (this.burstRemaining === 0 && absDx > 10) {
      this.facing = dx >= 0 ? 1 : -1;
      this.setFlipX(this.facing === -1);
    }

    // Advance slowly when outside engage range, and ensure wave spawns step fully into view
    let vx = 0;
    if (this.waveOwned && this.x > cameraScrollX + 452) {
      vx = -cfg.SPEED * 1.35;
    } else if (this.waveOwned && this.x < cameraScrollX + 28) {
      vx = cfg.SPEED * 1.35;
    } else if (this.burstRemaining === 0 && absDx > cfg.ENGAGE_DISTANCE) {
      vx = this.facing * cfg.SPEED;
    }

    // Respect platform bounds if stationed on a catwalk
    if (this.patrolMinX !== null && this.x <= this.patrolMinX && vx < 0) {
      vx = 0;
    }
    if (this.patrolMaxX !== null && this.x >= this.patrolMaxX && vx > 0) {
      vx = 0;
    }

    body.setVelocityX(vx);

    // Burst fire logic with cooldown pause
    if (time >= this.nextActionAt && absDx <= 260) {
      if (this.burstRemaining <= 0) {
        this.burstRemaining = cfg.FIRE_BURST_COUNT;
      }

      const muzzleX = this.x + this.facing * (this.usesRealSheet ? 22 : 14);
      const muzzleY = this.y - (this.usesRealSheet ? 33 : 16);
      const angleRad = this.facing === 1 ? 0 : Math.PI;

      this.callbacks.onFire({
        sound: 'sidearm',
        x: muzzleX,
        y: muzzleY,
        angleRad,
        speed: cfg.BULLET_SPEED,
        textureKey: TEXTURE_KEYS.ENEMY_BULLET,
      });

      this.shootAnimUntil = time + 180;
      if (this.usesRealSheet) {
        safePlay(this, ANIM_KEYS.TROOPER_SHOOT, false);
      }

      this.burstRemaining -= 1;
      if (this.burstRemaining > 0) {
        this.nextActionAt = time + cfg.BURST_INTERVAL_MS;
      } else {
        this.nextActionAt = time + cfg.BURST_COOLDOWN_MS;
      }
    }

    if (this.usesRealSheet && time >= this.shootAnimUntil) {
      if (Math.abs(vx) > 1) {
        if (!safePlay(this, ANIM_KEYS.TROOPER_WALK)) {
          safePlay(this, ANIM_KEYS.TROOPER_IDLE);
        }
      } else {
        safePlay(this, ANIM_KEYS.TROOPER_IDLE);
      }
    }
  }
}
