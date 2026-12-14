import Phaser from 'phaser';
import { ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import {
  DEPTHS,
  ENEMY_CONFIG,
  TEXTURE_KEYS,
} from '../config/constants';
import { applyAnchoredHitbox } from '../utils/spriteHelpers';
import {
  Enemy,
  type DamageSource,
  type EnemyCallbacks,
  type HitResult,
} from './Enemy';
import type { Player } from './Player';

export interface VulcanProjectileRequest {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravityY: number;
  textureKey: string;
  rotateToVelocity: boolean;
  blastRadius: number;
  withSmoke?: boolean;
  passThroughPlatforms?: boolean;
}

export interface VulcanBossCallbacks extends EnemyCallbacks {
  onVolleyProjectile: (req: VulcanProjectileRequest) => void;
  onClawSlam: () => void;
  onBeamChargeStart: () => void;
  onBeamFireStart: () => void;
  onHazardHitPlayer: (fromX: number) => void;
  onCoreCritHit: (x: number, y: number) => void;
  onHpChanged: (hp: number, maxHp: number, enraged: boolean) => void;
  onPhase2Triggered: (x: number, y: number) => void;
  onRiseSplash: (x: number, y: number) => void;
}

type VulcanState =
  | 'emerging'
  | 'idle'
  | 'claw_charge'
  | 'claw_sweep'
  | 'claw_retract'
  | 'fusion_charge'
  | 'fusion_fireballs'
  | 'fusion_beam'
  | 'missile_charge'
  | 'missile_salvo';

export class VulcanBoss extends Enemy {
  private readonly bossCallbacks: VulcanBossCallbacks;
  private readonly fxGraphics: Phaser.GameObjects.Graphics;
  private readonly armSprite: Phaser.GameObjects.TileSprite | null;
  private readonly clawSprite: Phaser.GameObjects.Image | null;

  private aiState: VulcanState = 'emerging';
  private enraged = false;
  private stateStartedAt = 0;
  private nextActionAt = 0;
  private shotsRemaining = 0;
  private attackCycleIndex = 0;
  private fusionUseBeamNext = false;

  private targetBandY = 192;
  private clawSweepHitOnce = false;
  private missileTargets: number[] = [];
  private nextSmokeAt = 0;
  private nextRiseSplashAt = 0;

  constructor(scene: Phaser.Scene, callbacks: VulcanBossCallbacks) {
    const cfg = ENEMY_CONFIG.VULCAN_BOSS;
    super(
      scene,
      cfg.HOME_X,
      cfg.SUBMERGED_Y,
      TEXTURE_KEYS.VULCAN_HULL,
      cfg.HP,
      cfg.SCORE,
      callbacks
    );

    this.bossCallbacks = callbacks;
    this.clampToCamera = false;
    this.setOrigin(0.5, 1);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setImmovable(true);
    applyAnchoredHitbox(this, 112, 118, 'bottom', 4);

    this.facing = -1;
    this.fxGraphics = scene.add.graphics().setDepth(DEPTHS.FX + 1);

    const hasRealClaw =
      isRealAssetLoaded(ASSET_KEYS.BOSS2_CLAW) &&
      isRealAssetLoaded(ASSET_KEYS.BOSS2_ARM);
    if (hasRealClaw) {
      this.armSprite = scene.add
        .tileSprite(this.x - 50, this.y - 55, 20, 12, ASSET_KEYS.BOSS2_ARM)
        .setOrigin(0, 0.5)
        .setDepth(DEPTHS.ENEMIES + 1);
      this.clawSprite = scene.add
        .image(this.x - 68, this.y - 56, ASSET_KEYS.BOSS2_CLAW)
        .setOrigin(0.78, 0.5)
        .setDepth(DEPTHS.ENEMIES + 2);
    } else {
      this.armSprite = null;
      this.clawSprite = null;
    }

    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      if (this.fxGraphics.scene) {
        this.fxGraphics.destroy();
      }
      if (this.armSprite?.scene) {
        this.armSprite.destroy();
      }
      if (this.clawSprite?.scene) {
        this.clawSprite.destroy();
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
    if (this.isDead) {
      this.armSprite?.setVisible(false);
      this.clawSprite?.setVisible(false);
    }
  }

  public override takeDamage(amount: number, source: DamageSource): HitResult {
    if (this.isDead || !this.active) {
      return 'ignored';
    }

    const cfg = ENEMY_CONFIG.VULCAN_BOSS;
    // Ignore hits while still fully submerged below lava surface
    if (this.aiState === 'emerging' && this.y > cfg.HOME_Y + 56) {
      return 'ignored';
    }

    // Bonus weakpoint damage when hitting the central Fusion Reactor Core
    const hasRealBoss = isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY);
    const coreX = this.x + (hasRealBoss ? 10 : -11);
    const coreY = this.y - (hasRealBoss ? 61 : 63);
    const distToCore = Phaser.Math.Distance.Between(
      source.hitX,
      source.hitY,
      coreX,
      coreY
    );
    const isCoreHit = distToCore <= 24;
    const finalDamage = isCoreHit ? Math.ceil(amount * 1.5) : amount;

    this.hp -= finalDamage;

    if (this.hp <= 0) {
      this.hp = 0;
      this.isDead = true;
      this.clearTelegraphFx();
      const body = this.body as Phaser.Physics.Arcade.Body | null;
      if (body) {
        body.enable = false;
      }
      this.bossCallbacks.onHpChanged(0, this.maxHp, this.enraged);
      // Do NOT destroy immediately; GameScene plays the sinking-into-lava death sequence
      this.callbacks.onKilled(this);
      return 'killed';
    }

    if (isCoreHit) {
      this.bossCallbacks.onCoreCritHit(source.hitX, source.hitY);
    }

    if (!this.enraged && this.hp <= this.maxHp * 0.5) {
      this.enraged = true;
      if (isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY)) {
        this.baseTint = 0xffb399;
        this.setTint(this.baseTint);
      } else {
        this.setTexture(TEXTURE_KEYS.VULCAN_HULL_DAMAGED);
      }
      this.bossCallbacks.onPhase2Triggered(coreX, coreY);
    }

    this.bossCallbacks.onHpChanged(this.hp, this.maxHp, this.enraged);

    // Damage flash
    this.setTintFill(isCoreHit ? 0xfef08a : 0xffffff);
    this.scene.time.delayedCall(65, () => {
      if (this.active && !this.isDead) {
        this.restoreBaseTint();
      }
    });

    return 'damaged';
  }

  protected override onActivated(time: number): void {
    this.aiState = 'emerging';
    this.stateStartedAt = time;
    this.nextActionAt = time + 1200;
  }

  protected override updateAI(
    time: number,
    delta: number,
    player: Player,
    cameraScrollX: number
  ): void {
    const cfg = ENEMY_CONFIG.VULCAN_BOSS;
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setVelocity(0, 0);
    this.fxGraphics.clear();

    if (player.getIsDead()) {
      this.drawIdleClaw(time);
      return;
    }

    // Smoke & ember plumes in Overdrive Phase 2
    if (this.enraged && this.callbacks.onSmoke && time >= this.nextSmokeAt) {
      this.nextSmokeAt = time + 140;
      this.callbacks.onSmoke(
        this.x + Phaser.Math.Between(-34, 34),
        this.y - Phaser.Math.Between(48, 112)
      );
    }

    // 0. Dramatic emergence from the molten lava lake
    if (this.aiState === 'emerging') {
      this.y = Math.max(cfg.HOME_Y, this.y - cfg.RISE_SPEED * (delta / 1000));
      this.x = cfg.HOME_X + Math.sin(time * 0.06) * 1.4;
      if (time >= this.nextRiseSplashAt) {
        this.nextRiseSplashAt = time + 160;
        this.bossCallbacks.onRiseSplash(
          this.x + Phaser.Math.Between(-42, 42),
          248
        );
      }
      this.drawIdleClaw(time);

      if (this.y <= cfg.HOME_Y) {
        this.y = cfg.HOME_Y;
        this.x = cfg.HOME_X;
        this.aiState = 'idle';
        this.stateStartedAt = time;
        this.nextActionAt = time + 850;
      }
      return;
    }

    // Subtle volcanic hovering/bobbing & rumble in the lava
    const bobY = Math.sin(time * 0.004) * 3.5;
    const rumbleX =
      this.aiState === 'fusion_beam' || this.aiState === 'claw_sweep'
        ? Math.sin(time * 0.09) * 1.8
        : Math.sin(time * 0.025) * 0.6;
    this.x = cfg.HOME_X + rumbleX;
    this.y = cfg.HOME_Y + bobY;

    // 1. Idle between patterns
    if (this.aiState === 'idle') {
      this.drawIdleClaw(time);
      if (time >= this.nextActionAt) {
        this.startNextAttack(time, player, cameraScrollX);
      }
      return;
    }

    // 2a. Pattern 1 Telegraph: Hydraulic Claw Raise + Danger Lane
    if (this.aiState === 'claw_charge') {
      const dur = Math.max(1, this.nextActionAt - this.stateStartedAt);
      const t = Phaser.Math.Clamp((time - this.stateStartedAt) / dur, 0, 1);
      const pulse = Math.floor(time / 65) % 2 === 0;

      // Danger band across targeted elevation
      const laneLeft = cameraScrollX + 12;
      const laneRight = this.x - 54;
      this.fxGraphics.fillStyle(0xdc2626, pulse ? 0.24 : 0.1);
      this.fxGraphics.fillRect(
        laneLeft,
        this.targetBandY - 14,
        laneRight - laneLeft,
        28
      );
      this.fxGraphics.lineStyle(
        pulse ? 2 : 1,
        pulse ? 0xfef08a : 0xf97316,
        0.92
      );
      this.fxGraphics.lineBetween(
        laneLeft,
        this.targetBandY - 14,
        laneRight,
        this.targetBandY - 14
      );
      this.fxGraphics.lineBetween(
        laneLeft,
        this.targetBandY + 14,
        laneRight,
        this.targetBandY + 14
      );

      // Raised coiled hydraulic claw telegraphing slam height
      const clawX = this.x - 58 + t * 10;
      const clawY = Phaser.Math.Linear(this.y - 74, this.targetBandY - 18, t);
      this.drawHydraulicClaw(clawX, clawY, true, pulse);

      if (time >= this.nextActionAt) {
        this.aiState = 'claw_sweep';
        this.stateStartedAt = time;
        this.nextActionAt =
          time + (this.enraged ? cfg.CLAW_SWEEP_MS - 80 : cfg.CLAW_SWEEP_MS);
        this.clawSweepHitOnce = false;
        this.bossCallbacks.onClawSlam();
      }
      return;
    }

    // 2b. Pattern 1 Active: Hydraulic Claw Slam & Sweep
    if (this.aiState === 'claw_sweep') {
      const dur = Math.max(1, this.nextActionAt - this.stateStartedAt);
      const t = Phaser.Math.Clamp((time - this.stateStartedAt) / dur, 0, 1);
      // Fast snap-out across the platform tier, hold briefly
      const reach = Math.sin(Math.min(1, t * 1.45) * (Math.PI / 2));
      const minX = cameraScrollX + 24;
      const startX = this.x - 56;
      const clawX = Phaser.Math.Linear(startX, minX, reach);
      const clawY = this.targetBandY;

      this.drawHydraulicClaw(clawX, clawY, true, true);

      // Fiery shockwave arc behind claw
      this.fxGraphics.fillStyle(0xf97316, 0.35);
      this.fxGraphics.fillRect(clawX, clawY - 11, startX - clawX, 22);

      // Damage check along active hydraulic arm & pincer
      const pBody = player.body as Phaser.Physics.Arcade.Body;
      const hitLeft = clawX - 14;
      const hitRight = startX + 8;
      const hitTop = clawY - 13;
      const hitBottom = clawY + 13;
      const overlaps =
        pBody.right > hitLeft &&
        pBody.left < hitRight &&
        pBody.bottom > hitTop &&
        pBody.top < hitBottom;

      if (overlaps && !player.isInvulnerable(time) && !this.clawSweepHitOnce) {
        this.clawSweepHitOnce = true;
        this.bossCallbacks.onHazardHitPlayer(this.x);
      }

      if (time >= this.nextActionAt) {
        this.aiState = 'claw_retract';
        this.stateStartedAt = time;
        this.nextActionAt = time + 280;
      }
      return;
    }

    // 2c. Pattern 1 Retract
    if (this.aiState === 'claw_retract') {
      const dur = Math.max(1, this.nextActionAt - this.stateStartedAt);
      const t = Phaser.Math.Clamp((time - this.stateStartedAt) / dur, 0, 1);
      const clawX = Phaser.Math.Linear(cameraScrollX + 24, this.x - 62, t);
      const clawY = Phaser.Math.Linear(this.targetBandY, this.y - 68, t);
      this.drawHydraulicClaw(clawX, clawY, false, false);

      if (time >= this.nextActionAt) {
        this.enterIdle(time);
      }
      return;
    }

    // Always draw idle claw during Fusion Core & Missile patterns
    this.drawIdleClaw(time);

    const hasRealBoss = isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY);
    const coreX = this.x + (hasRealBoss ? 10 : -11);
    const coreY = this.y - (hasRealBoss ? 61 : 63);

    // 3a. Pattern 2 Telegraph: Fusion Reactor Core Charge
    if (this.aiState === 'fusion_charge') {
      const pulse = Math.floor(time / 65) % 2 === 0;
      this.fxGraphics.fillStyle(0xf97316, pulse ? 0.9 : 0.5);
      this.fxGraphics.fillCircle(coreX, coreY, pulse ? 20 : 14);
      this.fxGraphics.fillStyle(0xfef08a, 1);
      this.fxGraphics.fillCircle(coreX, coreY, pulse ? 12 : 8);
      this.fxGraphics.fillStyle(0xffffff, 1);
      this.fxGraphics.fillCircle(coreX, coreY, pulse ? 6 : 4);

      if (this.fusionUseBeamNext) {
        // Horizontal laser sightline telegraph at targetBandY
        this.fxGraphics.lineStyle(
          pulse ? 2 : 1,
          pulse ? 0xfef08a : 0xef4444,
          0.95
        );
        this.fxGraphics.lineBetween(
          cameraScrollX,
          this.targetBandY,
          coreX,
          this.targetBandY
        );
        this.fxGraphics.lineStyle(1, 0xf97316, 0.7);
        this.fxGraphics.lineBetween(coreX, coreY, coreX - 24, this.targetBandY);
      }

      if (time >= this.nextActionAt) {
        if (this.fusionUseBeamNext) {
          this.aiState = 'fusion_beam';
          this.stateStartedAt = time;
          this.nextActionAt = time + cfg.BEAM_ACTIVE_MS;
          this.bossCallbacks.onBeamFireStart();
        } else {
          this.aiState = 'fusion_fireballs';
          this.stateStartedAt = time;
          this.shotsRemaining = this.enraged ? 4 : 3;
          this.nextActionAt = time;
        }
        this.fusionUseBeamNext = !this.fusionUseBeamNext;
      }
      return;
    }

    // 3b. Pattern 2A: Parabolic Fusion Fireball Volley
    if (this.aiState === 'fusion_fireballs') {
      this.fxGraphics.fillStyle(0xf97316, 0.75);
      this.fxGraphics.fillCircle(coreX, coreY, 14);
      this.fxGraphics.fillStyle(0xfef08a, 1);
      this.fxGraphics.fillCircle(coreX, coreY, 7);

      if (time >= this.nextActionAt) {
        this.launchFusionFireball(player, cameraScrollX);
        this.shotsRemaining -= 1;
        if (this.shotsRemaining > 0) {
          this.nextActionAt = time + (this.enraged ? 240 : 320);
        } else {
          this.enterIdle(time);
        }
      }
      return;
    }

    // 3c. Pattern 2B: Horizontal Thermal Fusion Beam
    if (this.aiState === 'fusion_beam') {
      const beamY = this.targetBandY;
      const beamTop = beamY - 12;
      const beamHeight = 24;
      const emitterX = coreX - 18;
      const beamWidth = emitterX - cameraScrollX;

      // Energy conduit from chest core to beam emitter
      this.fxGraphics.fillStyle(0xf97316, 0.9);
      this.fxGraphics.fillCircle(coreX, coreY, 14);
      this.fxGraphics.lineStyle(6, 0xf97316, 0.9);
      this.fxGraphics.lineBetween(coreX, coreY, emitterX, beamY);

      // Layered thermal beam across arena
      this.fxGraphics.fillStyle(0xb91c1c, 0.78);
      this.fxGraphics.fillRect(
        cameraScrollX,
        beamTop - 3,
        beamWidth,
        beamHeight + 6
      );
      this.fxGraphics.fillStyle(0xf97316, 0.94);
      this.fxGraphics.fillRect(cameraScrollX, beamTop, beamWidth, beamHeight);
      this.fxGraphics.fillStyle(0xfef08a, 1);
      this.fxGraphics.fillRect(cameraScrollX, beamY - 5, beamWidth, 10);
      this.fxGraphics.fillStyle(0xffffff, 1);
      this.fxGraphics.fillRect(cameraScrollX, beamY - 2, beamWidth, 4);
      this.fxGraphics.fillCircle(emitterX, beamY, 13);

      const pBody = player.body as Phaser.Physics.Arcade.Body;
      const overlapsX = pBody.right > cameraScrollX && pBody.left < emitterX;
      const overlapsY =
        pBody.bottom > beamTop && pBody.top < beamTop + beamHeight;
      if (overlapsX && overlapsY && !player.isInvulnerable(time)) {
        this.bossCallbacks.onHazardHitPlayer(emitterX);
      }

      if (time >= this.nextActionAt) {
        this.enterIdle(time);
      }
      return;
    }

    // 4a. Pattern 3 Telegraph: Upper Shoulder Missile Pods + Sky Reticles
    if (this.aiState === 'missile_charge') {
      const pulse = Math.floor(time / 65) % 2 === 0;
      const pod1X = this.x - (hasRealBoss ? 25 : 12);
      const pod2X = this.x + (hasRealBoss ? 5 : 24);
      const podY = this.y - (hasRealBoss ? 114 : 124);

      this.fxGraphics.fillStyle(0xef4444, pulse ? 0.95 : 0.45);
      this.fxGraphics.fillCircle(pod1X, podY, pulse ? 8 : 5);
      this.fxGraphics.fillCircle(pod2X, podY, pulse ? 8 : 5);
      this.fxGraphics.fillStyle(0xfef08a, 1);
      this.fxGraphics.fillCircle(pod1X, podY, 3);
      this.fxGraphics.fillCircle(pod2X, podY, 3);

      // Draw downward drop reticles all the way to the lava surface (missiles pierce platforms!)
      for (const tx of this.missileTargets) {
        this.fxGraphics.fillStyle(pulse ? 0xfef08a : 0xef4444, 0.9);
        this.fxGraphics.fillTriangle(tx - 5, 34, tx + 5, 34, tx, 42);
        this.fxGraphics.lineStyle(1, 0xef4444, pulse ? 0.55 : 0.22);
        this.fxGraphics.lineBetween(tx, 42, tx, 240);
      }

      if (time >= this.nextActionAt) {
        this.aiState = 'missile_salvo';
        this.stateStartedAt = time;
        this.shotsRemaining = this.missileTargets.length;
        this.nextActionAt = time;
      }
      return;
    }

    // 4b. Pattern 3 Active: Rain Missiles onto Platforms
    if (this.aiState === 'missile_salvo') {
      const remainingTargets = this.missileTargets.slice(
        this.missileTargets.length - this.shotsRemaining
      );
      for (const tx of remainingTargets) {
        this.fxGraphics.fillStyle(0xef4444, 0.75);
        this.fxGraphics.fillTriangle(tx - 4, 34, tx + 4, 34, tx, 40);
        this.fxGraphics.lineStyle(1, 0xef4444, 0.24);
        this.fxGraphics.lineBetween(tx, 40, tx, 240);
      }

      if (time >= this.nextActionAt) {
        const idx = this.missileTargets.length - this.shotsRemaining;
        const targetX = this.missileTargets[idx] ?? cameraScrollX + 120;
        this.launchBarrageMissile(targetX, idx);
        this.shotsRemaining -= 1;
        if (this.shotsRemaining > 0) {
          this.nextActionAt = time + (this.enraged ? 185 : 240);
        } else {
          this.enterIdle(time);
        }
      }
    }
  }

  private startNextAttack(
    time: number,
    player: Player,
    cameraScrollX: number
  ): void {
    const cfg = ENEMY_CONFIG.VULCAN_BOSS;
    const cycle: Array<'claw_charge' | 'fusion_charge' | 'missile_charge'> = [
      'claw_charge',
      'fusion_charge',
      'missile_charge',
    ];
    const next = cycle[this.attackCycleIndex % cycle.length];
    this.attackCycleIndex += 1;
    this.stateStartedAt = time;

    // Choose height tier matching player's elevation so player must reposition vertically
    const playerOnUpperTier = player.y <= 168;
    this.targetBandY = playerOnUpperTier ? 136 : 192;

    if (next === 'claw_charge') {
      this.aiState = 'claw_charge';
      this.nextActionAt =
        time + (this.enraged ? cfg.CLAW_CHARGE_MS - 140 : cfg.CLAW_CHARGE_MS);
    } else if (next === 'fusion_charge') {
      this.aiState = 'fusion_charge';
      this.nextActionAt =
        time +
        (this.enraged ? cfg.FUSION_CHARGE_MS - 150 : cfg.FUSION_CHARGE_MS);
      this.bossCallbacks.onBeamChargeStart();
    } else {
      this.aiState = 'missile_charge';
      const count = this.enraged ? 5 : 3;
      const leftBound = cameraScrollX + 34;
      const rightBound = cameraScrollX + 252;
      this.missileTargets = [];
      for (let i = 0; i < count; i++) {
        if (i === 0) {
          this.missileTargets.push(
            Phaser.Math.Clamp(player.x, leftBound, rightBound)
          );
        } else {
          const frac = i / count;
          const base = Phaser.Math.Linear(leftBound, rightBound, frac);
          const jitter = Phaser.Math.Between(-18, 18);
          this.missileTargets.push(
            Phaser.Math.Clamp(base + jitter, leftBound, rightBound)
          );
        }
      }
      this.nextActionAt =
        time +
        (this.enraged ? cfg.MISSILE_CHARGE_MS - 110 : cfg.MISSILE_CHARGE_MS);
    }
  }

  private enterIdle(time: number): void {
    this.aiState = 'idle';
    this.stateStartedAt = time;
    this.nextActionAt = time + (this.enraged ? 720 : 1120);
  }

  private launchFusionFireball(player: Player, cameraScrollX: number): void {
    const cfg = ENEMY_CONFIG.VULCAN_BOSS;
    const hasRealBoss = isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY);
    const launchX = this.x + (hasRealBoss ? 4 : -16);
    const launchY = this.y - (hasRealBoss ? 61 : 63);

    const spreadOffset = (this.shotsRemaining - 2) * 34;
    const targetX = Phaser.Math.Clamp(
      player.x + spreadOffset + Phaser.Math.Between(-18, 18),
      cameraScrollX + 26,
      this.x - 84
    );
    const targetY = player.y <= 168 ? 148 : 204;
    const flightTimeSec = 0.92;
    const vx = (targetX - launchX) / flightTimeSec;
    const vy =
      (targetY -
        launchY -
        0.5 * cfg.FIREBALL_GRAVITY * flightTimeSec * flightTimeSec) /
      flightTimeSec;

    this.bossCallbacks.onVolleyProjectile({
      x: launchX,
      y: launchY,
      vx,
      vy,
      gravityY: cfg.FIREBALL_GRAVITY,
      textureKey: TEXTURE_KEYS.VULCAN_FIREBALL,
      rotateToVelocity: false,
      blastRadius: 24,
      withSmoke: false,
    });
  }

  private launchBarrageMissile(targetX: number, index: number): void {
    const cfg = ENEMY_CONFIG.VULCAN_BOSS;
    const hasRealBoss = isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY);
    const launchX =
      this.x +
      (index % 2 === 0 ? (hasRealBoss ? -25 : -12) : hasRealBoss ? 5 : 24);
    const launchY = this.y - (hasRealBoss ? 114 : 124);

    const targetY = 204;
    const flightTimeSec = 1.18;
    const vx = (targetX - launchX) / flightTimeSec;
    const vy =
      (targetY -
        launchY -
        0.5 * cfg.MISSILE_GRAVITY * flightTimeSec * flightTimeSec) /
      flightTimeSec;

    this.bossCallbacks.onVolleyProjectile({
      x: launchX,
      y: launchY,
      vx,
      vy,
      gravityY: cfg.MISSILE_GRAVITY,
      textureKey: TEXTURE_KEYS.VULCAN_MISSILE,
      rotateToVelocity: true,
      blastRadius: 26,
      withSmoke: true,
      passThroughPlatforms: true,
    });
  }

  private drawIdleClaw(time: number): void {
    const swayX = Math.sin(time * 0.005) * 4;
    const swayY = Math.cos(time * 0.005) * 3;
    const hasRealBoss = isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY);
    this.drawHydraulicClaw(
      this.x - (hasRealBoss ? 68 : 62) + swayX,
      this.y - (hasRealBoss ? 56 : 68) + swayY,
      false,
      false
    );
  }

  private drawHydraulicClaw(
    tipX: number,
    tipY: number,
    heated: boolean,
    pulse: boolean
  ): void {
    const hasRealBoss = isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY);
    const shoulderX = this.x - (hasRealBoss ? 50 : 46);
    const shoulderY = this.y - (hasRealBoss ? 55 : 74);

    if (this.armSprite && this.clawSprite) {
      const wristX = tipX + 6;
      const wristY = tipY;
      const dx = wristX - shoulderX;
      const dy = wristY - shoulderY;
      const dist = Math.max(4, Math.hypot(dx, dy));
      const angle = Math.atan2(dy, dx);

      this.armSprite
        .setVisible(true)
        .setPosition(shoulderX, shoulderY)
        .setRotation(angle)
        .setSize(dist, 12);

      this.clawSprite.setVisible(true).setPosition(wristX, wristY);

      if (heated) {
        const tint = pulse ? 0xffe49e : 0xff9b54;
        this.armSprite.setTint(tint);
        this.clawSprite.setTint(tint);
      } else {
        this.armSprite.clearTint();
        this.clawSprite.clearTint();
      }
      return;
    }

    // Procedural fallback when vulcan_claw.png / vulcan_arm.png are not loaded
    this.fxGraphics.lineStyle(8, 0x1c1110, 1);
    this.fxGraphics.lineBetween(shoulderX, shoulderY, tipX + 8, tipY);
    this.fxGraphics.lineStyle(4, heated ? 0xea580c : 0x64748b, 1);
    this.fxGraphics.lineBetween(shoulderX, shoulderY, tipX + 8, tipY);

    this.fxGraphics.fillStyle(0x2d1d1c, 1);
    this.fxGraphics.fillRect(tipX - 2, tipY - 10, 16, 20);
    this.fxGraphics.fillStyle(heated && pulse ? 0xfef08a : 0xf97316, 1);
    this.fxGraphics.fillRect(tipX + 2, tipY - 6, 8, 12);

    const jawColor = heated ? (pulse ? 0xfef08a : 0xf97316) : 0x94a3b8;
    this.fxGraphics.fillStyle(jawColor, 1);
    this.fxGraphics.fillTriangle(
      tipX,
      tipY - 11,
      tipX - 20,
      tipY - 6,
      tipX - 6,
      tipY - 2
    );
    this.fxGraphics.fillTriangle(
      tipX,
      tipY + 11,
      tipX - 20,
      tipY + 6,
      tipX - 6,
      tipY + 2
    );
  }
}
