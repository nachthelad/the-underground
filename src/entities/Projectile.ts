import Phaser from 'phaser';
import {
  DEPTHS,
  GAME_CONFIG,
  PLAYER_CONFIG,
  TEXTURE_KEYS,
} from '../config/constants';
import type { ProjectileBehavior, WeaponConfig } from '../config/weapons';

export class Projectile extends Phaser.Physics.Arcade.Sprite {
  public damage = 1;
  public piercing = false;
  public explosiveRadius = 0;
  public behavior: ProjectileBehavior = 'bullet';
  public smokeTrail = false;

  private expiresAt = 0;
  private nextSmokeAt = 0;
  private smokeCallback: ((x: number, y: number) => void) | null = null;
  private readonly hitTargets = new Set<Phaser.GameObjects.GameObject>();

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, TEXTURE_KEYS.BULLET_PISTOL);
    this.setDepth(DEPTHS.PROJECTILES);
  }

  public fire(
    x: number,
    y: number,
    angleRad: number,
    weapon: WeaponConfig,
    now: number,
    onSmoke?: (x: number, y: number) => void
  ): void {
    this.hitTargets.clear();
    this.setTexture(weapon.textureKey);
    this.enableBody(true, x, y, true, true);
    this.setRotation(angleRad);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);

    if (weapon.behavior === 'laser') {
      const isVertical = Math.abs(Math.sin(angleRad)) > 0.7;
      body.setSize(isVertical ? 6 : 22, isVertical ? 22 : 6, true);
    } else if (weapon.behavior === 'rocket') {
      body.setSize(10, 6, true);
    } else {
      body.setSize(6, 6, true);
    }

    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    body.setVelocity(cos * weapon.projectileSpeed, sin * weapon.projectileSpeed);
    body.setAcceleration(cos * weapon.acceleration, sin * weapon.acceleration);

    this.damage = weapon.damage;
    this.piercing = weapon.piercing;
    this.explosiveRadius = weapon.explosiveRadius;
    this.behavior = weapon.behavior;
    this.smokeTrail = weapon.smokeTrail;
    this.smokeCallback = onSmoke ?? null;
    this.expiresAt = now + weapon.lifespanMs;
    this.nextSmokeAt = now + 30;
  }

  public hasHit(target: Phaser.GameObjects.GameObject): boolean {
    return this.hitTargets.has(target);
  }

  public markHit(target: Phaser.GameObjects.GameObject): void {
    this.hitTargets.add(target);
  }

  public deactivate(): void {
    if (!this.active) return;
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (body) {
      body.setAcceleration(0, 0);
    }
    this.hitTargets.clear();
    this.smokeCallback = null;
    this.disableBody(true, true);
  }

  public override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active) return;

    if (time >= this.expiresAt) {
      this.deactivate();
      return;
    }

    if (this.smokeTrail && this.smokeCallback && time >= this.nextSmokeAt) {
      this.nextSmokeAt = time + 35;
      const tailX = this.x - Math.cos(this.rotation) * 7;
      const tailY = this.y - Math.sin(this.rotation) * 7;
      this.smokeCallback(tailX, tailY);
    }

    const cam = this.scene.cameras.main;
    const margin = 36;
    const outOfCamera =
      this.x < cam.scrollX - margin ||
      this.x > cam.scrollX + cam.width + margin ||
      this.y < -margin ||
      this.y > GAME_CONFIG.WORLD_HEIGHT + margin;

    if (outOfCamera) {
      this.deactivate();
    }
  }
}

export class EnemyProjectile extends Phaser.Physics.Arcade.Sprite {
  private expiresAt = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, TEXTURE_KEYS.ENEMY_BULLET);
    this.setDepth(DEPTHS.PROJECTILES);
  }

  public fire(
    x: number,
    y: number,
    angleRad: number,
    speed: number,
    textureKey: string,
    now: number,
    lifespanMs = 2600
  ): void {
    this.setTexture(textureKey);
    this.enableBody(true, x, y, true, true);
    this.setRotation(textureKey === TEXTURE_KEYS.ENEMY_ORB ? 0 : angleRad);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setSize(6, 6, true);
    body.setVelocity(Math.cos(angleRad) * speed, Math.sin(angleRad) * speed);

    this.expiresAt = now + lifespanMs;
  }

  public deactivate(): void {
    if (!this.active) return;
    this.disableBody(true, true);
  }

  public override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active) return;

    if (time >= this.expiresAt) {
      this.deactivate();
      return;
    }

    const cam = this.scene.cameras.main;
    const margin = 32;
    const outOfCamera =
      this.x < cam.scrollX - margin ||
      this.x > cam.scrollX + cam.width + margin ||
      this.y < -margin ||
      this.y > GAME_CONFIG.WORLD_HEIGHT + margin;

    if (outOfCamera) {
      this.deactivate();
    }
  }
}

