import Phaser from 'phaser';
import {
  ENEMY_CONFIG,
  GAME_CONFIG,
  TEXTURE_KEYS,
} from '../config/constants';
import { Enemy, type EnemyCallbacks } from './Enemy';
import type { Player } from './Player';

type DroneState = 'patrol' | 'telegraph';

export class SpiderDrone extends Enemy {
  private readonly baseY: number;
  private readonly hoverPhase: number;

  private aiState: DroneState = 'patrol';
  private stateEndsAt = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    callbacks: EnemyCallbacks
  ) {
    super(
      scene,
      x,
      y,
      TEXTURE_KEYS.ENEMY_SPIDER_DRONE,
      ENEMY_CONFIG.SPIDER_DRONE.HP,
      ENEMY_CONFIG.SPIDER_DRONE.SCORE,
      callbacks
    );

    this.baseY = y;
    this.hoverPhase = Phaser.Math.FloatBetween(0, Math.PI * 2);

    this.setOrigin(0.5, 0.5);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setSize(20, 16, true);
  }

  protected override onActivated(time: number): void {
    this.aiState = 'patrol';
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
      return;
    }

    // Smooth sinusoidal vertical hover
    const targetY =
      this.baseY +
      Math.sin(time * cfg.HOVER_FREQ + this.hoverPhase) * cfg.HOVER_AMPLITUDE;
    body.setVelocityY((targetY - this.y) * 5);

    if (this.aiState === 'patrol') {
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
        this.stateEndsAt = time + cfg.TELEGRAPH_MS;
        body.setVelocityX(0);
        this.setTexture(TEXTURE_KEYS.ENEMY_SPIDER_DRONE_TELEGRAPH);
      }
      return;
    }

    // Telegraphing phase: hold still and blink crimson core before firing aimed orb
    body.setVelocityX(0);
    const pulse = Math.floor(time / 70) % 2 === 0;
    this.setTexture(
      pulse
        ? TEXTURE_KEYS.ENEMY_SPIDER_DRONE_TELEGRAPH
        : TEXTURE_KEYS.ENEMY_SPIDER_DRONE
    );

    if (time >= this.stateEndsAt) {
      const targetAimY = player.y - (player.getIsCrouching() ? 10 : 16);
      const angleRad = Phaser.Math.Angle.Between(
        this.x,
        this.y,
        player.x,
        targetAimY
      );

      this.callbacks.onFire({
        x: this.x,
        y: this.y + 4,
        angleRad,
        speed: cfg.ORB_SPEED,
        textureKey: TEXTURE_KEYS.ENEMY_ORB,
      });

      this.aiState = 'patrol';
      this.stateEndsAt = time + cfg.FIRE_COOLDOWN_MS;
      this.setTexture(TEXTURE_KEYS.ENEMY_SPIDER_DRONE);
    }
  }
}
