import Phaser from 'phaser';
import {
  GAME_CONFIG,
  SCENE_KEYS,
  TEXTURE_KEYS,
} from '../config/constants';
import { highScoreManager } from '../systems/HighScoreManager';
import { soundManager } from '../systems/SoundManager';

export class TitleScene extends Phaser.Scene {
  private bgFar!: Phaser.GameObjects.TileSprite;
  private bgMid!: Phaser.GameObjects.TileSprite;
  private startPrompt!: Phaser.GameObjects.Text;
  private muteText!: Phaser.GameObjects.Text;
  private startBlinkTween: Phaser.Tweens.Tween | null = null;
  private isStarting = false;

  constructor() {
    super(SCENE_KEYS.TITLE);
  }

  public create(): void {
    this.isStarting = false;
    this.startBlinkTween = null;

    soundManager.bindAutoUnlock();
    soundManager.playMusic('title');

    this.cameras.main.fadeIn(360, 0, 0, 0);

    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;
    const cx = w / 2;

    // Animated subterranean industrial parallax backdrop
    this.bgFar = this.add
      .tileSprite(0, 0, w, h, TEXTURE_KEYS.BG_FAR)
      .setOrigin(0, 0);

    this.bgMid = this.add
      .tileSprite(0, 0, w, h, TEXTURE_KEYS.BG_MID)
      .setOrigin(0, 0)
      .setAlpha(0.82);

    // Dark cinematic vignette + top/bottom arcade chrome
    const overlay = this.add.graphics();
    overlay.fillStyle(0x090b10, 0.56);
    overlay.fillRect(0, 0, w, h);

    // Top HUD strip
    overlay.fillStyle(0x090b10, 0.85);
    overlay.fillRect(0, 0, w, 22);
    overlay.fillStyle(0x334155, 0.9);
    overlay.fillRect(0, 22, w, 1);

    // Subtle rising embers for industrial atmosphere
    this.add.particles(0, h + 6, TEXTURE_KEYS.PARTICLE_SPARK, {
      x: { min: 16, max: w - 16 },
      speedY: { min: -28, max: -12 },
      speedX: { min: -8, max: 8 },
      lifespan: { min: 2600, max: 4400 },
      scale: { start: 0.9, end: 0 },
      alpha: { start: 0.65, end: 0 },
      frequency: 220,
      tint: [0xf97316, 0xfacc15, 0xef4444],
    });

    // Top status bar: CREDIT | HIGH SCORE | MUTE
    const topStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"Courier New", Courier, monospace',
      fontSize: '9px',
      fontStyle: 'bold',
      color: '#e2e8f0',
      stroke: '#000000',
      strokeThickness: 2,
    };

    const creditLabel = `CREDIT ${String(GAME_CONFIG.INITIAL_CREDITS).padStart(2, '0')}`;
    this.add.text(10, 6, creditLabel, {
      ...topStyle,
      color: '#38bdf8',
    });

    const highScoreStr = String(highScoreManager.getHighScore()).padStart(6, '0');
    this.add
      .text(cx, 6, `HIGH SCORE ${highScoreStr}`, {
        ...topStyle,
        fontSize: '10px',
        color: '#fbbf24',
      })
      .setOrigin(0.5, 0);

    this.muteText = this.add
      .text(w - 10, 6, '', {
        ...topStyle,
        color: '#94a3b8',
      })
      .setOrigin(1, 0);
    this.updateMuteLabel();

    // Industrial hazard framing plate behind title
    const banner = this.add.graphics();
    banner.fillStyle(0x0f172a, 0.78);
    banner.fillRect(cx - 184, 38, 368, 86);
    banner.lineStyle(2, 0xf97316, 0.95);
    banner.strokeRect(cx - 184, 38, 368, 86);

    // Hazard stripe trim top & bottom of title plate
    banner.fillStyle(0x18181b, 1);
    banner.fillRect(cx - 182, 40, 364, 5);
    banner.fillRect(cx - 182, 117, 364, 5);
    for (let sx = cx - 180; sx < cx + 176; sx += 14) {
      banner.fillStyle(0xfacc15, 0.95);
      banner.fillRect(sx, 40, 7, 5);
      banner.fillRect(sx, 117, 7, 5);
    }

