import { ASSET_KEYS } from './assets.ts';
import { CRATE_MAX_HP, getCrateHitDamage } from '../systems/crateDamage.ts';

export { getCrateHitDamage };

export const GAME_CONFIG = {
  WIDTH: 480,
  HEIGHT: 270,
  WORLD_WIDTH: 4800,
  WORLD_HEIGHT: 270,
  GRAVITY: 820,
  GROUND_Y: 238,
  GROUND_HEIGHT: 32,
  STAGE_LABEL: 'STAGE 1-1',
  INITIAL_CREDITS: 2,
  RESCUE_BONUS_PER_ALLY: 2000,
  LIVES_BONUS_PER_LIFE: 10000,
  MECH_HITSTOP_MS: 40,
  BOSS_HITSTOP_MS: 50,
} as const;

export const PLAYER_CONFIG = {
  SPAWN_X: 64,
  SPAWN_Y: 210,
  SPRITE_WIDTH: 28,
  SPRITE_HEIGHT: 32,
  STAND_BODY_W: 14,
  STAND_BODY_H: 28,
  CROUCH_BODY_W: 16,
  CROUCH_BODY_H: 16,
  MOVE_SPEED: 145,
  CROUCH_MOVE_SPEED: 62,
  JUMP_VELOCITY: -335,
  COYOTE_TIME_MS: 100,
  JUMP_BUFFER_MS: 90,
  INITIAL_LIVES: 5,
  MAX_LIVES: 9,
  INVULNERABILITY_MS: 2000,
  INITIAL_BOMBS: 10,
  BOMB_PICKUP_AMOUNT: 5,
  GRENADE_COOLDOWN_MS: 450,
  GRENADE_VELOCITY_X: 185,
  GRENADE_VELOCITY_Y: -240,
  GRENADE_GRAVITY: 680,
  GRENADE_BLAST_RADIUS: 46,
  GRENADE_DAMAGE: 5,
  MELEE_RANGE: 30,
  MELEE_HEIGHT: 40,
  MELEE_DAMAGE: 3,
  MELEE_COOLDOWN_MS: 340,
  MELEE_BONUS_SCORE: 150,
} as const;