export class Grenade extends Phaser.Physics.Arcade.Sprite {
  public damage: number = PLAYER_CONFIG.GRENADE_DAMAGE;
  public blastRadius: number = PLAYER_CONFIG.GRENADE_BLAST_RADIUS;
  private spinSpeed = 540;
  private exploded = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, TEXTURE_KEYS.GRENADE);
    this.setDepth(DEPTHS.PROJECTILES);
  }

  public launch(
    x: number,
    y: number,
    facing: 1 | -1,
    aimingUp: boolean
  ): void {
    this.exploded = false;
    this.enableBody(true, x, y, true, true);
    this.setAngle(0);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(true);
    body.setGravityY(PLAYER_CONFIG.GRENADE_GRAVITY - GAME_CONFIG.GRAVITY);
    body.setSize(6, 8, true);

    const vx = aimingUp
      ? facing * (PLAYER_CONFIG.GRENADE_VELOCITY_X * 0.6)
      : facing * PLAYER_CONFIG.GRENADE_VELOCITY_X;
    const vy = aimingUp
      ? PLAYER_CONFIG.GRENADE_VELOCITY_Y * 1.18
      : PLAYER_CONFIG.GRENADE_VELOCITY_Y;

    body.setVelocity(vx, vy);
    this.spinSpeed = facing * 540;
  }

  public markExploded(): boolean {
    if (this.exploded || !this.active) return false;
    this.exploded = true;
    this.disableBody(true, true);
    return true;
  }

  public override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active) return;

    this.angle += this.spinSpeed * (delta / 1000);

    const cam = this.scene.cameras.main;
    const margin = 48;
    if (
      this.x < cam.scrollX - margin ||
      this.x > cam.scrollX + cam.width + margin ||
      this.y > GAME_CONFIG.WORLD_HEIGHT + 32
    ) {
      this.exploded = true;
      this.disableBody(true, true);
    }
  }
}

export class BossMortar extends Phaser.Physics.Arcade.Sprite {
  private exploded = false;
  private rotateToVelocity = false;
  private nextSmokeAt = 0;
  private smokeCallback: ((x: number, y: number) => void) | null = null;
  public blastRadius = 28;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, TEXTURE_KEYS.BOSS_MORTAR);
    this.setDepth(DEPTHS.PROJECTILES);
  }

  public launch(
    x: number,
    y: number,
    vx: number,
    vy: number,
    gravityY: number,
    options?: {
      textureKey?: string;
      rotateToVelocity?: boolean;
      blastRadius?: number;
      onSmoke?: (x: number, y: number) => void;
    }
  ): void {
    this.exploded = false;
    this.setTexture(options?.textureKey ?? TEXTURE_KEYS.BOSS_MORTAR);
    this.rotateToVelocity = options?.rotateToVelocity ?? false;
    this.blastRadius = options?.blastRadius ?? 28;
    this.smokeCallback = options?.onSmoke ?? null;
    this.nextSmokeAt = 0;

    this.enableBody(true, x, y, true, true);
    this.setAngle(0);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(true);
    body.setGravityY(gravityY - GAME_CONFIG.GRAVITY);
    body.setSize(8, 8, true);
    body.setVelocity(vx, vy);
  }

  public markExploded(): boolean {
    if (this.exploded || !this.active) return false;
    this.exploded = true;
    this.smokeCallback = null;
    this.disableBody(true, true);
    return true;
  }

  public override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active) return;

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (this.rotateToVelocity) {
      // Missile art points straight down (+PI/2), so align rotation to velocity vector
      this.setRotation(Math.atan2(body.velocity.y, body.velocity.x) - Math.PI / 2);
    } else {
      this.angle -= 360 * (delta / 1000);
    }

    if (this.smokeCallback && time >= this.nextSmokeAt) {
      this.nextSmokeAt = time + 45;
      this.smokeCallback(this.x, this.y);
    }

    const cam = this.scene.cameras.main;
    const margin = 48;
    if (
      this.x < cam.scrollX - margin ||
      this.x > cam.scrollX + cam.width + margin ||
      this.y > GAME_CONFIG.WORLD_HEIGHT + 32
    ) {
      this.exploded = true;
      this.smokeCallback = null;
      this.disableBody(true, true);
    }
  }
}
