import Phaser from 'phaser';
import { ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import { DEFAULT_CHARACTER_ID } from '../config/characters';
import {
  GAME_CONFIG,
  SCENE_KEYS,
  TEXTURE_KEYS,
} from '../config/constants';
import { controlScheme } from '../systems/ControlScheme';
import { createPixelText } from '../systems/PixelFont';
import { soundManager } from '../systems/SoundManager';
import {
  CONTROL_SCHEME_IDS,
  getControlSchemeConfig,
  type ControlSchemeId,
} from '../ui/controlSchemes';
import { touchControls } from '../ui/TouchControls';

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

const BTN_Y = 210;
const BTN_H = 36;
const BTN_W = 190;
const BTN_GAP = 16;

const FOCUS_PROBAR = CONTROL_SCHEME_IDS.length;
const FOCUS_VOLVER = CONTROL_SCHEME_IDS.length + 1;
const FOCUS_COUNT = CONTROL_SCHEME_IDS.length + 2;

export class ControlsScene extends Phaser.Scene {
  private bgFar: Phaser.GameObjects.TileSprite | null = null;
  private bgMid: Phaser.GameObjects.TileSprite | null = null;

  private cards: SchemeCardVisual[] = [];
  private backBtn!: ActionButtonVisual;
  private practiceBtn!: ActionButtonVisual;

  private activeScheme: ControlSchemeId = controlScheme.get();
  private focusIndex = 0;
  private isLeaving = false;

  constructor() {
    super(SCENE_KEYS.CONTROLS);
  }

  public create(): void {
    this.cards = [];
    this.isLeaving = false;
    this.activeScheme = controlScheme.get();
    this.focusIndex = Math.max(0, CONTROL_SCHEME_IDS.indexOf(this.activeScheme));

    touchControls.setGameplayVisible(false);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.scene = SCENE_KEYS.CONTROLS;
      document.documentElement.dataset.controlScheme = this.activeScheme;
      delete document.documentElement.dataset.stage;
      delete document.documentElement.dataset.bossArena;
      delete document.documentElement.dataset.practice;
    }

    soundManager.bindAutoUnlock();
    soundManager.playMusic('title');
    this.cameras.main.fadeIn(260, 0, 0, 0);

    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;
    const cx = w / 2;

    this.createBackdrop(w, h);
    this.createHeader(w, cx);
    this.createSchemeCards();
    this.createActionButtons();
    this.refreshVisuals();
    this.bindInputs();
  }

  public override update(_time: number, delta: number): void {
    const dt = delta / 1000;
    if (this.bgFar) this.bgFar.tilePositionX += dt * 10;
    if (this.bgMid) this.bgMid.tilePositionX += dt * 22;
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
    createPixelText(this, cx, 254, 'CONVOY: JOYSTICK ARRIBA + SALTO | ABAJO + SALTO PARA VOLVER', 8, 0x94a3b8).setOrigin(0.5);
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
        this.focusIndex = FOCUS_VOLVER;
        this.goBackToTitle();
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
        this.focusIndex = FOCUS_PROBAR;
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

    this.drawActionButton(this.practiceBtn, this.focusIndex === FOCUS_PROBAR);
    this.drawActionButton(this.backBtn, this.focusIndex === FOCUS_VOLVER);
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
    const onKeyDown = (event: KeyboardEvent): void => {
      if (this.isLeaving || touchControls.isPortraitLocked()) return;

      if (event.code === 'ArrowUp' || event.code === 'KeyW') {
        event.preventDefault();
        this.focusIndex = (this.focusIndex - 1 + FOCUS_COUNT) % FOCUS_COUNT;
        soundManager.playMenuMove();
        this.refreshVisuals();
        return;
      }

      if (event.code === 'ArrowDown' || event.code === 'KeyS') {
        event.preventDefault();
        this.focusIndex = (this.focusIndex + 1) % FOCUS_COUNT;
        soundManager.playMenuMove();
        this.refreshVisuals();
        return;
      }

      if (
        (event.code === 'ArrowLeft' ||
          event.code === 'ArrowRight' ||
          event.code === 'KeyA' ||
          event.code === 'KeyD') &&
        (this.focusIndex === FOCUS_PROBAR || this.focusIndex === FOCUS_VOLVER)
      ) {
        event.preventDefault();
        this.focusIndex =
          this.focusIndex === FOCUS_PROBAR ? FOCUS_VOLVER : FOCUS_PROBAR;
        soundManager.playMenuMove();
        this.refreshVisuals();
        return;
      }

      if (event.code === 'Escape') {
        event.preventDefault();
        this.goBackToTitle();
        return;
      }

      if (event.code === 'Enter' || event.code === 'Space') {
        if (event.repeat) return;
        event.preventDefault();
        soundManager.unlock();
        if (this.focusIndex < CONTROL_SCHEME_IDS.length) {
          this.selectScheme(CONTROL_SCHEME_IDS[this.focusIndex]);
        } else if (this.focusIndex === FOCUS_PROBAR) {
          this.startPractice();
        } else {
          this.goBackToTitle();
        }
      }
    };

    kb.on('keydown', onKeyDown);

    const unsubscribeScheme = controlScheme.subscribe((next) => {
      this.activeScheme = next;
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.controlScheme = next;
      }
      this.refreshVisuals();
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb.off('keydown', onKeyDown);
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
