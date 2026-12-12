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
  HudSnapshot,
  MissionCompleteSnapshot,
} from '../config/weapons';
import { soundManager } from '../systems/SoundManager';

export class HudScene extends Phaser.Scene {
  private livesText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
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
  private bossWarningTimer: Phaser.Time.TimerEvent | null = null;
  private bossWarningTween: Phaser.Tweens.Tween | null = null;

  private bossHpContainer!: Phaser.GameObjects.Container;
  private bossNameText!: Phaser.GameObjects.Text;
  private bossHpFill!: Phaser.GameObjects.Graphics;

  private gameOverContainer!: Phaser.GameObjects.Container;
  private finalScoreText!: Phaser.GameObjects.Text;

  private missionCompleteContainer!: Phaser.GameObjects.Container;
  private mcCombatText!: Phaser.GameObjects.Text;
  private mcTimeText!: Phaser.GameObjects.Text;
  private mcLifeText!: Phaser.GameObjects.Text;
  private mcTotalText!: Phaser.GameObjects.Text;

  private enterKey!: Phaser.Input.Keyboard.Key;
  private rKey!: Phaser.Input.Keyboard.Key;
  private mKey!: Phaser.Input.Keyboard.Key;
  private isGameOver = false;
  private isMissionComplete = false;

  constructor() {
    super(SCENE_KEYS.HUD);
  }

  public create(): void {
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
    bar.fillStyle(0x090b10, 0.76);
    bar.fillRect(0, 0, GAME_CONFIG.WIDTH, 28);
    bar.fillStyle(0x334155, 0.9);
    bar.fillRect(0, 28, GAME_CONFIG.WIDTH, 1);

    // Row 1: 1P x3 | SCORE | TIME | STAGE
    this.livesText = this.add.text(
      8,
      3,
      `1P x${PLAYER_CONFIG.INITIAL_LIVES}`,
      accentStyle
    );

    this.scoreText = this.add.text(56, 3, 'SCORE: 000000', baseStyle);

    this.timeText = this.add
      .text(GAME_CONFIG.WIDTH / 2, 3, `TIME ${GAME_CONFIG.INITIAL_TIME}`, {
        ...accentStyle,
        fontSize: '11px',
      })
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
      .text(350, 15, `BOMB: ${PLAYER_CONFIG.INITIAL_BOMBS}`, {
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
    this.createGameOverOverlay();
    this.createMissionCompleteOverlay();

    const kb = this.input.keyboard!;
    this.enterKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.rKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    this.mKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.M);

    const handleStateUpdate = (snapshot: HudSnapshot): void => {
      this.applySnapshot(snapshot);
    };
    const handleGoPrompt = (): void => {
      this.showGoIndicator();
    };
    const handleBossWarning = (): void => {
      this.showBossWarning();
    };
    const handleBossHp = (payload: BossHpSnapshot): void => {
      this.applyBossHp(payload);
    };
    const handleMissionComplete = (summary: MissionCompleteSnapshot): void => {
      this.showMissionComplete(summary);
    };
    const handleGameReset = (): void => {
      this.resetAllOverlays();
    };

    this.game.events.on(HUD_EVENTS.STATE_UPDATED, handleStateUpdate);
    this.game.events.on(HUD_EVENTS.GO_PROMPT, handleGoPrompt);
    this.game.events.on(HUD_EVENTS.BOSS_WARNING, handleBossWarning);
    this.game.events.on(HUD_EVENTS.BOSS_HP_UPDATED, handleBossHp);
    this.game.events.on(HUD_EVENTS.MISSION_COMPLETE, handleMissionComplete);
    this.game.events.on(HUD_EVENTS.GAME_RESET, handleGameReset);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.goHideTimer?.remove(false);
      this.bossWarningTimer?.remove(false);
      this.goBlinkTween?.stop();
      this.bossWarningTween?.stop();
      this.game.events.off(HUD_EVENTS.STATE_UPDATED, handleStateUpdate);
      this.game.events.off(HUD_EVENTS.GO_PROMPT, handleGoPrompt);
      this.game.events.off(HUD_EVENTS.BOSS_WARNING, handleBossWarning);
      this.game.events.off(HUD_EVENTS.BOSS_HP_UPDATED, handleBossHp);
      this.game.events.off(HUD_EVENTS.MISSION_COMPLETE, handleMissionComplete);
      this.game.events.off(HUD_EVENTS.GAME_RESET, handleGameReset);
    });

