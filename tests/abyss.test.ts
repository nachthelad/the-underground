import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { GameClock } from '../src/systems/GameClock.ts';
import { ANIM_KEYS, ASSET_KEYS, IMAGE_ASSETS, SPRITESHEET_ASSETS } from '../src/config/assets.ts';
import { TIDE, waterlineAt, inWater, swimVelocity, dynamoPhase, dynamoCharge } from '../src/systems/tide.ts';

describe('Flooded city', () => {
  it('shares one pausable tide with predictable high and low water', () => {
    const clock = new GameClock();
    assert.equal(waterlineAt(clock.now), TIDE.low);
    clock.advance(TIDE.period / 2);
    assert.equal(waterlineAt(clock.now), TIDE.high);
    assert.equal(waterlineAt(clock.now), waterlineAt(clock.advance(0)));
    clock.advance(TIDE.period / 2);
    assert.equal(waterlineAt(clock.now), TIDE.low);
    for (let ms = 0; ms < TIDE.period; ms += 16) {
      const y = waterlineAt(ms);
      assert.ok(y <= TIDE.low && y >= TIDE.high);
      assert.ok(inWater(238, y));
      assert.ok(!inWater(94, y));
    }
    // The same catwalk switches from air grenades to sonar as water rises.
    assert.ok(!inWater(133, TIDE.low));
    assert.ok(inWater(133, TIDE.high));
  });

  it('lets a single swipe reach the first deck at high tide and a dive beat sinking', () => {
    for (const fps of [30, 60, 120]) {
      let y = 238;
      let vy = swimVelocity(0, true, false, 1000 / fps);
      for (let frame = 0; frame < fps * 0.6; frame++) {
        vy = swimVelocity(vy + TIDE.swimGravity / fps, false, false, 1000 / fps);
        y += vy / fps;
      }
      assert.ok(y <= 162);
      assert.ok(y > TIDE.high + 14);
      assert.equal(swimVelocity(400, false, false, 1000 / fps), TIDE.sinkSpeed);
      assert.equal(swimVelocity(400, false, true, 1000 / fps), TIDE.diveSpeed);
      assert.ok(swimVelocity(15, false, true, 1000 / fps) > 15);
    }
  });

  it('warns for more than a second before each live discharge', () => {
    for (const start of [0, 3900, 7800]) {
      assert.equal(dynamoPhase(start), 'idle');
      assert.equal(dynamoPhase(start + 1650), 'charge');
      assert.equal(dynamoCharge(start + 1650), 0);
      assert.equal(dynamoCharge(start + 2230), 0.5);
      assert.equal(dynamoCharge(start + 2810), 1);
      assert.equal(dynamoCharge(start + 3900), 0);
      assert.equal(dynamoPhase(start + 2809), 'charge');
      assert.equal(dynamoPhase(start + 2810), 'arc');
      assert.equal(dynamoPhase(start + 3899), 'arc');
    }
  });

  it('gives dynamos enough armor to survive a single rocket or full shotgun blast', () => {
    const constantsSrc = readFileSync(new URL('../src/config/constants.ts', import.meta.url), 'utf8');
    const weaponsSrc = readFileSync(new URL('../src/config/weapons.ts', import.meta.url), 'utf8');

    const dynamoHp = Number(constantsSrc.match(/DYNAMO:\s*\{\s*HP:\s*(\d+)/)?.[1]);
    const rocketBlock = weaponsSrc.match(/ROCKET:\s*\{[\s\S]*?damage:\s*(\d+)/);
    const shotgunBlock = weaponsSrc.match(/SHOTGUN:\s*\{[\s\S]*?damage:\s*(\d+)[\s\S]*?pellets:\s*(\d+)/);
    assert.ok(Number.isFinite(dynamoHp) && rocketBlock && shotgunBlock);

    const rocketDamage = Number(rocketBlock[1]);
    const maxShotgunDamage = Number(shotgunBlock[1]) * Number(shotgunBlock[2]);
    assert.ok(dynamoHp > rocketDamage, `DYNAMO HP (${dynamoHp}) must exceed 1 rocket (${rocketDamage})`);
    assert.ok(dynamoHp > maxShotgunDamage, `DYNAMO HP (${dynamoHp}) must exceed 1 full shotgun blast (${maxShotgunDamage})`);
  });

  it('ships each declared PNG at its native resolution and animates every frame', () => {
    const files = [...IMAGE_ASSETS, ...SPRITESHEET_ASSETS].filter(a => a.path.startsWith('assets/abyss/'));
    assert.equal(files.length, 13);
    for (const file of files) {
      const png = readFileSync(new URL('../public/' + file.path, import.meta.url));
      const dimensions = [png.readUInt32BE(16), png.readUInt32BE(20)];
      if ('frameWidth' in file) {
        assert.deepEqual(dimensions, [file.frameWidth * file.expectedFrames, file.frameHeight], file.key);
        const frames = new Set<number>();
        for (const anim of file.animations) {
          assert.ok(Object.values(ANIM_KEYS).some(k => k === anim.key));
          for (let i = anim.start; i <= anim.end; i++) frames.add(i);
        }
        assert.deepEqual([...frames], Array.from({length: file.expectedFrames}, (_, i) => i));
      } else {
        assert.deepEqual(dimensions, [file.width, file.height], file.key);
      }
      assert.ok(Object.values(ASSET_KEYS).includes(file.key));
    }
  });
});
