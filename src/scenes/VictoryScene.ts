import Phaser from 'phaser';
import { ASSET_KEYS, isRealAssetLoaded } from '../config/assets';
import {
  GAME_CONFIG,
  HUD_EVENTS,
  SCENE_KEYS,
  TEXTURE_KEYS,
} from '../config/constants';
import type { VictorySceneData } from '../config/weapons';
import { highScoreManager } from '../systems/HighScoreManager';
import { createPixelText } from '../systems/PixelFont';
import { soundManager } from '../systems/SoundManager';
import { touchControls } from '../ui/TouchControls';

type VictoryPhase = 'tally' | 'tally_done' | 'epilogue' | 'exiting';

export class VictoryScene extends Phaser.Scene {
  private stageScore = 0;
  private rescuedAllies = 0;
  private livesRemaining = 0;
  private rescueBonus = 0;
  private livesBonus = 0;
  private totalScore = 0;
  private highScore = 0;
  private isNewHighScore = false;

  private phase: VictoryPhase = 'tally';
  private tallyStep = 0; // 0: stageScore, 1: rescueBonus, 2: livesBonus, 3: totalScore
  private shownStageScore = 0;
  private shownRescueBonus = 0;
  private shownLivesBonus = 0;
  private shownTotalScore = 0;
  private nextTickSfxAt = 0;

  private tallyContainer!: Phaser.GameObjects.Container;
  private epilogueContainer!: Phaser.GameObjects.Container;
  private stageScoreValText!: Phaser.GameObjects.BitmapText;
  private rescueBonusValText!: Phaser.GameObjects.BitmapText;
  private livesBonusValText!: Phaser.GameObjects.BitmapText;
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
    this.stageScore = Math.max(0, Math.floor(data?.stageScore ?? 0));
    this.rescuedAllies = Math.max(0, Math.floor(data?.rescuedAllies ?? 0));
    this.livesRemaining = Math.max(0, Math.floor(data?.livesRemaining ?? 0));

    this.rescueBonus = this.rescuedAllies * GAME_CONFIG.RESCUE_BONUS_PER_ALLY;
    this.livesBonus = this.livesRemaining * GAME_CONFIG.LIVES_BONUS_PER_LIFE;
    this.totalScore = this.stageScore + this.rescueBonus + this.livesBonus;

