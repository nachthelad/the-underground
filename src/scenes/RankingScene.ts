import Phaser from 'phaser';
import { ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import {
  GAME_CONFIG,
  HUD_EVENTS,
  SCENE_KEYS,
  TEXTURE_KEYS,
} from '../config/constants';
import type { RankingSceneData } from '../config/weapons';
import { createPixelText } from '../systems/PixelFont';
import { gamepadManager } from '../systems/gamepad';
import {
  formatCharacterShortLabel,
  formatLoadingLabel,
  getDefaultTagForCharacter,
  getLoadingDotCount,
  isAllowedTagChar,
  RANKING_DEFAULT_LIMIT,
  RANKING_TAG_LENGTH,
  resolveRankingTableState,
  slotsToTag,
  stepTagChar,
  tagToSlots,
  type NewRankingRun,
  type RankingEntry,
  type RankingScope,
  type RankingTableState,
  type RemoteRankingStatus,
} from '../systems/ranking';
import { rankingManager } from '../systems/RankingManager';
import { soundManager } from '../systems/SoundManager';
import { touchControls } from '../ui/TouchControls';

type RankingMode = 'entry' | 'view';
type ViewActionId = 'retry' | 'title';

const SLOT_W = 42;
const SLOT_H = 44;
const SLOT_GAP = 10;
const SLOTS_TOTAL_W =
  RANKING_TAG_LENGTH * SLOT_W + (RANKING_TAG_LENGTH - 1) * SLOT_GAP; // 250
const SLOTS_START_X = Math.floor((GAME_CONFIG.WIDTH - SLOTS_TOTAL_W) / 2); // 115
const SLOT_Y = 108;
const ARROW_BTN_H = 22;

const TABLE_X = 24;
const TABLE_W = 432;
const TABLE_Y_COMPACT = 48;
const TABLE_H_COMPACT = 172;
const TABLE_Y_TABBED = 57;
const TABLE_H_TABBED = 165;

interface SlotVisual {
  readonly index: number;
  readonly x: number;
  readonly boxGfx: Phaser.GameObjects.Graphics;
  readonly charText: Phaser.GameObjects.BitmapText;
  readonly prevText: Phaser.GameObjects.BitmapText;
  readonly nextText: Phaser.GameObjects.BitmapText;
}

interface ActionButtonVisual {
  readonly id: ViewActionId;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly primary: boolean;
  readonly gfx: Phaser.GameObjects.Graphics;
  readonly labelText: Phaser.GameObjects.BitmapText;
}

export class RankingScene extends Phaser.Scene {
  private bgFar: Phaser.GameObjects.TileSprite | null = null;
  private bgMid: Phaser.GameObjects.TileSprite | null = null;

  private mode: RankingMode = 'view';
  private entryRun: NewRankingRun | null = null;
  private highlightEntryId: string | null = null;
  private fromRun = false;
  private isTransitioning = false;

  // Entry mode state
  private slots: string[] = ['N', 'A', 'C', 'H', 'O'];
  private activeSlot = 0;
  private entryContainer: Phaser.GameObjects.Container | null = null;
  private slotVisuals: SlotVisual[] = [];
  private upArrowGfx: Phaser.GameObjects.Graphics | null = null;
  private downArrowGfx: Phaser.GameObjects.Graphics | null = null;
  private upArrowZone: Phaser.GameObjects.Zone | null = null;
  private downArrowZone: Phaser.GameObjects.Zone | null = null;
  private cursorBlinkTween: Phaser.Tweens.Tween | null = null;
  private previewTagText: Phaser.GameObjects.BitmapText | null = null;

  // View mode state
  private viewContainer: Phaser.GameObjects.Container | null = null;
  private viewButtons: ActionButtonVisual[] = [];
  private viewFocusIndex = 0;
  private viewScope: RankingScope = 'local';
  private remoteEntries: RankingEntry[] | null = null;
  private remoteStatus: RemoteRankingStatus = 'idle';
  private remoteFetchSeq = 0;
  private loaderElapsedMs = 0;
  private lastLoaderDotCount = 0;
  private loaderTitleText: Phaser.GameObjects.BitmapText | null = null;
  private loaderShadowText: Phaser.GameObjects.BitmapText | null = null;
  private highlightTween: Phaser.Tweens.Tween | null = null;
  private sourceBadgeText!: Phaser.GameObjects.BitmapText;
  private footerHintText!: Phaser.GameObjects.BitmapText;

  constructor() {
    super(SCENE_KEYS.RANKING);
  }

  public init(data?: RankingSceneData): void {
    this.entryRun = data?.entryRun ?? null;
    this.highlightEntryId = data?.highlightEntryId ?? null;
    this.fromRun = Boolean(data?.fromRun || data?.entryRun);
    this.mode = this.entryRun && this.entryRun.score > 0 ? 'entry' : 'view';

    // Consume one-shot run payload immediately so Phaser's cached scene.settings.data
    // can never re-open arcade name entry when returning to RANKING from TitleScene.
    if (this.sys?.settings) {
      this.sys.settings.data = {};
    }
  }

  public create(): void {
    this.isTransitioning = false;
    this.activeSlot = 0;
    this.slotVisuals = [];
    this.entryContainer = null;
    this.viewContainer = null;
    this.viewButtons = [];
    this.viewFocusIndex = 0;
    this.viewScope = rankingManager.hasRemoteProvider() ? 'global' : 'local';
    this.remoteEntries = null;
    this.remoteStatus = 'idle';
    this.remoteFetchSeq = 0;
    this.loaderElapsedMs = 0;
    this.lastLoaderDotCount = 0;
    this.loaderTitleText = null;
    this.loaderShadowText = null;
    this.cursorBlinkTween = null;
    this.highlightTween = null;
    this.upArrowGfx = null;
    this.downArrowGfx = null;
    this.upArrowZone = null;
    this.downArrowZone = null;
    this.previewTagText = null;

    touchControls.setGameplayVisible(false);
    touchControls.hideMenu();
    soundManager.bindAutoUnlock();
    soundManager.playMusic('title');
    this.cameras.main.fadeIn(240, 0, 0, 0);

    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;
    const cx = w / 2;

    this.createBackdrop(w, h);
    this.createTopBar(w);

    this.footerHintText = createPixelText(
      this,
      cx,
      259,
      '',
      8,
      0x94a3b8
    ).setOrigin(0.5);

    if (this.mode === 'entry' && this.entryRun) {
      const initialTag =
        rankingManager.getLastTag() ??
        getDefaultTagForCharacter(this.entryRun.characterId);
      this.slots = tagToSlots(initialTag);
      this.buildEntryMode();
    } else {
      this.buildViewMode();
    }

    this.syncDocumentDataset();
    this.bindInputs();
    gamepadManager.syncMenuEdges();
  }

  public override update(time: number, delta: number): void {
    const dt = delta / 1000;
    if (this.bgFar) this.bgFar.tilePositionX += dt * 10;
    if (this.bgMid) this.bgMid.tilePositionX += dt * 22;

    this.updateLoadingDots(delta);
    this.pollGamepadMenu(time);
  }

  private updateLoadingDots(delta: number): void {
    if (this.mode !== 'view' || this.remoteStatus !== 'loading') return;
    this.loaderElapsedMs += delta;
    const dotCount = getLoadingDotCount(this.loaderElapsedMs);
    if (dotCount === this.lastLoaderDotCount) return;
    this.lastLoaderDotCount = dotCount;

    const loaderLabel = formatLoadingLabel('CARGANDO', dotCount);
    this.loaderTitleText?.setText(loaderLabel);
    this.loaderShadowText?.setText(loaderLabel);
    if (this.viewScope === 'global' && rankingManager.hasRemoteProvider()) {
      this.sourceBadgeText.setText(formatLoadingLabel('SINCRONIZANDO', dotCount));
    }
  }

  private pollGamepadMenu(time: number): void {
    const pad = gamepadManager.pollMenu(time);
    if (!pad.connected) return;
    if (pad.anyPressed) {
      soundManager.unlock();
    }
    if (this.isTransitioning || touchControls.isPortraitLocked()) return;

    if (this.mode === 'entry') {
      if (pad.up) {
        this.stepActiveSlot(1);
      } else if (pad.down) {
        this.stepActiveSlot(-1);
      } else if (pad.left) {
        this.moveActiveSlot(-1);
      } else if (pad.right) {
        this.moveActiveSlot(1);
      } else if (pad.confirm || pad.pause) {
        this.confirmEntrySave();
      } else if (pad.back) {
        soundManager.playMenuMove();
        this.switchToViewMode(null);
      }
      return;
    }

    if (pad.back) {
      this.executeViewAction('title');
      return;
    }

    if ((pad.tabPrev || pad.tabNext) && rankingManager.hasRemoteProvider()) {
      soundManager.playMenuMove();
      this.viewScope = this.viewScope === 'global' ? 'local' : 'global';
      this.buildViewMode(false);
      this.syncDocumentDataset();
      return;
    }

    if ((pad.left || pad.right || pad.up || pad.down) && this.viewButtons.length > 1) {
      this.viewFocusIndex =
        (this.viewFocusIndex + 1) % this.viewButtons.length;
      soundManager.playMenuMove();
      this.refreshViewButtons();
      return;
    }

    if (pad.confirm || pad.pause) {
      const target = this.viewButtons[this.viewFocusIndex];
      this.executeViewAction(target ? target.id : 'title');
    }
  }

  private syncDocumentDataset(): void {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.scene = SCENE_KEYS.RANKING;
    document.documentElement.dataset.rankingMode = this.mode;
    document.documentElement.dataset.rankingScope = this.viewScope;
    document.documentElement.dataset.rankingStatus =
      this.viewScope === 'global' ? this.remoteStatus : 'local';
    document.documentElement.dataset.rankingTag = slotsToTag(this.slots);
    const localEntries = rankingManager.getLocalEntries(RANKING_DEFAULT_LIMIT);
    const tableState = resolveRankingTableState(
      this.viewScope,
      this.remoteStatus,
      this.remoteEntries,
      localEntries.length
    );
    const activeEntries =
      tableState === 'loading'
        ? []
        : this.viewScope === 'global' && this.remoteEntries !== null
          ? this.remoteEntries
          : localEntries;
    document.documentElement.dataset.rankingCount = String(activeEntries.length);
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
    overlay.fillStyle(0x090b10, hasRealBg ? 0.78 : 0.84);
    overlay.fillRect(0, 0, w, h);

    overlay.lineStyle(1, 0x1e293b, 0.32);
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

  private createTopBar(w: number): void {
    createPixelText(this, 10, 5, 'THE UNDERGROUND', 8, 0x94a3b8);
    this.sourceBadgeText = createPixelText(
      this,
      w - 10,
      5,
      rankingManager.hasRemoteProvider() ? 'RANKING GLOBAL' : 'RANKING LOCAL',
      8,
      0x38bdf8
    ).setOrigin(1, 0);
  }

  // ---------------------------------------------------------------------------
  // Mode 1: Classic 5-Letter Arcade Name Entry
  // ---------------------------------------------------------------------------

  private buildEntryMode(): void {
    this.destroyActiveModeContainer();
    const run = this.entryRun;
    if (!run) {
      this.mode = 'view';
      this.buildViewMode();
      return;
    }

    const cx = GAME_CONFIG.WIDTH / 2;
    const container = this.add.container(0, 0);

    // Header trim + title
    const trim = this.add.graphics();
    trim.fillStyle(0xf97316, 0.85);
    trim.fillRect(36, 33, 56, 2);
    trim.fillRect(GAME_CONFIG.WIDTH - 92, 33, 56, 2);
    container.add(trim);

    container.add(
      createPixelText(this, cx + 2, 35, 'INGRESA TU NOMBRE', 16, 0x9a3412).setOrigin(
        0.5
      )
    );
    container.add(
      createPixelText(this, cx, 33, 'INGRESA TU NOMBRE', 16, 0xfacc15).setOrigin(0.5)
    );

    // Score & run summary plate
    const summaryW = 368;
    const summaryX = cx - summaryW / 2;
    const summaryY = 50;
    const summaryGfx = this.add.graphics();
    summaryGfx.fillStyle(0x0f172a, 0.94);
    summaryGfx.fillRect(summaryX, summaryY, summaryW, 20);
    summaryGfx.lineStyle(1, run.isNewHighScore ? 0xfacc15 : 0x334155, 1);
    summaryGfx.strokeRect(summaryX, summaryY, summaryW, 20);
    container.add(summaryGfx);

    const paddedScore = this.padScore(run.score);
    const charLabel = formatCharacterShortLabel(run.characterId);
    const summaryText = run.isNewHighScore
      ? `NEW RECORD!  SCORE ${paddedScore}  |  ${charLabel}  |  ${run.stage}`
      : `SCORE ${paddedScore}  |  ${charLabel}  |  ${run.stage}`;
    container.add(
      createPixelText(
        this,
        cx,
        summaryY + 10,
        summaryText,
        8,
        run.isNewHighScore ? 0xfacc15 : 0xe2e8f0
      ).setOrigin(0.5)
    );

    // Active slot UP/DOWN pixel arrow controls (positioned dynamically over activeSlot)
    this.upArrowGfx = this.add.graphics();
    this.downArrowGfx = this.add.graphics();
    container.add([this.upArrowGfx, this.downArrowGfx]);

    this.upArrowZone = this.add
      .zone(SLOTS_START_X + SLOT_W / 2, SLOT_Y - 14, SLOT_W + 10, ARROW_BTN_H + 4)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.upArrowZone.on('pointerdown', () => {
      if (this.isTransitioning || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.stepActiveSlot(1);
    });

    this.downArrowZone = this.add
      .zone(
        SLOTS_START_X + SLOT_W / 2,
        SLOT_Y + SLOT_H + 14,
        SLOT_W + 10,
        ARROW_BTN_H + 4
      )
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.downArrowZone.on('pointerdown', () => {
      if (this.isTransitioning || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.stepActiveSlot(-1);
    });
    container.add([this.upArrowZone, this.downArrowZone]);

    // 5 letter tumbler slots
    this.slotVisuals = [];
    for (let i = 0; i < RANKING_TAG_LENGTH; i++) {
      const sx = SLOTS_START_X + i * (SLOT_W + SLOT_GAP);
      const boxGfx = this.add.graphics();
      const prevText = createPixelText(
        this,
        sx + SLOT_W / 2,
        SLOT_Y + 6,
        '',
        8,
        0x475569
      ).setOrigin(0.5);
      const charText = createPixelText(
        this,
        sx + SLOT_W / 2,
        SLOT_Y + SLOT_H / 2 + 1,
        this.slots[i],
        24,
        0xf8fafc
      ).setOrigin(0.5);
      const nextText = createPixelText(
        this,
        sx + SLOT_W / 2,
        SLOT_Y + SLOT_H - 5,
        '',
        8,
        0x475569
      ).setOrigin(0.5);

      const hitZone = this.add
        .zone(sx + SLOT_W / 2, SLOT_Y + SLOT_H / 2, SLOT_W, SLOT_H)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      hitZone.on('pointerdown', () => {
        if (this.isTransitioning || touchControls.isPortraitLocked()) return;
        soundManager.unlock();
        if (this.activeSlot !== i) {
          this.activeSlot = i;
          soundManager.playMenuMove();
          this.refreshEntryVisuals();
        } else {
          this.stepActiveSlot(1);
        }
      });

      container.add([boxGfx, prevText, charText, nextText, hitZone]);
      this.slotVisuals.push({
        index: i,
        x: sx,
        boxGfx,
        charText,
        prevText,
        nextText,
      });
    }

    // Live sanitized tag preview
    this.previewTagText = createPixelText(
      this,
      cx,
      186,
      `TAG: ${slotsToTag(this.slots)}`,
      8,
      0x38bdf8
    ).setOrigin(0.5);
    container.add(this.previewTagText);

    // Action buttons: GUARDAR + OMITIR
    const btnY = 204;
    const btnH = 28;
    const saveW = 148;
    const skipW = 104;
    const btnGap = 14;
    const saveX = cx - (saveW + skipW + btnGap) / 2;
    const skipX = saveX + saveW + btnGap;

    const saveGfx = this.add.graphics();
    saveGfx.fillStyle(0xb45309, 0.96);
    saveGfx.fillRect(saveX, btnY, saveW, btnH);
    saveGfx.fillStyle(0xf59e0b, 0.28);
    saveGfx.fillRect(saveX + 2, btnY + 2, saveW - 4, 8);
    saveGfx.lineStyle(2, 0xfef08a, 1);
    saveGfx.strokeRect(saveX, btnY, saveW, btnH);

    const saveLabel = createPixelText(
      this,
      saveX + saveW / 2,
      btnY + btnH / 2,
      'GUARDAR',
      16,
      0xfefce8
    ).setOrigin(0.5);

    const saveZone = this.add
      .zone(saveX + saveW / 2, btnY + btnH / 2, saveW, btnH)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    saveZone.on('pointerdown', () => {
      if (this.isTransitioning || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.confirmEntrySave();
    });

    const skipGfx = this.add.graphics();
    skipGfx.fillStyle(0x1e293b, 0.94);
    skipGfx.fillRect(skipX, btnY, skipW, btnH);
    skipGfx.lineStyle(1, 0x64748b, 1);
    skipGfx.strokeRect(skipX, btnY, skipW, btnH);

    const skipLabel = createPixelText(
      this,
      skipX + skipW / 2,
      btnY + btnH / 2,
      'OMITIR',
      8,
      0xcbd5e1
    ).setOrigin(0.5);

    const skipZone = this.add
      .zone(skipX + skipW / 2, btnY + btnH / 2, skipW, btnH)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    skipZone.on('pointerdown', () => {
      if (this.isTransitioning || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      soundManager.playMenuMove();
      this.switchToViewMode(null);
    });

    container.add([
      saveGfx,
      saveLabel,
      saveZone,
      skipGfx,
      skipLabel,
      skipZone,
    ]);

    this.entryContainer = container;
    this.footerHintText.setText(
      touchControls.isTouchEnabled()
        ? 'TOCA LAS FLECHAS PARA ELEGIR LETRAS Y PULSA GUARDAR'
        : 'FLECHAS O TECLADO: LETRAS  |  ENTER: GUARDAR  |  ESC: OMITIR'
    );
    this.refreshEntryVisuals();
  }

  private refreshEntryVisuals(): void {
    this.cursorBlinkTween?.stop();
    this.cursorBlinkTween = null;

    for (const slot of this.slotVisuals) {
      const active = slot.index === this.activeSlot;
      const ch = this.slots[slot.index] ?? ' ';
      const displayCh = ch === ' ' ? '_' : ch;

      slot.boxGfx.clear();
      slot.boxGfx.fillStyle(active ? 0x1e293b : 0x0f172a, active ? 0.98 : 0.9);
      slot.boxGfx.fillRect(slot.x, SLOT_Y, SLOT_W, SLOT_H);

      if (active) {
        slot.boxGfx.fillStyle(0xf59e0b, 0.16);
        slot.boxGfx.fillRect(slot.x + 2, SLOT_Y + 2, SLOT_W - 4, 10);
      }

      slot.boxGfx.lineStyle(active ? 2 : 1, active ? 0xfacc15 : 0x334155, 1);
      slot.boxGfx.strokeRect(slot.x, SLOT_Y, SLOT_W, SLOT_H);

      slot.charText.setText(displayCh);
      slot.charText.setTint(
        active ? 0xfef08a : ch === ' ' ? 0x475569 : 0xe2e8f0
      );
      slot.charText.setAlpha(1);

      // Subtle adjacent tumbler hints on the active slot only
      if (active) {
        const upCh = stepTagChar(ch, 1);
        const dnCh = stepTagChar(ch, -1);
        slot.prevText.setText(upCh === ' ' ? '_' : upCh).setVisible(true);
        slot.nextText.setText(dnCh === ' ' ? '_' : dnCh).setVisible(true);
      } else {
        slot.prevText.setVisible(false);
        slot.nextText.setVisible(false);
      }
    }

    const activeVisual = this.slotVisuals[this.activeSlot];
    if (activeVisual && this.upArrowGfx && this.downArrowGfx) {
      const ax = activeVisual.x;
      const acx = ax + SLOT_W / 2;

      const upY = SLOT_Y - ARROW_BTN_H - 4;
      this.upArrowGfx.clear();
      this.upArrowGfx.fillStyle(0x162032, 0.96);
      this.upArrowGfx.fillRect(ax + 4, upY, SLOT_W - 8, ARROW_BTN_H);
      this.upArrowGfx.lineStyle(1, 0xf97316, 0.95);
      this.upArrowGfx.strokeRect(ax + 4, upY, SLOT_W - 8, ARROW_BTN_H);
      this.drawPixelTriangleUp(this.upArrowGfx, acx, upY + 6, 0xfacc15);
      this.upArrowZone?.setPosition(acx, upY + ARROW_BTN_H / 2);

      const dnY = SLOT_Y + SLOT_H + 4;
      this.downArrowGfx.clear();
      this.downArrowGfx.fillStyle(0x162032, 0.96);
      this.downArrowGfx.fillRect(ax + 4, dnY, SLOT_W - 8, ARROW_BTN_H);
      this.downArrowGfx.lineStyle(1, 0xf97316, 0.95);
      this.downArrowGfx.strokeRect(ax + 4, dnY, SLOT_W - 8, ARROW_BTN_H);
      this.drawPixelTriangleDown(this.downArrowGfx, acx, dnY + 15, 0xfacc15);
      this.downArrowZone?.setPosition(acx, dnY + ARROW_BTN_H / 2);

      this.cursorBlinkTween = this.tweens.add({
        targets: activeVisual.charText,
        alpha: 0.6,
        duration: 340,
        yoyo: true,
        repeat: -1,
      });
    }

    this.previewTagText?.setText(`TAG: ${slotsToTag(this.slots)}`);
    this.syncDocumentDataset();
  }

  private drawPixelTriangleUp(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    topY: number,
    color: number
  ): void {
    g.fillStyle(color, 1);
    for (let row = 0; row < 5; row++) {
      const half = row;
      g.fillRect(cx - half * 2 - 1, topY + row * 2, half * 4 + 2, 2);
    }
  }

  private drawPixelTriangleDown(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    bottomY: number,
    color: number
  ): void {
    g.fillStyle(color, 1);
    for (let row = 0; row < 5; row++) {
      const half = row;
      g.fillRect(cx - half * 2 - 1, bottomY - row * 2 - 2, half * 4 + 2, 2);
    }
  }

  private stepActiveSlot(delta: 1 | -1): void {
    this.slots[this.activeSlot] = stepTagChar(this.slots[this.activeSlot], delta);
    soundManager.playMenuMove();
    this.refreshEntryVisuals();
  }

  private moveActiveSlot(delta: 1 | -1): void {
    this.activeSlot =
      (this.activeSlot + delta + RANKING_TAG_LENGTH) % RANKING_TAG_LENGTH;
    soundManager.playMenuMove();
    this.refreshEntryVisuals();
  }

  private confirmEntrySave(): void {
    const run = this.entryRun;
    if (!run) {
      this.switchToViewMode(null);
      return;
    }

    const tag = slotsToTag(this.slots, getDefaultTagForCharacter(run.characterId));
    const saved = rankingManager.submitRun('arcade', {
      tag,
      score: run.score,
      characterId: run.characterId,
      stage: run.stage,
    });

    soundManager.playCoinStart();
    this.entryRun = null;
    this.switchToViewMode(saved?.id ?? null);
  }

  private switchToViewMode(highlightId: string | null): void {
    this.mode = 'view';
    this.highlightEntryId = highlightId;
    this.remoteEntries = null;
    this.remoteStatus = 'idle';
    this.buildViewMode(true);
    this.syncDocumentDataset();
  }

  // ---------------------------------------------------------------------------
  // Mode 2: Top 10 Hall of Fame Leaderboard
  // ---------------------------------------------------------------------------

  private buildViewMode(triggerRemoteFetch = true): void {
    this.destroyActiveModeContainer();
    const cx = GAME_CONFIG.WIDTH / 2;
    const hasRemote = rankingManager.hasRemoteProvider();
    if (!hasRemote) {
      this.viewScope = 'local';
    }

    const shouldStartRemoteFetch =
      hasRemote && triggerRemoteFetch && this.remoteStatus === 'idle';
    if (shouldStartRemoteFetch) {
      this.remoteStatus = 'loading';
      this.loaderElapsedMs = 0;
      this.lastLoaderDotCount = 0;
    }

    const tableY = hasRemote ? TABLE_Y_TABBED : TABLE_Y_COMPACT;
    const tableH = hasRemote ? TABLE_H_TABBED : TABLE_H_COMPACT;
    const titleY = hasRemote ? 28 : 33;

    const container = this.add.container(0, 0);

    // Header trim + title
    const trim = this.add.graphics();
    trim.fillStyle(0xf97316, 0.85);
    trim.fillRect(TABLE_X, titleY, 80, 2);
    trim.fillRect(TABLE_X + TABLE_W - 80, titleY, 80, 2);
    container.add(trim);

    container.add(
      createPixelText(this, cx + 2, titleY + 2, 'HALL OF FAME', 16, 0x9a3412).setOrigin(
        0.5
      )
    );
    container.add(
      createPixelText(this, cx, titleY, 'HALL OF FAME', 16, 0xfacc15).setOrigin(0.5)
    );

    if (hasRemote) {
      this.createScopeTabs(container, cx);
    }

    // Main framed leaderboard plate
    const frame = this.add.graphics();
    frame.fillStyle(0x090b10, 0.92);
    frame.fillRect(TABLE_X, tableY, TABLE_W, tableH);
    frame.fillStyle(0x162032, 0.96);
    frame.fillRect(TABLE_X + 1, tableY + 1, TABLE_W - 2, 15);
    frame.lineStyle(2, 0x334155, 1);
    frame.strokeRect(TABLE_X, tableY, TABLE_W, tableH);
    frame.lineStyle(1, 0xf97316, 0.85);
    frame.lineBetween(TABLE_X + 1, tableY + 16, TABLE_X + TABLE_W - 1, tableY + 16);
    container.add(frame);

    // Column headers
    const colRankX = TABLE_X + 12;
    const colTagX = TABLE_X + 54;
    const colHeroX = TABLE_X + 166;
    const colStageX = TABLE_X + 256;
    const colScoreX = TABLE_X + TABLE_W - 12;
    const headerY = tableY + 4;

    container.add([
      createPixelText(this, colRankX, headerY, 'POS', 8, 0xfbbf24),
      createPixelText(this, colTagX, headerY, 'NOMBRE', 8, 0xfbbf24),
      createPixelText(this, colHeroX, headerY, 'HERO', 8, 0xfbbf24),
      createPixelText(this, colStageX, headerY, 'STAGE', 8, 0xfbbf24),
      createPixelText(this, colScoreX, headerY, 'SCORE', 8, 0xfbbf24).setOrigin(
        1,
        0
      ),
    ]);

    const localEntries = rankingManager.getLocalEntries(RANKING_DEFAULT_LIMIT);
    const tableState = resolveRankingTableState(
      this.viewScope,
      this.remoteStatus,
      this.remoteEntries,
      localEntries.length
    );
    const entries =
      this.viewScope === 'global' && this.remoteEntries !== null
        ? this.remoteEntries
        : localEntries;

    this.renderLeaderboardRows(
      container,
      tableState,
      entries,
      tableY,
      colRankX,
      colTagX,
      colHeroX,
      colStageX,
      colScoreX
    );

    // Bottom navigation buttons
    this.viewButtons = [];
    const btnY = 227;
    const btnH = 24;

    if (this.fromRun) {
      const retryW = 166;
      const titleW = 132;
      const gap = 14;
      const startX = cx - (retryW + titleW + gap) / 2;

      this.viewButtons.push(
        this.makeViewButton(
          container,
          'retry',
          startX,
          btnY,
          retryW,
          btnH,
          'JUGAR DE NUEVO',
          true,
          0
        ),
        this.makeViewButton(
          container,
          'title',
          startX + retryW + gap,
          btnY,
          titleW,
          btnH,
          'TITULO',
          false,
          1
        )
      );
    } else {
      const backW = 188;
      this.viewButtons.push(
        this.makeViewButton(
          container,
          'title',
          cx - backW / 2,
          btnY,
          backW,
          btnH,
          'VOLVER AL TITULO',
          true,
          0
        )
      );
    }

    if (this.viewFocusIndex >= this.viewButtons.length) {
      this.viewFocusIndex = 0;
    }

    this.viewContainer = container;
    this.refreshViewButtons();
    this.updateSourceBadge();
    this.footerHintText.setText(
      touchControls.isTouchEnabled()
        ? hasRemote
          ? 'TOCA GLOBAL O ESTE EQUIPO PARA FILTRAR'
          : 'TOP 10 DE ESTE DISPOSITIVO  |  TOCA PARA CONTINUAR'
        : hasRemote
          ? 'TAB: GLOBAL/LOCAL  |  ENTER: SELECCIONAR  |  ESC: TITULO'
          : this.fromRun
            ? 'IZQ/DER + ENTER: SELECCIONAR  |  ESC: TITULO'
            : 'ENTER O ESC: VOLVER AL TITULO'
    );

    if (shouldStartRemoteFetch) {
      this.refreshRemoteLeaderboard();
    }
  }

  private createScopeTabs(
    container: Phaser.GameObjects.Container,
    cx: number
  ): void {
    const tabW = 116;
    const tabH = 14;
    const gap = 8;
    const startX = cx - (tabW * 2 + gap) / 2;
    const tabY = 40;

    const defs: ReadonlyArray<{ scope: RankingScope; label: string }> = [
      { scope: 'global', label: 'GLOBAL' },
      { scope: 'local', label: 'ESTE EQUIPO' },
    ];

    defs.forEach((def, idx) => {
      const x = startX + idx * (tabW + gap);
      const active = this.viewScope === def.scope;
      const g = this.add.graphics();
      g.fillStyle(active ? 0x0c4a6e : 0x0f172a, 0.96);
      g.fillRect(x, tabY, tabW, tabH);
      g.lineStyle(1, active ? 0x38bdf8 : 0x334155, 1);
      g.strokeRect(x, tabY, tabW, tabH);

      const txt = createPixelText(
        this,
        x + tabW / 2,
        tabY + tabH / 2,
        def.label,
        8,
        active ? 0xfef08a : 0x94a3b8
      ).setOrigin(0.5);

      const zone = this.add
        .zone(x + tabW / 2, tabY + tabH / 2, tabW, tabH + 4)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        if (this.isTransitioning || touchControls.isPortraitLocked()) return;
        if (this.viewScope === def.scope) return;
        soundManager.unlock();
        soundManager.playMenuMove();
        this.viewScope = def.scope;
        this.buildViewMode(false);
        this.syncDocumentDataset();
      });

      container.add([g, txt, zone]);
    });
  }

  private refreshRemoteLeaderboard(): void {
    const fetchSeq = ++this.remoteFetchSeq;
    this.remoteStatus = 'loading';
    this.updateSourceBadge();

    void rankingManager
      .fetchTop(RANKING_DEFAULT_LIMIT)
      .then(({ entries, source }) => {
        if (
          fetchSeq !== this.remoteFetchSeq ||
          !this.scene.isActive(SCENE_KEYS.RANKING) ||
          this.mode !== 'view'
        ) {
          return;
        }
        this.remoteEntries = entries;
        this.remoteStatus = source === 'remote' ? 'live' : 'offline';
        this.buildViewMode(false);
        this.syncDocumentDataset();
      })
      .catch(() => {
        if (
          fetchSeq !== this.remoteFetchSeq ||
          !this.scene.isActive(SCENE_KEYS.RANKING)
        ) {
          return;
        }
        this.remoteEntries = rankingManager.getLocalEntries(RANKING_DEFAULT_LIMIT);
        this.remoteStatus = 'offline';
        if (this.mode === 'view') {
          this.buildViewMode(false);
          this.syncDocumentDataset();
        } else {
          this.updateSourceBadge();
        }
      });
  }

  private updateSourceBadge(): void {
    if (!rankingManager.hasRemoteProvider()) {
      this.sourceBadgeText.setText('RANKING LOCAL');
      this.sourceBadgeText.setTint(0x38bdf8);
      return;
    }
    if (this.viewScope === 'local') {
      this.sourceBadgeText.setText('ESTE EQUIPO');
      this.sourceBadgeText.setTint(0x38bdf8);
      return;
    }
    if (this.remoteStatus === 'loading') {
      const dots = getLoadingDotCount(this.loaderElapsedMs);
      this.sourceBadgeText.setText(formatLoadingLabel('SINCRONIZANDO', dots));
      this.sourceBadgeText.setTint(0xfacc15);
    } else if (this.remoteStatus === 'offline') {
      this.sourceBadgeText.setText('OFFLINE (LOCAL)');
      this.sourceBadgeText.setTint(0xfb923c);
    } else {
      this.sourceBadgeText.setText('RANKING GLOBAL');
      this.sourceBadgeText.setTint(0x4ade80);
    }
  }

  private renderLeaderboardRows(
    container: Phaser.GameObjects.Container,
    tableState: RankingTableState,
    entries: readonly RankingEntry[],
    tableY: number,
    colRankX: number,
    colTagX: number,
    colHeroX: number,
    colStageX: number,
    colScoreX: number
  ): void {
    const cx = GAME_CONFIG.WIDTH / 2;

    if (tableState === 'loading') {
      const dotCount = getLoadingDotCount(this.loaderElapsedMs);
      this.lastLoaderDotCount = dotCount;
      const loadingLabel = formatLoadingLabel('CARGANDO', dotCount);
      this.loaderShadowText = createPixelText(
        this,
        cx + 2,
        tableY + 74,
        loadingLabel,
        16,
        0x9a3412
      ).setOrigin(0.5);
      this.loaderTitleText = createPixelText(
        this,
        cx,
        tableY + 72,
        loadingLabel,
        16,
        0xfacc15
      ).setOrigin(0.5);
      container.add([
        this.loaderShadowText,
        this.loaderTitleText,
        createPixelText(
          this,
          cx,
          tableY + 98,
          'CONSULTANDO RANKING GLOBAL',
          8,
          0x38bdf8
        ).setOrigin(0.5),
      ]);
      return;
    }

    if (tableState === 'empty' || entries.length === 0) {
      container.add(
        createPixelText(
          this,
          cx,
          tableY + 72,
          'SIN REGISTROS TODAVIA',
          16,
          0x94a3b8
        ).setOrigin(0.5)
      );
      container.add(
        createPixelText(
          this,
          cx,
          tableY + 98,
          'JUGA UNA PARTIDA PARA ENTRAR AL TOP 10',
          8,
          0x64748b
        ).setOrigin(0.5)
      );
      return;
    }

    const rowH = 14;
    const startY = tableY + 19;
    const myDeviceId = rankingManager.getDeviceId();

    entries.slice(0, RANKING_DEFAULT_LIMIT).forEach((entry, idx) => {
      const y = startY + idx * rowH;
      const isHighlighted =
        this.highlightEntryId !== null && entry.id === this.highlightEntryId;
      const isOwnDevice =
        this.viewScope === 'global' && entry.deviceId === myDeviceId;

      const rowBg = this.add.graphics();
      if (isHighlighted) {
        rowBg.fillStyle(0x451a03, 0.96);
        rowBg.fillRect(TABLE_X + 3, y, TABLE_W - 6, rowH - 1);
        rowBg.lineStyle(1, 0xfacc15, 1);
        rowBg.strokeRect(TABLE_X + 3, y, TABLE_W - 6, rowH - 1);
      } else if (isOwnDevice) {
        rowBg.fillStyle(0x0c2738, 0.9);
        rowBg.fillRect(TABLE_X + 3, y, TABLE_W - 6, rowH - 1);
      } else {
        rowBg.fillStyle(idx % 2 === 0 ? 0x0f172a : 0x111a2e, 0.85);
        rowBg.fillRect(TABLE_X + 3, y, TABLE_W - 6, rowH - 1);
      }
      container.add(rowBg);

      const rankColor =
        idx === 0
          ? 0xfacc15
          : idx === 1
            ? 0xe2e8f0
            : idx === 2
              ? 0xfb923c
              : 0x94a3b8;
      const textY = y + 3;
      const rankStr = `${String(idx + 1).padStart(2, '0')}.`;
      const tagLabel = isOwnDevice ? `${entry.tag} *` : entry.tag;
      const tagText = createPixelText(
        this,
        colTagX,
        textY,
        tagLabel,
        8,
        isHighlighted
          ? 0xfef08a
          : isOwnDevice
            ? 0x7dd3fc
            : idx < 3
              ? rankColor
              : 0xf8fafc
      );
      const rankText = createPixelText(
        this,
        colRankX,
        textY,
        rankStr,
        8,
        isHighlighted ? 0xfacc15 : rankColor
      );
      const heroText = createPixelText(
        this,
        colHeroX,
        textY,
        formatCharacterShortLabel(entry.characterId),
        8,
        0x94a3b8
      );
      const stageText = createPixelText(
        this,
        colStageX,
        textY,
        entry.stage,
        8,
        entry.stage === 'CLEAR' ? 0x4ade80 : 0x38bdf8
      );
      const scoreText = createPixelText(
        this,
        colScoreX,
        textY,
        this.padScore(entry.score),
        8,
        isHighlighted ? 0xfef08a : idx === 0 ? 0xfacc15 : 0xf8fafc
      ).setOrigin(1, 0);

      container.add([rankText, tagText, heroText, stageText, scoreText]);

      if (isHighlighted) {
        this.highlightTween = this.tweens.add({
          targets: [rankText, tagText, scoreText],
          alpha: 0.55,
          duration: 380,
          yoyo: true,
          repeat: -1,
        });
      }
    });
  }

  private makeViewButton(
    container: Phaser.GameObjects.Container,
    id: ViewActionId,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    primary: boolean,
    index: number
  ): ActionButtonVisual {
    const gfx = this.add.graphics();
    const labelText = createPixelText(
      this,
      x + w / 2,
      y + h / 2,
      label,
      8,
      0xf8fafc
    ).setOrigin(0.5);

    const hitZone = this.add
      .zone(x + w / 2, y + h / 2, w, h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    hitZone.on('pointerover', () => {
      if (this.isTransitioning || touchControls.isPortraitLocked()) return;
      if (this.viewFocusIndex !== index) {
        this.viewFocusIndex = index;
        soundManager.playMenuMove();
        this.refreshViewButtons();
      }
    });

    hitZone.on('pointerdown', () => {
      if (this.isTransitioning || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.viewFocusIndex = index;
      this.refreshViewButtons();
      this.executeViewAction(id);
    });

    container.add([gfx, labelText, hitZone]);
    return { id, x, y, w, h, primary, gfx, labelText };
  }

  private refreshViewButtons(): void {
    this.viewButtons.forEach((btn, idx) => {
      const focused = idx === this.viewFocusIndex;
      btn.gfx.clear();

      if (focused && btn.primary) {
        btn.gfx.fillStyle(0xb45309, 0.96);
        btn.gfx.fillRect(btn.x, btn.y, btn.w, btn.h);
        btn.gfx.fillStyle(0xf59e0b, 0.28);
        btn.gfx.fillRect(btn.x + 2, btn.y + 2, btn.w - 4, 7);
      } else {
        btn.gfx.fillStyle(focused ? 0x1e293b : 0x0f172a, focused ? 0.96 : 0.92);
        btn.gfx.fillRect(btn.x, btn.y, btn.w, btn.h);
      }

      btn.gfx.lineStyle(
        focused ? 2 : 1,
        focused ? 0xfacc15 : btn.primary ? 0xf97316 : 0x334155,
        1
      );
      btn.gfx.strokeRect(btn.x, btn.y, btn.w, btn.h);

      btn.labelText.setTint(
        focused ? (btn.primary ? 0xfefce8 : 0xfacc15) : 0xcbd5e1
      );
    });
  }

  private executeViewAction(id: ViewActionId): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    soundManager.playMenuConfirm();

    const targetScene =
      id === 'retry' ? SCENE_KEYS.CHARACTER_SELECT : SCENE_KEYS.TITLE;

    this.cameras.main.fadeOut(220, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(targetScene);
      }
    );
  }

  private destroyActiveModeContainer(): void {
    this.cursorBlinkTween?.stop();
    this.cursorBlinkTween = null;
    this.highlightTween?.stop();
    this.highlightTween = null;

    if (this.entryContainer) {
      this.entryContainer.destroy(true);
      this.entryContainer = null;
    }
    if (this.viewContainer) {
      this.viewContainer.destroy(true);
      this.viewContainer = null;
    }
    this.slotVisuals = [];
    this.viewButtons = [];
    this.upArrowGfx = null;
    this.downArrowGfx = null;
    this.upArrowZone = null;
    this.downArrowZone = null;
    this.previewTagText = null;
    this.loaderTitleText = null;
    this.loaderShadowText = null;
  }

  private bindInputs(): void {
    const kb = this.input.keyboard!;
    const handledEvents = new WeakSet<KeyboardEvent>();

    const onKeyDown = (event: KeyboardEvent): void => {
      if (handledEvents.has(event)) return;
      handledEvents.add(event);
      if (this.isTransitioning || touchControls.isPortraitLocked()) return;

      if (this.mode === 'entry') {
        this.handleEntryKeyDown(event);
        return;
      }

      if (event.repeat) return;
      this.handleViewKeyDown(event);
    };

    const onMuteChanged = (): void => {
      // Keep event hook symmetric with other menu scenes
    };

    kb.on('keydown', onKeyDown);
    this.game.events.on(HUD_EVENTS.MUTE_CHANGED, onMuteChanged);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.destroyActiveModeContainer();
      this.entryRun = null;
      this.fromRun = false;
      this.mode = 'view';
      if (this.sys?.settings) {
        this.sys.settings.data = {};
      }
      kb.off('keydown', onKeyDown);
      this.game.events.off(HUD_EVENTS.MUTE_CHANGED, onMuteChanged);
    });
  }

  private handleEntryKeyDown(event: KeyboardEvent): void {
    const code = event.code;

    if (code === 'ArrowUp') {
      event.preventDefault();
      soundManager.unlock();
      this.stepActiveSlot(1);
      return;
    }
    if (code === 'ArrowDown') {
      event.preventDefault();
      soundManager.unlock();
      this.stepActiveSlot(-1);
      return;
    }
    if (code === 'ArrowLeft') {
      event.preventDefault();
      soundManager.unlock();
      this.moveActiveSlot(-1);
      return;
    }
    if (code === 'ArrowRight') {
      event.preventDefault();
      soundManager.unlock();
      this.moveActiveSlot(1);
      return;
    }

    if (event.repeat) return;

    if (code === 'Backspace') {
      event.preventDefault();
      soundManager.unlock();
      if (this.slots[this.activeSlot] !== ' ') {
        this.slots[this.activeSlot] = ' ';
      } else if (this.activeSlot > 0) {
        this.activeSlot -= 1;
        this.slots[this.activeSlot] = ' ';
      }
      soundManager.playMenuMove();
      this.refreshEntryVisuals();
      return;
    }

    if (code === 'Enter') {
      event.preventDefault();
      soundManager.unlock();
      this.confirmEntrySave();
      return;
    }

    if (code === 'Escape') {
      event.preventDefault();
      soundManager.unlock();
      soundManager.playMenuMove();
      this.switchToViewMode(null);
      return;
    }

    // Convenience on desktop keyboards: direct alphanumeric typing into slots
    if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) {
      const upper = event.key.toUpperCase();
      if (isAllowedTagChar(upper)) {
        event.preventDefault();
        soundManager.unlock();
        this.slots[this.activeSlot] = upper;
        if (this.activeSlot < RANKING_TAG_LENGTH - 1) {
          this.activeSlot += 1;
        }
        soundManager.playMenuMove();
        this.refreshEntryVisuals();
      }
    }
  }

  private handleViewKeyDown(event: KeyboardEvent): void {
    const code = event.code;

    if (code === 'Escape') {
      event.preventDefault();
      soundManager.unlock();
      this.executeViewAction('title');
      return;
    }

    if (
      (code === 'Tab' || code === 'KeyQ' || code === 'KeyE') &&
      rankingManager.hasRemoteProvider()
    ) {
      event.preventDefault();
      soundManager.unlock();
      soundManager.playMenuMove();
      this.viewScope = this.viewScope === 'global' ? 'local' : 'global';
      this.buildViewMode(false);
      this.syncDocumentDataset();
      return;
    }

    if (
      (code === 'ArrowLeft' ||
        code === 'KeyA' ||
        code === 'ArrowRight' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'KeyW' ||
        code === 'ArrowDown' ||
        code === 'KeyS') &&
      this.viewButtons.length > 1
    ) {
      event.preventDefault();
      soundManager.unlock();
      this.viewFocusIndex =
        (this.viewFocusIndex + 1) % this.viewButtons.length;
      soundManager.playMenuMove();
      this.refreshViewButtons();
      return;
    }

    if (code === 'Enter' || code === 'Space') {
      event.preventDefault();
      soundManager.unlock();
      const target = this.viewButtons[this.viewFocusIndex];
      this.executeViewAction(target ? target.id : 'title');
    }
  }

  private padScore(val: number): string {
    return String(Math.max(0, Math.floor(val))).padStart(6, '0');
  }
}
