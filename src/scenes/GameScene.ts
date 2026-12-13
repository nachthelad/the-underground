import Phaser from 'phaser';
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
} from '../config/constants';
import type {
  BossHpSnapshot,
  HudSnapshot,
  MissionCompleteSnapshot,
} from '../config/weapons';
import { AllyNpc } from '../entities/AllyNpc';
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
} from '../entities/Player';
import {
  BossMortar,
  EnemyProjectile,
  Grenade,
  Projectile,
} from '../entities/Projectile';
import { ShieldTrooper } from '../entities/ShieldTrooper';
import { SpiderDrone } from '../entities/SpiderDrone';
import {
  TerraDreadnought,
  type BossMortarRequest,
} from '../entities/TerraDreadnought';
import { soundManager } from '../systems/SoundManager';
import {
  WaveManager,
  type WaveEnemySpawn,
  type WaveZoneDef,
} from '../systems/WaveManager';

interface CrateObject extends Phaser.Physics.Arcade.Sprite {
  hp: number;
}

interface PlatformDef {
  x: number;
  y: number;
  width: number;
}

interface CrateDef {
  x: number;
  y: number;
}

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private bgFar!: Phaser.GameObjects.TileSprite;
  private bgMid!: Phaser.GameObjects.TileSprite;

  private groundBody!: Phaser.GameObjects.Zone;
  private oneWayPlatforms!: Phaser.Physics.Arcade.StaticGroup;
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
  private smokeEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;

  private waveManager!: WaveManager;
  private enemyCallbacks!: EnemyCallbacks;
  private boss: TerraDreadnought | null = null;

  private countdownEvent: Phaser.Time.TimerEvent | null = null;
  private bossSupplyEvent: Phaser.Time.TimerEvent | null = null;
  private bossSupplyIndex = 0;

  private cameraLockX = 0;
  private score = 0;
  private timeLeft: number = GAME_CONFIG.INITIAL_TIME;
  private isGameOver = false;
  private isMissionComplete = false;

  private idleAdvanceX = 0;
  private idleTimerMs = 0;

  constructor() {
    super(SCENE_KEYS.GAME);
  }

  public create(): void {
    soundManager.bindAutoUnlock();

    this.cameraLockX = 0;
    this.score = 0;
    this.timeLeft = GAME_CONFIG.INITIAL_TIME;
    this.isGameOver = false;
    this.isMissionComplete = false;
    this.boss = null;
    this.countdownEvent = null;
    this.bossSupplyEvent = null;
    this.bossSupplyIndex = 0;
    this.idleAdvanceX = PLAYER_CONFIG.SPAWN_X;
    this.idleTimerMs = 0;

    this.physics.world.setBounds(
      0,
      0,
      GAME_CONFIG.WORLD_WIDTH,
      GAME_CONFIG.WORLD_HEIGHT
    );

    this.enemyCallbacks = {
      onFire: (req) => this.handleEnemyFire(req),
      onKilled: (enemy) => this.handleEnemyKilled(enemy),
      onShieldBlock: (x, y) => this.handleShieldBlock(x, y),
      onSmoke: (x, y) => this.smokeEmitter.emitParticleAt(x, y, 1),
    };

    this.createParallaxBackground();
    this.createStageGeometry();
    this.createCrates();
    this.createParticleEmitters();
    this.createEntityPools();
    this.createPlayer();
    this.populateStageEntities();
    this.createWaveManager();
    this.setupCollisions();
    this.setupCamera();
    this.setupHudAndTimer();
  }

  public override update(time: number, delta: number): void {
    if (this.isGameOver || this.isMissionComplete) {
      return;
    }

    const locked = this.waveManager.isLocked();
    const maxPlayerX = locked
      ? this.cameraLockX + GAME_CONFIG.WIDTH
      : GAME_CONFIG.WORLD_WIDTH;

    this.player.updatePlayer(time, delta, this.cameraLockX, maxPlayerX);
    this.waveManager.update(this.player.x);
    this.updateCamera();
    this.updateParallax();

    const scrollX = this.cameras.main.scrollX;

    const enemyList = this.enemies.getChildren() as Enemy[];
    for (const enemy of [...enemyList]) {
      if (enemy.active) {
        enemy.updateEnemy(time, delta, this.player, scrollX);
      }
    }

    const allyList = this.allies.getChildren() as AllyNpc[];
    for (const ally of [...allyList]) {
      if (ally.active) {
        ally.updateAlly(scrollX);
      }
    }

    this.updateIdleGoPrompt(delta, scrollX);
  }

  private createParallaxBackground(): void {
    this.bgFar = this.add
      .tileSprite(
        0,
        0,
        GAME_CONFIG.WIDTH,
        GAME_CONFIG.HEIGHT,
        TEXTURE_KEYS.BG_FAR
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
        TEXTURE_KEYS.BG_MID
      )
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTHS.BG_MID);

    for (let x = 160; x < GAME_CONFIG.WORLD_WIDTH; x += 400) {
      const meters = Math.round((x / GAME_CONFIG.WORLD_WIDTH) * 1000);
      const label =
        x >= 2920 ? 'BOSS CHAMBER' : `SEC-${String(meters).padStart(3, '0')}M`;
      this.add
        .text(x, 62, label, {
          fontFamily: '"Courier New", Courier, monospace',
          fontSize: '9px',
          fontStyle: 'bold',
          color: x >= 2920 ? '#f87171' : '#64748b',
          backgroundColor: '#0f172a',
          padding: { x: 4, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(DEPTHS.BG_MID + 1)
        .setAlpha(0.85);
    }

    // Visual bulkhead / hazard framing at the right end of the Boss Arena
    const bulkhead = this.add.graphics().setDepth(DEPTHS.BG_MID + 2);
    bulkhead.fillStyle(0x1e293b, 1);
    bulkhead.fillRect(3174, 28, 26, GAME_CONFIG.GROUND_Y - 28);
    bulkhead.fillStyle(0xb91c1c, 0.85);
    bulkhead.fillRect(3174, 42, 4, GAME_CONFIG.GROUND_Y - 42);
    for (let y = 52; y < GAME_CONFIG.GROUND_Y - 12; y += 22) {
      bulkhead.fillStyle(0xd97706, 0.85);
      bulkhead.fillRect(3182, y, 12, 8);
    }
  }

  private createStageGeometry(): void {
    this.add
      .tileSprite(
        0,
        GAME_CONFIG.GROUND_Y,
        GAME_CONFIG.WORLD_WIDTH,
        GAME_CONFIG.GROUND_HEIGHT,
        TEXTURE_KEYS.GROUND_TILE
      )
      .setOrigin(0, 0)
      .setDepth(DEPTHS.PLATFORMS);

    this.groundBody = this.add
      .zone(
        GAME_CONFIG.WORLD_WIDTH / 2,
        GAME_CONFIG.GROUND_Y + GAME_CONFIG.GROUND_HEIGHT / 2,
        GAME_CONFIG.WORLD_WIDTH,
        GAME_CONFIG.GROUND_HEIGHT
      )
      .setOrigin(0.5);
    this.physics.add.existing(this.groundBody, true);

    this.oneWayPlatforms = this.physics.add.staticGroup();
    const platforms: PlatformDef[] = [
      // Early tunnel platforms
      { x: 220, y: 186, width: 128 },
      // Zone 1 combat catwalks
      { x: 690, y: 186, width: 128 },
      { x: 850, y: 136, width: 96 },
      // Zone 2 combat catwalk
      { x: 1400, y: 184, width: 160 },
      // Zone 3 (MechWalker) catwalk
      { x: 2050, y: 184, width: 128 },
      // Boss Arena left-side two-tier metal scaffolding (2720..3200)
      { x: 2742, y: 186, width: 128 },
      { x: 2766, y: 144, width: 96 },
    ];

    for (const def of platforms) {
      const tile = this.add
        .tileSprite(def.x, def.y, def.width, 10, TEXTURE_KEYS.PLATFORM_TILE)
        .setOrigin(0, 0)
        .setDepth(DEPTHS.PLATFORMS);

      this.oneWayPlatforms.add(tile);
      const body = tile.body as Phaser.Physics.Arcade.StaticBody;
      body.updateFromGameObject();
      body.checkCollision.up = true;
      body.checkCollision.down = false;
      body.checkCollision.left = false;
      body.checkCollision.right = false;
    }

    // Subtle vertical scaffold support poles in the Boss Arena left side
    const scaffoldPoles = this.add.graphics().setDepth(DEPTHS.PLATFORMS - 1);
    scaffoldPoles.fillStyle(0x334155, 0.85);
    scaffoldPoles.fillRect(2748, 186, 4, GAME_CONFIG.GROUND_Y - 186);
    scaffoldPoles.fillRect(2860, 186, 4, GAME_CONFIG.GROUND_Y - 186);
    scaffoldPoles.fillRect(2772, 144, 4, 42);
    scaffoldPoles.fillRect(2852, 144, 4, 42);
  }

  private createCrates(): void {
    this.crates = this.physics.add.staticGroup();
    const groundCrateY = GAME_CONFIG.GROUND_Y - CRATE_CONFIG.HEIGHT / 2;

    const crateDefs: CrateDef[] = [
      { x: 175, y: groundCrateY },
      { x: 318, y: 186 - CRATE_CONFIG.HEIGHT / 2 },
      { x: 468, y: groundCrateY },
      { x: 754, y: 186 - CRATE_CONFIG.HEIGHT / 2 },
      { x: 1528, y: 184 - CRATE_CONFIG.HEIGHT / 2 },
      { x: 1695, y: groundCrateY },
      { x: 2114, y: 184 - CRATE_CONFIG.HEIGHT / 2 },
    ];

    for (const def of crateDefs) {
      const crate = this.crates.create(
        def.x,
        def.y,
        TEXTURE_KEYS.CRATE
      ) as CrateObject;
      crate.setDepth(DEPTHS.CRATES);
      crate.hp = CRATE_CONFIG.MAX_HP;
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
      maxSize: 16,
      runChildUpdate: false,
    });

    this.grenades = this.physics.add.group({
      classType: Grenade,
      maxSize: 12,
      runChildUpdate: false,
    });

    // Plain Groups (not Physics.Arcade.Group) so adding pre-configured entities
    // never overwrites their custom allowGravity, immovable, bounce, drag, or velocity!
    this.enemies = this.add.group();
    this.allies = this.add.group();
    this.pickups = this.add.group();
  }

  private createPlayer(): void {
    this.player = new Player(
      this,
      PLAYER_CONFIG.SPAWN_X,
      PLAYER_CONFIG.SPAWN_Y,
      {
        onFire: (event) => this.handlePlayerFire(event),
        onGrenade: (event) => this.handlePlayerGrenade(event),
        onInventoryChanged: () => this.emitHudState(),
        onDamaged: () => this.handlePlayerDamaged(),
        onGameOver: () => this.handleGameOver(),
      }
    );
  }

  private populateStageEntities(): void {
    const groundY = GAME_CONFIG.GROUND_Y;

    // Opening stretch roaming enemies before Combat Zone 1
    this.enemies.add(new ShieldTrooper(this, 390, groundY, this.enemyCallbacks));
    this.enemies.add(new SpiderDrone(this, 560, 118, this.enemyCallbacks));

    // 3 Rescuable Ally NPCs dropping [S] Shotgun, [R] Rocket Launcher, and [L] Laser Gun
    const allyCallbacks = {
      onRescued: (ally: AllyNpc, dropKind: PickupKind) =>
        this.handleAllyRescued(ally, dropKind),
    };

    const allySpecs: Array<{ x: number; y: number; drop: PickupKind }> = [
      { x: 256, y: 186, drop: 'SHOTGUN' },
      { x: 896, y: 136, drop: 'ROCKET' },
      { x: 1748, y: groundY, drop: 'LASER' },
    ];
    for (const spec of allySpecs) {
      const ally = new AllyNpc(
        this,
        spec.x,
        spec.y,
        spec.drop,
        allyCallbacks
      );
      this.allies.add(ally);
    }

    // Bonus bomb refill pickup waiting on the Boss Arena lower scaffold
    const bombPickup = new Pickup(this, 2806, 186, 'BOMB', false);
    this.pickups.add(bombPickup);
  }

  private createWaveManager(): void {
    const groundY = GAME_CONFIG.GROUND_Y;

    const zones: WaveZoneDef[] = [
      {
        id: 'zone-1',
        triggerX: 840,
        lockScrollX: 680,
        waves: [
          [
            { kind: 'SHIELD_TROOPER', offsetX: 468, y: groundY },
            { kind: 'SPIDER_DRONE', offsetX: 460, y: 106, delayMs: 400 },
          ],
          [
            { kind: 'SHIELD_TROOPER', offsetX: 468, y: groundY },
            { kind: 'SPIDER_DRONE', offsetX: 24, y: 112, delayMs: 350 },
          ],
        ],
      },
      {
        id: 'zone-2',
        triggerX: 1500,
        lockScrollX: 1340,
        waves: [
          [
            { kind: 'SHIELD_TROOPER', offsetX: 468, y: groundY },
            { kind: 'SPIDER_DRONE', offsetX: 458, y: 108, delayMs: 300 },
            { kind: 'SHIELD_TROOPER', offsetX: 18, y: groundY, delayMs: 750 },
          ],
        ],
      },
      {
        id: 'zone-3-mech',
        triggerX: 2140,
        lockScrollX: 1980,
        waves: [
          [
            {
              kind: 'MECH_WALKER',
              offsetX: 465,
              y: groundY,
              patrolMinOffset: 245,
              patrolMaxOffset: 432,
            },
            { kind: 'SPIDER_DRONE', offsetX: 456, y: 100, delayMs: 850 },
          ],
        ],
      },
      {
        id: 'boss-arena',
        triggerX: 2820,
        lockScrollX: GAME_CONFIG.WORLD_WIDTH - GAME_CONFIG.WIDTH,
        waves: [],
        isBossArena: true,
      },
    ];

    this.waveManager = new WaveManager(this, zones, {
      spawnEnemy: (spawn, lockScrollX) => this.spawnWaveEnemy(spawn, lockScrollX),
      onZoneLocked: () => {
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
    this.idleTimerMs = 0;
    soundManager.playBossWarning();
    this.cameras.main.shake(260, 0.01);
    this.game.events.emit(HUD_EVENTS.BOSS_WARNING);

    // Spawn TERRA-DREADNOUGHT MK-IV rolling in dramatically after initial alert
    this.time.delayedCall(1200, () => {
      if (this.isGameOver || this.isMissionComplete || this.boss) return;
      this.spawnFinalBoss();
    });
  }

  private spawnFinalBoss(): void {
    const cfg = ENEMY_CONFIG.TERRA_DREADNOUGHT;
    const boss = new TerraDreadnought(this, GAME_CONFIG.GROUND_Y, {
      ...this.enemyCallbacks,
      onMortar: (req) => this.handleBossMortar(req),
      onBeamChargeStart: () => {
        soundManager.playBossLaserCharge();
      },
      onBeamFireStart: () => {
        soundManager.playBossLaserFire();
        this.cameras.main.shake(cfg.BEAM_ACTIVE_MS, 0.009);
      },
      onBeamHitPlayer: (fromX) => {
        this.player.takeHit(this.time.now, fromX);
      },
      onHpChanged: (hp, maxHp, enraged) => {
        this.emitBossHp(hp > 0, hp, maxHp, enraged);
      },
      onPhase2Triggered: (bx, by) => {
        soundManager.playExplosion(true);
        this.spawnExplosionFx(bx, by, 44);
        this.cameras.main.shake(260, 0.016);
        this.spawnFloatingText(bx, by - 16, 'CRITICAL!', '#ef4444');
      },
    });

    this.boss = boss;
    this.enemies.add(boss);
    boss.forceActivate(this.time.now, true);

    this.cameras.main.shake(380, 0.008);
    this.emitBossHp(true, boss.hp, boss.maxHp, false);

    // Periodic reinforcement supply drop onto left scaffolding during Boss Fight
    // Capped at 2 uncollected arena drops; prioritizes special weapons if player is on Pistol
    const weaponCycle: PickupKind[] = ['ROCKET', 'LASER', 'SHOTGUN'];
    const fullCycle: PickupKind[] = ['ROCKET', 'LASER', 'BOMB', 'SHOTGUN'];
    this.bossSupplyEvent = this.time.addEvent({
      delay: cfg.SUPPLY_DROP_INTERVAL_MS,
      loop: true,
      callback: () => {
        if (
          this.isGameOver ||
          this.isMissionComplete ||
          !this.boss ||
          this.boss.getIsDead()
        ) {
          return;
        }
        const arenaPickups = (this.pickups.getChildren() as Pickup[]).filter(
          (p) => p.active && p.x >= 2720
        );
        if (arenaPickups.length >= 2) {
          return;
        }

        const onPistol = this.player.getAmmo() === null;
        const pool = onPistol ? weaponCycle : fullCycle;
        const kind = pool[this.bossSupplyIndex % pool.length];
        this.bossSupplyIndex += 1;

        const dropX = 2814;
        const pickup = new Pickup(this, dropX, 42, kind, false);
        this.pickups.add(pickup);
        this.spawnFloatingText(dropX, 56, 'SUPPLY DROP!', '#38bdf8');
      },
    });
  }

  private handleBossMortar(req: BossMortarRequest): void {
    if (this.isGameOver || this.isMissionComplete) return;
    const mortar = this.bossMortars.get(req.x, req.y) as BossMortar | null;
    if (!mortar) return;
    soundManager.playBossMortar();
    mortar.launch(req.x, req.y, req.vx, req.vy, req.gravityY);
  }

  private detonateBossMortar(mortar: BossMortar): void {
    if (!mortar.markExploded()) return;
    if (this.isGameOver || this.isMissionComplete) return;
    const mx = mortar.x;
    const my = mortar.y;
    const blastRadius = 28;

    soundManager.playExplosion(false);
    this.spawnExplosionFx(mx, my, blastRadius);
    this.cameras.main.shake(110, 0.007);

    if (!this.player.isInvulnerable(this.time.now)) {
      const dist = Phaser.Math.Distance.Between(
        mx,
        my,
        this.player.x,
        this.player.y - 14
      );
      if (dist <= blastRadius + 10) {
        this.player.takeHit(this.time.now, mx);
      }
    }
  }

  private spawnWaveEnemy(spawn: WaveEnemySpawn, lockScrollX: number): Enemy {
    const x = Phaser.Math.Clamp(
      lockScrollX + spawn.offsetX,
      16,
      GAME_CONFIG.WORLD_WIDTH - 16
    );
    let enemy: Enemy;

    if (spawn.kind === 'SPIDER_DRONE') {
      enemy = new SpiderDrone(this, x, spawn.y, this.enemyCallbacks);
    } else if (spawn.kind === 'MECH_WALKER') {
      enemy = new MechWalker(this, x, spawn.y, this.enemyCallbacks, {
        patrolMinX:
          spawn.patrolMinOffset !== undefined
            ? lockScrollX + spawn.patrolMinOffset
            : undefined,
        patrolMaxX:
          spawn.patrolMaxOffset !== undefined
            ? lockScrollX + spawn.patrolMaxOffset
            : undefined,
      });
    } else {
      enemy = new ShieldTrooper(this, x, spawn.y, this.enemyCallbacks);
    }

    this.enemies.add(enemy);
    enemy.forceActivate(this.time.now, true);
    return enemy;
  }

  private setupCollisions(): void {
    // Player <-> ground, one-way platforms, crates
    this.physics.add.collider(this.player, this.groundBody);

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
        if (player.isDroppingThrough(this.time.now)) {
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

    // Grounded enemies (ShieldTrooper & MechWalker) <-> ground, platforms, crates
    const isGroundedEnemy = (obj: unknown): boolean =>
      obj instanceof ShieldTrooper || obj instanceof MechWalker;

    this.physics.add.collider(
      this.groundBody,
      this.enemies,
      undefined,
      (a, b) => isGroundedEnemy(a) || isGroundedEnemy(b)
    );
    this.physics.add.collider(
      this.enemies,
      this.oneWayPlatforms,
      undefined,
      (a, b) => a instanceof ShieldTrooper || b instanceof ShieldTrooper
    );
    this.physics.add.collider(
      this.enemies,
      this.crates,
      undefined,
      (a, b) => a instanceof ShieldTrooper || b instanceof ShieldTrooper
    );

    // Allies & Pickups <-> ground & one-way platforms
    this.physics.add.collider(this.groundBody, this.allies);
    this.physics.add.collider(this.allies, this.oneWayPlatforms);
    this.physics.add.collider(this.groundBody, this.pickups);
    this.physics.add.collider(this.pickups, this.oneWayPlatforms);

    // Player projectiles <-> enemies (including Boss) — order-independent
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
        this.sparkEmitter.emitParticleAt(impactX, impactY, 4);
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
        this.sparkEmitter.emitParticleAt(impactX, impactY, 4);
        this.damageCrate(crate, damage);
      }
    });

    // Player projectiles <-> main ground
    this.physics.add.overlap(this.groundBody, this.projectiles, (a, b) => {
      const projObj =
        a instanceof Projectile ? a : b instanceof Projectile ? b : null;
      if (!projObj || !projObj.active) return;

      const x = projObj.x;
      const y = GAME_CONFIG.GROUND_Y;
      const explosiveRadius = projObj.explosiveRadius;
      const damage = projObj.damage;

      projObj.deactivate();
      if (explosiveRadius > 0) {
        this.triggerExplosion(x, y, explosiveRadius, damage);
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

    // Grenades <-> ground, platforms, crates, enemies
    const detonateFromPair = (a: unknown, b: unknown): void => {
      const grenadeObj =
        a instanceof Grenade ? a : b instanceof Grenade ? b : null;
      if (grenadeObj) {
        this.detonateGrenade(grenadeObj);
      }
    };
    this.physics.add.collider(this.groundBody, this.grenades, detonateFromPair);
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

    // Boss Mortars <-> ground, one-way platforms (when falling), player
    const detonateMortarFromPair = (a: unknown, b: unknown): void => {
      const mortarObj =
        a instanceof BossMortar ? a : b instanceof BossMortar ? b : null;
      if (mortarObj && mortarObj.active) {
        this.detonateBossMortar(mortarObj);
      }
    };
    this.physics.add.collider(
      this.groundBody,
      this.bossMortars,
      detonateMortarFromPair
    );
    this.physics.add.collider(
      this.bossMortars,
      this.oneWayPlatforms,
      detonateMortarFromPair
    );
    this.physics.add.overlap(
      this.player,
      this.bossMortars,
      detonateMortarFromPair
    );

    // Enemy projectiles <-> player, ground, crates
    this.physics.add.overlap(this.player, this.enemyProjectiles, (a, b) => {
      if (this.isGameOver || this.isMissionComplete) return;
      const projObj =
        a instanceof EnemyProjectile
          ? a
          : b instanceof EnemyProjectile
            ? b
            : null;
      if (!projObj || !projObj.active) return;
      if (this.player.isInvulnerable(this.time.now)) return;

      const hitFromX = projObj.x;
      projObj.deactivate();
      this.player.takeHit(this.time.now, hitFromX);
    });
    this.physics.add.overlap(this.groundBody, this.enemyProjectiles, (a, b) => {
      const projObj =
        a instanceof EnemyProjectile
          ? a
          : b instanceof EnemyProjectile
            ? b
            : null;
      if (!projObj || !projObj.active) return;
      this.sparkEmitter.emitParticleAt(projObj.x, GAME_CONFIG.GROUND_Y, 3);
      projObj.deactivate();
    });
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
      if (this.isGameOver || this.isMissionComplete) return;
      const enemyObj = a instanceof Enemy ? a : b instanceof Enemy ? b : null;
      if (!enemyObj || enemyObj.getIsDead()) return;
      if (this.player.isInvulnerable(this.time.now)) return;
      this.player.takeHit(this.time.now, enemyObj.x);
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
    cam.setBounds(0, 0, GAME_CONFIG.WORLD_WIDTH, GAME_CONFIG.WORLD_HEIGHT);
    cam.setRoundPixels(true);
    cam.scrollX = 0;
  }

  private setupHudAndTimer(): void {
    if (!this.scene.isActive(SCENE_KEYS.HUD)) {
      this.scene.launch(SCENE_KEYS.HUD);
    }

    const onSyncRequest = (): void => {
      this.emitHudState();
      if (this.boss && !this.boss.getIsDead()) {
        this.emitBossHp(true, this.boss.hp, this.boss.maxHp, this.boss.isEnraged());
      } else {
        this.emitBossHp(false, 0, ENEMY_CONFIG.TERRA_DREADNOUGHT.HP, false);
      }
    };

    const onRestartRequest = (): void => {
      if (this.isGameOver || this.isMissionComplete) {
        this.scene.restart();
      }
    };

    this.game.events.on(HUD_EVENTS.REQUEST_SYNC, onSyncRequest);
    this.game.events.on(HUD_EVENTS.RESTART_REQUESTED, onRestartRequest);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(HUD_EVENTS.REQUEST_SYNC, onSyncRequest);
      this.game.events.off(HUD_EVENTS.RESTART_REQUESTED, onRestartRequest);
      this.bossSupplyEvent?.remove(false);
      this.waveManager.destroy();
    });

    this.countdownEvent = this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (!this.isGameOver && !this.isMissionComplete && this.timeLeft > 0) {
          this.timeLeft -= 1;
          this.emitHudState();
        }
      },
    });

    this.game.events.emit(HUD_EVENTS.GAME_RESET);
    this.emitBossHp(false, 0, ENEMY_CONFIG.TERRA_DREADNOUGHT.HP, false);
    this.emitHudState();
  }

  private updateCamera(): void {
    const maxScrollX = GAME_CONFIG.WORLD_WIDTH - GAME_CONFIG.WIDTH;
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
    this.bgFar.tilePositionX = scrollX * 0.22;
    this.bgMid.tilePositionX = scrollX * 0.55;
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

      proj.fire(x, y, angleRad + offset, weapon, this.time.now, onSmoke);
    }

    this.spawnMuzzleFlash(x, y, angleRad);
    if (weapon.behavior === 'bullet' || weapon.behavior === 'pellet') {
      this.spawnShellCasing(
        this.player.x + facing * 2,
        this.player.y - (this.player.getIsCrouching() ? 10 : 18),
        facing
      );
    }
  }

  private handlePlayerGrenade(event: PlayerGrenadeEvent): void {
    const grenade = this.grenades.get(event.x, event.y) as Grenade | null;
    if (!grenade) return;
    grenade.launch(event.x, event.y, event.facing, event.aimingUp);
  }

  private handleEnemyFire(req: EnemyFireRequest): void {
    if (this.isGameOver || this.isMissionComplete) return;
    const proj = this.enemyProjectiles.get(
      req.x,
      req.y
    ) as EnemyProjectile | null;
    if (!proj) return;
    proj.fire(
      req.x,
      req.y,
      req.angleRad,
      req.speed,
      req.textureKey,
      this.time.now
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
    const ey = enemy.y - enemy.displayHeight * 0.45;

    if (enemy instanceof TerraDreadnought) {
      this.handleBossDefeated(ex, ey, enemy.scoreValue);
      return;
    }

    if (enemy instanceof MechWalker) {
      this.spawnChainedExplosions(ex, ey);
    } else {
      soundManager.playExplosion(false);
      this.spawnExplosionFx(ex, ey, 32);
      this.cameras.main.shake(
        CAMERA_CONFIG.CRATE_SHAKE_DURATION_MS,
        CAMERA_CONFIG.CRATE_SHAKE_INTENSITY
      );
    }

    this.score += enemy.scoreValue;
    this.spawnFloatingText(ex, ey - 10, `+${enemy.scoreValue}`, '#fbbf24');
    this.emitHudState();
  }

  private handleBossDefeated(bx: number, by: number, scoreValue: number): void {
    this.isMissionComplete = true;
    this.boss = null;
    this.countdownEvent?.remove(false);
    this.bossSupplyEvent?.remove(false);
    this.player.setVictoryMode();

    // Clear all remaining enemy hazards & stray enemies so player cannot die post-victory
    this.clearActiveEnemyHazards();
    for (const enemy of [...(this.enemies.getChildren() as Enemy[])]) {
      if (enemy.active && !enemy.getIsDead()) {
        enemy.destroy();
      }
    }

    this.emitBossHp(false, 0, ENEMY_CONFIG.TERRA_DREADNOUGHT.HP, false);

    this.score += scoreValue;
    this.spawnFloatingText(bx - 12, by - 24, `+${scoreValue}`, '#fbbf24');
    this.emitHudState();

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

    // Show MISSION COMPLETE! overlay with full score breakdown
    this.time.delayedCall(1650, () => {
      const combatScore = this.score;
      const timeBonus = this.timeLeft * 50;
      const lifeBonus = this.player.getLives() * 1000;
      const totalScore = combatScore + timeBonus + lifeBonus;

      this.score = totalScore;
      this.emitHudState();
      soundManager.playMissionComplete();

      const summary: MissionCompleteSnapshot = {
        combatScore,
        timeBonus,
        lifeBonus,
        totalScore,
        stage: GAME_CONFIG.STAGE_LABEL,
      };
      this.game.events.emit(HUD_EVENTS.MISSION_COMPLETE, summary);
    });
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
    this.score += ally.scoreValue;
    this.spawnFloatingText(ax, ay - 10, `+${ally.scoreValue}`, '#4ade80');
    this.emitHudState();
  }

  private handlePlayerDamaged(): void {
    soundManager.playPlayerHurt();
    this.sparkEmitter.emitParticleAt(this.player.x, this.player.y - 14, 10);
    this.cameras.main.shake(
      CAMERA_CONFIG.HURT_SHAKE_DURATION_MS,
      CAMERA_CONFIG.HURT_SHAKE_INTENSITY
    );
    this.emitHudState();
  }

  private handleGameOver(): void {
    this.isGameOver = true;
    this.countdownEvent?.remove(false);
    this.bossSupplyEvent?.remove(false);
    this.boss?.clearTelegraphFx();
    this.clearActiveEnemyHazards();
    soundManager.playExplosion(true);
    this.spawnExplosionFx(this.player.x, this.player.y - 14, 38);
    this.cameras.main.shake(
      CAMERA_CONFIG.HURT_SHAKE_DURATION_MS,
      CAMERA_CONFIG.HURT_SHAKE_INTENSITY
    );
    this.emitBossHp(false, 0, ENEMY_CONFIG.TERRA_DREADNOUGHT.HP, false);
    this.emitHudState();
  }

  private clearActiveEnemyHazards(): void {
    for (const p of this.enemyProjectiles.getChildren() as EnemyProjectile[]) {
      p.deactivate();
    }
    for (const m of this.bossMortars.getChildren() as BossMortar[]) {
      m.markExploded();
    }
  }

  private spawnMuzzleFlash(x: number, y: number, angleRad: number): void {
    const flash = this.add
      .image(x, y, TEXTURE_KEYS.MUZZLE_FLASH)
      .setDepth(DEPTHS.FX)
      .setRotation(angleRad)
      .setScale(Phaser.Math.FloatBetween(0.9, 1.15));

    this.time.delayedCall(45, () => {
      if (flash.active) flash.destroy();
    });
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

  private spawnFloatingText(
    x: number,
    y: number,
    label: string,
    color = '#fbbf24'
  ): void {
    const txt = this.add
      .text(x, y, label, {
        fontFamily: '"Courier New", Courier, monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color,
        stroke: '#000000',
        strokeThickness: 2,
      })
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
    const flash = this.add
      .image(x, y, TEXTURE_KEYS.EXPLOSION_FLASH)
      .setDepth(DEPTHS.FX)
      .setScale(0.4);

    this.tweens.add({
      targets: flash,
      scale: Math.max(1.1, radius / 22),
      alpha: 0,
      duration: 220,
      ease: 'Cubic.easeOut',
      onComplete: () => flash.destroy(),
    });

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
    damage: number
  ): void {
    soundManager.playExplosion(radius >= 45);
    this.spawnExplosionFx(x, y, radius);
    this.cameras.main.shake(
      CAMERA_CONFIG.SHAKE_DURATION_MS,
      CAMERA_CONFIG.SHAKE_INTENSITY
    );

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
      const enemyCenterY = enemy.y - enemy.displayHeight * 0.45;
      const extraRadius = enemy instanceof TerraDreadnought ? 54 : 20;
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
      soundManager.playExplosion(false);
      this.debrisEmitter.emitParticleAt(cx, cy, 12);
      this.sparkEmitter.emitParticleAt(cx, cy, 6);
      this.cameras.main.shake(
        CAMERA_CONFIG.CRATE_SHAKE_DURATION_MS,
        CAMERA_CONFIG.CRATE_SHAKE_INTENSITY
      );
      crate.destroy();

      this.score += CRATE_CONFIG.SCORE_VALUE;
      this.spawnFloatingText(
        cx,
        cy - 8,
        `+${CRATE_CONFIG.SCORE_VALUE}`,
        '#fde68a'
      );
      this.emitHudState();
      return;
    }

    if (crate.hp <= 1) {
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
      name: ENEMY_CONFIG.TERRA_DREADNOUGHT.NAME,
      hp,
      maxHp,
      enraged,
    };
    this.game.events.emit(HUD_EVENTS.BOSS_HP_UPDATED, payload);
  }

  private emitHudState(): void {
    const snapshot: HudSnapshot = {
      score: this.score,
      lives: this.player.getLives(),
      weaponLabel: this.player.getWeaponLabel(),
      weaponBadge: this.player.getWeaponBadge(),
      ammo: this.player.getAmmo(),
      bombs: this.player.getBombs(),
      timeLeft: this.timeLeft,
      stage: GAME_CONFIG.STAGE_LABEL,
      isGameOver: this.isGameOver,
      muted: soundManager.isMuted(),
    };
    this.game.events.emit(HUD_EVENTS.STATE_UPDATED, snapshot);
  }
}
