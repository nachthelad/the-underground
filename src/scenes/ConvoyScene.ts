import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS, getPlayerAnimKey, type PlayerAnimState } from '../config/assets';
import { DEFAULT_CHARACTER_ID, getCharacterConfig, getCharacterWeaponSheetKey, type CharacterId } from '../config/characters';
import { ALLY_CONFIG, GAME_CONFIG, HUD_EVENTS, PLAYER_CONFIG, SCENE_KEYS, TEXTURE_KEYS } from '../config/constants';
import type { CarryOverState } from '../config/levels';
import { WEAPONS, type BossHpSnapshot, type HudSnapshot, type VictorySceneData } from '../config/weapons';
import { AllyNpc } from '../entities/AllyNpc';
import { ConvoyCombat, type ConvoyEvent } from '../systems/convoyCombat';
import { CONVOY_APPROACH_MS, CONVOY_RAIL_Y, getBoardingTarget, getConvoyDecks, getLandingDeck, type ConvoyDeck, type ConvoyDeckId } from '../systems/convoyMotion';
import { GameClock } from '../systems/GameClock';
import { highScoreManager } from '../systems/HighScoreManager';
import { inputManager } from '../systems/InputManager';
import { createPixelText } from '../systems/PixelFont';
import { resolveRunMode, submitScoreForMode } from '../systems/runMode';
import { soundManager } from '../systems/SoundManager';
import { computeTimeBonus, getElapsedSeconds } from '../systems/stageTime';
import { createWeaponInventory, depleteActiveWeapon, pickUpWeapon, type WeaponInventory } from '../systems/weaponStash';
import { touchControls } from '../ui/TouchControls';
import { safePlay } from '../utils/spriteHelpers';

export const CONVOY_SCENE_KEY = 'ConvoyScene';
export interface ConvoySceneInitData {
  characterId?: CharacterId;
  carryOverState?: CarryOverState;
  practice?: boolean;
}

const WIDTH = GAME_CONFIG.WIDTH;
const HEIGHT = GAME_CONFIG.HEIGHT;
const BOSS_NAME = 'LOCOMOTORA BLINDADA';
const CORE_X = 380;
const CORE_Y = CONVOY_RAIL_Y - 41;
const ASSETS = {
  far: 'far.png',
  near: 'near.png',
  home: 'player_cart.png',
  rescue: 'wagon_rescue.png',
  guard: 'wagon_guard.png',
  locomotive: 'locomotive_closed.png',
  open: 'locomotive.png',
  air: 'jet_trooper.png',
} as const;
type Art = keyof typeof ASSETS;
const assetKey = (name: Art): string => 'convoy_' + name;
type Spawn = Extract<ConvoyEvent, { type: 'spawn' }>;
type Hazard = Extract<ConvoyEvent, { kind: 'bomb' | 'sweep' }>;
interface Guard {
  kind: Spawn['kind'];
  sprite: Phaser.GameObjects.Sprite;
  hp: number;
  nextShot: number;
  retireAt: number;
  side: Spawn['side'];
  offset: number;
}
interface Shot {
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  expires: number;
  damage: number;
  radius: number;
  hostile: boolean;
  grenade?: boolean;
}

export class ConvoyScene extends Phaser.Scene {
  private settings: ConvoySceneInitData = {};
  private readonly clock = new GameClock();
  private combat!: ConvoyCombat;
  private decks!: ConvoyDeck[];
  private inventory!: WeaponInventory;
  private char = getCharacterConfig(DEFAULT_CHARACTER_ID);
  private deck: ConvoyDeckId = 'home';
  private boarding: ConvoyDeckId | null = null;
  private grounded = true;
  private crouched = false;
  private guideJump = false;
  private playerX = 95;
  private playerY = 210;
  private playerVY = 0;
  private facing: -1 | 1 = 1;
  private protectedUntil = 0;
  private nextShot = 0;
  private firingUntil = 0;
  private bombs = 0;
  private lives: number = PLAYER_CONFIG.INITIAL_LIVES;
  private credits: number = GAME_CONFIG.INITIAL_CREDITS;
  private score = 0;
  private startScore = 0;
  private killsScore = 0;
  private killsCount = 0;
  private otherScore = 0;
  private rescued = 0;
  private lastSeconds = -1;
  private state: 'play' | 'continue' | 'over' | 'win' = 'play';
  private manualPause = false;
  private portraitPause = false;
  private boss = false;
  private openVisual = false;
  private captive: AllyNpc | null = null;
  private guards: Guard[] = [];
  private shots: Shot[] = [];
  private warnings = new Map<number, Hazard & { floor: number }>();
  private far!: Phaser.GameObjects.TileSprite;
  private near!: Phaser.GameObjects.TileSprite;
  private carts!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private cartArt = new Map<Art, Phaser.GameObjects.Image>();
  private hero!: Phaser.GameObjects.Sprite;
  private hint!: Phaser.GameObjects.BitmapText;
  private banner!: Phaser.GameObjects.Rectangle;
  private notice!: Phaser.GameObjects.BitmapText;
  private noticeUntil = 0;

  constructor() {
    super(CONVOY_SCENE_KEY);
  }

