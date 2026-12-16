import { ASSET_KEYS } from './assets';
import type { WeaponId } from './weapons';

export type CharacterId = 'nacho_cheese' | 'ken_burgees' | 'slot_3' | 'slot_4';

export interface CharacterWeaponSheets {
  readonly pistol: string;
  readonly shotgun: string;
  readonly rocket: string;
  readonly laser: string;
}

export interface MuzzleAnchorOffset {
  /** Offset from player origin (bottom-center) when standing & aiming horizontally (facing right) */
  readonly standX: number;
  readonly standY: number;
  /** Offset when crouching & aiming horizontally (facing right) */
  readonly crouchX: number;
  readonly crouchY: number;
  /** Offset when jumping/airborne & aiming horizontally (facing right) */
  readonly jumpX: number;
  readonly jumpY: number;
  /** Offset when aiming straight up (-90 deg) */
  readonly upX: number;
  readonly upY: number;
  /** Offset when jumping/airborne & aiming straight up (-90 deg) */
  readonly jumpUpX?: number;
  readonly jumpUpY?: number;
  /** Offset when aiming straight down (+90 deg, airborne) */
  readonly downX: number;
  readonly downY: number;
}

export interface CharacterStats {
  readonly firepower: number; // 1..5
  readonly speed: number; // 1..5
  readonly armor: number; // 1..5
}

export interface CharacterConfig {
  readonly id: CharacterId;
  readonly name: string;
  readonly shortName: string;
  readonly codename: string;
  readonly unlocked: boolean;
  readonly portraitKey: string | null;
  readonly victoryBgKey?: string;
  readonly epilogueBgKey?: string;
  readonly weaponSheets: CharacterWeaponSheets | null;
  readonly muzzleAnchorOffset: MuzzleAnchorOffset;
  readonly weaponMuzzleOffsets?: Readonly<Record<WeaponId, MuzzleAnchorOffset>>;
  readonly stats?: CharacterStats;
}

export const DEFAULT_CHARACTER_ID: CharacterId = 'nacho_cheese';

const DEFAULT_MUZZLE_ANCHOR: MuzzleAnchorOffset = {
  standX: 24,
  standY: -46,
  crouchX: 22,
  crouchY: -30,
  jumpX: 24,
  jumpY: -48,
  upX: 7,
  upY: -61,
  jumpUpX: 1,
  jumpUpY: -61,
  downX: 6,
  downY: -13,
};

const NACHO_WEAPON_MUZZLE_OFFSETS: Readonly<Record<WeaponId, MuzzleAnchorOffset>> = {
  PISTOL: {
    standX: 24,
    standY: -46,
    crouchX: 22,
    crouchY: -30,
    jumpX: 24,
    jumpY: -48,
    upX: 7,
    upY: -61,
    jumpUpX: 1,
    jumpUpY: -61,
    downX: 6,
    downY: -13,
  },
  SHOTGUN: {
    standX: 26,
    standY: -36,
    crouchX: 25,
    crouchY: -26,
    jumpX: 25,
    jumpY: -41,
    upX: 3,
    upY: -61,
    jumpUpX: 3,
    jumpUpY: -62,
    downX: 4,
    downY: -12,
  },
  ROCKET: {
    standX: 22,
    standY: -36,
    crouchX: 23,
    crouchY: -24,
    jumpX: 22,
    jumpY: -40,
    upX: 0,
    upY: -62,
    jumpUpX: 3,
    jumpUpY: -60,
    downX: 3,
    downY: -9,
  },
  LASER: {
    standX: 22,
    standY: -36,
    crouchX: 23,
    crouchY: -24,
    jumpX: 22,
    jumpY: -40,
    upX: 0,
    upY: -62,
    jumpUpX: -1,
    jumpUpY: -63,
    downX: 3,
    downY: -9,
  },
};