export const ENEMY_CONFIG = {
  ACTIVATION_MARGIN: 28,
  VOLT_RAY: { HP: 4, SCORE: 600 },
  DEPTH_MINE: { HP: 5, SCORE: 700 },
  DYNAMO: { HP: 12, SCORE: 800 },
  SNIPER: { HP: 4, SCORE: 700 },
  WALL_TURRET: { HP: 6, SCORE: 800 },
  NODE: { HP: 10, SCORE: 900 },
  OVERLORD: { NAME: 'CITADEL OVERLORD', HP: 180, SCORE: 20000, SUPPLY_DROP_INTERVAL_MS: 9400 },
  LEVIATHAN: {
    NAME: 'LEVIATHAN',
    HP: 150,
    SCORE: 15000,
    BEAM_ACTIVE_MS: 480,
    SUPPLY_DROP_INTERVAL_MS: 10000,
  },
  SHIELD_TROOPER: {
    HP: 6,
    THERMAL_HP: 9,
    SPEED: 38,
    SCORE: 500,
    THERMAL_SCORE: 650,
    FIRE_BURST_COUNT: 2,
    BURST_INTERVAL_MS: 210,
    BURST_COOLDOWN_MS: 1550,
    BULLET_SPEED: 175,
    ENGAGE_DISTANCE: 165,
    RETREAT_DISTANCE: 55,
  },
  RIFLEMAN: {
    HP: 2,
    SPEED: 34,
    SCORE: 300,
    FIRE_COOLDOWN_MS: 2100,
    TELEGRAPH_MS: 360,
    BULLET_SPEED: 150,
    ENGAGE_DISTANCE: 150,
    FIRE_RANGE: 240,
  },
  SPIDER_DRONE: {
    HP: 4,
    SCORE: 500,
    HOVER_AMPLITUDE: 14,
    HOVER_FREQ: 0.0032,
    DRIFT_SPEED: 28,
    TELEGRAPH_MS: 480,
    FIRE_COOLDOWN_MS: 1900,
    ORB_SPEED: 115,
  },
  MECH_WALKER: {
    HP: 24,
    SCORE: 2000,
    SPEED: 42,
    BURST_COUNT: 3,
    BURST_INTERVAL_MS: 170,
    BURST_COOLDOWN_MS: 1650,
    TELEGRAPH_MS: 380,
    BULLET_SPEED: 205,
  },
  TERRA_DREADNOUGHT: {
    NAME: 'TERRA-DREADNOUGHT MK-IV',
    HP: 90,
    SCORE: 5000,
    BUNKER_X: 4720,
    HOME_X: 4706,
    ENTRY_DELAY_MS: 420,
    CANNON_SPEED: 215,
    MORTAR_GRAVITY: 540,
    BEAM_CHARGE_MS: 950,
    BEAM_ACTIVE_MS: 700,
    SUPPLY_DROP_INTERVAL_MS: 12000,
  },
  VULCAN_BOSS: {
    NAME: 'BOSS: MAGMA-CRUSHER "VULCAN-02"',
    SHORT_NAME: 'MAGMA-CRUSHER "VULCAN-02"',
    HP: 115,
    SCORE: 8000,
    HOME_X: 4712,
    SUBMERGED_Y: 360,
    HOME_Y: 256,
    RISE_SPEED: 78,
    CLAW_CHARGE_MS: 760,
    CLAW_SWEEP_MS: 620,
    FUSION_CHARGE_MS: 880,
    BEAM_ACTIVE_MS: 680,
    FIREBALL_GRAVITY: 480,
    MISSILE_CHARGE_MS: 640,
    MISSILE_GRAVITY: 380,
    SUPPLY_CAGE_INTERVAL_MS: 12500,
  },
} as const;

export const ALLY_CONFIG = {
  RESCUE_SCORE: 1000,
  RUN_SPEED: 135,
} as const;

export const CRATE_CONFIG = {
  WIDTH: 24,
  HEIGHT: 24,
  MAX_HP: CRATE_MAX_HP,
  SCORE_VALUE: 100,
} as const;

export const CAMERA_CONFIG = {
  LEAD_RATIO: 0.36,
  LERP_X: 0.14,
  SHAKE_DURATION_MS: 160,
  SHAKE_INTENSITY: 0.012,
  HEAVY_SHAKE_DURATION_MS: 320,
  HEAVY_SHAKE_INTENSITY: 0.02,
  CRATE_SHAKE_DURATION_MS: 80,
  CRATE_SHAKE_INTENSITY: 0.004,
  HURT_SHAKE_DURATION_MS: 180,
  HURT_SHAKE_INTENSITY: 0.014,
  IDLE_GO_PROMPT_MS: 4500,
} as const;

export const SCENE_KEYS = {
  BOOT: 'BootScene',
  TITLE: 'TitleScene',
  SETTINGS: 'SettingsScene',
  RANKING: 'RankingScene',
  CONTROLS: 'ControlsScene',
  CHARACTER_SELECT: 'CharacterSelectScene',
  GAME: 'GameScene',
  CONVOY: 'ConvoyScene',
  HUD: 'HudScene',
  VICTORY: 'VictoryScene',
} as const;

/**
 * Centralized texture keys.
 * Later phases can swap procedural generation in BootScene for
 * sprite sheets / texture atlases using these exact keys.
 */
