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

export type StageId = 1 | 2;
export type CampaignNextStageId = 2 | 3;
export type BossType = 'TERRA_DREADNOUGHT' | 'VULCAN_02';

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
  readonly nextStageId: CampaignNextStageId;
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
  worldWidth: 3200,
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
  groundSegments: [{ x: 0, width: 3200 }],
  lavaPits: [],
  magmaHazards: [],
  platforms: [
    // Early tunnel platforms
    { x: 220, y: 186, width: 128 },
    // Zone 1 combat catwalks
    { x: 690, y: 186, width: 128 },
    { x: 850, y: 136, width: 96 },
    // Zone 2 combat catwalk
    { x: 1400, y: 184, width: 160 },
    // Zone 3 (MechWalker) catwalk
    { x: 2050, y: 184, width: 128 },
    // Boss Arena left-side two-tier metal scaffolding (2720..3200)
    { x: 2742, y: 186, width: 128 },
    { x: 2766, y: 144, width: 96 },
  ],
  scaffoldPoles: [
    { x: 2748, y: 186, height: GROUND_Y - 186 },
    { x: 2860, y: 186, height: GROUND_Y - 186 },
    { x: 2772, y: 144, height: 42 },
    { x: 2852, y: 144, height: 42 },
  ],
  crates: [
    { x: 175, y: GROUND_CRATE_Y },
    { x: 318, y: 186 - CRATE_CONFIG.HEIGHT / 2 },
    { x: 468, y: GROUND_CRATE_Y },
    { x: 754, y: 186 - CRATE_CONFIG.HEIGHT / 2, drop: 'EXTRA_LIFE' },
    { x: 1528, y: 184 - CRATE_CONFIG.HEIGHT / 2 },
    { x: 1695, y: GROUND_CRATE_Y },
    { x: 2114, y: 184 - CRATE_CONFIG.HEIGHT / 2, drop: 'EXTRA_LIFE' },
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
    { kind: 'RIFLEMAN', x: 1180, y: GROUND_Y },
  ],
  allies: [
    { x: 256, y: 186, drop: 'SHOTGUN' },
    { x: 896, y: 136, drop: 'ROCKET' },
    { x: 1748, y: GROUND_Y, drop: 'LASER' },
  ],
  pickups: [{ x: 2806, y: 186, kind: 'BOMB' }],
  waveZones: [
    {
      id: 'zone-1',
      triggerX: 840,
      lockScrollX: 680,
      waves: [
        [
          { kind: 'SHIELD_TROOPER', offsetX: 468, y: GROUND_Y },
          { kind: 'SPIDER_DRONE', offsetX: 460, y: 106, delayMs: 400 },
          { kind: 'RIFLEMAN', offsetX: 20, y: GROUND_Y, delayMs: 900 },
        ],
        [
          { kind: 'SHIELD_TROOPER', offsetX: 468, y: GROUND_Y },
          { kind: 'SPIDER_DRONE', offsetX: 24, y: 112, delayMs: 350 },
        ],
      ],
    },
    {
      id: 'zone-2',
      triggerX: 1500,
      lockScrollX: 1340,
      waves: [
        [
          { kind: 'SHIELD_TROOPER', offsetX: 468, y: GROUND_Y },
          { kind: 'SPIDER_DRONE', offsetX: 458, y: 108, delayMs: 300 },
          { kind: 'SHIELD_TROOPER', offsetX: 18, y: GROUND_Y, delayMs: 750 },
          { kind: 'RIFLEMAN', offsetX: 440, y: GROUND_Y, delayMs: 1100 },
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
            offsetX: 465,
            y: GROUND_Y,
            patrolMinOffset: 245,
            patrolMaxOffset: 432,
          },
          { kind: 'SPIDER_DRONE', offsetX: 456, y: 100, delayMs: 850 },
        ],
      ],
    },
    {
      id: 'boss-arena',
      triggerX: 2820,
      lockScrollX: 3200 - GAME_CONFIG.WIDTH,
      waves: [],
      isBossArena: true,
      safeRespawn: { x: 2790, y: 186 },
    },
  ],
  boss: {
    type: 'TERRA_DREADNOUGHT',
    barName: ENEMY_CONFIG.TERRA_DREADNOUGHT.NAME,
    warningName: ENEMY_CONFIG.TERRA_DREADNOUGHT.NAME,
    maxHp: ENEMY_CONFIG.TERRA_DREADNOUGHT.HP,
    arenaLeftX: 2720,
    teleportX: 2824,
    teleportY: GROUND_Y,
  },
};

