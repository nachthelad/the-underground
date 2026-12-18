import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS as K } from '../config/assets';
import { DEPTHS, GAME_CONFIG } from '../config/constants';
import { FOUNDRY_BG_POURS, FOUNDRY_CHIMNEYS, FOUNDRY_SECTORS } from '../config/foundry';
import { foundrySectorAt, foundryZoneTint } from './foundryMath';
import { safePlay } from '../utils/spriteHelpers';
import { soundManager } from './SoundManager';

type Image = Phaser.GameObjects.Image;
type Layer = Phaser.GameObjects.TileSprite;

const BACK = DEPTHS.BG_MID + 1;
const FLOOR = GAME_CONFIG.GROUND_Y;

/** Everything behind the Stage 2 combat plane runs off the pausable GameClock. */
export class FoundryDecor {
  private readonly lamps: { fixture: Image; glow: Image }[] = [];
  private readonly chimneyGlows: Image[] = [];
  private readonly bgPours: Phaser.GameObjects.Sprite[] = [];
  private readonly haze: Layer;
  private readonly embers: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly slagDrops: Phaser.GameObjects.Particles.ParticleEmitter;
  private nextParticleAt = 0;
  private rumble = 0;
  private emergency = false;

  constructor(
    scene: Phaser.Scene,
    private readonly far: Layer,
    private readonly mid: Layer,
    worldWidth: number
  ) {
    const add = scene.add;

    // 16-bit riveted armored bulkhead framing the right wall of Vulcan-02's chamber
    add
      .image(worldWidth - 18, FLOOR + 12, K.FOUNDRY_BULKHEAD)
      .setOrigin(0.5, 1)
      .setDepth(BACK + 2);

    // Background volcanic blast furnace chimneys with pulsing furnace grate glows
    for (const x of FOUNDRY_CHIMNEYS) {
      add
        .image(x, FLOOR + 6, K.FOUNDRY_CHIMNEY)
        .setOrigin(0.5, 1)
        .setTint(0xc7a393)
        .setAlpha(0.88)
        .setDepth(BACK);
      const grateGlow = add
        .image(x, FLOOR - 44, K.FOUNDRY_GLOW)
        .setDisplaySize(86, 74)
        .setTint(0xff5e1a)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.45)
        .setDepth(BACK + 0.5);
      this.chimneyGlows.push(grateGlow);
    }

    // Far-plane industrial crucibles continuously pouring molten slag into the lava pits
    for (const x of FOUNDRY_BG_POURS) {
      add
        .tileSprite(x, 0, 8, 52, K.FOUNDRY_CHAIN)
        .setOrigin(0.5, 0)
        .setTint(0x7c5a52)
        .setDepth(DEPTHS.BG_FAR + 1.5);
      add
        .image(x, 56, K.FOUNDRY_CRUCIBLE_TIPPED)
        .setScale(0.72)
        .setTint(0xa97d70)
        .setDepth(DEPTHS.BG_FAR + 2);
      const stream = add
        .sprite(x - 12, 68, K.FOUNDRY_SLAG_POUR)
        .setOrigin(0.5, 0)
        .setDisplaySize(16, 182)
        .setAlpha(0.74)
        .setDepth(DEPTHS.BG_FAR + 1.8);
      safePlay(stream, ANIM_KEYS.FOUNDRY_SLAG_POUR);
      this.bgPours.push(stream);
    }

    // Swaying overhead foundry cage-lamps with ordered-dithered heat halos
    for (let x = 110; x < worldWidth - 100; x += 340) {
      const color = foundrySectorAt(x, FOUNDRY_SECTORS).lamp;
      const fixture = add
        .image(x, 12, K.FOUNDRY_LAMP)
        .setOrigin(0.5, 0)
        .setDepth(BACK + 3);
      const glow = add
        .image(x, 68, K.FOUNDRY_GLOW)
        .setDisplaySize(116, 116)
        .setTint(color)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(BACK + 3.5);
      this.lamps.push({ fixture, glow });
    }

