export const JOYSTICK_DEADZONE_RATIO = 0.16;
export const JOYSTICK_MIN_RADIUS = 44;
export const JOYSTICK_MAX_RADIUS = 52;
export const JOYSTICK_DEFAULT_RADIUS = 48;

export interface JoystickDirections {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

export interface JoystickSample {
  offsetX: number;
  offsetY: number;
  magnitude: number;
  directions: JoystickDirections;
}

export interface ViewportInsets {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

const NEUTRAL_DIRECTIONS: JoystickDirections = {
  left: false,
  right: false,
  up: false,
  down: false,
};

export function computeJoystickRadius(viewportHeight: number): number {
  if (!Number.isFinite(viewportHeight) || viewportHeight <= 0) {
    return JOYSTICK_DEFAULT_RADIUS;
  }
  const scaled = viewportHeight * 0.125;
  return Math.min(JOYSTICK_MAX_RADIUS, Math.max(JOYSTICK_MIN_RADIUS, scaled));
}

export function clampJoystickOrigin(
  clientX: number,
  clientY: number,
  viewportWidth: number,
  viewportHeight: number,
  radius: number,
  insets: ViewportInsets = {}
): { x: number; y: number } {
  const safeRadius =
    Number.isFinite(radius) && radius > 0 ? radius : JOYSTICK_DEFAULT_RADIUS;
  const topInset = Number.isFinite(insets.top) ? Math.max(0, insets.top!) : 0;
  const rightInset = Number.isFinite(insets.right) ? Math.max(0, insets.right!) : 0;
  const bottomInset = Number.isFinite(insets.bottom) ? Math.max(0, insets.bottom!) : 0;
  const leftInset = Number.isFinite(insets.left) ? Math.max(0, insets.left!) : 0;

  const vw = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 0;
  const vh = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 0;

  const minX = leftInset + safeRadius;
  const maxX = Math.max(minX, vw - rightInset - safeRadius);
  const minY = topInset + safeRadius;
  const maxY = Math.max(minY, vh - bottomInset - safeRadius);

  const rawX = Number.isFinite(clientX) ? clientX : minX;
  const rawY = Number.isFinite(clientY) ? clientY : minY;

  return {
    x: Math.min(maxX, Math.max(minX, rawX)),
    y: Math.min(maxY, Math.max(minY, rawY)),
  };
}

export function computeJoystickState(
  originX: number,
  originY: number,
  pointerX: number,
  pointerY: number,
  maxRadius: number = JOYSTICK_DEFAULT_RADIUS
): JoystickSample {
  if (
    !Number.isFinite(originX) ||
    !Number.isFinite(originY) ||
    !Number.isFinite(pointerX) ||
    !Number.isFinite(pointerY) ||
    !Number.isFinite(maxRadius) ||
    maxRadius <= 0
  ) {
    return {
      offsetX: 0,
      offsetY: 0,
      magnitude: 0,
      directions: { ...NEUTRAL_DIRECTIONS },
    };
  }

  const dx = pointerX - originX;
  const dy = pointerY - originY;
  const dist = Math.hypot(dx, dy);

  if (!Number.isFinite(dist) || dist === 0) {
    return {
      offsetX: 0,
      offsetY: 0,
      magnitude: 0,
      directions: { ...NEUTRAL_DIRECTIONS },
    };
  }

  const clampedDist = Math.min(dist, maxRadius);
  const scale = clampedDist / dist;
  const offsetX = dx * scale;
  const offsetY = dy * scale;
  const magnitude = clampedDist / maxRadius;
  const deadzone = maxRadius * JOYSTICK_DEADZONE_RATIO;

  if (dist <= deadzone) {
    return {
      offsetX,
      offsetY,
      magnitude,
      directions: { ...NEUTRAL_DIRECTIONS },
    };
  }

  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const right = deg >= -67.5 && deg <= 67.5;
  const left = deg <= -112.5 || deg >= 112.5;
  const up = deg <= -22.5 && deg >= -157.5;
  const down = deg >= 22.5 && deg <= 157.5;

  return {
    offsetX,
    offsetY,
    magnitude,
    directions: { left, right, up, down },
  };
}
