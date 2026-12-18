import { STAGE_4 } from './abyss';
import {
  CRATE_CONFIG,
  ENEMY_CONFIG,
  GAME_CONFIG,
  TEXTURE_KEYS,
} from './constants';
import type { CharacterId } from './characters';
import type { WeaponId } from './weapons';
import type { PickupKind } from '../entities/Pickup';
import type {
  ShieldTrooperVariant,
  WaveEnemyKind,
  WaveZoneDef,
} from '../systems/WaveManager';

// Side-scrolling stages share GameScene. The convoy uses its own scene.
export type StageId = 1 | 2 | 4;
export type CampaignNextStageId = 2 | 3;
export type BossType = 'TERRA_DREADNOUGHT' | 'VULCAN_02' | 'LEVIATHAN';

export interface CarryOverState {
  score: number;
  lives: number;
  credits: number;
  rescuedAllies: number;
  weaponId: WeaponId;
  ammo: number | null;
  weaponStash?: { id: WeaponId; ammo: number | null }[];
  bombs: number;
  characterId?: CharacterId;
}

export interface GameSceneInitData {
  stageId?: StageId;
  characterId?: CharacterId;
  carryOverState?: CarryOverState;
  practice?: boolean;
}

export interface GroundSegmentDef {
  readonly x: number;
  readonly width: number;
}

export interface PlatformDef {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  /** Solid girders prevent accidental drop-through into lava */
  readonly solid?: boolean;
}

export interface LavaPitDef {
  readonly x: number;
  readonly width: number;
}

export interface MagmaHazardDef {
  readonly x: number;
  readonly intervalMs: number;
  readonly initialDelayMs: number;
  readonly warnMs: number;
  readonly peakHeight: number;
}

export interface CrateDef {
  readonly x: number;
  readonly y: number;
  readonly drop?: PickupKind;
}

export interface RoamingEnemyDef {
  readonly kind: WaveEnemyKind;
  readonly variant?: ShieldTrooperVariant;
  readonly x: number;
  readonly y: number;
  readonly patrolMinX?: number;
  readonly patrolMaxX?: number;
  readonly introducesMelee?: boolean;
}

export interface AllySpawnDef {
  readonly x: number;
  readonly y: number;
  readonly drop: PickupKind;
}

export interface StaticPickupDef {
  readonly x: number;
  readonly y: number;
  readonly kind: PickupKind;
}

export interface ScaffoldPoleDef {
  readonly x: number;
  readonly y: number;
  readonly height: number;
}

export interface StagePalette {
  readonly bgFarKey: string;
  readonly bgMidKey: string;
  readonly groundTileKey: string;
  readonly platformTileKey: string;
  readonly sectorPrefix: string;
  readonly sectorColor: string;
  readonly bossSectorLabel: string;
  readonly bossSectorColor: string;
  readonly labelBgColor: string;
  readonly bulkheadMainColor: number;
  readonly bulkheadAccentColor: number;
  readonly bulkheadStripeColor: number;
  readonly scaffoldPoleColor: number;
  readonly lavaSurfaceY: number;
}

export interface StageBossConfig {
  readonly type: BossType;
  readonly barName: string;
  readonly warningName: string;
  readonly maxHp: number;
  readonly arenaLeftX: number;
  readonly teleportX: number;
  readonly teleportY: number;
}

export interface StageConfig {
  readonly id: StageId;
  readonly name: string;
  readonly subtitle: string;
  readonly worldWidth: number;
  readonly spawnX: number;
  readonly spawnY: number;
  readonly nextStageId: CampaignNextStageId | null;
  readonly palette: StagePalette;
  readonly groundSegments: ReadonlyArray<GroundSegmentDef>;
  readonly lavaPits: ReadonlyArray<LavaPitDef>;
  readonly magmaHazards: ReadonlyArray<MagmaHazardDef>;
  readonly platforms: ReadonlyArray<PlatformDef>;
  readonly scaffoldPoles: ReadonlyArray<ScaffoldPoleDef>;
  readonly crates: ReadonlyArray<CrateDef>;
  readonly roamingEnemies: ReadonlyArray<RoamingEnemyDef>;
  readonly allies: ReadonlyArray<AllySpawnDef>;
  readonly pickups: ReadonlyArray<StaticPickupDef>;
  readonly waveZones: ReadonlyArray<WaveZoneDef>;
  readonly boss: StageBossConfig;
}

