import Phaser from 'phaser';
import {
  ANIM_KEYS,
  ASSET_KEYS,
  getPlayerAnimKey,
  isRealAssetLoaded,
  type PlayerAnimState,
} from '../config/assets';
import { STAGE_4 } from '../config/abyss';
import {
  DEFAULT_CHARACTER_ID,
  getCharacterConfig,
  getCharacterWeaponSheetKey,
  type CharacterId,
} from '../config/characters';
import {
  ALLY_CONFIG,
  CAMERA_CONFIG,
  CRATE_CONFIG,
  DEPTHS,
  GAME_CONFIG,
  HUD_EVENTS,
  PLAYER_CONFIG,
  SCENE_KEYS,
  TEXTURE_KEYS,
  getCrateHitDamage,
} from '../config/constants';
import { CONVOY_BOSS_CONFIG } from '../config/convoy';
import type { CarryOverState, GameSceneInitData } from '../config/levels';
import {
  WEAPONS,
  type BossHpSnapshot,
  type BossWarningPayload,
  type HudSnapshot,
  type StageClearSnapshot,
  type WeaponId,
} from '../config/weapons';
import { AllyNpc } from '../entities/AllyNpc';
import {
  deckFireState,
  guardDealsContactDamage,
  isLocomotiveCoreCrit,
  planLocomotiveStrike,
  safeConvoyKnockbackX,
} from '../systems/convoyBossPattern';
import { ConvoyCombat, INCENDIARY_BURN_MS, type ConvoyEvent } from '../systems/convoyCombat';
import { ConvoyDecor } from '../systems/ConvoyDecor';
import { ConvoyEquipment } from '../systems/ConvoyEquipment';
import {
  BOARDING_MS,
  CONVOY_RAIL_Y,
  ENEMY_RAIL_Y,
  GUARD_BOARD_MS,
  JET_DROP_MS,
  JET_EXIT_MS,
  JET_FLIGHT_PATTERNS,
  REINFORCEMENT_RAIL_Y,
  getConvoyDecks,
  getConvoyGuardApproach,
  getConvoyJetApproach,
  type ConvoyDeck,
  type ConvoyDeckId,
  type JetFlightPattern,
} from '../systems/convoyMotion';
import { GameClock } from '../systems/GameClock';
import { highScoreManager } from '../systems/HighScoreManager';
import { inputManager } from '../systems/InputManager';
import { createPixelText } from '../systems/PixelFont';
import {
  canPersistScoreForMode,
  resolveRunMode,
  submitScoreForMode,
} from '../systems/runMode';
import { soundManager } from '../systems/SoundManager';
import { buildStageTally } from '../systems/stageTally';
import { computeTimeBonus, getElapsedSeconds } from '../systems/stageTime';
import {
  createWeaponInventory,
  depleteActiveWeapon,
  pickUpWeapon,
  type WeaponInventory,
} from '../systems/weaponStash';
import { touchControls } from '../ui/TouchControls';
import { spawnExplosionSprite, spawnMuzzleFlash } from '../utils/combatEffects';
import { createHangingSectorSign } from '../utils/sectorSign';
import { drawRappelRope, safePlay } from '../utils/spriteHelpers';

export const CONVOY_SCENE_KEY = SCENE_KEYS.CONVOY;

export interface ConvoySceneInitData {
  characterId?: CharacterId;
  carryOverState?: CarryOverState;
  practice?: boolean;
}

const WIDTH = GAME_CONFIG.WIDTH;
const HEIGHT = GAME_CONFIG.HEIGHT;
const STAGE_LABEL = CONVOY_BOSS_CONFIG.stageLabel;
const BOSS_NAME = CONVOY_BOSS_CONFIG.bossName;
const BOSS_SCORE = CONVOY_BOSS_CONFIG.bossScore;
const CORE_X = CONVOY_BOSS_CONFIG.coreX;
const CORE_BASE_Y = ENEMY_RAIL_Y - CONVOY_BOSS_CONFIG.coreBaseOffsetY;
const LOCOMOTIVE_ROLL_IN_MS = CONVOY_BOSS_CONFIG.rollInMs;
const LOCOMOTIVE_ENTRY_MS = CONVOY_BOSS_CONFIG.entryMs;
const MIN_BOARDING_BEFORE_EARLY_BOSS_MS = 7_500;
const SCREEN_JUMP_OUT_MS = 680;
const SCREEN_JUMP_TOTAL_MS = 1_420;
const SUPPLY_TOSS_MS = 470;
const SUPPORT_ARRIVAL_MS = 800;
const SUPPORT_EXIT_MS = 600;
const SUPPORT_START_X = -54;
const SUPPORT_STOP_X = 64;
const SUPPORT_WEAPON_DROP_CHANCE = 0.15;
const DECK_FIRE_FRAME_COUNT = 6;
const DECK_FIRE_FRAME_MS = 84;

type SupplyKind = Exclude<WeaponId, 'PISTOL'> | 'BOMB';
type Spawn = Extract<ConvoyEvent, { type: 'spawn' }>;
type Hazard = Extract<ConvoyEvent, { type: 'telegraph' }>;

interface Guard {
  kind: Spawn['kind'];
  sprite: Phaser.GameObjects.Sprite;
  hp: number;
  nextShot: number;
  retireAt: number;
  enteredAt: number;
  dropX: number;
  landed: boolean;
  carrierDetached: boolean;
  patrolOffset: number;
  patrolDir: -1 | 1;
  flashUntil: number;
  hitFlashUntil: number;
  stunnedUntil: number;
  flightPattern?: JetFlightPattern;
  carrier?: Phaser.GameObjects.Image;
  side: Spawn['side'] | 'rescue' | 'guard';
}

interface Shot {
  sprite: Phaser.GameObjects.Sprite;
  vx: number;
  vy: number;
  expires: number;
  damage: number;
  radius: number;
  hostile: boolean;
  grenade?: boolean;
  direction?: 1 | -1;
  weapon?: (typeof WEAPONS)[keyof typeof WEAPONS];
  hitGuards?: Set<Guard>;
  hitCrate?: boolean;
  nextSmokeAt?: number;
}

interface SupplyDrop {
  sprite: Phaser.GameObjects.Sprite;
  kind: SupplyKind;
  deck: ConvoyDeckId;
  deckOffsetX: number;
  spawnedAt: number;
  from?: { x: number; y: number };
}

interface WagonCrate {
  sprite: Phaser.GameObjects.Image;
  deck: ConvoyDeckId;
  offsetX: number;
  hp: number;
  drop: 'BOMB' | 'ROCKET';
}

interface PassingAllyCart {
  cart?: Phaser.GameObjects.Image;
  ally: AllyNpc;
  x: number;
  vx: number;
  freed: boolean;
}

interface ScreenTransition {
  readonly targetSector: 2 | 3;
  readonly startedAt: number;
  switched: boolean;
}

interface ActiveWarning extends Hazard {
  readonly deck: ConvoyDeckId;
  readonly offset: number;
  readonly droppedAt: number;
  readonly startY: number;
  readonly sprite: Phaser.GameObjects.Sprite;
}

function guardMuzzle(guard: Guard): { x: number; y: number } {
  const { sprite, kind } = guard;
  const facing = sprite.flipX ? -1 : 1;
  return {
    x: sprite.x + facing * (kind === 'shield' ? 22 : 20),
    y: sprite.y - (kind === 'shield' ? 33 : 27),
  };
}

export class ConvoyScene extends Phaser.Scene {
  private settings: ConvoySceneInitData = {};
  private readonly clock = new GameClock();
  private combat!: ConvoyCombat;
  private decor!: ConvoyDecor;
  private equipment!: ConvoyEquipment;
  private decks!: ConvoyDeck[];
  private inventory!: WeaponInventory;
  private char = getCharacterConfig(DEFAULT_CHARACTER_ID);

  private deck: ConvoyDeckId = 'home';
  private grounded = true;
  private crouched = false;
  private playerX = 95;
  private playerY = 210;
  private playerVY = 0;
  private facing: -1 | 1 = 1;
  private jumpBufferUntil = -Infinity;
  private dropThroughUntil = -Infinity;
  private wasDownHeld = false;
  private lastDownTapAt = -Infinity;
  private protectedUntil = 0;
  private hurtFlashUntil = 0;
  private nextShot = 0;
  private firingUntil = 0;
  private meleeAnimUntil = 0;
  private hitstopRemainingMs = 0;

  // Dynamic track elevation, cart surge & screen-jump transition state
  private sector: 1 | 2 | 3 = 1;
  private sectorStartedAt = 0;
  private screenTransition: ScreenTransition | null = null;
  private transitionOffsetX = 0;
  private trackElevY = 0;
  private homeSurgeX = 0;
  private homeSurgeVel = 0;
  private railBumpY = 0;
  private wipeOverlay!: Phaser.GameObjects.Rectangle;

  private bombs: number = PLAYER_CONFIG.INITIAL_BOMBS;
  private lives: number = PLAYER_CONFIG.INITIAL_LIVES;
  private credits: number = GAME_CONFIG.INITIAL_CREDITS;
  private score = 0;
  private startScore = 0;
  private killsScore = 0;
  private killsCount = 0;
  private otherScore = 0;
  private rescued = 0;
  private lastSeconds = -1;

  private state: 'play' | 'continue' | 'over' | 'win' = 'play';
  private manualPause = false;
  private portraitPause = false;
  private boss = false;
  private bossStartedAt: number | null = null;
  private boardingStartedAt: number | null = null;
  private openVisual = false;
  private coreHitFlashUntil = 0;
  private lastCritCalloutAt = -Infinity;
  private passingAllySpawned = false;
  private passingAlly: PassingAllyCart | null = null;

  private captive: AllyNpc | null = null;
  private wagonCrate: WagonCrate | null = null;
  private jetSpawnCount = 0;
  private guards: Guard[] = [];
  private shots: Shot[] = [];
  private supplyDrops: SupplyDrop[] = [];
  private warnings = new Map<number, ActiveWarning>();
  private deckFire: {
    startedAt: number;
    extinguishedAt: number | null;
    nextEmbersAt: number;
    flames: Phaser.GameObjects.Sprite[];
  } | null = null;
  private deckFireSuppressedUntil = -Infinity;
  private emptyCarriers: {
    x: number;
    exitX: number;
    departedAt: number;
    sprite?: Phaser.GameObjects.Image;
    onEnemyRail?: boolean;
  }[] = [];
  private lastGrenade = -Infinity;

  // Parallax, 16-bit tiled rails & animated rolling stock
  private far!: Phaser.GameObjects.TileSprite;
  private near!: Phaser.GameObjects.TileSprite;
  private railReinforceTile!: Phaser.GameObjects.TileSprite;
  private railEnemyTile!: Phaser.GameObjects.TileSprite;
  private railMainTile!: Phaser.GameObjects.TileSprite;
  private fx!: Phaser.GameObjects.Graphics;
  private cartArt = new Map<'home' | 'rescue' | 'guard', Phaser.GameObjects.Sprite>();
  private locomotiveSprite: Phaser.GameObjects.Sprite | null = null;
  private boardArrow!: Phaser.GameObjects.Image;
  private hero!: Phaser.GameObjects.Sprite;

  private sparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private shieldSparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private laserSparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private smokeEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private debrisEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor() {
    super(CONVOY_SCENE_KEY);
  }

  public init(data: ConvoySceneInitData = {}): void {
    this.settings = {
      ...data,
      carryOverState: data.carryOverState ? { ...data.carryOverState } : undefined,
    };
  }

