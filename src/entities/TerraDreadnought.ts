import Phaser from 'phaser';
import { ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import {
  DEPTHS,
  ENEMY_CONFIG,
  GAME_CONFIG,
  TEXTURE_KEYS,
} from '../config/constants';
import { applyAnchoredHitbox } from '../utils/spriteHelpers';
import {
  getTerraIdleNextActionAt,
  isActionDue,
  selectNextTerraAttack,
  stepTerraTelegraph,
  type TerraBossState,
} from './bossTiming';
import {
  Enemy,
  type DamageSource,
  type EnemyCallbacks,
  type HitResult,
} from './Enemy';
import type { Player } from './Player';

export interface BossMortarRequest {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravityY: number;
}

export interface BossCallbacks extends EnemyCallbacks {
  onMortar: (req: BossMortarRequest) => void;
  onBeamChargeStart: () => void;
  onBeamFireStart: () => void;
  onBeamHitPlayer: (fromX: number) => void;
  onHpChanged: (hp: number, maxHp: number, enraged: boolean) => void;
  onPhase2Triggered: (x: number, y: number) => void;
}

export class TerraDreadnought extends Enemy {
  private readonly bossCallbacks: BossCallbacks;
  private readonly fxGraphics: Phaser.GameObjects.Graphics;

  private aiState: TerraBossState = 'entering';
  private enraged = false;
  private nextActionAt = 0;
  private shotsRemaining = 0;
  private attackCycleIndex = 0;
  private nextSmokeAt = 0;

  constructor(
    scene: Phaser.Scene,
    y: number,
    callbacks: BossCallbacks
  ) {
    super(
      scene,
      ENEMY_CONFIG.TERRA_DREADNOUGHT.ENTRY_X,
      y,
      TEXTURE_KEYS.BOSS_HULL,
      ENEMY_CONFIG.TERRA_DREADNOUGHT.HP,
      ENEMY_CONFIG.TERRA_DREADNOUGHT.SCORE,
      callbacks
    );

    this.bossCallbacks = callbacks;
    this.clampToCamera = false;
    this.setOrigin(0.5, 1);

    // Covers full hull, upper armor deck, and front drill so shots from both
    // lower floor and upper scaffolding always register cleanly
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setImmovable(true);
    const hasRealSprite = isRealAssetLoaded(ASSET_KEYS.BOSS1_BODY);
    applyAnchoredHitbox(
      this,
      hasRealSprite ? 124 : 118,
      hasRealSprite ? 90 : 114,
      'bottom'
    );

    this.facing = -1;
    this.fxGraphics = scene.add.graphics().setDepth(DEPTHS.FX + 1);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      if (this.fxGraphics.scene) {
        this.fxGraphics.destroy();
      }
    });
  }

  public isEnraged(): boolean {
    return this.enraged;
  }

  public clearTelegraphFx(): void {
    if (this.fxGraphics.scene) {
      this.fxGraphics.clear();
    }
  }

  public override takeDamage(amount: number, source: DamageSource): HitResult {
    // Allow hits as soon as the front hull enters the visible arena
    if (this.aiState === 'entering' && this.x > GAME_CONFIG.WORLD_WIDTH + 20) {
      return 'ignored';
    }

    const result = super.takeDamage(amount, source);
    if (result === 'damaged') {
      if (!this.enraged && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
        this.enraged = true;
        if (isRealAssetLoaded(ASSET_KEYS.BOSS1_BODY)) {
          this.baseTint = 0xffa8a8;
          this.setTint(this.baseTint);
        } else {
          this.setTexture(TEXTURE_KEYS.BOSS_HULL_DAMAGED);
        }
        this.bossCallbacks.onPhase2Triggered(this.x - 16, this.y - 58);
      }
      this.bossCallbacks.onHpChanged(
        Math.max(0, this.hp),
        this.maxHp,
        this.enraged
      );
    }
    return result;
  }

  protected override onActivated(time: number): void {
    this.aiState = 'entering';
    this.nextActionAt = time + 1200;
  }

  protected override updateAI(
    time: number,
    delta: number,
    player: Player,
    cameraScrollX: number
  ): void {
    const cfg = ENEMY_CONFIG.TERRA_DREADNOUGHT;
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setVelocity(0, 0);
    this.y = GAME_CONFIG.GROUND_Y;
    this.fxGraphics.clear();

    if (player.getIsDead()) {
      return;
    }

    // Smoke puffs in enraged Phase 2
    if (this.enraged && this.callbacks.onSmoke && time >= this.nextSmokeAt) {
      this.nextSmokeAt = time + 150;
      this.callbacks.onSmoke(
        this.x + Phaser.Math.Between(-36, 32),
        this.y - Phaser.Math.Between(46, 98)
      );
    }

    // 1. Dramatic entry roll-in from right edge
    if (this.aiState === 'entering') {
      this.x = Math.max(cfg.HOME_X, this.x - cfg.ENTRY_SPEED * (delta / 1000));
      if (this.x <= cfg.HOME_X) {
        this.x = cfg.HOME_X;
        this.aiState = 'idle';
        this.nextActionAt = time + 900;
      }
      return;
    }

    // Subtle mechanical engine vibration around HOME_X
    const rumbleOffset =
      this.aiState === 'beam_fire'
        ? Math.sin(time * 0.09) * 1.6
        : Math.sin(time * 0.025) * 0.7;
    this.x = cfg.HOME_X + rumbleOffset;

    // 2. Idle pause before picking next attack pattern
    if (this.aiState === 'idle') {
      if (isActionDue(time, this.nextActionAt)) {
        this.startNextAttack(time);
      }
      return;
    }

    // 3a. Pattern A Telegraph: Twin Turret Charge Glow
    const hasRealBoss = isRealAssetLoaded(ASSET_KEYS.BOSS1_BODY);
    const turretX = this.x - (hasRealBoss ? 44 : 56);
    const turretYTop = this.y - (hasRealBoss ? 60 : 74);
    const turretYBot = this.y - (hasRealBoss ? 55 : 66);

    if (this.aiState === 'cannon_charge') {
      const pulse = Math.floor(time / 60) % 2 === 0;
      this.fxGraphics.fillStyle(0xf97316, pulse ? 0.9 : 0.45);
      this.fxGraphics.fillCircle(turretX, turretYTop, pulse ? 6 : 4);
      this.fxGraphics.fillCircle(turretX, turretYBot, pulse ? 6 : 4);
      this.fxGraphics.fillStyle(0xffffff, 1);
      this.fxGraphics.fillCircle(turretX, turretYTop, 2);
      this.fxGraphics.fillCircle(turretX, turretYBot, 2);

      const step = stepTerraTelegraph(
        'cannon_charge',
        time,
        this.nextActionAt,
        cfg.BEAM_ACTIVE_MS
      );
      if (step.transitioned) {
        this.aiState = step.aiState;
        this.nextActionAt = step.nextActionAt;
      }
      return;
    }

    // 3b. Pattern A: Twin Turret Cannon Barrage
    if (this.aiState === 'cannon') {
      if (time >= this.nextActionAt) {
        this.fireCannonSalvo(player);
        this.shotsRemaining -= 1;
        if (this.shotsRemaining > 0) {
          this.nextActionAt = time + (this.enraged ? 220 : 280);
        } else {
          this.enterIdle(time);
        }
      }
      return;
    }

    // 4a. Pattern B Telegraph: Mortar Pod Warning Glow
    const mortarY = this.y - (hasRealBoss ? 82 : 115);
    const mortarX1 = this.x - 4;
    const mortarX2 = this.x + (hasRealBoss ? 12 : 18);

    if (this.aiState === 'mortar_charge') {
      const pulse = Math.floor(time / 65) % 2 === 0;
      this.fxGraphics.fillStyle(0xfbbf24, pulse ? 0.95 : 0.4);
      this.fxGraphics.fillCircle(mortarX1, mortarY, pulse ? 7 : 4);
      this.fxGraphics.fillCircle(mortarX2, mortarY, pulse ? 7 : 4);
      this.fxGraphics.fillStyle(0xffffff, 1);
      this.fxGraphics.fillCircle(mortarX1, mortarY, 2);
      this.fxGraphics.fillCircle(mortarX2, mortarY, 2);

      const step = stepTerraTelegraph(
        'mortar_charge',
        time,
        this.nextActionAt,
        cfg.BEAM_ACTIVE_MS
      );
      if (step.transitioned) {
        this.aiState = step.aiState;
        this.nextActionAt = step.nextActionAt;
      }
      return;
    }

    // 4b. Pattern B: Arcing Mortar Shells
    if (this.aiState === 'mortar') {
      if (time >= this.nextActionAt) {
        this.launchMortarShell(player, cameraScrollX);
        this.shotsRemaining -= 1;
        if (this.shotsRemaining > 0) {
          this.nextActionAt = time + (this.enraged ? 340 : 440);
        } else {
          this.enterIdle(time);
        }
      }
      return;
    }

    // 5. Pattern C1: Lower-Deck Plasma Cutter Charge (telegraph to climb scaffolding!)
    const emitterX = this.x - (hasRealBoss ? 60 : 42);
    const beamY = GAME_CONFIG.GROUND_Y - (hasRealBoss ? 27 : 24); // Aligned to lower laser eye lens

    if (this.aiState === 'beam_charge') {
      const pulse = Math.floor(time / 70) % 2 === 0;
      this.fxGraphics.lineStyle(pulse ? 2 : 1, pulse ? 0xfef08a : 0xef4444, 0.9);
      this.fxGraphics.lineBetween(cameraScrollX, beamY, emitterX, beamY);
      this.fxGraphics.fillStyle(0xef4444, 0.85);
      this.fxGraphics.fillCircle(emitterX, beamY, pulse ? 10 : 7);
      this.fxGraphics.fillStyle(0xffffff, 1);
      this.fxGraphics.fillCircle(emitterX, beamY, pulse ? 5 : 3);

      const step = stepTerraTelegraph(
        'beam_charge',
        time,
        this.nextActionAt,
        cfg.BEAM_ACTIVE_MS
      );
      if (step.transitioned) {
        this.aiState = step.aiState;
        this.nextActionAt = step.nextActionAt;
        this.bossCallbacks.onBeamFireStart();
      }
      return;
    }

    // 6. Pattern C2: Active Lower-Deck Plasma Cutter Beam
    if (this.aiState === 'beam_fire') {
      const beamTop = beamY - 12;
      const beamHeight = 24;
      const beamWidth = emitterX - cameraScrollX;

      this.fxGraphics.fillStyle(0xdc2626, 0.78);
      this.fxGraphics.fillRect(
        cameraScrollX,
        beamTop - 3,
        beamWidth,
        beamHeight + 6
      );
      this.fxGraphics.fillStyle(0xf97316, 0.92);
      this.fxGraphics.fillRect(cameraScrollX, beamTop, beamWidth, beamHeight);
      this.fxGraphics.fillStyle(0xfef08a, 1);
      this.fxGraphics.fillRect(cameraScrollX, beamY - 5, beamWidth, 10);
      this.fxGraphics.fillStyle(0xffffff, 1);
      this.fxGraphics.fillRect(cameraScrollX, beamY - 2, beamWidth, 4);
      this.fxGraphics.fillCircle(emitterX, beamY, 13);

      const pBody = player.body as Phaser.Physics.Arcade.Body;
      const beamBottom = beamTop + beamHeight;
      const overlapsX = pBody.right > cameraScrollX && pBody.left < emitterX;
      const overlapsY = pBody.bottom > beamTop && pBody.top < beamBottom;
      if (overlapsX && overlapsY && !player.isInvulnerable(time)) {
        this.bossCallbacks.onBeamHitPlayer(emitterX);
      }

      if (time >= this.nextActionAt) {
        this.enterIdle(time);
      }
    }
  }

  private startNextAttack(time: number): void {
    const cfg = ENEMY_CONFIG.TERRA_DREADNOUGHT;
    const selection = selectNextTerraAttack(
      time,
      this.attackCycleIndex,
      this.enraged,
      cfg.BEAM_CHARGE_MS
    );
    this.attackCycleIndex = selection.nextAttackCycleIndex;
    this.aiState = selection.aiState;
    this.nextActionAt = selection.nextActionAt;
    if (selection.shotsRemaining > 0) {
      this.shotsRemaining = selection.shotsRemaining;
    }
    if (selection.aiState === 'beam_charge') {
      this.bossCallbacks.onBeamChargeStart();
    }
  }

  private enterIdle(time: number): void {
    this.aiState = 'idle';
    this.nextActionAt = getTerraIdleNextActionAt(time, this.enraged);
  }

  private fireCannonSalvo(player: Player): void {
    const cfg = ENEMY_CONFIG.TERRA_DREADNOUGHT;
    const hasRealBoss = isRealAssetLoaded(ASSET_KEYS.BOSS1_BODY);
    const muzzleX = this.x - (hasRealBoss ? 44 : 56);
    const muzzleY =
      this.y -
      (hasRealBoss
        ? this.shotsRemaining % 2 === 0
          ? 60
          : 55
        : this.shotsRemaining % 2 === 0
          ? 74
          : 66);
    const targetY = player.getTorsoY();

    const rawAngle = Phaser.Math.Angle.Between(
      muzzleX,
      muzzleY,
      player.x,
      targetY
    );
    const minAngle = Math.PI - 0.34;
    const maxAngle = Math.PI + 0.34;
    const clampedAngle =
      rawAngle < 0
        ? Phaser.Math.Clamp(rawAngle + Math.PI * 2, minAngle, maxAngle)
        : Phaser.Math.Clamp(rawAngle, minAngle, maxAngle);

    this.callbacks.onFire({
      x: muzzleX,
      y: muzzleY,
      angleRad: clampedAngle,
      speed: cfg.CANNON_SPEED + (this.enraged ? 28 : 0),
      textureKey: TEXTURE_KEYS.ENEMY_HEAVY_BULLET,
    });
  }

  private launchMortarShell(player: Player, cameraScrollX: number): void {
    const cfg = ENEMY_CONFIG.TERRA_DREADNOUGHT;
    const hasRealBoss = isRealAssetLoaded(ASSET_KEYS.BOSS1_BODY);
    const launchX =
      this.x + (this.shotsRemaining % 2 === 0 ? -4 : hasRealBoss ? 12 : 18);
    const launchY = this.y - (hasRealBoss ? 82 : 114);

    const targetX = Phaser.Math.Clamp(
      player.x + Phaser.Math.Between(-36, 36),
      cameraScrollX + 26,
      this.x - 76
    );
    const flightTimeSec = 1.05;
    const vx = (targetX - launchX) / flightTimeSec;
    const targetY = GAME_CONFIG.GROUND_Y;
    const vy =
      (targetY -
        launchY -
        0.5 * cfg.MORTAR_GRAVITY * flightTimeSec * flightTimeSec) /
      flightTimeSec;

    this.bossCallbacks.onMortar({
      x: launchX,
      y: launchY,
      vx,
      vy,
      gravityY: cfg.MORTAR_GRAVITY,
    });
  }
}
