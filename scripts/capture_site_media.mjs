// npm run site:media — Playwright Chromium + its bundled FFmpeg (WebM).
// MP4 and WebP need a full FFmpeg with libx264/libwebp. Set FFMPEG_PATH,
// put ffmpeg on PATH, or place the executable in output/playwright/.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const size = { width: 960, height: 540 };
const fps = 24;
const takeSeconds = 6.5;
const shots = 'public/site/shots';
const video = 'public/site/video';

function playwrightFFmpeg() {
  const local = process.platform === 'win32'
    ? process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
    : process.platform === 'darwin' ? join(homedir(), 'Library', 'Caches')
    : process.env.XDG_CACHE_HOME || join(homedir(), '.cache');
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || join(local, 'ms-playwright');
  if (!existsSync(cache)) return;
  const dirs = readdirSync(cache).filter(name => /^ffmpeg-\d+$/.test(name));
  for (const dir of dirs.sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))) {
    const file = readdirSync(join(cache, dir)).find(name => /^ffmpeg(?:-win64)?(?:\.exe)?$/.test(name));
    if (file) return join(cache, dir, file);
  }
}

function encoders(bin) {
  return execFileSync(bin, ['-hide_banner', '-encoders'], { encoding: 'utf8', windowsHide: true });
}

