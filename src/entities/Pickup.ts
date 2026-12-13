import Phaser from 'phaser';
import {
  ASSET_KEYS,
  isRealAssetLoaded,
  PICKUP_SHEET_FRAMES,
} from '../config/assets';
import { DEPTHS, TEXTURE_KEYS } from '../config/constants';
import type { WeaponId } from '../config/weapons';
import { applyAnchoredHitbox, hasTextureFrame } from '../utils/spriteHelpers';

export type PickupKind = Exclude<WeaponId, 'PISTOL'> | 'BOMB' | 'EXTRA_LIFE';

const PICKUP_TEXTURES: Record<PickupKind, string> = {
  SHOTGUN: TEXTURE_KEYS.PICKUP_SHOTGUN,
  ROCKET: TEXTURE_KEYS.PICKUP_ROCKET,
  LASER: TEXTURE_KEYS.PICKUP_LASER,
  BOMB: TEXTURE_KEYS.PICKUP_BOMB,
  EXTRA_LIFE: TEXTURE_KEYS.PICKUP_1UP,
};

const PICKUP_LABELS: Record<PickupKind, string> = {
  SHOTGUN: 'SHOTGUN!',
  ROCKET: 'ROCKET!',
  LASER: 'LASER!',
  BOMB: '+5 BOMBS',
  EXTRA_LIFE: '1UP!',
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
    const frameIdx =
      kind === 'EXTRA_LIFE' ? undefined : PICKUP_SHEET_FRAMES[kind];
    const useRealSheet =
      frameIdx !== undefined &&
      isRealAssetLoaded(ASSET_KEYS.PICKUP_SHEET) &&
      hasTextureFrame(scene, ASSET_KEYS.PICKUP_SHEET, frameIdx);
    super(
      scene,
      x,
      y,
      useRealSheet ? ASSET_KEYS.PICKUP_SHEET : PICKUP_TEXTURES[kind],
      useRealSheet ? frameIdx : undefined
    );
    this.kind = kind;
    this.popupLabel = PICKUP_LABELS[kind];

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setOrigin(0.5, 1);
    this.setDepth(DEPTHS.PICKUPS);

    applyAnchoredHitbox(this, 14, 14, 'bottom');
    const body = this.body as Phaser.Physics.Arcade.Body;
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
