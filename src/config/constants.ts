export const GAME_CONFIG = {
  WIDTH: 480,
  HEIGHT: 270,
  WORLD_WIDTH: 3200,
  WORLD_HEIGHT: 270,
  GRAVITY: 820,
  GROUND_Y: 238,
  GROUND_HEIGHT: 32,
  STAGE_LABEL: 'STAGE 1-1',
  INITIAL_TIME: 99,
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
  INITIAL_LIVES: 3,
  INVULNERABILITY_MS: 2000,
  INITIAL_BOMBS: 10,
  BOMB_PICKUP_AMOUNT: 5,
  GRENADE_COOLDOWN_MS: 450,
  GRENADE_VELOCITY_X: 185,
  GRENADE_VELOCITY_Y: -240,
  GRENADE_GRAVITY: 680,
  GRENADE_BLAST_RADIUS: 46,
  GRENADE_DAMAGE: 5,
} as const;

export const ENEMY_CONFIG = {
  ACTIVATION_MARGIN: 28,
  SHIELD_TROOPER: {
    HP: 6,
    SPEED: 38,
    SCORE: 500,
    FIRE_BURST_COUNT: 2,
    BURST_INTERVAL_MS: 210,
    BURST_COOLDOWN_MS: 1550,
    BULLET_SPEED: 175,
    ENGAGE_DISTANCE: 165,
    RETREAT_DISTANCE: 55,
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
    ENTRY_X: 3260,
    HOME_X: 3106,
    ENTRY_SPEED: 75,
    CANNON_SPEED: 215,
    MORTAR_GRAVITY: 540,
    BEAM_CHARGE_MS: 950,
    BEAM_ACTIVE_MS: 700,
    SUPPLY_DROP_INTERVAL_MS: 12000,
  },
} as const;

export const ALLY_CONFIG = {
  RESCUE_SCORE: 1000,
  RUN_SPEED: 135,
} as const;

export const CRATE_CONFIG = {
  WIDTH: 24,
  HEIGHT: 24,
  MAX_HP: 3,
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
  GAME: 'GameScene',
  HUD: 'HudScene',
} as const;

/**
 * Centralized texture keys.
 * Later phases can swap procedural generation in BootScene for
 * sprite sheets / texture atlases using these exact keys.
 */
export const TEXTURE_KEYS = {
  PLAYER_STAND: 'player_stand',
  PLAYER_CROUCH: 'player_crouch',
  PLAYER_AIM_UP: 'player_aim_up',
  PLAYER_AIM_DOWN: 'player_aim_down',
  BULLET_PISTOL: 'bullet_pistol',
  BULLET_SHOTGUN: 'bullet_shotgun',
  BULLET_ROCKET: 'bullet_rocket',
  BULLET_LASER: 'bullet_laser',
  ENEMY_BULLET: 'enemy_bullet',
  ENEMY_HEAVY_BULLET: 'enemy_heavy_bullet',
  ENEMY_ORB: 'enemy_orb',
  GRENADE: 'grenade',
  ENEMY_SHIELD_TROOPER: 'enemy_shield_trooper',
  ENEMY_SPIDER_DRONE: 'enemy_spider_drone',
  ENEMY_SPIDER_DRONE_TELEGRAPH: 'enemy_spider_drone_telegraph',
  ENEMY_MECH_WALKER: 'enemy_mech_walker',
  ENEMY_MECH_WALKER_TELEGRAPH: 'enemy_mech_walker_telegraph',
  BOSS_HULL: 'boss_hull',
  BOSS_HULL_DAMAGED: 'boss_hull_damaged',
  BOSS_MORTAR: 'boss_mortar',
  ALLY_CAPTIVE: 'ally_captive',
  ALLY_RUNNING: 'ally_running',
  PICKUP_SHOTGUN: 'pickup_shotgun',
  PICKUP_ROCKET: 'pickup_rocket',
  PICKUP_LASER: 'pickup_laser',
  PICKUP_BOMB: 'pickup_bomb',
  MUZZLE_FLASH: 'muzzle_flash',
  SHELL_CASING: 'shell_casing',
  CRATE: 'crate',
  CRATE_DAMAGED: 'crate_damaged',
  DEBRIS_WOOD: 'debris_wood',
  PARTICLE_SPARK: 'particle_spark',
  PARTICLE_SHIELD_SPARK: 'particle_shield_spark',
  PARTICLE_SMOKE: 'particle_smoke',
  EXPLOSION_FLASH: 'explosion_flash',
  GROUND_TILE: 'ground_tile',
  PLATFORM_TILE: 'platform_tile',
  BG_FAR: 'bg_far',
  BG_MID: 'bg_mid',
} as const;

export const HUD_EVENTS = {
  STATE_UPDATED: 'hud:state-updated',
  REQUEST_SYNC: 'hud:request-sync',
  RESTART_REQUESTED: 'hud:restart-requested',
  GAME_RESET: 'hud:game-reset',
  GO_PROMPT: 'hud:go-prompt',
  BOSS_WARNING: 'hud:boss-warning',
  BOSS_HP_UPDATED: 'hud:boss-hp-updated',
  MISSION_COMPLETE: 'hud:mission-complete',
  MUTE_CHANGED: 'hud:mute-changed',
} as const;

export const DEPTHS = {
  BG_FAR: 0,
  BG_MID: 5,
  PLATFORMS: 15,
  CRATES: 20,
  PICKUPS: 22,
  ALLIES: 24,
  SHELLS: 25,
  ENEMIES: 28,
  PLAYER: 30,
  PROJECTILES: 35,
  FX: 45,
  FLOATING_TEXT: 55,
} as const;
