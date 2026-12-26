import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS, damagedWalkerKey, isRealAssetLoaded } from '../config/assets';
import {
  DEPTHS,
  ENEMY_CONFIG,
  GAME_CONFIG,
  TEXTURE_KEYS,
} from '../config/constants';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import { Enemy, type DamageSource, type HitResult, type EnemyCallbacks } from './Enemy';
import { throwMetal } from '../systems/MineDecor';
import { soundManager } from '../systems/SoundManager';
import type { Player } from './Player';

export interface MechWalkerOptions {
  industrial?: boolean;
  patrolMinX?: number;
  patrolMaxX?: number;
}

type MechState = 'stride' | 'telegraph' | 'burst' | 'stomp' | 'vent';

export class MechWalker extends Enemy {
  private readonly hpBar: Phaser.GameObjects.Graphics;
  private readonly patrolMinX: number | null;
  private readonly patrolMaxX: number | null;
  private readonly usesRealSheet: boolean;

  private aiState: MechState = 'stride';
  private strideDir: 1 | -1 = -1;
  private nextStrideFlipAt = 0;
  private nextActionAt = 0;
  private burstRemaining = 0;
  private nextSmokeAt = 0;
  private readonly industrial: boolean;
  private rounds = 0;
  private nextFootfall = 0;
  private nextVent = 0;
  private armorBroken = false;
  private shock?: Phaser.GameObjects.Sprite;
  private shockStart = 0;
  private shockDirection = 1;
  private shockOrigin = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    callbacks: EnemyCallbacks,
    options?: MechWalkerOptions
  ) {
    const usesRealSheet = isRealAssetLoaded(ASSET_KEYS.MECH_SHEET);
    super(
      scene,
      x,
      y,
      usesRealSheet ? ASSET_KEYS.MECH_SHEET : TEXTURE_KEYS.ENEMY_MECH_WALKER,
      ENEMY_CONFIG.MECH_WALKER.HP,
      ENEMY_CONFIG.MECH_WALKER.SCORE,
      callbacks
    );

    this.usesRealSheet = usesRealSheet;
    this.industrial = !!options?.industrial;
    this.patrolMinX = options?.patrolMinX ?? null;
    this.patrolMaxX = options?.patrolMaxX ?? null;

    this.setOrigin(0.5, 1);
    applyAnchoredHitbox(
      this,
      this.usesRealSheet ? 58 : 44,
      this.usesRealSheet ? 60 : 40,
      'bottom'
    );
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCollideWorldBounds(true);

    // Real sprite sheets face right by default; procedural placeholder faces left
    this.facing = -1;
    this.setFlipX(this.usesRealSheet);

    if (this.usesRealSheet) {
      this.playWalker(ANIM_KEYS.MECH_IDLE);
    }

    this.hpBar = scene.add.graphics().setDepth(DEPTHS.ENEMIES + 2);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      this.shock?.destroy();
      if (this.hpBar.scene) {
        this.hpBar.destroy();
      }
    });

    this.redrawHpBar();
  }

  protected override onActivated(time: number): void {
    this.aiState = 'stride';
    this.nextActionAt = time + 1100;
    this.nextStrideFlipAt = time + 1400;
  }

  private playWalker(key: string, ignoreIfPlaying = true): boolean {
    if (this.armorBroken && safePlay(this, damagedWalkerKey(key), ignoreIfPlaying)) return true;
    return safePlay(this, key, ignoreIfPlaying);
  }

  public override takeDamage(amount: number, source: DamageSource): HitResult {
    const result = super.takeDamage(this.aiState === 'vent' ? amount * 2 : amount, source);
    if (result === 'damaged' && this.industrial && this.hp <= this.maxHp/2 && !this.armorBroken) {
      this.armorBroken = true;
      const key = this.anims.currentAnim?.key;
      const frame = this.anims.currentFrame?.index ?? 1;
      if (key && this.anims.exists(damagedWalkerKey(key))) {
        // Phaser animation indices start at one. Keep the current foot planted.
        this.play({ key: damagedWalkerKey(key), startFrame: frame - 1 });
      }
      throwMetal(this.scene, this.x - this.facing * 17, this.y - 52, 6);
      soundManager.playExplosion(false);
    }
    return result;
  }

  public stun(time: number): void {
    this.shock?.destroy();
    this.shock = undefined;
    this.aiState = 'vent';
    this.setChargeTint(0);
    this.nextActionAt = time + 1880;
    this.setVelocityX(0);
    this.setScale(1);
    this.playWalker(ANIM_KEYS.MECH_IDLE);
    soundManager.playMachinery('vent');
  }

  private updateMachinery(time: number, player: Player): boolean {
    if (this.shock) {
      const age = time - this.shockStart;
      this.shock.x = this.shockOrigin + this.shockDirection * age * 0.174;
      const b = player.body as Phaser.Physics.Arcade.Body;
      if (age > 1640) {
        this.shock.destroy();
        this.shock = undefined;
      } else if (b.bottom > this.shock.y-7 && b.left<this.shock.x+15 && b.right>this.shock.x-15) {
        player.takeHit(time,this.shock.x);
      }
    }
    if (this.aiState === 'stride' && time>=this.nextFootfall) {
      this.nextFootfall = time+485;
      soundManager.playMachinery('step');
      this.scene.cameras.main.shake(80,0.002);
      for (let i=-1;i<=1;i++) this.callbacks.onSmoke?.(this.x+i*13,this.y-2);
    }
    if (this.aiState === 'vent') {
      if (time>=this.nextVent) {
        this.nextVent = time+90;
        for (const dx of [-18,18]) this.callbacks.onSmoke?.(this.x+dx,this.y-57);
      }
      if (time>=this.nextActionAt) {
        this.aiState = 'stride';
        this.nextActionAt = time+1250;
      }
      return true;
    }
    if (this.aiState !== 'stomp') return false;
    const f = Math.max(0,(this.nextActionAt-time)/820);
    const foot = this.x + this.facing*24;
    this.hpBar.fillStyle(0xff691c,0.7).fillCircle(foot,this.y-7,4+(1-f)*6);
    this.hpBar.lineStyle(1,Math.floor(time/65)%2?0xfef08a:0xef4444)
      .lineBetween(foot,this.y-4,foot+this.facing*76,this.y-4);
    if (time>=this.nextActionAt) {
      this.shockOrigin = foot;
      this.shockDirection = this.facing;
      this.shockStart = time;
      this.shock = this.scene.add.sprite(foot,this.y-9,ASSET_KEYS.MINE_SHOCK)
        .setDepth(DEPTHS.FX).setFlipX(this.flipX);
      safePlay(this.shock,ANIM_KEYS.MINE_SHOCK);
      this.scene.cameras.main.shake(150,0.009);
      soundManager.playAttack('stomp');
      this.aiState='stride';
      this.nextActionAt=time+1600;
    }
    return true;
  }

  protected override updateAI(
    time: number,
    _delta: number,
    player: Player,
    cameraScrollX: number
  ): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const cfg = ENEMY_CONFIG.MECH_WALKER;

    this.redrawHpBar();

    if (player.getIsDead()) {
      body.setVelocityX(0);
      if (this.usesRealSheet) {
        this.playWalker(ANIM_KEYS.MECH_IDLE);
      }
      return;
    }

    if (this.industrial && this.updateMachinery(time,player)) return;

    // Emit damage smoke puffs when below 50% HP
    if (
      this.hp <= this.maxHp * 0.5 &&
      this.callbacks.onSmoke &&
      time >= this.nextSmokeAt
    ) {
      this.nextSmokeAt = time + 190;
      this.callbacks.onSmoke(
        this.x + Phaser.Math.Between(-14, 14),
        this.y -
          (this.usesRealSheet
            ? Phaser.Math.Between(38, 62)
            : Phaser.Math.Between(24, 38))
      );
    }

    // Always face player when not mid-burst
    if (this.aiState !== 'burst') {
      this.facing = player.x >= this.x ? 1 : -1;
      // Real sprite sheets face right by default; procedural art faces left
      this.setFlipX(this.usesRealSheet ? this.facing === -1 : this.facing === 1);
    }

    const minX = this.patrolMinX ?? cameraScrollX + 180;
    const maxX = this.patrolMaxX ?? cameraScrollX + GAME_CONFIG.WIDTH - 46;

    // Ensure MechWalker walks cleanly into visible combat zone first
    if (this.x > maxX) {
      body.setVelocityX(-cfg.SPEED * 1.4);
      if (this.usesRealSheet) {
        if (!this.playWalker(ANIM_KEYS.MECH_WALK)) {
          this.playWalker(ANIM_KEYS.MECH_IDLE);
        }
      }
      return;
    }

    if (this.aiState === 'stride') {
      if (this.x <= minX) {
        this.strideDir = 1;
        this.nextStrideFlipAt = time + 1300;
      } else if (this.x >= maxX - 4) {
        this.strideDir = -1;
        this.nextStrideFlipAt = time + 1300;
      } else if (time >= this.nextStrideFlipAt) {
        this.strideDir = this.strideDir === 1 ? -1 : 1;
        this.nextStrideFlipAt = time + 1300;
      }

      body.setVelocityX(this.strideDir * cfg.SPEED);
      if (this.usesRealSheet) {
        if (!this.playWalker(ANIM_KEYS.MECH_WALK)) {
          this.playWalker(ANIM_KEYS.MECH_IDLE);
        }
      }

      if (time >= this.nextActionAt) {
        this.aiState = 'telegraph';
        this.nextActionAt = time + cfg.TELEGRAPH_MS;
        body.setVelocityX(0);
        if (this.usesRealSheet) {
          this.playWalker(ANIM_KEYS.MECH_TELEGRAPH);
        } else {
          this.setTexture(TEXTURE_KEYS.ENEMY_MECH_WALKER_TELEGRAPH);
        }
      }
      return;
    }

    if (this.aiState === 'telegraph') {
      body.setVelocityX(0);
      if (this.industrial) {
        const heat = 1-(this.nextActionAt-time)/cfg.TELEGRAPH_MS;
        for (const dy of [-38,-43]) {
          this.hpBar.fillStyle(0xff4716,0.66).fillCircle(this.x+this.facing*38,this.y+dy,3+heat*4);
          this.hpBar.fillStyle(0xfffab6).fillCircle(this.x+this.facing*38,this.y+dy,1+heat*2);
        }
      }
      const blink = Math.floor(time / 65) % 2 === 0;
      if (this.usesRealSheet) {
        if (!this.playWalker(ANIM_KEYS.MECH_TELEGRAPH)) {
          if (blink) {
            this.setTint(0xff6b6b);
          } else {
            this.restoreBaseTint();
          }
        }
      } else {
        this.setTexture(
          blink
            ? TEXTURE_KEYS.ENEMY_MECH_WALKER_TELEGRAPH
            : TEXTURE_KEYS.ENEMY_MECH_WALKER
        );
      }

      if (time >= this.nextActionAt) {
        this.aiState = 'burst';
        this.burstRemaining = cfg.BURST_COUNT;
        if (this.usesRealSheet) {
          this.restoreBaseTint();
        } else {
          this.setTexture(TEXTURE_KEYS.ENEMY_MECH_WALKER);
        }
        this.fireCannonRound(time);
      }
      return;
    }

    // Burst state
    body.setVelocityX(0);
    if (time >= this.nextActionAt) {
      if (this.burstRemaining > 0) {
        this.fireCannonRound(time);
      } else if (this.industrial) {
        if (++this.rounds % 2 === 0) this.stun(time);
        else {
          this.aiState = 'stomp';
          this.nextActionAt = time + 820;
          if (!this.playWalker(ANIM_KEYS.MINE_STOMP)) this.playWalker(ANIM_KEYS.MECH_WALK);
          soundManager.playBossLaserCharge();
        }
      } else {
        this.aiState = 'stride';
        this.nextActionAt = time + cfg.BURST_COOLDOWN_MS;
      }
    }
  }

  private fireCannonRound(time: number): void {
    const cfg = ENEMY_CONFIG.MECH_WALKER;
    const muzzleX = this.x + this.facing * (this.usesRealSheet ? 39 : 26);
    const barrelOffset = this.usesRealSheet
      ? this.burstRemaining % 2 === 0
        ? -38
        : -43
      : this.burstRemaining % 2 === 0
        ? -24
        : -28;
    const muzzleY = this.y + barrelOffset;
    const baseAngle = this.facing === 1 ? 0 : Math.PI;
    // Subtle vertical spread across the 3-round frontal burst
    const spreadDeg =
      this.burstRemaining === 2 ? 0 : this.burstRemaining === 3 ? -3 : 3;
    const angleRad = baseAngle + Phaser.Math.DegToRad(spreadDeg);

    this.callbacks.onFire({
      sound: 'walker',
      x: muzzleX,
      y: muzzleY,
      angleRad,
      speed: cfg.BULLET_SPEED,
      textureKey: TEXTURE_KEYS.ENEMY_HEAVY_BULLET,
    });

    if (this.usesRealSheet) {
      if (!this.playWalker(ANIM_KEYS.MECH_SHOOT, false)) {
        this.playWalker(ANIM_KEYS.MECH_IDLE);
      }
    }

    this.burstRemaining -= 1;
    this.nextActionAt =
      this.burstRemaining > 0
        ? time + cfg.BURST_INTERVAL_MS
        : time + (this.industrial ? 490 : cfg.BURST_COOLDOWN_MS);
  }

  private redrawHpBar(): void {
    this.hpBar.clear();
    if (this.isDead || !this.active) return;

    const barW = 44;
    const barH = 4;
    const x = Math.round(this.x - barW / 2);
    const y = Math.round(this.y - (this.usesRealSheet ? 74 : 52));
    const ratio = Phaser.Math.Clamp(this.hp / this.maxHp, 0, 1);

    this.hpBar.fillStyle(0x090b10, 0.9);
    this.hpBar.fillRect(x - 1, y - 1, barW + 2, barH + 2);

    const fillColor =
      this.aiState === 'vent' ? 0x67e8f9 : ratio > 0.5 ? 0x22c55e : ratio > 0.25 ? 0xf59e0b : 0xef4444;
    this.hpBar.fillStyle(fillColor, 1);
    this.hpBar.fillRect(x, y, Math.ceil(barW * ratio), barH);
  }
}
