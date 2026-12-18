import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS } from '../config/assets';
import { DEPTHS, ENEMY_CONFIG, GAME_CONFIG } from '../config/constants';
import { soundManager } from '../systems/SoundManager';
import { ARC_HEIGHT, ARC_REACH, dynamoCharge, dynamoPhase } from '../systems/tide';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import { Enemy, type EnemyCallbacks } from './Enemy';
import type { Player } from './Player';

/** A destructible floor generator. Only the marked strip hurts during discharge. */
export class Dynamo extends Enemy {
  public override readonly dealsContactDamage = false;
  private readonly arc: Phaser.GameObjects.Graphics;
  private startedAt = 0;
  private lastPhase = 'idle';

  constructor(scene: Phaser.Scene, x: number, callbacks: EnemyCallbacks) {
    const cfg = ENEMY_CONFIG.DYNAMO;
    super(scene, x, GAME_CONFIG.GROUND_Y, ASSET_KEYS.S4_DYNAMO, cfg.HP, cfg.SCORE, callbacks);
    this.setOrigin(0.5, 1).setDepth(DEPTHS.CRATES);
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    // The rotor crest sits on the standing pistol's y = floor - 46 line.
    applyAnchoredHitbox(this, 46, 46, 'bottom');
    safePlay(this, ANIM_KEYS.DYNAMO_SPIN);
    this.arc = scene.add.graphics().setDepth(DEPTHS.ENEMIES + 1);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.arc.destroy());
  }

  protected override onActivated(now: number): void {
    this.startedAt = now;
  }

  protected override updateAI(now: number, _delta: number, player: Player): void {
    const elapsed = now - this.startedAt;
    const phase = dynamoPhase(elapsed);
    const heat = dynamoCharge(elapsed);
    this.setChargeTint(phase === 'charge' ? heat : 0);
    const g = this.arc.clear();
    if (phase !== this.lastPhase) {
      if (phase === 'arc') soundManager.playDischarge();
      this.lastPhase = phase;
      safePlay(this, phase === 'idle' ? ANIM_KEYS.DYNAMO_SPIN :
        phase === 'charge' ? ANIM_KEYS.DYNAMO_CHARGE : ANIM_KEYS.DYNAMO_ARC);
    }
    if (phase === 'idle') return;
    const left = this.x - ARC_REACH;
    const right = this.x + ARC_REACH;
    const top = this.y - ARC_HEIGHT;
    const mid = top + ARC_HEIGHT / 2;
    const pulse = Math.floor(now / 65) % 2 === 0;
    // Feather the warning around the conductor, keeping its full horizontal reach.
    const alpha = 0.026 + heat * 0.022 + (pulse ? 0.009 : 0);
    g.fillStyle(0xef2626, alpha);
    for (let inset = 0; inset <= 10; inset += 2) {
      const height = ARC_HEIGHT - inset * 2;
      g.fillRoundedRect(left + inset, top + inset, 2 * (ARC_REACH - inset), height, height / 2);
    }
    g.lineStyle(1, 0xef4444, 0.38 + heat * 0.42).lineBetween(left, mid, right, mid);
    for (const x of [this.x - 20, this.x + 20]) {
      g.fillStyle(0xf97316, 0.7).fillCircle(x, mid, pulse ? 8 : 6);
      g.fillStyle(0xfef08a).fillCircle(x, mid, 4);
      g.fillStyle(0xffffff).fillCircle(x, mid, 2);
    }
    if (phase !== 'arc') return;
    const step = Math.floor(now / 52);
    for (const [width, color] of [[10, 0xb91c1c], [6, 0xf97316], [3, 0xfef08a], [1, 0xffffff]]) {
      g.lineStyle(width, color, width > 6 ? 0.65 : 1).beginPath().moveTo(left, mid);
      for (let x = left + 7; x < right; x += 7) {
        g.lineTo(x, mid + Math.round(9 * Math.sin(step * 8 + x * 2.14)));
      }
      g.lineTo(right, mid).strokePath();
    }
    const body = player.body as Phaser.Physics.Arcade.Body;
    if (body.bottom > top && body.right > left && body.left < right) {
      player.takeHit(now, this.x);
    }
  }
}
