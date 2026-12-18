export type ConvoyDeckId = 'home' | 'rescue' | 'guard';
export type JetFlightPattern = 'swoop' | 'low-pass' | 'high-arc';
export const JET_FLIGHT_PATTERNS: readonly JetFlightPattern[] = [
  'swoop',
  'low-pass',
  'high-arc',
] as const;

export interface ConvoyDeck {
  id: ConvoyDeckId;
  x: number;
  width: number;
  y: number;
  railY: number;
  aligned: boolean;
}

export const CONVOY_RAIL_Y = 239;
export const ENEMY_RAIL_Y = 198;
export const REINFORCEMENT_RAIL_Y = 164;
export const PURSUIT_MS = 38_000;
export const BOARDING_MS = 15_000;
export const CROSSING_MS = 560;
export const GUARD_BOARD_MS = 2_300;
export const GUARD_RETREAT_MS = 5_800;
export const GUARD_EXIT_MS = 8_000;
export const JET_DROP_MS = 1_850;
export const JET_EXIT_MS = 4_000;

function ramp(elapsed: number, start: number, end: number): number {
  return Math.min(1, Math.max(0, (elapsed - start) / (end - start)));
}

export function getConvoyGuardApproach(elapsed: number, side: 'left' | 'right', cartY: number) {
  const left = side === 'left';
  const homeX = left ? 52 : 161;
  const deckX = left ? 31 : 211;
  const outsideX = left ? -54 : 534;
  const approach = ramp(elapsed, 0, 1_650);
  const depart = ramp(elapsed, 6_420, GUARD_EXIT_MS);
  const cross = ramp(elapsed, 1_650, GUARD_BOARD_MS) - ramp(elapsed, GUARD_RETREAT_MS, 6_420);
  const carrierX = Math.round(outsideX + (deckX - outsideX) * approach * (1 - depart));
  const carrierY = REINFORCEMENT_RAIL_Y - 11;
  return {
    carrierX,
    carrierY,
    x: carrierX + (homeX - deckX) * cross,
    y: carrierY + (cartY - carrierY) * cross - Math.sin(Math.PI * cross) * 42,
    canAttack: elapsed >= GUARD_BOARD_MS && elapsed < GUARD_RETREAT_MS,
  };
}

export function getConvoyJetApproach(
  elapsed: number,
  dropX: number,
  pattern: JetFlightPattern = 'swoop'
) {
  const approach = ramp(elapsed, 0, JET_DROP_MS);
  const depart = ramp(elapsed, JET_DROP_MS, JET_EXIT_MS);
  const t = Math.min(1, Math.max(0, elapsed / JET_EXIT_MS));
  const sine = Math.sin(Math.PI * t);

  let y: number;
  if (pattern === 'low-pass') {
    // Aggressive low strafe: dips down to y~140 so horizontal jump-shots can intercept before or after drop
    y = 68 + 72 * Math.pow(sine, 0.75);
  } else if (pattern === 'high-arc') {
    // High-altitude bomber: rewards reading the sky and aiming straight UP (tight full-jump graze at apex)
    y = 44 + 68 * sine;
  } else {
    // 'swoop': mid-dive over target (y~133) + brief late recovery dip on exit (y~130) for jump-shot salvage
    const midDip = 18 * Math.exp(-Math.pow((t - 0.44) / 0.16, 2));
    const exitDip = 36 * Math.exp(-Math.pow((t - 0.78) / 0.14, 2));
    y = 54 + 62 * sine + midDip + exitDip;
  }

  return {
    x: 516 + (dropX - 516) * approach + (-40 - dropX) * depart,
    y,
  };
}

export function getConvoyDecks(boardingElapsed: number | null, bossElapsed: number | null): ConvoyDeck[] {
  const approach = boardingElapsed === null ? 340 : Math.max(0, 1 - boardingElapsed / 3_000) * 340;
  const cycle = (bossElapsed ?? 0) % 12_000;
  const separation = 55 * Math.min(1, Math.max(0, cycle - 7_500) / 1_200, (12_000 - cycle) / 1_200);
  const offset = Math.round(bossElapsed === null ? approach : -separation);
  const departure = bossElapsed === null ? offset : Math.round(Math.min(1, bossElapsed / 1_300) * 248);
  const aligned = Math.abs(offset) <= 8;
  return [
    { id: 'home', x: 34, width: 145, y: CONVOY_RAIL_Y - 17, railY: CONVOY_RAIL_Y, aligned: true },
    { id: 'rescue', x: 140 + offset, width: 95, y: ENEMY_RAIL_Y - 11, railY: ENEMY_RAIL_Y, aligned },
    { id: 'guard', x: 252 + departure, width: 95, y: ENEMY_RAIL_Y - 10, railY: ENEMY_RAIL_Y, aligned: bossElapsed === null && aligned },
  ];
}

export function getBoardingTarget(
  decks: readonly ConvoyDeck[],
  current: ConvoyDeckId,
  x: number,
  up: boolean,
  down: boolean
): ConvoyDeckId | null {
  const [, rear, front] = decks;
  if (up === down) return null;
  if (current === 'home') return up && rear.aligned && x >= rear.x - 16 ? 'rescue' : null;
  if (current === 'guard') return down && front.aligned && x <= front.x + 30 ? 'rescue' : null;
  if (down && rear.aligned && x <= 190) return 'home';
  return up && front.aligned && x >= rear.x + rear.width - 30 ? 'guard' : null;
}

export function getCrossingLandingX(deck: ConvoyDeck, origin: ConvoyDeckId): number {
  return deck.x + (origin === 'guard' ? deck.width - 17 : deck.id === 'home' ? deck.width - 22 : 20);
}

export function getLandingDeck(
  decks: readonly ConvoyDeck[],
  origin: ConvoyDeckId,
  x: number,
  beforeY: number,
  afterY: number
): ConvoyDeck | undefined {
  if (afterY < beforeY) return undefined;
  return decks.find((deck) => deck.id === origin
    && x >= deck.x + 3 && x <= deck.x + deck.width - 3
    && beforeY <= deck.y && afterY >= deck.y);
}
