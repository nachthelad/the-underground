import Phaser from 'phaser';
import type { EnemyCallbacks } from './Enemy';
import { SightGunner } from './Sniper';

export class WallTurret extends SightGunner {
  constructor(scene: Phaser.Scene, x: number, y: number, callbacks: EnemyCallbacks) {
    super(scene, x, y, callbacks, 'WALL_TURRET');
  }
}
