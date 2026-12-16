export type ConvoyDeckId = 'home' | 'rescue' | 'guard';

export interface ConvoyDeck {
  id: ConvoyDeckId;
  x: number;
  width: number;
  y: number;
  aligned: boolean;
}

export const CONVOY_RAIL_Y = 233;
export const CONVOY_APPROACH_MS = 30000;

function dockOffset(clock: number, startsAt: number, endsAt: number): number {
  const distance = clock < startsAt ? startsAt - clock : Math.max(0, clock - endsAt);
  return Math.round(Math.min(1, distance / 1700) * 72);
}

export function getConvoyDecks(now: number, boss: boolean): ConvoyDeck[] {
  const t = Math.max(0, now);
  const bossCycle = Math.max(0, t - CONVOY_APPROACH_MS) % 11200;
  const rescueOffset = boss
    ? Math.min(dockOffset(bossCycle, 0, 7000), Math.round(72 * (11200 - bossCycle) / 1700))
    : dockOffset(t, 4700, 13700);
  const guardOffset = boss ? 285 : dockOffset(t, 6800, 17700);
  return [
    { id: 'home', x: 34, width: 145, y: CONVOY_RAIL_Y - 19, aligned: true },
    { id: 'rescue', x: (boss ? 189 : 195) + rescueOffset, width: 95, y: CONVOY_RAIL_Y - 11, aligned: rescueOffset <= 10 },
    { id: 'guard', x: 307 + guardOffset, width: 95, y: CONVOY_RAIL_Y - 10, aligned: !boss && guardOffset <= 10 },
  ];
}

export function getBoardingTarget(
  decks: readonly ConvoyDeck[],
  current: ConvoyDeckId,
  x: number,
  direction: number,
  deliberateUp: boolean
): ConvoyDeckId | null {
  const here = decks.findIndex((deck) => deck.id === current);
  const deck = decks[here];
  if (!deck || !deck.aligned) return null;
  const next = decks[here + 1];
  const previous = decks[here - 1];
  const closeRight = x >= deck.x + deck.width - 34;
  const closeLeft = x <= deck.x + 34;
  if (next?.aligned && (direction === 1 && closeRight || deliberateUp && direction === 0 && x >= deck.x + deck.width - 54)) return next.id;
  if (previous?.aligned && (direction === -1 && closeLeft || deliberateUp && direction === 0 && closeLeft)) return previous.id;
  return null;
}

export function getLandingDeck(
  decks: readonly ConvoyDeck[],
  origin: ConvoyDeckId,
  boarding: ConvoyDeckId | null,
  x: number,
  beforeY: number,
  afterY: number
): ConvoyDeck | undefined {
  if (afterY < beforeY) return undefined;
  return decks.find((deck) => (deck.id === origin || deck.id === boarding && deck.aligned)
    && x >= deck.x + 3 && x <= deck.x + deck.width - 3
    && beforeY <= deck.y && afterY >= deck.y);
}
