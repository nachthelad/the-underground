import { ASSET_KEYS } from './assets.ts';
import { CRATE_CONFIG, ENEMY_CONFIG, GAME_CONFIG } from './constants.ts';
import type { StageConfig } from './levels';

const floor = GAME_CONFIG.GROUND_Y;
const arena = 4320;
const boss = ENEMY_CONFIG.OVERLORD;
export const NODE_SITES = [526, 1480, 2500, 3480] as const;
export const GATE_SITES = [405, 1290, 2180, 3300, 4190] as const;
export const CITADEL_SIGNS: [number, string][] = [
  [228, 'ASCENSO'],
  [822, '01 - COMPUERTA'],
  [1400, 'MUELLE 05'],
  [1780, '02 - HANGAR'],
  [2370, 'EXTERIOR'],
  [2840, '03 - PASARELA'],
  [3410, 'CONTROL'],
  [3830, '04 - NUCLEO'],
  [4490, 'MANDO ORBITAL'],
];

const platforms = [
  [166, 181, 146],
  [660, 182, 124],
  [860, 143, 166],
  [1130, 184, 100],
  [1410, 180, 120],
  [1650, 181, 118],
  [1860, 130, 155],
  [2240, 182, 148],
  [2430, 133, 110],
  [2670, 180, 104],
  [2840, 136, 170],
  [3100, 180, 112],
  [3380, 181, 116],
  [3590, 183, 136],
  [3820, 130, 150],
  [4020, 182, 104],
  [arena + 16, 182, 96],
  [arena + 117, 128, 80],
].map(([x, y, width]) => ({ x, y, width }));

