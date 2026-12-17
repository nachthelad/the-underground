export const ASSET_KEYS = {
  // UI & Fullscreen screens
  UI_PORTRAIT: 'ui_portrait',
  UI_PORTRAIT_KEN: 'ui_portrait_ken',
  BG_TITLE: 'bg_title',
  BG_VICTORY: 'bg_victory',
  BG_EPILOGUE: 'bg_epilogue',
  BG_VICTORY_KEN: 'bg_victory_ken',
  BG_EPILOGUE_KEN: 'bg_epilogue_ken',

  // Parallax backgrounds (horizontally tileable)
  S1_BG_FAR: 's1_bg_far',
  S1_BG_MID: 's1_bg_mid',
  S2_BG_FAR: 's2_bg_far',
  S2_BG_MID: 's2_bg_mid',
  S3_BG_FAR: 'convoy_far',
  S3_BG_NEAR: 'convoy_near',

  // Stage 3 Convoy vehicles & enemies
  CONVOY_CART_HOME: 'convoy_home',
  CONVOY_WAGON_RESCUE: 'convoy_rescue',
  CONVOY_WAGON_GUARD: 'convoy_guard',
  CONVOY_LOCOMOTIVE_CLOSED: 'convoy_locomotive',
  CONVOY_LOCOMOTIVE_OPEN: 'convoy_open',
  CONVOY_JET_TROOPER: 'convoy_air',
  CONVOY_RAIL_MAIN: 'convoy_rail_main',
  CONVOY_RAIL_UPPER: 'convoy_rail_upper',
  CONVOY_FG_PILLAR: 'convoy_fg_pillar',
  CONVOY_PARACHUTE: 'convoy_parachute',
  CONVOY_BOARD_ARROW: 'convoy_board_arrow',
  CONVOY_JET_SHEET: 'convoy_jet_sheet',
  CONVOY_RIFLEMAN_LEAP: 'convoy_rifleman_leap',
  CONVOY_TROOPER_LEAP: 'convoy_trooper_leap',
  CONVOY_DECK_FIRE: 'convoy_deck_fire',

  // Animated character & enemy sprite sheets
  PLAYER_SHEET: 'player_sheet',
  NACHO_PISTOL: 'nacho_pistol',
  NACHO_SHOTGUN: 'nacho_shotgun',
  NACHO_ROCKET: 'nacho_rocket',
  NACHO_LASER: 'nacho_laser',
  KEN_PISTOL: 'ken_pistol',
  KEN_SHOTGUN: 'ken_shotgun',
  KEN_ROCKET: 'ken_rocket',
  KEN_LASER: 'ken_laser',
  TROOPER_SHEET: 'trooper_sheet',
  RIFLEMAN_SHEET: 'rifleman_sheet',
  DRONE_SHEET: 'drone_sheet',
  MECH_SHEET: 'mech_sheet',
  ALLY_SHEET: 'ally_sheet',

  // Equipped weapon sprites (horizontal, facing right)
  WEAPON_PISTOL: 'weapon_pistol',
  WEAPON_SHOTGUN: 'weapon_shotgun',
  WEAPON_ROCKET: 'weapon_rocket',
  WEAPON_LASER: 'weapon_laser',

  // Per-weapon projectiles & muzzle flashes
  PROJ_PISTOL: 'proj_pistol',
  PROJ_SHOTGUN: 'proj_shotgun',
  PROJ_ROCKET: 'proj_rocket',
  PROJ_LASER: 'proj_laser',
  MUZZLE_PISTOL: 'muzzle_pistol',
  MUZZLE_SHOTGUN: 'muzzle_shotgun',
  MUZZLE_ROCKET: 'muzzle_rocket',
  MUZZLE_LASER: 'muzzle_laser',

  // FX & Pickups
  FX_EXPLOSION: 'fx_explosion',
  FX_MELEE: 'fx_melee',
  PICKUP_SHEET: 'pickup_sheet',

  // Boss base hulls & parts
  BOSS1_BODY: 'boss1_body',
  BOSS2_BODY: 'boss2_body',
  BOSS2_CLAW: 'boss2_claw',
  BOSS2_ARM: 'boss2_arm',
  PICKUP_1UP: 'pickup_1up',

  // Environment tiles & destructible props
  GROUND_TILE: 'ground_tile',
  GROUND_TILE_VOLCANIC: 'ground_tile_volcanic',
  PLATFORM_TILE: 'platform_tile',
  PLATFORM_TILE_VOLCANIC: 'platform_tile_volcanic',
  LAVA_TILE: 'lava_tile',
  CRATE: 'crate',
  CRATE_DAMAGED: 'crate_damaged',
  SUPPLY_CAGE: 'supply_cage',
} as const;

