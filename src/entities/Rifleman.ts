import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import { DEPTHS, ENEMY_CONFIG, TEXTURE_KEYS } from '../config/constants';
import { RIFLEMAN_MELEE, isInRiflemanMeleeArc } from '../systems/riflemanMelee';
import { soundManager } from '../systems/SoundManager';
import { applyAnchoredHitbox, hasTextureFrame, safePlay } from '../utils/spriteHelpers';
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
  private readonly aimCue: Phaser.GameObjects.Graphics;
  public override readonly dealsContactDamage = false;
  protected override useDamageTint = false;

  private nextShotAt = 0;
  private telegraphUntil = 0;
  private shootAnimUntil = 0;
  private nextMeleeAt = 0;
  private meleeWindup: { strikeAt: number; facing: 1 | -1 } | null = null;
  private meleeSwingUntil = 0;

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
    this.aimCue = scene.add.graphics().setDepth(DEPTHS.FX).setVisible(false);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      if (this.aimCue.scene) this.aimCue.destroy();
    });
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

  private muzzlePosition(): { x: number; y: number } {
    return {
      x: this.x + this.facing * (this.usesRealSheet ? 20 : 12),
      y: this.y - (this.usesRealSheet ? 27 : 14),
    };
  }

  private drawAimCue(): void {
    const { x, y } = this.muzzlePosition();
    const tipX = Math.round(x + this.facing * 3);
    const tipY = Math.round(y);

    this.aimCue.clear();
    this.aimCue.setVisible(true);
    this.aimCue.fillStyle(0x382012);
    this.aimCue.fillRect(tipX - 3, tipY - 2, 7, 5);
    this.aimCue.fillStyle(0xffb35c);
    this.aimCue.fillRect(tipX - 2, tipY, 5, 1);
    this.aimCue.fillRect(tipX, tipY - 1, 1, 3);
    this.aimCue.fillStyle(0xffedb0);
    this.aimCue.fillRect(tipX, tipY, 1, 1);
  }

  private drawMeleeCue(swinging: boolean): void {
    const x = Math.round(this.x);
    const y = Math.round(this.y - (this.usesRealSheet ? 31 : 18));
    const draw = (from: number, vertical: number, width: number, height: number): void => {
      const left = this.facing === 1 ? x + from : x - from - width;
      this.aimCue.fillRect(left, y + vertical, width, height);
    };

    this.aimCue.clear();
    this.aimCue.setVisible(true);
    this.aimCue.fillStyle(0x40191a);
    if (swinging) {
      draw(11, -9, 14, 3);
      draw(24, -7, 7, 11);
      draw(10, 4, 17, 3);
      this.aimCue.fillStyle(0xff876c);
      draw(12, -8, 13, 1);
      draw(25, -6, 5, 9);
      draw(12, 5, 14, 1);
    } else {
      draw(12, -9, 11, 9);
      this.aimCue.fillStyle(0xff876c);
      draw(14, -8, 4, 2);
      draw(17, -6, 4, 3);
      draw(14, -3, 4, 2);
    }
  }

  private updateMelee(time: number, dx: number, dy: number, player: Player): boolean {
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (this.meleeWindup) {
      const { strikeAt, facing } = this.meleeWindup;
      body.setVelocityX(0);
      if (time < strikeAt) {
        this.drawMeleeCue(false);
        return true;
      }

      this.meleeWindup = null;
      this.meleeSwingUntil = time + RIFLEMAN_MELEE.SWING_MS;
      this.nextMeleeAt = time + RIFLEMAN_MELEE.COOLDOWN_MS;
      soundManager.playAttack('strike');
      if (isInRiflemanMeleeArc(dx, dy, facing)) {
        player.takeHit(time, this.x);
      }
      this.drawMeleeCue(true);
      return true;
    }

    if (time < this.meleeSwingUntil) {
      body.setVelocityX(0);
      this.drawMeleeCue(true);
      return true;
    }

    const facing = dx === 0 ? this.facing : dx > 0 ? 1 : -1;
    if (
      this.telegraphUntil > 0 ||
      time < this.shootAnimUntil ||
      time < this.nextMeleeAt ||
      !isInRiflemanMeleeArc(dx, dy, facing, RIFLEMAN_MELEE.TRIGGER_RANGE)
    ) {
      return false;
    }

    this.facing = facing;
    this.setFlipX(facing === -1);
    this.meleeWindup = { strikeAt: time + RIFLEMAN_MELEE.WINDUP_MS, facing };
    body.setVelocityX(0);
    if (this.usesRealSheet && hasTextureFrame(this.scene, this.texture.key, 7)) {
      this.anims.stop();
      this.setFrame(7);
    }
    this.drawMeleeCue(false);
    return true;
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
      this.meleeWindup = null;
      this.meleeSwingUntil = 0;
      this.aimCue.setVisible(false);
      body.setVelocityX(0);
      if (this.usesRealSheet) safePlay(this, ANIM_KEYS.RIFLEMAN_IDLE);
      return;
    }

    const dx = player.x - this.x;
    if (this.updateMelee(time, dx, player.y - this.y, player)) return;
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

    if (
      this.telegraphUntil === 0 &&
      time >= this.nextShotAt &&
      absDx <= cfg.FIRE_RANGE
    ) {
      this.telegraphUntil = time + cfg.TELEGRAPH_MS;
      body.setVelocityX(0);
    }

    if (this.telegraphUntil > 0 && time >= this.telegraphUntil) {
      this.telegraphUntil = 0;
      this.callbacks.onFire({
        ...this.muzzlePosition(),
        sound: 'rifle',
        angleRad: this.facing === 1 ? 0 : Math.PI,
        speed: cfg.BULLET_SPEED,
        textureKey: TEXTURE_KEYS.ENEMY_BULLET,
      });
      this.shootAnimUntil = time + 180;
      this.nextShotAt = time + cfg.FIRE_COOLDOWN_MS;
      if (this.usesRealSheet) safePlay(this, ANIM_KEYS.RIFLEMAN_SHOOT, false);
    }

    if (this.telegraphUntil > time) {
      this.drawAimCue();
    } else {
      this.aimCue.setVisible(false);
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
