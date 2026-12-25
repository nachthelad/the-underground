import { ASSET_KEYS } from './assets.ts';
import { CRATE_CONFIG, ENEMY_CONFIG, GAME_CONFIG } from './constants.ts';
import type { PlatformDef, StageConfig } from './levels';

const floor = GAME_CONFIG.GROUND_Y;
const crate = CRATE_CONFIG.HEIGHT / 2;
const arena = 4320;

/** Destroying all four dynamos is optional. Each one guards a low route. */
export const DYNAMO_SITES = [1300, 2050, 2560, 3530] as const;

export const ABYSS_SIGNS: ReadonlyArray<[number, string]> = [
  [238, 'CIUDAD SUMERGIDA'],
  [813, '01 - ESCLUSA'],
  [1320, 'ALTA TENSION'],
  [1900, '02 - CENTRAL'],
  [2440, 'CANAL SUR'],
  [2950, '03 - ACUARIO'],
  [3480, 'SUMIDERO'],
  [3845, '04 - BOMBEO'],
  [arena + 224, 'FOSA ABISAL'],
];

// Every catwalk can be dropped through. Keep the sea bed clear for diving
// below volleys and an upper route for shooting down on armored infantry.
const platforms: PlatformDef[] = [
  { x: 164, y: 162, width: 144 },
  { x: 396, y: 117, width: 96 },
  { x: 674, y: 182, width: 128 },
  { x: 866, y: 130, width: 108 },
  { x: 1024, y: 174, width: 96 },

  { x: 1204, y: 158, width: 176 },
  { x: 1464, y: 114, width: 96 },
  { x: 1696, y: 154, width: 116 },
  { x: 1858, y: 190, width: 92 },
  { x: 1996, y: 122, width: 140 },

  { x: 2270, y: 182, width: 128 },
  { x: 2452, y: 132, width: 110 },
  { x: 2652, y: 168, width: 96 },
  { x: 2816, y: 113, width: 98 },
  { x: 2992, y: 170, width: 144 },
  { x: 3248, y: 184, width: 112 },

  { x: 3458, y: 140, width: 140 },
  { x: 3700, y: 181, width: 124 },
  { x: 3896, y: 128, width: 118 },
  { x: 4160, y: 163, width: 100 },
  { x: arena + 32, y: 181, width: 112 },
  { x: arena + 170, y: 133, width: 96 },
];

