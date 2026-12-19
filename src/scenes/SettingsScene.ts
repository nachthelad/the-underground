import Phaser from 'phaser';
import { ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import {
  GAME_CONFIG,
  HUD_EVENTS,
  SCENE_KEYS,
  TEXTURE_KEYS,
} from '../config/constants';
import { audioSettings } from '../systems/AudioSettings';
import { controlScheme } from '../systems/ControlScheme';
import {
  getDesktopFullscreen,
  isDesktopApp,
  subscribeDesktopFullscreen,
  toggleDesktopFullscreen,
} from '../systems/desktopBridge';
import { gamepadManager } from '../systems/gamepad';
import { createPixelText } from '../systems/PixelFont';
import { soundManager } from '../systems/SoundManager';
import { getControlSchemeConfig } from '../ui/controlSchemes';
import { touchControls } from '../ui/TouchControls';

const PANEL_X = 42;
const PANEL_W = 396;

const BAR_SEGMENTS = 10;
const BAR_SEG_W = 12;
const BAR_SEG_GAP = 3;
const BAR_W = BAR_SEGMENTS * BAR_SEG_W + (BAR_SEGMENTS - 1) * BAR_SEG_GAP; // 147
const MINUS_X = 168;
const BAR_X = 198;
const PLUS_X = 351;
const STEP_BTN_W = 24;
const STEP_BTN_H = 22;

const FOCUS_MUSIC = 0;
const FOCUS_SFX = 1;
const FOCUS_MUTE = 2;

type SettingsFocusItem =
  | 'music'
  | 'sfx'
  | 'mute'
  | 'fullscreen'
  | 'controls'
  | 'back';

interface SliderRowVisual {
  readonly y: number;
  readonly h: number;
  readonly gfx: Phaser.GameObjects.Graphics;
  readonly labelText: Phaser.GameObjects.BitmapText;
  readonly valueText: Phaser.GameObjects.BitmapText;
}

export class SettingsScene extends Phaser.Scene {
  private bgFar: Phaser.GameObjects.TileSprite | null = null;
  private bgMid: Phaser.GameObjects.TileSprite | null = null;

  private musicRow!: SliderRowVisual;
  private sfxRow!: SliderRowVisual;
  private muteGfx!: Phaser.GameObjects.Graphics;
  private muteLabelText!: Phaser.GameObjects.BitmapText;
  private muteStateText!: Phaser.GameObjects.BitmapText;
  private fullscreenGfx: Phaser.GameObjects.Graphics | null = null;
  private fullscreenLabelText: Phaser.GameObjects.BitmapText | null = null;
  private fullscreenStateText: Phaser.GameObjects.BitmapText | null = null;
  private controlsGfx!: Phaser.GameObjects.Graphics;
  private controlsTitleText!: Phaser.GameObjects.BitmapText;
  private controlsSubText!: Phaser.GameObjects.BitmapText;
  private controlsArrowText!: Phaser.GameObjects.BitmapText;
  private backGfx!: Phaser.GameObjects.Graphics;
  private backLabelText!: Phaser.GameObjects.BitmapText;

  private isDesktop = false;
  private isFullscreen = false;
  private focusOrder: readonly SettingsFocusItem[] = [
    'music',
    'sfx',
    'mute',
    'controls',
    'back',
  ];
  private focusIndex = FOCUS_MUSIC;
  private isLeaving = false;

  constructor() {
    super(SCENE_KEYS.SETTINGS);
  }

  public create(): void {
    this.isLeaving = false;
    this.isDesktop = isDesktopApp();
    this.isFullscreen = false;
    this.fullscreenGfx = null;
    this.fullscreenLabelText = null;
    this.fullscreenStateText = null;
    this.focusOrder = this.isDesktop
      ? ['music', 'sfx', 'mute', 'fullscreen', 'controls', 'back']
      : ['music', 'sfx', 'mute', 'controls', 'back'];
    this.focusIndex = FOCUS_MUSIC;

    touchControls.setGameplayVisible(false);
    this.syncDocumentDataset();

    soundManager.bindAutoUnlock();
    soundManager.playMusic('title');
    this.cameras.main.fadeIn(240, 0, 0, 0);

    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;
    const cx = w / 2;

    this.createBackdrop(w, h);
    this.createHeader(w, cx);
    this.createAudioRows();
    if (this.isDesktop) {
      this.createFullscreenRow();
    }
    this.createControlsCard();
    this.createBackButton(cx);
    this.refreshVisuals();
    this.bindInputs();
    gamepadManager.syncMenuEdges();

    if (this.isDesktop) {
      void getDesktopFullscreen().then((fs) => {
        if (!this.scene.isActive(SCENE_KEYS.SETTINGS)) return;
        this.isFullscreen = fs;
        this.refreshVisuals();
      });
    }
  }

  public override update(time: number, delta: number): void {
    const dt = delta / 1000;
    if (this.bgFar) this.bgFar.tilePositionX += dt * 10;
    if (this.bgMid) this.bgMid.tilePositionX += dt * 22;

    this.pollGamepadMenu(time);
  }

  private getCurrentFocusItem(): SettingsFocusItem {
    return this.focusOrder[this.focusIndex] ?? 'music';
  }

  private getFocusIndexOf(item: SettingsFocusItem): number {
    const idx = this.focusOrder.indexOf(item);
    return idx >= 0 ? idx : 0;
  }

  private pollGamepadMenu(time: number): void {
    const pad = gamepadManager.pollMenu(time);
    if (!pad.connected) return;
    if (pad.anyPressed) {
      soundManager.unlock();
    }
    if (this.isLeaving || touchControls.isPortraitLocked()) return;

    if (pad.up) {
      this.focusIndex =
        (this.focusIndex - 1 + this.focusOrder.length) % this.focusOrder.length;
      soundManager.playMenuMove();
      this.refreshVisuals();
      return;
    }

    if (pad.down) {
      this.focusIndex = (this.focusIndex + 1) % this.focusOrder.length;
      soundManager.playMenuMove();
      this.refreshVisuals();
      return;
    }

    const activeItem = this.getCurrentFocusItem();
    if (pad.left) {
      if (activeItem === 'music') this.stepMusic(-0.1);
      else if (activeItem === 'sfx') this.stepSfx(-0.1);
      else if (activeItem === 'mute') this.toggleGlobalMute();
      else if (activeItem === 'fullscreen') this.handleToggleFullscreen();
      return;
    }

    if (pad.right) {
      if (activeItem === 'music') this.stepMusic(0.1);
      else if (activeItem === 'sfx') this.stepSfx(0.1);
      else if (activeItem === 'mute') this.toggleGlobalMute();
      else if (activeItem === 'fullscreen') this.handleToggleFullscreen();
      return;
    }

    if (pad.mute) {
      this.toggleGlobalMute();
      return;
    }

    if (pad.back) {
      this.goBackToTitle();
      return;
    }

    if (pad.confirm || pad.pause) {
      this.activateFocusedItem();
    }
  }

  private syncDocumentDataset(): void {
    if (typeof document === 'undefined') return;
    const state = audioSettings.get();
    document.documentElement.dataset.scene = SCENE_KEYS.SETTINGS;
    document.documentElement.dataset.controlScheme = controlScheme.get();
    document.documentElement.dataset.musicVolume = String(
      Math.round((state.musicMuted ? 0 : state.musicVolume) * 100)
    );
    document.documentElement.dataset.sfxVolume = String(
      Math.round((state.sfxMuted ? 0 : state.sfxVolume) * 100)
    );
    document.documentElement.dataset.muted = String(soundManager.isMuted());
    delete document.documentElement.dataset.stage;
    delete document.documentElement.dataset.bossArena;
    delete document.documentElement.dataset.practice;
  }

  private createBackdrop(w: number, h: number): void {
    const hasRealBg = isRealAssetLoaded(ASSET_KEYS.BG_TITLE);
    if (hasRealBg) {
      this.bgFar = null;
      this.bgMid = null;
      this.add
        .image(0, 0, ASSET_KEYS.BG_TITLE)
        .setOrigin(0, 0)
        .setDisplaySize(w, h);
    } else {
      this.bgFar = this.add
        .tileSprite(0, 0, w, h, ASSET_KEYS.S1_BG_FAR)
        .setOrigin(0, 0);
      this.bgMid = this.add
        .tileSprite(0, 0, w, h, ASSET_KEYS.S1_BG_MID)
        .setOrigin(0, 0)
        .setAlpha(0.75);
    }

    const overlay = this.add.graphics();
    overlay.fillStyle(0x090b10, hasRealBg ? 0.74 : 0.82);
    overlay.fillRect(0, 0, w, h);

    overlay.lineStyle(1, 0x1e293b, 0.35);
    for (let gx = 24; gx < w; gx += 32) {
      overlay.lineBetween(gx, 18, gx, h - 12);
    }

    overlay.fillStyle(0x090b10, 0.94);
    overlay.fillRect(0, 0, w, 18);
    overlay.fillStyle(0x334155, 0.95);
    overlay.fillRect(0, 18, w, 1);

    this.add.particles(0, h + 4, TEXTURE_KEYS.PARTICLE_SPARK, {
      x: { min: 12, max: w - 12 },
      speedY: { min: -24, max: -10 },
      speedX: { min: -6, max: 6 },
      lifespan: { min: 2200, max: 3800 },
      scale: { start: 0.75, end: 0 },
      alpha: { start: 0.45, end: 0 },
      frequency: 280,
      tint: [0xf97316, 0xfacc15, 0xef4444],
    });
  }

  private createHeader(w: number, cx: number): void {
    createPixelText(this, 10, 5, 'THE UNDERGROUND', 8, 0x94a3b8);
    createPixelText(this, w - 10, 5, 'CONFIGURACION', 8, 0x38bdf8).setOrigin(1, 0);

    const trim = this.add.graphics();
    trim.fillStyle(0xf97316, 0.85);
    trim.fillRect(PANEL_X, 34, 72, 2);
    trim.fillRect(PANEL_X + PANEL_W - 72, 34, 72, 2);

    createPixelText(this, cx + 2, 36, 'CONFIGURACION', 16, 0x9a3412).setOrigin(0.5);
    createPixelText(this, cx, 34, 'CONFIGURACION', 16, 0xfacc15).setOrigin(0.5);

    const footerHint = touchControls.isTouchEnabled()
      ? 'TOCA PARA AJUSTAR SONIDO O CONTROLES'
      : 'IZQ/DER: VOLUMEN  |  ENTER: SELECCIONAR  |  ESC: VOLVER';
    createPixelText(this, cx, 256, footerHint, 8, 0x94a3b8).setOrigin(0.5);
  }

  private createAudioRows(): void {
    const musicY = this.isDesktop ? 48 : 52;
    const sliderH = this.isDesktop ? 28 : 32;
    const sfxY = this.isDesktop ? 81 : 90;

    this.musicRow = this.makeSliderRow(musicY, sliderH, 'MUSICA', FOCUS_MUSIC, (vol) => {
      this.adjustMusicTo(vol);
    }, (delta) => {
      this.stepMusic(delta);
    });

    this.sfxRow = this.makeSliderRow(sfxY, sliderH, 'EFECTOS', FOCUS_SFX, (vol) => {
      this.adjustSfxTo(vol);
    }, (delta) => {
      this.stepSfx(delta);
    });

    // Global mute toggle row
    const muteY = this.isDesktop ? 114 : 128;
    const muteH = this.isDesktop ? 24 : 28;
    this.muteGfx = this.add.graphics();
    this.muteLabelText = createPixelText(
      this,
      PANEL_X + 12,
      muteY + muteH / 2,
      'SONIDO GENERAL',
      8,
      0xf8fafc
    ).setOrigin(0, 0.5);
    this.muteStateText = createPixelText(
      this,
      PANEL_X + PANEL_W - 14,
      muteY + muteH / 2,
      'ACTIVO',
      8,
      0x4ade80
    ).setOrigin(1, 0.5);

    const muteZone = this.add
      .zone(PANEL_X + PANEL_W / 2, muteY + muteH / 2, PANEL_W, muteH)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    muteZone.on('pointerdown', () => {
      if (this.isLeaving || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.focusIndex = FOCUS_MUTE;
      this.toggleGlobalMute();
    });
  }

  private createFullscreenRow(): void {
    const fsY = 143;
    const fsH = 24;
    this.fullscreenGfx = this.add.graphics();
    this.fullscreenLabelText = createPixelText(
      this,
      PANEL_X + 12,
      fsY + fsH / 2,
      'PANTALLA (F11)',
      8,
      0xf8fafc
    ).setOrigin(0, 0.5);
    this.fullscreenStateText = createPixelText(
      this,
      PANEL_X + PANEL_W - 14,
      fsY + fsH / 2,
      'VENTANA',
      8,
      0x38bdf8
    ).setOrigin(1, 0.5);

    const fsZone = this.add
      .zone(PANEL_X + PANEL_W / 2, fsY + fsH / 2, PANEL_W, fsH)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    fsZone.on('pointerdown', () => {
      if (this.isLeaving || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.focusIndex = this.getFocusIndexOf('fullscreen');
      this.handleToggleFullscreen();
    });
  }

  private makeSliderRow(
    y: number,
    h: number,
    label: string,
    rowFocusIndex: number,
    onSetVolume: (vol: number) => void,
    onStep: (delta: number) => void
  ): SliderRowVisual {
    const gfx = this.add.graphics();
    const labelText = createPixelText(
      this,
      PANEL_X + 12,
      y + h / 2,
      label,
      16,
      0xf8fafc
    ).setOrigin(0, 0.5);

    const valueText = createPixelText(
      this,
      PANEL_X + PANEL_W - 12,
      y + h / 2,
      '100%',
      8,
      0xfacc15
    ).setOrigin(1, 0.5);

    // Minus hit zone
    const minusZone = this.add
      .zone(MINUS_X + STEP_BTN_W / 2, y + h / 2, STEP_BTN_W, h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    minusZone.on('pointerdown', () => {
      if (this.isLeaving || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.focusIndex = rowFocusIndex;
      onStep(-0.1);
    });

    // Plus hit zone
    const plusZone = this.add
      .zone(PLUS_X + STEP_BTN_W / 2, y + h / 2, STEP_BTN_W, h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    plusZone.on('pointerdown', () => {
      if (this.isLeaving || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.focusIndex = rowFocusIndex;
      onStep(0.1);
    });

    // Direct segment-bar hit zone
    const barZone = this.add
      .zone(BAR_X + BAR_W / 2, y + h / 2, BAR_W, h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    barZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.isLeaving || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.focusIndex = rowFocusIndex;
      const rel = Phaser.Math.Clamp((pointer.x - BAR_X) / BAR_W, 0, 1);
      const segments = Math.max(1, Math.min(BAR_SEGMENTS, Math.ceil(rel * BAR_SEGMENTS)));
      onSetVolume(segments / BAR_SEGMENTS);
    });

    return { y, h, gfx, labelText, valueText };
  }

  private createControlsCard(): void {
    const y = this.isDesktop ? 172 : 162;
    const h = this.isDesktop ? 36 : 40;
    this.controlsGfx = this.add.graphics();
    this.controlsTitleText = createPixelText(
      this,
      PANEL_X + 12,
      y + (this.isDesktop ? 5 : 7),
      'CONTROLES',
      16,
      0xf8fafc
    );
    this.controlsSubText = createPixelText(
      this,
      PANEL_X + 12,
      y + (this.isDesktop ? 24 : 27),
      this.getControlsSubtitle(),
      8,
      0x94a3b8
    );
    this.controlsArrowText = createPixelText(
      this,
      PANEL_X + PANEL_W - 16,
      y + h / 2,
      '>',
      16,
      0x38bdf8
    ).setOrigin(1, 0.5);

    const hitZone = this.add
      .zone(PANEL_X + PANEL_W / 2, y + h / 2, PANEL_W, h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    hitZone.on('pointerdown', () => {
      if (this.isLeaving || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.focusIndex = this.getFocusIndexOf('controls');
      this.openControls();
    });
  }

  private createBackButton(cx: number): void {
    const w = 190;
    const h = this.isDesktop ? 32 : 34;
    const y = this.isDesktop ? 214 : 212;

    this.backGfx = this.add.graphics();
    this.backLabelText = createPixelText(
      this,
      cx,
      y + h / 2,
      'VOLVER',
      16,
      0xf8fafc
    ).setOrigin(0.5);

    const hitZone = this.add
      .zone(cx, y + h / 2, w, h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    hitZone.on('pointerdown', () => {
      if (this.isLeaving || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.focusIndex = this.getFocusIndexOf('back');
      this.goBackToTitle();
    });
  }

  private getControlsSubtitle(): string {
    if (touchControls.isTouchEnabled()) {
      const label = getControlSchemeConfig(controlScheme.get()).label;
      return `ESQUEMA ACTIVO: ${label}`;
    }
    return 'TECLADO, JOYSTICK + MODO PRACTICA';
  }

  private handleToggleFullscreen(): void {
    soundManager.playMenuConfirm();
    void toggleDesktopFullscreen().then((fs) => {
      if (!this.scene.isActive(SCENE_KEYS.SETTINGS)) return;
      this.isFullscreen = fs;
      this.refreshVisuals();
    });
  }

  private activateFocusedItem(): void {
    const active = this.getCurrentFocusItem();
    if (active === 'mute') {
      this.toggleGlobalMute();
    } else if (active === 'fullscreen') {
      this.handleToggleFullscreen();
    } else if (active === 'controls') {
      this.openControls();
    } else if (active === 'back') {
      this.goBackToTitle();
    } else if (active === 'music') {
      this.stepMusic(0.1);
    } else if (active === 'sfx') {
      this.stepSfx(0.1);
    }
  }

  private stepMusic(delta: number): void {
    soundManager.stepMusicVolume(delta);
    this.emitMuteSync();
    soundManager.playMenuMove();
    this.syncDocumentDataset();
    this.refreshVisuals();
  }

  private adjustMusicTo(vol: number): void {
    soundManager.setMusicVolume(vol);
    this.emitMuteSync();
    soundManager.playMenuMove();
    this.syncDocumentDataset();
    this.refreshVisuals();
  }

  private stepSfx(delta: number): void {
    soundManager.stepSfxVolume(delta);
    this.emitMuteSync();
    soundManager.playMenuMove();
    this.syncDocumentDataset();
    this.refreshVisuals();
  }

  private adjustSfxTo(vol: number): void {
    soundManager.setSfxVolume(vol);
    this.emitMuteSync();
    soundManager.playMenuMove();
    this.syncDocumentDataset();
    this.refreshVisuals();
  }

  private toggleGlobalMute(): void {
    soundManager.toggleMute();
    this.emitMuteSync();
    if (!soundManager.isMuted()) {
      soundManager.playMenuConfirm();
    }
    this.syncDocumentDataset();
    this.refreshVisuals();
  }

  private emitMuteSync(): void {
    const muted = soundManager.isMuted();
    touchControls.syncMuteState(muted);
    this.game.events.emit(HUD_EVENTS.MUTE_CHANGED, muted);
  }

  private refreshVisuals(): void {
    const musicVol = soundManager.getMusicVolume();
    const sfxVol = soundManager.getSfxVolume();
    const muted = soundManager.isMuted();
    const active = this.getCurrentFocusItem();

    this.drawSliderRow(this.musicRow, musicVol, active === 'music');
    this.drawSliderRow(this.sfxRow, sfxVol, active === 'sfx');
    this.drawMuteRow(muted, active === 'mute');
    if (this.isDesktop) {
      this.drawFullscreenRow(this.isFullscreen, active === 'fullscreen');
    }
    this.drawControlsCard(active === 'controls');
    this.drawBackButton(active === 'back');
  }

  private drawSliderRow(
    row: SliderRowVisual,
    volume: number,
    focused: boolean
  ): void {
    const g = row.gfx;
    const filled = Math.round(volume * BAR_SEGMENTS);
    const btnY = row.y + Math.floor((row.h - STEP_BTN_H) / 2);

    g.clear();
    g.fillStyle(focused ? 0x1e293b : 0x0f172a, focused ? 0.96 : 0.9);
    g.fillRect(PANEL_X, row.y, PANEL_W, row.h);

    if (focused) {
      g.fillStyle(0xf59e0b, 0.12);
      g.fillRect(PANEL_X, row.y, PANEL_W, row.h);
      g.fillStyle(0xf97316, 1);
      g.fillRect(PANEL_X, row.y, 4, row.h);
    }

    g.lineStyle(focused ? 2 : 1, focused ? 0xfacc15 : 0x334155, 1);
    g.strokeRect(PANEL_X, row.y, PANEL_W, row.h);

    // Minus button
    g.fillStyle(0x090b10, 0.95);
    g.fillRect(MINUS_X, btnY, STEP_BTN_W, STEP_BTN_H);
    g.lineStyle(1, focused ? 0x38bdf8 : 0x475569, 1);
    g.strokeRect(MINUS_X, btnY, STEP_BTN_W, STEP_BTN_H);
    g.fillStyle(0xf8fafc, 1);
    g.fillRect(MINUS_X + 7, btnY + 10, 10, 2);

    // Plus button
    g.fillStyle(0x090b10, 0.95);
    g.fillRect(PLUS_X, btnY, STEP_BTN_W, STEP_BTN_H);
    g.lineStyle(1, focused ? 0x38bdf8 : 0x475569, 1);
    g.strokeRect(PLUS_X, btnY, STEP_BTN_W, STEP_BTN_H);
    g.fillStyle(0xf8fafc, 1);
    g.fillRect(PLUS_X + 7, btnY + 10, 10, 2);
    g.fillRect(PLUS_X + 11, btnY + 6, 2, 10);

    // 10-segment arcade meter
    const segH = 14;
    const segY = row.y + Math.floor((row.h - segH) / 2);
    for (let i = 0; i < BAR_SEGMENTS; i++) {
      const sx = BAR_X + i * (BAR_SEG_W + BAR_SEG_GAP);
      const active = i < filled;
      const color = active
        ? i >= 8
          ? 0xf97316
          : i >= 5
            ? 0xfacc15
            : 0x38bdf8
        : 0x1e293b;
      g.fillStyle(color, active ? 1 : 0.85);
      g.fillRect(sx, segY, BAR_SEG_W, segH);
      if (active) {
        g.fillStyle(0xffffff, 0.25);
        g.fillRect(sx, segY, BAR_SEG_W, 3);
      }
      g.lineStyle(1, active ? 0x08121f : 0x334155, 1);
      g.strokeRect(sx, segY, BAR_SEG_W, segH);
    }

    row.labelText.setTint(focused ? 0xfacc15 : 0xf1f5f9);
    const pct = Math.round(volume * 100);
    row.valueText.setText(pct === 0 ? 'OFF' : `${pct}%`);
    row.valueText.setTint(pct === 0 ? 0xf87171 : focused ? 0xfef08a : 0xe2e8f0);
  }

  private drawMuteRow(muted: boolean, focused: boolean): void {
    const y = this.isDesktop ? 114 : 128;
    const h = this.isDesktop ? 24 : 28;
    const g = this.muteGfx;
    g.clear();
    g.fillStyle(focused ? 0x1e293b : 0x0f172a, focused ? 0.96 : 0.9);
    g.fillRect(PANEL_X, y, PANEL_W, h);
    if (focused) {
      g.fillStyle(0xf97316, 1);
      g.fillRect(PANEL_X, y, 4, h);
    }
    g.lineStyle(focused ? 2 : 1, focused ? 0xfacc15 : 0x334155, 1);
    g.strokeRect(PANEL_X, y, PANEL_W, h);

    // Right status pill
    const pillW = 86;
    const pillH = 16;
    const pillX = PANEL_X + PANEL_W - pillW - 10;
    const pillY = y + Math.floor((h - pillH) / 2);
    g.fillStyle(muted ? 0x450a0a : 0x052e16, 0.95);
    g.fillRect(pillX, pillY, pillW, pillH);
    g.lineStyle(1, muted ? 0xf87171 : 0x4ade80, 1);
    g.strokeRect(pillX, pillY, pillW, pillH);

    this.muteLabelText.setTint(focused ? 0xfacc15 : 0xe2e8f0);
    this.muteStateText.setText(muted ? 'SILENCIADO' : 'ACTIVO');
    this.muteStateText.setPosition(pillX + pillW / 2, pillY + pillH / 2);
    this.muteStateText.setOrigin(0.5);
    this.muteStateText.setTint(muted ? 0xfca5a5 : 0x86efac);
  }

  private drawFullscreenRow(fullscreen: boolean, focused: boolean): void {
    if (!this.fullscreenGfx || !this.fullscreenLabelText || !this.fullscreenStateText) {
      return;
    }
    const y = 143;
    const h = 24;
    const g = this.fullscreenGfx;
    g.clear();
    g.fillStyle(focused ? 0x1e293b : 0x0f172a, focused ? 0.96 : 0.9);
    g.fillRect(PANEL_X, y, PANEL_W, h);
    if (focused) {
      g.fillStyle(0xf97316, 1);
      g.fillRect(PANEL_X, y, 4, h);
    }
    g.lineStyle(focused ? 2 : 1, focused ? 0xfacc15 : 0x334155, 1);
    g.strokeRect(PANEL_X, y, PANEL_W, h);

    const pillW = 86;
    const pillH = 16;
    const pillX = PANEL_X + PANEL_W - pillW - 10;
    const pillY = y + Math.floor((h - pillH) / 2);
    g.fillStyle(fullscreen ? 0x0c4a6e : 0x1e293b, 0.95);
    g.fillRect(pillX, pillY, pillW, pillH);
    g.lineStyle(1, fullscreen ? 0x38bdf8 : 0x64748b, 1);
    g.strokeRect(pillX, pillY, pillW, pillH);

    this.fullscreenLabelText.setTint(focused ? 0xfacc15 : 0xe2e8f0);
    this.fullscreenStateText.setText(fullscreen ? 'COMPLETA' : 'VENTANA');
    this.fullscreenStateText.setPosition(pillX + pillW / 2, pillY + pillH / 2);
    this.fullscreenStateText.setOrigin(0.5);
    this.fullscreenStateText.setTint(fullscreen ? 0x7dd3fc : 0xcbd5e1);
  }

  private drawControlsCard(focused: boolean): void {
    const y = this.isDesktop ? 172 : 162;
    const h = this.isDesktop ? 36 : 40;
    const g = this.controlsGfx;
    g.clear();
    g.fillStyle(focused ? 0x1e293b : 0x0f172a, focused ? 0.96 : 0.92);
    g.fillRect(PANEL_X, y, PANEL_W, h);
    if (focused) {
      g.fillStyle(0x38bdf8, 0.14);
      g.fillRect(PANEL_X, y, PANEL_W, h);
      g.fillStyle(0x38bdf8, 1);
      g.fillRect(PANEL_X, y, 4, h);
    }
    g.lineStyle(focused ? 2 : 1, focused ? 0x38bdf8 : 0x475569, 1);
    g.strokeRect(PANEL_X, y, PANEL_W, h);

    this.controlsSubText.setText(this.getControlsSubtitle());
    this.controlsTitleText.setTint(focused ? 0xfacc15 : 0xf8fafc);
    this.controlsSubText.setTint(focused ? 0xe2e8f0 : 0x94a3b8);
    this.controlsArrowText.setTint(focused ? 0xfacc15 : 0x38bdf8);
  }

  private drawBackButton(focused: boolean): void {
    const w = 190;
    const h = this.isDesktop ? 32 : 34;
    const x = GAME_CONFIG.WIDTH / 2 - w / 2;
    const y = this.isDesktop ? 214 : 212;
    const g = this.backGfx;
    g.clear();
    g.fillStyle(focused ? 0x334155 : 0x1e293b, 0.96);
    g.fillRect(x, y, w, h);
    g.lineStyle(2, focused ? 0xfacc15 : 0x64748b, 1);
    g.strokeRect(x, y, w, h);
    this.backLabelText.setTint(focused ? 0xfefce8 : 0xe2e8f0);
  }

  private bindInputs(): void {
    const kb = this.input.keyboard!;
    const handledEvents = new WeakSet<KeyboardEvent>();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (handledEvents.has(event)) return;
      handledEvents.add(event);
      if (this.isLeaving || touchControls.isPortraitLocked() || event.repeat) {
        return;
      }

      if (event.code === 'ArrowUp' || event.code === 'KeyW') {
        event.preventDefault();
        this.focusIndex =
          (this.focusIndex - 1 + this.focusOrder.length) % this.focusOrder.length;
        soundManager.playMenuMove();
        this.refreshVisuals();
        return;
      }

      if (event.code === 'ArrowDown' || event.code === 'KeyS') {
        event.preventDefault();
        this.focusIndex = (this.focusIndex + 1) % this.focusOrder.length;
        soundManager.playMenuMove();
        this.refreshVisuals();
        return;
      }

      if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
        event.preventDefault();
        soundManager.unlock();
        const active = this.getCurrentFocusItem();
        if (active === 'music') {
          this.stepMusic(-0.1);
        } else if (active === 'sfx') {
          this.stepSfx(-0.1);
        } else if (active === 'mute') {
          this.toggleGlobalMute();
        } else if (active === 'fullscreen') {
          this.handleToggleFullscreen();
        }
        return;
      }

      if (event.code === 'ArrowRight' || event.code === 'KeyD') {
        event.preventDefault();
        soundManager.unlock();
        const active = this.getCurrentFocusItem();
        if (active === 'music') {
          this.stepMusic(0.1);
        } else if (active === 'sfx') {
          this.stepSfx(0.1);
        } else if (active === 'mute') {
          this.toggleGlobalMute();
        } else if (active === 'fullscreen') {
          this.handleToggleFullscreen();
        }
        return;
      }

      if (event.code === 'KeyM' && !event.repeat) {
        event.preventDefault();
        soundManager.unlock();
        this.toggleGlobalMute();
        return;
      }

      if (event.code === 'Escape') {
        event.preventDefault();
        this.goBackToTitle();
        return;
      }

      if ((event.code === 'Enter' || event.code === 'Space') && !event.repeat) {
        event.preventDefault();
        soundManager.unlock();
        this.activateFocusedItem();
      }
    };

    const onMuteChanged = (): void => {
      this.syncDocumentDataset();
      this.refreshVisuals();
    };

    kb.on('keydown', onKeyDown);
    this.game.events.on(HUD_EVENTS.MUTE_CHANGED, onMuteChanged);

    const unsubscribeAudio = audioSettings.subscribe(() => {
      this.syncDocumentDataset();
      this.refreshVisuals();
    });

    const unsubscribeFullscreen = subscribeDesktopFullscreen((fs) => {
      this.isFullscreen = fs;
      this.refreshVisuals();
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb.off('keydown', onKeyDown);
      this.game.events.off(HUD_EVENTS.MUTE_CHANGED, onMuteChanged);
      unsubscribeAudio();
      unsubscribeFullscreen();
    });
  }

  private openControls(): void {
    if (this.isLeaving) return;
    this.isLeaving = true;

    soundManager.unlock();
    soundManager.playMenuConfirm();

    this.cameras.main.fadeOut(220, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(SCENE_KEYS.CONTROLS, {
          returnTo: SCENE_KEYS.SETTINGS,
        });
      }
    );
  }

  private goBackToTitle(): void {
    if (this.isLeaving) return;
    this.isLeaving = true;

    soundManager.unlock();
    soundManager.playMenuConfirm();

    this.cameras.main.fadeOut(220, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(SCENE_KEYS.TITLE);
      }
    );
  }
}