  public init(data: ConvoySceneInitData = {}): void {
    this.settings = { ...data, carryOverState: data.carryOverState ? { ...data.carryOverState } : undefined };
  }

  public preload(): void {
    for (const [name, file] of Object.entries(ASSETS) as [Art, string][]) {
      const key = assetKey(name);
      if (!this.textures.exists(key)) this.load.image(key, `assets/convoy/${file}`);
    }
  }

  public create(): void {
    const carry = this.settings.carryOverState;
    this.char = getCharacterConfig(this.settings.characterId ?? carry?.characterId);
    this.clock.reset();
    this.combat = new ConvoyCombat();
    this.decks = getConvoyDecks(0, false);
    this.inventory = createWeaponInventory({ id: carry?.weaponId ?? 'PISTOL', ammo: carry?.ammo ?? null });
    this.inventory.stash = (carry?.weaponStash ?? []).map((slot) => ({ ...slot }));
    this.lives = carry?.lives ?? PLAYER_CONFIG.INITIAL_LIVES;
    this.credits = carry?.credits ?? GAME_CONFIG.INITIAL_CREDITS;
    this.rescued = carry?.rescuedAllies ?? 0;
    this.startScore = carry?.score ?? 0;
    this.score = this.startScore;
    this.bombs = carry?.bombs ?? PLAYER_CONFIG.INITIAL_BOMBS;
    this.otherScore = 0;
    this.killsScore = 0;
    this.killsCount = 0;
    this.lastSeconds = -1;
    this.nextShot = 0;
    this.firingUntil = 0;
    this.noticeUntil = 0;
    this.manualPause = false;
    this.portraitPause = false;
    this.boss = false;
    this.openVisual = false;
    this.state = 'play';
    this.facing = 1;
    this.guards = [];
    this.shots = [];
    this.warnings.clear();
    this.cartArt.clear();
    this.returnToCart(0);

    const bgFar = this.textures.exists(assetKey('far')) ? assetKey('far') : ASSET_KEYS.S1_BG_FAR;
    const bgNear = this.textures.exists(assetKey('near')) ? assetKey('near') : ASSET_KEYS.S1_BG_MID;
    this.far = this.add.tileSprite(0, 0, WIDTH, HEIGHT, bgFar).setOrigin(0);
    this.near = this.add.tileSprite(0, 0, WIDTH, HEIGHT, bgNear).setOrigin(0).setDepth(1);
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x0b1220, 0.15).setOrigin(0).setDepth(2);
    this.carts = this.add.graphics().setDepth(3);
    for (const name of ['home', 'rescue', 'guard', 'locomotive'] as const) {
      if (this.textures.exists(assetKey(name))) {
        this.cartArt.set(name, this.add.image(0, CONVOY_RAIL_Y, assetKey(name)).setOrigin(0, 1).setDepth(4));
      }
    }
    this.fx = this.add.graphics().setDepth(16);
    this.hero = this.add.sprite(this.playerX, this.playerY, this.playerTexture()).setOrigin(0.5, 1).setDepth(8);
    this.captive = new AllyNpc(this, this.decks[1].x + 60, this.decks[1].y, 'SHOTGUN', {
      onRescued: () => {
        this.rescued += 1;
        this.otherScore += ALLY_CONFIG.RESCUE_SCORE;
        this.score += ALLY_CONFIG.RESCUE_SCORE;
        this.inventory = pickUpWeapon(this.inventory, 'SHOTGUN', WEAPONS.SHOTGUN.defaultAmmo);
        soundManager.playAllyRescue();
        this.notifyPlayer('RESCATE + ESCOPETA', this.clock.now, 1700);
        this.emitHud();
      },
    });
    (this.captive.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    this.captive.setDepth(7);

    this.banner = this.add.rectangle(WIDTH / 2, 47, WIDTH - 110, 20, 0x101724, 0.93).setStrokeStyle(1, 0x536374).setDepth(17);
    this.hint = createPixelText(this, WIDTH / 2, 47, '', 8, 0xcbd5e1).setOrigin(0.5).setDepth(18);
    this.notice = createPixelText(this, WIDTH / 2, 75, '', 8, 0xfde68a).setOrigin(0.5).setDepth(18);
    this.notifyPlayer('STAGE 3-1 - EL CONVOY', 0, 2100);
    inputManager.attachScene(this);
    inputManager.reset();
    this.bindHud();

    document.documentElement.dataset.scene = CONVOY_SCENE_KEY;
    document.documentElement.dataset.stage = '3';
    document.documentElement.dataset.bossArena = 'false';
    if (this.settings.practice) document.documentElement.dataset.practice = 'true';
    else delete document.documentElement.dataset.practice;
    touchControls.setGameplayVisible(true);
    this.portraitPause = touchControls.isPortraitLocked();
    soundManager.bindAutoUnlock();
    soundManager.playMusic('stage2');
    this.cameras.main.fadeIn(300);
    this.emitHud();
    this.render(0);
  }

