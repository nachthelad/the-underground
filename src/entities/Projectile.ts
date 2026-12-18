import Phaser from 'phaser';
import { ANIM_KEYS } from '../config/assets';
import {
  DEPTHS,
  GAME_CONFIG,
  PLAYER_CONFIG,
  TEXTURE_KEYS,
} from '../config/constants';
import type { ProjectileBehavior, WeaponConfig } from '../config/weapons';
import { safePlay } from '../utils/spriteHelpers';

export class Projectile extends Phaser.Physics.Arcade.Sprite {
  public damage = 1;
  public piercing = false;
  public explosiveRadius = 0;
  public behavior: ProjectileBehavior = 'bullet';
  public smokeTrail = false;

  private remainingLifeMs = 0;
  private smokeCooldownMs = 0;
  private elapsedMs = 0;
  private wavePhaseOffset = 0;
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
    onSmoke?: (x: number, y: number) => void
  ): void {
    this.hitTargets.clear();
    this.anims.stop();
    this.setTexture(weapon.textureKey);
    this.enableBody(true, x, y, true, true);
    this.setRotation(angleRad);
    this.setScale(1, 1);
    this.clearTint();
    this.setBlendMode(
      weapon.behavior === 'laser'
        ? Phaser.BlendModes.ADD
        : Phaser.BlendModes.NORMAL
    );

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);

    if (weapon.behavior === 'laser') {
      const isVertical = Math.abs(Math.sin(angleRad)) > 0.7;
      body.setSize(isVertical ? 8 : 42, isVertical ? 42 : 8, true);
      this.wavePhaseOffset = Math.random() * Math.PI * 2;
      if (this.scene.anims.exists(ANIM_KEYS.PROJ_LASER_WAVE)) {
        safePlay(this, ANIM_KEYS.PROJ_LASER_WAVE, false);
      }
    } else if (weapon.behavior === 'rocket') {
      const isVertical = Math.abs(Math.sin(angleRad)) > 0.7;
      body.setSize(isVertical ? 8 : 14, isVertical ? 14 : 8, true);
    } else if (weapon.behavior === 'pellet') {
      body.setSize(5, 5, true);
    } else {
      body.setSize(8, 4, true);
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
    this.remainingLifeMs = weapon.lifespanMs;
    this.smokeCooldownMs = 26;
    this.elapsedMs = 0;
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
    this.anims.stop();
    this.setScale(1, 1);
    this.setBlendMode(Phaser.BlendModes.NORMAL);
    this.hitTargets.clear();
    this.smokeCallback = null;
    this.disableBody(true, true);
  }

  public override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active) return;

    this.remainingLifeMs -= delta;
    if (this.remainingLifeMs <= 0) {
      this.deactivate();
      return;
    }

    this.elapsedMs += delta;
    if (this.behavior === 'laser') {
      // Pulsing energy wave vibration along beam thickness
      const pulse =
        1 + 0.18 * Math.sin(this.elapsedMs * 0.045 + this.wavePhaseOffset);
      this.setScale(1.08, pulse);
    }

    if (this.smokeTrail && this.smokeCallback) {
      this.smokeCooldownMs -= delta;
      if (this.smokeCooldownMs <= 0) {
        this.smokeCooldownMs = 30;
        const tailX = this.x - Math.cos(this.rotation) * 9;
        const tailY = this.y - Math.sin(this.rotation) * 9;
        this.smokeCallback(tailX, tailY);
      }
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
  private remainingLifeMs = 0;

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
    lifespanMs = 2600
  ): void {
    this.setTexture(textureKey);
    this.enableBody(true, x, y, true, true);
    this.setRotation(textureKey === TEXTURE_KEYS.ENEMY_ORB ? 0 : angleRad);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setSize(6, 6, true);
    body.setVelocity(Math.cos(angleRad) * speed, Math.sin(angleRad) * speed);

    this.remainingLifeMs = lifespanMs;
  }

  public deactivate(): void {
    if (!this.active) return;
    this.disableBody(true, true);
  }

  public override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active) return;

    this.remainingLifeMs -= delta;
    if (this.remainingLifeMs <= 0) {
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
  private warning?: Phaser.GameObjects.Graphics;
  private impact?: {x: number; y: number};
  private flightMs = 0;
  private exploded = false;
  private rotateToVelocity = false;
  private smokeCooldownMs = 0;
  private smokeCallback: ((x: number, y: number) => void) | null = null;
  public blastRadius = 28;
  public passThroughPlatforms = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, TEXTURE_KEYS.BOSS_MORTAR);
    this.setDepth(DEPTHS.PROJECTILES);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.warning?.destroy());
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
      passThroughPlatforms?: boolean;
      impact?: {x: number; y: number};
      onSmoke?: (x: number, y: number) => void;
    }
  ): void {
    this.exploded = false;
    this.impact = options?.impact;
    this.flightMs = 0;
    if (this.impact) this.warning ??= this.scene.add.graphics().setDepth(DEPTHS.FX);
    this.setTexture(options?.textureKey ?? TEXTURE_KEYS.BOSS_MORTAR);
    this.rotateToVelocity = options?.rotateToVelocity ?? false;
    this.blastRadius = options?.blastRadius ?? 28;
    this.passThroughPlatforms = options?.passThroughPlatforms ?? false;
    this.smokeCallback = options?.onSmoke ?? null;
    this.smokeCooldownMs = 0;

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
    this.warning?.clear();
    this.smokeCallback = null;
    this.disableBody(true, true);
    return true;
  }

  public override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active) return;

    const body = this.body as Phaser.Physics.Arcade.Body;
    if (this.impact && this.warning) {
      this.flightMs += delta;
      const {x,y} = this.impact;
      const g = this.warning.clear();
      const color = Math.floor(this.flightMs / 65) % 2 ? 0xfef08a : 0xef4444;
      g.fillStyle(color).fillTriangle(x-6,36,x+6,36,x,45);
      g.lineStyle(1,0xef4444,0.85).lineBetween(x,45,x,y);
      for (const sign of [-1,1]) {
        const edge = x + sign*this.blastRadius;
        g.lineStyle(2,color).lineBetween(edge,y-7,edge,y).lineBetween(edge,y,edge-sign*6,y);
      }
    }
    if (this.rotateToVelocity) {
      // Missile art points straight down (+PI/2), so align rotation to velocity vector
      this.setRotation(Math.atan2(body.velocity.y, body.velocity.x) - Math.PI / 2);
    } else {
      this.angle -= 360 * (delta / 1000);
    }

    if (this.smokeCallback) {
      this.smokeCooldownMs -= delta;
      if (this.smokeCooldownMs <= 0) {
        this.smokeCooldownMs = 45;
        this.smokeCallback(this.x, this.y);
      }
    }

    const cam = this.scene.cameras.main;
    const margin = 48;
    if (
      this.x < cam.scrollX - margin ||
      this.x > cam.scrollX + cam.width + margin ||
      this.y > GAME_CONFIG.WORLD_HEIGHT + 32
    ) {
      this.exploded = true;
      this.warning?.clear();
      this.smokeCallback = null;
      this.disableBody(true, true);
    }
  }
}
