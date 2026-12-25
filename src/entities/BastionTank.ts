import Phaser from 'phaser';
import { ANIM_KEYS as A, ASSET_KEYS } from '../config/assets';
import { STAGE_5 } from '../config/citadel';
import { DEPTHS, ENEMY_CONFIG, GAME_CONFIG, TEXTURE_KEYS } from '../config/constants';
import { charge, markImpact } from '../systems/CitadelDecor';
import { soundManager } from '../systems/SoundManager';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import { Enemy, type DamageSource, type EnemyCallbacks, type HitResult } from './Enemy';
import {
  GUN_HEIGHT,
  HULL_HALF_WIDTH,
  roundsDue,
  BLAST,
  FAN,
  HOME,
  STOP,
  phaseFor,
  planAttack,
  ramOffset,
  shieldBlocks,
  type Attack,
} from './citadelPattern';
import type { Player } from './Player';

const poses = {
  1: [A.S5_BASTION_1_IDLE, A.S5_BASTION_1_CHARGE, A.S5_BASTION_1_OPEN],
  2: [A.S5_BASTION_2_IDLE, A.S5_BASTION_2_CHARGE, A.S5_BASTION_2_OPEN],
  3: [A.S5_BASTION_3_IDLE, A.S5_BASTION_3_CHARGE, A.S5_BASTION_3_OPEN],
};
const floor = GAME_CONFIG.GROUND_Y;
const left = STAGE_5.boss.arenaLeftX;
const cfg = ENEMY_CONFIG.BASTION;

interface Hooks extends EnemyCallbacks {
  hpChanged(hp: number, max: number, angry: boolean): void;
  summon(): void;
  critical(x: number, y: number): void;
  blast(x: number, y: number): void;
}

