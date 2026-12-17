import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import {
  ALLY_CONFIG,
  DEPTHS,
  GAME_CONFIG,
  TEXTURE_KEYS,
} from '../config/constants';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import type { PickupKind } from './Pickup';

export interface AllyCallbacks {
  onRescued: (ally: AllyNpc, dropKind: PickupKind) => void;
}

export class AllyNpc extends Phaser.Physics.Arcade.Sprite {
  public readonly dropKind: PickupKind;
  public readonly scoreValue: number = ALLY_CONFIG.RESCUE_SCORE;

  private readonly callbacks: AllyCallbacks;
  private readonly usesRealSheet: boolean;
  private rescued = false;
  private runDirection: 1 | -1 = -1;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    dropKind: PickupKind,
    callbacks: AllyCallbacks
  ) {
    const usesRealSheet = isRealAssetLoaded(ASSET_KEYS.ALLY_SHEET);
    super(
      scene,
      x,
      y,
      usesRealSheet ? ASSET_KEYS.ALLY_SHEET : TEXTURE_KEYS.ALLY_CAPTIVE
    );
    this.usesRealSheet = usesRealSheet;
    this.dropKind = dropKind;
    this.callbacks = callbacks;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setOrigin(0.5, 1);
    this.setDepth(DEPTHS.ALLIES);

    applyAnchoredHitbox(
      this,
      this.usesRealSheet ? 18 : 14,
      this.usesRealSheet ? 34 : 26,
      'bottom'
    );
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCollideWorldBounds(true);

    if (this.usesRealSheet) {
      safePlay(this, ANIM_KEYS.ALLY_CAPTIVE);
    }
  }

  public isRescued(): boolean {
    return this.rescued;
  }

  public rescue(rescuerX?: number, exit: 'run' | 'hoist' = 'run'): boolean {
    if (this.rescued || !this.active) return false;
    this.rescued = true;

    if (exit === 'hoist') {
      // Use the raised-arm pose and let the scene lift the ally by the rope.
      this.disableBody(false, false);
      this.anims.stop();
      this.setFlipX(false);
      if (this.usesRealSheet) this.setFrame(2);
      this.callbacks.onRescued(this, this.dropKind);
      return true;
    }

    if (this.usesRealSheet) {
      if (!safePlay(this, ANIM_KEYS.ALLY_RUN)) {
        safePlay(this, ANIM_KEYS.ALLY_CAPTIVE);
      }
    } else {
      this.setTexture(TEXTURE_KEYS.ALLY_RUNNING);
    }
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
