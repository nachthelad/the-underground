import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS } from '../config/assets';
import { DEPTHS, ENEMY_CONFIG, GAME_CONFIG, TEXTURE_KEYS } from '../config/constants';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import { Enemy, type EnemyCallbacks } from './Enemy';
import type { Player } from './Player';

const CHARGE_MS = 720;
const BURST_GAP_MS = 190;

/** Bob below the tide, lock the iris, vent a pair of pressure rounds. */
export class DepthMine extends Enemy {
  public override dealsContactDamage = false;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly anchorX: number;
  private readonly diveDepth: number;
  private armAt = 0;
  private nextActionAt = 0;
  private aim = 0;
  private aiState: 'hover' | 'charge' | 'burst' | 'vent' = 'hover';

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    callbacks: EnemyCallbacks,
    private readonly waterline: () => number,
    private readonly options: { patrolMinX?: number; patrolMaxX?: number } = {}
  ) {
    const cfg = ENEMY_CONFIG.DEPTH_MINE;
    super(scene, x, y, ASSET_KEYS.DEPTH_MINE_SHEET, cfg.HP, cfg.SCORE, callbacks);
    this.anchorX = x;
    this.diveDepth = Phaser.Math.Clamp(y - 130, 26, 56);
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    applyAnchoredHitbox(this, 30, 30, 'center');
    safePlay(this, ANIM_KEYS.DEPTH_MINE_HOVER);
    this.fx = scene.add.graphics().setDepth(DEPTHS.ENEMIES + 1);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      if (this.fx.scene) this.fx.destroy();
    });
  }

  protected override onActivated(time: number): void {
    this.armAt = time + 650;
    this.nextActionAt = time + 1280;
  }

  protected override updateAI(
    time: number,
    _delta: number,
    player: Player,
    cameraScrollX: number
  ): void {
    this.fx.clear();
    if (player.getIsDead()) {
      this.setVelocity(0, 0);
      return;
    }

    const dx = player.x - this.x;
    const dy = player.getTorsoY() - this.y;
    const distance = Math.hypot(dx, dy);
    // Never deal a free hit when a new wave spawns on top of the player.
    if (time >= this.armAt && distance > 52) this.dealsContactDamage = true;
    this.drawBubbles(time);
    if (this.aiState === 'hover') {
      const left = this.options.patrolMinX ?? cameraScrollX + 24;
      const right = this.options.patrolMaxX ?? cameraScrollX + GAME_CONFIG.WIDTH - 24;
      const phase = this.anchorX * 0.03;
      const sway = Math.sin(time * 0.0018 + phase);
      const centerX = Phaser.Math.Clamp(this.anchorX, left + 60, right - 60);
      const desiredX = Phaser.Math.Clamp(centerX + 54 * sway, left, right);
      const desiredY = Math.min(
        GAME_CONFIG.GROUND_Y - 28,
        this.waterline() + this.diveDepth + Math.sin(time * 0.004 + phase) * 10
      );
      this.setVelocity(
        Phaser.Math.Clamp((desiredX - this.x) * 2, -44, 44),
        Phaser.Math.Clamp((desiredY - this.y) * 4, -68, 68)
      );
      if (time < this.nextActionAt || distance < 76 || distance > 294 ||
          this.x < cameraScrollX + 16 || this.x > cameraScrollX + GAME_CONFIG.WIDTH - 16) return;

      this.aiState = 'charge';
      this.aim = Math.atan2(dy, dx);
      this.nextActionAt = time + CHARGE_MS;
      this.setVelocity(0, 0);
      safePlay(this, ANIM_KEYS.DEPTH_MINE_CHARGE);
    }

    if (this.aiState === 'charge' && time < this.nextActionAt) {
      const pulse = Math.floor(time / 65) % 2 === 0;
      const x = Math.round(this.x);
      const y = Math.round(this.y);
      const length = pulse ? 52 : 43;
      this.fx.lineStyle(1, pulse ? 0xfef08a : 0xef4444, 0.95)
        .lineBetween(x, y, x + Math.cos(this.aim) * length, y + Math.sin(this.aim) * length);
      this.fx.fillStyle(0xf97316, 0.55).fillCircle(x, y, pulse ? 12 : 9);
      this.fx.fillStyle(0xfef08a).fillCircle(x, y, pulse ? 7 : 5);
      this.fx.fillStyle(0xffffff).fillCircle(x, y, 3);
      return;
    }
    if (time < this.nextActionAt) return;
    // The second round travels down exactly the same line. Swimming past the
    // mine during its tell works, and close-range melee cancels point-blank fire.
    if (this.aiState === 'vent' || distance < 48) {
      this.aiState = 'hover';
      this.nextActionAt = time + 1950;
      safePlay(this, ANIM_KEYS.DEPTH_MINE_HOVER);
      return;
    }
    this.callbacks.onFire({
      sound: 'orb',
      x: this.x, y: this.y,
      angleRad: this.aim,
      speed: 135,
      textureKey: TEXTURE_KEYS.ENEMY_ORB,
    });
    this.callbacks.onSmoke?.(this.x, this.y);
    this.aiState = this.aiState === 'charge' ? 'burst' : 'vent';
    this.nextActionAt = time + BURST_GAP_MS;
    safePlay(this, ANIM_KEYS.DEPTH_MINE_SHOOT, false);
  }

  private drawBubbles(time: number): void {
    for (let i = 0; i < 3; i++) {
      const rise = ((time + i * 340 + this.anchorX) % 1020) / 1020;
      const x = Math.round(this.x + (i % 2 ? 1 : -1) * (18 + Math.sin(5 * rise) * 5));
      const y = Math.round(this.y + 19 - rise * 48);
      if (y < this.waterline()) continue;
      this.fx.lineStyle(1, 0x5edbff, 0.7 * (1 - rise)).strokeCircle(x, y, 2);
      this.fx.fillStyle(0xd8ffff, 1 - rise).fillPoint(x - 1, y - 1, 1);
    }
  }
}
