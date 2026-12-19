import { VULCAN_PORTS } from '../entities/vulcanPattern.ts';
import { terraMount } from '../systems/mineMath.ts';
import { BOSS_PARTS, type BossSpriteSpec, type SectorInfo } from './data.ts';

// Stay in the intact armor bank. Roll, slide the shutters apart, pulse, close.
const LOCOMOTIVE = [0, 1, 2, 3, 0, 1, 2, 3, 4, 5, 6, 7, 6, 7, 6, 7, 5, 4];
const CLAW_REACH = [18, 18, 19, 20, 21, 22, 24, 28, 36, 44, 44, 42, 36, 28, 23, 20];

async function loadSheet({ src, width, height }: BossSpriteSpec) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const columns = image.naturalWidth / width;
  return (ctx: CanvasRenderingContext2D, frame: number, x = 0, y = 0) => {
    const sx = (frame % columns) * width;
    const sy = Math.floor(frame / columns) * height;
    ctx.drawImage(image, sx, sy, width, height, x, y, width, height);
  };
}

async function preparePreview(ctx: CanvasRenderingContext2D, sector: SectorInfo) {
  const { bossSprite, id } = sector;
  const body = loadSheet(bossSprite);
  if (id === 'mine') {
    const [hull, turret] = await Promise.all([body, loadSheet(BOSS_PARTS.turret)]);
    return (tick: number) => {
      hull(ctx, tick % 4);
      const pitch = 0.34 * Math.sin(tick * Math.PI / 12);
      turret(ctx, terraMount(pitch, 0, Infinity, false).frame);
    };
  }
  if (id === 'foundry') {
    const [hull, arm, claw] = await Promise.all([
      body, loadSheet(BOSS_PARTS.arm), loadSheet(BOSS_PARTS.claw),
    ]);
    // Keep the shoulder fixed as the hydraulic arm extends into the left margin.
    const margin = ctx.canvas.width - bossSprite.width;
    const x = margin + bossSprite.width / 2 + VULCAN_PORTS.shoulder.x;
    const y = bossSprite.height + VULCAN_PORTS.shoulder.y;
    return (tick: number) => {
      const phase = tick % CLAW_REACH.length;
      const reach = CLAW_REACH[phase];
      const lift = Math.round(6 * Math.sin(phase * Math.PI / 8));
      const jaw = phase < 7 || phase > 12 ? tick % 2 : phase < 10 ? 2 : 3;
      const charging = phase === 8 || phase === 9;
      hull(ctx, charging ? 4 + (phase - 8) : tick % 4, margin);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(lift, -reach));
      ctx.scale(Math.hypot(reach, lift) / BOSS_PARTS.arm.width, 1);
      arm(ctx, 0, 0, -BOSS_PARTS.arm.height / 2);
      ctx.restore();
      // Same wrist pivot as VulcanBoss (0.78, 0.5).
      const wrist = Math.round(BOSS_PARTS.claw.width * 0.78);
      claw(ctx, jaw, x - reach - wrist, y + lift - BOSS_PARTS.claw.height / 2);
    };
  }
  const draw = await body;
  if (id === 'convoy') return (tick: number) => draw(ctx, LOCOMOTIVE[tick % LOCOMOTIVE.length]);
  return (tick: number) => draw(ctx, tick % 4);
}

export function createBossPreview(sector: SectorInfo): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.className = 'boss-preview pixelated';
  canvas.setAttribute('aria-hidden', 'true'); // The adjacent heading names the boss.
  canvas.width = sector.bossSprite.width + (sector.id === 'foundry' ? 60 : 0);
  canvas.height = sector.bossSprite.height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const interval = sector.id === 'abyss' ? 275 : 100;
  let timer: number | undefined;
  void preparePreview(ctx, sector).then(draw => {
    let visible = !('IntersectionObserver' in window);
    let tick = 0;

    function paint(): void {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      draw(tick++);
    }

    function sync(): void {
      window.clearInterval(timer);
      if (reduced.matches) {
        tick = 0;
        paint();
      } else if (visible && !document.hidden) {
        timer = window.setInterval(paint, interval);
      }
    }

    paint();
    reduced.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        sync();
      }).observe(canvas);
    } else {
      sync();
    }
  }).catch(() => canvas.closest('.boss-visual-box')?.remove());
  return canvas;
}
