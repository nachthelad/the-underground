import {
  DEFAULT_CONTROL_SCHEME,
  getControlSchemeConfig,
  type ControlSchemeId,
} from './controlSchemes.ts';
import {
  createGestureState,
  updateGesture,
  type GestureState,
} from './gestureMath.ts';

export type TouchRegion =
  | 'stick'
  | 'jumpButton'
  | 'fireButton'
  | 'bombButton'
  | 'rightZone';

export type TouchPointerPhase = 'down' | 'move' | 'up' | 'cancel';

export interface TouchPointerInput {
  readonly pointerId: number;
  readonly region: TouchRegion;
  readonly phase: TouchPointerPhase;
  readonly x?: number;
  readonly y?: number;
  readonly timeMs?: number;
}

export interface TouchActionSnapshot {
  readonly schemeId: ControlSchemeId;
  readonly stickPointerId: number | null;
  readonly jump: boolean;
  readonly shoot: boolean;
  readonly bomb: boolean;
  readonly jumpButtonPressed: boolean;
  readonly fireButtonPressed: boolean;
  readonly bombButtonPressed: boolean;
  readonly jumpTriggered: boolean;
  readonly shootTriggered: boolean;
  readonly bombTriggered: boolean;
  readonly fx: 'ripple' | 'jump' | null;
}

export class TouchInputModel {
  private schemeId: ControlSchemeId;
  private stickPointerId: number | null = null;
  private readonly jumpButtonPointers = new Set<number>();
  private readonly fireButtonPointers = new Set<number>();
  private readonly bombButtonPointers = new Set<number>();
  private readonly rightZonePointers = new Map<number, GestureState>();
  private readonly swipeJumpPointers = new Set<number>();

  constructor(schemeId: ControlSchemeId = DEFAULT_CONTROL_SCHEME) {
    this.schemeId = schemeId;
  }

  public getScheme(): ControlSchemeId {
    return this.schemeId;
  }

  public setScheme(schemeId: ControlSchemeId): TouchActionSnapshot {
    this.schemeId = schemeId;
    return this.reset();
  }

  public reset(): TouchActionSnapshot {
    this.stickPointerId = null;
    this.jumpButtonPointers.clear();
    this.fireButtonPointers.clear();
    this.bombButtonPointers.clear();
    this.rightZonePointers.clear();
    this.swipeJumpPointers.clear();
    return this.buildSnapshot(false, false, false, null);
  }

  public getSnapshot(): TouchActionSnapshot {
    return this.buildSnapshot(false, false, false, null);
  }

  public handlePointer(event: TouchPointerInput): TouchActionSnapshot {
    const { pointerId, region, phase } = event;
    const flags = getControlSchemeConfig(this.schemeId).flags;

    if (phase === 'up' || phase === 'cancel') {
      this.releasePointer(pointerId);
      return this.buildSnapshot(false, false, false, null);
    }

    if (phase === 'move') {
      if (region === 'rightZone' && flags.swipeJump) {
        const current = this.rightZonePointers.get(pointerId);
        if (current) {
          const { state, triggeredJump } = updateGesture(
            current,
            event.x ?? current.lastX,
            event.y ?? current.lastY,
            event.timeMs ?? current.lastTimeMs
          );
          this.rightZonePointers.set(pointerId, state);
          if (triggeredJump) {
            this.swipeJumpPointers.add(pointerId);
            return this.buildSnapshot(true, false, false, 'jump');
          }
        }
      }
      return this.buildSnapshot(false, false, false, null);
    }

    // phase === 'down'
    if (this.ownsPointer(pointerId)) {
      return this.buildSnapshot(false, false, false, null);
    }

    const prevJump = this.isJumpHeld();
    const prevShoot = this.isShootHeld();
    const prevBomb = this.isBombHeld();

    switch (region) {
      case 'stick': {
        if (this.stickPointerId === null) {
          this.stickPointerId = pointerId;
        }
        return this.buildSnapshot(false, false, false, null);
      }

      case 'jumpButton': {
        if (!flags.jumpButton) {
          return this.buildSnapshot(false, false, false, null);
        }
        this.jumpButtonPointers.add(pointerId);
        return this.buildSnapshot(!prevJump, false, false, null);
      }

      case 'fireButton': {
        if (!flags.fireButton) {
          return this.buildSnapshot(false, false, false, null);
        }
        this.fireButtonPointers.add(pointerId);
        return this.buildSnapshot(false, !prevShoot, false, null);
      }

      case 'bombButton': {
        this.bombButtonPointers.add(pointerId);
        return this.buildSnapshot(false, false, !prevBomb, null);
      }

      case 'rightZone': {
        if (!flags.rightZoneFire && !flags.swipeJump) {
          return this.buildSnapshot(false, false, false, null);
        }
        this.rightZonePointers.set(
          pointerId,
          createGestureState(event.x ?? 0, event.y ?? 0, event.timeMs ?? 0)
        );
        const shootTriggered = flags.rightZoneFire && !prevShoot;
        const fx = flags.rightZoneFire ? 'ripple' : null;
        return this.buildSnapshot(false, shootTriggered, false, fx);
      }
    }
  }

  private ownsPointer(pointerId: number): boolean {
    return (
      this.stickPointerId === pointerId ||
      this.jumpButtonPointers.has(pointerId) ||
      this.fireButtonPointers.has(pointerId) ||
      this.bombButtonPointers.has(pointerId) ||
      this.rightZonePointers.has(pointerId)
    );
  }

  private releasePointer(pointerId: number): void {
    if (this.stickPointerId === pointerId) {
      this.stickPointerId = null;
    }
    this.jumpButtonPointers.delete(pointerId);
    this.fireButtonPointers.delete(pointerId);
    this.bombButtonPointers.delete(pointerId);
    this.rightZonePointers.delete(pointerId);
    this.swipeJumpPointers.delete(pointerId);
  }

  private isJumpHeld(): boolean {
    return this.jumpButtonPointers.size > 0 || this.swipeJumpPointers.size > 0;
  }

  private isShootHeld(): boolean {
    const flags = getControlSchemeConfig(this.schemeId).flags;
    return (
      this.fireButtonPointers.size > 0 ||
      (flags.rightZoneFire && this.rightZonePointers.size > 0)
    );
  }

  private isBombHeld(): boolean {
    return this.bombButtonPointers.size > 0;
  }

  private buildSnapshot(
    jumpTriggered: boolean,
    shootTriggered: boolean,
    bombTriggered: boolean,
    fx: 'ripple' | 'jump' | null
  ): TouchActionSnapshot {
    return {
      schemeId: this.schemeId,
      stickPointerId: this.stickPointerId,
      jump: this.isJumpHeld(),
      shoot: this.isShootHeld(),
      bomb: this.isBombHeld(),
      jumpButtonPressed: this.jumpButtonPointers.size > 0,
      fireButtonPressed: this.fireButtonPointers.size > 0,
      bombButtonPressed: this.bombButtonPointers.size > 0,
      jumpTriggered,
      shootTriggered,
      bombTriggered,
      fx,
    };
  }
}
