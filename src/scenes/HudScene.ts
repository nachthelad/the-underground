import Phaser from 'phaser';
import { phaseFor } from '../entities/citadelPattern';
import { ASSET_KEYS } from '../config/assets';
import {
  DEFAULT_CHARACTER_ID,
  getCharacterConfig,
  type CharacterId,
} from '../config/characters';
import {
  ENEMY_CONFIG,
  GAME_CONFIG,
  HUD_EVENTS,
  PLAYER_CONFIG,
  SCENE_KEYS,
} from '../config/constants';
import type {
  BossHpSnapshot,
  BossWarningPayload,
  ContinuePromptPayload,
  GameOverPayload,
  HudSnapshot,
  RankingSceneData,
  StageClearSnapshot,
} from '../config/weapons';
import { highScoreManager } from '../systems/HighScoreManager';
import { gamepadManager } from '../systems/gamepad';
import { inputManager } from '../systems/InputManager';
import { createPixelText } from '../systems/PixelFont';
import { soundManager } from '../systems/SoundManager';
import type {
  StageTally,
  StageTallyLine,
  StageTallyLineKind,
} from '../systems/stageTally';
import { touchControls } from '../ui/TouchControls';

interface PauseRequestPayload {
  accepted: boolean;
}

const PAUSE_OPTIONS = [
  'CONTINUAR',
  'SONIDO',
  'MUSICA',
  'REINICIAR NIVEL',
  'SALIR',
] as const;

type GameOverActionId = 'ranking' | 'retry' | 'title';

interface GameOverOptionDef {
  readonly id: GameOverActionId;
  readonly label: string;
}

const GAME_OVER_ALL_OPTIONS: readonly GameOverOptionDef[] = [
  { id: 'ranking', label: 'GUARDAR EN RANKING' },
  { id: 'retry', label: 'RETRY STAGE 1' },
  { id: 'title', label: 'EXIT TO TITLE' },
];

export class HudScene extends Phaser.Scene {
  private characterId: CharacterId = DEFAULT_CHARACTER_ID;
  private gameplaySceneKey: string = SCENE_KEYS.GAME;
  private isPractice = false;
  private practiceBadgeContainer!: Phaser.GameObjects.Container;
  private portraitImage!: Phaser.GameObjects.Image;
  private pausePortraitImage!: Phaser.GameObjects.Image;
  private pauseCharSubHeader!: Phaser.GameObjects.BitmapText;
  private livesText!: Phaser.GameObjects.BitmapText;
  private scoreText!: Phaser.GameObjects.BitmapText;
  private creditText!: Phaser.GameObjects.BitmapText;
  private weaponText!: Phaser.GameObjects.BitmapText;
  private ammoText!: Phaser.GameObjects.BitmapText;
  private bombText!: Phaser.GameObjects.BitmapText;
  private muteText!: Phaser.GameObjects.BitmapText;
  private timeText!: Phaser.GameObjects.BitmapText;
  private stageText!: Phaser.GameObjects.BitmapText;

  private goContainer!: Phaser.GameObjects.Container;
  private goHideTimer: Phaser.Time.TimerEvent | null = null;
  private goBlinkTween: Phaser.Tweens.Tween | null = null;

  private bossWarningContainer!: Phaser.GameObjects.Container;
  private bossWarningSubText!: Phaser.GameObjects.BitmapText;
  private bossWarningTimer: Phaser.Time.TimerEvent | null = null;
  private bossWarningTween: Phaser.Tweens.Tween | null = null;

  private bossHpContainer!: Phaser.GameObjects.Container;
  private bossNameText!: Phaser.GameObjects.BitmapText;
  private bossHpFill!: Phaser.GameObjects.Graphics;

  private stageClearContainer!: Phaser.GameObjects.Container;
  private stageClearRowsContainer!: Phaser.GameObjects.Container;
  private stageClearHitZone!: Phaser.GameObjects.Zone;
  private scTitleText!: Phaser.GameObjects.BitmapText;
  private scSubText!: Phaser.GameObjects.BitmapText;
  private scTotalDotsText!: Phaser.GameObjects.BitmapText;
  private scTotalValText!: Phaser.GameObjects.BitmapText;
  private scCreditsText!: Phaser.GameObjects.BitmapText;
  private scNextText!: Phaser.GameObjects.BitmapText;
  private scPromptText!: Phaser.GameObjects.BitmapText;
  private stageClearTally: StageTally | null = null;
  private stageClearRows: Array<{
    line: StageTallyLine;
    valueText: Phaser.GameObjects.BitmapText;
    shown: number;
    target: number;
  }> = [];
  private stageClearTotalTarget = 0;
  private stageClearShownTotal = 0;
  private stageClearStep = 0;
  private stageClearTallyDone = false;
  private stageClearBonusEmitted = false;
  private stageClearCompleteEmitted = false;
  private stageClearNextTickSfxAt = 0;
  private stageClearHoldTimer: Phaser.Time.TimerEvent | null = null;
  private stageClearPromptTween: Phaser.Tweens.Tween | null = null;

  // Pause overlay
  private pauseContainer!: Phaser.GameObjects.Container;
  private pausePanelContainer!: Phaser.GameObjects.Container;
  private pauseSelectorGfx!: Phaser.GameObjects.Graphics;
  private pauseLedTween: Phaser.Tweens.Tween | null = null;
  private pauseOptionTexts: Phaser.GameObjects.BitmapText[] = [];
  private pauseHitZones: Phaser.GameObjects.Zone[] = [];
  private pauseSelectedIndex = 0;
  private isPaused = false;

  // Continue overlay
  private continueContainer!: Phaser.GameObjects.Container;
  private continueHitZones: Phaser.GameObjects.Zone[] = [];
  private continueNumberText!: Phaser.GameObjects.BitmapText;
  private continueCreditsText!: Phaser.GameObjects.BitmapText;
  private continueCountdownTimer: Phaser.Time.TimerEvent | null = null;
  private continueRemaining = 9;
  private isContinueActive = false;

  // Game Over overlay
  private gameOverContainer!: Phaser.GameObjects.Container;
  private finalScoreText!: Phaser.GameObjects.BitmapText;
  private highScoreText!: Phaser.GameObjects.BitmapText;
  private newHighScoreBadge!: Phaser.GameObjects.BitmapText;
  private gameOverOptionTexts: Phaser.GameObjects.BitmapText[] = [];
  private gameOverHitZones: Phaser.GameObjects.Zone[] = [];
  private gameOverVisibleOptions: GameOverOptionDef[] = [];
  private lastGameOverPayload: GameOverPayload | null = null;
  private gameOverSelectedIndex = 0;
  private isGameOver = false;

  private isStageClear = false;
  private isTransitioning = false;

  constructor() {
    super(SCENE_KEYS.HUD);
  }

  public init(data?: {
    characterId?: CharacterId;
    practice?: boolean;
    gameplaySceneKey?: string;
  }): void {
    this.characterId = data?.characterId ?? DEFAULT_CHARACTER_ID;
    this.gameplaySceneKey = data?.gameplaySceneKey ?? SCENE_KEYS.GAME;
    this.isPractice = Boolean(data?.practice);
  }