export type AssetKey = (typeof ASSET_KEYS)[keyof typeof ASSET_KEYS];

export const ANIM_KEYS = {
  // Player legacy fallback sheet (player_sheet: 64x64)
  PLAYER_IDLE: 'player_idle',
  PLAYER_RUN: 'player_run',
  PLAYER_JUMP: 'player_jump',
  PLAYER_CROUCH: 'player_crouch',
  PLAYER_SHOOT: 'player_shoot',

  // Laser wave beam animation (proj_laser: 48x12 x 4 frames)
  PROJ_LASER_WAVE: 'proj_laser_wave',

  // Shield Trooper (trooper_sheet: 64x64)
  TROOPER_IDLE: 'trooper_idle',
  TROOPER_WALK: 'trooper_walk',
  TROOPER_SHOOT: 'trooper_shoot',

  // Rifleman (rifleman_sheet: 64x64)
  RIFLEMAN_IDLE: 'rifleman_idle',
  RIFLEMAN_WALK: 'rifleman_walk',
  RIFLEMAN_SHOOT: 'rifleman_shoot',

  // Melee slash FX (fx_melee: 48x48 x 4 frames)
  FX_MELEE: 'fx_melee_play',

  // Spider Drone (drone_sheet: 48x48)
  DRONE_HOVER: 'drone_hover',
  DRONE_TELEGRAPH: 'drone_telegraph',

  // Mech Walker (mech_sheet: 96x96)
  MECH_IDLE: 'mech_idle',
  MECH_WALK: 'mech_walk',
  MECH_TELEGRAPH: 'mech_telegraph',
  MECH_SHOOT: 'mech_shoot',

  // Ally NPC (ally_sheet: 48x48)
  ALLY_CAPTIVE: 'ally_captive',
  ALLY_RUN: 'ally_run',

  // Explosion FX (fx_explosion: 64x64)
  FX_EXPLOSION: 'fx_explosion_play',

  // Stage 3 Convoy animations
  CONVOY_JET_HOVER: 'convoy_jet_hover',
  CONVOY_JET_DROP: 'convoy_jet_drop',
  CONVOY_RIFLEMAN_LEAP: 'convoy_rifleman_leap_anim',
  CONVOY_TROOPER_LEAP: 'convoy_trooper_leap_anim',
} as const;

export type AnimKey = (typeof ANIM_KEYS)[keyof typeof ANIM_KEYS];

export const PICKUP_SHEET_FRAMES = {
  SHOTGUN: 0,
  ROCKET: 1,
  LASER: 2,
  BOMB: 3,
} as const;

export interface ImageAssetDef {
  readonly key: AssetKey;
  readonly path: string;
  readonly width: number;
  readonly height: number;
  readonly category: 'ui' | 'background' | 'boss' | 'tile' | 'weapon';
  readonly tileableX?: boolean;
}

export type PlayerAnimState =
  | 'idle'
  | 'aim_up'
  | 'run'
  | 'jump'
  | 'jump_up'
  | 'jump_down'
  | 'crouch'
  | 'shoot'
  | 'melee';

export function getPlayerAnimKey(
  sheetKey: string,
  state: PlayerAnimState
): string {
  return `${sheetKey}_${state}`;
}

export interface SpriteAnimDef {
  readonly key: AnimKey | string;
  readonly start: number;
  readonly end: number;
  readonly frameRate: number;
  /** -1 for infinite loop, 0 for play once */
  readonly repeat: number;
  /** If true, register using all available frames when >= 2 frames exist */
  readonly flexibleEnd?: boolean;
}