    this.isNewHighScore = highScoreManager.submitScore(this.totalScore);
    this.highScore = highScoreManager.getHighScore();
  }

  public create(): void {
    this.phase = 'tally';
    this.tallyStep = 0;
    this.shownStageScore = 0;
    this.shownRescueBonus = 0;
    this.shownLivesBonus = 0;
    this.shownTotalScore = 0;
    this.nextTickSfxAt = 0;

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
  }

  public override update(time: number, delta: number): void {
    if (this.phase !== 'tally') return;

    const dt = delta / 1000;
    let ticked = false;

    if (this.tallyStep === 0) {
      const rate = Math.max(4500, this.stageScore * 1.65);
      this.shownStageScore = Math.min(
        this.stageScore,
        Math.ceil(this.shownStageScore + rate * dt)
      );
      this.stageScoreValText.setText(this.padScore(this.shownStageScore));
      ticked = true;
      if (this.shownStageScore >= this.stageScore) {
        this.tallyStep = 1;
      }
    } else if (this.tallyStep === 1) {
      const rate = Math.max(4000, this.rescueBonus * 1.8);
      this.shownRescueBonus = Math.min(
        this.rescueBonus,
        Math.ceil(this.shownRescueBonus + rate * dt)
      );
      this.rescueBonusValText.setText(`+${this.padScore(this.shownRescueBonus)}`);
      ticked = this.rescueBonus > 0;
      if (this.shownRescueBonus >= this.rescueBonus) {
        this.tallyStep = 2;
      }
    } else if (this.tallyStep === 2) {
      const rate = Math.max(12000, this.livesBonus * 1.8);
      this.shownLivesBonus = Math.min(
        this.livesBonus,
        Math.ceil(this.shownLivesBonus + rate * dt)
      );
      this.livesBonusValText.setText(`+${this.padScore(this.shownLivesBonus)}`);
      ticked = this.livesBonus > 0;
      if (this.shownLivesBonus >= this.livesBonus) {
        this.tallyStep = 3;
      }
    } else if (this.tallyStep === 3) {
      const rate = Math.max(15000, this.totalScore * 1.9);
      this.shownTotalScore = Math.min(
        this.totalScore,
        Math.ceil(this.shownTotalScore + rate * dt)
      );
      this.totalScoreValText.setText(this.padScore(this.shownTotalScore));
      ticked = true;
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

    // Displays real assets/ui/victory_bg.png if loaded, or BootScene's procedural sunset fallback
    this.add
      .image(0, 0, ASSET_KEYS.BG_VICTORY)
      .setOrigin(0, 0)
      .setDisplaySize(w, h);

    // Hero silhouette standing over the liberated underground (fallback mode)
    if (!isRealAssetLoaded(ASSET_KEYS.BG_VICTORY)) {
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
    const panelH = 180;
    const left = cx - panelW / 2;
    const top = 42;

    const frame = this.add.graphics();
    frame.fillStyle(0x090b10, 0.88);
    frame.fillRect(left, top, panelW, panelH);
    frame.lineStyle(2, 0xfbbf24, 0.95);
    frame.strokeRect(left, top, panelW, panelH);
    frame.fillStyle(0xfbbf24, 0.14);
    frame.fillRect(left + 2, top + 2, panelW - 4, 34);
    frame.fillStyle(0x475569, 0.9);
    frame.fillRect(left + 16, top + 110, panelW - 32, 1);

    const title = createPixelText(
      this,
      cx,
      top + 19,
      'MISSION COMPLETE!',
      16,
      0xfacc15
    ).setOrigin(0.5);

    const labelX = left + 18;
    const valueX = left + panelW - 18;

    const stageLabel = createPixelText(
      this,
      labelX,
      top + 48,
      'STAGE SCORE',
      8,
      0xe2e8f0
    );
    this.stageScoreValText = createPixelText(
      this,
      valueX,
      top + 48,
      '000000',
      8,
      0xf8fafc
    ).setOrigin(1, 0);

    const rescueLabel = createPixelText(
      this,
      labelX,
      top + 68,
      `RESCUE BONUS (x${this.rescuedAllies})`,
      8,
      0x4ade80
    );
    this.rescueBonusValText = createPixelText(
      this,
      valueX,
      top + 68,
      '+000000',
      8,
      0x4ade80
    ).setOrigin(1, 0);

    const livesLabel = createPixelText(
      this,
      labelX,
      top + 88,
      `LIVES BONUS (x${this.livesRemaining})`,
      8,
      0x38bdf8
    );
    this.livesBonusValText = createPixelText(
      this,
      valueX,
      top + 88,
      '+000000',
      8,
      0x38bdf8
    ).setOrigin(1, 0);

    const totalLabel = createPixelText(
      this,
      labelX,
      top + 120,
      'TOTAL SCORE',
      8,
      0xfbbf24
    );
    this.totalScoreValText = createPixelText(
      this,
      valueX,
      top + 120,
      '000000',
      8,
      0xfbbf24
    ).setOrigin(1, 0);

    this.newHighScoreText = createPixelText(
      this,
      cx,
      top + 144,
      '*** NEW HIGH SCORE! ***',
      8,
      0xfacc15
    )
      .setOrigin(0.5)
      .setVisible(false);

    this.highScoreFooterText = createPixelText(
      this,
      cx,
      top + 162,
      `HIGH SCORE: ${this.padScore(this.highScore)}`,
      8,
      0x94a3b8
    ).setOrigin(0.5);

    this.continuePrompt = createPixelText(
      this,
      cx,
      top + panelH + 18,
      'TAP OR PRESS ENTER TO CONTINUE',
      8,
      0xf8fafc
    )
      .setOrigin(0.5)
      .setVisible(false);

    this.tallyContainer = this.add
      .container(0, 0, [
        frame,
        title,
        stageLabel,
        this.stageScoreValText,
        rescueLabel,
        this.rescueBonusValText,
        livesLabel,
        this.livesBonusValText,
        totalLabel,
        this.totalScoreValText,
        this.newHighScoreText,
        this.highScoreFooterText,
        this.continuePrompt,
      ])
      .setDepth(15);
  }

  private createEpilogueOverlay(): void {
    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;
    const cx = w / 2;
    const cy = h / 2;

    const hasRealEpilogueBg = isRealAssetLoaded(ASSET_KEYS.BG_EPILOGUE);
    const items: Phaser.GameObjects.GameObject[] = [];

    if (hasRealEpilogueBg) {
      const epilogueBg = this.add
        .image(0, 0, ASSET_KEYS.BG_EPILOGUE)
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

    this.epiloguePrompt = createPixelText(
      this,
      cx,
      cy + 52,
      'TAP OR ENTER TO RETURN TO TITLE',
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
    this.shownStageScore = this.stageScore;
    this.shownRescueBonus = this.rescueBonus;
    this.shownLivesBonus = this.livesBonus;
    this.shownTotalScore = this.totalScore;

    this.stageScoreValText.setText(this.padScore(this.stageScore));
    this.rescueBonusValText.setText(`+${this.padScore(this.rescueBonus)}`);
    this.livesBonusValText.setText(`+${this.padScore(this.livesBonus)}`);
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
      this.cameras.main.fadeOut(460, 0, 0, 0);
      this.cameras.main.once(
        Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
        () => {
          soundManager.stopMusic();
          this.scene.start(SCENE_KEYS.TITLE);
        }
      );
    }
  }

  private padScore(val: number): string {
    return String(Math.max(0, Math.floor(val))).padStart(6, '0');
  }
}
