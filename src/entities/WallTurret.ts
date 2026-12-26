import Phaser from 'phaser';
import { ASSET_KEYS, ANIM_KEYS as A } from '../config/assets';
import { DEPTHS, ENEMY_CONFIG, TEXTURE_KEYS } from '../config/constants';
import { charge } from '../systems/CitadelDecor';
import { muzzle, SIGHT_MS, trackAngle } from '../systems/citadelMath';
import { soundManager } from '../systems/SoundManager';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import { Enemy, type EnemyCallbacks } from './Enemy';
import type { Player } from './Player';

export class WallTurret extends Enemy {
  public override readonly dealsContactDamage = false;
  private readonly barrels: Phaser.GameObjects.Image;
  private readonly sight: Phaser.GameObjects.Graphics;
  private angleRad = Math.PI + 0.5;
  private ready = 0;
  private previous = 0;
  private volley?: { at: number; fired: number };
  private lastRound = -Infinity;

  constructor(scene: Phaser.Scene, x: number, y: number, callbacks: EnemyCallbacks) {
    const cfg = ENEMY_CONFIG.WALL_TURRET;
    super(scene, x, y, ASSET_KEYS.S5_TURRET, cfg.HP, cfg.SCORE, callbacks);
    this.clampToCamera = false;
    this.setOrigin(0.5, 1);
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    applyAnchoredHitbox(this, 34, 34);
    this.barrels = scene.add.image(x, y - 24, ASSET_KEYS.S5_BARRELS)
      .setOrigin(31 / 37, 0.5).setDepth(DEPTHS.ENEMIES + 0.1);
    this.sight = scene.add.graphics().setDepth(DEPTHS.PROJECTILES);
    this.once('destroy', () => {
      this.barrels.destroy();
      this.sight.destroy();
    });
    safePlay(this, A.S5_TURRET_IDLE);
  }

  protected override onActivated(now: number) {
    this.previous = now;
    this.ready = now + 650;
  }

  protected override updateAI(now: number, _delta: number, player: Player) {
    const g = this.sight.clear();
    const y = this.y - 24;
    const duration = SIGHT_MS.WALL_TURRET;
    if (!this.volley) {
      const aim = Math.atan2(player.y - 16 - y, player.x - this.x);
      // Sweep while reloading, then align and lock before showing the tracer.
      const sweep = Math.min(1, Math.max(0, (this.ready - now) / 420));
      this.angleRad = trackAngle(this.angleRad, aim + 0.42 * sweep * Math.sin(now / 135), now - this.previous);
      this.facing = Math.cos(this.angleRad) > 0 ? 1 : -1;
      this.setFlipX(this.facing === 1);
      if (now >= this.ready && !player.getIsDead() && Math.cos(aim - this.angleRad) > 0.9999) {
        this.volley = { at: now + duration, fired: 0 };
        soundManager.playCitadel('bolt');
      }
    }
    this.previous = now;
    const angle = this.angleRad;
    const tip = muzzle(this.x, y, angle, 31);
    const volley = this.volley;
    if (volley && now < volley.at) {
      const heat = 1 - (volley.at - now) / duration;
      this.setChargeTint(heat * 0.55);
      const end = muzzle(this.x, y, angle, 540);
      g.lineStyle(1, Math.floor(now / 65) % 2 ? 0xfef08a : 0xef4444, 0.86)
        .lineBetween(tip.x, tip.y, end.x, end.y);
      charge(g, tip.x, tip.y, 3 + heat * 3);
    } else if (volley) {
      this.setChargeTint(0);
      while (volley.fired < 3 && now >= volley.at + volley.fired * 145) {
        this.callbacks.onFire({ ...tip, angleRad: angle, speed: 245, textureKey: TEXTURE_KEYS.ENEMY_BULLET });
        soundManager.playCitadel('burst');
        this.lastRound = now;
        volley.fired++;
      }
      if (volley.fired === 3) {
        this.volley = undefined;
        this.ready = now + 820;
      }
    }
    const kick = Math.max(0, 1 - (now - this.lastRound) / 135);
    const mount = muzzle(this.x, y, angle, -5 * kick);
    this.barrels.setPosition(mount.x, mount.y).setFlipY(this.facing === 1).setRotation(angle - Math.PI);
    if (kick > 0.5) charge(g, tip.x, tip.y, 7 * kick);
    safePlay(this, kick ? A.S5_TURRET_FIRE : this.volley ? A.S5_TURRET_CHARGE : A.S5_TURRET_IDLE);
  }
}
