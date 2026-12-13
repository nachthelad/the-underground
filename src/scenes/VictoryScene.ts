import Phaser from 'phaser';
import {
  GAME_CONFIG,
  SCENE_KEYS,
  TEXTURE_KEYS,
} from '../config/constants';
import type { VictorySceneData } from '../config/weapons';
import { highScoreManager } from '../systems/HighScoreManager';
import { soundManager } from '../systems/SoundManager';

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
  private stageScoreValText!: Phaser.GameObjects.Text;
  private rescueBonusValText!: Phaser.GameObjects.Text;
  private livesBonusValText!: Phaser.GameObjects.Text;
  private totalScoreValText!: Phaser.GameObjects.Text;
  private newHighScoreText!: Phaser.GameObjects.Text;
  private highScoreFooterText!: Phaser.GameObjects.Text;
  private continuePrompt!: Phaser.GameObjects.Text;
  private epiloguePrompt!: Phaser.GameObjects.Text;
  private muteText!: Phaser.GameObjects.Text;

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

    soundManager.bindAutoUnlock();
    soundManager.playMusic('victory');
    this.cameras.main.fadeIn(500, 0, 0, 0);

    this.drawIndustrialSunsetBackdrop();
    this.createMuteIndicator();
    this.createTallyPanel();
    this.createEpilogueOverlay();

    const kb = this.input.keyboard!;
    const onConfirm = (event: KeyboardEvent): void => {
      if (event.repeat) return;
      this.handleConfirmAction();
    };
    const onMute = (event: KeyboardEvent): void => {
      if (event.repeat) return;
      soundManager.unlock();
      soundManager.toggleMute();
      this.updateMuteLabel();
    };
    const onPointerDown = (): void => {
      this.handleConfirmAction();
    };

    kb.on('keydown-ENTER', onConfirm);
    kb.on('keydown-SPACE', onConfirm);
    kb.on('keydown-M', onMute);
    this.input.on('pointerdown', onPointerDown);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb.off('keydown-ENTER', onConfirm);
      kb.off('keydown-SPACE', onConfirm);
      kb.off('keydown-M', onMute);
      this.input.off('pointerdown', onPointerDown);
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
    const g = this.add.graphics();

    // Multi-band retro industrial sunset sky
    const bands = [
      { y: 0, h: 36, color: 0x160f24 },
      { y: 36, h: 34, color: 0x2b1433 },
      { y: 70, h: 34, color: 0x5c1a2e },
      { y: 104, h: 32, color: 0x9a2c24 },
      { y: 136, h: 30, color: 0xc2410c },
      { y: 166, h: 28, color: 0xea580c },
      { y: 194, h: 24, color: 0xf59e0b },
      { y: 218, h: 52, color: 0x1c1210 },
    ];
    for (const b of bands) {
      g.fillStyle(b.color, 1);
      g.fillRect(0, b.y, w, b.h);
    }

    // Setting industrial sun with retro horizontal scanline cuts
    const sunX = 112;
    const sunY = 188;
    g.fillStyle(0xfef08a, 0.92);
    g.fillCircle(sunX, sunY, 44);
    g.fillStyle(0xfacc15, 0.55);
    g.fillCircle(sunX, sunY, 54);
    // Horizontal dusk bands across lower sun
    g.fillStyle(0xea580c, 0.7);
    g.fillRect(sunX - 48, sunY + 6, 96, 3);
    g.fillRect(sunX - 48, sunY + 14, 96, 4);
    g.fillRect(sunX - 48, sunY + 23, 96, 5);

    // Distant silhouetted factory skyline & smokestacks
    g.fillStyle(0x1f1116, 1);
    g.fillRect(0, 198, w, 32);
    // Cooling towers & smokestacks
    g.fillRect(22, 146, 12, 54);
    g.fillRect(42, 162, 10, 38);
    g.fillRect(58, 172, 46, 28);
    g.fillRect(156, 154, 14, 46);
    g.fillRect(178, 168, 52, 32);
    g.fillRect(242, 140, 12, 60);
    g.fillRect(262, 152, 10, 48);
    g.fillRect(284, 166, 68, 34);
    g.fillRect(366, 148, 16, 52);
    g.fillRect(392, 162, 88, 38);

    // Industrial crane boom silhouette on the right
    g.lineStyle(3, 0x1f1116, 1);
    g.lineBetween(414, 162, 434, 118);
    g.lineBetween(434, 118, 372, 128);
    g.lineBetween(372, 128, 372, 150);

    // Foreground elevated girder ledge (left side) for hero silhouette
    g.fillStyle(0x0b0a0e, 1);
    g.fillRect(0, 224, w, 46);
    g.fillRect(0, 204, 108, 22);
    g.fillTriangle(108, 204, 134, 226, 108, 226);
    // Warm sunset rim highlight on girder edge
    g.fillStyle(0xf97316, 0.75);
    g.fillRect(0, 204, 108, 2);

    // Hero silhouette standing over the liberated underground
    const hero = this.add
      .image(60, 204, TEXTURE_KEYS.PLAYER_STAND)
      .setOrigin(0.5, 1)
      .setScale(1.45)
      .setTintFill(0x110c12);

    // Warm rim glow behind hero
    const rim = this.add
      .image(61, 204, TEXTURE_KEYS.PLAYER_STAND)
      .setOrigin(0.5, 1)
      .setScale(1.45)
      .setTintFill(0xfb923c)
      .setAlpha(0.35);
    rim.setDepth(1);
    hero.setDepth(2);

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
    this.muteText = this.add
      .text(GAME_CONFIG.WIDTH - 10, 6, '', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#94a3b8',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(1, 0)
      .setDepth(30);
    this.updateMuteLabel();
  }

  private updateMuteLabel(): void {
    const muted = soundManager.isMuted();
    this.muteText.setText(muted ? '[M] MUTE' : '[M] SOUND');
    this.muteText.setColor(muted ? '#f87171' : '#e2e8f0');
  }

  private createTallyPanel(): void {
    const cx = GAME_CONFIG.WIDTH / 2 + 24;
    const panelW = 304;
    const panelH = 178;
    const left = cx - panelW / 2;
    const top = 44;

    const frame = this.add.graphics();
    frame.fillStyle(0x090b10, 0.84);
    frame.fillRect(left, top, panelW, panelH);
    frame.lineStyle(2, 0xfbbf24, 0.95);
    frame.strokeRect(left, top, panelW, panelH);
    frame.fillStyle(0xfbbf24, 0.14);
    frame.fillRect(left + 2, top + 2, panelW - 4, 32);
    // Horizontal divider above TOTAL SCORE
    frame.fillStyle(0x475569, 0.9);
    frame.fillRect(left + 16, top + 108, panelW - 32, 1);

    const title = this.add
      .text(cx, top + 18, 'MISSION COMPLETE!', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#7c2d12',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    const labelStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"Courier New", Courier, monospace',
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#e2e8f0',
      stroke: '#000000',
      strokeThickness: 2,
    };

    const valStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      ...labelStyle,
      color: '#f8fafc',
    };

    const labelX = left + 18;
    const valueX = left + panelW - 18;

    const stageLabel = this.add.text(labelX, top + 46, 'STAGE SCORE', labelStyle);
    this.stageScoreValText = this.add
      .text(valueX, top + 46, '000000', valStyle)
      .setOrigin(1, 0);

    const rescueLabel = this.add.text(
      labelX,
      top + 66,
      `RESCUE BONUS (x${this.rescuedAllies})`,
      { ...labelStyle, color: '#4ade80' }
    );
    this.rescueBonusValText = this.add
      .text(valueX, top + 66, '+000000', { ...valStyle, color: '#4ade80' })
      .setOrigin(1, 0);

    const livesLabel = this.add.text(
      labelX,
      top + 86,
      `LIVES BONUS  (x${this.livesRemaining})`,
      { ...labelStyle, color: '#38bdf8' }
    );
    this.livesBonusValText = this.add
      .text(valueX, top + 86, '+000000', { ...valStyle, color: '#38bdf8' })
      .setOrigin(1, 0);

    const totalLabel = this.add.text(labelX, top + 118, 'TOTAL SCORE', {
      ...labelStyle,
      fontSize: '12px',
      color: '#fbbf24',
    });
    this.totalScoreValText = this.add
      .text(valueX, top + 118, '000000', {
        ...valStyle,
        fontSize: '12px',
        color: '#fbbf24',
      })
      .setOrigin(1, 0);

    this.newHighScoreText = this.add
      .text(cx, top + 141, '*** NEW HIGH SCORE! ***', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#7c2d12',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.highScoreFooterText = this.add
      .text(cx, top + 159, `HIGH SCORE: ${this.padScore(this.highScore)}`, {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#94a3b8',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.continuePrompt = this.add
      .text(cx, top + panelH + 18, 'PRESS ENTER TO CONTINUE', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#000000',
        strokeThickness: 3,
      })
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

    const shade = this.add.graphics();
    shade.fillStyle(0x090b10, 0.72);
    shade.fillRect(0, 0, w, h);
    shade.lineStyle(2, 0xf97316, 0.9);
    shade.strokeRect(cx - 176, cy - 64, 352, 128);
    shade.fillStyle(0x0f172a, 0.85);
    shade.fillRect(cx - 174, cy - 62, 348, 124);

    const headline = this.add
      .text(cx, cy - 30, 'THE MISSION IS OVER.', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    const endLabel = this.add
      .text(cx, cy + 4, 'END', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#7c2d12',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    const sub = this.add
      .text(cx, cy + 32, 'THE UNDERGROUND HAS BEEN LIBERATED.', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#fb923c',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.epiloguePrompt = this.add
      .text(cx, cy + 50, 'PRESS ENTER TO RETURN TO TITLE', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#cbd5e1',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.tweens.add({
      targets: this.epiloguePrompt,
      alpha: 0.25,
      duration: 500,
      yoyo: true,
      repeat: -1,
    });

    this.epilogueContainer = this.add
      .container(0, 0, [shade, headline, endLabel, sub, this.epiloguePrompt])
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
        alpha: 0.25,
        duration: 240,
        yoyo: true,
        repeat: -1,
      });
    }

    this.continuePrompt.setVisible(true);
    this.tweens.add({
      targets: this.continuePrompt,
      alpha: 0.25,
      duration: 480,
      yoyo: true,
      repeat: -1,
    });
  }

  private handleConfirmAction(): void {
    soundManager.unlock();

    if (this.phase === 'tally') {
      // Skip directly to final tally numbers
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
