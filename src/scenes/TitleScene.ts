import Phaser from 'phaser';
import {
  ANIM_KEYS,
  ASSET_KEYS,
  getPlayerAnimKey,
  isRealAssetLoaded,
} from '../config/assets';
import {
  GAME_CONFIG,
  HUD_EVENTS,
  SCENE_KEYS,
  TEXTURE_KEYS,
} from '../config/constants';
import { pwaInstallManager } from '../pwa/installManager';
import {
  getInstallGuide,
  shouldAutoPromptInstall,
  type PwaInstallStatus,
} from '../pwa/installState';
import {
  getUpdateBannerMessage,
  pwaUpdateManager,
  type PwaUpdateStatus,
} from '../pwa/updateState';
import { controlScheme } from '../systems/ControlScheme';
import {
  checkDesktopUpdate,
  getDesktopVersion,
  isDesktopApp,
  openDesktopUpdate,
  quitDesktopApp,
  type DesktopUpdateInfo,
} from '../systems/desktopBridge';
import { gamepadManager } from '../systems/gamepad';
import { highScoreManager } from '../systems/HighScoreManager';
import { createPixelText } from '../systems/PixelFont';
import { rankingManager } from '../systems/RankingManager';
import { soundManager } from '../systems/SoundManager';
import { touchControls } from '../ui/TouchControls';
import { safePlay } from '../utils/spriteHelpers';

type MenuItemId = 'new-game' | 'settings' | 'ranking' | 'install' | 'quit';

interface MenuItemVisual {
  readonly id: MenuItemId;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly gfx: Phaser.GameObjects.Graphics;
  readonly labelText: Phaser.GameObjects.BitmapText;
  readonly badgeText: Phaser.GameObjects.BitmapText | null;
}

const MENU_W = 300;
const MENU_H = 29;
const MENU_GAP = 6;
const MENU_START_Y = 110;
const IOS_PROMPT_SESSION_KEY = 'the_underground_ios_install_prompted';
let iosPromptShownInMemory = false;

