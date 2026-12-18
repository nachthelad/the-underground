import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS } from '../config/assets';
import { DEPTHS, GAME_CONFIG } from '../config/constants';
import type { Player } from '../entities/Player';
import { touchControls } from '../ui/TouchControls';
import { safePlay } from '../utils/spriteHelpers';
import { controlScheme } from './ControlScheme';
import { createPixelText } from './PixelFont';
import { soundManager } from './SoundManager';
import { inWater, TIDE, waterlineAt } from './tide';

/** Fade from green generator light to violet aquarium glass, then amber pumps. */
export function cityTint(scrollX: number): number {
  if (scrollX < 960) return 0xffffff;
  if (scrollX < 2130) return blend(0xffffff, 0xbaffbe, scrollX - 960);
  if (scrollX < 3180) return blend(0xbaffbe, 0xd9acff, scrollX - 2130);
  return blend(0xd9acff, 0xffbd8d, scrollX - 3180);
}

function blend(from: number, to: number, distance: number): number {
  if (distance >= 360) return to;
  const channel = (shift: number) => Math.round(Phaser.Math.Linear(
    (from >> shift) & 255, (to >> shift) & 255, distance / 360
  ));
  return Phaser.Display.Color.GetColor(channel(16), channel(8), channel(0));
}

/** The same waterline drives the player, the enemies and both ripple layers. */
export class TideEffects {
  public surfaceY = waterlineAt(0);
  private readonly water: Phaser.GameObjects.TileSprite;
  private readonly foam: Phaser.GameObjects.TileSprite;
  private readonly bubbles: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly fish: Phaser.GameObjects.Sprite[] = [];
  private readonly hint: Phaser.GameObjects.Container;
  private readonly title: Phaser.GameObjects.BitmapText;
  private readonly label: Phaser.GameObjects.BitmapText;
  public submerged = true;
  private breatheAt = 0;
  private nextHint = 0;
  private hideAt = 0;

  constructor(private readonly scene: Phaser.Scene) {
    this.water = scene.add.tileSprite(0, this.surfaceY, GAME_CONFIG.WIDTH, 192, ASSET_KEYS.S4_WATER)
      .setOrigin(0).setScrollFactor(0).setDepth(DEPTHS.LAVA_FRONT).setAlpha(0.72);
    this.foam = scene.add.tileSprite(0, this.surfaceY, GAME_CONFIG.WIDTH, 12, ASSET_KEYS.S4_FOAM)
      .setOrigin(0, 0.5).setScrollFactor(0).setDepth(DEPTHS.LAVA_FRONT + 1);
    this.bubbles = scene.add.particles(0, 0, ASSET_KEYS.S4_BUBBLE, {
      emitting: false,
      speedY: { min: -65, max: -30 },
      speedX: { min: -22, max: 22 },
      lifespan: { min: 380, max: 940 },
      scale: { start: 1, end: 0.4 },
      alpha: { start: 0.87, end: 0 },
      maxParticles: 58,
    }).setDepth(DEPTHS.LAVA_FRONT + 2);

    for (let i = 0; i < 9; i++) {
      const fish = scene.add.sprite(0, 0, ASSET_KEYS.S4_FISH).setDepth(DEPTHS.BG_FAR + 1)
        .setScrollFactor(0).setFlipX(i >= 5).setAlpha(i >= 5 ? 0.6 : 0.82);
      safePlay(fish, ANIM_KEYS.FISH_SWIM);
      fish.anims.timeScale = 0.8 + 0.08 * (i % 4);
      this.fish.push(fish);
    }
    // The 32px fascia below the walking surface never contains targets.
    const plate = scene.add.rectangle(0, 0, 252, 28, 0x101722, 0.96)
      .setStrokeStyle(1, 0xfbbf24);
    this.title = createPixelText(scene, 0, -6, '', 8, 0xfde68a).setOrigin(0.5);
    this.label = createPixelText(scene, 0, 6, '', 8, 0xe2e8f0).setOrigin(0.5);
    this.hint = scene.add.container(240, GAME_CONFIG.GROUND_Y + 16, [plate, this.title, this.label])
      .setScrollFactor(0).setDepth(DEPTHS.FLOATING_TEXT - 1).setVisible(false);
  }

