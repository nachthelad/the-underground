import Phaser from 'phaser';
import {
  ANIM_KEYS,
  ASSET_KEYS,
  getPlayerAnimKey,
  isRealAssetLoaded,
} from '../config/assets';
import {
  GAME_CONFIG,
  HUD_EVENTS,
  SCENE_KEYS,
  TEXTURE_KEYS,
} from '../config/constants';
import { controlScheme } from '../systems/ControlScheme';
import { highScoreManager } from '../systems/HighScoreManager';
import { createPixelText } from '../systems/PixelFont';
import { soundManager } from '../systems/SoundManager';
import { getControlSchemeConfig } from '../ui/controlSchemes';
import { touchControls } from '../ui/TouchControls';
import { safePlay } from '../utils/spriteHelpers';

export class TitleScene extends Phaser.Scene {
  private bgFar: Phaser.GameObjects.TileSprite | null = null;
  private bgMid: Phaser.GameObjects.TileSprite | null = null;
  private startPrompt!: Phaser.GameObjects.BitmapText;
  private muteText!: Phaser.GameObjects.BitmapText;
  private startBlinkTween: Phaser.Tweens.Tween | null = null;
  private isStarting = false;

  constructor() {
    super(SCENE_KEYS.TITLE);
  }

  public create(): void {
    this.isStarting = false;
    this.startBlinkTween = null;

    touchControls.setGameplayVisible(false);
    soundManager.bindAutoUnlock();
    soundManager.playMusic('title');

    this.cameras.main.fadeIn(360, 0, 0, 0);

    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;
    const cx = w / 2;

    const hasRealTitleBg = isRealAssetLoaded(ASSET_KEYS.BG_TITLE);
    if (hasRealTitleBg) {
      this.bgFar = null;
      this.bgMid = null;
      this.add
        .image(0, 0, ASSET_KEYS.BG_TITLE)
        .setOrigin(0, 0)
        .setDisplaySize(w, h);
    } else {
      // Animated subterranean industrial parallax backdrop (TileSprites)
      this.bgFar = this.add
        .tileSprite(0, 0, w, h, ASSET_KEYS.S1_BG_FAR)
        .setOrigin(0, 0)
        .setScrollFactor(0);

      this.bgMid = this.add
        .tileSprite(0, 0, w, h, ASSET_KEYS.S1_BG_MID)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setAlpha(0.82);
    }

    // Dark cinematic vignette + top/bottom arcade chrome
    const overlay = this.add.graphics();
    overlay.fillStyle(0x090b10, hasRealTitleBg ? 0.36 : 0.62);
    overlay.fillRect(0, 0, w, h);

    // Top HUD strip
    overlay.fillStyle(0x090b10, 0.9);
    overlay.fillRect(0, 0, w, 22);
    overlay.fillStyle(0x334155, 0.95);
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
    const creditLabel = `CREDIT ${String(GAME_CONFIG.INITIAL_CREDITS).padStart(2, '0')}`;
    createPixelText(this, 10, 7, creditLabel, 8, 0x38bdf8);

    const highScoreStr = String(highScoreManager.getHighScore()).padStart(6, '0');
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.scene = SCENE_KEYS.TITLE;
      document.documentElement.dataset.highScore = highScoreStr;
      document.documentElement.dataset.controlScheme = controlScheme.get();
      delete document.documentElement.dataset.stage;
      delete document.documentElement.dataset.bossArena;
      delete document.documentElement.dataset.practice;
    }
    createPixelText(this, cx, 7, `HIGH SCORE ${highScoreStr}`, 8, 0xfbbf24).setOrigin(
      0.5,
      0
    );

    this.muteText = createPixelText(this, w - 10, 7, '', 8, 0x94a3b8).setOrigin(
      1,
      0
    );
    this.updateMuteLabel();

    // Industrial hazard framing plate behind title
    const banner = this.add.graphics();
    banner.fillStyle(0x0b1220, 0.88);
    banner.fillRect(cx - 190, 36, 380, 90);
    banner.lineStyle(2, 0xf97316, 0.95);
    banner.strokeRect(cx - 190, 36, 380, 90);

