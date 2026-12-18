import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS as K, isRealAssetLoaded } from '../config/assets';
import { CONVOY_BOSS_CONFIG } from '../config/convoy';
import { DEPTHS, GAME_CONFIG } from '../config/constants';
import { ENEMY_RAIL_Y } from './convoyMotion';
import { convoyAtmosphereTint, convoySectorAt } from './convoyBossPattern';
import type { SectorSignOptions } from '../utils/sectorSign';
import { safePlay } from '../utils/spriteHelpers';
import { soundManager } from './SoundManager';

const WIDTH = GAME_CONFIG.WIDTH;
const HEIGHT = GAME_CONFIG.HEIGHT;
const FAR_BACK = DEPTHS.BG_FAR + 0.6;
const BACK = DEPTHS.BG_MID + 1;

const SECTOR_SIGN_SPACING_PX = 400;
const SECTOR_SIGN_SCROLL_SPEED = 92;
const SECTOR_SIGN_STEP_METERS = 125;

export interface ConvoyDecorUpdateParams {
  readonly now: number;
  readonly dt: number;
  readonly speedFactor: number;
  readonly sector: 1 | 2 | 3;
  readonly sectorProgress: number;
  readonly trackElevY: number;
  readonly homeX: number;
  readonly homeWidth: number;
  readonly homeRailY: number;
  readonly homeSurgeVel: number;
  readonly boss: boolean;
  readonly bossStartedAt: number | null;
  readonly enraged: boolean;
  readonly allowSignSpawn: boolean;
}

/**
 * Rich multi-plane Stage 3 living subterranean railway tunnel decor controller:
 * - Far chasm plane: monumental masonry viaduct arches (filling the lower chasm void),
 *   glowing subterranean boiler silos, recessed distant track, and a passing distant freight train
 *   with sweeping headlamp beam.
 * - Mid-far machinery plane: interlocking rotating giant winch gears, huge backlit animated
 *   tunnel ventilation fans, trackside signal substations puffing steam, steel gantries,
 *   overhead catenary power wires, and animated railway semaphores.
 * - Lighting & atmosphere plane: swaying tunnel cage-lamps with ordered-dithered diagonal
 *   volumetric light shafts & halos, ordered-dithered tunnel mist/heat haze ribbon, hanging
 *   industrial sector signs, speed-streaking tunnel motes, rising boiler embers, and rail sparks.
 * Driven 100% by the pausable GameClock.
 */
export class ConvoyDecor {
  // Far subterranean chasm infrastructure
  private readonly viaductArches: Phaser.GameObjects.TileSprite;
  private readonly bgSilos: Array<{
    image: Phaser.GameObjects.Image;
    furnaceGlow: Phaser.GameObjects.Image;
    x: number;
  }> = [];
  private readonly bgTrainRail: Phaser.GameObjects.TileSprite;
  private readonly bgTrain: Phaser.GameObjects.Image;
  private readonly bgTrainHeadlamp: Phaser.GameObjects.Image;
  private bgTrainX = WIDTH + 160;

  // Mid-far animated machinery & architecture
  private readonly fans: Array<{
    sprite: Phaser.GameObjects.Sprite;
    backGlow: Phaser.GameObjects.Image;
    x: number;
  }> = [];
  private readonly gearPairs: Array<{
    big: Phaser.GameObjects.Image;
    small: Phaser.GameObjects.Image;
    x: number;
  }> = [];
  private readonly substations: Array<{
    image: Phaser.GameObjects.Image;
    x: number;
  }> = [];
  private readonly catenary: Phaser.GameObjects.TileSprite;
  private readonly gantries: Array<{ image: Phaser.GameObjects.Image; x: number }> = [];
  private readonly semaphores: Array<{
    sprite: Phaser.GameObjects.Sprite;
    glow: Phaser.GameObjects.Image;
    x: number;
  }> = [];

