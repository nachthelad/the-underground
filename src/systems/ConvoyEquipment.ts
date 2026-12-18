import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS as K } from '../config/assets';
import {
  CONVOY_BEACON_SCORE,
  CONVOY_BEACONS,
  CONVOY_FUEL_DRUM_BLAST,
  CONVOY_FUEL_DRUMS,
  CONVOY_STEAM_VALVE_TIMING,
} from '../config/convoy';
import { DEPTHS, GAME_CONFIG } from '../config/constants';
import { touchControls } from '../ui/TouchControls';
import { safePlay } from '../utils/spriteHelpers';
import { controlScheme } from './ControlScheme';
import { samplePassingPropX, steamValvePhase } from './convoyBossPattern';
import { ENEMY_RAIL_Y, type ConvoyDeck } from './convoyMotion';
import { throwMetal } from './MineDecor';
import { createPixelText } from './PixelFont';
import { soundManager } from './SoundManager';

const WIDTH = GAME_CONFIG.WIDTH;
const FLOOR = GAME_CONFIG.GROUND_Y;
const PROP_DEPTH = DEPTHS.CRATES;

export interface ConvoyEquipmentCallbacks {
  readonly text: (x: number, y: number, message: string, color: string) => void;
  readonly award: (points: number, extraLife: boolean) => void;
  readonly blastGuards: (
    x: number,
    y: number,
    radius: number,
    damage: number,
    bonusTag: string,
    bonusScore: number
  ) => number;
  readonly stunGuards: (x: number, y: number, radius: number, stunMs: number) => number;
  readonly extinguishDeckFire: (suppressMs: number) => boolean;
  readonly explode: (x: number, y: number, radius: number, heavy: boolean) => void;
  readonly emitSteam: (x: number, y: number, count: number) => void;
}

interface PassingBeacon {
  readonly id: number;
  readonly startX: number;
  readonly y: number;
  readonly speedPxPerSec: number;
  readonly spawnedAt: number;
  hp: number;
  hitFlashUntil: number;
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly light: Phaser.GameObjects.Image;
}

interface ActiveFuelDrum {
  readonly id: number;
  readonly mode: 'passing' | 'wagon';
  readonly startX: number;
  readonly speedPxPerSec: number;
  readonly spawnedAt: number;
  readonly deckOffsetX: number;
  readonly sprite: Phaser.GameObjects.Image;
  readonly light: Phaser.GameObjects.Image;
  readonly bogie?: Phaser.GameObjects.Image;
}

interface PassingSteamCart {
  readonly id: number;
  readonly startX: number;
  readonly speedPxPerSec: number;
  readonly spawnedAt: number;
  triggeredAt: number;
  nextSteamAt: number;
  readonly bogie: Phaser.GameObjects.Image;
  readonly closedSprite: Phaser.GameObjects.Image;
  readonly openSprite: Phaser.GameObjects.Image;
  readonly light: Phaser.GameObjects.Image;
}

/**
 * Interactive Stage 3 Convoy tactical equipment, optional 5 Signal Relays (1UP!),
 * shootable explosive fuel drums, passing pressurized steam-tank bogies (never fixed
 * floating on the moving track), and adaptive Neo Geo contextual hints in the bottom
 * 32px fascia (y = GROUND_Y + 16). Driven 100% by the pausable GameClock.
 */
export class ConvoyEquipment {
  private readonly spawnedBeaconIds = new Set<number>();
  private readonly spawnedDrumIds = new Set<number>();
  private beacons: PassingBeacon[] = [];
  private drums: ActiveFuelDrum[] = [];
  private steamCarts: PassingSteamCart[] = [];
  private beaconsDestroyed = 0;

  private nextSteamCartAt = Infinity;
  private nextBossDrumAt = Infinity;
  private dynamicPropId = 100;
  private boardingDrumSpawned = false;

