import Phaser from 'phaser';
import { ASSET_KEYS as K } from '../config/assets';
import { DEPTHS, ENEMY_CONFIG, GAME_CONFIG } from '../config/constants';
import { MINE_SECTORS } from '../config/mine';
import { soundManager } from './SoundManager';

type Image = Phaser.GameObjects.Image;
type Layer = Phaser.GameObjects.TileSprite;
const back = DEPTHS.BG_MID + 1;
const floor = GAME_CONFIG.GROUND_Y;

function light(scene: Phaser.Scene, x: number, y: number, color: number, size: number): Image {
  return scene.add.image(x, y, K.MINE_GLOW).setDisplaySize(size, size)
    .setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(back + 4);
}

export function throwMetal(scene: Phaser.Scene, x: number, y: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const shard = scene.add.image(x, y, K.MINE_SCRAP).setDepth(DEPTHS.FX)
      .setScale(0.42 + (i % 4) * 0.22);
    const vx = Phaser.Math.Between(-118, 118);
    const vy = -Phaser.Math.Between(85, 192);
    scene.tweens.addCounter({
      from: 0, to: 1, duration: 830,
      onUpdate: tween => {
        const t = tween.progress * 0.83;
        shard.setPosition(x + t * vx, Math.min(floor - 2, y + t * (vy + 375 * t)));
        shard.rotation = vx * t / 8;
        shard.alpha = Math.min(1, 5 * (1 - tween.progress));
      },
      onComplete: () => shard.destroy(),
    });
  }
}

class BlastDoor {
  private readonly shutter: Image;
  private readonly lamp: Image;
  private readonly furnace: Image;
  private openAt = -1;

  constructor(private readonly scene: Phaser.Scene, private readonly x: number) {
    scene.add.image(x, floor, K.MINE_GATE).setOrigin(0.5, 1).setDepth(back + 1);
    this.furnace = scene.add.image(x, floor, K.MINE_FURNACE).setOrigin(0.5, 1)
      .setDepth(back + 1.1).setAlpha(0);
    this.shutter = scene.add.image(x, floor, K.MINE_SHUTTER).setOrigin(0.5, 1).setDepth(back + 2);
    this.lamp = light(scene, x, floor - 143, 0xff2811, 98);
  }

  open(now: number): void {
    this.openAt = now;
    soundManager.playMachinery('gate');
  }

  update(now: number): void {
    const t = this.openAt < 0 ? 0 : Math.min(1, (now - this.openAt) / 1350);
    this.lamp.alpha = t === 0 ? 0.22 : 0.54 + Math.sin(now / 100) * 0.35;
    if (t <= 0) return;
    const lift = Math.round(124 * (1 - Math.cos(t * Math.PI)) / 2);
    this.shutter.setY(floor - lift).setCrop(0, lift, 112, 132 - lift);
  }

  collapse(): void {
    this.shutter.destroy();
    throwMetal(this.scene, this.x, 124, 14);
    this.scene.tweens.add({targets: this.furnace, alpha: 1, duration: 500});
    soundManager.playMachinery('gate');
  }
}

/** Everything behind the combat plane runs off the same clock as the enemies. */
export class MineDecor {
  private readonly lamps: { fixture: Image; beam: Image; glow: Image; cable: Image }[] = [];
  private readonly gears: Image[] = [];
  private readonly cart: Image;
  private readonly hangar: BlastDoor;
  private readonly bunker: BlastDoor;
  private readonly beacon: Image;
  private readonly dust: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly mist: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly water: Phaser.GameObjects.Particles.ParticleEmitter;
  private nextParticle = 0;
  private rumble = 0;
  private emergency = false;
  private sector = 0;
  private arrival = -1;

