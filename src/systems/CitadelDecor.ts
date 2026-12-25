import Phaser from 'phaser';
import { ASSET_KEYS } from '../config/assets';
import { GATE_SITES } from '../config/citadel';
import { DEPTHS, GAME_CONFIG } from '../config/constants';
import type { Player } from '../entities/Player';
import { touchControls } from '../ui/TouchControls';
import { controlScheme } from './ControlScheme';
import { createPixelText } from './PixelFont';
import { soundManager } from './SoundManager';
import { GATE, gateAt, gustAt } from './citadelMath';

export function charge(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number) {
  g.fillStyle(0xf97316, 0.65).fillCircle(x, y, r);
  g.fillStyle(0xfef08a).fillCircle(x, y, r * 0.65);
  g.fillStyle(0xffffff).fillCircle(x, y, r * 0.32);
}

export function thermal(g: Phaser.GameObjects.Graphics, x: number, y: number, tx: number, ty: number) {
  for (const [w, c] of [
    [10, 0xb91c1c],
    [7, 0xf97316],
    [4, 0xfef08a],
    [2, 0xffffff],
  ]) {
    g.lineStyle(w, c).lineBetween(x, y, tx, ty);
  }
}

export class CitadelDecor {
  private readonly lights: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly hint: Phaser.GameObjects.Container;
  private readonly text: Phaser.GameObjects.BitmapText;
  private readonly states: string[] = [];
  private windStart?: number;
  private wind = 'off';

  constructor(
    scene: Phaser.Scene,
    private readonly sky: Phaser.GameObjects.TileSprite,
    private readonly frame: Phaser.GameObjects.TileSprite,
  ) {
    this.lights = scene.add
      .graphics()
      .setDepth(DEPTHS.BG_FAR + 1)
      .setScrollFactor(0);
    this.fx = scene.add.graphics().setDepth(DEPTHS.ENEMIES - 1);
    for (const x of GATE_SITES) {
      scene.add.image(x, 34, ASSET_KEYS.S5_EMITTER).setDepth(DEPTHS.PLATFORMS);
      scene.add.image(x, 235, ASSET_KEYS.S5_EMITTER).setFlipY(true).setDepth(DEPTHS.PLATFORMS);
    }
    const plate = scene.add.rectangle(0, 0, 284, 22, 0x101722, 0.96).setStrokeStyle(1, 0xfbbf24);
    this.text = createPixelText(scene, 0, 0, '', 8, 0xfde68a).setOrigin(0.5);
    this.hint = scene.add
      .container(240, GAME_CONFIG.GROUND_Y + 16, [plate, this.text])
      .setScrollFactor(0)
      .setDepth(DEPTHS.FLOATING_TEXT - 1)
      .setVisible(false);
  }

  public update(now: number, player: Player, scroll: number) {
    const exterior = scroll > 2010 && scroll < 3020;
    this.frame.setAlpha(exterior ? 0.12 : 1);
    this.sky.setTint(
      scroll > 4050
        ? 0xff93af
        : scroll > 3020
          ? 0xffbbee
          : exterior
            ? 0xffffff
            : scroll > 1050
              ? 0xb2eeff
              : 0xd8caff,
    );
    const lights = this.lights.clear();
    for (let i = 0; i < 4; i++) {
      const x = ((i * 172 + 2000 - scroll * 0.37) % 688) - 104;
      const end = x + Math.sin(now / 1540 + i * 2) * 150;
      lights.fillStyle(0x85efff, 0.14).fillTriangle(x, 220, end - 35, 0, end + 35, 0);
      lights.fillStyle(0xf0ffff, 0.07).fillTriangle(x, 220, end - 16, 0, end + 16, 0);
    }
    const g = this.fx.clear();
    const body = player.body as Phaser.Physics.Arcade.Body;
    const flash = Math.floor(now / 65) % 2 ? 0xfef08a : 0xef4444;
    const jump = !touchControls.isTouchEnabled()
      ? 'ESPACIO'
      : controlScheme.get() === 'gestures'
        ? 'DESLIZA ARRIBA'
        : 'JUMP';
    let hint =
      player.x < 310
        ? jump + ' - SUBI A LA PASARELA'
        : player.x > 4090 && player.x < 4430
          ? 'NUCLEO ABIERTO - DISPARA x2'
          : '';
    GATE_SITES.forEach((x, i) => {
      if (x < scroll - 20 || x > scroll + 500) return;
      const phase = gateAt(now, i);
      if (phase !== this.states[i] && phase !== 'off') soundManager.playCitadel('gate');
      this.states[i] = phase;
      if (x - player.x > -16 && x - player.x < 120) {
        hint = phase === 'off' ? 'PASO LIBRE' : 'LASER - ESPERA EL CORTE';
      } else if (!i && player.x > x + 16 && player.x < 625) hint = 'DESTRUI LOS 4 NODOS - 1UP';
      if (phase === 'off') return;
      charge(g, x, 44, 7);
      if (phase === 'warn') {
        for (const dx of [-5, 5]) g.lineStyle(1, flash).lineBetween(x + dx, 44, x + dx, 230);
        g.lineStyle(1, 0xef4444, 0.7).lineBetween(x, 44, x, 230);
      } else {
        thermal(g, x, 44, x, 232);
        if (
          body.right > x - GATE.radius &&
          body.left < x + GATE.radius &&
          body.bottom > 44 &&
          body.top < 232
        )
          player.takeHit(now, x);
      }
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
        g.lineStyle(1, active ? 0xabffff : flash, 0.7).lineBetween(x, y, x + (active ? 30 : 9), y);
        g.lineBetween(x, y, x + 4, y - 3).lineBetween(x, y, x + 4, y + 3);
      }
    }
    this.wind = wind;
    this.hint.setVisible(!!hint && scroll < 4240);
    this.text.setText(hint);
  }
}
