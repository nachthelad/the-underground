import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import {
  ENEMY_CONFIG,
  GAME_CONFIG,
  TEXTURE_KEYS,
} from '../config/constants';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import { Enemy, type EnemyCallbacks } from './Enemy';
import type { Player } from './Player';

type DroneState = 'patrol' | 'telegraph';

export class SpiderDrone extends Enemy {
  public override readonly dealsContactDamage = false;

  private readonly baseY: number;
  private readonly hoverPhase: number;
  private readonly usesRealSheet: boolean;

  private aiState: DroneState = 'patrol';
  private stateStartedAt = 0;
  private stateEndsAt = 0;
  private lockedAimAngle = Math.PI;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    callbacks: EnemyCallbacks
  ) {
    const usesRealSheet = isRealAssetLoaded(ASSET_KEYS.DRONE_SHEET);
    super(
      scene,
      x,
      y,
      usesRealSheet ? ASSET_KEYS.DRONE_SHEET : TEXTURE_KEYS.ENEMY_SPIDER_DRONE,
      ENEMY_CONFIG.SPIDER_DRONE.HP,
      ENEMY_CONFIG.SPIDER_DRONE.SCORE,
      callbacks
    );

    this.usesRealSheet = usesRealSheet;
    this.baseY = y;
    this.hoverPhase = Phaser.Math.FloatBetween(0, Math.PI * 2);

    this.setOrigin(0.5, 0.5);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    applyAnchoredHitbox(
      this,
      this.usesRealSheet ? 28 : 20,
      this.usesRealSheet ? 26 : 16,
      'center'
    );

    if (this.usesRealSheet) {
      safePlay(this, ANIM_KEYS.DRONE_HOVER);
    }
  }

  protected override onActivated(time: number): void {
    this.aiState = 'patrol';
    this.stateStartedAt = time;
    this.stateEndsAt = time + 1100;
  }

  protected override updateAI(
    time: number,
    _delta: number,
    player: Player,
    cameraScrollX: number
  ): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const cfg = ENEMY_CONFIG.SPIDER_DRONE;

    if (player.getIsDead()) {
      body.setVelocity(0, 0);
      this.setChargeTint(0);
      return;
    }

    // Smooth sinusoidal vertical hover
    const targetY =
      this.baseY +
      Math.sin(time * cfg.HOVER_FREQ + this.hoverPhase) * cfg.HOVER_AMPLITUDE;
    body.setVelocityY((targetY - this.y) * 5);

    if (this.aiState === 'patrol') {
      this.setChargeTint(0);
      // Gently drift horizontally to stay comfortably in camera firing range
      const desiredX = Phaser.Math.Clamp(
        player.x + 125,
        cameraScrollX + 70,
        cameraScrollX + GAME_CONFIG.WIDTH - 40
      );
      const dx = desiredX - this.x;
      if (Math.abs(dx) > 16) {
        body.setVelocityX(Math.sign(dx) * cfg.DRIFT_SPEED);
      } else {
        body.setVelocityX(0);
      }

      if (time >= this.stateEndsAt) {
        this.aiState = 'telegraph';
        this.stateStartedAt = time;
        this.stateEndsAt = time + cfg.TELEGRAPH_MS;
        // Commit aim angle BEFORE starting telegraph (no mid-telegraph homing)
        this.lockedAimAngle = Phaser.Math.Angle.Between(
          this.x,
          this.y,
          player.x,
          player.getTorsoY()
        );
        body.setVelocityX(0);
        if (this.usesRealSheet) {
          safePlay(this, ANIM_KEYS.DRONE_TELEGRAPH);
        } else {
          this.setTexture(TEXTURE_KEYS.ENEMY_SPIDER_DRONE_TELEGRAPH);
        }
      }
      return;
    }

    // Telegraphing phase: hold still and heat up via setChargeTint (never clobbers hit flash)
    body.setVelocityX(0);
    const heat = Phaser.Math.Clamp(
      (time - this.stateStartedAt) / Math.max(1, cfg.TELEGRAPH_MS),
      0,
      1
    );
    this.setChargeTint(heat);

    const pulse = Math.floor(time / 70) % 2 === 0;
    if (this.usesRealSheet) {
      safePlay(this, ANIM_KEYS.DRONE_TELEGRAPH);
    } else {
      this.setTexture(
        pulse
          ? TEXTURE_KEYS.ENEMY_SPIDER_DRONE_TELEGRAPH
          : TEXTURE_KEYS.ENEMY_SPIDER_DRONE
      );
    }

    if (time >= this.stateEndsAt) {
      this.callbacks.onFire({
        sound: 'drone',
        x: this.x,
        y: this.usesRealSheet ? this.y : this.y + 4,
        angleRad: this.lockedAimAngle,
        speed: cfg.ORB_SPEED,
        textureKey: TEXTURE_KEYS.ENEMY_ORB,
      });

      this.aiState = 'patrol';
      this.stateStartedAt = time;
      this.stateEndsAt = time + cfg.FIRE_COOLDOWN_MS;
      this.setChargeTint(0);
      if (this.usesRealSheet) {
        safePlay(this, ANIM_KEYS.DRONE_HOVER);
      } else {
        this.setTexture(TEXTURE_KEYS.ENEMY_SPIDER_DRONE);
      }
    }
  }
}