export const STAGE_2: StageConfig = {
  id: 2,
  name: 'STAGE 2-1',
  subtitle: 'MOLTEN CORE',
  worldWidth: 3200,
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
  ],
  lavaPits: [
    { x: 310, width: 210 },
    { x: 770, width: 390 },
    { x: 1540, width: 300 },
    { x: 2440, width: 760 }, // Extends across pre-boss crossing & Vulcan-02 Boss Lake
  ],
  // Periodic rising magma columns/fireballs with surface bubbling telegraph
  magmaHazards: [
    { x: 332, intervalMs: 3600, initialDelayMs: 900, warnMs: 850, peakHeight: 96 },
    { x: 494, intervalMs: 3900, initialDelayMs: 2200, warnMs: 850, peakHeight: 102 },
    { x: 918, intervalMs: 4200, initialDelayMs: 1400, warnMs: 900, peakHeight: 106 },
    { x: 1694, intervalMs: 3500, initialDelayMs: 1000, warnMs: 850, peakHeight: 108 },
    { x: 1824, intervalMs: 3800, initialDelayMs: 2400, warnMs: 850, peakHeight: 94 },
    { x: 2591, intervalMs: 3700, initialDelayMs: 1200, warnMs: 850, peakHeight: 104 },
    { x: 2891, intervalMs: 4800, initialDelayMs: 2800, warnMs: 950, peakHeight: 92 },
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
    // Pre-boss lava crossing (2440..2720)
    { x: 2478, y: 206, width: 96, solid: true },
    { x: 2608, y: 196, width: 96, solid: true },
    // Vulcan-02 Boss Arena broken metal platforms over Lava Lake (2720..3200)
    // Lower deck covers beneath the upper drop gap so descending never drops into lava
    { x: 2728, y: 204, width: 148, solid: true },
    { x: 2906, y: 204, width: 84, solid: true },
    // Upper deck: wide 56px center gap (2822..2878) for effortless walking drop-down
    { x: 2734, y: 148, width: 88 },
    { x: 2878, y: 148, width: 102 },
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
    // Boss arena broken scaffold trusses
    { x: 2738, y: 212, height: 42 },
    { x: 2862, y: 212, height: 42 },
    { x: 2916, y: 212, height: 42 },
    { x: 2978, y: 212, height: 42 },
    { x: 2744, y: 156, height: 48 },
    { x: 2810, y: 156, height: 48 },
    { x: 2888, y: 156, height: 48 },
    { x: 2968, y: 156, height: 48 },
  ],
  crates: [
    { x: 232, y: 186 - CRATE_CONFIG.HEIGHT / 2 },
    { x: 586, y: GROUND_CRATE_Y },
    { x: 1264, y: GROUND_CRATE_Y },
    { x: 1418, y: 184 - CRATE_CONFIG.HEIGHT / 2, drop: 'EXTRA_LIFE' },
    { x: 1978, y: 184 - CRATE_CONFIG.HEIGHT / 2, drop: 'EXTRA_LIFE' },
  ],
  roamingEnemies: [
    { kind: 'SPIDER_DRONE', x: 438, y: 112 },
    {
      kind: 'SHIELD_TROOPER',
      variant: 'thermal',
      x: 650,
      y: GROUND_Y,
      patrolMinX: 542,
      patrolMaxX: 748,
    },
    {
      kind: 'SHIELD_TROOPER',
      variant: 'thermal',
      x: 1380,
      y: GROUND_Y,
      patrolMinX: 1190,
      patrolMaxX: 1514,
    },
    { kind: 'SPIDER_DRONE', x: 1732, y: 102 },
  ],
  // 2 AllyNpc on elevated platforms dropping [R] Rocket Launcher and [L] Laser Gun
  allies: [
    { x: 904, y: 152, drop: 'ROCKET' },
    { x: 2170, y: 146, drop: 'LASER' },
  ],
  pickups: [
    { x: 210, y: 186, kind: 'SHOTGUN' },
    { x: 2790, y: 204, kind: 'BOMB' },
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
          { kind: 'RIFLEMAN', offsetX: 440, y: 210, delayMs: 800 },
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
          { kind: 'SPIDER_DRONE', offsetX: 28, y: 104, delayMs: 350 },
          { kind: 'SPIDER_DRONE', offsetX: 454, y: 96, delayMs: 750 },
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
          {
            kind: 'SHIELD_TROOPER',
            variant: 'thermal',
            offsetX: 432,
            y: GROUND_Y,
            delayMs: 500,
            patrolMinOffset: 90,
            patrolMaxOffset: 436,
          },
          { kind: 'SPIDER_DRONE', offsetX: 452, y: 96, delayMs: 850 },
        ],
        [
          {
            kind: 'SHIELD_TROOPER',
            variant: 'thermal',
            offsetX: 34,
            y: GROUND_Y,
            patrolMinOffset: 28,
            patrolMaxOffset: 420,
          },
          { kind: 'SPIDER_DRONE', offsetX: 452, y: 102, delayMs: 350 },
        ],
      ],
    },
    {
      id: 'stage2-boss-arena',
      triggerX: 2785,
      lockScrollX: 3200 - GAME_CONFIG.WIDTH,
      waves: [],
      isBossArena: true,
      safeRespawn: { x: 2784, y: 204 },
    },
  ],
  boss: {
    type: 'VULCAN_02',
    barName: ENEMY_CONFIG.VULCAN_BOSS.NAME,
    warningName: ENEMY_CONFIG.VULCAN_BOSS.SHORT_NAME,
    maxHp: ENEMY_CONFIG.VULCAN_BOSS.HP,
    arenaLeftX: 2720,
    teleportX: 2788,
    teleportY: 204,
  },
};

export const STAGES: Record<StageId, StageConfig> = {
  1: STAGE_1,
  2: STAGE_2,
};

export function getStageConfig(stageId?: number): StageConfig {
  if (stageId === 2) {
    return STAGE_2;
  }
  return STAGE_1;
}

export function getInitialStageFromUrl(): 1 | CampaignNextStageId {
  if (typeof window === 'undefined') return 1;
  const params = new URLSearchParams(window.location.search);
  if (import.meta.env.VITE_CONVOY_PREVIEW === '1' && params.get('preview') === 'convoy') {
    return 3;
  }
  if (!import.meta.env.DEV) return 1;
  const stage = params.get('stage');
  if (stage === '2') return 2;
  if (stage === '3') return 3;
  return 1;
}
