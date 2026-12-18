import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS as K } from '../config/assets';
import { DEPTHS, GAME_CONFIG } from '../config/constants';
import {
  FOUNDRY_CONDENSERS,
  FOUNDRY_CRUCIBLES,
  FOUNDRY_CRYO_VALVES,
} from '../config/foundry';
import type { Enemy } from '../entities/Enemy';
import { MechWalker } from '../entities/MechWalker';
import { Projectile } from '../entities/Projectile';
import { touchControls } from '../ui/TouchControls';
import { safePlay } from '../utils/spriteHelpers';
import { controlScheme } from './ControlScheme';
import {
  CRUCIBLE_TIMING,
  CRYO_TIMING,
  cruciblePhase,
  crucibleStreamBottom,
  crucibleTiltAngle,
  crucibleX,
} from './foundryMath';
import { throwMetal } from './MineDecor';
import { createPixelText } from './PixelFont';
import { soundManager } from './SoundManager';

const FLOOR = GAME_CONFIG.GROUND_Y;
const PROP_DEPTH = DEPTHS.CRATES;

type Image = Phaser.GameObjects.Image;

interface ShootableTarget {
  sprite: Image;
  light: Image;
  hp: number;
  onBreak: () => void;
}

export interface FoundryEquipmentCallbacks {
  text: (x: number, y: number, message: string, color: string) => void;
  award: (points: number, life: boolean) => void;
  blast: (x: number, y: number, radius: number, damage: number) => void;
  puff: (x: number, y: number) => void;
  enemies: () => Enemy[];
  coolGeysers: (originX: number, radius: number, untilMs: number) => number;
}

/**
 * Interactive Stage 2 foundry machinery, optional condensers (5 -> 1UP!),
 * shootable slag crucibles, cryogenic coolant valves, and contextual hints.
 * Driven 100% by the pausable GameClock.
 */
export class FoundryEquipment {
  private readonly targets: ShootableTarget[] = [];
  private readonly updates: ((now: number) => void)[] = [];
  private readonly cryoMist: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly slagSparks: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly hint: Phaser.GameObjects.Container;
  private readonly hintTitle: Phaser.GameObjects.BitmapText;
  private readonly hintLabel: Phaser.GameObjects.BitmapText;