const GROUND_Y = GAME_CONFIG.GROUND_Y;
const GROUND_CRATE_Y = GROUND_Y - CRATE_CONFIG.HEIGHT / 2;

export const STAGE_1: StageConfig = {
  id: 1,
  name: 'STAGE 1-1',
  subtitle: 'SUBTERRANEAN SECTOR',
  worldWidth: 4800,
  spawnX: 64,
  spawnY: 210,
  nextStageId: 2,
  palette: {
    bgFarKey: TEXTURE_KEYS.BG_FAR,
    bgMidKey: TEXTURE_KEYS.BG_MID,
    groundTileKey: TEXTURE_KEYS.GROUND_TILE,
    platformTileKey: TEXTURE_KEYS.PLATFORM_TILE,
    sectorPrefix: 'SEC',
    sectorColor: '#64748b',
    bossSectorLabel: 'BOSS CHAMBER',
    bossSectorColor: '#f87171',
    labelBgColor: '#0f172a',
    bulkheadMainColor: 0x1e293b,
    bulkheadAccentColor: 0xb91c1c,
    bulkheadStripeColor: 0xd97706,
    scaffoldPoleColor: 0x334155,
    lavaSurfaceY: 252,
  },
  groundSegments: [{ x: 0, width: 4800 }],
  lavaPits: [],
  magmaHazards: [],
  platforms: [
    // Early tunnel platforms
    { x: 220, y: 186, width: 128 },
    // Zone 1 combat catwalks
    { x: 690, y: 186, width: 128 },
    { x: 850, y: 136, width: 96 },
    // Zone 2 combat catwalks
    { x: 1400, y: 184, width: 160 },
    { x: 1610, y: 146, width: 104 },
    // Zone 3 (MechWalker) catwalk
    { x: 2050, y: 184, width: 128 },
    // Mid-tunnel sniper catwalk (SEC-800M)
    { x: 2520, y: 186, width: 128 },
    // Zone 4 (Barricade) two-tier catwalks (SEC-925M)
    { x: 2840, y: 186, width: 136 },
    { x: 3020, y: 144, width: 120 },
    // Deep tunnel catwalk (SEC-1050M)
    { x: 3340, y: 184, width: 144 },
    // Zone 5 (Garrison) combat catwalks (SEC-1175M)
    { x: 3630, y: 186, width: 128 },
    { x: 3820, y: 144, width: 128 },
    // Boss Arena left-side two-tier metal scaffolding (4320..4800)
    { x: 4342, y: 186, width: 128 },
    { x: 4366, y: 144, width: 96 },
  ],
  scaffoldPoles: [
    { x: 4348, y: 186, height: GROUND_Y - 186 },
    { x: 4460, y: 186, height: GROUND_Y - 186 },
    { x: 4372, y: 144, height: 42 },
    { x: 4452, y: 144, height: 42 },
  ],
  crates: [
    { x: 175, y: GROUND_CRATE_Y },
    { x: 318, y: 186 - CRATE_CONFIG.HEIGHT / 2 },
    { x: 468, y: GROUND_CRATE_Y },
    { x: 754, y: 186 - CRATE_CONFIG.HEIGHT / 2, drop: 'EXTRA_LIFE' },
    { x: 1528, y: 184 - CRATE_CONFIG.HEIGHT / 2 },
    { x: 1695, y: GROUND_CRATE_Y },
    { x: 2114, y: 184 - CRATE_CONFIG.HEIGHT / 2, drop: 'EXTRA_LIFE' },
    { x: 2584, y: 186 - CRATE_CONFIG.HEIGHT / 2 },
    { x: 2680, y: GROUND_CRATE_Y },
    { x: 2920, y: 186 - CRATE_CONFIG.HEIGHT / 2 },
    { x: 3420, y: 184 - CRATE_CONFIG.HEIGHT / 2, drop: 'BOMB' },
    { x: 3700, y: 186 - CRATE_CONFIG.HEIGHT / 2 },
    { x: 4160, y: GROUND_CRATE_Y },
  ],
  roamingEnemies: [
    {
      kind: 'SHIELD_TROOPER',
      x: 364,
      y: GROUND_Y,
      patrolMinX: 326,
      introducesMelee: true,
    },
    { kind: 'RIFLEMAN', x: 644, y: GROUND_Y, patrolMinX: 612 },
    { kind: 'SPIDER_DRONE', x: 760, y: 118 },
    { kind: 'RIFLEMAN', x: 1160, y: GROUND_Y },
    { kind: 'RIFLEMAN', x: 1280, y: GROUND_Y },
    { kind: 'RIFLEMAN', x: 1890, y: GROUND_Y },
    { kind: 'RIFLEMAN', x: 2560, y: 186, patrolMinX: 2530, patrolMaxX: 2636 },
    { kind: 'RIFLEMAN', x: 2660, y: GROUND_Y },
    { kind: 'SHIELD_TROOPER', x: 2760, y: GROUND_Y, patrolMinX: 2700, patrolMaxX: 2820 },
    { kind: 'RIFLEMAN', x: 3390, y: 184, patrolMinX: 3352, patrolMaxX: 3472 },
    { kind: 'SPIDER_DRONE', x: 3470, y: 114 },
    { kind: 'RIFLEMAN', x: 3520, y: GROUND_Y },
    { kind: 'RIFLEMAN', x: 4120, y: GROUND_Y },
    { kind: 'RIFLEMAN', x: 4210, y: GROUND_Y },
  ],
  allies: [
    { x: 256, y: 186, drop: 'SHOTGUN' },
    { x: 896, y: 136, drop: 'ROCKET' },
    { x: 1668, y: 146, drop: 'LASER' },
    { x: 3080, y: 144, drop: 'SHOTGUN' },
    { x: 3884, y: 144, drop: 'ROCKET' },
  ],
  pickups: [{ x: 4406, y: 186, kind: 'BOMB' }],
  waveZones: [
    {
      id: 'zone-1',
      triggerX: 840,
      lockScrollX: 680,
      waves: [
        [
          { kind: 'SHIELD_TROOPER', offsetX: 468, y: GROUND_Y },
          { kind: 'RIFLEMAN', offsetX: 362, y: GROUND_Y, delayMs: 490 },
          { kind: 'SPIDER_DRONE', offsetX: 436, y: 106, delayMs: 1430 },
          { kind: 'RIFLEMAN', offsetX: 20, y: GROUND_Y, delayMs: 2340 },
        ],
        [
          { kind: 'RIFLEMAN', offsetX: 468, y: GROUND_Y },
          { kind: 'SHIELD_TROOPER', offsetX: 442, y: GROUND_Y, delayMs: 450 },
          { kind: 'RIFLEMAN', offsetX: 24, y: GROUND_Y, delayMs: 700 },
          { kind: 'SPIDER_DRONE', offsetX: 24, y: 112, delayMs: 900 },
        ],
      ],
    },
    {
      id: 'zone-2',
      triggerX: 1500,
      lockScrollX: 1340,
      waves: [
        [
          { kind: 'RIFLEMAN', offsetX: 88, y: 184, patrolMinOffset: 68, patrolMaxOffset: 136 },
          { kind: 'SHIELD_TROOPER', offsetX: 440, y: GROUND_Y, delayMs: 350 },
          { kind: 'SPIDER_DRONE', offsetX: 458, y: 108, delayMs: 970 },
          { kind: 'RIFLEMAN', offsetX: 18, y: GROUND_Y, delayMs: 1410 },
        ],
        [
          { kind: 'SHIELD_TROOPER', offsetX: 18, y: GROUND_Y },
          { kind: 'RIFLEMAN', offsetX: 468, y: GROUND_Y, delayMs: 300 },
          { kind: 'RIFLEMAN', offsetX: 426, y: GROUND_Y, delayMs: 700 },
          { kind: 'RIFLEMAN', offsetX: 32, y: GROUND_Y, delayMs: 1050 },
        ],
      ],
    },
    {
      id: 'zone-3-mech',
      triggerX: 2140,
      lockScrollX: 1980,
      waves: [
        [
          {
            kind: 'MECH_WALKER',
            offsetX: 400,
            delayMs: 1000,
            y: GROUND_Y,
            patrolMinOffset: 245,
            patrolMaxOffset: 432,
          },
          { kind: 'RIFLEMAN', offsetX: 98, y: 184, patrolMinOffset: 78, patrolMaxOffset: 115, delayMs: 3140 },
          { kind: 'SPIDER_DRONE', offsetX: 396, y: 100, delayMs: 3950 },
          { kind: 'RIFLEMAN', offsetX: 22, y: GROUND_Y, delayMs: 4830 },
        ],
      ],
    },
    {
      id: 'zone-4-barricade',
      triggerX: 2940,
      lockScrollX: 2780,
      waves: [
        [
          { kind: 'RIFLEMAN', offsetX: 468, y: GROUND_Y },
          { kind: 'RIFLEMAN', offsetX: 430, y: GROUND_Y, delayMs: 320 },
          { kind: 'SHIELD_TROOPER', offsetX: 460, y: GROUND_Y, delayMs: 650 },
          { kind: 'RIFLEMAN', offsetX: 20, y: GROUND_Y, delayMs: 950 },
        ],
        [
          { kind: 'SPIDER_DRONE', offsetX: 456, y: 104 },
          { kind: 'RIFLEMAN', offsetX: 468, y: GROUND_Y, delayMs: 300 },
          { kind: 'RIFLEMAN', offsetX: 24, y: GROUND_Y, delayMs: 600 },
          { kind: 'SHIELD_TROOPER', offsetX: 444, y: GROUND_Y, delayMs: 950 },
          { kind: 'RIFLEMAN', offsetX: 412, y: GROUND_Y, delayMs: 1300 },
        ],
      ],
    },
    {
      id: 'zone-5-garrison',
      triggerX: 3720,
      lockScrollX: 3560,
      waves: [
        [
          { kind: 'RIFLEMAN', offsetX: 94, y: 186, patrolMinOffset: 78, patrolMaxOffset: 120 },
          { kind: 'RIFLEMAN', offsetX: 24, y: GROUND_Y, delayMs: 520 },
          {
            kind: 'MECH_WALKER',
            offsetX: 465,
            y: GROUND_Y,
            patrolMinOffset: 245,
            patrolMaxOffset: 432,
            delayMs: 600,
          },
          { kind: 'RIFLEMAN', offsetX: 183, y: 186, patrolMinOffset: 163, patrolMaxOffset: 191, delayMs: 2090 },
        ],
        [
          { kind: 'SHIELD_TROOPER', offsetX: 468, y: GROUND_Y },
          { kind: 'RIFLEMAN', offsetX: 440, y: GROUND_Y, delayMs: 350 },
          { kind: 'RIFLEMAN', offsetX: 20, y: GROUND_Y, delayMs: 650 },
          { kind: 'SPIDER_DRONE', offsetX: 456, y: 102, delayMs: 900 },
        ],
      ],
    },
    {
      id: 'boss-arena',
      triggerX: 4420,
      lockScrollX: 4800 - GAME_CONFIG.WIDTH,
      waves: [],
      isBossArena: true,
      safeRespawn: { x: 4390, y: 186 },
    },
  ],
  boss: {
    type: 'TERRA_DREADNOUGHT',
    barName: ENEMY_CONFIG.TERRA_DREADNOUGHT.NAME,
    warningName: ENEMY_CONFIG.TERRA_DREADNOUGHT.NAME,
    maxHp: ENEMY_CONFIG.TERRA_DREADNOUGHT.HP,
    arenaLeftX: 4320,
    teleportX: 4424,
    teleportY: GROUND_Y,
  },
};