const bundled = playwrightFFmpeg();
const bundledCodecs = bundled ? encoders(bundled) : '';
const localTool = join('output', 'playwright', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
const full = process.env.FFMPEG_PATH || (bundledCodecs.includes('libx264') && bundledCodecs.includes('libwebp')
  ? bundled : existsSync(localTool) ? localTool : 'ffmpeg');
const webm = bundled || full;
let vp9;
try {
  const codecs = encoders(full);
  vp9 = (bundledCodecs || codecs).includes('libvpx-vp9');
  if (!codecs.includes('libx264') || !codecs.includes('libwebp')) throw Error('Missing codecs');
} catch (error) {
  throw new Error('Set FFMPEG_PATH to FFmpeg with libx264 and libwebp for MP4 and WebP.', { cause: error });
}

// Start with J held, then briefly stop firing for unobscured boss portraits.
// Cues use milliseconds from the start of each take. + and - hold/release a
// key, and @ saves a lossless screenshot.
const stages = [
  {
    action: [[0, '+d'], [550, 'Space'], [1250, 'l'], [1750, 'Space'],
      [2860, 'l'], [3450, 'Space'], [3820, '@03-mine-action'], [5250, 'Space'], [5780, 'l']],
    boss: [[0, 'Space'], [740, 'l'], [1130, '-j'], [1550, 'Space'], [2160, '+j'], [2310, '@04-mine-boss'],
      [2790, '+d'], [3050, '-d'], [3100, 'Space'], [3740, 'l'], [4560, 'Space'], [5420, 'l']],
    poster: '04-mine-boss', heroStart: 0.5,
  },
  {
    action: [[0, '+d'], [280, 'Space'], [1240, 'Space'], [2150, 'Space'],
      [2760, 'l'], [3510, 'Space'], [3970, 'l'], [4450, 'Space'], [5480, 'Space'], [6010, 'l']],
    boss: [[100, 'Space'], [480, 'l'], [800, '-j'], [1060, 'Space'],
      [1450, '+j'], [1580, '@05-foundry-boss'], [2060, 'Space'], [3000, 'l'], [3660, 'Space'],
      [4100, 'l'], [4850, 'Space'], [5220, 'l'], [5960, 'Space']],
    poster: '05-foundry-boss', heroStart: 7.5,
  },
  {
    lead: 3500,
    action: [[0, '+a'], [220, '-a'], [570, 'Space'], [1320, '+d'], [1710, '-d'],
      [2060, 'l'], [2800, 'Space'], [3380, '@06-convoy-action'], [3600, '+w'],
      [4240, '-w'], [4580, 'Space'], [5290, 'l'], [5800, 'Space']],
    boss: [[0, '+d'], [320, '-d'], [460, 'Space'], [1040, 'l'], [1750, 'Space'],
      [2420, 'l'], [2920, 'Space'], [3560, 'l'], [4250, 'Space'], [4960, 'l'], [5510, 'Space']],
    poster: '06-convoy-action', heroStart: 2,
  },
  {
    action: [[0, '+d'], [580, 'Space'], [1210, 'l'], [1920, 'Space'], [3030, 'l'],
      [3750, 'Space'], [4620, 'l'], [5100, 'Space'], [5480, '@07-abyss-action'], [5920, 'l']],
    boss: [[120, 'Space'], [1240, 'l'], [1580, 'Space'], [2090, '-j'], [2540, 'Space'], [2900, '+j'],
      [3010, '@08-abyss-boss'], [3480, 'l'], [4080, 'Space'], [4910, 'l'], [5480, 'Space']],
    poster: '08-abyss-boss', heroStart: 8,
  },
];

async function runInputs(page, cues) {
  const start = performance.now();
  for (const [at, key] of cues) {
    await page.waitForTimeout(Math.max(0, at - (performance.now() - start)));
    if (key.startsWith('@')) await page.screenshot({ path: shots + '/' + key.slice(1) + '.png' });
    else if (key.startsWith('+')) await page.keyboard.down(key.slice(1));
    else if (key.startsWith('-')) await page.keyboard.up(key.slice(1));
    else await page.keyboard.press(key, { delay: key === 'Space' ? 350 : 65 });
  }
}

// Take frames directly from Chromium before compression to WebM, so MP4 and
// the montage never have to be transcoded from another lossy video.
async function recordTake(page, cues) {
  const frames = [];
  let first;
  await page.screencast.start({
    size, quality: 98,
    onFrame({ timestamp, data }) {
      first ??= timestamp;
      const index = Math.round((timestamp - first) * fps / 1000);
      while (frames.length <= index && frames.length < takeSeconds * fps) frames.push(data);
    },
  });
  try {
    const start = performance.now();
    await runInputs(page, cues);
    await page.waitForTimeout(Math.max(0, takeSeconds * 1000 + 200 - (performance.now() - start)));
  } finally {
    await page.screencast.stop();
    await page.keyboard.up('d');
    await page.keyboard.up('j');
  }
  if (frames.length !== takeSeconds * fps) throw Error('Incomplete gameplay recording');
  return frames;
}

async function capture(browser, origin, stage, cues) {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  try {
    await page.goto(origin + '/play?stage=' + stage);
    if (stage === 1) {
      await page.waitForSelector('html[data-scene="TitleScene"]');
      await runInputs(page, [[1000, '@01-title'], [1100, 'Enter']]);
      await page.waitForSelector('html[data-scene="CharacterSelectScene"]');
      await runInputs(page, [[800, '@02-select'], [950, 'Enter']]);
    }
    const ready = `html[data-stage="${stage}"][data-boss-arena="false"]`;
    await page.waitForSelector(ready);
    await page.keyboard.down('j');
    await page.waitForTimeout(cues.lead ?? 600);
    const action = await recordTake(page, cues.action);
    // Reset lives after lava and rail hazards to keep Continue prompts out of the take.
    if (stage === 2 || stage === 3) {
      await page.reload();
      await page.waitForSelector(ready);
    }
    await page.keyboard.press('F3');
    await page.waitForSelector('html[data-boss-arena="true"]');
    await page.waitForTimeout(stage === 3 ? 3000 : 2450);
    await page.keyboard.down('j');
    const boss = await recordTake(page, cues.boss);
    if (errors.length) throw Error(errors.join('\n'));
    return action.concat(boss);
  } finally {
    await page.close();
  }
}

function encode(name, frames, poster) {
  const input = Buffer.concat(frames);
  const common = ['-hide_banner', '-loglevel', 'error', '-y'];
  const source = [...common, '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg',
    '-i', 'pipe:0', '-sws_flags', 'neighbor', '-vf', 'scale=960:540:flags=neighbor',
    '-an', '-pix_fmt', 'yuv420p'];
  const path = video + '/' + name;
  const options = { input, windowsHide: true };
  execFileSync(webm, [...source, '-c:v', vp9 ? 'libvpx-vp9' : 'libvpx', '-b:v', name === 'stage3' ? '835k' : '920k',
    '-threads', '4', '-cpu-used', '4', ...(vp9 ? ['-row-mt', '1'] : []), path + '.webm'], options);
  execFileSync(full, [...source, '-c:v', 'libx264', '-preset', 'medium', '-b:v', '970k',
    '-movflags', '+faststart', path + '.mp4'], options);
  execFileSync(full, [...common, '-i', shots + '/' + poster + '.png', '-c:v', 'libwebp',
    '-lossless', '1', path.replace('hero-reel', 'hero') + '-poster.webp'], { windowsHide: true });
  console.log(name, frames.length / fps + 's', ...['.mp4', '.webm'].map(ext =>
    ext + ' ' + Math.round(statSync(path + ext).size / 1000) + ' KB'));
}

mkdirSync(shots, { recursive: true });
mkdirSync(video, { recursive: true });
console.log('WebM:', webm, 'MP4/WebP:', full);
const server = await createServer({ server: { host: '127.0.0.1', port: 5179, strictPort: false, hmr: false } });
const clips = [];
try {
  await server.listen();
  const browser = await chromium.launch();
  try {
    const origin = new URL(server.resolvedUrls.local[0]).origin;
    for (const [i, cues] of stages.entries()) {
      console.log('Recording stage', i + 1);
      clips.push(await capture(browser, origin, i + 1, cues));
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}

const hero = [];
for (const [i, frames] of clips.entries()) {
  const { heroStart, poster } = stages[i];
  hero.push(...frames.slice(heroStart * fps, (heroStart + 3.5) * fps));
  encode('stage' + (i + 1), frames, poster);
}
encode('hero-reel', hero, '03-mine-action');