function hasShownIosAutoPrompt(): boolean {
  if (iosPromptShownInMemory) return true;
  try {
    return window.sessionStorage?.getItem(IOS_PROMPT_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markIosAutoPromptShown(): void {
  iosPromptShownInMemory = true;
  try {
    window.sessionStorage?.setItem(IOS_PROMPT_SESSION_KEY, '1');
  } catch {}
}

export class TitleScene extends Phaser.Scene {
  private bgFar: Phaser.GameObjects.TileSprite | null = null;
  private bgMid: Phaser.GameObjects.TileSprite | null = null;
  private muteText!: Phaser.GameObjects.BitmapText;
  private footerText!: Phaser.GameObjects.BitmapText;
  private footerGfx!: Phaser.GameObjects.Graphics;
  private footerToastTimer: Phaser.Time.TimerEvent | null = null;
  private desktopVersion: string | null = null;
  private desktopUpdateInfo: DesktopUpdateInfo | null = null;
  private desktopUpdateChecking = false;

  private menuItems: MenuItemVisual[] = [];
  private focusIndex = 0;
  private isTransitioning = false;
  private pwaStatus: PwaInstallStatus = 'desktop-manual';
  private installModal: Phaser.GameObjects.Container | null = null;
  private startFlashTween: Phaser.Tweens.Tween | null = null;

  constructor() {
    super(SCENE_KEYS.TITLE);
  }

  public create(): void {
    this.isTransitioning = false;
    this.focusIndex = 0;
    this.menuItems = [];
    this.installModal = null;
    this.startFlashTween = null;
    this.footerToastTimer = null;
    this.pwaStatus = pwaInstallManager.getStatus();

    touchControls.setGameplayVisible(false);
    soundManager.bindAutoUnlock();
    soundManager.playMusic('title');

    this.cameras.main.fadeIn(360, 0, 0, 0);

    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;
    const cx = w / 2;

    const hasRealTitleBg = isRealAssetLoaded(ASSET_KEYS.BG_TITLE);
    if (hasRealTitleBg) {
      this.bgFar = null;
      this.bgMid = null;
      this.add
        .image(0, 0, ASSET_KEYS.BG_TITLE)
        .setOrigin(0, 0)
        .setDisplaySize(w, h);
    } else {
      this.bgFar = this.add
        .tileSprite(0, 0, w, h, ASSET_KEYS.S1_BG_FAR)
        .setOrigin(0, 0)
        .setScrollFactor(0);

      this.bgMid = this.add
        .tileSprite(0, 0, w, h, ASSET_KEYS.S1_BG_MID)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setAlpha(0.82);
    }

    // Dark cinematic vignette + top arcade HUD bar
    const overlay = this.add.graphics();
    overlay.fillStyle(0x090b10, hasRealTitleBg ? 0.42 : 0.64);
    overlay.fillRect(0, 0, w, h);

    overlay.fillStyle(0x090b10, 0.92);
    overlay.fillRect(0, 0, w, 22);
    overlay.fillStyle(0x334155, 0.95);
    overlay.fillRect(0, 22, w, 1);

    // Subtle rising embers
    this.add.particles(0, h + 6, TEXTURE_KEYS.PARTICLE_SPARK, {
      x: { min: 16, max: w - 16 },
      speedY: { min: -28, max: -12 },
      speedX: { min: -8, max: 8 },
      lifespan: { min: 2600, max: 4400 },
      scale: { start: 0.9, end: 0 },
      alpha: { start: 0.65, end: 0 },
      frequency: 220,
      tint: [0xf97316, 0xfacc15, 0xef4444],
    });

    // Top status bar: CREDIT | HIGH SCORE | MUTE
    const creditLabel = `CREDIT ${String(GAME_CONFIG.INITIAL_CREDITS).padStart(2, '0')}`;
    createPixelText(this, 10, 7, creditLabel, 8, 0x38bdf8);

    const highScoreStr = String(highScoreManager.getHighScore()).padStart(6, '0');
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.scene = SCENE_KEYS.TITLE;
      document.documentElement.dataset.highScore = highScoreStr;
      document.documentElement.dataset.controlScheme = controlScheme.get();
      document.documentElement.dataset.pwaState = this.pwaStatus;
      delete document.documentElement.dataset.installModal;
      delete document.documentElement.dataset.stage;
      delete document.documentElement.dataset.bossArena;
      delete document.documentElement.dataset.practice;
      delete document.documentElement.dataset.rankingMode;
      delete document.documentElement.dataset.rankingScope;
      delete document.documentElement.dataset.rankingStatus;
      delete document.documentElement.dataset.rankingTag;
      delete document.documentElement.dataset.rankingCount;
    }
    createPixelText(this, cx, 7, `HIGH SCORE ${highScoreStr}`, 8, 0xfbbf24).setOrigin(
      0.5,
      0
    );

    this.muteText = createPixelText(this, w - 10, 7, '', 8, 0x94a3b8).setOrigin(
      1,
      0
    );
    this.updateMuteLabel();

    const muteZone = this.add
      .zone(w - 58, 11, 116, 22)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    muteZone.on('pointerdown', () => {
      if (touchControls.isPortraitLocked()) return;
      this.toggleMuteFromTitle();
    });

    // Industrial hazard framing plate behind title
    const banner = this.add.graphics();
    banner.fillStyle(0x0b1220, 0.9);
    banner.fillRect(cx - 190, 28, 380, 72);
    banner.lineStyle(2, 0xf97316, 0.95);
    banner.strokeRect(cx - 190, 28, 380, 72);

    banner.fillStyle(0x18181b, 1);
    banner.fillRect(cx - 188, 30, 376, 4);
    banner.fillRect(cx - 188, 94, 376, 4);
    for (let sx = cx - 186; sx < cx + 182; sx += 14) {
      banner.fillStyle(0xfacc15, 0.95);
      banner.fillRect(sx, 30, 7, 4);
      banner.fillRect(sx, 94, 7, 4);
    }

    createPixelText(
      this,
      cx,
      43,
      'OPERATION: DEEP STRIKE // 199X ARCADE',
      8,
      0x38bdf8
    ).setOrigin(0.5);

    createPixelText(this, cx + 2, 68, 'THE UNDERGROUND', 24, 0x9a3412).setOrigin(
      0.5
    );
    createPixelText(this, cx, 66, 'THE UNDERGROUND', 24, 0xfacc15).setOrigin(0.5);

    createPixelText(
      this,
      cx,
      86,
      'SUBTERRANEAN RUN & GUN ACTION',
      8,
      0xfb923c
    ).setOrigin(0.5);

    // Hero sprite flanking the menu when using procedural parallax backdrop
    if (!hasRealTitleBg) {
      if (isRealAssetLoaded(ASSET_KEYS.NACHO_PISTOL)) {
        const heroSprite = this.add
          .sprite(44, 212, ASSET_KEYS.NACHO_PISTOL)
          .setOrigin(0.5, 1)
          .setScale(0.75);
        safePlay(heroSprite, getPlayerAnimKey(ASSET_KEYS.NACHO_PISTOL, 'idle'));
      } else if (isRealAssetLoaded(ASSET_KEYS.PLAYER_SHEET)) {
        const heroSprite = this.add
          .sprite(44, 212, ASSET_KEYS.PLAYER_SHEET)
          .setOrigin(0.5, 1)
          .setScale(0.75);
        safePlay(heroSprite, ANIM_KEYS.PLAYER_IDLE);
      } else {
        this.add
          .image(44, 212, TEXTURE_KEYS.PLAYER_STAND)
          .setOrigin(0.5, 1)
          .setScale(1.25);
      }
    }

    // 4-item Arcade Main Menu
    this.createMainMenu(cx);

    // Footer hint / transient status banner
    this.footerGfx = this.add.graphics();
    this.footerText = createPixelText(
      this,
      cx,
      257,
      this.getDefaultFooterHint(),
      8,
      0x94a3b8
    ).setOrigin(0.5);

    this.desktopVersion = null;
    this.desktopUpdateInfo = null;
    this.desktopUpdateChecking = false;

    if (isDesktopApp()) {
      const footerZone = this.add
        .zone(cx, 257, 420, 20)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      footerZone.on('pointerdown', () => {
        if (this.isTransitioning || this.installModal || touchControls.isPortraitLocked()) {
          return;
        }
        soundManager.unlock();
        this.handleDesktopUpdateAction();
      });

      void getDesktopVersion().then((ver) => {
        if (!this.scene.isActive(SCENE_KEYS.TITLE) || !ver) return;
        this.desktopVersion = ver;
        this.syncUpdateBanner(pwaUpdateManager.getStatus());
      });
      void this.runDesktopUpdateCheck(false);
    }

    this.refreshMenuVisuals();
    this.syncUpdateBanner(pwaUpdateManager.getStatus());
    this.bindInputs();
    gamepadManager.syncMenuEdges();

    if (
      !isDesktopApp() &&
      shouldAutoPromptInstall(this.pwaStatus) &&
      !hasShownIosAutoPrompt()
    ) {
      markIosAutoPromptShown();
      this.openInstallModal();
    }
  }

  public override update(time: number, delta: number): void {
    const dt = delta / 1000;
    if (this.bgFar) {
      this.bgFar.tilePositionX += dt * 12;
    }
    if (this.bgMid) {
      this.bgMid.tilePositionX += dt * 28;
    }

    this.pollGamepadMenu(time);
  }

  private pollGamepadMenu(time: number): void {
    const pad = gamepadManager.pollMenu(time);
    if (!pad.connected) return;
    if (pad.anyPressed) {
      soundManager.unlock();
    }
    if (this.isTransitioning || touchControls.isPortraitLocked()) return;

    if (this.installModal) {
      if (pad.confirm || pad.back || pad.pause) {
        soundManager.playMenuConfirm();
        this.closeInstallModal();
      }
      return;
    }

    if (pad.up) {
      this.focusIndex =
        (this.focusIndex - 1 + this.menuItems.length) % this.menuItems.length;
      soundManager.playMenuMove();
      this.refreshMenuVisuals();
      return;
    }

    if (pad.down) {
      this.focusIndex = (this.focusIndex + 1) % this.menuItems.length;
      soundManager.playMenuMove();
      this.refreshMenuVisuals();
      return;
    }

    if (pad.mute) {
      this.toggleMuteFromTitle();
      return;
    }

    if (pad.confirm || pad.pause) {
      const item = this.menuItems[this.focusIndex];
      if (item) {
        this.activateMenuItem(item.id);
      }
    }
  }

  private getDefaultFooterHint(): string {
    if (touchControls.isTouchEnabled()) {
      return 'TOCA UNA OPCION PARA CONTINUAR';
    }
    if (isDesktopApp()) {
      const verPrefix = this.desktopVersion
        ? `V${this.desktopVersion.toUpperCase()}  |  `
        : '';
      return `${verPrefix}[U] ACTUALIZAR  |  F11: FULLSCREEN  |  M: MUTE`;
    }
    return 'FLECHAS/WASD O JOYSTICK + ENTER  |  M: MUTE';
  }

  private createMainMenu(cx: number): void {
    const x = cx - MENU_W / 2;
    const desktopMode = isDesktopApp();
    const defs: ReadonlyArray<{
      id: MenuItemId;
      label: string;
      badge: string | null;
    }> = [
      { id: 'new-game', label: 'NEW GAME', badge: null },
      { id: 'settings', label: 'CONFIGURACION', badge: null },
      {
        id: 'ranking',
        label: 'RANKING',
        badge: rankingManager.hasRemoteProvider() ? 'GLOBAL' : 'TOP 10',
      },
      desktopMode
        ? {
            id: 'quit',
            label: 'SALIR DEL JUEGO',
            badge: null,
          }
        : {
            id: 'install',
            label: this.pwaStatus === 'installed' ? 'APP INSTALADA' : 'DESCARGAR AL CEL',
            badge: this.pwaStatus === 'installed' ? 'OK' : 'PWA',
          },
    ];

    this.menuItems = defs.map((def, idx) => {
      const y = MENU_START_Y + idx * (MENU_H + MENU_GAP);
      const gfx = this.add.graphics();
      const labelText = createPixelText(
        this,
        x + 24,
        y + MENU_H / 2,
        def.label,
        16,
        0xf8fafc
      ).setOrigin(0, 0.5);

      const badgeText = def.badge
        ? createPixelText(
            this,
            x + MENU_W - 12,
            y + MENU_H / 2,
            def.badge,
            8,
            0x94a3b8
          ).setOrigin(1, 0.5)
        : null;

      const hitZone = this.add
        .zone(x + MENU_W / 2, y + MENU_H / 2, MENU_W, MENU_H)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      hitZone.on('pointerover', () => {
        if (this.isTransitioning || this.installModal || touchControls.isPortraitLocked()) {
          return;
        }
        if (this.focusIndex !== idx) {
          this.focusIndex = idx;
          soundManager.playMenuMove();
          this.refreshMenuVisuals();
        }
      });

      hitZone.on('pointerdown', () => {
        if (this.isTransitioning || this.installModal || touchControls.isPortraitLocked()) {
          return;
        }
        soundManager.unlock();
        this.focusIndex = idx;
        this.refreshMenuVisuals();
        if (def.id !== 'install') {
          this.activateMenuItem(def.id);
        }
      });

      if (def.id === 'install') {
        // Trigger PWA install prompt on pointerup/touchend so Android Chrome preserves user activation
        hitZone.on('pointerup', () => {
          if (this.isTransitioning || this.installModal || touchControls.isPortraitLocked()) {
            return;
          }
          soundManager.unlock();
          this.focusIndex = idx;
          this.refreshMenuVisuals();
          this.activateMenuItem(def.id);
        });
      }

      return {
        id: def.id,
        x,
        y,
        w: MENU_W,
        h: MENU_H,
        gfx,
        labelText,
        badgeText,
      };
    });
  }

  private refreshMenuVisuals(): void {
    const installed = this.pwaStatus === 'installed';
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.menuFocus =
        this.menuItems[this.focusIndex]?.id ?? '';
    }

    this.menuItems.forEach((item, idx) => {
      const focused = idx === this.focusIndex;
      const isComingSoon = false;
      const isInstalledItem = item.id === 'install' && installed;
      const isPrimary = item.id === 'new-game';

      if (item.id === 'install') {
        item.labelText.setText(installed ? 'APP INSTALADA' : 'DESCARGAR AL CEL');
        item.badgeText?.setText(installed ? 'OK' : 'PWA');
      }

      const g = item.gfx;
      g.clear();

      if (isPrimary && focused) {
        g.fillStyle(0xb45309, 0.96);
        g.fillRect(item.x, item.y, item.w, item.h);
        g.fillStyle(0xf59e0b, 0.28);
        g.fillRect(item.x + 2, item.y + 2, item.w - 4, 8);
      } else if (isInstalledItem) {
        g.fillStyle(focused ? 0x0f2922 : 0x0a1c19, 0.92);
        g.fillRect(item.x, item.y, item.w, item.h);
      } else if (isComingSoon) {
        g.fillStyle(focused ? 0x1a2232 : 0x0d1320, 0.88);
        g.fillRect(item.x, item.y, item.w, item.h);
      } else {
        g.fillStyle(focused ? 0x1e293b : 0x0f172a, focused ? 0.96 : 0.9);
        g.fillRect(item.x, item.y, item.w, item.h);
      }

      if (focused) {
        const accent = isInstalledItem
          ? 0x4ade80
          : isComingSoon
            ? 0x94a3b8
            : isPrimary
              ? 0xfef08a
              : 0xf97316;
        g.fillStyle(accent, 1);
        g.fillRect(item.x, item.y, 4, item.h);

        // Crisp pixel selector triangle
        const tx = item.x + 11;
        const ty = item.y + Math.floor(item.h / 2);
        g.fillStyle(accent, 1);
        g.fillRect(tx, ty - 4, 2, 9);
        g.fillRect(tx + 2, ty - 3, 2, 7);
        g.fillRect(tx + 4, ty - 1, 2, 3);
      }

      const borderColor = focused
        ? isInstalledItem
          ? 0x4ade80
          : isComingSoon
            ? 0x94a3b8
            : 0xfacc15
        : isInstalledItem
          ? 0x166534
          : isPrimary
            ? 0xf97316
            : 0x334155;
      g.lineStyle(focused ? 2 : 1, borderColor, 1);
      g.strokeRect(item.x, item.y, item.w, item.h);

      // Text & badge tinting
      if (isInstalledItem) {
        item.labelText.setTint(focused ? 0x86efac : 0x4ade80);
      } else if (isComingSoon) {
        item.labelText.setTint(focused ? 0xcbd5e1 : 0x64748b);
      } else if (focused) {
        item.labelText.setTint(isPrimary ? 0xfefce8 : 0xfacc15);
      } else {
        item.labelText.setTint(isPrimary ? 0xfef08a : 0xe2e8f0);
      }

      if (item.badgeText) {
        const badgeText = item.badgeText.text;
        const badgeW = badgeText.length * 7 + 10;
        const badgeH = 14;
        const bx = item.x + item.w - badgeW - 8;
        const by = item.y + Math.floor((item.h - badgeH) / 2);

        const bgCol = isInstalledItem
          ? 0x052e16
          : isComingSoon
            ? 0x1e293b
            : 0x0c4a6e;
        const lineCol = isInstalledItem
          ? 0x4ade80
          : isComingSoon
            ? 0x64748b
            : 0x38bdf8;
        const txtCol = isInstalledItem
          ? 0x86efac
          : isComingSoon
            ? 0xfbbf24
            : 0x7dd3fc;

        g.fillStyle(bgCol, 0.95);
        g.fillRect(bx, by, badgeW, badgeH);
        g.lineStyle(1, lineCol, 1);
        g.strokeRect(bx, by, badgeW, badgeH);

        item.badgeText.setPosition(bx + badgeW / 2, by + badgeH / 2);
        item.badgeText.setOrigin(0.5);
        item.badgeText.setTint(txtCol);
      }
    });
  }

  private showFooterToast(message: string, tint = 0xfacc15): void {
    this.footerToastTimer?.remove(false);
    this.footerToastTimer = null;

    const cx = GAME_CONFIG.WIDTH / 2;
    this.footerGfx.clear();
    this.footerGfx.fillStyle(0x101722, 0.95);
    this.footerGfx.fillRect(cx - 170, 249, 340, 16);
    this.footerGfx.lineStyle(1, tint, 0.95);
    this.footerGfx.strokeRect(cx - 170, 249, 340, 16);

    this.footerText.setText(message);
    this.footerText.setTint(tint);

    this.footerToastTimer = this.time.delayedCall(2400, () => {
      this.footerToastTimer = null;
      this.syncUpdateBanner(pwaUpdateManager.getStatus());
    });
  }

  private syncUpdateBanner(status: PwaUpdateStatus): void {
    if (isDesktopApp() && this.desktopUpdateInfo?.status === 'available') {
      if (this.footerToastTimer) return;
      const latest = this.desktopUpdateInfo.latestVersion ?? 'NUEVA';
      const cx = GAME_CONFIG.WIDTH / 2;
      this.footerGfx.clear();
      this.footerGfx.fillStyle(0x052e16, 0.96);
      this.footerGfx.fillRect(cx - 204, 248, 408, 18);
      this.footerGfx.lineStyle(1, 0x4ade80, 1);
      this.footerGfx.strokeRect(cx - 204, 248, 408, 18);
      this.footerText.setText(
        `NUEVA VERSION V${latest.toUpperCase()}  -  CLICK O [U] PARA ACTUALIZAR`
      );
      this.footerText.setTint(0x86efac);
      return;
    }

    const msg = getUpdateBannerMessage(status);
    if (!msg) {
      if (!this.footerToastTimer) {
        this.footerGfx.clear();
        this.footerText.setText(this.getDefaultFooterHint());
        this.footerText.setTint(0x94a3b8);
      }
      return;
    }

    this.footerToastTimer?.remove(false);
    this.footerToastTimer = null;

    const tint = status === 'updating' ? 0xfacc15 : 0x38bdf8;
    const cx = GAME_CONFIG.WIDTH / 2;
    this.footerGfx.clear();
    this.footerGfx.fillStyle(0x101722, 0.96);
    this.footerGfx.fillRect(cx - 170, 249, 340, 16);
    this.footerGfx.lineStyle(1, tint, 1);
    this.footerGfx.strokeRect(cx - 170, 249, 340, 16);

    this.footerText.setText(msg);
    this.footerText.setTint(tint);
  }

  private async runDesktopUpdateCheck(userInitiated: boolean): Promise<void> {
    if (!isDesktopApp() || this.desktopUpdateChecking) return;
    this.desktopUpdateChecking = true;
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.desktopUpdate = 'checking';
    }
    if (userInitiated) {
      this.showFooterToast('BUSCANDO ACTUALIZACIONES...', 0x38bdf8);
    }

    const info = await checkDesktopUpdate();
    this.desktopUpdateChecking = false;
    if (!this.scene.isActive(SCENE_KEYS.TITLE)) return;

    if (!info) {
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.desktopUpdate = 'error';
      }
      if (userInitiated) {
        this.showFooterToast('NO SE PUDO CONSULTAR ACTUALIZACIONES', 0xf87171);
      }
      return;
    }

    this.desktopUpdateInfo = info;
    if (info.currentVersion) {
      this.desktopVersion = info.currentVersion;
    }
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.desktopUpdate = info.status;
      if (info.latestVersion) {
        document.documentElement.dataset.desktopLatestVersion = info.latestVersion;
      } else {
        delete document.documentElement.dataset.desktopLatestVersion;
      }
    }

    if (info.status === 'available') {
      this.footerToastTimer?.remove(false);
      this.footerToastTimer = null;
      this.syncUpdateBanner(pwaUpdateManager.getStatus());
    } else if (userInitiated) {
      if (info.status === 'up-to-date') {
        this.showFooterToast(
          `YA TENES LA ULTIMA VERSION (V${info.currentVersion.toUpperCase()})`,
          0x4ade80
        );
      } else {
        this.showFooterToast('SIN CONEXION PARA BUSCAR ACTUALIZACIONES', 0xf87171);
      }
    } else {
      this.syncUpdateBanner(pwaUpdateManager.getStatus());
    }
  }

  private handleDesktopUpdateAction(): void {
    if (!isDesktopApp()) return;
    if (this.desktopUpdateInfo?.status === 'available') {
      soundManager.playMenuConfirm();
      const targetUrl =
        this.desktopUpdateInfo.downloadUrl ?? this.desktopUpdateInfo.releaseUrl;
      const latest = this.desktopUpdateInfo.latestVersion ?? '';
      void openDesktopUpdate(targetUrl);
      this.showFooterToast(
        latest
          ? `ABRIENDO DESCARGA V${latest.toUpperCase()}...`
          : 'ABRIENDO DESCARGA EN NAVEGADOR...',
        0x4ade80
      );
      return;
    }

    soundManager.playMenuMove();
    void this.runDesktopUpdateCheck(true);
  }

  private activateMenuItem(id: MenuItemId): void {
    switch (id) {
      case 'new-game':
        this.triggerStart();
        break;
      case 'settings':
        this.openSettings();
        break;
      case 'ranking':
        this.openRanking();
        break;
      case 'install':
        this.handleInstallAction();
        break;
      case 'quit':
        soundManager.playMenuConfirm();
        quitDesktopApp();
        break;
    }
  }

  private handleInstallAction(): void {
    const status = pwaInstallManager.getStatus();
    this.pwaStatus = status;

    if (status === 'installed') {
      soundManager.playMenuBlocked();
      this.showFooterToast('APP YA INSTALADA EN ESTE DISPOSITIVO', 0x4ade80);
      this.refreshMenuVisuals();
      return;
    }

    if (status === 'prompt-ready') {
      soundManager.playMenuConfirm();
      void pwaInstallManager.promptInstall().then((outcome) => {
        if (!this.scene.isActive(SCENE_KEYS.TITLE)) return;
        this.pwaStatus = pwaInstallManager.getStatus();
        this.refreshMenuVisuals();
        if (outcome === 'accepted') {
          this.showFooterToast('APP INSTALADA CON EXITO!', 0x4ade80);
        } else if (outcome === 'unavailable') {
          this.openInstallModal();
        } else {
          this.showFooterToast('INSTALACION CANCELADA', 0x94a3b8);
        }
      });
      return;
    }

    soundManager.playMenuConfirm();
    this.openInstallModal();
  }

  private openInstallModal(): void {
    if (this.installModal) return;

    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;
    const cx = w / 2;
    const guide = getInstallGuide(this.pwaStatus);

    const container = this.add.container(0, 0).setDepth(100);

    // Full-screen dimmer & click blocker
    const dim = this.add.graphics();
    dim.fillStyle(0x090b10, 0.86);
    dim.fillRect(0, 0, w, h);
    container.add(dim);

    const blocker = this.add
      .zone(cx, h / 2, w, h)
      .setOrigin(0.5)
      .setInteractive();
    container.add(blocker);

    // Centered Neo Geo modal plate
    const mx = 24;
    const my = guide.warning ? 28 : 40;
    const mw = 432;
    const mh = guide.warning ? 214 : 188;

    const plate = this.add.graphics();
    plate.fillStyle(0x0f172a, 0.98);
    plate.fillRect(mx, my, mw, mh);
    plate.fillStyle(0x1e293b, 0.98);
    plate.fillRect(mx + 2, my + 2, mw - 4, 24);
    plate.lineStyle(2, guide.warning ? 0xf97316 : 0xfacc15, 1);
    plate.strokeRect(mx, my, mw, mh);
    plate.lineStyle(1, 0x38bdf8, 0.8);
    plate.lineBetween(mx + 2, my + 26, mx + mw - 2, my + 26);

    if (guide.warning) {
      plate.fillStyle(0x451a03, 0.96);
      plate.fillRect(mx + 10, my + 32, mw - 20, 18);
      plate.lineStyle(1, 0xf97316, 1);
      plate.strokeRect(mx + 10, my + 32, mw - 20, 18);
    }

    // Emblem pedestal on left
    const contentTop = guide.warning ? my + 60 : my + 44;
    const frameX = mx + 14;
    const frameY = contentTop;
    const frameS = 64;
    plate.fillStyle(0x090b10, 1);
    plate.fillRect(frameX, frameY, frameS, frameS);
    plate.lineStyle(2, 0xf97316, 0.95);
    plate.strokeRect(frameX, frameY, frameS, frameS);
    container.add(plate);

    // Header title
    container.add(
      createPixelText(this, cx, my + 14, guide.title, 8, 0xfacc15).setOrigin(0.5)
    );

    if (guide.warning) {
      container.add(
        createPixelText(this, cx, my + 41, guide.warning, 8, 0xfef08a).setOrigin(
          0.5
        )
      );
    }

    // 16-bit PWA emblem preview
    if (this.textures.exists(ASSET_KEYS.UI_APP_EMBLEM)) {
      const emblem = this.add
        .image(frameX + frameS / 2, frameY + frameS / 2, ASSET_KEYS.UI_APP_EMBLEM)
        .setDisplaySize(48, 48);
      container.add(emblem);
    }
    container.add(
      createPixelText(
        this,
        frameX + frameS / 2,
        frameY + frameS + 10,
        'UNDERGROUND',
        8,
        0x38bdf8
      ).setOrigin(0.5)
    );
    container.add(
      createPixelText(
        this,
        frameX + frameS / 2,
        frameY + frameS + 22,
        'PWA OFFLINE',
        8,
        0x94a3b8
      ).setOrigin(0.5)
    );

    // 3 numbered installation steps
    const stepX = frameX + frameS + 16;
    guide.steps.forEach((step, idx) => {
      const sy = contentTop + 8 + idx * 26;
      const stepGfx = this.add.graphics();
      stepGfx.fillStyle(0x162032, 0.95);
      stepGfx.fillRect(stepX - 6, sy - 8, 324, 20);
      stepGfx.lineStyle(1, 0x334155, 0.9);
      stepGfx.strokeRect(stepX - 6, sy - 8, 324, 20);
      container.add(stepGfx);
      container.add(
        createPixelText(this, stepX, sy + 2, step, 8, 0xf1f5f9).setOrigin(0, 0.5)
      );
    });

    // Dismiss button (de-emphasized on iPhone so installing clearly reads as recommended)
    const isSecondaryDismiss = Boolean(guide.warning);
    const btnW = isSecondaryDismiss ? 228 : 160;
    const btnH = isSecondaryDismiss ? 26 : 30;
    const btnX = cx - btnW / 2;
    const btnY = my + mh - btnH - 10;
    const btnGfx = this.add.graphics();
    if (isSecondaryDismiss) {
      btnGfx.fillStyle(0x1e293b, 0.96);
      btnGfx.fillRect(btnX, btnY, btnW, btnH);
      btnGfx.lineStyle(1, 0x64748b, 1);
      btnGfx.strokeRect(btnX, btnY, btnW, btnH);
    } else {
      btnGfx.fillStyle(0xb45309, 1);
      btnGfx.fillRect(btnX, btnY, btnW, btnH);
      btnGfx.fillStyle(0xf59e0b, 0.25);
      btnGfx.fillRect(btnX + 2, btnY + 2, btnW - 4, 8);
      btnGfx.lineStyle(2, 0xfef08a, 1);
      btnGfx.strokeRect(btnX, btnY, btnW, btnH);
    }
    container.add(btnGfx);

    container.add(
      createPixelText(
        this,
        cx,
        btnY + btnH / 2,
        guide.dismissLabel,
        isSecondaryDismiss ? 8 : 16,
        isSecondaryDismiss ? 0xcbd5e1 : 0xfefce8
      ).setOrigin(0.5)
    );

    const dismissZone = this.add
      .zone(cx, btnY + btnH / 2, btnW, btnH)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    dismissZone.on('pointerdown', () => {
      if (touchControls.isPortraitLocked()) return;
      soundManager.playMenuConfirm();
      this.closeInstallModal();
    });
    container.add(dismissZone);

    this.installModal = container;
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.installModal = 'open';
    }
  }

  private closeInstallModal(): void {
    if (!this.installModal) return;
    this.installModal.destroy(true);
    this.installModal = null;
    if (typeof document !== 'undefined') {
      delete document.documentElement.dataset.installModal;
    }
  }

  private toggleMuteFromTitle(): void {
    soundManager.unlock();
    const muted = soundManager.toggleMute();
    touchControls.syncMuteState(muted);
    this.game.events.emit(HUD_EVENTS.MUTE_CHANGED, muted);
    this.updateMuteLabel();
  }

  private updateMuteLabel(): void {
    const muted = soundManager.isMuted();
    this.muteText.setText(muted ? '[M] SOUND OFF' : '[M] SOUND ON');
    this.muteText.setTint(muted ? 0xf87171 : 0xcbd5e1);
  }

  private bindInputs(): void {
    const kb = this.input.keyboard!;
    const handledEvents = new WeakSet<KeyboardEvent>();

    const onKeyDown = (event: KeyboardEvent): void => {
      if (handledEvents.has(event)) return;
      handledEvents.add(event);
      if (this.isTransitioning || touchControls.isPortraitLocked() || event.repeat) {
        return;
      }

      if (this.installModal) {
        if (
          event.code === 'Escape' ||
          event.code === 'Enter' ||
          event.code === 'Space'
        ) {
          if (event.repeat) return;
          event.preventDefault();
          soundManager.playMenuConfirm();
          this.closeInstallModal();
        }
        return;
      }

      if (event.code === 'ArrowUp' || event.code === 'KeyW') {
        event.preventDefault();
        this.focusIndex =
          (this.focusIndex - 1 + this.menuItems.length) % this.menuItems.length;
        soundManager.playMenuMove();
        this.refreshMenuVisuals();
        return;
      }

      if (event.code === 'ArrowDown' || event.code === 'KeyS') {
        event.preventDefault();
        this.focusIndex = (this.focusIndex + 1) % this.menuItems.length;
        soundManager.playMenuMove();
        this.refreshMenuVisuals();
        return;
      }

      if (event.code === 'KeyM' && !event.repeat) {
        event.preventDefault();
        this.toggleMuteFromTitle();
        return;
      }

      if (event.code === 'KeyU' && !event.repeat && isDesktopApp()) {
        event.preventDefault();
        soundManager.unlock();
        this.handleDesktopUpdateAction();
        return;
      }

      if ((event.code === 'Enter' || event.code === 'Space') && !event.repeat) {
        event.preventDefault();
        soundManager.unlock();
        const item = this.menuItems[this.focusIndex];
        if (item) {
          this.activateMenuItem(item.id);
        }
      }
    };

    const onMuteChanged = (): void => {
      this.updateMuteLabel();
    };

    const unsubscribePwa = pwaInstallManager.subscribe((status) => {
      this.pwaStatus = status;
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.pwaState = status;
      }
      this.refreshMenuVisuals();
    });

    const unsubscribeUpdate = pwaUpdateManager.subscribe((status) => {
      this.syncUpdateBanner(status);
    });

    kb.on('keydown', onKeyDown);
    this.game.events.on(HUD_EVENTS.MUTE_CHANGED, onMuteChanged);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.startFlashTween?.stop();
      this.startFlashTween = null;
      this.footerToastTimer?.remove(false);
      this.footerToastTimer = null;
      this.closeInstallModal();
      kb.off('keydown', onKeyDown);
      this.game.events.off(HUD_EVENTS.MUTE_CHANGED, onMuteChanged);
      unsubscribePwa();
      unsubscribeUpdate();
    });
  }

  private openSettings(): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;

    soundManager.unlock();
    soundManager.playMenuConfirm();

    this.cameras.main.fadeOut(220, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(SCENE_KEYS.SETTINGS);
      }
    );
  }

  private openRanking(): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;

    soundManager.unlock();
    soundManager.playMenuConfirm();

    this.cameras.main.fadeOut(220, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(SCENE_KEYS.RANKING, {});
      }
    );
  }

  private triggerStart(): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;

    soundManager.unlock();
    soundManager.stopMusic();
    soundManager.playCoinStart();

    const newGameItem = this.menuItems[0];
    if (newGameItem) {
      this.startFlashTween = this.tweens.add({
        targets: newGameItem.labelText,
        alpha: 0.25,
        duration: 65,
        yoyo: true,
        repeat: -1,
      });
    }

    this.cameras.main.fadeOut(420, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.start(SCENE_KEYS.CHARACTER_SELECT);
      }
    );
  }
}