export const STAGE_2: StageConfig = {
  id: 2,
  name: 'STAGE 2-1',
  subtitle: 'MOLTEN CORE',
  worldWidth: 4800,
  spawnX: 64,
  spawnY: 210,
  nextStageId: 3,
  palette: {
    bgFarKey: TEXTURE_KEYS.BG_FAR_VOLCANIC,
    bgMidKey: TEXTURE_KEYS.BG_MID_VOLCANIC,
    groundTileKey: TEXTURE_KEYS.GROUND_TILE_VOLCANIC,
    platformTileKey: TEXTURE_KEYS.PLATFORM_TILE_VOLCANIC,
    sectorPrefix: 'CORE',
    sectorColor: '#fb923c',
    bossSectorLabel: 'MAGMA CHAMBER',
    bossSectorColor: '#f87171',
    labelBgColor: '#1f0b0b',
    bulkheadMainColor: 0x2b1414,
    bulkheadAccentColor: 0xea580c,
    bulkheadStripeColor: 0xfacc15,
    scaffoldPoleColor: 0x451a1a,
    lavaSurfaceY: 248,
  },
  // Non-continuous floor separated by volcanic lava pits
  groundSegments: [
    { x: 0, width: 310 },
    { x: 520, width: 250 },
    { x: 1160, width: 380 },
    { x: 1840, width: 600 },
    { x: 2860, width: 540 },
    { x: 3660, width: 400 },
  ],
  lavaPits: [
    { x: 310, width: 210 },
    { x: 770, width: 390 },
    { x: 1540, width: 300 },
    { x: 2440, width: 420 },
    { x: 3400, width: 260 },
    { x: 4060, width: 740 }, // Extends across pre-boss crossing & Vulcan-02 Boss Lake
  ],
  // Periodic rising magma columns/fireballs with surface bubbling telegraph
  magmaHazards: [
    { x: 332, intervalMs: 3600, initialDelayMs: 900, warnMs: 850, peakHeight: 96 },
    { x: 494, intervalMs: 3900, initialDelayMs: 2200, warnMs: 850, peakHeight: 102 },
    { x: 918, intervalMs: 4200, initialDelayMs: 1400, warnMs: 900, peakHeight: 106 },
    { x: 1694, intervalMs: 3500, initialDelayMs: 1000, warnMs: 850, peakHeight: 108 },
    { x: 1824, intervalMs: 3800, initialDelayMs: 2400, warnMs: 850, peakHeight: 94 },
    { x: 2600, intervalMs: 3800, initialDelayMs: 1100, warnMs: 850, peakHeight: 102 },
    { x: 2742, intervalMs: 4100, initialDelayMs: 2500, warnMs: 850, peakHeight: 98 },
    { x: 3538, intervalMs: 3700, initialDelayMs: 1300, warnMs: 850, peakHeight: 104 },
    { x: 4202, intervalMs: 3700, initialDelayMs: 1200, warnMs: 850, peakHeight: 104 },
    { x: 4491, intervalMs: 4800, initialDelayMs: 2800, warnMs: 950, peakHeight: 92 },
  ],
  platforms: [
    // Opening catwalk
    { x: 176, y: 186, width: 112 },
    // Bridge across Lava Pit 1 (310..520)
    { x: 350, y: 196, width: 120, solid: true },
    // Zone 1 Molten Foundry Catwalks over Lava Pit 2 (770..1160)
    { x: 786, y: 210, width: 112, solid: true },
    { x: 938, y: 210, width: 120, solid: true },
    { x: 1088, y: 216, width: 64, solid: true },
    { x: 840, y: 152, width: 128 },
    { x: 1012, y: 152, width: 112 },
    // Mid-stage catwalk over Ground Segment 3
    { x: 1320, y: 184, width: 128 },
    // Stepping bridges across Lava Pit 3 (1540..1840)
    { x: 1580, y: 204, width: 96, solid: true },
    { x: 1712, y: 178, width: 96, solid: true },
    // Zone 2 elevated catwalks over Ground Segment 4 (1840..2440)
    { x: 1930, y: 184, width: 128 },
    { x: 2110, y: 146, width: 120 },
    // Foundry Chasm stepping bridges across Lava Pit 4 (2440..2860)
    { x: 2472, y: 204, width: 112, solid: true },
    { x: 2616, y: 184, width: 112, solid: true },
    { x: 2756, y: 204, width: 84, solid: true },
    // Zone 3 Refinery Deck catwalks over Ground Segment 5 (2860..3400)
    { x: 2960, y: 186, width: 136 },
    { x: 3150, y: 146, width: 128 },
    // Stepping bridges across Lava Pit 5 (3400..3660)
    { x: 3432, y: 204, width: 96, solid: true },
    { x: 3550, y: 186, width: 88, solid: true },
    // Zone 4 Pre-boss Forge catwalks over Ground Segment 6 (3660..4060)
    { x: 3710, y: 186, width: 128 },
    { x: 3890, y: 146, width: 112 },
    // Pre-boss lava crossing (4060..4320)
    { x: 4092, y: 206, width: 96, solid: true },
    { x: 4216, y: 196, width: 96, solid: true },
    // Vulcan-02 Boss Arena broken metal platforms over Lava Lake (4320..4800)
    // Lower deck covers beneath the upper drop gap so descending never drops into lava
    { x: 4328, y: 204, width: 148, solid: true },
    { x: 4506, y: 204, width: 84, solid: true },
    // Upper deck: wide 56px center gap (4422..4478) for effortless walking drop-down
    { x: 4334, y: 148, width: 88 },
    { x: 4478, y: 148, width: 102 },
  ],
  scaffoldPoles: [
    // Support trusses plunging into the lava beneath catwalks
    { x: 358, y: 204, height: 50 },
    { x: 458, y: 204, height: 50 },
    { x: 796, y: 218, height: 36 },
    { x: 884, y: 218, height: 36 },
    { x: 948, y: 218, height: 36 },
    { x: 1044, y: 218, height: 36 },
    { x: 854, y: 158, height: 52 },
    { x: 954, y: 158, height: 52 },
    { x: 1590, y: 212, height: 42 },
    { x: 1662, y: 212, height: 42 },
    { x: 1722, y: 186, height: 68 },
    { x: 1794, y: 186, height: 68 },
    // Pit 4 Foundry Chasm bridge trusses
    { x: 2482, y: 212, height: 42 },
    { x: 2570, y: 212, height: 42 },
    { x: 2626, y: 192, height: 62 },
    { x: 2714, y: 192, height: 62 },
    { x: 2766, y: 212, height: 42 },
    { x: 2828, y: 212, height: 42 },
    // Pit 5 bridge trusses
    { x: 3442, y: 212, height: 42 },
    { x: 3514, y: 212, height: 42 },
    { x: 3560, y: 194, height: 60 },
    { x: 3624, y: 194, height: 60 },
    // Pre-boss crossing trusses
    { x: 4102, y: 214, height: 40 },
    { x: 4174, y: 214, height: 40 },
    { x: 4226, y: 204, height: 50 },
    { x: 4298, y: 204, height: 50 },
    // Boss arena broken scaffold trusses
    { x: 4338, y: 212, height: 42 },
    { x: 4462, y: 212, height: 42 },
    { x: 4516, y: 212, height: 42 },
    { x: 4578, y: 212, height: 42 },
    { x: 4344, y: 156, height: 48 },
    { x: 4410, y: 156, height: 48 },
    { x: 4488, y: 156, height: 48 },
    { x: 4568, y: 156, height: 48 },
  ],
  crates: [
    { x: 232, y: 186 - CRATE_CONFIG.HEIGHT / 2 },
    { x: 586, y: GROUND_CRATE_Y },
    { x: 1264, y: GROUND_CRATE_Y },
    { x: 1418, y: 184 - CRATE_CONFIG.HEIGHT / 2, drop: 'EXTRA_LIFE' },
    { x: 1978, y: 184 - CRATE_CONFIG.HEIGHT / 2, drop: 'EXTRA_LIFE' },
    { x: 3040, y: 186 - CRATE_CONFIG.HEIGHT / 2, drop: 'EXTRA_LIFE' },
    { x: 3320, y: GROUND_CRATE_Y },
    { x: 3774, y: 186 - CRATE_CONFIG.HEIGHT / 2 },
  ],
  roamingEnemies: [
    { kind: 'SPIDER_DRONE', x: 438, y: 112 },
    {
      kind: 'RIFLEMAN',
      x: 580,
      y: GROUND_Y,
      patrolMinX: 536,
      patrolMaxX: 640,
    },
    {
      kind: 'SHIELD_TROOPER',
      variant: 'thermal',
      x: 690,
      y: GROUND_Y,
      patrolMinX: 600,
      patrolMaxX: 748,
    },
    {
      kind: 'RIFLEMAN',
      x: 1240,
      y: GROUND_Y,
      patrolMinX: 1178,
      patrolMaxX: 1320,
    },
    {
      kind: 'SHIELD_TROOPER',
      variant: 'thermal',
      x: 1380,
      y: GROUND_Y,
      patrolMinX: 1190,
      patrolMaxX: 1514,
    },
    {
      kind: 'RIFLEMAN',
      x: 1470,
      y: GROUND_Y,
      patrolMinX: 1390,
      patrolMaxX: 1522,
    },
    { kind: 'SPIDER_DRONE', x: 1732, y: 102 },
    {
      kind: 'RIFLEMAN',
      x: 2530,
      y: 204,
      patrolMinX: 2484,
      patrolMaxX: 2572,
    },
    {
      kind: 'RIFLEMAN',
      x: 2672,
      y: 184,
      patrolMinX: 2628,
      patrolMaxX: 2716,
    },
    { kind: 'SPIDER_DRONE', x: 2760, y: 106 },
    {
      kind: 'RIFLEMAN',
      x: 2910,
      y: GROUND_Y,
      patrolMinX: 2876,
      patrolMaxX: 2990,
    },
    {
      kind: 'RIFLEMAN',
      x: 3480,
      y: 204,
      patrolMinX: 3444,
      patrolMaxX: 3516,
    },
    { kind: 'SPIDER_DRONE', x: 3580, y: 108 },
    {
      kind: 'RIFLEMAN',
      x: 4140,
      y: 206,
      patrolMinX: 4104,
      patrolMaxX: 4176,
    },
  ],
  // AllyNpc on elevated platforms keeping heavy weapons flowing across all 4 zones
  allies: [
    { x: 904, y: 152, drop: 'ROCKET' },
    { x: 2170, y: 146, drop: 'LASER' },
    { x: 3214, y: 146, drop: 'SHOTGUN' },
    { x: 3946, y: 146, drop: 'ROCKET' },
  ],
  pickups: [
    { x: 210, y: 186, kind: 'SHOTGUN' },
    { x: 4390, y: 204, kind: 'BOMB' },
  ],
  waveZones: [
    {
      id: 'stage2-zone-1',
      triggerX: 900,
      lockScrollX: 740,
      safeRespawn: { x: 840, y: 210 },
      waves: [
        [
          {
            kind: 'SHIELD_TROOPER',
            variant: 'thermal',
            offsetX: 275,
            y: 210,
            patrolMinOffset: 208,
            patrolMaxOffset: 308,
          },
          { kind: 'SPIDER_DRONE', offsetX: 452, y: 98, delayMs: 350 },
          {
            kind: 'RIFLEMAN',
            offsetX: 444,
            y: GROUND_Y,
            patrolMinOffset: 428,
            patrolMaxOffset: 466,
            delayMs: 700,
          },
          {
            kind: 'RIFLEMAN',
            offsetX: 112,
            y: 210,
            patrolMinOffset: 58,
            patrolMaxOffset: 146,
            delayMs: 1050,
          },
        ],
        [
          {
            kind: 'SHIELD_TROOPER',
            variant: 'thermal',
            offsetX: 332,
            y: 152,
            patrolMinOffset: 282,
            patrolMaxOffset: 374,
          },
          {
            kind: 'RIFLEMAN',
            offsetX: 448,
            y: GROUND_Y,
            patrolMinOffset: 428,
            patrolMaxOffset: 466,
            delayMs: 300,
          },
          { kind: 'SPIDER_DRONE', offsetX: 28, y: 104, delayMs: 500 },
          { kind: 'SPIDER_DRONE', offsetX: 454, y: 96, delayMs: 850 },
        ],
      ],
    },
    {
      id: 'stage2-zone-2',
      triggerX: 2050,
      lockScrollX: 1890,
      safeRespawn: { x: 1960, y: GROUND_Y },
      waves: [
        [
          {
            kind: 'MECH_WALKER',
            offsetX: 458,
            y: GROUND_Y,
            patrolMinOffset: 245,
            patrolMaxOffset: 430,
          },
          { kind: 'RIFLEMAN', offsetX: 430, y: GROUND_Y, delayMs: 400 },
          {
            kind: 'SHIELD_TROOPER',
            variant: 'thermal',
            offsetX: 446,
            y: GROUND_Y,
            delayMs: 750,
            patrolMinOffset: 90,
            patrolMaxOffset: 436,
          },
          { kind: 'SPIDER_DRONE', offsetX: 452, y: 96, delayMs: 1050 },
        ],
        [
          { kind: 'RIFLEMAN', offsetX: 30, y: GROUND_Y },
          {
            kind: 'SHIELD_TROOPER',
            variant: 'thermal',
            offsetX: 56,
            y: GROUND_Y,
            delayMs: 350,
            patrolMinOffset: 28,
            patrolMaxOffset: 420,
          },
          { kind: 'RIFLEMAN', offsetX: 446, y: GROUND_Y, delayMs: 600 },
          { kind: 'RIFLEMAN', offsetX: 416, y: GROUND_Y, delayMs: 950 },
          { kind: 'SPIDER_DRONE', offsetX: 452, y: 102, delayMs: 1100 },
        ],
      ],
    },
    {
      id: 'stage2-zone-3',
      triggerX: 3060,
      lockScrollX: 2900,
      safeRespawn: { x: 2960, y: GROUND_Y },
      waves: [
        [
          { kind: 'RIFLEMAN', offsetX: 452, y: GROUND_Y },
          { kind: 'RIFLEMAN', offsetX: 24, y: GROUND_Y, delayMs: 300 },
          {
            kind: 'SHIELD_TROOPER',
            variant: 'thermal',
            offsetX: 436,
            y: GROUND_Y,
            delayMs: 650,
            patrolMinOffset: 100,
            patrolMaxOffset: 446,
          },
          { kind: 'RIFLEMAN', offsetX: 418, y: GROUND_Y, delayMs: 1000 },
        ],
        [
          { kind: 'SPIDER_DRONE', offsetX: 454, y: 100 },
          { kind: 'RIFLEMAN', offsetX: 452, y: GROUND_Y, delayMs: 300 },
          { kind: 'RIFLEMAN', offsetX: 30, y: GROUND_Y, delayMs: 550 },
          {
            kind: 'SHIELD_TROOPER',
            variant: 'thermal',
            offsetX: 28,
            y: GROUND_Y,
            delayMs: 900,
            patrolMinOffset: 24,
            patrolMaxOffset: 430,
          },
          { kind: 'RIFLEMAN', offsetX: 430, y: GROUND_Y, delayMs: 1200 },
        ],
      ],
    },
    {
      id: 'stage2-zone-4',
      triggerX: 3760,
      lockScrollX: 3600,
      safeRespawn: { x: 3700, y: GROUND_Y },
      waves: [
        [
          {
            kind: 'MECH_WALKER',
            offsetX: 444,
            y: GROUND_Y,
            patrolMinOffset: 240,
            patrolMaxOffset: 438,
          },
          {
            kind: 'RIFLEMAN',
            offsetX: 422,
            y: GROUND_Y,
            patrolMinOffset: 84,
            patrolMaxOffset: 446,
            delayMs: 450,
          },
          {
            kind: 'RIFLEMAN',
            offsetX: 82,
            y: GROUND_Y,
            patrolMinOffset: 76,
            patrolMaxOffset: 380,
            delayMs: 850,
          },
          { kind: 'SPIDER_DRONE', offsetX: 452, y: 98, delayMs: 1150 },
        ],
        [
          {
            kind: 'SHIELD_TROOPER',
            variant: 'thermal',
            offsetX: 438,
            y: GROUND_Y,
            patrolMinOffset: 90,
            patrolMaxOffset: 446,
          },
          {
            kind: 'RIFLEMAN',
            offsetX: 410,
            y: GROUND_Y,
            patrolMinOffset: 84,
            patrolMaxOffset: 446,
            delayMs: 320,
          },
          {
            kind: 'RIFLEMAN',
            offsetX: 84,
            y: GROUND_Y,
            patrolMinOffset: 76,
            patrolMaxOffset: 430,
            delayMs: 640,
          },
          { kind: 'SPIDER_DRONE', offsetX: 34, y: 104, delayMs: 880 },
          {
            kind: 'RIFLEMAN',
            offsetX: 442,
            y: GROUND_Y,
            patrolMinOffset: 90,
            patrolMaxOffset: 446,
            delayMs: 1150,
          },
        ],
      ],
    },
    {
      id: 'stage2-boss-arena',
      triggerX: 4385,
      lockScrollX: 4800 - GAME_CONFIG.WIDTH,
      waves: [],
      isBossArena: true,
      safeRespawn: { x: 4384, y: 204 },
    },
  ],
  boss: {
    type: 'VULCAN_02',
    barName: ENEMY_CONFIG.VULCAN_BOSS.NAME,
    warningName: ENEMY_CONFIG.VULCAN_BOSS.SHORT_NAME,
    maxHp: ENEMY_CONFIG.VULCAN_BOSS.HP,
    arenaLeftX: 4320,
    teleportX: 4388,
    teleportY: 204,
  },
};

export const STAGES: Record<StageId, StageConfig> = {
  1: STAGE_1,
  2: STAGE_2,
  4: STAGE_4,
};

export function getStageConfig(stageId?: number): StageConfig {
  return stageId === 2 || stageId === 4 ? STAGES[stageId] : STAGE_1;
}

export function getInitialStageFromUrl(): StageId | 3 {
  if (typeof window === 'undefined') return 1;
  const params = new URLSearchParams(window.location.search);
  if (import.meta.env.VITE_CONVOY_PREVIEW === '1' && params.get('preview') === 'convoy') {
    return 3;
  }
  if (!import.meta.env.DEV) return 1;
  const stage = params.get('stage');
  if (stage === '2') return 2;
  if (stage === '3') return 3;
  if (stage === '4') return 4;
  return 1;
}