export const TEXTURE_KEYS = {
  // Manifest UI & Screens
  UI_PORTRAIT: ASSET_KEYS.UI_PORTRAIT,
  BG_TITLE: ASSET_KEYS.BG_TITLE,
  BG_VICTORY: ASSET_KEYS.BG_VICTORY,
  BG_EPILOGUE: ASSET_KEYS.BG_EPILOGUE,

  // Manifest Sprite Sheets
  PLAYER_SHEET: ASSET_KEYS.PLAYER_SHEET,
  TROOPER_SHEET: ASSET_KEYS.TROOPER_SHEET,
  DRONE_SHEET: ASSET_KEYS.DRONE_SHEET,
  MECH_SHEET: ASSET_KEYS.MECH_SHEET,
  ALLY_SHEET: ASSET_KEYS.ALLY_SHEET,
  PICKUP_SHEET: ASSET_KEYS.PICKUP_SHEET,

  // Procedural Player Pose Fallbacks
  PLAYER_STAND: 'player_stand',
  PLAYER_CROUCH: 'player_crouch',
  PLAYER_AIM_UP: 'player_aim_up',
  PLAYER_AIM_DOWN: 'player_aim_down',

  // Equipped Weapons (manifest keys)
  WEAPON_PISTOL: ASSET_KEYS.WEAPON_PISTOL,
  WEAPON_SHOTGUN: ASSET_KEYS.WEAPON_SHOTGUN,
  WEAPON_ROCKET: ASSET_KEYS.WEAPON_ROCKET,
  WEAPON_LASER: ASSET_KEYS.WEAPON_LASER,

  // Projectiles (manifest keys with procedural fallback)
  BULLET_PISTOL: ASSET_KEYS.PROJ_PISTOL,
  BULLET_SHOTGUN: ASSET_KEYS.PROJ_SHOTGUN,
  BULLET_ROCKET: ASSET_KEYS.PROJ_ROCKET,
  BULLET_LASER: ASSET_KEYS.PROJ_LASER,
  ENEMY_BULLET: 'enemy_bullet',
  ENEMY_HEAVY_BULLET: 'enemy_heavy_bullet',
  ENEMY_ORB: 'enemy_orb',
  GRENADE: 'grenade',

  // Procedural Enemy Fallbacks
  ENEMY_SHIELD_TROOPER: 'enemy_shield_trooper',
  ENEMY_RIFLEMAN: 'enemy_rifleman',
  ENEMY_SHIELD_TROOPER_THERMAL: 'enemy_shield_trooper_thermal',
  ENEMY_SPIDER_DRONE: 'enemy_spider_drone',
  ENEMY_SPIDER_DRONE_TELEGRAPH: 'enemy_spider_drone_telegraph',
  ENEMY_MECH_WALKER: 'enemy_mech_walker',
  ENEMY_MECH_WALKER_TELEGRAPH: 'enemy_mech_walker_telegraph',

  // Bosses (manifest keys + damaged procedural fallbacks)
  BOSS_HULL: ASSET_KEYS.BOSS1_BODY,
  BOSS_HULL_DAMAGED: 'boss_hull_damaged',
  BOSS_MORTAR: 'boss_mortar',
  VULCAN_HULL: ASSET_KEYS.BOSS2_BODY,
  VULCAN_HULL_DAMAGED: 'vulcan_hull_damaged',
  VULCAN_CLAW: ASSET_KEYS.BOSS2_CLAW,
  VULCAN_ARM: ASSET_KEYS.BOSS2_ARM,
  VULCAN_FIREBALL: 'vulcan_fireball',
  VULCAN_MISSILE: 'vulcan_missile',
  MAGMA_ORB: 'magma_orb',
  SUPPLY_CAGE: ASSET_KEYS.SUPPLY_CAGE,

  // Procedural Ally & Pickup Fallbacks
  ALLY_CAPTIVE: 'ally_captive',
  ALLY_RUNNING: 'ally_running',
  PICKUP_SHOTGUN: 'pickup_shotgun',
  PICKUP_ROCKET: 'pickup_rocket',
  PICKUP_LASER: 'pickup_laser',
  PICKUP_BOMB: 'pickup_bomb',
  PICKUP_1UP: ASSET_KEYS.PICKUP_1UP,

  // FX & Environment
  MUZZLE_FLASH: 'muzzle_flash',
  MUZZLE_PISTOL: ASSET_KEYS.MUZZLE_PISTOL,
  MUZZLE_SHOTGUN: ASSET_KEYS.MUZZLE_SHOTGUN,
  MUZZLE_ROCKET: ASSET_KEYS.MUZZLE_ROCKET,
  MUZZLE_LASER: ASSET_KEYS.MUZZLE_LASER,
  SHELL_CASING: 'shell_casing',
  CRATE: 'crate',
  CRATE_DAMAGED: 'crate_damaged',
  DEBRIS_WOOD: 'debris_wood',
  PARTICLE_SPARK: 'particle_spark',
  PARTICLE_SHIELD_SPARK: 'particle_shield_spark',
  PARTICLE_LASER_SPARK: 'particle_laser_spark',
  PARTICLE_SMOKE: 'particle_smoke',
  EXPLOSION_FLASH: ASSET_KEYS.FX_EXPLOSION,
  GROUND_TILE: 'ground_tile',
  GROUND_TILE_VOLCANIC: 'ground_tile_volcanic',
  PLATFORM_TILE: 'platform_tile',
  PLATFORM_TILE_VOLCANIC: 'platform_tile_volcanic',
  LAVA_TILE: 'lava_tile',

  // Parallax Backgrounds (manifest keys)
  BG_FAR: ASSET_KEYS.S1_BG_FAR,
  BG_MID: ASSET_KEYS.S1_BG_MID,
  BG_FAR_VOLCANIC: ASSET_KEYS.S2_BG_FAR,
  BG_MID_VOLCANIC: ASSET_KEYS.S2_BG_MID,
} as const;

