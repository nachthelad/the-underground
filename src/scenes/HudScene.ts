import Phaser from 'phaser';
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
  StageClearSnapshot,
} from '../config/weapons';
import { highScoreManager } from '../systems/HighScoreManager';
import { soundManager } from '../systems/SoundManager';

interface PauseRequestPayload {
  accepted: boolean;
}

const PAUSE_OPTIONS = [
  'RESUME',
  'SOUND',
  'RESTART STAGE',
  'EXIT TO TITLE',
] as const;

const GAME_OVER_OPTIONS = ['RETRY STAGE 1', 'EXIT TO TITLE'] as const;

export class HudScene extends Phaser.Scene {
  private livesText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private creditText!: Phaser.GameObjects.Text;
  private weaponText!: Phaser.GameObjects.Text;
  private ammoText!: Phaser.GameObjects.Text;
  private bombText!: Phaser.GameObjects.Text;
  private muteText!: Phaser.GameObjects.Text;
  private timeText!: Phaser.GameObjects.Text;
  private stageText!: Phaser.GameObjects.Text;

  private goContainer!: Phaser.GameObjects.Container;
  private goHideTimer: Phaser.Time.TimerEvent | null = null;
  private goBlinkTween: Phaser.Tweens.Tween | null = null;

  private bossWarningContainer!: Phaser.GameObjects.Container;
  private bossWarningSubText!: Phaser.GameObjects.Text;
  private bossWarningTimer: Phaser.Time.TimerEvent | null = null;
  private bossWarningTween: Phaser.Tweens.Tween | null = null;

  private bossHpContainer!: Phaser.GameObjects.Container;
  private bossNameText!: Phaser.GameObjects.Text;
  private bossHpFill!: Phaser.GameObjects.Graphics;

  private stageClearContainer!: Phaser.GameObjects.Container;
  private scTitleText!: Phaser.GameObjects.Text;
  private scSubText!: Phaser.GameObjects.Text;
  private scScoreText!: Phaser.GameObjects.Text;
  private scNextText!: Phaser.GameObjects.Text;

  // Pause overlay
  private pauseContainer!: Phaser.GameObjects.Container;
  private pauseOptionTexts: Phaser.GameObjects.Text[] = [];
  private pauseSelectedIndex = 0;
  private isPaused = false;

  // Continue overlay
  private continueContainer!: Phaser.GameObjects.Container;
  private continueNumberText!: Phaser.GameObjects.Text;
  private continueCreditsText!: Phaser.GameObjects.Text;
  private continueCountdownTimer: Phaser.Time.TimerEvent | null = null;
  private continueRemaining = 9;
  private isContinueActive = false;

  // Game Over overlay
  private gameOverContainer!: Phaser.GameObjects.Container;
  private finalScoreText!: Phaser.GameObjects.Text;
  private highScoreText!: Phaser.GameObjects.Text;
  private newHighScoreBadge!: Phaser.GameObjects.Text;
  private gameOverOptionTexts: Phaser.GameObjects.Text[] = [];
  private gameOverSelectedIndex = 0;
  private isGameOver = false;

  private isStageClear = false;
  private isTransitioning = false;

  constructor() {
    super(SCENE_KEYS.HUD);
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
    this.gameOverOptionTexts = [];
    this.goHideTimer = null;
    this.goBlinkTween = null;
    this.bossWarningTimer = null;
    this.bossWarningTween = null;
    this.continueCountdownTimer = null;

    const baseStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"Courier New", Courier, monospace',
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#f8fafc',
      stroke: '#000000',
      strokeThickness: 2,
    };

