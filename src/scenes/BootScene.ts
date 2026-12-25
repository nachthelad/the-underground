import Phaser from 'phaser';
import {
  ASSET_KEYS,
  getAssetLoadSummary,
  IMAGE_ASSETS,
  isRealAssetLoaded,
  markAssetLoadResult,
  resetAssetLoadStatus,
  SPRITESHEET_ASSETS,
} from '../config/assets';
import {
  CRATE_CONFIG,
  GAME_CONFIG,
  PLAYER_CONFIG,
  SCENE_KEYS,
  TEXTURE_KEYS,
} from '../config/constants';
import { getInitialStageFromUrl } from '../config/levels';
import { registerPixelFont } from '../systems/PixelFont';

/**
 * BootScene attempts to load real PNG images and sprite sheets declared in
 * src/config/assets.ts. Any asset that is missing or fails to load falls back
 * transparently to its procedural placeholder under the exact same texture key,
 * and sprite animations are only registered when a real sheet with sufficient
 * frames was loaded.
 */
export class BootScene extends Phaser.Scene {
  private readonly failedAssetKeys = new Set<string>();

  constructor() {
    super(SCENE_KEYS.BOOT);
  }

  public preload(): void {
    this.failedAssetKeys.clear();
    resetAssetLoadStatus();

    const onLoadError = (file: Phaser.Loader.File): void => {
      this.failedAssetKeys.add(file.key);
    };

    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onLoadError);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onLoadError);
    });

    for (const img of IMAGE_ASSETS) {
      this.load.image(img.key, img.path);
    }

    for (const sheet of SPRITESHEET_ASSETS) {
      this.load.spritesheet(sheet.key, sheet.path, {
        frameWidth: sheet.frameWidth,
        frameHeight: sheet.frameHeight,
      });
    }
  }

  public create(): void {
    registerPixelFont(this);
    this.auditManifestAssets();

    this.generateUiTextures();
    this.generatePlayerTextures();
    this.generateWeaponTextures();
    this.generateEnemyTextures();
    this.generateAllyAndPickupTextures();
    this.generateProjectileTextures();
    this.generateFxTextures();
    this.generateLevelTextures();
    this.generateParallaxTextures();
    this.ensureSpritesheetFallbacks();

    this.registerSpritesheetAnimations();

    const summary = getAssetLoadSummary();
    if (summary.loaded.length > 0) {
      console.info(
        `[Assets] Real assets loaded (${summary.loaded.length}): ${summary.loaded.join(', ')}. Procedural fallbacks active: ${summary.fallback.length}.`
      );
    } else {
      console.info(
        `[Assets] Running with procedural fallbacks (${summary.fallback.length} manifest slots ready in public/assets/).`
      );
    }

    const initialStage = getInitialStageFromUrl();
    if (initialStage === 3) {
      this.scene.start(SCENE_KEYS.CONVOY);
    } else if (initialStage === 2 || initialStage === 4 || initialStage === 5) {
      this.scene.start(SCENE_KEYS.GAME, { stageId: initialStage });
    } else {
      this.scene.start(SCENE_KEYS.TITLE);
    }
  }

  private auditManifestAssets(): void {
    const allKeys: string[] = [
      ...IMAGE_ASSETS.map((a) => a.key),
      ...SPRITESHEET_ASSETS.map((a) => a.key),
    ];

    for (const key of allKeys) {
      const valid = this.isLoadedTextureValid(key);
      if (!valid && this.textures.exists(key)) {
        this.textures.remove(key);
      }
      markAssetLoadResult(key, valid);
    }
  }

  private isLoadedTextureValid(key: string): boolean {
    if (this.failedAssetKeys.has(key)) {
      return false;
    }
    if (!this.textures.exists(key)) {
      return false;
    }
    const tex = this.textures.get(key);
    if (!tex || tex.key === '__MISSING') {
      return false;
    }
    const source = tex.source[0];
    if (!source || source.width <= 0 || source.height <= 0) {
      return false;
    }
    return true;
  }

  private ensureSpritesheetFallbacks(): void {
    this.copyFallbackTexture(ASSET_KEYS.UI_PORTRAIT_KEN, ASSET_KEYS.UI_PORTRAIT);
    this.copyFallbackTexture(ASSET_KEYS.BG_VICTORY_KEN, ASSET_KEYS.BG_VICTORY);
    this.copyFallbackTexture(ASSET_KEYS.BG_EPILOGUE_KEN, ASSET_KEYS.BG_EPILOGUE);
    this.copyFallbackTexture(ASSET_KEYS.NACHO_PISTOL, TEXTURE_KEYS.PLAYER_STAND);
    this.copyFallbackTexture(ASSET_KEYS.NACHO_SHOTGUN, TEXTURE_KEYS.PLAYER_STAND);
    this.copyFallbackTexture(ASSET_KEYS.NACHO_ROCKET, TEXTURE_KEYS.PLAYER_STAND);
    this.copyFallbackTexture(ASSET_KEYS.NACHO_LASER, TEXTURE_KEYS.PLAYER_STAND);
    this.copyFallbackTexture(ASSET_KEYS.KEN_PISTOL, TEXTURE_KEYS.PLAYER_STAND);
    this.copyFallbackTexture(ASSET_KEYS.KEN_SHOTGUN, TEXTURE_KEYS.PLAYER_STAND);
    this.copyFallbackTexture(ASSET_KEYS.KEN_ROCKET, TEXTURE_KEYS.PLAYER_STAND);
    this.copyFallbackTexture(ASSET_KEYS.KEN_LASER, TEXTURE_KEYS.PLAYER_STAND);
    this.copyFallbackTexture(ASSET_KEYS.PLAYER_SHEET, TEXTURE_KEYS.PLAYER_STAND);
    this.copyFallbackTexture(
      ASSET_KEYS.TROOPER_SHEET,
      TEXTURE_KEYS.ENEMY_SHIELD_TROOPER
    );
    this.copyFallbackTexture(
      ASSET_KEYS.RIFLEMAN_SHEET,
      TEXTURE_KEYS.ENEMY_RIFLEMAN
    );
    this.copyFallbackTexture(
      ASSET_KEYS.DRONE_SHEET,
      TEXTURE_KEYS.ENEMY_SPIDER_DRONE
    );
    this.copyFallbackTexture(
      ASSET_KEYS.MECH_SHEET,
      TEXTURE_KEYS.ENEMY_MECH_WALKER
    );
    this.copyFallbackTexture(ASSET_KEYS.ALLY_SHEET, TEXTURE_KEYS.ALLY_CAPTIVE);
    this.copyFallbackTexture(
      ASSET_KEYS.PICKUP_SHEET,
      TEXTURE_KEYS.PICKUP_SHOTGUN
    );
    this.copyFallbackTexture(ASSET_KEYS.S3_BG_FAR, ASSET_KEYS.S1_BG_FAR);
    this.copyFallbackTexture(ASSET_KEYS.S3_BG_NEAR, ASSET_KEYS.S1_BG_MID);
    this.copyFallbackTexture(
      ASSET_KEYS.CONVOY_JET_TROOPER,
      TEXTURE_KEYS.ENEMY_SPIDER_DRONE
    );
    this.copyFallbackTexture(
      ASSET_KEYS.CONVOY_JET_SHEET,
      TEXTURE_KEYS.ENEMY_SPIDER_DRONE
    );
    this.copyFallbackTexture(
      ASSET_KEYS.CONVOY_RIFLEMAN_LEAP,
      TEXTURE_KEYS.ENEMY_RIFLEMAN
    );
    this.copyFallbackTexture(
      ASSET_KEYS.CONVOY_TROOPER_LEAP,
      TEXTURE_KEYS.ENEMY_SHIELD_TROOPER
    );
    this.copyFallbackTexture(ASSET_KEYS.CONVOY_DECK_FIRE, TEXTURE_KEYS.VULCAN_FIREBALL);
    this.copyFallbackTexture(ASSET_KEYS.CONVOY_LOCOMOTIVE_SHEET, ASSET_KEYS.CONVOY_LOCOMOTIVE_CLOSED);
    this.copyFallbackTexture(ASSET_KEYS.CONVOY_CART_HOME_SHEET, ASSET_KEYS.CONVOY_CART_HOME);
    this.copyFallbackTexture(ASSET_KEYS.CONVOY_WAGON_RESCUE_SHEET, ASSET_KEYS.CONVOY_WAGON_RESCUE);
    this.copyFallbackTexture(ASSET_KEYS.CONVOY_WAGON_GUARD_SHEET, ASSET_KEYS.CONVOY_WAGON_GUARD);
    this.makeTexture(ASSET_KEYS.CONVOY_SEMAPHORE, 32, 64, (g) => {
      g.fillStyle(0x202634).fillRect(13, 28, 6, 36);
      g.fillStyle(0x3a4354).fillRect(7, 4, 18, 30);
      g.fillStyle(0xef4444).fillCircle(16, 13, 3);
      g.fillStyle(0xfacc15).fillCircle(16, 25, 3);
    });
    this.makeTexture(ASSET_KEYS.CONVOY_SIGNAL_BEACON, 32, 36, (g) => {
      g.fillStyle(0x6e3824).fillRoundedRect(6, 10, 20, 18, 2);
      g.fillStyle(0xfacc15).fillCircle(16, 19, 4);
    });
    this.makeTexture(ASSET_KEYS.CONVOY_EXHAUST_FAN, 64, 64, (g) => {
      g.fillStyle(0x202634).fillRect(2, 2, 60, 60);
      g.fillStyle(0x4c6c7c).fillCircle(32, 32, 22);
      g.fillStyle(0x6e3824).fillCircle(32, 32, 7);
    });
    for (const asset of IMAGE_ASSETS) {
      if (!asset.path.startsWith('assets/convoy/') || this.textures.exists(asset.key)) continue;
      const { width, height } = asset;
      this.makeTexture(asset.key, width, height, (g) => {
        if (
          asset.key === ASSET_KEYS.CONVOY_GLOW ||
          asset.key === ASSET_KEYS.CONVOY_TUNNEL_HAZE ||
          asset.key === ASSET_KEYS.CONVOY_LIGHT_SHAFT
        ) {
          return;
        }
        const isValve =
          asset.key === ASSET_KEYS.CONVOY_STEAM_VALVE ||
          asset.key === ASSET_KEYS.CONVOY_STEAM_VALVE_OPEN ||
          asset.key === ASSET_KEYS.CONVOY_STEAM_PUFF;
        g.fillStyle(isValve ? 0x195670 : 0x2b3140).fillRoundedRect(0, 0, width, height, 2);
        g.lineStyle(1, isValve ? 0x6edbf0 : 0xfbbf24).lineBetween(1, 1, width - 1, 1);
        g.fillStyle(isValve ? 0x22d3ee : 0xef4444).fillCircle(
          width / 2,
          height / 2,
          Math.max(2, Math.min(width, height) / 5)
        );
      });
    }
    this.copyFallbackTexture(ASSET_KEYS.MINE_TURRET, TEXTURE_KEYS.BOSS_HULL_DAMAGED);
    this.copyFallbackTexture(ASSET_KEYS.MINE_TERRA, TEXTURE_KEYS.BOSS_HULL);
    this.copyFallbackTexture(ASSET_KEYS.MINE_WRECK, TEXTURE_KEYS.BOSS_HULL_DAMAGED);
    this.copyFallbackTexture(ASSET_KEYS.MINE_SHOCK, TEXTURE_KEYS.ENEMY_ORB);
    this.copyFallbackTexture(ASSET_KEYS.MINE_WALKER_DAMAGED, TEXTURE_KEYS.ENEMY_MECH_WALKER);
    this.copyFallbackTexture(ASSET_KEYS.MINE_STOMP, TEXTURE_KEYS.ENEMY_MECH_WALKER);
    this.copyFallbackTexture(ASSET_KEYS.MINE_ROUND, TEXTURE_KEYS.ENEMY_BULLET);
    this.copyFallbackTexture(ASSET_KEYS.MINE_HEAVY, TEXTURE_KEYS.ENEMY_HEAVY_BULLET);
    for (const asset of IMAGE_ASSETS) {
      if (!asset.path.startsWith('assets/mine/') || this.textures.exists(asset.key)) continue;
      // Preserve native extents for collision and anchoring even if art is missing.
      const { width, height } = asset;
      this.makeTexture(asset.key, width, height, g => {
        if (asset.key === ASSET_KEYS.MINE_GLOW || asset.key === ASSET_KEYS.MINE_SHAFT) return;
        g.fillStyle(0x252e3d).fillRoundedRect(0, 0, width, height, 3);
        g.lineStyle(1, 0xffbc51).lineBetween(1, 1, width - 1, 1);
        g.fillStyle(0xff582c).fillCircle(width / 2, height / 2, Math.min(width, height) / 5);
      });
    }
    for (const asset of [...IMAGE_ASSETS, ...SPRITESHEET_ASSETS]) {
      if (!asset.path.startsWith('assets/citadel/')) continue;
      const w = 'width' in asset ? asset.width : asset.frameWidth;
      const h = 'height' in asset ? asset.height : asset.frameHeight;
      this.makeTexture(asset.key, w, h, g => {
        g.fillStyle(0x172748).fillRoundedRect(0, 0, w, h, 3);
        g.lineStyle(1, 0x56ffff).lineBetween(1, 1, w - 1, 1);
        g.fillStyle(0xff5481).fillCircle(w / 2, h / 2, Math.min(w,h) / 4);
      });
    }
    this.copyFallbackTexture(ASSET_KEYS.S4_BG_FAR, ASSET_KEYS.S1_BG_FAR);
    this.copyFallbackTexture(ASSET_KEYS.S4_BG_MID, ASSET_KEYS.S1_BG_MID);
    this.copyFallbackTexture(ASSET_KEYS.S4_GROUND, ASSET_KEYS.GROUND_TILE);
    this.copyFallbackTexture(ASSET_KEYS.S4_PLATFORM, ASSET_KEYS.PLATFORM_TILE);
    this.copyFallbackTexture(ASSET_KEYS.S4_POLE, ASSET_KEYS.PLATFORM_TILE);
    this.copyFallbackTexture(ASSET_KEYS.VOLT_RAY_SHEET, TEXTURE_KEYS.ENEMY_SPIDER_DRONE);
    this.copyFallbackTexture(ASSET_KEYS.DEPTH_MINE_SHEET, TEXTURE_KEYS.ENEMY_SPIDER_DRONE_TELEGRAPH);
    this.makeTexture(ASSET_KEYS.S4_WATER, 256, 192, (g) => {
      g.fillStyle(0x0ea5e9, 0.18).fillRect(0, 0, 256, 192);
      g.fillStyle(0x67e8f9, 0.75).fillRect(0, 0, 256, 2);
    });
    this.makeTexture(ASSET_KEYS.S4_FOAM, 128, 12, (g) => {
      g.lineStyle(1, 0xecfeff);
      for (let i = 0; i < 128; i += 16) g.lineBetween(i, 6, i + 9, 5);
    });
    this.makeTexture(ASSET_KEYS.S4_BUBBLE, 6, 6, (g) => g.lineStyle(1, 0xa5f3fc).strokeCircle(3, 3, 2));
    this.makeTexture(ASSET_KEYS.S4_FISH, 24, 12, (g) => {
      g.fillStyle(0x154059).fillTriangle(2, 6, 14, 2, 14, 10).fillTriangle(12, 6, 21, 2, 21, 10);
    });
    this.makeTexture(ASSET_KEYS.S4_DYNAMO, 56, 48, (g) => {
      g.fillStyle(0x22364a).fillCircle(28, 24, 21);
      g.lineStyle(3, 0xf59e0b).strokeCircle(28, 24, 17);
      g.fillStyle(0xef4444).fillCircle(28, 24, 11);
      g.fillStyle(0xffffff).fillTriangle(30, 15, 24, 26, 32, 25);
    });
    this.makeTexture(ASSET_KEYS.LEVIATHAN, 192, 152, (g) => {
      g.fillStyle(0xb3622c).fillTriangle(92, 90, 188, 44, 188, 138);
      g.fillStyle(0x34394d).fillEllipse(78, 90, 142, 104);
      g.lineStyle(4, 0x926442).strokeEllipse(78, 90, 142, 104);
      g.fillStyle(0x481424).fillTriangle(4, 78, 70, 98, 7, 118);
      g.fillStyle(0xff6622).fillCircle(55, 66, 10).fillCircle(19, 21, 8);
      g.lineStyle(4, 0xecaf60).lineBetween(19, 16, 71, 42);
      for (let x = 16; x < 55; x += 8) g.fillStyle(0xffedb0).fillTriangle(x, 88, x + 6, 89, x + 3, 98);
    });
    // Stage 2 Foundry procedural fallbacks (exact native dimensions)
    this.copyFallbackTexture(ASSET_KEYS.VULCAN_SHEET, TEXTURE_KEYS.VULCAN_HULL);
    this.copyFallbackTexture(ASSET_KEYS.VULCAN_CLAW_SHEET, TEXTURE_KEYS.VULCAN_CLAW);
    this.copyFallbackTexture(ASSET_KEYS.FOUNDRY_MAGMA_ORB, TEXTURE_KEYS.MAGMA_ORB);
    this.makeTexture(ASSET_KEYS.FOUNDRY_LAVA_SURGE, 48, 28, (g) => {
      g.fillStyle(0xea580c, 0.9).fillRect(0, 10, 48, 18);
      g.fillStyle(0xfef08a, 0.95).fillRect(0, 8, 48, 4);
    });
    this.makeTexture(ASSET_KEYS.FOUNDRY_SLAG_POUR, 32, 112, (g) => {
      g.fillStyle(0xea580c, 0.9).fillRect(6, 0, 20, 112);
      g.fillStyle(0xfef08a, 0.95).fillRect(12, 0, 8, 112);
    });
    for (const asset of IMAGE_ASSETS) {
      if (!asset.path.startsWith('assets/foundry/') || this.textures.exists(asset.key)) continue;
      const { width, height } = asset;
      this.makeTexture(asset.key, width, height, (g) => {
        if (asset.key === ASSET_KEYS.FOUNDRY_GLOW || asset.key === ASSET_KEYS.FOUNDRY_HEAT_HAZE) return;
        const isCryo = asset.key === ASSET_KEYS.FOUNDRY_CRYO_VALVE || asset.key === ASSET_KEYS.FOUNDRY_CRYO_VALVE_OPEN || asset.key === ASSET_KEYS.FOUNDRY_CRYO_MIST;
        g.fillStyle(isCryo ? 0x164e63 : 0x3b1f1c).fillRoundedRect(0, 0, width, height, 2);
        g.lineStyle(1, isCryo ? 0x67e8f9 : 0xf97316).lineBetween(1, 1, width - 1, 1);
        g.fillStyle(isCryo ? 0x22d3ee : 0xfacc15).fillCircle(width / 2, height / 2, Math.max(2, Math.min(width, height) / 5));
      });
    }
  }

  private registerSpritesheetAnimations(): void {
    for (const def of SPRITESHEET_ASSETS) {
      if (!isRealAssetLoaded(def.key) || def.animations.length === 0) {
        continue;
      }

      const tex = this.textures.get(def.key);
      const frameCount = tex ? tex.getFrameNames(false).length : 0;
      if (frameCount <= 0) {
        continue;
      }

      for (const anim of def.animations) {
        if (this.anims.exists(anim.key)) {
          continue;
        }

        let endFrame = anim.end;
        if (anim.flexibleEnd) {
          if (frameCount < 2 || anim.start >= frameCount) {
            continue;
          }
          endFrame = Math.min(anim.end, frameCount - 1);
        } else if (frameCount <= anim.end) {
          continue;
        }

        this.anims.create({
          key: anim.key,
          frames: this.anims.generateFrameNumbers(def.key, {
            start: anim.start,
            end: endFrame,
          }),
          frameRate: anim.frameRate,
          repeat: anim.repeat,
        });
      }
    }
  }

  private generateUiTextures(): void {
    // 16-bit PWA app emblem fallback (48x48)
    this.makeTexture(ASSET_KEYS.UI_APP_EMBLEM, 48, 48, (g) => {
      g.fillStyle(0x090b10, 1);
      g.fillRect(4, 4, 40, 40);
      g.lineStyle(2, 0x64748b, 1);
      g.strokeRect(4, 4, 40, 40);
      g.fillStyle(0xfacc15, 1);
      g.fillRect(8, 8, 32, 4);
      g.fillRect(8, 36, 32, 4);
      g.fillStyle(0xf97316, 1);
      g.fillRect(14, 15, 5, 18);
      g.fillRect(29, 15, 5, 18);
      g.fillRect(14, 28, 20, 5);
    });

    // 1P HUD portrait fallback (48x48)
    this.makeTexture(ASSET_KEYS.UI_PORTRAIT, 48, 48, (g) => {
      g.fillStyle(0x0f172a, 1);
      g.fillRect(0, 0, 48, 48);
      g.fillStyle(0x1e293b, 1);
      g.fillRect(2, 2, 44, 44);
      // Shoulders / rebel tactical vest
      g.fillStyle(0x4b7f52, 1);
      g.fillRect(8, 34, 32, 12);
      g.fillStyle(0x365e3b, 1);
      g.fillRect(10, 38, 28, 8);
      // Neck & head
      g.fillStyle(0xd4a36a, 1);
      g.fillRect(20, 29, 8, 6);
      g.fillStyle(0xf1c27d, 1);
      g.fillRect(14, 12, 20, 19);
      // Hair & signature red arcade headband
      g.fillStyle(0x27272a, 1);
      g.fillRect(13, 8, 22, 6);
      g.fillStyle(0xd9383a, 1);
      g.fillRect(12, 13, 24, 5);
      g.fillStyle(0xb91c1c, 1);
      g.fillRect(7, 15, 5, 3);
      // Determined eyes
      g.fillStyle(0x141820, 1);
      g.fillRect(18, 20, 3, 3);
      g.fillRect(27, 20, 3, 3);
      g.fillStyle(0x9a5b25, 1);
      g.fillRect(20, 26, 8, 2);
      // Crisp metallic border
      g.lineStyle(2, 0x64748b, 1);
      g.strokeRect(1, 1, 46, 46);
    });

    // Title screen fallback (480x270) — TitleScene uses live parallax unless real bg_title is loaded
    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;
    this.makeTexture(ASSET_KEYS.BG_TITLE, w, h, (g) => {
      g.fillStyle(0x0b0f17, 1);
      g.fillRect(0, 0, w, h);
      g.fillStyle(0x171c29, 1);
      g.fillRect(0, 40, w, 190);
      g.fillStyle(0x263244, 0.7);
      g.fillRect(0, 196, w, 6);
    });

    // Victory screen industrial sunset fallback (480x270)
    this.makeTexture(ASSET_KEYS.BG_VICTORY, w, h, (g) => {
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

      const sunX = 112;
      const sunY = 188;
      g.fillStyle(0xfef08a, 0.92);
      g.fillCircle(sunX, sunY, 44);
      g.fillStyle(0xfacc15, 0.55);
      g.fillCircle(sunX, sunY, 54);
      g.fillStyle(0xea580c, 0.7);
      g.fillRect(sunX - 48, sunY + 6, 96, 3);
      g.fillRect(sunX - 48, sunY + 14, 96, 4);
      g.fillRect(sunX - 48, sunY + 23, 96, 5);

      g.fillStyle(0x1f1116, 1);
      g.fillRect(0, 198, w, 32);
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

      g.lineStyle(3, 0x1f1116, 1);
      g.lineBetween(414, 162, 434, 118);
      g.lineBetween(434, 118, 372, 128);
      g.lineBetween(372, 128, 372, 150);

      g.fillStyle(0x0b0a0e, 1);
      g.fillRect(0, 224, w, 46);
      g.fillRect(0, 204, 108, 22);
      g.fillTriangle(108, 204, 134, 226, 108, 226);
      g.fillStyle(0xf97316, 0.75);
      g.fillRect(0, 204, 108, 2);
    });

    // Epilogue screen fallback (480x270)
    this.makeTexture(ASSET_KEYS.BG_EPILOGUE, w, h, (g) => {
      g.fillStyle(0x090b10, 1);
      g.fillRect(0, 0, w, h);
      g.fillStyle(0x1f1116, 0.65);
      g.fillRect(0, 180, w, 90);
      g.fillStyle(0x7c2d12, 0.35);
      g.fillRect(0, 176, w, 4);
    });
  }

  private generatePlayerTextures(): void {
    const w = PLAYER_CONFIG.SPRITE_WIDTH; // 28
    const h = PLAYER_CONFIG.SPRITE_HEIGHT; // 32

    // 1. Standing / running pose (facing right by default; flipX flips left)
    this.makeTexture(TEXTURE_KEYS.PLAYER_STAND, w, h, (g) => {
      g.fillStyle(0x2b2d38, 1);
      g.fillRect(8, 28, 5, 4);
      g.fillRect(15, 28, 5, 4);
      g.fillStyle(0x3a4d5c, 1);
      g.fillRect(9, 21, 4, 7);
      g.fillRect(15, 21, 4, 7);
      g.fillStyle(0x4b7f52, 1);
      g.fillRect(8, 12, 12, 10);
      g.fillStyle(0x8c5a2b, 1);
      g.fillRect(8, 20, 12, 2);
      g.fillStyle(0xf1c27d, 1);
      g.fillRect(10, 4, 8, 8);
      g.fillStyle(0xd9383a, 1);
      g.fillRect(9, 4, 10, 3);
      g.fillRect(6, 5, 3, 2);
      g.fillStyle(0x141820, 1);
      g.fillRect(15, 8, 2, 2);
      g.fillStyle(0x9ca6b8, 1);
      g.fillRect(16, 14, 11, 3);
      g.fillStyle(0x505969, 1);
      g.fillRect(16, 17, 4, 3);
      g.fillStyle(0xffd166, 1);
      g.fillRect(26, 14, 2, 3);
    });

    // 2. Crouched pose (bottom-aligned in same 28x32 frame so feet never shift)
    this.makeTexture(TEXTURE_KEYS.PLAYER_CROUCH, w, h, (g) => {
      g.fillStyle(0x2b2d38, 1);
      g.fillRect(7, 28, 6, 4);
      g.fillRect(15, 28, 6, 4);
      g.fillStyle(0x4b7f52, 1);
      g.fillRect(7, 21, 13, 8);
      g.fillStyle(0x8c5a2b, 1);
      g.fillRect(7, 27, 13, 2);
      g.fillStyle(0xf1c27d, 1);
      g.fillRect(10, 14, 8, 7);
      g.fillStyle(0xd9383a, 1);
      g.fillRect(9, 14, 10, 3);
      g.fillRect(6, 15, 3, 2);
      g.fillStyle(0x141820, 1);
      g.fillRect(15, 17, 2, 2);
      g.fillStyle(0x9ca6b8, 1);
      g.fillRect(16, 22, 11, 3);
      g.fillStyle(0x505969, 1);
      g.fillRect(16, 25, 4, 2);
      g.fillStyle(0xffd166, 1);
      g.fillRect(26, 22, 2, 3);
    });

    // 3. Aiming straight up
    this.makeTexture(TEXTURE_KEYS.PLAYER_AIM_UP, w, h, (g) => {
      g.fillStyle(0x2b2d38, 1);
      g.fillRect(8, 28, 5, 4);
      g.fillRect(15, 28, 5, 4);
      g.fillStyle(0x3a4d5c, 1);
      g.fillRect(9, 21, 4, 7);
      g.fillRect(15, 21, 4, 7);
      g.fillStyle(0x4b7f52, 1);
      g.fillRect(8, 12, 12, 10);
      g.fillStyle(0x8c5a2b, 1);
      g.fillRect(8, 20, 12, 2);
      g.fillStyle(0xf1c27d, 1);
      g.fillRect(10, 5, 8, 7);
      g.fillStyle(0xd9383a, 1);
      g.fillRect(9, 5, 10, 3);
      g.fillStyle(0x141820, 1);
      g.fillRect(15, 8, 2, 2);
      g.fillStyle(0x9ca6b8, 1);
      g.fillRect(13, 1, 3, 12);
      g.fillStyle(0xffd166, 1);
      g.fillRect(13, 0, 3, 2);
    });

    // 4. Aiming straight down (mid-air)
    this.makeTexture(TEXTURE_KEYS.PLAYER_AIM_DOWN, w, h, (g) => {
      g.fillStyle(0x3a4d5c, 1);
      g.fillRect(8, 20, 4, 6);
      g.fillRect(16, 20, 4, 6);
      g.fillStyle(0x2b2d38, 1);
      g.fillRect(7, 25, 5, 4);
      g.fillRect(16, 25, 5, 4);
      g.fillStyle(0x4b7f52, 1);
      g.fillRect(8, 11, 12, 10);
      g.fillStyle(0xf1c27d, 1);
      g.fillRect(10, 4, 8, 7);
      g.fillStyle(0xd9383a, 1);
      g.fillRect(9, 4, 10, 3);
      g.fillStyle(0x141820, 1);
      g.fillRect(15, 8, 2, 2);
      g.fillStyle(0x9ca6b8, 1);
      g.fillRect(13, 18, 3, 12);
      g.fillStyle(0xffd166, 1);
      g.fillRect(13, 29, 3, 2);
    });
  }

  private generateWeaponTextures(): void {
    // Procedural fallbacks for equipped weapon sprites (only used if PNG is missing)
    this.makeTexture(TEXTURE_KEYS.WEAPON_PISTOL, 16, 10, (g) => {
      g.fillStyle(0x14161c, 1);
      g.fillRect(1, 0, 14, 5);
      g.fillRect(1, 4, 6, 6);
      g.fillStyle(0x64748b, 1);
      g.fillRect(2, 1, 12, 3);
      g.fillStyle(0x334155, 1);
      g.fillRect(2, 4, 4, 5);
    });

    this.makeTexture(TEXTURE_KEYS.WEAPON_SHOTGUN, 30, 10, (g) => {
      g.fillStyle(0x14161c, 1);
      g.fillRect(0, 1, 29, 6);
      g.fillStyle(0x92400e, 1);
      g.fillRect(1, 2, 8, 4);
      g.fillStyle(0x64748b, 1);
      g.fillRect(9, 2, 19, 3);
      g.fillStyle(0xb45309, 1);
      g.fillRect(16, 4, 8, 2);
    });

    this.makeTexture(TEXTURE_KEYS.WEAPON_ROCKET, 32, 12, (g) => {
      g.fillStyle(0x14161c, 1);
      g.fillRect(0, 2, 31, 7);
      g.fillStyle(0x4d7c0f, 1);
      g.fillRect(3, 3, 24, 5);
      g.fillStyle(0xfacc15, 1);
      g.fillRect(24, 3, 2, 5);
      g.fillStyle(0xdc2626, 1);
      g.fillRect(29, 4, 2, 3);
    });

    this.makeTexture(TEXTURE_KEYS.WEAPON_LASER, 28, 10, (g) => {
      g.fillStyle(0x14161c, 1);
      g.fillRect(0, 1, 27, 7);
      g.fillStyle(0xe2e8f0, 1);
      g.fillRect(4, 2, 15, 4);
      g.fillStyle(0x22d3ee, 1);
      g.fillRect(7, 3, 9, 2);
      g.fillRect(23, 3, 3, 2);
    });
  }

  private generateEnemyTextures(): void {
    // ShieldTrooper (30x32, facing right by default; flipX flips left)
    this.makeTexture(TEXTURE_KEYS.ENEMY_SHIELD_TROOPER, 30, 32, (g) => {
      // Dark boots
      g.fillStyle(0x18181b, 1);
      g.fillRect(6, 28, 5, 4);
      g.fillRect(14, 28, 5, 4);
      // Armored charcoal legs
      g.fillStyle(0x3f3f46, 1);
      g.fillRect(7, 21, 4, 7);
      g.fillRect(14, 21, 4, 7);
      // Crimson-gray trooper torso
      g.fillStyle(0x7f1d1d, 1);
      g.fillRect(6, 11, 13, 11);
      g.fillStyle(0x52525b, 1);
      g.fillRect(6, 19, 13, 2);
      // Helmet + glowing red visor facing right
      g.fillStyle(0x27272a, 1);
      g.fillRect(7, 3, 11, 8);
      g.fillStyle(0xef4444, 1);
      g.fillRect(14, 6, 4, 2);
      // Gun barrel poking around shield
      g.fillStyle(0x94a3b8, 1);
      g.fillRect(19, 14, 10, 3);
      // Heavy front riot shield (distinct steel-blue vertical slab on right side)
      g.fillStyle(0x38bdf8, 1);
      g.fillRect(22, 6, 6, 22);
      g.fillStyle(0x0ea5e9, 1);
      g.fillRect(23, 8, 4, 18);
      g.fillStyle(0xe0f2fe, 1);
      g.fillRect(26, 7, 2, 20); // bright reflective front shield edge
      g.fillStyle(0x0f172a, 1);
      g.fillRect(23, 10, 4, 3); // viewport slit
    });

    // Rifleman (30x32, unshielded grunt with pistol, facing right)
    this.makeTexture(TEXTURE_KEYS.ENEMY_RIFLEMAN, 30, 32, (g) => {
      g.fillStyle(0x18181b, 1);
      g.fillRect(6, 28, 5, 4);
      g.fillRect(14, 28, 5, 4);
      g.fillStyle(0x475569, 1);
      g.fillRect(7, 21, 4, 7);
      g.fillRect(14, 21, 4, 7);
      g.fillStyle(0x9a3412, 1);
      g.fillRect(6, 11, 13, 11);
      g.fillStyle(0x52525b, 1);
      g.fillRect(6, 19, 13, 2);
      g.fillStyle(0xfdba74, 1);
      g.fillRect(8, 3, 9, 8);
      g.fillStyle(0xb91c1c, 1);
      g.fillRect(7, 2, 11, 3); // red bandana
      g.fillStyle(0x0f172a, 1);
      g.fillRect(14, 6, 2, 2);
      g.fillStyle(0x94a3b8, 1);
      g.fillRect(19, 14, 9, 3); // pistol
    });

    // Thermal ShieldTrooper (Stage 2 volcanic variant, 30x32, higher HP)
    this.makeTexture(TEXTURE_KEYS.ENEMY_SHIELD_TROOPER_THERMAL, 30, 32, (g) => {
      g.fillStyle(0x1c1210, 1);
      g.fillRect(6, 28, 5, 4);
      g.fillRect(14, 28, 5, 4);
      g.fillStyle(0x572619, 1);
      g.fillRect(7, 21, 4, 7);
      g.fillRect(14, 21, 4, 7);
      // Scorched volcanic orange-crimson heavy torso
      g.fillStyle(0xb91c1c, 1);
      g.fillRect(6, 11, 13, 11);
      g.fillStyle(0xea580c, 1);
      g.fillRect(7, 12, 11, 4);
      g.fillStyle(0x291815, 1);
      g.fillRect(6, 19, 13, 2);
      // Volcanic helmet + glowing amber visor
      g.fillStyle(0x2e1512, 1);
      g.fillRect(7, 3, 11, 8);
      g.fillStyle(0xfacc15, 1);
      g.fillRect(14, 6, 4, 2);
      // Gun barrel
      g.fillStyle(0x9a3412, 1);
      g.fillRect(19, 14, 10, 3);
      g.fillStyle(0xfdba74, 1);
      g.fillRect(26, 14, 3, 3);
      // Superheated thermal orange/gold riot shield
      g.fillStyle(0xea580c, 1);
      g.fillRect(22, 6, 6, 22);
      g.fillStyle(0xf97316, 1);
      g.fillRect(23, 8, 4, 18);
      g.fillStyle(0xfef08a, 1);
      g.fillRect(26, 7, 2, 20);
      g.fillStyle(0x1c1210, 1);
      g.fillRect(23, 10, 4, 3);
    });

    // SpiderDrone normal (28x22)
    this.makeTexture(TEXTURE_KEYS.ENEMY_SPIDER_DRONE, 28, 22, (g) => {
      // Mechanical spider legs
      g.lineStyle(2, 0x64748b, 1);
      g.lineBetween(6, 12, 1, 19);
      g.lineBetween(10, 14, 6, 21);
      g.lineBetween(18, 14, 22, 21);
      g.lineBetween(22, 12, 27, 19);
      // Top rotor / thruster cap
      g.fillStyle(0x94a3b8, 1);
      g.fillRect(7, 1, 14, 2);
      g.fillStyle(0x475569, 1);
      g.fillRect(11, 3, 6, 2);
      // Armored chassis
      g.fillStyle(0x334155, 1);
      g.fillRect(6, 5, 16, 10);
      g.fillStyle(0x1e293b, 1);
      g.fillRect(8, 7, 12, 6);
      // Amber-red eye sensor
      g.fillStyle(0xf97316, 1);
      g.fillRect(11, 8, 6, 4);
      g.fillStyle(0xfef08a, 1);
      g.fillRect(13, 9, 2, 2);
    });

    // SpiderDrone telegraphing shot (bright crimson warning flash)
    this.makeTexture(TEXTURE_KEYS.ENEMY_SPIDER_DRONE_TELEGRAPH, 28, 22, (g) => {
      g.lineStyle(2, 0xfca5a5, 1);
      g.lineBetween(6, 12, 1, 19);
      g.lineBetween(10, 14, 6, 21);
      g.lineBetween(18, 14, 22, 21);
      g.lineBetween(22, 12, 27, 19);
      g.fillStyle(0xf87171, 1);
      g.fillRect(7, 1, 14, 2);
      g.fillStyle(0x991b1b, 1);
      g.fillRect(6, 5, 16, 10);
      g.fillStyle(0xef4444, 1);
      g.fillRect(8, 6, 12, 8);
      // Intense glowing target core
      g.fillStyle(0xffffff, 1);
      g.fillRect(10, 8, 8, 4);
    });

    // MechWalker quadruped industrial mini-boss (56x46, facing left by default)
    const drawMechWalker = (
      g: Phaser.GameObjects.Graphics,
      telegraphing: boolean
    ): void => {
      // Back & front hydraulic quadruped legs
      g.fillStyle(0x1e293b, 1);
      g.fillRect(6, 32, 7, 14);
      g.fillRect(17, 30, 6, 16);
      g.fillRect(34, 30, 6, 16);
      g.fillRect(43, 32, 7, 14);
      // Hydraulic pistons / ankle joints
      g.fillStyle(0x64748b, 1);
      g.fillRect(7, 35, 3, 6);
      g.fillRect(18, 34, 3, 7);
      g.fillRect(35, 34, 3, 7);
      g.fillRect(44, 35, 3, 6);
      // Heavy steel foot pads
      g.fillStyle(0x0f172a, 1);
      g.fillRect(4, 42, 10, 4);
      g.fillRect(15, 42, 9, 4);
      g.fillRect(33, 42, 9, 4);
      g.fillRect(42, 42, 10, 4);

      // Armored lower chassis
      g.fillStyle(0x334155, 1);
      g.fillRect(10, 22, 38, 12);
      g.fillStyle(0x475569, 1);
      g.fillRect(12, 24, 34, 4);

      // Industrial yellow-amber upper armored hull
      g.fillStyle(telegraphing ? 0xdc2626 : 0xd97706, 1);
      g.fillRect(12, 8, 34, 16);
      g.fillStyle(telegraphing ? 0xf87171 : 0xf59e0b, 1);
      g.fillRect(14, 10, 30, 6);

      // Hazard stripe band across side armor
      g.fillStyle(0x18181b, 1);
      g.fillRect(16, 19, 26, 4);
      g.fillStyle(0xfbbf24, 1);
      g.fillRect(18, 19, 4, 4);
      g.fillRect(26, 19, 4, 4);
      g.fillRect(34, 19, 4, 4);

      // Exhaust stacks on rear (right side)
      g.fillStyle(0x475569, 1);
      g.fillRect(42, 2, 5, 8);
      g.fillStyle(0x1e293b, 1);
      g.fillRect(43, 1, 3, 2);

      // Armored sensor dome / cockpit visor (facing left)
      g.fillStyle(0x0f172a, 1);
      g.fillRect(13, 11, 10, 6);
      g.fillStyle(telegraphing ? 0xffffff : 0xef4444, 1);
      g.fillRect(14, 12, 7, 4);

      // Twin heavy autocannon barrels pointing left
      g.fillStyle(0x94a3b8, 1);
      g.fillRect(0, 16, 14, 4);
      g.fillRect(2, 22, 12, 3);
      g.fillStyle(telegraphing ? 0xfef08a : 0xf97316, 1);
      g.fillRect(0, 16, 3, 4);
      g.fillRect(2, 22, 3, 3);
    };

    this.makeTexture(TEXTURE_KEYS.ENEMY_MECH_WALKER, 56, 46, (g) =>
      drawMechWalker(g, false)
    );
    this.makeTexture(TEXTURE_KEYS.ENEMY_MECH_WALKER_TELEGRAPH, 56, 46, (g) =>
      drawMechWalker(g, true)
    );

    // TERRA-DREADNOUGHT MK-IV Boss Hull (136x116, facing left)
    const drawBossHull = (
      g: Phaser.GameObjects.Graphics,
      damaged: boolean
    ): void => {
      // Heavy caterpillar treads along bottom
      g.fillStyle(0x0f172a, 1);
      g.fillRect(28, 92, 102, 24);
      g.fillStyle(0x334155, 1);
      g.fillRect(32, 95, 94, 18);
      // Track bogie wheels
      for (let wx = 40; wx <= 116; wx += 19) {
        g.fillStyle(0x1e293b, 1);
        g.fillCircle(wx, 104, 7);
        g.fillStyle(0x64748b, 1);
        g.fillCircle(wx, 104, 3);
      }

      // Main dark armored fortress chassis
      g.fillStyle(damaged ? 0x3f2424 : 0x27303f, 1);
      g.fillRect(32, 22, 98, 72);
      g.fillStyle(damaged ? 0x572c2c : 0x3a4659, 1);
      g.fillRect(36, 26, 90, 24);

      // Upper industrial yellow-black hazard armor deck & mortar pod
      g.fillStyle(damaged ? 0xb45309 : 0xd97706, 1);
      g.fillRect(46, 8, 78, 18);
      g.fillStyle(0x18181b, 1);
      g.fillRect(50, 20, 70, 5);
      for (let hx = 52; hx < 118; hx += 12) {
        g.fillStyle(0xfbbf24, 1);
        g.fillRect(hx, 20, 6, 5);
      }
      // Mortar launch tubes on top
      g.fillStyle(0x475569, 1);
      g.fillRect(56, 0, 14, 10);
      g.fillRect(78, 0, 14, 10);
      g.fillStyle(0x0f172a, 1);
      g.fillRect(59, 0, 8, 4);
      g.fillRect(81, 0, 8, 4);

      // Massive front rotary tunnel drill (lower-left)
      g.fillStyle(0x64748b, 1);
      g.fillTriangle(0, 82, 34, 64, 34, 100);
      g.fillStyle(0x94a3b8, 1);
      g.fillTriangle(4, 82, 32, 68, 32, 96);
      // Drill spiral ridges
      g.lineStyle(2, 0x1e293b, 1);
      g.lineBetween(10, 77, 14, 87);
      g.lineBetween(18, 72, 23, 92);
      g.lineBetween(26, 68, 30, 96);

      // Twin heavy cannon turret (mid-upper left)
      g.fillStyle(0x475569, 1);
      g.fillRect(14, 36, 24, 16);
      g.fillStyle(0x94a3b8, 1);
      g.fillRect(6, 38, 14, 4);
      g.fillRect(6, 46, 14, 4);
      g.fillStyle(0xf97316, 1);
      g.fillRect(6, 38, 3, 4);
      g.fillRect(6, 46, 3, 4);

      // Glowing Crimson Reactor Core / Weakpoint visual on chest
      g.fillStyle(0x0f172a, 1);
      g.fillRect(42, 48, 28, 24);
      g.fillStyle(damaged ? 0xff4500 : 0xdc2626, 1);
      g.fillRect(45, 51, 22, 18);
      g.fillStyle(damaged ? 0xffffff : 0xfef08a, 1);
      g.fillRect(50, 55, 12, 10);

      // Plasma emitter emitter port near lower-front above drill
      g.fillStyle(0x1e293b, 1);
      g.fillRect(24, 72, 12, 12);
      g.fillStyle(0xef4444, 1);
      g.fillRect(22, 75, 6, 6);

      // Battle damage cracks in Phase 2
      if (damaged) {
        g.lineStyle(2, 0x090b10, 1);
        g.lineBetween(72, 28, 86, 56);
        g.lineBetween(86, 56, 76, 82);
        g.lineBetween(96, 34, 114, 62);
        g.fillStyle(0xf97316, 0.8);
        g.fillRect(83, 52, 5, 5);
        g.fillRect(102, 44, 4, 4);
      }
    };

    this.makeTexture(TEXTURE_KEYS.BOSS_HULL, 136, 116, (g) =>
      drawBossHull(g, false)
    );
    this.makeTexture(TEXTURE_KEYS.BOSS_HULL_DAMAGED, 136, 116, (g) =>
      drawBossHull(g, true)
    );

    // MAGMA-CRUSHER "VULCAN-02" Boss Hull (140x132, facing left, emerging from lava)
    const drawVulcanHull = (
      g: Phaser.GameObjects.Graphics,
      damaged: boolean
    ): void => {
      // Lower submerged volcanic chassis skirt (sits in lava)
      g.fillStyle(0x1c1110, 1);
      g.fillRect(26, 102, 106, 30);
      g.fillStyle(0x7c2d12, 0.8);
      g.fillRect(28, 118, 102, 12);
      g.fillStyle(0xf97316, 0.65);
      g.fillRect(30, 126, 98, 6);

      // Massive volcanic iron torso
      g.fillStyle(damaged ? 0x451a1a : 0x2d1d1c, 1);
      g.fillRect(28, 30, 102, 74);
      g.fillStyle(damaged ? 0x6b2218 : 0x452724, 1);
      g.fillRect(34, 34, 90, 32);

      // Shoulder armor & upper missile launcher pods
      g.fillStyle(damaged ? 0x9a3412 : 0xb45309, 1);
      g.fillRect(36, 16, 88, 18);
      // Hazard stripe collar
      g.fillStyle(0x140d0c, 1);
      g.fillRect(40, 29, 80, 5);
      for (let hx = 42; hx < 118; hx += 12) {
        g.fillStyle(0xfacc15, 1);
        g.fillRect(hx, 29, 6, 5);
      }

      // Twin upper missile pods (launchers)
      g.fillStyle(0x3f2723, 1);
      g.fillRect(46, 2, 24, 16);
      g.fillRect(82, 2, 24, 16);
      g.fillStyle(0x140d0c, 1);
      g.fillRect(49, 4, 7, 6);
      g.fillRect(59, 4, 7, 6);
      g.fillRect(85, 4, 7, 6);
      g.fillRect(95, 4, 7, 6);
      g.fillStyle(0xef4444, 1);
      g.fillRect(51, 5, 3, 4);
      g.fillRect(61, 5, 3, 4);
      g.fillRect(87, 5, 3, 4);
      g.fillRect(97, 5, 3, 4);

      // Armored volcanic head / sensor cowl (upper-left)
      g.fillStyle(0x1f1414, 1);
      g.fillRect(24, 22, 26, 18);
      g.fillStyle(0x0f0909, 1);
      g.fillRect(26, 27, 16, 7);
      g.fillStyle(damaged ? 0xffffff : 0xf97316, 1);
      g.fillRect(28, 29, 12, 3);

      // Hydraulic claw shoulder socket on left front
      g.fillStyle(0x52342f, 1);
      g.fillRect(10, 44, 24, 26);
      g.fillStyle(0x9a3412, 1);
      g.fillRect(12, 48, 16, 18);
      g.fillStyle(0xf97316, 1);
      g.fillCircle(20, 57, 5);

      // Central FUSION REACTOR CORE (chest weak point)
      g.fillStyle(0x140c0b, 1);
      g.fillRect(40, 52, 38, 34);
      g.lineStyle(2, 0xf97316, 1);
      g.strokeRect(41, 53, 36, 32);
      g.fillStyle(damaged ? 0xff4500 : 0xea580c, 1);
      g.fillCircle(59, 69, 14);
      g.fillStyle(0xfacc15, 1);
      g.fillCircle(59, 69, 9);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(59, 69, 4);

      // Rear geothermal cooling vents (right side)
      for (let vy = 42; vy <= 88; vy += 11) {
        g.fillStyle(0x140d0c, 1);
        g.fillRect(90, vy, 30, 7);
        g.fillStyle(0xef4444, 0.85);
        g.fillRect(92, vy + 2, 26, 3);
      }

      // Battle damage fractures in Overdrive / Phase 2
      if (damaged) {
        g.lineStyle(2, 0x090505, 1);
        g.lineBetween(76, 34, 92, 62);
        g.lineBetween(92, 62, 82, 94);
        g.lineBetween(42, 88, 66, 108);
        g.fillStyle(0xfef08a, 0.9);
        g.fillRect(88, 58, 5, 5);
        g.fillRect(54, 94, 4, 4);
      }
    };

    this.makeTexture(TEXTURE_KEYS.VULCAN_HULL, 140, 132, (g) =>
      drawVulcanHull(g, false)
    );
    this.makeTexture(TEXTURE_KEYS.VULCAN_HULL_DAMAGED, 140, 132, (g) =>
      drawVulcanHull(g, true)
    );

    // Supply Hoist Cage (32x38) for Vulcan-02 boss fight AllyNpc drops
    this.makeTexture(TEXTURE_KEYS.SUPPLY_CAGE, 32, 38, (g) => {
      // Top cable ring & roof beam
      g.fillStyle(0x94a3b8, 1);
      g.fillRect(13, 0, 6, 4);
      g.fillStyle(0x475569, 1);
      g.fillRect(1, 4, 30, 4);
      g.fillStyle(0xf59e0b, 1);
      g.fillRect(3, 5, 6, 2);
      g.fillRect(13, 5, 6, 2);
      g.fillRect(23, 5, 6, 2);
      // Side steel pillars & thin bars
      g.fillStyle(0x64748b, 1);
      g.fillRect(2, 8, 3, 25);
      g.fillRect(27, 8, 3, 25);
      g.fillStyle(0x94a3b8, 0.5);
      g.fillRect(10, 8, 1, 25);
      g.fillRect(21, 8, 1, 25);
      // Heavy cage deck floor
      g.fillStyle(0x334155, 1);
      g.fillRect(0, 33, 32, 5);
      g.fillStyle(0xfbbf24, 1);
      g.fillRect(2, 34, 28, 2);
    });
  }

  private generateAllyAndPickupTextures(): void {
    // Captive Ally NPC (22x30, tied rebel worker in bright cyan/amber jumpsuit)
    this.makeTexture(TEXTURE_KEYS.ALLY_CAPTIVE, 22, 30, (g) => {
      // Boots & legs sitting/tied
      g.fillStyle(0x1e293b, 1);
      g.fillRect(5, 26, 5, 4);
      g.fillRect(12, 26, 5, 4);
      g.fillStyle(0x0284c7, 1);
      g.fillRect(6, 19, 10, 7);
      // Rebel cyan work jacket
      g.fillStyle(0x38bdf8, 1);
      g.fillRect(5, 11, 12, 9);
      // Head + safety beanie
      g.fillStyle(0xf1c27d, 1);
      g.fillRect(7, 4, 8, 7);
      g.fillStyle(0xfacc15, 1);
      g.fillRect(6, 2, 10, 3);
      // Visible golden ropes binding torso (signals rescuable POW)
      g.fillStyle(0xf59e0b, 1);
      g.fillRect(4, 14, 14, 2);
      g.fillRect(4, 18, 14, 2);
      g.fillStyle(0xfef08a, 1);
      g.fillRect(9, 15, 4, 2);
    });

    // Rescued Ally NPC running (22x30)
    this.makeTexture(TEXTURE_KEYS.ALLY_RUNNING, 22, 30, (g) => {
      g.fillStyle(0x1e293b, 1);
      g.fillRect(3, 25, 5, 4);
      g.fillRect(14, 26, 5, 4);
      g.fillStyle(0x0284c7, 1);
      g.fillRect(5, 19, 5, 7);
      g.fillRect(12, 19, 5, 7);
      g.fillStyle(0x38bdf8, 1);
      g.fillRect(5, 11, 12, 9);
      // Raised waving arm
      g.fillStyle(0xf1c27d, 1);
      g.fillRect(16, 7, 3, 6);
      g.fillRect(7, 4, 8, 7);
      g.fillStyle(0xfacc15, 1);
      g.fillRect(6, 2, 10, 3);
    });

    // Pickups (16x16 crisp arcade weapon boxes with pixel letters S, R, L, B + 1UP fallback)
    this.generatePickupBox(TEXTURE_KEYS.PICKUP_SHOTGUN, 0xea580c, 0xfef08a, 'S');
    this.generatePickupBox(TEXTURE_KEYS.PICKUP_ROCKET, 0xdc2626, 0xfef08a, 'R');
    this.generatePickupBox(TEXTURE_KEYS.PICKUP_LASER, 0x0284c7, 0xe0f2fe, 'L');
    this.generatePickupBox(TEXTURE_KEYS.PICKUP_BOMB, 0x4d7c0f, 0xd9f99d, 'B');
    this.makeTexture(TEXTURE_KEYS.PICKUP_1UP, 16, 16, (g) => {
      g.fillStyle(0x0f172a, 1);
      g.fillRect(0, 0, 16, 16);
      g.fillStyle(0xcbd5e1, 1);
      g.fillRect(1, 1, 14, 14);
      g.fillStyle(0x16a34a, 1);
      g.fillRect(2, 2, 12, 12);
      g.fillStyle(0xfef08a, 1);
      g.fillRect(7, 4, 2, 8);
      g.fillRect(4, 7, 8, 2);
    });
  }

  private generatePickupBox(
    key: string,
    bgColor: number,
    letterColor: number,
    letter: 'S' | 'R' | 'L' | 'B'
  ): void {
    this.makeTexture(key, 16, 16, (g) => {
      // Metallic frame
      g.fillStyle(0x0f172a, 1);
      g.fillRect(0, 0, 16, 16);
      g.fillStyle(0xcbd5e1, 1);
      g.fillRect(1, 1, 14, 14);
      g.fillStyle(bgColor, 1);
      g.fillRect(2, 2, 12, 12);

      // Crisp 5x7 pixel-art letter centered at (5, 4)
      g.fillStyle(letterColor, 1);
      const ox = 5;
      const oy = 4;
      const drawPixels = (rows: string[]): void => {
        rows.forEach((row, r) => {
          for (let c = 0; c < row.length; c++) {
            if (row[c] === '#') {
              g.fillRect(ox + c, oy + r, 1, 1);
            }
          }
        });
      };

      if (letter === 'S') {
        drawPixels([
          '.####',
          '#....',
          '#....',
          '.###.',
          '....#',
          '....#',
          '####.',
        ]);
      } else if (letter === 'R') {
        drawPixels([
          '####.',
          '#...#',
          '#...#',
          '####.',
          '#.#..',
          '#..#.',
          '#...#',
        ]);
      } else if (letter === 'L') {
        drawPixels([
          '#....',
          '#....',
          '#....',
          '#....',
          '#....',
          '#....',
          '#####',
        ]);
      } else {
        drawPixels([
          '####.',
          '#...#',
          '#...#',
          '####.',
          '#...#',
          '#...#',
          '####.',
        ]);
      }
    });
  }

  private generateProjectileTextures(): void {
    // Pistol bullet (8x4)
    this.makeTexture(TEXTURE_KEYS.BULLET_PISTOL, 8, 4, (g) => {
      g.fillStyle(0xff9f1c, 1);
      g.fillRect(0, 1, 6, 2);
      g.fillStyle(0xfff3b0, 1);
      g.fillRect(3, 0, 5, 4);
    });

    // Shotgun pellet (6x3)
    this.makeTexture(TEXTURE_KEYS.BULLET_SHOTGUN, 6, 3, (g) => {
      g.fillStyle(0xf97316, 1);
      g.fillRect(0, 0, 6, 3);
      g.fillStyle(0xffffff, 1);
      g.fillRect(2, 1, 3, 1);
    });

    // Rocket (14x6)
    this.makeTexture(TEXTURE_KEYS.BULLET_ROCKET, 14, 6, (g) => {
      g.fillStyle(0xf97316, 1);
      g.fillRect(0, 2, 3, 2); // exhaust flame
      g.fillStyle(0xef4444, 1);
      g.fillRect(3, 0, 3, 6); // tail fins
      g.fillStyle(0xe2e8f0, 1);
      g.fillRect(5, 1, 6, 4); // body
      g.fillStyle(0xdc2626, 1);
      g.fillRect(11, 2, 3, 2); // warhead tip
    });

    // Laser beam (26x4 elongated piercing beam)
    this.makeTexture(TEXTURE_KEYS.BULLET_LASER, 26, 4, (g) => {
      g.fillStyle(0x0284c7, 0.85);
      g.fillRect(0, 0, 26, 4);
      g.fillStyle(0x38bdf8, 1);
      g.fillRect(1, 1, 24, 2);
      g.fillStyle(0xf0f9ff, 1);
      g.fillRect(4, 1, 20, 2);
    });

    // Enemy trooper horizontal bullet (7x4 bright crimson/pink for instant readability)
    this.makeTexture(TEXTURE_KEYS.ENEMY_BULLET, 7, 4, (g) => {
      g.fillStyle(0xef4444, 1);
      g.fillRect(0, 0, 7, 4);
      g.fillStyle(0xfef08a, 1);
      g.fillRect(2, 1, 4, 2);
    });

    // MechWalker heavy cannon slug (11x6)
    this.makeTexture(TEXTURE_KEYS.ENEMY_HEAVY_BULLET, 11, 6, (g) => {
      g.fillStyle(0xdc2626, 1);
      g.fillRect(0, 0, 11, 6);
      g.fillStyle(0xf97316, 1);
      g.fillRect(1, 1, 9, 4);
      g.fillStyle(0xffffff, 1);
      g.fillRect(3, 2, 5, 2);
    });

    // SpiderDrone slow aimed energy orb (8x8)
    this.makeTexture(TEXTURE_KEYS.ENEMY_ORB, 8, 8, (g) => {
      g.fillStyle(0xdc2626, 0.9);
      g.fillCircle(4, 4, 4);
      g.fillStyle(0xf97316, 1);
      g.fillCircle(4, 4, 3);
      g.fillStyle(0xffffff, 1);
      g.fillRect(3, 3, 2, 2);
    });

    // Boss arcing mortar shell (10x10)
    this.makeTexture(TEXTURE_KEYS.BOSS_MORTAR, 10, 10, (g) => {
      g.fillStyle(0x1e293b, 1);
      g.fillCircle(5, 5, 5);
      g.fillStyle(0xdc2626, 1);
      g.fillCircle(5, 5, 3);
      g.fillStyle(0xfef08a, 1);
      g.fillRect(4, 3, 2, 2);
    });

    // Vulcan-02 Fusion Fireball (12x12)
    this.makeTexture(TEXTURE_KEYS.VULCAN_FIREBALL, 12, 12, (g) => {
      g.fillStyle(0xb91c1c, 0.9);
      g.fillCircle(6, 6, 6);
      g.fillStyle(0xf97316, 1);
      g.fillCircle(6, 6, 4);
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(6, 6, 2);
    });

    // Vulcan-02 Barrage Missile (10x16, pointing down by default or rotated to velocity)
    this.makeTexture(TEXTURE_KEYS.VULCAN_MISSILE, 10, 16, (g) => {
      g.fillStyle(0xf97316, 1);
      g.fillRect(3, 0, 4, 4); // thruster flame
      g.fillStyle(0xfef08a, 1);
      g.fillRect(4, 0, 2, 3);
      g.fillStyle(0x991b1b, 1);
      g.fillRect(1, 4, 8, 3); // tail fins
      g.fillStyle(0xcbd5e1, 1);
      g.fillRect(3, 4, 4, 9); // fuselage
      g.fillStyle(0xef4444, 1);
      g.fillTriangle(5, 16, 2, 11, 8, 11); // warhead cone
    });

    // Lava pit erupting Magma Orb (14x18)
    this.makeTexture(TEXTURE_KEYS.MAGMA_ORB, 14, 18, (g) => {
      g.fillStyle(0xb91c1c, 0.92);
      g.fillCircle(7, 8, 7);
      g.fillTriangle(2, 10, 12, 10, 7, 18);
      g.fillStyle(0xf97316, 1);
      g.fillCircle(7, 8, 5);
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(7, 7, 3);
      g.fillStyle(0xffffff, 1);
      g.fillRect(6, 5, 2, 2);
    });

    // Grenade (8x10)
    this.makeTexture(TEXTURE_KEYS.GRENADE, 8, 10, (g) => {
      g.fillStyle(0xfbbf24, 1);
      g.fillRect(3, 0, 2, 2);
      g.fillStyle(0x4d7c0f, 1);
      g.fillRect(1, 2, 6, 7);
      g.fillStyle(0x84cc16, 1);
      g.fillRect(2, 3, 2, 3);
      g.fillStyle(0x1f2937, 1);
      g.fillRect(1, 5, 6, 1);
    });
  }

  private generateFxTextures(): void {
    this.makeTexture(TEXTURE_KEYS.MUZZLE_FLASH, 10, 10, (g) => {
      g.fillStyle(0xff9f1c, 1);
      g.fillRect(1, 3, 8, 4);
      g.fillRect(3, 1, 4, 8);
      g.fillStyle(0xfffbeb, 1);
      g.fillRect(2, 4, 6, 2);
      g.fillRect(4, 2, 2, 6);
    });

    // Per-weapon muzzle flash fallbacks
    this.makeTexture(TEXTURE_KEYS.MUZZLE_PISTOL, 10, 10, (g) => {
      g.fillStyle(0xff9f1c, 1);
      g.fillRect(1, 3, 8, 4);
      g.fillRect(3, 1, 4, 8);
      g.fillStyle(0xfffbeb, 1);
      g.fillRect(3, 4, 4, 2);
    });

    this.makeTexture(TEXTURE_KEYS.MUZZLE_SHOTGUN, 18, 16, (g) => {
      g.fillStyle(0xf97316, 0.95);
      g.fillTriangle(0, 8, 17, 1, 17, 15);
      g.fillStyle(0xfef08a, 1);
      g.fillTriangle(0, 8, 10, 4, 10, 12);
    });

    this.makeTexture(TEXTURE_KEYS.MUZZLE_ROCKET, 14, 14, (g) => {
      g.fillStyle(0xef4444, 0.9);
      g.fillCircle(7, 7, 6);
      g.fillStyle(0xfacc15, 1);
      g.fillCircle(7, 7, 4);
      g.fillStyle(0xfffbeb, 1);
      g.fillCircle(7, 7, 2);
    });

    this.makeTexture(TEXTURE_KEYS.MUZZLE_LASER, 12, 12, (g) => {
      g.fillStyle(0x22d3ee, 0.9);
      g.fillCircle(6, 6, 5);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(6, 6, 2);
    });

    this.makeTexture(TEXTURE_KEYS.SHELL_CASING, 3, 2, (g) => {
      g.fillStyle(0xf59e0b, 1);
      g.fillRect(0, 0, 3, 2);
      g.fillStyle(0xfef08a, 1);
      g.fillRect(0, 0, 2, 1);
    });

    this.makeTexture(TEXTURE_KEYS.DEBRIS_WOOD, 4, 4, (g) => {
      g.fillStyle(0x9a5b25, 1);
      g.fillRect(0, 0, 4, 4);
      g.fillStyle(0xc98a4b, 1);
      g.fillRect(0, 0, 3, 2);
    });

    this.makeTexture(TEXTURE_KEYS.PARTICLE_SPARK, 4, 4, (g) => {
      g.fillStyle(0xff6b35, 1);
      g.fillRect(0, 0, 4, 4);
      g.fillStyle(0xfff3b0, 1);
      g.fillRect(1, 1, 2, 2);
    });

    // Metallic blue-white ricochet spark for ShieldTrooper shield blocks
    this.makeTexture(TEXTURE_KEYS.PARTICLE_SHIELD_SPARK, 4, 4, (g) => {
      g.fillStyle(0x38bdf8, 1);
      g.fillRect(0, 0, 4, 4);
      g.fillStyle(0xffffff, 1);
      g.fillRect(1, 1, 2, 2);
    });

    // Cyan electric spark for piercing Laser impacts
    this.makeTexture(TEXTURE_KEYS.PARTICLE_LASER_SPARK, 5, 5, (g) => {
      g.fillStyle(0x06b6d4, 0.95);
      g.fillRect(2, 0, 1, 5);
      g.fillRect(0, 2, 5, 1);
      g.fillStyle(0xecfeff, 1);
      g.fillRect(1, 1, 3, 3);
    });

    this.makeTexture(TEXTURE_KEYS.PARTICLE_SMOKE, 8, 8, (g) => {
      g.fillStyle(0x64748b, 0.85);
      g.fillRect(1, 1, 6, 6);
      g.fillStyle(0x94a3b8, 0.85);
      g.fillRect(2, 2, 4, 4);
    });

    this.makeTexture(TEXTURE_KEYS.EXPLOSION_FLASH, 36, 36, (g) => {
      g.fillStyle(0xef4444, 0.85);
      g.fillCircle(18, 18, 17);
      g.fillStyle(0xf97316, 0.95);
      g.fillCircle(18, 18, 12);
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(18, 18, 6);
    });
  }

  private generateLevelTextures(): void {
    const cw = CRATE_CONFIG.WIDTH;
    const ch = CRATE_CONFIG.HEIGHT;
    this.makeTexture(TEXTURE_KEYS.CRATE, cw, ch, (g) => {
      g.fillStyle(0x6b3e1a, 1);
      g.fillRect(0, 0, cw, ch);
      g.fillStyle(0x9a5b25, 1);
      g.fillRect(2, 2, cw - 4, ch - 4);
      g.fillStyle(0x7c471d, 1);
      g.fillRect(2, 8, cw - 4, 1);
      g.fillRect(2, 15, cw - 4, 1);
      g.lineStyle(2, 0xc98a4b, 1);
      g.lineBetween(3, 3, cw - 4, ch - 4);
      g.lineBetween(cw - 4, 3, 3, ch - 4);
      g.fillStyle(0x475569, 1);
      g.fillRect(0, 0, 4, 4);
      g.fillRect(cw - 4, 0, 4, 4);
      g.fillRect(0, ch - 4, 4, 4);
      g.fillRect(cw - 4, ch - 4, 4, 4);
    });

    this.makeTexture(TEXTURE_KEYS.CRATE_DAMAGED, cw, ch, (g) => {
      g.fillStyle(0x522e12, 1);
      g.fillRect(0, 0, cw, ch);
      g.fillStyle(0x80491c, 1);
      g.fillRect(2, 2, cw - 4, ch - 4);
      g.lineStyle(2, 0xb07238, 1);
      g.lineBetween(3, 3, cw - 4, ch - 4);
      g.lineStyle(2, 0x1e130a, 1);
      g.lineBetween(6, 2, 12, 13);
      g.lineBetween(12, 13, 18, 21);
      g.lineBetween(12, 13, 5, 19);
      g.fillStyle(0x475569, 1);
      g.fillRect(0, 0, 4, 4);
      g.fillRect(cw - 4, 0, 4, 4);
      g.fillRect(0, ch - 4, 4, 4);
      g.fillRect(cw - 4, ch - 4, 4, 4);
    });

    this.makeTexture(TEXTURE_KEYS.GROUND_TILE, 32, 32, (g) => {
      g.fillStyle(0x2d333f, 1);
      g.fillRect(0, 0, 32, 32);
      g.fillStyle(0xd99b26, 1);
      g.fillRect(0, 0, 32, 4);
      g.fillStyle(0x1b1f27, 1);
      g.fillRect(4, 0, 6, 4);
      g.fillRect(18, 0, 6, 4);
      g.fillStyle(0x1f242e, 1);
      g.fillRect(0, 4, 32, 3);
      g.fillStyle(0x3a4252, 1);
      g.fillRect(0, 8, 32, 1);
      g.fillRect(15, 7, 1, 25);
      g.fillStyle(0x232833, 1);
      g.fillRect(3, 14, 10, 10);
      g.fillRect(19, 16, 10, 8);
    });

    this.makeTexture(TEXTURE_KEYS.PLATFORM_TILE, 32, 10, (g) => {
      g.fillStyle(0x94a3b8, 1);
      g.fillRect(0, 0, 32, 2);
      g.fillStyle(0x475569, 1);
      g.fillRect(0, 2, 32, 5);
      g.fillStyle(0x1e293b, 1);
      g.fillRect(3, 3, 6, 3);
      g.fillRect(13, 3, 6, 3);
      g.fillRect(23, 3, 6, 3);
      g.fillStyle(0xb45309, 1);
      g.fillRect(0, 7, 32, 2);
      g.fillStyle(0x0f172a, 1);
      g.fillRect(0, 9, 32, 1);
    });

    // Stage 2 Volcanic Basalt/Iron Ground Tile (32x32)
    this.makeTexture(TEXTURE_KEYS.GROUND_TILE_VOLCANIC, 32, 32, (g) => {
      g.fillStyle(0x281818, 1);
      g.fillRect(0, 0, 32, 32);
      g.fillStyle(0xea580c, 1);
      g.fillRect(0, 0, 32, 4);
      g.fillStyle(0x1a0e0e, 1);
      g.fillRect(4, 0, 6, 4);
      g.fillRect(18, 0, 6, 4);
      g.fillStyle(0x1a0e0e, 1);
      g.fillRect(0, 4, 32, 3);
      g.fillStyle(0x522a24, 1);
      g.fillRect(0, 8, 32, 1);
      g.fillRect(15, 7, 1, 25);
      g.fillStyle(0x3a1c19, 1);
      g.fillRect(3, 14, 10, 10);
      g.fillRect(19, 16, 10, 8);
      // Subtle molten seam glow
      g.fillStyle(0xdc2626, 0.55);
      g.fillRect(15, 18, 1, 10);
    });

    // Stage 2 Molten Core Metallic Catwalk Platform (32x10)
    this.makeTexture(TEXTURE_KEYS.PLATFORM_TILE_VOLCANIC, 32, 10, (g) => {
      g.fillStyle(0xfdba74, 1);
      g.fillRect(0, 0, 32, 2);
      g.fillStyle(0x572b24, 1);
      g.fillRect(0, 2, 32, 5);
      g.fillStyle(0x1c0d0c, 1);
      g.fillRect(3, 3, 6, 3);
      g.fillRect(13, 3, 6, 3);
      g.fillRect(23, 3, 6, 3);
      g.fillStyle(0xea580c, 1);
      g.fillRect(0, 7, 32, 2);
      g.fillStyle(0x140808, 1);
      g.fillRect(0, 9, 32, 1);
    });

    // Stage 2 Animated Molten Lava Tile (32x32)
    this.makeTexture(TEXTURE_KEYS.LAVA_TILE, 32, 32, (g) => {
      g.fillStyle(0x991b1b, 1);
      g.fillRect(0, 0, 32, 32);
      g.fillStyle(0xdc2626, 1);
      g.fillRect(0, 2, 32, 18);
      g.fillStyle(0xf97316, 1);
      g.fillRect(0, 1, 32, 8);
      // Bright yellow-white wavy molten surface crust
      g.fillStyle(0xfef08a, 1);
      g.fillRect(0, 0, 10, 3);
      g.fillRect(14, 1, 12, 3);
      g.fillRect(28, 0, 4, 2);
      // Sub-surface magma streaks
      g.fillStyle(0xfb923c, 0.8);
      g.fillRect(4, 12, 11, 3);
      g.fillRect(19, 17, 10, 3);
      g.fillStyle(0x7f1d1d, 0.7);
      g.fillRect(0, 24, 32, 8);
    });
  }

  private generateParallaxTextures(): void {
    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;

    this.makeTexture(TEXTURE_KEYS.BG_FAR, w, h, (g) => {
      g.fillStyle(0x11151f, 1);
      g.fillRect(0, 0, w, h);
      g.fillStyle(0x171c29, 1);
      g.fillRect(0, 36, w, 175);
      g.fillStyle(0x131824, 1);
      g.fillRect(0, 120, w, 14);

      for (let x = 0; x < w; x += 160) {
        g.fillStyle(0x0c0f17, 1);
        g.fillRect(x + 24, 52, 112, 160);
        g.fillStyle(0x1b2232, 1);
        g.fillRect(x + 18, 46, 124, 8);
        g.fillRect(x + 18, 46, 8, 170);
        g.fillRect(x + 134, 46, 8, 170);
        g.fillStyle(0x2a3b4c, 0.7);
        g.fillRect(x + 56, 38, 48, 4);
        g.fillStyle(0x7dd3fc, 0.65);
        g.fillRect(x + 62, 39, 36, 2);
      }

      g.fillStyle(0x263244, 1);
      g.fillRect(0, 190, w, 6);
      g.fillStyle(0x8c2d2d, 0.6);
      g.fillRect(0, 196, w, 4);
    });

    this.makeTexture(TEXTURE_KEYS.BG_MID, w, h, (g) => {
      g.fillStyle(0x1e2636, 1);
      g.fillRect(0, 20, w, 8);
      g.fillStyle(0x2c364a, 1);
      g.fillRect(0, 22, w, 2);
      g.fillStyle(0x171d29, 1);
      g.fillRect(0, 32, w, 4);

      for (let x = 30; x < w; x += 120) {
        g.fillStyle(0x1b2230, 1);
        g.fillRect(x, 0, 18, h);
        g.fillStyle(0x293346, 1);
        g.fillRect(x + 2, 0, 3, h);
        g.fillStyle(0x111620, 1);
        g.fillRect(x + 13, 0, 3, h);
        g.fillStyle(0x3a4760, 1);
        g.fillRect(x - 3, 28, 24, 6);
        g.fillRect(x - 3, 222, 24, 14);

        if ((x - 30) % 240 === 0) {
          g.fillStyle(0xd97706, 0.85);
          g.fillRect(x + 3, 140, 12, 16);
          g.fillStyle(0x0f172a, 1);
          g.fillRect(x + 5, 144, 8, 8);
        }
      }

      g.lineStyle(3, 0x222b3d, 1);
      for (let x = 48; x < w; x += 120) {
        g.lineBetween(x, 34, x + 26, 20);
        g.lineBetween(x + 102, 34, x + 76, 20);
      }
    });

    // Stage 2 Volcanic Far Parallax: dark crimson cavern + cascading lava waterfalls
    this.makeTexture(TEXTURE_KEYS.BG_FAR_VOLCANIC, w, h, (g) => {
      g.fillStyle(0x140709, 1);
      g.fillRect(0, 0, w, h);
      g.fillStyle(0x1f0b0e, 1);
      g.fillRect(0, 32, w, 190);
      // Warm magma ambient horizon glow
      g.fillStyle(0x45120d, 0.85);
      g.fillRect(0, 178, w, 92);
      g.fillStyle(0x7c1d13, 0.6);
      g.fillRect(0, 212, w, 58);

      // Geothermal arches & cascading lava falls
      for (let x = 0; x < w; x += 160) {
        g.fillStyle(0x110507, 1);
        g.fillRect(x + 20, 48, 120, 174);
        g.fillStyle(0x2d1214, 1);
        g.fillRect(x + 14, 42, 132, 8);
        g.fillRect(x + 14, 42, 8, 180);
        g.fillRect(x + 138, 42, 8, 180);

        // Lava waterfall spout & cascade
        g.fillStyle(0x471c19, 1);
        g.fillRect(x + 62, 46, 36, 10);
        g.fillStyle(0xb91c1c, 0.9);
        g.fillRect(x + 68, 56, 24, 178);
        g.fillStyle(0xf97316, 0.9);
        g.fillRect(x + 73, 56, 14, 178);
        g.fillStyle(0xfef08a, 0.85);
        g.fillRect(x + 78, 56, 4, 178);

        // Overhead warm amber industrial lamp
        g.fillStyle(0x7c2d12, 0.8);
        g.fillRect(x + 56, 36, 48, 4);
        g.fillStyle(0xfdba74, 0.85);
        g.fillRect(x + 64, 37, 32, 2);
      }

      // Distant glowing magma river line
      g.fillStyle(0xea580c, 0.7);
      g.fillRect(0, 224, w, 6);
      g.fillStyle(0xfef08a, 0.45);
      g.fillRect(0, 226, w, 2);
    });

    // Stage 2 Volcanic Mid Parallax: foundry steel girders, overhead crane rail & chains
    this.makeTexture(TEXTURE_KEYS.BG_MID_VOLCANIC, w, h, (g) => {
      // Overhead industrial crane rail
      g.fillStyle(0x2b1615, 1);
      g.fillRect(0, 18, w, 10);
      g.fillStyle(0x4a2420, 1);
      g.fillRect(0, 20, w, 2);
      g.fillStyle(0x1a0c0c, 1);
      g.fillRect(0, 31, w, 4);

      for (let x = 28; x < w; x += 120) {
        // Heavy dark industrial foundry column
        g.fillStyle(0x231212, 1);
        g.fillRect(x, 0, 18, h);
        g.fillStyle(0x3f1f1c, 1);
        g.fillRect(x + 2, 0, 3, h);
        g.fillStyle(0x140909, 1);
        g.fillRect(x + 13, 0, 3, h);
        g.fillStyle(0x5c2b24, 1);
        g.fillRect(x - 3, 28, 24, 6);

        // Glowing thermal warning beacon on alternating pillars
        if ((x - 28) % 240 === 0) {
          g.fillStyle(0xea580c, 0.9);
          g.fillRect(x + 3, 128, 12, 14);
          g.fillStyle(0xfef08a, 0.9);
          g.fillRect(x + 6, 132, 6, 6);
        } else {
          // Overhead gantry crane trolley & hanging chain between columns
          g.fillStyle(0x3f1f1c, 1);
          g.fillRect(x + 42, 26, 36, 10);
          g.fillStyle(0xf59e0b, 0.85);
          g.fillRect(x + 46, 29, 28, 3);
          g.lineStyle(2, 0x4a2824, 0.85);
          g.lineBetween(x + 60, 36, x + 60, 104);
          g.fillStyle(0x5c2b24, 1);
          g.fillRect(x + 54, 102, 12, 8);
        }
      }

      // Cross-bracing steel trusses under crane rail
      g.lineStyle(3, 0x331816, 1);
      for (let x = 46; x < w; x += 120) {
        g.lineBetween(x, 34, x + 26, 18);
        g.lineBetween(x + 102, 34, x + 76, 18);
      }
    });
  }

  private makeTexture(
    key: string,
    width: number,
    height: number,
    draw: (g: Phaser.GameObjects.Graphics) => void
  ): void {
    // Never overwrite a real asset that was already loaded in preload()
    if (this.textures.exists(key)) {
      return;
    }
    const graphics = this.add.graphics();
    draw(graphics);
    graphics.generateTexture(key, width, height);
    graphics.destroy();
  }

  private copyFallbackTexture(targetKey: string, sourceKey: string): void {
    if (this.textures.exists(targetKey) || !this.textures.exists(sourceKey)) {
      return;
    }
    const sourceTex = this.textures.get(sourceKey);
    const srcImg = sourceTex.getSourceImage() as CanvasImageSource | undefined;
    const frame = sourceTex.get('__BASE');
    if (!srcImg || !frame || frame.width <= 0 || frame.height <= 0) {
      return;
    }
    const canvasTex = this.textures.createCanvas(
      targetKey,
      frame.width,
      frame.height
    );
    if (canvasTex) {
      canvasTex.context.drawImage(srcImg, 0, 0);
      canvasTex.refresh();
    }
  }
}
