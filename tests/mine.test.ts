import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CRANES, MINE_CACHES } from '../src/config/mine.ts';
import { IMAGE_ASSETS, SPRITESHEET_ASSETS } from '../src/config/assets.ts';
import { TERRA_PORTS, terraMount, bunkerEntry, cargoX, cargoY, hitsReactor, mortarImpact, ramOffset } from '../src/systems/mineMath.ts';

test('one optional cache can be shot in each of the five locked mine arenas', () => {
  const locks = [680,1340,1980,2780,3560];
  assert.equal(MINE_CACHES.length, locks.length);
  MINE_CACHES.forEach(([x,y], i) => {
    assert.ok(x > locks[i]+18 && x < locks[i]+462);
    assert.ok(y > 72 && y < 180);
  });
});

test('crane spans both sides of the walker and lands exactly on the floor', () => {
  const [fixed, moving] = CRANES;
  const positions = [];
  for (let now=0; now<6000; now+=16) {
    assert.equal(cargoX(fixed.x,fixed.travel,now), fixed.x);
    const x = cargoX(moving.x,moving.travel,now);
    assert.ok(x-44 >= 3560 && x+44 <= 4040);
    positions.push(x);
  }
  assert.ok(Math.min(...positions) <= 3560+300);
  assert.ok(Math.max(...positions) >= 3560+432);
  assert.equal(cargoY(0),101);
  assert.ok(cargoY(250)>101 && cargoY(250)<204);
  assert.equal(cargoY(470)+34,238);
  assert.equal(cargoY(1700),204);
});

test('ram allows time to react and never crushes the left scaffolding', () => {
  assert.equal(ramOffset(920),0);
  assert.equal(ramOffset(1660),135);
  assert.equal(ramOffset(3030),0);
  for(let t=0;t<3030;t+=5) assert.ok(4706-ramOffset(t)-62 > 4470);
});

test('side reactor accepts an aligned frontal round and excludes a miss or retreating shot', () => {
  const cx = 100 + TERRA_PORTS.reactor.x;
  const cy = 238 + TERRA_PORTS.reactor.y;
  assert.ok(hitsReactor(cx,cy,{hitX:31,hitY:192,vx:340,vy:0}));
  assert.ok(!hitsReactor(cx,cy,{hitX:31,hitY:168,vx:340,vy:0}));
  assert.ok(!hitsReactor(cx,cy,{hitX:31,hitY:192,vx:-340,vy:0}));
  assert.ok(hitsReactor(cx,cy,{hitX:cx,hitY:cy}));
});

test('mortar ticks mark the first reachable deck on descent', () => {
  const decks = [{x:4342,y:186,width:128},{x:4366,y:144,width:96}];
  const hit = (vx:number) => mortarImpact(4702,156,vx,-205,540,decks,238);
  assert.equal(hit(-380).y,144);
  assert.equal(hit(-300).y,186);
  assert.equal(hit(-120).y,238);
  assert.equal(hit(-380).y, mortarImpact(4702,156,-380,-205,540,decks.reverse(),238).y);
});

test('mine textures and all animation frames match the production manifest', () => {
  const files = [...IMAGE_ASSETS, ...SPRITESHEET_ASSETS].filter(a => a.path.startsWith('assets/mine/'));
  assert.equal(files.length,33);
  for (const f of files) {
    const data = readFileSync(new URL('../public/'+f.path, import.meta.url));
    if (f.path.endsWith('/terra.png') && 'frameWidth' in f) {
      assert.equal(data.readUInt32BE(16), 4 * f.frameWidth);
      assert.equal(data.readUInt32BE(20), 5 * f.frameHeight);
      assert.equal(f.expectedFrames,20);
      assert.deepEqual(f.animations.flatMap(anim =>
        Array.from({length:anim.end-anim.start+1}, (_,i)=>anim.start+i)
      ).sort((a,b)=>a-b), Array.from({length:20}, (_,i)=>i));
      continue;
    }
    if (f.path.endsWith('/turret.png') && 'frameWidth' in f) {
      assert.equal(data.readUInt32BE(16), 11 * f.frameWidth);
      assert.equal(data.readUInt32BE(20), 10 * f.frameHeight);
      assert.equal(f.expectedFrames,110);
      continue;
    }
    assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],
      'frameWidth' in f ? [f.frameWidth*f.expectedFrames,f.frameHeight] : [f.width,f.height], f.path);
  }
});

test('tank fits inside the shutter until it crosses the sill and lands at full size', () => {
  const start = bunkerEntry(0);
  assert.equal(start.travel, 0);
  assert.equal(start.outside, false);
  let previous = start;
  for (let ms = 0; ms <= 2500; ms += 10) {
    const pose = bunkerEntry(ms);
    if (!pose.outside) {
      // Hull extends 68px left of center. Door opening is 112px wide.
      assert.ok(68 * pose.scale + 14 * pose.travel <= 56);
    }
    assert.ok(pose.scale >= previous.scale && pose.lift <= previous.lift);
    previous = pose;
  }
  assert.deepEqual(previous, { scale: 1, lift: 0, travel: 1, brightness: 255, outside: true, done: true });
});

test('each turret pose has a matching muzzle and recoil only moves the fired barrel', () => {
  // The projected bore centers are (16,52) and (16,59) on the 136x116 tank.
  assert.deepEqual(terraMount(0, 0, Infinity, false).mouths, [
    { x: -52, y: -64 }, { x: -52, y: -57 },
  ]);
  const frames = new Set<number>();
  for (const damaged of [false,true]) {
    for (let i=-5; i<=5; i++) {
      for (const gun of [0,1]) {
        const idle = terraMount(i*0.068, gun, 151, damaged);
        for (const t of [0,80,151]) {
          const pose = terraMount(i*0.068, gun, t, damaged);
          frames.add(pose.frame);
          assert.deepEqual(pose.mouths[1-gun], idle.mouths[1-gun]);
          if (t < 150) assert.ok(pose.mouths[gun].x > idle.mouths[gun].x);
        }
      }
    }
  }
  assert.deepEqual([...frames].sort((a,b)=>a-b), Array.from({length:110},(_,i)=>i));
});