    // Eyebrow subtitle
    this.add
      .text(cx, 54, 'OPERATION: DEEP STRIKE // 199X ARCADE', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#38bdf8',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    // Layered bold arcade logo
    this.add
      .text(cx + 2, 81, 'THE UNDERGROUND', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#7c2d12',
        stroke: '#000000',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.add
      .text(cx, 79, 'THE UNDERGROUND', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#9a3412',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    // Retro subtitle
    this.add
      .text(cx, 105, 'SUBTERRANEAN RUN & GUN ACTION', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#fb923c',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    // Hero sprite silhouette accent flanking the start area
    this.add
      .image(cx - 142, 168, TEXTURE_KEYS.PLAYER_STAND)
      .setOrigin(0.5, 1)
      .setScale(1.25);

    // Blinking PRESS ENTER / START prompt
    this.startPrompt = this.add
      .text(cx, 152, 'PRESS ENTER / START', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.startBlinkTween = this.tweens.add({
      targets: this.startPrompt,
      alpha: 0.2,
      duration: 520,
      yoyo: true,
      repeat: -1,
    });

    this.add
      .text(cx, 171, 'ENTER  /  SPACE  /  CLICK TO BEGIN', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#94a3b8',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    // Compact controls reference box at bottom
    const ctrlBox = this.add.graphics();
    ctrlBox.fillStyle(0x090b10, 0.86);
    ctrlBox.fillRect(14, 198, w - 28, 60);
    ctrlBox.lineStyle(1, 0x475569, 0.95);
    ctrlBox.strokeRect(14, 198, w - 28, 60);
    ctrlBox.fillStyle(0x1e293b, 0.9);
    ctrlBox.fillRect(15, 199, w - 30, 14);

    this.add
      .text(cx, 206, 'CONTROLS', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#fbbf24',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    const ctrlStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"Courier New", Courier, monospace',
      fontSize: '8px',
      fontStyle: 'bold',
      color: '#cbd5e1',
      stroke: '#000000',
      strokeThickness: 2,
    };

    this.add
      .text(
        cx,
        226,
        'WASD / FLECHAS: MOVER   |   J / CLICK: DISPARAR   |   K / ESPACIO: SALTAR',
        ctrlStyle
      )
      .setOrigin(0.5);

    this.add
      .text(
        cx,
        244,
        'L: GRANADA   |   P / ESC: PAUSA   |   M: MUTE',
        ctrlStyle
      )
      .setOrigin(0.5);

    // Bind keyboard & pointer inputs with strict cleanup on SHUTDOWN
    const kb = this.input.keyboard!;
    const onStartKey = (): void => {
      this.triggerStart();
    };
    const onMuteKey = (): void => {
      soundManager.unlock();
      soundManager.toggleMute();
      this.updateMuteLabel();
    };
    const onPointerDown = (pointer: Phaser.Input.Pointer): void => {
      // Allow clicking the top-right mute indicator without starting
      if (pointer.x >= w - 92 && pointer.y <= 22) {
        soundManager.unlock();
        soundManager.toggleMute();
        this.updateMuteLabel();
        return;
      }
      this.triggerStart();
    };

    kb.on('keydown-ENTER', onStartKey);
    kb.on('keydown-SPACE', onStartKey);
    kb.on('keydown-M', onMuteKey);
    this.input.on('pointerdown', onPointerDown);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.startBlinkTween?.stop();
      this.startBlinkTween = null;
      kb.off('keydown-ENTER', onStartKey);
      kb.off('keydown-SPACE', onStartKey);
      kb.off('keydown-M', onMuteKey);
      this.input.off('pointerdown', onPointerDown);
    });
  }

  public override update(_time: number, delta: number): void {
    const dt = delta / 1000;
    this.bgFar.tilePositionX += dt * 12;
    this.bgMid.tilePositionX += dt * 28;
  }

  private updateMuteLabel(): void {
    const muted = soundManager.isMuted();
    this.muteText.setText(muted ? '[M] SOUND OFF' : '[M] SOUND ON');
    this.muteText.setColor(muted ? '#f87171' : '#94a3b8');
  }

  private triggerStart(): void {
    if (this.isStarting) return;
    this.isStarting = true;

    // Unlock AudioContext on explicit user gesture and play arcade coin/start jingle
    soundManager.unlock();
    soundManager.stopMusic();
    soundManager.playCoinStart();

    this.startBlinkTween?.stop();
    this.startPrompt.setAlpha(1);
    this.startPrompt.setColor('#facc15');
    this.startBlinkTween = this.tweens.add({
      targets: this.startPrompt,
      alpha: 0.15,
      duration: 65,
      yoyo: true,
      repeat: -1,
    });

    this.cameras.main.fadeOut(420, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(SCENE_KEYS.GAME, { stageId: 1 });
      }
    );
  }
}