  public override update(_time: number, delta: number): void {
    if (this.state !== 'play' || this.manualPause || this.portraitPause) return;
    const now = this.clock.advance(delta);
    const dt = Math.min(delta, 40) / 1000;
    if (!this.boss && now >= CONVOY_APPROACH_MS) this.beginLocomotive(now);
    const prior = this.decks;
    this.decks = getConvoyDecks(now, this.boss);
    const input = inputManager.poll();
    this.movePlayer(input, prior, now, dt);
    this.crouched = this.grounded && input.down;
    for (const event of this.combat.advance(now, Math.min(1, now / CONVOY_APPROACH_MS), 0, this.playerX, this.guards.length)) this.handleEvent(event, now);
    this.updateCaptive();
    this.updateGuards(now);
    if (input.shoot && now >= this.nextShot) this.shoot(input, now);
    if (input.bombJustPressed && this.bombs > 0) this.throwBomb(now);
    this.updateShots(now, dt);
    if (this.state !== 'play') return;
    const seconds = getElapsedSeconds(now);
    if (seconds !== this.lastSeconds) {
      this.lastSeconds = seconds;
      this.emitHud();
    }
    this.animateHero(input, now);
    this.render(now);
  }

  private movePlayer(input: ReturnType<typeof inputManager.poll>, prior: readonly ConvoyDeck[], now: number, dt: number): void {
    const deck = this.decks.find((item) => item.id === this.deck)!;
    const previous = prior.find((item) => item.id === this.deck)!;
    const direction = Number(input.right) - Number(input.left);
    if (direction !== 0) this.facing = direction > 0 ? 1 : -1;
    if (this.grounded) {
      if (deck.id !== 'home' && !deck.aligned) {
        this.returnToCart(now);
        this.notifyPlayer('REGRESO A TU VAGONETA', now, 1100);
        return;
      }
      this.playerX += deck.x - previous.x;
      this.playerY = deck.y;
      if (!input.jumpJustPressed) {
        const speed = input.down ? 68 : this.char.id === 'ken_burgees' ? 150 : 135;
        this.playerX = Phaser.Math.Clamp(this.playerX + direction * speed * dt, deck.x + 9, deck.x + deck.width - 9);
        return;
      }
      this.boarding = getBoardingTarget(this.decks, this.deck, this.playerX, direction, input.up);
      this.guideJump = Boolean(this.boarding && input.up && direction === 0);
      this.grounded = false;
      this.playerVY = -205;
    }

    const target = this.decks.find((item) => item.id === this.boarding);
    const guideX = target ? (target.x > this.playerX ? target.x + 15 : target.x + target.width - 15) : this.playerX;
    const guide = this.guideJump && target && Math.abs(guideX - this.playerX) > 8 ? Math.sign(guideX - this.playerX) : 0;
    this.playerX = Phaser.Math.Clamp(this.playerX + (direction || guide) * 155 * dt, 12, WIDTH - 12);
    const before = this.playerY;
    this.playerVY += (input.jump && this.playerVY < 0 ? 515 : 735) * dt;
    this.playerY += this.playerVY * dt;
    const landing = getLandingDeck(this.decks, this.deck, this.boarding, this.playerX, before, this.playerY);
    if (landing) {
      this.deck = landing.id;
      this.playerY = landing.y;
      this.grounded = true;
      this.playerVY = 0;
      this.boarding = null;
      this.guideJump = false;
    } else if (this.playerY > CONVOY_RAIL_Y + 20) {
      this.returnToCart(now);
      this.notifyPlayer('REGRESO A TU VAGONETA', now, 1100);
    }
  }

  private returnToCart(now: number): void {
    this.deck = 'home';
    this.grounded = true;
    this.crouched = false;
    this.playerX = 97;
    this.playerY = this.decks[0].y;
    this.playerVY = 0;
    this.boarding = null;
    this.guideJump = false;
    this.protectedUntil = now + 950;
  }

  private playerTexture(): string {
    const key = getCharacterWeaponSheetKey(this.char, this.inventory.active.id);
    return key && this.textures.exists(key) ? key : TEXTURE_KEYS.PLAYER_STAND;
  }

  private animateHero(input: ReturnType<typeof inputManager.poll>, now: number): void {
    const key = this.playerTexture();
    if (this.hero.texture.key !== key) this.hero.setTexture(key);
    const moving = input.left !== input.right;
    const state: PlayerAnimState = this.grounded
      ? input.down ? 'crouch' : input.up ? 'aim_up' : moving ? 'run' : now < this.firingUntil ? 'shoot' : 'idle'
      : input.up ? 'jump_up' : input.down ? 'jump_down' : 'jump';
    safePlay(this.hero, getPlayerAnimKey(key, state));
    this.hero.setPosition(Math.round(this.playerX), Math.round(this.playerY)).setFlipX(this.facing === -1);
    this.hero.setAlpha(now < this.protectedUntil && Math.floor(now / 125) % 2 === 0 ? 0.48 : 1);
  }

  private updateCaptive(): void {
    if (!this.captive?.active) return;
    const captive = this.captive;
    if (captive.isRescued()) {
      captive.updateAlly(0);
      return;
    }
    if (this.boss) {
      captive.destroy();
      return;
    }
    const wagon = this.decks[1];
    captive.setPosition(wagon.x + 54, wagon.y);
    const body = captive.body as Phaser.Physics.Arcade.Body;
    body.reset(captive.x, captive.y);
    if (this.deck === 'rescue' && this.grounded && Math.abs(this.playerX - captive.x) < 17) captive.rescue(this.playerX);
  }

