export type Phase = 1 | 2 | 3;
export const ARRIVAL_MS = 1500;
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
export const FALL_MS = 440;
export const STAGGER_MS = 260;
const patterns = {
  1: ['mortar', 'burst', 'mortar', 'ram'],
  2: ['summon', 'fan', 'ram', 'siege', 'mortar'],
  3: ['siege', 'fan', 'mortar', 'ram', 'siege'],
} as const;

// Start on the player, then alternate which flank the gun brackets.
// Leave at least one full escape lane between adjacent blast zones.
export function salvo(target: number, left: number, count: number, index: number) {
  const first = Math.min(464, Math.max(16, target - left));
  // Keep secondary shells in front of the advancing tracks, even at the walls.
  const near = 13;
  const far = 265;
  const spacing = [116, 131, 109, 126, 138][index % 5];
  const flank = first + spacing > far || (index % 2 && first - spacing >= near)
    ? Math.max(near, Math.min(far, first - spacing)) : first + spacing;
  const extra = first < near + 84 ? [(first + far) / 2, far]
    : first > far - 84 ? [Math.min(150, (near + first) / 2), near] : [near, far];
  if (index % 2) extra.reverse();
  const lanes = count === 3 ? [first, ...extra] : [first, flank].slice(0, count);
  return Object.freeze(lanes.map((x) => left + x));
}

export function phaseFor(hp: number, max: number): Phase {
  return hp * 100 < max * 33 ? 3 : hp * 100 <= max * 66 ? 2 : 1;
}

export function planAttack(
  phase: Phase,
  index: number,
  target: number,
  left: number,
) {
  const list = patterns[phase];
  const kind = list[index % list.length];
  const count = kind === 'ram' || kind === 'fan' ? 0
    : kind === 'burst' ? 1 : phase === 3 ? 3 : 2;
  const targets = salvo(target, left, count, index);
  const burst = kind === 'burst' || kind === 'siege';
  return Object.freeze({
    phase,
    kind,
    targets,
    burst,
    mortar: count > 0,
    advance: count ? [42, 16, 50, 30][index % 4] : 0,
    warning: burst ? 1430 : 1250,
    active: kind === 'ram' ? 1150 : Math.max(560, FALL_MS + (count - 1) * STAGGER_MS + 40),
    recovery: phase === 1 ? 1170 : phase === 2 ? 920 : 780,
  });
}

export type Attack = ReturnType<typeof planAttack>;

export function hullPosition(attack: Attack, elapsed: number) {
  if (attack.kind === 'ram') return ramOffset(elapsed);
  const t = Math.max(0, Math.min(1, (elapsed + attack.warning) / 870,
    1 - (elapsed - attack.active) / attack.recovery));
  return HOME - attack.advance * t * t * (3 - 2 * t);
}

export function ramOffset(ms: number) {
  const t = Math.max(0, Math.min(1, ms / 420, (1150 - ms) / 530));
  return HOME - (HOME - STOP) * t * t * (3 - 2 * t);
}

export function shieldBlocks(phase: Phase, open: boolean, dx: number, dy: number, vx = 0, vy = 0) {
  return phase === 1 && !open && dx <= 0 && dy >= -70 && vx >= 0 && vy <= 0;
}

/** The pre-rendered gun pivots around (60, 50) with a 48 px bore offset. */
export function cannonMount(x: number, y: number, elevation: number, recoil: number) {
  const frame = Math.round(Math.max(0, Math.min(12, elevation / 0.06)));
  const angle = frame * 0.06;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pivot = { x: x - 43 + recoil * cos, y: y - 55 + recoil * sin };
  const tip = { x: pivot.x - 48 * cos, y: pivot.y - 48 * sin };
  return { frame, pivot, tip, angle };
}

export function cannonPose(attack: Attack, elapsed: number) {
  const lift = Math.max(0, Math.min(1, 1 + elapsed / attack.warning,
    1 - (elapsed - attack.active + 180) / 550));
  if (!attack.mortar) {
    // Lift clear of the scaffolding even at full extension of the ram.
    return { angle: attack.kind === 'ram' ? 0.12 + lift * 0.48 : 0.12, kick: 0 };
  }
  const last = Math.min(attack.targets.length - 1, Math.floor(elapsed / STAGGER_MS));
  const age = elapsed - last * STAGGER_MS;
  // Slide in fast, then ease the sleeve out before the next round.
  const kick = elapsed < 0 ? 0 : Math.min(age / 42, Math.max(0, (230 - age) / 188) ** 2);
  return { angle: 0.12 + lift * 0.6, kick: kick * 9 };
}

export function trackFrame(x: number) {
  return ((Math.round(x) % 6) + 6) % 6;
}
