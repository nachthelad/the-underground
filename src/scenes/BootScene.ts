import Phaser from 'phaser';
import {
  CRATE_CONFIG,
  GAME_CONFIG,
  PLAYER_CONFIG,
  SCENE_KEYS,
  TEXTURE_KEYS,
} from '../config/constants';

/**
 * BootScene generates procedural placeholder textures for Phases 1 & 2.
 * All textures are registered under centralized TEXTURE_KEYS so they can later
 * be replaced by loaded sprite sheets and JSON atlases without changing gameplay code.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.BOOT);
  }

  public create(): void {
    this.generatePlayerTextures();
    this.generateEnemyTextures();
    this.generateAllyAndPickupTextures();
    this.generateProjectileTextures();
    this.generateFxTextures();
    this.generateLevelTextures();
    this.generateParallaxTextures();

    this.scene.start(SCENE_KEYS.GAME);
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

    // Pickups (16x16 crisp arcade weapon boxes with pixel letters S, R, L, B)
    this.generatePickupBox(TEXTURE_KEYS.PICKUP_SHOTGUN, 0xea580c, 0xfef08a, 'S');
    this.generatePickupBox(TEXTURE_KEYS.PICKUP_ROCKET, 0xdc2626, 0xfef08a, 'R');
    this.generatePickupBox(TEXTURE_KEYS.PICKUP_LASER, 0x0284c7, 0xe0f2fe, 'L');
    this.generatePickupBox(TEXTURE_KEYS.PICKUP_BOMB, 0x4d7c0f, 0xd9f99d, 'B');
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
  }

  private makeTexture(
    key: string,
    width: number,
    height: number,
    draw: (g: Phaser.GameObjects.Graphics) => void
  ): void {
    const graphics = this.add.graphics();
    draw(graphics);
    graphics.generateTexture(key, width, height);
    graphics.destroy();
  }
}
