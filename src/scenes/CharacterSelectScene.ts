import Phaser from 'phaser';
import {
  ANIM_KEYS,
  ASSET_KEYS,
  getPlayerAnimKey,
  isRealAssetLoaded,
} from '../config/assets';
import {
  CHARACTERS,
  type CharacterConfig,
} from '../config/characters';
import {
  GAME_CONFIG,
  SCENE_KEYS,
  TEXTURE_KEYS,
} from '../config/constants';
import { createPixelText } from '../systems/PixelFont';
import { gamepadManager } from '../systems/gamepad';
import { soundManager } from '../systems/SoundManager';
import { touchControls } from '../ui/TouchControls';
import { safePlay } from '../utils/spriteHelpers';

interface SlotVisual {
  readonly index: number;
  readonly config: CharacterConfig;
  readonly container: Phaser.GameObjects.Container;
  readonly borderGfx: Phaser.GameObjects.Graphics;
  readonly nameText: Phaser.GameObjects.BitmapText;
  readonly statusText: Phaser.GameObjects.BitmapText;
  readonly baseX: number;
  readonly baseY: number;
}

const CARD_W = 104;
const CARD_H = 120;
const CARD_GAP = 10;
const CARDS_Y = 68;

export class CharacterSelectScene extends Phaser.Scene {
  private bgFar: Phaser.GameObjects.TileSprite | null = null;
  private bgMid: Phaser.GameObjects.TileSprite | null = null;

  private slots: SlotVisual[] = [];
  private selectedIndex = 0;
  private isConfirming = false;
  private pulsePhase = 0;

  // Bottom tactical detail bar elements
  private detailNameText!: Phaser.GameObjects.BitmapText;
  private detailSubText!: Phaser.GameObjects.BitmapText;
  private detailStatsGfx!: Phaser.GameObjects.Graphics;
  private detailStatLabels: Phaser.GameObjects.BitmapText[] = [];
  private detailHeroSprite: Phaser.GameObjects.Sprite | null = null;
  private confirmBtnGfx!: Phaser.GameObjects.Graphics;
  private confirmBtnText!: Phaser.GameObjects.BitmapText;
  private feedbackText!: Phaser.GameObjects.BitmapText;
  private feedbackTimer: Phaser.Time.TimerEvent | null = null;

  constructor() {
    super(SCENE_KEYS.CHARACTER_SELECT);
  }

  public create(): void {
    this.slots = [];
    this.detailStatLabels = [];
    this.selectedIndex = 0;
    this.isConfirming = false;
    this.pulsePhase = 0;
    this.feedbackTimer = null;

    touchControls.setGameplayVisible(false);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.scene = SCENE_KEYS.CHARACTER_SELECT;
      delete document.documentElement.dataset.practice;
    }
    soundManager.bindAutoUnlock();
    soundManager.playMusic('title');

    this.cameras.main.fadeIn(300, 0, 0, 0);

    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;
    const cx = w / 2;

    this.createBackdrop(w, h);
    this.createHeader(w, cx);
    this.createFighterSlots(w);
    this.createDetailBar(w);
    this.createFooter(cx, h);

