import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COMBAT_CLIPS, CombatSamples } from '../src/systems/CombatSamples.ts';

test('combat sprite contains separate, audible mono PCM clips with clean boundaries', () => {
  const wav = readFileSync(new URL('../src/audio/combat.wav', import.meta.url));
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ');
  assert.equal(wav.readUInt16LE(20), 1); // PCM
  assert.equal(wav.readUInt16LE(22), 1); // mono
  assert.equal(wav.readUInt32LE(24), 24000);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.toString('ascii', 36, 40), 'data');
  assert.equal(wav.readUInt32LE(40), wav.length - 44);

  let previousEnd = 44;
  for (const [name, clip] of Object.entries(COMBAT_CLIPS)) {
    const start = 44 + clip.startMs * 48;
    const end = start + clip.lengthMs * 48;
    assert.ok(start >= previousEnd && end <= wav.length, name);
    assert.ok(wav.subarray(previousEnd, start).every(byte => byte === 0), name);
    assert.equal(wav.readInt16LE(start), 0, name);
    assert.equal(wav.readInt16LE(end - 2), 0, name);
    let peak = 0;
    let onset = Infinity;
    for (let i = start; i < end; i += 2) {
      const value = Math.abs(wav.readInt16LE(i)) / 32768;
      if (value > 0.02) onset = Math.min(onset, (i - start) / 48);
      peak = Math.max(peak, value);
    }
    assert.ok(onset < 20, name + ' starts too late');
    assert.ok(peak < 1 && peak * clip.gain > 0.05 && peak * clip.gain < 0.25, name);
    previousEnd = end;
  }
  assert.ok(wav.subarray(previousEnd).every(byte => byte === 0));
});

test('unavailable or undecodable samples request immediate synthesis without replaying later', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array(10)));
  const ctx = { decodeAudioData: async () => { throw new Error('bad WAV'); } };
  const samples = new CombatSamples(ctx as unknown as AudioContext, {} as AudioNode);
  const loading = samples.load();
  assert.equal(samples.play('rifle'), false);
  await loading;
  assert.equal(samples.play('rifle'), false);
  assert.equal(fetch.mock.callCount(), 1);
});
