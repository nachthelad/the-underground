import Phaser from 'phaser';
import { ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import { DEFAULT_CHARACTER_ID } from '../config/characters';
import {
  GAME_CONFIG,
  SCENE_KEYS,
  TEXTURE_KEYS,
} from '../config/constants';
import { controlScheme } from '../systems/ControlScheme';
import {
  gamepadManager,
  type GamepadConnectionInfo,
} from '../systems/gamepad';
import { createPixelText } from '../systems/PixelFont';
import { soundManager } from '../systems/SoundManager';
import {
  CONTROL_SCHEME_IDS,
  getControlSchemeConfig,
  type ControlSchemeId,
} from '../ui/controlSchemes';
import { touchControls } from '../ui/TouchControls';

export interface ControlsSceneData {
  readonly returnTo?: string;
}

type DesktopControlsTab = 'keyboard' | 'joystick';

interface SchemeCardVisual {
  readonly id: ControlSchemeId;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly gfx: Phaser.GameObjects.Graphics;
  readonly titleText: Phaser.GameObjects.BitmapText;
  readonly hintText: Phaser.GameObjects.BitmapText;
}

interface ActionButtonVisual {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly primary: boolean;
  readonly gfx: Phaser.GameObjects.Graphics;
  readonly labelText: Phaser.GameObjects.BitmapText;
}

const CARD_X = 42;
const CARD_W = 396;
const CARD_H = 42;
const CARD_START_Y = 54;
const CARD_GAP = 6;

const GUIDE_Y = CARD_START_Y;
const GUIDE_H = 144;
const TAB_H = 22;

const BTN_Y = 210;
const BTN_H = 36;
const BTN_W = 190;
const BTN_GAP = 16;

export class ControlsScene extends Phaser.Scene {
  private bgFar: Phaser.GameObjects.TileSprite | null = null;
  private bgMid: Phaser.GameObjects.TileSprite | null = null;

  private cards: SchemeCardVisual[] = [];
  private backBtn!: ActionButtonVisual;
  private practiceBtn!: ActionButtonVisual;

  // Desktop 2-tab guide (Keyboard / Mouse + Joystick Xbox / PS)
  private desktopTab: DesktopControlsTab = 'keyboard';
  private guideFrameGfx: Phaser.GameObjects.Graphics | null = null;
  private kbTabLabel: Phaser.GameObjects.BitmapText | null = null;
  private padTabLabel: Phaser.GameObjects.BitmapText | null = null;
  private kbContentContainer: Phaser.GameObjects.Container | null = null;
  private padContentContainer: Phaser.GameObjects.Container | null = null;
  private padStatusGfx: Phaser.GameObjects.Graphics | null = null;
  private padStatusText: Phaser.GameObjects.BitmapText | null = null;
  private lastPadConnected = false;
  private lastPadLabel = '';

  private activeScheme: ControlSchemeId = controlScheme.get();
  private isTouchMode = false;
  private returnTo: string = SCENE_KEYS.SETTINGS;
  private focusIndex = 0;
  private isLeaving = false;

  constructor() {
    super(SCENE_KEYS.CONTROLS);
  }

  public init(data?: ControlsSceneData): void {
    this.returnTo = data?.returnTo ?? SCENE_KEYS.SETTINGS;
  }

  public create(): void {
    this.cards = [];
    this.guideFrameGfx = null;
    this.kbTabLabel = null;
    this.padTabLabel = null;
    this.kbContentContainer = null;
    this.padContentContainer = null;
    this.padStatusGfx = null;
    this.padStatusText = null;
    this.isLeaving = false;
    this.activeScheme = controlScheme.get();
    this.isTouchMode = touchControls.isTouchEnabled();

    const padInfo = gamepadManager.getConnectionInfo();
    this.lastPadConnected = padInfo.connected;
    this.lastPadLabel = padInfo.label;
    this.desktopTab = padInfo.connected ? 'joystick' : 'keyboard';

    this.focusIndex = this.isTouchMode
      ? Math.max(0, CONTROL_SCHEME_IDS.indexOf(this.activeScheme))
      : this.getFocusProbar();

    touchControls.setGameplayVisible(false);
    this.syncDocumentDataset(padInfo);

    soundManager.bindAutoUnlock();
    soundManager.playMusic('title');
    this.cameras.main.fadeIn(260, 0, 0, 0);

    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;
    const cx = w / 2;

    this.createBackdrop(w, h);
    this.createHeader(w, cx);
    if (this.isTouchMode) {
      this.createSchemeCards();
    } else {
      this.createDesktopControlsPanel(cx, padInfo);
    }
    this.createActionButtons();
    this.refreshVisuals();
    this.bindInputs();
    gamepadManager.syncMenuEdges();
  }

  public override update(time: number, delta: number): void {
    const dt = delta / 1000;
    if (this.bgFar) this.bgFar.tilePositionX += dt * 10;
    if (this.bgMid) this.bgMid.tilePositionX += dt * 22;

    this.pollGamepadMenu(time);

    if (!this.isTouchMode) {
      const info = gamepadManager.getConnectionInfo();
      if (
        info.connected !== this.lastPadConnected ||
        info.label !== this.lastPadLabel
      ) {
        this.lastPadConnected = info.connected;
        this.lastPadLabel = info.label;
        this.syncDocumentDataset(info);
        this.refreshDesktopGuide(info);
      }
    }
  }

  private syncDocumentDataset(padInfo: GamepadConnectionInfo): void {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.scene = SCENE_KEYS.CONTROLS;
    document.documentElement.dataset.controlScheme = this.activeScheme;
    document.documentElement.dataset.gamepadConnected = String(
      padInfo.connected
    );
    if (!this.isTouchMode) {
      document.documentElement.dataset.controlsTab = this.desktopTab;
    } else {
      delete document.documentElement.dataset.controlsTab;
    }
    delete document.documentElement.dataset.stage;
    delete document.documentElement.dataset.bossArena;
    delete document.documentElement.dataset.practice;
  }

  private getFocusProbar(): number {
    return this.isTouchMode ? CONTROL_SCHEME_IDS.length : 0;
  }

  private getFocusVolver(): number {
    return this.isTouchMode ? CONTROL_SCHEME_IDS.length + 1 : 1;
  }

  private getFocusCount(): number {
    return this.isTouchMode ? CONTROL_SCHEME_IDS.length + 2 : 2;
  }

  private pollGamepadMenu(time: number): void {
    const pad = gamepadManager.pollMenu(time);
    if (!pad.connected) return;
    if (pad.anyPressed) {
      soundManager.unlock();
    }
    if (this.isLeaving || touchControls.isPortraitLocked()) return;

    const focusCount = this.getFocusCount();
    const focusProbar = this.getFocusProbar();
    const focusVolver = this.getFocusVolver();

    if (!this.isTouchMode && (pad.tabPrev || pad.tabNext)) {
      this.setDesktopTab(
        this.desktopTab === 'keyboard' ? 'joystick' : 'keyboard',
        true
      );
      return;
    }

    if (pad.up) {
      this.focusIndex = (this.focusIndex - 1 + focusCount) % focusCount;
      soundManager.playMenuMove();
      this.refreshVisuals();
      return;
    }

    if (pad.down) {
      this.focusIndex = (this.focusIndex + 1) % focusCount;
      soundManager.playMenuMove();
      this.refreshVisuals();
      return;
    }

    if (
      (pad.left || pad.right) &&
      (this.focusIndex === focusProbar || this.focusIndex === focusVolver)
    ) {
      this.focusIndex =
        this.focusIndex === focusProbar ? focusVolver : focusProbar;
      soundManager.playMenuMove();
      this.refreshVisuals();
      return;
    }

    if (pad.back) {
      this.goBack();
      return;
    }

    if (pad.confirm || pad.pause) {
      if (this.isTouchMode && this.focusIndex < CONTROL_SCHEME_IDS.length) {
        this.selectScheme(CONTROL_SCHEME_IDS[this.focusIndex]);
      } else if (this.focusIndex === focusProbar) {
        this.startPractice();
      } else {
        this.goBack();
      }
    }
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
    overlay.fillStyle(0x090b10, hasRealBg ? 0.72 : 0.8);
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
    createPixelText(this, w - 10, 5, 'CONTROLES', 8, 0x38bdf8).setOrigin(1, 0);

    const trim = this.add.graphics();
    trim.fillStyle(0xf97316, 0.85);
    trim.fillRect(CARD_X, 34, 96, 2);
    trim.fillRect(CARD_X + CARD_W - 96, 34, 96, 2);

    createPixelText(this, cx + 2, 36, 'CONTROLES', 16, 0x9a3412).setOrigin(0.5);
    createPixelText(this, cx, 34, 'CONTROLES', 16, 0xfacc15).setOrigin(0.5);

    const footerMsg = this.isTouchMode
      ? 'CONVOY: JOYSTICK ARRIBA + SALTO | ABAJO + SALTO PARA VOLVER'
      : 'TAB / LB-RB: CAMBIAR VISTA  |  PROBAR: PRACTICA EN STAGE 1';
    createPixelText(this, cx, 258, footerMsg, 8, 0x94a3b8).setOrigin(0.5);
  }

  private createDesktopControlsPanel(
    cx: number,
    padInfo: GamepadConnectionInfo
  ): void {
    const halfW = CARD_W / 2;

    this.guideFrameGfx = this.add.graphics();

    this.kbTabLabel = createPixelText(
      this,
      CARD_X + halfW / 2,
      GUIDE_Y + TAB_H / 2,
      'TECLADO / MOUSE',
      8,
      0xfacc15
    ).setOrigin(0.5);

    this.padTabLabel = createPixelText(
      this,
      CARD_X + halfW + halfW / 2,
      GUIDE_Y + TAB_H / 2,
      'JOYSTICK (XBOX/PS)',
      8,
      0x94a3b8
    ).setOrigin(0.5);

    const kbTabZone = this.add
      .zone(CARD_X + halfW / 2, GUIDE_Y + TAB_H / 2, halfW, TAB_H)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    kbTabZone.on('pointerdown', () => {
      if (this.isLeaving || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.setDesktopTab('keyboard', true);
    });

    const padTabZone = this.add
      .zone(CARD_X + halfW + halfW / 2, GUIDE_Y + TAB_H / 2, halfW, TAB_H)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    padTabZone.on('pointerdown', () => {
      if (this.isLeaving || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.setDesktopTab('joystick', true);
    });

    this.kbContentContainer = this.buildKeyboardTabContent(cx);
    this.padContentContainer = this.buildJoystickTabContent(cx);

    this.refreshDesktopGuide(padInfo);
  }

  private buildKeyboardTabContent(cx: number): Phaser.GameObjects.Container {
    const container = this.add.container(0, 0);
    const g = this.add.graphics();
    g.lineStyle(1, 0x334155, 0.85);
    g.lineBetween(cx, GUIDE_Y + TAB_H + 8, cx, GUIDE_Y + GUIDE_H - 28);
    g.fillStyle(0x172554, 0.65);
    g.fillRect(CARD_X + 8, GUIDE_Y + GUIDE_H - 22, CARD_W - 16, 16);
    container.add(g);

    const leftRows: ReadonlyArray<readonly [string, string]> = [
      ['WASD/FLECHAS', 'MOVER'],
      ['W / S', 'APUNTAR/AGACHAR'],
      ['J / CLICK', 'DISPARO/MELEE'],
      ['K / ESPACIO', 'SALTAR'],
    ];

    const rightRows: ReadonlyArray<readonly [string, string]> = [
      ['L', 'LANZAR GRANADA'],
      ['P / ESC', 'PAUSA'],
      ['M', 'SILENCIAR AUDIO'],
      ['W/S+SALTO', 'CONVOY SUBIR'],
    ];

    leftRows.forEach(([key, action], idx) => {
      const ry = GUIDE_Y + 34 + idx * 21;
      container.add([
        createPixelText(this, CARD_X + 12, ry, key, 8, 0xfacc15),
        createPixelText(this, cx - 10, ry, action, 8, 0xe2e8f0).setOrigin(1, 0),
      ]);
    });

    rightRows.forEach(([key, action], idx) => {
      const ry = GUIDE_Y + 34 + idx * 21;
      container.add([
        createPixelText(this, cx + 12, ry, key, 8, 0xfacc15),
        createPixelText(
          this,
          CARD_X + CARD_W - 12,
          ry,
          action,
          8,
          0xe2e8f0
        ).setOrigin(1, 0),
      ]);
    });

    container.add(
      createPixelText(
        this,
        cx,
        GUIDE_Y + GUIDE_H - 14,
        'PULSA TAB O CLICK EN JOYSTICK PARA VER EL MANDO',
        8,
        0x93c5fd
      ).setOrigin(0.5)
    );

    return container;
  }

  private buildJoystickTabContent(cx: number): Phaser.GameObjects.Container {
    const container = this.add.container(0, 0);
    const g = this.add.graphics();
    g.lineStyle(1, 0x334155, 0.85);
    g.lineBetween(cx, GUIDE_Y + TAB_H + 8, cx, GUIDE_Y + GUIDE_H - 28);

    // Draw crisp 16-bit pixel face-button badges on the left column
    const badgeX = CARD_X + 12;
    const rowY = (idx: number): number => GUIDE_Y + 34 + idx * 21;

    // Row 0: D-Pad mini cross icon
    const dpx = badgeX + 4;
    const dpy = rowY(0) + 4;
    g.fillStyle(0x94a3b8, 1);
    g.fillRect(dpx - 4, dpy - 1, 9, 3);
    g.fillRect(dpx - 1, dpy - 4, 3, 9);
    g.fillStyle(0xe2e8f0, 1);
    g.fillRect(dpx - 1, dpy - 1, 3, 3);

    // Row 1: South button (Xbox A green / PS Cross blue)
    this.drawPixelButtonBadge(g, badgeX, rowY(1), 0x22c55e, 0x86efac);
    this.drawPsButtonIcon(g, CARD_X + 49, rowY(1) - 1, 'cross');
    // Row 2: West button (Xbox X blue / PS Square pink)
    this.drawPixelButtonBadge(g, badgeX, rowY(2), 0x38bdf8, 0xbae6fd);
    this.drawPsButtonIcon(g, CARD_X + 49, rowY(2) - 1, 'square');
    // Row 3: East button (Xbox B red / PS Circle coral)
    this.drawPixelButtonBadge(g, badgeX, rowY(3), 0xef4444, 0xfca5a5);
    this.drawPsButtonIcon(g, CARD_X + 49, rowY(3) - 1, 'circle');

    // Right column Row 0: North button (Xbox Y amber / PS Triangle mint)
    this.drawPixelButtonBadge(g, cx + 10, rowY(0), 0xf59e0b, 0xfef08a);
    this.drawPsButtonIcon(g, cx + 47, rowY(0) - 1, 'triangle');

    container.add(g);

    const leftRows: ReadonlyArray<readonly [string, string]> = [
      ['PAD / STICK', 'MOVER'],
      ['A /', 'SALTAR'],
      ['X /', 'DISPARAR/MELEE'],
      ['B /', 'GRANADA/SONAR'],
    ];

    const rightRows: ReadonlyArray<readonly [string, string, boolean]> = [
      ['Y /', 'LIBRE', true],
      ['START', 'PAUSA', false],
      ['BACK/SELECT', 'SILENCIAR', false],
      ['ARR/ABJ+A', 'CONVOY SUBIR', false],
    ];

    leftRows.forEach(([key, action], idx) => {
      const ry = rowY(idx);
      container.add([
        createPixelText(this, CARD_X + 25, ry, key, 8, 0xfacc15),
        createPixelText(this, cx - 10, ry, action, 8, 0xe2e8f0).setOrigin(1, 0),
      ]);
    });

    rightRows.forEach(([key, action, hasBadge], idx) => {
      const ry = rowY(idx);
      const labelX = hasBadge ? cx + 23 : cx + 12;
      const actionColor = action === 'LIBRE' ? 0x64748b : 0xe2e8f0;
      container.add([
        createPixelText(this, labelX, ry, key, 8, 0xfacc15),
        createPixelText(
          this,
          CARD_X + CARD_W - 12,
          ry,
          action,
          8,
          actionColor
        ).setOrigin(1, 0),
      ]);
    });

    this.padStatusGfx = this.add.graphics();
    this.padStatusText = createPixelText(
      this,
      cx,
      GUIDE_Y + GUIDE_H - 14,
      '',
      8,
      0x93c5fd
    ).setOrigin(0.5);
    container.add([this.padStatusGfx, this.padStatusText]);

    return container;
  }

  private drawPixelButtonBadge(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    fillColor: number,
    highlightColor: number
  ): void {
    g.fillStyle(0x08121f, 1);
    g.fillRect(x, y - 1, 9, 9);
    g.fillStyle(fillColor, 1);
    g.fillRect(x + 1, y, 7, 7);
    g.fillStyle(highlightColor, 1);
    g.fillRect(x + 2, y + 1, 3, 2);
  }

  private drawPsButtonIcon(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    shape: 'cross' | 'square' | 'circle' | 'triangle'
  ): void {
    // 11x11 rounded dark pixel button housing
    g.fillStyle(0x08121f, 1);
    g.fillRect(x + 2, y, 7, 11);
    g.fillRect(x + 1, y + 1, 9, 9);
    g.fillRect(x, y + 2, 11, 7);

    g.fillStyle(0x182235, 1);
    g.fillRect(x + 2, y + 1, 7, 9);
    g.fillRect(x + 1, y + 2, 9, 7);

    // Subtle top rim bevel
    g.fillStyle(0x334155, 1);
    g.fillRect(x + 3, y + 1, 5, 1);

    // 5x5 PlayStation symbol centered at (x + 3, y + 3)
    const sx = x + 3;
    const sy = y + 3;
    if (shape === 'cross') {
      g.fillStyle(0x60a5fa, 1);
      g.fillRect(sx, sy, 1, 1);
      g.fillRect(sx + 4, sy, 1, 1);
      g.fillRect(sx + 1, sy + 1, 1, 1);
      g.fillRect(sx + 3, sy + 1, 1, 1);
      g.fillRect(sx + 2, sy + 2, 1, 1);
      g.fillRect(sx + 1, sy + 3, 1, 1);
      g.fillRect(sx + 3, sy + 3, 1, 1);
      g.fillRect(sx, sy + 4, 1, 1);
      g.fillRect(sx + 4, sy + 4, 1, 1);
    } else if (shape === 'square') {
      g.fillStyle(0xf472b6, 1);
      g.fillRect(sx, sy, 5, 1);
      g.fillRect(sx, sy + 4, 5, 1);
      g.fillRect(sx, sy + 1, 1, 3);
      g.fillRect(sx + 4, sy + 1, 1, 3);
    } else if (shape === 'circle') {
      g.fillStyle(0xf87171, 1);
      g.fillRect(sx + 1, sy, 3, 1);
      g.fillRect(sx + 1, sy + 4, 3, 1);
      g.fillRect(sx, sy + 1, 1, 3);
      g.fillRect(sx + 4, sy + 1, 1, 3);
    } else {
      g.fillStyle(0x34d399, 1);
      g.fillRect(sx + 2, sy, 1, 1);
      g.fillRect(sx + 1, sy + 1, 1, 2);
      g.fillRect(sx + 3, sy + 1, 1, 2);
      g.fillRect(sx, sy + 3, 1, 1);
      g.fillRect(sx + 4, sy + 3, 1, 1);
      g.fillRect(sx, sy + 4, 5, 1);
    }
  }

  private setDesktopTab(tab: DesktopControlsTab, withSfx: boolean): void {
    if (this.desktopTab === tab) return;
    this.desktopTab = tab;
    if (withSfx) {
      soundManager.playMenuMove();
    }
    const info = gamepadManager.getConnectionInfo();
    this.syncDocumentDataset(info);
    this.refreshDesktopGuide(info);
  }

  private refreshDesktopGuide(padInfo: GamepadConnectionInfo): void {
    if (!this.guideFrameGfx || !this.kbTabLabel || !this.padTabLabel) return;

    const halfW = CARD_W / 2;
    const isKb = this.desktopTab === 'keyboard';
    const g = this.guideFrameGfx;

    g.clear();
    // Main panel body
    g.fillStyle(0x0f172a, 0.94);
    g.fillRect(CARD_X, GUIDE_Y, CARD_W, GUIDE_H);

    // Tab bar backgrounds
    g.fillStyle(isKb ? 0x1e293b : 0x0b1220, 0.98);
    g.fillRect(CARD_X + 1, GUIDE_Y + 1, halfW - 1, TAB_H);

    g.fillStyle(!isKb ? 0x1e293b : 0x0b1220, 0.98);
    g.fillRect(CARD_X + halfW, GUIDE_Y + 1, halfW - 1, TAB_H);

    // Active tab top accent bar
    g.fillStyle(0xf97316, 1);
    if (isKb) {
      g.fillRect(CARD_X + 1, GUIDE_Y + 1, halfW - 1, 2);
    } else {
      g.fillRect(CARD_X + halfW, GUIDE_Y + 1, halfW - 1, 2);
    }

    // Outer border & tab divider
    g.lineStyle(2, 0x38bdf8, 0.9);
    g.strokeRect(CARD_X, GUIDE_Y, CARD_W, GUIDE_H);
    g.lineStyle(1, 0x334155, 0.95);
    g.lineBetween(CARD_X + halfW, GUIDE_Y + 1, CARD_X + halfW, GUIDE_Y + TAB_H);
    g.lineBetween(
      CARD_X + 1,
      GUIDE_Y + TAB_H + 1,
      CARD_X + CARD_W - 1,
      GUIDE_Y + TAB_H + 1
    );

    // Green live dot next to JOYSTICK tab when a pad is connected
    if (padInfo.connected) {
      g.fillStyle(0x22c55e, 1);
      g.fillRect(CARD_X + CARD_W - 14, GUIDE_Y + 9, 5, 5);
      g.fillStyle(0x86efac, 1);
      g.fillRect(CARD_X + CARD_W - 13, GUIDE_Y + 10, 2, 2);
    }

    this.kbTabLabel.setTint(isKb ? 0xfacc15 : 0x94a3b8);
    this.padTabLabel.setTint(!isKb ? 0xfacc15 : padInfo.connected ? 0x86efac : 0x94a3b8);

    this.kbContentContainer?.setVisible(isKb);
    this.padContentContainer?.setVisible(!isKb);

    if (this.padStatusGfx && this.padStatusText) {
      const stripX = CARD_X + 8;
      const stripY = GUIDE_Y + GUIDE_H - 22;
      const stripW = CARD_W - 16;
      const stripH = 16;

      this.padStatusGfx.clear();
      this.padStatusGfx.fillStyle(
        padInfo.connected ? 0x052e16 : 0x172554,
        0.78
      );
      this.padStatusGfx.fillRect(stripX, stripY, stripW, stripH);
      this.padStatusGfx.lineStyle(
        1,
        padInfo.connected ? 0x4ade80 : 0x38bdf8,
        0.8
      );
      this.padStatusGfx.strokeRect(stripX, stripY, stripW, stripH);

      if (padInfo.connected) {
        this.padStatusText.setText(`CONECTADO: ${padInfo.label}`);
        this.padStatusText.setTint(0x86efac);
      } else {
        this.padStatusText.setText(
          'CONECTA UN JOYSTICK XBOX O PLAYSTATION (USB / BT)'
        );
        this.padStatusText.setTint(0x93c5fd);
      }
    }
  }

  private createSchemeCards(): void {
    this.cards = CONTROL_SCHEME_IDS.map((id, idx) => {
      const cfg = getControlSchemeConfig(id);
      const y = CARD_START_Y + idx * (CARD_H + CARD_GAP);
      const gfx = this.add.graphics();

      const titleText = createPixelText(
        this,
        CARD_X + 14,
        y + 7,
        cfg.label,
        16,
        0xf8fafc
      );

      const hintText = createPixelText(
        this,
        CARD_X + 14,
        y + 28,
        cfg.hint,
        8,
        0x94a3b8
      );

      const hitZone = this.add
        .zone(CARD_X + CARD_W / 2, y + CARD_H / 2, CARD_W, CARD_H)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      hitZone.on('pointerdown', () => {
        if (this.isLeaving || touchControls.isPortraitLocked()) return;
        soundManager.unlock();
        this.focusIndex = idx;
        this.selectScheme(id);
      });

      return {
        id,
        x: CARD_X,
        y,
        w: CARD_W,
        h: CARD_H,
        gfx,
        titleText,
        hintText,
      };
    });
  }

  private createActionButtons(): void {
    const backX = CARD_X;
    const practiceX = CARD_X + BTN_W + BTN_GAP;

    this.backBtn = this.makeActionButton(
      backX,
      BTN_Y,
      BTN_W,
      BTN_H,
      'VOLVER',
      false,
      () => {
        this.focusIndex = this.getFocusVolver();
        this.goBack();
      }
    );

    this.practiceBtn = this.makeActionButton(
      practiceX,
      BTN_Y,
      BTN_W,
      BTN_H,
      'PROBAR',
      true,
      () => {
        this.focusIndex = this.getFocusProbar();
        this.startPractice();
      }
    );
  }

  private makeActionButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    primary: boolean,
    onActivate: () => void
  ): ActionButtonVisual {
    const gfx = this.add.graphics();
    const labelText = createPixelText(
      this,
      x + w / 2,
      y + h / 2,
      label,
      16,
      primary ? 0xfefce8 : 0xf8fafc
    ).setOrigin(0.5);

    const hitZone = this.add
      .zone(x + w / 2, y + h / 2, w, h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    hitZone.on('pointerdown', () => {
      if (this.isLeaving || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      onActivate();
    });

    return { x, y, w, h, primary, gfx, labelText };
  }

  private selectScheme(id: ControlSchemeId): void {
    const changed = this.activeScheme !== id;
    this.activeScheme = controlScheme.set(id);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.controlScheme = this.activeScheme;
    }
    if (changed) {
      soundManager.playMenuConfirm();
    } else {
      soundManager.playMenuMove();
    }
    this.refreshVisuals();
  }

  private refreshVisuals(): void {
    this.cards.forEach((card, idx) => {
      const cfg = getControlSchemeConfig(card.id);
      const isSelected = card.id === this.activeScheme;
      const isFocused = idx === this.focusIndex;

      card.gfx.clear();
      card.gfx.fillStyle(isSelected ? 0x1e293b : 0x0f172a, isSelected ? 0.96 : 0.9);
      card.gfx.fillRect(card.x, card.y, card.w, card.h);

      if (isSelected) {
        card.gfx.fillStyle(0xf59e0b, 0.14);
        card.gfx.fillRect(card.x, card.y, card.w, card.h);
        card.gfx.fillStyle(0xf97316, 1);
        card.gfx.fillRect(card.x, card.y, 4, card.h);
      }

      const borderColor = isSelected
        ? 0xfacc15
        : isFocused
          ? 0x38bdf8
          : 0x334155;
      const borderWidth = isSelected || isFocused ? 2 : 1;
      card.gfx.lineStyle(borderWidth, borderColor, 1);
      card.gfx.strokeRect(card.x, card.y, card.w, card.h);

      // Right-side selection indicator box
      const boxSize = 12;
      const bx = card.x + card.w - 24;
      const by = card.y + Math.floor((card.h - boxSize) / 2);
      card.gfx.fillStyle(isSelected ? 0xfacc15 : 0x090b10, 1);
      card.gfx.fillRect(bx, by, boxSize, boxSize);
      card.gfx.lineStyle(1, isSelected ? 0xfef08a : 0x475569, 1);
      card.gfx.strokeRect(bx, by, boxSize, boxSize);
      if (isSelected) {
        card.gfx.fillStyle(0x78350f, 1);
        card.gfx.fillRect(bx + 3, by + 3, 6, 6);
      }

      card.titleText.setText(isSelected ? `> ${cfg.label}` : cfg.label);
      card.titleText.setTint(isSelected ? 0xfacc15 : 0xf1f5f9);
      card.hintText.setTint(isSelected ? 0xe2e8f0 : 0x94a3b8);
    });

    this.drawActionButton(
      this.practiceBtn,
      this.focusIndex === this.getFocusProbar()
    );
    this.drawActionButton(
      this.backBtn,
      this.focusIndex === this.getFocusVolver()
    );
  }

  private drawActionButton(btn: ActionButtonVisual, focused: boolean): void {
    btn.gfx.clear();
    if (btn.primary) {
      btn.gfx.fillStyle(focused ? 0xd97706 : 0xb45309, 1);
      btn.gfx.fillRect(btn.x, btn.y, btn.w, btn.h);
      btn.gfx.fillStyle(0xf59e0b, 0.25);
      btn.gfx.fillRect(btn.x + 2, btn.y + 2, btn.w - 4, 8);
      btn.gfx.lineStyle(2, focused ? 0xfef08a : 0xfacc15, 1);
      btn.gfx.strokeRect(btn.x, btn.y, btn.w, btn.h);
      btn.labelText.setTint(0xfefce8);
    } else {
      btn.gfx.fillStyle(focused ? 0x334155 : 0x1e293b, 0.96);
      btn.gfx.fillRect(btn.x, btn.y, btn.w, btn.h);
      btn.gfx.lineStyle(2, focused ? 0x38bdf8 : 0x64748b, 1);
      btn.gfx.strokeRect(btn.x, btn.y, btn.w, btn.h);
      btn.labelText.setTint(focused ? 0xf8fafc : 0xe2e8f0);
    }
  }

  private bindInputs(): void {
    const kb = this.input.keyboard!;
    const handledEvents = new WeakSet<KeyboardEvent>();
    const focusCount = this.getFocusCount();
    const focusProbar = this.getFocusProbar();
    const focusVolver = this.getFocusVolver();

    const onKeyDown = (event: KeyboardEvent): void => {
      if (handledEvents.has(event)) return;
      handledEvents.add(event);
      if (this.isLeaving || touchControls.isPortraitLocked() || event.repeat) {
        return;
      }

      if (
        !this.isTouchMode &&
        (event.code === 'Tab' || event.code === 'KeyQ' || event.code === 'KeyE')
      ) {
        event.preventDefault();
        soundManager.unlock();
        this.setDesktopTab(
          this.desktopTab === 'keyboard' ? 'joystick' : 'keyboard',
          true
        );
        return;
      }

      if (event.code === 'ArrowUp' || event.code === 'KeyW') {
        event.preventDefault();
        this.focusIndex = (this.focusIndex - 1 + focusCount) % focusCount;
        soundManager.playMenuMove();
        this.refreshVisuals();
        return;
      }

      if (event.code === 'ArrowDown' || event.code === 'KeyS') {
        event.preventDefault();
        this.focusIndex = (this.focusIndex + 1) % focusCount;
        soundManager.playMenuMove();
        this.refreshVisuals();
        return;
      }

      if (
        (event.code === 'ArrowLeft' ||
          event.code === 'ArrowRight' ||
          event.code === 'KeyA' ||
          event.code === 'KeyD') &&
        (this.focusIndex === focusProbar || this.focusIndex === focusVolver)
      ) {
        event.preventDefault();
        this.focusIndex =
          this.focusIndex === focusProbar ? focusVolver : focusProbar;
        soundManager.playMenuMove();
        this.refreshVisuals();
        return;
      }

      if (event.code === 'Escape') {
        event.preventDefault();
        this.goBack();
        return;
      }

      if (event.code === 'Enter' || event.code === 'Space') {
        if (event.repeat) return;
        event.preventDefault();
        soundManager.unlock();
        if (this.isTouchMode && this.focusIndex < CONTROL_SCHEME_IDS.length) {
          this.selectScheme(CONTROL_SCHEME_IDS[this.focusIndex]);
        } else if (this.focusIndex === focusProbar) {
          this.startPractice();
        } else {
          this.goBack();
        }
      }
    };

    kb.on('keydown', onKeyDown);

    const onPadChange = (): void => {
      if (this.isTouchMode) return;
      const info = gamepadManager.getConnectionInfo();
      this.lastPadConnected = info.connected;
      this.lastPadLabel = info.label;
      this.syncDocumentDataset(info);
      this.refreshDesktopGuide(info);
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('gamepadconnected', onPadChange);
      window.addEventListener('gamepaddisconnected', onPadChange);
    }

    const unsubscribeScheme = controlScheme.subscribe((next) => {
      this.activeScheme = next;
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.controlScheme = next;
      }
      this.refreshVisuals();
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb.off('keydown', onKeyDown);
      if (typeof window !== 'undefined') {
        window.removeEventListener('gamepadconnected', onPadChange);
        window.removeEventListener('gamepaddisconnected', onPadChange);
      }
      unsubscribeScheme();
    });
  }

  private startPractice(): void {
    if (this.isLeaving) return;
    this.isLeaving = true;

    soundManager.unlock();
    soundManager.stopMusic();
    soundManager.playCoinStart();

    this.cameras.main.fadeOut(260, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(SCENE_KEYS.GAME, {
          stageId: 1,
          characterId: DEFAULT_CHARACTER_ID,
          practice: true,
        });
      }
    );
  }

  private goBack(): void {
    if (this.isLeaving) return;
    this.isLeaving = true;

    soundManager.unlock();
    soundManager.playMenuConfirm();

    this.cameras.main.fadeOut(220, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(this.returnTo);
      }
    );
  }
}
