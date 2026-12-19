import type { TranslationKey } from './i18n.ts';

export type BiomeId = 'mine' | 'foundry' | 'convoy' | 'abyss';
export type WeaponKey = 'pistol' | 'shotgun' | 'rocket' | 'laser';
export type ControlTabId = 'keyboard' | 'gamepad' | 'mobile';

export interface BossSpriteSpec {
  readonly src: string;
  readonly width: number;
  readonly height: number;
  /** Total frame count across every row of the game sheet. */
  readonly frames: number;
}

export const BOSS_PARTS = {
  turret: { src: './assets/mine/turret.png', width: 136, height: 72, frames: 110 },
  arm: { src: './assets/bosses/vulcan_arm.png', width: 32, height: 12, frames: 1 },
  claw: { src: './assets/foundry/vulcan_claw_sheet.png', width: 44, height: 30, frames: 4 },
} as const satisfies Record<string, BossSpriteSpec>;

export interface SectorInfo {
  readonly id: BiomeId;
  readonly number: string;
  readonly depth: string;
  readonly codeKey: TranslationKey;
  readonly nameKey: TranslationKey;
  readonly subKey: TranslationKey;
  readonly descKey: TranslationKey;
  readonly tagKeys: readonly [TranslationKey, TranslationKey, TranslationKey];
  readonly bossNameKey: TranslationKey;
  readonly bossNoteKey: TranslationKey;
  readonly videoMp4: string;
  readonly videoWebm: string;
  readonly poster: string;
  readonly fallbackBg: string;
  readonly bossSprite: BossSpriteSpec;
}

export interface OperativeInfo {
  readonly id: 'nacho_cheese' | 'ken_burgees' | 'slot_3' | 'slot_4';
  readonly name: string;
  readonly shortName: string;
  readonly codename: string;
  readonly unlocked: boolean;
  readonly bioKey?: TranslationKey;
  readonly portraitSrc: string | null;
  readonly stats?: {
    readonly firepower: number;
    readonly speed: number;
    readonly armor: number;
  };
  readonly weaponSheets?: Readonly<Record<WeaponKey, string>>;
}

export interface ArsenalItem {
  readonly id: string;
  readonly nameKey: TranslationKey;
  readonly tagKey: TranslationKey;
  readonly descKey: TranslationKey;
  readonly iconSrc: string;
  readonly iconWidth: number;
  readonly iconHeight: number;
  /** If iconSrc is a spritesheet, frameCount > 1 renders only frameIndex. */
  readonly frameCount?: number;
  readonly frameIndex?: number;
}

export interface ControlRow {
  readonly keyLabel: TranslationKey;
  readonly descKey: TranslationKey;
}

export interface ControlTabInfo {
  readonly id: ControlTabId;
  readonly labelKey: TranslationKey;
  readonly rows: readonly ControlRow[];
}

export interface GalleryShot {
  readonly id: string;
  readonly src: string;
  readonly fallbackSrc: string;
  readonly captionKey: TranslationKey;
  readonly sectorCode: string;
  readonly featured?: boolean;
}

export const SECTORS: readonly SectorInfo[] = [
  {
    id: 'mine',
    number: '01',
    depth: '-120M',
    codeKey: 'sector.mine.code',
    nameKey: 'sector.mine.name',
    subKey: 'sector.mine.sub',
    descKey: 'sector.mine.desc',
    tagKeys: ['sector.mine.tag1', 'sector.mine.tag2', 'sector.mine.tag3'],
    bossNameKey: 'sector.mine.bossName',
    bossNoteKey: 'sector.mine.bossNote',
    videoMp4: './site/video/stage1.mp4',
    videoWebm: './site/video/stage1.webm',
    poster: './site/video/stage1-poster.webp',
    fallbackBg: './assets/backgrounds/stage1_far.png',
    bossSprite: {
      src: './assets/mine/terra.png',
      width: 136,
      height: 116,
      frames: 20,
    },
  },
  {
    id: 'foundry',
    number: '02',
    depth: '-480M',
    codeKey: 'sector.foundry.code',
    nameKey: 'sector.foundry.name',
    subKey: 'sector.foundry.sub',
    descKey: 'sector.foundry.desc',
    tagKeys: [
      'sector.foundry.tag1',
      'sector.foundry.tag2',
      'sector.foundry.tag3',
    ],
    bossNameKey: 'sector.foundry.bossName',
    bossNoteKey: 'sector.foundry.bossNote',
    videoMp4: './site/video/stage2.mp4',
    videoWebm: './site/video/stage2.webm',
    poster: './site/video/stage2-poster.webp',
    fallbackBg: './assets/backgrounds/stage2_far.png',
    bossSprite: {
      src: './assets/foundry/vulcan_sheet.png',
      width: 140,
      height: 132,
      frames: 16,
    },
  },
  {
    id: 'convoy',
    number: '03',
    depth: '-640M',
    codeKey: 'sector.convoy.code',
    nameKey: 'sector.convoy.name',
    subKey: 'sector.convoy.sub',
    descKey: 'sector.convoy.desc',
    tagKeys: [
      'sector.convoy.tag1',
      'sector.convoy.tag2',
      'sector.convoy.tag3',
    ],
    bossNameKey: 'sector.convoy.bossName',
    bossNoteKey: 'sector.convoy.bossNote',
    videoMp4: './site/video/stage3.mp4',
    videoWebm: './site/video/stage3.webm',
    poster: './site/video/stage3-poster.webp',
    fallbackBg: './assets/convoy/far.png',
    bossSprite: {
      src: './assets/convoy/locomotive_sheet.png',
      width: 235,
      height: 75,
      frames: 16,
    },
  },
  {
    id: 'abyss',
    number: '04',
    depth: '-1100M',
    codeKey: 'sector.abyss.code',
    nameKey: 'sector.abyss.name',
    subKey: 'sector.abyss.sub',
    descKey: 'sector.abyss.desc',
    tagKeys: ['sector.abyss.tag1', 'sector.abyss.tag2', 'sector.abyss.tag3'],
    bossNameKey: 'sector.abyss.bossName',
    bossNoteKey: 'sector.abyss.bossNote',
    videoMp4: './site/video/stage4.mp4',
    videoWebm: './site/video/stage4.webm',
    poster: './site/video/stage4-poster.webp',
    fallbackBg: './assets/abyss/far.png',
    bossSprite: {
      src: './assets/abyss/leviathan.png',
      width: 192,
      height: 152,
      frames: 16,
    },
  },
];

