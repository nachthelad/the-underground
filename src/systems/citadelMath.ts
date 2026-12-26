export const SIGHT_MS = { SNIPER: 1150, WALL_TURRET: 970 } as const;
export const BARRAGE = { warning: 1300, flight: 420, period: 3100, radius: 30 } as const;

// Sweep the entire distance between updates, including the final frame at the deck.
export function crossesBody(
  x: number, fromY: number, toY: number,
  body: { left: number; right: number; top: number; bottom: number },
) {
  return x >= body.left - 4 && x <= body.right + 4 &&
    fromY - 9 <= body.bottom && toY + 9 >= body.top;
}

export function trackAngle(current: number, target: number, deltaMs: number) {
  const change = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  const step = 0.004 * deltaMs;
  return current + Math.max(-step, Math.min(step, change));
}

export function muzzle(x: number, y: number, angle: number, length: number) {
  return { x: x + Math.cos(angle) * length, y: y + Math.sin(angle) * length };
}

// The scope pivots at the shoulder, 34 native pixels behind the muzzle.
export function sniperAim(x: number, y: number, targetX: number, targetY: number) {
  const facing = targetX < x ? -1 : 1;
  const shoulder = { x: x - facing * 3, y: y - 38 };
  const angle = Math.atan2(targetY - shoulder.y, targetX - shoulder.x);
  return { shoulder, angle, tip: muzzle(shoulder.x, shoulder.y, angle, 34) };
}

export function shellAt(now: number, index: number) {
  const t = Math.round(now) + index * 730;
  const age = t % BARRAGE.period;
  const cycle = Math.floor(t / BARRAGE.period);
  const fall = (age - BARRAGE.warning) / BARRAGE.flight;
  const phase = fall < 0 ? 'warn' : fall < 1 ? 'fall' : 'spent';
  return { cycle, phase, age, progress: Math.min(1, Math.max(0, fall)) ** 2 };
}

export function gustAt(now: number, x: number) {
  if (x < 2260 || x > 3130) return 'off';
  const t = Math.round(now) % 5300;
  return t < 1300 ? 'warn' : t < 2260 ? 'active' : 'off';
}

/** Stage-specific events share combat time, including hitstop. */
export class CitadelTimeline {
  private readonly events = new Set<{ at: number; run: () => void; repeat: number }>();
  private readonly clock: { readonly now: number };
  constructor(clock: { readonly now: number }) {
    this.clock = clock;
  }

  public schedule = (delay: number, run: () => void, repeat = 0) => {
    const event = { at: this.clock.now + delay, run, repeat };
    this.events.add(event);
    return {
      remove: () => {
        this.events.delete(event);
      },
    };
  };

  public update() {
    for (const event of this.events) {
      if (this.clock.now < event.at) continue;
      if (event.repeat) event.at += event.repeat;
      else this.events.delete(event);
      event.run();
    }
  }
}
