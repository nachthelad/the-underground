import Phaser from 'phaser';
import { ASSET_KEYS as K } from '../config/assets';
import { DEPTHS, GAME_CONFIG } from '../config/constants';
import { CRANES, MINE_CACHES, VALVES } from '../config/mine';
import type { Enemy } from '../entities/Enemy';
import { MechWalker } from '../entities/MechWalker';
import { Projectile } from '../entities/Projectile';
import { throwMetal } from './MineDecor';
import { cargoX, cargoY } from './mineMath';
import { soundManager } from './SoundManager';
import { createPixelText } from './PixelFont';

const floor = GAME_CONFIG.GROUND_Y;
const depth = DEPTHS.CRATES;
type Image = Phaser.GameObjects.Image;
interface Target {
  sprite: Image;
  light: Image;
  hp: number;
  onBreak: () => void;
}
interface Callbacks {
  text: (x: number, y: number, message: string, color: string) => void;
  award: (points: number, life: boolean) => void;
  blast: (x: number, y: number, radius: number, damage: number) => void;
  puff: (x: number, y: number) => void;
  enemies: () => Enemy[];
}

export class MineEquipment {
  private readonly targets: Target[] = [];
  private readonly updates: ((time: number) => void)[] = [];
  private readonly steam: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly tips = [
    [528, 'DEPOSITOS AMARILLOS - ROMPE 5 PARA 1UP'],
    [1190, 'DISPARA A LA VALVULA ROJA'],
    [2710, 'ROMPE EL GANCHO SOBRE LOS GUARDIAS'],
    [3510, 'SOLTA LA CARGA SOBRE EL MECH'],
  ] as const;
  private tipIndex = 0;
  private now = 0;
  private caches = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly decks: Phaser.Physics.Arcade.StaticGroup,
    private readonly fx: Callbacks
  ) {
    this.steam = scene.add.particles(0, 0, K.MINE_MIST, {
      emitting: false, speedX: {min: 170, max: 290}, speedY: {min: -56, max: 15},
      scale: {start: 0.28, end: 1.5}, alpha: {start: 0.92, end: 0}, lifespan: 700,
      maxParticles: 60,
    }).setDepth(DEPTHS.ENEMIES+1);
    for (const [x,y] of MINE_CACHES) {
      scene.add.tileSprite(x,y+18,48,6,K.MINE_RAIL).setDepth(depth-2);
      for (const dx of [-13,13]) this.chain(x+dx,y-16);
      this.target(x,y,K.MINE_CACHE,2,0xffc62b, () => {
        this.caches++;
        const complete = this.caches === MINE_CACHES.length;
        this.fx.award(300, complete);
        this.fx.text(x,y-12,complete ? '5/5  1UP!' : 'DEPOSITO '+this.caches+'/5  +300','#ffe071');
        if (complete) soundManager.playExtraLife();
      });
    }
    for (const x of VALVES) this.valve(x);
    for (const crane of CRANES) this.crane(crane.x, crane.travel, crane.barricade);
  }

  private chain(x: number, end: number) {
    return this.scene.add.tileSprite(x, 26, 8, end-26, K.MINE_CHAIN)
      .setOrigin(0.5,0).setDepth(depth-3);
  }

  private target(x: number, y: number, key: string, hp: number, color: number, onBreak: () => void) {
    const sprite = this.scene.add.image(x,y,key).setDepth(depth);
    const light = this.scene.add.image(x,y-6,K.MINE_GLOW).setDepth(depth+1)
      .setScale(0.53).setBlendMode(Phaser.BlendModes.ADD).setTint(color);
    const target = {sprite, light, hp, onBreak};
    this.targets.push(target);
    return target;
  }

  private damage(target: Target, amount: number): void {
    const {sprite,light} = target;
    const {x,y} = sprite;
    if (target.hp <= 0) return;
    target.hp -= amount;
    if (target.hp > 0) {
      sprite.setTintFill(0xffffff);
      this.scene.time.delayedCall(60, () => { if (sprite.active) sprite.clearTint(); });
      soundManager.playShieldBlock();
      return;
    }
    throwMetal(this.scene, x,y,5);
    this.fx.puff(x,y);
    light.destroy();
    sprite.destroy();
    target.onBreak();
  }

  public blast(x: number, y: number, r: number, damage: number): void {
    for (const t of this.targets) {
      if (t.hp>0 && Math.hypot(t.sprite.x-x,t.sprite.y-y) <= r+16) this.damage(t, damage);
    }
  }

  public update(now: number, x: number, shots: Phaser.Physics.Arcade.Group): void {
    this.now = now;
    const tip = this.tips[this.tipIndex];
    if (tip && x >= tip[0]) {
      this.tipIndex++;
      if (x < tip[0]+200) {
        const plate = this.scene.add.rectangle(0,0,314,21,0x101722,0.96).setStrokeStyle(1,0xfbbf24);
        const label = createPixelText(this.scene,0,0,tip[1],8,0xffe395).setOrigin(0.5);
        const cue = this.scene.add.container(240,254,[plate,label]).setScrollFactor(0).setDepth(DEPTHS.FLOATING_TEXT-1);
        this.scene.time.delayedCall(2700,()=>cue.destroy());
      }
    }
    for (const update of this.updates) update(now);
    for (const target of this.targets) {
      const {sprite,light} = target;
      if (!sprite.active || Math.abs(sprite.x-x)>505) continue;
      light.alpha = 0.36 + 0.24 * Math.sin(now/138);
      for (const shot of shots.getChildren() as Projectile[]) {
        if (!shot.active || shot.hasHit(sprite)) continue;
        const body = shot.body as Phaser.Physics.Arcade.Body;
        const halfW = sprite.width / 2 - 1;
        const halfH = sprite.height / 2 - 1;
        if (body.right < sprite.x-halfW || body.left > sprite.x+halfW ||
            body.bottom < sprite.y-halfH || body.top > sprite.y+halfH) continue;
        shot.markHit(sprite);
        if (!shot.piercing) shot.deactivate();
        if (shot.explosiveRadius) this.fx.blast(shot.x,shot.y,shot.explosiveRadius,shot.damage);
        else this.damage(target,shot.damage);
        if (!sprite.active) break;
      }
    }
  }

  private strike(x: number, y: number, w: number, h: number, damage: number, hit: Set<Enemy>): void {
    for (const enemy of [...this.fx.enemies()]) {
      if (!enemy.active || enemy.getIsDead() || hit.has(enemy)) continue;
      const b = enemy.body as Phaser.Physics.Arcade.Body;
      if (b.right<x || b.left>x+w || b.bottom<y || b.top>y+h) continue;
      hit.add(enemy);
      const result = enemy.takeDamage(damage,{kind:'explosion',hitX:x+w/2,hitY:y+h/2});
      if (result === 'damaged' && enemy instanceof MechWalker) {
        enemy.stun(this.now);
        this.fx.text(enemy.x,enemy.y-80,'ATURDIDO x2','#67e8f9');
      }
      if (result === 'killed') {
        this.fx.award(250,false);
        this.fx.text(x+w/2,y-21,'IMPACTO +250','#ffe169');
      }
    }
  }

  private valve(x: number): void {
    const y = floor - 38;
    let armed = -1;
    const hit = new Set<Enemy>();
    const t = this.target(x,y,K.MINE_VALVE,1,0xff4511, () => {
      armed = this.now;
      soundManager.playMachinery('vent');
    });
    // Keep the valve visible while pressure builds, even though it no longer absorbs shots.
    const valve = this.scene.add.image(x,y,K.MINE_VALVE).setDepth(depth-1).setVisible(false);
    const glow = this.scene.add.image(x-9,y-10,K.MINE_GLOW).setTint(0xff2211)
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(depth+1).setVisible(false);
    t.light.x -= 9;
    let vented = false;
    let next = 0;
    this.updates.push(time => {
      if (armed < 0) return;
      const elapsed = time - armed;
      if (elapsed<660) {
        const heat = elapsed / 660;
        valve.setVisible(true).setTint(Phaser.Display.Color.GetColor(255,255-Math.round(190*heat),255-Math.round(200*heat)));
        glow.setVisible(true).setScale(0.35+heat*0.65);
        if (time>next) {
          next=time+80;
          this.fx.puff(x+24,y-12);
        }
        return;
      }
      if (!vented) {
        vented = true;
        glow.destroy();
        valve.clearTint().setTexture(K.MINE_BROKEN);
        soundManager.playMachinery('vent');
        throwMetal(this.scene,x+10,y,6);
      }
      if (time<next) return;
      next=time+(elapsed<1860 ? 32 : 750);
      if (elapsed<1390) this.steam.emitParticleAt(x+20,y-10,3);
      if (elapsed<1860) {
        this.strike(x+10,y-39,Math.min(180,(elapsed-660)*0.28),68,8,hit);
      } else if (Math.abs(x - this.scene.cameras.main.scrollX - 240) < 280) {
        this.fx.puff(x+22,y-10);
      }
    });
  }

  private crane(center: number, travel: number, barricade: boolean): void {
    const add = this.scene.add;
    const cable = this.chain(center,78);
    const load = add.image(center,101,K.MINE_CARGO).setOrigin(0.5,0).setDepth(depth-1);
    const rail = add.tileSprite(center,38,travel*2+92,16,K.MINE_RAIL).setDepth(depth-4);
    const trolley = add.image(center,rail.y+6,K.MINE_CAP).setDepth(depth-2).setScale(1.5);
    let released = -1;
    const hook = this.target(center,89,K.MINE_HOOK,1,0xff3022, () => {
      released = this.now;
      soundManager.playMachinery('chain');
    });
    let wall: Target | undefined;
    if (barricade) {
      wall = this.target(center,floor-24,K.MINE_BARRICADE,5,0xffbc33,()=>soundManager.playExplosion(false));
      wall.light.setVisible(false);
      this.decks.add(wall.sprite);
      const body = wall.sprite.body as Phaser.Physics.Arcade.StaticBody;
      body.updateFromGameObject();
      body.checkCollision.down = body.checkCollision.left = body.checkCollision.right = false;
    }
    let landed = false;
    const hit = new Set<Enemy>();
    this.updates.push(time => {
      if (landed) return;
      if (released<0) {
        const x = cargoX(center,travel,time);
        cable.x = trolley.x = load.x = hook.sprite.x = hook.light.x = x;
        return;
      }
      const elapsed = time-released;
      cable.y = 26 - Math.min(elapsed*0.2,68);
      load.y = cargoY(elapsed);
      this.strike(load.x-44, load.y, 88, 34, 13, hit);
      if (load.y < floor-34) return;
      landed = true;
      cable.destroy();
      if (wall && wall.hp>0) this.damage(wall,wall.hp);
      soundManager.playMachinery('step');
      this.scene.cameras.main.shake(170,0.009);
      for (const dx of [-40,0,40]) this.fx.puff(load.x+dx,floor);
      this.decks.add(load);
      const body = load.body as Phaser.Physics.Arcade.StaticBody;
      body.updateFromGameObject();
      body.checkCollision.down = body.checkCollision.left = body.checkCollision.right = false;
    });
  }
}
