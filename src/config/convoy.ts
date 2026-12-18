import type { SectorSignTheme } from '../utils/sectorSign';

export interface ConvoySectorDef {
  readonly id: 'tunnel' | 'viaduct' | 'boilers' | 'convoy' | 'locomotive';
  readonly sector: 1 | 2 | 3;
  /** Normalized progress within the sector (0..1) where this zone begins. */
  readonly progressStart: number;
  readonly signPrefix: string;
  readonly name: string;
  readonly theme: SectorSignTheme;
  readonly isVolcanicBackdrop: boolean;
  readonly farTint: number;
  readonly nearTint: number;
  readonly railTint: number;
  readonly lampTint: number;
  readonly hazeTint: number;
  readonly hazeAlpha: number;
}

/**
 * Progressive narrative arc along Stage 3 (STAGE 3-1 — Armored Convoy):
 * Industrial Tunnel -> Cargo Viaduct -> Incandescent Boiler Tunnel -> Armored Convoy -> Locomotive Zone.
 */
export const CONVOY_SECTORS: ReadonlyArray<ConvoySectorDef> = [
  {
    id: 'tunnel',
    sector: 1,
    progressStart: 0,
    signPrefix: 'TUNEL',
    name: '01 - TUNEL INDUSTRIAL',
    theme: 'industrial',
    isVolcanicBackdrop: false,
    farTint: 0xd0e2f0,
    nearTint: 0xdbe6f2,
    railTint: 0xd0dae6,
    lampTint: 0xfbbf24,
    hazeTint: 0x67a9d4,
    hazeAlpha: 0.28,
  },
  {
    id: 'viaduct',
    sector: 1,
    progressStart: 0.5,
    signPrefix: 'VIADUCTO',
    name: '02 - VIADUCTO DE CARGA',
    theme: 'industrial',
    isVolcanicBackdrop: false,
    farTint: 0xe6d6c2,
    nearTint: 0xf0dfc8,
    railTint: 0xdfd8cf,
    lampTint: 0xf59e0b,
    hazeTint: 0xd4a46a,
    hazeAlpha: 0.34,
  },
  {
    id: 'boilers',
    sector: 2,
    progressStart: 0,
    signPrefix: 'CALDERAS',
    name: '03 - TUNEL DE CALDERAS',
    theme: 'volcanic',
    isVolcanicBackdrop: true,
    farTint: 0xf2b59c,
    nearTint: 0xffc4a6,
    railTint: 0xe8b9a6,
    lampTint: 0xf97316,
    hazeTint: 0xff7838,
    hazeAlpha: 0.48,
  },
  {
    id: 'convoy',
    sector: 3,
    progressStart: 0,
    signPrefix: 'CONVOY',
    name: '04 - CONVOY BLINDADO',
    theme: 'industrial',
    isVolcanicBackdrop: false,
    farTint: 0xdce4f0,
    nearTint: 0xe8eef6,
    railTint: 0xdce2ea,
    lampTint: 0xfacc15,
    hazeTint: 0x94b8d8,
    hazeAlpha: 0.32,
  },
  {
    id: 'locomotive',
    sector: 3,
    progressStart: 1,
    signPrefix: 'LOCOMOTIVE ZONE',
    name: 'LOCOMOTIVE ZONE',
    theme: 'boss',
    isVolcanicBackdrop: true,
    farTint: 0xff9f80,
    nearTint: 0xffb391,
    railTint: 0xffd7b5,
    lampTint: 0xff3b1f,
    hazeTint: 0xff5226,
    hazeAlpha: 0.56,
  },
] as const;

export interface ConvoyBeaconSpec {
  readonly id: number;
  readonly sector: 1 | 2;
  /** Elapsed milliseconds within the sector when this signal relay enters from the right. */
  readonly triggerAtMs: number;
  readonly y: number;
  readonly speedPxPerSec: number;
  readonly hp: number;
}

/**
 * Optional side objective: 5 Armored Signal Relays (Balizas de Señal) mounted along the
 * upper tunnel catenary during Sectors 1 & 2. Destroying each awards +300; all 5 award 1UP!
 * Heights stagger between mid-low (y=110..116, salvageable via horizontal jump-shot if passed)
 * and high skill targets (y=94..96, rewarding upward intercept or peak hold-jump shot).
 */
export const CONVOY_BEACONS: ReadonlyArray<ConvoyBeaconSpec> = [
  { id: 1, sector: 1, triggerAtMs: 3_200, y: 116, speedPxPerSec: 66, hp: 2 },
  { id: 2, sector: 1, triggerAtMs: 12_400, y: 96, speedPxPerSec: 68, hp: 2 },
  { id: 3, sector: 1, triggerAtMs: 21_600, y: 112, speedPxPerSec: 70, hp: 2 },
  { id: 4, sector: 2, triggerAtMs: 4_000, y: 110, speedPxPerSec: 72, hp: 2 },
  { id: 5, sector: 2, triggerAtMs: 14_800, y: 94, speedPxPerSec: 74, hp: 2 },
] as const;

export const CONVOY_BEACON_SCORE = 300;

export interface ConvoyFuelDrumSpec {
  readonly id: number;
  readonly sector: 1 | 2;
  /** Elapsed milliseconds within the sector when the drum bogie enters from the right. */
  readonly triggerAtMs: number;
  readonly speedPxPerSec: number;
}

/**
 * Shootable pressurized fuel drums riding on passing upper cargo bogies during Sectors 1 & 2.
 * Detonating them blasts guard squads (bypassing riot shields) and extinguishes deck fire.
 */
export const CONVOY_FUEL_DRUMS: ReadonlyArray<ConvoyFuelDrumSpec> = [
  { id: 1, sector: 1, triggerAtMs: 7_400, speedPxPerSec: 62 },
  { id: 2, sector: 1, triggerAtMs: 18_200, speedPxPerSec: 64 },
  { id: 3, sector: 2, triggerAtMs: 8_600, speedPxPerSec: 66 },
  { id: 4, sector: 2, triggerAtMs: 20_400, speedPxPerSec: 68 },
] as const;

export const CONVOY_FUEL_DRUM_BLAST = {
  radius: 96,
  damage: 6,
  bonusScore: 250,
} as const;

export const CONVOY_STEAM_VALVE_TIMING = {
  mountX: 112,
  ventMs: 1_500,
  rechargeMs: 8_500,
  suppressFireMs: 3_600,
  stunMs: 2_600,
  stunRadius: 128,
  score: 150,
} as const;

export const CONVOY_BOSS_CONFIG = {
  stageLabel: 'STAGE 3-1',
  bossName: 'ARMORED LOCOMOTIVE',
  bossScore: 8500,
  coreX: 338,
  coreBaseOffsetY: 41,
  coreCritRadiusX: 20,
  coreCritRadiusY: 20,
  coreCritMultiplier: 2,
  critCalloutCooldownMs: 420,
  rollInMs: 1_500,
  entryMs: 2_800,
} as const;
