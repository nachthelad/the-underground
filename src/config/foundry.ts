/** World positions for Stage 2 (Fundicion Volcanica) in the 480 x 270 coordinate system. */

export const FOUNDRY_GROUND_Y = 238;
export const FOUNDRY_LAVA_SURFACE_Y = 248;

export const FOUNDRY_SECTORS = [
  { start: 0, sign: 210, name: 'ACCESO FUNDICION', tint: 0xe6bf9f, lamp: 0xffad4a },
  { start: 540, sign: 960, name: '01 - CRISOLES', tint: 0xffc082, lamp: 0xff8c2b },
  { start: 1380, sign: 1960, name: '02 - ALTO HORNO', tint: 0xffa060, lamp: 0xff6b24 },
  { start: 2440, sign: 2980, name: '03 - REFINERIA', tint: 0xff844d, lamp: 0xff521b },
  { start: 3420, sign: 3820, name: '04 - FORJA SUR', tint: 0xff6d42, lamp: 0xff3b18 },
  { start: 4160, sign: 4540, name: 'NUCLEO VULCAN-02', tint: 0xff5236, lamp: 0xff2211 },
] as const;

export const FOUNDRY_GROUND_SEGMENTS = [
  { x: 0, width: 310 },
  { x: 520, width: 250 },
  { x: 1160, width: 380 },
  { x: 1840, width: 600 },
  { x: 2860, width: 540 },
  { x: 3660, width: 400 },
] as const;

export const FOUNDRY_LAVA_PITS = [
  { x: 310, width: 210 },
  { x: 770, width: 390 },
  { x: 1540, width: 300 },
  { x: 2440, width: 420 },
  { x: 3400, width: 260 },
  { x: 4060, width: 740 },
] as const;

export const FOUNDRY_MAGMA_HAZARDS = [
  { x: 332, intervalMs: 3600, initialDelayMs: 900, warnMs: 850, peakHeight: 96 },
  { x: 494, intervalMs: 3900, initialDelayMs: 2200, warnMs: 850, peakHeight: 102 },
  { x: 918, intervalMs: 4200, initialDelayMs: 1400, warnMs: 900, peakHeight: 106 },
  { x: 1694, intervalMs: 3500, initialDelayMs: 1000, warnMs: 850, peakHeight: 108 },
  { x: 1824, intervalMs: 3800, initialDelayMs: 2400, warnMs: 850, peakHeight: 94 },
  { x: 2600, intervalMs: 3800, initialDelayMs: 1100, warnMs: 850, peakHeight: 102 },
  { x: 2742, intervalMs: 4100, initialDelayMs: 2500, warnMs: 850, peakHeight: 98 },
  { x: 3538, intervalMs: 3700, initialDelayMs: 1300, warnMs: 850, peakHeight: 104 },
  { x: 4202, intervalMs: 3700, initialDelayMs: 1200, warnMs: 850, peakHeight: 104 },
  { x: 4491, intervalMs: 4800, initialDelayMs: 2800, warnMs: 950, peakHeight: 92 },
] as const;

export const FOUNDRY_SOLID_BRIDGES = [
  { x: 350, y: 196, width: 120, solid: true },
  { x: 786, y: 210, width: 112, solid: true },
  { x: 938, y: 210, width: 120, solid: true },
  { x: 1088, y: 216, width: 64, solid: true },
  { x: 1580, y: 204, width: 96, solid: true },
  { x: 1712, y: 178, width: 96, solid: true },
  { x: 2472, y: 204, width: 112, solid: true },
  { x: 2616, y: 184, width: 112, solid: true },
  { x: 2756, y: 204, width: 84, solid: true },
  { x: 3432, y: 204, width: 96, solid: true },
  { x: 3550, y: 186, width: 88, solid: true },
  { x: 4092, y: 206, width: 96, solid: true },
  { x: 4216, y: 196, width: 96, solid: true },
  { x: 4328, y: 204, width: 148, solid: true },
  { x: 4506, y: 204, width: 84, solid: true },
] as const;

export const FOUNDRY_ZONE_LOCKS = [740, 1890, 2900, 3600] as const;

/** Optional side objective: 5 Thermal Condensers across combat zones -> 1UP! */
export const FOUNDRY_CONDENSERS: ReadonlyArray<readonly [number, number]> = [
  [1072, 108],
  [1994, 106],
  [2672, 114],
  [3028, 106],
  [3774, 106],
] as const;

/** Shootable overhead molten slag crucibles sweeping over enemy killzones. */
export const FOUNDRY_CRUCIBLES = [
  { x: 2266, travel: 54 },
  { x: 3306, travel: 34 },
  { x: 3960, travel: 56 },
] as const;

/** Shootable cryogenic coolant valves placed on solid ground before geyser crossings. */
export const FOUNDRY_CRYO_VALVES = [
  { x: 274, radius: 260 },
  { x: 1506, radius: 360 },
  { x: 2408, radius: 370 },
  { x: 3366, radius: 240 },
  { x: 4032, radius: 220 },
] as const;

/** Background furnace exhaust stacks behind the combat plane. */
export const FOUNDRY_CHIMNEYS = [124, 620, 1296, 2060, 2940, 3740, 4440] as const;

/** Decorative far-plane slag pours over lava pits. */
export const FOUNDRY_BG_POURS = [415, 1020, 1650, 2650, 3490, 4260] as const;
