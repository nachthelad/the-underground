import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS } from '../config/assets';
import { DEPTHS, ENEMY_CONFIG, TEXTURE_KEYS } from '../config/constants';
import { muzzle, sniperAim, SIGHT_MS } from '../systems/citadelMath';
import { charge } from '../systems/CitadelDecor';
import { soundManager } from '../systems/SoundManager';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import { Enemy, type EnemyCallbacks } from './Enemy';
import type { Player } from './Player';

const poses = [ANIM_KEYS.S5_SNIPER_IDLE, ANIM_KEYS.S5_SNIPER_CHARGE, ANIM_KEYS.S5_SNIPER_FIRE];

export class Sniper extends Enemy {
  public override readonly dealsContactDamage = false;
  protected readonly sight: Phaser.GameObjects.Graphics;
  private ready = 0;
  private recoilUntil = 0;
  private readonly rifle: Phaser.GameObjects.Image;
  private aim: ReturnType<typeof sniperAim>;
  private fireAt?: number;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    callbacks: EnemyCallbacks,
  ) {
    const cfg = ENEMY_CONFIG.SNIPER;
    super(
      scene,
      x,
      y,
      ASSET_KEYS.S5_SNIPER,
      cfg.HP,
      cfg.SCORE,
      callbacks,
    );
    this.clampToCamera = false;
    this.setOrigin(0.5, 1);
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    applyAnchoredHitbox(this, 22, 50);
    this.sight = scene.add.graphics().setDepth(DEPTHS.PROJECTILES);
    this.aim = sniperAim(x, y, x - 120, y - 10);
    this.rifle = scene.add.image(x + 3, y - 38, ASSET_KEYS.S5_RIFLE)
      .setDepth(DEPTHS.ENEMIES + 0.1).setOrigin(35 / 43, 7.5 / 18);
    this.once('destroy', () => {
      this.sight.destroy();
      this.rifle.destroy();
    });
    safePlay(this, poses[0]);
  }

  protected override onActivated(now: number) {
    this.ready = now + 500;
  }

  protected override updateAI(now: number, _delta: number, player: Player) {
    const g = this.sight.clear();
    const duration = SIGHT_MS.SNIPER;
    if (this.fireAt === undefined && now >= this.recoilUntil && !player.getIsDead()) {
      this.facing = player.x < this.x ? -1 : 1;
      this.setFlipX(this.facing === 1);
      this.aim = sniperAim(this.x, this.y, player.x, player.y - 14);
      if (now >= this.ready) {
        this.fireAt = now + duration;
        soundManager.playCitadel('bolt');
      }
    }
    const { shoulder, tip: { x, y }, angle } = this.aim;
    if (this.fireAt !== undefined) {
      const at = this.fireAt;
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
          sound: 'sniper',
          x,
          y,
          angleRad: angle,
          speed: 315,
          textureKey: TEXTURE_KEYS.ENEMY_HEAVY_BULLET,
        });
        this.setChargeTint(0);
        this.fireAt = undefined;
        this.ready = now + 1450;
        this.recoilUntil = now + 195;
      }
    }
    const kick = Math.max(0, (this.recoilUntil - now) / 195);
    const mount = muzzle(shoulder.x, shoulder.y, angle, -4 * kick);
    this.rifle.setPosition(mount.x, mount.y).setFlipY(this.facing === 1)
      .setRotation(angle - Math.PI - this.facing * kick * 0.12);
    if (kick > 0.72) charge(g, x, y, 8 * kick);
    safePlay(this, poses[this.fireAt !== undefined ? 1 : kick ? 2 : 0]);
  }
}