export interface SpritesheetAssetDef {
  readonly key: AssetKey;
  readonly path: string;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly expectedFrames: number;
  readonly category: 'sprite' | 'fx';
  /** Optional vertical pixel padding below feet inside the sprite frame */
  readonly bottomPad?: number;
  readonly animations: ReadonlyArray<SpriteAnimDef>;
}

export const IMAGE_ASSETS: ReadonlyArray<ImageAssetDef> = [
  // UI & Screens
  {
    key: ASSET_KEYS.UI_PORTRAIT,
    path: 'assets/ui/portrait_1p.png',
    width: 48,
    height: 48,
    category: 'ui',
  },
  {
    key: ASSET_KEYS.UI_PORTRAIT_KEN,
    path: 'assets/ui/portrait_ken.png',
    width: 48,
    height: 48,
    category: 'ui',
  },
  {
    key: ASSET_KEYS.BG_TITLE,
    path: 'assets/ui/title_bg.png',
    width: 480,
    height: 270,
    category: 'ui',
  },
  {
    key: ASSET_KEYS.BG_VICTORY,
    path: 'assets/ui/victory_bg.png',
    width: 480,
    height: 270,
    category: 'ui',
  },
  {
    key: ASSET_KEYS.BG_EPILOGUE,
    path: 'assets/ui/epilogue_bg.png',
    width: 480,
    height: 270,
    category: 'ui',
  },
  {
    key: ASSET_KEYS.BG_VICTORY_KEN,
    path: 'assets/ui/victory_bg_ken.png',
    width: 480,
    height: 270,
    category: 'ui',
  },
  {
    key: ASSET_KEYS.BG_EPILOGUE_KEN,
    path: 'assets/ui/epilogue_bg_ken.png',
    width: 480,
    height: 270,
    category: 'ui',
  },

  // Parallax Backgrounds (tileable horizontally)
  {
    key: ASSET_KEYS.S1_BG_FAR,
    path: 'assets/backgrounds/stage1_far.png',
    width: 480,
    height: 270,
    category: 'background',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.S1_BG_MID,
    path: 'assets/backgrounds/stage1_mid.png',
    width: 480,
    height: 270,
    category: 'background',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.S2_BG_FAR,
    path: 'assets/backgrounds/stage2_far.png',
    width: 480,
    height: 270,
    category: 'background',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.S2_BG_MID,
    path: 'assets/backgrounds/stage2_mid.png',
    width: 480,
    height: 270,
    category: 'background',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.S3_BG_FAR,
    path: 'assets/convoy/far.png',
    width: 480,
    height: 270,
    category: 'background',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.S3_BG_NEAR,
    path: 'assets/convoy/near.png',
    width: 480,
    height: 270,
    category: 'background',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.CONVOY_CART_HOME,
    path: 'assets/convoy/player_cart.png',
    width: 145,
    height: 25,
    category: 'tile',
  },
  {
    key: ASSET_KEYS.CONVOY_WAGON_RESCUE,
    path: 'assets/convoy/wagon_rescue.png',
    width: 95,
    height: 17,
    category: 'tile',
  },
  {
    key: ASSET_KEYS.CONVOY_WAGON_GUARD,
    path: 'assets/convoy/wagon_guard.png',
    width: 95,
    height: 14,
    category: 'tile',
  },
  {
    key: ASSET_KEYS.CONVOY_LOCOMOTIVE_CLOSED,
    path: 'assets/convoy/locomotive_closed.png',
    width: 235,
    height: 75,
    category: 'boss',
  },
  {
    key: ASSET_KEYS.CONVOY_LOCOMOTIVE_OPEN,
    path: 'assets/convoy/locomotive.png',
    width: 235,
    height: 75,
    category: 'boss',
  },
  {
    key: ASSET_KEYS.CONVOY_JET_TROOPER,
    path: 'assets/convoy/jet_trooper.png',
    width: 48,
    height: 48,
    category: 'boss',
  },
  {
    key: ASSET_KEYS.CONVOY_RAIL_MAIN,
    path: 'assets/convoy/rail_main.png',
    width: 64,
    height: 36,
    category: 'tile',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.CONVOY_RAIL_UPPER,
    path: 'assets/convoy/rail_upper.png',
    width: 64,
    height: 18,
    category: 'tile',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.CONVOY_FG_PILLAR,
    path: 'assets/convoy/fg_pillar.png',
    width: 96,
    height: 270,
    category: 'background',
  },
  {
    key: ASSET_KEYS.CONVOY_PARACHUTE,
    path: 'assets/convoy/parachute.png',
    width: 32,
    height: 24,
    category: 'ui',
  },
  {
    key: ASSET_KEYS.CONVOY_BOARD_ARROW,
    path: 'assets/convoy/board_arrow.png',
    width: 24,
    height: 24,
    category: 'ui',
  },

  // Boss Base Sprites & Parts
  {
    key: ASSET_KEYS.BOSS1_BODY,
    path: 'assets/bosses/terra_dreadnought.png',
    width: 136,
    height: 116,
    category: 'boss',
  },
  {
    key: ASSET_KEYS.BOSS2_BODY,
    path: 'assets/bosses/vulcan_02.png',
    width: 140,
    height: 132,
    category: 'boss',
  },
  {
    key: ASSET_KEYS.BOSS2_CLAW,
    path: 'assets/bosses/vulcan_claw.png',
    width: 44,
    height: 30,
    category: 'boss',
  },
  {
    key: ASSET_KEYS.BOSS2_ARM,
    path: 'assets/bosses/vulcan_arm.png',
    width: 32,
    height: 12,
    category: 'boss',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.PICKUP_1UP,
    path: 'assets/sprites/pickup_1up.png',
    width: 24,
    height: 24,
    category: 'ui',
  },

  // Environment Tiles & Destructible Props
  {
    key: ASSET_KEYS.GROUND_TILE,
    path: 'assets/tiles/stage1_ground.png',
    width: 64,
    height: 32,
    category: 'tile',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.PLATFORM_TILE,
    path: 'assets/tiles/stage1_platform.png',
    width: 64,
    height: 12,
    category: 'tile',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.GROUND_TILE_VOLCANIC,
    path: 'assets/tiles/stage2_ground.png',
    width: 64,
    height: 32,
    category: 'tile',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.PLATFORM_TILE_VOLCANIC,
    path: 'assets/tiles/stage2_platform.png',
    width: 64,
    height: 12,
    category: 'tile',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.LAVA_TILE,
    path: 'assets/tiles/stage2_lava.png',
    width: 64,
    height: 32,
    category: 'tile',
    tileableX: true,
  },
  {
    key: ASSET_KEYS.CRATE,
    path: 'assets/tiles/crate.png',
    width: 24,
    height: 24,
    category: 'tile',
  },
  {
    key: ASSET_KEYS.CRATE_DAMAGED,
    path: 'assets/tiles/crate_damaged.png',
    width: 24,
    height: 24,
    category: 'tile',
  },
  {
    key: ASSET_KEYS.SUPPLY_CAGE,
    path: 'assets/tiles/supply_cage.png',
    width: 36,
    height: 42,
    category: 'tile',
  },

  // Equipped Weapon Sprites (horizontal, facing right)
  {
    key: ASSET_KEYS.WEAPON_PISTOL,
    path: 'assets/weapons/weapon_pistol.png',
    width: 11,
    height: 6,
    category: 'weapon',
  },
  {
    key: ASSET_KEYS.WEAPON_SHOTGUN,
    path: 'assets/weapons/weapon_shotgun.png',
    width: 21,
    height: 6,
    category: 'weapon',
  },
  {
    key: ASSET_KEYS.WEAPON_ROCKET,
    path: 'assets/weapons/weapon_rocket.png',
    width: 24,
    height: 8,
    category: 'weapon',
  },
  {
    key: ASSET_KEYS.WEAPON_LASER,
    path: 'assets/weapons/weapon_laser.png',
    width: 22,
    height: 7,
    category: 'weapon',
  },

  // Per-Weapon Projectiles & Muzzle Flashes
  {
    key: ASSET_KEYS.PROJ_PISTOL,
    path: 'assets/weapons/proj_pistol.png',
    width: 12,
    height: 4,
    category: 'weapon',
  },
  {
    key: ASSET_KEYS.PROJ_SHOTGUN,
    path: 'assets/weapons/proj_shotgun.png',
    width: 5,
    height: 5,
    category: 'weapon',
  },
  {
    key: ASSET_KEYS.PROJ_ROCKET,
    path: 'assets/weapons/proj_rocket.png',
    width: 18,
    height: 8,
    category: 'weapon',
  },
  {
    key: ASSET_KEYS.MUZZLE_PISTOL,
    path: 'assets/weapons/muzzle_pistol.png',
    width: 10,
    height: 10,
    category: 'weapon',
  },
  {
    key: ASSET_KEYS.MUZZLE_SHOTGUN,
    path: 'assets/weapons/muzzle_shotgun.png',
    width: 18,
    height: 16,
    category: 'weapon',
  },
  {
    key: ASSET_KEYS.MUZZLE_ROCKET,
    path: 'assets/weapons/muzzle_rocket.png',
    width: 14,
    height: 14,
    category: 'weapon',
  },
  {
    key: ASSET_KEYS.MUZZLE_LASER,
    path: 'assets/weapons/muzzle_laser.png',
    width: 12,
    height: 12,
    category: 'weapon',
  },
];

