import Phaser from 'phaser';
import { gamepadManager } from './gamepad';

export type ControlAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'jump'
  | 'shoot'
  | 'bomb'
  | 'pause';

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  jumpJustPressed: boolean;
  shoot: boolean;
  bomb: boolean;
  bombJustPressed: boolean;
  pause: boolean;
  pauseJustPressed: boolean;
}

interface KeyboardBinding {
  a: Phaser.Input.Keyboard.Key;
  d: Phaser.Input.Keyboard.Key;
  w: Phaser.Input.Keyboard.Key;
  s: Phaser.Input.Keyboard.Key;
  left: Phaser.Input.Keyboard.Key;
  right: Phaser.Input.Keyboard.Key;
  up: Phaser.Input.Keyboard.Key;
  down: Phaser.Input.Keyboard.Key;
  space: Phaser.Input.Keyboard.Key;
  k: Phaser.Input.Keyboard.Key;
  j: Phaser.Input.Keyboard.Key;
  l: Phaser.Input.Keyboard.Key;
  p: Phaser.Input.Keyboard.Key;
  esc: Phaser.Input.Keyboard.Key;
}

type PauseListener = () => void;

function createEmptyControlMap(): Record<ControlAction, boolean> {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    shoot: false,
    bomb: false,
    pause: false,
  };
}

function createEmptyInputState(): InputState {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    jumpJustPressed: false,
    shoot: false,
    bomb: false,
    bombJustPressed: false,
    pause: false,
    pauseJustPressed: false,
  };
}

/**
 * Unified input layer combining keyboard, desktop mouse-click shoot, and HTML touch controls.
 * Uses rising-edge latching for one-shot actions (jump, bomb, pause) so fast mobile taps
 * between animation frames are never dropped and holding D-Pad Up never causes infinite jumps.
 */
export class InputManager {
  private boundScene: Phaser.Scene | null = null;
  private keys: KeyboardBinding | null = null;
  private mouseShootHeld = false;

  private readonly touchHeld: Record<ControlAction, boolean> =
    createEmptyControlMap();
  private readonly touchQueuedPress = {
    jump: false,
    shoot: false,
    bomb: false,
    pause: false,
  };