  private beginLocomotive(now: number): void {
    this.boss = true;
    this.warnings.clear();
    this.clearCombatObjects();
    if (this.deck === 'guard' || !this.grounded) this.returnToCart(now);
    this.combat.startLocomotive(now, CORE_X);
    soundManager.playMusic('boss');
    soundManager.playBossWarning();
    this.game.events.emit(HUD_EVENTS.BOSS_WARNING, { name: BOSS_NAME });
    document.documentElement.dataset.bossArena = 'true';
    this.emitHud();
  }

  private handleEvent(event: ConvoyEvent, now: number): void {
    switch (event.type) {
      case 'spawn':
        this.spawnGuard(event, now);
        break;
      case 'telegraph': {
        const wagon = this.decks.find((item) => item.id === this.deck)!;
        const x = this.deck === 'home' ? event.x : Phaser.Math.Clamp(this.playerX, wagon.x + 5, wagon.x + wagon.width - 5);
        this.warnings.set(event.id, { ...event, x, floor: wagon.y });
        soundManager.playBossLaserCharge();
        break;
      }
      case 'impact': {
        const cue = this.warnings.get(event.id);
        this.warnings.delete(event.id);
        const x = cue?.x ?? event.x;
        const floor = cue?.floor ?? this.decks[0].y;
        this.impact(x, floor, event.radius, 0xfb923c);
        soundManager.playExplosion();
        if (Math.abs(this.playerX - x) < event.radius && this.playerY >= floor - 27) this.takeHit(now);
        break;
      }
      case 'coreOpen':
        this.openVisual = true;
        this.notifyPlayer('NUCLEO EXPUESTO - DISPARA', now, 2000);
        this.emitHud();
        break;
      case 'coreClosed':
        this.openVisual = false;
        this.emitHud();
        break;
    }
  }

  private spawnGuard(event: Spawn, now: number): void {
    const airArt = event.kind === 'bombardier' && this.textures.exists(assetKey('air'));
    const texture = event.kind === 'bombardier' ? airArt ? assetKey('air') : ASSET_KEYS.DRONE_SHEET : event.kind === 'shield' ? ASSET_KEYS.TROOPER_SHEET : ASSET_KEYS.RIFLEMAN_SHEET;
    const fallback = event.kind === 'bombardier' ? TEXTURE_KEYS.ENEMY_SPIDER_DRONE : event.kind === 'shield' ? TEXTURE_KEYS.ENEMY_SHIELD_TROOPER : TEXTURE_KEYS.ENEMY_RIFLEMAN;
    const x = event.side === 'left' ? 23 : event.x;
    const y = event.side === 'above' ? 137 : this.decks[1].y;
    const sprite = this.add.sprite(x, y, this.textures.exists(texture) ? texture : fallback)
      .setOrigin(0.5, 1).setDepth(7).setScale(event.kind === 'bombardier' ? 0.8 : 0.87);
    if (!airArt) safePlay(sprite, event.kind === 'bombardier' ? ANIM_KEYS.DRONE_HOVER : event.kind === 'shield' ? ANIM_KEYS.TROOPER_IDLE : ANIM_KEYS.RIFLEMAN_IDLE);
    this.guards.push({ kind: event.kind, side: event.side, sprite, hp: event.kind === 'shield' ? 6 : 3, nextShot: now + 1100, retireAt: now + 8500, offset: event.side === 'right' ? Math.max(22, event.x - 198) : 0 });
  }

  private updateGuards(now: number): void {
    this.guards = this.guards.filter((guard) => {
      const s = guard.sprite;
      if (guard.retireAt <= now) {
        s.destroy();
        return false;
      }
      if (guard.side === 'above') {
        s.y = Math.round(133 + Math.sin(now / 360) * 5);
        return true;
      }
      const wagon = guard.kind === 'shield' ? this.decks[2] : this.decks[1];
      s.setPosition(guard.side === 'right' ? wagon.x + guard.offset : 23, wagon.y);
      s.setFlipX(s.x > this.playerX);
      if (now >= guard.nextShot) {
        const dir = s.x > this.playerX ? -1 : 1;
        const sprite = this.add.rectangle(s.x + dir * 10, s.y - 29, 5, 3, 0xfb7185).setDepth(12);
        this.shots.push({ sprite, vx: dir * 122, vy: 0, expires: now + 2900, damage: 1, radius: 0, hostile: true });
        guard.nextShot = now + (guard.kind === 'shield' ? 2110 : 1950);
      }
      return true;
    });
  }