    const accentStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      ...baseStyle,
      color: '#fbbf24',
    };

    // Crisp translucent arcade top bar
    const bar = this.add.graphics();
    bar.fillStyle(0x090b10, 0.78);
    bar.fillRect(0, 0, GAME_CONFIG.WIDTH, 28);
    bar.fillStyle(0x334155, 0.9);
    bar.fillRect(0, 28, GAME_CONFIG.WIDTH, 1);

    // Row 1: 1P x3 | SCORE | TIME | CREDIT | STAGE
    this.livesText = this.add.text(
      8,
      3,
      `1P x${PLAYER_CONFIG.INITIAL_LIVES}`,
      accentStyle
    );

    this.scoreText = this.add.text(50, 3, 'SCORE: 000000', baseStyle);

    this.timeText = this.add
      .text(GAME_CONFIG.WIDTH / 2, 3, `TIME ${GAME_CONFIG.INITIAL_TIME}`, {
        ...accentStyle,
        fontSize: '11px',
      })
      .setOrigin(0.5, 0);

    this.creditText = this.add
      .text(
        346,
        3,
        `CREDIT ${String(GAME_CONFIG.INITIAL_CREDITS).padStart(2, '0')}`,
        {
          ...baseStyle,
          color: '#38bdf8',
        }
      )
      .setOrigin(0.5, 0);

    this.stageText = this.add
      .text(GAME_CONFIG.WIDTH - 8, 3, GAME_CONFIG.STAGE_LABEL, accentStyle)
      .setOrigin(1, 0);

    // Row 2: WEAPON | AMMO | BOMB | SFX mute indicator
    this.weaponText = this.add.text(8, 15, 'WEAPON: PISTOL', {
      ...baseStyle,
      color: '#e2e8f0',
    });

    this.ammoText = this.add
      .text(224, 15, 'AMMO: INF', baseStyle)
      .setOrigin(0.5, 0);

    this.bombText = this.add
      .text(346, 15, `BOMB: ${PLAYER_CONFIG.INITIAL_BOMBS}`, {
        ...baseStyle,
        color: '#a3e635',
      })
      .setOrigin(0.5, 0);

    this.muteText = this.add
      .text(GAME_CONFIG.WIDTH - 8, 16, '[M] SFX', {
        ...baseStyle,
        fontSize: '9px',
        color: '#94a3b8',
      })
      .setOrigin(1, 0);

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

    this.game.events.on(HUD_EVENTS.STATE_UPDATED, handleStateUpdate);
    this.game.events.on(HUD_EVENTS.GO_PROMPT, handleGoPrompt);
    this.game.events.on(HUD_EVENTS.BOSS_WARNING, handleBossWarning);
    this.game.events.on(HUD_EVENTS.BOSS_HP_UPDATED, handleBossHp);
    this.game.events.on(HUD_EVENTS.STAGE_CLEAR, handleStageClear);
    this.game.events.on(HUD_EVENTS.CONTINUE_PROMPT, handleContinuePrompt);
    this.game.events.on(HUD_EVENTS.GAME_OVER, handleGameOver);
    this.game.events.on(HUD_EVENTS.GAME_RESET, handleGameReset);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb.off('keydown', handleKeyDown);
      this.goHideTimer?.remove(false);
      this.bossWarningTimer?.remove(false);
      this.continueCountdownTimer?.remove(false);
      this.goBlinkTween?.stop();
      this.bossWarningTween?.stop();
      this.game.events.off(HUD_EVENTS.STATE_UPDATED, handleStateUpdate);
      this.game.events.off(HUD_EVENTS.GO_PROMPT, handleGoPrompt);
      this.game.events.off(HUD_EVENTS.BOSS_WARNING, handleBossWarning);
      this.game.events.off(HUD_EVENTS.BOSS_HP_UPDATED, handleBossHp);
      this.game.events.off(HUD_EVENTS.STAGE_CLEAR, handleStageClear);
      this.game.events.off(HUD_EVENTS.CONTINUE_PROMPT, handleContinuePrompt);
      this.game.events.off(HUD_EVENTS.GAME_OVER, handleGameOver);
      this.game.events.off(HUD_EVENTS.GAME_RESET, handleGameReset);
    });

    this.updateMuteLabel(soundManager.isMuted());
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

    if (this.isTransitioning) return;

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
      const req: PauseRequestPayload = { accepted: false };
      this.game.events.emit(HUD_EVENTS.PAUSE_OPENED, req);
      if (req.accepted) {
        this.openPauseOverlay();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Pause Overlay
  // ---------------------------------------------------------------------------

  private createPauseOverlay(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;

    const backdrop = this.add.graphics();
    backdrop.fillStyle(0x090b10, 0.78);
    backdrop.fillRect(0, 0, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT);
    backdrop.fillStyle(0x0f172a, 0.94);
    backdrop.fillRect(cx - 118, cy - 68, 236, 136);
    backdrop.lineStyle(2, 0xfbbf24, 0.95);
    backdrop.strokeRect(cx - 118, cy - 68, 236, 136);
    backdrop.fillStyle(0xfbbf24, 0.14);
    backdrop.fillRect(cx - 116, cy - 66, 232, 26);

    const heading = this.add
      .text(cx, cy - 53, 'PAUSED', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    const items: Phaser.GameObjects.GameObject[] = [backdrop, heading];

    this.pauseOptionTexts = PAUSE_OPTIONS.map((label, idx) => {
      const txt = this.add
        .text(cx, cy - 22 + idx * 20, label, {
          fontFamily: '"Courier New", Courier, monospace',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#cbd5e1',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5);
      items.push(txt);
      return txt;
    });

    const hint = this.add
      .text(cx, cy + 56, 'UP/DOWN: SELECT   ENTER: OK', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '7px',
        fontStyle: 'bold',
        color: '#94a3b8',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);
    items.push(hint);

    this.pauseContainer = this.add
      .container(0, 0, items)
      .setDepth(120)
      .setVisible(false);

    this.refreshPauseMenuLabels();
  }

  private openPauseOverlay(): void {
    this.isPaused = true;
    this.pauseSelectedIndex = 0;
    this.refreshPauseMenuLabels();
    this.pauseContainer.setVisible(true);
    soundManager.playMenuMove();
  }

  private resumeFromPause(): void {
    this.isPaused = false;
    this.pauseContainer.setVisible(false);
    soundManager.playMenuConfirm();
    this.game.events.emit(HUD_EVENTS.PAUSE_RESUME);
  }

  private refreshPauseMenuLabels(): void {
    const soundLabel = soundManager.isMuted() ? 'SOUND: OFF' : 'SOUND: ON';
    this.pauseOptionTexts.forEach((txt, idx) => {
      const baseLabel = idx === 1 ? soundLabel : PAUSE_OPTIONS[idx];
      const selected = idx === this.pauseSelectedIndex;
      txt.setText(selected ? `> ${baseLabel} <` : baseLabel);
      txt.setColor(selected ? '#facc15' : '#cbd5e1');
    });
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

    // Allow Left/Right to toggle sound when on SOUND row
    if (
      this.pauseSelectedIndex === 1 &&
      (code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'KeyA' ||
        code === 'KeyD')
    ) {
      event.preventDefault();
      this.toggleSoundFromPause();
      return;
    }

    if (code !== 'Enter' && code !== 'Space') return;
    event.preventDefault();

    switch (this.pauseSelectedIndex) {
      case 0: // RESUME
        this.resumeFromPause();
        break;
      case 1: // SOUND: ON / OFF
        this.toggleSoundFromPause();
        break;
      case 2: // RESTART STAGE
        this.triggerFadeRestart(HUD_EVENTS.RESTART_STAGE);
        break;
      case 3: // EXIT TO TITLE
        this.triggerExitToTitle();
        break;
    }
  }

  private toggleSoundFromPause(): void {
    soundManager.unlock();
    const muted = soundManager.toggleMute();
    this.updateMuteLabel(muted);
    this.refreshPauseMenuLabels();
    if (!muted) {
      soundManager.playMenuConfirm();
    }
    this.game.events.emit(HUD_EVENTS.MUTE_CHANGED, muted);
  }

  // ---------------------------------------------------------------------------
  // Continue? Overlay (9 -> 0 countdown)
  // ---------------------------------------------------------------------------

  private createContinueOverlay(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;

    const backdrop = this.add.graphics();
    backdrop.fillStyle(0x090b10, 0.8);
    backdrop.fillRect(0, 0, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT);
    backdrop.fillStyle(0x0f172a, 0.94);
    backdrop.fillRect(cx - 144, cy - 72, 288, 144);
    backdrop.lineStyle(2, 0x38bdf8, 0.95);
    backdrop.strokeRect(cx - 144, cy - 72, 288, 144);

    const title = this.add
      .text(cx, cy - 52, 'CONTINUE?', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#38bdf8',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    this.continueNumberText = this.add
      .text(cx, cy - 10, '9', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#7c2d12',
        strokeThickness: 5,
      })
      .setOrigin(0.5);

    this.continueCreditsText = this.add
      .text(cx, cy + 25, 'CREDITS LEFT: 02', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#fbbf24',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    const prompt = this.add
      .text(cx, cy + 44, 'PRESS ENTER TO CONTINUE', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.tweens.add({
      targets: prompt,
      alpha: 0.25,
      duration: 380,
      yoyo: true,
      repeat: -1,
    });

    const note = this.add
      .text(cx, cy + 60, 'RESETS SCORE TO 000000  |  [ESC] GIVE UP', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '7px',
        fontStyle: 'bold',
        color: '#94a3b8',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.continueContainer = this.add
      .container(0, 0, [
        backdrop,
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
    this.continueNumberText.setColor('#facc15');
    this.continueCreditsText.setText(
      `CREDITS LEFT: ${String(payload.credits).padStart(2, '0')}`
    );
    this.continueContainer.setVisible(true);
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
        this.continueNumberText.setColor(
          this.continueRemaining <= 3 ? '#ef4444' : '#facc15'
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
    soundManager.playCoinStart();
    this.game.events.emit(HUD_EVENTS.CONTINUE_ACCEPTED);
  }

  private expireContinue(): void {
    if (!this.isContinueActive) return;
    this.isContinueActive = false;
    this.continueCountdownTimer?.remove(false);
    this.continueCountdownTimer = null;
    this.continueContainer.setVisible(false);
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
    backdrop.fillStyle(0x0f172a, 0.94);
    backdrop.fillRect(cx - 140, cy - 76, 280, 152);
    backdrop.lineStyle(2, 0xef4444, 0.95);
    backdrop.strokeRect(cx - 140, cy - 76, 280, 152);

    const title = this.add
      .text(cx, cy - 54, 'GAME OVER', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ef4444',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    this.finalScoreText = this.add
      .text(cx, cy - 26, 'FINAL SCORE: 000000', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fbbf24',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.highScoreText = this.add
      .text(cx, cy - 10, 'HIGH SCORE:  000000', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#cbd5e1',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.newHighScoreBadge = this.add
      .text(cx, cy + 6, '*** NEW HIGH SCORE! ***', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#7c2d12',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.tweens.add({
      targets: this.newHighScoreBadge,
      alpha: 0.25,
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

    this.gameOverOptionTexts = GAME_OVER_OPTIONS.map((label, idx) => {
      const txt = this.add
        .text(cx, cy + 30 + idx * 20, label, {
          fontFamily: '"Courier New", Courier, monospace',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#cbd5e1',
          stroke: '#000000',
          strokeThickness: 2,
        })
        .setOrigin(0.5);
      items.push(txt);
      return txt;
    });

    this.gameOverContainer = this.add
      .container(0, 0, items)
      .setVisible(false)
      .setDepth(118);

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

    const pad6 = (v: number): string =>
      String(Math.max(0, Math.floor(v))).padStart(6, '0');

    this.finalScoreText.setText(`FINAL SCORE: ${pad6(payload.finalScore)}`);
    this.highScoreText.setText(`HIGH SCORE:  ${pad6(payload.highScore)}`);
    this.newHighScoreBadge.setVisible(payload.isNewHighScore);

    this.gameOverSelectedIndex = 0;
    this.refreshGameOverMenuLabels();
    this.gameOverContainer.setVisible(true);
  }

  private refreshGameOverMenuLabels(): void {
    this.gameOverOptionTexts.forEach((txt, idx) => {
      const selected = idx === this.gameOverSelectedIndex;
      const label = GAME_OVER_OPTIONS[idx];
      txt.setText(selected ? `> ${label} <` : label);
      txt.setColor(selected ? '#facc15' : '#cbd5e1');
    });
  }

  private handleGameOverKeyDown(code: string, event: KeyboardEvent): void {
    if (
      code === 'ArrowUp' ||
      code === 'KeyW' ||
      code === 'ArrowDown' ||
      code === 'KeyS'
    ) {
      event.preventDefault();
      this.gameOverSelectedIndex =
        (this.gameOverSelectedIndex + 1) % GAME_OVER_OPTIONS.length;
      soundManager.playMenuMove();
      this.refreshGameOverMenuLabels();
      return;
    }

    if (code !== 'Enter' && code !== 'Space') return;
    event.preventDefault();

    if (this.gameOverSelectedIndex === 0) {
      this.triggerFadeRestart(HUD_EVENTS.RESTART_REQUESTED);
    } else {
      this.triggerExitToTitle();
    }
  }

  private triggerFadeRestart(eventKey: string): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    this.isPaused = false;
    this.isGameOver = false;
    this.pauseContainer.setVisible(false);
    this.gameOverContainer.setVisible(false);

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

    soundManager.playMenuConfirm();
    soundManager.stopMusic();

    this.cameras.main.fadeOut(320, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.stop(SCENE_KEYS.GAME);
        this.scene.start(SCENE_KEYS.TITLE);
      }
    );
  }

  // ---------------------------------------------------------------------------
  // Gameplay HUD Widgets (GO!, Boss Warning, Boss HP, Stage Clear)
  // ---------------------------------------------------------------------------

  private createGoIndicator(): void {
    const label = this.add
      .text(-20, 0, 'GO', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#7c2d12',
        strokeThickness: 3,
      })
      .setOrigin(1, 0.5);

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
      alpha: 0.15,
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
    bg.fillStyle(0x090b10, 0.86);
    bg.fillRect(cx - 178, cy - 26, 356, 52);
    bg.fillStyle(0xdc2626, 0.95);
    bg.fillRect(cx - 178, cy - 26, 356, 4);
    bg.fillRect(cx - 178, cy + 22, 356, 4);

    const heading = this.add
      .text(cx, cy - 8, 'WARNING - BOSS APPROACHING', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ef4444',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.bossWarningSubText = this.add
      .text(cx, cy + 11, `${ENEMY_CONFIG.TERRA_DREADNOUGHT.NAME} DETECTED`, {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#fbbf24',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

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
      alpha: 0.35,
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
    const barW = 304;
    const barH = 8;
    const left = cx - barW / 2;
    const top = GAME_CONFIG.HEIGHT - 14;

    const frame = this.add.graphics();
    frame.fillStyle(0x090b10, 0.85);
    frame.fillRect(left - 4, top - 13, barW + 8, barH + 17);
    frame.lineStyle(1, 0x991b1b, 1);
    frame.strokeRect(left - 1, top - 1, barW + 2, barH + 2);

    this.bossNameText = this.add
      .text(cx, top - 7, ENEMY_CONFIG.TERRA_DREADNOUGHT.NAME, {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#fca5a5',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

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
    const barW = 304;
    const barH = 8;
    const left = cx - barW / 2;
    const top = GAME_CONFIG.HEIGHT - 14;
    const ratio = Phaser.Math.Clamp(payload.hp / Math.max(1, payload.maxHp), 0, 1);

    this.bossNameText.setText(
      payload.enraged ? `${payload.name} [OVERDRIVE]` : payload.name
    );
    this.bossNameText.setColor(payload.enraged ? '#fbbf24' : '#fca5a5');

    this.bossHpFill.clear();
    const fillColor = payload.enraged ? 0xf97316 : 0xef4444;
    this.bossHpFill.fillStyle(fillColor, 1);
    this.bossHpFill.fillRect(left, top, Math.ceil(barW * ratio), barH);
    this.bossHpFill.fillStyle(0xffffff, 0.25);
    this.bossHpFill.fillRect(left, top, Math.ceil(barW * ratio), 2);
  }

  private createStageClearOverlay(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;

    const bg = this.add.graphics();
    bg.fillStyle(0x090b10, 0.84);
    bg.fillRect(cx - 170, cy - 54, 340, 108);
    bg.lineStyle(2, 0x38bdf8, 0.95);
    bg.strokeRect(cx - 170, cy - 54, 340, 108);
    bg.fillStyle(0x0ea5e9, 0.14);
    bg.fillRect(cx - 168, cy - 52, 336, 30);

    this.scTitleText = this.add
      .text(cx, cy - 36, 'STAGE 1 CLEAR', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#7c2d12',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    this.scSubText = this.add
      .text(cx, cy - 12, 'TERRA-DREADNOUGHT MK-IV DESTROYED', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#4ade80',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.scScoreText = this.add
      .text(cx, cy + 10, 'SCORE: 000000', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.scNextText = this.add
      .text(cx, cy + 32, 'ENTERING STAGE 2-1: MOLTEN CORE...', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#fb923c',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.stageClearContainer = this.add
      .container(0, 0, [
        bg,
        this.scTitleText,
        this.scSubText,
        this.scScoreText,
        this.scNextText,
      ])
      .setDepth(102)
      .setVisible(false);
  }

  private showStageClear(summary: StageClearSnapshot): void {
    this.isStageClear = true;
    this.goHideTimer?.remove(false);
    this.goBlinkTween?.stop();
    this.goContainer.setVisible(false);
    this.bossWarningTimer?.remove(false);
    this.bossWarningTween?.stop();
    this.bossWarningContainer.setVisible(false);
    this.bossHpContainer.setVisible(false);

    const pad6 = (v: number): string => String(v).padStart(6, '0');
    this.scTitleText.setText(`${summary.stageName} CLEAR`);
    this.scSubText.setText(`${summary.bossName} DESTROYED`);
    this.scScoreText.setText(`SCORE: ${pad6(summary.score)}`);
    this.scNextText.setText(`NEXT: ${summary.nextStageName}`);
    this.stageClearContainer.setVisible(true);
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

    this.bossHpContainer.setVisible(false);
    this.stageClearContainer.setVisible(false);
    this.pauseContainer.setVisible(false);
    this.continueContainer.setVisible(false);
    this.gameOverContainer.setVisible(false);
  }

  private applySnapshot(snapshot: HudSnapshot): void {
    const paddedScore = String(snapshot.score).padStart(6, '0');
    const ammoStr = snapshot.ammo === null ? 'INF' : String(snapshot.ammo);
    const paddedTime = String(snapshot.timeLeft).padStart(2, '0');
    const paddedCredits = String(snapshot.credits).padStart(2, '0');
    const weaponDisplay = snapshot.weaponBadge
      ? `${snapshot.weaponBadge} ${snapshot.weaponLabel}`
      : snapshot.weaponLabel;

    this.livesText.setText(`1P x${snapshot.lives}`);
    this.livesText.setColor(snapshot.lives <= 1 ? '#ef4444' : '#fbbf24');

    this.scoreText.setText(`SCORE: ${paddedScore}`);
    this.creditText.setText(`CREDIT ${paddedCredits}`);
    this.creditText.setColor(snapshot.credits === 0 ? '#64748b' : '#38bdf8');

    this.weaponText.setText(`WEAPON: ${weaponDisplay}`);
    this.weaponText.setColor(this.getWeaponColor(snapshot.weaponBadge));
    this.ammoText.setText(`AMMO: ${ammoStr}`);
    this.bombText.setText(`BOMB: ${snapshot.bombs}`);
    this.timeText.setText(`TIME ${paddedTime}`);
    this.timeText.setColor(snapshot.timeLeft <= 15 ? '#ef4444' : '#fbbf24');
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

  private updateMuteLabel(muted: boolean): void {
    this.muteText.setText(muted ? '[M] MUTE' : '[M] SFX');
    this.muteText.setColor(muted ? '#f87171' : '#94a3b8');
  }

  private getWeaponColor(badge: string): string {
    switch (badge) {
      case '[S]':
        return '#fb923c';
      case '[R]':
        return '#f87171';
      case '[L]':
        return '#38bdf8';
      default:
        return '#e2e8f0';
    }
  }
}