    // Hazard stripe trim top & bottom of title plate
    banner.fillStyle(0x18181b, 1);
    banner.fillRect(cx - 188, 38, 376, 5);
    banner.fillRect(cx - 188, 119, 376, 5);
    for (let sx = cx - 186; sx < cx + 182; sx += 14) {
      banner.fillStyle(0xfacc15, 0.95);
      banner.fillRect(sx, 38, 7, 5);
      banner.fillRect(sx, 119, 7, 5);
    }

    // Eyebrow subtitle
    createPixelText(
      this,
      cx,
      54,
      'OPERATION: DEEP STRIKE // 199X ARCADE',
      8,
      0x38bdf8
    ).setOrigin(0.5);

    // Layered bold 3x pixel-perfect arcade logo
    createPixelText(this, cx + 2, 82, 'THE UNDERGROUND', 24, 0x9a3412).setOrigin(
      0.5
    );
    createPixelText(this, cx, 80, 'THE UNDERGROUND', 24, 0xfacc15).setOrigin(0.5);

    // Retro subtitle
    createPixelText(
      this,
      cx,
      106,
      'SUBTERRANEAN RUN & GUN ACTION',
      8,
      0xfb923c
    ).setOrigin(0.5);

    // Hero sprite flanking the start prompt (real animated sheet or placeholder)
    if (!hasRealTitleBg) {
      if (isRealAssetLoaded(ASSET_KEYS.NACHO_PISTOL)) {
        const heroSprite = this.add
          .sprite(cx - 182, 174, ASSET_KEYS.NACHO_PISTOL)
          .setOrigin(0.5, 1)
          .setScale(0.75);
        safePlay(heroSprite, getPlayerAnimKey(ASSET_KEYS.NACHO_PISTOL, 'idle'));
      } else if (isRealAssetLoaded(ASSET_KEYS.PLAYER_SHEET)) {
        const heroSprite = this.add
          .sprite(cx - 182, 174, ASSET_KEYS.PLAYER_SHEET)
          .setOrigin(0.5, 1)
          .setScale(0.75);
        safePlay(heroSprite, ANIM_KEYS.PLAYER_IDLE);
      } else {
        this.add
          .image(cx - 182, 174, TEXTURE_KEYS.PLAYER_STAND)
          .setOrigin(0.5, 1)
          .setScale(1.25);
      }
    }

    // Crisp 2x blinking PRESS ENTER / START prompt
    this.startPrompt = createPixelText(
      this,
      cx,
      152,
      'PRESS ENTER / START',
      16,
      0xf8fafc
    ).setOrigin(0.5);

    this.startBlinkTween = this.tweens.add({
      targets: this.startPrompt,
      alpha: 0.45,
      duration: 500,
      yoyo: true,
      repeat: -1,
    });

    createPixelText(
      this,
      cx,
      173,
      'TAP / ENTER / SPACE TO BEGIN',
      8,
      0xcbd5e1
    ).setOrigin(0.5);

    const isTouch = touchControls.isTouchEnabled();
    const controlsBtnBounds = {
      x: cx - 88,
      y: 204,
      w: 176,
      h: 36,
    };

    if (isTouch) {
      const btnGfx = this.add.graphics();
      btnGfx.fillStyle(0x0f172a, 0.94);
      btnGfx.fillRect(
        controlsBtnBounds.x,
        controlsBtnBounds.y,
        controlsBtnBounds.w,
        controlsBtnBounds.h
      );
      btnGfx.fillStyle(0x1e293b, 0.7);
      btnGfx.fillRect(
        controlsBtnBounds.x + 2,
        controlsBtnBounds.y + 2,
        controlsBtnBounds.w - 4,
        10
      );
      btnGfx.lineStyle(2, 0x38bdf8, 0.95);
      btnGfx.strokeRect(
        controlsBtnBounds.x,
        controlsBtnBounds.y,
        controlsBtnBounds.w,
        controlsBtnBounds.h
      );

      createPixelText(
        this,
        cx,
        controlsBtnBounds.y + controlsBtnBounds.h / 2,
        'CONTROLES',
        16,
        0xf8fafc
      ).setOrigin(0.5);

      const schemeLabel = getControlSchemeConfig(controlScheme.get()).label;
      createPixelText(this, cx, 250, schemeLabel, 8, 0x94a3b8).setOrigin(0.5);
    } else {
      // Compact controls reference box at bottom (desktop keyboard layout)
      const ctrlBox = this.add.graphics();
      ctrlBox.fillStyle(0x090b10, 0.9);
      ctrlBox.fillRect(14, 196, w - 28, 62);
      ctrlBox.lineStyle(1, 0x475569, 0.95);
      ctrlBox.strokeRect(14, 196, w - 28, 62);
      ctrlBox.fillStyle(0x1e293b, 0.95);
      ctrlBox.fillRect(15, 197, w - 30, 15);

      createPixelText(this, cx, 205, 'CONTROLS', 8, 0xfbbf24).setOrigin(0.5);

      createPixelText(
        this,
        cx,
        225,
        'WASD/FLECHAS: MOVER | J/CLICK: DISPARAR | K/ESPACIO: SALTAR',
        8,
        0xe2e8f0
      ).setOrigin(0.5);

      createPixelText(
        this,
        cx,
        243,
        'L: GRANADA   |   P/ESC: PAUSA   |   M: MUTE',
        8,
        0xe2e8f0
      ).setOrigin(0.5);
      createPixelText(this, cx, 258, 'CONVOY: ARRIBA + SALTO | ABAJO + SALTO PARA VOLVER', 8, 0x94a3b8).setOrigin(0.5);
    }