  private shoot(input: ReturnType<typeof inputManager.poll>, now: number): void {
    const cfg = WEAPONS[this.inventory.active.id];
    const angle = input.up ? -Math.PI / 2 : input.down && !this.grounded ? Math.PI / 2 : this.facing === 1 ? 0 : Math.PI;
    const vertical = Math.abs(Math.sin(angle)) > 0.5;
    const nearby = this.guards.find((guard) => !vertical && guard.kind !== 'bombardier'
      && Math.abs(guard.sprite.x - this.playerX) < 31 && Math.abs(guard.sprite.y - this.playerY) < 20
      && (guard.sprite.x - this.playerX) * this.facing >= -3);
    this.nextShot = now + cfg.fireRateMs;
    this.firingUntil = now + 120;
    if (nearby) {
      soundManager.playMelee();
      this.damageGuard(nearby, PLAYER_CONFIG.MELEE_DAMAGE, true);
      this.impact(nearby.sprite.x, this.playerY - 24, 12, 0xfbbf24);
      this.nextShot = now + PLAYER_CONFIG.MELEE_COOLDOWN_MS;
      return;
    }
    soundManager.playWeaponFire(cfg.id);
    const x = this.playerX + (vertical ? 1 : this.facing * 19);
    const y = this.playerY - (input.up ? 46 : input.down && this.grounded ? 18 : 29);
    for (let i = 0; i < cfg.pellets; i++) {
      const spread = cfg.pellets === 1 ? 0 : (i / (cfg.pellets - 1) - 0.5) * Phaser.Math.DegToRad(cfg.spreadDeg);
      const a = angle + spread;
      const sprite = this.add.image(x, y, cfg.textureKey).setRotation(a).setDepth(12);
      this.shots.push({ sprite, vx: Math.cos(a) * cfg.projectileSpeed, vy: Math.sin(a) * cfg.projectileSpeed, expires: now + cfg.lifespanMs,
        damage: cfg.damage, radius: cfg.explosiveRadius, hostile: false });
    }
    const ammo = this.inventory.active.ammo;
    if (ammo !== null) {
      this.inventory.active.ammo = Math.max(0, ammo - 1);
      if (ammo <= 1) this.inventory = depleteActiveWeapon(this.inventory, { id: 'PISTOL', ammo: null });
      this.emitHud();
    }
  }

  private throwBomb(now: number): void {
    this.bombs -= 1;
    const sprite = this.add.rectangle(this.playerX + this.facing * 10, this.playerY - 29, 6, 4, 0xa3e635).setDepth(12);
    this.shots.push({ sprite, vx: this.facing * 245, vy: -126, expires: now + 1150, damage: 7, radius: 37, hostile: false, grenade: true });
    this.emitHud();
  }

  private updateShots(now: number, dt: number): void {
    const pending = this.shots;
    this.shots = [];
    for (const shot of pending) {
      if (this.state !== 'play' || !shot.sprite.active) {
        shot.sprite.destroy();
        continue;
      }
      const prevX = shot.sprite.x;
      shot.sprite.x += shot.vx * dt;
      shot.sprite.y += shot.vy * dt;
      if (shot.grenade) {
        shot.vy += 465 * dt;
        shot.sprite.rotation += dt * 8;
      }
      const { x, y } = shot.sprite;
      const crosses = (center: number, radius: number): boolean =>
        Math.min(prevX, x) <= center + radius && Math.max(prevX, x) >= center - radius;
      let remove = shot.expires <= now || x < -20 || x > WIDTH + 28 || y < -25 || y > HEIGHT + 28;
      if (shot.hostile) {
        if (crosses(this.playerX, 9) && y > this.playerY - (this.crouched ? 20 : 33) && y < this.playerY - 3) {
          this.takeHit(now);
          remove = true;
        }
      } else if (shot.grenade) {
        const lands = y >= this.decks[0].y || shot.expires <= now ||
          (this.boss && crosses(CORE_X, 16) && Math.abs(CORE_Y - y) < 26);
        if (lands) this.blast(x, y, shot.radius, shot.damage, now);
        remove ||= lands;
      } else {
        const guard = this.guards.find((item) => item.sprite.active && crosses(item.sprite.x, 11)
          && y >= item.sprite.y - 43 && y <= item.sprite.y - 2);
        if (guard) {
          this.damageGuard(guard, shot.damage, shot.radius > 0);
          if (shot.radius > 0) this.impact(x, y, shot.radius, 0xfb923c);
          remove = true;
        } else if (this.boss && crosses(CORE_X, 13) && y >= CORE_Y - 18 && y <= CORE_Y + 13) {
          this.damageCore(now, shot.damage);
          remove = true;
        }
      }
      if (remove || this.state !== 'play') shot.sprite.destroy();
      else this.shots.push(shot);
    }
  }

  private damageGuard(guard: Guard, damage: number, bypassShield: boolean): void {
    if (!guard.sprite.active) return;
    if (guard.kind === 'shield' && !bypassShield) {
      this.impact(guard.sprite.x - 8, guard.sprite.y - 23, 8, 0x7dd3fc);
      return;
    }
    guard.hp -= damage;
    if (guard.hp > 0) {
      this.impact(guard.sprite.x, guard.sprite.y - 23, 7, 0xfbbf24);
      return;
    }
    this.impact(guard.sprite.x, guard.sprite.y - 22, 15, 0xfbbf24);
    guard.sprite.destroy();
    this.guards = this.guards.filter((item) => item !== guard);
    const points = guard.kind === 'rifleman' ? 300 : 500;
    this.killsCount += 1;
    this.killsScore += points;
    this.score += points;
    this.emitHud();
  }

