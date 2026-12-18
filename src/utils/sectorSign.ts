import Phaser from 'phaser';
import { createPixelText } from '../systems/PixelFont';

export type SectorSignTheme = 'industrial' | 'volcanic' | 'boss';

export interface SectorSignOptions {
  readonly label: string;
  readonly theme: SectorSignTheme;
  readonly isVolcanicBackdrop?: boolean;
  readonly signY?: number;
  readonly depth: number;
}

/**
 * Creates a Neo Geo-style hanging industrial steel sector nameplate suspended
 * from the tunnel ceiling by two steel chains/rods.
 *
 * The returned Container sits at `(x, 0)` with all geometry drawn in local
 * coordinates (`x = 0` is the horizontal center of the plate, `y = 0` is the
 * top ceiling edge), so it can be placed statically in world-space (Stages 1-2)
 * or scrolled horizontally through a moving tunnel (Stage 3).
 */
export function createHangingSectorSign(
  scene: Phaser.Scene,
  x: number,
  options: SectorSignOptions
): Phaser.GameObjects.Container {
  const { label, theme, isVolcanicBackdrop = false, depth } = options;
  const signY = options.signY ?? 60;
  const isBoss = theme === 'boss';
  const isVolcanic = theme === 'volcanic' || (isBoss && isVolcanicBackdrop);

  const textTint = isBoss
    ? 0xfca5a5
    : isVolcanic
      ? 0xfdba74
      : 0xfde68a;

  const signText = createPixelText(scene, 5, signY + 1, label, 8, textTint).setOrigin(0.5);
  const shadowText = createPixelText(scene, 6, signY + 2, label, 8, 0x090b10).setOrigin(0.5);

  const plateW = signText.width + 24;
  const plateH = 22;
  const left = Math.round(-plateW / 2);
  const top = Math.round(signY - plateH / 2);

  const sign = scene.add.graphics();

  // Hanging industrial steel chains/rods from ceiling down to sign brackets
  const rodLeftX = left + 8;
  const rodRightX = left + plateW - 9;
  for (const rx of [rodLeftX, rodRightX]) {
    for (let cy = -18; cy < top; cy += 4) {
      sign.fillStyle(cy % 8 === 0 ? 0x1e222b : 0x524036, 0.92);
      sign.fillRect(rx, cy, 2, 3);
    }
    // Top mounting clamp bracket
    sign.fillStyle(0x111318, 1);
    sign.fillRect(rx - 2, top - 3, 6, 4);
    sign.fillStyle(0x6b7280, 1);
    sign.fillRect(rx - 1, top - 2, 4, 2);
  }

  // Drop shadow behind hanging steel plate
  sign.fillStyle(0x05070b, 0.65);
  sign.fillRect(left + 2, top + 2, plateW, plateH);

  // Outer dark steel outline & beveled weathered metal plate
  sign.fillStyle(0x0f1218, 1);
  sign.fillRect(left, top, plateW, plateH);

  const frameHi = isVolcanic ? 0x8c5239 : 0x6c7582;
  const frameLo = isVolcanic ? 0x3b1d18 : 0x262b35;
  const innerBg = isBoss
    ? 0x271012
    : isVolcanic
      ? 0x211211
      : 0x161b24;

  // Top/left metallic highlight bevel & bottom/right shadow bevel
  sign.fillStyle(frameHi, 1);
  sign.fillRect(left + 1, top + 1, plateW - 2, 1);
  sign.fillRect(left + 1, top + 1, 1, plateH - 2);
  sign.fillStyle(frameLo, 1);
  sign.fillRect(left + 1, top + plateH - 2, plateW - 2, 1);
  sign.fillRect(left + plateW - 2, top + 1, 1, plateH - 2);

  // Recessed dark steel nameplate interior
  sign.fillStyle(innerBg, 0.96);
  sign.fillRect(left + 2, top + 2, plateW - 4, plateH - 4);

  // Subtle weathered rust/steel scan strip across lower half of plate
  sign.fillStyle(isVolcanic ? 0x381915 : 0x1f2735, 0.55);
  sign.fillRect(left + 2, top + 11, plateW - 4, 7);

  // Top industrial hazard stripe trim (3px tall)
  const stripeColor = isBoss
    ? 0xdc2626
    : isVolcanic
      ? 0xea580c
      : 0xd99b26;
  sign.fillStyle(0x14161b, 1);
  sign.fillRect(left + 2, top + 2, plateW - 4, 3);
  for (let sx = left + 2; sx < left + plateW - 4; sx += 8) {
    const sw = Math.min(4, left + plateW - 2 - sx);
    sign.fillStyle(stripeColor, 0.95);
    sign.fillRect(sx, top + 2, sw, 3);
  }

  // Corner rivets (4 screws)
  const rivetColor = isVolcanic ? 0xb87654 : 0x94a3b8;
  for (const [rx, ry] of [
    [left + 3, top + plateH - 4],
    [left + plateW - 5, top + plateH - 4],
    [left + 3, top + 6],
    [left + plateW - 5, top + 6],
  ]) {
    sign.fillStyle(rivetColor, 1);
    sign.fillRect(rx, ry, 1, 1);
    sign.fillStyle(0x090b10, 1);
    sign.fillRect(rx + 1, ry + 1, 1, 1);
  }

  // Status LED beacon on left side of the stencil label
  const ledX = left + 9;
  const ledY = signY + 1;
  const ledColor = isBoss
    ? 0xef4444
    : isVolcanic
      ? 0xf97316
      : 0xfacc15;
  sign.fillStyle(ledColor, 0.28);
  sign.fillCircle(ledX, ledY, 4);
  sign.fillStyle(0x0f1218, 1);
  sign.fillRect(ledX - 2, ledY - 2, 4, 4);
  sign.fillStyle(ledColor, 1);
  sign.fillRect(ledX - 1, ledY - 1, 2, 2);
  sign.fillStyle(0xffffff, 0.85);
  sign.fillRect(ledX - 1, ledY - 1, 1, 1);

  return scene.add
    .container(Math.round(x), 0, [sign, shadowText, signText])
    .setDepth(depth);
}
