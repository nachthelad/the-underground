import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const readEntity = (name: string): string =>
  readFileSync(new URL(`../src/entities/${name}.ts`, import.meta.url), 'utf8');

test('rifleman uses a warning at the projectile origin without tinting the sprite', () => {
  const rifleman = readEntity('Rifleman');
  const enemy = readEntity('Enemy');

  assert.match(rifleman, /override useDamageTint = false/);
  assert.match(enemy, /if \(this\.useDamageTint\) \{\s*this\.setTintFill\(/);
  assert.doesNotMatch(rifleman, /setTintFill\(/);
  assert.match(rifleman, /drawAimCue\(\): void \{\s*const \{ x, y \} = this\.muzzlePosition\(\)/);
  assert.match(rifleman, /onFire\(\{\s*\.\.\.this\.muzzlePosition\(\)/);
});

test('Vulcan preserves armor detail on hits while keeping its reactor and phase feedback', () => {
  const vulcan = readEntity('VulcanBoss');
  const damageMethod = vulcan.slice(
    vulcan.indexOf('override takeDamage('),
    vulcan.indexOf('override onActivated(')
  );

  assert.ok(damageMethod.length > 0);
  assert.doesNotMatch(damageMethod, /setTintFill\(/);
  assert.match(damageMethod, /this\.bossCallbacks\.onCoreCritHit\(/);
  assert.match(damageMethod, /this\.bossCallbacks\.onPhase2Triggered\(/);
  assert.match(damageMethod, /this\.setTint\(this\.baseTint\)/);
});
