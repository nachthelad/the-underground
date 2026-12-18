import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import {
  DEPTHS,
  ENEMY_CONFIG,
  TEXTURE_KEYS,
} from '../config/constants';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import {
  Enemy,
  type DamageSource,
  type EnemyCallbacks,
  type HitResult,
} from './Enemy';
import type { Player } from './Player';
import {
  VULCAN_BANDS,
  VULCAN_PORTS,
  planVulcanAttack,
  safeKnockbackFromX,
  touchesVulcanBand,
  vulcanCoreHit,
  type VulcanAttackPlan,
} from './vulcanPattern';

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
  public override readonly dealsContactDamage = false;

  private readonly bossCallbacks: VulcanBossCallbacks;
  private readonly fxGraphics: Phaser.GameObjects.Graphics;
  private readonly armSprite: Phaser.GameObjects.TileSprite | null;
  private readonly clawSprite: Phaser.GameObjects.Sprite | null;
  private readonly lavaSurges: Phaser.GameObjects.Sprite[] = [];
  private readonly usesAnimatedHull: boolean;
  private readonly usesAnimatedClaw: boolean;

  private aiState: VulcanState = 'emerging';
  private enraged = false;
  private stateStartedAt = 0;
  private nextActionAt = 0;
  private shotsRemaining = 0;
  private attackCycleIndex = 0;
  private activePlan: VulcanAttackPlan | null = null;

  private clawSweepHitOnce = false;
  private nextSmokeAt = 0;
  private nextRiseSplashAt = 0;

  constructor(scene: Phaser.Scene, callbacks: VulcanBossCallbacks) {
    const cfg = ENEMY_CONFIG.VULCAN_BOSS;
    const usesAnimatedHull = isRealAssetLoaded(ASSET_KEYS.VULCAN_SHEET);
    super(
      scene,
      cfg.HOME_X,
      cfg.SUBMERGED_Y,
      usesAnimatedHull ? ASSET_KEYS.VULCAN_SHEET : TEXTURE_KEYS.VULCAN_HULL,
      cfg.HP,
      cfg.SCORE,
      callbacks
    );

    this.bossCallbacks = callbacks;
    this.usesAnimatedHull = usesAnimatedHull;
    this.usesAnimatedClaw = isRealAssetLoaded(ASSET_KEYS.VULCAN_CLAW_SHEET);
    this.clampToCamera = false;
    this.setOrigin(0.5, 1);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setImmovable(true);
    // Tight chassis hitbox excluding upper decorative missile racks
    applyAnchoredHitbox(this, 108, 114, 'bottom', 4);

    this.facing = -1;
    this.fxGraphics = scene.add.graphics().setDepth(DEPTHS.FX + 1);

    if (this.usesAnimatedHull) {
      safePlay(this, ANIM_KEYS.VULCAN_IDLE);
    }

    const hasRealArm = isRealAssetLoaded(ASSET_KEYS.BOSS2_ARM);
    const hasClawArt =
      this.usesAnimatedClaw || isRealAssetLoaded(ASSET_KEYS.BOSS2_CLAW);
    if (hasRealArm && hasClawArt) {
      this.armSprite = scene.add
        .tileSprite(
          this.x + VULCAN_PORTS.shoulder.x,
          this.y + VULCAN_PORTS.shoulder.y,
          20,
          12,
          ASSET_KEYS.BOSS2_ARM
        )
        .setOrigin(0, 0.5)
        .setDepth(DEPTHS.ENEMIES + 1);
      this.clawSprite = scene.add
        .sprite(
          this.x - 68,
          this.y + VULCAN_PORTS.shoulder.y - 1,
          this.usesAnimatedClaw
            ? ASSET_KEYS.VULCAN_CLAW_SHEET
            : ASSET_KEYS.BOSS2_CLAW
        )
        .setOrigin(0.78, 0.5)
        .setDepth(DEPTHS.ENEMIES + 2);
      if (this.usesAnimatedClaw) {
        safePlay(this.clawSprite, ANIM_KEYS.VULCAN_CLAW_IDLE);
      }
    } else {
      this.armSprite = null;
      this.clawSprite = null;
    }

    // Animated lava surge crests around Vulcan's waterline (emerges & sinks cleanly)
    for (const dx of [-36, 0, 36]) {
      const surge = scene.add
        .sprite(cfg.HOME_X + dx, 250, ASSET_KEYS.FOUNDRY_LAVA_SURGE)
        .setOrigin(0.5, 0.72)
        .setDepth(DEPTHS.LAVA_FRONT + 1)
        .setAlpha(0.92);
      safePlay(surge, ANIM_KEYS.FOUNDRY_LAVA_SURGE);
      this.lavaSurges.push(surge);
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
      for (const surge of this.lavaSurges) {
        if (surge.scene) surge.destroy();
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
    // Ignore hits while still submerged below the lava surface
    if (this.aiState === 'emerging' && this.y > cfg.HOME_Y + 56) {
      return 'ignored';
    }

    // Precision weak-point x2 crits on the central Fusion Reactor Core
    const hasRealBoss =
      this.usesAnimatedHull || isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY);
    const coreX = this.x + (hasRealBoss ? VULCAN_PORTS.core.x : -11);
    const coreY = this.y + (hasRealBoss ? VULCAN_PORTS.core.y : -63);
    const isCoreHit = vulcanCoreHit(coreX, coreY, source, 22);
    const finalDamage = isCoreHit ? amount * 2 : amount;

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
      // Do NOT destroy immediately; GameScene plays the sinking-into-lava finale
      this.callbacks.onKilled(this);
      return 'killed';
    }

    if (isCoreHit) {
      this.bossCallbacks.onCoreCritHit(coreX, coreY);
    }

    if (!this.enraged && this.hp <= this.maxHp * 0.5) {
      this.enraged = true;
      if (this.usesAnimatedHull) {
        // Subtle molten overdrive sheen preserving full breached armor plate detail
        this.baseTint = 0xffd2be;
        this.setTint(this.baseTint);
        this.syncHullAnim();
      } else if (isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY)) {
        this.baseTint = 0xffb399;
        this.setTint(this.baseTint);
      } else {
        this.setTexture(TEXTURE_KEYS.VULCAN_HULL_DAMAGED);
      }
      this.bossCallbacks.onPhase2Triggered(coreX, coreY);
    }

    this.bossCallbacks.onHpChanged(this.hp, this.maxHp, this.enraged);

    return 'damaged';
  }

  protected override onActivated(time: number): void {
    this.aiState = 'emerging';
    this.stateStartedAt = time;
    this.nextActionAt = time + 1200;
  }

  private syncHullAnim(): void {
    if (!this.usesAnimatedHull) return;
    const charging =
      this.aiState === 'fusion_charge' ||
      this.aiState === 'missile_charge' ||
      this.aiState === 'claw_charge';
    const firing =
      this.aiState === 'fusion_beam' ||
      this.aiState === 'fusion_fireballs' ||
      this.aiState === 'missile_salvo' ||
      this.aiState === 'claw_sweep';

    const key = this.enraged
      ? firing
        ? ANIM_KEYS.VULCAN_DAMAGED_FIRE
        : charging
          ? ANIM_KEYS.VULCAN_DAMAGED_CHARGE
          : ANIM_KEYS.VULCAN_DAMAGED_IDLE
      : firing
        ? ANIM_KEYS.VULCAN_FIRE
        : charging
          ? ANIM_KEYS.VULCAN_CHARGE
          : ANIM_KEYS.VULCAN_IDLE;
    safePlay(this, key);
  }

  private setClawPose(pose: 'idle' | 'open' | 'clamp'): void {
    if (!this.clawSprite || !this.usesAnimatedClaw) return;
    const key =
      pose === 'open'
        ? ANIM_KEYS.VULCAN_CLAW_OPEN
        : pose === 'clamp'
          ? ANIM_KEYS.VULCAN_CLAW_CLAMP
          : ANIM_KEYS.VULCAN_CLAW_IDLE;
    safePlay(this.clawSprite, key);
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
    this.syncHullAnim();

    // Update waterline surge splashes around Vulcan's skirt
    const surgeScale = this.aiState === 'emerging' ? 1.18 : 0.85;
    this.lavaSurges.forEach((surge, idx) => {
      surge.setPosition(
        this.x + (idx - 1) * 36,
        249 + Math.round(Math.sin(time * 0.008 + idx) * 1.5)
      );
      surge.setScale(surgeScale, this.aiState === 'emerging' ? 1.15 : 0.72);
    });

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

    const plan = this.activePlan;
    if (!plan) {
      this.enterIdle(time);
      return;
    }

    const hasRealBoss =
      this.usesAnimatedHull || isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY);
    const coreX = this.x + (hasRealBoss ? VULCAN_PORTS.core.x : -11);
    const coreY = this.y + (hasRealBoss ? VULCAN_PORTS.core.y : -63);

    // 2a. Pattern 1 Telegraph: Hydraulic Claw Raise + Danger Corridor
    if (this.aiState === 'claw_charge') {
      const dur = Math.max(1, this.nextActionAt - this.stateStartedAt);
      const t = Phaser.Math.Clamp((time - this.stateStartedAt) / dur, 0, 1);
      const pulse = Math.floor(time / 65) % 2 === 0;
      const bandY = plan.targetBandY;
      const halfH = VULCAN_BANDS.clawHalfH;

      const laneLeft = cameraScrollX + 12;
      const laneRight = this.x - 54;
      this.fxGraphics.fillStyle(0xdc2626, pulse ? 0.24 : 0.1);
      this.fxGraphics.fillRect(
        laneLeft,
        bandY - halfH,
        laneRight - laneLeft,
        halfH * 2
      );
      this.fxGraphics.lineStyle(
        pulse ? 2 : 1,
        pulse ? 0xfef08a : 0xef4444,
        0.92
      );
      this.fxGraphics.lineBetween(laneLeft, bandY - halfH, laneRight, bandY - halfH);
      this.fxGraphics.lineBetween(laneLeft, bandY + halfH, laneRight, bandY + halfH);

      const clawX = this.x - 58 + t * 10;
      const clawY = Phaser.Math.Linear(this.y - 74, bandY - 14, t);
      this.setClawPose('open');
      this.drawHydraulicClaw(clawX, clawY, true, pulse);

      if (time >= this.nextActionAt) {
        this.aiState = 'claw_sweep';
        this.stateStartedAt = time;
        this.nextActionAt = time + plan.activeMs;
        this.clawSweepHitOnce = false;
        this.bossCallbacks.onClawSlam();
      }
      return;
    }

    // 2b. Pattern 1 Active: Hydraulic Claw Slam & Sweep
    if (this.aiState === 'claw_sweep') {
      const dur = Math.max(1, this.nextActionAt - this.stateStartedAt);
      const t = Phaser.Math.Clamp((time - this.stateStartedAt) / dur, 0, 1);
      const reach = Math.sin(Math.min(1, t * 1.45) * (Math.PI / 2));
      const minX = cameraScrollX + 24;
      const startX = this.x - 56;
      const clawX = Phaser.Math.Linear(startX, minX, reach);
      const clawY = plan.targetBandY;

      this.setClawPose('clamp');
      this.drawHydraulicClaw(clawX, clawY, true, true);

      // Fiery shockwave arc behind claw
      this.fxGraphics.fillStyle(0xf97316, 0.32);
      this.fxGraphics.fillRect(clawX, clawY - 10, startX - clawX, 20);

      const pBody = player.body as Phaser.Physics.Arcade.Body;
      const overlaps = touchesVulcanBand(
        clawY,
        VULCAN_BANDS.clawHalfH,
        clawX - 14,
        startX + 8,
        pBody
      );

      if (overlaps && !player.isInvulnerable(time) && !this.clawSweepHitOnce) {
        this.clawSweepHitOnce = true;
        const safeFromX = safeKnockbackFromX(player.x, player.y, this.x);
        this.bossCallbacks.onHazardHitPlayer(safeFromX);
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
      const clawY = Phaser.Math.Linear(plan.targetBandY, this.y - 68, t);
      this.setClawPose('idle');
      this.drawHydraulicClaw(clawX, clawY, false, false);

      if (time >= this.nextActionAt) {
        this.enterIdle(time);
      }
      return;
    }

    // Idle claw during Fusion Core & Missile patterns
    this.drawIdleClaw(time);

    // 3a. Pattern 2 Telegraph: Fusion Reactor Core Charge (immutable plan!)
    if (this.aiState === 'fusion_charge') {
      const pulse = Math.floor(time / 65) % 2 === 0;
      this.fxGraphics.fillStyle(0xf97316, pulse ? 0.9 : 0.48);
      this.fxGraphics.fillCircle(coreX, coreY, pulse ? 20 : 14);
      this.fxGraphics.fillStyle(0xfef08a, 1);
      this.fxGraphics.fillCircle(coreX, coreY, pulse ? 12 : 8);
      this.fxGraphics.fillStyle(0xffffff, 1);
      this.fxGraphics.fillCircle(coreX, coreY, pulse ? 6 : 4);

      if (plan.kind === 'fusion_beam') {
        const bandY = plan.targetBandY;
        const halfH = VULCAN_BANDS.beamHalfH;
        const emitterX = coreX - 18;
        this.fxGraphics.fillStyle(0xdc2626, pulse ? 0.22 : 0.1);
        this.fxGraphics.fillRect(
          cameraScrollX,
          bandY - halfH,
          emitterX - cameraScrollX,
          halfH * 2
        );
        this.fxGraphics.lineStyle(
          pulse ? 2 : 1,
          pulse ? 0xfef08a : 0xef4444,
          0.95
        );
        this.fxGraphics.lineBetween(cameraScrollX, bandY - halfH, emitterX, bandY - halfH);
        this.fxGraphics.lineBetween(cameraScrollX, bandY + halfH, emitterX, bandY + halfH);
        this.fxGraphics.lineBetween(cameraScrollX, bandY, emitterX, bandY);
        this.fxGraphics.lineStyle(1, 0xf97316, 0.8);
        this.fxGraphics.lineBetween(coreX, coreY, emitterX, bandY);
      } else {
        // Pre-telegraph committed fireball landing columns
        this.drawDropReticles(plan.targetsX, plan.targetDeckY, pulse);
      }

      if (time >= this.nextActionAt) {
        if (plan.kind === 'fusion_beam') {
          this.aiState = 'fusion_beam';
          this.stateStartedAt = time;
          this.nextActionAt = time + plan.activeMs;
          this.bossCallbacks.onBeamFireStart();
        } else {
          this.aiState = 'fusion_fireballs';
          this.stateStartedAt = time;
          this.shotsRemaining = plan.targetsX.length;
          this.nextActionAt = time;
        }
      }
      return;
    }

    // 3b. Pattern 2A: Parabolic Fusion Fireball Volley (committed targets!)
    if (this.aiState === 'fusion_fireballs') {
      const pulse = Math.floor(time / 65) % 2 === 0;
      this.fxGraphics.fillStyle(0xf97316, 0.75);
      this.fxGraphics.fillCircle(coreX, coreY, 14);
      this.fxGraphics.fillStyle(0xfef08a, 1);
      this.fxGraphics.fillCircle(coreX, coreY, 7);

      const remainingTargets = plan.targetsX.slice(
        plan.targetsX.length - this.shotsRemaining
      );
      this.drawDropReticles(remainingTargets, plan.targetDeckY, pulse);

      if (time >= this.nextActionAt) {
        const idx = plan.targetsX.length - this.shotsRemaining;
        const targetX = plan.targetsX[idx] ?? cameraScrollX + 120;
        this.launchFusionFireball(targetX, plan.targetDeckY);
        this.shotsRemaining -= 1;
        if (this.shotsRemaining > 0) {
          this.nextActionAt = time + plan.shotIntervalMs;
        } else {
          this.enterIdle(time);
        }
      }
      return;
    }

    // 3c. Pattern 2B: Horizontal Thermal Fusion Beam
    if (this.aiState === 'fusion_beam') {
      const beamY = plan.targetBandY;
      const halfH = VULCAN_BANDS.beamHalfH;
      const beamTop = beamY - halfH;
      const beamHeight = halfH * 2;
      const emitterX = coreX - 18;
      const beamWidth = emitterX - cameraScrollX;

      this.fxGraphics.fillStyle(0xf97316, 0.9);
      this.fxGraphics.fillCircle(coreX, coreY, 14);
      this.fxGraphics.lineStyle(6, 0xf97316, 0.9);
      this.fxGraphics.lineBetween(coreX, coreY, emitterX, beamY);

      this.fxGraphics.fillStyle(0xb91c1c, 0.8);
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
      this.fxGraphics.fillCircle(emitterX, beamY, 12);

      const pBody = player.body as Phaser.Physics.Arcade.Body;
      if (
        touchesVulcanBand(beamY, halfH, cameraScrollX, emitterX, pBody) &&
        !player.isInvulnerable(time)
      ) {
        const safeFromX = safeKnockbackFromX(player.x, player.y, emitterX);
        this.bossCallbacks.onHazardHitPlayer(safeFromX);
      }

      if (time >= this.nextActionAt) {
        this.enterIdle(time);
      }
      return;
    }

    // 4a. Pattern 3 Telegraph: Shoulder Missile Pods + Sky Reticles
    if (this.aiState === 'missile_charge') {
      const pulse = Math.floor(time / 65) % 2 === 0;
      const pod1X = this.x + (hasRealBoss ? VULCAN_PORTS.pods[0].x : -12);
      const pod2X = this.x + (hasRealBoss ? VULCAN_PORTS.pods[1].x : 24);
      const podY = this.y + (hasRealBoss ? VULCAN_PORTS.pods[0].y : -124);

      this.fxGraphics.fillStyle(0xef4444, pulse ? 0.95 : 0.45);
      this.fxGraphics.fillCircle(pod1X, podY, pulse ? 8 : 5);
      this.fxGraphics.fillCircle(pod2X, podY, pulse ? 8 : 5);
      this.fxGraphics.fillStyle(0xfef08a, 1);
      this.fxGraphics.fillCircle(pod1X, podY, 3);
      this.fxGraphics.fillCircle(pod2X, podY, 3);

      this.drawDropReticles(plan.targetsX, plan.targetDeckY, pulse);

      if (time >= this.nextActionAt) {
        this.aiState = 'missile_salvo';
        this.stateStartedAt = time;
        this.shotsRemaining = plan.targetsX.length;
        this.nextActionAt = time;
      }
      return;
    }

    // 4b. Pattern 3 Active: Rain Missiles onto Committed Columns
    if (this.aiState === 'missile_salvo') {
      const pulse = Math.floor(time / 65) % 2 === 0;
      const remainingTargets = plan.targetsX.slice(
        plan.targetsX.length - this.shotsRemaining
      );
      this.drawDropReticles(remainingTargets, plan.targetDeckY, pulse);

      if (time >= this.nextActionAt) {
        const idx = plan.targetsX.length - this.shotsRemaining;
        const targetX = plan.targetsX[idx] ?? cameraScrollX + 120;
        this.launchBarrageMissile(targetX, idx);
        this.shotsRemaining -= 1;
        if (this.shotsRemaining > 0) {
          this.nextActionAt = time + plan.shotIntervalMs;
        } else {
          this.enterIdle(time);
        }
      }
    }
  }

  /** Neo Geo downward triangle reticle + laser sightline + deck impact boundary ticks. */
  private drawDropReticles(
    targetsX: ReadonlyArray<number>,
    deckY: number,
    pulse: boolean
  ): void {
    for (const tx of targetsX) {
      this.fxGraphics.fillStyle(pulse ? 0xfef08a : 0xef4444, 0.94);
      this.fxGraphics.fillTriangle(tx - 5, 34, tx + 5, 34, tx, 42);
      this.fxGraphics.lineStyle(1, 0xef4444, pulse ? 0.58 : 0.24);
      this.fxGraphics.lineBetween(tx, 42, tx, deckY);
      // Crisp impact boundary ticks at exact deck elevation
      this.fxGraphics.lineStyle(2, pulse ? 0xfef08a : 0xf97316, 0.9);
      this.fxGraphics.lineBetween(tx - 10, deckY - 1, tx + 10, deckY - 1);
      this.fxGraphics.lineBetween(tx - 10, deckY - 5, tx - 10, deckY + 1);
      this.fxGraphics.lineBetween(tx + 10, deckY - 5, tx + 10, deckY + 1);
    }
  }

  private startNextAttack(
    time: number,
    player: Player,
    cameraScrollX: number
  ): void {
    const plan = planVulcanAttack(
      this.attackCycleIndex,
      this.enraged,
      player.x,
      player.y,
      cameraScrollX
    );
    this.attackCycleIndex += 1;
    this.activePlan = plan;
    this.stateStartedAt = time;
    this.nextActionAt = time + plan.chargeMs;

    if (plan.kind === 'claw') {
      this.aiState = 'claw_charge';
    } else if (plan.kind === 'fusion_beam' || plan.kind === 'fusion_fireballs') {
      this.aiState = 'fusion_charge';
      this.bossCallbacks.onBeamChargeStart();
    } else {
      this.aiState = 'missile_charge';
    }
  }

  private enterIdle(time: number): void {
    this.aiState = 'idle';
    this.activePlan = null;
    this.stateStartedAt = time;
    this.nextActionAt = time + (this.enraged ? 740 : 1120);
  }

  private launchFusionFireball(targetX: number, targetY: number): void {
    const cfg = ENEMY_CONFIG.VULCAN_BOSS;
    const hasRealBoss =
      this.usesAnimatedHull || isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY);
    const launchX = this.x + (hasRealBoss ? 4 : -16);
    const launchY = this.y + (hasRealBoss ? VULCAN_PORTS.core.y : -63);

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
      blastRadius: VULCAN_BANDS.fireballBlastRadius,
      withSmoke: false,
    });
  }

  private launchBarrageMissile(targetX: number, index: number): void {
    const cfg = ENEMY_CONFIG.VULCAN_BOSS;
    const hasRealBoss =
      this.usesAnimatedHull || isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY);
    const pod = VULCAN_PORTS.pods[index % 2];
    const launchX =
      this.x + (hasRealBoss ? pod.x : index % 2 === 0 ? -12 : 24);
    const launchY = this.y + (hasRealBoss ? pod.y : -124);

    const targetY = 204;
    const flightTimeSec = 1.14;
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
      blastRadius: VULCAN_BANDS.missileBlastRadius,
      withSmoke: true,
      passThroughPlatforms: true,
    });
  }

  private drawIdleClaw(time: number): void {
    const swayX = Math.sin(time * 0.005) * 4;
    const swayY = Math.cos(time * 0.005) * 3;
    const hasRealBoss =
      this.usesAnimatedHull || isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY);
    this.setClawPose('idle');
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
    const hasRealBoss =
      this.usesAnimatedHull || isRealAssetLoaded(ASSET_KEYS.BOSS2_BODY);
    const shoulderX = this.x + (hasRealBoss ? VULCAN_PORTS.shoulder.x : -46);
    const shoulderY = this.y + (hasRealBoss ? VULCAN_PORTS.shoulder.y : -74);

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

    // Procedural fallback when claw/arm sprites are unavailable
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
