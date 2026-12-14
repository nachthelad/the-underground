export type TerraBossState =
  | 'entering'
  | 'idle'
  | 'cannon_charge'
  | 'cannon'
  | 'mortar_charge'
  | 'mortar'
  | 'beam_charge'
  | 'beam_fire';

export type TerraTelegraphState =
  | 'cannon_charge'
  | 'mortar_charge'
  | 'beam_charge';

export interface TerraAttackSelection {
  readonly aiState: TerraTelegraphState;
  readonly nextActionAt: number;
  readonly shotsRemaining: number;
  readonly nextAttackCycleIndex: number;
}

export interface TerraTelegraphStepResult {
  readonly transitioned: boolean;
  readonly aiState: TerraBossState;
  readonly nextActionAt: number;
}

export function isActionDue(now: number, nextActionAt: number): boolean {
  return now >= nextActionAt;
}

export function getTerraIdleNextActionAt(
  now: number,
  enraged: boolean
): number {
  return now + (enraged ? 780 : 1220);
}

export function selectNextTerraAttack(
  now: number,
  attackCycleIndex: number,
  enraged: boolean,
  beamChargeMs: number
): TerraAttackSelection {
  const cycle: ReadonlyArray<TerraTelegraphState> = [
    'cannon_charge',
    'mortar_charge',
    'beam_charge',
  ];
  const next = cycle[attackCycleIndex % cycle.length];
  const nextAttackCycleIndex = attackCycleIndex + 1;

  if (next === 'cannon_charge') {
    return {
      aiState: 'cannon_charge',
      shotsRemaining: enraged ? 4 : 3,
      nextActionAt: now + (enraged ? 240 : 320),
      nextAttackCycleIndex,
    };
  }

  if (next === 'mortar_charge') {
    return {
      aiState: 'mortar_charge',
      shotsRemaining: enraged ? 3 : 2,
      nextActionAt: now + (enraged ? 260 : 340),
      nextAttackCycleIndex,
    };
  }

  return {
    aiState: 'beam_charge',
    shotsRemaining: 0,
    nextActionAt: now + (enraged ? beamChargeMs - 180 : beamChargeMs),
    nextAttackCycleIndex,
  };
}

export function stepTerraTelegraph(
  state: TerraTelegraphState,
  now: number,
  nextActionAt: number,
  beamActiveMs: number
): TerraTelegraphStepResult {
  if (!isActionDue(now, nextActionAt)) {
    return {
      transitioned: false,
      aiState: state,
      nextActionAt,
    };
  }

  if (state === 'cannon_charge') {
    return {
      transitioned: true,
      aiState: 'cannon',
      nextActionAt: now,
    };
  }

  if (state === 'mortar_charge') {
    return {
      transitioned: true,
      aiState: 'mortar',
      nextActionAt: now,
    };
  }

  return {
    transitioned: true,
    aiState: 'beam_fire',
    nextActionAt: now + beamActiveMs,
  };
}
