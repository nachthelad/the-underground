export const SIGHT_MS = { SNIPER: 1150, WALL_TURRET: 970 } as const;
export const GATE = { warning: 1160, active: 810, period: 4100, radius: 5 } as const;

export function gateAt(now: number, index: number) {
  const t = Math.round(now) % GATE.period;
  const phase = (t + index * 730) % GATE.period;
  return phase < GATE.warning ? 'warn' : phase < GATE.warning + GATE.active ? 'active' : 'off';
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
  constructor(clock: { readonly now: number }) { this.clock = clock; }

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