  // Contextual Neo Geo hint plate in the dead 32px bottom fascia (y = GROUND_Y + 16)
  private readonly hint: Phaser.GameObjects.Container;
  private readonly hintTitle: Phaser.GameObjects.BitmapText;
  private readonly hintLabel: Phaser.GameObjects.BitmapText;
  private shownHints = new Set<string>();
  private hintHideAt = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly fx: ConvoyEquipmentCallbacks
  ) {
    const plate = scene.add
      .rectangle(0, 0, 316, 28, 0x101722, 0.96)
      .setStrokeStyle(1, 0xfbbf24);
    this.hintTitle = createPixelText(scene, 0, -6, '', 8, 0xfde68a).setOrigin(0.5);
    this.hintLabel = createPixelText(scene, 0, 6, '', 8, 0xe2e8f0).setOrigin(0.5);
    this.hint = scene.add
      .container(WIDTH / 2, FLOOR + 16, [plate, this.hintTitle, this.hintLabel])
      .setScrollFactor(0)
      .setDepth(DEPTHS.FLOATING_TEXT - 1)
      .setVisible(false);
  }

  public getBeaconsDestroyed(): number {
    return this.beaconsDestroyed;
  }

  public onSectorChanged(sector: 1 | 2 | 3, now: number): void {
    this.clearPassingProps();
    if (sector === 3 && !this.boardingDrumSpawned) {
      this.boardingDrumSpawned = true;
      this.spawnWagonFuelDrum(now, 74);
      this.nextSteamCartAt = now + 4_500;
    }
  }

  public onBossStarted(now: number): void {
    // Periodic passing steam-extinguisher & fuel bogies during Armored Locomotive fight
    this.nextSteamCartAt = now + 5_200;
    this.nextBossDrumAt = now + 11_500;
    // Hide bottom fascia hint immediately once Boss HP bar appears
    this.hint.setVisible(false);
    this.hintHideAt = 0;
  }

  public clearPassingProps(): void {
    for (const b of this.beacons) {
      b.sprite.destroy();
      b.light.destroy();
    }
    this.beacons = [];
    for (const d of this.drums) {
      d.sprite.destroy();
      d.light.destroy();
      d.bogie?.destroy();
    }
    this.drums = [];
    for (const c of this.steamCarts) {
      c.bogie.destroy();
      c.closedSprite.destroy();
      c.openSprite.destroy();
      c.light.destroy();
    }
    this.steamCarts = [];
  }

  private spawnBeacon(
    id: number,
    y: number,
    speedPxPerSec: number,
    hp: number,
    now: number
  ): void {
    const startX = WIDTH + 24;
    const sprite = this.scene.add
      .sprite(startX, y, K.CONVOY_SIGNAL_BEACON)
      .setDepth(PROP_DEPTH);
    safePlay(sprite, ANIM_KEYS.CONVOY_BEACON_PULSE);
    const light = this.scene.add
      .image(startX, y, K.CONVOY_GLOW)
      .setDisplaySize(54, 54)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffc43b)
      .setAlpha(0.5)
      .setDepth(PROP_DEPTH + 1);
    this.beacons.push({
      id,
      startX,
      y,
      speedPxPerSec,
      spawnedAt: now,
      hp,
      hitFlashUntil: 0,
      sprite,
      light,
    });
  }

  private spawnPassingFuelDrum(id: number, speedPxPerSec: number, now: number): void {
    const startX = WIDTH + 36;
    const railY = ENEMY_RAIL_Y;
    const bogie = this.scene.add
      .image(startX, railY, K.CONVOY_WAGON_GUARD)
      .setOrigin(0.5, 1)
      .setScale(0.46, 1)
      .setDepth(DEPTHS.PLATFORMS);
    const sprite = this.scene.add
      .image(startX, railY - 24, K.CONVOY_FUEL_DRUM)
      .setDepth(PROP_DEPTH);
    const light = this.scene.add
      .image(startX, railY - 26, K.CONVOY_GLOW)
      .setDisplaySize(40, 40)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xff5226)
      .setAlpha(0.44)
      .setDepth(PROP_DEPTH + 1);
    this.drums.push({
      id,
      mode: 'passing',
      startX,
      speedPxPerSec,
      spawnedAt: now,
      deckOffsetX: 0,
      sprite,
      light,
      bogie,
    });
  }

  private spawnWagonFuelDrum(now: number, offsetX: number): void {
    const sprite = this.scene.add
      .image(WIDTH + 40, ENEMY_RAIL_Y - 24, K.CONVOY_FUEL_DRUM)
      .setDepth(PROP_DEPTH);
    const light = this.scene.add
      .image(WIDTH + 40, ENEMY_RAIL_Y - 26, K.CONVOY_GLOW)
      .setDisplaySize(40, 40)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xff5226)
      .setAlpha(0.44)
      .setDepth(PROP_DEPTH + 1);
    this.drums.push({
      id: this.dynamicPropId++,
      mode: 'wagon',
      startX: WIDTH + 40,
      speedPxPerSec: 0,
      spawnedAt: now,
      deckOffsetX: offsetX,
      sprite,
      light,
    });
  }

  private spawnPassingSteamCart(now: number, speedPxPerSec = 54): void {
    const startX = WIDTH + 42;
    const railY = ENEMY_RAIL_Y;
    const bogie = this.scene.add
      .image(startX, railY, K.CONVOY_WAGON_GUARD)
      .setOrigin(0.5, 1)
      .setScale(0.54, 1)
      .setDepth(DEPTHS.PLATFORMS);
    const closedSprite = this.scene.add
      .image(startX, railY - 28, K.CONVOY_STEAM_VALVE)
      .setScale(0.84)
      .setDepth(PROP_DEPTH);
    const openSprite = this.scene.add
      .image(startX, railY - 28, K.CONVOY_STEAM_VALVE_OPEN)
      .setScale(0.84)
      .setDepth(PROP_DEPTH)
      .setVisible(false);
    const light = this.scene.add
      .image(startX, railY - 34, K.CONVOY_GLOW)
      .setDisplaySize(42, 42)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0x38bdf8)
      .setAlpha(0.44)
      .setDepth(PROP_DEPTH + 1);

    this.steamCarts.push({
      id: this.dynamicPropId++,
      startX,
      speedPxPerSec,
      spawnedAt: now,
      triggeredAt: -Infinity,
      nextSteamAt: 0,
      bogie,
      closedSprite,
      openSprite,
      light,
    });
  }

  public update(
    now: number,
    sector: 1 | 2 | 3,
    sectorElapsed: number,
    decks: readonly ConvoyDeck[],
    trackElevY: number,
    boss: boolean,
    bossHpVisible: boolean
  ): void {
    const enemyOffset = Math.round(trackElevY * 0.65);

    // 1. Spawn scheduled optional Signal Relays (5 across Sectors 1 & 2)
    if (sector === 1 || sector === 2) {
      for (const spec of CONVOY_BEACONS) {
        if (
          spec.sector === sector &&
          !this.spawnedBeaconIds.has(spec.id) &&
          sectorElapsed >= spec.triggerAtMs
        ) {
          this.spawnedBeaconIds.add(spec.id);
          this.spawnBeacon(spec.id, spec.y, spec.speedPxPerSec, spec.hp, now);
        }
      }

      // 2. Spawn scheduled shootable Fuel Drums on passing upper cargo bogies
      for (const spec of CONVOY_FUEL_DRUMS) {
        if (
          spec.sector === sector &&
          !this.spawnedDrumIds.has(spec.id) &&
          sectorElapsed >= spec.triggerAtMs
        ) {
          this.spawnedDrumIds.add(spec.id);
          this.spawnPassingFuelDrum(spec.id, spec.speedPxPerSec, now);
        }
      }
    }

    // Periodic passing pressurized steam-tank & fuel bogies during Sector 3 & Boss fight
    if ((sector === 3 || boss) && now >= this.nextSteamCartAt) {
      this.nextSteamCartAt = now + CONVOY_STEAM_VALVE_TIMING.rechargeMs;
      this.spawnPassingSteamCart(now, boss ? 52 : 58);
    }
    if (boss && now >= this.nextBossDrumAt) {
      this.nextBossDrumAt = now + 15_000;
      this.spawnPassingFuelDrum(this.dynamicPropId++, 58, now);
    }

    // 3. Advance passing Signal Relays deterministically from GameClock
    this.beacons = this.beacons.filter((b) => {
      const x = samplePassingPropX(b.startX, b.speedPxPerSec, now - b.spawnedAt);
      if (x < -36) {
        b.sprite.destroy();
        b.light.destroy();
        return false;
      }
      const by = b.y + Math.round(trackElevY * 0.45);
      b.sprite.setPosition(Math.round(x), by);
      b.light
        .setPosition(Math.round(x), by)
        .setAlpha(0.36 + 0.24 * Math.sin(now / 130 + b.id));
      if (now < b.hitFlashUntil) {
        b.sprite.setTintFill(0xffffff);
      } else {
        b.sprite.clearTint();
      }
      return true;
    });

    // 4. Advance Fuel Drums (passing bogies or riding on the rescue wagon)
    const rescueDeck = decks.find((d) => d.id === 'rescue');
    this.drums = this.drums.filter((d) => {
      if (d.mode === 'wagon') {
        if (!rescueDeck) return true;
        const dx = rescueDeck.x + d.deckOffsetX;
        const dy = rescueDeck.y - 14;
        const vis = dx < WIDTH + 12 && dx > -24;
        d.sprite.setPosition(Math.round(dx), Math.round(dy)).setVisible(vis);
        d.light
          .setPosition(Math.round(dx), Math.round(dy - 2))
          .setAlpha(0.35 + 0.24 * Math.sin(now / 110))
          .setVisible(vis);
        return true;
      }

      const x = samplePassingPropX(d.startX, d.speedPxPerSec, now - d.spawnedAt);
      if (x < -48) {
        d.sprite.destroy();
        d.light.destroy();
        d.bogie?.destroy();
        return false;
      }
      const railY = ENEMY_RAIL_Y + enemyOffset;
      d.bogie?.setPosition(Math.round(x), railY);
      d.sprite.setPosition(Math.round(x), railY - 24);
      d.light
        .setPosition(Math.round(x), railY - 26)
        .setAlpha(0.35 + 0.24 * Math.sin(now / 115 + d.id));
      return true;
    });

    // 5. Advance passing pressurized Steam Extinguisher bogies
    this.steamCarts = this.steamCarts.filter((c) => {
      const x = samplePassingPropX(c.startX, c.speedPxPerSec, now - c.spawnedAt);
      if (x < -54) {
        c.bogie.destroy();
        c.closedSprite.destroy();
        c.openSprite.destroy();
        c.light.destroy();
        return false;
      }
      const railY = ENEMY_RAIL_Y + enemyOffset;
      const cy = railY - 28;
      const phase = steamValvePhase(now - c.triggeredAt);

      c.bogie.setPosition(Math.round(x), railY);
      c.closedSprite.setPosition(Math.round(x), cy).setVisible(phase === 'ready');
      c.openSprite.setPosition(Math.round(x), cy).setVisible(phase !== 'ready');
      c.light
        .setPosition(Math.round(x), cy - 6)
        .setVisible(phase === 'ready')
        .setAlpha(0.36 + 0.22 * Math.sin(now / 135 + c.id));

      if (phase === 'venting' && now >= c.nextSteamAt) {
        c.nextSteamAt = now + 95;
        this.fx.emitSteam(Math.round(x) + 18, cy - 2, 3);
      }
      return true;
    });

    // 6. Contextual bottom-fascia Neo Geo hints (hidden immediately when Boss HP bar is visible)
    this.updateHints(now, sector, sectorElapsed, bossHpVisible);
  }

  /**
   * Checks a player projectile segment against active beacons, fuel drums, and steam bogies.
   * Returns true if the shot hit an equipment target.
   */
  public hitByShot(
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    damage: number,
    now: number
  ): boolean {
    const minX = Math.min(prevX, x);
    const maxX = Math.max(prevX, x);
    const minY = Math.min(prevY, y);
    const maxY = Math.max(prevY, y);

    // 1. Signal Relays (5 optional -> 1UP!)
    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      if (
        maxX >= b.sprite.x - 16 &&
        minX <= b.sprite.x + 16 &&
        maxY >= b.sprite.y - 18 &&
        minY <= b.sprite.y + 18
      ) {
        this.damageBeacon(i, damage, now);
        return true;
      }
    }

    // 2. Explosive Fuel Drums
    for (let i = 0; i < this.drums.length; i++) {
      const d = this.drums[i];
      if (!d.sprite.visible) continue;
      if (
        maxX >= d.sprite.x - 13 &&
        minX <= d.sprite.x + 13 &&
        maxY >= d.sprite.y - 15 &&
        minY <= d.sprite.y + 15
      ) {
        this.detonateFuelDrum(i);
        return true;
      }
    }

    // 3. Passing Pressurized Steam Extinguisher Bogies
    for (const c of this.steamCarts) {
      if (!c.closedSprite.visible) continue;
      const vx = c.closedSprite.x;
      const vy = c.closedSprite.y;
      if (maxX >= vx - 16 && minX <= vx + 16 && maxY >= vy - 18 && minY <= vy + 18) {
        this.triggerSteamCart(c, now);
        return true;
      }
    }

    return false;
  }

  /**
   * Area blast check (rockets / grenades) against beacons, fuel drums, and steam bogies.
   */
  public blast(x: number, y: number, radius: number, damage: number, now: number): void {
    for (let i = this.beacons.length - 1; i >= 0; i--) {
      const b = this.beacons[i];
      if (Phaser.Math.Distance.Between(x, y, b.sprite.x, b.sprite.y) <= radius + 16) {
        this.damageBeacon(i, damage, now);
      }
    }
    for (let i = this.drums.length - 1; i >= 0; i--) {
      const d = this.drums[i];
      if (
        d.sprite.visible &&
        Phaser.Math.Distance.Between(x, y, d.sprite.x, d.sprite.y) <= radius + 14
      ) {
        this.detonateFuelDrum(i);
      }
    }
    for (const c of this.steamCarts) {
      if (
        c.closedSprite.visible &&
        Phaser.Math.Distance.Between(x, y, c.closedSprite.x, c.closedSprite.y) <= radius + 16
      ) {
        this.triggerSteamCart(c, now);
      }
    }
  }

  private damageBeacon(index: number, damage: number, now: number): void {
    const b = this.beacons[index];
    b.hp -= damage;
    if (b.hp > 0) {
      b.hitFlashUntil = now + 70;
      soundManager.playShieldBlock();
      return;
    }

    const bx = b.sprite.x;
    const by = b.sprite.y;
    throwMetal(this.scene, bx, by, 4);
    this.fx.explode(bx, by, 26, false);
    b.sprite.destroy();
    b.light.destroy();
    this.beacons.splice(index, 1);

    this.beaconsDestroyed += 1;
    const total = CONVOY_BEACONS.length;
    const complete = this.beaconsDestroyed === total;
    this.fx.award(CONVOY_BEACON_SCORE, complete);
    soundManager.playConvoy('coupling');
    this.fx.text(
      bx,
      by - 14,
      complete
        ? `${total}/${total}  1UP!`
        : `BALIZA ${this.beaconsDestroyed}/${total}  +${CONVOY_BEACON_SCORE}`,
      complete ? '#4ade80' : '#ffe071'
    );
    if (complete) soundManager.playExtraLife();
  }

  private detonateFuelDrum(index: number): void {
    const d = this.drums[index];
    const dx = d.sprite.x;
    const dy = d.sprite.y;
    throwMetal(this.scene, dx, dy, 5);
    d.sprite.destroy();
    d.light.destroy();
    d.bogie?.destroy();
    this.drums.splice(index, 1);

    this.fx.explode(dx, dy, 52, true);
    const hits = this.fx.blastGuards(
      dx,
      dy,
      CONVOY_FUEL_DRUM_BLAST.radius,
      CONVOY_FUEL_DRUM_BLAST.damage,
      'COMBUSTIBLE',
      CONVOY_FUEL_DRUM_BLAST.bonusScore
    );
    const snuffed = this.fx.extinguishDeckFire(1_800);
    if (snuffed) {
      this.fx.text(dx, dy - 26, 'FUEGO APAGADO!', '#67e8f9');
    } else if (hits === 0) {
      this.fx.award(100, false);
      this.fx.text(dx, dy - 18, 'DETONACION +100', '#fb923c');
    }
  }

  private triggerSteamCart(cart: PassingSteamCart, now: number): void {
    cart.triggeredAt = now;
    cart.nextSteamAt = now;
    const vx = cart.closedSprite.x;
    const vy = cart.closedSprite.y;

    soundManager.playConvoy('steam');
    this.fx.emitSteam(vx + 20, vy - 2, 10);
    const snuffed = this.fx.extinguishDeckFire(CONVOY_STEAM_VALVE_TIMING.suppressFireMs);
    const stunned = this.fx.stunGuards(
      vx,
      vy + 8,
      CONVOY_STEAM_VALVE_TIMING.stunRadius,
      CONVOY_STEAM_VALVE_TIMING.stunMs
    );
    this.fx.award(CONVOY_STEAM_VALVE_TIMING.score, false);
    this.fx.text(
      vx,
      vy - 24,
      snuffed
        ? 'VAPOR - FUEGO APAGADO +150'
        : stunned > 0
          ? 'VAPOR - ATURDIDOS +150'
          : 'VAPOR ACTIVO +150',
      '#67e8f9'
    );
  }

  private updateHints(
    now: number,
    sector: 1 | 2 | 3,
    sectorElapsed: number,
    bossHpVisible: boolean
  ): void {
    if (bossHpVisible) {
      this.hint.setVisible(false);
      return;
    }

    const touch = touchControls.isTouchEnabled();
    const scheme = controlScheme.get();
    const shootCue = !touch
      ? 'DISPARA (J)'
      : scheme === 'gestures'
        ? 'TOCA PARA DISPARAR'
        : 'DISPARA';
    const jumpCue = !touch
      ? 'SALTA (K)'
      : scheme === 'gestures'
        ? 'DESLIZA ARRIBA'
        : 'SALTA';
    const dropCue = !touch ? 'ABAJO+SALTO' : 'ABAJO+SALTO';

    if (sector === 1 && sectorElapsed >= 2_600 && !this.shownHints.has('beacons')) {
      this.showHint(
        now,
        'beacons',
        'BALIZAS DE SENAL DORADAS',
        'DESTRUI LAS 5 BALIZAS PARA GANAR 1UP'
      );
    } else if (sector === 1 && sectorElapsed >= 7_200 && !this.shownHints.has('drums')) {
      this.showHint(
        now,
        'drums',
        'BARRIL DE COMBUSTIBLE',
        `${shootCue} PARA DETONAR ESCUADRAS`
      );
    } else if (sector === 3 && sectorElapsed >= 400 && !this.shownHints.has('boarding')) {
      this.showHint(
        now,
        'boarding',
        'CONVOY ALCANZADO',
        `${jumpCue} ABORDAR  -  ${dropCue} BAJAR`
      );
    } else if (sector === 3 && sectorElapsed >= 4_500 && !this.shownHints.has('valve')) {
      this.showHint(
        now,
        'valve',
        'TANQUE DE VAPOR EN VIA',
        `${shootCue} PARA APAGAR FUEGO Y ATURDIR`
      );
    }

    this.hint.setVisible(now < this.hintHideAt);
  }

  private showHint(now: number, id: string, title: string, label: string): void {
    this.shownHints.add(id);
    this.hintTitle.setText(title);
    this.hintLabel.setText(label);
    this.hintHideAt = now + 3_400;
  }
}