  constructor(private readonly scene: Phaser.Scene, private readonly far: Layer, private readonly mid: Layer) {
    const add = scene.add;
    for (let x = 86; x < 4700; x += 330) {
      const color = this.sectorAt(x).lamp;
      const cable = add.image(x-37, 11, K.MINE_CABLE).setOrigin(0.1, 0).setDepth(back).setTint(0x97909a);
      const fixture = add.image(x, 24, K.MINE_LAMP).setOrigin(0.5, 0).setDepth(back+3);
      const beam = add.image(x, 82, K.MINE_SHAFT).setOrigin(0.5, 0).setDepth(back+2.5)
        .setTint(color).setBlendMode(Phaser.BlendModes.ADD);
      this.lamps.push({fixture, beam, cable, glow: light(scene, x, 80, color, 114)});
    }
    for (const x of [385, 1097, 1920, 2284, 2580, 3460, 4112]) {
      add.tileSprite(x, 153, 12, 170, K.MINE_POST).setTint(0x806c64).setDepth(back-0.1);
      this.gears.push(add.image(x, 157, K.MINE_GEAR).setTint(0x896e62).setDepth(back));
      this.gears.push(add.image(x+63, 132, K.MINE_GEAR).setScale(0.53).setDepth(back).setTint(0x948178));
    }
    for (const x of [1252, 1464, 1779, 2650]) {
      add.image(x, floor, K.MINE_PUMP).setOrigin(0.5, 1).setTint(0x739397).setAlpha(0.83).setDepth(back);
    }
    for (const x of [2680, 2850, 3244, 3380]) {
      add.image(x, floor, K.MINE_RUBBLE).setOrigin(0.5, 1).setTint(0x99827b).setDepth(back);
    }
    for (const x of [3588, 3740, 4060, 4265]) {
      for (let i = 0; i < 3; i++) {
        add.image(x + (i % 2) * 50, floor - (i+1) * 23, K.MINE_CARGO)
          .setScale(0.7).setDepth(back).setTint(0x686675);
      }
    }
    add.tileSprite(0, 160, 4800, 16, K.MINE_RAIL).setScrollFactor(0.65,1)
      .setOrigin(0).setTint(0x6e7081).setDepth(DEPTHS.BG_FAR + 2);
    this.cart = add.image(0, 161, K.MINE_CART).setOrigin(0.5, 1).setScrollFactor(0)
      .setScale(0.8).setDepth(DEPTHS.BG_FAR + 3);
    this.hangar = new BlastDoor(scene, 2380);
    this.bunker = new BlastDoor(scene, ENEMY_CONFIG.TERRA_DREADNOUGHT.BUNKER_X);
    this.beacon = light(scene, 4772, 204, 0xff3311, 160);
    this.beacon.setAlpha(0);
    this.dust = add.particles(0, 0, K.MINE_GLOW, {
      emitting: false, speedX: {min: -12, max: 10}, speedY: {min: 5, max: 21},
      lifespan: 1900, scale: 0.045, alpha: {start: 0.65, end: 0}, maxParticles: 56,
    }).setDepth(back+4);
    this.mist = add.particles(0, 0, K.MINE_MIST, {
      emitting: false, speedY: {min: -55, max: -25}, speedX: {min: -18, max: 22},
      scale: {start: 0.22, end: 1.65}, lifespan: 900, alpha: {start: 0.52, end: 0},
    }).setDepth(back+3);
    this.water = add.particles(0, 0, K.MINE_DROP, {
      emitting: false, gravityY: 310, lifespan: 930, scale: 0.6, alpha: 0.78,
    }).setDepth(back+2);
    this.sparks = add.particles(0, 0, K.MINE_GLOW, {
      emitting: false, speed: {min: 38, max: 136}, gravityY: 290, scale: {start: 0.09, end: 0.02},
      tint: [0xff6317, 0xffcf48, 0xfff4ce], lifespan: 560, blendMode: Phaser.BlendModes.ADD,
    }).setDepth(back+4);
  }

  private sectorAt(x: number) {
    return MINE_SECTORS.reduce<(typeof MINE_SECTORS)[number]>((last, s) => s.start <= x ? s : last, MINE_SECTORS[0]);
  }

  shake(): void { this.rumble = 1; }
  breach(): void { this.emergency = true; }

