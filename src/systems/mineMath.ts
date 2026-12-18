/** A cut cable freezes horizontal travel. Gravity then drops the load. */
export function cargoX(center: number, travel: number, now: number): number {
  return center + Math.round(travel * Math.sin(now / 945));
}

export function cargoY(elapsed: number): number {
  return Math.min(204, 101 + 0.00049 * elapsed * elapsed);
}

export function ramOffset(elapsed: number): number {
  const t = Math.min(1, Math.max(0, (elapsed - 920) / 740));
  const retreat = Math.min(1, Math.max(0, (elapsed - 1930) / 1100));
  return Math.round(135 * (Math.cos(retreat * Math.PI) - Math.cos(t * Math.PI)) / 2);
}

/** Project the incoming round through the front armor to the exposed side port. */
export function hitsReactor(
  x: number, y: number, hit: {hitX: number; hitY: number; vx?: number; vy?: number}
): boolean {
  const dx = x-hit.hitX;
  const dy = y-hit.hitY;
  const vx = hit.vx ?? 0;
  const vy = hit.vy ?? 0;
  const v2 = vx*vx + vy*vy;
  const t = v2 ? Math.max(0,(dx*vx+dy*vy)/v2) : 0;
  return Math.hypot(dx-vx*t,dy-vy*t) <= 14;
}

/** First descending hit on a one-way platform, accounting for the shell's radius. */
export function mortarImpact(
  x: number, y: number, vx: number, vy: number, gravity: number,
  decks: ReadonlyArray<{ x: number; y: number; width: number }>, floor: number
): { x: number; y: number } {
  const crossing = (deckY: number) =>
    (-vy + Math.sqrt(vy * vy + 2 * gravity * (deckY - 4 - y))) / gravity;
  let impact = { x: x + vx * crossing(floor), y: floor };
  for (const deck of decks) {
    const hitX = x + vx * crossing(deck.y);
    if (deck.y < impact.y && hitX >= deck.x - 4 && hitX <= deck.x + deck.width + 4) {
      impact = { x: hitX, y: deck.y };
    }
  }
  return impact;
}

/** Start behind the rising shutter, cross the sill, then brake on the arena floor. */
export function bunkerEntry(elapsed: number) {
  const t = Math.max(0, Math.min(1, (elapsed - 620) / 1880));
  const progress = t * t * (3 - 2 * t);
  return {
    scale: 0.52 + 0.48 * progress,
    lift: Math.round(28 * (1 - progress)),
    travel: progress * progress,
    brightness: Math.round(82 + 173 * progress),
    outside: progress >= 0.35,
    done: t === 1,
  };
}

// Native coordinates measured from the bottom-center of the painted MK-IV.
export const TERRA_PORTS = {
  pivot: { x: -29, y: -60 },
  reactor: { x: 2, y: -37 },
  beam: { x: -56, y: -28 },
  mortars: [{ x: -4, y: -88 }, { x: 12, y: -88 }],
} as const;

// Artwork rotates about (39,56) on a 136 x 116 chassis. Rows 1–4
// telescope one tube at a time. Rows 5–9 repeat with torn armor.
export function terraMount(angle: number, gun: number, elapsed: number, damaged: boolean) {
  const step = Math.round(Math.max(-0.34, Math.min(0.34, angle)) / 0.068);
  const pitch = step * 0.068;
  const recoil = elapsed < 60 ? 2 : elapsed < 150 ? 1 : 0;
  const row = (damaged ? 5 : 0) + (recoil ? gun * 2 + recoil : 0);
  const muzzle = (index: number) => {
    const dx = -23 + (index === gun ? recoil * 3 : 0);
    const dy = index * 7 - 4;
    return {
      x: TERRA_PORTS.pivot.x + Math.round(dx * Math.cos(pitch) - dy * Math.sin(pitch)),
      y: TERRA_PORTS.pivot.y + Math.round(dx * Math.sin(pitch) + dy * Math.cos(pitch)),
    };
  };
  return { frame: row * 11 + 5 + step, mouths: [muzzle(0), muzzle(1)] };
}