  public create(): void {
    const carry = this.settings.carryOverState;
    this.char = getCharacterConfig(this.settings.characterId ?? carry?.characterId);
    this.clock.reset();
    this.combat = new ConvoyCombat();
    this.sector = 1;
    this.sectorStartedAt = 0;
    this.screenTransition = null;
    this.transitionOffsetX = 0;
    this.trackElevY = 0;
    this.homeSurgeX = 0;
    this.homeSurgeVel = 0;
    this.railBumpY = 0;
    this.decks = this.computeDynamicDecks(0, null, null);
    this.inventory = createWeaponInventory({
      id: carry?.weaponId ?? 'PISTOL',
      ammo: carry?.ammo ?? null,
    });
    this.inventory.stash = (carry?.weaponStash ?? []).map((slot) => ({ ...slot }));
    this.lives = carry?.lives ?? PLAYER_CONFIG.INITIAL_LIVES;
    this.credits = GAME_CONFIG.INITIAL_CREDITS;
    this.rescued = carry?.rescuedAllies ?? 0;
    this.startScore = carry?.score ?? 0;
    this.score = this.startScore;
    this.bombs = carry?.bombs ?? PLAYER_CONFIG.INITIAL_BOMBS;
    this.otherScore = 0;
    this.killsScore = 0;
    this.killsCount = 0;
    this.lastSeconds = -1;
    this.nextShot = 0;
    this.lastGrenade = -Infinity;
    this.jumpBufferUntil = -Infinity;
    this.dropThroughUntil = -Infinity;
    this.wasDownHeld = false;
    this.lastDownTapAt = -Infinity;
    this.firingUntil = 0;
    this.meleeAnimUntil = 0;
    this.hurtFlashUntil = 0;
    this.coreHitFlashUntil = 0;
    this.lastCritCalloutAt = -Infinity;
    this.hitstopRemainingMs = 0;
    this.passingAllySpawned = false;
    this.passingAlly = null;
    this.manualPause = false;
    this.portraitPause = false;
    this.boss = false;
    this.bossStartedAt = null;
    this.boardingStartedAt = null;
    this.openVisual = false;
    this.state = 'play';
    this.facing = 1;
    this.jetSpawnCount = 0;
    this.guards = [];
    this.shots = [];
    this.supplyDrops = [];
    this.wagonCrate = null;
    this.deckFireSuppressedUntil = -Infinity;
    this.clearWarnings();
    this.emptyCarriers = [];
    this.cartArt.clear();
    this.locomotiveSprite = null;
    this.tweens.timeScale = 1;
    this.time.paused = false;
    this.returnToCart(0);

    // Parallax tunnel backgrounds
    const bgFar = this.textures.exists(ASSET_KEYS.S3_BG_FAR)
      ? ASSET_KEYS.S3_BG_FAR
      : ASSET_KEYS.S1_BG_FAR;
    const bgNear = this.textures.exists(ASSET_KEYS.S3_BG_NEAR)
      ? ASSET_KEYS.S3_BG_NEAR
      : ASSET_KEYS.S1_BG_MID;
    this.far = this.add.tileSprite(0, 0, WIDTH, HEIGHT, bgFar).setOrigin(0).setDepth(DEPTHS.BG_FAR);
    this.near = this.add.tileSprite(0, 0, WIDTH, HEIGHT, bgNear).setOrigin(0).setDepth(DEPTHS.BG_MID);

    // 16-bit tiled steel rails & viaduct beds
    const upperKey = isRealAssetLoaded(ASSET_KEYS.CONVOY_RAIL_UPPER)
      ? ASSET_KEYS.CONVOY_RAIL_UPPER
      : TEXTURE_KEYS.PLATFORM_TILE;
    const mainKey = isRealAssetLoaded(ASSET_KEYS.CONVOY_RAIL_MAIN)
      ? ASSET_KEYS.CONVOY_RAIL_MAIN
      : TEXTURE_KEYS.GROUND_TILE;

    this.railReinforceTile = this.add
      .tileSprite(0, REINFORCEMENT_RAIL_Y, WIDTH, 18, upperKey)
      .setOrigin(0, 0)
      .setDepth(DEPTHS.PLATFORMS - 4)
      .setTint(0xb4b8c4);
    this.railEnemyTile = this.add
      .tileSprite(0, ENEMY_RAIL_Y, WIDTH, 18, upperKey)
      .setOrigin(0, 0)
      .setDepth(DEPTHS.PLATFORMS - 3);
    this.railMainTile = this.add
      .tileSprite(0, CONVOY_RAIL_Y, WIDTH, 36, mainKey)
      .setOrigin(0, 0)
      .setDepth(DEPTHS.PLATFORMS - 1);

    // Living railway tunnel decor controller (native haze, swaying lamps, gantries, semaphores)
    this.decor = new ConvoyDecor(
      this,
      this.far,
      this.near,
      this.railEnemyTile,
      (x, opts) => createHangingSectorSign(this, x, opts),
      'LOCOMOTIVE ZONE'
    );
    this.decor.spawnSectorSign(340, 1, 0, false, 0);

    // Animated 16-bit rolling stock (spinning wheels & flickering lantern)
    const wagonSpecs: ReadonlyArray<{
      id: 'home' | 'rescue' | 'guard';
      sheetKey: string;
      fallbackKey: string;
      animKey: string;
    }> = [
      {
        id: 'home',
        sheetKey: ASSET_KEYS.CONVOY_CART_HOME_SHEET,
        fallbackKey: ASSET_KEYS.CONVOY_CART_HOME,
        animKey: ANIM_KEYS.CONVOY_CART_HOME_ROLL,
      },
      {
        id: 'rescue',
        sheetKey: ASSET_KEYS.CONVOY_WAGON_RESCUE_SHEET,
        fallbackKey: ASSET_KEYS.CONVOY_WAGON_RESCUE,
        animKey: ANIM_KEYS.CONVOY_WAGON_RESCUE_ROLL,
      },
      {
        id: 'guard',
        sheetKey: ASSET_KEYS.CONVOY_WAGON_GUARD_SHEET,
        fallbackKey: ASSET_KEYS.CONVOY_WAGON_GUARD,
        animKey: ANIM_KEYS.CONVOY_WAGON_GUARD_ROLL,
      },
    ];
    for (const spec of wagonSpecs) {
      const useSheet = isRealAssetLoaded(spec.sheetKey) && this.textures.exists(spec.sheetKey);
      const texKey = useSheet ? spec.sheetKey : spec.fallbackKey;
      if (this.textures.exists(texKey)) {
        const sprite = this.add
          .sprite(0, CONVOY_RAIL_Y, texKey)
          .setOrigin(0, 1)
          .setDepth(DEPTHS.PLATFORMS);
        if (useSheet) safePlay(sprite, spec.animKey);
        this.cartArt.set(spec.id, sprite);
      }
    }

    // Animated 16-frame ARMORED LOCOMOTIVE boss sprite (Phase 1 intact + Phase 2 damaged)
    const useLocoSheet =
      isRealAssetLoaded(ASSET_KEYS.CONVOY_LOCOMOTIVE_SHEET) &&
      this.textures.exists(ASSET_KEYS.CONVOY_LOCOMOTIVE_SHEET);
    const locoKey = useLocoSheet
      ? ASSET_KEYS.CONVOY_LOCOMOTIVE_SHEET
      : ASSET_KEYS.CONVOY_LOCOMOTIVE_CLOSED;
    if (this.textures.exists(locoKey)) {
      this.locomotiveSprite = this.add
        .sprite(WIDTH + 120, ENEMY_RAIL_Y, locoKey)
        .setOrigin(0, 1)
        .setDepth(DEPTHS.PLATFORMS)
        .setVisible(false);
      if (useLocoSheet) safePlay(this.locomotiveSprite, ANIM_KEYS.CONVOY_LOCO_CLOSED);
    }

    // Pixel-art boarding indicator arrow (zero boxy placeholders)
    this.boardArrow = this.add
      .image(0, 0, ASSET_KEYS.CONVOY_BOARD_ARROW)
      .setDepth(DEPTHS.FLOATING_TEXT - 2)
      .setVisible(false);

    this.fx = this.add.graphics().setDepth(DEPTHS.FX - 2);
    this.createParticleEmitters();

    // Interactive tactical props, 5 optional Signal Relays (1UP!), steam valve & bottom fascia hints
    this.equipment = new ConvoyEquipment(this, {
      text: (x, y, message, color) => this.spawnFloatingText(x, y, message, color),
      award: (points, extraLife) => {
        this.otherScore += points;
        this.score += points;
        if (extraLife) this.lives += 1;
        this.emitHud();
      },
      blastGuards: (x, y, radius, damage, bonusTag, bonusScore) =>
        this.blastGuardsFromProp(x, y, radius, damage, bonusTag, bonusScore, this.clock.now),
      stunGuards: (x, y, radius, stunMs) =>
        this.stunGuardsInRadius(x, y, radius, stunMs, this.clock.now),
      extinguishDeckFire: (suppressMs) => this.extinguishDeckFire(suppressMs, this.clock.now),
      explode: (x, y, radius, heavy) => this.explode(x, y, radius, heavy),
      emitSteam: (x, y, count) => this.decor.emitSteamAt(x, y, count),
    });

    // Tunnel transition fade overlay
    this.wipeOverlay = this.add
      .rectangle(0, 0, WIDTH, HEIGHT, 0x05070c, 0)
      .setOrigin(0)
      .setDepth(DEPTHS.FLOATING_TEXT + 5);

    this.hero = this.add
      .sprite(this.playerX, this.playerY, this.playerTexture())
      .setOrigin(0.5, 1)
      .setDepth(DEPTHS.PLAYER);

    this.captive = new AllyNpc(this, this.decks[2].x + 56, this.decks[2].y, 'SHOTGUN', {
      onRescued: (ally) => {
        const wagon = this.decks[2];
        this.spawnSupplyDrop('SHOTGUN', 'guard', ally.x - wagon.x, this.clock.now);
        this.extractAlly(ally);
      },
    });
    (this.captive.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    this.captive.setDepth(DEPTHS.ALLIES);

    inputManager.attachScene(this);
    inputManager.reset();
    this.bindHud();
    this.setupDebugKeys();

    document.documentElement.dataset.scene = CONVOY_SCENE_KEY;
    document.documentElement.dataset.stage = '3';
    document.documentElement.dataset.bossArena = 'false';
    if (this.settings.practice) document.documentElement.dataset.practice = 'true';
    else delete document.documentElement.dataset.practice;
    touchControls.setGameplayVisible(true);
    this.portraitPause = touchControls.isPortraitLocked();

    soundManager.bindAutoUnlock();
    soundManager.playMusic('stage3');
    this.cameras.main.fadeIn(320, 0, 0, 0);
    this.spawnFloatingText(WIDTH / 2, 82, 'SECTOR 1 - TUNEL INDUSTRIAL', '#fde047');
    this.emitHud();
    this.render(0);
  }

  private createParticleEmitters(): void {
    this.sparkEmitter = this.add
      .particles(0, 0, TEXTURE_KEYS.PARTICLE_SPARK, {
        speed: { min: 45, max: 145 },
        angle: { min: 0, max: 360 },
        lifespan: { min: 140, max: 280 },
        scale: { start: 1.0, end: 0 },
        emitting: false,
      })
      .setDepth(DEPTHS.FX);

    this.shieldSparkEmitter = this.add
      .particles(0, 0, TEXTURE_KEYS.PARTICLE_SHIELD_SPARK, {
        speed: { min: 65, max: 165 },
        angle: { min: 0, max: 360 },
        lifespan: { min: 130, max: 240 },
        scale: { start: 1.1, end: 0 },
        emitting: false,
      })
      .setDepth(DEPTHS.FX);

    this.laserSparkEmitter = this.add
      .particles(0, 0, TEXTURE_KEYS.PARTICLE_LASER_SPARK, {
        speed: { min: 55, max: 155 },
        angle: { min: 0, max: 360 },
        lifespan: { min: 120, max: 220 },
        scale: { start: 1.0, end: 0 },
        blendMode: Phaser.BlendModes.ADD,
        emitting: false,
      })
      .setDepth(DEPTHS.FX);

    this.smokeEmitter = this.add
      .particles(0, 0, TEXTURE_KEYS.PARTICLE_SMOKE, {
        speedX: { min: -75, max: -28 },
        speedY: { min: -36, max: -12 },
        lifespan: { min: 240, max: 480 },
        scale: { start: 0.9, end: 2.0 },
        alpha: { start: 0.55, end: 0 },
        emitting: false,
      })
      .setDepth(DEPTHS.FX - 3);

    this.debrisEmitter = this.add
      .particles(0, 0, TEXTURE_KEYS.DEBRIS_WOOD, {
        speed: { min: 55, max: 150 },
        angle: { min: 195, max: 345 },
        gravityY: 420,
        lifespan: { min: 280, max: 520 },
        rotate: { min: 0, max: 360 },
        emitting: false,
      })
      .setDepth(DEPTHS.FX);
  }

  /** Computes dynamic track elevation grades, accelerate/brake left-right cart surge, and rail bumps */
  private computeDynamicDecks(
    now: number,
    boardingElapsed: number | null,
    bossElapsed: number | null
  ): ConvoyDeck[] {
    const base = getConvoyDecks(boardingElapsed, bossElapsed);
    this.trackElevY = Math.round(Math.sin(now * 0.00045) * 8);

    const prevSurge = this.homeSurgeX;
    if (boardingElapsed === null) {
      const phase = (now * 0.00052) % (Math.PI * 2);
      const raw = 0.5 - 0.5 * Math.cos(phase) + 0.14 * Math.sin(phase * 2);
      const clamped = Phaser.Math.Clamp(raw, -0.06, 1.05);
      this.homeSurgeX = Math.round(clamped * 160);
    } else {
      this.homeSurgeX = Math.round(Math.sin(now * 0.00085) * 10);
    }
    this.homeSurgeVel = this.homeSurgeX - prevSurge;

    const jointPhase = (now % 920) / 920;
    this.railBumpY = jointPhase < 0.07 ? -1 : 0;

    return base.map((d) => {
      if (d.id === 'home') {
        return {
          ...d,
          x: d.x + this.homeSurgeX + this.transitionOffsetX,
          y: d.y + this.trackElevY + this.railBumpY,
          railY: d.railY + this.trackElevY,
        };
      }
      if (d.id === 'rescue' && bossElapsed !== null) {
        const jockey = Math.round(Math.sin(bossElapsed * 0.0009) * 8);
        return {
          ...d,
          x: 137 + jockey,
          y: d.y + Math.round(this.trackElevY * 0.65),
          railY: d.railY + Math.round(this.trackElevY * 0.65),
          aligned: true,
        };
      }
      return {
        ...d,
        y: d.y + Math.round(this.trackElevY * 0.65),
        railY: d.railY + Math.round(this.trackElevY * 0.65),
      };
    });
  }

  private getCoreY(): number {
    return CORE_BASE_Y + Math.round(this.trackElevY * 0.65);
  }

  private getSectorProgress(now: number): number {
    if (this.boss) return 1;
    return Phaser.Math.Clamp((now - this.sectorStartedAt) / 32_000, 0, 1);
  }

  public override update(_time: number, delta: number): void {
    if (this.manualPause || this.portraitPause) return;

    if (this.hitstopRemainingMs > 0) {
      this.hitstopRemainingMs = Math.max(0, this.hitstopRemainingMs - delta);
      if (this.hitstopRemainingMs <= 0) {
        this.tweens.timeScale = 1;
      }
      return;
    }

    if (this.state !== 'play') return;
    const frame = Math.min(delta, 40);
    const now = this.clock.advance(frame);
    const dt = frame / 1000;

    if (this.screenTransition) {
      this.updateScreenTransition(now, dt);
      return;
    }

    const sectorElapsed = now - this.sectorStartedAt;
    const sectorProgress = this.getSectorProgress(now);

    // Passing captive ally flatcar in Sector 1 and Sector 2
    if (
      (this.sector === 1 || this.sector === 2) &&
      !this.passingAllySpawned &&
      sectorElapsed >= 9_500
    ) {
      this.passingAllySpawned = true;
      this.spawnPassingAlly();
    }

    // Sector 1 cleared -> Screen Jump to Sector 2 (Boiler Tunnel)
    if (this.sector === 1 && this.combat.isSectorComplete() && this.guards.length === 0) {
      this.startScreenTransition(2, now);
      return;
    }

    // Sector 2 cleared -> Screen Jump to Sector 3 (Armored Convoy Boarding)
    if (this.sector === 2 && this.combat.isPursuitComplete() && this.guards.length === 0) {
      this.startScreenTransition(3, now);
      return;
    }

    const boardingElapsed =
      this.boardingStartedAt === null ? null : now - this.boardingStartedAt;

    // Sector 3 Boarding -> Armored Locomotive Boss
    const earlyBoardingDone =
      boardingElapsed !== null &&
      boardingElapsed >= MIN_BOARDING_BEFORE_EARLY_BOSS_MS &&
      this.guards.length === 0 &&
      Boolean(this.captive?.isRescued());
    if (
      this.sector === 3 &&
      !this.boss &&
      boardingElapsed !== null &&
      (boardingElapsed >= BOARDING_MS || earlyBoardingDone)
    ) {
      if (this.deck === 'guard') {
        const rescue = this.decks[1];
        this.deck = 'rescue';
        this.playerX = rescue.x + rescue.width - 20;
        this.playerY = rescue.y - 4;
        this.playerVY = -160;
        this.grounded = false;
        this.protectedUntil = Math.max(this.protectedUntil, now + 900);
      }
      this.beginLocomotive(now);
    }

    const prior = this.decks;
    this.decks = this.computeDynamicDecks(
      now,
      boardingElapsed,
      this.bossStartedAt === null ? null : now - this.bossStartedAt
    );

    const input = inputManager.poll();
    if (input.jumpJustPressed) {
      this.jumpBufferUntil = now + PLAYER_CONFIG.JUMP_BUFFER_MS;
    }

    this.movePlayer(input, prior, now, dt);
    this.crouched = this.grounded && input.down && !input.up;

    if (this.sector === 1 || this.sector === 2 || this.boss) {
      for (const event of this.combat.advance(now, sectorProgress, 0, this.playerX, this.guards.length)) {
        this.handleEvent(event, now);
      }
    }

    this.updateDeckFire(now);
    this.equipment.update(
      now,
      this.sector,
      sectorElapsed,
      this.decks,
      this.trackElevY,
      this.boss,
      this.boss && this.state === 'play'
    );
    this.updatePassingAlly(dt);
    this.updateCaptive();
    this.updateWagonCrate();
    this.updateSupplyDrops(now);
    this.updateGuards(now, dt);

    if (input.shoot && now >= this.nextShot) {
      this.shoot(input, now);
    }
    if (
      input.bombJustPressed &&
      this.bombs > 0 &&
      now - this.lastGrenade >= PLAYER_CONFIG.GRENADE_COOLDOWN_MS
    ) {
      this.throwBomb(now, input.up);
    }

    this.updateShots(now, dt);
    if (this.state !== 'play') return;

    const seconds = getElapsedSeconds(now);
    if (seconds !== this.lastSeconds) {
      this.lastSeconds = seconds;
      this.emitHud();
    }

    this.animateHero(input, now);
    const snap = this.combat.snapshot(now);
    this.decor.update({
      now,
      dt,
      speedFactor: this.getScrollSpeedFactor(),
      sector: this.sector,
      sectorProgress,
      trackElevY: this.trackElevY,
      homeX: this.decks[0].x,
      homeWidth: this.decks[0].width,
      homeRailY: this.decks[0].railY,
      homeSurgeVel: this.homeSurgeVel,
      boss: this.boss,
      bossStartedAt: this.bossStartedAt,
      enraged: snap.phase === 2,
      allowSignSpawn: true,
    });
    this.render(now);
  }

  private startScreenTransition(targetSector: 2 | 3, now: number): void {
    this.screenTransition = { targetSector, startedAt: now, switched: false };
    this.clearWarnings();
    for (const shot of this.shots) shot.sprite.destroy();
    this.shots = [];
    soundManager.playGoAlert();
    soundManager.playConvoy('brake');
    this.decor.shake();
    this.game.events.emit(HUD_EVENTS.GO_PROMPT);
    this.cameras.main.shake(140, 0.006);
  }

  private updateScreenTransition(now: number, dt: number): void {
    const tr = this.screenTransition!;
    const elapsed = now - tr.startedAt;

    if (elapsed < SCREEN_JUMP_OUT_MS) {
      const t = elapsed / SCREEN_JUMP_OUT_MS;
      const eased = t * t;
      this.transitionOffsetX = Math.round(eased * (WIDTH + 60));
      const alpha = Math.max(0, (t - 0.65) / 0.35);
      this.wipeOverlay.setAlpha(alpha * 0.92);
    } else if (!tr.switched) {
      tr.switched = true;
      this.sector = tr.targetSector;
      this.sectorStartedAt = now;
      this.passingAllySpawned = false;
      if (this.passingAlly) {
        this.passingAlly.cart?.destroy();
        if (this.passingAlly.ally.active && !this.passingAlly.freed) this.passingAlly.ally.destroy();
        this.passingAlly = null;
      }
      for (const drop of this.supplyDrops) drop.sprite.destroy();
      this.supplyDrops = [];
      this.clearCombatObjects();
      this.decor.clearSectorSigns();
      this.equipment.onSectorChanged(tr.targetSector, now);

      if (tr.targetSector === 2) {
        this.combat.startSector2(now);
      } else {
        this.beginBoarding(now);
      }
      this.decor.spawnSectorSign(WIDTH + 60, this.sector, 0, false, this.trackElevY);
      this.transitionOffsetX = -210;
    } else if (elapsed < SCREEN_JUMP_TOTAL_MS) {
      const t = (elapsed - SCREEN_JUMP_OUT_MS) / (SCREEN_JUMP_TOTAL_MS - SCREEN_JUMP_OUT_MS);
      const eased = 1 - (1 - t) * (1 - t);
      this.transitionOffsetX = Math.round(-210 * (1 - eased));
      this.wipeOverlay.setAlpha(Math.max(0, (1 - t * 2.2) * 0.92));
    } else {
      this.transitionOffsetX = 0;
      this.wipeOverlay.setAlpha(0);
      this.screenTransition = null;
      this.spawnFloatingText(
        WIDTH / 2,
        78,
        tr.targetSector === 2 ? 'SECTOR 2 - TUNEL DE CALDERAS' : 'SECTOR 3 - CONVOY BLINDADO',
        '#fde047'
      );
    }

    const boardingElapsed =
      this.boardingStartedAt === null ? null : now - this.boardingStartedAt;
    const prior = this.decks;
    this.decks = this.computeDynamicDecks(now, boardingElapsed, null);
    const home = this.decks[0];
    const prevHome = prior[0];
    this.deck = 'home';
    this.grounded = true;
    this.playerVY = 0;
    this.playerX = Phaser.Math.Clamp(
      this.playerX + (home.x - prevHome.x),
      home.x + 14,
      home.x + home.width - 14
    );
    this.playerY = home.y;

    this.animateHero(
      {
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        jumpJustPressed: false,
        shoot: false,
        bomb: false,
        bombJustPressed: false,
        pause: false,
        pauseJustPressed: false,
      },
      now
    );
    this.decor.update({
      now,
      dt,
      speedFactor: elapsed < SCREEN_JUMP_OUT_MS ? 2.6 : 1.4,
      sector: this.sector,
      sectorProgress: 0,
      trackElevY: this.trackElevY,
      homeX: home.x,
      homeWidth: home.width,
      homeRailY: home.railY,
      homeSurgeVel: this.homeSurgeVel,
      boss: false,
      bossStartedAt: null,
      enraged: false,
      allowSignSpawn: false,
    });
    this.render(now);
  }

  private spawnPassingAlly(): void {
    const startX = WIDTH + 48;
    const railY = ENEMY_RAIL_Y + Math.round(this.trackElevY * 0.65);
    const cart = isRealAssetLoaded(ASSET_KEYS.CONVOY_WAGON_RESCUE)
      ? this.add
          .image(startX, railY, ASSET_KEYS.CONVOY_WAGON_RESCUE)
          .setOrigin(0.5, 1)
          .setDepth(DEPTHS.PLATFORMS)
          .setScale(0.72, 1)
      : undefined;
    const reward =
      this.sector === 1
        ? Phaser.Utils.Array.GetRandom<SupplyKind>(['SHOTGUN', 'ROCKET', 'LASER'])
        : 'LASER';
    const ally = new AllyNpc(this, startX, railY - 11, reward, {
      onRescued: (rescuedAlly) => {
        const home = this.decks[0];
        const landingOffset = Phaser.Math.Clamp(rescuedAlly.x - home.x, 16, home.width - 16);
        this.spawnSupplyDrop(reward, 'home', landingOffset, this.clock.now, {
          x: rescuedAlly.x,
          y: rescuedAlly.y - 14,
        });
        this.extractAlly(rescuedAlly);
      },
    });
    (ally.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    ally.setDepth(DEPTHS.ALLIES);
    this.passingAlly = { cart, ally, x: startX, vx: -42, freed: false };
    this.spawnFloatingText(WIDTH - 86, railY - 48, 'ALLY PASSING!', '#fde047');
  }

  private updatePassingAlly(dt: number): void {
    if (!this.passingAlly) return;
    const p = this.passingAlly;
    p.x += p.vx * dt;
    const railY = ENEMY_RAIL_Y + Math.round(this.trackElevY * 0.65);
    p.cart?.setPosition(Math.round(p.x), railY);

    if (p.ally.active && !p.freed) {
      p.ally.setPosition(Math.round(p.x), railY - 11);
      (p.ally.body as Phaser.Physics.Arcade.Body).reset(p.ally.x, p.ally.y);
    }

    if (p.x < -70) {
      p.cart?.destroy();
      if (p.ally.active && !p.freed) p.ally.destroy();
      this.passingAlly = null;
    }
  }

  private extractAlly(ally: AllyNpc): void {
    this.rescued += 1;
    this.otherScore += ALLY_CONFIG.RESCUE_SCORE;
    this.score += ALLY_CONFIG.RESCUE_SCORE;
    soundManager.playAllyRescue();
    this.sparkEmitter.emitParticleAt(ally.x, ally.y - 20, 10);
    this.spawnFloatingText(ally.x, ally.y - 45, `RESCUE +${ALLY_CONFIG.RESCUE_SCORE}`, '#fde047');
    this.emitHud();

    const handOffsetX = 12;
    const handOffsetY = 43;
    const ropeX = Math.round(ally.x + handOffsetX);
    const rope = this.add.graphics().setDepth(DEPTHS.ALLIES - 1);
    const line = { y: 0 };
    this.tweens.add({
      targets: line,
      y: ally.y - handOffsetY,
      duration: 190,
      onUpdate: () => drawRappelRope(rope, ropeX, line.y),
      onComplete: () => {
        this.tweens.add({
          targets: ally,
          y: -10,
          duration: 950,
          ease: 'Quad.easeIn',
          onUpdate: () => drawRappelRope(rope, ropeX, ally.y - handOffsetY),
          onComplete: () => {
            rope.destroy();
            ally.destroy();
          },
        });
      },
    });
  }

  private beginBoarding(now: number): void {
    this.boardingStartedAt = now;
    this.spawnWagonDefenders(now);
    this.spawnWagonCrate();
    soundManager.playConvoy('coupling');
  }

  private spawnWagonDefenders(now: number): void {
    const rifleTex = this.textures.exists(ASSET_KEYS.RIFLEMAN_SHEET)
      ? ASSET_KEYS.RIFLEMAN_SHEET
      : TEXTURE_KEYS.ENEMY_RIFLEMAN;
    const rifleSprite = this.add
      .sprite(WIDTH + 50, ENEMY_RAIL_Y, rifleTex)
      .setOrigin(0.5, 1)
      .setDepth(DEPTHS.ENEMIES);
    safePlay(rifleSprite, ANIM_KEYS.RIFLEMAN_IDLE);
    this.guards.push({
      kind: 'rifleman',
      side: 'rescue',
      sprite: rifleSprite,
      hp: 3,
      dropX: 0,
      landed: true,
      carrierDetached: true,
      patrolOffset: 0,
      patrolDir: -1,
      flashUntil: 0,
      hitFlashUntil: 0,
      stunnedUntil: 0,
      enteredAt: now,
      nextShot: Infinity,
      retireAt: Infinity,
    });

    const shieldTex = this.textures.exists(ASSET_KEYS.TROOPER_SHEET)
      ? ASSET_KEYS.TROOPER_SHEET
      : TEXTURE_KEYS.ENEMY_SHIELD_TROOPER;
    const shieldSprite = this.add
      .sprite(WIDTH + 160, ENEMY_RAIL_Y, shieldTex)
      .setOrigin(0.5, 1)
      .setDepth(DEPTHS.ENEMIES);
    safePlay(shieldSprite, ANIM_KEYS.TROOPER_IDLE);
    this.guards.push({
      kind: 'shield',
      side: 'guard',
      sprite: shieldSprite,
      hp: 6,
      dropX: 0,
      landed: true,
      carrierDetached: true,
      patrolOffset: 0,
      patrolDir: 1,
      flashUntil: 0,
      hitFlashUntil: 0,
      stunnedUntil: 0,
      enteredAt: now,
      nextShot: Infinity,
      retireAt: Infinity,
    });
  }

  private spawnWagonCrate(): void {
    const tex = this.textures.exists(ASSET_KEYS.CRATE) ? ASSET_KEYS.CRATE : TEXTURE_KEYS.CRATE;
    const wagon = this.decks[1];
    const offsetX = 28;
    const sprite = this.add
      .image(wagon.x + offsetX, wagon.y - CRATE_CONFIG.HEIGHT / 2, tex)
      .setDepth(DEPTHS.CRATES);
    this.wagonCrate = {
      sprite,
      deck: 'rescue',
      offsetX,
      hp: CRATE_CONFIG.MAX_HP,
      drop: this.inventory.active.id === 'ROCKET' ? 'BOMB' : 'ROCKET',
    };
  }

  private updateWagonCrate(): void {
    if (!this.wagonCrate) return;
    const deck = this.decks.find((d) => d.id === this.wagonCrate!.deck);
    if (!deck) return;
    this.wagonCrate.sprite
      .setPosition(deck.x + this.wagonCrate.offsetX, deck.y - CRATE_CONFIG.HEIGHT / 2)
      .setVisible(deck.x < WIDTH);
  }

  private damageWagonCrate(damage: number, now: number): void {
    if (!this.wagonCrate) return;
    this.wagonCrate.hp -= damage;
    const { sprite, deck, offsetX, drop } = this.wagonCrate;
    this.debrisEmitter.emitParticleAt(sprite.x, sprite.y, 4);
    if (this.wagonCrate.hp > 0) {
      if (
        this.wagonCrate.hp <= Math.ceil(CRATE_CONFIG.MAX_HP / 2) &&
        this.textures.exists(ASSET_KEYS.CRATE_DAMAGED)
      ) {
        sprite.setTexture(ASSET_KEYS.CRATE_DAMAGED);
      }
      this.cameras.main.shake(
        CAMERA_CONFIG.CRATE_SHAKE_DURATION_MS,
        CAMERA_CONFIG.CRATE_SHAKE_INTENSITY
      );
      return;
    }

    const cx = sprite.x;
    const cy = sprite.y;
    sprite.destroy();
    this.wagonCrate = null;
    this.debrisEmitter.emitParticleAt(cx, cy, 10);
    soundManager.playExplosion(false);
    this.otherScore += CRATE_CONFIG.SCORE_VALUE;
    this.score += CRATE_CONFIG.SCORE_VALUE;
    this.spawnFloatingText(cx, cy - 14, `+${CRATE_CONFIG.SCORE_VALUE}`, '#fde047');
    this.spawnSupplyDrop(drop, deck, offsetX, now);
    this.emitHud();
  }

  private spawnSupplyDrop(
    kind: SupplyKind,
    deckId: ConvoyDeckId,
    offsetX: number,
    now: number,
    from?: { x: number; y: number }
  ): void {
    const deck = this.decks.find((item) => item.id === deckId)!;
    const x = from?.x ?? deck.x + offsetX;
    const y = from?.y ?? deck.y - 10;
    const frameMap: Record<SupplyKind, number> = { SHOTGUN: 0, ROCKET: 1, LASER: 2, BOMB: 3 };
    const fallbackMap: Record<SupplyKind, string> = {
      SHOTGUN: TEXTURE_KEYS.PICKUP_SHOTGUN,
      ROCKET: TEXTURE_KEYS.PICKUP_ROCKET,
      LASER: TEXTURE_KEYS.PICKUP_LASER,
      BOMB: TEXTURE_KEYS.PICKUP_BOMB,
    };
    const sprite = isRealAssetLoaded(ASSET_KEYS.PICKUP_SHEET)
      ? this.add.sprite(x, y, ASSET_KEYS.PICKUP_SHEET, frameMap[kind])
      : this.add.sprite(x, y, fallbackMap[kind]);
    sprite.setDepth(DEPTHS.PICKUPS);
    this.supplyDrops.push({ sprite, kind, deck: deckId, deckOffsetX: offsetX, spawnedAt: now, from });
  }

  private updateSupplyDrops(now: number): void {
    this.supplyDrops = this.supplyDrops.filter((drop) => {
      if (!drop.sprite.active) return false;
      const deck = this.decks.find((item) => item.id === drop.deck)!;
      const x = deck.x + drop.deckOffsetX;
      const y = deck.y - 10;
      const elapsed = now - drop.spawnedAt;
      if (drop.from && elapsed < SUPPLY_TOSS_MS) {
        const t = elapsed / SUPPLY_TOSS_MS;
        drop.sprite.setPosition(
          Math.round(Phaser.Math.Linear(drop.from.x, x, t)),
          Math.round(Phaser.Math.Linear(drop.from.y, y, t) - Math.sin(Math.PI * t) * 24)
        );
        return true;
      }

      drop.sprite.setPosition(Math.round(x), Math.round(y + Math.sin(elapsed * 0.008) * 2));
      if (Math.abs(this.playerX - x) >= 20 || Math.abs(this.playerY - 16 - y) >= 26) return true;

      soundManager.playPickup();
      this.sparkEmitter.emitParticleAt(x, y, 5);
      if (drop.kind === 'BOMB') {
        this.bombs += PLAYER_CONFIG.BOMB_PICKUP_AMOUNT;
        this.spawnFloatingText(x, y - 16, `BOMBS +${PLAYER_CONFIG.BOMB_PICKUP_AMOUNT}`, '#fb923c');
      } else {
        const weapon = WEAPONS[drop.kind];
        this.inventory = pickUpWeapon(this.inventory, weapon.id, weapon.defaultAmmo);
        this.spawnFloatingText(x, y - 16, `${weapon.shortLabel}!`, '#38bdf8');
      }
      drop.sprite.destroy();
      this.emitHud();
      return false;
    });
  }

  private movePlayer(
    input: ReturnType<typeof inputManager.poll>,
    prior: readonly ConvoyDeck[],
    now: number,
    dt: number
  ): void {
    const currentDeck = this.decks.find((item) => item.id === this.deck)!;
    const previousDeck = prior.find((item) => item.id === this.deck)!;
    const direction = Number(input.right) - Number(input.left);
    if (direction !== 0) this.facing = direction > 0 ? 1 : -1;

    const downJustPressed = input.down && !this.wasDownHeld;
    this.wasDownHeld = input.down;
    let triggerDoubleTapDrop = false;
    if (downJustPressed) {
      if (this.grounded && this.deck !== 'home' && now - this.lastDownTapAt <= 260) {
        triggerDoubleTapDrop = true;
        this.lastDownTapAt = -Infinity;
      } else {
        this.lastDownTapAt = now;
      }
    }

    const activeUpperDecks = this.decks.filter(
      (d) => d.id !== 'home' && d.x < WIDTH - 10 && !(this.boss && d.id === 'guard')
    );
    const hasUpperDecks = activeUpperDecks.length > 0;
    const maxAirX = this.boss
      ? CORE_X - 96
      : hasUpperDecks
        ? Math.min(WIDTH - 14, Math.max(...activeUpperDecks.map((d) => d.x + d.width - 8)))
        : this.decks[0].x + this.decks[0].width - 9;
    const minAirX = Math.max(12, this.decks[0].x + 9);

    if (this.grounded) {
      this.playerX += currentDeck.x - previousDeck.x;
      this.playerY = currentDeck.y;

      const wantsJump = now <= this.jumpBufferUntil;
      const wantsDrop =
        this.deck !== 'home' &&
        (triggerDoubleTapDrop || (wantsJump && input.down && !input.up));

      if (wantsDrop) {
        this.jumpBufferUntil = -Infinity;
        this.dropThroughUntil = now + 240;
        this.grounded = false;
        this.playerY += 4;
        this.playerVY = 75;
      } else if (wantsJump) {
        this.jumpBufferUntil = -Infinity;
        this.grounded = false;
        this.playerVY = -312;
      } else {
        const speed = input.down ? PLAYER_CONFIG.CROUCH_MOVE_SPEED : PLAYER_CONFIG.MOVE_SPEED;
        this.playerX += direction * speed * dt;

        if (this.deck === 'home') {
          this.playerX = Phaser.Math.Clamp(
            this.playerX,
            currentDeck.x + 9,
            currentDeck.x + currentDeck.width - 9
          );
          return;
        }

        if (
          this.playerX < currentDeck.x + 4 ||
          this.playerX > currentDeck.x + currentDeck.width - 4
        ) {
          this.grounded = false;
          this.playerVY = 20;
        } else {
          return;
        }
      }
    }

    this.playerX = Phaser.Math.Clamp(
      this.playerX + direction * (PLAYER_CONFIG.MOVE_SPEED + 15) * dt,
      minAirX,
      maxAirX
    );

    const beforeY = this.playerY;
    this.playerVY += (input.jump && this.playerVY < 0 ? 540 : 800) * dt;
    this.playerY += this.playerVY * dt;

    if (this.playerVY >= 0) {
      const candidates = [
        ...(now >= this.dropThroughUntil ? activeUpperDecks : []),
        this.decks[0],
      ];
      const landing = candidates.find(
        (d) =>
          this.playerX >= d.x + 2 &&
          this.playerX <= d.x + d.width - 2 &&
          beforeY <= d.y + 4 &&
          this.playerY >= d.y
      );
      if (landing) {
        this.deck = landing.id;
        this.playerY = landing.y;
        this.grounded = true;
        this.playerVY = 0;
        return;
      }
    }

    const home = this.decks[0];
    if (this.playerY >= home.y + 26) {
      this.deck = 'home';
      this.playerX = Phaser.Math.Clamp(this.playerX, home.x + 12, home.x + home.width - 12);
      this.playerY = home.y;
      this.grounded = true;
      this.playerVY = 0;
    }
  }

  private returnToCart(now: number): void {
    this.deck = 'home';
    this.grounded = true;
    this.crouched = false;
    this.playerX = this.decks[0].x + 63;
    this.playerY = this.decks[0].y;
    this.playerVY = 0;
    this.protectedUntil = now + 950;
  }

  private playerTexture(): string {
    const key = getCharacterWeaponSheetKey(this.char, this.inventory.active.id);
    return key && isRealAssetLoaded(key) && this.textures.exists(key)
      ? key
      : TEXTURE_KEYS.PLAYER_STAND;
  }

  private animateHero(input: ReturnType<typeof inputManager.poll>, now: number): void {
    const key = this.playerTexture();
    if (this.hero.texture.key !== key) this.hero.setTexture(key);

    const moving = input.left !== input.right;
    const state: PlayerAnimState =
      now < this.meleeAnimUntil
        ? 'melee'
        : this.grounded
          ? input.down && !input.up
            ? 'crouch'
            : input.up
              ? 'aim_up'
              : moving
                ? 'run'
                : now < this.firingUntil
                  ? 'shoot'
                  : 'idle'
          : input.up
            ? 'jump_up'
            : input.down
              ? 'jump_down'
              : 'jump';

    if (key !== TEXTURE_KEYS.PLAYER_STAND) {
      safePlay(this.hero, getPlayerAnimKey(key, state));
    }

    this.hero
      .setPosition(Math.round(this.playerX), Math.round(this.playerY))
      .setFlipX(this.facing === -1);

    if (now < this.hurtFlashUntil) {
      this.hero.setTintFill(0xffffff);
    } else {
      this.hero.clearTint();
    }

    if (now < this.protectedUntil) {
      const blinkOn = Math.floor(now / 75) % 2 === 0;
      this.hero.setAlpha(blinkOn ? 0.28 : 1);
    } else if (this.hero.alpha !== 1) {
      this.hero.setAlpha(1);
    }
  }

  private updateCaptive(): void {
    if (!this.captive?.active || this.captive.isRescued()) return;
    const captive = this.captive;
    const wagon = this.decks[2];
    captive.setVisible(wagon.x < WIDTH);
    captive.setPosition(wagon.x + 62, wagon.y);
    const body = captive.body as Phaser.Physics.Arcade.Body;
    body.reset(captive.x, captive.y);
    if (this.deck === 'guard' && this.grounded && Math.abs(this.playerX - captive.x) < 22) {
      captive.rescue(this.playerX, 'hoist');
    }
  }

  private beginLocomotive(now: number): void {
    this.boss = true;
    this.bossStartedAt = now;
    this.clearWarnings();
    this.clearCombatObjects();
    this.decor.clearSectorSigns();
    this.decor.spawnSectorSign(WIDTH + 50, 3, 1, true, this.trackElevY);
    this.equipment.onBossStarted(now);
    this.combat.startLocomotive(now + LOCOMOTIVE_ENTRY_MS, CORE_X);

    soundManager.playMusic('boss');
    soundManager.playBossWarning();
    soundManager.playConvoy('horn');
    this.decor.shake();
    this.cameras.main.shake(260, 0.01);

    const payload: BossWarningPayload = { name: BOSS_NAME };
    this.game.events.emit(HUD_EVENTS.BOSS_WARNING, payload);

    document.documentElement.dataset.bossArena = 'true';
    this.emitHud();
  }

  private handleEvent(event: ConvoyEvent, now: number): void {
    switch (event.type) {
      case 'spawn':
        this.spawnGuard(event, now);
        break;
      case 'telegraph': {
        const snap = this.combat.snapshot(now);
        const jet = !this.boss && this.guards.find((guard) => guard.kind === 'bombardier');
        const committed = planLocomotiveStrike(
          event.kind,
          snap.phase,
          now,
          this.decks,
          this.deck,
          jet ? jet.dropX : this.playerX
        );
        const wagon = this.decks.find((item) => item.id === committed.deckId)!;
        const incendiary = committed.kind === 'incendiary';
        const startY = incendiary ? wagon.railY - 67 : jet ? jet.sprite.y : wagon.y - 94;
        const sprite = this.add
          .sprite(
            incendiary ? CORE_X + 68 : wagon.x + committed.offset,
            startY,
            incendiary ? TEXTURE_KEYS.VULCAN_FIREBALL : TEXTURE_KEYS.BOSS_MORTAR
          )
          .setDepth(DEPTHS.PROJECTILES);

        this.warnings.set(event.id, {
          ...event,
          radius: incendiary ? wagon.width / 2 : event.radius,
          deck: committed.deckId,
          offset: committed.offset,
          droppedAt: now,
          startY,
          sprite,
        });
        if (incendiary) soundManager.playAttack('fireball');
        else if (this.boss) soundManager.playBossMortar();
        else soundManager.playAttack('drop');
        break;
      }
      case 'impact': {
        const cue = this.warnings.get(event.id);
        this.warnings.delete(event.id);
        if (!cue) break;
        cue.sprite.destroy();
        const wagon = this.decks.find((item) => item.id === cue.deck)!;
        const x = wagon.x + cue.offset;
        const floor = wagon.y;

        if (cue.kind === 'incendiary') {
          this.igniteUpperDeck(wagon, now);
          break;
        }

        this.explode(x, floor, event.radius, false);
        if (Math.abs(this.playerX - x) < event.radius && Math.abs(this.playerY - floor) < 27) {
          this.takeHit(now, x);
        }
        break;
      }
      case 'coreOpen':
        this.openVisual = true;
        this.sparkEmitter.emitParticleAt(CORE_X, this.getCoreY(), 12);
        this.decor.emitSteamAt(CORE_X - 18, this.getCoreY(), 5);
        soundManager.playGoAlert();
        soundManager.playConvoy('steam');
        this.spawnFloatingText(CORE_X, this.getCoreY() - 26, 'NUCLEO ABIERTO!', '#fde047');
        this.emitHud();
        break;
      case 'coreClosed':
        this.openVisual = false;
        soundManager.playConvoy('coupling');
        this.emitHud();
        break;
    }
  }

  private igniteUpperDeck(wagon: ConvoyDeck, now: number): void {
    this.clearDeckFire();
    this.explode(wagon.x + wagon.width / 2, wagon.y - 7, 37, true);
    if (now < this.deckFireSuppressedUntil) {
      this.decor.emitSteamAt(wagon.x + wagon.width / 2, wagon.y - 10, 8);
      this.spawnFloatingText(wagon.x + wagon.width / 2, wagon.y - 26, 'VAPOR ACTIVO!', '#67e8f9');
      return;
    }
    const flames = Array.from({ length: 8 }, () =>
      this.add
        .sprite(wagon.x, wagon.y, ASSET_KEYS.CONVOY_DECK_FIRE)
        .setOrigin(0.5, 1)
        .setDepth(DEPTHS.PLAYER + 1)
    );
    this.deckFire = { startedAt: now, extinguishedAt: null, nextEmbersAt: now, flames };
  }

  private extinguishDeckFire(suppressMs: number, now: number): boolean {
    this.deckFireSuppressedUntil = Math.max(this.deckFireSuppressedUntil, now + suppressMs);
    if (!this.deckFire) return false;
    const wagon = this.decks[1];
    this.decor.emitSteamAt(wagon.x + wagon.width / 2, wagon.y - 8, 9);
    this.deckFire.extinguishedAt = now;
    this.clearDeckFire();
    return true;
  }

  private updateDeckFire(now: number): void {
    const fire = this.deckFire;
    if (!fire) return;
    const status = deckFireState(fire.startedAt, now, fire.extinguishedAt);
    if (!status.active) {
      this.clearDeckFire();
      return;
    }

    const wagon = this.decks[1];
    const x = this.playerX;
    if (
      x >= wagon.x &&
      x <= wagon.x + wagon.width &&
      this.playerY >= wagon.y - 10 &&
      this.playerY < wagon.y + 4
    ) {
      this.takeHit(now, wagon.x + wagon.width / 2);
    }

    const elapsed = now - fire.startedAt;
    if (now >= fire.nextEmbersAt) {
      fire.nextEmbersAt = now + 100;
      const offset = wagon.width * (0.15 + 0.7 * ((Math.floor(elapsed / 100) % 5) / 4));
      const emberX = wagon.x + offset;
      this.sparkEmitter.emitParticleAt(emberX, wagon.y - 8, 2);
      this.smokeEmitter.emitParticleAt(emberX, wagon.y - 17, 1);
    }
  }

  private renderDeckFire(now: number): void {
    const fire = this.deckFire;
    if (!fire) return;
    const status = deckFireState(fire.startedAt, now, fire.extinguishedAt);
    if (!status.active) return;
    const wagon = this.decks[1];
    const elapsed = now - fire.startedAt;
    const realArt = isRealAssetLoaded(ASSET_KEYS.CONVOY_DECK_FIRE);
    const depth = this.playerY > wagon.y + 6 ? DEPTHS.PLAYER - 1 : DEPTHS.PLAYER + 1;
    for (const [index, flame] of fire.flames.entries()) {
      const x = wagon.x + (wagon.width * (index + 0.5)) / fire.flames.length;
      const frame = Math.floor(elapsed / DECK_FIRE_FRAME_MS);
      flame
        .setPosition(Math.round(x), wagon.y + 3)
        .setAlpha(0.48 + status.fade * 0.52)
        .setDepth(depth);
      flame.setScale(0.86, (0.72 + (index % 3) * 0.14) * (0.68 + status.fade * 0.32));
      if (realArt) flame.setFrame((frame + index * 2) % DECK_FIRE_FRAME_COUNT);
    }
  }

  private clearDeckFire(): void {
    for (const flame of this.deckFire?.flames ?? []) flame.destroy();
    this.deckFire = null;
  }

  private spawnGuard(event: Spawn, now: number): void {
    const useJetSheet =
      event.kind === 'bombardier' && isRealAssetLoaded(ASSET_KEYS.CONVOY_JET_SHEET);
    const texture =
      event.kind === 'bombardier'
        ? useJetSheet
          ? ASSET_KEYS.CONVOY_JET_SHEET
          : ASSET_KEYS.DRONE_SHEET
        : event.kind === 'shield'
          ? ASSET_KEYS.TROOPER_SHEET
          : ASSET_KEYS.RIFLEMAN_SHEET;
    const fallback =
      event.kind === 'bombardier'
        ? TEXTURE_KEYS.ENEMY_SPIDER_DRONE
        : event.kind === 'shield'
          ? TEXTURE_KEYS.ENEMY_SHIELD_TROOPER
          : TEXTURE_KEYS.ENEMY_RIFLEMAN;
    const home = this.decks[0];
    const dropX = Phaser.Math.Clamp(this.playerX, home.x + 16, home.x + home.width - 16);
    const air = event.side === 'above';
    const support = event.side === 'support';
    const flightPattern: JetFlightPattern | undefined = air
      ? JET_FLIGHT_PATTERNS[this.jetSpawnCount++ % JET_FLIGHT_PATTERNS.length]
      : undefined;
    const { x, y } =
      event.side === 'above'
        ? getConvoyJetApproach(0, dropX, flightPattern)
        : event.side === 'support'
          ? { x: SUPPORT_START_X, y: this.decks[1].y }
          : getConvoyGuardApproach(0, event.side, home.y);

    const sprite = this.add
      .sprite(x, y, this.textures.exists(texture) ? texture : fallback)
      .setOrigin(0.5, 1)
      .setDepth(DEPTHS.ENEMIES);

    if (useJetSheet) {
      safePlay(sprite, ANIM_KEYS.CONVOY_JET_HOVER);
    } else {
      safePlay(
        sprite,
        event.kind === 'bombardier'
          ? ANIM_KEYS.DRONE_HOVER
          : event.kind === 'shield'
            ? ANIM_KEYS.TROOPER_IDLE
            : ANIM_KEYS.RIFLEMAN_IDLE
      );
    }

    const carrier =
      !air && isRealAssetLoaded(ASSET_KEYS.CONVOY_WAGON_GUARD)
        ? this.add
            .image(
              x,
              support ? this.decks[1].railY : REINFORCEMENT_RAIL_Y,
              ASSET_KEYS.CONVOY_WAGON_GUARD
            )
            .setOrigin(0.5, 1)
            .setDepth(DEPTHS.PLATFORMS)
            .setScale(0.68, 1)
        : undefined;

    this.guards.push({
      kind: event.kind,
      side: event.side,
      sprite,
      carrier,
      hp: event.kind === 'shield' ? 6 : 3,
      dropX,
      landed: false,
      carrierDetached: air,
      patrolOffset: 0,
      patrolDir: event.side === 'left' ? 1 : -1,
      flashUntil: 0,
      hitFlashUntil: 0,
      stunnedUntil: 0,
      flightPattern,
      enteredAt: now,
      nextShot: now + (support ? SUPPORT_ARRIVAL_MS + 570 : GUARD_BOARD_MS + 680),
      retireAt: support
        ? now + INCENDIARY_BURN_MS + SUPPORT_EXIT_MS
        : air
          ? now + JET_EXIT_MS
          : Infinity,
    });
  }

  private updateGuards(now: number, dt: number): void {
    const upperOffset = Math.round(this.trackElevY * 0.5);

    this.guards = this.guards.filter((guard) => {
      const s = guard.sprite;
      if (guard.retireAt <= now) {
        guard.carrier?.destroy();
        s.destroy();
        return false;
      }

      const stunned = now < guard.stunnedUntil;
      if (now < guard.hitFlashUntil) {
        s.setTintFill(0xffffff);
      } else if (stunned) {
        s.setTint(0x93c5fd);
      } else {
        s.clearTint();
      }

      const elapsed = now - guard.enteredAt;
      if (guard.side === 'above') {
        const { x, y } = getConvoyJetApproach(elapsed, guard.dropX, guard.flightPattern);
        const bob = Math.sin(now * 0.012) * 3;
        s.setPosition(Math.round(x), Math.round(y + bob));
        s.setFlipX(false);
        if (isRealAssetLoaded(ASSET_KEYS.CONVOY_JET_SHEET)) {
          const dropping = elapsed >= JET_DROP_MS - 350 && elapsed <= JET_DROP_MS + 400;
          safePlay(s, dropping ? ANIM_KEYS.CONVOY_JET_DROP : ANIM_KEYS.CONVOY_JET_HOVER);
        }
        if (Math.floor(now / 55) !== Math.floor((now - 16) / 55)) {
          this.smokeEmitter.emitParticleAt(x + 15, y + bob - 14, 1);
        }
        return true;
      }

      const side = guard.side;
      const isWagon = side === 'rescue' || side === 'guard';
      let x: number;
      let y: number;
      let canAttack: boolean;
      let airborne = false;
      let walking = false;

      if (side === 'support') {
        const railY = this.decks[1].railY;
        const approach = Phaser.Math.Clamp(elapsed / SUPPORT_ARRIVAL_MS, 0, 1);
        const retreat = Phaser.Math.Clamp((elapsed - INCENDIARY_BURN_MS) / SUPPORT_EXIT_MS, 0, 1);
        x = Phaser.Math.Linear(SUPPORT_START_X, SUPPORT_STOP_X, approach * (1 - retreat));
        y = railY - 11;
        guard.carrier?.setPosition(Math.round(x), railY);
        canAttack = !stunned && elapsed >= SUPPORT_ARRIVAL_MS && elapsed < INCENDIARY_BURN_MS;
      } else if (side === 'rescue') {
        const wagon = this.decks[1];
        if (!stunned) {
          guard.patrolOffset += guard.patrolDir * 24 * dt;
          if (guard.patrolOffset > 14) {
            guard.patrolOffset = 14;
            guard.patrolDir = -1;
          } else if (guard.patrolOffset < -16) {
            guard.patrolOffset = -16;
            guard.patrolDir = 1;
          }
        }
        x = wagon.x + 64 + guard.patrolOffset;
        y = wagon.y;
        canAttack = !stunned && wagon.aligned && wagon.x < WIDTH - 12;
        walking = !stunned && wagon.aligned && now >= guard.flashUntil;
      } else if (side === 'guard') {
        const wagon = this.decks[2];
        if (!stunned) {
          guard.patrolOffset += guard.patrolDir * 18 * dt;
          if (guard.patrolOffset > 12) {
            guard.patrolOffset = 12;
            guard.patrolDir = -1;
          } else if (guard.patrolOffset < -10) {
            guard.patrolOffset = -10;
            guard.patrolDir = 1;
          }
        }
        x = wagon.x + 28 + guard.patrolOffset;
        y = wagon.y;
        canAttack = !stunned && wagon.aligned && this.deck !== 'home' && wagon.x < WIDTH - 12;
        walking = !stunned && wagon.aligned && now >= guard.flashUntil;
      } else {
        const home = this.decks[0];
        const boardElapsed = Math.min(elapsed, GUARD_BOARD_MS);
        const approach = getConvoyGuardApproach(boardElapsed, side, home.y);
        canAttack = !stunned && elapsed >= GUARD_BOARD_MS;
        airborne = elapsed >= 1_650 && elapsed < GUARD_BOARD_MS;

        if (elapsed >= GUARD_BOARD_MS) {
          if (!guard.carrierDetached) {
            guard.carrierDetached = true;
            if (guard.carrier) {
              this.emptyCarriers.push({
                x: approach.carrierX,
                exitX: side === 'left' ? -55 : 535,
                departedAt: now,
                sprite: guard.carrier,
              });
              guard.carrier = undefined;
            }
          }

          if (!stunned) {
            const stepSpeed = guard.kind === 'shield' ? 24 : 30;
            guard.patrolOffset += guard.patrolDir * stepSpeed * dt;
            if (guard.patrolOffset > 22) {
              guard.patrolOffset = 22;
              guard.patrolDir = -1;
            } else if (guard.patrolOffset < -22) {
              guard.patrolOffset = -22;
              guard.patrolDir = 1;
            }
          }
          x = Phaser.Math.Clamp(
            approach.x + this.homeSurgeX + guard.patrolOffset,
            home.x + 12,
            home.x + home.width - 12
          );
          y = home.y;
          walking = !stunned && now >= guard.flashUntil;
        } else {
          const leapT = Phaser.Math.Clamp((elapsed - 1_650) / (GUARD_BOARD_MS - 1_650), 0, 1);
          x = approach.x + this.homeSurgeX * leapT;
          y = approach.y + (elapsed < 1_650 ? upperOffset : 0);
          guard.carrier?.setPosition(approach.carrierX, REINFORCEMENT_RAIL_Y + upperOffset);
        }
      }

      if (isWagon) {
        if (!canAttack) guard.nextShot = Infinity;
        else if (!Number.isFinite(guard.nextShot)) guard.nextShot = now + 900;
      }

      s.setPosition(Math.round(x), Math.round(y));
      s.setFlipX(s.x > this.playerX);

      if (elapsed >= GUARD_BOARD_MS && !guard.landed && side !== 'support') {
        guard.landed = true;
        this.sparkEmitter.emitParticleAt(x, y, 6);
        this.smokeEmitter.emitParticleAt(x, y - 2, 2);
      }

      // Fair contact damage ONLY for landed, active, non-stunned deck guards
      if (
        guardDealsContactDamage(side, guard.landed, guard.stunnedUntil, now) &&
        Math.abs(s.x - this.playerX) < 11 &&
        Math.abs(s.y - this.playerY) < 20
      ) {
        this.takeHit(now, s.x);
      }

      if (now >= guard.nextShot && canAttack) {
        const dir = s.x > this.playerX ? -1 : 1;
        const muzzle = guardMuzzle(guard);
        const angle =
          side === 'support' || (isWagon && this.deck === 'home')
            ? Math.atan2(this.playerY - 20 - muzzle.y, this.playerX - muzzle.x)
            : dir === 1
              ? 0
              : Math.PI;
        const speed = 140;
        const sprite = this.add
          .sprite(muzzle.x, muzzle.y, TEXTURE_KEYS.ENEMY_BULLET)
          .setRotation(angle)
          .setDepth(DEPTHS.PROJECTILES);
        this.shots.push({
          sprite,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          expires: now + 2900,
          damage: 1,
          radius: 0,
          hostile: true,
        });
        guard.flashUntil = now + 130;
        soundManager.playEnemyFire(guard.kind === 'shield' ? 'sidearm' : 'rifle');
        guard.nextShot = now + (guard.kind === 'shield' ? 2100 : 1900);
      }

      const shield = guard.kind === 'shield';
      const leapKey = shield ? ASSET_KEYS.CONVOY_TROOPER_LEAP : ASSET_KEYS.CONVOY_RIFLEMAN_LEAP;
      const baseKey = shield ? ASSET_KEYS.TROOPER_SHEET : ASSET_KEYS.RIFLEMAN_SHEET;

      if (airborne && isRealAssetLoaded(leapKey)) {
        if (s.texture.key !== leapKey) s.setTexture(leapKey);
        safePlay(s, shield ? ANIM_KEYS.CONVOY_TROOPER_LEAP : ANIM_KEYS.CONVOY_RIFLEMAN_LEAP);
      } else {
        if (s.texture.key !== baseKey && this.textures.exists(baseKey)) {
          s.setTexture(baseKey);
        }
        const anim =
          now < guard.flashUntil
            ? shield
              ? ANIM_KEYS.TROOPER_SHOOT
              : ANIM_KEYS.RIFLEMAN_SHOOT
            : walking
              ? shield
                ? ANIM_KEYS.TROOPER_WALK
                : ANIM_KEYS.RIFLEMAN_WALK
              : shield
                ? ANIM_KEYS.TROOPER_IDLE
                : ANIM_KEYS.RIFLEMAN_IDLE;
        safePlay(s, anim);
      }
      return true;
    });
  }

  private blastGuardsFromProp(
    x: number,
    y: number,
    radius: number,
    damage: number,
    bonusTag: string,
    bonusScore: number,
    now: number
  ): number {
    let hitCount = 0;
    for (const guard of [...this.guards]) {
      if (Phaser.Math.Distance.Between(x, y, guard.sprite.x, guard.sprite.y - 20) <= radius) {
        hitCount += 1;
        const gx = guard.sprite.x;
        const gy = guard.sprite.y - 34;
        const killed = this.damageGuard(guard, damage, true, now);
        if (killed) {
          this.otherScore += bonusScore;
          this.score += bonusScore;
          this.spawnFloatingText(gx, gy, `${bonusTag} +${bonusScore}`, '#ffe169');
          this.emitHud();
        } else {
          guard.stunnedUntil = Math.max(guard.stunnedUntil, now + 1_800);
          this.spawnFloatingText(gx, gy, 'ATURDIDO!', '#67e8f9');
        }
      }
    }
    return hitCount;
  }

  private stunGuardsInRadius(
    x: number,
    y: number,
    radius: number,
    stunMs: number,
    now: number
  ): number {
    let count = 0;
    for (const guard of this.guards) {
      if (guard.kind === 'bombardier') continue;
      if (Phaser.Math.Distance.Between(x, y, guard.sprite.x, guard.sprite.y - 20) <= radius) {
        guard.stunnedUntil = Math.max(guard.stunnedUntil, now + stunMs);
        count += 1;
      }
    }
    return count;
  }

  private shoot(input: ReturnType<typeof inputManager.poll>, now: number): void {
    const cfg = WEAPONS[this.inventory.active.id];
    const vertical = input.up || (input.down && !this.grounded);

    const nearbyGuard = this.guards.find(
      (guard) =>
        !vertical &&
        guard.kind !== 'bombardier' &&
        Math.abs(guard.sprite.x - this.playerX) <= PLAYER_CONFIG.MELEE_RANGE + 4 &&
        Math.abs(guard.sprite.y - this.playerY) < 24 &&
        (guard.sprite.x - this.playerX) * this.facing >= -6
    );
    const nearbyCrate =
      !vertical &&
      this.wagonCrate &&
      Math.abs(this.wagonCrate.sprite.x - this.playerX) <= PLAYER_CONFIG.MELEE_RANGE + 6 &&
      Math.abs(this.wagonCrate.sprite.y + CRATE_CONFIG.HEIGHT / 2 - this.playerY) < 24 &&
      (this.wagonCrate.sprite.x - this.playerX) * this.facing >= -6;

    if (nearbyGuard || nearbyCrate) {
      soundManager.playMelee();
      this.meleeAnimUntil = now + 200;
      this.nextShot = now + PLAYER_CONFIG.MELEE_COOLDOWN_MS;
      this.spawnMeleeSlash(this.playerX, this.playerY - 22, this.facing);
      if (nearbyGuard) {
        const killed = this.damageGuard(nearbyGuard, PLAYER_CONFIG.MELEE_DAMAGE, true, now);
        if (killed) {
          this.score += PLAYER_CONFIG.MELEE_BONUS_SCORE;
          this.otherScore += PLAYER_CONFIG.MELEE_BONUS_SCORE;
          this.spawnFloatingText(
            nearbyGuard.sprite.x,
            this.playerY - 46,
            `MELEE +${PLAYER_CONFIG.MELEE_BONUS_SCORE}`,
            '#f97316'
          );
          this.emitHud();
        }
      }
      if (nearbyCrate) {
        this.damageWagonCrate(PLAYER_CONFIG.MELEE_DAMAGE, now);
      }
      return;
    }

    this.nextShot = now + cfg.fireRateMs;
    this.firingUntil = now + 120;
    soundManager.playWeaponFire(cfg.id);

    const off = this.char.weaponMuzzleOffsets?.[cfg.id] ?? this.char.muzzleAnchorOffset;
    const ox = input.up
      ? this.grounded
        ? off.upX
        : (off.jumpUpX ?? off.upX)
      : vertical
        ? off.downX
        : this.crouched
          ? off.crouchX
          : this.grounded
            ? off.standX
            : off.jumpX;
    const oy = input.up
      ? this.grounded
        ? off.upY
        : (off.jumpUpY ?? off.upY)
      : vertical
        ? off.downY
        : this.crouched
          ? off.crouchY
          : this.grounded
            ? off.standY
            : off.jumpY;

    const real = this.playerTexture() !== TEXTURE_KEYS.PLAYER_STAND;
    const x = this.playerX + this.facing * ox * (real ? 1 : 0.65);
    const y = this.playerY + oy * (real ? 1 : 0.62);

    const angle = input.up
      ? -Math.PI / 2
      : vertical
        ? Math.PI / 2
        : this.facing === -1
          ? Math.PI
          : 0;

    spawnMuzzleFlash(this, x, y, angle, cfg);
    if (cfg.behavior === 'bullet' || cfg.behavior === 'pellet') {
      this.spawnShellCasing(
        this.playerX + this.facing * 4,
        this.playerY - (this.crouched ? 21 : 31),
        this.facing
      );
    }
    if (cfg.behavior === 'pellet') {
      this.sparkEmitter.emitParticleAt(x, y, 6);
    } else if (cfg.behavior === 'rocket') {
      this.smokeEmitter.emitParticleAt(x - Math.cos(angle) * 12, y - Math.sin(angle) * 12, 3);
    } else if (cfg.behavior === 'laser') {
      this.laserSparkEmitter.emitParticleAt(x, y, 3);
    }

    for (let i = 0; i < cfg.pellets; i++) {
      const spread =
        cfg.pellets === 1
          ? 0
          : (i / (cfg.pellets - 1) - 0.5) * Phaser.Math.DegToRad(cfg.spreadDeg);
      const a = angle + spread;
      const sprite = this.add
        .sprite(x, y, cfg.textureKey)
        .setRotation(a)
        .setDepth(DEPTHS.PROJECTILES);
      if (cfg.behavior === 'laser') {
        sprite.setBlendMode(Phaser.BlendModes.ADD);
        safePlay(sprite, ANIM_KEYS.PROJ_LASER_WAVE);
      }
      this.shots.push({
        sprite,
        vx: Math.cos(a) * cfg.projectileSpeed,
        vy: Math.sin(a) * cfg.projectileSpeed,
        expires: now + cfg.lifespanMs,
        damage: cfg.damage,
        radius: cfg.explosiveRadius,
        hostile: false,
        weapon: cfg,
        hitGuards: cfg.piercing ? new Set() : undefined,
      });
    }

    const ammo = this.inventory.active.ammo;
    if (ammo !== null) {
      this.inventory.active.ammo = Math.max(0, ammo - 1);
      if (ammo <= 1) {
        this.inventory = depleteActiveWeapon(this.inventory, { id: 'PISTOL', ammo: null });
      }
      this.emitHud();
    }
  }

  private spawnMeleeSlash(x: number, y: number, facing: 1 | -1): void {
    if (isRealAssetLoaded(ASSET_KEYS.FX_MELEE)) {
      const fx = this.add
        .sprite(x + facing * 20, y, ASSET_KEYS.FX_MELEE)
        .setDepth(DEPTHS.PLAYER + 1)
        .setFlipX(facing === -1);
      fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
      if (!safePlay(fx, ANIM_KEYS.FX_MELEE, false)) fx.destroy();
      return;
    }
    const gfx = this.add.graphics().setDepth(DEPTHS.PLAYER + 1);
    gfx.lineStyle(3, 0xffffff, 1);
    gfx.beginPath();
    gfx.arc(
      x + facing * 12,
      y,
      18,
      facing === 1 ? -Math.PI / 3 : Math.PI - Math.PI / 3,
      facing === 1 ? Math.PI / 3 : Math.PI + Math.PI / 3,
      false
    );
    gfx.strokePath();
    this.tweens.add({
      targets: gfx,
      alpha: 0,
      x: facing * 6,
      duration: 140,
      onComplete: () => gfx.destroy(),
    });
  }

  private spawnShellCasing(x: number, y: number, facing: 1 | -1): void {
    const shell = this.add.image(x, y, TEXTURE_KEYS.SHELL_CASING).setDepth(DEPTHS.SHELLS);
    this.tweens.add({
      targets: shell,
      x: x - facing * Phaser.Math.Between(14, 24) - 18,
      y: y + Phaser.Math.Between(12, 22),
      angle: Phaser.Math.Between(180, 420) * -facing,
      alpha: 0,
      duration: 320,
      ease: 'Quad.easeIn',
      onComplete: () => shell.destroy(),
    });
  }

  private throwBomb(now: number, aimingUp: boolean): void {
    this.lastGrenade = now;
    this.bombs -= 1;
    soundManager.playAttack('grenade');
    const sprite = this.add
      .sprite(this.playerX + this.facing * 10, this.playerY - 29, TEXTURE_KEYS.GRENADE)
      .setDepth(DEPTHS.PROJECTILES);
    this.shots.push({
      sprite,
      vx: this.facing * PLAYER_CONFIG.GRENADE_VELOCITY_X * (aimingUp ? 0.6 : 1),
      vy: PLAYER_CONFIG.GRENADE_VELOCITY_Y * (aimingUp ? 1.18 : 1),
      expires: now + 1600,
      damage: PLAYER_CONFIG.GRENADE_DAMAGE,
      radius: PLAYER_CONFIG.GRENADE_BLAST_RADIUS,
      hostile: false,
      grenade: true,
      direction: this.facing,
    });
    this.emitHud();
  }

  private updateShots(now: number, dt: number): void {
    const coreInPlace =
      this.bossStartedAt !== null && now - this.bossStartedAt >= LOCOMOTIVE_ENTRY_MS;
    const coreY = this.getCoreY();
    const pending = this.shots;
    this.shots = [];

    for (const shot of pending) {
      if (this.state !== 'play' || !shot.sprite.active) {
        shot.sprite.destroy();
        continue;
      }

      const prevX = shot.sprite.x;
      const prevY = shot.sprite.y;
      shot.sprite.x += shot.vx * dt;
      shot.sprite.y += shot.vy * dt;

      if (shot.weapon?.acceleration) {
        shot.vx += Math.cos(shot.sprite.rotation) * shot.weapon.acceleration * dt;
        shot.vy += Math.sin(shot.sprite.rotation) * shot.weapon.acceleration * dt;
      }
      if (shot.weapon?.smokeTrail && now >= (shot.nextSmokeAt ?? 0)) {
        shot.nextSmokeAt = now + 55;
        this.smokeEmitter.emitParticleAt(prevX, prevY, 1);
      }
      if (shot.grenade) {
        shot.vy += PLAYER_CONFIG.GRENADE_GRAVITY * dt;
        shot.sprite.angle += (shot.direction ?? 1) * 540 * dt;
      }

      const { x, y } = shot.sprite;
      const crosses = (center: number, radius: number): boolean =>
        Math.min(prevX, x) <= center + radius && Math.max(prevX, x) >= center - radius;
      let remove =
        shot.expires <= now || x < -20 || x > WIDTH + 28 || y < -25 || y > HEIGHT + 28;

      if (shot.hostile) {
        if (
          crosses(this.playerX, 9) &&
          y > this.playerY - (this.crouched ? 20 : 33) &&
          y < this.playerY - 3
        ) {
          this.takeHit(now, prevX);
          remove = true;
        }
      } else if (shot.grenade) {
        const lands =
          this.decks.some(
            (deck) => x >= deck.x && x <= deck.x + deck.width && prevY <= deck.y && y >= deck.y
          ) ||
          y >= CONVOY_RAIL_Y + this.trackElevY ||
          shot.expires <= now ||
          (coreInPlace && crosses(CORE_X, 18) && Math.abs(coreY - y) < 28);
        if (lands) this.blast(x, y, shot.radius, shot.damage, now);
        remove ||= lands;
      } else {
        if (
          this.passingAlly &&
          !this.passingAlly.freed &&
          this.passingAlly.ally.active &&
          this.passingAlly.ally.x >= 12 &&
          this.passingAlly.ally.x <= WIDTH - 12 &&
          crosses(this.passingAlly.ally.x, 14) &&
          y <= this.passingAlly.ally.y &&
          y >= this.passingAlly.ally.y - 42
        ) {
          this.passingAlly.freed = true;
          this.passingAlly.ally.rescue(this.playerX, 'hoist');
          remove ||= !shot.weapon?.piercing;
        } else if (this.equipment.hitByShot(prevX, prevY, x, y, shot.damage, now)) {
          if (shot.radius > 0) this.blast(x, y, shot.radius, shot.damage, now);
          remove ||= !shot.weapon?.piercing;
        } else {
          const guard = this.guards.find(
            (item) =>
              item.sprite.active &&
              !shot.hitGuards?.has(item) &&
              crosses(item.sprite.x, 13) &&
              Math.min(y, prevY) <= item.sprite.y - 2 &&
              Math.max(y, prevY) >= item.sprite.y - 52
          );
          if (guard) {
            if (shot.radius > 0) {
              this.blast(x, y, shot.radius, shot.damage, now);
            } else {
              const bypass = this.doesShotBypassShield(guard, shot, x, y, now);
              this.damageGuard(guard, shot.damage, bypass, now);
            }
            shot.hitGuards?.add(guard);
            remove ||= !shot.weapon?.piercing;
          } else if (
            this.wagonCrate &&
            this.wagonCrate.sprite.visible &&
            !shot.hitCrate &&
            crosses(this.wagonCrate.sprite.x, CRATE_CONFIG.WIDTH / 2) &&
            Math.abs(y - this.wagonCrate.sprite.y) <= CRATE_CONFIG.HEIGHT / 2 + 4
          ) {
            shot.hitCrate = true;
            if (shot.radius > 0) {
              this.blast(x, y, shot.radius, shot.damage, now);
            } else {
              this.damageWagonCrate(getCrateHitDamage(shot.damage, shot.weapon?.behavior), now);
            }
            remove ||= !shot.weapon?.piercing;
          } else if (
            coreInPlace &&
            crosses(CORE_X, 18) &&
            Math.min(y, prevY) <= coreY + 18 &&
            Math.max(y, prevY) >= coreY - 22
          ) {
            if (shot.radius > 0) {
              this.blast(x, y, shot.radius, shot.damage, now);
            } else {
              this.damageCore(now, shot.damage, { hitX: x, hitY: y, vx: shot.vx, vy: shot.vy });
            }
            remove = true;
          }
        }
      }

      if (remove || this.state !== 'play') shot.sprite.destroy();
      else this.shots.push(shot);
    }
  }

  private doesShotBypassShield(
    guard: Guard,
    shot: Shot,
    hitX: number,
    hitY: number,
    now: number
  ): boolean {
    if (guard.kind !== 'shield') return true;
    if (now < guard.stunnedUntil) return true;
    if (shot.weapon?.behavior === 'laser' || shot.radius > 0) return true;
    if (shot.vy > 60 || hitY < guard.sprite.y - 36) return true;
    const guardFacing = guard.sprite.flipX ? -1 : 1;
    if (guardFacing === -1) return shot.vx < 0 || (shot.vx === 0 && hitX > guard.sprite.x);
    return shot.vx > 0 || (shot.vx === 0 && hitX < guard.sprite.x);
  }

  private damageGuard(
    guard: Guard,
    damage: number,
    bypassShield: boolean,
    now: number
  ): boolean {
    if (!guard.sprite.active) return false;

    if (guard.kind === 'shield' && !bypassShield) {
      soundManager.playShieldBlock();
      const bx = guard.sprite.x + (guard.sprite.flipX ? -10 : 10);
      const by = guard.sprite.y - 26;
      this.shieldSparkEmitter.emitParticleAt(bx, by, 7);
      this.spawnFloatingText(bx, by - 12, 'BLOCK', '#7dd3fc');
      return false;
    }

    guard.hp -= damage;
    guard.hitFlashUntil = now + 75;
    if (guard.hp > 0) {
      this.sparkEmitter.emitParticleAt(guard.sprite.x, guard.sprite.y - 24, 5);
      return false;
    }

    const gx = guard.sprite.x;
    const gy = guard.sprite.y - 22;
    this.explode(gx, gy, 24, false);

    if (guard.kind === 'bombardier') this.combat.cancelBombardierDrop();
    if (guard.side === 'support' && Math.random() < SUPPORT_WEAPON_DROP_CHANCE) {
      const home = this.decks[0];
      const reward = Phaser.Utils.Array.GetRandom<SupplyKind>(['SHOTGUN', 'ROCKET', 'LASER']);
      this.spawnSupplyDrop(
        reward,
        'home',
        Phaser.Math.Clamp(gx - home.x, 16, home.width - 16),
        now,
        { x: gx, y: gy }
      );
    }
    if (guard.carrier) {
      this.emptyCarriers.push({
        x: guard.carrier.x,
        exitX: guard.side === 'right' ? 535 : -55,
        departedAt: now,
        sprite: guard.carrier,
        onEnemyRail: guard.side === 'support',
      });
    }

    guard.sprite.destroy();
    this.guards = this.guards.filter((item) => item !== guard);

    const points = guard.kind === 'rifleman' ? 300 : 500;
    this.killsCount += 1;
    this.killsScore += points;
    this.score += points;
    this.spawnFloatingText(gx, gy - 12, `+${points}`, '#fde047');
    this.emitHud();
    return true;
  }

  private blast(x: number, y: number, radius: number, damage: number, now: number): void {
    this.explode(x, y, radius, radius >= 40);
    this.equipment.blast(x, y, radius, damage, now);
    for (const guard of [...this.guards]) {
      if (Phaser.Math.Distance.Between(x, y, guard.sprite.x, guard.sprite.y - 17) <= radius) {
        this.damageGuard(guard, damage, true, now);
      }
    }
    if (
      this.wagonCrate &&
      Phaser.Math.Distance.Between(x, y, this.wagonCrate.sprite.x, this.wagonCrate.sprite.y) <=
        radius + 10
    ) {
      this.damageWagonCrate(damage, now);
    }
    if (
      this.bossStartedAt !== null &&
      now - this.bossStartedAt >= LOCOMOTIVE_ENTRY_MS &&
      Phaser.Math.Distance.Between(x, y, CORE_X, this.getCoreY()) <= radius + 14
    ) {
      this.damageCore(now, damage, { hitX: x, hitY: y });
    }
  }

  private damageCore(
    now: number,
    damage: number,
    hit?: { hitX: number; hitY: number; vx?: number; vy?: number }
  ): void {
    const coreY = this.getCoreY();
    const before = this.combat.snapshot(now);
    const crit =
      hit !== undefined &&
      isLocomotiveCoreCrit(CORE_X, coreY, before.coreOpen, hit);
    const applied = crit ? damage * CONVOY_BOSS_CONFIG.coreCritMultiplier : damage;
    const result = this.combat.hitCore(now, applied);
    if (!result.accepted) {
      soundManager.playShieldBlock();
      this.shieldSparkEmitter.emitParticleAt(CORE_X - 10, coreY, 7);
      this.spawnFloatingText(CORE_X - 8, coreY - 16, 'ARMOR', '#7dd3fc');
      return;
    }

    this.coreHitFlashUntil = now + 80;
    this.sparkEmitter.emitParticleAt(CORE_X, coreY, crit ? 12 : 8);
    this.cameras.main.shake(70, crit ? 0.007 : 0.005);

    if (crit && now - this.lastCritCalloutAt >= CONVOY_BOSS_CONFIG.critCalloutCooldownMs) {
      this.lastCritCalloutAt = now;
      this.spawnFloatingText(CORE_X - 6, coreY - 22, 'NUCLEO x2', '#fde047');
    }

    if (before.phase === 1 && result.phase === 2 && !result.defeated) {
      soundManager.playConvoy('horn');
      this.decor.shake();
      this.decor.emitSteamAt(CORE_X + 36, coreY - 12, 8);
      this.cameras.main.shake(220, 0.012);
      this.spawnFloatingText(CORE_X, coreY - 34, 'SOBRECARGA!', '#fb923c');
    }

    this.emitHud();
    if (result.defeated) this.finish(now);
  }

  private takeHit(now: number, hazardX = this.playerX + this.facing * 24): void {
    if (now < this.protectedUntil || this.state !== 'play') return;
    soundManager.playPlayerHurt();
    this.cameras.main.shake(
      CAMERA_CONFIG.HURT_SHAKE_DURATION_MS,
      CAMERA_CONFIG.HURT_SHAKE_INTENSITY
    );
    this.sparkEmitter.emitParticleAt(this.playerX, this.playerY - 18, 10);

    if (!this.settings.practice) this.lives -= 1;
    this.hurtFlashUntil = now + 95;
    this.protectedUntil = now + PLAYER_CONFIG.INVULNERABILITY_MS;

    // Safe railcar knockback: never throws the player off a wagon edge into the void
    const currentDeck = this.decks.find((d) => d.id === this.deck) ?? this.decks[0];
    this.playerX = safeConvoyKnockbackX(this.playerX, hazardX, currentDeck);
    if (this.grounded) {
      this.grounded = false;
      this.playerVY = -135;
    }

    if (this.lives <= 0) {
      if (this.credits > 0) {
        this.state = 'continue';
        soundManager.pauseMusic();
        this.game.events.emit(HUD_EVENTS.CONTINUE_PROMPT, {
          credits: this.credits,
          score: this.score,
        });
      } else {
        this.gameOver();
      }
    }
    this.emitHud();
  }

  private clearCombatObjects(): void {
    for (const shot of this.shots) shot.sprite.destroy();
    for (const guard of this.guards) {
      guard.carrier?.destroy();
      guard.sprite.destroy();
    }
    for (const carrier of this.emptyCarriers) carrier.sprite?.destroy();
    this.emptyCarriers = [];
    this.shots = [];
    this.guards = [];
  }

  private gameOver(): void {
    this.state = 'over';
    soundManager.stopMusic();
    soundManager.playGameOver();
    const mode = resolveRunMode(this.settings.practice);
    const isNewHighScore = submitScoreForMode(
      mode,
      this.score,
      highScoreManager
    );
    this.game.events.emit(HUD_EVENTS.GAME_OVER, {
      finalScore: this.score,
      highScore: highScoreManager.getHighScore(),
      isNewHighScore,
      characterId: this.settings.characterId,
      stage: 'ST-3',
      canSaveRanking: canPersistScoreForMode(mode) && this.score > 0,
    });
    this.emitHud();
  }

  private finish(now: number): void {
    if (this.state === 'win') return;
    this.state = 'win';
    this.clearWarnings();
    for (const shot of this.shots) shot.sprite.destroy();
    this.shots = [];

    const coreY = this.getCoreY();
    this.score += BOSS_SCORE;
    this.spawnFloatingText(CORE_X, coreY - 28, `BOSS +${BOSS_SCORE}`, '#fde047');

    soundManager.stopMusic();
    soundManager.playStageClear();
    this.triggerHitstop(GAME_CONFIG.BOSS_HITSTOP_MS);

    this.render(now);
    this.emitHud();

    const blasts = [
      { dx: 0, dy: 0, delay: 0, radius: 46 },
      { dx: -48, dy: -10, delay: 160, radius: 42 },
      { dx: 42, dy: 8, delay: 320, radius: 44 },
      { dx: -22, dy: -22, delay: 480, radius: 50 },
      { dx: 24, dy: -16, delay: 660, radius: 48 },
      { dx: -60, dy: 10, delay: 840, radius: 46 },
      { dx: 52, dy: -18, delay: 1020, radius: 54 },
      { dx: 0, dy: -8, delay: 1220, radius: 68 },
    ];
    for (const b of blasts) {
      this.time.delayedCall(b.delay, () => {
        soundManager.playExplosion(true);
        spawnExplosionSprite(this, CORE_X + b.dx, coreY + b.dy, b.radius);
        this.sparkEmitter.emitParticleAt(CORE_X + b.dx, coreY + b.dy, 12);
        this.cameras.main.shake(180, 0.018);
      });
    }

    const tally = buildStageTally({
      startScore: this.startScore,
      killsCount: this.killsCount,
      killsScore: this.killsScore,
      bossScore: BOSS_SCORE,
      otherScore: this.otherScore,
      elapsedSeconds: getElapsedSeconds(now),
      timeBonus: computeTimeBonus(now),
      creditsRemaining: this.credits,
    });
    this.time.delayedCall(1750, () => {
      const summary: StageClearSnapshot = {
        stageName: STAGE_LABEL,
        bossName: BOSS_NAME,
        nextStageName: `${STAGE_4.name} — ${STAGE_4.subtitle}`,
        score: tally.totalScore,
        tally,
      };
      const syncBonus = (): void => {
        this.score = tally.totalScore;
        this.credits = GAME_CONFIG.INITIAL_CREDITS;
        this.emitHud();
      };
      this.game.events.once(HUD_EVENTS.STAGE_CLEAR_BONUS_APPLY, syncBonus);
      this.game.events.once(HUD_EVENTS.STAGE_CLEAR_COMPLETE, this.leaveConvoy, this);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        this.game.events.off(HUD_EVENTS.STAGE_CLEAR_BONUS_APPLY, syncBonus);
        this.game.events.off(HUD_EVENTS.STAGE_CLEAR_COMPLETE, this.leaveConvoy, this);
      });
      this.game.events.emit(HUD_EVENTS.STAGE_CLEAR, summary);
    });
  }

