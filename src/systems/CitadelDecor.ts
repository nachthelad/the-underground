import Phaser from 'phaser';
import { ASSET_KEYS, PARALLAX_CONFIG } from '../config/assets';
import { SHELL_SITES, STAGE_5 } from '../config/citadel';
import { DEPTHS, GAME_CONFIG } from '../config/constants';
import type { Player } from '../entities/Player';
import { touchControls } from '../ui/TouchControls';
import { controlScheme } from './ControlScheme';
import { createPixelText } from './PixelFont';
import { soundManager } from './SoundManager';
import { BARRAGE, shellAt, gustAt, crossesBody } from './citadelMath';

export function charge(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number) {
  g.fillStyle(0xf97316, 0.65).fillCircle(x, y, r);
  g.fillStyle(0xfef08a).fillCircle(x, y, r * 0.65);
  g.fillStyle(0xffffff).fillCircle(x, y, r * 0.32);
}

export function markImpact(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  radius: number,
  flash: number,
) {
  g.fillStyle(flash).fillTriangle(x - 7, 45, x + 7, 45, x, 55);
  g.lineStyle(1, 0xef4444).lineBetween(x, 55, x, y);
  g.lineStyle(2, flash).lineBetween(x - radius, y, x + radius, y);
  for (const u of [x - radius, x + radius]) g.lineBetween(u, y, u, y - 7);
}

export class CitadelDecor {
  private readonly flight: Phaser.GameObjects.Image;
  private readonly pennants: Phaser.GameObjects.Image[];
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly hint: Phaser.GameObjects.Container;
  private readonly text: Phaser.GameObjects.BitmapText;
  private readonly shells: { x: number; y: number; armed: number; shot: Phaser.GameObjects.Image }[];
  private windStart?: number;
  private wind = 'off';

  constructor(
    scene: Phaser.Scene,
    private readonly sky: Phaser.GameObjects.TileSprite,
    frame: Phaser.GameObjects.TileSprite,
    private readonly explosion: (x: number, y: number) => void,
  ) {
    this.air = scene.add
      .graphics()
      .setDepth(DEPTHS.BG_FAR + 1)
      .setScrollFactor(0);
    this.fx = scene.add.graphics().setDepth(DEPTHS.PROJECTILES);
    frame.setTint(0xb7b5ae);
    this.flight = scene.add.image(0, 0, ASSET_KEYS.S5_FLIGHT)
      .setScrollFactor(0).setDepth(DEPTHS.BG_FAR + 0.5);
    // Anchor to the crossarms in mid.png. Sample poses from the pausable clock.
    this.pennants = [[333, 101], [1150, 96], [2045, 82], [2600, 123]].map(([x, y]) =>
      scene.add.image(x, y, ASSET_KEYS.S5_PENNANT).setOrigin(1, 0)
        .setScrollFactor(PARALLAX_CONFIG.MID_FACTOR, 0).setDepth(DEPTHS.BG_MID + 0.1),
    );
    scene.add
      .image(0, 0, ASSET_KEYS.S5_EXIT)
      .setOrigin(0)
      .setDepth(DEPTHS.BG_MID + 0.25);
    this.shells = SHELL_SITES.map((x) => ({
      x, y: GAME_CONFIG.GROUND_Y,
      armed: -1,
      shot: scene.add.image(x, 0, ASSET_KEYS.S5_SHELL).setDepth(DEPTHS.PROJECTILES).setVisible(false),
    }));
    const plate = scene.add.rectangle(0, 0, 284, 22, 0x101722, 0.96).setStrokeStyle(1, 0xfbbf24);
    this.text = createPixelText(scene, 0, 0, '', 8, 0xfde68a).setOrigin(0.5);
    this.hint = scene.add
      .container(240, GAME_CONFIG.GROUND_Y + 16, [plate, this.text])
      .setScrollFactor(0)
      .setDepth(DEPTHS.FLOATING_TEXT - 1)
      .setVisible(false);
  }

