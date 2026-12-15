export const SWIPE_UP_MIN_DISTANCE_PX = 32;
export const SWIPE_UP_MAX_DURATION_MS = 250;

export interface GestureThresholds {
  minDistancePx?: number;
  maxDurationMs?: number;
}

export interface GestureState {
  readonly startX: number;
  readonly startY: number;
  readonly startTimeMs: number;
  readonly lastX: number;
  readonly lastY: number;
  readonly lastTimeMs: number;
  readonly jumpTriggered: boolean;
}

export interface GestureUpdateResult {
  readonly state: GestureState;
  readonly triggeredJump: boolean;
}

export function createGestureState(
  x: number,
  y: number,
  t: number
): GestureState {
  const safeX = Number.isFinite(x) ? x : 0;
  const safeY = Number.isFinite(y) ? y : 0;
  const safeT = Number.isFinite(t) ? t : 0;

  return {
    startX: safeX,
    startY: safeY,
    startTimeMs: safeT,
    lastX: safeX,
    lastY: safeY,
    lastTimeMs: safeT,
    jumpTriggered: false,
  };
}

export function updateGesture(
  state: GestureState,
  x: number,
  y: number,
  t: number,
  thresholds: GestureThresholds = {}
): GestureUpdateResult {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(t) ||
    !Number.isFinite(state.startX) ||
    !Number.isFinite(state.startY) ||
    !Number.isFinite(state.startTimeMs)
  ) {
    return { state, triggeredJump: false };
  }

  const minDistancePx =
    thresholds.minDistancePx !== undefined &&
    Number.isFinite(thresholds.minDistancePx) &&
    thresholds.minDistancePx > 0
      ? thresholds.minDistancePx
      : SWIPE_UP_MIN_DISTANCE_PX;

  const maxDurationMs =
    thresholds.maxDurationMs !== undefined &&
    Number.isFinite(thresholds.maxDurationMs) &&
    thresholds.maxDurationMs >= 0
      ? thresholds.maxDurationMs
      : SWIPE_UP_MAX_DURATION_MS;

  if (state.jumpTriggered) {
    return {
      state: {
        ...state,
        lastX: x,
        lastY: y,
        lastTimeMs: t,
      },
      triggeredJump: false,
    };
  }

  const dx = x - state.startX;
  const dy = y - state.startY;
  const dt = t - state.startTimeMs;
  const upwardDistance = -dy;

  const triggeredJump =
    dt >= 0 &&
    dt <= maxDurationMs &&
    upwardDistance >= minDistancePx &&
    upwardDistance > Math.abs(dx);

  return {
    state: {
      ...state,
      lastX: x,
      lastY: y,
      lastTimeMs: t,
      jumpTriggered: triggeredJump,
    },
    triggeredJump,
  };
}
