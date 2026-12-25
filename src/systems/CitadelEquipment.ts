import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS } from '../config/assets';
import { DEPTHS, ENEMY_CONFIG, GAME_CONFIG } from '../config/constants';
import { Enemy, type EnemyCallbacks } from '../entities/Enemy';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';

export class EnergyNode extends Enemy {
  public override readonly dealsContactDamage = false;

  constructor(scene: Phaser.Scene, x: number, callbacks: EnemyCallbacks) {
    const cfg = ENEMY_CONFIG.NODE;
    super(scene, x, GAME_CONFIG.GROUND_Y, ASSET_KEYS.S5_NODE, cfg.HP, cfg.SCORE, callbacks);
    this.setOrigin(0.5, 1).setDepth(DEPTHS.CRATES);
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    applyAnchoredHitbox(this, 40, 49);
    safePlay(this, ANIM_KEYS.S5_NODE_SPIN);
  }

  protected override updateAI(now: number): void {
    this.setChargeTint(0.3 + 0.25 * Math.sin(now / 175));
  }
}
