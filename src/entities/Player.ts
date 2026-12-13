import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import {
  DEPTHS,
  PLAYER_CONFIG,
  TEXTURE_KEYS,
} from '../config/constants';
import {
  WEAPONS,
  type AimDirection,
  type WeaponConfig,
  type WeaponId,
} from '../config/weapons';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';

export interface PlayerFireEvent {
  x: number;
  y: number;
  direction: AimDirection;
  angleRad: number;
  weapon: WeaponConfig;
  facing: 1 | -1;
}

export interface PlayerGrenadeEvent {
  x: number;
  y: number;
  facing: 1 | -1;
  aimingUp: boolean;
}

export interface PlayerInitialState {
  lives?: number;
  weaponId?: WeaponId;
  ammo?: number | null;
  bombs?: number;
}

export interface PlayerCallbacks {
  onFire: (event: PlayerFireEvent) => void;
  onGrenade: (event: PlayerGrenadeEvent) => void;
  onInventoryChanged: () => void;
  onDamaged: (remainingLives: number) => void;
  onGameOver: () => void;
}

interface InputKeys {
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
}

export class Player extends Phaser.Physics.Arcade.Sprite {
  private readonly keys: InputKeys;
  private readonly callbacks: PlayerCallbacks;
  private readonly usesRealSheet: boolean;

  private facing: 1 | -1 = 1;
  private isCrouching = false;
  private currentAim: AimDirection = 'right';
  private shootAnimUntil = 0;

  private coyoteTimerMs = 0;
  private jumpBufferTimerMs = 0;
  private dropThroughUntil = 0;
  private standingOnOneWay = false;

  private lives: number = PLAYER_CONFIG.INITIAL_LIVES;
  private invulnerableUntil = 0;
  private isDead = false;
  private victoryLocked = false;

  private currentWeapon: WeaponConfig = WEAPONS.PISTOL;
  private currentAmmo: number | null = WEAPONS.PISTOL.defaultAmmo;
  private bombs: number = PLAYER_CONFIG.INITIAL_BOMBS;

