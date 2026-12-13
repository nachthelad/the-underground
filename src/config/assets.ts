export const ASSET_KEYS = {
  // UI & Fullscreen screens
  UI_PORTRAIT: 'ui_portrait',
  BG_TITLE: 'bg_title',
  BG_VICTORY: 'bg_victory',
  BG_EPILOGUE: 'bg_epilogue',

  // Parallax backgrounds (horizontally tileable)
  S1_BG_FAR: 's1_bg_far',
  S1_BG_MID: 's1_bg_mid',
  S2_BG_FAR: 's2_bg_far',
  S2_BG_MID: 's2_bg_mid',

  // Animated character & enemy sprite sheets
  PLAYER_SHEET: 'player_sheet',
  TROOPER_SHEET: 'trooper_sheet',
  DRONE_SHEET: 'drone_sheet',
  MECH_SHEET: 'mech_sheet',
  ALLY_SHEET: 'ally_sheet',

  // FX & Pickups
  FX_EXPLOSION: 'fx_explosion',
  PICKUP_SHEET: 'pickup_sheet',

  // Boss base hulls
  BOSS1_BODY: 'boss1_body',
  BOSS2_BODY: 'boss2_body',
} as const;

export type AssetKey = (typeof ASSET_KEYS)[keyof typeof ASSET_KEYS];

export const ANIM_KEYS = {
  // Player (player_sheet: 64x64)
  PLAYER_IDLE: 'player_idle',
  PLAYER_RUN: 'player_run',
  PLAYER_JUMP: 'player_jump',
  PLAYER_CROUCH: 'player_crouch',
  PLAYER_SHOOT: 'player_shoot',

  // Shield Trooper (trooper_sheet: 64x64)
  TROOPER_IDLE: 'trooper_idle',
  TROOPER_WALK: 'trooper_walk',
  TROOPER_SHOOT: 'trooper_shoot',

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
  readonly category: 'ui' | 'background' | 'boss';
  readonly tileableX?: boolean;
}

export interface SpriteAnimDef {
  readonly key: AnimKey;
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

  // Boss Base Sprites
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
];

export const SPRITESHEET_ASSETS: ReadonlyArray<SpritesheetAssetDef> = [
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
    key: ASSET_KEYS.PICKUP_SHEET,
    path: 'assets/sprites/pickups.png',
    frameWidth: 24,
    frameHeight: 24,
    expectedFrames: 4,
    category: 'sprite',
    bottomPad: 0,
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