  private blast(x: number, y: number, radius: number, damage: number, now: number): void {
    this.impact(x, y, radius, 0xfb923c);
    soundManager.playExplosion();
    for (const guard of [...this.guards]) {
      if (Phaser.Math.Distance.Between(x, y, guard.sprite.x, guard.sprite.y - 17) <= radius) this.damageGuard(guard, damage, true);
    }
    if (this.boss && Phaser.Math.Distance.Between(x, y, CORE_X, CORE_Y) <= radius + 10) this.damageCore(now, damage);
  }

  private damageCore(now: number, damage: number): void {
    const result = this.combat.hitCore(now, damage);
    if (!result.accepted) {
      this.impact(CORE_X - 10, CORE_Y, 7, 0x7dd3fc);
      return;
    }
    this.impact(CORE_X, CORE_Y, 14, 0xfde68a);
    this.emitHud();
    if (result.defeated) this.finish(now);
  }

  private takeHit(now: number): void {
    if (now < this.protectedUntil || this.state !== 'play') return;
    soundManager.playPlayerHurt();
    this.impact(this.playerX, this.playerY - 15, 14, 0xfb7185);
    if (!this.settings.practice) this.lives -= 1;
    this.returnToCart(now);
    this.protectedUntil = now + 1400;
    if (this.lives <= 0) {
      if (this.credits > 0) {
        this.state = 'continue';
        soundManager.pauseMusic();
        this.game.events.emit(HUD_EVENTS.CONTINUE_PROMPT, { credits: this.credits, score: this.score });
      } else this.gameOver();
    }
    this.emitHud();
  }

  private clearCombatObjects(): void {
    for (const shot of this.shots) shot.sprite.destroy();
    for (const guard of this.guards) guard.sprite.destroy();
    this.shots = [];
    this.guards = [];
  }

  private gameOver(): void {
    this.state = 'over';
    soundManager.stopMusic();
    soundManager.playGameOver();
    const isNewHighScore = submitScoreForMode(resolveRunMode(this.settings.practice), this.score, highScoreManager);
    this.game.events.emit(HUD_EVENTS.GAME_OVER, { finalScore: this.score, highScore: highScoreManager.getHighScore(), isNewHighScore });
    this.emitHud();
  }

  private finish(now: number): void {
    if (this.state === 'win') return;
    this.state = 'win';
    this.warnings.clear();
    const bossScore = 8500;
    this.score += bossScore;
    soundManager.playStageClear();
    this.notifyPlayer('MISION CUMPLIDA', now, 2200);
    this.render(now);
    this.emitHud();
    this.impact(CORE_X, CORE_Y, 36, 0xfbbf24);
    const data: VictorySceneData = {
      characterId: this.char.id,
      stageScore: this.score,
      rescuedAllies: this.rescued,
      livesRemaining: this.lives,
      practice: this.settings.practice,
      stageTally: {
        startScore: this.startScore, killsCount: this.killsCount, killsScore: this.killsScore, bossScore,
        otherScore: this.otherScore, elapsedSeconds: getElapsedSeconds(now), timeBonus: computeTimeBonus(now),
      },
    };
    this.time.delayedCall(1250, () => {
      this.scene.stop(SCENE_KEYS.HUD);
      this.scene.start(SCENE_KEYS.VICTORY, data);
    });
  }