export const HUD_EVENTS = {
  STATE_UPDATED: 'hud:state-updated',
  REQUEST_SYNC: 'hud:request-sync',
  RESTART_REQUESTED: 'hud:restart-requested',
  RESTART_STAGE: 'hud:restart-stage',
  EXIT_TO_TITLE: 'hud:exit-to-title',
  PAUSE_OPENED: 'hud:pause-opened',
  PAUSE_RESUME: 'hud:pause-resume',
  CONTINUE_PROMPT: 'hud:continue-prompt',
  CONTINUE_ACCEPTED: 'hud:continue-accepted',
  CONTINUE_EXPIRED: 'hud:continue-expired',
  GAME_OVER: 'hud:game-over',
  GAME_RESET: 'hud:game-reset',
  GO_PROMPT: 'hud:go-prompt',
  BOSS_WARNING: 'hud:boss-warning',
  BOSS_HP_UPDATED: 'hud:boss-hp-updated',
  STAGE_CLEAR: 'hud:stage-clear',
  STAGE_CLEAR_BONUS_APPLY: 'hud:stage-clear-bonus-apply',
  STAGE_CLEAR_COMPLETE: 'hud:stage-clear-complete',
  MISSION_COMPLETE: 'hud:mission-complete',
  MUTE_CHANGED: 'hud:mute-changed',
  PAUSE_TOGGLE_REQUESTED: 'hud:pause-toggle-requested',
  MUTE_TOGGLE_REQUESTED: 'hud:mute-toggle-requested',
  ORIENTATION_LOCKED: 'hud:orientation-locked',
  OVERLAY_STATE_CHANGED: 'hud:overlay-state-changed',
} as const;

export const DEPTHS = {
  BG_FAR: 0,
  BG_MID: 5,
  LAVA_BACK: 12,
  PLATFORMS: 15,
  CRATES: 20,
  PICKUPS: 22,
  ALLIES: 24,
  SHELLS: 25,
  ENEMIES: 28,
  PLAYER: 30,
  LAVA_FRONT: 32,
  PROJECTILES: 35,
  FX: 45,
  FLOATING_TEXT: 55,
} as const;