  private nextFireAt = 0;
  private nextGrenadeAt = 0;
  private pointerShootHeld = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    callbacks: PlayerCallbacks,
    initialState?: PlayerInitialState
  ) {
    const usesRealSheet = isRealAssetLoaded(ASSET_KEYS.PLAYER_SHEET);
    super(
      scene,
      x,
      y,
      usesRealSheet ? ASSET_KEYS.PLAYER_SHEET : TEXTURE_KEYS.PLAYER_STAND
    );
    this.usesRealSheet = usesRealSheet;
    this.callbacks = callbacks;

    if (initialState) {
      if (initialState.lives !== undefined) {
        this.lives = Math.max(1, initialState.lives);
      }
      if (initialState.weaponId) {
        const w = WEAPONS[initialState.weaponId];
        this.currentWeapon = w;
        this.currentAmmo =
          initialState.ammo !== undefined ? initialState.ammo : w.defaultAmmo;
      }
      if (initialState.bombs !== undefined) {
        this.bombs = Math.max(0, initialState.bombs);
      }
    }

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setOrigin(0.5, 1);
    this.setDepth(DEPTHS.PLAYER);
    this.applyStandingHitbox();
    if (this.usesRealSheet) {
      safePlay(this, ANIM_KEYS.PLAYER_IDLE);
    }

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCollideWorldBounds(true);
    body.setMaxVelocity(240, 560);

    const kb = scene.input.keyboard!;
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
    };

    scene.input.on('pointerdown', this.handlePointerDown, this);
    scene.input.on('pointerup', this.handlePointerUp, this);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      scene.input.off('pointerdown', this.handlePointerDown, this);
      scene.input.off('pointerup', this.handlePointerUp, this);
    });
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (pointer.leftButtonDown()) {
      this.pointerShootHeld = true;
    }
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!pointer.leftButtonDown()) {
      this.pointerShootHeld = false;
    }
  }

  public setStandingOnOneWay(flag: boolean): void {
    this.standingOnOneWay = flag;
  }

  public isDroppingThrough(now: number): boolean {
    return now < this.dropThroughUntil;
  }

  public isInvulnerable(now: number): boolean {
    return this.isDead || this.victoryLocked || now < this.invulnerableUntil;
  }

  public setVictoryMode(): void {
    this.victoryLocked = true;
    this.pointerShootHeld = false;
    this.setAlpha(1);
    this.clearTint();
    if (this.usesRealSheet) {
      safePlay(this, ANIM_KEYS.PLAYER_IDLE);
    }
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (body) {
      body.setVelocity(0, 0);
    }
  }

  public getIsDead(): boolean {
    return this.isDead;
  }

  public getLives(): number {
    return this.lives;
  }

  public takeHit(now: number, knockbackFromX?: number): boolean {
    if (this.isInvulnerable(now)) {
      return false;
    }

    this.lives = Math.max(0, this.lives - 1);
    // Keep currently equipped weapon and remaining ammo when taking damage!
    this.pointerShootHeld = false;

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (this.lives <= 0) {
      this.isDead = true;
      body.setVelocity(0, 0);
      this.setAlpha(0.45);
      this.setTint(0xef4444);
      this.callbacks.onInventoryChanged();
      this.callbacks.onGameOver();
      return true;
    }

    // Respawn in place with 2s invulnerability & brief hop
    this.invulnerableUntil = now + PLAYER_CONFIG.INVULNERABILITY_MS;
    const pushDir =
      knockbackFromX !== undefined
        ? this.x < knockbackFromX
          ? -1
          : 1
        : -this.facing;
    body.setVelocity(pushDir * 85, -140);

    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(90, () => {
      if (this.active && !this.isDead) {
        this.clearTint();
      }
    });

    this.callbacks.onInventoryChanged();
    this.callbacks.onDamaged(this.lives);
    return true;
  }

  /**
   * Handles falling into molten lava in Stage 2:
   * Deducts 1 life (unless already invulnerable) and teleports player back
   * onto the last safe platform with temporary invulnerability.
   */
  public takeLavaHit(
    now: number,
    safeX: number,
    safeY: number
  ): 'damaged' | 'repositioned' | 'gameover' {
    if (this.isDead || this.victoryLocked) {
      return 'repositioned';
    }

    const body = this.body as Phaser.Physics.Arcade.Body;
    this.setCrouchingState(false);

    if (this.isInvulnerable(now)) {
      this.setPosition(safeX, safeY - 2);
      body.setVelocity(0, -60);
      return 'repositioned';
    }

    this.lives = Math.max(0, this.lives - 1);
    this.pointerShootHeld = false;

    if (this.lives <= 0) {
      this.isDead = true;
      body.setVelocity(0, 0);
      this.setAlpha(0.45);
      this.setTint(0xef4444);
      this.callbacks.onInventoryChanged();
      this.callbacks.onGameOver();
      return 'gameover';
    }

    this.setPosition(safeX, safeY - 2);
    body.setVelocity(0, -90);
    this.invulnerableUntil = now + PLAYER_CONFIG.INVULNERABILITY_MS;

    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(90, () => {
      if (this.active && !this.isDead) {
        this.clearTint();
      }
    });

    this.callbacks.onInventoryChanged();
    this.callbacks.onDamaged(this.lives);
    return 'damaged';
  }

  public teleportTo(x: number, y: number): void {
    this.setCrouchingState(false);
    this.setPosition(x, y);
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (body) {
      body.setVelocity(0, 0);
    }
  }

  public reviveInPlace(now: number, x: number, y: number): void {
    this.isDead = false;
    this.victoryLocked = false;
    this.lives = PLAYER_CONFIG.INITIAL_LIVES;
    this.invulnerableUntil = now + 2500;
    this.pointerShootHeld = false;
    this.setCrouchingState(false);
    this.clearTint();
    this.setAlpha(1);
    this.setPosition(x, y);

    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (body) {
      body.setVelocity(0, -65);
    }

    this.resetInputState();
    this.callbacks.onInventoryChanged();
  }

  public resetInputState(): void {
    this.pointerShootHeld = false;
    this.jumpBufferTimerMs = 0;
    for (const key of Object.values(this.keys)) {
      key.reset();
    }
  }

  public shiftTimersOnPause(pausedDurationMs: number): void {
    if (pausedDurationMs <= 0) return;
    if (this.invulnerableUntil > 0) this.invulnerableUntil += pausedDurationMs;
    if (this.nextFireAt > 0) this.nextFireAt += pausedDurationMs;
    if (this.nextGrenadeAt > 0) this.nextGrenadeAt += pausedDurationMs;
    if (this.dropThroughUntil > 0) this.dropThroughUntil += pausedDurationMs;
    if (this.shootAnimUntil > 0) this.shootAnimUntil += pausedDurationMs;
  }

  public equipWeapon(weaponId: WeaponId, ammoOverride?: number): void {
    const weapon = WEAPONS[weaponId];
    this.currentWeapon = weapon;
    this.currentAmmo =
      ammoOverride !== undefined ? ammoOverride : weapon.defaultAmmo;
    this.callbacks.onInventoryChanged();
  }

  public addBombs(amount: number): void {
    this.bombs = Math.max(0, this.bombs + amount);
    this.callbacks.onInventoryChanged();
  }

  public getWeaponId(): WeaponId {
    return this.currentWeapon.id;
  }

  public getWeaponLabel(): string {
    return this.currentWeapon.shortLabel;
  }

  public getWeaponBadge(): string {
    return this.currentWeapon.badge;
  }

  public getAmmo(): number | null {
    return this.currentAmmo;
  }

  public getBombs(): number {
    return this.bombs;
  }

  public getAimDirection(): AimDirection {
    return this.currentAim;
  }

  public getIsCrouching(): boolean {
    return this.isCrouching;
  }

  public getTorsoY(): number {
    if (this.usesRealSheet) {
      return this.y - (this.isCrouching ? 15 : 28);
    }
    return this.y - (this.isCrouching ? 10 : 16);
  }

  public getShellEjectPosition(facing: 1 | -1): { x: number; y: number } {
    if (this.usesRealSheet) {
      return {
        x: this.x + facing * 4,
        y: this.y - (this.isCrouching ? 21 : 31),
      };
    }
    return {
      x: this.x + facing * 2,
      y: this.y - (this.isCrouching ? 10 : 18),
    };
  }

  public updatePlayer(
    time: number,
    delta: number,
    minCameraX: number,
    maxCameraX: number
  ): void {
    const body = this.body as Phaser.Physics.Arcade.Body;

    if (this.isDead) {
      body.setVelocityX(0);
      return;
    }

    // Invulnerability blink feedback (2s)
    if (time < this.invulnerableUntil) {
      const blinkOn = Math.floor(time / 75) % 2 === 0;
      this.setAlpha(blinkOn ? 0.28 : 1);
    } else if (this.alpha !== 1) {
      this.setAlpha(1);
    }

    const grounded = body.blocked.down || body.touching.down;

    const leftHeld = this.keys.a.isDown || this.keys.left.isDown;
    const rightHeld = this.keys.d.isDown || this.keys.right.isDown;
    const upHeld = this.keys.w.isDown || this.keys.up.isDown;
    const downHeld = this.keys.s.isDown || this.keys.down.isDown;
    const jumpJustPressed =
      Phaser.Input.Keyboard.JustDown(this.keys.space) ||
      Phaser.Input.Keyboard.JustDown(this.keys.k);
    const jumpHeld = this.keys.space.isDown || this.keys.k.isDown;
    const shootHeld = this.keys.j.isDown || this.pointerShootHeld;
    const grenadeJustPressed = Phaser.Input.Keyboard.JustDown(this.keys.l);

    // 1. Facing & horizontal movement
    let moveAxis = 0;
    if (leftHeld && !rightHeld) {
      moveAxis = -1;
      this.facing = -1;
    } else if (rightHeld && !leftHeld) {
      moveAxis = 1;
      this.facing = 1;
    }

    // 2. Crouch state (grounded + holding down, not aiming up)
    const shouldCrouch = grounded && downHeld && !upHeld;
    this.setCrouchingState(shouldCrouch);

    const horizontalSpeed = this.isCrouching
      ? PLAYER_CONFIG.CROUCH_MOVE_SPEED
      : PLAYER_CONFIG.MOVE_SPEED;
    body.setVelocityX(moveAxis * horizontalSpeed);

    // 3. Coyote time & jump buffer
    if (grounded) {
      this.coyoteTimerMs = PLAYER_CONFIG.COYOTE_TIME_MS;
    } else {
      this.coyoteTimerMs = Math.max(0, this.coyoteTimerMs - delta);
    }

    if (jumpJustPressed) {
      if (this.isCrouching && this.standingOnOneWay) {
        this.dropThroughUntil = time + 170;
        this.coyoteTimerMs = 0;
        this.jumpBufferTimerMs = 0;
        this.setCrouchingState(false);
        this.y += 2;
        body.setVelocityY(60);
      } else {
        this.jumpBufferTimerMs = PLAYER_CONFIG.JUMP_BUFFER_MS;
      }
    } else {
      this.jumpBufferTimerMs = Math.max(0, this.jumpBufferTimerMs - delta);
    }

    if (this.jumpBufferTimerMs > 0 && this.coyoteTimerMs > 0) {
      this.setCrouchingState(false);
      body.setVelocityY(PLAYER_CONFIG.JUMP_VELOCITY);
      this.coyoteTimerMs = 0;
      this.jumpBufferTimerMs = 0;
    }

    // Gentle variable jump release for agile platforming
    if (!jumpHeld && body.velocity.y < -150) {
      body.setVelocityY(body.velocity.y * 0.86);
    }

    // 4. Clamp to arcade camera left & right boundaries (locks player inside combat arena)
    const halfBodyW = body.width * 0.5;
    const minPlayerX = minCameraX + halfBodyW + 2;
    const maxPlayerX = maxCameraX - halfBodyW - 2;
    if (this.x < minPlayerX) {
      this.x = minPlayerX;
      if (body.velocity.x < 0) {
        body.setVelocityX(0);
      }
    } else if (this.x > maxPlayerX) {
      this.x = maxPlayerX;
      if (body.velocity.x > 0) {
        body.setVelocityX(0);
      }
    }

    // 5. 4-directional aim resolution
    if (upHeld) {
      this.currentAim = 'up';
    } else if (!grounded && downHeld) {
      this.currentAim = 'down';
    } else {
      this.currentAim = this.facing === 1 ? 'right' : 'left';
    }

    // 6. Visual state update (animated sprite sheet or procedural fallback)
    this.updateVisualPose(time, grounded, moveAxis !== 0);

    // 7. Firing weapons
    if (shootHeld && time >= this.nextFireAt) {
      this.fireCurrentWeapon(time);
    }

    // 8. Throwing grenades
    if (grenadeJustPressed && time >= this.nextGrenadeAt && this.bombs > 0) {
      this.throwGrenade(time, upHeld);
    }

    this.standingOnOneWay = false;
  }

  private setCrouchingState(crouch: boolean): void {
    if (this.isCrouching === crouch) return;
    this.isCrouching = crouch;
    if (crouch) {
      this.applyCrouchingHitbox();
    } else {
      this.applyStandingHitbox();
    }
  }

  private applyStandingHitbox(): void {
    if (this.usesRealSheet) {
      this.setAnchoredHitbox(20, 44);
      return;
    }
    this.setAnchoredHitbox(
      PLAYER_CONFIG.STAND_BODY_W,
      PLAYER_CONFIG.STAND_BODY_H
    );
  }

  private applyCrouchingHitbox(): void {
    if (this.usesRealSheet) {
      this.setAnchoredHitbox(22, 26);
      return;
    }
    this.setAnchoredHitbox(
      PLAYER_CONFIG.CROUCH_BODY_W,
      PLAYER_CONFIG.CROUCH_BODY_H
    );
  }

  private setAnchoredHitbox(width: number, height: number): void {
    applyAnchoredHitbox(this, width, height, 'bottom');
  }

  private updateVisualPose(
    time: number,
    grounded: boolean,
    isMoving: boolean
  ): void {
    this.setFlipX(this.facing === -1);

    if (this.usesRealSheet) {
      let targetAnim: string = ANIM_KEYS.PLAYER_IDLE;
      if (this.isCrouching) {
        targetAnim = ANIM_KEYS.PLAYER_CROUCH;
      } else if (!grounded) {
        targetAnim = ANIM_KEYS.PLAYER_JUMP;
      } else if (time < this.shootAnimUntil) {
        targetAnim = ANIM_KEYS.PLAYER_SHOOT;
      } else if (isMoving) {
        targetAnim = ANIM_KEYS.PLAYER_RUN;
      }

      if (!safePlay(this, targetAnim)) {
        safePlay(this, ANIM_KEYS.PLAYER_IDLE);
      }
      return;
    }

    let targetTexture: string = TEXTURE_KEYS.PLAYER_STAND;
    if (this.currentAim === 'up') {
      targetTexture = TEXTURE_KEYS.PLAYER_AIM_UP;
    } else if (this.currentAim === 'down') {
      targetTexture = TEXTURE_KEYS.PLAYER_AIM_DOWN;
    } else if (this.isCrouching) {
      targetTexture = TEXTURE_KEYS.PLAYER_CROUCH;
    }

    if (this.texture.key !== targetTexture) {
      this.setTexture(targetTexture);
    }
  }

  private getMuzzlePosition(): { x: number; y: number; angleRad: number } {
    if (this.usesRealSheet) {
      const body = this.body as Phaser.Physics.Arcade.Body | null;
      const isRunning = Boolean(body && Math.abs(body.velocity.x) > 10);
      const standY = isRunning ? 29 : 33;
      const crouchY = 21;
      const horizX = this.isCrouching ? 17 : 21;

      switch (this.currentAim) {
        case 'up':
          return {
            x: this.x + this.facing * 2,
            y: this.y - 52,
            angleRad: -Math.PI / 2,
          };
        case 'down':
          return {
            x: this.x + this.facing * 2,
            y: this.y - 4,
            angleRad: Math.PI / 2,
          };
        case 'left':
          return {
            x: this.x - horizX,
            y: this.y - (this.isCrouching ? crouchY : standY),
            angleRad: Math.PI,
          };
        case 'right':
        default:
          return {
            x: this.x + horizX,
            y: this.y - (this.isCrouching ? crouchY : standY),
            angleRad: 0,
          };
      }
    }

    switch (this.currentAim) {
      case 'up':
        return {
          x: this.x + this.facing * 1,
          y: this.y - 31,
          angleRad: -Math.PI / 2,
        };
      case 'down':
        return {
          x: this.x + this.facing * 1,
          y: this.y - 2,
          angleRad: Math.PI / 2,
        };
      case 'left':
        return {
          x: this.x - 13,
          y: this.y - (this.isCrouching ? 9 : 17),
          angleRad: Math.PI,
        };
      case 'right':
      default:
        return {
          x: this.x + 13,
          y: this.y - (this.isCrouching ? 9 : 17),
          angleRad: 0,
        };
    }
  }

  private fireCurrentWeapon(time: number): void {
    const weapon = this.currentWeapon;
    const muzzle = this.getMuzzlePosition();

    this.nextFireAt = time + weapon.fireRateMs;
    this.shootAnimUntil = time + 140;
    if (this.usesRealSheet && !this.isCrouching) {
      safePlay(this, ANIM_KEYS.PLAYER_SHOOT, false);
    }

    this.callbacks.onFire({
      x: muzzle.x,
      y: muzzle.y,
      direction: this.currentAim,
      angleRad: muzzle.angleRad,
      weapon,
      facing: this.facing,
    });

    if (this.currentAmmo !== null) {
      this.currentAmmo = Math.max(0, this.currentAmmo - 1);
      if (this.currentAmmo === 0) {
        this.currentWeapon = WEAPONS.PISTOL;
        this.currentAmmo = WEAPONS.PISTOL.defaultAmmo;
      }
      this.callbacks.onInventoryChanged();
    }
  }

  private throwGrenade(time: number, aimingUp: boolean): void {
    this.bombs -= 1;
    this.nextGrenadeAt = time + PLAYER_CONFIG.GRENADE_COOLDOWN_MS;

    const originX = this.x + this.facing * (this.usesRealSheet ? 10 : 8);
    const originY =
      this.y -
      (this.usesRealSheet
        ? this.isCrouching
          ? 24
          : 38
        : this.isCrouching
          ? 12
          : 20);

    this.callbacks.onGrenade({
      x: originX,
      y: originY,
      facing: this.facing,
      aimingUp,
    });

    this.callbacks.onInventoryChanged();
  }
}
