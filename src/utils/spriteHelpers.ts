import Phaser from 'phaser';

export type HitboxAnchor = 'bottom' | 'center';

/**
 * Safely plays an animation on a sprite only if that animation has been
 * registered in the scene's AnimationManager (i.e. when a real sprite sheet
 * with enough frames was loaded). Returns true when playing, false when in
 * static-placeholder fallback mode.
 */
export function safePlay(
  sprite: Phaser.GameObjects.Sprite,
  animKey: string,
  ignoreIfPlaying = true
): boolean {
  if (!sprite.active || !sprite.scene || !sprite.anims) {
    return false;
  }

  if (!sprite.scene.anims.exists(animKey)) {
    return false;
  }

  if (
    ignoreIfPlaying &&
    sprite.anims.isPlaying &&
    sprite.anims.currentAnim?.key === animKey
  ) {
    return true;
  }

  sprite.play(animKey, ignoreIfPlaying);
  return true;
}

/**
 * Computes consistent Arcade Physics hitbox size & offset relative to the
 * active sprite frame dimensions, so gameplay hitboxes remain invariant even
 * when replacing compact placeholders with padded sprite sheets (e.g. 64x64).
 */
export function applyAnchoredHitbox(
  sprite: Phaser.Physics.Arcade.Sprite,
  bodyWidth: number,
  bodyHeight: number,
  anchor: HitboxAnchor = 'bottom',
  bottomPad = 0
): void {
  const body = sprite.body as Phaser.Physics.Arcade.Body | null;
  if (!body) return;

  const frameW = sprite.frame?.width ?? sprite.width;
  const frameH = sprite.frame?.height ?? sprite.height;

  const offsetX = Math.round((frameW - bodyWidth) / 2);
  const offsetY =
    anchor === 'bottom'
      ? Math.round(frameH - bodyHeight - bottomPad)
      : Math.round((frameH - bodyHeight) / 2);

  body.setSize(bodyWidth, bodyHeight, false);
  body.setOffset(offsetX, offsetY);
}

/**
 * Checks whether a loaded spritesheet texture contains a specific numeric frame.
 */
export function hasTextureFrame(
  scene: Phaser.Scene,
  textureKey: string,
  frameIndex: number
): boolean {
  if (!scene.textures.exists(textureKey)) {
    return false;
  }
  const tex = scene.textures.get(textureKey);
  return tex.has(String(frameIndex));
}

/**
 * Returns the vertical center of an Arcade sprite's physics body when available,
 * avoiding drift caused by transparent top padding on real sprite sheets.
 */
export function getEntityCenterY(
  sprite: Phaser.Physics.Arcade.Sprite
): number {
  const body = sprite.body as Phaser.Physics.Arcade.Body | null;
  if (body && body.height > 0) {
    return body.center.y;
  }
  return sprite.y - sprite.displayHeight * 0.45;
}
