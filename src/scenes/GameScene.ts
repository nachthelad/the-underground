import Phaser from 'phaser';
import { ABYSS_SIGNS, DYNAMO_SITES } from '../config/abyss';
import { FOUNDRY_SECTORS } from '../config/foundry';
import { MINE_SECTORS } from '../config/mine';
import { FoundryDecor } from '../systems/FoundryDecor';
import { FoundryEquipment } from '../systems/FoundryEquipment';
import { sampleMagmaGeyser, type MagmaGeyserPhase } from '../systems/foundryMath';
import { MineDecor, throwMetal } from '../systems/MineDecor';
import { MineEquipment } from '../systems/MineEquipment';
import { mortarImpact } from '../systems/mineMath';
import { safeKnockbackFromX } from '../entities/vulcanPattern';
import {
  ANIM_KEYS,
  ASSET_KEYS,
  PARALLAX_CONFIG,
  isRealAssetLoaded,
} from '../config/assets';
import {
  DEFAULT_CHARACTER_ID,
  getCharacterConfig,
  type CharacterId,
} from '../config/characters';
import {
  CAMERA_CONFIG,
  CRATE_CONFIG,
  DEPTHS,
  ENEMY_CONFIG,
  GAME_CONFIG,
  HUD_EVENTS,
  PLAYER_CONFIG,
  SCENE_KEYS,
  TEXTURE_KEYS,
  getCrateHitDamage,
} from '../config/constants';
import {
  getStageConfig,
  type CampaignNextStageId,
  type CarryOverState,
  type GameSceneInitData,
  type MagmaHazardDef,
  type RoamingEnemyDef,
  type StageConfig,
} from '../config/levels';
import type {
  BossHpSnapshot,
  BossWarningPayload,
  ContinuePromptPayload,
  GameOverPayload,
  HudSnapshot,
  StageClearSnapshot,
  VictorySceneData,
} from '../config/weapons';
import { AllyNpc } from '../entities/AllyNpc';
import { DepthMine } from '../entities/DepthMine';
import { CITADEL_SIGNS, FUEL_SITES } from '../config/citadel';
import { CitadelDecor } from '../systems/CitadelDecor';
import { BastionEntrance, wreckBastion } from '../systems/BastionEffects';
import { FuelDepot } from '../systems/CitadelEquipment';
import { CitadelTimeline } from '../systems/citadelMath';
import { Sniper } from '../entities/Sniper';
import { WallTurret } from '../entities/WallTurret';
import { BastionTank } from '../entities/BastionTank';
import { Dynamo } from '../entities/Dynamo';
import { Leviathan } from '../entities/Leviathan';
import { VoltRay } from '../entities/VoltRay';
import {
  Enemy,
  type EnemyCallbacks,
  type EnemyFireRequest,
} from '../entities/Enemy';
import { MechWalker } from '../entities/MechWalker';
import { Pickup, type PickupKind } from '../entities/Pickup';
import {
  Player,
  type PlayerFireEvent,
  type PlayerGrenadeEvent,
  type PlayerMeleeEvent,
} from '../entities/Player';
import {
  BossMortar,
  EnemyProjectile,
  Grenade,
  Projectile,
} from '../entities/Projectile';
import { Rifleman } from '../entities/Rifleman';
import { ShieldTrooper } from '../entities/ShieldTrooper';
import { SpiderDrone } from '../entities/SpiderDrone';
import {
  TerraDreadnought,
  type BossMortarRequest,
} from '../entities/TerraDreadnought';
import {
  VulcanBoss,
  type VulcanProjectileRequest,
} from '../entities/VulcanBoss';
import { GameClock } from '../systems/GameClock';
import { TideEffects, cityTint } from '../systems/TideEffects';
import { TIDE } from '../systems/tide';
import { highScoreManager } from '../systems/HighScoreManager';
import {
  canPersistScoreForMode,
  getRunModeRules,
  resolveRunMode,
  submitScoreForMode,
  type RunMode,
  type RunModeRules,
} from '../systems/runMode';
import { formatStageCode } from '../systems/ranking';
import { createPixelText } from '../systems/PixelFont';
import { soundManager } from '../systems/SoundManager';
import { computeTimeBonus, getElapsedSeconds } from '../systems/stageTime';
import {
  applyStageBonusOnce,
  buildStageTally,
  createStageBonusGuard,
  type StageTallyInput,
  type StageBonusGuardState,
} from '../systems/stageTally';
import {
  WaveManager,
  type WaveEnemySpawn,
} from '../systems/WaveManager';
import { touchControls } from '../ui/TouchControls';
import { spawnExplosionSprite, spawnMuzzleFlash } from '../utils/combatEffects';
import { createHangingSectorSign } from '../utils/sectorSign';
import { drawRappelRope, getEntityCenterY, safePlay } from '../utils/spriteHelpers';
import type { ConvoySceneInitData } from './ConvoyScene';

interface CrateObject extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  dropKind?: PickupKind;
}

type ActiveBoss = TerraDreadnought | VulcanBoss | Leviathan | BastionTank;

interface MagmaHazardRuntime {
  readonly def: MagmaHazardDef;
  state: MagmaGeyserPhase;
  suppressedUntilMs: number;
  orb: Phaser.Physics.Arcade.Sprite;
  surge: Phaser.GameObjects.Sprite;
  nextSparkAt: number;
}

export class GameScene extends Phaser.Scene {
  private stageConfig!: StageConfig;
  private runMode: RunMode = 'arcade';
  private runRules: RunModeRules = getRunModeRules('arcade');
  private characterId: CharacterId = DEFAULT_CHARACTER_ID;
  private carryOverState: CarryOverState | null = null;
  private initialCarryOverState: CarryOverState | null = null;

  private player!: Player;
  private bgFar!: Phaser.GameObjects.TileSprite;
  private bgMid!: Phaser.GameObjects.TileSprite;
  private openingShield: ShieldTrooper | null = null;
  private meleeHint: Phaser.GameObjects.Container | null = null;

  private groundGroup!: Phaser.Physics.Arcade.StaticGroup;
  private oneWayPlatforms!: Phaser.Physics.Arcade.StaticGroup;
  private lavaZones!: Phaser.Physics.Arcade.StaticGroup;
  private lavaTiles: Phaser.GameObjects.TileSprite[] = [];
  private hazardGraphics!: Phaser.GameObjects.Graphics;
  private magmaHazards: MagmaHazardRuntime[] = [];
  private tide: TideEffects | null = null;
  private mine: MineDecor | null = null;
  private equipment: MineEquipment | null = null;
  private foundry: FoundryDecor | null = null;
  private foundryEquipment: FoundryEquipment | null = null;
  private citadel: CitadelDecor | null = null;
  private bastionEntrance?: BastionEntrance;
  private timeline?: CitadelTimeline;
  private generatorsDestroyed = 0;

  private crates!: Phaser.Physics.Arcade.StaticGroup;
  private projectiles!: Phaser.Physics.Arcade.Group;
  private enemyProjectiles!: Phaser.Physics.Arcade.Group;
  private bossMortars!: Phaser.Physics.Arcade.Group;
  private grenades!: Phaser.Physics.Arcade.Group;
  private enemies!: Phaser.GameObjects.Group;
  private allies!: Phaser.GameObjects.Group;
  private pickups!: Phaser.GameObjects.Group;

  private debrisEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private shieldSparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private laserSparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private smokeEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;

  private waveManager!: WaveManager;
  private enemyCallbacks!: EnemyCallbacks;
  private boss: ActiveBoss | null = null;

  private bossSupplyEvent: Pick<Phaser.Time.TimerEvent, 'remove'> | null = null;
  private bossSpawnTimer: Pick<Phaser.Time.TimerEvent, 'remove'> | null = null;
  private stageTransitionTimer: Phaser.Time.TimerEvent | null = null;
  private bossSupplyIndex = 0;
  private supplyCageActive = false;

  private lastSafePos: { x: number; y: number } = {
    x: PLAYER_CONFIG.SPAWN_X,
    y: PLAYER_CONFIG.SPAWN_Y,
  };

  private cameraLockX = 0;
  private score = 0;
  private stageStartScore = 0;
  private stageKillsCount = 0;
  private stageKillsScore = 0;
  private stageBossScore = 0;
  private stageOtherScore = 0;
  private pendingStageBonus = 0;
  private stageBonusGuard: StageBonusGuardState | null = null;
  private pendingNextStageId: CampaignNextStageId | null = null;
  private credits: number = GAME_CONFIG.INITIAL_CREDITS;
  private rescuedAllies = 0;
  private lastEmittedElapsedSeconds = 0;
  private isGameOver = false;
  private isStageEnding = false;
  private isPaused = false;
  private isOrientationPaused = false;
  private isContinueActive = false;
  private isTransitioning = false;
  private readonly gameClock = new GameClock();
  private hitstopRemainingMs = 0;

  private idleAdvanceX = 0;
  private idleTimerMs = 0;

  constructor() {
    super(SCENE_KEYS.GAME);
  }

  public init(data?: GameSceneInitData): void {
    this.runMode = resolveRunMode(data?.practice);
    this.runRules = getRunModeRules(this.runMode);
    this.stageConfig = getStageConfig(
      this.runRules.isPractice ? 1 : (data?.stageId ?? 1)
    );
    this.characterId = this.runRules.isPractice
      ? DEFAULT_CHARACTER_ID
      : (data?.characterId ??
          data?.carryOverState?.characterId ??
          DEFAULT_CHARACTER_ID);
    this.carryOverState = this.runRules.canUseCarryOver
      ? (data?.carryOverState ?? null)
      : null;
    this.initialCarryOverState =
      this.runRules.canUseCarryOver && data?.carryOverState
        ? { ...data.carryOverState }
        : null;
  }

  public create(): void {
    soundManager.bindAutoUnlock();
    soundManager.playMusic(`stage${this.stageConfig.id}`);

    this.cameraLockX = 0;
    this.score = this.carryOverState?.score ?? 0;
    this.stageStartScore = this.score;
    this.stageKillsCount = 0;
    this.stageKillsScore = 0;
    this.stageBossScore = 0;
    this.stageOtherScore = 0;
    this.pendingStageBonus = 0;
    this.stageBonusGuard = null;
    this.pendingNextStageId = null;
    this.credits = GAME_CONFIG.INITIAL_CREDITS;
    this.rescuedAllies = this.carryOverState?.rescuedAllies ?? 0;
    this.isGameOver = false;
    this.isStageEnding = false;
    this.isPaused = false;
    this.isOrientationPaused = false;
    this.isContinueActive = false;
    this.isTransitioning = false;
    this.gameClock.reset();
    this.lastEmittedElapsedSeconds = 0;
    this.hitstopRemainingMs = 0;
    this.tweens.timeScale = 1;
    this.physics.world.resume();
    this.boss = null;
    this.bastionEntrance = undefined;
    this.bossSupplyEvent = null;
    this.bossSpawnTimer = null;
    this.stageTransitionTimer = null;
    this.bossSupplyIndex = 0;
    this.supplyCageActive = false;
    this.lavaTiles = [];
    this.magmaHazards = [];
    this.openingShield = null;
    this.meleeHint = null;
    this.generatorsDestroyed = 0;
    this.idleAdvanceX = this.stageConfig.spawnX;
    this.idleTimerMs = 0;
    this.lastSafePos = {
      x: this.stageConfig.spawnX,
      y: this.stageConfig.spawnY,
    };

    this.physics.world.setBounds(
      0,
      0,
      this.stageConfig.worldWidth,
      GAME_CONFIG.WORLD_HEIGHT
    );

    this.enemyCallbacks = {
      onFire: (req) => this.handleEnemyFire(req),
      onKilled: (enemy) => this.handleEnemyKilled(enemy),
      onShieldBlock: (x, y) => this.handleShieldBlock(x, y),
      onSmoke: (x, y) => this.smokeEmitter.emitParticleAt(x, y, 1),
    };

    this.createParallaxBackground();
    this.mine = this.stageConfig.id === 1 ? new MineDecor(this, this.bgFar, this.bgMid) : null;
    this.foundry =
      this.stageConfig.id === 2
        ? new FoundryDecor(this, this.bgFar, this.bgMid, this.stageConfig.worldWidth)
        : null;
    this.tide = this.stageConfig.id === 4 ? new TideEffects(this) : null;
    this.citadel = this.stageConfig.id === 5 ? new CitadelDecor(this, this.bgFar, this.bgMid, (x,y) => {
      soundManager.playExplosion(false);
      this.spawnExplosionFx(x, y, 60);
      this.cameras.main.shake(120, 0.004);
    }) : null;
    this.timeline = this.citadel ? new CitadelTimeline(this.gameClock) : undefined;
    this.createStageGeometry();
    this.createLavaAndHazards();
    this.createCrates();
    this.createParticleEmitters();
    this.createEntityPools();
    this.createPlayer();
    const equipmentFx = {
      text: (x: number, y: number, label: string, color: string) =>
        this.spawnFloatingText(
          Phaser.Math.Clamp(x, this.cameraLockX + 65, this.cameraLockX + 415),
          y,
          label,
          color
        ),
      award: (points: number, life: boolean) => {
        this.score += points;
        this.stageOtherScore += points;
        if (life) this.player.addLife();
        this.emitHudState();
      },
      blast: (x: number, y: number, r: number, d: number) =>
        this.triggerExplosion(x, y, r, d),
      puff: (x: number, y: number) => {
        this.smokeEmitter.emitParticleAt(x, y, 4);
        this.sparkEmitter.emitParticleAt(x, y, 5);
      },
      enemies: () => this.enemies.getChildren() as Enemy[],
    };
    this.equipment = this.mine
      ? new MineEquipment(this, this.oneWayPlatforms, equipmentFx)
      : null;
    this.foundryEquipment = this.foundry
      ? new FoundryEquipment(this, {
          ...equipmentFx,
          coolGeysers: (originX, radius, untilMs) =>
            this.coolNearbyMagmaGeysers(originX, radius, untilMs),
        })
      : null;
    this.populateStageEntities();
    this.createWaveManager();
    this.setupCollisions();
    this.setupCamera();
    if (import.meta.env.DEV) {
      this.setupDebugKeys();
    }
    this.setupHudAndTimer();
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.scene = SCENE_KEYS.GAME;
      document.documentElement.dataset.stage = String(this.stageConfig.id);
      document.documentElement.dataset.bossArena = 'false';
      if (this.runRules.isPractice) {
        document.documentElement.dataset.practice = 'true';
      } else {
        delete document.documentElement.dataset.practice;
      }
    }
    touchControls.setGameplayVisible(true);

    if (touchControls.isPortraitLocked()) {
      this.handleOrientationLock(true);
    }

