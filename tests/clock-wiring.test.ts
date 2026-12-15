import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

function stripCommentsAndStrings(source: string): string {
  const out: string[] = [];
  let i = 0;
  let state: 'code' | 'lineComment' | 'blockComment' | 'single' | 'double' | 'template' = 'code';
  const templateBraceDepths: number[] = [];

  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];

    if (state === 'code') {
      if (ch === '/' && next === '/') {
        out.push(' ', ' ');
        i += 2;
        state = 'lineComment';
        continue;
      }
      if (ch === '/' && next === '*') {
        out.push(' ', ' ');
        i += 2;
        state = 'blockComment';
        continue;
      }
      if (ch === "'") {
        out.push(' ');
        i += 1;
        state = 'single';
        continue;
      }
      if (ch === '"') {
        out.push(' ');
        i += 1;
        state = 'double';
        continue;
      }
      if (ch === '`') {
        out.push(' ');
        i += 1;
        state = 'template';
        continue;
      }
      if (templateBraceDepths.length > 0) {
        if (ch === '{') {
          templateBraceDepths[templateBraceDepths.length - 1] += 1;
        } else if (ch === '}') {
          if (templateBraceDepths[templateBraceDepths.length - 1] === 0) {
            templateBraceDepths.pop();
            out.push(' ');
            i += 1;
            state = 'template';
            continue;
          }
          templateBraceDepths[templateBraceDepths.length - 1] -= 1;
        }
      }
      out.push(ch);
      i += 1;
      continue;
    }

    if (state === 'lineComment') {
      if (ch === '\n') {
        out.push('\n');
        state = 'code';
      } else {
        out.push(' ');
      }
      i += 1;
      continue;
    }

    if (state === 'blockComment') {
      if (ch === '*' && next === '/') {
        out.push(' ', ' ');
        i += 2;
        state = 'code';
      } else {
        out.push(ch === '\n' ? '\n' : ' ');
        i += 1;
      }
      continue;
    }

    if (state === 'single' || state === 'double') {
      const quote = state === 'single' ? "'" : '"';
      if (ch === '\\' && i + 1 < source.length) {
        out.push(' ', next === '\n' ? '\n' : ' ');
        i += 2;
        continue;
      }
      out.push(ch === '\n' ? '\n' : ' ');
      i += 1;
      if (ch === quote) {
        state = 'code';
      }
      continue;
    }

    if (state === 'template') {
      if (ch === '\\' && i + 1 < source.length) {
        out.push(' ', next === '\n' ? '\n' : ' ');
        i += 2;
        continue;
      }
      if (ch === '$' && next === '{') {
        out.push(' ', ' ');
        i += 2;
        templateBraceDepths.push(0);
        state = 'code';
        continue;
      }
      out.push(ch === '\n' ? '\n' : ' ');
      i += 1;
      if (ch === '`') {
        state = 'code';
      }
    }
  }

  return out.join('');
}

function lineNumberAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (text[i] === '\n') {
      line += 1;
    }
  }
  return line;
}

function extractFirstCallArg(code: string, openParenIndex: number): string {
  let depth = 1;
  let i = openParenIndex + 1;
  while (i < code.length && depth > 0) {
    const ch = code[i];
    if (ch === '(' || ch === '[' || ch === '{') {
      depth += 1;
    } else if (ch === ')' || ch === ']' || ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return code.slice(openParenIndex + 1, i).trim();
      }
    } else if (ch === ',' && depth === 1) {
      return code.slice(openParenIndex + 1, i).trim();
    }
    i += 1;
  }
  return '';
}

