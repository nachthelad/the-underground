import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');

interface PngInfo {
  width: number;
  height: number;
  colorType: number;
  hasTransparency: boolean;
}

function inspectPng(filePath: string): PngInfo {
  const buf = fs.readFileSync(filePath);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(buf.subarray(0, 8).equals(sig), `Invalid PNG signature: ${filePath}`);

  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25];

  assert.equal(bitDepth, 8, `Expected 8-bit PNG for ${filePath}`);

  let hasTransparency = false;
  if (colorType === 6 || colorType === 4) {
    // Collect IDAT chunks and verify alpha channel bytes after unfiltering
    const idatParts: Buffer[] = [];
    let offset = 8;
    while (offset < buf.length) {
      const len = buf.readUInt32BE(offset);
      const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
      if (type === 'IDAT') {
        idatParts.push(buf.subarray(offset + 8, offset + 8 + len));
      }
      offset += 12 + len;
    }
    const raw = zlib.inflateSync(Buffer.concat(idatParts));
    const bpp = colorType === 6 ? 4 : 2;
    const stride = width * bpp;
    const prev = Buffer.alloc(stride);
    const curr = Buffer.alloc(stride);

    for (let y = 0; y < height; y++) {
      const filter = raw[y * (stride + 1)];
      const rowStart = y * (stride + 1) + 1;
      for (let i = 0; i < stride; i++) {
        const x = raw[rowStart + i];
        const a = i >= bpp ? curr[i - bpp] : 0;
        const b = prev[i];
        const c = i >= bpp ? prev[i - bpp] : 0;
        let recon = x;
        if (filter === 1) recon = (x + a) & 0xff;
        else if (filter === 2) recon = (x + b) & 0xff;
        else if (filter === 3) recon = (x + ((a + b) >> 1)) & 0xff;
        else if (filter === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          recon = (x + pr) & 0xff;
        }
        curr[i] = recon;
        if ((i + 1) % bpp === 0 && recon < 255) {
          hasTransparency = true;
        }
      }
      curr.copy(prev);
    }
  }

  return { width, height, colorType, hasTransparency };
}

describe('PWA icons, favicons, and in-game emblem assets', () => {
  const expectedPngs: ReadonlyArray<{
    relPath: string;
    width: number;
    height: number;
    requireOpaque: boolean;
  }> = [
    { relPath: 'icons/icon-192.png', width: 192, height: 192, requireOpaque: true },
    { relPath: 'icons/icon-512.png', width: 512, height: 512, requireOpaque: true },
    { relPath: 'icons/icon-192-maskable.png', width: 192, height: 192, requireOpaque: true },
    { relPath: 'icons/icon-512-maskable.png', width: 512, height: 512, requireOpaque: true },
    { relPath: 'icons/apple-touch-icon.png', width: 180, height: 180, requireOpaque: true },
    { relPath: 'icons/favicon-32.png', width: 32, height: 32, requireOpaque: false },
    { relPath: 'icons/favicon-48.png', width: 48, height: 48, requireOpaque: false },
    { relPath: 'assets/ui/app_emblem.png', width: 48, height: 48, requireOpaque: false },
  ];

  for (const spec of expectedPngs) {
    it(`has valid ${spec.relPath} at ${spec.width}x${spec.height}`, () => {
      const fullPath = path.join(PUBLIC_DIR, spec.relPath);
      assert.ok(fs.existsSync(fullPath), `Missing file: ${spec.relPath}`);
      const info = inspectPng(fullPath);
      assert.equal(info.width, spec.width, `Width mismatch for ${spec.relPath}`);
      assert.equal(info.height, spec.height, `Height mismatch for ${spec.relPath}`);
      if (spec.requireOpaque) {
        assert.equal(
          info.hasTransparency,
          false,
          `${spec.relPath} must be fully opaque (no alpha < 255)`
        );
      }
    });
  }

  it('has valid multi-size public/favicon.ico', () => {
    const icoPath = path.join(PUBLIC_DIR, 'favicon.ico');
    assert.ok(fs.existsSync(icoPath), 'Missing public/favicon.ico');
    const buf = fs.readFileSync(icoPath);
    assert.ok(buf.length > 22, 'favicon.ico too small');
    assert.equal(buf.readUInt16LE(0), 0, 'ICO reserved header must be 0');
    assert.equal(buf.readUInt16LE(2), 1, 'ICO type header must be 1');
    const count = buf.readUInt16LE(4);
    assert.ok(count >= 2, `Expected multi-size ICO (>=2 images), got ${count}`);
  });
});