    // Bind keyboard & pointer inputs with strict cleanup on SHUTDOWN
    const kb = this.input.keyboard!;
    const onStartKey = (event: KeyboardEvent): void => {
      if (event.repeat || touchControls.isPortraitLocked()) return;
      this.triggerStart();
    };
    const onMuteKey = (event: KeyboardEvent): void => {
      if (event.repeat) return;
      soundManager.unlock();
      const muted = soundManager.toggleMute();
      touchControls.syncMuteState(muted);
      this.updateMuteLabel();
    };
    const onPointerDown = (pointer: Phaser.Input.Pointer): void => {
      if (touchControls.isPortraitLocked()) return;
      // Allow tapping the top-right mute indicator without starting
      if (pointer.x >= w - 120 && pointer.y <= 30) {
        soundManager.unlock();
        const muted = soundManager.toggleMute();
        touchControls.syncMuteState(muted);
        this.updateMuteLabel();
        return;
      }
      if (
        isTouch &&
        pointer.x >= controlsBtnBounds.x &&
        pointer.x <= controlsBtnBounds.x + controlsBtnBounds.w &&
        pointer.y >= controlsBtnBounds.y &&
        pointer.y <= controlsBtnBounds.y + controlsBtnBounds.h
      ) {
        this.openControls();
        return;
      }
      this.triggerStart();
    };

    const onMuteChanged = (): void => {
      this.updateMuteLabel();
    };

    kb.on('keydown-ENTER', onStartKey);
    kb.on('keydown-SPACE', onStartKey);
    kb.on('keydown-M', onMuteKey);
    this.input.on('pointerdown', onPointerDown);
    this.game.events.on(HUD_EVENTS.MUTE_CHANGED, onMuteChanged);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.startBlinkTween?.stop();
      this.startBlinkTween = null;
      kb.off('keydown-ENTER', onStartKey);
      kb.off('keydown-SPACE', onStartKey);
      kb.off('keydown-M', onMuteKey);
      this.input.off('pointerdown', onPointerDown);
      this.game.events.off(HUD_EVENTS.MUTE_CHANGED, onMuteChanged);
    });
  }

  public override update(_time: number, delta: number): void {
    const dt = delta / 1000;
    if (this.bgFar) {
      this.bgFar.tilePositionX += dt * 12;
    }
    if (this.bgMid) {
      this.bgMid.tilePositionX += dt * 28;
    }
  }

  private updateMuteLabel(): void {
    const muted = soundManager.isMuted();
    this.muteText.setText(muted ? '[M] SOUND OFF' : '[M] SOUND ON');
    this.muteText.setTint(muted ? 0xf87171 : 0xcbd5e1);
  }

  private openControls(): void {
    if (this.isStarting) return;
    this.isStarting = true;

    soundManager.unlock();
    soundManager.playMenuConfirm();

    this.cameras.main.fadeOut(220, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(SCENE_KEYS.CONTROLS);
      }
    );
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
    this.startPrompt.setTint(0xfacc15);
    this.startBlinkTween = this.tweens.add({
      targets: this.startPrompt,
      alpha: 0.25,
      duration: 65,
      yoyo: true,
      repeat: -1,
    });

    this.cameras.main.fadeOut(420, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(SCENE_KEYS.CHARACTER_SELECT);
      }
    );
  }
}