function createCharacterWeaponSheetDef(
  key: AssetKey,
  path: string
): SpritesheetAssetDef {
  return {
    key,
    path,
    frameWidth: 64,
    frameHeight: 64,
    expectedFrames: 20,
    category: 'sprite',
    bottomPad: 0,
    animations: [
      { key: getPlayerAnimKey(key, 'idle'), start: 0, end: 1, frameRate: 5, repeat: -1 },
      { key: getPlayerAnimKey(key, 'aim_up'), start: 2, end: 3, frameRate: 6, repeat: -1 },
      { key: getPlayerAnimKey(key, 'run'), start: 4, end: 7, frameRate: 8, repeat: -1 },
      { key: getPlayerAnimKey(key, 'jump'), start: 8, end: 9, frameRate: 8, repeat: 0 },
      { key: getPlayerAnimKey(key, 'jump_up'), start: 16, end: 17, frameRate: 8, repeat: -1 },
      { key: getPlayerAnimKey(key, 'jump_down'), start: 10, end: 11, frameRate: 8, repeat: -1 },
      { key: getPlayerAnimKey(key, 'crouch'), start: 12, end: 13, frameRate: 6, repeat: -1 },
      { key: getPlayerAnimKey(key, 'shoot'), start: 14, end: 15, frameRate: 14, repeat: 0 },
      { key: getPlayerAnimKey(key, 'melee'), start: 18, end: 19, frameRate: 14, repeat: 0 },
    ],
  };
}

