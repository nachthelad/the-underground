import { mortarImpact } from '../systems/mineMath.ts';

export type Phase = 1 | 2 | 3;
export const HOME = 386;
export const STOP = 286;
export const HALF_WIDTH = 82;
export const GUN_HEIGHT = 32;
export const HULL_HALF_WIDTH = 70;
export const BURST_INTERVAL = 100;
export const BURST_ROUNDS = 6;
export function roundsDue(elapsed: number) {
  return Math.min(BURST_ROUNDS, Math.max(0, Math.floor(elapsed / BURST_INTERVAL) + 1));
}
export const BLAST = 28;
export const FAN = [0.02, 0.24, 0.46, 0.68, 0.9] as const;
const patterns = {
  1: ['mortar', 'burst'],
  2: ['summon', 'fan', 'ram'],
  3: ['siege', 'fan', 'ram', 'siege'],
} as const;

export function phaseFor(hp: number, max: number): Phase {
  return hp * 100 < max * 33 ? 3 : hp * 100 <= max * 66 ? 2 : 1;
}

export function planAttack(
  phase: Phase,
  index: number,
  target: number,
  left: number,
  decks: readonly { x: number; y: number; width: number }[],
  floor: number,
) {
  const list = patterns[phase];
  const kind = list[index % list.length];
  const x = Math.min(left + 464, Math.max(left + 16, target));
  const impact = mortarImpact(x, 0, 0, 0, 820, decks, floor);
  return Object.freeze({
    phase,
    kind,
    impact: Object.freeze(impact),
    burst: kind === 'burst' || kind === 'siege',
    mortar: kind === 'mortar' || kind === 'siege',
    warning: phase === 3 ? 1450 : 1250,
    active: kind === 'ram' ? 1150 : 620,
    recovery: phase === 3 ? 2200 : 1550,
  });
}

export type Attack = ReturnType<typeof planAttack>;

export function ramOffset(ms: number) {
  const t = Math.max(0, Math.min(1, ms / 420, (1150 - ms) / 530));
  return HOME - (HOME - STOP) * t * t * (3 - 2 * t);
}

export function shieldBlocks(phase: Phase, open: boolean, dx: number, dy: number, vx = 0, vy = 0) {
  return phase === 1 && !open && dx <= 0 && dy >= -70 && vx >= 0 && vy <= 0;
}
