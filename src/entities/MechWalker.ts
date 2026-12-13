import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import {
  DEPTHS,
  ENEMY_CONFIG,
  GAME_CONFIG,
  TEXTURE_KEYS,
} from '../config/constants';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import { Enemy, type EnemyCallbacks } from './Enemy';
import type { Player } from './Player';

export interface MechWalkerOptions {
  patrolMinX?: number;
  patrolMaxX?: number;
}

type MechState = 'stride' | 'telegraph' | 'burst';

export class MechWalker extends Enemy {
  private readonly hpBar: Phaser.GameObjects.Graphics;
  private readonly patrolMinX: number | null;
  private readonly patrolMaxX: number | null;
  private readonly usesRealSheet: boolean;

  private aiState: MechState = 'stride';
  private strideDir: 1 | -1 = -1;
  private nextStrideFlipAt = 0;
  private nextActionAt = 0;
  private burstRemaining = 0;
  private nextSmokeAt = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    callbacks: EnemyCallbacks,
    options?: MechWalkerOptions
  ) {
    const usesRealSheet = isRealAssetLoaded(ASSET_KEYS.MECH_SHEET);
    super(
      scene,
      x,
      y,
      usesRealSheet ? ASSET_KEYS.MECH_SHEET : TEXTURE_KEYS.ENEMY_MECH_WALKER,
      ENEMY_CONFIG.MECH_WALKER.HP,
      ENEMY_CONFIG.MECH_WALKER.SCORE,
      callbacks
    );

    this.usesRealSheet = usesRealSheet;
    this.patrolMinX = options?.patrolMinX ?? null;
    this.patrolMaxX = options?.patrolMaxX ?? null;

    this.setOrigin(0.5, 1);
    applyAnchoredHitbox(
      this,
      this.usesRealSheet ? 58 : 44,
      this.usesRealSheet ? 60 : 40,
      'bottom'
    );
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCollideWorldBounds(true);

    // Real sprite sheets face right by default; procedural placeholder faces left
    this.facing = -1;
    this.setFlipX(this.usesRealSheet);

    if (this.usesRealSheet) {
      safePlay(this, ANIM_KEYS.MECH_IDLE);
    }

    this.hpBar = scene.add.graphics().setDepth(DEPTHS.ENEMIES + 2);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      if (this.hpBar.scene) {
        this.hpBar.destroy();
      }
    });

    this.redrawHpBar();
  }

  protected override onActivated(time: number): void {
    this.aiState = 'stride';
    this.nextActionAt = time + 1100;
    this.nextStrideFlipAt = time + 1400;
  }

  protected override updateAI(
    time: number,
    _delta: number,
    player: Player,
    cameraScrollX: number
  ): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const cfg = ENEMY_CONFIG.MECH_WALKER;

    this.redrawHpBar();

    if (player.getIsDead()) {
      body.setVelocityX(0);
      if (this.usesRealSheet) {
        safePlay(this, ANIM_KEYS.MECH_IDLE);
      }
      return;
    }

    // Emit damage smoke puffs when below 50% HP
    if (
      this.hp <= this.maxHp * 0.5 &&
      this.callbacks.onSmoke &&
      time >= this.nextSmokeAt
    ) {
      this.nextSmokeAt = time + 190;
      this.callbacks.onSmoke(
        this.x + Phaser.Math.Between(-14, 14),
        this.y -
          (this.usesRealSheet
            ? Phaser.Math.Between(38, 62)
            : Phaser.Math.Between(24, 38))
      );
    }

    // Always face player when not mid-burst
    if (this.aiState !== 'burst') {
      this.facing = player.x >= this.x ? 1 : -1;
      // Real sprite sheets face right by default; procedural art faces left
      this.setFlipX(this.usesRealSheet ? this.facing === -1 : this.facing === 1);
    }

    const minX = this.patrolMinX ?? cameraScrollX + 180;
    const maxX = this.patrolMaxX ?? cameraScrollX + GAME_CONFIG.WIDTH - 46;

    // Ensure MechWalker walks cleanly into visible combat zone first
    if (this.x > maxX) {
      body.setVelocityX(-cfg.SPEED * 1.4);
      if (this.usesRealSheet) {
        if (!safePlay(this, ANIM_KEYS.MECH_WALK)) {
          safePlay(this, ANIM_KEYS.MECH_IDLE);
        }
      }
      return;
    }

    if (this.aiState === 'stride') {
      if (this.x <= minX) {
        this.strideDir = 1;
        this.nextStrideFlipAt = time + 1300;
      } else if (this.x >= maxX - 4) {
        this.strideDir = -1;
        this.nextStrideFlipAt = time + 1300;
      } else if (time >= this.nextStrideFlipAt) {
        this.strideDir = this.strideDir === 1 ? -1 : 1;
        this.nextStrideFlipAt = time + 1300;
      }

      body.setVelocityX(this.strideDir * cfg.SPEED);
      if (this.usesRealSheet) {
        if (!safePlay(this, ANIM_KEYS.MECH_WALK)) {
          safePlay(this, ANIM_KEYS.MECH_IDLE);
        }
      }

      if (time >= this.nextActionAt) {
        this.aiState = 'telegraph';
        this.nextActionAt = time + cfg.TELEGRAPH_MS;
        body.setVelocityX(0);
        if (this.usesRealSheet) {
          safePlay(this, ANIM_KEYS.MECH_TELEGRAPH);
        } else {
          this.setTexture(TEXTURE_KEYS.ENEMY_MECH_WALKER_TELEGRAPH);
        }
      }
      return;
    }

    if (this.aiState === 'telegraph') {
      body.setVelocityX(0);
      const blink = Math.floor(time / 65) % 2 === 0;
      if (this.usesRealSheet) {
        if (!safePlay(this, ANIM_KEYS.MECH_TELEGRAPH)) {
          if (blink) {
            this.setTint(0xff6b6b);
          } else {
            this.restoreBaseTint();
          }
        }
      } else {
        this.setTexture(
          blink
            ? TEXTURE_KEYS.ENEMY_MECH_WALKER_TELEGRAPH
            : TEXTURE_KEYS.ENEMY_MECH_WALKER
        );
      }

      if (time >= this.nextActionAt) {
        this.aiState = 'burst';
        this.burstRemaining = cfg.BURST_COUNT;
        if (this.usesRealSheet) {
          this.restoreBaseTint();
        } else {
          this.setTexture(TEXTURE_KEYS.ENEMY_MECH_WALKER);
        }
        this.fireCannonRound(time);
      }
      return;
    }

    // Burst state
    body.setVelocityX(0);
    if (time >= this.nextActionAt) {
      if (this.burstRemaining > 0) {
        this.fireCannonRound(time);
      } else {
        this.aiState = 'stride';
        this.nextActionAt = time + cfg.BURST_COOLDOWN_MS;
      }
    }
  }

  private fireCannonRound(time: number): void {
    const cfg = ENEMY_CONFIG.MECH_WALKER;
    const muzzleX = this.x + this.facing * (this.usesRealSheet ? 39 : 26);
    const barrelOffset = this.usesRealSheet
      ? this.burstRemaining % 2 === 0
        ? -38
        : -43
      : this.burstRemaining % 2 === 0
        ? -24
        : -28;
    const muzzleY = this.y + barrelOffset;
    const baseAngle = this.facing === 1 ? 0 : Math.PI;
    // Subtle vertical spread across the 3-round frontal burst
    const spreadDeg =
      this.burstRemaining === 2 ? 0 : this.burstRemaining === 3 ? -3 : 3;
    const angleRad = baseAngle + Phaser.Math.DegToRad(spreadDeg);

    this.callbacks.onFire({
      x: muzzleX,
      y: muzzleY,
      angleRad,
      speed: cfg.BULLET_SPEED,
      textureKey: TEXTURE_KEYS.ENEMY_HEAVY_BULLET,
    });

    if (this.usesRealSheet) {
      if (!safePlay(this, ANIM_KEYS.MECH_SHOOT, false)) {
        safePlay(this, ANIM_KEYS.MECH_IDLE);
      }
    }

    this.burstRemaining -= 1;
    this.nextActionAt =
      this.burstRemaining > 0
        ? time + cfg.BURST_INTERVAL_MS
        : time + cfg.BURST_COOLDOWN_MS;
  }

  private redrawHpBar(): void {
    this.hpBar.clear();
    if (this.isDead || !this.active) return;

    const barW = 44;
    const barH = 4;
    const x = Math.round(this.x - barW / 2);
    const y = Math.round(this.y - (this.usesRealSheet ? 74 : 52));
    const ratio = Phaser.Math.Clamp(this.hp / this.maxHp, 0, 1);

    this.hpBar.fillStyle(0x090b10, 0.9);
    this.hpBar.fillRect(x - 1, y - 1, barW + 2, barH + 2);

    const fillColor =
      ratio > 0.5 ? 0x22c55e : ratio > 0.25 ? 0xf59e0b : 0xef4444;
    this.hpBar.fillStyle(fillColor, 1);
    this.hpBar.fillRect(x, y, Math.ceil(barW * ratio), barH);
  }
}