  private leaveConvoy(): void {
    const data: GameSceneInitData = {
      stageId: 4,
      characterId: this.char.id,
      carryOverState: {
        characterId: this.char.id,
        score: this.score,
        rescuedAllies: this.rescued,
        lives: this.lives,
        bombs: this.bombs,
        weaponId: this.inventory.active.id,
        ammo: this.inventory.active.ammo,
        weaponStash: this.inventory.stash.map((slot) => ({ ...slot })),
      },
    };
    this.scene.get(SCENE_KEYS.HUD).cameras.main.fadeOut(450, 0, 0, 0);
    this.cameras.main.fadeOut(450, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.stop(SCENE_KEYS.HUD);
      if (this.settings.practice) {
        this.scene.start(SCENE_KEYS.CONTROLS, { returnTo: SCENE_KEYS.SETTINGS });
      } else {
        this.scene.start(SCENE_KEYS.GAME, data);
      }
    });
  }

  private triggerHitstop(durationMs: number): void {
    if (this.manualPause || this.portraitPause) return;
    this.hitstopRemainingMs = Math.max(this.hitstopRemainingMs, durationMs);
    this.tweens.timeScale = 0.05;
  }

  private setupDebugKeys(): void {
    if (!import.meta.env.DEV) return;
    const kb = this.input.keyboard!;
    kb.addCapture([Phaser.Input.Keyboard.KeyCodes.F3]);

    const onF3 = (event: KeyboardEvent): void => {
      event.preventDefault();
      if (this.state !== 'play' || this.manualPause || this.portraitPause || this.boss) {
        return;
      }
      const now = this.clock.now;
      this.screenTransition = null;
      this.transitionOffsetX = 0;
      this.wipeOverlay.setAlpha(0);
      this.sector = 3;
      if (this.boardingStartedAt === null) {
        this.boardingStartedAt = Math.max(0, now - BOARDING_MS);
      }
      this.beginLocomotive(now);
    };

    kb.on('keydown-F3', onF3);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb.off('keydown-F3', onF3);
    });
  }

  private setSimulationPaused(paused: boolean): void {
    if (paused) {
      this.tweens.pauseAll();
      this.time.paused = true;
    } else {
      this.tweens.resumeAll();
      this.time.paused = false;
    }
  }

  private bindHud(): void {
    const events = this.game.events;
    const sync = () => this.emitHud();
    const pause = (req?: { accepted: boolean }): void => {
      if (this.state !== 'play' || this.manualPause || this.portraitPause) return;
      if (req) req.accepted = true;
      this.manualPause = true;
      inputManager.reset();
      this.setSimulationPaused(true);
      soundManager.pauseMusic();
    };
    const resume = (): void => {
      this.manualPause = false;
      inputManager.reset();
      if (!this.portraitPause) {
        this.setSimulationPaused(false);
        soundManager.resumeMusic();
      }
    };
    const orientation = (locked: boolean): void => {
      if (this.state !== 'play') return;
      this.portraitPause = locked;
      inputManager.reset();
      if (locked) {
        this.setSimulationPaused(true);
        soundManager.pauseMusic();
      } else if (!this.manualPause && this.state === 'play') {
        this.setSimulationPaused(false);
        soundManager.resumeMusic();
      }
    };
    const restartStage = (): void => {
      this.setSimulationPaused(false);
      this.scene.stop(SCENE_KEYS.HUD);
      this.scene.restart(this.settings);
    };
    const restartRun = (): void => {
      this.setSimulationPaused(false);
      this.scene.stop(SCENE_KEYS.HUD);
      this.scene.start(SCENE_KEYS.GAME, { stageId: 1, characterId: this.char.id });
    };
    const continueRun = (): void => {
      if (this.state !== 'continue') return;
      submitScoreForMode(
        resolveRunMode(this.settings.practice),
        this.score,
        highScoreManager
      );
      this.credits -= 1;
      this.lives = PLAYER_CONFIG.INITIAL_LIVES;
      this.startScore = 0;
      this.score = 0;
      this.killsScore = 0;
      this.killsCount = 0;
      this.otherScore = 0;
      this.state = 'play';
      this.returnToCart(this.clock.now);
      inputManager.reset();
      soundManager.resumeMusic();
      this.emitHud();
    };
    const expire = (): void => {
      if (this.state === 'continue') this.gameOver();
    };

    events.on(HUD_EVENTS.REQUEST_SYNC, sync);
    events.on(HUD_EVENTS.PAUSE_OPENED, pause);
    events.on(HUD_EVENTS.PAUSE_RESUME, resume);
    events.on(HUD_EVENTS.ORIENTATION_LOCKED, orientation);
    events.on(HUD_EVENTS.RESTART_STAGE, restartStage);
    events.on(HUD_EVENTS.RESTART_REQUESTED, restartRun);
    events.on(HUD_EVENTS.CONTINUE_ACCEPTED, continueRun);
    events.on(HUD_EVENTS.CONTINUE_EXPIRED, expire);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      events.off(HUD_EVENTS.REQUEST_SYNC, sync);
      events.off(HUD_EVENTS.PAUSE_OPENED, pause);
      events.off(HUD_EVENTS.PAUSE_RESUME, resume);
      events.off(HUD_EVENTS.ORIENTATION_LOCKED, orientation);
      events.off(HUD_EVENTS.RESTART_STAGE, restartStage);
      events.off(HUD_EVENTS.RESTART_REQUESTED, restartRun);
      events.off(HUD_EVENTS.CONTINUE_ACCEPTED, continueRun);
      events.off(HUD_EVENTS.CONTINUE_EXPIRED, expire);
      this.setSimulationPaused(false);
      inputManager.detachScene(this);
      inputManager.reset();
      touchControls.setGameplayVisible(false);
      delete document.documentElement.dataset.convoyDeck;
      delete document.documentElement.dataset.convoyCore;
      delete document.documentElement.dataset.convoyTime;
      delete document.documentElement.dataset.convoyState;
      delete document.documentElement.dataset.convoyDodge;
      delete document.documentElement.dataset.convoyPlayerX;
      delete document.documentElement.dataset.convoyGrounded;
      delete document.documentElement.dataset.convoySection;
      delete document.documentElement.dataset.convoyBoardable;
      delete document.documentElement.dataset.convoyCoreHp;
      delete document.documentElement.dataset.convoyLives;
    });

    events.emit(HUD_EVENTS.GAME_RESET);
    if (!this.scene.isActive(SCENE_KEYS.HUD)) {
      this.scene.launch(SCENE_KEYS.HUD, {
        characterId: this.char.id,
        practice: this.settings.practice,
        gameplaySceneKey: CONVOY_SCENE_KEY,
      });
    }
  }

  private emitHud(): void {
    const cfg = WEAPONS[this.inventory.active.id];
    const hud: HudSnapshot = {
      score: this.score,
      lives: this.lives,
      credits: this.credits,
      weaponLabel: cfg.shortLabel,
      weaponBadge: cfg.badge,
      ammo: this.inventory.active.ammo,
      bombs: this.bombs,
      elapsedSeconds: getElapsedSeconds(this.clock.now),
      stage: STAGE_LABEL,
      isGameOver: this.state === 'over',
      muted: soundManager.isMuted(),
      characterId: this.char.id,
      characterName: this.char.name,
      portraitKey: this.char.portraitKey ?? ASSET_KEYS.UI_PORTRAIT,
      isPractice: Boolean(this.settings.practice),
    };
    this.game.events.emit(HUD_EVENTS.STATE_UPDATED, hud);
    document.documentElement.dataset.convoyState = this.state;

    const snap = this.combat.snapshot(this.clock.now);
    const hp: BossHpSnapshot = {
      name: BOSS_NAME,
      visible: this.boss && this.state === 'play',
      hp: snap.coreHp,
      maxHp: snap.coreMaxHp,
      enraged: snap.phase === 2,
    };
    this.game.events.emit(HUD_EVENTS.BOSS_HP_UPDATED, hp);
  }

  private spawnFloatingText(x: number, y: number, label: string, colorHex: string): void {
    const tint = Number.parseInt(colorHex.replace('#', ''), 16);
    const txt = createPixelText(this, Math.round(x), Math.round(y), label, 8, tint)
      .setOrigin(0.5)
      .setDepth(DEPTHS.FLOATING_TEXT);

    this.tweens.add({
      targets: txt,
      y: Math.round(y) - 18,
      alpha: 0,
      duration: 620,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  private clearWarnings(): void {
    for (const cue of this.warnings.values()) cue.sprite.destroy();
    this.warnings.clear();
    this.clearDeckFire();
  }

  private explode(x: number, y: number, radius: number, heavy: boolean): void {
    spawnExplosionSprite(this, x, y, radius);
    soundManager.playExplosion(heavy);
    this.sparkEmitter.emitParticleAt(x, y, heavy ? 12 : 7);
    this.cameras.main.shake(
      heavy ? CAMERA_CONFIG.HEAVY_SHAKE_DURATION_MS : CAMERA_CONFIG.SHAKE_DURATION_MS,
      heavy ? CAMERA_CONFIG.HEAVY_SHAKE_INTENSITY : CAMERA_CONFIG.SHAKE_INTENSITY * 0.7
    );
  }

  private getScrollSpeedFactor(): number {
    const surgeSpeedBoost = this.homeSurgeVel > 0 ? 0.22 : this.homeSurgeVel < 0 ? -0.15 : 0;
    return this.screenTransition
      ? 2.6
      : Math.max(
          0.75,
          (this.boss ? 1.25 : this.sector === 2 ? 1.15 : 1.0) + surgeSpeedBoost
        );
  }

  private renderLocomotive(now: number, enemyOffset: number): void {
    const loco = this.locomotiveSprite;
    if (!loco) return;
    loco.setVisible(this.boss);
    if (this.bossStartedAt === null) return;

    const snap = this.combat.snapshot(now);
    const remaining = this.bossStartedAt + LOCOMOTIVE_ENTRY_MS - now;
    const progress = 1 - Phaser.Math.Clamp(remaining / LOCOMOTIVE_ROLL_IN_MS, 0, 1);
    const coreX = CORE_X + Math.round((1 - progress) * 235);
    const coreY = this.getCoreY();
    const enemyRailY = ENEMY_RAIL_Y + enemyOffset;
    const x = coreX - 116;

    loco.setPosition(x, enemyRailY);

    const damaged = snap.phase === 2;
    const charging = !this.openVisual && this.warnings.size > 0;
    if (isRealAssetLoaded(ASSET_KEYS.CONVOY_LOCOMOTIVE_SHEET)) {
      const targetAnim = this.openVisual
        ? damaged
          ? ANIM_KEYS.CONVOY_LOCO_DAMAGED_OPEN
          : ANIM_KEYS.CONVOY_LOCO_OPEN
        : charging
          ? damaged
            ? ANIM_KEYS.CONVOY_LOCO_DAMAGED_CHARGE
            : ANIM_KEYS.CONVOY_LOCO_CHARGE
          : damaged
            ? ANIM_KEYS.CONVOY_LOCO_DAMAGED_CLOSED
            : ANIM_KEYS.CONVOY_LOCO_CLOSED;
      safePlay(loco, targetAnim);
    } else {
      const fallbackKey = this.openVisual
        ? ASSET_KEYS.CONVOY_LOCOMOTIVE_OPEN
        : ASSET_KEYS.CONVOY_LOCOMOTIVE_CLOSED;
      if (loco.texture.key !== fallbackKey && this.textures.exists(fallbackKey)) {
        loco.setTexture(fallbackKey);
      }
    }

    // Preserve armor pixel detail on normal frames; brief crisp white-gold flash only on hits
    if (now < this.coreHitFlashUntil) {
      loco.setTint(0xffedd5);
    } else {
      loco.clearTint();
    }

    if (this.openVisual) {
      const pulse = 0.65 + 0.35 * Math.sin(now * 0.02);
      this.fx.fillStyle(0xfbbf24, 0.22 * pulse).fillCircle(coreX, coreY, 16);
      this.fx.lineStyle(2, 0xfef08a, 0.9 * pulse).strokeCircle(coreX, coreY, 12 + pulse * 2);
    }
  }

  private renderWarnings(now: number): void {
    const pulse = Math.floor(now / 65) % 2 === 0;
    const coreY = this.getCoreY();

    for (const cue of this.warnings.values()) {
      const wagon = this.decks.find((deck) => deck.id === cue.deck)!;
      const x = wagon.x + cue.offset;
      const y = wagon.y;
      const color = pulse ? 0xfef08a : 0xef4444;
      const incendiary = cue.kind === 'incendiary';
      const progress = Phaser.Math.Clamp(
        (now - cue.droppedAt) / (cue.impactAt - cue.droppedAt),
        0,
        1
      );

      // Multi-layered reactor charge orb on locomotive emitter during boss telegraphs
      if (this.boss) {
        const emitX = incendiary ? CORE_X + 68 : CORE_X + 18;
        const emitY = incendiary ? coreY - 14 : coreY - 26;
        const orbR = 7 + (pulse ? 3 : 0);
        this.fx.fillStyle(0xf97316, 0.36).fillCircle(emitX, emitY, orbR + 4);
        this.fx.fillStyle(0xfef08a, 0.72).fillCircle(emitX, emitY, orbR);
        this.fx.fillStyle(0xffffff, 0.95).fillCircle(emitX, emitY, Math.max(2, orbR - 4));
      }

      if (incendiary) {
        // Neo Geo pulsing danger corridor over the upper rescue wagon
        this.fx
          .fillStyle(0xdc2626, pulse ? 0.22 : 0.12)
          .fillRect(wagon.x, y - 22, wagon.width, 22);
        this.fx
          .lineStyle(pulse ? 2 : 1, color, 0.95)
          .lineBetween(wagon.x, y - 22, wagon.x + wagon.width, y - 22)
          .lineBetween(wagon.x, y - 1, wagon.x + wagon.width, y - 1);

        for (const fraction of [0.12, 0.5, 0.88]) {
          const mark = wagon.x + wagon.width * fraction;
          this.fx
            .fillStyle(color, 0.95)
            .fillTriangle(mark - 4, y - 32, mark + 4, y - 32, mark, y - 24);
          this.fx.lineStyle(1, 0xef4444, pulse ? 0.75 : 0.35).lineBetween(mark, y - 24, mark, y - 2);
        }

        const arcX = Phaser.Math.Linear(CORE_X + 68, x, progress);
        const arcY =
          Phaser.Math.Linear(cue.startY, y - 5, progress) - Math.sin(Math.PI * progress) * 48;
        cue.sprite
          .setPosition(Math.round(arcX), Math.round(arcY))
          .setScale(0.9 + (pulse ? 0.24 : 0))
          .setAngle(Math.floor(progress * 340));
      } else {
        // Neo Geo aerial drop reticle: pulsing triangle at top + laser sightline + boundary ticks
        const topY = 34;
        this.fx.fillStyle(color, 0.95).fillTriangle(x - 5, topY, x + 5, topY, x, topY + 8);
        this.fx.lineStyle(1, 0xef4444, pulse ? 0.68 : 0.3).lineBetween(x, topY + 8, x, y);
        this.fx
          .lineStyle(pulse ? 2 : 1, color, 0.92)
          .lineBetween(x - cue.radius, y - 1, x + cue.radius, y - 1);
        this.fx
          .lineStyle(1, 0xef4444, pulse ? 0.42 : 0.18)
          .lineBetween(x - cue.radius, y - 16, x - cue.radius, y)
          .lineBetween(x + cue.radius, y - 16, x + cue.radius, y);

        const bombY = Phaser.Math.Linear(cue.startY, y - 5, progress * progress);
        cue.sprite.setPosition(x, bombY).setAngle(Math.floor(progress * 360));
      }
    }
  }

  private renderBoardArrow(now: number): void {
    const rescue = this.decks[1];
    const showBoarding =
      this.sector === 3 &&
      !this.boss &&
      this.deck === 'home' &&
      rescue.aligned &&
      rescue.x < WIDTH - 16;
    if (!showBoarding || !isRealAssetLoaded(ASSET_KEYS.CONVOY_BOARD_ARROW)) {
      this.boardArrow.setVisible(false);
      return;
    }
    const bob = Math.round(Math.sin(now * 0.01) * 3);
    this.boardArrow
      .setPosition(Math.round(rescue.x + 26), Math.round(rescue.y - 30 + bob))
      .setFlipY(false)
      .setVisible(true);
  }

  private render(now: number): void {
    const speedFactor = this.getScrollSpeedFactor();
    this.far.tilePositionX = Math.floor(now * 0.028 * speedFactor);
    this.near.tilePositionX = Math.floor(now * 0.082 * speedFactor);

    const upperOffset = Math.round(this.trackElevY * 0.5);
    const enemyOffset = Math.round(this.trackElevY * 0.65);
    this.railReinforceTile
      .setVisible(this.boardingStartedAt === null)
      .setY(REINFORCEMENT_RAIL_Y + upperOffset);
    this.railReinforceTile.tilePositionX = Math.floor(now * 0.105 * speedFactor);

    this.railEnemyTile.setY(ENEMY_RAIL_Y + enemyOffset);
    this.railEnemyTile.tilePositionX = Math.floor(now * 0.125 * speedFactor);

    this.railMainTile.setY(CONVOY_RAIL_Y + this.trackElevY);
    this.railMainTile.tilePositionX = Math.floor(now * 0.165 * speedFactor);

    this.fx.clear();

    this.emptyCarriers = this.emptyCarriers.filter((carrier) => {
      const progress = (now - carrier.departedAt) / 1300;
      if (progress >= 1) {
        carrier.sprite?.destroy();
        return false;
      }
      const x = Math.round(Phaser.Math.Linear(carrier.x, carrier.exitX, progress));
      const railY = carrier.onEnemyRail ? this.decks[1].railY : REINFORCEMENT_RAIL_Y + upperOffset;
      carrier.sprite?.setPosition(x, railY);
      return true;
    });

    for (const guard of this.guards) {
      const { side, nextShot, flashUntil } = guard;
      if (side === 'above' || now < guard.stunnedUntil) continue;
      const elapsed = now - guard.enteredAt;
      const canAttack =
        side === 'support'
          ? elapsed >= SUPPORT_ARRIVAL_MS && elapsed < INCENDIARY_BURN_MS
          : side === 'rescue' || side === 'guard'
            ? Number.isFinite(nextShot)
            : elapsed >= GUARD_BOARD_MS && guard.landed;
      if (canAttack && (nextShot - now < 380 || flashUntil > now)) {
        const { x, y } = guardMuzzle(guard);
        const firing = flashUntil > now;
        this.fx
          .fillStyle(firing ? 0xffedd5 : 0xfbbf24, firing ? 1 : 0.85)
          .fillCircle(x, y, firing ? 4 : 2);
      }
    }

    for (const deck of this.decks) {
      const visible = deck.x < WIDTH && deck.x + deck.width > -20;
      const art = this.cartArt.get(deck.id);
      if (art) {
        art
          .setPosition(
            Math.round(deck.x),
            Math.round(deck.railY + (deck.id === 'home' ? this.railBumpY : 0))
          )
          .setVisible(visible);
      }
    }

    this.renderLocomotive(now, enemyOffset);
    this.renderDeckFire(now);
    this.renderWarnings(now);
    this.renderBoardArrow(now);

    document.documentElement.dataset.convoyDeck = this.deck;
    document.documentElement.dataset.convoyCore = this.openVisual ? 'open' : 'closed';
    document.documentElement.dataset.convoyTime = String(getElapsedSeconds(now));
    document.documentElement.dataset.convoyState = this.state;
    if (import.meta.env.DEV) {
      const dataset = document.documentElement.dataset;
      dataset.convoyPlayerX = String(Math.round(this.playerX));
      dataset.convoyGrounded = String(this.grounded);
      dataset.convoySection = this.boss
        ? 'locomotive'
        : this.sector === 3
          ? 'boarding'
          : `pursuit-${this.sector}`;
      dataset.convoyCoreHp = String(this.combat.snapshot(now).coreHp);
      dataset.convoyLives = String(this.lives);
      const warning = this.warnings.values().next().value;
      const wagon = warning && this.decks.find((deck) => deck.id === warning.deck);
      dataset.convoyDodge =
        warning && wagon
          ? [wagon.x + warning.offset, warning.radius, Math.max(0, warning.impactAt - now)]
              .map(Math.round)
              .join(',')
          : '';
    }
  }
}