    this.cameras.main.fadeIn(360, 0, 0, 0);
  }

  public override update(_time: number, delta: number): void {
    if (this.hitstopRemainingMs > 0) {
      this.hitstopRemainingMs -= delta;
      if (this.hitstopRemainingMs <= 0) {
        this.hitstopRemainingMs = 0;
        if (!this.isPaused && !this.isContinueActive) {
          this.physics.world.resume();
          this.tweens.timeScale = 1;
        }
      }
      return;
    }

    if (this.isGameOver || this.isStageEnding) {
      this.animateLavaSurface(delta);
      return;
    }

    const now = this.gameClock.advance(delta);
    const elapsedSeconds = getElapsedSeconds(now);
    if (elapsedSeconds !== this.lastEmittedElapsedSeconds) {
      this.lastEmittedElapsedSeconds = elapsedSeconds;
      this.emitHudState();
    }

    const locked = this.waveManager.isLocked();
    const maxPlayerX = locked
      ? this.cameraLockX + GAME_CONFIG.WIDTH
      : this.stageConfig.worldWidth;

    if (this.tide) {
      const wasSubmerged = this.tide.submerged;
      this.tide.update(now, this.player, this.cameraLockX);
      if (wasSubmerged !== this.tide.submerged) this.emitHudState();
    }
    this.player.updatePlayer(now, delta, this.cameraLockX, maxPlayerX, this.tide?.surfaceY);
    if (this.isStageEnding || this.isGameOver || this.isContinueActive) return;
    this.timeline?.update();
    this.citadel?.update(now, this.player, this.cameraLockX);
    if (this.isGameOver || this.isContinueActive) return;
    this.updateLastSafePosition();
    this.waveManager.update(this.player.x);
    this.updateCamera();
    this.updateMeleeHint();
    this.updateParallax();
    this.mine?.update(now, delta, this.cameraLockX, this.waveManager.isLocked());
    this.equipment?.update(now, this.player.x, this.projectiles);
    this.foundry?.update(now, delta, this.cameraLockX, this.waveManager.isLocked());
    this.foundryEquipment?.update(now, this.player.x, this.projectiles);
    this.animateLavaSurface(delta);

    const scrollX = this.cameras.main.scrollX;

    this.updateMagmaHazards(now, scrollX);
    this.checkLavaFallFailsafe(now);

    const enemyList = this.enemies.getChildren() as Enemy[];
    const lavaSurfaceY = this.stageConfig.palette.lavaSurfaceY;
    const hasLava = this.stageConfig.lavaPits.length > 0;

    for (const enemy of [...enemyList]) {
      if (!enemy.active) continue;
      if (enemy.isRappelling()) continue;
      enemy.updateEnemy(now, delta, this.player, scrollX);

      // Anti-softlock: if a non-boss ground enemy falls into a lava pit, eliminate it cleanly
      if (
        hasLava &&
        enemy.active &&
        !enemy.getIsDead() &&
        enemy !== this.boss &&
        enemy.y > lavaSurfaceY + 12
      ) {
        this.waveManager.notifyEnemyKilled(enemy);
        this.sparkEmitter.emitParticleAt(enemy.x, lavaSurfaceY, 8);
        enemy.destroy();
      }
    }

    if (this.bastionEntrance?.update(now, this.boss)) this.bastionEntrance = undefined;

    const allyList = this.allies.getChildren() as AllyNpc[];
    for (const ally of [...allyList]) {
      if (ally.active) {
        ally.updateAlly(scrollX);
      }
    }

    this.updateIdleGoPrompt(delta, scrollX);
  }

  private setupDebugKeys(): void {
    if (!import.meta.env.DEV) return;
    const kb = this.input.keyboard!;
    // Capture debug keys so browser shortcuts don't hijack them,
    // and bind event-driven listeners so even instantaneous taps always fire.
    kb.addCapture([
      Phaser.Input.Keyboard.KeyCodes.F2,
      Phaser.Input.Keyboard.KeyCodes.F3,
      Phaser.Input.Keyboard.KeyCodes.F4,
      Phaser.Input.Keyboard.KeyCodes.F6,
    ]);

    const jumpTo = (stageId: 2 | 5) => (event: KeyboardEvent): void => {
      event.preventDefault();
      if (
        this.runRules.isPractice ||
        this.isPaused ||
        this.isContinueActive ||
        this.isTransitioning
      ) {
        return;
      }
      const carryOver: CarryOverState | undefined =
        !this.isGameOver && !this.isStageEnding
          ? this.captureCarryOverState()
          : undefined;
      this.scene.restart({
        stageId,
        characterId: this.characterId,
        carryOverState: carryOver,
      });
    };

    const onF2 = jumpTo(2);
    const onF6 = jumpTo(5);
    const onF3 = (event: KeyboardEvent): void => {
      event.preventDefault();
      if (this.isPaused || this.isContinueActive || this.isTransitioning) {
        return;
      }
      this.debugWarpToBossArena();
    };

    const onF4 = (event: KeyboardEvent): void => {
      event.preventDefault();
      if (
        this.runRules.isPractice ||
        this.isPaused ||
        this.isContinueActive ||
        this.isTransitioning ||
        this.isGameOver ||
        this.isStageEnding
      ) return;

      const data: ConvoySceneInitData = {
        characterId: this.characterId,
        carryOverState: this.captureCarryOverState(),
      };
      this.scene.stop(SCENE_KEYS.HUD);
      this.scene.start(SCENE_KEYS.CONVOY, data);
    };

    kb.on('keydown-F6', onF6);
    kb.on('keydown-F2', onF2);
    kb.on('keydown-F3', onF3);
    kb.on('keydown-F4', onF4);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb.off('keydown-F6', onF6);
      kb.off('keydown-F2', onF2);
      kb.off('keydown-F3', onF3);
      kb.off('keydown-F4', onF4);
    });
  }

  private debugWarpToBossArena(): void {
    if (this.isGameOver || this.isStageEnding) return;
    if (this.waveManager.isInBossArena()) return;

    const bossCfg = this.stageConfig.boss;
    this.clearActiveEnemyHazards();
    for (const enemy of [...(this.enemies.getChildren() as Enemy[])]) {
      if (enemy.active) {
        enemy.destroy();
      }
    }

    this.player.teleportTo(bossCfg.teleportX, bossCfg.teleportY);
    this.lastSafePos = { x: bossCfg.teleportX, y: bossCfg.teleportY };
    this.cameraLockX = bossCfg.arenaLeftX;
    this.cameras.main.scrollX = bossCfg.arenaLeftX;
    this.idleAdvanceX = bossCfg.teleportX;
    this.idleTimerMs = 0;

    this.waveManager.skipToBossArena();
    this.spawnFloatingText(
      bossCfg.teleportX,
      bossCfg.teleportY - 36,
      'WARP: BOSS ARENA',
      '#38bdf8'
    );
  }

  private createParallaxBackground(): void {
    const pal = this.stageConfig.palette;
    const worldW = this.stageConfig.worldWidth;

    this.bgFar = this.add
      .tileSprite(
        0,
        0,
        GAME_CONFIG.WIDTH,
        GAME_CONFIG.HEIGHT,
        pal.bgFarKey
      )
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTHS.BG_FAR);

    this.bgMid = this.add
      .tileSprite(
        0,
        0,
        GAME_CONFIG.WIDTH,
        GAME_CONFIG.HEIGHT,
        pal.bgMidKey
      )
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTHS.BG_MID);

    this.add
      .rectangle(0, 0, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT, 0x080c14, this.stageConfig.id === 4 ? 0.2 : 0.25)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTHS.BG_MID + 0.5);

    if (this.stageConfig.id === 1) {
      for (const sector of MINE_SECTORS) {
        createHangingSectorSign(this, sector.sign, {
          label: sector.name, theme: sector.sign > 4320 ? 'boss' : 'industrial',
          signY: 53, depth: DEPTHS.PLATFORMS - 1,
        });
      }
      return;
    }
    if (this.stageConfig.id === 2) {
      for (const sector of FOUNDRY_SECTORS) {
        createHangingSectorSign(this, sector.sign, {
          label: sector.name,
          theme: sector.sign >= this.stageConfig.boss.arenaLeftX ? 'boss' : 'volcanic',
          isVolcanicBackdrop: true,
          signY: 53,
          depth: DEPTHS.PLATFORMS - 1,
        });
      }
      return;
    }
    if (this.stageConfig.id === 4 || this.stageConfig.id === 5) {
      for (const [x, label] of this.stageConfig.id === 5 ? CITADEL_SIGNS : ABYSS_SIGNS) {
        createHangingSectorSign(this, x, {
          label,
          theme: x >= this.stageConfig.boss.arenaLeftX ? 'boss' : 'industrial',
          signY: 55,
          depth: DEPTHS.BG_MID + 1,
        });
      }
      return;
    }

    for (let x = 160; x < worldW; x += 400) {
      const meters = Math.round((x / 3200) * 1000);
      const isBossSection = x >= this.stageConfig.boss.arenaLeftX + 180;
      const isVolcanic = this.stageConfig.id === 2;
      const label = isBossSection
        ? pal.bossSectorLabel
        : `${pal.sectorPrefix}-${String(meters).padStart(3, '0')}M`;

      createHangingSectorSign(this, x, {
        label,
        theme: isBossSection ? 'boss' : isVolcanic ? 'volcanic' : 'industrial',
        isVolcanicBackdrop: isVolcanic,
        signY: 60,
        depth: DEPTHS.BG_MID + 1,
      });
    }

    // Industrial armored bulkhead door framing the right end of the Boss Arena
    const bulkhead = this.add.graphics().setDepth(DEPTHS.BG_MID + 2);
    const rightWallX = worldW - 26;
    const wallTop = 28;
    const wallH = GAME_CONFIG.GROUND_Y - wallTop;
    const isVolcanic = this.stageConfig.id === 2;

    // Outer dark iron shadow & frame
    bulkhead.fillStyle(0x0c0e14, 1);
    bulkhead.fillRect(rightWallX - 2, wallTop, 28, wallH);
    bulkhead.fillStyle(isVolcanic ? 0x3b1f1c : 0x2b313c, 1);
    bulkhead.fillRect(rightWallX, wallTop, 26, wallH);

    // Metallic bevel highlight on left edge
    bulkhead.fillStyle(isVolcanic ? 0x8c5239 : 0x64748b, 1);
    bulkhead.fillRect(rightWallX, wallTop, 2, wallH);
    bulkhead.fillStyle(0x111318, 1);
    bulkhead.fillRect(rightWallX + 2, wallTop, 1, wallH);

    // Vertical hazard stripe trim along inner blast-door edge
    const stripeCol = isVolcanic ? 0xea580c : 0xd99b26;
    bulkhead.fillStyle(0x14161b, 1);
    bulkhead.fillRect(rightWallX + 4, wallTop + 4, 6, wallH - 8);
    for (let y = wallTop + 4; y < GAME_CONFIG.GROUND_Y - 6; y += 12) {
      const sh = Math.min(6, GAME_CONFIG.GROUND_Y - 4 - y);
      bulkhead.fillStyle(stripeCol, 0.92);
      bulkhead.fillRect(rightWallX + 4, y, 6, sh);
    }

    // Riveted horizontal armor ribs & blast bolts
    for (let y = wallTop + 14; y < GAME_CONFIG.GROUND_Y - 10; y += 26) {
      bulkhead.fillStyle(0x111318, 1);
      bulkhead.fillRect(rightWallX + 12, y, 14, 3);
      bulkhead.fillStyle(isVolcanic ? 0x6b3a2e : 0x4b5563, 1);
      bulkhead.fillRect(rightWallX + 12, y + 3, 14, 18);
      bulkhead.fillStyle(isVolcanic ? 0x9a5b3e : 0x94a3b8, 1);
      bulkhead.fillRect(rightWallX + 14, y + 5, 2, 2);
      bulkhead.fillRect(rightWallX + 22, y + 5, 2, 2);
      bulkhead.fillRect(rightWallX + 14, y + 17, 2, 2);
      bulkhead.fillRect(rightWallX + 22, y + 17, 2, 2);
    }
  }

  private createStageGeometry(): void {
    const pal = this.stageConfig.palette;
    this.groundGroup = this.physics.add.staticGroup();
    this.oneWayPlatforms = this.physics.add.staticGroup();
    const surfaceEdges = this.add.graphics().setDepth(DEPTHS.PLATFORMS + 1);
    const volcanic = this.stageConfig.id === 2;

    const markWalkableEdge = (x: number, y: number, width: number): void => {
      if (this.stageConfig.id === 4 || this.citadel) return; // Inlaid in the tiles.
      surfaceEdges.fillStyle(volcanic ? 0xfed7aa : 0xbae6fd, 0.9);
      surfaceEdges.fillRect(x, y, width, 1);
      surfaceEdges.fillStyle(volcanic ? 0x9a3412 : 0x1e3a52, 0.88);
      surfaceEdges.fillRect(x, y + 1, width, 1);
      surfaceEdges.fillStyle(volcanic ? 0xfb923c : 0x7dd3fc, 0.88);
      for (let offset = 4; offset + 3 < width; offset += 16) {
        surfaceEdges.fillRect(x + offset, y + 2, 3, 1);
      }
    };

    // Segmented ground floor blocks
    for (const seg of this.stageConfig.groundSegments) {
      const tile = this.add
        .tileSprite(
          seg.x,
          GAME_CONFIG.GROUND_Y,
          seg.width,
          GAME_CONFIG.GROUND_HEIGHT,
          pal.groundTileKey
        )
        .setOrigin(0, 0)
        .setDepth(DEPTHS.PLATFORMS);

      markWalkableEdge(seg.x, GAME_CONFIG.GROUND_Y, seg.width);
      this.groundGroup.add(tile);
      const body = tile.body as Phaser.Physics.Arcade.StaticBody;
      body.updateFromGameObject();
    }

    // Elevated platforms (solid steel decks vs one-way catwalks)
    for (const def of this.stageConfig.platforms) {
      const tile = this.add
        .tileSprite(def.x, def.y, def.width, 12, pal.platformTileKey)
        .setOrigin(0, 0)
        .setDepth(DEPTHS.PLATFORMS);

      markWalkableEdge(def.x, def.y, def.width);
      if (this.mine) {
        for (const x of [def.x, def.x + def.width - 16]) {
          this.add.image(x,def.y,ASSET_KEYS.MINE_CAP).setOrigin(0).setDepth(DEPTHS.PLATFORMS+1);
        }
      } else if (this.foundry && def.solid) {
        for (const x of [def.x, def.x + def.width - 16]) {
          this.add.image(x, def.y, ASSET_KEYS.FOUNDRY_CAP).setOrigin(0).setDepth(DEPTHS.PLATFORMS + 1);
        }
      }
      if (def.solid) {
        this.groundGroup.add(tile);
        const body = tile.body as Phaser.Physics.Arcade.StaticBody;
        body.updateFromGameObject();
      } else {
        this.oneWayPlatforms.add(tile);
        const body = tile.body as Phaser.Physics.Arcade.StaticBody;
        body.updateFromGameObject();
        body.checkCollision.up = true;
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
      }
    }

    // Structural support trusses / scaffold poles (16-bit native TileSprite across all stages)
    const poleKey = this.mine
      ? ASSET_KEYS.MINE_POST
      : this.foundry
        ? ASSET_KEYS.FOUNDRY_POST
        : this.citadel ? ASSET_KEYS.S5_POLE : ASSET_KEYS.S4_POLE;
    for (const pole of this.stageConfig.scaffoldPoles) {
      this.add
        .tileSprite(pole.x, pole.y, 12, pole.height, poleKey)
        .setOrigin(0)
        .setDepth(DEPTHS.PLATFORMS - 1);
    }
  }

  private createLavaAndHazards(): void {
    const lavaSurfaceY = this.stageConfig.palette.lavaSurfaceY;
    const lavaHeight = GAME_CONFIG.WORLD_HEIGHT - lavaSurfaceY;

    this.lavaZones = this.physics.add.staticGroup();
    this.hazardGraphics = this.add.graphics().setDepth(DEPTHS.FX);

    for (const pit of this.stageConfig.lavaPits) {
      // Back ember glow behind platforms/boss
      const glow = this.add.graphics().setDepth(DEPTHS.LAVA_BACK);
      glow.fillStyle(0xf97316, 0.2);
      glow.fillRect(pit.x, lavaSurfaceY - 12, pit.width, 14);
      glow.fillStyle(0xdc2626, 0.35);
      glow.fillRect(pit.x, lavaSurfaceY - 5, pit.width, 8);

      // Foreground animated molten lava surface (boss rises/sinks behind this layer!)
      const tile = this.add
        .tileSprite(
          pit.x,
          lavaSurfaceY,
          pit.width,
          lavaHeight,
          TEXTURE_KEYS.LAVA_TILE
        )
        .setOrigin(0, 0)
        .setDepth(DEPTHS.LAVA_FRONT);
      this.lavaTiles.push(tile);

      // Lava hazard trigger zone slightly recessed so edge footing feels fair
      const zoneW = Math.max(8, pit.width - 4);
      const zone = this.add
        .zone(pit.x + pit.width / 2, lavaSurfaceY + 14, zoneW, 24)
        .setOrigin(0.5);
      this.physics.add.existing(zone, true);
      this.lavaZones.add(zone);
    }

    // Periodic magma fireballs erupting from lava pits with 16-bit animated surge & orb
    const orbKey = isRealAssetLoaded(ASSET_KEYS.FOUNDRY_MAGMA_ORB)
      ? ASSET_KEYS.FOUNDRY_MAGMA_ORB
      : TEXTURE_KEYS.MAGMA_ORB;
    for (const def of this.stageConfig.magmaHazards) {
      const orb = this.physics.add
        .sprite(def.x, lavaSurfaceY + 24, orbKey)
        .setDepth(DEPTHS.PROJECTILES);
      const orbBody = orb.body as Phaser.Physics.Arcade.Body;
      orbBody.setAllowGravity(false);
      orbBody.setSize(12, 12, true);
      if (isRealAssetLoaded(ASSET_KEYS.FOUNDRY_MAGMA_ORB)) {
        safePlay(orb, ANIM_KEYS.FOUNDRY_MAGMA_ORB);
      }
      orb.disableBody(true, true);

      const surge = this.add
        .sprite(def.x, lavaSurfaceY + 2, ASSET_KEYS.FOUNDRY_LAVA_SURGE)
        .setOrigin(0.5, 0.78)
        .setScale(0.62, 0.72)
        .setDepth(DEPTHS.LAVA_FRONT + 1)
        .setVisible(false);
      safePlay(surge, ANIM_KEYS.FOUNDRY_LAVA_SURGE);

      this.magmaHazards.push({
        def,
        state: 'idle',
        suppressedUntilMs: 0,
        orb,
        surge,
        nextSparkAt: 0,
      });
    }
  }

  private createCrates(): void {
    this.crates = this.physics.add.staticGroup();

    for (const def of this.stageConfig.crates) {
      const crate = this.crates.create(
        def.x,
        def.y,
        TEXTURE_KEYS.CRATE
      ) as CrateObject;
      crate.setDepth(DEPTHS.CRATES);
      crate.hp = CRATE_CONFIG.MAX_HP;
      crate.dropKind = def.drop;
      crate.refreshBody();
    }
  }

  private createParticleEmitters(): void {
    this.debrisEmitter = this.add
      .particles(0, 0, TEXTURE_KEYS.DEBRIS_WOOD, {
        speed: { min: 45, max: 145 },
        angle: { min: 200, max: 340 },
        gravityY: 420,
        lifespan: { min: 280, max: 520 },
        rotate: { min: 0, max: 360 },
        scale: { start: 1, end: 0.4 },
        emitting: false,
      })
      .setDepth(DEPTHS.FX);

    this.sparkEmitter = this.add
      .particles(0, 0, TEXTURE_KEYS.PARTICLE_SPARK, {
        speed: { min: 60, max: 190 },
        angle: { min: 0, max: 360 },
        gravityY: 180,
        lifespan: { min: 150, max: 320 },
        scale: { start: 1.2, end: 0 },
        emitting: false,
      })
      .setDepth(DEPTHS.FX);

    this.shieldSparkEmitter = this.add
      .particles(0, 0, TEXTURE_KEYS.PARTICLE_SHIELD_SPARK, {
        speed: { min: 70, max: 180 },
        angle: { min: 0, max: 360 },
        gravityY: 160,
        lifespan: { min: 120, max: 240 },
        scale: { start: 1.3, end: 0 },
        emitting: false,
      })
      .setDepth(DEPTHS.FX);

    this.laserSparkEmitter = this.add
      .particles(0, 0, TEXTURE_KEYS.PARTICLE_LASER_SPARK, {
        speed: { min: 80, max: 210 },
        angle: { min: 0, max: 360 },
        gravityY: 40,
        lifespan: { min: 110, max: 230 },
        scale: { start: 1.4, end: 0 },
        blendMode: Phaser.BlendModes.ADD,
        emitting: false,
      })
      .setDepth(DEPTHS.FX);

    this.smokeEmitter = this.add
      .particles(0, 0, TEXTURE_KEYS.PARTICLE_SMOKE, {
        speed: { min: 18, max: 65 },
        angle: { min: 210, max: 330 },
        gravityY: -40,
        lifespan: { min: 240, max: 440 },
        alpha: { start: 0.72, end: 0 },
        scale: { start: 0.65, end: 1.7 },
        emitting: false,
      })
      .setDepth(DEPTHS.FX - 1);
  }

  private createEntityPools(): void {
    this.projectiles = this.physics.add.group({
      classType: Projectile,
      maxSize: 64,
      runChildUpdate: false,
    });

    this.enemyProjectiles = this.physics.add.group({
      classType: EnemyProjectile,
      maxSize: 56,
      runChildUpdate: false,
    });

    this.bossMortars = this.physics.add.group({
      classType: BossMortar,
      maxSize: 24,
      runChildUpdate: false,
    });

    this.grenades = this.physics.add.group({
      classType: Grenade,
      maxSize: 12,
      runChildUpdate: false,
    });

    // Plain Groups so pre-configured physics properties on entities are preserved
    this.enemies = this.add.group();
    this.allies = this.add.group();
    this.pickups = this.add.group();
  }

  private createPlayer(): void {
    this.player = new Player(
      this,
      this.stageConfig.spawnX,
      this.stageConfig.spawnY,
      {
        onFire: (event) => this.handlePlayerFire(event),
        onGrenade: (event) => this.handlePlayerGrenade(event),
        onSwimStroke: (x, y) => this.tide?.stroke(x, y),
        onMelee: (event) => this.handlePlayerMelee(event),
        onInventoryChanged: () => this.emitHudState(),
        onDamaged: () => this.handlePlayerDamaged(),
        onGameOver: () => this.handleGameOver(),
      },
      this.carryOverState
        ? {
            lives: this.carryOverState.lives,
            weaponId: this.carryOverState.weaponId,
            ammo: this.carryOverState.ammo,
            weaponStash: this.carryOverState.weaponStash,
            bombs: this.carryOverState.bombs,
            characterId: this.characterId,
            canLoseLives: this.runRules.canLoseLives,
          }
        : {
            characterId: this.characterId,
            canLoseLives: this.runRules.canLoseLives,
          }
    );
  }

  private createEnemy(def: RoamingEnemyDef): Enemy {
    const { x, y, patrolMinX, patrolMaxX } = def;
    const patrol = { patrolMinX, patrolMaxX };
    const waterline = () => this.tide?.surfaceY ?? TIDE.low;
    switch (def.kind) {
      case 'SNIPER':
        return new Sniper(this, x, y, this.enemyCallbacks);
      case 'WALL_TURRET':
        return new WallTurret(this, x, y, this.enemyCallbacks);
      case 'VOLT_RAY':
        return new VoltRay(this, x, y, this.enemyCallbacks, waterline, patrol);
      case 'DEPTH_MINE':
        return new DepthMine(this, x, y, this.enemyCallbacks, waterline, patrol);
      case 'SPIDER_DRONE':
        return new SpiderDrone(this, x, y, this.enemyCallbacks);
      case 'MECH_WALKER':
        return new MechWalker(this, x, y, this.enemyCallbacks, { ...patrol, industrial: !!this.mine || !!this.foundry });
      case 'RIFLEMAN':
        return new Rifleman(this, x, y, this.enemyCallbacks, patrol);
      case 'SHIELD_TROOPER': {
        const trooper = new ShieldTrooper(this, x, y, this.enemyCallbacks, {
          ...patrol, variant: def.variant,
          firstShotDelayMs: def.introducesMelee ? 2600 : undefined,
        });
        if (def.introducesMelee) this.openingShield = trooper;
        return trooper;
      }
    }
  }

  private populateStageEntities(): void {
    if (this.tide) {
      for (const x of DYNAMO_SITES) this.enemies.add(new Dynamo(this, x, this.enemyCallbacks));
    }
    if (this.citadel) {
      for (const x of FUEL_SITES) this.enemies.add(new FuelDepot(this, x, this.enemyCallbacks));
    }
    for (const def of this.stageConfig.roamingEnemies) {
      this.enemies.add(this.createEnemy(def));
    }

    const allyCallbacks = {
      onRescued: (ally: AllyNpc, dropKind: PickupKind) =>
        this.handleAllyRescued(ally, dropKind),
    };

    for (const spec of this.stageConfig.allies) {
      const ally = new AllyNpc(
        this,
        spec.x,
        spec.y,
        spec.drop,
        allyCallbacks
      );
      this.allies.add(ally);
    }

    for (const spec of this.stageConfig.pickups) {
      const pickup = new Pickup(this, spec.x, spec.y, spec.kind, false);
      this.pickups.add(pickup);
    }
  }

  private updateMeleeHint(): void {
    const shield = this.openingShield;
    if (!shield) return;

    if (!shield.active || shield.getIsDead()) {
      this.meleeHint?.destroy();
      this.meleeHint = null;
      this.openingShield = null;
      return;
    }

    const distance = shield.x - this.player.x;
    const relevant = !this.player.getIsDead() && distance >= -48 && distance <= 220;
    if (!relevant || this.meleeHint) {
      this.meleeHint?.setVisible(relevant);
      return;
    }

    const touch = touchControls.isTouchEnabled();
    const plate = this.add.rectangle(0, 0, 278, 28, 0x101722, 0.96)
      .setStrokeStyle(1, 0xfbbf24);
    const label = createPixelText(this, 0, -7, 'EL ESCUDO BLOQUEA DE FRENTE', 8, 0xfde68a)
      .setOrigin(0.5);
    const instruction = createPixelText(
      this,
      0,
      6,
      touch ? 'ACERCATE Y DISPARA PARA GOLPEAR' : 'ACERCATE Y USA J PARA GOLPEAR',
      8,
      0xe2e8f0
    ).setOrigin(0.5);

    this.meleeHint = this.add.container(GAME_CONFIG.WIDTH / 2, 254, [plate, label, instruction])
      .setScrollFactor(0)
      .setDepth(DEPTHS.FLOATING_TEXT - 1);
  }

  private createWaveManager(): void {
    this.waveManager = new WaveManager(this, this.stageConfig.waveZones, {
      schedule: this.timeline?.schedule,
      spawnEnemy: (spawn, lockScrollX) =>
        this.spawnWaveEnemy(spawn, lockScrollX),
      onZoneLocked: zone => {
        this.mine?.alarm(zone.id, this.gameClock.now);
        this.foundry?.alarm();
        this.idleTimerMs = 0;
      },
      onZoneCleared: () => {
        this.idleTimerMs = 0;
        this.idleAdvanceX = this.player.x;
        this.triggerGoPrompt();
      },
      onBossArenaEntered: () => {
        this.handleBossArenaEntered();
      },
    });
  }

  private handleBossArenaEntered(): void {
    this.mine?.alarm('boss-arena', this.gameClock.now);
    this.foundry?.alarm();
    if (this.tide) {
      this.bgFar.setTint(0xbaacef);
      this.bgMid.setTint(0xd0b5d8);
    }
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.bossArena = 'true';
    }
    this.idleTimerMs = 0;
    soundManager.playMusic('boss');
    soundManager.playBossWarning();
    this.cameras.main.shake(260, 0.01);

    const payload: BossWarningPayload = {
      name: this.stageConfig.boss.warningName,
    };
    this.game.events.emit(HUD_EVENTS.BOSS_WARNING, payload);

    this.bossSpawnTimer?.remove(false);
    const delay = this.mine ? ENEMY_CONFIG.TERRA_DREADNOUGHT.ENTRY_DELAY_MS : this.tide ? 1900 : 1200;
    if (this.citadel) {
      this.bastionEntrance = new BastionEntrance(
        this, this.stageConfig.boss.arenaLeftX, this.gameClock.now + delay,
      );
    }
    const spawn = () => {
      if (this.isGameOver || this.isStageEnding || this.boss) return;
      this.spawnStageBoss();
    };
    this.bossSpawnTimer = this.timeline?.schedule(delay, spawn) ?? this.time.delayedCall(delay, spawn);
  }

  private spawnStageBoss(): void {
    if (this.stageConfig.boss.type === 'BASTION_TANK') {
      const boss = new BastionTank(this, {
        ...this.enemyCallbacks,
        hpChanged: (hp, max, angry) => this.emitBossHp(true, hp, max, angry),
        summon: () => {
          if (!this.enemies.getChildren().some(e => e instanceof Rifleman && e.active)) {
            this.spawnWaveEnemy({ kind: 'RIFLEMAN', offsetX: 165, y: 128, patrolMinOffset: 133, patrolMaxOffset: 182 }, this.stageConfig.boss.arenaLeftX);
          }
        },
        critical: (x, y) => {
          this.sparkEmitter.emitParticleAt(x, y, 8);
          this.spawnFloatingText(x - 18, y - 24, 'HIT x2', '#ffe375');
        },
        blast: (x, y) => {
          soundManager.playExplosion(true);
          this.spawnExplosionFx(x, y, 56);
        },
      });
      this.boss = boss;
      this.enemies.add(boss);
      boss.forceActivate(this.gameClock.now);
      this.emitBossHp(true, boss.hp, boss.maxHp, false);
      this.startSupplyDrops(ENEMY_CONFIG.BASTION.SUPPLY_DROP_INTERVAL_MS);
    } else if (this.stageConfig.boss.type === 'LEVIATHAN') {
      this.spawnLeviathan();
    } else if (this.stageConfig.boss.type === 'VULCAN_02') {
      this.spawnVulcanBoss();
    } else {
      this.spawnTerraDreadnought();
    }
  }

  private spawnTerraDreadnought(): void {
    const cfg = ENEMY_CONFIG.TERRA_DREADNOUGHT;
    const boss = new TerraDreadnought(this, GAME_CONFIG.GROUND_Y, {
      ...this.enemyCallbacks,
      onMortar: (req) => this.handleBossMortar(req),
      onCritical: (x,y) => this.spawnFloatingText(x-18,y-22,'REACTOR x2','#ffe375'),
      onBeamChargeStart: () => {
        soundManager.playBossLaserCharge();
      },
      onBeamFireStart: () => {
        soundManager.playBossLaserFire('terra');
        this.cameras.main.shake(cfg.BEAM_ACTIVE_MS, 0.009);
      },
      onBeamHitPlayer: (fromX) => {
        this.player.takeHit(this.gameClock.now, fromX);
      },
      onHpChanged: (hp, maxHp, enraged) => {
        this.emitBossHp(hp > 0, hp, maxHp, enraged);
      },
      onPhase2Triggered: (bx, by) => {
        soundManager.playExplosion(true);
        this.spawnExplosionFx(bx, by, 44);
        this.cameras.main.shake(260, 0.016);
        this.mine?.breach();
        this.spawnFloatingText(bx-24, by - 16, 'REACTOR ABIERTO','#fbbf24');
      },
    });

    this.boss = boss;
    this.enemies.add(boss);
    boss.forceActivate(this.gameClock.now, true);

    this.cameras.main.shake(380, 0.008);
    this.emitBossHp(true, boss.hp, boss.maxHp, false);

    this.startSupplyDrops(cfg.SUPPLY_DROP_INTERVAL_MS);
  }

  private spawnLeviathan(): void {
    const cfg = ENEMY_CONFIG.LEVIATHAN;
    const left = this.stageConfig.boss.arenaLeftX;
    let lastCritCue = -Infinity;
    const boss = new Leviathan(this, left, {
      ...this.enemyCallbacks,
      onBeamChargeStart: () => soundManager.playBossLaserCharge(),
      onBeamFireStart: (beam, curtain) => {
        if (beam) soundManager.playBossLaserFire('leviathan');
        if (curtain) soundManager.playDischarge();
        this.cameras.main.shake(cfg.BEAM_ACTIVE_MS, 0.009);
      },
      onHazardHitPlayer: (x) => this.player.takeHit(this.gameClock.now, x),
      onCoreCritHit: (x, y) => {
        this.laserSparkEmitter.emitParticleAt(x, y, 9);
        if (this.gameClock.now - lastCritCue > 750) {
          this.spawnFloatingText(x - 24, y - 19, 'HIT x2', '#fef08a');
          lastCritCue = this.gameClock.now;
        }
      },
      onHpChanged: (hp, max, angry) => this.emitBossHp(hp > 0, hp, max, angry),
      onPhase2Triggered: (x, y) => {
        soundManager.playExplosion(true);
        this.cameras.main.shake(280, 0.018);
        this.spawnExplosionFx(x, y, 46);
        this.spawnFloatingText(x, y - 16, 'ARMOR BREACH!', '#facc15');
        this.bgFar.setTint(0xff9aad);
      },
    });
    this.boss = boss;
    this.enemies.add(boss);
    boss.forceActivate(this.gameClock.now, true);
    this.emitBossHp(true, boss.hp, boss.maxHp, false);
    this.startSupplyDrops(cfg.SUPPLY_DROP_INTERVAL_MS);
  }

  private startSupplyDrops(intervalMs: number): void {
    const weaponCycle: PickupKind[] = ['ROCKET', 'LASER', 'SHOTGUN'];
    const fullCycle: PickupKind[] = ['ROCKET', 'LASER', 'BOMB', 'SHOTGUN'];
    const drop = () => {
      if (
        this.isGameOver ||
        this.isStageEnding ||
        !this.boss ||
        this.boss.getIsDead()
      ) {
        return;
      }
      const arenaPickups = (this.pickups.getChildren() as Pickup[]).filter(
        (p) => p.active && p.x >= this.stageConfig.boss.arenaLeftX
      );
      if (arenaPickups.length >= 2) {
        return;
      }

      const onPistol = this.player.getAmmo() === null;
      const pool = onPistol ? weaponCycle : fullCycle;
      const kind = pool[this.bossSupplyIndex % pool.length];
      this.bossSupplyIndex += 1;

      const dropX = this.stageConfig.boss.arenaLeftX + (this.tide ? 122 : 94);
      const pickup = new Pickup(this, dropX, 42, kind, false);
      this.pickups.add(pickup);
      this.spawnFloatingText(dropX, 56, 'SUPPLY DROP!', '#38bdf8');
    };
    this.bossSupplyEvent = this.timeline?.schedule(intervalMs, drop, intervalMs) ??
      this.time.addEvent({ delay: intervalMs, loop: true, callback: drop });
  }

  private spawnVulcanBoss(): void {
    const cfg = ENEMY_CONFIG.VULCAN_BOSS;
    let lastCritCue = -Infinity;
    const boss = new VulcanBoss(this, {
      ...this.enemyCallbacks,
      onVolleyProjectile: (req) => this.handleVulcanProjectile(req),
      onClawSlam: () => {
        soundManager.playClawSlam();
        this.cameras.main.shake(220, 0.013);
      },
      onBeamChargeStart: () => {
        soundManager.playBossLaserCharge();
      },
      onBeamFireStart: () => {
        soundManager.playBossLaserFire('vulcan');
        this.cameras.main.shake(cfg.BEAM_ACTIVE_MS, 0.01);
      },
      onHazardHitPlayer: (fromX) => {
        const safeFrom = safeKnockbackFromX(this.player.x, this.player.y, fromX);
        this.player.takeHit(this.gameClock.now, safeFrom);
      },
      onCoreCritHit: (cx, cy) => {
        this.sparkEmitter.emitParticleAt(cx, cy, 10);
        if (this.gameClock.now - lastCritCue > 720) {
          this.spawnFloatingText(cx - 20, cy - 20, 'REACTOR x2', '#fef08a');
          lastCritCue = this.gameClock.now;
        }
      },
      onHpChanged: (hp, maxHp, enraged) => {
        this.emitBossHp(hp > 0, hp, maxHp, enraged);
      },
      onPhase2Triggered: (bx, by) => {
        soundManager.playExplosion(true);
        this.spawnExplosionFx(bx, by, 48);
        this.cameras.main.shake(280, 0.018);
        this.foundry?.breach();
        this.spawnFloatingText(bx, by - 16, 'CORE OVERLOAD!', '#facc15');
      },
      onRiseSplash: (sx, sy) => {
        soundManager.playLavaSplash();
        this.sparkEmitter.emitParticleAt(sx, sy, 8);
        this.smokeEmitter.emitParticleAt(sx, sy - 6, 4);
      },
    });

    this.boss = boss;
    this.enemies.add(boss);
    boss.forceActivate(this.gameClock.now, true);

    this.cameras.main.shake(520, 0.012);
    this.emitBossHp(true, boss.hp, boss.maxHp, false);

    // Periodic hoist cage lowering an AllyNpc with [R], [L], or Bomb supplies
    this.bossSupplyEvent = this.time.addEvent({
      delay: cfg.SUPPLY_CAGE_INTERVAL_MS,
      loop: true,
      callback: () => {
        this.spawnVulcanSupplyCage();
      },
    });
  }

  private spawnVulcanSupplyCage(): void {
    if (
      this.isGameOver ||
      this.isStageEnding ||
      !this.boss ||
      this.boss.getIsDead() ||
      this.supplyCageActive
    ) {
      return;
    }

    const arenaLeft = this.stageConfig.boss.arenaLeftX;
    const arenaPickups = (this.pickups.getChildren() as Pickup[]).filter(
      (p) => p.active && p.x >= arenaLeft
    );
    const arenaCaptives = (this.allies.getChildren() as AllyNpc[]).filter(
      (a) => a.active && !a.isRescued() && a.x >= arenaLeft
    );
    if (arenaPickups.length >= 2 || arenaCaptives.length >= 1) {
      return;
    }

    const weaponCycle: PickupKind[] = ['ROCKET', 'LASER'];
    const fullCycle: PickupKind[] = ['ROCKET', 'LASER', 'BOMB'];
    const onPistol = this.player.getAmmo() === null;
    const pool = onPistol ? weaponCycle : fullCycle;
    const dropKind = pool[this.bossSupplyIndex % pool.length];
    this.bossSupplyIndex += 1;

    this.supplyCageActive = true;
    const dropX = this.stageConfig.boss.arenaLeftX + 60;
    const startY = 12;
    const targetPlatformY = 148;
    const cageTargetY = targetPlatformY - 21;

    const cable = this.add.graphics().setDepth(DEPTHS.ALLIES - 1);
    const cage = this.add
      .image(dropX, startY, TEXTURE_KEYS.SUPPLY_CAGE)
      .setOrigin(0.5, 0.5)
      .setDepth(DEPTHS.ALLIES + 1);

    const ally = new AllyNpc(
      this,
      dropX,
      startY + 14,
      dropKind,
      {
        onRescued: (rescuedAlly, kind) => {
          const aBody = rescuedAlly.body as Phaser.Physics.Arcade.Body | null;
          if (aBody) {
            aBody.setAllowGravity(true);
          }
          this.handleAllyRescued(rescuedAlly, kind);
        },
      }
    );
    const allyBody = ally.body as Phaser.Physics.Arcade.Body;
    allyBody.setAllowGravity(false);
    allyBody.setCollideWorldBounds(false);
    allyBody.setVelocity(0, 0);
    this.allies.add(ally);

    this.spawnFloatingText(dropX, 46, 'SUPPLY HOIST!', '#38bdf8');

    const redrawCable = (): void => {
      if (!cable.scene || !cage.active) return;
      cable.clear();
      const bottomY = Math.max(0, Math.round(cage.y - 20));
      if (bottomY <= 0) return;

      // Industrial linked hoist chain (alternating dark-outlined steel links)
      for (let cy = 0; cy < bottomY; cy += 6) {
        const segH = Math.min(5, bottomY - cy);
        const wide = Math.floor(cy / 6) % 2 === 0;
        if (wide) {
          cable.fillStyle(0x141218, 1);
          cable.fillRect(dropX - 3, cy, 6, segH);
          cable.fillStyle(0x64748b, 1);
          cable.fillRect(dropX - 2, cy, 4, segH);
          cable.fillStyle(0xcbd5e1, 1);
          cable.fillRect(dropX - 2, cy, 1, Math.max(1, segH - 1));
          cable.fillStyle(0x141218, 1);
          cable.fillRect(dropX - 1, cy + 1, 2, Math.max(1, segH - 2));
        } else {
          cable.fillStyle(0x141218, 1);
          cable.fillRect(dropX - 2, cy, 4, segH);
          cable.fillStyle(0x94a3b8, 1);
          cable.fillRect(dropX - 1, cy, 2, segH);
        }
      }
    };

    const cleanupHoist = (): void => {
      this.supplyCageActive = false;
      if (cable.scene) cable.destroy();
      if (cage.active) cage.destroy();
    };

    this.tweens.add({
      targets: cage,
      y: cageTargetY,
      duration: 1150,
      ease: 'Sine.easeOut',
      onUpdate: () => {
        redrawCable();
        if (ally.active && !ally.isRescued()) {
          ally.setPosition(dropX, cage.y + 15);
          const b = ally.body as Phaser.Physics.Arcade.Body | null;
          if (b) b.setVelocity(0, 0);
        }
      },
      onComplete: () => {
        if (ally.active && !ally.isRescued()) {
          ally.setPosition(dropX, targetPlatformY);
          const b = ally.body as Phaser.Physics.Arcade.Body | null;
          if (b) {
            b.setCollideWorldBounds(true);
            b.setAllowGravity(true);
          }
        }

        // Retract empty cage smoothly back up to the ceiling
        this.time.delayedCall(650, () => {
          if (!cage.active) {
            cleanupHoist();
            return;
          }
          cage.setDepth(DEPTHS.ALLIES - 1);
          this.tweens.add({
            targets: cage,
            y: -26,
            duration: 900,
            ease: 'Sine.easeIn',
            onUpdate: redrawCable,
            onComplete: cleanupHoist,
          });
        });
      },
    });
  }

  private handleBossMortar(req: BossMortarRequest): void {
    if (this.isGameOver || this.isStageEnding) return;
    const mortar = this.bossMortars.get(req.x, req.y) as BossMortar | null;
    if (!mortar) return;
    soundManager.playBossMortar();
    const hit = mortarImpact(req.x, req.y, req.vx, req.vy, req.gravityY,
      this.stageConfig.platforms, GAME_CONFIG.GROUND_Y);
    mortar.launch(req.x, req.y, req.vx, req.vy, req.gravityY, {
      impact: hit, onSmoke: (x,y) => this.smokeEmitter.emitParticleAt(x,y,1),
    });
  }

  private handleVulcanProjectile(req: VulcanProjectileRequest): void {
    if (this.isGameOver || this.isStageEnding) return;
    const mortar = this.bossMortars.get(req.x, req.y) as BossMortar | null;
    if (!mortar) return;
    soundManager.playAttack(req.textureKey === TEXTURE_KEYS.VULCAN_MISSILE ? 'missile' : 'fireball');
    mortar.launch(req.x, req.y, req.vx, req.vy, req.gravityY, {
      textureKey: req.textureKey,
      rotateToVelocity: req.rotateToVelocity,
      blastRadius: req.blastRadius,
      passThroughPlatforms: req.passThroughPlatforms,
      onSmoke: req.withSmoke
        ? (sx, sy) => this.smokeEmitter.emitParticleAt(sx, sy, 1)
        : undefined,
    });
  }

  private detonateBossMortar(mortar: BossMortar): void {
    const blastRadius = mortar.blastRadius;
    if (!mortar.markExploded()) return;
    if (this.isGameOver || this.isStageEnding) return;
    const mx = mortar.x;
    const my = mortar.y;

    soundManager.playExplosion(false);
    this.spawnExplosionFx(mx, my, blastRadius);
    this.cameras.main.shake(110, 0.007);

    if (!this.player.isInvulnerable(this.gameClock.now)) {
      const dist = Phaser.Math.Distance.Between(
        mx,
        my,
        this.player.x,
        this.player.getTorsoY()
      );
      if (dist <= blastRadius + 10) {
        const knockFromX = this.foundry
          ? safeKnockbackFromX(this.player.x, this.player.y, mx)
          : mx;
        this.player.takeHit(this.gameClock.now, knockFromX);
      }
    }
  }

  private spawnWaveEnemy(spawn: WaveEnemySpawn, lockScrollX: number): Enemy {
    const x = Phaser.Math.Clamp(
      lockScrollX + spawn.offsetX,
      16,
      this.stageConfig.worldWidth - 16
    );
    const enemy = this.createEnemy({
      x, y: spawn.y, kind: spawn.kind, variant: spawn.variant,
      patrolMinX: spawn.patrolMinOffset === undefined ? undefined : lockScrollX + spawn.patrolMinOffset,
      patrolMaxX: spawn.patrolMaxOffset === undefined ? undefined : lockScrollX + spawn.patrolMaxOffset,
    });

    this.enemies.add(enemy);
    enemy.forceActivate(this.gameClock.now, true);

    // Prevent mid-screen pop-in: ground enemies spawning inside the visible camera
    // rappel down on a rope from the ceiling onto their target platform!
    const isGroundWaveEnemy =
      spawn.kind === 'SHIELD_TROOPER' ||
      spawn.kind === 'RIFLEMAN' ||
      spawn.kind === 'MECH_WALKER';
    const isInsideViewport =
      spawn.offsetX >= 24 && spawn.offsetX <= GAME_CONFIG.WIDTH - 24;
    if (isGroundWaveEnemy && isInsideViewport && !(this.mine && enemy instanceof MechWalker)) {
      this.startEnemyRopeRappel(enemy, spawn.y, spawn.kind === 'MECH_WALKER');
    }

    return enemy;
  }

  private startEnemyRopeRappel(
    enemy: Enemy,
    targetY: number,
    heavyCable: boolean
  ): void {
    const startY = -12;
    enemy.setY(startY);
    enemy.setRappelling(true);

    const body = enemy.body as Phaser.Physics.Arcade.Body | null;
    if (body) {
      body.setAllowGravity(false);
      body.setVelocity(0, 0);
      body.reset(enemy.x, startY);
    }

    const ropeGfx = this.add.graphics().setDepth(DEPTHS.ENEMIES - 1);
    const drawRope = (x: number, y: number): void => drawRappelRope(ropeGfx, x, y, heavyCable);

    const anchorOffsetY = heavyCable ? 44 : 28;
    const ropeX = enemy.x;
    drawRope(ropeX, Math.max(0, startY - anchorOffsetY));

    const retractRope = (fromY: number): void => {
      if (!ropeGfx.scene) return;
      const state = { y: Math.max(0, fromY) };
      this.tweens.add({
        targets: state,
        y: 0,
        duration: 210,
        ease: 'Quad.easeIn',
        onUpdate: () => drawRope(ropeX, state.y),
        onComplete: () => {
          if (ropeGfx.scene) ropeGfx.destroy();
        },
      });
    };

    const rappelState = { y: startY };
    const rappelTween = this.tweens.add({
      targets: rappelState,
      y: targetY,
      duration: heavyCable ? 680 : 540,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        if (!enemy.active || enemy.getIsDead()) {
          rappelTween.stop();
          enemy.setRappelling(false);
          retractRope(rappelState.y - anchorOffsetY);
          return;
        }
        enemy.setY(rappelState.y);
        const b = enemy.body as Phaser.Physics.Arcade.Body | null;
        if (b) {
          b.setVelocity(0, 0);
          b.updateFromGameObject();
        }
        drawRope(enemy.x, rappelState.y - anchorOffsetY);
      },
      onComplete: () => {
        if (enemy.active && !enemy.getIsDead()) {
          enemy.setY(targetY);
          enemy.setRappelling(false);
          const b = enemy.body as Phaser.Physics.Arcade.Body | null;
          if (b) {
            b.setAllowGravity(true);
            b.setVelocity(0, 0);
            b.updateFromGameObject();
          }
          this.smokeEmitter.emitParticleAt(enemy.x, targetY - 2, 4);
        }
        retractRope(targetY - anchorOffsetY);
      },
    });
  }

  private setupCollisions(): void {
    // Player <-> solid ground & solid bridges
    this.physics.add.collider(this.player, this.groundGroup);

    // Player <-> one-way catwalk platforms
    this.physics.add.collider(
      this.player,
      this.oneWayPlatforms,
      () => {
        const pBody = this.player.body as Phaser.Physics.Arcade.Body;
        if (pBody.touching.down) {
          this.player.setStandingOnOneWay(true);
        }
      },
      (playerObj, platformObj) => {
        const player = playerObj as Player;
        if (player.isDroppingThrough(this.gameClock.now)) {
          return false;
        }
        const pBody = player.body as Phaser.Physics.Arcade.Body;
        const platBody = (
          platformObj as Phaser.GameObjects.TileSprite
        ).body as Phaser.Physics.Arcade.StaticBody;
        return (
          pBody.velocity.y >= 0 &&
          pBody.prev.y + pBody.height <= platBody.y + 6
        );
      }
    );

    this.physics.add.collider(this.player, this.crates);

    // Player <-> Lava Pit hazard zones
    this.physics.add.overlap(this.player, this.lavaZones, () => {
      this.handlePlayerLavaContact(this.gameClock.now);
    });

    // Player <-> erupting Magma Fireballs
    for (const hazard of this.magmaHazards) {
      this.physics.add.overlap(this.player, hazard.orb, () => {
        if (this.isGameOver || this.isStageEnding) return;
        if (!hazard.orb.active || hazard.state !== 'erupting') return;
        if (this.player.isInvulnerable(this.gameClock.now)) return;
        const knockFromX = this.foundry
          ? safeKnockbackFromX(
              this.player.x,
              this.player.y,
              hazard.orb.x,
              this.stageConfig.platforms
            )
          : hazard.orb.x;
        this.player.takeHit(this.gameClock.now, knockFromX);
      });
    }

    // Grounded enemies (ShieldTrooper & MechWalker) <-> solid ground, platforms, crates
    const isGroundedEnemy = (obj: unknown): boolean =>
      obj instanceof ShieldTrooper ||
      obj instanceof Rifleman ||
      obj instanceof MechWalker;

    const isInfantry = (obj: unknown): boolean =>
      obj instanceof ShieldTrooper || obj instanceof Rifleman;

    this.physics.add.collider(
      this.groundGroup,
      this.enemies,
      undefined,
      (a, b) => isGroundedEnemy(a) || isGroundedEnemy(b)
    );
    this.physics.add.collider(
      this.enemies,
      this.oneWayPlatforms,
      undefined,
      (a, b) => isInfantry(a) || isInfantry(b)
    );
    this.physics.add.collider(
      this.enemies,
      this.crates,
      undefined,
      (a, b) => isInfantry(a) || isInfantry(b)
    );

    // Allies & Pickups <-> solid ground & one-way platforms
    this.physics.add.collider(this.groundGroup, this.allies);
    this.physics.add.collider(this.allies, this.oneWayPlatforms);
    this.physics.add.collider(this.groundGroup, this.pickups);
    this.physics.add.collider(this.pickups, this.oneWayPlatforms);

    // Player projectiles <-> enemies (including Bosses)
    this.physics.add.overlap(this.projectiles, this.enemies, (a, b) => {
      const projObj =
        a instanceof Projectile ? a : b instanceof Projectile ? b : null;
      const enemyObj = a instanceof Enemy ? a : b instanceof Enemy ? b : null;
      if (!projObj || !enemyObj) return;
      if (!projObj.active || enemyObj.getIsDead() || projObj.hasHit(enemyObj)) {
        return;
      }

      projObj.markHit(enemyObj);
      const impactX = projObj.x;
      const impactY = projObj.y;
      const damage = projObj.damage;
      const explosiveRadius = projObj.explosiveRadius;
      const behavior = projObj.behavior;
      const pBody = projObj.body as Phaser.Physics.Arcade.Body;
      const vx = pBody.velocity.x;
      const vy = pBody.velocity.y;

      if (explosiveRadius > 0) {
        projObj.deactivate();
        this.triggerExplosion(impactX, impactY, explosiveRadius, damage);
        return;
      }

      const result = enemyObj.takeDamage(damage, {
        kind: behavior,
        hitX: impactX,
        hitY: impactY,
        vx,
        vy,
      });

      if (!projObj.piercing) {
        projObj.deactivate();
      }

      if (result === 'damaged') {
        if (behavior === 'laser') {
          this.laserSparkEmitter.emitParticleAt(impactX, impactY, 7);
        } else {
          this.sparkEmitter.emitParticleAt(impactX, impactY, 4);
        }
      }
    });

    // Player projectiles <-> crates
    this.physics.add.overlap(this.projectiles, this.crates, (a, b) => {
      const projObj =
        a instanceof Projectile ? a : b instanceof Projectile ? b : null;
      const crate = (projObj === a ? b : a) as CrateObject;
      if (!projObj || !projObj.active || !crate.active || projObj.hasHit(crate)) {
        return;
      }

      projObj.markHit(crate);
      const impactX = projObj.x;
      const impactY = projObj.y;
      const damage = projObj.damage;
      const explosiveRadius = projObj.explosiveRadius;

      if (!projObj.piercing) {
        projObj.deactivate();
      }

      if (explosiveRadius > 0) {
        this.triggerExplosion(impactX, impactY, explosiveRadius, damage);
      } else {
        if (projObj.behavior === 'laser') {
          this.laserSparkEmitter.emitParticleAt(impactX, impactY, 6);
        } else {
          this.sparkEmitter.emitParticleAt(impactX, impactY, 4);
        }
        this.damageCrate(crate, getCrateHitDamage(damage, projObj.behavior));
      }
    });

    // Player projectiles <-> solid ground
    this.physics.add.overlap(this.groundGroup, this.projectiles, (a, b) => {
      const projObj =
        a instanceof Projectile ? a : b instanceof Projectile ? b : null;
      if (!projObj || !projObj.active) return;

      const x = projObj.x;
      const y = projObj.y;
      const explosiveRadius = projObj.explosiveRadius;
      const damage = projObj.damage;

      projObj.deactivate();
      if (explosiveRadius > 0) {
        this.triggerExplosion(x, y, explosiveRadius, damage);
      } else if (projObj.behavior === 'laser') {
        this.laserSparkEmitter.emitParticleAt(x, y, 5);
      } else {
        this.sparkEmitter.emitParticleAt(x, y, 4);
      }
    });

    // Player projectiles <-> captive allies
    this.physics.add.overlap(this.projectiles, this.allies, (a, b) => {
      const projObj =
        a instanceof Projectile ? a : b instanceof Projectile ? b : null;
      const allyObj =
        a instanceof AllyNpc ? a : b instanceof AllyNpc ? b : null;
      if (!projObj || !allyObj || !projObj.active || allyObj.isRescued()) {
        return;
      }

      if (!projObj.piercing) {
        projObj.deactivate();
      }
      this.sparkEmitter.emitParticleAt(allyObj.x, allyObj.y - 14, 5);
      allyObj.rescue(this.player.x);
    });

    // Grenades <-> solid ground, platforms, crates, enemies
    const detonateFromPair = (a: unknown, b: unknown): void => {
      const grenadeObj =
        a instanceof Grenade ? a : b instanceof Grenade ? b : null;
      if (grenadeObj) {
        this.detonateGrenade(grenadeObj);
      }
    };
    this.physics.add.collider(this.groundGroup, this.grenades, detonateFromPair);
    this.physics.add.collider(
      this.grenades,
      this.oneWayPlatforms,
      detonateFromPair
    );
    this.physics.add.collider(this.grenades, this.crates, detonateFromPair);
    this.physics.add.overlap(this.grenades, this.enemies, (a, b) => {
      const grenadeObj =
        a instanceof Grenade ? a : b instanceof Grenade ? b : null;
      const enemyObj = a instanceof Enemy ? a : b instanceof Enemy ? b : null;
      if (grenadeObj && enemyObj && !enemyObj.getIsDead()) {
        this.detonateGrenade(grenadeObj);
      }
    });

    // Boss Mortars / Fireballs / Missiles <-> solid ground, platforms (when falling), lava, player
    const detonateMortarFromPair = (a: unknown, b: unknown): void => {
      const mortarObj =
        a instanceof BossMortar ? a : b instanceof BossMortar ? b : null;
      if (mortarObj && mortarObj.active) {
        this.detonateBossMortar(mortarObj);
      }
    };
    this.physics.add.collider(
      this.groundGroup,
      this.bossMortars,
      detonateMortarFromPair,
      (a, b) => {
        const mortarObj =
          a instanceof BossMortar ? a : b instanceof BossMortar ? b : null;
        return Boolean(mortarObj && !mortarObj.passThroughPlatforms);
      }
    );
    this.physics.add.collider(
      this.bossMortars,
      this.oneWayPlatforms,
      detonateMortarFromPair,
      (a, b) => {
        const mortarObj =
          a instanceof BossMortar ? a : b instanceof BossMortar ? b : null;
        if (!mortarObj || mortarObj.passThroughPlatforms) return false;
        const mBody = mortarObj.body as Phaser.Physics.Arcade.Body;
        return mBody.velocity.y > 0;
      }
    );
    this.physics.add.overlap(
      this.lavaZones,
      this.bossMortars,
      detonateMortarFromPair
    );
    this.physics.add.overlap(
      this.player,
      this.bossMortars,
      detonateMortarFromPair
    );

    // Enemy projectiles <-> player, solid ground, crates
    this.physics.add.overlap(this.player, this.enemyProjectiles, (a, b) => {
      if (this.isGameOver || this.isStageEnding) return;
      const projObj =
        a instanceof EnemyProjectile
          ? a
          : b instanceof EnemyProjectile
            ? b
            : null;
      if (!projObj || !projObj.active) return;
      if (this.player.isInvulnerable(this.gameClock.now)) return;

      const hitFromX = projObj.x;
      projObj.deactivate();
      this.player.takeHit(this.gameClock.now, hitFromX);
    });
    this.physics.add.overlap(
      this.groundGroup,
      this.enemyProjectiles,
      (a, b) => {
        const projObj =
          a instanceof EnemyProjectile
            ? a
            : b instanceof EnemyProjectile
              ? b
              : null;
        if (!projObj || !projObj.active) return;
        this.sparkEmitter.emitParticleAt(projObj.x, projObj.y, 3);
        projObj.deactivate();
      }
    );
    this.physics.add.overlap(this.enemyProjectiles, this.crates, (a, b) => {
      const projObj =
        a instanceof EnemyProjectile
          ? a
          : b instanceof EnemyProjectile
            ? b
            : null;
      const crateObj = (projObj === a ? b : a) as CrateObject;
      if (!projObj || !projObj.active || !crateObj.active) return;
      this.sparkEmitter.emitParticleAt(projObj.x, projObj.y, 3);
      projObj.deactivate();
    });

    // Player <-> direct enemy contact
    this.physics.add.overlap(this.player, this.enemies, (a, b) => {
      if (this.isGameOver || this.isStageEnding) return;
      const enemyObj = a instanceof Enemy ? a : b instanceof Enemy ? b : null;
      if (!enemyObj?.dealsContactDamage || enemyObj.getIsDead()) return;
      if (this.player.isInvulnerable(this.gameClock.now)) return;
      this.player.takeHit(this.gameClock.now, enemyObj.x);
    });

    // Player <-> captive allies
    this.physics.add.overlap(this.player, this.allies, (a, b) => {
      const allyObj =
        a instanceof AllyNpc ? a : b instanceof AllyNpc ? b : null;
      if (allyObj && !allyObj.isRescued()) {
        allyObj.rescue(this.player.x);
      }
    });

    // Player <-> pickups
    this.physics.add.overlap(this.player, this.pickups, (a, b) => {
      const pickupObj =
        a instanceof Pickup ? a : b instanceof Pickup ? b : null;
      if (!pickupObj || !pickupObj.active) return;
      const kind = pickupObj.kind;
      const label = pickupObj.popupLabel;
      const px = pickupObj.x;
      const py = pickupObj.y - 12;

      if (!pickupObj.collect()) return;

      if (kind === 'EXTRA_LIFE') {
        this.player.addLife(1);
        soundManager.playExtraLife();
        this.sparkEmitter.emitParticleAt(px, py, 12);
        this.spawnFloatingText(px, py - 6, label, '#4ade80');
        return;
      }

      if (kind === 'BOMB') {
        this.player.addBombs(PLAYER_CONFIG.BOMB_PICKUP_AMOUNT);
      } else {
        this.player.equipWeapon(kind);
      }

      soundManager.playPickup();
      this.sparkEmitter.emitParticleAt(px, py, 8);
      this.spawnFloatingText(px, py - 4, label, '#38bdf8');
    });
  }

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.stageConfig.worldWidth, GAME_CONFIG.WORLD_HEIGHT);
    cam.setRoundPixels(true);
    cam.scrollX = 0;
  }

  private setupHudAndTimer(): void {
    if (!this.scene.isActive(SCENE_KEYS.HUD)) {
      this.scene.launch(SCENE_KEYS.HUD, {
        characterId: this.characterId,
        practice: this.runRules.isPractice,
      });
    }

    const onSyncRequest = (): void => {
      this.emitHudState();
      if (this.boss && !this.boss.getIsDead()) {
        this.emitBossHp(
          true,
          this.boss.hp,
          this.boss.maxHp,
          this.boss.isEnraged()
        );
      } else {
        this.emitBossHp(false, 0, this.stageConfig.boss.maxHp, false);
      }
    };

    const onRestartRequest = (): void => {
      if (this.scene.isPaused(SCENE_KEYS.GAME)) {
        this.scene.resume(SCENE_KEYS.GAME);
      }
      this.isPaused = false;
      this.isOrientationPaused = false;
      this.isContinueActive = false;
      this.scene.restart({
        stageId: 1,
        characterId: this.characterId,
        practice: this.runRules.isPractice,
      });
    };

    const onRestartStage = (): void => {
      if (this.scene.isPaused(SCENE_KEYS.GAME)) {
        this.scene.resume(SCENE_KEYS.GAME);
      }
      this.isPaused = false;
      this.isOrientationPaused = false;
      this.isContinueActive = false;
      this.scene.restart({
        stageId: this.runRules.isPractice ? 1 : this.stageConfig.id,
        characterId: this.characterId,
        practice: this.runRules.isPractice,
        carryOverState:
          this.runRules.canUseCarryOver && this.initialCarryOverState
            ? { ...this.initialCarryOverState }
            : undefined,
      });
    };

    const onPauseOpened = (req?: { accepted: boolean }): void => {
      if (
        this.isGameOver ||
        this.isStageEnding ||
        this.isContinueActive ||
        this.isTransitioning ||
        this.isPaused ||
        this.isOrientationPaused
      ) {
        return;
      }
      if (req) {
        req.accepted = true;
      }
      this.isPaused = true;
      this.hitstopRemainingMs = 0;
      this.tweens.timeScale = 1;
      soundManager.pauseMusic();
      this.scene.pause(SCENE_KEYS.GAME);
    };

    const onPauseResume = (): void => {
      if (!this.isPaused) return;
      this.isPaused = false;
      this.player.resetInputState();
      this.scene.resume(SCENE_KEYS.GAME);
      this.physics.world.resume();
      this.tweens.timeScale = 1;
      soundManager.resumeMusic();
    };

    const onContinueAccepted = (): void => {
      this.handleContinueAccepted();
    };

    const onContinueExpired = (): void => {
      this.handleContinueExpired();
    };

    const onOrientationLocked = (locked: boolean): void => {
      this.handleOrientationLock(locked);
    };

    const onStageClearBonusApply = (): void => {
      this.applyPendingStageBonusOnce();
    };

    const onStageClearComplete = (): void => {
      if (this.pendingNextStageId !== null) {
        this.beginNextStageTransition(this.pendingNextStageId);
      }
    };

    this.game.events.on(HUD_EVENTS.REQUEST_SYNC, onSyncRequest);
    this.game.events.on(HUD_EVENTS.RESTART_REQUESTED, onRestartRequest);
    this.game.events.on(HUD_EVENTS.RESTART_STAGE, onRestartStage);
    this.game.events.on(HUD_EVENTS.PAUSE_OPENED, onPauseOpened);
    this.game.events.on(HUD_EVENTS.PAUSE_RESUME, onPauseResume);
    this.game.events.on(HUD_EVENTS.CONTINUE_ACCEPTED, onContinueAccepted);
    this.game.events.on(HUD_EVENTS.CONTINUE_EXPIRED, onContinueExpired);
    this.game.events.on(HUD_EVENTS.ORIENTATION_LOCKED, onOrientationLocked);
    this.game.events.on(
      HUD_EVENTS.STAGE_CLEAR_BONUS_APPLY,
      onStageClearBonusApply
    );
    this.game.events.on(HUD_EVENTS.STAGE_CLEAR_COMPLETE, onStageClearComplete);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(HUD_EVENTS.REQUEST_SYNC, onSyncRequest);
      this.game.events.off(HUD_EVENTS.RESTART_REQUESTED, onRestartRequest);
      this.game.events.off(HUD_EVENTS.RESTART_STAGE, onRestartStage);
      this.game.events.off(HUD_EVENTS.PAUSE_OPENED, onPauseOpened);
      this.game.events.off(HUD_EVENTS.PAUSE_RESUME, onPauseResume);
      this.game.events.off(HUD_EVENTS.CONTINUE_ACCEPTED, onContinueAccepted);
      this.game.events.off(HUD_EVENTS.CONTINUE_EXPIRED, onContinueExpired);
      this.game.events.off(HUD_EVENTS.ORIENTATION_LOCKED, onOrientationLocked);
      this.game.events.off(
        HUD_EVENTS.STAGE_CLEAR_BONUS_APPLY,
        onStageClearBonusApply
      );
      this.game.events.off(
        HUD_EVENTS.STAGE_CLEAR_COMPLETE,
        onStageClearComplete
      );
      touchControls.setGameplayVisible(false);
      if (typeof document !== 'undefined') {
        delete document.documentElement.dataset.practice;
      }
      this.bossSupplyEvent?.remove(false);
      this.bossSpawnTimer?.remove(false);
      this.stageTransitionTimer?.remove(false);
      this.tweens.timeScale = 1;
      this.hitstopRemainingMs = 0;
      this.boss?.clearTelegraphFx();
      this.waveManager.destroy();
    });

    this.game.events.emit(HUD_EVENTS.GAME_RESET);
    this.emitBossHp(false, 0, this.stageConfig.boss.maxHp, false);
    this.emitHudState();
  }

  private animateLavaSurface(delta: number): void {
    if (this.lavaTiles.length === 0) return;
    const shift = (delta / 1000) * 18;
    for (const tile of this.lavaTiles) {
      tile.tilePositionX += shift;
    }
  }

  private coolNearbyMagmaGeysers(
    originX: number,
    radius: number,
    untilMs: number
  ): number {
    let cooled = 0;
    for (const h of this.magmaHazards) {
      if (Math.abs(h.def.x - originX) <= radius) {
        h.suppressedUntilMs = Math.max(h.suppressedUntilMs, untilMs);
        h.state = 'cooled';
        if (h.orb.active) {
          h.orb.disableBody(true, true);
        }
        h.surge.setVisible(false);
        cooled += 1;
      }
    }
    return cooled;
  }

  private updateMagmaHazards(time: number, scrollX: number): void {
    if (this.magmaHazards.length === 0) return;
    const lavaY = this.stageConfig.palette.lavaSurfaceY;
    this.hazardGraphics.clear();

    for (const h of this.magmaHazards) {
      const inRange =
        h.def.x >= scrollX - 48 &&
        h.def.x <= scrollX + GAME_CONFIG.WIDTH + 48;

      const prevState = h.state;
      const sample = sampleMagmaGeyser(time, h.def, lavaY, h.suppressedUntilMs);
      h.state = sample.phase;

      if (!inRange) {
        if (h.orb.active) h.orb.disableBody(true, true);
        h.surge.setVisible(false);
        continue;
      }

      if (sample.phase === 'cooled') {
        if (h.orb.active) h.orb.disableBody(true, true);
        h.surge.setVisible(false);
        const pulse = Math.floor(time / 120) % 2 === 0;
        this.hazardGraphics.fillStyle(0x22d3ee, pulse ? 0.55 : 0.3);
        this.hazardGraphics.fillRect(h.def.x - 10, lavaY - 2, 20, 4);
        this.hazardGraphics.fillStyle(0xe0f2fe, 0.85);
        this.hazardGraphics.fillRect(h.def.x - 6, lavaY - 1, 12, 2);
        continue;
      }

      if (sample.phase === 'idle') {
        if (h.orb.active) h.orb.disableBody(true, true);
        h.surge.setVisible(false);
        continue;
      }

      if (sample.phase === 'warning') {
        if (h.orb.active) h.orb.disableBody(true, true);
        const pulse = Math.floor(time / 65) % 2 === 0;
        const apexY = Math.max(46, lavaY - h.def.peakHeight);
        h.surge
          .setVisible(true)
          .setScale(0.55 + sample.warnProgress * 0.25, 0.55 + sample.warnProgress * 0.35);

        // Crisp vertical warning laser line + apex reticle ticks
        this.hazardGraphics.lineStyle(1, pulse ? 0xfef08a : 0xef4444, pulse ? 0.85 : 0.35);
        this.hazardGraphics.lineBetween(h.def.x, lavaY - 4, h.def.x, apexY);
        this.hazardGraphics.fillStyle(pulse ? 0xfef08a : 0xef4444, 0.92);
        this.hazardGraphics.fillTriangle(
          h.def.x - 4,
          apexY + 6,
          h.def.x + 4,
          apexY + 6,
          h.def.x,
          apexY
        );

        if (time >= h.nextSparkAt) {
          h.nextSparkAt = time + 150;
          this.sparkEmitter.emitParticleAt(h.def.x, lavaY - 2, 2);
        }
        continue;
      }

      // Erupting state (exact GameClock kinematics)
      if (prevState !== 'erupting') {
        h.orb.enableBody(true, h.def.x, sample.orbY, true, true);
        const body = h.orb.body as Phaser.Physics.Arcade.Body;
        body.setAllowGravity(false);
        body.setSize(12, 12, true);
        if (isRealAssetLoaded(ASSET_KEYS.FOUNDRY_MAGMA_ORB)) {
          safePlay(h.orb, ANIM_KEYS.FOUNDRY_MAGMA_ORB);
        }
        this.sparkEmitter.emitParticleAt(h.def.x, lavaY, 7);
        soundManager.playLavaSplash();
      } else if (!h.orb.active) {
        h.orb.enableBody(true, h.def.x, sample.orbY, true, true);
        const body = h.orb.body as Phaser.Physics.Arcade.Body;
        body.setAllowGravity(false);
        body.setSize(12, 12, true);
      }

      h.orb.setPosition(h.def.x, sample.orbY);
      h.orb.setFlipY(sample.orbVy > 0);
      const body = h.orb.body as Phaser.Physics.Arcade.Body;
      body.updateFromGameObject();
      h.surge.setVisible(true).setScale(0.75, 0.92);

      // Fiery trail column beneath rising magma ball
      if (sample.orbVy < 0) {
        this.hazardGraphics.fillStyle(0xf97316, 0.35);
        this.hazardGraphics.fillRect(
          h.def.x - 3,
          sample.orbY + 5,
          6,
          Math.max(0, lavaY - sample.orbY)
        );
      }

      if (time >= h.nextSparkAt) {
        h.nextSparkAt = time + 85;
        this.sparkEmitter.emitParticleAt(h.orb.x, h.orb.y + 4, 1);
      }
    }
  }

  private updateLastSafePosition(): void {
    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const grounded = pBody.blocked.down || pBody.touching.down;
    if (!grounded) return;

    const px = this.player.x;
    const py = this.player.y;
    const margin = 10;

    // Check solid ground segments
    if (Math.abs(py - GAME_CONFIG.GROUND_Y) <= 4) {
      for (const seg of this.stageConfig.groundSegments) {
        if (px >= seg.x + margin && px <= seg.x + seg.width - margin) {
          this.lastSafePos = { x: px, y: GAME_CONFIG.GROUND_Y };
          return;
        }
      }
    }

    // Check platforms (both solid bridges & one-way catwalks)
    for (const plat of this.stageConfig.platforms) {
      if (
        Math.abs(py - plat.y) <= 4 &&
        px >= plat.x + margin &&
        px <= plat.x + plat.width - margin
      ) {
        this.lastSafePos = { x: px, y: plat.y };
        return;
      }
    }
  }

  private resolveSafeRespawn(): { x: number; y: number } {
    const minX = this.cameraLockX + 18;
    const maxX = this.cameraLockX + GAME_CONFIG.WIDTH - 18;

    if (this.lastSafePos.x >= minX && this.lastSafePos.x <= maxX) {
      return this.lastSafePos;
    }

    const zoneSafe = this.waveManager.getActiveSafeRespawn();
    if (zoneSafe) {
      return { x: zoneSafe.x, y: zoneSafe.y };
    }

    // Fallback: pick a safe platform or ground segment visible inside current viewport
    for (const plat of this.stageConfig.platforms) {
      const center = plat.x + plat.width / 2;
      if (center >= minX && center <= maxX) {
        return { x: center, y: plat.y };
      }
    }
    for (const seg of this.stageConfig.groundSegments) {
      const clamped = Phaser.Math.Clamp(
        this.cameraLockX + 48,
        seg.x + 16,
        seg.x + seg.width - 16
      );
      if (clamped >= seg.x + 16 && clamped <= seg.x + seg.width - 16) {
        return { x: clamped, y: GAME_CONFIG.GROUND_Y };
      }
    }

    return { x: this.stageConfig.spawnX, y: this.stageConfig.spawnY };
  }

  private checkLavaFallFailsafe(time: number): void {
    if (this.stageConfig.lavaPits.length === 0) return;
    const lavaY = this.stageConfig.palette.lavaSurfaceY;
    if (this.player.y >= lavaY + 10) {
      for (const pit of this.stageConfig.lavaPits) {
        if (this.player.x >= pit.x && this.player.x <= pit.x + pit.width) {
          this.handlePlayerLavaContact(time);
          return;
        }
      }
    }
  }

  private handlePlayerLavaContact(time: number): void {
    if (this.isGameOver || this.isStageEnding) return;

    const splashX = this.player.x;
    const splashY = this.stageConfig.palette.lavaSurfaceY;
    const safe = this.resolveSafeRespawn();

    soundManager.playLavaSplash();
    this.sparkEmitter.emitParticleAt(splashX, splashY, 14);
    this.smokeEmitter.emitParticleAt(splashX, splashY - 4, 6);

    const outcome = this.player.takeLavaHit(time, safe.x, safe.y);
    if (outcome === 'damaged') {
      this.spawnFloatingText(safe.x, safe.y - 26, 'LAVA BURN!', '#f97316');
    }
  }

  private updateCamera(): void {
    const maxScrollX = this.stageConfig.worldWidth - GAME_CONFIG.WIDTH;
    const lockedScrollX = this.waveManager.getLockScrollX();

    if (lockedScrollX !== null) {
      const clampedLock = Phaser.Math.Clamp(lockedScrollX, 0, maxScrollX);
      this.cameraLockX = Phaser.Math.Linear(
        this.cameraLockX,
        clampedLock,
        CAMERA_CONFIG.LERP_X
      );
      if (Math.abs(clampedLock - this.cameraLockX) < 0.4) {
        this.cameraLockX = clampedLock;
      }
      this.cameras.main.scrollX = this.cameraLockX;
      return;
    }

    const targetScrollX = Phaser.Math.Clamp(
      this.player.x - GAME_CONFIG.WIDTH * CAMERA_CONFIG.LEAD_RATIO,
      this.cameraLockX,
      maxScrollX
    );

    if (targetScrollX > this.cameraLockX) {
      this.cameraLockX = Phaser.Math.Linear(
        this.cameraLockX,
        targetScrollX,
        CAMERA_CONFIG.LERP_X
      );
      if (targetScrollX - this.cameraLockX < 0.25) {
        this.cameraLockX = targetScrollX;
      }
    }

    this.cameras.main.scrollX = this.cameraLockX;
  }

  private updateParallax(): void {
    const scrollX = this.cameras.main.scrollX;
    this.bgFar.tilePositionX = scrollX * PARALLAX_CONFIG.FAR_FACTOR;
    this.bgMid.tilePositionX = scrollX * PARALLAX_CONFIG.MID_FACTOR;
    if (this.tide && !this.waveManager.isInBossArena()) {
      this.bgFar.setTint(cityTint(scrollX));
    }
  }

  private updateIdleGoPrompt(delta: number, scrollX: number): void {
    if (this.waveManager.isLocked() || this.waveManager.isInBossArena()) {
      this.idleTimerMs = 0;
      return;
    }

    if (this.player.x > this.idleAdvanceX + 10) {
      this.idleAdvanceX = this.player.x;
      this.idleTimerMs = 0;
      return;
    }

    if (this.hasVisibleEnemies(scrollX)) {
      this.idleTimerMs = 0;
      return;
    }

    this.idleTimerMs += delta;
    if (this.idleTimerMs >= CAMERA_CONFIG.IDLE_GO_PROMPT_MS) {
      this.idleTimerMs = 0;
      this.triggerGoPrompt();
    }
  }

  private hasVisibleEnemies(scrollX: number): boolean {
    const enemyList = this.enemies.getChildren() as Enemy[];
    for (const enemy of enemyList) {
      if (!enemy.active || enemy.getIsDead()) continue;
      if (
        enemy.x >= scrollX - 16 &&
        enemy.x <= scrollX + GAME_CONFIG.WIDTH + 16
      ) {
        return true;
      }
    }
    return false;
  }

  private triggerGoPrompt(): void {
    soundManager.playGoAlert();
    this.game.events.emit(HUD_EVENTS.GO_PROMPT);
  }

  private handlePlayerFire(event: PlayerFireEvent): void {
    const { x, y, angleRad, weapon, facing } = event;
    const count = weapon.pellets;
    const spreadRad = Phaser.Math.DegToRad(weapon.spreadDeg);

    soundManager.playWeaponFire(weapon.id);

    const onSmoke = weapon.smokeTrail
      ? (sx: number, sy: number): void => {
          this.smokeEmitter.emitParticleAt(sx, sy, 1);
        }
      : undefined;

    for (let i = 0; i < count; i++) {
      const proj = this.projectiles.get(x, y) as Projectile | null;
      if (!proj) break;

      let offset = 0;
      if (count > 1) {
        const t = i / (count - 1) - 0.5;
        offset = t * spreadRad;
      } else if (spreadRad > 0) {
        offset = Phaser.Math.FloatBetween(-spreadRad * 0.5, spreadRad * 0.5);
      }

      proj.fire(x, y, angleRad + offset, weapon, onSmoke);
    }

    spawnMuzzleFlash(this, x, y, angleRad, weapon);
    if (weapon.behavior === 'bullet' || weapon.behavior === 'pellet') {
      const shellPos = this.player.getShellEjectPosition(facing);
      this.spawnShellCasing(shellPos.x, shellPos.y, facing);
    }
    if (weapon.behavior === 'pellet') {
      // Extra shotgun orange crackling sparks at the muzzle cone
      this.sparkEmitter.emitParticleAt(x, y, 6);
    } else if (weapon.behavior === 'rocket') {
      // Backblast smoke puff on rocket launch
      this.smokeEmitter.emitParticleAt(
        x - Math.cos(angleRad) * 14,
        y - Math.sin(angleRad) * 14,
        3
      );
    } else if (weapon.behavior === 'laser') {
      // Cyan electric discharge at laser emitter
      this.laserSparkEmitter.emitParticleAt(x, y, 3);
    }
  }

  /**
   * Auto-melee: strikes crates and light enemies within punch reach.
   * Ignores riot shields; bosses and mechs are not punchable.
   */
  private handlePlayerMelee(event: PlayerMeleeEvent): boolean {
    const reach = PLAYER_CONFIG.MELEE_RANGE;
    const h = PLAYER_CONFIG.MELEE_HEIGHT;
    const back = 6;
    const left = event.facing === 1 ? event.x - back : event.x - reach;
    const strike = new Phaser.Geom.Rectangle(left, event.y - h, reach + back, h);

    const hitCrates: CrateObject[] = [];
    for (const crate of this.crates.getChildren() as CrateObject[]) {
      if (!crate.active) continue;
      const b = crate.getBounds();
      if (Phaser.Geom.Intersects.RectangleToRectangle(strike, b)) {
        hitCrates.push(crate);
      }
    }

    const hitEnemies: Enemy[] = [];
    for (const enemy of this.enemies.getChildren() as Enemy[]) {
      if (!enemy.active || enemy.getIsDead() || enemy.isRappelling()) continue;
      if (
        !(
          enemy instanceof ShieldTrooper ||
          enemy instanceof Rifleman ||
          enemy instanceof SpiderDrone ||
          enemy instanceof VoltRay ||
          enemy instanceof DepthMine ||
          enemy instanceof Dynamo || enemy instanceof FuelDepot || enemy instanceof Sniper
        )
      ) {
        continue;
      }
      const body = enemy.body as Phaser.Physics.Arcade.Body | null;
      if (!body) continue;
      const eb = new Phaser.Geom.Rectangle(body.x, body.y, body.width, body.height);
      if (Phaser.Geom.Intersects.RectangleToRectangle(strike, eb)) {
        hitEnemies.push(enemy);
      }
    }

    if (hitCrates.length === 0 && hitEnemies.length === 0) return false;

    soundManager.playMelee();
    this.spawnMeleeSlash(event.x, event.y - h * 0.5, event.facing);

    for (const crate of hitCrates) {
      this.damageCrate(crate, PLAYER_CONFIG.MELEE_DAMAGE);
    }
    for (const enemy of hitEnemies) {
      const ex = enemy.x;
      const ey = getEntityCenterY(enemy);
      const result = enemy.takeDamage(PLAYER_CONFIG.MELEE_DAMAGE, {
        kind: 'melee',
        hitX: ex,
        hitY: ey,
        vx: 0,
      });
      if (result === 'killed') {
        this.score += PLAYER_CONFIG.MELEE_BONUS_SCORE;
        this.stageOtherScore += PLAYER_CONFIG.MELEE_BONUS_SCORE;
        this.spawnFloatingText(
          ex,
          ey - 22,
          `MELEE +${PLAYER_CONFIG.MELEE_BONUS_SCORE}`,
          '#f97316'
        );
        this.emitHudState();
      } else if (result === 'damaged') {
        this.sparkEmitter.emitParticleAt(ex, ey, 4);
      }
    }
    return true;
  }

  private spawnMeleeSlash(x: number, y: number, facing: 1 | -1): void {
    if (isRealAssetLoaded(ASSET_KEYS.FX_MELEE)) {
      const fx = this.add
        .sprite(x + facing * 20, y, ASSET_KEYS.FX_MELEE)
        .setDepth(DEPTHS.PLAYER + 1)
        .setFlipX(facing === -1);
      fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => fx.destroy());
      if (!safePlay(fx, ANIM_KEYS.FX_MELEE, false)) fx.destroy();
      return;
    }
    const gfx = this.add.graphics().setDepth(DEPTHS.PLAYER + 1);
    gfx.lineStyle(3, 0xffffff, 1);
    gfx.beginPath();
    gfx.arc(
      x + facing * 12,
      y,
      18,
      facing === 1 ? -Math.PI / 3 : Math.PI - Math.PI / 3,
      facing === 1 ? Math.PI / 3 : Math.PI + Math.PI / 3,
      false
    );
    gfx.strokePath();
    this.tweens.add({
      targets: gfx,
      alpha: 0,
      x: facing * 6,
      duration: 140,
      onComplete: () => gfx.destroy(),
    });
  }

  private handlePlayerGrenade(event: PlayerGrenadeEvent): void {
    if (this.tide?.submerged) {
      const x = this.player.x;
      const y = this.player.getTorsoY();
      this.tide.pulse(x, y);
      for (const shot of this.enemyProjectiles.getChildren() as EnemyProjectile[]) {
        if (shot.active && Math.hypot(shot.x - x, shot.y - y) <= TIDE.pulseRadius) {
          this.laserSparkEmitter.emitParticleAt(shot.x, shot.y, 4);
          shot.deactivate();
        }
      }
      this.triggerExplosion(x, y, TIDE.pulseRadius, PLAYER_CONFIG.GRENADE_DAMAGE, true);
      return;
    }
    const grenade = this.grenades.get(event.x, event.y) as Grenade | null;
    if (!grenade) return;
    grenade.launch(event.x, event.y, event.facing, event.aimingUp);
    soundManager.playAttack('grenade');
  }

  private handleEnemyFire(req: EnemyFireRequest): void {
    if (this.isGameOver || this.isStageEnding) return;
    const proj = this.enemyProjectiles.get(
      req.x,
      req.y
    ) as EnemyProjectile | null;
    if (!proj) return;
    soundManager.playEnemyFire(req.sound);
    proj.fire(
      req.x,
      req.y,
      req.angleRad,
      req.speed,
      req.textureKey === TEXTURE_KEYS.ENEMY_BULLET ? ASSET_KEYS.MINE_ROUND :
        req.textureKey === TEXTURE_KEYS.ENEMY_HEAVY_BULLET ? ASSET_KEYS.MINE_HEAVY : req.textureKey
    );
  }

  private handleShieldBlock(x: number, y: number): void {
    soundManager.playShieldBlock();
    this.shieldSparkEmitter.emitParticleAt(x, y, 7);
    this.spawnFloatingText(x, y - 10, 'BLOCK', '#7dd3fc');
  }

  private handleEnemyKilled(enemy: Enemy): void {
    this.waveManager.notifyEnemyKilled(enemy);

    const ex = enemy.x;
    const ey = getEntityCenterY(enemy);

    if (enemy === this.boss) {
      this.handleBossDefeated(this.boss, ex, ey, enemy.scoreValue);
      return;
    }

    if (enemy instanceof Dynamo || enemy instanceof FuelDepot) {
      const count = ++this.generatorsDestroyed;
      const fuel = enemy instanceof FuelDepot;
      const total = fuel ? FUEL_SITES.length : DYNAMO_SITES.length;
      const complete = count === total;
      if (complete) {
        this.player.addLife();
        soundManager.playExtraLife();
      }
      const left = this.cameras.main.scrollX;
      const textX = Phaser.Math.Clamp(ex, left + 62, left + GAME_CONFIG.WIDTH - 62);
      this.spawnFloatingText(textX, ey - 32, `${fuel ? 'DEPOSITOS' : 'DINAMOS'} ${count}/${total}${complete ? '  1UP!' : ''}`, fuel ? '#ffde87' : '#67e8f9');
    }

    if (enemy instanceof MechWalker) {
      this.triggerHitstop(GAME_CONFIG.MECH_HITSTOP_MS);
      this.spawnChainedExplosions(ex, ey);
    } else {
      soundManager.playExplosion(false);
      this.spawnExplosionFx(ex, ey, enemy instanceof FuelDepot ? 64 : 32);
      this.cameras.main.shake(
        CAMERA_CONFIG.CRATE_SHAKE_DURATION_MS,
        CAMERA_CONFIG.CRATE_SHAKE_INTENSITY
      );
    }

    this.score += enemy.scoreValue;
    this.stageKillsCount += 1;
    this.stageKillsScore += enemy.scoreValue;
    this.spawnFloatingText(ex, ey - 10, `+${enemy.scoreValue}`, '#fbbf24');
    this.emitHudState();
  }

  private handleBossDefeated(
    defeatedBoss: ActiveBoss,
    bx: number,
    by: number,
    scoreValue: number
  ): void {
    if (this.isStageEnding) return;
    this.isStageEnding = true;
    this.triggerHitstop(GAME_CONFIG.BOSS_HITSTOP_MS);
    this.boss = null;
    this.bossSupplyEvent?.remove(false);
    this.bossSpawnTimer?.remove(false);
    this.player.setVictoryMode();

    // Clear all active projectiles, mortars, magma hazards, and stray enemies
    this.clearActiveEnemyHazards();
    for (const enemy of [...(this.enemies.getChildren() as Enemy[])]) {
      if (enemy !== defeatedBoss && enemy.active && !enemy.getIsDead()) {
        enemy.destroy();
      }
    }

    this.emitBossHp(false, 0, this.stageConfig.boss.maxHp, false);

    this.score += scoreValue;
    this.stageBossScore += scoreValue;
    this.spawnFloatingText(bx - 12, by - 24, `+${scoreValue}`, '#fbbf24');
    this.emitHudState();

    if (defeatedBoss instanceof BastionTank) {
      wreckBastion(this, defeatedBoss, this.sparkEmitter, this.smokeEmitter);
    }
    if (defeatedBoss instanceof TerraDreadnought) {
      const hull = this.add.image(bx, GAME_CONFIG.GROUND_Y, ASSET_KEYS.MINE_WRECK)
        .setOrigin(0.5,1).setDepth(DEPTHS.ENEMIES);
      const turret = defeatedBoss.detachTurret();
      this.tweens.add({targets:hull,angle:-9,y:GAME_CONFIG.GROUND_Y+12,duration:530});
      if (turret) {
        const { x, y } = turret.setDepth(DEPTHS.ENEMIES + 1);
        this.tweens.addCounter({
          from: 0, to: 1, duration: 1220,
          onUpdate: tween => {
            const p = tween.progress;
            turret.setPosition(x - 160*p, y - 384*p + 450*p*p).setRotation(-p*7);
          },
          onComplete: () => turret.destroy(),
        });
      }
      throwMetal(this,bx,171,12);
      this.time.delayedCall(970, () => {
        hull.destroy();
        this.mine?.collapse();
        this.cameras.main.flash(110,255,186,76);
      });
    }
    if ((defeatedBoss instanceof VulcanBoss || defeatedBoss instanceof Leviathan) && defeatedBoss.active) {
      this.tweens.add({
        targets: defeatedBoss,
        y: defeatedBoss.y + (defeatedBoss instanceof Leviathan ? 260 : 140),
        duration: 1580,
        ease: 'Quad.easeIn',
        onComplete: () => {
          if (defeatedBoss.active) {
            defeatedBoss.destroy();
          }
        },
      });
    }

    // Epic 10-blast chained boss destruction finale
    const blasts = [
      { dx: -24, dy: -16, delay: 0, radius: 50 },
      { dx: 18, dy: 12, delay: 140, radius: 44 },
      { dx: -10, dy: 24, delay: 280, radius: 48 },
      { dx: 26, dy: -22, delay: 420, radius: 52 },
      { dx: -36, dy: 8, delay: 560, radius: 46 },
      { dx: 0, dy: -4, delay: 700, radius: 60 },
      { dx: 20, dy: 22, delay: 860, radius: 48 },
      { dx: -18, dy: -28, delay: 1020, radius: 54 },
      { dx: 10, dy: 4, delay: 1180, radius: 64 },
      { dx: -6, dy: -10, delay: 1360, radius: 74 },
    ];

    for (const b of blasts) {
      this.time.delayedCall(b.delay, () => {
        soundManager.playExplosion(true);
        this.spawnExplosionFx(bx + b.dx, by + b.dy, b.radius);
        this.cameras.main.shake(180, 0.018);
      });
    }

    if (!this.runRules.canProgressStage) {
      this.stageTransitionTimer = this.time.delayedCall(1700, () => {
        this.exitPracticeToControls();
      });
      return;
    }

    const nextStageId = this.stageConfig.nextStageId;
    this.tide?.drain();
    if (nextStageId === null) {
      this.finishCampaign();
      return;
    }
    this.stageTransitionTimer = this.time.delayedCall(this.mine ? 2360 : 1600, () => {
      this.presentStageClearTally(nextStageId);
    });
  }

  private finishCampaign(): void {
    this.isTransitioning = true;
    this.bgFar.clearTint();
    this.bgMid.clearTint();
    soundManager.stopMusic();
    soundManager.playMissionComplete();
    // VictoryScene includes the final stage bonuses in the high score.
    const data: VictorySceneData = {
      stageScore: this.score,
      rescuedAllies: this.rescuedAllies,
      livesRemaining: this.player.getLives(),
      characterId: this.characterId,
      stageTally: this.buildCurrentStageTallyInput(),
    };
    this.stageTransitionTimer = this.time.delayedCall(1750, () => {
      this.scene.get(SCENE_KEYS.HUD).cameras.main.fadeOut(450, 0, 0, 0);
      this.cameras.main.fadeOut(450, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.stop(SCENE_KEYS.HUD);
        this.scene.start(SCENE_KEYS.VICTORY, data);
      });
    });
  }

  private buildCurrentStageTallyInput(): StageTallyInput {
    return {
      startScore: this.stageStartScore,
      killsCount: this.stageKillsCount,
      killsScore: this.stageKillsScore,
      bossScore: this.stageBossScore,
      otherScore: this.stageOtherScore,
      elapsedSeconds: getElapsedSeconds(this.gameClock.now),
      timeBonus: computeTimeBonus(this.gameClock.now),
      creditsRemaining: this.credits,
    };
  }

  private presentStageClearTally(nextStageId: CampaignNextStageId): void {
    const nextStageName = nextStageId === 3
      ? 'STAGE 3-1 — ARMORED CONVOY'
      : `${getStageConfig(nextStageId).name} — ${getStageConfig(nextStageId).subtitle}`;
    const tally = buildStageTally(this.buildCurrentStageTallyInput());

    this.stageBonusGuard = createStageBonusGuard(this.score);
    this.pendingStageBonus = tally.timeBonus + tally.creditBonus;
    this.pendingNextStageId = nextStageId;

    soundManager.stopMusic();
    soundManager.playStageClear();

    const clearSummary: StageClearSnapshot = {
      stageName: this.stageConfig.name,
      bossName: this.stageConfig.boss.warningName,
      nextStageName,
      score: tally.totalScore,
      tally,
    };
    this.game.events.emit(HUD_EVENTS.STAGE_CLEAR, clearSummary);

    // Fallback safety timer if HudScene does not emit STAGE_CLEAR_COMPLETE
    this.stageTransitionTimer?.remove(false);
    this.stageTransitionTimer = this.time.delayedCall(9000, () => {
      this.beginNextStageTransition(nextStageId);
    });
  }

  private applyPendingStageBonusOnce(): void {
    if (!this.stageBonusGuard || this.stageBonusGuard.applied) return;
    applyStageBonusOnce(this.stageBonusGuard, this.pendingStageBonus);
    this.score = this.stageBonusGuard.score;
    // Refill even when both bonuses are zero.
    this.credits = GAME_CONFIG.INITIAL_CREDITS;
    this.emitHudState();
  }

  private beginNextStageTransition(nextStageId: CampaignNextStageId): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    this.pendingNextStageId = null;
    this.stageTransitionTimer?.remove(false);
    this.stageTransitionTimer = null;

    this.applyPendingStageBonusOnce();
    const carryOverState = this.captureCarryOverState();

    const hudScene = this.scene.get(SCENE_KEYS.HUD);
    hudScene?.cameras?.main?.fadeOut(450, 0, 0, 0);
    this.cameras.main.fadeOut(450, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        if (nextStageId === 3) {
          const data: ConvoySceneInitData = {
            characterId: this.characterId,
            carryOverState,
          };
          this.scene.stop(SCENE_KEYS.HUD);
          this.scene.start(SCENE_KEYS.CONVOY, data);
          return;
        }
        this.scene.restart({
          stageId: nextStageId,
          characterId: this.characterId,
          carryOverState,
        });
      }
    );
  }

  private exitPracticeToControls(): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    this.stageTransitionTimer?.remove(false);
    this.stageTransitionTimer = null;

    soundManager.stopMusic();
    const hudScene = this.scene.get(SCENE_KEYS.HUD);
    hudScene?.cameras?.main?.fadeOut(450, 0, 0, 0);
    this.cameras.main.fadeOut(450, 0, 0, 0);
    this.cameras.main.once(
      Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE,
      () => {
        this.scene.stop(SCENE_KEYS.HUD);
        this.scene.start(SCENE_KEYS.CONTROLS, { returnTo: SCENE_KEYS.SETTINGS });
      }
    );
  }

  private captureCarryOverState(): CarryOverState {
    return {
      score: this.score,
      lives: this.player.getLives(),
      rescuedAllies: this.rescuedAllies,
      weaponId: this.player.getWeaponId(),
      ammo: this.player.getAmmo(),
      weaponStash: this.player.getWeaponStash(),
      bombs: this.player.getBombs(),
      characterId: this.characterId,
    };
  }

  private triggerHitstop(durationMs: number): void {
    if (this.isPaused || this.isContinueActive) return;
    this.hitstopRemainingMs = Math.max(this.hitstopRemainingMs, durationMs);
    this.physics.world.pause();
    this.tweens.timeScale = 0.05;
  }

  private spawnChainedExplosions(cx: number, cy: number): void {
    const offsets = [
      { dx: 0, dy: 0, delay: 0, radius: 46 },
      { dx: -18, dy: -10, delay: 110, radius: 38 },
      { dx: 16, dy: -6, delay: 220, radius: 42 },
      { dx: -10, dy: 8, delay: 330, radius: 38 },
      { dx: 6, dy: -14, delay: 440, radius: 54 },
    ];

    this.cameras.main.shake(
      CAMERA_CONFIG.HEAVY_SHAKE_DURATION_MS,
      CAMERA_CONFIG.HEAVY_SHAKE_INTENSITY
    );

    for (const step of offsets) {
      this.time.delayedCall(step.delay, () => {
        soundManager.playExplosion(true);
        this.spawnExplosionFx(cx + step.dx, cy + step.dy, step.radius);
        this.cameras.main.shake(150, 0.015);
      });
    }
  }

  private handleAllyRescued(ally: AllyNpc, dropKind: PickupKind): void {
    const ax = ally.x;
    const ay = ally.y - 16;

    const pickup = new Pickup(this, ax, ay, dropKind, true);
    this.pickups.add(pickup);

    soundManager.playAllyRescue();
    this.rescuedAllies += 1;
    this.score += ally.scoreValue;
    this.stageOtherScore += ally.scoreValue;
    const label =
      this.tide || this.mine || this.foundry
        ? `RESCUE +${ally.scoreValue}`
        : `+${ally.scoreValue}`;
    this.spawnFloatingText(ax, ay - 10, label, '#4ade80');
    this.emitHudState();
  }

  private handlePlayerDamaged(): void {
    soundManager.playPlayerHurt();
    this.sparkEmitter.emitParticleAt(
      this.player.x,
      this.player.getTorsoY(),
      10
    );
    this.cameras.main.shake(
      CAMERA_CONFIG.HURT_SHAKE_DURATION_MS,
      CAMERA_CONFIG.HURT_SHAKE_INTENSITY
    );
    this.emitHudState();
  }

  private handleGameOver(): void {
    if (!this.runRules.canGameOver) return;
    this.clearActiveEnemyHazards();
    soundManager.playExplosion(true);
    this.spawnExplosionFx(this.player.x, this.player.getTorsoY(), 38);
    this.cameras.main.shake(
      CAMERA_CONFIG.HURT_SHAKE_DURATION_MS,
      CAMERA_CONFIG.HURT_SHAKE_INTENSITY
    );

    if (this.credits > 0) {
      this.isContinueActive = true;
      this.hitstopRemainingMs = 0;
      this.tweens.timeScale = 1;
      soundManager.pauseMusic();
      this.scene.pause(SCENE_KEYS.GAME);

      const payload: ContinuePromptPayload = {
        credits: this.credits,
        score: this.score,
      };
      this.game.events.emit(HUD_EVENTS.CONTINUE_PROMPT, payload);
      return;
    }

    this.finalizeGameOver();
  }

  private handleContinueAccepted(): void {
    if (!this.isContinueActive) return;

    // Preserve any strong pre-continue score on the High Score board before arcade score reset
    submitScoreForMode(this.runMode, this.score, highScoreManager);

    this.credits = Math.max(0, this.credits - 1);
    this.score = 0;
    this.stageStartScore = 0;
    this.stageKillsCount = 0;
    this.stageKillsScore = 0;
    this.stageBossScore = 0;
    this.stageOtherScore = 0;
    this.pendingStageBonus = 0;
    this.stageBonusGuard = null;
    this.pendingNextStageId = null;
    this.isContinueActive = false;

    const revivePos = this.resolveContinueRevivePosition();
    this.clearActiveEnemyHazards();
    this.player.reviveInPlace(this.gameClock.now, revivePos.x, revivePos.y);

    if (this.scene.isPaused(SCENE_KEYS.GAME)) {
      this.scene.resume(SCENE_KEYS.GAME);
    }
    this.physics.world.resume();
    this.tweens.timeScale = 1;
    soundManager.resumeMusic();

    this.spawnFloatingText(
      revivePos.x,
      revivePos.y - 28,
      `CONTINUE! ${PLAYER_CONFIG.INITIAL_LIVES} LIVES`,
      '#facc15'
    );
    this.emitHudState();
  }

  private handleContinueExpired(): void {
    if (!this.isContinueActive) return;
    this.isContinueActive = false;
    if (this.scene.isPaused(SCENE_KEYS.GAME)) {
      this.scene.resume(SCENE_KEYS.GAME);
    }
    this.finalizeGameOver();
  }

  private resolveContinueRevivePosition(): { x: number; y: number } {
    const px = this.player.x;
    const py = this.player.y;

    // If over a lava pit (Stage 2), safely return to the nearest solid platform
    for (const pit of this.stageConfig.lavaPits) {
      if (px >= pit.x - 6 && px <= pit.x + pit.width + 6) {
        return this.resolveSafeRespawn();
      }
    }

    return {
      x: Phaser.Math.Clamp(
        px,
        this.cameraLockX + 18,
        this.cameraLockX + GAME_CONFIG.WIDTH - 18
      ),
      y: Math.min(py, GAME_CONFIG.GROUND_Y),
    };
  }

  private finalizeGameOver(): void {
    this.isGameOver = true;
    this.bossSupplyEvent?.remove(false);
    this.bossSpawnTimer?.remove(false);
    this.stageTransitionTimer?.remove(false);
    this.boss?.clearTelegraphFx();
    this.clearActiveEnemyHazards();

    soundManager.stopMusic();
    soundManager.playGameOver();

    const isNewHighScore = submitScoreForMode(
      this.runMode,
      this.score,
      highScoreManager
    );
    const highScore = highScoreManager.getHighScore();

    this.emitBossHp(false, 0, this.stageConfig.boss.maxHp, false);
    this.emitHudState();

    const payload: GameOverPayload = {
      finalScore: this.score,
      highScore,
      isNewHighScore,
      characterId: this.characterId,
      stage: formatStageCode(this.stageConfig.id, false),
      canSaveRanking: canPersistScoreForMode(this.runMode) && this.score > 0,
    };
    this.game.events.emit(HUD_EVENTS.GAME_OVER, payload);
  }

  private clearActiveEnemyHazards(): void {
    for (const p of this.enemyProjectiles.getChildren() as EnemyProjectile[]) {
      p.deactivate();
    }
    for (const m of this.bossMortars.getChildren() as BossMortar[]) {
      m.markExploded();
    }
    for (const h of this.magmaHazards) {
      h.state = 'idle';
      h.suppressedUntilMs = 0;
      if (h.orb.active) {
        h.orb.disableBody(true, true);
      }
      h.surge.setVisible(false);
    }
    if (this.hazardGraphics.scene) {
      this.hazardGraphics.clear();
    }
  }

  private spawnShellCasing(x: number, y: number, facing: 1 | -1): void {
    const shell = this.physics.add
      .image(x, y, TEXTURE_KEYS.SHELL_CASING)
      .setDepth(DEPTHS.SHELLS);

    const body = shell.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(true);
    body.setVelocity(
      -facing * Phaser.Math.Between(35, 70),
      Phaser.Math.Between(-130, -85)
    );
    body.setAngularVelocity(-facing * Phaser.Math.Between(360, 720));

    this.tweens.add({
      targets: shell,
      alpha: 0,
      delay: 280,
      duration: 180,
      onComplete: () => {
        if (shell.active) shell.destroy();
      },
    });
  }

  private parseHexColor(color: string): number {
    const cleaned = color.startsWith('#') ? color.slice(1) : color;
    const parsed = Number.parseInt(cleaned, 16);
    return Number.isFinite(parsed) ? parsed : 0xfbbf24;
  }

  private spawnFloatingText(
    x: number,
    y: number,
    label: string,
    color = '#fbbf24'
  ): void {
    const txt = createPixelText(
      this,
      x,
      y,
      label,
      8,
      this.parseHexColor(color)
    )
      .setOrigin(0.5)
      .setDepth(DEPTHS.FLOATING_TEXT);

    this.tweens.add({
      targets: txt,
      y: y - 24,
      alpha: 0,
      duration: 720,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  private spawnExplosionFx(x: number, y: number, radius: number): void {
    this.mine?.shake();
    this.foundry?.shake();
    spawnExplosionSprite(this, x, y, radius);
    this.sparkEmitter.emitParticleAt(x, y, 16);
    this.smokeEmitter.emitParticleAt(x, y, 10);
  }

  private detonateGrenade(grenade: Grenade): void {
    if (!grenade.markExploded()) return;
    this.triggerExplosion(
      grenade.x,
      grenade.y,
      grenade.blastRadius,
      grenade.damage
    );
  }

  private triggerExplosion(
    x: number,
    y: number,
    radius: number,
    damage: number,
    sonar = false
  ): void {
    if (!sonar) {
      soundManager.playExplosion(radius >= 45);
      this.spawnExplosionFx(x, y, radius);
    }
    this.cameras.main.shake(
      CAMERA_CONFIG.SHAKE_DURATION_MS,
      CAMERA_CONFIG.SHAKE_INTENSITY
    );

    this.equipment?.blast(x, y, radius, damage);
    this.foundryEquipment?.blast(x, y, radius, damage);
    const crateChildren = this.crates.getChildren() as CrateObject[];
    for (const crate of [...crateChildren]) {
      if (!crate.active) continue;
      const dist = Phaser.Math.Distance.Between(x, y, crate.x, crate.y);
      if (dist <= radius + CRATE_CONFIG.WIDTH * 0.5) {
        this.damageCrate(crate, damage);
      }
    }

    const enemyChildren = this.enemies.getChildren() as Enemy[];
    for (const enemy of [...enemyChildren]) {
      if (!enemy.active || enemy.getIsDead()) continue;
      const enemyCenterY = getEntityCenterY(enemy);
      const extraRadius = enemy === this.boss ? 58 : 20;
      const dist = Phaser.Math.Distance.Between(x, y, enemy.x, enemyCenterY);
      if (dist <= radius + extraRadius) {
        enemy.takeDamage(damage, {
          kind: 'explosion',
          hitX: x,
          hitY: y,
        });
      }
    }
  }

  private damageCrate(crate: CrateObject, amount: number): void {
    if (!crate.active) return;

    crate.hp -= amount;
    this.debrisEmitter.emitParticleAt(crate.x, crate.y, 4);

    if (crate.hp <= 0) {
      const cx = crate.x;
      const cy = crate.y;
      const dropKind = crate.dropKind;
      soundManager.playExplosion(false);
      this.debrisEmitter.emitParticleAt(cx, cy, 12);
      this.sparkEmitter.emitParticleAt(cx, cy, 6);
      this.cameras.main.shake(
        CAMERA_CONFIG.CRATE_SHAKE_DURATION_MS,
        CAMERA_CONFIG.CRATE_SHAKE_INTENSITY
      );
      crate.destroy();

      if (dropKind) {
        const pickup = new Pickup(this, cx, cy, dropKind, true);
        this.pickups.add(pickup);
      }

      this.score += CRATE_CONFIG.SCORE_VALUE;
      this.stageOtherScore += CRATE_CONFIG.SCORE_VALUE;
      this.spawnFloatingText(
        cx,
        cy - 8,
        `+${CRATE_CONFIG.SCORE_VALUE}`,
        '#fde68a'
      );
      this.emitHudState();
      return;
    }

    if (crate.hp <= Math.ceil(CRATE_CONFIG.MAX_HP / 2)) {
      crate.setTexture(TEXTURE_KEYS.CRATE_DAMAGED);
    }

    crate.setTintFill(0xffffff);
    this.time.delayedCall(60, () => {
      if (crate.active) {
        crate.clearTint();
      }
    });
  }

  private emitBossHp(
    visible: boolean,
    hp: number,
    maxHp: number,
    enraged: boolean
  ): void {
    const payload: BossHpSnapshot = {
      visible,
      name: this.stageConfig.boss.barName,
      hp,
      maxHp,
      enraged,
    };
    this.game.events.emit(HUD_EVENTS.BOSS_HP_UPDATED, payload);
  }

  private emitHudState(): void {
    const charCfg = getCharacterConfig(this.characterId);
    const snapshot: HudSnapshot = {
      score: this.score,
      lives: this.player.getLives(),
      credits: this.credits,
      weaponLabel: this.player.getWeaponLabel(),
      weaponBadge: this.player.getWeaponBadge(),
      ammo: this.player.getAmmo(),
      bombs: this.player.getBombs(),
      sonar: this.tide?.submerged,
      elapsedSeconds: getElapsedSeconds(this.gameClock.now),
      stage: this.citadel ? formatStageCode(this.stageConfig.id) : this.stageConfig.name,
      isGameOver: this.isGameOver,
      muted: soundManager.isMuted(),
      characterId: this.characterId,
      characterName: charCfg.name,
      portraitKey: charCfg.portraitKey ?? ASSET_KEYS.UI_PORTRAIT,
      isPractice: this.runRules.isPractice,
    };
    this.game.events.emit(HUD_EVENTS.STATE_UPDATED, snapshot);
  }

  private handleOrientationLock(locked: boolean): void {
    if (locked) {
      if (
        this.isOrientationPaused ||
        this.isPaused ||
        this.isContinueActive ||
        this.isGameOver ||
        this.isStageEnding ||
        this.isTransitioning
      ) {
        return;
      }
      this.isOrientationPaused = true;
      this.hitstopRemainingMs = 0;
      this.tweens.timeScale = 1;
      this.player?.resetInputState();
      soundManager.pauseMusic();
      if (!this.scene.isPaused(SCENE_KEYS.GAME)) {
        this.scene.pause(SCENE_KEYS.GAME);
      }
      return;
    }

    if (!this.isOrientationPaused) return;
    this.isOrientationPaused = false;

    if (this.isPaused || this.isContinueActive || this.isGameOver) {
      return;
    }

    this.player?.resetInputState();
    if (this.scene.isPaused(SCENE_KEYS.GAME)) {
      this.scene.resume(SCENE_KEYS.GAME);
    }
    this.physics.world.resume();
    this.tweens.timeScale = 1;
    soundManager.resumeMusic();
  }
}
