import Phaser from 'phaser';
import { ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import {
  DEFAULT_CHARACTER_ID,
  getCharacterConfig,
  type CharacterId,
} from '../config/characters';
import {
  GAME_CONFIG,
  HUD_EVENTS,
  SCENE_KEYS,
  TEXTURE_KEYS,
} from '../config/constants';
import type { RankingSceneData, VictorySceneData } from '../config/weapons';
import { highScoreManager } from '../systems/HighScoreManager';
import {
  canPersistScoreForMode,
  resolveRunMode,
  submitScoreForMode,
  type RunMode,
} from '../systems/runMode';
import { createPixelText } from '../systems/PixelFont';
import { gamepadManager } from '../systems/gamepad';
import { soundManager } from '../systems/SoundManager';
import {
  buildVictoryTally,
  type StageTallyLine,
  type StageTallyLineKind,
  type VictoryTally,
} from '../systems/stageTally';
import { touchControls } from '../ui/TouchControls';

type VictoryPhase = 'tally' | 'tally_done' | 'epilogue' | 'exiting';

export class VictoryScene extends Phaser.Scene {
  private characterId: CharacterId = DEFAULT_CHARACTER_ID;
  private totalScore = 0;
  private highScore = 0;
  private isNewHighScore = false;
  private victoryTally!: VictoryTally;
  private runMode: RunMode = 'arcade';
  private highScoreSubmitted = false;

  private phase: VictoryPhase = 'tally';
  private tallyStep = 0;
  private tallyRows: Array<{
    line: StageTallyLine;
    valueText: Phaser.GameObjects.BitmapText;
    shown: number;
    target: number;
  }> = [];
  private shownTotalScore = 0;
  private nextTickSfxAt = 0;

  private tallyContainer!: Phaser.GameObjects.Container;
  private epilogueContainer!: Phaser.GameObjects.Container;
  private totalScoreValText!: Phaser.GameObjects.BitmapText;
  private newHighScoreText!: Phaser.GameObjects.BitmapText;
  private highScoreFooterText!: Phaser.GameObjects.BitmapText;
  private continuePrompt!: Phaser.GameObjects.BitmapText;
  private epiloguePrompt!: Phaser.GameObjects.BitmapText;
  private muteText!: Phaser.GameObjects.BitmapText;

  constructor() {
    super(SCENE_KEYS.VICTORY);
  }

  public init(data?: VictorySceneData): void {
    this.characterId = data?.characterId ?? DEFAULT_CHARACTER_ID;
    this.victoryTally = buildVictoryTally({
      stageScore: data?.stageScore ?? 0,
      rescuedAllies: data?.rescuedAllies ?? 0,
      livesRemaining: data?.livesRemaining ?? 0,
      rescueBonusPerAlly: GAME_CONFIG.RESCUE_BONUS_PER_ALLY,
      livesBonusPerLife: GAME_CONFIG.LIVES_BONUS_PER_LIFE,
      stageTally: data?.stageTally,
    });

    this.totalScore = this.victoryTally.totalScore;
    this.runMode = resolveRunMode(data?.practice);
    this.highScoreSubmitted = false;
    this.submitFinalHighScoreOnce();
  }

  private submitFinalHighScoreOnce(): void {
    if (this.highScoreSubmitted) return;
    this.highScoreSubmitted = true;
    this.isNewHighScore = submitScoreForMode(
      this.runMode,
      this.totalScore,
      highScoreManager
    );
    this.highScore = highScoreManager.getHighScore();
  }

  public create(): void {
    this.phase = 'tally';
    this.tallyStep = 0;
    this.tallyRows = [];
    this.shownTotalScore = 0;
    this.nextTickSfxAt = 0;

    if (typeof document !== 'undefined') {
      document.documentElement.dataset.scene = SCENE_KEYS.VICTORY;
      delete document.documentElement.dataset.stage;
      delete document.documentElement.dataset.bossArena;
      delete document.documentElement.dataset.practice;
    }

    touchControls.setGameplayVisible(false);
    soundManager.bindAutoUnlock();
    soundManager.playMusic('victory');
    this.cameras.main.fadeIn(500, 0, 0, 0);

    this.drawIndustrialSunsetBackdrop();
    this.createMuteIndicator();
    this.createTallyPanel();
    this.createEpilogueOverlay();

    const kb = this.input.keyboard!;
    const onConfirm = (event: KeyboardEvent): void => {
      if (event.repeat || touchControls.isPortraitLocked()) return;
      this.handleConfirmAction();
    };
    const onMute = (event: KeyboardEvent): void => {
      if (event.repeat) return;
      soundManager.unlock();
      const muted = soundManager.toggleMute();
      touchControls.syncMuteState(muted);
      this.updateMuteLabel();
    };
    const onPointerDown = (pointer: Phaser.Input.Pointer): void => {
      if (touchControls.isPortraitLocked()) return;
      if (pointer.x >= GAME_CONFIG.WIDTH - 104 && pointer.y <= 28) {
        soundManager.unlock();
        const muted = soundManager.toggleMute();
        touchControls.syncMuteState(muted);
        this.updateMuteLabel();
        return;
      }
      this.handleConfirmAction();
    };

    const onMuteChanged = (): void => {
      this.updateMuteLabel();
    };

    kb.on('keydown-ENTER', onConfirm);
    kb.on('keydown-SPACE', onConfirm);
    kb.on('keydown-M', onMute);
    this.input.on('pointerdown', onPointerDown);
    this.game.events.on(HUD_EVENTS.MUTE_CHANGED, onMuteChanged);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb.off('keydown-ENTER', onConfirm);
      kb.off('keydown-SPACE', onConfirm);
      kb.off('keydown-M', onMute);
      this.input.off('pointerdown', onPointerDown);
      this.game.events.off(HUD_EVENTS.MUTE_CHANGED, onMuteChanged);
    });
    gamepadManager.syncMenuEdges();
  }

  public override update(time: number, delta: number): void {
    const pad = gamepadManager.pollMenu(time);
    if (pad.connected) {
      if (pad.anyPressed) {
        soundManager.unlock();
      }
      if (pad.mute) {
        const muted = soundManager.toggleMute();
        touchControls.syncMuteState(muted);
        this.updateMuteLabel();
      } else if (
        !touchControls.isPortraitLocked() &&
        (pad.confirm || pad.pause)
      ) {
        this.handleConfirmAction();
      }
    }

    if (this.phase !== 'tally') return;

    const dt = delta / 1000;
    let ticked = false;

    if (this.tallyStep < this.tallyRows.length) {
      const row = this.tallyRows[this.tallyStep];
      const rate = Math.max(5500, row.target * 2.2);
      row.shown = Math.min(row.target, Math.ceil(row.shown + rate * dt));
      row.valueText.setText(
        this.formatPoints(row.shown, Boolean(row.line.isBonus))
      );
      ticked = row.target > 0;
      if (row.shown >= row.target) {
        this.tallyStep += 1;
      }
    } else {
      const rate = Math.max(15000, this.totalScore * 2.1);
      this.shownTotalScore = Math.min(
        this.totalScore,
        Math.ceil(this.shownTotalScore + rate * dt)
      );
      this.totalScoreValText.setText(this.padScore(this.shownTotalScore));
      ticked = this.totalScore > 0;
      if (this.shownTotalScore >= this.totalScore) {
        this.finishTally();
        return;
      }
    }

    if (ticked && time >= this.nextTickSfxAt) {
      this.nextTickSfxAt = time + 55;
      soundManager.playScoreTick();
    }
  }

  private drawIndustrialSunsetBackdrop(): void {
    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;
    const charCfg = getCharacterConfig(this.characterId);
    const victoryBgKey = charCfg.victoryBgKey ?? ASSET_KEYS.BG_VICTORY;

    // Displays character-specific victory bg if loaded, or BootScene's procedural sunset fallback
    this.add
      .image(0, 0, victoryBgKey)
      .setOrigin(0, 0)
      .setDisplaySize(w, h);

    // Hero silhouette standing over the liberated underground (fallback mode)
    if (!isRealAssetLoaded(victoryBgKey)) {
      const hasRealHero =
        isRealAssetLoaded(ASSET_KEYS.NACHO_PISTOL) ||
        isRealAssetLoaded(ASSET_KEYS.PLAYER_SHEET);
      const heroKey = isRealAssetLoaded(ASSET_KEYS.NACHO_PISTOL)
        ? ASSET_KEYS.NACHO_PISTOL
        : isRealAssetLoaded(ASSET_KEYS.PLAYER_SHEET)
          ? ASSET_KEYS.PLAYER_SHEET
          : TEXTURE_KEYS.PLAYER_STAND;
      const heroScale = hasRealHero ? 0.85 : 1.45;

      const hero = this.add
        .image(60, 204, heroKey)
        .setOrigin(0.5, 1)
        .setScale(heroScale)
        .setTintFill(0x110c12);

      const rim = this.add
        .image(61, 204, heroKey)
        .setOrigin(0.5, 1)
        .setScale(heroScale)
        .setTintFill(0xfb923c)
        .setAlpha(0.35);
      rim.setDepth(1);
      hero.setDepth(2);
    }

    // Floating sunset ash / warm embers
    this.add
      .particles(0, h, TEXTURE_KEYS.PARTICLE_SPARK, {
        x: { min: 0, max: w },
        speedY: { min: -26, max: -10 },
        speedX: { min: 6, max: 22 },
        lifespan: { min: 2400, max: 4200 },
        scale: { start: 0.9, end: 0 },
        alpha: { start: 0.7, end: 0 },
        frequency: 190,
        tint: [0xfef08a, 0xf97316, 0xfb923c],
      })
      .setDepth(3);
  }

  private createMuteIndicator(): void {
    this.muteText = createPixelText(
      this,
      GAME_CONFIG.WIDTH - 10,
      7,
      '',
      8,
      0xe2e8f0
    )
      .setOrigin(1, 0)
      .setDepth(30);
    this.updateMuteLabel();
  }

  private updateMuteLabel(): void {
    const muted = soundManager.isMuted();
    this.muteText.setText(muted ? '[M] MUTE' : '[M] SOUND');
    this.muteText.setTint(muted ? 0xf87171 : 0xe2e8f0);
  }

  private createTallyPanel(): void {
    const cx = GAME_CONFIG.WIDTH / 2 + 24;
    const panelW = 312;
    const panelH = 200;
    const left = cx - panelW / 2;
    const top = 24;

    const frame = this.add.graphics();
    frame.fillStyle(0x090b10, 0.9);
    frame.fillRect(left, top, panelW, panelH);
    frame.lineStyle(2, 0xfbbf24, 0.95);
    frame.strokeRect(left, top, panelW, panelH);
    frame.fillStyle(0xfbbf24, 0.14);
    frame.fillRect(left + 2, top + 2, panelW - 4, 26);
    frame.fillStyle(0x475569, 0.9);
    frame.fillRect(left + 16, top + 128, panelW - 32, 1);

    const title = createPixelText(
      this,
      cx,
      top + 15,
      'MISSION COMPLETE!',
      16,
      0xfacc15
    ).setOrigin(0.5);

    const labelX = left + 16;
    const valueX = left + panelW - 16;
    const totalCols = Math.floor((valueX - labelX) / 7);

    const items: Phaser.GameObjects.GameObject[] = [frame, title];

    const lines = this.victoryTally.lines;
    // Center up to eight 8px rows between the header and the total divider.
    const rowStep = Math.min(18, Math.floor(96 / lines.length));
    const startY = top + 74 - Math.round((lines.length - 1) * rowStep / 2);

    this.tallyRows = [];
    lines.forEach((line, idx) => {
      const rowY = startY + idx * rowStep;
      const tint = this.getLineTint(line.kind);
      const targetStr = this.formatPoints(line.points, Boolean(line.isBonus));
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
        this.formatPoints(0, Boolean(line.isBonus)),
        8,
        tint
      ).setOrigin(1, 0);

      items.push(labelText, dotsText, valueText);
      this.tallyRows.push({
        line,
        valueText,
        shown: 0,
        target: line.points,
      });
    });

    const totalLabelText = 'TOTAL';
    const totalTargetStr = this.padScore(this.totalScore);
    const totalDotsCount = Math.max(
      2,
      totalCols - totalLabelText.length - totalTargetStr.length - 2
    );

    const totalLabel = createPixelText(
      this,
      labelX,
      top + 136,
      totalLabelText,
      8,
      0xfbbf24
    );
    const totalDots = createPixelText(
      this,
      labelX + (totalLabelText.length + 1) * 7,
      top + 136,
      '.'.repeat(totalDotsCount),
      8,
      0x475569
    );
    this.totalScoreValText = createPixelText(
      this,
      valueX,
      top + 136,
      '000000',
      8,
      0xfbbf24
    ).setOrigin(1, 0);

    this.newHighScoreText = createPixelText(
      this,
      cx,
      top + 158,
      '*** NEW HIGH SCORE! ***',
      8,
      0xfacc15
    )
      .setOrigin(0.5)
      .setVisible(false);

    this.highScoreFooterText = createPixelText(
      this,
      cx,
      top + 178,
      `HIGH SCORE: ${this.padScore(this.highScore)}`,
      8,
      0x94a3b8
    ).setOrigin(0.5);

    this.continuePrompt = createPixelText(
      this,
      cx,
      top + panelH + 16,
      'TAP OR PRESS ENTER TO CONTINUE',
      8,
      0xf8fafc
    )
      .setOrigin(0.5)
      .setVisible(false);

    items.push(
      totalLabel,
      totalDots,
      this.totalScoreValText,
      this.newHighScoreText,
      this.highScoreFooterText,
      this.continuePrompt
    );

    this.tallyContainer = this.add.container(0, 0, items).setDepth(15);
  }

  private createEpilogueOverlay(): void {
    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;
    const cx = w / 2;
    const cy = h / 2;

    const charCfg = getCharacterConfig(this.characterId);
    const epilogueBgKey = charCfg.epilogueBgKey ?? ASSET_KEYS.BG_EPILOGUE;
    const hasRealEpilogueBg = isRealAssetLoaded(epilogueBgKey);
    const items: Phaser.GameObjects.GameObject[] = [];

    if (hasRealEpilogueBg) {
      const epilogueBg = this.add
        .image(0, 0, epilogueBgKey)
        .setOrigin(0, 0)
        .setDisplaySize(w, h);
      items.push(epilogueBg);
    }

    const shade = this.add.graphics();
    shade.fillStyle(0x090b10, hasRealEpilogueBg ? 0.42 : 0.74);
    shade.fillRect(0, 0, w, h);
    shade.lineStyle(2, 0xf97316, 0.95);
    shade.strokeRect(cx - 182, cy - 68, 364, 136);
    shade.fillStyle(0x0f172a, hasRealEpilogueBg ? 0.76 : 0.9);
    shade.fillRect(cx - 180, cy - 66, 360, 132);
    items.push(shade);

    const headline = createPixelText(
      this,
      cx,
      cy - 36,
      'THE MISSION IS OVER.',
      16,
      0xf8fafc
    ).setOrigin(0.5);

    const endLabel = createPixelText(
      this,
      cx,
      cy + 2,
      'END',
      24,
      0xfacc15
    ).setOrigin(0.5);

    const sub = createPixelText(
      this,
      cx,
      cy + 32,
      'THE UNDERGROUND HAS BEEN LIBERATED.',
      8,
      0xfb923c
    ).setOrigin(0.5);

    const canSaveRanking =
      canPersistScoreForMode(this.runMode) && this.totalScore > 0;
    this.epiloguePrompt = createPixelText(
      this,
      cx,
      cy + 52,
      canSaveRanking
        ? 'TAP OR ENTER TO SAVE RANKING'
        : 'TAP OR ENTER TO RETURN TO TITLE',
      8,
      0xe2e8f0
    ).setOrigin(0.5);

    this.tweens.add({
      targets: this.epiloguePrompt,
      alpha: 0.4,
      duration: 500,
      yoyo: true,
      repeat: -1,
    });

    items.push(headline, endLabel, sub, this.epiloguePrompt);

    this.epilogueContainer = this.add
      .container(0, 0, items)
      .setDepth(25)
      .setVisible(false)
      .setAlpha(0);
  }

  private finishTally(): void {
    this.phase = 'tally_done';
    for (const row of this.tallyRows) {
      row.shown = row.target;
      row.valueText.setText(
        this.formatPoints(row.target, Boolean(row.line.isBonus))
      );
    }
    this.shownTotalScore = this.totalScore;
    this.totalScoreValText.setText(this.padScore(this.totalScore));

    soundManager.playMissionComplete();

    if (this.isNewHighScore) {
      this.newHighScoreText.setVisible(true);
      this.tweens.add({
        targets: this.newHighScoreText,
        alpha: 0.4,
        duration: 240,
        yoyo: true,
        repeat: -1,
      });
    }

    this.continuePrompt.setVisible(true);
    this.tweens.add({
      targets: this.continuePrompt,
      alpha: 0.4,
      duration: 480,
      yoyo: true,
      repeat: -1,
    });
  }

  private handleConfirmAction(): void {
    soundManager.unlock();

    if (this.phase === 'tally') {
      this.finishTally();
      return;
    }

    if (this.phase === 'tally_done') {
      this.phase = 'epilogue';
      soundManager.playMenuConfirm();
      this.tallyContainer.setVisible(false);
      this.epilogueContainer.setVisible(true);
      this.tweens.add({
        targets: this.epilogueContainer,
        alpha: 1,
        duration: 360,
        ease: 'Quad.easeOut',
      });
      return;
    }

    if (this.phase === 'epilogue') {
      this.phase = 'exiting';
      soundManager.playMenuConfirm();
      const canSaveRanking =
        canPersistScoreForMode(this.runMode) && this.totalScore > 0;
      this.cameras.main.fadeOut(460, 0, 0, 0);
      this.cameras.main.once(
        Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
        () => {
          soundManager.stopMusic();
          if (canSaveRanking) {
            const rankingData: RankingSceneData = {
              entryRun: {
                score: this.totalScore,
                characterId: this.characterId,
                stage: 'CLEAR',
                isNewHighScore: this.isNewHighScore,
              },
              fromRun: true,
            };
            this.scene.start(SCENE_KEYS.RANKING, rankingData);
          } else {
            this.scene.start(SCENE_KEYS.TITLE);
          }
        }
      );
    }
  }

  private padScore(val: number): string {
    return String(Math.max(0, Math.floor(val))).padStart(6, '0');
  }

  private formatPoints(val: number, isBonus: boolean): string {
    const padded = this.padScore(val);
    return isBonus ? `+${padded}` : padded;
  }

  private getLineTint(kind: StageTallyLineKind): number {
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
        return 0xe2e8f0;
    }
  }
}
