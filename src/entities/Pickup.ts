import Phaser from 'phaser';
import { DEPTHS, TEXTURE_KEYS } from '../config/constants';
import type { WeaponId } from '../config/weapons';

export type PickupKind = Exclude<WeaponId, 'PISTOL'> | 'BOMB';

const PICKUP_TEXTURES: Record<PickupKind, string> = {
  SHOTGUN: TEXTURE_KEYS.PICKUP_SHOTGUN,
  ROCKET: TEXTURE_KEYS.PICKUP_ROCKET,
  LASER: TEXTURE_KEYS.PICKUP_LASER,
  BOMB: TEXTURE_KEYS.PICKUP_BOMB,
};

const PICKUP_LABELS: Record<PickupKind, string> = {
  SHOTGUN: 'SHOTGUN!',
  ROCKET: 'ROCKET!',
  LASER: 'LASER!',
  BOMB: '+5 BOMBS',
};

export class Pickup extends Phaser.Physics.Arcade.Sprite {
  public readonly kind: PickupKind;
  public readonly popupLabel: string;
  private readonly pulseTween: Phaser.Tweens.Tween;
  private collected = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    kind: PickupKind,
    withHop = false
  ) {
    super(scene, x, y, PICKUP_TEXTURES[kind]);
    this.kind = kind;
    this.popupLabel = PICKUP_LABELS[kind];

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setOrigin(0.5, 1);
    this.setDepth(DEPTHS.PICKUPS);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(14, 14, false);
    body.setOffset(1, 2);
    body.setCollideWorldBounds(true);
    body.setBounceY(0.28);
    body.setDragX(180);

    if (withHop) {
      const vx = Phaser.Math.Between(-32, 32);
      body.setVelocity(vx, -170);
    }

    // Subtle arcade blink/pulse so pickups stand out cleanly
    this.pulseTween = scene.tweens.add({
      targets: this,
      scaleX: 1.08,
      scaleY: 1.08,
      duration: 380,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      this.pulseTween.stop();
    });
  }

  public collect(): boolean {
    if (this.collected || !this.active) return false;
    this.collected = true;
    this.destroy();
    return true;
  }
}
