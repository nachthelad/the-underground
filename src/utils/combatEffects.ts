import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS } from '../config/assets';
import { DEPTHS, TEXTURE_KEYS } from '../config/constants';
import type { WeaponConfig } from '../config/weapons';
import { safePlay } from './spriteHelpers';

export function spawnMuzzleFlash(
  scene: Phaser.Scene,
  x: number,
  y: number,
  angleRad: number,
  weapon?: WeaponConfig
): void {
  const key = weapon?.muzzleFlashKey ?? TEXTURE_KEYS.MUZZLE_FLASH;
  const isShotgun = weapon?.behavior === 'pellet';
  const isLaser = weapon?.behavior === 'laser';
  const isRocket = weapon?.behavior === 'rocket';

  const flash = scene.add
    .image(x, y, key)
    .setDepth(DEPTHS.FX)
    .setOrigin(isShotgun ? 0.1 : 0.35, 0.5)
    .setRotation(angleRad)
    .setScale(
      isShotgun
        ? Phaser.Math.FloatBetween(1.0, 1.2)
        : Phaser.Math.FloatBetween(0.9, 1.15)
    );

  if (isLaser) {
    flash.setBlendMode(Phaser.BlendModes.ADD);
  }

  const durationMs = isShotgun ? 70 : isRocket ? 80 : 50;
  scene.time.delayedCall(durationMs, () => {
    if (flash.active) flash.destroy();
  });
}

export function spawnExplosionSprite(scene: Phaser.Scene, x: number, y: number, radius: number): void {
  if (scene.anims.exists(ANIM_KEYS.FX_EXPLOSION)) {
    const fx = scene.add
      .sprite(x, y, ASSET_KEYS.FX_EXPLOSION)
      .setDepth(DEPTHS.FX)
      .setScale(Math.max(0.75, radius / 32));
    fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (fx.active) fx.destroy();
    });
    safePlay(fx, ANIM_KEYS.FX_EXPLOSION, false);
  } else {
    const flash = scene.add
      .image(x, y, TEXTURE_KEYS.EXPLOSION_FLASH)
      .setDepth(DEPTHS.FX)
      .setScale(0.4);

    scene.tweens.add({
      targets: flash,
      scale: Math.max(1.1, radius / 22),
      alpha: 0,
      duration: 220,
      ease: 'Cubic.easeOut',
      onComplete: () => flash.destroy(),
    });
  }
}
