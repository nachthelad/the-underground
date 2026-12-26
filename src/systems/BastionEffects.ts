import Phaser from 'phaser';
import { ASSET_KEYS } from '../config/assets';
import { DEPTHS, GAME_CONFIG } from '../config/constants';
import { ARRIVAL_MS } from '../entities/citadelPattern';
import type { BastionTank } from '../entities/BastionTank';
import { throwMetal } from './MineDecor';
import { soundManager } from './SoundManager';

const floor = GAME_CONFIG.GROUND_Y;

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;

function glow(scene: Phaser.Scene, x: number, y: number, color: number, depth: number) {
  return scene.add.image(x, y, ASSET_KEYS.MINE_GLOW)
    .setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth);
}

function beam(scene: Phaser.Scene, width: number, length: number, depth: number) {
  return scene.add.image(0, 0, ASSET_KEYS.MINE_SHAFT)
    .setOrigin(0.5, 0).setDisplaySize(width, length)
    .setBlendMode(Phaser.BlendModes.ADD).setDepth(depth);
}

/** Cross the fort's searchlights during the warning, then pick up the tank's headlights. */
export class BastionEntrance {
  private readonly towers;
  private readonly headlights;
  private readonly backlight;
  private nextRumble = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly left: number,
    private readonly spawnAt: number,
  ) {
    this.towers = [[302, 97], [419, 76]].map(([x, y]) => ({
      shaft: beam(scene, 68, 220, DEPTHS.BG_FAR + 2).setPosition(left + x, y),
      light: glow(scene, left + x, y, 0xff5420, DEPTHS.BG_FAR + 2).setScale(0.58),
    }));
    this.headlights = [-69, -38].map(dx => ({
      dx, shaft: beam(scene, 52, 255, DEPTHS.ENEMIES + 0.2),
    }));
    this.backlight = glow(scene, left + 480, floor - 65, 0xff6e27, DEPTHS.ENEMIES - 1)
      .setDisplaySize(295, 210);
  }

  public update(now: number, tank: Phaser.GameObjects.Sprite | null): boolean {
    const age = now - this.spawnAt;
    if (age >= ARRIVAL_MS) {
      for (const lamp of this.towers) {
        lamp.shaft.destroy();
        lamp.light.destroy();
      }
      for (const lamp of this.headlights) lamp.shaft.destroy();
      this.backlight.destroy();
      soundManager.playMachinery('vent');
      return true;
    }

    const fade = Math.min(1, (ARRIVAL_MS - age) / 450);
    this.towers.forEach(({ shaft, light }, i) => {
      const sweep = (i ? -1 : 1) * Math.sin((age + 690) / 480);
      shaft.setRotation(Math.PI + sweep * 1.08).setAlpha(fade * 0.78);
      light.setAlpha(fade * (0.6 + 0.35 * Math.sin(age / 80)));
    });
    const x = tank?.x ?? this.left + 570;
    const pitch = tank?.rotation ?? 0;
    const cos = Math.cos(pitch);
    const sin = Math.sin(pitch);
    this.backlight.setX(x - 12).setAlpha(fade * (0.78 + 0.12 * Math.sin(age / 45)));
    this.headlights.forEach(({ shaft, dx }, i) => {
      const power = Phaser.Math.Clamp((age + 830 - i * 145) / 180, 0, 1);
      shaft.setPosition(x + dx * cos + 34 * sin, (tank?.y ?? floor) + dx * sin - 34 * cos)
        .setRotation(pitch + Math.PI / 2 - 0.11 + i * 0.09 + Math.sin(age / 81) * 0.035)
        .setAlpha(fade * power);
    });
    if (age >= -700 && now >= this.nextRumble) {
      if (age < 0) soundManager.playMachinery('gate');
      this.scene.cameras.main.shake(110, age < 0 ? 0.002 : 0.004);
      this.nextRumble = age < 0 ? this.spawnAt : now + 225 + age / 8;
    }
    return false;
  }
}

/** The stage clock freezes on the kill. Run the wreck on the same paused scene as the ten blasts. */
export function wreckBastion(scene: Phaser.Scene, tank: BastionTank, sparks: Emitter, smoke: Emitter) {
  const wreck = scene.add.sprite(tank.x, tank.y, tank.texture.key, tank.frame.name)
    .setOrigin(tank.originX, tank.originY).setRotation(tank.rotation).setDepth(DEPTHS.ENEMIES);
  // Keep the engine flames moving without snapping the loading hatch shut.
  const { currentAnim, currentFrame } = tank.anims;
  if (currentAnim && currentFrame) {
    wreck.play({ key: currentAnim.key, startFrame: currentFrame.index - 1 });
  }
  const { part, elevation } = tank.detachCannon();
  const { x, y, rotation } = part.setDepth(DEPTHS.FX + 1);
  const { x: bx, y: by } = wreck;
  const heat = glow(scene, bx, by - 53, 0xff541a, DEPTHS.ENEMIES - 1)
    .setDisplaySize(275, 202);

  // The trunnion shears off first. Counter the pitch baked into the barrel
  // frame so the gun completes a full turn and lands flat on the deck.
  throwMetal(scene, x, y, 8);
  scene.tweens.addCounter({
    from: 0, to: 1, duration: 780,
    onUpdate: tween => {
      const p = tween.progress;
      part.setPosition(x - 104 * p, y + (floor - 10 - y) * p - 315 * p * (1 - p))
        .setRotation(rotation - (2 * Math.PI + elevation + rotation) * p);
    },
    onComplete: () => {
      sparks.emitParticleAt(part.x - 22, floor - 3, 14);
      smoke.emitParticleAt(part.x, floor - 5, 6);
      soundManager.playMachinery('chain');
      part.setDepth(DEPTHS.ENEMIES + 1).setTint(0xa38982);
      scene.tweens.add({
        targets: part, y: floor - 17, duration: 95, yoyo: true, ease: 'Quad.easeOut',
      });
    },
  });

  // Collapse the suspension in two jolts and leave the charred hull on deck.
  scene.tweens.add({
    targets: wreck, y: floor + 4, angle: -3, duration: 320, ease: 'Bounce.easeOut',
  });
  scene.time.delayedCall(700, () => {
    throwMetal(scene, bx + 35, by - 53, 10);
    wreck.setTexture(ASSET_KEYS.S5_WRECK).setTint(0xa67263);
    smoke.emitParticleAt(bx, by - 56, 8);
    scene.tweens.add({ targets: wreck, y: floor + 8, angle: -6, duration: 350, ease: 'Bounce.easeOut' });
  });
  scene.time.delayedCall(1360, () => {
    scene.cameras.main.flash(90, 255, 201, 110);
    throwMetal(scene, bx, by - 63, 14);
    wreck.setTint(0x392c35);
    scene.tweens.add({ targets: heat, scale: 4.2, alpha: 0, duration: 650 });
  });
}
