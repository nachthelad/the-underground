import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS } from '../config/assets';
import { DEPTHS, ENEMY_CONFIG, GAME_CONFIG, TEXTURE_KEYS } from '../config/constants';
import { applyAnchoredHitbox, safePlay } from '../utils/spriteHelpers';
import { soundManager } from '../systems/SoundManager';
import { Enemy, type EnemyCallbacks } from './Enemy';
import type { Player } from './Player';

const CHARGE_MS = 780;
const DIVE_SPEED = 255;

/** Only the committed dive hurts. A gliding ray can be passed safely. */
export class VoltRay extends Enemy {
  public override dealsContactDamage = false;
  private readonly sight: Phaser.GameObjects.Graphics;
  private readonly wake: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly phase: number;
  private aiState: 'glide' | 'charge' | 'dive' = 'glide';
  private nextActionAt = 0;
  private nextSparkAt = 0;
  private targetX = 0;
  private targetY = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    callbacks: EnemyCallbacks,
    private readonly waterline: () => number,
    private readonly options: { patrolMinX?: number; patrolMaxX?: number } = {}
  ) {
    const cfg = ENEMY_CONFIG.VOLT_RAY;
    super(scene, x, y, ASSET_KEYS.VOLT_RAY_SHEET, cfg.HP, cfg.SCORE, callbacks);
    this.phase = x * 0.03;
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    applyAnchoredHitbox(this, 36, 20, 'center');
    safePlay(this, ANIM_KEYS.VOLT_RAY_GLIDE);

    this.sight = scene.add.graphics().setDepth(DEPTHS.ENEMIES - 1);
    this.wake = scene.add.particles(0, 0, TEXTURE_KEYS.PARTICLE_LASER_SPARK, {
      emitting: false,
      lifespan: 250,
      speed: { min: 8, max: 29 },
      scale: { start: 0.85, end: 0 },
      blendMode: Phaser.BlendModes.ADD,
    }).setDepth(DEPTHS.ENEMIES - 1);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      if (this.sight.scene) this.sight.destroy();
      if (this.wake.scene) this.wake.destroy();
    });
  }

  protected override onActivated(time: number): void {
    this.nextActionAt = time + 1150;
  }

  protected override updateAI(
    time: number,
    _delta: number,
    player: Player,
    cameraScrollX: number
  ): void {
    this.sight.clear();
    if (player.getIsDead()) {
      this.setVelocity(0, 0);
      return;
    }
    if (time >= this.nextSparkAt) {
      const diving = this.aiState === 'dive';
      this.nextSparkAt = time + (diving ? 35 : 170);
      this.wake.emitParticleAt(this.x - this.facing * 17, this.y, diving ? 2 : 1);
      if (!diving && this.hp <= this.maxHp / 2) this.callbacks.onSmoke?.(this.x, this.y);
    }

    if (this.aiState === 'glide') {
      // Ride the swell. Reposition to the far side if cornered so the next
      // pass is visible and the player has a real opportunity to dodge it.
      const left = this.options.patrolMinX ?? cameraScrollX + 26;
      const right = this.options.patrolMaxX ?? cameraScrollX + GAME_CONFIG.WIDTH - 26;
      const dx = player.x - this.x;
      this.facing = dx > 0 ? 1 : -1;
      this.setFlipX(this.facing === 1);
      let side = -this.facing;
      if (player.x - left < 80) side = 1;
      else if (right - player.x < 80) side = -1;
      const desiredX = Phaser.Math.Clamp(player.x + side * 156, left, right);
      const wave = Math.sin(time * 0.004 + this.phase);
      const desiredY = 111 + (this.waterline() - 135) * 0.46 + wave * 13;
      this.setVelocity(
        Phaser.Math.Clamp((desiredX - this.x) * 2, -82, 82),
        Phaser.Math.Clamp((desiredY - this.y) * 4, -94, 94)
      );
      if (time < this.nextActionAt || this.x < cameraScrollX + 16 ||
          this.x > cameraScrollX + GAME_CONFIG.WIDTH - 16) return;

      // Commit to the player's position BEFORE the tell. No homing mid-flight.
      const tx = Phaser.Math.Clamp(player.x, left, right);
      const ty = Phaser.Math.Clamp(player.getTorsoY(), 66, GAME_CONFIG.GROUND_Y - 20);
      if (Math.hypot(tx - this.x, ty - this.y) < 68) return;
      this.targetX = tx;
      this.targetY = ty;
      this.aiState = 'charge';
      this.nextActionAt = time + CHARGE_MS;
      this.setVelocity(0, 0);
      safePlay(this, ANIM_KEYS.VOLT_RAY_CHARGE);
    }

    const dx = this.targetX - this.x;
    const dy = this.targetY - this.y;
    const distance = Math.hypot(dx, dy);
    if (this.aiState === 'charge') {
      if (time < this.nextActionAt) {
        const heat = 1 - (this.nextActionAt - time) / CHARGE_MS;
        this.setChargeTint(heat);
        this.drawSight(time, heat, distance);
        return;
      }
      this.aiState = 'dive';
      soundManager.playAttack('dive');
      this.setChargeTint(0);
      this.dealsContactDamage = true;
      this.nextActionAt = time + (distance / DIVE_SPEED) * 1000 + 100;
      safePlay(this, ANIM_KEYS.VOLT_RAY_DIVE);
      this.setRotation(Phaser.Math.Clamp(Math.atan2(dy * this.facing, Math.abs(dx)), -0.65, 0.65));
    }
    if (distance <= 7 || time >= this.nextActionAt) {
      this.aiState = 'glide';
      this.dealsContactDamage = false;
      this.nextActionAt = time + 1650;
      this.setVelocity(0, 0).setRotation(0);
      safePlay(this, ANIM_KEYS.VOLT_RAY_GLIDE);
    } else {
      this.setVelocity(dx * DIVE_SPEED / distance, dy * DIVE_SPEED / distance);
    }
  }

  private drawSight(time: number, heat: number, distance: number): void {
    const pulse = Math.floor(time / 65) % 2 === 0;
    const g = this.sight;
    const angle = Math.atan2(this.targetY - this.y, this.targetX - this.x);
    g.setPosition(this.x, this.y).setRotation(angle);
    g.fillStyle(0xef2626, 0.034 + heat * 0.034 + (pulse ? 0.012 : 0));
    for (let r = 9; r >= 1; r -= 2) {
      g.fillRoundedRect(0, -r, distance - (9 - r), r * 2, r);
    }
    g.lineStyle(1, 0xef4444, 0.44 + heat * 0.46).lineBetween(0, 0, distance, 0);
    // Keep the flare on the nose even when the target is far below the ray.
    const x = Math.cos(angle) * this.facing * 22;
    const y = -Math.sin(angle) * this.facing * 22;
    g.fillStyle(0xf97316, 0.8).fillCircle(x, y, (pulse ? 7 : 5) + heat * 2);
    g.fillStyle(0xfef08a).fillCircle(x, y, 4 + heat);
    g.fillStyle(0xffffff).fillCircle(x, y, 2 + heat);
  }
}