  public update(now: number, player: Player, scrollX: number): void {
    const y = this.surfaceY = waterlineAt(now);
    this.water.y = Math.round(y) - 2;
    this.foam.y = Math.round(y + Math.sin(now / 250));
    this.water.tilePositionX = Math.floor(scrollX + now * 0.012);
    this.foam.tilePositionX = Math.floor(scrollX - now * 0.029);
    this.fish.forEach((fish, i) => {
      const dx = i < 5 ? -now * 0.029 : now * 0.019;
      const x = Phaser.Math.Wrap(394 + i * 23 - scrollX * 0.32 + dx, -36, 516);
      fish.setPosition(Math.round(x), Math.round(87 + (i % 3) * 8 + (i < 5 ? 0 : 68) +
        Math.sin(now * 0.002 + i) * 6));
    });

    const wet = inWater(player.y, y);
    if (wet !== this.submerged) {
      this.submerged = wet;
      this.bubbles.emitParticleAt(player.x, y + 5, 6);
      if (wet) soundManager.playSwim();
    }
    if (now >= this.breatheAt) {
      this.breatheAt = now + 220;
      if (player.getTorsoY() > y + 14) this.bubbles.emitParticleAt(player.x, player.getTorsoY() - 8, 1);
      const ventX = Math.ceil(scrollX / 240) * 240;
      this.bubbles.emitParticleAt(ventX + 14, GAME_CONFIG.GROUND_Y, 2);
    }

    if (player.x > 4420) {
      this.hint.setVisible(false);
      return;
    }
    if (this.nextHint === 0) {
      const jump = !touchControls.isTouchEnabled() ? 'MANTENE ESPACIO' :
        controlScheme.get() === 'gestures' ? 'DESLIZA HACIA ARRIBA' : 'MANTENE JUMP';
      this.showHint(now, jump + ' PARA NADAR', 'ABAJO PARA SUMERGIRTE');
    } else if (this.nextHint === 1 && player.x > 320) {
      const bomb = touchControls.isTouchEnabled() ? 'BOMB' : 'L';
      this.showHint(now, bomb + ' BAJO EL AGUA - SONAR', 'GOLPEA ENEMIGOS Y DISIPA BALAS');
    } else if (this.nextHint === 2 && scrollX > 803) {
      this.showHint(now, 'DINAMOS - ESQUIVA LA DESCARGA', 'DESTRUI LAS CUATRO PARA GANAR 1UP');
    } else if (this.nextHint === 3 && scrollX > 3940) {
      this.showHint(now, 'LEVIATHAN - PUNTO DEBIL', 'DISPARA A LA BOCA ABIERTA x2');
    }
    this.hint.setVisible(now < this.hideAt);
  }

  public drain(): void {
    this.hint.setVisible(false);
    this.scene.tweens.add({
      targets: [this.water, this.foam], y: GAME_CONFIG.HEIGHT + 12,
      duration: 1550, ease: 'Quad.easeInOut',
    });
  }

  private showHint(now: number, title: string, label: string): void {
    this.title.setText(title);
    this.label.setText(label);
    this.hideAt = now + 3400;
    this.nextHint++;
  }

  public stroke(x: number, y: number): void {
    this.bubbles.emitParticleAt(x, y - 3, 7);
    soundManager.playSwim();
  }

  public pulse(x: number, y: number): void {
    soundManager.playSonar();
    this.bubbles.emitParticleAt(x, y, 16);
    const wave = this.scene.add.graphics().setPosition(x, y).setDepth(DEPTHS.FX).setScale(0.2);
    for (const [r, w, color, a] of [[1, 8, 0x0284c7, 0.4], [1, 2, 0xe0ffff, 1],
      [0.92, 2, 0x67e8f9, 0.8], [0.68, 4, 0x22d3ee, 0.56]]) {
      wave.lineStyle(w, color, a).strokeCircle(0, 0, r * TIDE.pulseRadius);
    }
    this.scene.tweens.add({
      targets: wave, scale: 1, alpha: 0, duration: 400, ease: 'Cubic.easeOut',
      onComplete: () => wave.destroy(),
    });
  }
}