    // Rising atmospheric heat haze ribbon hovering above lava pits
    this.haze = add
      .tileSprite(0, GAME_CONFIG.HEIGHT - 64, GAME_CONFIG.WIDTH, 48, K.FOUNDRY_HEAT_HAZE)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setAlpha(0.58)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(DEPTHS.LAVA_BACK + 1);

    // Ascending embers & volcanic cinders
    this.embers = add
      .particles(0, 0, K.FOUNDRY_EMBER, {
        emitting: false,
        speedX: { min: -18, max: 18 },
        speedY: { min: -58, max: -22 },
        lifespan: { min: 1300, max: 2300 },
        scale: { start: 1.0, end: 0.3 },
        alpha: { start: 0.92, end: 0 },
        maxParticles: 64,
      })
      .setDepth(BACK + 4);

    // Distant falling slag sparks from overhead rafters
    this.slagDrops = add
      .particles(0, 0, K.FOUNDRY_SLAG_DROP, {
        emitting: false,
        gravityY: 320,
        lifespan: 880,
        scale: 0.72,
        alpha: { start: 0.85, end: 0.2 },
        maxParticles: 24,
      })
      .setDepth(BACK + 2);
  }

  public shake(): void {
    this.rumble = 1;
  }

  public breach(): void {
    this.emergency = true;
    soundManager.playFoundry('hydraulic');
  }

  public alarm(): void {
    this.rumble = 0.75;
    soundManager.playMachinery('alarm');
  }

  public update(now: number, delta: number, scrollX: number, locked: boolean): void {
    this.rumble *= Math.exp(-delta / 460);

    // Smooth progressive volcanic sector tinting on far backdrop
    const baseFarTint = foundryZoneTint(scrollX, FOUNDRY_SECTORS);
    const emergencyPulse = this.emergency && now % 1200 < 160;
    this.far.setTint(emergencyPulse ? 0xff4228 : baseFarTint);
    this.mid.setTint(emergencyPulse ? 0x9b4d44 : locked ? 0xc89a8e : 0xb8a39b);

    // Subtle rising shimmer drift
    this.haze.tilePositionX = Math.floor(scrollX * 0.45 + now * 0.014);
    this.haze.y = GAME_CONFIG.HEIGHT - 64 + Math.round(Math.sin(now / 420) * 2);

    // Animate visible hanging lamps
    for (const { fixture, glow } of this.lamps) {
      if (Math.abs(fixture.x - scrollX - 240) > 350) continue;
      const swing =
        Math.sin(now / 640 + fixture.x * 0.02) * 0.055 +
        Math.sin(now / 84) * this.rumble * 0.18;
      fixture.rotation = swing;
      const gx = fixture.x - 52 * Math.sin(swing);
      const alertBlink = (locked || this.emergency) && Math.sin(now / 230 + fixture.x) > 0.52;
      glow
        .setPosition(gx, 68)
        .setTint(alertBlink ? 0xff2a14 : foundrySectorAt(fixture.x, FOUNDRY_SECTORS).lamp)
        .setAlpha(alertBlink ? 0.92 : 0.62 + 0.12 * Math.sin(now / 190 + fixture.x));
    }

    // Flicker visible blast furnace grates
    for (const glow of this.chimneyGlows) {
      if (Math.abs(glow.x - scrollX - 240) > 340) continue;
      glow.alpha = 0.36 + 0.18 * Math.sin(now / 160 + glow.x * 0.05);
    }

    // Pause-sync decorative pours visibility culling
    for (const pour of this.bgPours) {
      pour.setVisible(Math.abs(pour.x - scrollX - 240) < 340);
    }

    if (now < this.nextParticleAt) return;
    this.nextParticleAt = now + 95;

    // Rising glowing embers from the volcanic depths
    this.embers.emitParticleAt(
      scrollX + Phaser.Math.Between(10, GAME_CONFIG.WIDTH - 10),
      Phaser.Math.Between(215, 256),
      this.emergency ? 3 : 2
    );

    if (now % 1350 < 200) {
      const dropX = Math.floor(scrollX / 340) * 340 + 450;
      if (dropX > scrollX && dropX < scrollX + GAME_CONFIG.WIDTH) {
        this.slagDrops.emitParticleAt(dropX, 46, 1);
      }
    }
  }
}