function findUpdateMethodRange(code: string): { start: number; end: number } | null {
  const match = /\b(?:public\s+)?(?:override\s+)?update\s*\([^)]*\)\s*(?::\s*[^{]+)?\{/.exec(code);
  if (!match) {
    return null;
  }
  const openBraceIndex = match.index + match[0].length - 1;
  let depth = 1;
  let i = openBraceIndex + 1;
  while (i < code.length && depth > 0) {
    if (code[i] === '{') {
      depth += 1;
    } else if (code[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return { start: openBraceIndex, end: i };
      }
    }
    i += 1;
  }
  return null;
}

function readStripped(relPath: string): string {
  const absPath = path.join(ROOT_DIR, relPath);
  return stripCommentsAndStrings(fs.readFileSync(absPath, 'utf8'));
}

function listTsFiles(relDir: string, exclude: ReadonlySet<string> = new Set()): string[] {
  const absDir = path.join(ROOT_DIR, relDir);
  return fs
    .readdirSync(absDir)
    .filter((name) => name.endsWith('.ts') && !exclude.has(name))
    .sort()
    .map((name) => path.posix.join(relDir, name));
}

describe('Pausable GameClock static wiring guards', () => {
  const gameScenePath = 'src/scenes/GameScene.ts';
  const gameSceneCode = readStripped(gameScenePath);

  it('forbids raw wall/Phaser clocks in GameScene.ts', () => {
    const forbidden = /\b(?:this\.time\.now|game\.loop\.time|performance\.now|Date\.now)\b/g;
    const violations: string[] = [];
    for (const match of gameSceneCode.matchAll(forbidden)) {
      const line = lineNumberAt(gameSceneCode, match.index ?? 0);
      violations.push(`${gameScenePath}:${line} uses forbidden clock "${match[0]}"`);
    }
    assert.deepEqual(violations, []);
  });

  it('passes only now or this.gameClock.now as 1st arg to pause-sensitive calls in GameScene.ts', () => {
    const callPattern = /\.(takeHit|forceActivate|updatePlayer|isInvulnerable|isDroppingThrough)\s*\(/g;
    const allowed = new Set(['now', 'this.gameClock.now']);
    const violations: string[] = [];
    let callCount = 0;

    for (const match of gameSceneCode.matchAll(callPattern)) {
      callCount += 1;
      const start = match.index ?? 0;
      const openParen = start + match[0].length - 1;
      const firstArg = extractFirstCallArg(gameSceneCode, openParen);
      if (!allowed.has(firstArg)) {
        const line = lineNumberAt(gameSceneCode, start);
        violations.push(
          `${gameScenePath}:${line} .${match[1]}(...) passes "${firstArg}" instead of "now" or "this.gameClock.now"`
        );
      }
    }

    assert.ok(callCount > 0, `${gameScenePath} must contain pause-sensitive calls`);
    assert.deepEqual(violations, []);
  });

  it('advances this.gameClock.advance(delta) exactly once inside GameScene.update()', () => {
    const updateRange = findUpdateMethodRange(gameSceneCode);
    assert.ok(updateRange, `${gameScenePath} must define update()`);

    const advancePattern = /\bthis\.gameClock\.advance\s*\(/g;
    const calls: Array<{ index: number; line: number; arg: string }> = [];
    for (const match of gameSceneCode.matchAll(advancePattern)) {
      const start = match.index ?? 0;
      const openParen = start + match[0].length - 1;
      calls.push({
        index: start,
        line: lineNumberAt(gameSceneCode, start),
        arg: extractFirstCallArg(gameSceneCode, openParen),
      });
    }

    assert.equal(
      calls.length,
      1,
      `${gameScenePath} must call this.gameClock.advance(delta) exactly once, found ${calls.length} (${calls.map((c) => `${gameScenePath}:${c.line}`).join(', ')})`
    );
    const call = calls[0];
    assert.equal(
      call.arg,
      'delta',
      `${gameScenePath}:${call.line} passes "${call.arg}" to this.gameClock.advance(...) instead of "delta"`
    );
    assert.ok(
      call.index > updateRange.start && call.index < updateRange.end,
      `${gameScenePath}:${call.line} calls this.gameClock.advance(delta) outside update()`
    );
  });

  it('derives elapsed seconds and time bonus in GameScene.ts from gameClock', () => {
    const allowedArgs = new Set(['now', 'this.gameClock.now']);
    const violations: string[] = [];

    for (const fnName of ['getElapsedSeconds', 'computeTimeBonus'] as const) {
      const pattern = new RegExp(`\\b${fnName}\\s*\\(`, 'g');
      let count = 0;
      for (const match of gameSceneCode.matchAll(pattern)) {
        count += 1;
        const start = match.index ?? 0;
        const openParen = start + match[0].length - 1;
        const firstArg = extractFirstCallArg(gameSceneCode, openParen);
        if (!allowedArgs.has(firstArg)) {
          const line = lineNumberAt(gameSceneCode, start);
          violations.push(
            `${gameScenePath}:${line} ${fnName}(...) passes "${firstArg}" instead of "now" or "this.gameClock.now"`
          );
        }
      }
      assert.ok(count > 0, `${gameScenePath} must call ${fnName}(...)`);
    }

    const propPattern = /\belapsedSeconds\s*:\s*([^,\n}]+)/g;
    let propCount = 0;
    for (const match of gameSceneCode.matchAll(propPattern)) {
      propCount += 1;
      const value = match[1].trim();
      const validValue =
        value === 'getElapsedSeconds(this.gameClock.now)' ||
        value === 'getElapsedSeconds(now)';
      if (!validValue) {
        const line = lineNumberAt(gameSceneCode, match.index ?? 0);
        violations.push(
          `${gameScenePath}:${line} elapsedSeconds property is "${value}" instead of getElapsedSeconds(this.gameClock.now)`
        );
      }
    }

    assert.ok(propCount > 0, `${gameScenePath} must emit elapsedSeconds in HudSnapshot`);
    assert.deepEqual(violations, []);
  });

  it('does not award time bonus or spawn TIME + floating text inside handleBossDefeated', () => {
    const rawGameScene = fs.readFileSync(
      path.join(ROOT_DIR, gameScenePath),
      'utf8'
    );
    assert.equal(
      rawGameScene.includes('TIME +'),
      false,
      `${gameScenePath} must not spawn floating "TIME +" text`
    );

    const match = /\bprivate\s+handleBossDefeated\s*\([\s\S]*?\)\s*:\s*void\s*\{/.exec(
      gameSceneCode
    );
    assert.ok(match, `${gameScenePath} must define handleBossDefeated()`);
    const openBrace = match.index + match[0].length - 1;
    let depth = 1;
    let i = openBrace + 1;
    while (i < gameSceneCode.length && depth > 0) {
      if (gameSceneCode[i] === '{') depth += 1;
      else if (gameSceneCode[i] === '}') depth -= 1;
      i += 1;
    }
    const bossDefeatedBody = gameSceneCode.slice(openBrace, i);
    assert.equal(
      /\bcomputeTimeBonus\b/.test(bossDefeatedBody),
      false,
      `${gameScenePath} must not call computeTimeBonus inside handleBossDefeated`
    );
  });

  it('forbids wall-clock and scene.time.now timing in entities and gameplay systems', () => {
    const files = [
      ...listTsFiles('src/entities'),
      ...listTsFiles('src/systems', new Set(['SoundManager.ts'])),
    ];
    assert.ok(files.includes('src/systems/WaveManager.ts'));

    const forbidden = /\b(?:Date\.now|performance\.now|scene\.time\.now|this\.time\.now|game\.loop\.time)\b/g;
    const violations: string[] = [];

    for (const relPath of files) {
      const code = readStripped(relPath);
      for (const match of code.matchAll(forbidden)) {
        const line = lineNumberAt(code, match.index ?? 0);
        violations.push(`${relPath}:${line} uses forbidden clock "${match[0]}"`);
      }
    }

    assert.deepEqual(violations, []);
  });
});
