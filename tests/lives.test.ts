import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function readConst(name: string): number {
  const src = read('src/config/constants.ts');
  const m = new RegExp(name + ':\\s*(\\d+)').exec(src);
  assert.ok(m, name + ' must be defined in constants.ts');
  return Number(m![1]);
}

describe('Player starting lives', () => {
  it('starts a new run with 5 lives and keeps MAX_LIVES at 9', () => {
    assert.equal(readConst('INITIAL_LIVES'), 5);
    assert.equal(readConst('MAX_LIVES'), 9);
    const player = read('src/entities/Player.ts');
    assert.match(player, /private lives: number = PLAYER_CONFIG\.INITIAL_LIVES;/);
  });

  it('restores INITIAL_LIVES (5) when a continue revives the player', () => {
    const player = read('src/entities/Player.ts');
    const start = player.indexOf('public reviveInPlace(');
    assert.ok(start >= 0, 'reviveInPlace must exist');
    const body = player.slice(start, player.indexOf('\n  }', start));
    assert.match(body, /this\.lives = PLAYER_CONFIG\.INITIAL_LIVES;/);

    const game = read('src/scenes/GameScene.ts');
    assert.match(game, /this\.player\.reviveInPlace\(/);
    assert.doesNotMatch(game, /CONTINUE! 3 LIVES/);
    assert.match(game, /CONTINUE! \$\{PLAYER_CONFIG\.INITIAL_LIVES\} LIVES/);
  });

  it('HUD lives label follows INITIAL_LIVES', () => {
    const hud = read('src/scenes/HudScene.ts');
    assert.match(hud, /x\$\{PLAYER_CONFIG\.INITIAL_LIVES\}/);
  });
});
