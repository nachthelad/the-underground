import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS } from '../config/assets';
import { DEPTHS, ENEMY_CONFIG, GAME_CONFIG, TEXTURE_KEYS } from '../config/constants';
import { safePlay } from '../utils/spriteHelpers';
import { Enemy, type DamageSource, type EnemyCallbacks, type HitResult } from './Enemy';
import {
  BEAM_RADIUS,
  getLureColumns,
  planLeviathanAttack,
  touchesBeam,
  type BeamLane,
} from './leviathanPattern';
import type { Player } from './Player';

export interface LeviathanCallbacks extends EnemyCallbacks {
  onBeamChargeStart: () => void;
  onBeamFireStart: (beam: boolean, curtain: boolean) => void;
  onHazardHitPlayer: (fromX: number) => void;
  onCoreCritHit: (x: number, y: number) => void;
  onHpChanged: (hp: number, maxHp: number, enraged: boolean) => void;
  onPhase2Triggered: (x: number, y: number) => void;
}

const cfg = ENEMY_CONFIG.LEVIATHAN;
const intact = {
  swim: ANIM_KEYS.LEVIATHAN_SWIM,
  charge: ANIM_KEYS.LEVIATHAN_CHARGE,
  fire: ANIM_KEYS.LEVIATHAN_FIRE,
};
const breached = {
  swim: ANIM_KEYS.LEVIATHAN_DAMAGED_SWIM,
  charge: ANIM_KEYS.LEVIATHAN_DAMAGED_CHARGE,
  fire: ANIM_KEYS.LEVIATHAN_DAMAGED_FIRE,
};

export class Leviathan extends Enemy {
  public override dealsContactDamage = false;
  private readonly bossCallbacks: LeviathanCallbacks;
  private readonly left: number;
  private readonly fx: Phaser.GameObjects.Graphics;
  private enraged = false;
  private aiState: keyof typeof intact = 'swim';
  private stateStartedAt = 0;
  private turn = 0;
  private attack = planLeviathanAttack(0, false, GAME_CONFIG.GROUND_Y);
  private fromY = 143;
  private lanes: BeamLane[] = [];
  private fanAngles: number[] = [];
  private flashMs = 0;
  private nextSmokeAt = 0;