    this.refreshSelectionVisuals();
    this.bindInputs();
    gamepadManager.syncMenuEdges();
  }

  public override update(time: number, delta: number): void {
    const dt = delta / 1000;
    this.pulsePhase += dt * 6;
    if (this.bgFar) this.bgFar.tilePositionX += dt * 10;
    if (this.bgMid) this.bgMid.tilePositionX += dt * 22;

    this.pollGamepadMenu(time);

    // Subtle animated highlight pulse on active slot border
    if (!this.isConfirming) {
      const activeSlot = this.slots[this.selectedIndex];
      if (activeSlot) {
        this.drawSlotBorder(activeSlot, true);
      }
    }
  }

  private pollGamepadMenu(time: number): void {
    const pad = gamepadManager.pollMenu(time);
    if (!pad.connected) return;
    if (pad.anyPressed) {
      soundManager.unlock();
    }
    if (this.isConfirming || touchControls.isPortraitLocked()) return;

    if (pad.left) {
      this.moveSelection(-1);
    } else if (pad.right) {
      this.moveSelection(1);
    } else if (pad.confirm || pad.pause) {
      this.tryConfirmCurrent();
    } else if (pad.back) {
      this.returnToTitle();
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
    overlay.fillStyle(0x090b10, hasRealBg ? 0.68 : 0.78);
    overlay.fillRect(0, 0, w, h);

    // Subtle industrial grid lines
    overlay.lineStyle(1, 0x1e293b, 0.35);
    for (let gx = 24; gx < w; gx += 32) {
      overlay.lineBetween(gx, 20, gx, h - 14);
    }

    // Top chrome strip
    overlay.fillStyle(0x090b10, 0.94);
    overlay.fillRect(0, 0, w, 18);
    overlay.fillStyle(0x334155, 0.95);
    overlay.fillRect(0, 18, w, 1);

    // Subtle rising embers
    this.add.particles(0, h + 4, TEXTURE_KEYS.PARTICLE_SPARK, {
      x: { min: 12, max: w - 12 },
      speedY: { min: -24, max: -10 },
      speedX: { min: -6, max: 6 },
      lifespan: { min: 2200, max: 3800 },
      scale: { start: 0.75, end: 0 },
      alpha: { start: 0.5, end: 0 },
      frequency: 280,
      tint: [0xf97316, 0xfacc15, 0x38bdf8],
    });
  }

  private createHeader(w: number, cx: number): void {
    createPixelText(this, 10, 5, '1P CHARACTER SELECT', 8, 0x38bdf8);
    createPixelText(this, w - 10, 5, 'ESC: BACK', 8, 0x94a3b8).setOrigin(1, 0);

    // Hazard banner behind SELECT YOUR FIGHTER
    const banner = this.add.graphics();
    banner.fillStyle(0x0b1220, 0.92);
    banner.fillRect(cx - 170, 24, 340, 34);
    banner.lineStyle(1, 0xf59e0b, 0.9);
    banner.strokeRect(cx - 170, 24, 340, 34);

    // Hazard stripe top trim
    banner.fillStyle(0x18181b, 1);
    banner.fillRect(cx - 169, 25, 338, 4);
    for (let sx = cx - 168; sx < cx + 164; sx += 14) {
      banner.fillStyle(0xfacc15, 0.95);
      banner.fillRect(sx, 25, 7, 4);
    }

    createPixelText(this, cx + 2, 44, 'SELECT YOUR FIGHTER', 16, 0x9a3412).setOrigin(
      0.5
    );
    createPixelText(this, cx, 42, 'SELECT YOUR FIGHTER', 16, 0xfacc15).setOrigin(
      0.5
    );
  }

  private createFighterSlots(w: number): void {
    const count = CHARACTERS.length;
    const totalW = count * CARD_W + (count - 1) * CARD_GAP;
    const startX = Math.floor((w - totalW) / 2);

    CHARACTERS.forEach((charCfg, idx) => {
      const cardX = startX + idx * (CARD_W + CARD_GAP);
      const cardY = CARDS_Y;
      const container = this.add.container(cardX, cardY);

      const bg = this.add.graphics();
      bg.fillStyle(charCfg.unlocked ? 0x111827 : 0x0b0f17, 0.96);
      bg.fillRect(0, 0, CARD_W, CARD_H);

      // Header tab inside card
      bg.fillStyle(charCfg.unlocked ? 0x1e293b : 0x131823, 1);
      bg.fillRect(2, 2, CARD_W - 4, 14);

      // Portrait socket
      const sockX = Math.floor((CARD_W - 58) / 2);
      const sockY = 21;
      bg.fillStyle(charCfg.unlocked ? 0x090d16 : 0x070a10, 1);
      bg.fillRect(sockX, sockY, 58, 58);
      bg.lineStyle(1, charCfg.unlocked ? 0x475569 : 0x1e293b, 1);
      bg.strokeRect(sockX, sockY, 58, 58);

      container.add(bg);

      // Slot number label
      const slotLabel = createPixelText(
        this,
        6,
        5,
        `0${idx + 1}`,
        8,
        charCfg.unlocked ? 0x38bdf8 : 0x475569
      );
      container.add(slotLabel);

      if (charCfg.unlocked && charCfg.portraitKey) {
        const p1Badge = createPixelText(this, CARD_W - 6, 5, 'P1', 8, 0xfacc15).setOrigin(
          1,
          0
        );
        container.add(p1Badge);

        const portrait = this.add
          .image(CARD_W / 2, sockY + 29, charCfg.portraitKey)
          .setDisplaySize(52, 52);
        container.add(portrait);
      } else {
        const lockTag = createPixelText(
          this,
          CARD_W - 6,
          5,
          'LOCK',
          8,
          0x475569
        ).setOrigin(1, 0);
        container.add(lockTag);

        // Dark silhouette bust inside the portrait socket
        const sil = this.add.graphics();
        sil.fillStyle(0x111827, 1);
        // Head
        sil.fillRect(CARD_W / 2 - 9, sockY + 10, 18, 17);
        sil.fillRect(CARD_W / 2 - 7, sockY + 8, 14, 3);
        // Neck & broad shoulders
        sil.fillRect(CARD_W / 2 - 5, sockY + 27, 10, 5);
        sil.fillRect(CARD_W / 2 - 20, sockY + 32, 40, 24);
        sil.fillRect(CARD_W / 2 - 16, sockY + 30, 32, 4);
        // Subtle dark rim highlight
        sil.lineStyle(1, 0x1f2937, 0.9);
        sil.strokeRect(CARD_W / 2 - 9, sockY + 10, 18, 17);
        container.add(sil);

        const qShadow = createPixelText(
          this,
          CARD_W / 2 + 1,
          sockY + 31,
          '?',
          24,
          0x090b10
        ).setOrigin(0.5);
        const qMark = createPixelText(
          this,
          CARD_W / 2,
          sockY + 30,
          '?',
          24,
          0x64748b
        ).setOrigin(0.5);
        container.add([qShadow, qMark]);
      }

      // Name plate
      const nameText = createPixelText(
        this,
        CARD_W / 2,
        86,
        charCfg.name,
        8,
        charCfg.unlocked ? 0xf8fafc : 0x64748b
      ).setOrigin(0.5, 0);
      container.add(nameText);

      // Status badge
      const statusText = createPixelText(
        this,
        CARD_W / 2,
        102,
        charCfg.unlocked ? 'UNLOCKED' : 'COMING SOON',
        8,
        charCfg.unlocked ? 0x4ade80 : 0x475569
      ).setOrigin(0.5, 0);
      container.add(statusText);

      // Dynamic focus border
      const borderGfx = this.add.graphics();
      container.add(borderGfx);

      // Interactive tap / click hit zone on each slot
      const hitZone = this.add
        .zone(CARD_W / 2, CARD_H / 2, CARD_W, CARD_H)
        .setInteractive({ useHandCursor: true });
      hitZone.on('pointerdown', () => {
        if (this.isConfirming || touchControls.isPortraitLocked()) return;
        soundManager.unlock();
        if (this.selectedIndex !== idx) {
          this.selectedIndex = idx;
          this.refreshSelectionVisuals();
        }
        if (charCfg.unlocked) {
          this.confirmSelection();
        } else {
          this.triggerLockedFeedback(idx);
        }
      });
      hitZone.on('pointerover', () => {
        if (this.isConfirming || this.selectedIndex === idx) return;
        this.selectedIndex = idx;
        soundManager.playMenuMove();
        this.refreshSelectionVisuals();
      });
      container.add(hitZone);

      this.slots.push({
        index: idx,
        config: charCfg,
        container,
        borderGfx,
        nameText,
        statusText,
        baseX: cardX,
        baseY: cardY,
      });
    });
  }

  private createDetailBar(w: number): void {
    const barX = 17;
    const barY = 196;
    const barW = w - 34;
    const barH = 54;

    const frame = this.add.graphics();
    frame.fillStyle(0x0b111d, 0.94);
    frame.fillRect(barX, barY, barW, barH);
    frame.lineStyle(1, 0x334155, 1);
    frame.strokeRect(barX, barY, barW, barH);

    // Animated sprite preview box on the left
    frame.fillStyle(0x06090f, 1);
    frame.fillRect(barX + 6, barY + 6, 46, 42);
    frame.lineStyle(1, 0x334155, 0.9);
    frame.strokeRect(barX + 6, barY + 6, 46, 42);

    const usesWeaponSheet = isRealAssetLoaded(ASSET_KEYS.NACHO_PISTOL);
    const usesReal =
      usesWeaponSheet || isRealAssetLoaded(ASSET_KEYS.PLAYER_SHEET);
    if (usesReal) {
      const sheetKey = usesWeaponSheet
        ? ASSET_KEYS.NACHO_PISTOL
        : ASSET_KEYS.PLAYER_SHEET;
      this.detailHeroSprite = this.add
        .sprite(barX + 29, barY + 46, sheetKey)
        .setOrigin(0.5, 1)
        .setScale(0.75);
      safePlay(
        this.detailHeroSprite,
        usesWeaponSheet
          ? getPlayerAnimKey(ASSET_KEYS.NACHO_PISTOL, 'idle')
          : ANIM_KEYS.PLAYER_IDLE
      );
    }

    this.detailNameText = createPixelText(
      this,
      barX + 60,
      barY + 8,
      '',
      8,
      0xfacc15
    );
    this.detailSubText = createPixelText(
      this,
      barX + 60,
      barY + 20,
      '',
      8,
      0x94a3b8
    );

    this.detailStatsGfx = this.add.graphics();
    const statNames = ['PWR', 'SPD', 'ARM'];
    statNames.forEach((label, i) => {
      const lbl = createPixelText(
        this,
        barX + 60 + i * 82,
        barY + 35,
        label,
        8,
        0xcbd5e1
      );
      this.detailStatLabels.push(lbl);
    });

    // Dedicated tactile CONFIRM / START button on the right
    const btnW = 108;
    const btnH = 36;
    const btnX = barX + barW - btnW - 8;
    const btnY = barY + 9;

    this.confirmBtnGfx = this.add.graphics();
    this.confirmBtnText = createPixelText(
      this,
      btnX + btnW / 2,
      btnY + btnH / 2,
      'DEPLOY',
      8,
      0x090b10
    ).setOrigin(0.5);

    const btnZone = this.add
      .zone(btnX + btnW / 2, btnY + btnH / 2, btnW, btnH)
      .setInteractive({ useHandCursor: true });
    btnZone.on('pointerdown', () => {
      if (this.isConfirming || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.tryConfirmCurrent();
    });

    // Transient feedback text (e.g. LOCKED! COMING SOON)
    this.feedbackText = createPixelText(
      this,
      w / 2,
      CARDS_Y + CARD_H + 4,
      '',
      8,
      0xf87171
    ).setOrigin(0.5, 0);
  }

  private createFooter(cx: number, h: number): void {
    createPixelText(
      this,
      cx,
      h - 12,
      'A/D OR ARROWS: CHOOSE  |  ENTER/TAP: DEPLOY  |  ESC: TITLE',
      8,
      0x94a3b8
    ).setOrigin(0.5);
  }

  private drawSlotBorder(slot: SlotVisual, selected: boolean): void {
    const g = slot.borderGfx;
    g.clear();

    if (!selected) {
      g.lineStyle(1, slot.config.unlocked ? 0x475569 : 0x1e293b, 0.95);
      g.strokeRect(0, 0, CARD_W, CARD_H);
      return;
    }

    const pulse = 0.72 + 0.28 * Math.sin(this.pulsePhase);
    const borderColor = slot.config.unlocked ? 0xfacc15 : 0xef4444;
    g.lineStyle(2, borderColor, pulse);
    g.strokeRect(0, 0, CARD_W, CARD_H);

    // Corner brackets
    g.fillStyle(borderColor, 1);
    g.fillRect(0, 0, 8, 2);
    g.fillRect(0, 0, 2, 8);
    g.fillRect(CARD_W - 8, 0, 8, 2);
    g.fillRect(CARD_W - 2, 0, 2, 8);
    g.fillRect(0, CARD_H - 2, 8, 2);
    g.fillRect(0, CARD_H - 8, 2, 8);
    g.fillRect(CARD_W - 8, CARD_H - 2, 8, 2);
    g.fillRect(CARD_W - 2, CARD_H - 8, 2, 8);
  }

  private refreshSelectionVisuals(): void {
    const current = CHARACTERS[this.selectedIndex];

    for (const slot of this.slots) {
      const isSelected = slot.index === this.selectedIndex;
      this.drawSlotBorder(slot, isSelected);
      slot.nameText.setTint(
        slot.config.unlocked
          ? isSelected
            ? 0xfacc15
            : 0xf8fafc
          : isSelected
            ? 0xf87171
            : 0x64748b
      );
      slot.statusText.setTint(
        slot.config.unlocked
          ? 0x4ade80
          : isSelected
            ? 0xf59e0b
            : 0x475569
      );
    }

    // Update bottom detail panel
    const barX = 17;
    const barY = 196;
    const barW = GAME_CONFIG.WIDTH - 34;
    const btnW = 108;
    const btnH = 36;
    const btnX = barX + barW - btnW - 8;
    const btnY = barY + 9;

    this.detailStatsGfx.clear();

    if (current.unlocked) {
      this.detailNameText.setText(`${current.name}  //  ${current.codename}`);
      this.detailNameText.setTint(0xfacc15);
      this.detailSubText.setText('READY FOR SUBTERRANEAN DEPLOYMENT');
      this.detailSubText.setTint(0x38bdf8);
      if (this.detailHeroSprite) {
        const previewSheetKey = current.weaponSheets?.pistol ?? ASSET_KEYS.NACHO_PISTOL;
        const hasCharSheet = isRealAssetLoaded(previewSheetKey);
        const sheetKey = hasCharSheet ? previewSheetKey : ASSET_KEYS.PLAYER_SHEET;
        this.detailHeroSprite.setTexture(sheetKey);
        safePlay(
          this.detailHeroSprite,
          hasCharSheet
            ? getPlayerAnimKey(previewSheetKey, 'idle')
            : ANIM_KEYS.PLAYER_IDLE
        );
        this.detailHeroSprite.setVisible(true);
      }

      const vals = [
        current.stats?.firepower ?? 3,
        current.stats?.speed ?? 3,
        current.stats?.armor ?? 3,
      ];
      vals.forEach((val, i) => {
        this.detailStatLabels[i]?.setVisible(true);
        const startX = barX + 60 + i * 82 + 26;
        const sy = barY + 36;
        for (let seg = 0; seg < 5; seg++) {
          this.detailStatsGfx.fillStyle(seg < val ? 0x4ade80 : 0x1e293b, 1);
          this.detailStatsGfx.fillRect(startX + seg * 9, sy, 7, 6);
        }
      });

      this.confirmBtnGfx.clear();
      this.confirmBtnGfx.fillStyle(0xf59e0b, 1);
      this.confirmBtnGfx.fillRect(btnX, btnY, btnW, btnH);
      this.confirmBtnGfx.lineStyle(2, 0xfef08a, 1);
      this.confirmBtnGfx.strokeRect(btnX, btnY, btnW, btnH);
      this.confirmBtnText.setText('DEPLOY');
      this.confirmBtnText.setTint(0x090b10);
    } else {
      this.detailNameText.setText('LOCKED OPERATIVE  //  SOON');
      this.detailNameText.setTint(0xf87171);
      this.detailSubText.setText('COMING IN A FUTURE UPDATE');
      this.detailSubText.setTint(0x94a3b8);
      this.detailHeroSprite?.setVisible(false);
      this.detailStatLabels.forEach((l) => l.setVisible(false));

      this.confirmBtnGfx.clear();
      this.confirmBtnGfx.fillStyle(0x1f2937, 1);
      this.confirmBtnGfx.fillRect(btnX, btnY, btnW, btnH);
      this.confirmBtnGfx.lineStyle(1, 0xef4444, 0.85);
      this.confirmBtnGfx.strokeRect(btnX, btnY, btnW, btnH);
      this.confirmBtnText.setText('LOCKED');
      this.confirmBtnText.setTint(0xf87171);
    }
  }

  private moveSelection(delta: number): void {
    if (this.isConfirming) return;
    soundManager.unlock();
    const n = CHARACTERS.length;
    this.selectedIndex = (this.selectedIndex + delta + n) % n;
    soundManager.playMenuMove();
    this.refreshSelectionVisuals();
  }

  private tryConfirmCurrent(): void {
    const chosen = CHARACTERS[this.selectedIndex];
    if (!chosen.unlocked) {
      this.triggerLockedFeedback(this.selectedIndex);
      return;
    }
    this.confirmSelection();
  }

  private triggerLockedFeedback(slotIndex: number): void {
    soundManager.playLockedError();
    const slot = this.slots[slotIndex];
    if (slot) {
      this.tweens.killTweensOf(slot.container);
      slot.container.setPosition(slot.baseX, slot.baseY);
      this.tweens.add({
        targets: slot.container,
        x: slot.baseX + 4,
        duration: 40,
        yoyo: true,
        repeat: 3,
        onComplete: () => {
          slot.container.setPosition(slot.baseX, slot.baseY);
        },
      });
    }

    this.feedbackText.setText('LOCKED! COMING SOON');
    this.feedbackText.setAlpha(1);
    this.feedbackTimer?.remove(false);
    this.feedbackTimer = this.time.delayedCall(900, () => {
      if (this.feedbackText.active) {
        this.feedbackText.setText('');
      }
    });
  }

  private confirmSelection(): void {
    if (this.isConfirming) return;
    const chosen = CHARACTERS[this.selectedIndex];
    if (!chosen.unlocked) return;

    this.isConfirming = true;
    soundManager.stopMusic();
    soundManager.playMenuConfirm();

    const slot = this.slots[this.selectedIndex];
    if (slot) {
      slot.statusText.setText('READY!');
      slot.statusText.setTint(0xfacc15);
      this.tweens.add({
        targets: slot.container,
        alpha: 0.45,
        duration: 60,
        yoyo: true,
        repeat: 3,
      });
    }

    this.cameras.main.fadeOut(380, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(SCENE_KEYS.GAME, {
          stageId: 1,
          characterId: chosen.id,
        });
      }
    );
  }

  private returnToTitle(): void {
    if (this.isConfirming) return;
    this.isConfirming = true;
    soundManager.playMenuMove();
    this.cameras.main.fadeOut(280, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(SCENE_KEYS.TITLE);
      }
    );
  }

  private bindInputs(): void {
    const kb = this.input.keyboard!;

    const onLeft = (e: KeyboardEvent): void => {
      if (e.repeat || touchControls.isPortraitLocked()) return;
      this.moveSelection(-1);
    };
    const onRight = (e: KeyboardEvent): void => {
      if (e.repeat || touchControls.isPortraitLocked()) return;
      this.moveSelection(1);
    };
    const onConfirm = (e: KeyboardEvent): void => {
      if (e.repeat || touchControls.isPortraitLocked()) return;
      soundManager.unlock();
      this.tryConfirmCurrent();
    };
    const onBack = (e: KeyboardEvent): void => {
      if (e.repeat || touchControls.isPortraitLocked()) return;
      this.returnToTitle();
    };

    kb.on('keydown-LEFT', onLeft);
    kb.on('keydown-A', onLeft);
    kb.on('keydown-RIGHT', onRight);
    kb.on('keydown-D', onRight);
    kb.on('keydown-ENTER', onConfirm);
    kb.on('keydown-SPACE', onConfirm);
    kb.on('keydown-ESC', onBack);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.feedbackTimer?.remove(false);
      this.feedbackTimer = null;
      kb.off('keydown-LEFT', onLeft);
      kb.off('keydown-A', onLeft);
      kb.off('keydown-RIGHT', onRight);
      kb.off('keydown-D', onRight);
      kb.off('keydown-ENTER', onConfirm);
      kb.off('keydown-SPACE', onConfirm);
      kb.off('keydown-ESC', onBack);
    });
  }
}
