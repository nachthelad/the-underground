import Phaser from 'phaser';
import {
  getPlayerAnimKey,
  isRealAssetLoaded,
  type PlayerAnimState,
} from '../config/assets';
import {
  getCharacterConfig,
  getCharacterWeaponSheetKey,
  type CharacterConfig,
  type CharacterId,
} from '../config/characters';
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
import {
  pickUpWeapon,
  depleteActiveWeapon,
  type WeaponSlot,
} from '../systems/weaponStash';
import { inputManager } from '../systems/InputManager';
import { inWater, swimVelocity, TIDE } from '../systems/tide';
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

export interface PlayerMeleeEvent {
  x: number;
  y: number;
  facing: 1 | -1;
}

export interface PlayerInitialState {
  lives?: number;
  weaponId?: WeaponId;
  ammo?: number | null;
  weaponStash?: WeaponSlot[];
  bombs?: number;
  characterId?: CharacterId;
  canLoseLives?: boolean;
}

export interface PlayerCallbacks {
  onSwimStroke?: (x: number, y: number) => void;
  onFire: (event: PlayerFireEvent) => void;
  onGrenade: (event: PlayerGrenadeEvent) => void;
  /** Performs a melee strike; returns true if something was in reach. */
  onMelee?: (event: PlayerMeleeEvent) => boolean;
  onInventoryChanged: () => void;
  onDamaged: (remainingLives: number) => void;
  onGameOver: () => void;
}

export class Player extends Phaser.Physics.Arcade.Sprite {
  private readonly callbacks: PlayerCallbacks;
  private readonly characterConfig: CharacterConfig;
  private currentSheetKey: string | null;
  private usesRealSheet: boolean;

  private facing: 1 | -1 = 1;
  private isCrouching = false;
  private isGrounded = true;
  private currentAim: AimDirection = 'right';
  private shootAnimUntil = 0;
  private meleeAnimUntil = 0;

  private coyoteTimerMs = 0;
  private jumpBufferTimerMs = 0;
  private dropThroughUntil = 0;
  private standingOnOneWay = false;
  private wasDownHeld = false;
  private lastDownTapAt = -Infinity;
  private lastGameTime = 0;

  private lives: number = PLAYER_CONFIG.INITIAL_LIVES;
  private readonly canLoseLives: boolean;
  private invulnerableUntil = 0;
  private isDead = false;
  private victoryLocked = false;

  private currentWeapon: WeaponConfig = WEAPONS.PISTOL;
  private currentAmmo: number | null = WEAPONS.PISTOL.defaultAmmo;
  private weaponStash: WeaponSlot[] = [];
  private bombs: number = PLAYER_CONFIG.INITIAL_BOMBS;