export const STAGE_5: StageConfig = {
  id: 5,
  name: 'STAGE 5-1',
  subtitle: 'CIUDADELA ORBITAL',
  worldWidth: arena + GAME_CONFIG.WIDTH,
  spawnX: 64,
  spawnY: floor,
  nextStageId: null,
  palette: {
    bgFarKey: ASSET_KEYS.S5_FAR,
    bgMidKey: ASSET_KEYS.S5_MID,
    groundTileKey: ASSET_KEYS.S5_GROUND,
    platformTileKey: ASSET_KEYS.S5_PLATFORM,
    sectorPrefix: 'ORBITA',
    sectorColor: '#80ffff',
    bossSectorLabel: 'MANDO',
    bossSectorColor: '#ff5588',
    labelBgColor: '#111127',
    bulkheadMainColor: 0x243450,
    bulkheadAccentColor: 0x56cedf,
    bulkheadStripeColor: 0xfa4683,
    scaffoldPoleColor: 0x30415c,
    lavaSurfaceY: GAME_CONFIG.HEIGHT,
  },
  groundSegments: [{ x: 0, width: arena + GAME_CONFIG.WIDTH }],
  lavaPits: [],
  magmaHazards: [],
  platforms,
  scaffoldPoles: platforms.flatMap(({ x, y, width }) =>
    [x + 4, x + width - 16].map((px) => ({ x: px, y: y + 10, height: floor - y - 10 })),
  ),
  crates: (
    [
      { x: 254, drop: 'SHOTGUN' },
      { x: 606, drop: 'BOMB' },
      { x: 1150, drop: 'LASER' },
      { x: 1580, drop: 'ROCKET' },
      { x: 2090, drop: 'BOMB' },
      { x: 2410, drop: 'SHOTGUN' },
      { x: 3130, drop: 'LASER' },
      { x: 3540, drop: 'BOMB' },
      { x: 4100, drop: 'ROCKET' },
    ] as const
  ).map(({ x, drop }) => ({ x, y: floor - CRATE_CONFIG.HEIGHT / 2, drop })),
  allies: [
    { x: 212, y: 181, drop: 'LASER' },
    { x: 1460, y: 180, drop: 'BOMB' },
    { x: 2490, y: 133, drop: 'ROCKET' },
    { x: 3880, y: 130, drop: 'LASER' },
  ],
  pickups: [
    { x: 126, y: floor, kind: 'SHOTGUN' },
    { x: 2280, y: 182, kind: 'EXTRA_LIFE' },
    { x: 4250, y: floor, kind: 'LASER' },
    { x: 4380, y: 182, kind: 'BOMB' },
  ],
  roamingEnemies: [
    { kind: 'RIFLEMAN', x: 364, y: floor, patrolMinX: 305, patrolMaxX: 396 },
    { kind: 'SHIELD_TROOPER', x: 1380, y: floor, patrolMinX: 1340, patrolMaxX: 1450 },
    { kind: 'SPIDER_DRONE', x: 2310, y: 104 },
    { kind: 'RIFLEMAN', x: 2540, y: floor, patrolMinX: 2460, patrolMaxX: 2580 },
    {
      kind: 'SHIELD_TROOPER',
      variant: 'thermal',
      x: 3410,
      y: floor,
      patrolMinX: 3350,
      patrolMaxX: 3490,
    },
  ],
  waveZones: [
    {
      id: 'airlock',
      triggerX: 748,
      lockScrollX: 580,
      waves: [
        [
          { kind: 'SNIPER', offsetX: 384, y: 143 },
          { kind: 'RIFLEMAN', offsetX: 460, y: floor, delayMs: 900 },
        ],
        [
          { kind: 'SHIELD_TROOPER', offsetX: 454, y: floor },
          { kind: 'SNIPER', offsetX: 120, y: 182, delayMs: 620 },
        ],
      ],
    },
    {
      id: 'hangar',
      triggerX: 1738,
      lockScrollX: 1570,
      waves: [
        [
          { kind: 'WALL_TURRET', offsetX: 420, y: 99 },
          { kind: 'SPIDER_DRONE', offsetX: 34, y: 120, delayMs: 600 },
        ],
        [
          { kind: 'WALL_TURRET', offsetX: 52, y: 114 },
          { kind: 'RIFLEMAN', offsetX: 460, y: floor },
          { kind: 'SPIDER_DRONE', offsetX: 438, y: 98, delayMs: 960 },
        ],
      ],
    },
    {
      id: 'catwalk',
      triggerX: 2768,
      lockScrollX: 2600,
      waves: [
        [
          { kind: 'SNIPER', offsetX: 360, y: 136 },
          { kind: 'RIFLEMAN', offsetX: 18, y: floor, delayMs: 600 },
        ],
        [
          { kind: 'WALL_TURRET', offsetX: 34, y: 98 },
          { kind: 'SHIELD_TROOPER', offsetX: 460, y: floor },
          { kind: 'SPIDER_DRONE', offsetX: 448, y: 96, delayMs: 1200 },
        ],
      ],
    },
    {
      id: 'command',
      triggerX: 3748,
      lockScrollX: 3580,
      waves: [
        [
          { kind: 'MECH_WALKER', offsetX: 450, y: floor, patrolMinOffset: 234, patrolMaxOffset: 432 },
          { kind: 'WALL_TURRET', offsetX: 52, y: 92, delayMs: 950 },
        ],
        [
          { kind: 'SHIELD_TROOPER', variant: 'thermal', offsetX: 460, y: floor },
          { kind: 'SNIPER', offsetX: 322, y: 130, delayMs: 440 },
          { kind: 'RIFLEMAN', offsetX: 18, y: floor, delayMs: 1500 },
        ],
      ],
    },
    {
      id: 'overlord',
      triggerX: arena + 110,
      lockScrollX: arena,
      waves: [],
      isBossArena: true,
      safeRespawn: { x: arena + 60, y: 182 },
    },
  ],
  boss: {
    type: 'CITADEL_OVERLORD',
    barName: boss.NAME,
    warningName: boss.NAME,
    maxHp: boss.HP,
    arenaLeftX: arena,
    teleportX: arena + 116,
    teleportY: floor,
  },
};