  private state: InputState = createEmptyInputState();
  private readonly pauseListeners = new Set<PauseListener>();

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (pointer.wasTouch) return;
    if (pointer.leftButtonDown()) {
      this.mouseShootHeld = true;
    }
  };

  private readonly handlePointerUp = (pointer: Phaser.Input.Pointer): void => {
    if (pointer.wasTouch) return;
    if (!pointer.leftButtonDown()) {
      this.mouseShootHeld = false;
    }
  };

  public attachScene(scene: Phaser.Scene): void {
    if (this.boundScene === scene) return;
    this.detachScene();

    this.boundScene = scene;
    this.mouseShootHeld = false;

    const kb = scene.input.keyboard;
    if (kb) {
      this.keys = {
        a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
        right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
        up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
        down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
        space: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
        k: kb.addKey(Phaser.Input.Keyboard.KeyCodes.K),
        j: kb.addKey(Phaser.Input.Keyboard.KeyCodes.J),
        l: kb.addKey(Phaser.Input.Keyboard.KeyCodes.L),
        p: kb.addKey(Phaser.Input.Keyboard.KeyCodes.P),
        esc: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
      };
    }

    scene.input.on('pointerdown', this.handlePointerDown);
    scene.input.on('pointerup', this.handlePointerUp);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.detachScene(scene);
    });
  }

  public detachScene(scene?: Phaser.Scene): void {
    if (scene && this.boundScene !== scene) return;
    if (this.boundScene) {
      this.boundScene.input?.off('pointerdown', this.handlePointerDown);
      this.boundScene.input?.off('pointerup', this.handlePointerUp);
    }
    this.boundScene = null;
    this.keys = null;
    this.mouseShootHeld = false;
  }

  public setTouchAction(action: ControlAction, pressed: boolean): void {
    const wasPressed = this.touchHeld[action];
    this.touchHeld[action] = pressed;

    if (!wasPressed && pressed) {
      if (action === 'jump') {
        this.touchQueuedPress.jump = true;
      } else if (action === 'shoot') {
        this.touchQueuedPress.shoot = true;
      } else if (action === 'bomb') {
        this.touchQueuedPress.bomb = true;
      } else if (action === 'pause') {
        this.touchQueuedPress.pause = true;
      }
    }
  }

  public pressTouchJump(): void {
    this.touchHeld.jump = true;
    this.touchQueuedPress.jump = true;
  }

  public setTouchDpad(
    left: boolean,
    right: boolean,
    up: boolean,
    down: boolean
  ): void {
    this.setTouchAction('left', left);
    this.setTouchAction('right', right);
    this.setTouchAction('up', up);
    this.setTouchAction('down', down);
  }

  public triggerPause(): void {
    this.touchQueuedPress.pause = true;
    for (const listener of this.pauseListeners) {
      listener();
    }
  }

  public onPauseRequested(listener: PauseListener): () => void {
    this.pauseListeners.add(listener);
    return () => {
      this.pauseListeners.delete(listener);
    };
  }

  public clearMouseShoot(): void {
    this.mouseShootHeld = false;
  }

  public resetTouchState(): void {
    this.touchHeld.left = false;
    this.touchHeld.right = false;
    this.touchHeld.up = false;
    this.touchHeld.down = false;
    this.touchHeld.jump = false;
    this.touchHeld.shoot = false;
    this.touchHeld.bomb = false;
    this.touchHeld.pause = false;
    this.touchQueuedPress.jump = false;
    this.touchQueuedPress.shoot = false;
    this.touchQueuedPress.bomb = false;
    this.touchQueuedPress.pause = false;
  }

  public reset(): void {
    this.mouseShootHeld = false;
    this.resetTouchState();
    gamepadManager.syncGameplayEdges();
    if (this.keys) {
      for (const key of Object.values(this.keys)) {
        key.reset();
      }
    }
    this.state = createEmptyInputState();
  }

  /**
   * Reads combined keyboard + mouse + touch + gamepad state for the current simulation frame
   * and consumes latched one-shot button presses.
   */
  public poll(): Readonly<InputState> {
    const k = this.keys;
    const pad = gamepadManager.pollGameplay();

    const left =
      Boolean(k && (k.a.isDown || k.left.isDown)) ||
      this.touchHeld.left ||
      pad.left;
    const right =
      Boolean(k && (k.d.isDown || k.right.isDown)) ||
      this.touchHeld.right ||
      pad.right;
    const up =
      Boolean(k && (k.w.isDown || k.up.isDown)) || this.touchHeld.up || pad.up;
    const down =
      Boolean(k && (k.s.isDown || k.down.isDown)) ||
      this.touchHeld.down ||
      pad.down;

    const jumpHeld =
      Boolean(k && (k.space.isDown || k.k.isDown)) ||
      this.touchHeld.jump ||
      pad.jump;
    const kbJumpJustDown = Boolean(
      k &&
        (Phaser.Input.Keyboard.JustDown(k.space) ||
          Phaser.Input.Keyboard.JustDown(k.k))
    );
    const jumpJustPressed =
      kbJumpJustDown || this.touchQueuedPress.jump || pad.jumpJustPressed;

    const shoot =
      Boolean(k && k.j.isDown) ||
      this.mouseShootHeld ||
      this.touchHeld.shoot ||
      this.touchQueuedPress.shoot ||
      pad.shoot;

    const bomb =
      Boolean(k && k.l.isDown) || this.touchHeld.bomb || pad.bomb;
    const kbBombJustDown = Boolean(k && Phaser.Input.Keyboard.JustDown(k.l));
    const bombJustPressed =
      kbBombJustDown || this.touchQueuedPress.bomb || pad.bombJustPressed;

    const pause =
      Boolean(k && (k.p.isDown || k.esc.isDown)) ||
      this.touchHeld.pause ||
      pad.pause;
    const kbPauseJustDown = Boolean(
      k &&
        (Phaser.Input.Keyboard.JustDown(k.p) ||
          Phaser.Input.Keyboard.JustDown(k.esc))
    );
    const pauseJustPressed =
      kbPauseJustDown || this.touchQueuedPress.pause || pad.pauseJustPressed;

    this.touchQueuedPress.jump = false;
    this.touchQueuedPress.shoot = false;
    this.touchQueuedPress.bomb = false;
    this.touchQueuedPress.pause = false;

    this.state = {
      left,
      right,
      up,
      down,
      jump: jumpHeld,
      jumpJustPressed,
      shoot,
      bomb,
      bombJustPressed,
      pause,
      pauseJustPressed,
    };

    return this.state;
  }

  public getState(): Readonly<InputState> {
    return this.state;
  }
}

export const inputManager = new InputManager();
