/** Choose an entire attack before moving. Crossing half HP never changes a telegraph. */
export function planLeviathanAttack(index: number, enraged: boolean, playerFeetY: number) {
  const tier = playerFeetY < 157 ? 110 : playerFeetY < 205 ? 146 : 199;
  const turn = index % 4;
  const curtain = turn === 2;
  const beam = turn === 1 || (curtain && enraged);
  return {
    // Floor, aimed, floor, high. The first two platforms line up with the
    // high and middle lanes. A floor shot can be ducked or swum over.
    mouthY: turn === 1 ? tier : turn === 3 ? 110 : 199,
    swimMs: enraged ? 880 : 1220,
    chargeMs: curtain ? 1240 : enraged ? 820 : 990,
    beam,
    curtain,
    orbCount: beam || curtain ? 0 : enraged ? 5 : 3,
  };
}

/** Include the locked player position even at the edges. No random clumps. */
export function getLureColumns(playerX: number, left: number, width: number): number[] {
  const spacing = 116;
  const offset = Math.max(12, Math.min(width - 12, Math.round(playerX - left)));
  const columns: number[] = [];
  for (let x = offset % spacing; x < width - 6; x += spacing) {
    if (x >= 6) columns.push(left + x);
  }
  return columns;
}

export interface BeamLane {
  x: number;
  y: number;
  vertical: boolean;
  length: number;
}

export const BEAM_RADIUS = 9;

/** Horizontal shots originate at the jaw and travel left, columns travel down. */
export function touchesBeam(
  { x, y, vertical, length }: BeamLane,
  body: { left: number; right: number; top: number; bottom: number }
): boolean {
  if (vertical) {
    return body.right > x - BEAM_RADIUS && body.left < x + BEAM_RADIUS &&
      body.bottom > y && body.top < y + length;
  }
  return body.bottom > y - BEAM_RADIUS && body.top < y + BEAM_RADIUS &&
    body.right > x - length && body.left < x;
}