  // Overhead lamps + volumetric ordered-dithered light shafts + haze
  private readonly lamps: Array<{
    fixture: Phaser.GameObjects.Image;
    shaft: Phaser.GameObjects.Image;
    glow: Phaser.GameObjects.Image;
    x: number;
  }> = [];
  private readonly haze: Phaser.GameObjects.TileSprite;
  private readonly fgPillar: Phaser.GameObjects.Image;
  private fgPillarX = WIDTH + 220;

  // Living ambient particles (all throttled off GameClock)
  private readonly railSparks: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly steamPuffs: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly speedMotes: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly embers: Phaser.GameObjects.Particles.ParticleEmitter;

  private sectorSigns: Array<{ container: Phaser.GameObjects.Container; x: number }> = [];
  private nextSectorSignMeters = 50;
  private sectorSignDistAccum = 0;

  private nextWheelSparkAt = 0;
  private nextSteamAt = 0;
  private nextClackAt = 0;
  private nextAmbientAt = 0;
  private rumble = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly far: Phaser.GameObjects.TileSprite,
    private readonly near: Phaser.GameObjects.TileSprite,
    private readonly railEnemyTile: Phaser.GameObjects.TileSprite,
    private readonly signFactory: (x: number, opts: SectorSignOptions) => Phaser.GameObjects.Container,
    private readonly bossSignLabel: string
  ) {
    const add = scene.add;

    // 1. Far chasm boiler silos with glowing furnace grates behind the viaduct arches
    for (let i = 0; i < 2; i++) {
      const sx = 96 + i * 320;
      const image = add
        .image(sx, HEIGHT - 14, K.CONVOY_BG_SILO)
        .setOrigin(0.5, 1)
        .setTint(0x566876)
        .setAlpha(0.58)
        .setDepth(FAR_BACK);
      const furnaceGlow = add
        .image(sx, HEIGHT - 66, K.CONVOY_GLOW)
        .setDisplaySize(78, 56)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xff6b24)
        .setAlpha(0.32)
        .setDepth(FAR_BACK + 0.15);
      this.bgSilos.push({ image, furnaceGlow, x: sx });
    }

    // 2. Monumental masonry & iron viaduct arches spanning the lower cavern chasm (muted for clean foreground contrast)
    this.viaductArches = add
      .tileSprite(0, 102, WIDTH, 168, K.CONVOY_VIADUCT_ARCH)
      .setOrigin(0, 0)
      .setAlpha(0.56)
      .setDepth(FAR_BACK + 0.35);

    // 3. Distant recessed railway bridge + passing freight train roaring across the chasm
    this.bgTrainRail = add
      .tileSprite(0, 136, WIDTH, 18, K.CONVOY_RAIL_UPPER)
      .setOrigin(0, 0)
      .setTint(0x465666)
      .setAlpha(0.58)
      .setDepth(FAR_BACK + 0.5);
    this.bgTrain = add
      .image(this.bgTrainX, 138, K.CONVOY_BG_TRAIN)
      .setOrigin(0, 1)
      .setTint(0x7c92a2)
      .setAlpha(0.7)
      .setDepth(FAR_BACK + 0.65);
    this.bgTrainHeadlamp = add
      .image(this.bgTrainX - 18, 122, K.CONVOY_GLOW)
      .setDisplaySize(86, 46)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xfde68a)
      .setAlpha(0.4)
      .setDepth(FAR_BACK + 0.72);

    // 4. Backlit spinning tunnel ventilation fan (widely spaced & muted so combat silhouettes pop)
    for (let i = 0; i < 2; i++) {
      const fx = 160 + i * 380;
      const backGlow = add
        .image(fx, 104, K.CONVOY_GLOW)
        .setDisplaySize(82, 82)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0x38bdf8)
        .setAlpha(0.2)
        .setDepth(DEPTHS.BG_MID - 0.55);
      const sprite = add
        .sprite(fx, 104, K.CONVOY_EXHAUST_FAN)
        .setTint(0x667888)
        .setAlpha(0.58)
        .setDepth(DEPTHS.BG_MID - 0.45);
      safePlay(sprite, ANIM_KEYS.CONVOY_FAN_SPIN);
      this.fans.push({ sprite, backGlow, x: fx });
    }

    // 5. Interlocking rotating railway haulage winch gears (subtle low-contrast silhouette)
    for (let i = 0; i < 2; i++) {
      const gx = 54 + i * 420;
      const big = add
        .image(gx, 162, K.CONVOY_WINCH_GEAR)
        .setTint(0x5e5454)
        .setAlpha(0.5)
        .setDepth(DEPTHS.BG_MID - 0.35);
      const small = add
        .image(gx + 54, 134, K.CONVOY_WINCH_GEAR)
        .setScale(0.56)
        .setTint(0x6c605e)
        .setAlpha(0.5)
        .setDepth(DEPTHS.BG_MID - 0.32);
      this.gearPairs.push({ big, small, x: gx });
    }

    // 6. Trackside railway control cabin (1 passing every ~480px, atmospheric slate tint)
    for (let i = 0; i < 1; i++) {
      const subX = 340;
      const image = add
        .image(subX, ENEMY_RAIL_Y + 6, K.CONVOY_SUBSTATION)
        .setOrigin(0.5, 1)
        .setTint(0x627280)
        .setAlpha(0.54)
        .setDepth(DEPTHS.BG_MID + 0.15);
      this.substations.push({ image, x: subX });
    }

    // 7. Overhead high-voltage sagging catenary power cables
    this.catenary = add
      .tileSprite(0, 6, WIDTH, 36, K.CONVOY_CATENARY)
      .setOrigin(0, 0)
      .setAlpha(0.62)
      .setDepth(DEPTHS.BG_MID + 0.3);

    // 8. Midground structural steel tunnel gantries (wider spacing, low contrast)
    for (let i = 0; i < 2; i++) {
      const gx = 110 + i * 290;
      const image = add
        .image(gx, 0, K.CONVOY_GANTRY)
        .setOrigin(0.5, 0)
        .setAlpha(0.38)
        .setDepth(DEPTHS.BG_MID + 0.45);
      this.gantries.push({ image, x: gx });
    }

    // 9. Ordered-dithered atmospheric tunnel mist/heat ribbon
    this.haze = add
      .tileSprite(0, HEIGHT - 84, WIDTH, 48, K.CONVOY_TUNNEL_HAZE)
      .setOrigin(0, 0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.32)
      .setDepth(BACK);

    // 10. Animated railway tunnel signal semaphores perched along the upper trestle
    for (let i = 0; i < 2; i++) {
      const sx = 240 + i * 280;
      const sprite = add
        .sprite(sx, ENEMY_RAIL_Y + 4, K.CONVOY_SEMAPHORE)
        .setOrigin(0.5, 1)
        .setDepth(DEPTHS.PLATFORMS - 5);
      safePlay(sprite, ANIM_KEYS.CONVOY_SEMAPHORE_BLINK);
      const glow = add
        .image(sx, ENEMY_RAIL_Y - 40, K.CONVOY_GLOW)
        .setDisplaySize(54, 54)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xf59e0b)
        .setAlpha(0.45)
        .setDepth(DEPTHS.PLATFORMS - 4.8);
      this.semaphores.push({ sprite, glow, x: sx });
    }

    // 11. Swaying overhead tunnel cage-lamps + ordered-dithered diagonal light shafts + halos
    for (let i = 0; i < 3; i++) {
      const lx = 72 + i * 192;
      const shaft = add
        .image(lx, 54, K.CONVOY_LIGHT_SHAFT)
        .setOrigin(0.5, 0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.48)
        .setDepth(BACK + 1.2);
      const fixture = add
        .image(lx, 6, K.CONVOY_TUNNEL_LAMP)
        .setOrigin(0.5, 0)
        .setDepth(BACK + 1.6);
      const glow = add
        .image(lx, 62, K.CONVOY_GLOW)
        .setDisplaySize(108, 108)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.52)
        .setDepth(BACK + 1.9);
      this.lamps.push({ fixture, shaft, glow, x: lx });
    }

    // 12. Fast foreground parallax girder pillar
    this.fgPillar = add
      .image(this.fgPillarX, 0, K.CONVOY_FG_PILLAR)
      .setOrigin(0, 0)
      .setDepth(DEPTHS.FX + 2)
      .setAlpha(0.32)
      .setVisible(isRealAssetLoaded(K.CONVOY_FG_PILLAR));

    // 13. Native 16-bit particle emitters (rail sparks, steam, speed dust motes, boiler embers)
    this.railSparks = add
      .particles(0, 0, K.CONVOY_RAIL_SPARK, {
        emitting: false,
        speedX: { min: -145, max: -45 },
        speedY: { min: -75, max: -15 },
        gravityY: 260,
        lifespan: { min: 180, max: 320 },
        scale: { start: 1.0, end: 0.25 },
        alpha: { start: 1, end: 0 },
        maxParticles: 48,
      })
      .setDepth(DEPTHS.FX);

    this.steamPuffs = add
      .particles(0, 0, K.CONVOY_STEAM_PUFF, {
        emitting: false,
        speedX: { min: -115, max: -42 },
        speedY: { min: -64, max: -24 },
        scale: { start: 0.45, end: 1.45 },
        alpha: { start: 0.78, end: 0 },
        lifespan: { min: 380, max: 660 },
        maxParticles: 64,
      })
      .setDepth(DEPTHS.FX - 2);

    this.speedMotes = add
      .particles(0, 0, K.CONVOY_GLOW, {
        emitting: false,
        speedX: { min: -340, max: -190 },
        speedY: { min: -12, max: 14 },
        scale: { start: 0.06, end: 0.02 },
        alpha: { start: 0.52, end: 0 },
        lifespan: { min: 700, max: 1200 },
        blendMode: Phaser.BlendModes.ADD,
        maxParticles: 48,
      })
      .setDepth(BACK + 2.2);

    this.embers = add
      .particles(0, 0, K.CONVOY_RAIL_SPARK, {
        emitting: false,
        speedX: { min: -140, max: -65 },
        speedY: { min: -55, max: -18 },
        scale: { start: 0.9, end: 0.2 },
        alpha: { start: 0.92, end: 0 },
        lifespan: { min: 900, max: 1600 },
        maxParticles: 56,
      })
      .setDepth(BACK + 2.4);
  }

  public shake(): void {
    this.rumble = 1;
  }

  public spawnSectorSign(
    x: number,
    sector: 1 | 2 | 3,
    sectorProgress: number,
    boss: boolean,
    trackElevY: number
  ): void {
    const def = convoySectorAt(sector, sectorProgress, boss);
    const meters = String(this.nextSectorSignMeters).padStart(3, '0');
    const label = boss ? this.bossSignLabel : `${def.signPrefix}-${meters}M`;
    const container = this.signFactory(x, {
      label,
      theme: def.theme,
      isVolcanicBackdrop: def.isVolcanicBackdrop,
      signY: 58,
      depth: DEPTHS.BG_MID + 2,
    });
    container.setY(Math.round(trackElevY * 0.35));
    this.sectorSigns.push({ container, x });
    if (!boss) {
      this.nextSectorSignMeters += SECTOR_SIGN_STEP_METERS;
    }
  }

  public clearSectorSigns(): void {
    for (const sign of this.sectorSigns) {
      sign.container.destroy();
    }
    this.sectorSigns = [];
    this.sectorSignDistAccum = 0;
  }

  public resetMeters(): void {
    this.nextSectorSignMeters = 50;
  }

  public emitSteamAt(x: number, y: number, count = 3): void {
    this.steamPuffs.emitParticleAt(Math.round(x), Math.round(y), count);
  }

  public emitRailSparksAt(x: number, y: number, count = 4): void {
    this.railSparks.emitParticleAt(Math.round(x), Math.round(y), count);
  }

  public update(params: ConvoyDecorUpdateParams): void {
    const {
      now,
      dt,
      speedFactor,
      sector,
      sectorProgress,
      trackElevY,
      homeX,
      homeWidth,
      homeRailY,
      homeSurgeVel,
      boss,
      bossStartedAt,
      enraged,
      allowSignSpawn,
    } = params;

    this.rumble *= Math.exp(-(dt * 1000) / 420);

    // 1. Progressive narrative sector tinting across backdrop, chasm arches, rails, and haze
    const atmo = convoyAtmosphereTint(sector, sectorProgress, boss);
    const bossAlertPulse = enraged && now % 1200 < 150;
    const isHotZone = sector === 2 || boss;
    this.far.setTint(bossAlertPulse ? 0xff6244 : atmo.farTint);
    this.near.setTint(bossAlertPulse ? 0xff7a5c : atmo.nearTint);
    this.railEnemyTile.setTint(atmo.railTint);

    // 2. Far chasm masonry viaduct arches + boiler silos + distant passing freight train
    const archTint = bossAlertPulse ? 0xa65044 : isHotZone ? 0x7c5a52 : 0x5c6e7e;
    this.viaductArches
      .setTint(archTint)
      .setY(102 + Math.round(trackElevY * 0.22));
    this.viaductArches.tilePositionX = Math.floor(now * 0.046 * speedFactor);

    const siloDx = 38 * speedFactor * dt;
    const siloTint = isHotZone ? 0x946256 : 0x566876;
    const furnaceTint = isHotZone ? 0xff4d1a : 0xf59e0b;
    for (const silo of this.bgSilos) {
      silo.x -= siloDx;
      if (silo.x < -72) silo.x += 640;
      const sy = HEIGHT - 14 + Math.round(trackElevY * 0.18);
      silo.image.setPosition(Math.round(silo.x), sy).setTint(siloTint);
      silo.furnaceGlow
        .setPosition(Math.round(silo.x), sy - 52)
        .setTint(furnaceTint)
        .setAlpha((isHotZone ? 0.42 : 0.24) + 0.12 * Math.sin(now / 150 + silo.x * 0.04));
    }

    this.bgTrainRail.tilePositionX = Math.floor(now * 0.052 * speedFactor);
    this.bgTrainRail.setY(136 + Math.round(trackElevY * 0.25));
    this.bgTrainX -= (155 + 45 * speedFactor) * dt;
    if (this.bgTrainX < -340) {
      this.bgTrainX = WIDTH + 220;
    }
    const trainY = 138 + Math.round(trackElevY * 0.25 + (Math.floor(now / 180) % 2 === 0 ? 0 : -1));
    this.bgTrain.setPosition(Math.round(this.bgTrainX), trainY).setTint(isHotZone ? 0xb48476 : 0x7c92a2);
    this.bgTrainHeadlamp
      .setPosition(Math.round(this.bgTrainX - 18), trainY - 18)
      .setAlpha(0.32 + 0.12 * Math.sin(now / 110));

    // 3. Mid-far animated machinery: backlit ventilation fans, rotating winch gears & substation
    const fanDx = 68 * speedFactor * dt;
    const fanGlowColor = isHotZone ? 0xff5a22 : 0x38bdf8;
    const midTint = isHotZone ? 0x866862 : 0x647686;
    for (const fan of this.fans) {
      fan.x -= fanDx;
      if (fan.x < -64) fan.x += 760;
      const fy = 104 + Math.round(trackElevY * 0.32);
      fan.sprite.setPosition(Math.round(fan.x), fy).setTint(midTint);
      fan.backGlow
        .setPosition(Math.round(fan.x), fy)
        .setTint(fanGlowColor)
        .setAlpha((isHotZone ? 0.34 : 0.2) + 0.08 * Math.sin(now / 210 + fan.x));
    }

    const gearDx = 76 * speedFactor * dt;
    for (const pair of this.gearPairs) {
      pair.x -= gearDx;
      if (pair.x < -90) pair.x += 840;
      const gy = 162 + Math.round(trackElevY * 0.38);
      pair.big
        .setPosition(Math.round(pair.x), gy)
        .setRotation(now * 0.00072 * speedFactor)
        .setTint(isHotZone ? 0x866058 : 0x5c5454);
      pair.small
        .setPosition(Math.round(pair.x + 54), gy - 28)
        .setRotation(-now * 0.00128 * speedFactor)
        .setTint(isHotZone ? 0x946c60 : 0x6a605e);
    }

    const enemyOffset = Math.round(trackElevY * 0.65);
    const subDx = 88 * speedFactor * dt;
    for (const sub of this.substations) {
      sub.x -= subDx;
      if (sub.x < -64) sub.x += 580;
      sub.image
        .setPosition(Math.round(sub.x), ENEMY_RAIL_Y + enemyOffset + 6)
        .setTint(midTint);
    }

    // 4. Overhead sagging catenary cables & midground steel tunnel gantries
    this.catenary.tilePositionX = Math.floor(now * 0.11 * speedFactor);
    this.catenary.setY(6 + Math.round(trackElevY * 0.25)).setTint(midTint);

    const gantryDx = 112 * speedFactor * dt;
    for (const gantry of this.gantries) {
      gantry.x -= gantryDx;
      if (gantry.x < -64) gantry.x += 580;
      gantry.image
        .setPosition(Math.round(gantry.x), Math.round(trackElevY * 0.28))
        .setTint(midTint);
    }

    // 5. Atmospheric haze ribbon
    this.haze
      .setTint(atmo.hazeTint)
      .setAlpha(atmo.hazeAlpha + 0.06 * Math.sin(now / 380));
    this.haze.tilePositionX = Math.floor(now * 0.09 * speedFactor);
    this.haze.y = HEIGHT - 84 + Math.round(trackElevY * 0.45 + Math.sin(now / 420) * 2);

    // 6. Animated railway semaphores along the upper viaduct
    const semaDx = 132 * speedFactor * dt;
    for (const sema of this.semaphores) {
      sema.x -= semaDx;
      if (sema.x < -48) sema.x += 560;
      const sy = ENEMY_RAIL_Y + enemyOffset + 4;
      sema.sprite.setPosition(Math.round(sema.x), sy);
      const topActive = Math.floor(now / 500) % 2 === 0;
      sema.glow
        .setPosition(Math.round(sema.x), sy - (topActive ? 51 : 39))
        .setTint(topActive ? 0xef4444 : 0xfacc15)
        .setAlpha(0.42 + 0.16 * Math.sin(now / 120 + sema.x));
    }

    // 7. Swaying overhead tunnel cage-lamps + volumetric light shafts + ordered-dithered halos
    const lampDx = 104 * speedFactor * dt;
    for (const lamp of this.lamps) {
      lamp.x -= lampDx;
      if (lamp.x < -68) lamp.x += 576;
      const swing =
        Math.sin(now / 580 + lamp.x * 0.025) * 0.065 +
        Math.sin(now / 82) * this.rumble * 0.18 +
        (homeSurgeVel < 0 ? 0.06 : homeSurgeVel > 0 ? -0.04 : 0);
      const ly = 6 + Math.round(trackElevY * 0.3);
      lamp.fixture.setPosition(Math.round(lamp.x), ly).setRotation(swing);
      const gx = lamp.x - 48 * Math.sin(swing);
      const alertBlink = (boss || enraged) && Math.sin(now / 210 + lamp.x) > 0.45;
      const lampColor = alertBlink ? 0xff2a14 : atmo.lampTint;
      lamp.shaft
        .setPosition(Math.round(gx), ly + 50)
        .setRotation(swing * 1.45)
        .setTint(lampColor)
        .setAlpha(alertBlink ? 0.38 : 0.24 + 0.06 * Math.sin(now / 220 + lamp.x));
      lamp.glow
        .setPosition(Math.round(gx), ly + 56)
        .setTint(lampColor)
        .setAlpha(alertBlink ? 0.64 : 0.36 + 0.1 * Math.sin(now / 180 + lamp.x));
    }

    // 8. Hanging industrial sector signs
    const signDx = SECTOR_SIGN_SCROLL_SPEED * speedFactor * dt;
    const parallaxY = Math.round(trackElevY * 0.35);
    this.sectorSigns = this.sectorSigns.filter((sign) => {
      sign.x -= signDx;
      if (sign.x < -140) {
        sign.container.destroy();
        return false;
      }
      sign.container.setPosition(Math.round(sign.x), parallaxY);
      return true;
    });
    if (allowSignSpawn) {
      this.sectorSignDistAccum += signDx;
      if (this.sectorSignDistAccum >= SECTOR_SIGN_SPACING_PX) {
        this.sectorSignDistAccum -= SECTOR_SIGN_SPACING_PX;
        this.spawnSectorSign(WIDTH + 90, sector, sectorProgress, boss, trackElevY);
      }
    }

    // 9. Fast foreground tunnel pillar parallax
    if (this.fgPillar.visible) {
      const speedMult = boss ? 1.25 : sector === 2 ? 1.15 : 1.0;
      this.fgPillarX -= 320 * speedMult * dt;
      if (this.fgPillarX < -120) {
        this.fgPillarX = WIDTH + Phaser.Math.Between(240, 440);
      }
      this.fgPillar.setX(Math.round(this.fgPillarX));
    }

    // 10. Ambient tunnel speed motes, rising embers & substation exhaust steam plumes
    if (now >= this.nextAmbientAt) {
      this.nextAmbientAt = now + 95;
      this.speedMotes.emitParticleAt(WIDTH + 8, Phaser.Math.Between(36, 224), 1);

      if (isHotZone || now % 380 < 100) {
        this.embers.emitParticleAt(
          Phaser.Math.Between(120, WIDTH + 16),
          Phaser.Math.Between(180, HEIGHT - 10),
          isHotZone ? 2 : 1
        );
      }

      if (now % 900 < 120) {
        for (const sub of this.substations) {
          if (sub.x > 20 && sub.x < WIDTH - 10) {
            this.steamPuffs.emitParticleAt(
              Math.round(sub.x + 18),
              ENEMY_RAIL_Y + enemyOffset - 122,
              1
            );
          }
        }
      }
    }

    // 11. Wheel rail sparks + rhythmic rail-joint clack SFX
    const braking = homeSurgeVel < 0;
    const sparkInterval = braking ? 85 : 190;
    if (now >= this.nextWheelSparkAt) {
      this.nextWheelSparkAt = now + sparkInterval;
      const wheelX =
        homeX + (Math.floor(now / sparkInterval) % 2 === 0 ? 20 : homeWidth - 20);
      if (wheelX >= 0 && wheelX <= WIDTH) {
        this.railSparks.emitParticleAt(wheelX, homeRailY - 1, braking ? 3 : 1);
      }
    }

    if (now >= this.nextClackAt) {
      this.nextClackAt = now + Math.round(920 / Math.max(0.8, speedFactor));
      soundManager.playConvoy('clack');
    }

    // 12. Locomotive chimney steam & Phase 2 boiler sparks
    if (bossStartedAt !== null && now >= this.nextSteamAt) {
      this.nextSteamAt = now + (enraged ? 125 : 205);
      const remaining = bossStartedAt + CONVOY_BOSS_CONFIG.entryMs - now;
      const progress = 1 - Phaser.Math.Clamp(remaining / CONVOY_BOSS_CONFIG.rollInMs, 0, 1);
      const locoX = CONVOY_BOSS_CONFIG.coreX + Math.round((1 - progress) * 235) - 116;
      const enemyRailY = ENEMY_RAIL_Y + enemyOffset;
      const stackX = locoX + 192;
      const stackY = enemyRailY - 74;
      if (stackX < WIDTH + 16) {
        this.steamPuffs.emitParticleAt(stackX, stackY, enraged ? 2 : 1);
        if (enraged) {
          this.railSparks.emitParticleAt(
            CONVOY_BOSS_CONFIG.coreX + Phaser.Math.Between(-24, 38),
            enemyRailY - Phaser.Math.Between(22, 48),
            2
          );
        }
      }
    }
  }
}
