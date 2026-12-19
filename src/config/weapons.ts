import type { CharacterId } from './characters';
import { TEXTURE_KEYS } from './constants';
import type { NewRankingRun, RankingStageCode } from '../systems/ranking';
import type { StageTally, StageTallyInput } from '../systems/stageTally';

export type WeaponId = 'PISTOL' | 'SHOTGUN' | 'ROCKET' | 'LASER';

export type AimDirection = 'left' | 'right' | 'up' | 'down';

export type ProjectileBehavior = 'bullet' | 'pellet' | 'rocket' | 'laser';

export interface WeaponConfig {
  readonly id: WeaponId;
  readonly label: string;
  readonly shortLabel: string;
  /** Icon / letter badge shown in HUD (e.g. "[S]", "[R]", "[L]") */
  readonly badge: string;
  /** null means infinite ammo */
  readonly defaultAmmo: number | null;
  readonly fireRateMs: number;
  readonly projectileSpeed: number;
  /** Optional forward acceleration in px/s^2 (used by Rocket Launcher) */
  readonly acceleration: number;
  readonly damage: number;
  readonly pellets: number;
  readonly spreadDeg: number;
  readonly lifespanMs: number;
  readonly textureKey: string;
  readonly weaponSpriteKey: string;
  readonly muzzleFlashKey: string;
  /** Origin (0..1) on the weapon sprite where the player's hands grip it */
  readonly gripOriginX: number;
  readonly gripOriginY: number;
  /** Per-weapon mounting fine-tune relative to the character hand anchor (facing right) */
  readonly mountOffsetX: number;
  readonly mountOffsetY: number;
  /** Distance from grip pivot to barrel muzzle tip along +X */
  readonly muzzleLengthPx: number;
  /** Vertical offset from grip pivot to barrel centerline (negative = upward) */
  readonly muzzleOffsetY: number;
  /** Visual kickback in pixels on each shot */
  readonly recoilPx: number;
  readonly behavior: ProjectileBehavior;
  readonly piercing: boolean;
  readonly explosiveRadius: number;
  readonly smokeTrail: boolean;
}

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  PISTOL: {
    id: 'PISTOL',
    label: 'PISTOL',
    shortLabel: 'PISTOL',
    badge: '',
    defaultAmmo: null,
    fireRateMs: 160,
    projectileSpeed: 420,
    acceleration: 0,
    damage: 1,
    pellets: 1,
    spreadDeg: 0,
    lifespanMs: 1200,
    textureKey: TEXTURE_KEYS.BULLET_PISTOL,
    weaponSpriteKey: TEXTURE_KEYS.WEAPON_PISTOL,
    muzzleFlashKey: TEXTURE_KEYS.MUZZLE_PISTOL,
    gripOriginX: 0.22,
    gripOriginY: 0.55,
    mountOffsetX: 2,
    mountOffsetY: 0,
    muzzleLengthPx: 9,
    muzzleOffsetY: -1,
    recoilPx: 2.5,
    behavior: 'bullet',
    piercing: false,
    explosiveRadius: 0,
    smokeTrail: false,
  },
  SHOTGUN: {
    id: 'SHOTGUN',
    label: 'SHOTGUN',
    shortLabel: 'SHOTGUN',
    badge: '[S]',
    defaultAmmo: 20,
    fireRateMs: 420,
    projectileSpeed: 400,
    acceleration: 0,
    damage: 2,
    pellets: 5,
    spreadDeg: 20,
    lifespanMs: 220,
    textureKey: TEXTURE_KEYS.BULLET_SHOTGUN,
    weaponSpriteKey: TEXTURE_KEYS.WEAPON_SHOTGUN,
    muzzleFlashKey: TEXTURE_KEYS.MUZZLE_SHOTGUN,
    gripOriginX: 0.42,
    gripOriginY: 0.5,
    mountOffsetX: 0,
    mountOffsetY: 0,
    muzzleLengthPx: 13,
    muzzleOffsetY: -1,
    recoilPx: 4,
    behavior: 'pellet',
    piercing: false,
    explosiveRadius: 0,
    smokeTrail: false,
  },
  ROCKET: {
    id: 'ROCKET',
    label: 'ROCKET LAUNCHER',
    shortLabel: 'ROCKET',
    badge: '[R]',
    defaultAmmo: 15,
    fireRateMs: 520,
    projectileSpeed: 175,
    acceleration: 340,
    damage: 5,
    pellets: 1,
    spreadDeg: 0,
    lifespanMs: 2200,
    textureKey: TEXTURE_KEYS.BULLET_ROCKET,
    weaponSpriteKey: TEXTURE_KEYS.WEAPON_ROCKET,
    muzzleFlashKey: TEXTURE_KEYS.MUZZLE_ROCKET,
    gripOriginX: 0.48,
    gripOriginY: 0.58,
    mountOffsetX: -1,
    mountOffsetY: -2,
    muzzleLengthPx: 14,
    muzzleOffsetY: -1,
    recoilPx: 5,
    behavior: 'rocket',
    piercing: false,
    explosiveRadius: 48,
    smokeTrail: true,
  },
  LASER: {
    id: 'LASER',
    label: 'LASER GUN',
    shortLabel: 'LASER',
    badge: '[L]',
    defaultAmmo: 40,
    fireRateMs: 130,
    projectileSpeed: 640,
    acceleration: 0,
    damage: 2,
    pellets: 1,
    spreadDeg: 0,
    lifespanMs: 900,
    textureKey: TEXTURE_KEYS.BULLET_LASER,
    weaponSpriteKey: TEXTURE_KEYS.WEAPON_LASER,
    muzzleFlashKey: TEXTURE_KEYS.MUZZLE_LASER,
    gripOriginX: 0.42,
    gripOriginY: 0.52,
    mountOffsetX: 0,
    mountOffsetY: 0,
    muzzleLengthPx: 14,
    muzzleOffsetY: 0,
    recoilPx: 2.5,
    behavior: 'laser',
    piercing: true,
    explosiveRadius: 0,
    smokeTrail: false,
  },
};