  private bindHud(): void {
    const events = this.game.events;
    const sync = () => this.emitHud();
    const pause = (req?: { accepted: boolean }): void => {
      if (this.state !== 'play' || this.manualPause || this.portraitPause) return;
      if (req) req.accepted = true;
      this.manualPause = true;
      inputManager.reset();
      soundManager.pauseMusic();
    };
    const resume = (): void => {
      this.manualPause = false;
      inputManager.reset();
      if (!this.portraitPause) soundManager.resumeMusic();
    };
    const orientation = (locked: boolean): void => {
      this.portraitPause = locked;
      inputManager.reset();
      if (locked) soundManager.pauseMusic();
      else if (!this.manualPause && this.state === 'play') soundManager.resumeMusic();
    };
    const restartStage = (): void => {
      this.scene.stop(SCENE_KEYS.HUD);
      this.scene.restart(this.settings);
    };
    const restartRun = (): void => {
      this.scene.stop(SCENE_KEYS.HUD);
      this.scene.start(SCENE_KEYS.GAME, { stageId: 1, characterId: this.char.id });
    };
    const continueRun = (): void => {
      if (this.state !== 'continue') return;
      submitScoreForMode(resolveRunMode(this.settings.practice), this.score, highScoreManager);
      this.credits -= 1;
      this.lives = PLAYER_CONFIG.INITIAL_LIVES;
      this.startScore = 0;
      this.score = 0;
      this.killsScore = 0;
      this.killsCount = 0;
      this.otherScore = 0;
      this.state = 'play';
      this.returnToCart(this.clock.now);
      inputManager.reset();
      soundManager.resumeMusic();
      this.emitHud();
    };
    const expire = (): void => { if (this.state === 'continue') this.gameOver(); };
    events.on(HUD_EVENTS.REQUEST_SYNC, sync);
    events.on(HUD_EVENTS.PAUSE_OPENED, pause);
    events.on(HUD_EVENTS.PAUSE_RESUME, resume);
    events.on(HUD_EVENTS.ORIENTATION_LOCKED, orientation);
    events.on(HUD_EVENTS.RESTART_STAGE, restartStage);
    events.on(HUD_EVENTS.RESTART_REQUESTED, restartRun);
    events.on(HUD_EVENTS.CONTINUE_ACCEPTED, continueRun);
    events.on(HUD_EVENTS.CONTINUE_EXPIRED, expire);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      events.off(HUD_EVENTS.REQUEST_SYNC, sync);
      events.off(HUD_EVENTS.PAUSE_OPENED, pause);
      events.off(HUD_EVENTS.PAUSE_RESUME, resume);
      events.off(HUD_EVENTS.ORIENTATION_LOCKED, orientation);
      events.off(HUD_EVENTS.RESTART_STAGE, restartStage);
      events.off(HUD_EVENTS.RESTART_REQUESTED, restartRun);
      events.off(HUD_EVENTS.CONTINUE_ACCEPTED, continueRun);
      events.off(HUD_EVENTS.CONTINUE_EXPIRED, expire);
      inputManager.detachScene(this);
      inputManager.reset();
      touchControls.setGameplayVisible(false);
      delete document.documentElement.dataset.convoyDeck;
      delete document.documentElement.dataset.convoyCore;
      delete document.documentElement.dataset.convoyTime;
      delete document.documentElement.dataset.convoyState;
      delete document.documentElement.dataset.convoyDodge;
      delete document.documentElement.dataset.convoyPlayerX;
    });
    events.emit(HUD_EVENTS.GAME_RESET);
    if (!this.scene.isActive(SCENE_KEYS.HUD)) this.scene.launch(SCENE_KEYS.HUD, {
      characterId: this.char.id, practice: this.settings.practice, gameplaySceneKey: CONVOY_SCENE_KEY,
    });
  }

  private emitHud(): void {
    const cfg = WEAPONS[this.inventory.active.id];
    const hud: HudSnapshot = {
      score: this.score, lives: this.lives, credits: this.credits, weaponLabel: cfg.shortLabel,
      weaponBadge: cfg.badge, ammo: this.inventory.active.ammo, bombs: this.bombs,
      elapsedSeconds: getElapsedSeconds(this.clock.now), stage: 'STAGE 3-1', isGameOver: this.state === 'over',
      muted: soundManager.isMuted(), characterId: this.char.id, characterName: this.char.name,
      portraitKey: this.char.portraitKey ?? ASSET_KEYS.UI_PORTRAIT, isPractice: Boolean(this.settings.practice),
    };
    this.game.events.emit(HUD_EVENTS.STATE_UPDATED, hud);
    document.documentElement.dataset.convoyState = this.state;
    const snap = this.combat.snapshot(this.clock.now);
    const hp: BossHpSnapshot = {
      name: BOSS_NAME, visible: this.boss && this.state === 'play', hp: snap.coreHp, maxHp: snap.coreMaxHp, enraged: snap.phase === 2,
    };
    this.game.events.emit(HUD_EVENTS.BOSS_HP_UPDATED, hp);
  }

  private notifyPlayer(message: string, now: number, duration: number): void {
    this.notice.setText(message).setVisible(true);
    this.noticeUntil = now + duration;
  }

  private impact(x: number, y: number, size: number, color: number): void {
    const burst = this.add.graphics().setDepth(15);
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 0.4;
      burst.fillStyle(color);
      burst.fillRect(Math.round(Math.cos(angle) * size * 0.5), Math.round(Math.sin(angle) * size * 0.5), 3, 2);
    }
    burst.setPosition(x, y);
    this.tweens.add({ targets: burst, alpha: 0, scale: 1.6, duration: 200, onComplete: () => burst.destroy() });
  }

  private render(now: number): void {
    this.far.tilePositionX = Math.floor(now * 0.024);
    this.near.tilePositionX = Math.floor(now * 0.068);
    this.carts.clear();
    this.fx.clear();
    const rail = CONVOY_RAIL_Y;
    this.carts.fillStyle(0x10121a).fillRect(0, rail, WIDTH, 24);
    this.carts.fillStyle(0x544234);
    const shift = Math.floor(now * 0.12) % 18;
    for (let x = -18 - shift; x < WIDTH; x += 18) this.carts.fillRect(x, rail + 2, 8, 12);
    this.carts.fillStyle(0xaaa098).fillRect(0, rail, WIDTH, 2);
    this.carts.fillStyle(0x49444a).fillRect(0, rail + 8, WIDTH, 2);
    this.carts.fillStyle(0x060810, 0.8).fillRect(0, rail + 15, WIDTH, HEIGHT - rail - 15);

    if (this.guards.some((guard) => guard.side === 'left')) {
      this.drawFallbackCart(-41, 71, this.decks[1].y, 0x694d43);
    }
    for (const deck of this.decks) {
      const art = this.cartArt.get(deck.id);
      if (art) art.setPosition(deck.x, rail).setVisible(deck.x < WIDTH);
      else this.drawFallbackCart(deck.x, deck.width, deck.y, deck.id === 'home' ? 0x457188 : 0x6b473d);
      if (deck.id !== 'guard' && this.decks[this.decks.indexOf(deck) + 1]?.aligned && deck.aligned) {
        this.carts.fillStyle(0xfde68a).fillRect(deck.x + deck.width - 18, deck.y - 1, 11, 2);
        this.carts.fillStyle(0xfbbf24).fillRect(deck.x + deck.width - 8, deck.y - 3, 2, 4);
      }
    }
    const locomotive = this.cartArt.get('locomotive');
    if (locomotive) locomotive.setVisible(this.boss);
    if (this.boss) {
      const x = CORE_X - 116;
      if (locomotive) {
        const key = this.openVisual && this.textures.exists(assetKey('open')) ? assetKey('open') : assetKey('locomotive');
        if (locomotive.texture.key !== key) locomotive.setTexture(key);
        locomotive.setPosition(x, rail);
      } else {
        this.drawFallbackCart(x, 231, rail - 48, 0x55424a);
        this.carts.fillStyle(0x273442).fillRect(x + 23, rail - 67, 100, 18);
      }
      const pulse = Math.floor(now / 150) % 2 === 0 ? 0.92 : 0.65;
      this.fx.lineStyle(1, this.openVisual ? 0xfde047 : 0x9ca3af, this.openVisual ? pulse : 0.45)
        .strokeRect(CORE_X - 10, CORE_Y - 9, 20, 18);
      if (!locomotive || this.openVisual && !this.textures.exists(assetKey('open'))) {
        this.fx.fillStyle(this.openVisual ? 0xf59e0b : 0x293440, this.openVisual ? 0.7 : 0.9)
          .fillRect(CORE_X - 8, CORE_Y - 6, 16, 12);
      }
    }
    for (const [, cue] of this.warnings) {
      const x = cue.x;
      const y = cue.floor;
      const color = cue.kind === 'sweep' ? 0xf472b6 : 0xfb923c;
      const remain = Math.max(0, cue.impactAt - now);
      const fade = remain < 300 ? 0.55 + 0.28 * Math.sin(now / 45) : 0.52;
      this.fx.fillStyle(color, fade * 0.44).fillRect(x - cue.radius, y - 37, cue.radius * 2, 37);
      this.fx.fillStyle(color, fade).fillRect(x - cue.radius, y - 2, cue.radius * 2, 4);
      this.fx.lineStyle(1, color, 0.84).strokeRect(x - cue.radius, y - 37, cue.radius * 2, 37);
      this.fx.fillStyle(0xfef3c7, 0.95).fillRect(x - 1, y - 44, 3, 8);
      if (cue.kind === 'bomb') {
        this.fx.fillStyle(0x111827).fillCircle(x, y - Math.max(8, remain * 0.085), 5);
        this.fx.lineStyle(1, 0xfb923c).strokeCircle(x, y - Math.max(8, remain * 0.085), 5);
      }
    }

    const next = this.decks[this.decks.findIndex((item) => item.id === this.deck) + 1];
    const touch = touchControls.isTouchEnabled();
    const line = this.state === 'win' ? 'CONVOY DETENIDO' : this.boss
      ? this.openVisual ? 'NUCLEO ABIERTO: DISPARA AL CENTRO' : next?.aligned ? 'ABORDA PARA ACERCARTE AL NUCLEO' : 'ESQUIVA LOS AVISOS: ESPERA EL NUCLEO'
      : next?.aligned
        ? touch ? 'EN EL BORDE, SALTA HACIA EL OTRO VAGON' : 'EN EL BORDE, DERECHA + SALTO PARA ABORDAR'
        : 'MUEVETE POR TU VAGONETA; MIRA LOS AVISOS';
    if (line !== this.hint.text) this.hint.setText(line);
    this.banner.setDisplaySize(Math.max(240, this.hint.width + 18), 20);
    this.notice.setVisible(now < this.noticeUntil);
    document.documentElement.dataset.convoyDeck = this.deck;
    document.documentElement.dataset.convoyCore = this.openVisual ? 'open' : 'closed';
    document.documentElement.dataset.convoyTime = String(getElapsedSeconds(now));
    document.documentElement.dataset.convoyState = this.state;
    if (import.meta.env.DEV) {
      document.documentElement.dataset.convoyPlayerX = String(Math.round(this.playerX));
      const warning = this.warnings.values().next().value;
      document.documentElement.dataset.convoyDodge = warning
        ? [warning.x, warning.radius, Math.max(0, warning.impactAt - now)].map(Math.round).join(',')
        : '';
    }
  }

  private drawFallbackCart(x: number, width: number, roof: number, color: number): void {
    const g = this.carts;
    const h = CONVOY_RAIL_Y - roof - 5;
    g.fillStyle(0x151823).fillRect(x, roof, width, h);
    g.fillStyle(color).fillRect(x + 3, roof + 2, width - 6, h - 3);
    g.fillStyle(0xc2a475).fillRect(x + 3, roof, width - 6, 1);
    g.fillStyle(0x17151e).fillCircle(x + 15, CONVOY_RAIL_Y - 4, 4).fillCircle(x + width - 15, CONVOY_RAIL_Y - 4, 4);
  }
}