const KEN_WEAPON_MUZZLE_OFFSETS: Readonly<Record<WeaponId, MuzzleAnchorOffset>> = {
  PISTOL: {
    standX: 22,
    standY: -45,
    crouchX: 21,
    crouchY: -30,
    jumpX: 24,
    jumpY: -48,
    upX: 7,
    upY: -61,
    jumpUpX: 1,
    jumpUpY: -61,
    downX: 6,
    downY: -13,
  },
  SHOTGUN: {
    standX: 29,
    standY: -42,
    crouchX: 24,
    crouchY: -24,
    jumpX: 25,
    jumpY: -40,
    upX: 4,
    upY: -61,
    jumpUpX: 3,
    jumpUpY: -62,
    downX: 7,
    downY: -12,
  },
  ROCKET: {
    standX: 22,
    standY: -36,
    crouchX: 21,
    crouchY: -23,
    jumpX: 22,
    jumpY: -39,
    upX: 0,
    upY: -62,
    jumpUpX: 2,
    jumpUpY: -60,
    downX: 4,
    downY: -9,
  },
  LASER: {
    standX: 22,
    standY: -36,
    crouchX: 21,
    crouchY: -24,
    jumpX: 22,
    jumpY: -39,
    upX: 0,
    upY: -62,
    jumpUpX: -1,
    jumpUpY: -63,
    downX: 4,
    downY: -9,
  },
};

export const CHARACTERS: ReadonlyArray<CharacterConfig> = [
  {
    id: 'nacho_cheese',
    name: 'NACHO CHEESE',
    shortName: 'NACHO',
    codename: 'HEAVY ASSAULT',
    unlocked: true,
    portraitKey: ASSET_KEYS.UI_PORTRAIT,
    victoryBgKey: ASSET_KEYS.BG_VICTORY,
    epilogueBgKey: ASSET_KEYS.BG_EPILOGUE,
    weaponSheets: {
      pistol: ASSET_KEYS.NACHO_PISTOL,
      shotgun: ASSET_KEYS.NACHO_SHOTGUN,
      rocket: ASSET_KEYS.NACHO_ROCKET,
      laser: ASSET_KEYS.NACHO_LASER,
    },
    muzzleAnchorOffset: DEFAULT_MUZZLE_ANCHOR,
    weaponMuzzleOffsets: NACHO_WEAPON_MUZZLE_OFFSETS,
    stats: {
      firepower: 4,
      speed: 4,
      armor: 3,
    },
  },
  {
    id: 'ken_burgees',
    name: 'KEN BURGEES',
    shortName: 'KEN',
    codename: 'TECH SPECIALIST',
    unlocked: true,
    portraitKey: ASSET_KEYS.UI_PORTRAIT_KEN,
    victoryBgKey: ASSET_KEYS.BG_VICTORY_KEN,
    epilogueBgKey: ASSET_KEYS.BG_EPILOGUE_KEN,
    weaponSheets: {
      pistol: ASSET_KEYS.KEN_PISTOL,
      shotgun: ASSET_KEYS.KEN_SHOTGUN,
      rocket: ASSET_KEYS.KEN_ROCKET,
      laser: ASSET_KEYS.KEN_LASER,
    },
    muzzleAnchorOffset: KEN_WEAPON_MUZZLE_OFFSETS.PISTOL,
    weaponMuzzleOffsets: KEN_WEAPON_MUZZLE_OFFSETS,
    stats: {
      firepower: 4,
      speed: 5,
      armor: 2,
    },
  },
  {
    id: 'slot_3',
    name: 'SOON',
    shortName: '???',
    codename: 'CLASSIFIED',
    unlocked: false,
    portraitKey: null,
    weaponSheets: null,
    muzzleAnchorOffset: DEFAULT_MUZZLE_ANCHOR,
  },
  {
    id: 'slot_4',
    name: 'SOON',
    shortName: '???',
    codename: 'CLASSIFIED',
    unlocked: false,
    portraitKey: null,
    weaponSheets: null,
    muzzleAnchorOffset: DEFAULT_MUZZLE_ANCHOR,
  },
];

export function getCharacterConfig(id?: CharacterId | string): CharacterConfig {
  if (id) {
    const found = CHARACTERS.find((c) => c.id === id && c.unlocked);
    if (found) return found;
  }
  return CHARACTERS[0];
}

export function getCharacterWeaponSheetKey(
  character: CharacterConfig,
  weaponId: WeaponId
): string | null {
  if (!character.weaponSheets) return null;
  switch (weaponId) {
    case 'SHOTGUN':
      return character.weaponSheets.shotgun;
    case 'ROCKET':
      return character.weaponSheets.rocket;
    case 'LASER':
      return character.weaponSheets.laser;
    case 'PISTOL':
    default:
      return character.weaponSheets.pistol;
  }
}
