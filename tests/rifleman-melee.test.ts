import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { RIFLEMAN_MELEE, isInRiflemanMeleeArc } from '../src/systems/riflemanMelee.ts';

test('rifle buttstroke reaches the committed side, mirrored left and right', () => {
  for (const facing of [-1, 1] as const) {
    assert.equal(isInRiflemanMeleeArc(facing * RIFLEMAN_MELEE.HIT_RANGE, 0, facing), true);
    assert.equal(isInRiflemanMeleeArc(-facing, 0, facing), false);
    assert.equal(isInRiflemanMeleeArc(facing * (RIFLEMAN_MELEE.HIT_RANGE + 1), 0, facing), false);
  }
});

test('jumping over and backing away avoid an already committed buttstroke', () => {
  assert.equal(isInRiflemanMeleeArc(10, -RIFLEMAN_MELEE.MAX_VERTICAL_GAP - 1, 1), false);
  assert.equal(isInRiflemanMeleeArc(10, RIFLEMAN_MELEE.MAX_VERTICAL_GAP + 1, 1), false);
  assert.equal(isInRiflemanMeleeArc(RIFLEMAN_MELEE.TRIGGER_RANGE + 1, 0, 1, RIFLEMAN_MELEE.TRIGGER_RANGE), false);
  assert.equal(isInRiflemanMeleeArc(RIFLEMAN_MELEE.TRIGGER_RANGE + 1, 0, 1), true);
  assert.ok(RIFLEMAN_MELEE.WINDUP_MS > 0);
  assert.ok(RIFLEMAN_MELEE.COOLDOWN_MS > RIFLEMAN_MELEE.SWING_MS);
});

test('passive body contact is opted out only by the two infantry types', () => {
  const read = (path: string): string => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
  assert.match(read('entities/Enemy.ts'), /readonly dealsContactDamage: boolean = true/);
  for (const name of ['ShieldTrooper', 'Rifleman']) {
    assert.match(read(`entities/${name}.ts`), /override readonly dealsContactDamage = false/);
  }
  assert.match(read('scenes/GameScene.ts'), /!enemyObj\?\.dealsContactDamage \|\| enemyObj\.getIsDead\(\)/);
  assert.match(read('entities/Rifleman.ts'), /isInRiflemanMeleeArc\(dx, dy, facing\)\) \{\s*player\.takeHit\(time, this\.x\)/);
});