  private nextFireAt = 0;
  private nextGrenadeAt = 0;
  private nextStrokeAt = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    callbacks: PlayerCallbacks,
    initialState?: PlayerInitialState
  ) {
    const characterConfig = getCharacterConfig(initialState?.characterId);
    const initialWeaponId: WeaponId = initialState?.weaponId ?? 'PISTOL';
    const resolvedSheetKey = getCharacterWeaponSheetKey(
      characterConfig,
      initialWeaponId
    );
    const usesRealSheet = Boolean(
      resolvedSheetKey && isRealAssetLoaded(resolvedSheetKey)
    );
    const initialTex = usesRealSheet
      ? resolvedSheetKey!
      : TEXTURE_KEYS.PLAYER_STAND;

    super(scene, x, y, initialTex);
    this.characterConfig = characterConfig;
    this.currentSheetKey = usesRealSheet ? resolvedSheetKey : null;
    this.usesRealSheet = usesRealSheet;
    this.callbacks = callbacks;
    this.canLoseLives = initialState?.canLoseLives ?? true;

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
      if (initialState.weaponStash) {
        this.weaponStash = initialState.weaponStash
          .filter((slot) => slot.id !== 'PISTOL')
          .map((slot) => ({ ...slot }));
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
    if (this.usesRealSheet && this.currentSheetKey) {
      safePlay(this, getPlayerAnimKey(this.currentSheetKey, 'idle'));
    }

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCollideWorldBounds(true);
    body.setMaxVelocity(240, 560);

    inputManager.attachScene(scene);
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
    inputManager.clearMouseShoot();
    this.setAlpha(1);
    this.clearTint();
    if (this.usesRealSheet && this.currentSheetKey) {
      safePlay(this, getPlayerAnimKey(this.currentSheetKey, 'idle'));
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
    this.lastGameTime = now;
    if (this.isInvulnerable(now)) {
      return false;
    }

    if (this.canLoseLives) {
      this.lives = Math.max(0, this.lives - 1);
    }
    // Keep currently equipped weapon and remaining ammo when taking damage!
    inputManager.clearMouseShoot();

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (this.canLoseLives && this.lives <= 0) {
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
    this.lastGameTime = now;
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

    if (this.canLoseLives) {
      this.lives = Math.max(0, this.lives - 1);
    }
    inputManager.clearMouseShoot();

    if (this.canLoseLives && this.lives <= 0) {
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
    this.lastGameTime = now;
    this.isDead = false;
    this.victoryLocked = false;
    this.lives = PLAYER_CONFIG.INITIAL_LIVES;
    this.invulnerableUntil = now + 2500;
    inputManager.clearMouseShoot();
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
    this.jumpBufferTimerMs = 0;
    this.lastDownTapAt = -Infinity;
    inputManager.reset();
  }

  public equipWeapon(weaponId: WeaponId, ammoOverride?: number): void {
    const weapon = WEAPONS[weaponId];
    const next = pickUpWeapon(
      this.getWeaponInventory(),
      weaponId,
      ammoOverride !== undefined ? ammoOverride : weapon.defaultAmmo
    );
    this.applyWeaponInventory(next);
    this.callbacks.onInventoryChanged();
  }

  public getCharacterConfig(): CharacterConfig {
    return this.characterConfig;
  }

  public addBombs(amount: number): void {
    this.bombs = Math.max(0, this.bombs + amount);
    this.callbacks.onInventoryChanged();
  }

  public addLife(amount = 1): boolean {
    if (this.isDead) return false;
    const prev = this.lives;
    this.lives = Math.min(PLAYER_CONFIG.MAX_LIVES, this.lives + amount);
    if (this.lives !== prev) {
      this.callbacks.onInventoryChanged();
      return true;
    }
    return false;
  }

  private getWeaponInventory() {
    return {
      active: { id: this.currentWeapon.id, ammo: this.currentAmmo },
      stash: this.weaponStash,
    };
  }

  private applyWeaponInventory(inv: ReturnType<Player['getWeaponInventory']>): void {
    this.currentWeapon = WEAPONS[inv.active.id];
    this.currentAmmo = inv.active.ammo;
    this.weaponStash = inv.stash;
    this.syncWeaponSheet();
  }

  public getWeaponStash(): WeaponSlot[] {
    return this.weaponStash.map((slot) => ({ ...slot }));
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
    maxCameraX: number,
    surfaceY?: number
  ): void {
    this.lastGameTime = time;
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
    this.isGrounded = grounded;

    const input = inputManager.poll();
    const leftHeld = input.left;
    const rightHeld = input.right;
    const upHeld = input.up;
    const downHeld = input.down;
    const jumpJustPressed = input.jumpJustPressed;
    const jumpHeld = input.jump;
    const shootHeld = input.shoot;
    const grenadeJustPressed = input.bombJustPressed;
    const swimming = surfaceY !== undefined && inWater(this.y, surfaceY);
    if (surfaceY !== undefined) {
      body.setGravityY(swimming ? TIDE.swimGravity - this.scene.physics.world.gravity.y : 0);
    }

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
    //    Also support quick double-tap Down on one-way platforms to drop through easily!
    const downJustPressed = downHeld && !this.wasDownHeld;
    this.wasDownHeld = downHeld;
    let triggerDoubleTapDrop = false;
    if (downJustPressed) {
      if (grounded && this.standingOnOneWay && time - this.lastDownTapAt <= 260) {
        triggerDoubleTapDrop = true;
        this.lastDownTapAt = -Infinity;
      } else {
        this.lastDownTapAt = time;
      }
    }

    const shouldCrouch = grounded && downHeld && !upHeld && !triggerDoubleTapDrop;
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

    if (triggerDoubleTapDrop) {
      this.dropThroughUntil = time + 220;
      this.coyoteTimerMs = 0;
      this.jumpBufferTimerMs = 0;
      this.setCrouchingState(false);
      this.y += 3;
      body.setVelocityY(75);
    } else if (jumpJustPressed) {
      if (this.isCrouching && this.standingOnOneWay) {
        this.dropThroughUntil = time + 220;
        this.coyoteTimerMs = 0;
        this.jumpBufferTimerMs = 0;
        this.setCrouchingState(false);
        this.y += 3;
        body.setVelocityY(75);
      } else {
        this.jumpBufferTimerMs = PLAYER_CONFIG.JUMP_BUFFER_MS;
      }
    } else {
      this.jumpBufferTimerMs = Math.max(0, this.jumpBufferTimerMs - delta);
    }

    if (swimming) {
      // A tap or swipe makes one stroke. Holding jump keeps climbing.
      // Down + jump on a catwalk still drops through before swimming resumes.
      const stroke = !this.isDroppingThrough(time) && time >= this.nextStrokeAt &&
        (this.jumpBufferTimerMs > 0 || (jumpHeld && !downHeld));
      if (stroke) {
        this.setCrouchingState(false);
        this.nextStrokeAt = time + TIDE.strokeInterval;
        this.jumpBufferTimerMs = 0;
        this.callbacks.onSwimStroke?.(this.x, this.y);
      }
      this.coyoteTimerMs = 0;
      body.setVelocityY(swimVelocity(body.velocity.y, stroke, !grounded && downHeld && !jumpHeld, delta));
    } else if (this.jumpBufferTimerMs > 0 && this.coyoteTimerMs > 0) {
      this.setCrouchingState(false);
      body.setVelocityY(PLAYER_CONFIG.JUMP_VELOCITY);
      this.coyoteTimerMs = 0;
      this.jumpBufferTimerMs = 0;
    }

    // Gentle variable jump release for agile platforming
    if (!swimming && !jumpHeld && body.velocity.y < -150) {
      body.setVelocityY(body.velocity.y * 0.86);
    }
    // Keep the head clear of the HUD when jumping from the top gallery.
    if (surfaceY !== undefined && this.y <= 94 && body.velocity.y < 0) {
      body.setVelocityY(0);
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

    // 6. Visual state update (animated per-weapon sprite sheet or procedural fallback)
    this.updateVisualPose(time, grounded, moveAxis !== 0);

    // 7. Firing weapons
    if (shootHeld && time >= this.nextFireAt) {
      if (!this.tryMelee(time)) {
        this.fireCurrentWeapon(time);
      }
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

  private syncWeaponSheet(): void {
    const nextSheetKey = getCharacterWeaponSheetKey(
      this.characterConfig,
      this.currentWeapon.id
    );
    const hasRealSheet = Boolean(nextSheetKey && isRealAssetLoaded(nextSheetKey));
    this.usesRealSheet = hasRealSheet;
    this.currentSheetKey = hasRealSheet ? nextSheetKey : null;

    if (hasRealSheet && nextSheetKey) {
      if (this.texture.key !== nextSheetKey) {
        this.setTexture(nextSheetKey);
      }
      const state = this.resolveCurrentAnimState(
        this.lastGameTime,
        this.isGrounded,
        Math.abs((this.body as Phaser.Physics.Arcade.Body | null)?.velocity.x ?? 0) > 1
      );
      safePlay(this, getPlayerAnimKey(nextSheetKey, state), false);
    }
  }

  private resolveCurrentAnimState(
    time: number,
    grounded: boolean,
    isMoving: boolean
  ): PlayerAnimState {
    if (!grounded && this.currentAim === 'up') {
      return 'jump_up';
    }
    if (!grounded && this.currentAim === 'down') {
      return 'jump_down';
    }
    if (!grounded) {
      return 'jump';
    }
    if (this.currentAim === 'up') {
      return 'aim_up';
    }
    if (this.isCrouching) {
      return 'crouch';
    }
    if (time < this.meleeAnimUntil) {
      return 'melee';
    }
    if (time < this.shootAnimUntil) {
      return 'shoot';
    }
    if (isMoving) {
      return 'run';
    }
    return 'idle';
  }

  private updateVisualPose(
    time: number,
    grounded: boolean,
    isMoving: boolean
  ): void {
    this.setFlipX(this.facing === -1);

    if (this.usesRealSheet && this.currentSheetKey) {
      const state = this.resolveCurrentAnimState(time, grounded, isMoving);
      const targetAnim = getPlayerAnimKey(this.currentSheetKey, state);

      if (!safePlay(this, targetAnim)) {
        safePlay(this, getPlayerAnimKey(this.currentSheetKey, 'idle'));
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
    const off =
      this.characterConfig.weaponMuzzleOffsets?.[this.currentWeapon.id] ??
      this.characterConfig.muzzleAnchorOffset;
    const scaleX = this.usesRealSheet ? 1 : 0.65;
    const scaleY = this.usesRealSheet ? 1 : 0.62;

    const baseX = this.isCrouching
      ? off.crouchX
      : !this.isGrounded
        ? off.jumpX
        : off.standX;
    const baseY = this.isCrouching
      ? off.crouchY
      : !this.isGrounded
        ? off.jumpY
        : off.standY;

    switch (this.currentAim) {
      case 'up': {
        const upX = !this.isGrounded ? (off.jumpUpX ?? off.upX) : off.upX;
        const upY = !this.isGrounded ? (off.jumpUpY ?? off.upY) : off.upY;
        return {
          x: this.x + this.facing * upX * scaleX,
          y: this.y + upY * scaleY,
          angleRad: -Math.PI / 2,
        };
      }
      case 'down':
        return {
          x: this.x + this.facing * off.downX * scaleX,
          y: this.y + off.downY * scaleY,
          angleRad: Math.PI / 2,
        };
      case 'left':
        return {
          x: this.x - baseX * scaleX,
          y: this.y + baseY * scaleY,
          angleRad: Math.PI,
        };
      case 'right':
      default:
        return {
          x: this.x + baseX * scaleX,
          y: this.y + baseY * scaleY,
          angleRad: 0,
        };
    }
  }

  /** Auto-melee: shooting at point-blank range throws a punch instead of a bullet. */
  private tryMelee(time: number): boolean {
    if (this.currentAim !== 'left' && this.currentAim !== 'right') return false;
    const struck = this.callbacks.onMelee?.({
      x: this.x,
      y: this.y,
      facing: this.facing,
    });
    if (!struck) return false;

    this.nextFireAt = time + PLAYER_CONFIG.MELEE_COOLDOWN_MS;
    this.shootAnimUntil = time + 160;
    this.meleeAnimUntil = time + 220;
    if (this.usesRealSheet && this.currentSheetKey && this.isGrounded && !this.isCrouching) {
      safePlay(this, getPlayerAnimKey(this.currentSheetKey, 'melee'), false);
    }
    return true;
  }

  private fireCurrentWeapon(time: number): void {
    const weapon = this.currentWeapon;
    const muzzle = this.getMuzzlePosition();

    this.nextFireAt = time + weapon.fireRateMs;
    this.shootAnimUntil = time + 140;

    if (
      this.usesRealSheet &&
      this.currentSheetKey &&
      this.isGrounded &&
      !this.isCrouching &&
      this.currentAim !== 'up' &&
      this.currentAim !== 'down'
    ) {
      safePlay(this, getPlayerAnimKey(this.currentSheetKey, 'shoot'), false);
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
        this.applyWeaponInventory(
          depleteActiveWeapon(this.getWeaponInventory(), {
            id: 'PISTOL',
            ammo: WEAPONS.PISTOL.defaultAmmo,
          })
        );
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
