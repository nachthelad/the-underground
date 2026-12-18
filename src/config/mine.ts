/** World positions, in the 480 x 270 game coordinate system. */
export const MINE_SECTORS = [
  { start: 0, sign: 220, name: 'BOCA DE MINA', tint: 0x99d8ff, lamp: 0xffbc58 },
  { start: 525, sign: 895, name: '01 - DEPOSITO', tint: 0xffda97, lamp: 0xffc15c },
  { start: 1170, sign: 1540, name: '02 - BOMBEO', tint: 0x80ffce, lamp: 0x80ffe3 },
  { start: 1810, sign: 2180, name: '03 - HANGAR', tint: 0xffad7e, lamp: 0xff9445 },
  { start: 2530, sign: 2964, name: '04 - BARRICADA', tint: 0xffcf62, lamp: 0xffb127 },
  { start: 3310, sign: 3708, name: '05 - GUARNICION', tint: 0xff9285, lamp: 0xff5632 },
  { start: 4120, sign: 4540, name: 'BUNKER MK-IV', tint: 0xbe889c, lamp: 0xff3016 },
] as const;

// Keep one marked cache in each locked arena and above normal ground fire.
export const MINE_CACHES = [
  [1040, 127], [1753, 122], [2030, 113], [2828, 115], [3610, 110],
] as const;

export const VALVES = [1582, 2500] as const;
export const CRANES = [
  { x: 3170, travel: 0, barricade: true },
  { x: 3904, travel: 91, barricade: false },
] as const;