export const STAGE_4: StageConfig = {
  id: 4,
  name: 'STAGE 4-1',
  subtitle: 'CIUDAD SUMERGIDA',
  worldWidth: arena + GAME_CONFIG.WIDTH,
  spawnX: 64,
  spawnY: floor,
  nextStageId: 5,
  palette: {
    bgFarKey: ASSET_KEYS.S4_BG_FAR,
    bgMidKey: ASSET_KEYS.S4_BG_MID,
    groundTileKey: ASSET_KEYS.S4_GROUND,
    platformTileKey: ASSET_KEYS.S4_PLATFORM,
    sectorPrefix: 'FOSA',
    sectorColor: '#67e8f9',
    bossSectorLabel: 'FOSA ABISAL',
    bossSectorColor: '#f87171',
    labelBgColor: '#041526',
    bulkheadMainColor: 0x164e63,
    bulkheadAccentColor: 0x0e7490,
    bulkheadStripeColor: 0xf59e0b,
    scaffoldPoleColor: 0x213648,
    lavaSurfaceY: GAME_CONFIG.HEIGHT,
  },
  groundSegments: [{ x: 0, width: arena + GAME_CONFIG.WIDTH }],
  lavaPits: [],
  magmaHazards: [],
  platforms,
  scaffoldPoles: platforms.flatMap(({ x, y, width }) =>
    [x + 6, x + width - 18].map(px => ({ x: px, y: y + 10, height: floor - y - 10 }))
  ),
  crates: [
    { x: 272, y: 162 - crate, drop: 'BOMB' },
    { x: 530, y: floor - crate, drop: 'ROCKET' },
    { x: 914, y: 130 - crate, drop: 'EXTRA_LIFE' },
    { x: 1520, y: 114 - crate, drop: 'LASER' },
    { x: 1898, y: 190 - crate, drop: 'BOMB' },
    { x: 2332, y: 182 - crate, drop: 'SHOTGUN' },
    { x: 2700, y: 168 - crate, drop: 'BOMB' },
    { x: 3194, y: floor - crate, drop: 'ROCKET' },
    { x: 3520, y: 140 - crate, drop: 'EXTRA_LIFE' },
    { x: 3760, y: 181 - crate, drop: 'BOMB' },
    { x: 4268, y: floor - crate, drop: 'LASER' },
  ],
  allies: [
    { x: 448, y: 117, drop: 'LASER' },
    { x: 1754, y: 154, drop: 'ROCKET' },
    { x: 2866, y: 113, drop: 'LASER' },
    { x: 3952, y: 128, drop: 'ROCKET' },
  ],
  pickups: [
    { x: 146, y: floor, kind: 'SHOTGUN' },
    { x: 2450, y: floor, kind: 'BOMB' },
    { x: 4204, y: 163, kind: 'EXTRA_LIFE' },
    { x: arena + 82, y: 181, kind: 'BOMB' },
  ],
  roamingEnemies: [
    { kind: 'VOLT_RAY', x: 558, y: 146, patrolMinX: 310, patrolMaxX: 598 },
    { kind: 'RIFLEMAN', x: 632, y: floor, patrolMinX: 574, patrolMaxX: 660 },
    { kind: 'DEPTH_MINE', x: 1484, y: 188, patrolMinX: 1384, patrolMaxX: 1630 },
    { kind: 'SHIELD_TROOPER', x: 1614, y: floor, patrolMinX: 1490, patrolMaxX: 1670 },
    { kind: 'VOLT_RAY', x: 2356, y: 114, patrolMinX: 2230, patrolMaxX: 2460 },
    { kind: 'RIFLEMAN', x: 2508, y: 132, patrolMinX: 2466, patrolMaxX: 2546 },
    { kind: 'DEPTH_MINE', x: 3320, y: 164, patrolMinX: 3250, patrolMaxX: 3480 },
    { kind: 'RIFLEMAN', x: 3580, y: 140, patrolMinX: 3476, patrolMaxX: 3582 },
  ],
  waveZones: [
    {
      // The lock introduces the two new swimmers separately.
      id: 'abyss-lock', triggerX: 818, lockScrollX: 650,
      waves: [
        [
          { kind: 'VOLT_RAY', offsetX: 454, y: 120 },
          { kind: 'RIFLEMAN', offsetX: 464, y: floor, delayMs: 500 },
          { kind: 'RIFLEMAN', offsetX: 28, y: floor, delayMs: 1350 },
        ],
        [
          { kind: 'DEPTH_MINE', offsetX: 450, y: 174 },
          { kind: 'SHIELD_TROOPER', offsetX: 464, y: floor, delayMs: 480 },
          { kind: 'RIFLEMAN', offsetX: 80, y: 182, patrolMinOffset: 40, patrolMaxOffset: 136, delayMs: 1140 },
        ],
      ],
    },
    {
      // Crossfire from the high gallery above the live dynamo.
      id: 'abyss-power', triggerX: 1848, lockScrollX: 1680,
      waves: [
        [
          { kind: 'RIFLEMAN', offsetX: 408, y: 122, patrolMinOffset: 330, patrolMaxOffset: 440 },
          { kind: 'VOLT_RAY', offsetX: 26, y: 106, delayMs: 450 },
          { kind: 'SHIELD_TROOPER', offsetX: 462, y: floor, delayMs: 1000 },
        ],
        [
          { kind: 'DEPTH_MINE', offsetX: 28, y: 170 },
          { kind: 'RIFLEMAN', offsetX: 464, y: floor, delayMs: 360 },
          { kind: 'RIFLEMAN', offsetX: 20, y: floor, delayMs: 800 },
          { kind: 'VOLT_RAY', offsetX: 452, y: 114, delayMs: 1520 },
        ],
      ],
    },
    {
      // Open water. Stagger dives so there's always a window to counter.
      id: 'abyss-aquarium', triggerX: 2918, lockScrollX: 2750,
      waves: [
        [
          { kind: 'VOLT_RAY', offsetX: 454, y: 108 },
          { kind: 'DEPTH_MINE', offsetX: 30, y: 184, delayMs: 720 },
          { kind: 'VOLT_RAY', offsetX: 28, y: 132, delayMs: 1560 },
        ],
        [
          { kind: 'DEPTH_MINE', offsetX: 450, y: 174 },
          { kind: 'SHIELD_TROOPER', offsetX: 20, y: floor, delayMs: 380 },
          { kind: 'SPIDER_DRONE', offsetX: 450, y: 100, delayMs: 950 },
          { kind: 'DEPTH_MINE', offsetX: 28, y: 160, delayMs: 1800 },
        ],
      ],
    },
    {
      // Pump station. Draw the walker under the upper deck for a downward attack.
      id: 'abyss-pumps', triggerX: 3828, lockScrollX: 3660,
      waves: [
        [
          { kind: 'MECH_WALKER', offsetX: 462, y: floor, patrolMinOffset: 236, patrolMaxOffset: 432 },
          { kind: 'VOLT_RAY', offsetX: 26, y: 110, delayMs: 720 },
          { kind: 'RIFLEMAN', offsetX: 458, y: floor, delayMs: 1240 },
          { kind: 'RIFLEMAN', offsetX: 18, y: floor, delayMs: 2110 },
        ],
        [
          { kind: 'SHIELD_TROOPER', variant: 'thermal', offsetX: 464, y: floor },
          { kind: 'DEPTH_MINE', offsetX: 26, y: 174, delayMs: 410 },
          { kind: 'RIFLEMAN', offsetX: 285, y: 128, patrolMinOffset: 252, patrolMaxOffset: 336, delayMs: 800 },
          { kind: 'VOLT_RAY', offsetX: 452, y: 128, delayMs: 1700 },
        ],
      ],
    },
    {
      id: 'abyss-trench', triggerX: arena + 110, lockScrollX: arena,
      waves: [], isBossArena: true, safeRespawn: { x: arena + 78, y: 181 },
    },
  ],
  boss: {
    type: 'LEVIATHAN',
    barName: ENEMY_CONFIG.LEVIATHAN.NAME,
    warningName: ENEMY_CONFIG.LEVIATHAN.NAME,
    maxHp: ENEMY_CONFIG.LEVIATHAN.HP,
    arenaLeftX: arena,
    teleportX: arena + 116,
    teleportY: floor,
  },
};