  private battlefield(now: number, scroll: number) {
    const heat = Phaser.Math.Clamp((scroll - 2380) / 1940, 0, 1);
    this.sky.setTint(
      Phaser.Display.Color.GetColor(255, 255 - Math.round(heat * 39), 255 - Math.round(heat * 61)),
    );
    const g = this.air.clear();
    const travel = (now * 0.036 + scroll * PARALLAX_CONFIG.FAR_FACTOR + 210) % 780;
    this.flight.setPosition(590 - travel, 71 + 7 * Math.sin(travel / 90));
    this.pennants.forEach((flag, i) => {
      if (flag.texture.frameTotal > 1) flag.setFrame((Math.floor(now / 100) + i * 2) % 6);
    });
    // Cinders peel off the burning ridge as the player approaches the bunker.
    for (let i = 0; i < Math.floor(heat * 32); i++) {
      const age = (now + i * 791) % 3200;
      const x = 490 - ((i * 119 + age * 0.042 + scroll * 0.68) % 500);
      const y = 228 - age * (0.015 + (i % 5) * 0.006) + 5 * Math.sin(age / 210 + i);
      g.fillStyle(i % 3 ? 0xffad51 : 0xffebaa, Math.sin(Math.PI * age / 3200))
        .fillPoint(Math.round(x), Math.round(y), i % 4 ? 1 : 2);
    }
    // Distant anti-aircraft fire crosses the valley, below the nearer tree line.
    for (let i = 0; i < 3; i++) {
      const age = (now + 1700 * i) % 5300;
      const x = 105 + i * 148,
        y = 83 + i * 17;
      if (age < 450) {
        const t = age / 450;
        g.lineStyle(1, 0xffdf92, 0.85).lineBetween(
          x - 148 * (1 - t),
          y + 130 * (1 - t),
          x - 148 * (1 - t) - 9,
          y + 130 * (1 - t) + 8,
        );
      } else if (age < 1450) {
        const t = (age - 450) / 1000;
        if (t < 0.15) charge(g, x, y, 7);
        for (let j = 0; j < 7; j++)
          g.fillStyle(0x33282a, 0.53 * (1 - t)).fillCircle(
            x + Math.sin(j * 5) * 11 * t + 12 * t,
            y + Math.cos(j * 5) * 8 * t - 8 * t,
            2 + 4 * t,
          );
      }
    }
  }

  public update(now: number, player: Player, scroll: number) {
    this.battlefield(now, scroll);
    const g = this.fx.clear();
    const body = player.body as Phaser.Physics.Arcade.Body;
    const flash = Math.floor(now / 65) % 2 ? 0xfef08a : 0xef4444;
    const jump = !touchControls.isTouchEnabled()
      ? 'ESPACIO'
      : controlScheme.get() === 'gestures'
        ? 'DESLIZA ARRIBA'
        : 'JUMP';
    let hint =
      player.x < 275
        ? jump + ' - SUBI A LA TRINCHERA'
        : player.x > 430 && player.x < 680
          ? 'DESTRUI 4 DEPOSITOS - 1UP'
          : player.x > 4060
            ? 'ESCOTILLA ABIERTA - DISPARA x2'
            : '';
    this.shells.forEach((shell, i) => {
      const { y, shot } = shell;
      shot.setVisible(false);
      if (scroll >= STAGE_5.boss.arenaLeftX) return;
      const { cycle, phase, age, progress } = shellAt(now, i);
      const x = shell.x + [0, -90, 68, -44][cycle % 4];
      if (x < scroll || x > scroll + GAME_CONFIG.WIDTH) {
        shell.armed = -1;
        return;
      }
      // Skip a late entry rather than shortening the visible warning.
      if (phase === 'warn' && shell.armed !== cycle) {
        if (age > 350) return;
        shell.armed = cycle;
        shot.setPosition(x, 0);
        soundManager.playCitadel('incoming');
      }
      if (shell.armed !== cycle) return;
      const nextY = (y - 9) * progress;
      if (phase !== 'warn' && crossesBody(x, shot.y, nextY, body)) player.takeHit(now, x);
      if (phase === 'spent') {
        shell.armed = -1;
        this.explosion(x, y);
        if (Math.hypot(body.center.x - x, body.center.y - y) <= BARRAGE.radius) player.takeHit(now, x);
        return;
      }
      markImpact(g, x, y, BARRAGE.radius, flash);
      if (phase === 'fall') shot.setVisible(true).setY(nextY);
      if (Math.abs(player.x - x) < 135) hint = 'MORTERO - SALI DE LA MARCA';
    });
    if (player.x >= 2260 && player.x <= 3130) this.windStart ??= now;
    else this.windStart = undefined;
    const wind = gustAt(now - (this.windStart ?? now), player.x);
    if (wind !== 'off') {
      const active = wind === 'active';
      if (active && this.wind !== wind) soundManager.playCitadel('wind');
      if (active && !player.getIsDead()) body.velocity.x -= 38;
      hint = active ? 'VIENTO EN CONTRA' : 'ALERTA - RAFAGA DESDE LA DERECHA';
      for (let i = 0; i < 18; i++) {
        const x = scroll + 480 - ((i * 83 + now * (active ? 0.34 : 0.08)) % 480);
        const y = 76 + ((i * 41) % 142);
        g.lineStyle(1, active ? 0xf9dcac : flash, 0.7).lineBetween(x, y, x + (active ? 30 : 9), y);
        g.lineBetween(x, y, x + 4, y - 3).lineBetween(x, y, x + 4, y + 3);
      }
    }
    this.wind = wind;
    this.hint.setVisible(!!hint && scroll < 4240);
    this.text.setText(hint);
  }
}