  private now = 0;
  private condensersDestroyed = 0;
  private nextHintIndex = 0;
  private hintHideAt = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly fx: FoundryEquipmentCallbacks
  ) {
    this.cryoMist = scene.add
      .particles(0, 0, K.FOUNDRY_CRYO_MIST, {
        emitting: false,
        speedX: { min: 70, max: 210 },
        speedY: { min: -75, max: 18 },
        scale: { start: 0.45, end: 1.75 },
        alpha: { start: 0.92, end: 0 },
        lifespan: 760,
        maxParticles: 64,
      })
      .setDepth(DEPTHS.ENEMIES + 2);

    this.slagSparks = scene.add
      .particles(0, 0, K.FOUNDRY_EMBER, {
        emitting: false,
        speedX: { min: -95, max: 95 },
        speedY: { min: -165, max: -45 },
        gravityY: 420,
        scale: { start: 1.25, end: 0.35 },
        alpha: { start: 1, end: 0 },
        lifespan: 520,
        maxParticles: 54,
      })
      .setDepth(DEPTHS.FX);

    // 5 optional Thermal Condensers (Núcleos Térmicos -> 1UP!)
    for (const [x, y] of FOUNDRY_CONDENSERS) {
      scene.add
        .tileSprite(x, y + 19, 46, 6, K.FOUNDRY_RAIL)
        .setDepth(PROP_DEPTH - 2);
      for (const dx of [-13, 13]) {
        this.addChain(x + dx, y - 18);
      }
      this.addTarget(x, y, K.FOUNDRY_CONDENSER, 2, 0xffc83b, () => {
        this.condensersDestroyed += 1;
        const total = FOUNDRY_CONDENSERS.length;
        const complete = this.condensersDestroyed === total;
        this.fx.award(300, complete);
        soundManager.playFoundry('condenser');
        this.fx.text(
          x,
          y - 14,
          complete
            ? `${total}/${total}  1UP!`
            : `NUCLEO ${this.condensersDestroyed}/${total}  +300`,
          complete ? '#4ade80' : '#ffe071'
        );
        if (complete) soundManager.playExtraLife();
      });
    }

    // 3 shootable overhead molten slag crucibles
    for (const crucible of FOUNDRY_CRUCIBLES) {
      this.createCrucible(crucible.x, crucible.travel);
    }

    // 5 shootable cryogenic coolant valves
    for (const valve of FOUNDRY_CRYO_VALVES) {
      this.createCryoValve(valve.x, valve.radius);
    }

    // Contextual Neo Geo hint plate in the dead 32px fascia (y = GROUND_Y + 16)
    const plate = scene.add
      .rectangle(0, 0, 294, 28, 0x101722, 0.96)
      .setStrokeStyle(1, 0xfbbf24);
    this.hintTitle = createPixelText(scene, 0, -6, '', 8, 0xfde68a).setOrigin(0.5);
    this.hintLabel = createPixelText(scene, 0, 6, '', 8, 0xe2e8f0).setOrigin(0.5);
    this.hint = scene.add
      .container(GAME_CONFIG.WIDTH / 2, FLOOR + 16, [plate, this.hintTitle, this.hintLabel])
      .setScrollFactor(0)
      .setDepth(DEPTHS.FLOATING_TEXT - 1)
      .setVisible(false);
  }

  private addChain(x: number, bottomY: number): Phaser.GameObjects.TileSprite {
    return this.scene.add
      .tileSprite(x, 14, 8, Math.max(8, bottomY - 14), K.FOUNDRY_CHAIN)
      .setOrigin(0.5, 0)
      .setDepth(PROP_DEPTH - 3);
  }

  private addTarget(
    x: number,
    y: number,
    textureKey: string,
    hp: number,
    glowTint: number,
    onBreak: () => void
  ): ShootableTarget {
    const sprite = this.scene.add.image(x, y, textureKey).setDepth(PROP_DEPTH);
    const light = this.scene.add
      .image(x, y - 4, K.FOUNDRY_GLOW)
      .setScale(0.52)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(glowTint)
      .setDepth(PROP_DEPTH + 1);
    const target: ShootableTarget = { sprite, light, hp, onBreak };
    this.targets.push(target);
    return target;
  }

  private damageTarget(target: ShootableTarget, amount: number): void {
    if (target.hp <= 0) return;
    const { sprite, light } = target;
    const { x, y } = sprite;
    target.hp -= amount;
    if (target.hp > 0) {
      sprite.setTintFill(0xffffff);
      this.scene.time.delayedCall(60, () => {
        if (sprite.active) sprite.clearTint();
      });
      soundManager.playShieldBlock();
      return;
    }
    throwMetal(this.scene, x, y, 4);
    this.fx.puff(x, y);
    light.destroy();
    sprite.destroy();
    target.onBreak();
  }

  public blast(x: number, y: number, radius: number, damage: number): void {
    for (const target of this.targets) {
      if (
        target.hp > 0 &&
        Math.hypot(target.sprite.x - x, target.sprite.y - y) <= radius + 16
      ) {
        this.damageTarget(target, damage);
      }
    }
  }

  public update(
    now: number,
    playerX: number,
    shots: Phaser.Physics.Arcade.Group
  ): void {
    this.now = now;
    this.updateHints(now, playerX);

    for (const tick of this.updates) {
      tick(now);
    }

    for (const target of this.targets) {
      const { sprite, light } = target;
      if (!sprite.active || Math.abs(sprite.x - playerX) > 480) continue;
      light.alpha = 0.34 + 0.24 * Math.sin(now / 135);

      for (const shot of shots.getChildren() as Projectile[]) {
        if (!shot.active || shot.hasHit(sprite)) continue;
        const body = shot.body as Phaser.Physics.Arcade.Body;
        const halfW = sprite.width / 2 - 1;
        const halfH = sprite.height / 2 - 1;
        if (
          body.right < sprite.x - halfW ||
          body.left > sprite.x + halfW ||
          body.bottom < sprite.y - halfH ||
          body.top > sprite.y + halfH
        ) {
          continue;
        }
        shot.markHit(sprite);
        if (!shot.piercing) shot.deactivate();
        if (shot.explosiveRadius > 0) {
          this.fx.blast(shot.x, shot.y, shot.explosiveRadius, shot.damage);
        } else {
          this.damageTarget(target, shot.damage);
        }
        if (!sprite.active) break;
      }
    }
  }

  private updateHints(now: number, playerX: number): void {
    // Hide hints inside Vulcan-02's boss chamber where the Boss HP bar occupies the bottom fascia
    if (playerX >= 4320) {
      this.hint.setVisible(false);
      return;
    }

    const touch = touchControls.isTouchEnabled();
    const shootCue = !touch
      ? 'DISPARA (J)'
      : controlScheme.get() === 'gestures'
        ? 'TOCA PARA DISPARAR'
        : 'DISPARA';

    if (this.nextHintIndex === 0 && playerX >= 80) {
      this.showHint(
        now,
        'VALVULA CRIOGENICA AZUL',
        `${shootCue} PARA ENFRIAR LOS GEISERES`
      );
    } else if (this.nextHintIndex === 1 && playerX >= 740) {
      this.showHint(
        now,
        'NUCLEOS TERMICOS DORADOS',
        'DESTRUI LOS 5 NUCLEOS PARA GANAR 1UP'
      );
    } else if (this.nextHintIndex === 2 && playerX >= 1880) {
      this.showHint(
        now,
        'CRISOL DE ESCORIA COLGANTE',
        `${shootCue} AL SEGURO ROJO SOBRE ENEMIGOS`
      );
    } else if (this.nextHintIndex === 3 && playerX >= 4040) {
      this.showHint(
        now,
        'VULCAN-02 - REACTOR CENTRAL',
        'APUNTA AL NUCLEO BRILLANTE PARA CRITICO x2'
      );
    }

    this.hint.setVisible(now < this.hintHideAt);
  }

  private showHint(now: number, title: string, label: string): void {
    this.hintTitle.setText(title);
    this.hintLabel.setText(label);
    this.hintHideAt = now + 3200;
    this.nextHintIndex += 1;
  }

  private strikeEnemiesInRect(
    left: number,
    top: number,
    width: number,
    height: number,
    damage: number,
    alreadyHit: Set<Enemy>
  ): void {
    for (const enemy of [...this.fx.enemies()]) {
      if (!enemy.active || enemy.getIsDead() || alreadyHit.has(enemy)) continue;
      const b = enemy.body as Phaser.Physics.Arcade.Body | null;
      if (!b) continue;
      if (
        b.right < left ||
        b.left > left + width ||
        b.bottom < top ||
        b.top > top + height
      ) {
        continue;
      }
      alreadyHit.add(enemy);
      const result = enemy.takeDamage(damage, {
        kind: 'explosion',
        hitX: left + width / 2,
        hitY: top + height / 2,
      });
      if (result === 'damaged' && enemy instanceof MechWalker) {
        enemy.stun(this.now);
        this.fx.text(enemy.x, enemy.y - 78, 'ATURDIDO x2', '#67e8f9');
      }
      if (result === 'killed') {
        this.fx.award(250, false);
        this.fx.text(enemy.x, enemy.y - 26, 'FUNDIDO +250', '#ffe169');
      }
    }
  }

  private createCrucible(centerX: number, travel: number): void {
    const add = this.scene.add;
    const railY = 30;
    const ladleY = 96;
    const latchY = 66;

    add
      .tileSprite(centerX, railY, travel * 2 + 84, 16, K.FOUNDRY_RAIL)
      .setDepth(PROP_DEPTH - 4);
    const trolley = add
      .image(centerX, railY + 6, K.FOUNDRY_CAP)
      .setScale(1.15)
      .setDepth(PROP_DEPTH - 2);
    const chain = this.addChain(centerX, ladleY - 12);
    const ladle = add
      .image(centerX, ladleY, K.FOUNDRY_CRUCIBLE)
      .setDepth(PROP_DEPTH - 1);
    const pour = add
      .sprite(centerX - 10, CRUCIBLE_TIMING.originY, K.FOUNDRY_SLAG_POUR)
      .setOrigin(0.5, 0)
      .setDisplaySize(CRUCIBLE_TIMING.streamWidth, FLOOR - CRUCIBLE_TIMING.originY)
      .setDepth(DEPTHS.ENEMIES + 1)
      .setVisible(false);

    let triggeredAt = -1;
    let lockedX = centerX;
    let pourStarted = false;
    let nextSparkAt = 0;
    const hitEnemies = new Set<Enemy>();

    const latch = this.addTarget(
      centerX,
      latchY,
      K.FOUNDRY_CRUCIBLE_LATCH,
      1,
      0xff381c,
      () => {
        triggeredAt = this.now;
        lockedX = ladle.x;
        soundManager.playFoundry('hydraulic');
        this.fx.text(lockedX, latchY - 14, 'DESCARGA!', '#fb923c');
      }
    );

    this.updates.push((now) => {
      if (triggeredAt < 0) {
        const x = crucibleX(centerX, travel, now);
        trolley.x = chain.x = ladle.x = latch.sprite.x = latch.light.x = x;
        return;
      }

      const elapsed = now - triggeredAt;
      const phase = cruciblePhase(elapsed);
      ladle.setRotation(-crucibleTiltAngle(elapsed));

      if (phase === 'tilting') {
        if (now >= nextSparkAt) {
          nextSparkAt = now + 90;
          this.slagSparks.emitParticleAt(lockedX - 12, ladleY + 8, 3);
        }
        return;
      }

      if (phase === 'pouring') {
        if (!pourStarted) {
          pourStarted = true;
          ladle.setTexture(K.FOUNDRY_CRUCIBLE_TIPPED).setRotation(0);
          pour.setPosition(lockedX - 10, CRUCIBLE_TIMING.originY).setVisible(true);
          safePlay(pour, ANIM_KEYS.FOUNDRY_SLAG_POUR);
          soundManager.playFoundry('slag');
          this.scene.cameras.main.shake(180, 0.007);
        }

        const bottomY = crucibleStreamBottom(CRUCIBLE_TIMING.originY, elapsed, FLOOR);
        const visibleH = Math.max(4, bottomY - CRUCIBLE_TIMING.originY);
        const cropH = Math.round((visibleH / (FLOOR - CRUCIBLE_TIMING.originY)) * 112);
        pour.setCrop(0, 0, 32, Math.max(2, Math.min(112, cropH)));

        const streamLeft = lockedX - 10 - CRUCIBLE_TIMING.streamWidth / 2;
        this.strikeEnemiesInRect(
          streamLeft,
          CRUCIBLE_TIMING.originY,
          CRUCIBLE_TIMING.streamWidth,
          visibleH,
          12,
          hitEnemies
        );

        if (now >= nextSparkAt) {
          nextSparkAt = now + 70;
          this.slagSparks.emitParticleAt(lockedX - 10, bottomY - 2, 4);
        }
        return;
      }

      // Spent
      if (pour.visible) {
        pour.setVisible(false);
        ladle.setTexture(K.FOUNDRY_CRUCIBLE).setTint(0x7c6a66).setRotation(0);
      }
    });
  }

  private createCryoValve(x: number, radius: number): void {
    const y = FLOOR - 32;
    let ventedAt = -1;
    let nextMistAt = 0;

    // Persistent valve hull that remains visible in its frosted open state after being shot
    const openShell = this.scene.add
      .image(x, y, K.FOUNDRY_CRYO_VALVE_OPEN)
      .setDepth(PROP_DEPTH - 1)
      .setVisible(false);

    const target = this.addTarget(
      x,
      y,
      K.FOUNDRY_CRYO_VALVE,
      1,
      0x38bdf8,
      () => {
        ventedAt = this.now;
        openShell.setVisible(true);
        soundManager.playFoundry('cryo');
        this.cryoMist.emitParticleAt(x + 12, y - 4, 16);
        const cooledCount = this.fx.coolGeysers(
          x,
          radius,
          this.now + CRYO_TIMING.suppressMs
        );
        this.fx.award(150, false);
        this.fx.text(
          x,
          y - 26,
          cooledCount > 0 ? 'GEISERES ENFRIADOS +150' : 'CRIO-VENT +150',
          '#67e8f9'
        );
      }
    );
    target.light.y = y - 6;

    this.updates.push((now) => {
      if (ventedAt < 0) return;
      const elapsed = now - ventedAt;
      if (elapsed > CRYO_TIMING.ventMs) return;
      if (now >= nextMistAt) {
        nextMistAt = now + 95;
        this.cryoMist.emitParticleAt(x + 10, y - 6, 4);
      }
    });
  }
}
