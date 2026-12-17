import Phaser from 'phaser';
import { ANIM_KEYS, ASSET_KEYS, getPlayerAnimKey, type PlayerAnimState } from '../config/assets';
import { DEFAULT_CHARACTER_ID, getCharacterConfig, getCharacterWeaponSheetKey, type CharacterId } from '../config/characters';
import { ALLY_CONFIG, GAME_CONFIG, HUD_EVENTS, PLAYER_CONFIG, SCENE_KEYS, TEXTURE_KEYS } from '../config/constants';
import type { CarryOverState } from '../config/levels';
import { WEAPONS, type BossHpSnapshot, type HudSnapshot, type VictorySceneData } from '../config/weapons';
import { AllyNpc } from '../entities/AllyNpc';
import { ConvoyCombat, type ConvoyEvent } from '../systems/convoyCombat';
import {
  BOARDING_MS, CONVOY_RAIL_Y, CROSSING_MS, ENEMY_RAIL_Y, GUARD_BOARD_MS, GUARD_EXIT_MS,
  JET_EXIT_MS, PURSUIT_MS, REINFORCEMENT_RAIL_Y, getBoardingTarget, getConvoyDecks, getConvoyGuardApproach,
  getConvoyJetApproach, getCrossingLandingX, getLandingDeck,
  type ConvoyDeck, type ConvoyDeckId,
} from '../systems/convoyMotion';
import { GameClock } from '../systems/GameClock';
import { highScoreManager } from '../systems/HighScoreManager';
import { inputManager } from '../systems/InputManager';
import { createPixelText } from '../systems/PixelFont';
import { resolveRunMode, submitScoreForMode } from '../systems/runMode';
import { soundManager } from '../systems/SoundManager';
import { buildStageTally } from '../systems/stageTally';
import { computeTimeBonus, getElapsedSeconds } from '../systems/stageTime';
import { createWeaponInventory, depleteActiveWeapon, pickUpWeapon, type WeaponInventory } from '../systems/weaponStash';
import { touchControls } from '../ui/TouchControls';
import { spawnExplosionSprite, spawnMuzzleFlash } from '../utils/combatEffects';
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
const CORE_X = 361;
const CORE_Y = ENEMY_RAIL_Y - 41;
const LOCOMOTIVE_ROLL_IN_MS = 1_500;
const LOCOMOTIVE_ENTRY_MS = 1_300 + LOCOMOTIVE_ROLL_IN_MS;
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
  enteredAt: number;
  dropX: number;
  landed: boolean;
  flashUntil: number;
  carrier?: Phaser.GameObjects.Image;
  side: Spawn['side'] | 'wagon';
}
interface Shot {
  sprite: Phaser.GameObjects.Sprite;
  vx: number;
  vy: number;
  expires: number;
  damage: number;
  radius: number;
  hostile: boolean;
  grenade?: boolean;
  direction?: 1 | -1;
  weapon?: (typeof WEAPONS)[keyof typeof WEAPONS];
  hitGuards?: Set<Guard>;
  nextSmokeAt?: number;
}

function guardMuzzle(guard: Guard): { x: number; y: number } {
  const { sprite, kind } = guard;
  const facing = sprite.flipX ? -1 : 1;
  return {
    x: sprite.x + facing * (kind === 'shield' ? 22 : 20) * sprite.scaleX,
    y: sprite.y - (kind === 'shield' ? 33 : 27) * sprite.scaleY,
  };
}