export const OPERATIVES: readonly OperativeInfo[] = [
  {
    id: 'nacho_cheese',
    name: 'NACHO CHEESE',
    shortName: 'NACHO',
    codename: 'HEAVY ASSAULT',
    unlocked: true,
    bioKey: 'op.nacho.bio',
    portraitSrc: './assets/ui/portrait_1p.png',
    stats: {
      firepower: 4,
      speed: 4,
      armor: 3,
    },
    weaponSheets: {
      pistol: './assets/sprites/nacho_pistol.png',
      shotgun: './assets/sprites/nacho_shotgun.png',
      rocket: './assets/sprites/nacho_rocket.png',
      laser: './assets/sprites/nacho_laser.png',
    },
  },
  {
    id: 'ken_burgees',
    name: 'KEN BURGEES',
    shortName: 'KEN',
    codename: 'TECH SPECIALIST',
    unlocked: true,
    bioKey: 'op.ken.bio',
    portraitSrc: './assets/ui/portrait_ken.png',
    stats: {
      firepower: 4,
      speed: 5,
      armor: 2,
    },
    weaponSheets: {
      pistol: './assets/sprites/ken_pistol.png',
      shotgun: './assets/sprites/ken_shotgun.png',
      rocket: './assets/sprites/ken_rocket.png',
      laser: './assets/sprites/ken_laser.png',
    },
  },
  {
    id: 'slot_3',
    name: 'SOON',
    shortName: '???',
    codename: 'CLASSIFIED',
    unlocked: false,
    portraitSrc: null,
  },
  {
    id: 'slot_4',
    name: 'SOON',
    shortName: '???',
    codename: 'CLASSIFIED',
    unlocked: false,
    portraitSrc: null,
  },
];

export const WEAPON_KEYS: readonly WeaponKey[] = [
  'pistol',
  'shotgun',
  'rocket',
  'laser',
] as const;

export const ARSENAL_ITEMS: readonly ArsenalItem[] = [
  {
    id: 'pistol',
    nameKey: 'weapon.pistol.name',
    tagKey: 'weapon.pistol.tag',
    descKey: 'weapon.pistol.desc',
    iconSrc: './assets/weapons/weapon_pistol.png',
    iconWidth: 11,
    iconHeight: 6,
  },
  {
    id: 'shotgun',
    nameKey: 'weapon.shotgun.name',
    tagKey: 'weapon.shotgun.tag',
    descKey: 'weapon.shotgun.desc',
    iconSrc: './assets/weapons/weapon_shotgun.png',
    iconWidth: 21,
    iconHeight: 6,
  },
  {
    id: 'rocket',
    nameKey: 'weapon.rocket.name',
    tagKey: 'weapon.rocket.tag',
    descKey: 'weapon.rocket.desc',
    iconSrc: './assets/weapons/weapon_rocket.png',
    iconWidth: 24,
    iconHeight: 8,
  },
  {
    id: 'laser',
    nameKey: 'weapon.laser.name',
    tagKey: 'weapon.laser.tag',
    descKey: 'weapon.laser.desc',
    iconSrc: './assets/weapons/weapon_laser.png',
    iconWidth: 22,
    iconHeight: 7,
  },
  {
    id: 'grenade',
    nameKey: 'weapon.grenade.name',
    tagKey: 'weapon.grenade.tag',
    descKey: 'weapon.grenade.desc',
    iconSrc: './assets/sprites/pickups.png',
    iconWidth: 24,
    iconHeight: 24,
    frameCount: 4,
    frameIndex: 3,
  },
  {
    id: 'melee',
    nameKey: 'weapon.melee.name',
    tagKey: 'weapon.melee.tag',
    descKey: 'weapon.melee.desc',
    iconSrc: './assets/fx/melee_slash.png',
    iconWidth: 48,
    iconHeight: 48,
    frameCount: 4,
    frameIndex: 1,
  },
];