  public create(): void {
    this.isPaused = false;
    this.isContinueActive = false;
    this.isGameOver = false;
    this.isStageClear = false;
    this.isTransitioning = false;
    this.pauseSelectedIndex = 0;
    this.gameOverSelectedIndex = 0;
    this.pauseOptionTexts = [];
    this.pauseHitZones = [];
    this.continueHitZones = [];
    this.gameOverOptionTexts = [];
    this.gameOverHitZones = [];
    this.goHideTimer = null;
    this.goBlinkTween = null;
    this.bossWarningTimer = null;
    this.bossWarningTween = null;
    this.continueCountdownTimer = null;
    this.stageClearTally = null;
    this.stageClearRows = [];
    this.stageClearTotalTarget = 0;
    this.stageClearShownTotal = 0;
    this.stageClearStep = 0;
    this.stageClearTallyDone = false;
    this.stageClearBonusEmitted = false;
    this.stageClearCompleteEmitted = false;
    this.stageClearNextTickSfxAt = 0;
    this.stageClearHoldTimer = null;
    this.stageClearPromptTween = null;

    // Crisp dark arcade top HUD bar (28px tall)
    const bar = this.add.graphics();
    bar.fillStyle(0x090b10, 0.86);
    bar.fillRect(0, 0, GAME_CONFIG.WIDTH, 28);
    bar.fillStyle(0x334155, 0.95);
    bar.fillRect(0, 28, GAME_CONFIG.WIDTH, 1);

    const charCfg = getCharacterConfig(this.characterId);
    const initialPortrait = charCfg.portraitKey ?? ASSET_KEYS.UI_PORTRAIT;

    // 1P Portrait slot (48x48 real PNG or procedural fallback, scaled cleanly to 24x24)
    this.portraitImage = this.add
      .image(2, 2, initialPortrait)
      .setOrigin(0, 0)
      .setDisplaySize(24, 24);

    // 2-row x 4-column HUD grid.
    // Row 1 (y = 4): LIVES | TIME | WEAPON: AMMO | STAGE
    // Row 2 (y = 16): CREDIT | SCORE | BOMB | AUDIO
    const col1X = 30;
    const col2X = 150;
    const col3X = 248;
    const col4X = GAME_CONFIG.WIDTH - 6;
    const row1Y = 4;
    const row2Y = 16;

    this.livesText = createPixelText(
      this,
      col1X,
      row1Y,
      `${charCfg.shortName} x${PLAYER_CONFIG.INITIAL_LIVES}`,
      8,
      0xfbbf24
    );

    this.timeText = createPixelText(this, col2X, row1Y, 'TIME 000', 8, 0xfbbf24);

    this.weaponText = createPixelText(this, col3X, row1Y, 'PISTOL', 8, 0xe2e8f0);

    this.ammoText = createPixelText(this, col3X, row1Y, 'INF', 8, 0xf8fafc);

    this.stageText = createPixelText(
      this,
      col4X,
      row1Y,
      GAME_CONFIG.STAGE_LABEL,
      8,
      0xfbbf24
    ).setOrigin(1, 0);

    this.creditText = createPixelText(
      this,
      col1X,
      row2Y,
      `CREDIT ${String(GAME_CONFIG.INITIAL_CREDITS).padStart(2, '0')}`,
      8,
      0x38bdf8
    );

    this.scoreText = createPixelText(this, col2X, row2Y, 'SCORE 00000', 8, 0xf8fafc);

    this.bombText = createPixelText(
      this,
      col3X,
      row2Y,
      `BOMB ${PLAYER_CONFIG.INITIAL_BOMBS}`,
      8,
      0xa3e635
    );

    this.muteText = createPixelText(this, col4X, row2Y, '[M] AUDIO', 8, 0x94a3b8).setOrigin(1, 0);

    this.createPracticeBadge();
    this.createGoIndicator();
    this.createBossWarningBanner();
    this.createBossHpBar();
    this.createStageClearOverlay();
    this.createPauseOverlay();
    this.createContinueOverlay();
    this.createGameOverOverlay();

    const kb = this.input.keyboard!;
    const handleKeyDown = (event: KeyboardEvent): void => {
      this.onKeyDown(event);
    };
    kb.on('keydown', handleKeyDown);

    const handleStateUpdate = (snapshot: HudSnapshot): void => {
      this.applySnapshot(snapshot);
    };
    const handleGoPrompt = (): void => {
      this.showGoIndicator();
    };
    const handleBossWarning = (payload?: BossWarningPayload): void => {
      this.showBossWarning(payload);
    };
    const handleBossHp = (payload: BossHpSnapshot): void => {
      this.applyBossHp(payload);
    };
    const handleStageClear = (summary: StageClearSnapshot): void => {
      this.showStageClear(summary);
    };
    const handleContinuePrompt = (payload: ContinuePromptPayload): void => {
      this.showContinuePrompt(payload);
    };
    const handleGameOver = (payload: GameOverPayload): void => {
      this.showGameOverOverlay(payload);
    };
    const handleGameReset = (): void => {
      this.resetAllOverlays();
    };
    const handleMuteChanged = (muted: boolean): void => {
      this.updateMuteLabel(muted);
      this.refreshPauseMenuLabels();
    };
    const handleOrientationLocked = (locked: boolean): void => {
      if (this.continueCountdownTimer) {
        this.continueCountdownTimer.paused = locked;
      }
    };

    const unsubscribePause = inputManager.onPauseRequested(() => {
      this.handlePauseToggle();
    });

    touchControls.setMenuCallbacks({
      onResume: () => this.resumeFromPause(),
      onToggleSfx: () => this.toggleSfxFromPause(),
      onToggleMusic: () => this.toggleMusicFromPause(),
      onRestartStage: () => this.triggerFadeRestart(HUD_EVENTS.RESTART_STAGE),
      onExitToTitle: () => this.triggerExitToTitle(),
      onAcceptContinue: () => this.acceptContinue(),
      onGiveUpContinue: () => this.expireContinue(),
      onRetryFromGameOver: () =>
        this.triggerFadeRestart(HUD_EVENTS.RESTART_REQUESTED),
      onSaveRanking: () => this.triggerOpenRankingFromGameOver(),
    });

    this.game.events.on(HUD_EVENTS.STATE_UPDATED, handleStateUpdate);
    this.game.events.on(HUD_EVENTS.GO_PROMPT, handleGoPrompt);
    this.game.events.on(HUD_EVENTS.BOSS_WARNING, handleBossWarning);
    this.game.events.on(HUD_EVENTS.BOSS_HP_UPDATED, handleBossHp);
    this.game.events.on(HUD_EVENTS.STAGE_CLEAR, handleStageClear);
    this.game.events.on(HUD_EVENTS.CONTINUE_PROMPT, handleContinuePrompt);
    this.game.events.on(HUD_EVENTS.GAME_OVER, handleGameOver);
    this.game.events.on(HUD_EVENTS.GAME_RESET, handleGameReset);
    this.game.events.on(HUD_EVENTS.MUTE_CHANGED, handleMuteChanged);
    this.game.events.on(HUD_EVENTS.ORIENTATION_LOCKED, handleOrientationLocked);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb.off('keydown', handleKeyDown);
      unsubscribePause();
      touchControls.setMenuCallbacks(null);
      touchControls.hideMenu();
      this.goHideTimer?.remove(false);
      this.bossWarningTimer?.remove(false);
      this.continueCountdownTimer?.remove(false);
      this.stageClearHoldTimer?.remove(false);
      this.goBlinkTween?.stop();
      this.bossWarningTween?.stop();
      this.stageClearPromptTween?.stop();
      this.pauseLedTween?.stop();
      this.pauseLedTween = null;
      this.game.events.off(HUD_EVENTS.STATE_UPDATED, handleStateUpdate);
      this.game.events.off(HUD_EVENTS.GO_PROMPT, handleGoPrompt);
      this.game.events.off(HUD_EVENTS.BOSS_WARNING, handleBossWarning);
      this.game.events.off(HUD_EVENTS.BOSS_HP_UPDATED, handleBossHp);
      this.game.events.off(HUD_EVENTS.STAGE_CLEAR, handleStageClear);
      this.game.events.off(HUD_EVENTS.CONTINUE_PROMPT, handleContinuePrompt);
      this.game.events.off(HUD_EVENTS.GAME_OVER, handleGameOver);
      this.game.events.off(HUD_EVENTS.GAME_RESET, handleGameReset);
      this.game.events.off(HUD_EVENTS.MUTE_CHANGED, handleMuteChanged);
      this.game.events.off(HUD_EVENTS.ORIENTATION_LOCKED, handleOrientationLocked);
      this.game.events.emit(HUD_EVENTS.OVERLAY_STATE_CHANGED, false);
    });

    this.updateMuteLabel(soundManager.isMuted());
    gamepadManager.syncMenuEdges();
    this.game.events.emit(HUD_EVENTS.REQUEST_SYNC);
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.repeat) return;
    const code = event.code;

    if (code === 'KeyM') {
      soundManager.unlock();
      const muted = soundManager.toggleMute();
      this.updateMuteLabel(muted);
      this.refreshPauseMenuLabels();
      this.game.events.emit(HUD_EVENTS.MUTE_CHANGED, muted);
      return;
    }

    if (this.isTransitioning || touchControls.isPortraitLocked()) return;

    // 1. Continue countdown screen input
    if (this.isContinueActive) {
      if (code === 'Enter' || code === 'Space') {
        event.preventDefault();
        this.acceptContinue();
      } else if (code === 'Escape') {
        event.preventDefault();
        this.expireContinue();
      }
      return;
    }

    // 2. Game Over menu navigation
    if (this.isGameOver) {
      this.handleGameOverKeyDown(code, event);
      return;
    }

    // 2b. Stage Clear tally skip / confirm
    if (this.isStageClear) {
      if (code === 'Enter' || code === 'Space') {
        event.preventDefault();
        this.handleStageClearConfirm();
      }
      return;
    }

    // 3. Pause menu toggle & navigation
    const isPauseToggle = code === 'KeyP' || code === 'Escape';

    if (this.isPaused) {
      if (isPauseToggle) {
        event.preventDefault();
        this.resumeFromPause();
        return;
      }
      this.handlePauseKeyDown(code, event);
      return;
    }

    if (isPauseToggle && !this.isStageClear) {
      event.preventDefault();
      this.handlePauseToggle();
    }
  }

  private handlePauseToggle(): void {
    if (
      this.isTransitioning ||
      touchControls.isPortraitLocked() ||
      this.isContinueActive ||
      this.isGameOver ||
      this.isStageClear
    ) {
      return;
    }

    if (this.isPaused) {
      this.resumeFromPause();
      return;
    }

    const req: PauseRequestPayload = { accepted: false };
    this.game.events.emit(HUD_EVENTS.PAUSE_OPENED, req);
    if (req.accepted) {
      this.openPauseOverlay();
    }
  }

  // ---------------------------------------------------------------------------
  // Pause Overlay
  // ---------------------------------------------------------------------------

  private createPauseOverlay(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;
    const panelW = 286;
    const panelH = 200;
    const left = -panelW / 2;
    const top = -panelH / 2;

    // Dark atmospheric backdrop with subtle arcade CRT scanlines
    const dimBg = this.add.graphics();
    dimBg.fillStyle(0x06080e, 0.8);
    dimBg.fillRect(0, 0, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT);
    dimBg.fillStyle(0x000000, 0.24);
    for (let sy = 0; sy < GAME_CONFIG.HEIGHT; sy += 3) {
      dimBg.fillRect(0, sy, GAME_CONFIG.WIDTH, 1);
    }

    // Armored industrial steel pause frame (drawn in panel-local coords around 0,0)
    const frame = this.add.graphics();

    // Heavy cast drop shadow
    frame.fillStyle(0x000000, 0.7);
    frame.fillRect(left + 4, top + 4, panelW, panelH);

    // Outer dark iron border + 3D beveled metallic rim
    frame.fillStyle(0x0c0e14, 1);
    frame.fillRect(left, top, panelW, panelH);
    frame.fillStyle(0x64748b, 1);
    frame.fillRect(left + 1, top + 1, panelW - 2, 2);
    frame.fillRect(left + 1, top + 1, 2, panelH - 2);
    frame.fillStyle(0x1e2532, 1);
    frame.fillRect(left + 1, top + panelH - 3, panelW - 2, 2);
    frame.fillRect(left + panelW - 3, top + 1, 2, panelH - 2);

    // Main dark armored steel interior
    frame.fillStyle(0x111622, 0.98);
    frame.fillRect(left + 3, top + 3, panelW - 6, panelH - 6);

    // Subtle metallic tactical grid tint inside body
    frame.lineStyle(1, 0x1e293b, 0.45);
    for (let gx = left + 18; gx < left + panelW - 6; gx += 20) {
      frame.lineBetween(gx, top + 44, gx, top + panelH - 22);
    }

    // Inner amber tactical outline
    frame.lineStyle(1, 0xd97706, 0.75);
    frame.strokeRect(left + 4, top + 4, panelW - 8, panelH - 8);

    // Top industrial diagonal hazard stripe strip (6px tall)
    frame.fillStyle(0x14161b, 1);
    frame.fillRect(left + 5, top + 5, panelW - 10, 6);
    for (let sx = left + 5; sx < left + panelW - 5; sx += 14) {
      const wClip = Math.min(7, left + panelW - 5 - sx);
      frame.fillStyle(0xeab308, 0.95);
      frame.fillRect(sx, top + 5, wClip, 6);
      frame.fillStyle(0xb45309, 0.9);
      frame.fillRect(sx, top + 10, wClip, 1);
    }

    // Header compartment background
    frame.fillStyle(0x1a2030, 0.96);
    frame.fillRect(left + 5, top + 11, panelW - 10, 34);
    frame.fillStyle(0x0b0e14, 1);
    frame.fillRect(left + 5, top + 45, panelW - 10, 2);
    frame.fillStyle(0xf59e0b, 0.8);
    frame.fillRect(left + 5, top + 44, panelW - 10, 1);

    // 1P Portrait recessed steel socket on left side of header
    const portX = left + 12;
    const portY = top + 15;
    frame.fillStyle(0x090b10, 1);
    frame.fillRect(portX - 1, portY - 1, 28, 28);
    frame.lineStyle(1, 0xfbbf24, 0.9);
    frame.strokeRect(portX - 1, portY - 1, 28, 28);

    // 4 reinforced steel corner plates with rivets
    const cornerCoords = [
      [left + 6, top + 6],
      [left + panelW - 10, top + 6],
      [left + 6, top + panelH - 10],
      [left + panelW - 10, top + panelH - 10],
    ];
    for (const [rx, ry] of cornerCoords) {
      frame.fillStyle(0x94a3b8, 1);
      frame.fillRect(rx, ry, 2, 2);
      frame.fillStyle(0x090b10, 1);
      frame.fillRect(rx + 2, ry + 2, 1, 1);
    }

    // Footer bar at bottom of panel
    frame.fillStyle(0x0b0f18, 0.95);
    frame.fillRect(left + 5, top + panelH - 22, panelW - 10, 17);
    frame.fillStyle(0x334155, 0.9);
    frame.fillRect(left + 5, top + panelH - 22, panelW - 10, 1);

    // Hero portrait inside header socket
    const charCfg = getCharacterConfig(this.characterId);
    const portrait = this.add
      .image(portX, portY, charCfg.portraitKey ?? ASSET_KEYS.UI_PORTRAIT)
      .setOrigin(0, 0)
      .setDisplaySize(26, 26);
    this.pausePortraitImage = portrait;

    // Layered bold arcade PAUSED title + tactical sub-label
    const headingShadow = createPixelText(
      this,
      10,
      top + 25,
      'PAUSA',
      16,
      0x9a3412
    ).setOrigin(0.5);
    const heading = createPixelText(
      this,
      8,
      top + 23,
      'PAUSA',
      16,
      0xfacc15
    ).setOrigin(0.5);

    const subHeader = createPixelText(
      this,
      8,
      top + 38,
      charCfg.name,
      8,
      0x38bdf8
    ).setOrigin(0.5);
    this.pauseCharSubHeader = subHeader;

    // Blinking amber status LED on right side of header
    const statusLed = this.add
      .rectangle(left + panelW - 18, top + 27, 6, 6, 0xfacc15, 1)
      .setStrokeStyle(1, 0x7c2d12, 1);
    this.pauseLedTween?.stop();
    this.pauseLedTween = this.tweens.add({
      targets: statusLed,
      alpha: 0.25,
      duration: 420,
      yoyo: true,
      repeat: -1,
    });

    // Dynamic highlighted bar drawn behind the active menu option
    this.pauseSelectorGfx = this.add.graphics();

    const panelItems: Phaser.GameObjects.GameObject[] = [
      frame,
      portrait,
      headingShadow,
      heading,
      subHeader,
      statusLed,
      this.pauseSelectorGfx,
    ];

    this.pauseOptionTexts = PAUSE_OPTIONS.map((label, idx) => {
      const localY = top + 62 + idx * 22;
      const worldRowY = cy + localY;
      const hitZone = this.add
        .zone(cx, worldRowY, 240, 20)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      this.pauseHitZones.push(hitZone);

      hitZone.on('pointerover', () => {
        if (!this.isPaused || this.isTransitioning || touchControls.isPortraitLocked()) {
          return;
        }
        if (this.pauseSelectedIndex !== idx) {
          this.pauseSelectedIndex = idx;
          soundManager.playMenuMove();
          this.refreshPauseMenuLabels();
        }
      });

      hitZone.on('pointerdown', () => {
        if (!this.isPaused || this.isTransitioning || touchControls.isPortraitLocked()) {
          return;
        }
        soundManager.unlock();
        this.pauseSelectedIndex = idx;
        this.refreshPauseMenuLabels();
        this.executePauseOption(idx);
      });

      const txt = createPixelText(
        this,
        0,
        localY,
        label,
        8,
        0xcbd5e1
      ).setOrigin(0.5);
      panelItems.push(txt);
      return txt;
    });

    const hint = createPixelText(
      this,
      0,
      top + panelH - 13,
      'TAP / ENTER: OK   ESC: CONTINUAR',
      8,
      0x94a3b8
    ).setOrigin(0.5);
    panelItems.push(hint);

    this.pausePanelContainer = this.add.container(cx, cy, panelItems);

    this.pauseContainer = this.add
      .container(0, 0, [dimBg, this.pausePanelContainer, ...this.pauseHitZones])
      .setDepth(120)
      .setVisible(false);

    this.setZoneGroupEnabled(this.pauseHitZones, false);
    this.refreshPauseMenuLabels();
  }

  private openPauseOverlay(): void {
    this.isPaused = true;
    this.pauseSelectedIndex = 0;
    this.refreshPauseMenuLabels();

    if (touchControls.isTouchEnabled()) {
      this.pauseContainer.setVisible(false);
      this.setZoneGroupEnabled(this.pauseHitZones, false);
      touchControls.showPauseMenu(
        soundManager.isSfxMuted(),
        soundManager.isMusicMuted(),
        this.isPractice
      );
    } else {
      this.pauseContainer.setVisible(true);
      this.pausePanelContainer.setScale(0.94);
      this.pausePanelContainer.setAlpha(0.75);
      this.tweens.add({
        targets: this.pausePanelContainer,
        scaleX: 1,
        scaleY: 1,
        alpha: 1,
        duration: 120,
        ease: 'Back.easeOut',
      });
      this.setZoneGroupEnabled(this.pauseHitZones, true);
    }

    this.game.events.emit(HUD_EVENTS.OVERLAY_STATE_CHANGED, true);
    soundManager.playMenuMove();
  }

  private resumeFromPause(): void {
    this.isPaused = false;
    this.pauseContainer.setVisible(false);
    this.setZoneGroupEnabled(this.pauseHitZones, false);
    touchControls.hideMenu();
    gamepadManager.syncGameplayEdges();
    this.game.events.emit(HUD_EVENTS.OVERLAY_STATE_CHANGED, false);
    soundManager.playMenuConfirm();
    this.game.events.emit(HUD_EVENTS.PAUSE_RESUME);
  }

  private refreshPauseMenuLabels(): void {
    const sfxLabel = soundManager.isSfxMuted() ? 'SIN SONIDO' : 'SONIDO: ON';
    const musicLabel = soundManager.isMusicMuted() ? 'MUSICA: OFF' : 'MUSICA: ON';
    const panelH = 200;
    const top = -panelH / 2;

    if (this.pauseSelectorGfx) {
      this.pauseSelectorGfx.clear();
      // Draw subtle recessed slot backgrounds for all rows
      for (let idx = 0; idx < PAUSE_OPTIONS.length; idx++) {
        const localY = top + 62 + idx * 22;
        const selected = idx === this.pauseSelectedIndex;
        if (selected) {
          this.pauseSelectorGfx.fillStyle(0xf59e0b, 0.22);
          this.pauseSelectorGfx.fillRect(-120, localY - 9, 240, 18);
          this.pauseSelectorGfx.lineStyle(1, 0xfbbf24, 0.95);
          this.pauseSelectorGfx.strokeRect(-120, localY - 9, 240, 18);
          // Bright arcade side chevrons / accent bars
          this.pauseSelectorGfx.fillStyle(0xfacc15, 1);
          this.pauseSelectorGfx.fillRect(-120, localY - 9, 4, 18);
          this.pauseSelectorGfx.fillRect(116, localY - 9, 4, 18);
        } else {
          this.pauseSelectorGfx.fillStyle(0x1e293b, 0.45);
          this.pauseSelectorGfx.fillRect(-118, localY - 8, 236, 16);
          this.pauseSelectorGfx.lineStyle(1, 0x334155, 0.55);
          this.pauseSelectorGfx.strokeRect(-118, localY - 8, 236, 16);
        }
      }
    }

    this.pauseOptionTexts.forEach((txt, idx) => {
      const baseLabel =
        idx === 1
          ? sfxLabel
          : idx === 2
            ? musicLabel
            : idx === 4 && this.isPractice
              ? 'SALIR'
              : PAUSE_OPTIONS[idx];
      const selected = idx === this.pauseSelectedIndex;
      txt.setText(selected ? `> ${baseLabel} <` : baseLabel);
      if (selected) {
        txt.setTint(0xfef08a);
      } else if (
        (idx === 1 && soundManager.isSfxMuted()) ||
        (idx === 2 && soundManager.isMusicMuted())
      ) {
        txt.setTint(0xf87171);
      } else {
        txt.setTint(0xcbd5e1);
      }
    });

    touchControls.updatePauseAudioState(
      soundManager.isSfxMuted(),
      soundManager.isMusicMuted()
    );
  }

  private handlePauseKeyDown(code: string, event: KeyboardEvent): void {
    if (code === 'ArrowUp' || code === 'KeyW') {
      event.preventDefault();
      this.pauseSelectedIndex =
        (this.pauseSelectedIndex - 1 + PAUSE_OPTIONS.length) %
        PAUSE_OPTIONS.length;
      soundManager.playMenuMove();
      this.refreshPauseMenuLabels();
      return;
    }

    if (code === 'ArrowDown' || code === 'KeyS') {
      event.preventDefault();
      this.pauseSelectedIndex =
        (this.pauseSelectedIndex + 1) % PAUSE_OPTIONS.length;
      soundManager.playMenuMove();
      this.refreshPauseMenuLabels();
      return;
    }

    if (
      (this.pauseSelectedIndex === 1 || this.pauseSelectedIndex === 2) &&
      (code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'KeyA' ||
        code === 'KeyD')
    ) {
      event.preventDefault();
      if (this.pauseSelectedIndex === 1) {
        this.toggleSfxFromPause();
      } else {
        this.toggleMusicFromPause();
      }
      return;
    }

    if (code !== 'Enter' && code !== 'Space') return;
    event.preventDefault();
    this.executePauseOption(this.pauseSelectedIndex);
  }

  private executePauseOption(index: number): void {
    switch (index) {
      case 0: // RESUME
        this.resumeFromPause();
        break;
      case 1: // SFX: ON / OFF
        this.toggleSfxFromPause();
        break;
      case 2: // MUSIC: ON / OFF
        this.toggleMusicFromPause();
        break;
      case 3: // RESTART STAGE
        this.triggerFadeRestart(HUD_EVENTS.RESTART_STAGE);
        break;
      case 4: // EXIT TO TITLE
        this.triggerExitToTitle();
        break;
    }
  }

  private toggleSfxFromPause(): void {
    soundManager.unlock();
    const sfxMuted = soundManager.toggleSfxMute();
    const allMuted = soundManager.isMuted();
    this.updateMuteLabel(allMuted);
    this.refreshPauseMenuLabels();
    if (!sfxMuted) {
      soundManager.playMenuConfirm();
    }
    this.game.events.emit(HUD_EVENTS.MUTE_CHANGED, allMuted);
  }

  private toggleMusicFromPause(): void {
    soundManager.unlock();
    soundManager.toggleMusicMute();
    const allMuted = soundManager.isMuted();
    this.updateMuteLabel(allMuted);
    this.refreshPauseMenuLabels();
    if (!soundManager.isSfxMuted()) {
      soundManager.playMenuConfirm();
    }
    this.game.events.emit(HUD_EVENTS.MUTE_CHANGED, allMuted);
  }

  // ---------------------------------------------------------------------------
  // Continue? Overlay (9 -> 0 countdown)
  // ---------------------------------------------------------------------------

  private createContinueOverlay(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;

    const backdrop = this.add.graphics();
    backdrop.fillStyle(0x090b10, 0.82);
    backdrop.fillRect(0, 0, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT);
    backdrop.fillStyle(0x0f172a, 0.96);
    backdrop.fillRect(cx - 154, cy - 76, 308, 152);
    backdrop.lineStyle(2, 0x38bdf8, 0.95);
    backdrop.strokeRect(cx - 154, cy - 76, 308, 152);

    const title = createPixelText(
      this,
      cx,
      cy - 54,
      'CONTINUE?',
      16,
      0x38bdf8
    ).setOrigin(0.5);

    this.continueNumberText = createPixelText(
      this,
      cx,
      cy - 10,
      '9',
      32,
      0xfacc15
    ).setOrigin(0.5);

    this.continueCreditsText = createPixelText(
      this,
      cx,
      cy + 26,
      'CREDITS LEFT: 02',
      8,
      0xfbbf24
    ).setOrigin(0.5);

    const prompt = createPixelText(
      this,
      cx,
      cy + 44,
      'TAP / ENTER TO CONTINUE',
      8,
      0xf8fafc
    ).setOrigin(0.5);

    this.tweens.add({
      targets: prompt,
      alpha: 0.4,
      duration: 380,
      yoyo: true,
      repeat: -1,
    });

    const note = createPixelText(
      this,
      cx,
      cy + 62,
      'RESETS SCORE | TAP HERE / ESC: GIVE UP',
      8,
      0x94a3b8
    ).setOrigin(0.5);

    // Direct touch zones (non-overlapping): upper/main box accepts continue, bottom row gives up
    const continueHitZone = this.add
      .zone(cx, cy - 8, 300, 118)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    continueHitZone.on('pointerdown', () => {
      if (!this.isContinueActive || this.isTransitioning || touchControls.isPortraitLocked()) {
        return;
      }
      soundManager.unlock();
      this.acceptContinue();
    });

    const giveUpHitZone = this.add
      .zone(cx, cy + 62, 290, 20)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    giveUpHitZone.on('pointerdown', () => {
      if (!this.isContinueActive || this.isTransitioning || touchControls.isPortraitLocked()) {
        return;
      }
      soundManager.unlock();
      this.expireContinue();
    });

    this.continueHitZones.push(continueHitZone, giveUpHitZone);
    this.setZoneGroupEnabled(this.continueHitZones, false);

    this.continueContainer = this.add
      .container(0, 0, [
        backdrop,
        continueHitZone,
        giveUpHitZone,
        title,
        this.continueNumberText,
        this.continueCreditsText,
        prompt,
        note,
      ])
      .setDepth(115)
      .setVisible(false);
  }

  private showContinuePrompt(payload: ContinuePromptPayload): void {
    this.isContinueActive = true;
    this.isPaused = false;
    this.pauseContainer.setVisible(false);
    this.goHideTimer?.remove(false);
    this.goContainer.setVisible(false);

    this.continueRemaining = 9;
    this.continueNumberText.setText('9');
    this.continueNumberText.setTint(0xfacc15);
    this.continueCreditsText.setText(
      `CREDITS LEFT: ${String(payload.credits).padStart(2, '0')}`
    );
    if (touchControls.isTouchEnabled()) {
      this.continueContainer.setVisible(false);
      this.setZoneGroupEnabled(this.pauseHitZones, false);
      this.setZoneGroupEnabled(this.continueHitZones, false);
      touchControls.showContinueMenu(this.continueRemaining, payload.credits);
    } else {
      this.continueContainer.setVisible(true);
      this.setZoneGroupEnabled(this.pauseHitZones, false);
      this.setZoneGroupEnabled(this.continueHitZones, true);
    }
    this.game.events.emit(HUD_EVENTS.OVERLAY_STATE_CHANGED, true);
    soundManager.playCountdownTick(false);

    this.continueCountdownTimer?.remove(false);
    this.continueCountdownTimer = this.time.addEvent({
      delay: 1000,
      repeat: 9,
      callback: () => {
        if (!this.isContinueActive) return;
        this.continueRemaining -= 1;

        if (this.continueRemaining < 0) {
          this.expireContinue();
          return;
        }

        this.continueNumberText.setText(String(this.continueRemaining));
        touchControls.updateContinueCountdown(this.continueRemaining);
        this.continueNumberText.setTint(
          this.continueRemaining <= 3 ? 0xef4444 : 0xfacc15
        );
        this.continueNumberText.setScale(1.22);
        this.tweens.add({
          targets: this.continueNumberText,
          scale: 1,
          duration: 220,
          ease: 'Quad.easeOut',
        });
        soundManager.playCountdownTick(this.continueRemaining <= 3);

        if (this.continueRemaining === 0) {
          this.time.delayedCall(650, () => {
            if (this.isContinueActive) {
              this.expireContinue();
            }
          });
        }
      },
    });
  }

  private acceptContinue(): void {
    if (!this.isContinueActive) return;
    this.isContinueActive = false;
    this.continueCountdownTimer?.remove(false);
    this.continueCountdownTimer = null;
    this.continueContainer.setVisible(false);
    this.setZoneGroupEnabled(this.continueHitZones, false);
    touchControls.hideMenu();
    this.game.events.emit(HUD_EVENTS.OVERLAY_STATE_CHANGED, false);
    soundManager.playCoinStart();
    this.game.events.emit(HUD_EVENTS.CONTINUE_ACCEPTED);
  }

  private expireContinue(): void {
    if (!this.isContinueActive) return;
    this.isContinueActive = false;
    this.continueCountdownTimer?.remove(false);
    this.continueCountdownTimer = null;
    this.continueContainer.setVisible(false);
    this.setZoneGroupEnabled(this.continueHitZones, false);
    touchControls.hideMenu();
    this.game.events.emit(HUD_EVENTS.CONTINUE_EXPIRED);
  }

  // ---------------------------------------------------------------------------
  // Game Over Overlay
  // ---------------------------------------------------------------------------

  private createGameOverOverlay(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;

    const backdrop = this.add.graphics();
    backdrop.fillStyle(0x090b10, 0.84);
    backdrop.fillRect(0, 0, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT);
    backdrop.fillStyle(0x0f172a, 0.96);
    backdrop.fillRect(cx - 144, cy - 86, 288, 174);
    backdrop.lineStyle(2, 0xef4444, 0.95);
    backdrop.strokeRect(cx - 144, cy - 86, 288, 174);

    const title = createPixelText(
      this,
      cx,
      cy - 62,
      'GAME OVER',
      16,
      0xef4444
    ).setOrigin(0.5);

    this.finalScoreText = createPixelText(
      this,
      cx,
      cy - 34,
      'FINAL SCORE: 000000',
      8,
      0xfbbf24
    ).setOrigin(0.5);

    this.highScoreText = createPixelText(
      this,
      cx,
      cy - 18,
      'HIGH SCORE:  000000',
      8,
      0xcbd5e1
    ).setOrigin(0.5);

    this.newHighScoreBadge = createPixelText(
      this,
      cx,
      cy - 2,
      '*** NEW HIGH SCORE! ***',
      8,
      0xfacc15
    )
      .setOrigin(0.5)
      .setVisible(false);

    this.tweens.add({
      targets: this.newHighScoreBadge,
      alpha: 0.35,
      duration: 260,
      yoyo: true,
      repeat: -1,
    });

    const items: Phaser.GameObjects.GameObject[] = [
      backdrop,
      title,
      this.finalScoreText,
      this.highScoreText,
      this.newHighScoreBadge,
    ];

    this.gameOverVisibleOptions = [...GAME_OVER_ALL_OPTIONS];
    this.gameOverOptionTexts = GAME_OVER_ALL_OPTIONS.map((opt, idx) => {
      const rowY = cy + 20 + idx * 20;
      const hitZone = this.add
        .zone(cx, rowY, 240, 19)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      this.gameOverHitZones.push(hitZone);

      hitZone.on('pointerover', () => {
        if (!this.isGameOver || this.isTransitioning || touchControls.isPortraitLocked()) {
          return;
        }
        if (idx >= this.gameOverVisibleOptions.length) return;
        if (this.gameOverSelectedIndex !== idx) {
          this.gameOverSelectedIndex = idx;
          soundManager.playMenuMove();
          this.refreshGameOverMenuLabels();
        }
      });

      hitZone.on('pointerdown', () => {
        if (!this.isGameOver || this.isTransitioning || touchControls.isPortraitLocked()) {
          return;
        }
        if (idx >= this.gameOverVisibleOptions.length) return;
        soundManager.unlock();
        this.gameOverSelectedIndex = idx;
        this.refreshGameOverMenuLabels();
        this.executeGameOverOption(idx);
      });

      const txt = createPixelText(
        this,
        cx,
        rowY,
        opt.label,
        8,
        0xcbd5e1
      ).setOrigin(0.5);
      items.push(hitZone, txt);
      return txt;
    });

    this.gameOverContainer = this.add
      .container(0, 0, items)
      .setVisible(false)
      .setDepth(118);

    this.setZoneGroupEnabled(this.gameOverHitZones, false);
    this.refreshGameOverMenuLabels();
  }

  private showGameOverOverlay(payload: GameOverPayload): void {
    this.isGameOver = true;
    this.isContinueActive = false;
    this.isPaused = false;
    this.continueCountdownTimer?.remove(false);
    this.continueContainer.setVisible(false);
    this.pauseContainer.setVisible(false);
    this.goHideTimer?.remove(false);
    this.goBlinkTween?.stop();
    this.goContainer.setVisible(false);
    this.bossWarningTimer?.remove(false);
    this.bossWarningTween?.stop();
    this.bossWarningContainer.setVisible(false);
    this.bossHpContainer.setVisible(false);

    this.lastGameOverPayload = payload;
    const canSaveRanking = Boolean(
      payload.canSaveRanking && !this.isPractice && payload.finalScore > 0
    );
    this.gameOverVisibleOptions = canSaveRanking
      ? [...GAME_OVER_ALL_OPTIONS]
      : GAME_OVER_ALL_OPTIONS.filter((opt) => opt.id !== 'ranking');

    const pad6 = (v: number): string =>
      String(Math.max(0, Math.floor(v))).padStart(6, '0');

    this.finalScoreText.setText(`FINAL SCORE: ${pad6(payload.finalScore)}`);
    this.highScoreText.setText(`HIGH SCORE:  ${pad6(payload.highScore)}`);
    this.newHighScoreBadge.setVisible(payload.isNewHighScore);

    this.gameOverSelectedIndex = 0;
    this.refreshGameOverMenuLabels();
    this.setZoneGroupEnabled(this.pauseHitZones, false);
    this.setZoneGroupEnabled(this.continueHitZones, false);
    if (touchControls.isTouchEnabled()) {
      this.gameOverContainer.setVisible(false);
      this.setZoneGroupEnabled(this.gameOverHitZones, false);
      touchControls.showGameOverMenu(
        payload.finalScore,
        payload.highScore,
        payload.isNewHighScore,
        canSaveRanking
      );
    } else {
      this.gameOverContainer.setVisible(true);
      this.gameOverHitZones.forEach((zone, idx) => {
        if (zone.input) {
          zone.input.enabled = idx < this.gameOverVisibleOptions.length;
        }
      });
    }
    this.game.events.emit(HUD_EVENTS.OVERLAY_STATE_CHANGED, true);
  }

  private refreshGameOverMenuLabels(): void {
    const cy = GAME_CONFIG.HEIGHT / 2;
    const count = this.gameOverVisibleOptions.length;
    const startY = count === 3 ? cy + 20 : cy + 32;

    this.gameOverOptionTexts.forEach((txt, idx) => {
      const opt = this.gameOverVisibleOptions[idx];
      const zone = this.gameOverHitZones[idx];
      if (!opt) {
        txt.setVisible(false);
        if (zone?.input) zone.input.enabled = false;
        return;
      }
      const rowY = startY + idx * 20;
      txt.setVisible(true).setY(rowY);
      zone?.setY(rowY);
      const selected = idx === this.gameOverSelectedIndex;
      txt.setText(selected ? `> ${opt.label} <` : opt.label);
      txt.setTint(
        selected
          ? 0xfacc15
          : opt.id === 'ranking'
            ? 0xfbbf24
            : 0xcbd5e1
      );
    });
  }

  private handleGameOverKeyDown(code: string, event: KeyboardEvent): void {
    const count = Math.max(1, this.gameOverVisibleOptions.length);
    if (code === 'ArrowUp' || code === 'KeyW') {
      event.preventDefault();
      this.gameOverSelectedIndex = (this.gameOverSelectedIndex - 1 + count) % count;
      soundManager.playMenuMove();
      this.refreshGameOverMenuLabels();
      return;
    }

    if (code === 'ArrowDown' || code === 'KeyS') {
      event.preventDefault();
      this.gameOverSelectedIndex = (this.gameOverSelectedIndex + 1) % count;
      soundManager.playMenuMove();
      this.refreshGameOverMenuLabels();
      return;
    }

    if (code !== 'Enter' && code !== 'Space') return;
    event.preventDefault();
    this.executeGameOverOption(this.gameOverSelectedIndex);
  }

  private executeGameOverOption(index: number): void {
    const opt = this.gameOverVisibleOptions[index];
    if (!opt) return;
    if (opt.id === 'ranking') {
      this.triggerOpenRankingFromGameOver();
    } else if (opt.id === 'retry') {
      this.triggerFadeRestart(HUD_EVENTS.RESTART_REQUESTED);
    } else {
      this.triggerExitToTitle();
    }
  }

  private triggerOpenRankingFromGameOver(): void {
    if (this.isTransitioning) return;
    const payload = this.lastGameOverPayload;
    if (!payload || payload.finalScore <= 0 || this.isPractice) {
      this.triggerExitToTitle();
      return;
    }

    this.isTransitioning = true;
    this.isPaused = false;
    this.isGameOver = false;
    this.setZoneGroupEnabled(this.pauseHitZones, false);
    this.setZoneGroupEnabled(this.continueHitZones, false);
    this.setZoneGroupEnabled(this.gameOverHitZones, false);
    touchControls.hideMenu();

    soundManager.playMenuConfirm();
    soundManager.stopMusic();

    const rankingData: RankingSceneData = {
      entryRun: {
        score: payload.finalScore,
        characterId: payload.characterId ?? this.characterId,
        stage: payload.stage ?? 'ST-1',
        isNewHighScore: payload.isNewHighScore,
      },
      fromRun: true,
    };

    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.stop(this.gameplaySceneKey);
        this.scene.start(SCENE_KEYS.RANKING, rankingData);
      }
    );
  }

  private triggerFadeRestart(eventKey: string): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    this.isPaused = false;
    this.isGameOver = false;
    this.pauseContainer.setVisible(false);
    this.gameOverContainer.setVisible(false);
    this.setZoneGroupEnabled(this.pauseHitZones, false);
    this.setZoneGroupEnabled(this.continueHitZones, false);
    this.setZoneGroupEnabled(this.gameOverHitZones, false);
    touchControls.hideMenu();

    soundManager.playMenuConfirm();
    this.cameras.main.fadeOut(280, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.cameras.main.resetFX();
        this.isTransitioning = false;
        this.game.events.emit(eventKey);
      }
    );
  }

  private triggerExitToTitle(): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    this.isPaused = false;
    this.isGameOver = false;
    this.setZoneGroupEnabled(this.pauseHitZones, false);
    this.setZoneGroupEnabled(this.continueHitZones, false);
    this.setZoneGroupEnabled(this.gameOverHitZones, false);
    touchControls.hideMenu();

    soundManager.playMenuConfirm();
    soundManager.stopMusic();

    this.cameras.main.fadeOut(320, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.stop(this.gameplaySceneKey);
        this.scene.start(
          this.isPractice ? SCENE_KEYS.CONTROLS : SCENE_KEYS.TITLE
        );
      }
    );
  }

  private createPracticeBadge(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const w = 74;
    const h = 13;
    const x = cx - w / 2;
    const y = 30;

    const bg = this.add.graphics();
    bg.fillStyle(0x090b10, 0.88);
    bg.fillRect(x, y, w, h);
    bg.lineStyle(1, 0x38bdf8, 0.95);
    bg.strokeRect(x, y, w, h);

    const label = createPixelText(
      this,
      cx,
      y + 7,
      'PRACTICA',
      8,
      0x38bdf8
    ).setOrigin(0.5);

    this.practiceBadgeContainer = this.add
      .container(0, 0, [bg, label])
      .setDepth(75)
      .setVisible(this.isPractice);
  }

  // ---------------------------------------------------------------------------
  // Gameplay HUD Widgets (GO!, Boss Warning, Boss HP, Stage Clear)
  // ---------------------------------------------------------------------------

  private createGoIndicator(): void {
    const label = createPixelText(this, -22, 0, 'GO', 16, 0xfacc15).setOrigin(
      1,
      0.5
    );

    const arrow = this.add.graphics();
    arrow.fillStyle(0x7c2d12, 1);
    arrow.fillRect(-17, -5, 13, 10);
    arrow.fillTriangle(-5, -11, 10, 0, -5, 11);
    arrow.fillStyle(0xf97316, 1);
    arrow.fillRect(-16, -3, 12, 6);
    arrow.fillTriangle(-4, -8, 7, 0, -4, 8);
    arrow.fillStyle(0xfef08a, 1);
    arrow.fillRect(-15, -2, 11, 2);
    arrow.fillTriangle(-3, -5, 4, 0, -3, 2);

    this.goContainer = this.add
      .container(GAME_CONFIG.WIDTH - 18, 60, [label, arrow])
      .setDepth(80)
      .setVisible(false);
  }

  private showGoIndicator(): void {
    if (this.isGameOver || this.isContinueActive || this.isStageClear) return;

    this.goHideTimer?.remove(false);
    this.goBlinkTween?.stop();

    this.goContainer.setVisible(true);
    this.goContainer.setAlpha(1);

    this.goBlinkTween = this.tweens.add({
      targets: this.goContainer,
      alpha: 0.2,
      duration: 190,
      yoyo: true,
      repeat: -1,
    });

    this.goHideTimer = this.time.delayedCall(2500, () => {
      this.goBlinkTween?.stop();
      this.goContainer.setVisible(false);
      this.goContainer.setAlpha(1);
    });
  }

  private createBossWarningBanner(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = 104;

    const bg = this.add.graphics();
    bg.fillStyle(0x090b10, 0.9);
    bg.fillRect(cx - 196, cy - 28, 392, 56);
    bg.fillStyle(0xdc2626, 0.95);
    bg.fillRect(cx - 196, cy - 28, 392, 4);
    bg.fillRect(cx - 196, cy + 24, 392, 4);

    const heading = createPixelText(
      this,
      cx,
      cy - 9,
      'WARNING - BOSS APPROACHING',
      16,
      0xef4444
    ).setOrigin(0.5);

    this.bossWarningSubText = createPixelText(
      this,
      cx,
      cy + 12,
      `${ENEMY_CONFIG.TERRA_DREADNOUGHT.NAME} DETECTED`,
      8,
      0xfbbf24
    ).setOrigin(0.5);

    this.bossWarningContainer = this.add
      .container(0, 0, [bg, heading, this.bossWarningSubText])
      .setDepth(90)
      .setVisible(false);
  }

  private showBossWarning(payload?: BossWarningPayload): void {
    this.bossWarningTimer?.remove(false);
    this.bossWarningTween?.stop();

    const bossLabel = payload?.name ?? ENEMY_CONFIG.TERRA_DREADNOUGHT.NAME;
    this.bossWarningSubText.setText(`${bossLabel} DETECTED`);

    this.bossWarningContainer.setVisible(true);
    this.bossWarningContainer.setAlpha(1);

    this.bossWarningTween = this.tweens.add({
      targets: this.bossWarningContainer,
      alpha: 0.4,
      duration: 240,
      yoyo: true,
      repeat: -1,
    });

    this.bossWarningTimer = this.time.delayedCall(3000, () => {
      this.bossWarningTween?.stop();
      this.bossWarningContainer.setVisible(false);
      this.bossWarningContainer.setAlpha(1);
    });
  }

  private createBossHpBar(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const barW = 312;
    const barH = 8;
    const left = cx - barW / 2;
    const top = GAME_CONFIG.HEIGHT - 14;

    const frame = this.add.graphics();
    frame.fillStyle(0x090b10, 0.88);
    frame.fillRect(left - 6, top - 15, barW + 12, barH + 19);
    frame.lineStyle(1, 0x991b1b, 1);
    frame.strokeRect(left - 1, top - 1, barW + 2, barH + 2);

    this.bossNameText = createPixelText(
      this,
      cx,
      top - 8,
      ENEMY_CONFIG.TERRA_DREADNOUGHT.NAME,
      8,
      0xfca5a5
    ).setOrigin(0.5);

    this.bossHpFill = this.add.graphics();

    this.bossHpContainer = this.add
      .container(0, 0, [frame, this.bossNameText, this.bossHpFill])
      .setDepth(85)
      .setVisible(false);
  }

  private applyBossHp(payload: BossHpSnapshot): void {
    this.bossHpContainer.setVisible(payload.visible);
    if (!payload.visible) return;

    const cx = GAME_CONFIG.WIDTH / 2;
    const barW = 312;
    const barH = 8;
    const left = cx - barW / 2;
    const top = GAME_CONFIG.HEIGHT - 14;
    const ratio = Phaser.Math.Clamp(payload.hp / Math.max(1, payload.maxHp), 0, 1);

    const bastion = payload.name === ENEMY_CONFIG.BASTION.NAME;
    const label = bastion ? ` [FASE ${phaseFor(payload.hp, payload.maxHp)}]` : payload.enraged ? ' [OVERDRIVE]' : '';
    this.bossNameText.setText(payload.name + label);
    this.bossNameText.setTint(payload.enraged ? 0xfbbf24 : 0xfca5a5);

    this.bossHpFill.clear();
    const fillColor = payload.enraged ? 0xf97316 : 0xef4444;
    this.bossHpFill.fillStyle(fillColor, 1);
    this.bossHpFill.fillRect(left, top, Math.ceil(barW * ratio), barH);
    this.bossHpFill.fillStyle(0xffffff, 0.25);
    this.bossHpFill.fillRect(left, top, Math.ceil(barW * ratio), 2);
    if (bastion) {
      for (const threshold of [0.33, 0.66]) {
        const x = left + Math.round(barW * threshold);
        this.bossHpFill.fillStyle(0x181323).fillRect(x - 1, top, 3, barH);
        this.bossHpFill.fillStyle(0xffd689).fillRect(x, top, 1, barH);
      }
    }
  }

  public getStageClearTally(): StageTally | null {
    return this.stageClearTally;
  }

  public override update(time: number, delta: number): void {
    this.pollGamepadInput(time);

    if (!this.isStageClear || this.stageClearTallyDone) return;

    const dt = delta / 1000;
    let ticked = false;

    if (this.stageClearStep < this.stageClearRows.length) {
      const row = this.stageClearRows[this.stageClearStep];
      const rate = Math.max(5000, row.target * 2.4);
      row.shown = Math.min(row.target, Math.ceil(row.shown + rate * dt));
      row.valueText.setText(
        this.formatTallyPoints(row.shown, Boolean(row.line.isBonus))
      );
      ticked = row.target > 0;
      if (row.shown >= row.target) {
        if (this.stageClearStep === this.stageClearRows.length - 1) {
          this.emitStageClearBonusApplyOnce();
        }
        this.stageClearStep += 1;
      }
    } else {
      const rate = Math.max(9000, this.stageClearTotalTarget * 2.4);
      this.stageClearShownTotal = Math.min(
        this.stageClearTotalTarget,
        Math.ceil(this.stageClearShownTotal + rate * dt)
      );
      this.scTotalValText.setText(
        this.formatTallyPoints(this.stageClearShownTotal, false)
      );
      ticked = this.stageClearTotalTarget > 0;
      if (this.stageClearShownTotal >= this.stageClearTotalTarget) {
        this.finishStageClearTally(false);
        return;
      }
    }

    if (ticked && time >= this.stageClearNextTickSfxAt) {
      this.stageClearNextTickSfxAt = time + 55;
      soundManager.playScoreTick();
    }
  }

  private pollGamepadInput(time: number): void {
    const pad = gamepadManager.pollMenu(time);
    if (!pad.connected) return;
    if (pad.anyPressed) {
      soundManager.unlock();
    }

    if (pad.mute) {
      const muted = soundManager.toggleMute();
      this.updateMuteLabel(muted);
      this.refreshPauseMenuLabels();
      this.game.events.emit(HUD_EVENTS.MUTE_CHANGED, muted);
      return;
    }

    if (this.isTransitioning || touchControls.isPortraitLocked()) return;

    if (this.isContinueActive) {
      if (pad.confirm || pad.pause) {
        this.acceptContinue();
      } else if (pad.back) {
        this.expireContinue();
      }
      return;
    }

    if (this.isGameOver) {
      const count = Math.max(1, this.gameOverVisibleOptions.length);
      if (pad.up) {
        this.gameOverSelectedIndex =
          (this.gameOverSelectedIndex - 1 + count) % count;
        soundManager.playMenuMove();
        this.refreshGameOverMenuLabels();
      } else if (pad.down) {
        this.gameOverSelectedIndex = (this.gameOverSelectedIndex + 1) % count;
        soundManager.playMenuMove();
        this.refreshGameOverMenuLabels();
      } else if (pad.confirm || pad.pause) {
        this.executeGameOverOption(this.gameOverSelectedIndex);
      }
      return;
    }

    if (this.isStageClear) {
      if (pad.confirm || pad.pause) {
        this.handleStageClearConfirm();
      }
      return;
    }

    if (this.isPaused) {
      if (pad.pause || pad.back) {
        this.resumeFromPause();
        return;
      }
      if (pad.up) {
        this.pauseSelectedIndex =
          (this.pauseSelectedIndex - 1 + PAUSE_OPTIONS.length) %
          PAUSE_OPTIONS.length;
        soundManager.playMenuMove();
        this.refreshPauseMenuLabels();
        return;
      }
      if (pad.down) {
        this.pauseSelectedIndex =
          (this.pauseSelectedIndex + 1) % PAUSE_OPTIONS.length;
        soundManager.playMenuMove();
        this.refreshPauseMenuLabels();
        return;
      }
      if (
        (this.pauseSelectedIndex === 1 || this.pauseSelectedIndex === 2) &&
        (pad.left || pad.right)
      ) {
        if (this.pauseSelectedIndex === 1) {
          this.toggleSfxFromPause();
        } else {
          this.toggleMusicFromPause();
        }
        return;
      }
      if (pad.confirm) {
        this.executePauseOption(this.pauseSelectedIndex);
      }
      return;
    }

    if (pad.pause && !this.isStageClear) {
      this.handlePauseToggle();
    }
  }

  private createStageClearOverlay(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const panelW = 356;
    const panelH = 206;
    const left = cx - panelW / 2;
    const top = 32;
    const labelX = left + 20;
    const valueX = left + panelW - 20;

    const bg = this.add.graphics();
    bg.fillStyle(0x090b10, 0.92);
    bg.fillRect(left, top, panelW, panelH);
    bg.lineStyle(2, 0x38bdf8, 0.95);
    bg.strokeRect(left, top, panelW, panelH);
    bg.fillStyle(0x0ea5e9, 0.14);
    bg.fillRect(left + 2, top + 2, panelW - 4, 26);
    bg.fillStyle(0x475569, 0.9);
    bg.fillRect(left + 18, top + 125, panelW - 36, 1);

    this.scTitleText = createPixelText(
      this,
      cx,
      top + 15,
      'STAGE 1-1 CLEAR',
      16,
      0xfacc15
    ).setOrigin(0.5);

    this.scSubText = createPixelText(
      this,
      cx,
      top + 36,
      'TERRA-DREADNOUGHT MK-IV DESTROYED',
      8,
      0x4ade80
    ).setOrigin(0.5);

    this.stageClearRowsContainer = this.add.container(0, 0);

    const totalLabel = createPixelText(
      this,
      labelX,
      top + 132,
      'TOTAL',
      8,
      0xfacc15
    );
    this.scTotalDotsText = createPixelText(
      this,
      labelX + 6 * 7,
      top + 132,
      '',
      8,
      0x475569
    );
    this.scTotalValText = createPixelText(
      this,
      valueX,
      top + 132,
      '000000',
      8,
      0xfacc15
    ).setOrigin(1, 0);

    this.scCreditsText = createPixelText(
      this,
      cx,
      top + 154,
      `CREDITS RESTORED x${GAME_CONFIG.INITIAL_CREDITS}`,
      8,
      0x4ade80
    ).setOrigin(0.5);

    this.scNextText = createPixelText(
      this,
      cx,
      top + 170,
      'NEXT: STAGE 2-1 - MOLTEN CORE',
      8,
      0xfb923c
    ).setOrigin(0.5);

    this.scPromptText = createPixelText(
      this,
      cx,
      top + 190,
      'ENTER / TAP TO SKIP',
      8,
      0x94a3b8
    ).setOrigin(0.5);

    this.stageClearHitZone = this.add
      .zone(cx, top + panelH / 2, panelW, panelH)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.stageClearHitZone.on('pointerdown', () => {
      if (
        !this.isStageClear ||
        this.isTransitioning ||
        touchControls.isPortraitLocked()
      ) {
        return;
      }
      soundManager.unlock();
      this.handleStageClearConfirm();
    });
    if (this.stageClearHitZone.input) {
      this.stageClearHitZone.input.enabled = false;
    }

    this.stageClearContainer = this.add
      .container(0, 0, [
        bg,
        this.stageClearHitZone,
        this.scTitleText,
        this.scSubText,
        this.stageClearRowsContainer,
        totalLabel,
        this.scTotalDotsText,
        this.scTotalValText,
        this.scCreditsText,
        this.scNextText,
        this.scPromptText,
      ])
      .setDepth(102)
      .setVisible(false);
  }

  private showStageClear(summary: StageClearSnapshot): void {
    this.isStageClear = true;
    this.stageClearTallyDone = false;
    this.stageClearBonusEmitted = false;
    this.stageClearCompleteEmitted = false;
    this.stageClearStep = 0;
    this.stageClearShownTotal = 0;
    this.stageClearNextTickSfxAt = 0;
    this.stageClearHoldTimer?.remove(false);
    this.stageClearHoldTimer = null;
    this.stageClearPromptTween?.stop();
    this.stageClearPromptTween = null;

    this.goHideTimer?.remove(false);
    this.goBlinkTween?.stop();
    this.goContainer.setVisible(false);
    this.bossWarningTimer?.remove(false);
    this.bossWarningTween?.stop();
    this.bossWarningContainer.setVisible(false);
    this.bossHpContainer.setVisible(false);

    const fallbackTally: StageTally = {
      lines: [
        {
          kind: 'stage_score',
          label: 'STAGE SCORE',
          points: Math.max(0, Math.floor(summary.score)),
        },
      ],
      scoreBeforeBonuses: Math.max(0, Math.floor(summary.score)),
      timeBonus: 0,
      creditBonus: 0,
      elapsedSeconds: 0,
      totalScore: Math.max(0, Math.floor(summary.score)),
    };
    const tally = summary.tally ?? fallbackTally;
    this.stageClearTally = tally;
    this.stageClearTotalTarget = tally.totalScore;

    this.scTitleText.setText(`${summary.stageName} CLEAR`);
    this.scSubText.setText(summary.completionText ?? `${summary.bossName} DESTROYED`);
    this.scCreditsText.setVisible(false);
    this.scNextText.setText(`NEXT: ${summary.nextStageName}`);
    this.scPromptText.setText('ENTER / TAP TO SKIP');
    this.scPromptText.setTint(0x94a3b8);
    this.scPromptText.setAlpha(1);

    // Rebuild dynamic breakdown rows
    this.stageClearRowsContainer.removeAll(true);
    this.stageClearRows = [];

    const cx = GAME_CONFIG.WIDTH / 2;
    const panelW = 356;
    const left = cx - panelW / 2;
    const top = 32;
    const labelX = left + 20;
    const valueX = left + panelW - 20;
    const totalCols = Math.floor((valueX - labelX) / 7);

    const rowStep = tally.lines.length === 6 ? 13 : 15;
    const startY = tally.lines.length === 6 ? top + 48 : top + 52;

    tally.lines.forEach((line, idx) => {
      const rowY = startY + idx * rowStep;
      const tint = this.getTallyLineTint(line.kind);
      const targetStr = this.formatTallyPoints(
        line.points,
        Boolean(line.isBonus)
      );
      const dotsCount = Math.max(
        2,
        totalCols - line.label.length - targetStr.length - 2
      );
      const dotsX = labelX + (line.label.length + 1) * 7;

      const labelText = createPixelText(this, labelX, rowY, line.label, 8, tint);
      const dotsText = createPixelText(
        this,
        dotsX,
        rowY,
        '.'.repeat(dotsCount),
        8,
        0x475569
      );
      const valueText = createPixelText(
        this,
        valueX,
        rowY,
        this.formatTallyPoints(0, Boolean(line.isBonus)),
        8,
        tint
      ).setOrigin(1, 0);

      this.stageClearRowsContainer.add([labelText, dotsText, valueText]);
      this.stageClearRows.push({
        line,
        valueText,
        shown: 0,
        target: line.points,
      });
    });

    const totalTargetStr = this.formatTallyPoints(tally.totalScore, false);
    const totalDotsCount = Math.max(
      2,
      totalCols - 'TOTAL'.length - totalTargetStr.length - 2
    );
    this.scTotalDotsText.setText('.'.repeat(totalDotsCount));
    this.scTotalValText.setText(this.formatTallyPoints(0, false));

    if (this.stageClearHitZone.input) {
      this.stageClearHitZone.input.enabled = true;
    }
    this.stageClearContainer.setVisible(true);
    this.game.events.emit(HUD_EVENTS.OVERLAY_STATE_CHANGED, true);
  }

  private emitStageClearBonusApplyOnce(): void {
    if (this.stageClearBonusEmitted) return;
    this.stageClearBonusEmitted = true;
    this.scCreditsText.setVisible(true);
    this.game.events.emit(HUD_EVENTS.STAGE_CLEAR_BONUS_APPLY);
  }

  private emitStageClearCompleteOnce(): void {
    if (this.stageClearCompleteEmitted) return;
    this.stageClearCompleteEmitted = true;
    this.stageClearHoldTimer?.remove(false);
    this.stageClearHoldTimer = null;
    if (this.stageClearHitZone.input) {
      this.stageClearHitZone.input.enabled = false;
    }
    this.game.events.emit(HUD_EVENTS.STAGE_CLEAR_COMPLETE);
  }

  private finishStageClearTally(skipped: boolean): void {
    if (this.stageClearTallyDone) return;
    this.stageClearTallyDone = true;

    for (const row of this.stageClearRows) {
      row.shown = row.target;
      row.valueText.setText(
        this.formatTallyPoints(row.target, Boolean(row.line.isBonus))
      );
    }
    this.emitStageClearBonusApplyOnce();

    this.stageClearShownTotal = this.stageClearTotalTarget;
    this.scTotalValText.setText(
      this.formatTallyPoints(this.stageClearTotalTarget, false)
    );

    if (skipped) {
      soundManager.playMenuConfirm();
    }

    this.scPromptText.setText('ENTER / TAP TO CONTINUE');
    this.scPromptText.setTint(0xf8fafc);
    this.stageClearPromptTween?.stop();
    this.stageClearPromptTween = this.tweens.add({
      targets: this.scPromptText,
      alpha: 0.4,
      duration: 420,
      yoyo: true,
      repeat: -1,
    });

    this.stageClearHoldTimer?.remove(false);
    this.stageClearHoldTimer = this.time.delayedCall(
      skipped ? 1800 : 2600,
      () => {
        this.emitStageClearCompleteOnce();
      }
    );
  }

  private handleStageClearConfirm(): void {
    if (!this.isStageClear || this.isTransitioning) return;
    if (!this.stageClearTallyDone) {
      this.finishStageClearTally(true);
      return;
    }
    soundManager.playMenuConfirm();
    this.emitStageClearCompleteOnce();
  }

  private formatTallyPoints(val: number, isBonus: boolean): string {
    const padded = String(Math.max(0, Math.floor(val))).padStart(6, '0');
    return isBonus ? `+${padded}` : padded;
  }

  private getTallyLineTint(kind: StageTallyLineKind): number {
    switch (kind) {
      case 'start':
        return 0xcbd5e1;
      case 'kills':
        return 0xf8fafc;
      case 'boss':
        return 0xfb923c;
      case 'other':
        return 0xe2e8f0;
      case 'time':
        return 0xfacc15;
      case 'credits':
      case 'rescue':
        return 0x4ade80;
      case 'lives':
        return 0x38bdf8;
      default:
        return 0xf8fafc;
    }
  }

  private resetAllOverlays(): void {
    this.cameras.main.resetFX();
    this.cameras.main.fadeIn(360, 0, 0, 0);

    this.isPaused = false;
    this.isContinueActive = false;
    this.isGameOver = false;
    this.isStageClear = false;
    this.isTransitioning = false;

    this.goHideTimer?.remove(false);
    this.goHideTimer = null;
    this.goBlinkTween?.stop();
    this.goBlinkTween = null;
    this.goContainer.setVisible(false);
    this.goContainer.setAlpha(1);

    this.bossWarningTimer?.remove(false);
    this.bossWarningTimer = null;
    this.bossWarningTween?.stop();
    this.bossWarningTween = null;
    this.bossWarningContainer.setVisible(false);
    this.bossWarningContainer.setAlpha(1);

    this.continueCountdownTimer?.remove(false);
    this.continueCountdownTimer = null;

    this.stageClearHoldTimer?.remove(false);
    this.stageClearHoldTimer = null;
    this.stageClearPromptTween?.stop();
    this.stageClearPromptTween = null;
    this.stageClearTally = null;
    this.stageClearRows = [];
    this.stageClearRowsContainer.removeAll(true);
    this.stageClearTallyDone = false;
    this.stageClearBonusEmitted = false;
    this.stageClearCompleteEmitted = false;
    if (this.stageClearHitZone.input) {
      this.stageClearHitZone.input.enabled = false;
    }

    this.bossHpContainer.setVisible(false);
    this.stageClearContainer.setVisible(false);
    this.pauseContainer.setVisible(false);
    this.continueContainer.setVisible(false);
    this.gameOverContainer.setVisible(false);
    this.setZoneGroupEnabled(this.pauseHitZones, false);
    this.setZoneGroupEnabled(this.continueHitZones, false);
    this.setZoneGroupEnabled(this.gameOverHitZones, false);
    touchControls.hideMenu();
    this.game.events.emit(HUD_EVENTS.OVERLAY_STATE_CHANGED, false);
  }

  private setZoneGroupEnabled(
    zones: Phaser.GameObjects.Zone[],
    enabled: boolean
  ): void {
    for (const zone of zones) {
      if (zone.input) {
        zone.input.enabled = enabled;
      }
    }
  }

  private applySnapshot(snapshot: HudSnapshot): void {
    const paddedScore = String(snapshot.score).padStart(5, '0');
    const ammoStr = snapshot.ammo === null ? 'INF' : String(snapshot.ammo);
    const safeElapsed = Number.isFinite(snapshot.elapsedSeconds)
      ? snapshot.elapsedSeconds
      : 0;
    const clampedElapsed = Math.min(999, Math.max(0, Math.floor(safeElapsed)));
    const paddedTime = String(clampedElapsed).padStart(3, '0');
    const paddedCredits = String(snapshot.credits).padStart(2, '0');
    const weaponDisplay = snapshot.weaponBadge
      ? `${snapshot.weaponBadge} ${snapshot.weaponLabel}`
      : snapshot.weaponLabel;

    if (snapshot.isPractice !== undefined) {
      this.isPractice = snapshot.isPractice;
      this.practiceBadgeContainer?.setVisible(this.isPractice);
    }

    if (snapshot.characterId && snapshot.characterId !== this.characterId) {
      this.characterId = snapshot.characterId;
    }
    const charCfg = getCharacterConfig(this.characterId);
    const portraitKey =
      snapshot.portraitKey ?? charCfg.portraitKey ?? ASSET_KEYS.UI_PORTRAIT;
    if (this.portraitImage && this.portraitImage.texture.key !== portraitKey) {
      this.portraitImage.setTexture(portraitKey).setDisplaySize(24, 24);
    }
    if (
      this.pausePortraitImage &&
      this.pausePortraitImage.texture.key !== portraitKey
    ) {
      this.pausePortraitImage.setTexture(portraitKey).setDisplaySize(26, 26);
    }
    if (this.pauseCharSubHeader) {
      this.pauseCharSubHeader.setText(snapshot.characterName ?? charCfg.name);
    }

    this.livesText.setText(`${charCfg.shortName} x${snapshot.lives}`);
    this.livesText.setTint(snapshot.lives <= 1 ? 0xef4444 : 0xfbbf24);

    this.scoreText.setText(`SCORE ${paddedScore}`);
    this.creditText.setText(`CREDIT ${paddedCredits}`);
    this.creditText.setTint(snapshot.credits === 0 ? 0x64748b : 0x38bdf8);

    this.weaponText.setText(weaponDisplay);
    this.weaponText.setTint(this.getWeaponTint(snapshot.weaponBadge));
    this.ammoText.setText(ammoStr);
    this.ammoText.setX(this.weaponText.x + this.weaponText.width + 8);
    this.bombText.setText(`BOMB ${snapshot.bombs}${snapshot.sonar ? ' [SONAR]' : ''}`);
    this.bombText.setTint(snapshot.sonar ? 0x67e8f9 : 0xa3e635);
    this.timeText.setText(`TIME ${paddedTime}`);
    this.timeText.setTint(0xfbbf24);
    this.stageText.setText(snapshot.stage);
    this.updateMuteLabel(snapshot.muted);

    if (snapshot.isGameOver && !this.isGameOver) {
      this.showGameOverOverlay({
        finalScore: snapshot.score,
        highScore: highScoreManager.getHighScore(),
        isNewHighScore: false,
      });
    }
  }

  private updateMuteLabel(_muted: boolean): void {
    this.muteText.setVisible(!touchControls.isTouchEnabled());
    const sfxMuted = soundManager.isSfxMuted();
    const musicMuted = soundManager.isMusicMuted();
    if (sfxMuted && musicMuted) {
      this.muteText.setText('[M] MUTE');
      this.muteText.setTint(0xf87171);
    } else if (musicMuted) {
      this.muteText.setText('[M] SFX');
      this.muteText.setTint(0xfbbf24);
    } else if (sfxMuted) {
      this.muteText.setText('[M] BGM');
      this.muteText.setTint(0xfbbf24);
    } else {
      this.muteText.setText('[M] AUDIO');
      this.muteText.setTint(0x94a3b8);
    }
  }

  private getWeaponTint(badge: string): number {
    switch (badge) {
      case '[S]':
        return 0xfb923c;
      case '[R]':
        return 0xf87171;
      case '[L]':
        return 0x38bdf8;
      default:
        return 0xe2e8f0;
    }
  }
}
