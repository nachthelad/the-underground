import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Stage 3 has its own dedicated stage3 BGM track in SoundManager and uses it in ConvoyScene', () => {
  const soundSrc = read('src/systems/SoundManager.ts');
  const convoySrc = read('src/scenes/ConvoyScene.ts');

  assert.match(soundSrc, /'stage3'/);
  assert.match(soundSrc, /\bstage3:\s*\{/);
  assert.match(convoySrc, /soundManager\.playMusic\('stage3'\)/);
  assert.match(convoySrc, /soundManager\.playMusic\('boss'\)/);
  assert.doesNotMatch(convoySrc, /soundManager\.playMusic\('stage2'\)/);
});

test('ConvoyScene loads assets via the central manifest and emits Stage 1-2 HUD boss warning', () => {
  const assetsSrc = read('src/config/assets.ts');
  const convoySrc = read('src/scenes/ConvoyScene.ts');

  assert.match(assetsSrc, /S3_BG_FAR:/);
  assert.match(assetsSrc, /CONVOY_LOCOMOTIVE_OPEN:/);
  assert.doesNotMatch(convoySrc, /public preload\(/);
  assert.match(convoySrc, /HUD_EVENTS\.BOSS_WARNING/);
  assert.match(convoySrc, /soundManager\.playShieldBlock\(/);
  assert.match(convoySrc, /soundManager\.playStageClear\(/);
  assert.match(convoySrc, /HUD_EVENTS\.STAGE_CLEAR_COMPLETE/);
  assert.doesNotMatch(convoySrc, /SCENE_KEYS\.VICTORY/);
});

test('ConvoyScene renders hanging industrial sector signs using the shared Stage 1-2 helper', () => {
  const convoySrc = read('src/scenes/ConvoyScene.ts');
  const gameSrc = read('src/scenes/GameScene.ts');

  assert.match(gameSrc, /createHangingSectorSign\(/);
  assert.match(convoySrc, /createHangingSectorSign\(/);
  assert.match(convoySrc, /LOCOMOTIVE ZONE/);
});

test('ConvoyScene avoids raw wall-clock timers and gates debug shortcuts behind DEV', () => {
  const convoySrc = read('src/scenes/ConvoyScene.ts');

  assert.doesNotMatch(convoySrc, /\bDate\.now\(/);
  assert.doesNotMatch(convoySrc, /\bperformance\.now\(/);
  assert.doesNotMatch(convoySrc, /\bthis\.time\.now\b/);
  assert.match(convoySrc, /if \(!import\.meta\.env\.DEV\) return;/);
});
