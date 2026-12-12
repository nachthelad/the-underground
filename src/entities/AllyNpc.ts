import Phaser from 'phaser';
import {
  ALLY_CONFIG,
  DEPTHS,
  GAME_CONFIG,
  TEXTURE_KEYS,
} from '../config/constants';
import type { PickupKind } from './Pickup';

export interface AllyCallbacks {
  onRescued: (ally: AllyNpc, dropKind: PickupKind) => void;
}

export class AllyNpc extends Phaser.Physics.Arcade.Sprite {
  public readonly dropKind: PickupKind;
  public readonly scoreValue: number = ALLY_CONFIG.RESCUE_SCORE;

  private readonly callbacks: AllyCallbacks;
  private rescued = false;
  private runDirection: 1 | -1 = -1;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    dropKind: PickupKind,
    callbacks: AllyCallbacks
  ) {
    super(scene, x, y, TEXTURE_KEYS.ALLY_CAPTIVE);
    this.dropKind = dropKind;
    this.callbacks = callbacks;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setOrigin(0.5, 1);
    this.setDepth(DEPTHS.ALLIES);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(14, 26, false);
    body.setOffset(4, 4);
    body.setCollideWorldBounds(true);
  }

  public isRescued(): boolean {
    return this.rescued;
  }

  public rescue(rescuerX?: number): boolean {
    if (this.rescued || !this.active) return false;
    this.rescued = true;

    this.setTexture(TEXTURE_KEYS.ALLY_RUNNING);
    // Run toward left edge (classic Metal Slug POW escape)
    this.runDirection = rescuerX !== undefined && rescuerX < this.x - 40 ? 1 : -1;
    this.setFlipX(this.runDirection === -1);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCollideWorldBounds(false);
    body.setVelocity(this.runDirection * ALLY_CONFIG.RUN_SPEED, -65);

    this.callbacks.onRescued(this, this.dropKind);
    return true;
  }

  public updateAlly(cameraScrollX: number): void {
    if (!this.active || !this.rescued) return;

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocityX(this.runDirection * ALLY_CONFIG.RUN_SPEED);

    const outLeft = this.x < cameraScrollX - 40;
    const outRight = this.x > cameraScrollX + GAME_CONFIG.WIDTH + 40;
    if (outLeft || outRight) {
      this.destroy();
    }
  }
}