export class ConvoyScene extends Phaser.Scene {
  private settings: ConvoySceneInitData = {};
  private readonly clock = new GameClock();
  private combat!: ConvoyCombat;
  private decks!: ConvoyDeck[];
  private inventory!: WeaponInventory;
  private char = getCharacterConfig(DEFAULT_CHARACTER_ID);
  private deck: ConvoyDeckId = 'home';
  private crossing: { target: ConvoyDeckId; startX: number; startY: number; endX: number; at: number } | null = null;
  private grounded = true;
  private crouched = false;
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
  private state: 'play' | 'continue' | 'over' | 'win' | 'transition' = 'play';
  private section: 1 | 2 | 3 = 1;
  private sectionStartedAt = 0;
  private sectionClear: { next: 2 | 3; bonus: number; applied: boolean } | null = null;
  private manualPause = false;
  private portraitPause = false;
  private boss = false;
  private bossStartedAt: number | null = null;
  private boardingStartedAt: number | null = null;
  private openVisual = false;
  private captive: AllyNpc | null = null;
  private guards: Guard[] = [];
  private shots: Shot[] = [];
  private warnings = new Map<number, Hazard & {
    deck: ConvoyDeckId; offset: number; droppedAt: number; startY: number; sprite?: Phaser.GameObjects.Sprite;
  }>();
  private emptyCarriers: { x: number; exitX: number; departedAt: number; sprite?: Phaser.GameObjects.Image }[] = [];
  private lastGrenade = -Infinity;
  private far!: Phaser.GameObjects.TileSprite;
  private near!: Phaser.GameObjects.TileSprite;
  private carts!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private cartArt = new Map<Art, Phaser.GameObjects.Image>();
  private hero!: Phaser.GameObjects.Sprite;
  private hint!: Phaser.GameObjects.BitmapText;
  private banner!: Phaser.GameObjects.Rectangle;
  private boardingHintSeen = false;
  private boardingHintVisible = false;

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
    this.decks = getConvoyDecks(null, null);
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
    this.lastGrenade = -Infinity;
    this.firingUntil = 0;
    this.boardingHintSeen = false;
    this.boardingHintVisible = false;
    this.manualPause = false;
    this.portraitPause = false;
    this.boss = false;
    this.bossStartedAt = null;
    this.boardingStartedAt = null;
    this.openVisual = false;
    this.state = 'play';
    this.section = 1;
    this.sectionStartedAt = 0;
    this.sectionClear = null;
    this.facing = 1;
    this.guards = [];
    this.shots = [];
    this.clearWarnings();
    this.emptyCarriers = [];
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
        if (this.captive) this.impact(this.captive.x, this.captive.y - 20, 18, 0xfde68a);
        this.emitHud();
      },
    });
    (this.captive.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    this.captive.setDepth(7);

    this.banner = this.add.rectangle(0, 0, 124, 16, 0x101724, 0.93).setDepth(17);
    this.hint = createPixelText(this, 0, 0, 'Podés abordar', 8, 0xfde68a).setOrigin(0.5).setDepth(18);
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
    const frame = Math.min(delta, 40);
    const now = this.clock.advance(frame);
    const dt = frame / 1000;
    if (this.boardingStartedAt === null && now >= PURSUIT_MS && this.combat.isPursuitComplete() && this.guards.length === 0) {
      if (this.grounded) {
        this.clearSection(2);
        return;
      }
    }
    const boardingElapsed = this.boardingStartedAt === null ? null : now - this.boardingStartedAt;
    if (!this.boss && boardingElapsed !== null && boardingElapsed >= BOARDING_MS && this.grounded && this.deck !== 'guard') {
      this.clearSection(3);
      return;
    }
    const prior = this.decks;
    this.decks = getConvoyDecks(boardingElapsed, this.bossStartedAt === null ? null : now - this.bossStartedAt);
    const input = inputManager.poll();
    this.movePlayer(input, prior, now, dt);
    this.crouched = this.grounded && input.down;
    if (boardingElapsed === null || this.boss) {
      for (const event of this.combat.advance(now, Math.min(1, now / 30_000), 0, this.playerX, this.guards.length)) this.handleEvent(event, now);
    }
    this.updateCaptive();
    this.updateGuards(now);
    if (input.shoot && now >= this.nextShot) this.shoot(input, now);
    if (input.bombJustPressed && this.bombs > 0 && now - this.lastGrenade >= PLAYER_CONFIG.GRENADE_COOLDOWN_MS) {
      this.throwBomb(now, input.up);
    }
    this.updateShots(now, dt);
    if (this.state !== 'play') return;
    const seconds = getElapsedSeconds(now - this.sectionStartedAt);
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
    if (this.crossing) {
      this.advanceCrossing(input, now);
      return;
    }
    this.playerX += deck.x - previous.x;
    if (this.grounded) {
      this.playerY = deck.y;
      if (!input.jumpJustPressed) {
        const speed = input.down ? 68 : this.char.id === 'ken_burgees' ? 150 : 135;
        this.playerX = Phaser.Math.Clamp(this.playerX + direction * speed * dt, deck.x + 9, deck.x + deck.width - 9);
        return;
      }
      const targetId = getBoardingTarget(this.decks, this.deck, this.playerX, input.up, input.down);
      this.grounded = false;
      if (targetId) {
        const target = this.decks.find((item) => item.id === targetId)!;
        this.crossing = { target: targetId, startX: this.playerX, startY: this.playerY, endX: getCrossingLandingX(target, this.deck), at: now };
        return;
      }
      this.playerVY = -205;
    }

    this.playerX = Phaser.Math.Clamp(this.playerX + direction * 155 * dt, deck.x + 9, deck.x + deck.width - 9);
    const before = this.playerY;
    this.playerVY += (input.jump && this.playerVY < 0 ? 515 : 735) * dt;
    this.playerY += this.playerVY * dt;
    const landing = getLandingDeck(this.decks, this.deck, this.playerX, before, this.playerY);
    if (landing) {
      this.deck = landing.id;
      this.playerY = landing.y;
      this.grounded = true;
      this.playerVY = 0;
    }
  }

  private advanceCrossing(input: ReturnType<typeof inputManager.poll>, now: number): void {
    const jump = this.crossing!;
    const target = this.decks.find((deck) => deck.id === jump.target)!;
    const progress = Math.min(1, (now - jump.at) / CROSSING_MS);
    this.playerX = Phaser.Math.Linear(jump.startX, jump.endX, progress);
    this.playerY = Phaser.Math.Linear(jump.startY, target.y, progress) - Math.sin(Math.PI * progress) * 36;
    const turnedBack = this.deck === 'guard' ? input.up : input.down && !input.up;
    const reachesDeck = this.playerX >= target.x + 6 && this.playerX <= target.x + target.width - 6;
    if (target.id !== 'home' && (turnedBack || progress === 1 && !reachesDeck)) {
      const home = this.decks[0];
      this.crossing = { target: 'home', startX: this.playerX, startY: this.playerY, endX: home.x + 64, at: now };
      this.protectedUntil = now + CROSSING_MS + 550;
      return;
    }
    if (progress < 1) return;
    this.crossing = null;
    this.deck = target.id;
    this.grounded = true;
    this.playerVY = 0;
    this.impact(this.playerX, this.playerY, 10, 0xc2a475);
  }

  private returnToCart(now: number): void {
    this.deck = 'home';
    this.grounded = true;
    this.crouched = false;
    this.playerX = 97;
    this.playerY = this.decks[0].y;
    this.playerVY = 0;
    this.crossing = null;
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
    const wagon = this.decks[2];
    captive.setVisible(wagon.x < WIDTH);
    captive.setPosition(wagon.x + 54, wagon.y);
    const body = captive.body as Phaser.Physics.Arcade.Body;
    body.reset(captive.x, captive.y);
    if (this.deck === 'guard' && this.grounded && Math.abs(this.playerX - captive.x) < 17) captive.rescue(this.playerX);
  }

  private beginLocomotive(now: number): void {
    this.boss = true;
    this.bossStartedAt = now;
    this.clearWarnings();
    this.clearCombatObjects();
    this.combat.startLocomotive(now + LOCOMOTIVE_ENTRY_MS, CORE_X);
    soundManager.playMusic('boss');
    soundManager.playBossWarning();
    document.documentElement.dataset.bossArena = 'true';
    this.emitHud();
  }

  private clearSection(next: 2 | 3): void {
    this.state = 'transition';
    this.clearCombatObjects();
    this.clearWarnings();
    this.render(this.clock.now);
    const elapsed = this.clock.now - this.sectionStartedAt;
    const tally = buildStageTally({
      startScore: this.startScore, killsCount: this.killsCount, killsScore: this.killsScore,
      bossScore: 0, otherScore: this.otherScore, elapsedSeconds: getElapsedSeconds(elapsed),
      timeBonus: computeTimeBonus(elapsed),
    });
    this.sectionClear = { next, bonus: tally.timeBonus, applied: false };
    soundManager.stopMusic();
    soundManager.playStageClear();
    this.game.events.emit(HUD_EVENTS.STAGE_CLEAR, {
      stageName: `STAGE 3-${this.section}`, bossName: '',
      completionText: next === 2 ? 'PERSECUCION COMPLETADA' : 'CONVOY ALCANZADO',
      nextStageName: next === 2 ? 'STAGE 3-2 - ABORDAJE' : 'STAGE 3-3 - LOCOMOTORA',
      score: tally.totalScore, tally,
    });
  }

  private applySectionBonus(): void {
    if (!this.sectionClear || this.sectionClear.applied) return;
    this.sectionClear.applied = true;
    this.score += this.sectionClear.bonus;
    this.emitHud();
  }

  private advanceSection(): void {
    if (!this.sectionClear) return;
    this.applySectionBonus();
    this.section = this.sectionClear.next;
    this.sectionClear = null;
    this.sectionStartedAt = this.clock.now;
    this.startScore = this.score;
    this.killsScore = 0;
    this.killsCount = 0;
    this.otherScore = 0;
    this.lastSeconds = -1;
    this.state = 'play';
    inputManager.reset();
    this.game.events.emit(HUD_EVENTS.GAME_RESET);
    this.cameras.main.fadeIn(360, 0, 0, 0);
    if (this.section === 2) {
      this.boardingStartedAt = this.clock.now;
      soundManager.playMusic('stage2');
      this.spawnWagonSentry();
    } else {
      this.beginLocomotive(this.clock.now);
    }
    this.emitHud();
  }

  private handleEvent(event: ConvoyEvent, now: number): void {
    switch (event.type) {
      case 'spawn':
        this.spawnGuard(event, now);
        break;
      case 'telegraph': {
        const wagon = this.decks.find((item) => item.id === this.deck)!;
        const jet = !this.boss && this.guards.find((guard) => guard.kind === 'bombardier');
        const offset = Phaser.Math.Clamp((jet ? jet.dropX : this.playerX) - wagon.x, 10, wagon.width - 10);
        const startY = jet ? jet.sprite.y : wagon.y - 90;
        const sprite = event.kind === 'bomb'
          ? this.add.sprite(wagon.x + offset, startY, TEXTURE_KEYS.BOSS_MORTAR).setDepth(12)
          : undefined;
        this.warnings.set(event.id, { ...event, deck: wagon.id, offset, droppedAt: now, startY, sprite });
        soundManager.playBossLaserCharge();
        break;
      }
      case 'impact': {
        const cue = this.warnings.get(event.id);
        this.warnings.delete(event.id);
        if (!cue) break;
        cue.sprite?.destroy();
        const wagon = this.decks.find((item) => item.id === cue.deck)!;
        const x = wagon.x + cue.offset;
        const floor = wagon.y;
        this.explode(x, floor, event.radius);
        soundManager.playExplosion();
        if (Math.abs(this.playerX - x) < event.radius && Math.abs(this.playerY - floor) < 27) this.takeHit(now);
        break;
      }
      case 'coreOpen':
        this.openVisual = true;
        this.impact(CORE_X, CORE_Y, 18, 0xfde68a);
        soundManager.playBossLaserFire();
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
    const dropX = Phaser.Math.Clamp(event.x - 35, 44, 169);
    const air = event.side === 'above';
    const { x, y } = event.side === 'above'
      ? getConvoyJetApproach(0, dropX)
      : getConvoyGuardApproach(0, event.side, this.decks[0].y);
    const sprite = this.add.sprite(x, y, this.textures.exists(texture) ? texture : fallback)
      .setOrigin(0.5, 1).setDepth(7).setScale(event.kind === 'bombardier' ? 0.8 : 0.87);
    if (!airArt) safePlay(sprite, event.kind === 'bombardier' ? ANIM_KEYS.DRONE_HOVER : event.kind === 'shield' ? ANIM_KEYS.TROOPER_IDLE : ANIM_KEYS.RIFLEMAN_IDLE);
    const carrier = !air && this.textures.exists(assetKey('guard'))
      ? this.add.image(x, REINFORCEMENT_RAIL_Y, assetKey('guard')).setOrigin(0.5, 1).setDepth(4).setScale(0.68, 1)
      : undefined;
    this.guards.push({ kind: event.kind, side: event.side, sprite, carrier, hp: event.kind === 'shield' ? 6 : 3,
      dropX, landed: false, flashUntil: 0, enteredAt: now, nextShot: now + GUARD_BOARD_MS + 720,
      retireAt: now + (air ? JET_EXIT_MS : GUARD_EXIT_MS) });
  }

  private spawnWagonSentry(): void {
    const texture = this.textures.exists(ASSET_KEYS.RIFLEMAN_SHEET)
      ? ASSET_KEYS.RIFLEMAN_SHEET : TEXTURE_KEYS.ENEMY_RIFLEMAN;
    const sprite = this.add.sprite(WIDTH + 50, ENEMY_RAIL_Y, texture).setOrigin(0.5, 1).setDepth(7).setScale(0.87);
    this.guards.push({
      kind: 'rifleman', side: 'wagon', sprite, hp: 3, dropX: 0, landed: true,
      flashUntil: 0, enteredAt: this.clock.now, nextShot: Infinity, retireAt: Infinity,
    });
  }

  private updateGuards(now: number): void {
    this.guards = this.guards.filter((guard) => {
      const s = guard.sprite;
      if (guard.retireAt <= now) {
        guard.carrier?.destroy();
        s.destroy();
        return false;
      }
      const elapsed = now - guard.enteredAt;
      if (guard.side === 'above') {
        const { x, y } = getConvoyJetApproach(elapsed, guard.dropX);
        s.setPosition(x, y);
        s.setFlipX(true);
        return true;
      }
      const wagon = this.decks[1];
      const side = guard.side;
      const onWagon = side === 'wagon';
      const { x, y, canAttack, carrierX } = side === 'wagon'
        ? { x: wagon.x + 70, y: wagon.y, carrierX: wagon.x, canAttack: this.deck !== 'home' && this.grounded && wagon.aligned }
        : getConvoyGuardApproach(elapsed, side, this.decks[0].y);
      guard.carrier?.setX(carrierX);
      if (onWagon) {
        if (!canAttack) guard.nextShot = Infinity;
        else if (!Number.isFinite(guard.nextShot)) guard.nextShot = now + 850;
      }
      s.setPosition(x, y);
      s.setFlipX(s.x > this.playerX);
      if (canAttack && !guard.landed) {
        guard.landed = true;
        this.impact(x, y, 12, 0xc2a475);
      }
      if (now >= guard.nextShot && canAttack) {
        const dir = s.x > this.playerX ? -1 : 1;
        const muzzle = guardMuzzle(guard);
        const sprite = this.add.sprite(muzzle.x, muzzle.y, TEXTURE_KEYS.ENEMY_BULLET)
          .setRotation(dir === 1 ? 0 : Math.PI).setDepth(12);
        this.shots.push({ sprite, vx: dir * 122, vy: 0, expires: now + 2900, damage: 1, radius: 0, hostile: true });
        guard.flashUntil = now + 110;
        soundManager.playWeaponFire('PISTOL');
        guard.nextShot = now + (guard.kind === 'shield' ? 2110 : 1950);
      }
      const shield = guard.kind === 'shield';
      safePlay(s, now < guard.flashUntil
        ? shield ? ANIM_KEYS.TROOPER_SHOOT : ANIM_KEYS.RIFLEMAN_SHOOT
        : shield ? ANIM_KEYS.TROOPER_IDLE : ANIM_KEYS.RIFLEMAN_IDLE);
      return true;
    });
  }

  private shoot(input: ReturnType<typeof inputManager.poll>, now: number): void {
    const cfg = WEAPONS[this.inventory.active.id];
    const vertical = input.up || input.down && !this.grounded;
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
    const off = this.char.weaponMuzzleOffsets?.[cfg.id] ?? this.char.muzzleAnchorOffset;
    const ox = input.up ? this.grounded ? off.upX : off.jumpUpX ?? off.upX : vertical ? off.downX
      : this.crouched ? off.crouchX : this.grounded ? off.standX : off.jumpX;
    const oy = input.up ? this.grounded ? off.upY : off.jumpUpY ?? off.upY : vertical ? off.downY
      : this.crouched ? off.crouchY : this.grounded ? off.standY : off.jumpY;
    const real = this.playerTexture() !== TEXTURE_KEYS.PLAYER_STAND;
    const x = this.playerX + this.facing * ox * (real ? 1 : 0.65);
    const y = this.playerY + oy * (real ? 1 : 0.62);
    const angle = input.up ? -Math.PI / 2 : vertical ? Math.PI / 2
      : this.facing === -1 ? Math.PI
      : this.boss ? Math.atan2(CORE_Y - y, CORE_X - x) : 0;
    spawnMuzzleFlash(this, x, y, angle, cfg);
    for (let i = 0; i < cfg.pellets; i++) {
      const spread = cfg.pellets === 1 ? 0 : (i / (cfg.pellets - 1) - 0.5) * Phaser.Math.DegToRad(cfg.spreadDeg);
      const a = angle + spread;
      const sprite = this.add.sprite(x, y, cfg.textureKey).setRotation(a).setDepth(12);
      if (cfg.behavior === 'laser') {
        sprite.setBlendMode(Phaser.BlendModes.ADD);
        safePlay(sprite, ANIM_KEYS.PROJ_LASER_WAVE);
      }
      this.shots.push({ sprite, vx: Math.cos(a) * cfg.projectileSpeed, vy: Math.sin(a) * cfg.projectileSpeed, expires: now + cfg.lifespanMs,
        damage: cfg.damage, radius: cfg.explosiveRadius, hostile: false, weapon: cfg,
        hitGuards: cfg.piercing ? new Set() : undefined });
    }
    const ammo = this.inventory.active.ammo;
    if (ammo !== null) {
      this.inventory.active.ammo = Math.max(0, ammo - 1);
      if (ammo <= 1) this.inventory = depleteActiveWeapon(this.inventory, { id: 'PISTOL', ammo: null });
      this.emitHud();
    }
  }

  private throwBomb(now: number, aimingUp: boolean): void {
    this.lastGrenade = now;
    this.bombs -= 1;
    const sprite = this.add.sprite(this.playerX + this.facing * 10, this.playerY - 29, TEXTURE_KEYS.GRENADE).setDepth(12);
    this.shots.push({
      sprite, vx: this.facing * PLAYER_CONFIG.GRENADE_VELOCITY_X * (aimingUp ? 0.6 : 1),
      vy: PLAYER_CONFIG.GRENADE_VELOCITY_Y * (aimingUp ? 1.18 : 1), expires: now + 1600,
      damage: PLAYER_CONFIG.GRENADE_DAMAGE, radius: PLAYER_CONFIG.GRENADE_BLAST_RADIUS,
      hostile: false, grenade: true, direction: this.facing,
    });
    this.emitHud();
  }

  private updateShots(now: number, dt: number): void {
    const coreInPlace = this.bossStartedAt !== null && now - this.bossStartedAt >= LOCOMOTIVE_ENTRY_MS;
    const pending = this.shots;
    this.shots = [];
    for (const shot of pending) {
      if (this.state !== 'play' || !shot.sprite.active) {
        shot.sprite.destroy();
        continue;
      }
      const prevX = shot.sprite.x;
      const prevY = shot.sprite.y;
      shot.sprite.x += shot.vx * dt;
      shot.sprite.y += shot.vy * dt;
      if (shot.weapon?.acceleration) {
        shot.vx += Math.cos(shot.sprite.rotation) * shot.weapon.acceleration * dt;
        shot.vy += Math.sin(shot.sprite.rotation) * shot.weapon.acceleration * dt;
      }
      if (shot.weapon?.smokeTrail && now >= (shot.nextSmokeAt ?? 0)) {
        shot.nextSmokeAt = now + 55;
        const smoke = this.add.image(prevX, prevY, TEXTURE_KEYS.PARTICLE_SMOKE).setAlpha(0.55).setDepth(11);
        this.tweens.add({ targets: smoke, alpha: 0, scale: 1.7, duration: 240, onComplete: () => smoke.destroy() });
      }
      if (shot.grenade) {
        shot.vy += PLAYER_CONFIG.GRENADE_GRAVITY * dt;
        shot.sprite.angle += (shot.direction ?? 1) * 540 * dt;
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
        const lands = this.decks.some((deck) => x >= deck.x && x <= deck.x + deck.width && prevY <= deck.y && y >= deck.y)
          || y >= CONVOY_RAIL_Y || shot.expires <= now ||
          (coreInPlace && crosses(CORE_X, 16) && Math.abs(CORE_Y - y) < 26);
        if (lands) this.blast(x, y, shot.radius, shot.damage, now);
        remove ||= lands;
      } else {
        const guard = this.guards.find((item) => item.sprite.active && !shot.hitGuards?.has(item) && crosses(item.sprite.x, 11)
          && Math.min(y, prevY) <= item.sprite.y - 2 && Math.max(y, prevY) >= item.sprite.y - 49);
        if (guard) {
          if (shot.radius > 0) this.blast(x, y, shot.radius, shot.damage, now);
          else this.damageGuard(guard, shot.damage, false);
          shot.hitGuards?.add(guard);
          remove ||= !shot.weapon?.piercing;
        } else if (coreInPlace && crosses(CORE_X, 13)
          && Math.min(y, prevY) <= CORE_Y + 13 && Math.max(y, prevY) >= CORE_Y - 18) {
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
    if (guard.kind === 'bombardier') this.combat.cancelBombardierDrop();
    if (guard.side === 'left' || guard.side === 'right') {
      const now = this.clock.now;
      const { carrierX } = getConvoyGuardApproach(now - guard.enteredAt, guard.side, this.decks[0].y);
      this.emptyCarriers.push({ x: carrierX, exitX: guard.side === 'left' ? -55 : 535, departedAt: now, sprite: guard.carrier });
    }
    guard.sprite.destroy();
    this.guards = this.guards.filter((item) => item !== guard);
    const points = guard.kind === 'rifleman' ? 300 : 500;
    this.killsCount += 1;
    this.killsScore += points;
    this.score += points;
    this.emitHud();
  }

  private blast(x: number, y: number, radius: number, damage: number, now: number): void {
    this.explode(x, y, radius);
    soundManager.playExplosion();
    for (const guard of [...this.guards]) {
      if (Phaser.Math.Distance.Between(x, y, guard.sprite.x, guard.sprite.y - 17) <= radius) this.damageGuard(guard, damage, true);
    }
    if (this.bossStartedAt !== null && now - this.bossStartedAt >= LOCOMOTIVE_ENTRY_MS
      && Phaser.Math.Distance.Between(x, y, CORE_X, CORE_Y) <= radius + 10) this.damageCore(now, damage);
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
    for (const guard of this.guards) {
      guard.carrier?.destroy();
      guard.sprite.destroy();
    }
    for (const carrier of this.emptyCarriers) carrier.sprite?.destroy();
    this.emptyCarriers = [];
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
    this.clearWarnings();
    const bossScore = 8500;
    this.score += bossScore;
    soundManager.playStageClear();
    this.render(now);
    this.emitHud();
    this.explode(CORE_X, CORE_Y, 36);
    const data: VictorySceneData = {
      characterId: this.char.id,
      stageScore: this.score,
      rescuedAllies: this.rescued,
      livesRemaining: this.lives,
      practice: this.settings.practice,
      stageTally: {
        startScore: this.startScore, killsCount: this.killsCount, killsScore: this.killsScore, bossScore,
        otherScore: this.otherScore, elapsedSeconds: getElapsedSeconds(now - this.sectionStartedAt),
        timeBonus: computeTimeBonus(now - this.sectionStartedAt),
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
    const applyBonus = () => this.applySectionBonus();
    const nextSection = () => this.advanceSection();
    events.on(HUD_EVENTS.REQUEST_SYNC, sync);
    events.on(HUD_EVENTS.PAUSE_OPENED, pause);
    events.on(HUD_EVENTS.PAUSE_RESUME, resume);
    events.on(HUD_EVENTS.ORIENTATION_LOCKED, orientation);
    events.on(HUD_EVENTS.RESTART_STAGE, restartStage);
    events.on(HUD_EVENTS.RESTART_REQUESTED, restartRun);
    events.on(HUD_EVENTS.CONTINUE_ACCEPTED, continueRun);
    events.on(HUD_EVENTS.CONTINUE_EXPIRED, expire);
    events.on(HUD_EVENTS.STAGE_CLEAR_BONUS_APPLY, applyBonus);
    events.on(HUD_EVENTS.STAGE_CLEAR_COMPLETE, nextSection);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      events.off(HUD_EVENTS.REQUEST_SYNC, sync);
      events.off(HUD_EVENTS.PAUSE_OPENED, pause);
      events.off(HUD_EVENTS.PAUSE_RESUME, resume);
      events.off(HUD_EVENTS.ORIENTATION_LOCKED, orientation);
      events.off(HUD_EVENTS.RESTART_STAGE, restartStage);
      events.off(HUD_EVENTS.RESTART_REQUESTED, restartRun);
      events.off(HUD_EVENTS.CONTINUE_ACCEPTED, continueRun);
      events.off(HUD_EVENTS.CONTINUE_EXPIRED, expire);
      events.off(HUD_EVENTS.STAGE_CLEAR_BONUS_APPLY, applyBonus);
      events.off(HUD_EVENTS.STAGE_CLEAR_COMPLETE, nextSection);
      inputManager.detachScene(this);
      inputManager.reset();
      touchControls.setGameplayVisible(false);
      delete document.documentElement.dataset.convoyDeck;
      delete document.documentElement.dataset.convoyCore;
      delete document.documentElement.dataset.convoyTime;
      delete document.documentElement.dataset.convoyState;
      delete document.documentElement.dataset.convoyDodge;
      delete document.documentElement.dataset.convoyPlayerX;
      delete document.documentElement.dataset.convoyGrounded;
      delete document.documentElement.dataset.convoySection;
      delete document.documentElement.dataset.convoyBoardable;
      delete document.documentElement.dataset.convoyCoreHp;
      delete document.documentElement.dataset.convoyLives;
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
      elapsedSeconds: getElapsedSeconds(this.clock.now - this.sectionStartedAt), stage: `STAGE 3-${this.section}`, isGameOver: this.state === 'over',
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

  private clearWarnings(): void {
    for (const cue of this.warnings.values()) cue.sprite?.destroy();
    this.warnings.clear();
  }

  private explode(x: number, y: number, radius: number): void {
    spawnExplosionSprite(this, x, y, radius);
    this.impact(x, y, radius, 0xfb923c);
  }

  private render(now: number): void {
    this.far.tilePositionX = Math.floor(now * 0.024);
    this.near.tilePositionX = Math.floor(now * 0.068);
    this.carts.clear();
    this.fx.clear();
    if (this.section === 1) {
      const entry = Math.min(1, now / 1300);
      const railWidth = Math.round(WIDTH * entry);
      this.drawRail(REINFORCEMENT_RAIL_Y, now, 0x918177, 11, WIDTH - railWidth);
    }
    this.drawRail(ENEMY_RAIL_Y, now, this.boss ? 0xa18b72 : 0x716e75, 10);
    this.drawRail(CONVOY_RAIL_Y, now, 0xbeb1a3, 15);
    this.carts.fillStyle(0x060810, 0.8).fillRect(0, CONVOY_RAIL_Y + 15, WIDTH, HEIGHT - CONVOY_RAIL_Y - 15);

    this.emptyCarriers = this.emptyCarriers.filter((carrier) => {
      const progress = (now - carrier.departedAt) / 1300;
      if (progress >= 1) {
        carrier.sprite?.destroy();
        return false;
      }
      const x = Math.round(Phaser.Math.Linear(carrier.x, carrier.exitX, progress));
      if (carrier.sprite) carrier.sprite.setX(x);
      else this.drawFallbackCart(x - 24, 48, REINFORCEMENT_RAIL_Y - 11, REINFORCEMENT_RAIL_Y, 0x694d43);
      return true;
    });
    for (const guard of this.guards) {
      const { sprite, side, nextShot, flashUntil } = guard;
      if (side === 'above') {
        this.fx.fillStyle(0xfbbf24, 0.7).fillRect(sprite.x + 10, sprite.y - 15, 4, 3);
        continue;
      }
      if (side !== 'wagon') {
        const { carrierX, carrierY } = getConvoyGuardApproach(now - guard.enteredAt, side, this.decks[0].y);
        if (!guard.carrier) this.drawFallbackCart(carrierX - 24, 48, carrierY, REINFORCEMENT_RAIL_Y, 0x694d43);
        this.carts.fillStyle(0xfbbf24).fillRect(carrierX + (side === 'left' ? 19 : -21), carrierY - 3, 3, 3);
      }
      const elapsed = now - guard.enteredAt;
      const canAttack = side === 'wagon' ? Number.isFinite(nextShot) : elapsed >= GUARD_BOARD_MS && guard.landed;
      if (canAttack && (nextShot - now < 380 || flashUntil > now)) {
        const { x, y } = guardMuzzle(guard);
        const firing = flashUntil > now;
        this.fx.fillStyle(firing ? 0xffedd5 : 0xfbbf24, firing ? 1 : 0.78)
          .fillCircle(x, y, firing ? 4 : 2);
      }
    }

    for (const deck of this.decks) {
      const visible = deck.x < WIDTH;
      const art = this.cartArt.get(deck.id);
      if (art) art.setPosition(deck.x, deck.railY).setVisible(visible);
      else if (visible) this.drawFallbackCart(deck.x, deck.width, deck.y, deck.railY, deck.id === 'home' ? 0x457188 : 0x6b473d);
    }
    const upTarget = getBoardingTarget(this.decks, this.deck, this.playerX, true, false);
    const downTarget = getBoardingTarget(this.decks, this.deck, this.playerX, false, true);
    const targetId = this.crossing?.target ?? (this.grounded ? upTarget ?? downTarget : null);
    const target = this.decks.find((deck) => deck.id === targetId);
    if (target) {
      const x = this.crossing?.endX ?? getCrossingLandingX(target, this.deck);
      this.fx.fillStyle(0xfde68a, 0.88).fillRect(x - 9, target.y - 1, 18, 2);
      if (this.crossing) this.fx.fillStyle(0x141522, 0.65).fillEllipse(x, target.y - 3, 15, 4);
    }
    const locomotive = this.cartArt.get('locomotive');
    if (locomotive) locomotive.setVisible(this.boss);
    if (this.bossStartedAt !== null) {
      const remaining = this.bossStartedAt + LOCOMOTIVE_ENTRY_MS - now;
      const progress = 1 - Phaser.Math.Clamp(remaining / LOCOMOTIVE_ROLL_IN_MS, 0, 1);
      const coreX = CORE_X + Math.round((1 - progress) * 235);
      const x = coreX - 116;
      if (locomotive) {
        const key = this.openVisual && this.textures.exists(assetKey('open')) ? assetKey('open') : assetKey('locomotive');
        if (locomotive.texture.key !== key) locomotive.setTexture(key);
        locomotive.setPosition(x, ENEMY_RAIL_Y);
      } else {
        this.drawFallbackCart(x, 231, ENEMY_RAIL_Y - 48, ENEMY_RAIL_Y, 0x55424a);
        this.carts.fillStyle(0x273442).fillRect(x + 23, ENEMY_RAIL_Y - 67, 100, 18);
      }
      const pulse = Math.floor(now / 150) % 2 === 0 ? 0.92 : 0.65;
      this.fx.lineStyle(1, this.openVisual ? 0xfde047 : 0x9ca3af, this.openVisual ? pulse : 0.45)
        .strokeRect(coreX - 10, CORE_Y - 9, 20, 18);
      if (!locomotive || this.openVisual && !this.textures.exists(assetKey('open'))) {
        this.fx.fillStyle(this.openVisual ? 0xf59e0b : 0x293440, this.openVisual ? 0.7 : 0.9)
          .fillRect(coreX - 8, CORE_Y - 6, 16, 12);
      }
    }
    for (const [, cue] of this.warnings) {
      const wagon = this.decks.find((deck) => deck.id === cue.deck)!;
      const x = wagon.x + cue.offset;
      const y = wagon.y;
      const color = cue.kind === 'sweep' ? 0xf472b6 : 0xfb923c;
      const remain = Math.max(0, cue.impactAt - now);
      const fade = remain < 300 ? 0.55 + 0.28 * Math.sin(now / 45) : 0.52;
      this.fx.fillStyle(color, fade).fillRect(x - cue.radius, y - 2, cue.radius * 2, 4);
      this.fx.lineStyle(1, color, 0.8).strokeEllipse(x, y - 3, cue.radius * 2, 10);
      if (cue.kind === 'bomb') {
        const progress = (now - cue.droppedAt) / (cue.impactAt - cue.droppedAt);
        const bombY = Phaser.Math.Linear(cue.startY, y - 5, progress * progress);
        cue.sprite?.setPosition(x, bombY).setAngle(Math.floor(progress * 360));
      }
    }

    const boardable = this.state === 'play' && this.grounded && this.deck === 'home' && upTarget === 'rescue';
    this.boardingHintVisible = boardable && (!this.boardingHintSeen || this.boardingHintVisible);
    this.boardingHintSeen ||= this.boardingHintVisible;
    this.banner.setPosition(177, 120).setVisible(this.boardingHintVisible);
    this.hint.setPosition(177, 120).setVisible(this.boardingHintVisible);
    document.documentElement.dataset.convoyDeck = this.deck;
    document.documentElement.dataset.convoyCore = this.openVisual ? 'open' : 'closed';
    document.documentElement.dataset.convoyTime = String(getElapsedSeconds(now));
    document.documentElement.dataset.convoyState = this.state;
    if (import.meta.env.DEV) {
      const dataset = document.documentElement.dataset;
      dataset.convoyPlayerX = String(Math.round(this.playerX));
      dataset.convoyGrounded = String(this.grounded);
      dataset.convoySection = this.boss ? 'locomotive' : this.boardingStartedAt === null ? 'pursuit' : 'boarding';
      dataset.convoyBoardable = String(boardable);
      dataset.convoyCoreHp = String(this.combat.snapshot(now).coreHp);
      dataset.convoyLives = String(this.lives);
      const warning = this.warnings.values().next().value;
      const wagon = warning && this.decks.find((deck) => deck.id === warning.deck);
      dataset.convoyDodge = warning && wagon
        ? [wagon.x + warning.offset, warning.radius, Math.max(0, warning.impactAt - now)].map(Math.round).join(',')
        : '';
    }
  }

  private drawRail(y: number, now: number, color: number, depth: number, fromX = 0): void {
    const shift = Math.floor(now * (y === CONVOY_RAIL_Y ? 0.12 : 0.095)) % 18;
    this.carts.fillStyle(0x16161e).fillRect(fromX, y, WIDTH - fromX, depth);
    for (let x = fromX - shift + 18; x < WIDTH; x += 18) {
      this.carts.fillStyle(0x594637).fillRect(x, y + 2, 7, depth - 2);
      this.carts.fillStyle(0x907358).fillRect(x + 1, y + 3, 1, depth - 5);
      this.carts.fillStyle(0xb49876).fillRect(x + 4, y + 4, 2, 1);
    }
    this.carts.fillStyle(color).fillRect(fromX, y, WIDTH - fromX, 2);
    this.carts.fillStyle(0x49444a).fillRect(fromX, y + depth - 2, WIDTH - fromX, 2);
  }

  private drawFallbackCart(x: number, width: number, roof: number, rail: number, color: number): void {
    const g = this.carts;
    const h = rail - roof - 5;
    g.fillStyle(0x151823).fillRect(x, roof, width, h);
    g.fillStyle(color).fillRect(x + 3, roof + 2, width - 6, h - 3);
    g.fillStyle(0xc2a475).fillRect(x + 3, roof, width - 6, 1);
    g.fillStyle(0x17151e).fillCircle(x + 15, rail - 4, 4).fillCircle(x + width - 15, rail - 4, 4);
  }
}