export interface HudSnapshot {
  score: number;
  lives: number;
  credits: number;
  weaponLabel: string;
  weaponBadge: string;
  ammo: number | null;
  bombs: number;
  sonar?: boolean;
  elapsedSeconds: number;
  stage: string;
  isGameOver: boolean;
  muted: boolean;
  characterId?: CharacterId;
  characterName?: string;
  portraitKey?: string;
  isPractice?: boolean;
}

export interface ContinuePromptPayload {
  credits: number;
  score: number;
}

export interface GameOverPayload {
  finalScore: number;
  highScore: number;
  isNewHighScore: boolean;
  characterId?: CharacterId;
  stage?: RankingStageCode;
  canSaveRanking?: boolean;
}

export interface RankingSceneData {
  readonly entryRun?: NewRankingRun;
  readonly highlightEntryId?: string;
  readonly fromRun?: boolean;
}

export interface VictorySceneData {
  stageScore: number;
  rescuedAllies: number;
  livesRemaining: number;
  characterId?: CharacterId;
  stageTally?: StageTallyInput;
  practice?: boolean;
}

export interface BossWarningPayload {
  name: string;
}

export interface BossHpSnapshot {
  visible: boolean;
  name: string;
  hp: number;
  maxHp: number;
  enraged: boolean;
}

export interface StageClearSnapshot {
  stageName: string;
  bossName: string;
  completionText?: string;
  nextStageName: string;
  score: number;
  tally?: StageTally;
}

export interface MissionCompleteSnapshot {
  combatScore: number;
  timeBonus: number;
  lifeBonus: number;
  totalScore: number;
  stage: string;
  subtitle?: string;
}
