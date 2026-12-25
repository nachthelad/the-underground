import Phaser from 'phaser';
import { ANIM_KEYS as A, ASSET_KEYS } from '../config/assets';
import { STAGE_5 } from '../config/citadel';
import { DEPTHS, ENEMY_CONFIG, GAME_CONFIG, TEXTURE_KEYS } from '../config/constants';
import { charge, thermal } from '../systems/CitadelDecor';
import { soundManager } from '../systems/SoundManager';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import { Enemy, type DamageSource, type EnemyCallbacks, type HitResult } from './Enemy';
import {
  BEAM_HEIGHT,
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
  1: [A.S5_OVERLORD_1_IDLE, A.S5_OVERLORD_1_CHARGE, A.S5_OVERLORD_1_OPEN],
  2: [A.S5_OVERLORD_2_IDLE, A.S5_OVERLORD_2_CHARGE, A.S5_OVERLORD_2_OPEN],
  3: [A.S5_OVERLORD_3_IDLE, A.S5_OVERLORD_3_CHARGE, A.S5_OVERLORD_3_OPEN],
};
const floor = GAME_CONFIG.GROUND_Y;
const left = STAGE_5.boss.arenaLeftX;
const cfg = ENEMY_CONFIG.OVERLORD;

interface Hooks extends EnemyCallbacks {
  hpChanged(hp: number, max: number, angry: boolean): void;
  summon(): void;
  critical(x: number, y: number): void;
  blast(x: number, y: number): void;
}

export class CitadelOverlord extends Enemy {
  public override dealsContactDamage = false;
  private readonly fx: Phaser.GameObjects.Graphics;
  private attack?: Attack;
  private started = 0;
  private index = 0;
  private fired = false;
  private impacted = false;
  private open = false;
  private entered = false;
  private now = 0;
  private nextCrit = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly hooks: Hooks,
  ) {
    super(scene, left + 570, floor, ASSET_KEYS.S5_OVERLORD, cfg.HP, cfg.SCORE, hooks);
    this.clampToCamera = false;
    this.setOrigin(0.5, 1);
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    applyAnchoredHitbox(this, 106, 101);
    this.fx = scene.add.graphics().setDepth(DEPTHS.PROJECTILES);
    this.once('destroy', () => this.fx.destroy());
    safePlay(this, poses[1][0]);
  }

  public clearTelegraphFx() {
    if (this.fx.scene) this.fx.clear();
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
    // Project a frontal impact onto the recessed reactor plane.
    const critical =
      this.open &&
      Math.abs(dy + 67) <= 17 &&
      (Math.abs(dx + 12) <= 18 || (dx < 0 && (source.vx ?? 0) > 0));
    if (critical && this.now >= this.nextCrit) {
      this.nextCrit = this.now + 450;
      this.hooks.critical(this.x - 12, this.y - 67);
    }
    const result = super.takeDamage(critical ? amount * 2 : amount, source);
    if (result === 'killed') return result;
    const next = phaseFor(this.hp, this.maxHp);
    this.hooks.hpChanged(this.hp, this.maxHp, next === 3);
    if (phase !== next) {
      this.index = 0;
      if (phase === 1) {
        const shield = this.scene.add
          .image(this.x - 42, this.y - 60, ASSET_KEYS.S5_SHIELD)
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
      this.hooks.blast(this.x + (phase === 1 ? -42 : 40), this.y - 60);
      this.scene.cameras.main.shake(220, 0.012);
    }
    return result;
  }

  protected override updateAI(now: number, _delta: number, player: Player) {
    this.now = now;
    const g = this.fx.clear();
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
      soundManager.playBossLaserCharge();
    }
    const a = this.attack;
    const elapsed = now - this.started - a.warning;
    this.open = elapsed >= a.active;
    this.dealsContactDamage = a.kind === 'ram' && elapsed >= 0 && elapsed < 530;
    safePlay(this, poses[phase][this.open ? 2 : elapsed < 0 ? 1 : 0]);
    this.setChargeTint(elapsed < 0 ? 0.35 * (1 + elapsed / a.warning) : 0);
    if (this.open) {
      this.x = left + HOME;
      g.lineStyle(1, 0xffed93).strokeCircle(this.x - 12, floor - 67, 17 + Math.sin(now / 90) * 2);
      if (elapsed >= a.active + a.recovery) this.attack = undefined;
      return;
    }

    const x = this.x - 71;
    const y = floor - BEAM_HEIGHT;
    const flash = Math.floor(now / 65) % 2 ? 0xfef08a : 0xef4444;
    const body = player.body as Phaser.Physics.Arcade.Body;
    if (elapsed < 0) {
      charge(g, x, y, 5 + 6 * (1 + elapsed / a.warning));
      if (a.beam || a.kind === 'ram') {
        const ram = a.kind === 'ram';
        const edge = ram ? left + STOP - 53 : left;
        const top = ram ? floor - 101 : y - 5;
        const bottom = ram ? floor : y + 5;
        const end = ram ? this.x + 53 : x;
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
        g.fillStyle(flash).fillTriangle(tx - 7, 45, tx + 7, 45, tx, 55);
        g.lineStyle(1, 0xef4444).lineBetween(tx, 55, tx, ty);
        g.lineStyle(2, flash).lineBetween(tx - BLAST, ty, tx + BLAST, ty);
        for (const u of [tx - BLAST, tx + BLAST]) g.lineBetween(u, ty, u, ty - 7);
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
            textureKey: TEXTURE_KEYS.ENEMY_ORB,
          });
      }
      if (a.beam) soundManager.playBossLaserFire();
      if (a.mortar) soundManager.playBossMortar();
    }
    if (a.kind === 'ram') {
      this.x = left + ramOffset(elapsed);
      this.hooks.onSmoke?.(this.x + 48, floor - 5);
    }
    if (a.beam) {
      thermal(g, x, y, left, y);
      if (body.left < x && body.top < y + 5 && body.bottom > y - 5) player.takeHit(now, x);
    }
    if (a.mortar) {
      const { x: tx, y: ty } = a.impact;
      if (elapsed < 400) charge(g, tx, ty * (elapsed / 400) ** 2, 8);
      else if (!this.impacted) {
        this.impacted = true;
        this.hooks.blast(tx, ty);
        if (Math.hypot(body.center.x - tx, body.center.y - ty) <= BLAST) player.takeHit(now, tx);
      }
    }
  }
}
