import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS } from '../config/assets';
import { DEPTHS, ENEMY_CONFIG, TEXTURE_KEYS } from '../config/constants';
import { SIGHT_MS } from '../systems/citadelMath';
import { charge } from '../systems/CitadelDecor';
import { soundManager } from '../systems/SoundManager';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import { Enemy, type EnemyCallbacks } from './Enemy';
import type { Player } from './Player';

const poses = {
  SNIPER: [ANIM_KEYS.S5_SNIPER_IDLE, ANIM_KEYS.S5_SNIPER_CHARGE, ANIM_KEYS.S5_SNIPER_FIRE],
  WALL_TURRET: [ANIM_KEYS.S5_TURRET_IDLE, ANIM_KEYS.S5_TURRET_CHARGE, ANIM_KEYS.S5_TURRET_FIRE],
};

export class SightGunner extends Enemy {
  public override readonly dealsContactDamage = false;
  protected readonly sight: Phaser.GameObjects.Graphics;
  private ready = 0;
  private recoilUntil = 0;
  private shot?: { x: number; y: number; angle: number; at: number };

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    callbacks: EnemyCallbacks,
    private readonly kind: keyof typeof poses,
  ) {
    const sniper = kind === 'SNIPER';
    const cfg = ENEMY_CONFIG[kind];
    super(
      scene,
      x,
      y,
      sniper ? ASSET_KEYS.S5_SNIPER : ASSET_KEYS.S5_TURRET,
      cfg.HP,
      cfg.SCORE,
      callbacks,
    );
    this.clampToCamera = false;
    this.setOrigin(0.5, 1);
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    applyAnchoredHitbox(this, sniper ? 22 : 32, sniper ? 50 : 36);
    this.sight = scene.add.graphics().setDepth(DEPTHS.PROJECTILES);
    this.once('destroy', () => this.sight.destroy());
    safePlay(this, poses[kind][0]);
  }

  protected override onActivated(now: number) {
    this.ready = now + 500;
  }

  protected override updateAI(now: number, _delta: number, player: Player) {
    const g = this.sight.clear();
    const sniper = this.kind === 'SNIPER';
    const duration = SIGHT_MS[this.kind];
    if (!this.shot && now >= this.ready && !player.getIsDead()) {
      this.facing = player.x < this.x ? -1 : 1;
      this.setFlipX(this.facing === 1);
      const x = this.x + this.facing * (sniper ? 30 : 22);
      const y = this.y - (sniper ? 37 : 16);
      const angle = Math.atan2(player.y - 14 - y, player.x - x);
      this.shot = { x, y, angle, at: now + duration };
      soundManager.playCitadel('laser');
    }
    if (this.shot) {
      const { x, y, angle, at } = this.shot;
      const heat = 1 - (at - now) / duration;
      this.setChargeTint(heat * 0.55);
      g.lineStyle(1, Math.floor(now / 65) % 2 ? 0xfef08a : 0xef4444, 0.86).lineBetween(
        x,
        y,
        x + Math.cos(angle) * 540,
        y + Math.sin(angle) * 540,
      );
      charge(g, x, y, 3 + heat * 4);
      if (now >= at) {
        this.callbacks.onFire({
          x,
          y,
          angleRad: angle,
          speed: sniper ? 315 : 215,
          textureKey: sniper ? TEXTURE_KEYS.ENEMY_HEAVY_BULLET : TEXTURE_KEYS.ENEMY_ORB,
        });
        this.setChargeTint(0);
        this.shot = undefined;
        this.ready = now + (sniper ? 1450 : 990);
        this.recoilUntil = now + 195;
      }
    }
    safePlay(this, poses[this.kind][this.shot ? 1 : now < this.recoilUntil ? 2 : 0]);
  }
}

export class Sniper extends SightGunner {
  constructor(scene: Phaser.Scene, x: number, y: number, callbacks: EnemyCallbacks) {
    super(scene, x, y, callbacks, 'SNIPER');
  }
}
