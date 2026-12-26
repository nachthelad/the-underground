import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS } from '../config/assets';
import { DEPTHS, ENEMY_CONFIG, GAME_CONFIG } from '../config/constants';
import { Enemy, type EnemyCallbacks } from '../entities/Enemy';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';

export class FuelDepot extends Enemy {
  public override readonly dealsContactDamage = false;

  constructor(scene: Phaser.Scene, x: number, callbacks: EnemyCallbacks) {
    const cfg = ENEMY_CONFIG.FUEL;
    super(scene, x, GAME_CONFIG.GROUND_Y, ASSET_KEYS.S5_FUEL, cfg.HP, cfg.SCORE, callbacks);
    this.setOrigin(0.5, 1).setDepth(DEPTHS.CRATES);
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    applyAnchoredHitbox(this, 66, 46);
    safePlay(this, ANIM_KEYS.S5_FUEL_IDLE);
  }

  protected override updateAI(now: number): void {
    this.setChargeTint(0.14 + 0.12 * Math.sin(now / 175));
  }
}
