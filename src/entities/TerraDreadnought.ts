import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import { TERRA_PORTS, terraMount, bunkerEntry, ramOffset, hitsReactor } from '../systems/mineMath';
import { throwMetal } from '../systems/MineDecor';
import { soundManager } from '../systems/SoundManager';
import {
  DEPTHS,
  ENEMY_CONFIG,
  GAME_CONFIG,
  TEXTURE_KEYS,
} from '../config/constants';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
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
  onCritical: (x: number,y: number) => void;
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
  private turret?: Phaser.GameObjects.Image;
  private recoilAt = -Infinity;
  private recoilGun = 0;
  private mount = terraMount(0, 0, Infinity, false);
  private nextClank = 0;
  private lastCrit = -Infinity;
  private ramAt = -1;
  private ramPending = false;
  private coreOpen = false;
  private ramPhase: 'warning' | 'advancing' | 'braking' = 'warning';
  private chargeAt = 0;
  private entryAt = 0;

  constructor(
    scene: Phaser.Scene,
    y: number,
    callbacks: BossCallbacks
  ) {
    super(
      scene,
      ENEMY_CONFIG.TERRA_DREADNOUGHT.BUNKER_X,
      y,
      isRealAssetLoaded(ASSET_KEYS.MINE_TERRA) ? ASSET_KEYS.MINE_TERRA : TEXTURE_KEYS.BOSS_HULL,
      ENEMY_CONFIG.TERRA_DREADNOUGHT.HP,
      ENEMY_CONFIG.TERRA_DREADNOUGHT.SCORE,
      callbacks
    );

    this.bossCallbacks = callbacks;
    this.clampToCamera = false;
    this.setOrigin(0.5, 1);

    // The collision box covers both decks and the front plasma emitter.
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setImmovable(true);
    const hasTurret = isRealAssetLoaded(ASSET_KEYS.MINE_TURRET) && safePlay(this, ANIM_KEYS.TERRA_ROLL);
    const hasRealSprite = hasTurret || isRealAssetLoaded(ASSET_KEYS.BOSS1_BODY);
    applyAnchoredHitbox(
      this,
      hasRealSprite ? 124 : 118,
      hasRealSprite ? 90 : 114,
      'bottom'
    );

    this.facing = -1;
    if (hasTurret) {
      this.turret = scene.add.image(this.x, this.y - 116, ASSET_KEYS.MINE_TURRET, this.mount.frame)
        .setOrigin(0.5, 0).setDepth(DEPTHS.ENEMIES + 0.2);
    } else if (isRealAssetLoaded(ASSET_KEYS.BOSS1_BODY)) {
      this.setTexture(ASSET_KEYS.BOSS1_BODY);
    }
    this.fxGraphics = scene.add.graphics().setDepth(DEPTHS.FX + 1);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      this.turret?.destroy();
      if (this.fxGraphics.scene) {
        this.fxGraphics.destroy();
      }
    });
  }

  public isEnraged(): boolean {
    return this.enraged;
  }

  /** Transfer the actual gun assembly to the defeat sequence without resetting its pose. */
  public detachTurret(): Phaser.GameObjects.Image | undefined {
    const turret = this.turret;
    if (!turret) return undefined;
    this.turret = undefined;
    const center = turret.getCenter();
    return turret.clearTint().setOrigin(0.5).setPosition(center.x, center.y);
  }

  public clearTelegraphFx(): void {
    if (this.fxGraphics.scene) {
      this.fxGraphics.clear();
    }
  }

  public override takeDamage(amount: number, source: DamageSource): HitResult {
    if (this.aiState === 'entering') return 'ignored';

    const coreX = this.x + TERRA_PORTS.reactor.x;
    const coreY = this.y + TERRA_PORTS.reactor.y;
    const critical = this.coreOpen && hitsReactor(coreX, coreY, source);
    if (critical && this.lastCrit+500 < this.lastUpdate) {
      this.lastCrit = this.lastUpdate;
      this.bossCallbacks.onCritical(coreX, coreY);
    }
    const result = super.takeDamage(critical ? amount*2 : amount, source);
    if (result === 'damaged') {
      if (!this.enraged && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
        this.enraged = true;
        throwMetal(this.scene, coreX, coreY, 11);
        this.ramPending = true;
        if (this.turret) {
          safePlay(this, ANIM_KEYS.TERRA_BREACH);
        } else if (isRealAssetLoaded(ASSET_KEYS.BOSS1_BODY)) {
          this.baseTint = 0xffa8a8;
          this.setTint(this.baseTint);
        } else {
          this.setTexture(TEXTURE_KEYS.BOSS_HULL_DAMAGED);
        }
        this.bossCallbacks.onPhase2Triggered(coreX, coreY);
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
    this.entryAt = time;
    (this.body as Phaser.Physics.Arcade.Body).enable = false;
    this.rollOut(time);
  }

  private lastUpdate = 0;

  private rollOut(time: number): void {
    const cfg = ENEMY_CONFIG.TERRA_DREADNOUGHT;
    const pose = bunkerEntry(time - this.entryAt);
    // The gate interior is at BG_MID + 2 and the moving shutter at BG_MID + 3.
    const depth = pose.outside ? DEPTHS.ENEMIES : DEPTHS.BG_MID + 2.4;
    const tint = pose.brightness * 0x010101;
    this.anims.timeScale = 0.3 + pose.travel;
    this.x = cfg.BUNKER_X + (cfg.HOME_X - cfg.BUNKER_X) * pose.travel;
    this.y = GAME_CONFIG.GROUND_Y - pose.lift;
    this.setDepth(depth).setScale(pose.scale).setTint(tint);
    this.turret?.setPosition(this.x, this.y - 116 * pose.scale)
      .setScale(pose.scale).setDepth(depth + 0.2).setTint(tint);
    if (pose.outside && time >= this.nextClank) {
      this.nextClank = time + 185;
      soundManager.playMachinery('step');
      this.callbacks.onSmoke?.(this.x + 46 * pose.scale, this.y - 4);
    }
    if (!pose.done) return;
    this.clearTint();
    this.turret?.clearTint();
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.reset(this.x, this.y);
    body.enable = true;
    this.scene.cameras.main.shake(170, 0.007);
    for (const dx of [-51, -34, 34, 51]) this.callbacks.onSmoke?.(this.x + dx, this.y - 3);
    this.aiState = 'idle';
    this.nextActionAt = time + 900;
  }

  private animateHull(time: number, player: Player, rolling: boolean, reversing = false): void {
    this.anims.timeScale = rolling ? 1.25 : 1;
    this.y = GAME_CONFIG.GROUND_Y + (rolling ? Math.round(Math.sin(time/48)*1.4) : 0);
    this.coreOpen = this.enraged && this.ramAt < 0 &&
      (this.aiState === 'idle' || this.aiState === 'beam_charge' || this.aiState === 'beam_fire');
    if (this.turret) {
      const aim = Math.atan2(
        this.y + TERRA_PORTS.pivot.y - player.getTorsoY(),
        Math.max(30, this.x + TERRA_PORTS.pivot.x - player.x)
      );
      this.mount = terraMount(aim, this.recoilGun, time - this.recoilAt, this.enraged);
      this.turret.setPosition(this.x, this.y - 116).setFrame(this.mount.frame);
      if (this.tintFill) this.turret.setTintFill(0xffffff);
      else this.turret.clearTint();
      if (rolling) {
        if (reversing) this.anims.playReverse(ANIM_KEYS.TERRA_RAM, true);
        else safePlay(this, ANIM_KEYS.TERRA_RAM);
      } else if (this.enraged) {
        safePlay(this, this.coreOpen ? ANIM_KEYS.TERRA_ACTIVE : ANIM_KEYS.TERRA_BREACH);
      } else {
        safePlay(this, ANIM_KEYS.TERRA_IDLE);
      }
    }
    if ((rolling || this.enraged) && time >= this.nextClank) {
      this.nextClank = time + (rolling ? 140 : 310);
      this.callbacks.onSmoke?.(this.x+50, this.y-5);
      if (rolling) soundManager.playMachinery('step');
      for (let i=0;i<5;i++) {
        const x = this.x+Phaser.Math.Between(-47,52);
        this.fxGraphics.lineStyle(1,0xffb029).lineBetween(x,this.y-4,x+7,this.y-9);
      }
    }
  }

  private ram(time: number, player: Player): void {
    const age = time-this.ramAt;
    this.x = ENEMY_CONFIG.TERRA_DREADNOUGHT.HOME_X-ramOffset(age);
    const reversing = age >= 1930 && age < 3030;
    const advancing = age >= 920 && age < 1660;
    this.animateHull(time, player, advancing || reversing, reversing);
    if (age<920) {
      const x = this.x-63;
      const y = this.y-15;
      this.fxGraphics.lineStyle(20,0xef3215,0.09+age/8000).lineBetween(x,y,x-135,y);
      for (let i=0;i<4;i++) {
        const dx = x-((age*0.12+i*33)%132);
        this.fxGraphics.lineStyle(2,0xffda70).lineBetween(dx,y-5,dx-6,y).lineBetween(dx-6,y,dx,y+5);
      }
      this.fxGraphics.fillStyle(0xff3800,0.7).fillCircle(this.x + TERRA_PORTS.beam.x, this.y + TERRA_PORTS.beam.y, 6+age/95);
    } else if (advancing && this.ramPhase === 'warning') {
      this.ramPhase = 'advancing';
      soundManager.playTankRam();
    } else if (this.ramPhase !== 'braking' && age>=1660) {
      this.ramPhase = 'braking';
      soundManager.playMachinery('vent');
      this.scene.cameras.main.shake(180,0.009);
      for (let i=0;i<8;i++) this.callbacks.onSmoke?.(this.x-57,this.y-i*3);
    }
    if (age>=3030) {
      this.ramAt=-1;
      this.enterIdle(time);
    }
  }

  protected override updateAI(
    time: number,
    _delta: number,
    player: Player,
    cameraScrollX: number
  ): void {
    const cfg = ENEMY_CONFIG.TERRA_DREADNOUGHT;
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setVelocity(0, 0);
    this.fxGraphics.clear();
    if (this.aiState === 'entering') {
      this.rollOut(time);
      return;
    }
    this.y = GAME_CONFIG.GROUND_Y;

    if (player.getIsDead()) {
      return;
    }
    this.lastUpdate = time;
    if (this.ramAt >= 0) {
      this.ram(time, player);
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

    // Subtle mechanical engine vibration around HOME_X
    const rumbleOffset =
      this.aiState === 'beam_fire'
        ? Math.sin(time * 0.09) * 1.6
        : Math.sin(time * 0.025) * 0.7;
    this.x = cfg.HOME_X + rumbleOffset;
    this.animateHull(time,player,false);

    // 2. Idle pause before picking next attack pattern
    if (this.aiState === 'idle') {
      if (isActionDue(time, this.nextActionAt)) {
        this.startNextAttack(time);
      }
      return;
    }

    // 3a. Pattern A Telegraph: Twin Turret Charge Glow
    const hasRealBoss = isRealAssetLoaded(ASSET_KEYS.BOSS1_BODY);
    const [upper, lower] = this.mount.mouths;
    if (this.aiState === 'cannon_charge') {
      const pulse = Math.floor(time / 60) % 2 === 0;
      this.fxGraphics.fillStyle(0xf97316, pulse ? 0.9 : 0.45);
      this.fxGraphics.fillCircle(this.x + upper.x, this.y + upper.y, pulse ? 6 : 4);
      this.fxGraphics.fillCircle(this.x + lower.x, this.y + lower.y, pulse ? 6 : 4);
      this.fxGraphics.fillStyle(0xffffff, 1);
      this.fxGraphics.fillCircle(this.x + upper.x, this.y + upper.y, 2);
      this.fxGraphics.fillCircle(this.x + lower.x, this.y + lower.y, 2);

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
    if (this.aiState === 'mortar_charge') {
      const pulse = Math.floor(time / 65) % 2 === 0;
      for (const i of [0, 1]) {
        const port = this.mortarPort(i);
        this.fxGraphics.fillStyle(0xfbbf24, pulse ? 0.95 : 0.4).fillCircle(port.x, port.y, pulse ? 7 : 4);
        this.fxGraphics.fillStyle(0xffffff, 1).fillCircle(port.x, port.y, 2);
      }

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
    const emitterX = this.x + (this.turret ? TERRA_PORTS.beam.x : hasRealBoss ? -60 : -42);
    const beamY = GAME_CONFIG.GROUND_Y + (this.turret ? TERRA_PORTS.beam.y : hasRealBoss ? -27 : -24);

    if (this.aiState === 'beam_charge') {
      const pulse = Math.floor(time / 65) % 2 === 0;
      const heat = Phaser.Math.Clamp((time-this.chargeAt)/(this.nextActionAt-this.chargeAt),0,1);
      for (let r=12;r>=2;r-=2) {
        this.fxGraphics.lineStyle(r*2,0xf73119,0.036+heat*0.038)
          .lineBetween(cameraScrollX,beamY,emitterX,beamY);
      }
      this.fxGraphics.lineStyle(1, pulse ? 0xfef08a : 0xef4444, 0.74);
      this.fxGraphics.lineBetween(cameraScrollX, beamY, emitterX, beamY);
      this.fxGraphics.fillStyle(0xf97316, 0.85);
      this.fxGraphics.fillCircle(emitterX, beamY, 7 + heat*9);
      this.fxGraphics.fillStyle(0xfef08a).fillCircle(emitterX,beamY,4+heat*6);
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
    if (this.ramPending) {
      this.ramPending = false;
      this.ramAt=time;
      this.ramPhase = 'warning';
      soundManager.playMachinery('alarm');
      return;
    }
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
      this.chargeAt = time;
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
    const index = this.shotsRemaining % 2;
    this.recoilGun = index;
    this.recoilAt = this.lastUpdate;
    const mouth = this.mount.mouths[index];
    const muzzleX = this.x + (this.turret ? mouth.x : hasRealBoss ? -53 : -56);
    const muzzleY = this.y + (this.turret ? mouth.y : hasRealBoss ? -65 + index * 5 : -74);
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
      sound: 'cannon',
      x: muzzleX,
      y: muzzleY,
      angleRad: clampedAngle,
      speed: cfg.CANNON_SPEED + (this.enraged ? 28 : 0),
      textureKey: TEXTURE_KEYS.ENEMY_HEAVY_BULLET,
    });
  }

  private mortarPort(index: number): { x: number; y: number } {
    const port = TERRA_PORTS.mortars[index];
    if (this.turret) return { x: this.x + port.x, y: this.y + port.y };
    const original = isRealAssetLoaded(ASSET_KEYS.BOSS1_BODY);
    return { x: this.x + (index === 0 ? -4 : original ? 12 : 18), y: this.y - (original ? 82 : 114) };
  }

  private launchMortarShell(player: Player, cameraScrollX: number): void {
    const cfg = ENEMY_CONFIG.TERRA_DREADNOUGHT;
    const { x: launchX, y: launchY } = this.mortarPort(this.shotsRemaining % 2);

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
