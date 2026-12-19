import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { SITE_CONFIG } from '../src/site/config.ts';
import {
  ARSENAL_ITEMS,
  BOSS_PARTS,
  CONTROL_TABS,
  GALLERY_SHOTS,
  OPERATIVES,
  SECTORS,
} from '../src/site/data.ts';
import {
  detectInitialLocale,
  t,
  TRANSLATIONS,
  type TranslationKey,
} from '../src/site/i18n.ts';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
const STYLES_DIR = path.resolve(process.cwd(), 'src', 'site', 'styles');

function publicPath(relUrl: string): string {
  return path.join(PUBLIC_DIR, relUrl.replace(/^\.\//, ''));
}

test('ES and EN translation dictionaries have 100% key parity and non-empty values', () => {
  const esKeys = Object.keys(TRANSLATIONS.es).sort();
  const enKeys = Object.keys(TRANSLATIONS.en).sort();

  assert.deepEqual(esKeys, enKeys);
  assert.ok(esKeys.length > 80, 'Expected rich translation coverage');

  for (const key of esKeys as TranslationKey[]) {
    const esVal = t('es', key);
    const enVal = t('en', key);
    assert.ok(esVal.trim().length > 0, `Empty ES value for ${key}`);
    assert.ok(enVal.trim().length > 0, `Empty EN value for ${key}`);
  }
});

test('detectInitialLocale prefers stored choice, falls back cleanly', () => {
  assert.equal(detectInitialLocale('en', 'es-AR'), 'en');
  assert.equal(detectInitialLocale('es', 'en-US'), 'es');
  assert.equal(detectInitialLocale(null, 'en-GB'), 'en');
  assert.equal(detectInitialLocale(null, 'es-AR'), 'es');
  assert.equal(detectInitialLocale('fr', null), 'es');
  assert.equal(detectInitialLocale(null, null), 'es');
});

test('all referenced native game assets exist in public/assets', () => {
  const assetRefs = new Set<string>([
    SITE_CONFIG.heroVideo.fallbackBg,
    './assets/ui/app_emblem.png',
  ]);

  for (const sector of SECTORS) {
    assetRefs.add(sector.fallbackBg);
    assetRefs.add(sector.bossSprite.src);
  }

  for (const op of OPERATIVES) {
    if (op.portraitSrc) assetRefs.add(op.portraitSrc);
    if (op.weaponSheets) {
      Object.values(op.weaponSheets).forEach((src) => assetRefs.add(src));
    }
  }

  for (const item of ARSENAL_ITEMS) {
    assetRefs.add(item.iconSrc);
  }

  for (const shot of GALLERY_SHOTS) {
    assetRefs.add(shot.fallbackSrc);
  }

  for (const ref of assetRefs) {
    const fullPath = publicPath(ref);
    assert.ok(
      fs.existsSync(fullPath),
      `Missing native game asset referenced by website: ${ref} (${fullPath})`
    );
  }
});

test('site data matches exact Codex media contract and validates generated media when present', () => {
  assert.equal(SECTORS.length, 4);
  assert.equal(GALLERY_SHOTS.length, 8);
  assert.equal(CONTROL_TABS.length, 3);

  const expectedVideos = [
    SITE_CONFIG.heroVideo.mp4,
    SITE_CONFIG.heroVideo.webm,
    SITE_CONFIG.heroVideo.poster,
    ...SECTORS.flatMap((s) => [s.videoMp4, s.videoWebm, s.poster]),
  ];

  assert.equal(SITE_CONFIG.heroVideo.mp4, './site/video/hero-reel.mp4');
  assert.equal(SITE_CONFIG.heroVideo.webm, './site/video/hero-reel.webm');
  assert.equal(SITE_CONFIG.heroVideo.poster, './site/video/hero-poster.webp');

  const expectedShots = GALLERY_SHOTS.map((s) => s.src);
  assert.deepEqual(expectedShots, [
    './site/shots/01-title.png',
    './site/shots/02-select.png',
    './site/shots/03-mine-action.png',
    './site/shots/04-mine-boss.png',
    './site/shots/05-foundry-boss.png',
    './site/shots/06-convoy-action.png',
    './site/shots/07-abyss-action.png',
    './site/shots/08-abyss-boss.png',
  ]);

  // Once Codex's feat/site-routing-and-media branch is merged, enforce that every generated file exists and is non-empty
  const siteMediaDir = path.join(PUBLIC_DIR, 'site');
  if (fs.existsSync(siteMediaDir)) {
    for (const rel of [...expectedVideos, ...expectedShots]) {
      const fullPath = publicPath(rel);
      assert.ok(fs.existsSync(fullPath), `Missing generated site media: ${rel}`);
      assert.ok(
        fs.statSync(fullPath).size > 0,
        `Empty generated site media file: ${rel}`
      );
    }
  }
});

test('Leviathan boss sprite metadata protects against 16-frame strip distortion', () => {
  const abyss = SECTORS.find((s) => s.id === 'abyss');
  assert.ok(abyss, 'Abyss sector must exist');
  assert.equal(abyss.bossSprite.frames, 16);
  assert.equal(abyss.bossSprite.width, 192);
  assert.equal(abyss.bossSprite.height, 152);
});

test('boss previews use complete native sprite grids, including turret and claw layers', () => {
  const hulls = SECTORS.map(sector => sector.bossSprite);
  for (const hull of hulls) assert.ok(hull.frames >= 4, hull.src);
  for (const sheet of [...hulls, ...Object.values(BOSS_PARTS)]) {
    const png = fs.readFileSync(publicPath(sheet.src));
    const columns = png.readUInt32BE(16) / sheet.width;
    const rows = png.readUInt32BE(20) / sheet.height;
    assert.ok(Number.isInteger(columns) && Number.isInteger(rows), sheet.src);
    assert.equal(columns * rows, sheet.frames, sheet.src);
  }
});

test('site CSS enforces anti-AI-slop visual invariants (no gradient text, no thick side-stripe borders)', () => {
  const cssFiles = fs
    .readdirSync(STYLES_DIR)
    .filter((f) => f.endsWith('.css'));
  assert.ok(cssFiles.length >= 3);

  for (const file of cssFiles) {
    const content = fs.readFileSync(path.join(STYLES_DIR, file), 'utf8');
    assert.doesNotMatch(
      content,
      /background-clip\s*:\s*text/i,
      `Gradient text is banned in ${file}`
    );
    assert.doesNotMatch(
      content,
      /border-(left|right)\s*:\s*([2-9]|[1-9]\d+)px/i,
      `Side-stripe borders > 1px are banned in ${file}`
    );
  }
});

test('multi-page routing, Vercel rewrites, and Electron entry stay aligned with /play', () => {
  const root = process.cwd();
  assert.ok(fs.existsSync(path.join(root, 'play.html')), 'play.html must exist');

  const vercel = JSON.parse(
    fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')
  ) as { rewrites?: Array<{ source: string; destination: string }> };
  assert.ok(
    vercel.rewrites?.some(
      (r) => r.source === '/play' && r.destination === '/play.html'
    ),
    'vercel.json must rewrite /play -> /play.html'
  );

  const electronMain = fs.readFileSync(
    path.join(root, 'electron', 'main.cjs'),
    'utf8'
  );
  assert.match(electronMain, /play\.html/);

  const electronBuilder = fs.readFileSync(
    path.join(root, 'electron-builder.yml'),
    'utf8'
  );
  assert.match(electronBuilder, /!dist\/site\/\*\*/);
});