  constructor(scene: Phaser.Scene, arenaLeftX: number, callbacks: LeviathanCallbacks) {
    super(scene, arenaLeftX + GAME_CONFIG.WIDTH + 74, 143, ASSET_KEYS.LEVIATHAN,
      cfg.HP, cfg.SCORE, callbacks);
    this.bossCallbacks = callbacks;
    this.left = arenaLeftX;
    this.clampToCamera = false;
    // Only the plated hull and jaws collide. The tail, dorsal blades and lure
    // may brush past a swimmer without causing phantom contact damage.
    this.setOrigin(76 / 192, 90 / 152);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false).setImmovable(true);
    body.setSize(124, 84, false).setOffset(14, 48);
    body.updateFromGameObject();
    this.fx = scene.add.graphics().setDepth(DEPTHS.FX + 1);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.fx.destroy());
  }

  public isEnraged(): boolean {
    return this.enraged;
  }

  public clearTelegraphFx(): void {
    if (this.fx.scene) this.fx.clear();
  }

  public override takeDamage(amount: number, source: DamageSource): HitResult {
    if (!this.active || this.isDead) return 'ignored';
    const crit = this.aiState !== 'swim' &&
      Math.hypot(source.hitX - (this.x - 56), source.hitY - (this.y + 10)) <= 21;
    this.hp = Math.max(0, this.hp - (crit ? 2 * amount : amount));
    if (!this.hp) {
      this.isDead = true;
      this.clearTelegraphFx();
      this.clearTint();
      this.anims.stop();
      if (this.body) this.body.enable = false;
      this.bossCallbacks.onHpChanged(0, this.maxHp, this.enraged);
      // The scene owns the sinking wreck until the final chained explosion.
      this.callbacks.onKilled(this);
      return 'killed';
    }

    if (crit) this.bossCallbacks.onCoreCritHit(source.hitX, source.hitY);
    if (!this.enraged && this.hp <= this.maxHp / 2) {
      this.enraged = true;
      safePlay(this, breached[this.aiState]);
      this.bossCallbacks.onPhase2Triggered(this.x + 4, this.y - 17);
    }
    this.setTintFill(0xffffff);
    this.flashMs = 38;
    this.bossCallbacks.onHpChanged(this.hp, this.maxHp, this.enraged);
    return 'damaged';
  }

  protected override onActivated(time: number): void {
    this.enter('swim', time);
  }

  private enter(state: keyof typeof intact, time: number): void {
    this.aiState = state;
    this.stateStartedAt = time;
    safePlay(this, (this.enraged ? breached : intact)[state]);
  }

  protected override updateAI(time: number, delta: number, player: Player): void {
    this.fx.clear();
    if (player.getIsDead()) return;
    if (this.flashMs > 0) {
      this.flashMs -= delta;
      if (this.flashMs <= 0) this.clearTint();
    }
    if (this.enraged && time >= this.nextSmokeAt) {
      this.nextSmokeAt = time + 115;
      this.callbacks.onSmoke?.(this.x + 3, this.y - 18);
    }

    const elapsed = time - this.stateStartedAt;
    if (this.aiState === 'swim') {
      const progress = Math.min(1, elapsed / this.attack.swimMs);
      const arc = Math.sin(progress * Math.PI);
      const drift = this.turn === 0 ? 186 * (1 - progress) ** 3 : arc * (this.turn % 2 ? 16 : -13);
      this.x = Math.round(this.left + 368 + drift);
      const ease = progress * progress * (3 - 2 * progress);
      this.y = Math.round(Phaser.Math.Linear(this.fromY, this.attack.mouthY - 10, ease) - arc * 14);
      if (progress < 1) return;
      this.lockTargets(time, player);
    } else if (this.aiState === 'charge' && elapsed >= this.attack.chargeMs) {
      this.enter('fire', time);
      this.bossCallbacks.onBeamFireStart(this.attack.beam, this.attack.curtain);
      for (const angleRad of this.fanAngles) {
        this.callbacks.onFire({
          sound: 'orbFan',
          x: this.x - 56,
          y: this.attack.mouthY,
          angleRad,
          speed: this.attack.orbCount === 5 ? 164 : 148,
          textureKey: TEXTURE_KEYS.ENEMY_ORB,
        });
      }
    } else if (this.aiState === 'fire' && elapsed >= cfg.BEAM_ACTIVE_MS) {
      this.turn++;
      this.attack = planLeviathanAttack(this.turn, this.enraged, player.y);
      this.fromY = this.y;
      this.enter('swim', time);
      return;
    }

    if (this.aiState === 'charge') {
      this.drawCharge(time);
    } else {
      const body = player.body as Phaser.Physics.Arcade.Body;
      for (const lane of this.lanes) this.drawBeam(lane);
      this.chargeOrb(this.x - 56, this.attack.mouthY, 12);
      const contact = this.lanes.find((lane) => touchesBeam(lane, body));
      if (contact && !player.isInvulnerable(time)) {
        this.bossCallbacks.onHazardHitPlayer(contact.x);
      }
    }
  }

  private lockTargets(time: number, player: Player): void {
    this.dealsContactDamage = true;
    this.enter('charge', time);
    this.bossCallbacks.onBeamChargeStart();
    const { mouthY, curtain, beam, orbCount } = this.attack;
    const mouthX = this.x - 56;
    this.lanes = [];
    this.fanAngles = [];
    if (beam) {
      this.lanes.push({ x: mouthX, y: mouthY, vertical: false, length: mouthX - this.left });
    }
    if (curtain) {
      for (const x of getLureColumns(player.x, this.left, GAME_CONFIG.WIDTH)) {
        this.lanes.push({ x, y: 0, vertical: true, length: GAME_CONFIG.GROUND_Y });
      }
    }
    if (orbCount) {
      const aim = Math.atan2(player.getTorsoY() - mouthY, player.x - mouthX);
      for (let i = 0; i < orbCount; i++) {
        this.fanAngles.push(aim + (i - (orbCount - 1) / 2) * 0.42);
      }
    }
  }

  private chargeOrb(x: number, y: number, r: number): void {
    this.fx.fillStyle(0xf97316, 0.8).fillCircle(x, y, r);
    this.fx.fillStyle(0xfef08a).fillCircle(x, y, Math.round(r * 0.7));
    this.fx.fillStyle(0xffffff).fillCircle(x, y, Math.round(r * 0.4));
  }

  private drawCharge(time: number): void {
    const pulse = Math.floor(time / 65) % 2 === 0;
    const warning = pulse ? 0xfef08a : 0xef4444;
    const progress = (time - this.stateStartedAt) / this.attack.chargeMs;
    const diameter = 2 * BEAM_RADIUS;
    for (const { x, y, vertical, length } of this.lanes) {
      this.fx.fillStyle(0xdc2626, pulse ? 0.24 : 0.10);
      this.fx.lineStyle(pulse ? 2 : 1, warning, 0.91);
      if (vertical) {
        this.fx.fillRect(x - BEAM_RADIUS, y, diameter, length);
        for (const dx of [-BEAM_RADIUS, BEAM_RADIUS]) {
          this.fx.lineBetween(x + dx, length - 9, x + dx, length);
          this.fx.lineBetween(x + dx, length, x + dx * 1.6, length);
        }
        this.fx.fillStyle(warning).fillTriangle(x - 6, 40, x + 6, 40, x, 49);
        this.fx.lineStyle(1, 0xef4444, pulse ? 0.82 : 0.48).lineBetween(x, 49, x, length);
      } else {
        this.fx.fillRect(x - length, y - BEAM_RADIUS, length, diameter);
        for (const dy of [-BEAM_RADIUS, BEAM_RADIUS]) {
          this.fx.lineBetween(x - length, y + dy, x, y + dy);
        }
        this.fx.lineStyle(1, 0xef4444, 0.88).lineBetween(x - length, y, x, y);
      }
    }
    const mouthX = this.x - 56;
    const mouthY = this.attack.mouthY;
    const radius = 7 + Math.round(progress * 6) + (pulse ? 2 : 0);
    if (this.attack.curtain) {
      this.chargeOrb(this.x - 55, this.y - 54, radius + 2);
    }
    // Foreshadow the exact spread. Fire uses these same frozen angles.
    for (const angle of this.fanAngles) {
      const distance = 15 + progress * 20;
      this.chargeOrb(mouthX + Math.cos(angle) * distance,
        mouthY + Math.sin(angle) * distance, pulse ? 4 : 3);
    }
    this.chargeOrb(mouthX, mouthY, radius);
  }

  private drawBeam({ x, y, vertical, length }: BeamLane): void {
    const layer = (radius: number, color: number, alpha = 1): void => {
      this.fx.fillStyle(color, alpha);
      if (vertical) this.fx.fillRect(x - radius, y, 2 * radius, length);
      else this.fx.fillRect(x - length, y - radius, length, 2 * radius);
    };
    layer(BEAM_RADIUS + 3, 0xb91c1c, 0.68);
    layer(BEAM_RADIUS, 0xf97316);
    layer(5, 0xfef08a);
    layer(2, 0xffffff);
    if (vertical) this.chargeOrb(x, y + length, 10);
  }
}