  alarm(id: string, now: number): void {
    soundManager.playMachinery('alarm');
    if (id === 'zone-3-mech') this.hangar.open(now);
    if (id === 'boss-arena') {
      this.arrival = now;
      this.bunker.open(now);
    }
  }

  collapse(): void {
    this.bunker.collapse();
    this.scene.tweens.add({ targets: this.beacon, x: ENEMY_CONFIG.TERRA_DREADNOUGHT.BUNKER_X, y: 218, scale: 3.5, alpha: 0.46, duration: 640 });
  }

  update(now: number, delta: number, scroll: number, locked: boolean): void {
    this.rumble *= Math.exp(-delta / 480);
    const zone = this.sectorAt(scroll + 180);
    if (this.sector !== zone.sign) {
      this.sector = zone.sign;
      this.scene.tweens.addCounter({
        from: 0, to: 100, duration: 650,
        onUpdate: t => {
          const a = MINE_SECTORS[Math.max(0, MINE_SECTORS.indexOf(zone)-1)];
          const {r,g,b} = Phaser.Display.Color.Interpolate.ColorWithColor(
            Phaser.Display.Color.IntegerToColor(a.tint), Phaser.Display.Color.IntegerToColor(zone.tint),
            100, Math.round(t.progress*100));
          this.far.setTint(Phaser.Display.Color.GetColor(r,g,b));
        }
      });
    }
    const dark = this.emergency && now % 1330 < 130;
    this.mid.setTint(dark ? 0x585264 : locked ? 0xa28c91 : 0x929ea8);
    this.cart.x = Phaser.Math.Wrap(470 - now*0.064 - scroll*0.65, -50, 680);
    this.cart.y = 161 + Math.round(Math.sin(now/40)*0.65);
    this.cart.setVisible(scroll < 4080);
    for (const gear of this.gears) {
      if (Math.abs(gear.x-scroll-240)<310) gear.rotation = now * (gear.scaleX < 1 ? -0.00086 : 0.00046);
    }
    for (const {fixture, glow, beam, cable} of this.lamps) {
      if (Math.abs(fixture.x-scroll-240)>360) continue;
      const swing = Math.sin(now/610 + fixture.x) * 0.061 + Math.sin(now/82)*this.rumble*0.19;
      fixture.rotation = swing;
      cable.rotation = -swing*0.72;
      const x = fixture.x - 56*Math.sin(swing);
      const alarm = locked && Math.sin(now/256 + fixture.x)>0.58;
      beam.setX(x).setRotation(swing*1.7).setAlpha(dark ? 0.08 : 0.7);
      glow.setX(x).setTint(alarm ? 0xff3011 : this.sectorAt(fixture.x).lamp)
        .setAlpha(dark ? 0 : alarm ? 0.96 : 0.68);
    }
    this.hangar.update(now);
    this.bunker.update(now);
    if (this.arrival >= 0) this.beacon.alpha = Math.max(0, 1 - (now-this.arrival)/2350);
    if (now < this.nextParticle) return;
    this.nextParticle = now + 105;
    this.dust.emitParticleAt(scroll+Phaser.Math.Between(0,480), Phaser.Math.Between(32,181), 2);
    if (now % 1450 < 260) this.water.emitParticleAt(Math.floor(scroll/330)*330+441, 100, 1);
    if (now % 2670 < 690) {
      for (const x of [1252,1464,1779,2650]) {
        if (x >= scroll && x < scroll+480) this.mist.emitParticleAt(x+24, 103, 2);
      }
    }
    if (this.arrival>=0 && now-this.arrival<1450) {
      this.sparks.emitParticleAt(4668, 224 - (now-this.arrival)*0.08, 5);
      this.mist.emitParticleAt(4768, 236, 2);
    } else if (scroll>1490 && scroll<2460 && now%1100<370) {
      this.sparks.emitParticleAt(scroll<1840 ? 1910 : 2330, 115, 6);
    }
  }
}
