import Phaser from 'phaser';
import { ASSET_KEYS as K, isRealAssetLoaded } from '../config/assets';
import { DEPTHS, GAME_CONFIG, TEXTURE_KEYS } from '../config/constants';
import { throwMetal } from '../systems/MineDecor';
import { soundManager } from '../systems/SoundManager';
import { cannonMount, GUN_HEIGHT, trackFrame, type Phase } from './citadelPattern';

const depth = DEPTHS.ENEMIES + 0.1;
const floor = GAME_CONFIG.GROUND_Y;

/** Visual layers use the same pivots as scripts/bastion_art.py. */
export class BastionRig {
  private readonly cannon;
  private readonly tracks;
  private readonly coaxial;
  private readonly heat;
  private readonly flash;
  private readonly lamps;
  private elevation = 0;
  private lastBurst = -Infinity;
  private lastSalvo = -Infinity;
  private nextDust = 0;

  constructor(private readonly hull: Phaser.GameObjects.Sprite) {
    const add = hull.scene.add;
    this.cannon = add.image(hull.x, hull.y, K.S5_CANNON).setOrigin(60 / 70, 50 / 65).setDepth(depth);
    this.tracks = add.image(hull.x, hull.y, K.S5_TRACKS).setOrigin(0, 1).setDepth(depth);
    this.coaxial = add.image(hull.x, hull.y, K.S5_COAXIAL).setOrigin(0, 0.5).setDepth(depth);
    const glow = (tint: number) => add.image(hull.x, hull.y, K.MINE_GLOW)
      .setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth + 0.1);
    this.heat = glow(0xff5815);
    this.flash = glow(0xff9335);
    this.lamps = [glow(0xffc15c), glow(0xffc15c)];
    hull.once('destroy', () => {
      for (const layer of [this.cannon, this.tracks, this.coaxial, this.heat, this.flash, ...this.lamps]) {
        layer.destroy();
      }
    });
  }

  public detachCannon() {
    const c = this.cannon;
    const part = this.hull.scene.add.image(c.x, c.y, c.texture.key, c.frame.name)
      .setOrigin(c.originX, c.originY);
    return { part, elevation: this.elevation };
  }

  public breakArmor(front: boolean) {
    if (front) {
      this.eject(K.S5_PLATE, 6, 62, -84);
      this.eject(K.S5_SKIRT, 49, 65, -36);
    } else {
      this.eject(K.S5_ENGINE_COVER, 100, 51, 51);
    }
  }

  private eject(key: string, u: number, v: number, dx: number) {
    const { x, y, scene } = this.hull;
    // Match each painting's polygon bounds in the 164x104 frame.
    const plate = scene.add.image(x + u - 82, y + v - 104, key).setOrigin(0).setDepth(DEPTHS.FX + 1);
    const start = plate.getCenter();
    plate.setOrigin(0.5).setPosition(start.x, start.y);
    throwMetal(scene, start.x, start.y, 9);
    scene.tweens.addCounter({
      from: 0, to: 1, duration: 690,
      onUpdate: tween => {
        const t = tween.progress;
        plate.setPosition(start.x + t * dx, start.y + t * (floor + 34 - start.y) - (310 - dx) * t * (1 - t))
          .setRotation(t * (dx < 0 ? -4 : 5)).setAlpha(Math.min(1, (1 - t) * 5));
      },
      onComplete: () => plate.destroy(),
    });
  }

  public fireBurst(now: number) {
    this.lastBurst = now;
    const { scene, x, y } = this.hull;
    const casing = scene.add.image(x - 54, y - 35, TEXTURE_KEYS.SHELL_CASING)
      .setDepth(DEPTHS.SHELLS + 4).setScale(1.5);
    const dx = Phaser.Math.Between(-55, -36);
    scene.tweens.addCounter({
      from: 0, to: 1, duration: 510,
      onUpdate: tween => {
        const t = tween.progress;
        casing.setPosition(x - 54 + dx * t, y - 35 + 35 * t - 142 * t * (1 - t)).setRotation(10 * t);
      },
      onComplete: () => casing.destroy(),
    });
    soundManager.playBastion('burst');
  }

  public fireMortar(now: number) {
    this.lastSalvo = now;
    soundManager.playBastion('cannon');
  }

  public update(now: number, phase: Phase, angle: number, recoil: number, open: boolean, moving: boolean) {
    const { x, y, tintFill } = this.hull;
    const mount = cannonMount(x, y, angle, recoil);
    this.elevation = mount.angle;
    this.cannon.setPosition(mount.pivot.x, mount.pivot.y);
    if (isRealAssetLoaded(K.S5_CANNON)) this.cannon.setFrame(mount.frame);
    this.tracks.setPosition(x - 28, floor);
    if (isRealAssetLoaded(K.S5_TRACKS)) this.tracks.setFrame(trackFrame(x));
    const kick = Math.max(0, 1 - (now - this.lastBurst) / 90);
    this.coaxial.setPosition(x - 81 + kick * 4, floor - GUN_HEIGHT);
    for (const layer of [this.coaxial, this.cannon, this.tracks]) {
      if (tintFill) layer.setTintFill(0xffffff);
      else layer.clearTint();
    }
    this.lamps[0].setPosition(x - 69, y - 34).setScale(0.42);
    this.lamps[1].setPosition(x - 38, y - 34).setScale(0.55).setVisible(phase === 1);
    this.heat.setVisible(phase === 3 || open)
      .setPosition(x + (open ? 4 : 48), y - (open ? 53 : 64))
      .setScale((open ? 1.1 : 1.45) + Math.sin(now / 53) * 0.15);
    if (moving) soundManager.playBastion('tracks');
    return mount;
  }

  public drawEffects(g: Phaser.GameObjects.Graphics, now: number, mount: ReturnType<typeof cannonMount>,
    moving: boolean, phase: Phase) {
    const { x, y } = this.hull;
    const flare = Math.max(0, 1 - (now - this.lastSalvo) / 175);
    this.flash.setPosition(mount.tip.x, mount.tip.y).setAlpha(flare).setScale(1 + flare * 1.7);
    const age = now - this.lastSalvo;
    if (age < 125) {
      // Axial jet and two shorter side jets from the ports of the muzzle brake.
      const scale = 1 - age / 125;
      for (const offset of [-1.38, 1.38, 0]) {
        const a = mount.angle + offset;
        const length = (offset ? 20 : 42) * scale;
        const u = mount.tip.x + (offset ? 10 * Math.cos(mount.angle) : 0);
        const v = mount.tip.y + (offset ? 10 * Math.sin(mount.angle) : 0);
        for (const [color, size] of [[0xf54b16, 1], [0xffc342, 0.78], [0xfffecc, 0.56]]) {
          const w = 8 * size * scale;
          const dx = Math.cos(a);
          const dy = Math.sin(a);
          g.fillStyle(color).fillTriangle(u - dy * w, v + dx * w, u + dy * w, v - dx * w,
            u - dx * length * size, v - dy * length * size);
        }
      }
    }
    if (moving) this.nextDust = now + 180;
    if (now < this.nextDust || phase === 3) {
      for (let i = 0; i < 15; i++) {
        const ember = phase === 3 && (!moving || i % 2);
        const t = ((now + i * 71) % (ember ? 710 : 220)) / (ember ? 710 : 220);
        const u = x + (ember ? 30 + (i * 13) % 40 : 58) + t * (i * 2 + 5);
        const v = ember ? y - 65 - t * 63 : floor - 3 - (12 + i * 3) * t * (1 - t);
        g.lineStyle(1, i % 3 ? 0xff992e : 0xffed8c, 1 - t).lineBetween(u, v, u + 1, v - 2);
      }
    }
  }
}