export const CONTROL_TABS: readonly ControlTabInfo[] = [
  {
    id: 'keyboard',
    labelKey: 'controls.tab.keyboard',
    rows: [
      { keyLabel: 'controls.kb.move.k', descKey: 'controls.kb.move.v' },
      { keyLabel: 'controls.kb.aim.k', descKey: 'controls.kb.aim.v' },
      { keyLabel: 'controls.kb.jump.k', descKey: 'controls.kb.jump.v' },
      { keyLabel: 'controls.kb.fire.k', descKey: 'controls.kb.fire.v' },
      { keyLabel: 'controls.kb.bomb.k', descKey: 'controls.kb.bomb.v' },
      { keyLabel: 'controls.kb.util.k', descKey: 'controls.kb.util.v' },
    ],
  },
  {
    id: 'gamepad',
    labelKey: 'controls.tab.gamepad',
    rows: [
      { keyLabel: 'controls.gp.move.k', descKey: 'controls.gp.move.v' },
      { keyLabel: 'controls.gp.jump.k', descKey: 'controls.gp.jump.v' },
      { keyLabel: 'controls.gp.fire.k', descKey: 'controls.gp.fire.v' },
      { keyLabel: 'controls.gp.bomb.k', descKey: 'controls.gp.bomb.v' },
      { keyLabel: 'controls.gp.start.k', descKey: 'controls.gp.start.v' },
      { keyLabel: 'controls.gp.note.k', descKey: 'controls.gp.note.v' },
    ],
  },
  {
    id: 'mobile',
    labelKey: 'controls.tab.mobile',
    rows: [
      { keyLabel: 'controls.mb.stick.k', descKey: 'controls.mb.stick.v' },
      { keyLabel: 'controls.mb.scheme1.k', descKey: 'controls.mb.scheme1.v' },
      { keyLabel: 'controls.mb.scheme2.k', descKey: 'controls.mb.scheme2.v' },
      { keyLabel: 'controls.mb.scheme3.k', descKey: 'controls.mb.scheme3.v' },
      { keyLabel: 'controls.mb.bomb.k', descKey: 'controls.mb.bomb.v' },
      { keyLabel: 'controls.mb.practice.k', descKey: 'controls.mb.practice.v' },
    ],
  },
];

export const GALLERY_SHOTS: readonly GalleryShot[] = [
  {
    id: '01-title',
    src: './site/shots/01-title.png',
    fallbackSrc: './assets/ui/title_bg.png',
    captionKey: 'shot.01.caption',
    sectorCode: 'MENU',
    featured: true,
  },
  {
    id: '02-select',
    src: './site/shots/02-select.png',
    fallbackSrc: './assets/ui/victory_bg.png',
    captionKey: 'shot.02.caption',
    sectorCode: 'ROSTER',
  },
  {
    id: '03-mine-action',
    src: './site/shots/03-mine-action.png',
    fallbackSrc: './assets/backgrounds/stage1_far.png',
    captionKey: 'shot.03.caption',
    sectorCode: '01 // MINA',
  },
  {
    id: '04-mine-boss',
    src: './site/shots/04-mine-boss.png',
    fallbackSrc: './assets/backgrounds/stage1_mid.png',
    captionKey: 'shot.04.caption',
    sectorCode: 'BOSS 01',
  },
  {
    id: '05-foundry-boss',
    src: './site/shots/05-foundry-boss.png',
    fallbackSrc: './assets/backgrounds/stage2_far.png',
    captionKey: 'shot.05.caption',
    sectorCode: 'BOSS 02',
  },
  {
    id: '06-convoy-action',
    src: './site/shots/06-convoy-action.png',
    fallbackSrc: './assets/convoy/far.png',
    captionKey: 'shot.06.caption',
    sectorCode: '03 // CONVOY',
  },
  {
    id: '07-abyss-action',
    src: './site/shots/07-abyss-action.png',
    fallbackSrc: './assets/abyss/far.png',
    captionKey: 'shot.07.caption',
    sectorCode: '04 // ABISMO',
  },
  {
    id: '08-abyss-boss',
    src: './site/shots/08-abyss-boss.png',
    fallbackSrc: './assets/ui/epilogue_bg.png',
    captionKey: 'shot.08.caption',
    sectorCode: 'BOSS 04',
  },
];