export class BastionTank extends Enemy {
  public override dealsContactDamage = false;
  private readonly fx: Phaser.GameObjects.Graphics;
  private attack?: Attack;
  private started = 0;
  private index = 0;
  private fired = false;
  private impacted = false;
  private rounds = 0;
  private nextSmoke = 0;
  private readonly shell: Phaser.GameObjects.Image;
  private open = false;
  private entered = false;
  private now = 0;
  private nextCrit = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly hooks: Hooks,
  ) {
    super(scene, left + 570, floor, ASSET_KEYS.S5_BASTION, cfg.HP, cfg.SCORE, hooks);
    this.clampToCamera = false;
    this.setOrigin(0.5, 1);
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    applyAnchoredHitbox(this, HULL_HALF_WIDTH * 2, 75);
    this.shell = scene.add
      .image(0, 0, ASSET_KEYS.S5_SHELL)
      .setDepth(DEPTHS.PROJECTILES)
      .setVisible(false);
    this.once('destroy', () => this.shell.destroy());
    this.fx = scene.add.graphics().setDepth(DEPTHS.PROJECTILES);
    this.once('destroy', () => this.fx.destroy());
    safePlay(this, poses[1][0]);
  }

  public clearTelegraphFx() {
    if (this.fx.scene) this.fx.clear();
    if (this.shell.scene) this.shell.setVisible(false);
  }

  public isEnraged() {
    return phaseFor(this.hp, this.maxHp) === 3;
  }

  protected override onActivated(now: number) {
    this.started = now;
  }

  public override takeDamage(amount: number, source: DamageSource): HitResult {
    if (!this.entered || this.isDead) return 'ignored';
    const phase = phaseFor(this.hp, this.maxHp);
    const dx = source.hitX - this.x;
    const dy = source.hitY - this.y;
    if (shieldBlocks(phase, this.open, dx, dy, source.vx, source.vy)) {
      this.hooks.onShieldBlock(source.hitX, source.hitY);
      return 'blocked';
    }
    // Project a frontal impact onto the recessed loading hatch.
    const critical =
      this.open &&
      Math.abs(dy + 53) <= 17 &&
      (Math.abs(dx - 4) <= 18 || (dx < 0 && (source.vx ?? 0) > 0));
    if (critical && this.now >= this.nextCrit) {
      this.nextCrit = this.now + 450;
      this.hooks.critical(this.x + 4, this.y - 53);
    }
    const result = super.takeDamage(critical ? amount * 2 : amount, source);
    if (result === 'killed') return result;
    const next = phaseFor(this.hp, this.maxHp);
    this.hooks.hpChanged(this.hp, this.maxHp, next === 3);
    if (phase !== next) {
      this.index = 0;
      if (phase === 1) {
        const shield = this.scene.add
          .image(this.x - 52, this.y - 25, ASSET_KEYS.S5_PLATE)
          .setDepth(DEPTHS.FX);
        this.scene.tweens.add({
          targets: shield,
          x: shield.x - 90,
          y: floor + 50,
          angle: -143,
          duration: 590,
          onComplete: () => shield.destroy(),
        });
      }
      this.hooks.blast(this.x + (phase === 1 ? -52 : 40), this.y - (phase === 1 ? 25 : 31));
      this.scene.cameras.main.shake(220, 0.012);
    }
    return result;
  }

  protected override updateAI(now: number, _delta: number, player: Player) {
    this.now = now;
    const g = this.fx.clear();
    this.shell.setVisible(false);
    if (now >= this.nextSmoke) {
      this.hooks.onSmoke?.(this.x + 59, this.y - 71);
      if (this.isEnraged()) this.hooks.onSmoke?.(this.x + 38, this.y - 34);
      this.nextSmoke = now + (this.isEnraged() ? 85 : 215);
    }
    if (!this.entered) {
      const t = Math.min(1, (now - this.started) / 1500);
      this.x = left + HOME + 184 * (1 - t) ** 2;
      this.y = floor - Math.round(Math.abs(Math.sin(t * 4 * Math.PI)) * 4);
      if (t < 1) return;
      this.entered = true;
      this.scene.cameras.main.shake(180, 0.009);
    }
    const phase = phaseFor(this.hp, this.maxHp);
    if (!this.attack) {
      this.attack = planAttack(phase, this.index++, player.x, left, STAGE_5.platforms, floor);
      this.started = now;
      this.fired = false;
      this.impacted = false;
      this.rounds = 0;
      soundManager.playCitadel(this.attack.mortar ? 'incoming' : 'bolt');
    }
    const a = this.attack;
    const elapsed = now - this.started - a.warning;
    this.open = elapsed >= a.active;
    this.dealsContactDamage = a.kind === 'ram' && elapsed >= 0 && elapsed < 530;
    safePlay(this, poses[phase][this.open ? 2 : elapsed < 0 ? 1 : 0]);
    this.setChargeTint(elapsed < 0 ? 0.35 * (1 + elapsed / a.warning) : 0);
    if (this.open) {
      this.x = left + HOME;
      g.lineStyle(1, 0xffed93).strokeCircle(this.x + 4, floor - 53, 12 + Math.sin(now / 90) * 2);
      if (elapsed >= a.active + a.recovery) this.attack = undefined;
      return;
    }

    const x = this.x - 79;
    const y = floor - GUN_HEIGHT;
    const flash = Math.floor(now / 65) % 2 ? 0xfef08a : 0xef4444;
    const body = player.body as Phaser.Physics.Arcade.Body;
    if (elapsed < 0) {
      if (a.mortar) charge(g, this.x - 73, floor - 54, 4 + 4 * (1 + elapsed / a.warning));
      if (a.burst || a.kind === 'fan') charge(g, x, y, 3 + 3 * (1 + elapsed / a.warning));
      if (a.burst || a.kind === 'ram') {
        const ram = a.kind === 'ram';
        const edge = ram ? left + STOP - HULL_HALF_WIDTH : left;
        const top = ram ? floor - 75 : y - 5;
        const bottom = ram ? floor : y + 5;
        const end = ram ? this.x + HULL_HALF_WIDTH : x;
        g.fillStyle(0xdc2626, 0.17 + 0.06 * Math.sin(now / 70)).fillRect(
          edge,
          top,
          end - edge,
          bottom - top,
        );
        for (const v of [top, bottom]) g.lineStyle(1, flash).lineBetween(edge, v, end, v);
        g.lineStyle(1, 0xef4444).lineBetween(edge, y, x, y);
      }
      if (a.kind === 'fan') {
        for (const angle of FAN)
          g.lineStyle(1, flash, 0.58).lineBetween(
            x,
            y,
            x - 450 * Math.cos(angle),
            y - 450 * Math.sin(angle),
          );
      }
      if (a.mortar) {
        const { x: tx, y: ty } = a.impact;
        markImpact(g, tx, ty, BLAST, flash);
      }
      return;
    }
    if (!this.fired) {
      this.fired = true;
      if (a.kind === 'summon') this.hooks.summon();
      if (a.kind === 'fan') {
        for (const angle of FAN)
          this.hooks.onFire({
            x,
            y,
            angleRad: Math.PI + angle,
            speed: 168,
            textureKey: TEXTURE_KEYS.ENEMY_HEAVY_BULLET,
          });
      }
      if (a.kind === 'fan') soundManager.playCitadel('burst');
      if (a.mortar) soundManager.playBossMortar();
    }
    if (a.kind === 'ram') {
      this.x = left + ramOffset(elapsed);
      this.hooks.onSmoke?.(this.x + 48, floor - 5);
    }
    if (a.burst) {
      while (this.rounds < roundsDue(elapsed)) {
        this.rounds++;
        this.hooks.onFire({
          x,
          y,
          angleRad: Math.PI,
          speed: 365,
          textureKey: TEXTURE_KEYS.ENEMY_HEAVY_BULLET,
        });
        soundManager.playCitadel('burst');
        charge(g, x, y, 6);
      }
    }
    if (a.mortar) {
      const { x: tx, y: ty } = a.impact;
      if (elapsed < 85) {
        charge(g, this.x - 73, floor - 54, 12);
        this.hooks.onSmoke?.(this.x - 73, floor - 54);
      }
      if (elapsed < 400) this.shell.setVisible(true).setPosition(tx, (ty - 9) * (elapsed / 400) ** 2);
      else if (!this.impacted) {
        this.impacted = true;
        this.hooks.blast(tx, ty);
        if (Math.hypot(body.center.x - tx, body.center.y - ty) <= BLAST) player.takeHit(now, tx);
      }
    }
  }
}
