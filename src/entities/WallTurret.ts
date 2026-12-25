import Phaser from 'phaser';
import { ASSET_KEYS } from '../config/assets';
import { DEPTHS } from '../config/constants';
import type { EnemyCallbacks } from './Enemy';
import { SightGunner } from './Sniper';

export class WallTurret extends SightGunner {
  constructor(scene: Phaser.Scene, x: number, y: number, callbacks: EnemyCallbacks) {
    super(scene, x, y, callbacks, 'WALL_TURRET');
    const mount = scene.add
      .tileSprite(x, 0, 12, y - 36, ASSET_KEYS.S5_POLE)
      .setOrigin(0.5, 0)
      .setDepth(DEPTHS.ENEMIES - 1);
    this.once('destroy', () => mount.destroy());
  }
}