export const SPRITESHEET_ASSETS: ReadonlyArray<SpritesheetAssetDef> = [
  createCharacterWeaponSheetDef(
    ASSET_KEYS.NACHO_PISTOL,
    'assets/sprites/nacho_pistol.png'
  ),
  createCharacterWeaponSheetDef(
    ASSET_KEYS.NACHO_SHOTGUN,
    'assets/sprites/nacho_shotgun.png'
  ),
  createCharacterWeaponSheetDef(
    ASSET_KEYS.NACHO_ROCKET,
    'assets/sprites/nacho_rocket.png'
  ),
  createCharacterWeaponSheetDef(
    ASSET_KEYS.NACHO_LASER,
    'assets/sprites/nacho_laser.png'
  ),
  createCharacterWeaponSheetDef(
    ASSET_KEYS.KEN_PISTOL,
    'assets/sprites/ken_pistol.png'
  ),
  createCharacterWeaponSheetDef(
    ASSET_KEYS.KEN_SHOTGUN,
    'assets/sprites/ken_shotgun.png'
  ),
  createCharacterWeaponSheetDef(
    ASSET_KEYS.KEN_ROCKET,
    'assets/sprites/ken_rocket.png'
  ),
  createCharacterWeaponSheetDef(
    ASSET_KEYS.KEN_LASER,
    'assets/sprites/ken_laser.png'
  ),
  {
    key: ASSET_KEYS.PLAYER_SHEET,
    path: 'assets/sprites/player.png',
    frameWidth: 64,
    frameHeight: 64,
    expectedFrames: 16,
    category: 'sprite',
    bottomPad: 0,
    animations: [
      { key: ANIM_KEYS.PLAYER_IDLE, start: 0, end: 3, frameRate: 6, repeat: -1 },
      { key: ANIM_KEYS.PLAYER_RUN, start: 4, end: 9, frameRate: 12, repeat: -1 },
      { key: ANIM_KEYS.PLAYER_JUMP, start: 10, end: 11, frameRate: 8, repeat: 0 },
      { key: ANIM_KEYS.PLAYER_CROUCH, start: 12, end: 13, frameRate: 6, repeat: -1 },
      { key: ANIM_KEYS.PLAYER_SHOOT, start: 14, end: 15, frameRate: 14, repeat: 0 },
    ],
  },
  {
    key: ASSET_KEYS.PROJ_LASER,
    path: 'assets/weapons/proj_laser.png',
    frameWidth: 48,
    frameHeight: 12,
    expectedFrames: 4,
    category: 'fx',
    animations: [
      {
        key: ANIM_KEYS.PROJ_LASER_WAVE,
        start: 0,
        end: 3,
        frameRate: 24,
        repeat: -1,
        flexibleEnd: true,
      },
    ],
  },
  {
    key: ASSET_KEYS.TROOPER_SHEET,
    path: 'assets/sprites/shield_trooper.png',
    frameWidth: 64,
    frameHeight: 64,
    expectedFrames: 8,
    category: 'sprite',
    bottomPad: 0,
    animations: [
      { key: ANIM_KEYS.TROOPER_IDLE, start: 0, end: 1, frameRate: 4, repeat: -1 },
      { key: ANIM_KEYS.TROOPER_WALK, start: 2, end: 5, frameRate: 8, repeat: -1 },
      { key: ANIM_KEYS.TROOPER_SHOOT, start: 6, end: 7, frameRate: 10, repeat: 0 },
    ],
  },
  {
    key: ASSET_KEYS.RIFLEMAN_SHEET,
    path: 'assets/sprites/rifleman.png',
    frameWidth: 64,
    frameHeight: 64,
    expectedFrames: 8,
    category: 'sprite',
    bottomPad: 0,
    animations: [
      { key: ANIM_KEYS.RIFLEMAN_IDLE, start: 0, end: 1, frameRate: 4, repeat: -1 },
      { key: ANIM_KEYS.RIFLEMAN_WALK, start: 2, end: 5, frameRate: 8, repeat: -1 },
      { key: ANIM_KEYS.RIFLEMAN_SHOOT, start: 6, end: 7, frameRate: 10, repeat: 0 },
    ],
  },
  {
    key: ASSET_KEYS.DRONE_SHEET,
    path: 'assets/sprites/spider_drone.png',
    frameWidth: 48,
    frameHeight: 48,
    expectedFrames: 6,
    category: 'sprite',
    animations: [
      { key: ANIM_KEYS.DRONE_HOVER, start: 0, end: 3, frameRate: 10, repeat: -1 },
      { key: ANIM_KEYS.DRONE_TELEGRAPH, start: 4, end: 5, frameRate: 14, repeat: -1 },
    ],
  },
  {
    key: ASSET_KEYS.MECH_SHEET,
    path: 'assets/sprites/mech_walker.png',
    frameWidth: 96,
    frameHeight: 96,
    expectedFrames: 10,
    category: 'sprite',
    bottomPad: 0,
    animations: [
      { key: ANIM_KEYS.MECH_IDLE, start: 0, end: 1, frameRate: 4, repeat: -1 },
      { key: ANIM_KEYS.MECH_WALK, start: 2, end: 5, frameRate: 7, repeat: -1 },
      { key: ANIM_KEYS.MECH_TELEGRAPH, start: 6, end: 7, frameRate: 12, repeat: -1 },
      { key: ANIM_KEYS.MECH_SHOOT, start: 8, end: 9, frameRate: 12, repeat: 0 },
    ],
  },
  {
    key: ASSET_KEYS.ALLY_SHEET,
    path: 'assets/sprites/ally_npc.png',
    frameWidth: 48,
    frameHeight: 48,
    expectedFrames: 6,
    category: 'sprite',
    bottomPad: 0,
    animations: [
      { key: ANIM_KEYS.ALLY_CAPTIVE, start: 0, end: 1, frameRate: 4, repeat: -1 },
      { key: ANIM_KEYS.ALLY_RUN, start: 2, end: 5, frameRate: 10, repeat: -1 },
    ],
  },
  {
    key: ASSET_KEYS.FX_EXPLOSION,
    path: 'assets/fx/explosion.png',
    frameWidth: 64,
    frameHeight: 64,
    expectedFrames: 8,
    category: 'fx',
    animations: [
      {
        key: ANIM_KEYS.FX_EXPLOSION,
        start: 0,
        end: 7,
        frameRate: 18,
        repeat: 0,
        flexibleEnd: true,
      },
    ],
  },
  {
    key: ASSET_KEYS.FX_MELEE,
    path: 'assets/fx/melee_slash.png',
    frameWidth: 48,
    frameHeight: 48,
    expectedFrames: 4,
    category: 'fx',
    animations: [
      { key: ANIM_KEYS.FX_MELEE, start: 0, end: 3, frameRate: 28, repeat: 0, flexibleEnd: true },
    ],
  },
  {
    key: ASSET_KEYS.PICKUP_SHEET,
    path: 'assets/sprites/pickups.png',
    frameWidth: 24,
    frameHeight: 24,
    expectedFrames: 4,
    category: 'sprite',
    bottomPad: 0,
    animations: [],
  },
  {
    key: ASSET_KEYS.CONVOY_JET_SHEET,
    path: 'assets/convoy/jet_trooper_sheet.png',
    frameWidth: 48,
    frameHeight: 48,
    expectedFrames: 6,
    category: 'sprite',
    animations: [
      { key: ANIM_KEYS.CONVOY_JET_HOVER, start: 0, end: 3, frameRate: 12, repeat: -1 },
      { key: ANIM_KEYS.CONVOY_JET_DROP, start: 4, end: 5, frameRate: 12, repeat: -1 },
    ],
  },
  {
    key: ASSET_KEYS.CONVOY_RIFLEMAN_LEAP,
    path: 'assets/convoy/rifleman_leap.png',
    frameWidth: 64,
    frameHeight: 64,
    expectedFrames: 3,
    category: 'sprite',
    bottomPad: 0,
    animations: [
      { key: ANIM_KEYS.CONVOY_RIFLEMAN_LEAP, start: 0, end: 2, frameRate: 8, repeat: 0 },
    ],
  },
  {
    key: ASSET_KEYS.CONVOY_TROOPER_LEAP,
    path: 'assets/convoy/trooper_leap.png',
    frameWidth: 64,
    frameHeight: 64,
    expectedFrames: 3,
    category: 'sprite',
    bottomPad: 0,
    animations: [
      { key: ANIM_KEYS.CONVOY_TROOPER_LEAP, start: 0, end: 2, frameRate: 8, repeat: 0 },
    ],
  },
  {
    key: ASSET_KEYS.CONVOY_DECK_FIRE,
    path: 'assets/convoy/deck_fire.png',
    frameWidth: 20,
    frameHeight: 26,
    expectedFrames: 6,
    category: 'sprite',
    // The convoy gameplay clock selects the frame and offsets adjacent flames.
    animations: [],
  },
];

export const PARALLAX_CONFIG = {
  FAR_FACTOR: 0.22,
  MID_FACTOR: 0.55,
} as const;

// ---------------------------------------------------------------------------
// Runtime Asset Registry (tracks which manifest keys loaded from real files)
// ---------------------------------------------------------------------------

const loadedRealAssets = new Set<string>();
const failedRealAssets = new Set<string>();

export function resetAssetLoadStatus(): void {
  loadedRealAssets.clear();
  failedRealAssets.clear();
}

export function markAssetLoadResult(key: string, loaded: boolean): void {
  if (loaded) {
    loadedRealAssets.add(key);
    failedRealAssets.delete(key);
  } else {
    loadedRealAssets.delete(key);
    failedRealAssets.add(key);
  }
}

export function isRealAssetLoaded(key: AssetKey | string): boolean {
  return loadedRealAssets.has(key);
}

export function getAssetLoadSummary(): {
  readonly loaded: string[];
  readonly fallback: string[];
} {
  return {
    loaded: [...loadedRealAssets],
    fallback: [...failedRealAssets],
  };
}