    this.updateMuteLabel(soundManager.isMuted());
    this.game.events.emit(HUD_EVENTS.REQUEST_SYNC);
  }

  public override update(): void {
    if (Phaser.Input.Keyboard.JustDown(this.mKey)) {
      const muted = soundManager.toggleMute();
      this.updateMuteLabel(muted);
      this.game.events.emit(HUD_EVENTS.MUTE_CHANGED, muted);
    }

    if (!this.isGameOver && !this.isMissionComplete) return;

    if (
      Phaser.Input.Keyboard.JustDown(this.enterKey) ||
      Phaser.Input.Keyboard.JustDown(this.rKey)
    ) {
      this.isMissionComplete = false;
      this.missionCompleteContainer.setVisible(false);
      this.game.events.emit(HUD_EVENTS.RESTART_REQUESTED);
    }
  }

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
    if (this.isGameOver || this.isMissionComplete) return;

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

    const sub = this.add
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
      .container(0, 0, [bg, heading, sub])
      .setDepth(90)
      .setVisible(false);
  }

  private showBossWarning(): void {
    this.bossWarningTimer?.remove(false);
    this.bossWarningTween?.stop();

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
    const barW = 280;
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
    const barW = 280;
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

  private createGameOverOverlay(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;

    const backdrop = this.add.graphics();
    backdrop.fillStyle(0x090b10, 0.78);
    backdrop.fillRect(0, 0, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT);
    backdrop.lineStyle(2, 0xef4444, 0.9);
    backdrop.strokeRect(cx - 126, cy - 48, 252, 96);

    const title = this.add
      .text(cx, cy - 26, 'GAME OVER', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ef4444',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    this.finalScoreText = this.add
      .text(cx, cy + 4, 'FINAL SCORE: 000000', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fbbf24',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    const prompt = this.add
      .text(cx, cy + 28, 'PRESS ENTER OR R TO RESTART', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.tweens.add({
      targets: prompt,
      alpha: 0.3,
      duration: 500,
      yoyo: true,
      repeat: -1,
    });

    this.gameOverContainer = this.add
      .container(0, 0, [backdrop, title, this.finalScoreText, prompt])
      .setVisible(false)
      .setDepth(100);
  }

  private createMissionCompleteOverlay(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2 + 6;

    const backdrop = this.add.graphics();
    backdrop.fillStyle(0x090b10, 0.82);
    backdrop.fillRect(0, 0, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT);
    backdrop.lineStyle(2, 0xfbbf24, 0.95);
    backdrop.strokeRect(cx - 156, cy - 76, 312, 152);
    backdrop.fillStyle(0xfbbf24, 0.12);
    backdrop.fillRect(cx - 154, cy - 74, 308, 34);

    const title = this.add
      .text(cx, cy - 58, 'MISSION COMPLETE!', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#facc15',
        stroke: '#7c2d12',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    const subtitle = this.add
      .text(cx, cy - 36, 'STAGE 1-1 CLEAR — TERRA-DREADNOUGHT DESTROYED', {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#4ade80',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    const rowStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"Courier New", Courier, monospace',
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#e2e8f0',
      stroke: '#000000',
      strokeThickness: 2,
    };

    this.mcCombatText = this.add
      .text(cx, cy - 14, 'COMBAT SCORE: 000000', rowStyle)
      .setOrigin(0.5);
    this.mcTimeText = this.add
      .text(cx, cy + 2, 'TIME BONUS:   +00000', { ...rowStyle, color: '#38bdf8' })
      .setOrigin(0.5);
    this.mcLifeText = this.add
      .text(cx, cy + 18, 'LIFE BONUS:   +00000', { ...rowStyle, color: '#a3e635' })
      .setOrigin(0.5);
    this.mcTotalText = this.add
      .text(cx, cy + 38, 'TOTAL SCORE:  000000', {
        ...rowStyle,
        fontSize: '12px',
        color: '#fbbf24',
      })
      .setOrigin(0.5);

    const prompt = this.add
      .text(cx, cy + 60, 'PRESS ENTER OR R TO PLAY AGAIN', {
        ...rowStyle,
        fontSize: '9px',
        color: '#f8fafc',
      })
      .setOrigin(0.5);

    this.tweens.add({
      targets: prompt,
      alpha: 0.3,
      duration: 500,
      yoyo: true,
      repeat: -1,
    });

    this.missionCompleteContainer = this.add
      .container(0, 0, [
        backdrop,
        title,
        subtitle,
        this.mcCombatText,
        this.mcTimeText,
        this.mcLifeText,
        this.mcTotalText,
        prompt,
      ])
      .setVisible(false)
      .setDepth(105);
  }

  private resetAllOverlays(): void {
    this.isGameOver = false;
    this.isMissionComplete = false;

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

    this.bossHpContainer.setVisible(false);
    this.gameOverContainer.setVisible(false);
    this.missionCompleteContainer.setVisible(false);
  }

  private showMissionComplete(summary: MissionCompleteSnapshot): void {
    this.isMissionComplete = true;
    this.goHideTimer?.remove(false);
    this.goBlinkTween?.stop();
    this.goContainer.setVisible(false);
    this.bossWarningTimer?.remove(false);
    this.bossWarningTween?.stop();
    this.bossWarningContainer.setVisible(false);
    this.bossHpContainer.setVisible(false);

    const pad6 = (v: number): string => String(v).padStart(6, '0');
    const pad5 = (v: number): string => String(v).padStart(5, '0');

    this.mcCombatText.setText(`COMBAT SCORE: ${pad6(summary.combatScore)}`);
    this.mcTimeText.setText(`TIME BONUS:   +${pad5(summary.timeBonus)}`);
    this.mcLifeText.setText(`LIFE BONUS:   +${pad5(summary.lifeBonus)}`);
    this.mcTotalText.setText(`TOTAL SCORE:  ${pad6(summary.totalScore)}`);

    this.missionCompleteContainer.setVisible(true);
  }

  private applySnapshot(snapshot: HudSnapshot): void {
    const paddedScore = String(snapshot.score).padStart(6, '0');
    const ammoStr = snapshot.ammo === null ? 'INF' : String(snapshot.ammo);
    const paddedTime = String(snapshot.timeLeft).padStart(2, '0');
    const weaponDisplay = snapshot.weaponBadge
      ? `${snapshot.weaponBadge} ${snapshot.weaponLabel}`
      : snapshot.weaponLabel;

    this.livesText.setText(`1P x${snapshot.lives}`);
    this.livesText.setColor(snapshot.lives <= 1 ? '#ef4444' : '#fbbf24');

    this.scoreText.setText(`SCORE: ${paddedScore}`);
    this.weaponText.setText(`WEAPON: ${weaponDisplay}`);
    this.weaponText.setColor(this.getWeaponColor(snapshot.weaponBadge));
    this.ammoText.setText(`AMMO: ${ammoStr}`);
    this.bombText.setText(`BOMB: ${snapshot.bombs}`);
    this.timeText.setText(`TIME ${paddedTime}`);
    this.timeText.setColor(snapshot.timeLeft <= 15 ? '#ef4444' : '#fbbf24');
    this.stageText.setText(snapshot.stage);
    this.updateMuteLabel(snapshot.muted);

    this.isGameOver = snapshot.isGameOver;
    this.gameOverContainer.setVisible(snapshot.isGameOver);
    if (!snapshot.isGameOver && this.isMissionComplete && snapshot.score === 0) {
      this.isMissionComplete = false;
      this.missionCompleteContainer.setVisible(false);
    }

    if (snapshot.isGameOver) {
      this.goHideTimer?.remove(false);
      this.goBlinkTween?.stop();
      this.goContainer.setVisible(false);
      this.bossWarningTimer?.remove(false);
      this.bossWarningTween?.stop();
      this.bossWarningContainer.setVisible(false);
      this.bossHpContainer.setVisible(false);
      this.finalScoreText.setText(`FINAL SCORE: ${paddedScore}`);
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
