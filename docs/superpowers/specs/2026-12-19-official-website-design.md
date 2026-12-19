# The Underground — Official Single-Game Website Design Spec

**Date:** 2026-12-19
**Status:** Draft for approval
**Scope:** Official promotional website at `/` sharing the same repo and Vercel deployment as the playable game at `/play`, including automated real-gameplay video & screenshot capture, bilingual ES/EN support, and full PWA/Electron compatibility.

---

## 1. Goals & Non-Goals

### Goals
- Ship a distinctive, high-craft single-game official website for **The Underground** at `https://the-underground.nachthelad.com.ar/`.
- Move the playable Phaser game cleanly to `/play` (`play.html` with `/play` rewrite) without breaking relative asset loading, PWA offline installability, or the Electron Windows desktop build.
- Showcase real, crisp gameplay via 5 short looping videos (~12–15 s each: 1 hero montage + 4 sector loops) and 8 pixel-perfect screenshots captured automatically from the live game.
- Present all key game information cleanly without walls of text: 4 stages & bosses, playable operatives (**Nacho Cheese**, **Ken Burgees**, plus the 2 classified slots), 4 weapons + grenades/sonar + melee, controls (keyboard/mouse, gamepad, 3 mobile touch schemes), gallery, play-online link, and Windows `.exe` installer link (GitHub Releases).
- Support **Spanish (default)** and **English** with an instant toggle persisted in `localStorage`.

### Non-Goals
- No CMS, blog, backend database, or user accounts on the landing page (the game's existing Supabase online ranking stays inside `/play`).
- No heavy frontend framework (React, Next.js, Astro, Tailwind) added to the repository.
- No marketing videos bundled into the offline PWA precache or the Electron Windows installer.

---

## 2. Visual Identity & Aesthetic Direction

*(Full design context is also persisted in `.impeccable.md`.)*

### Concept: *Viaje por Biomas + Dossier Arcade*
Inspired by 1990s Neo Geo arcade instruction strips, printed cartridge manuals, and bespoke single-game indie sites (*Cuphead*, *Huntdown*), the page descends vertically through the game's four subterranean sectors while alternating high-contrast dark steel/basalt gameplay showcases with a tactile warm manual-paper technical band.

### Typography
- **Display & Sector Stamps:** `Big Shoulders Display` (`700`, `800`, `900`, Google Fonts with `display=swap` and clean condensed fallback) — tall, industrial Neo Geo marquee lettering with full Spanish diacritics (`ÁÉÍÓÚÑ¡¿`). Fluid `clamp()` scale with ≥1.25× step contrast.
- **Body, Specs & Controls:** `Barlow` (`400`, `500`, `600`, `700`) — crisp industrial wayfinding sans-serif. Body text capped at `65ch`, line-height `1.6` on dark surfaces and `1.52` on light paper.
- **Pixel Art Rule:** Never use bitmap pixel fonts for body paragraphs. Preserve crisp `image-rendering: pixelated` strictly on native game sprites, portraits, bosses, emblems, and gameplay captures.

### Color System (OKLCH, 60-30-10 visual weight)
- **No pure `#000` or `#fff`**; every neutral is subtly tinted.
- **Dark base surfaces:** Deep charcoal-iron (`oklch(15% 0.014 245)`), elevated steel plates (`oklch(20% 0.016 245)`), crisp 1px structural rules (`oklch(32% 0.018 245)`), warm bone text (`oklch(93% 0.012 85)`), muted slate metadata (`oklch(72% 0.014 245)`).
- **Light field-manual contrast band (Arsenal & Controls):** Warm technical paper (`oklch(93% 0.016 82)`), subtle cream surface (`oklch(89% 0.018 80)`), dark iron ink (`oklch(18% 0.014 60)`), muted ink (`oklch(42% 0.016 60)`).
- **4 Biome Accents (used sparingly at ~10% visual weight):**
  - Sector 01 (Subterranean Sector / Mina): Hazard amber `oklch(76% 0.165 72)` on charcoal `oklch(16% 0.015 65)`.
  - Sector 02 (Molten Core / Fundición): Molten ember `oklch(62% 0.21 32)` on volcanic basalt `oklch(15% 0.022 35)`.
  - Sector 03 (El Convoy / Tren Blindado): Brass signal gold `oklch(79% 0.15 84)` on oil-steel `oklch(16% 0.012 240)`.
  - Sector 04 (Ciudad Sumergida / Abismo): Restrained bioluminescent teal `oklch(72% 0.12 195)` on abyssal slate `oklch(15% 0.032 232)`.
- **Strict visual bans:** Zero `background-clip: text` gradient text, zero `border-left`/`border-right` > `1px` accent stripes, zero purple/cyan neon AI-slop glow cards, zero identical icon+title+text card grids.

---

## 3. Page Architecture & Content Sections

1. **Sticky Top Navigation Bar**
   - Left: Game emblem (`./assets/ui/app_emblem.png` pixelated) + `THE UNDERGROUND`.
   - Center: 4 anchor links (`Misiones` / `Missions`, `Operativos` / `Operatives`, `Arsenal`, `Descargar` / `Download`).
   - Right: Instant `ES | EN` language switcher + primary compact CTA `Jugar` / `Play` (`/play`).
   - Mobile: clean horizontal collapse (brand + `ES/EN` + `Play` always visible, no hamburger bloat required for 4 short links, or compact drawer only if needed).

2. **Hero Section (Full-Viewport Kinetic Stage)**
   - Background: 15-second looping real gameplay montage (`hero-reel.mp4` / `.webm`) with dark directional scrim so foreground text maintains ≥7:1 contrast, plus a subtle corner play/pause toggle button (honoring accessibility & `prefers-reduced-motion`).
   - Asymmetric left-aligned composition:
     - Top spec stamp: `NEO GEO 16-BIT RUN & GUN · v0.1.0`
     - Monumental display title: `THE UNDERGROUND`
     - Single punchy hook line (1–2 short lines, no bloat).
     - Clear CTA hierarchy:
       - Primary button: **`Jugar online`** → `/play` (instant browser play, zero signup).
       - Secondary ghost/outlined button: **`Descargar para Windows`** → GitHub Releases (`latest`), displaying `.exe · Windows x64`.
     - Compact hardware spec bar at bottom: `480×270 NATIVO` · `4 SECTORES` · `WEB / PWA OFFLINE / WINDOWS` · `TECLADO · GAMEPAD · TÁCTIL`.

3. **The Descent — 4 Sectors (`#missions`)**
   - Vertical numbered editorial progression (`01` → `04`) with alternating media/copy columns on desktop and seamless biome background transitions:
     - **01 · Sector Subterráneo (La Mina)** — 15 s looping clip (`stage1`), 2-line tactical brief, 3 mechanic tags (`Válvulas de vapor`, `Grúas interactivas`, `5 alijos → 1UP`), and a compact boss dossier strip featuring **TERRA-DREADNOUGHT MK-IV** (`./assets/bosses/terra_dreadnought.png`).
     - **02 · Núcleo Fundido** — 15 s looping clip (`stage2`), 2-line brief, 3 tags (`Plataformas volcánicas`, `Crisoles y lava`, `Combate vertical`), boss strip **MAGMA-CRUSHER "VULCAN-02"** (`./assets/bosses/vulcan_02.png`).
     - **03 · El Convoy** — 15 s looping clip (`stage3`), 2-line brief, 3 tags (`Vagoneta a toda velocidad`, `Abordaje al tren`, `Tropa Jetpack`), boss strip **LOCOMOTORA BLINDADA** (`./assets/convoy/locomotive.png`).
     - **04 · Ciudad Sumergida** — 15 s looping clip (`stage4`), 2-line brief, 3 tags (`Mareas dinámicas`, `Pulso Sonar`, `4 dínamos → 1UP`), boss strip **LEVIATHAN** (`./assets/abyss/leviathan.png`).
   - Each video frame includes corner registration ticks, sector depth readout (`-120m`, `-480m`, `-640m`, `-1100m`), and a click-to-toggle play/pause overlay.

4. **Operative Roster — Interactive Dossier (`#operatives`)**
   - Tabbed/selectable dossier (not 4 identical cards) matching the actual `CHARACTERS` config:
     - **Nacho Cheese** (`HEAVY ASSAULT`, Firepower 4/5, Speed 4/5, Armor 3/5, portrait `./assets/ui/portrait_1p.png`, live sprite strip preview using `./assets/sprites/nacho_pistol.png` & weapon switcher preview).
     - **Ken Burgees** (`TECH SPECIALIST`, Firepower 4/5, Speed 5/5, Armor 2/5, portrait `./assets/ui/portrait_ken.png`, live sprite strip preview).
     - **Slot 03 & Slot 04** (`CLASSIFIED / PRÓXIMAMENTE` — disabled/redacted arcade tabs faithful to Character Select).
   - Interactive weapon pose preview: lets the visitor cycle Nacho/Ken holding Pistol, Shotgun, Rocket, or Laser using the actual native spritesheets (`CSS steps()` sprite animation at crisp `image-rendering: pixelated`!).

5. **Field Manual Band — Arsenal & Controls (`#arsenal`, Warm Paper Contrast Surface)**
   - **Arsenal Ledger:** Compact editorial rows (not generic cards) showing native weapon icons (`weapon_pistol.png`, `weapon_shotgun.png`, `weapon_rocket.png`, `weapon_laser.png`) + Grenades/Sonar + Melee, with crisp 1-line combat notes (`Dispersión de 5 perdigones`, `Cohetes con onda expansiva`, `Haz láser perforante`, etc.).
   - **Controls Switcher:** Clean 3-tab panel (avoiding visual clutter):
     - `Teclado y Mouse` (`WASD / Flechas`, `Espacio/K`, `J / Click`, `L` Granada/Sonar, `S+Espacio` bajar plataforma).
     - `Gamepad` (Plug & play, stick/D-pad, disparo, salto, granada, pausa).
     - `Móvil (PWA)` (Thumbstick flotante + 3 esquemas: `Botón + Toque`, `Gestos`, `Clásico` + Modo Práctica).

6. **Screenshot Gallery (`#gallery`)**
   - Asymmetric editorial grid (1 wide featured shot + 5–7 crisp supporting shots) showcasing actual in-game moments across all 4 stages, character select, and boss arenas.
   - Clicking any screenshot opens a lightweight, keyboard-accessible (`Esc`, `←`, `→`) pixel-perfect lightbox viewer with bilingual caption.

7. **Play & Download Hub (`#download`) + Footer**
   - 3 clear launch paths in a structured architectural strip:
     1. **Jugar en el navegador (`/play`)** — Instant launch, Supabase global ranking, local saves, zero install.
     2. **Instalador de Windows (`.exe`)** — Direct button to `https://github.com/nachthelad/the-underground/releases/latest` (configured centrally in `src/site/config.ts`), Electron desktop build with fullscreen (`F11`/`Alt+Enter`) & gamepad support.
     3. **Instalar en Móvil (PWA)** — Concise 1-line instructions for Android Chrome & iOS Safari + 100% offline play after first load.
   - Clean footer: GitHub repo link (`https://github.com/nachthelad/the-underground`), version `v0.1.0`, language switcher repeat, and compact credit line.

---

## 4. Technical Architecture & Compatibility

### Multi-Page Vite Setup (`vite.config.ts` & `vercel.json`)
- **Entry points:**
  - `index.html` → Official website (`<script type="module" src="/src/site/main.ts"></script>`).
  - `play.html` → Playable game (exact contents of the current `index.html`, loading `/src/main.ts`).
- **Vite build config:**
  - `build.rollupOptions.input = { main: resolve(__dirname, 'index.html'), play: resolve(__dirname, 'play.html') }`.
  - Keep `base: './'` so both root HTML files resolve `./assets/...` and `./icons/...` identically on Vercel and under Electron's `app://the-underground/` protocol.
  - Add a tiny Vite dev/preview middleware plugin rewriting `/play` and `/play/` to `/play.html` so local development and Playwright preview match production routing identically.
- **Vercel routing (`vercel.json`):**
  - Add clean rewrite `{ "source": "/play", "destination": "/play.html" }` and `{ "source": "/play/", "destination": "/play.html" }`.
  - Keep existing `/sw.js` and `/manifest.webmanifest` cache headers.

### PWA & Service Worker Isolation
- Update `VitePWA` manifest in `vite.config.ts`:
  - `start_url: './play.html'`, `id: './play.html'`, `scope: './'` — installed PWAs continue launching straight into the fullscreen game.
- Update `workbox` config:
  - `globIgnores: ['site/**', 'index.html']` — prevents heavy promotional `.mp4`/`.webm`/gallery files from bloating the offline game cache.
  - `navigateFallback: 'play.html'` with `navigateFallbackAllowlist: [/^\/play(\/.*|\.html)?$/]` — so navigating to `/` always hits the live landing page instead of being hijacked by the game SW fallback.
- Move the PWA install prompt capture script into `play.html` (only needed by the game) and omit `<link rel="manifest">` or keep it pointed cleanly via `vite-plugin-pwa` (note: `vite-plugin-pwa` injects the manifest link into all HTML entry points by default; since `start_url` is `./play.html`, installing from either `/` or `/play` cleanly installs the game PWA!).

### Electron Desktop Build Compatibility
- Update `electron/main.cjs`:
  - Production: load `${APP_ORIGIN}/play.html` instead of `${APP_ORIGIN}/index.html`.
  - Development (`VITE_DEV_SERVER_URL`): normalize and load `${devUrl.replace(/\/$/, '')}/play.html`.
- Update `electron-builder.yml`:
  - Exclude landing page assets from packaged `.exe`:
    ```yaml
    files:
      - dist/**/*
      - "!dist/site/**"
      - "!dist/index.html"
      - electron/**/*
      - build/icon.ico
      - package.json
    ```
  - This keeps the Windows installer lean and guarantees Electron opens straight into `BootScene` → `TitleScene`.

### Centralized Download & Release Configuration (`src/site/config.ts`)
- Single typed config module holding:
  - `PLAY_URL = './play'` (or `'./play.html'` fallback-safe — using `'/play'` on HTTP/HTTPS or `'./play.html'` when relative, specifically `'./play'` works cleanly with both Vercel rewrite and Vite middleware!).
  - `GITHUB_REPO_URL = 'https://github.com/nachthelad/the-underground'`
  - `WINDOWS_DOWNLOAD_URL = 'https://github.com/nachthelad/the-underground/releases/latest'`
  - `GAME_VERSION = '0.1.0'`
- Updating the release URL to a direct `.exe` asset link later requires changing one line in `src/site/config.ts`.

---

## 5. Automated Media Capture Pipeline (`scripts/capture_site_media.mjs`)

- **Tooling:** Node + Playwright (already in `devDependencies`) + Playwright's local bundled `ffmpeg` binary (auto-detected from `ms-playwright/ffmpeg-*`, with fallback to PATH `ffmpeg`).
- **Capture Strategy:**
  - Launches `npx vite --host 127.0.0.1 --port 5179 --strictPort` (dev mode so `/?stage=1..4` and `F3` boss warp are active).
  - Drives scripted real gameplay inputs in headless Chromium (`viewport: 960x540`, `deviceScaleFactor: 1`) across all 4 stages:
    - Stage 1 (Mine): running, jumping, shooting riflemen/valves/crates + boss encounter (`F3`).
    - Stage 2 (Molten Core): volcanic platforming, shooting thermal enemies + Vulcan-02 encounter (`F3`).
    - Stage 3 (El Convoy): riding the mine cart, firing at armored train wagons/jetpack troops + locomotive battle.
    - Stage 4 (Ciudad Sumergida): swimming with tide transitions, sonar/combat + Leviathan boss arena (`F3`).
  - Encodes via `ffmpeg` with `-sws_flags neighbor` (zero blur on pixel art) into:
    - `public/site/video/hero-reel.mp4` + `.webm` + `hero-poster.webp` (~14–16 s fast-cut montage across all 4 stages, target ≤ 2.2 MB).
    - `public/site/video/stage1.mp4` .. `stage4.mp4` + `.webm` + `stage1-poster.webp` .. `stage4-poster.webp` (~12–15 s each, target ≤ 1.8 MB per clip).
    - `public/site/shots/*.png`: 8 crisp `960×540` gameplay & menu screenshots (Title, Character Select, Stage 1 action, Stage 1 boss, Stage 2 action/boss, Stage 3 Convoy, Stage 4 Submerged City, Stage 4 Leviathan).
- **Playback Performance & Accessibility:**
  - `IntersectionObserver` plays videos only while ≥25% visible in viewport and pauses them offscreen.
  - Respects `window.matchMedia('(prefers-reduced-motion: reduce)')` — renders crisp static posters by default with explicit manual play button.
  - Hero video loads eagerly (`preload="auto"`), stage loops use `preload="metadata"` + `poster` so First Contentful Paint stays fast.

---

## 6. Code Organization (`src/site/`)

Small, single-purpose modules with clean boundaries:
- `src/site/config.ts` — URLs, version, release links.
- `src/site/i18n.ts` — Strongly typed `Locale` (`'es' | 'en'`), complete ES/EN dictionary, `t()` lookup, persistence in `localStorage` (`the_underground_site_lang`), and `document.documentElement.lang` syncing.
- `src/site/data.ts` — Pure structured definitions for sectors, bosses, operatives (aligned with `src/config/characters.ts` stats), weapons, controls tabs, and gallery screenshots.
- `src/site/videoController.ts` — `IntersectionObserver` auto-pause/play, reduced-motion handling, and individual play/pause toggle controls.
- `src/site/lightbox.ts` — Keyboard-accessible (`Esc`, `ArrowLeft`, `ArrowRight`), focus-managed screenshot viewer.
- `src/site/render.ts` — Clean DOM rendering/hydration for interactive operative dossier (with weapon sprite preview), controls tabs, and language updates.
- `src/site/main.ts` — Entrypoint wiring CSS, i18n, interactive modules, scroll reveal observer, and video controller.
- `src/site/styles/tokens.css` — OKLCH palette, biome custom properties, fluid type scale, 4pt spacing scale.
- `src/site/styles/base.css` — Reset, typography rules, accessible focus rings, button hierarchy, pixelated utility.
- `src/site/styles/sections.css` — Section layouts (nav, hero, biome descent, operative dossier, warm-paper manual, asymmetric gallery, download strip, footer, lightbox, `@container` + mobile responsiveness).

---

## 7. Verification & Testing Plan

1. **Unit Tests (`tests/site.test.ts`):**
   - Verify 100% key parity between Spanish (`es`) and English (`en`) translation dictionaries (no missing or empty strings).
   - Verify every asset referenced in `src/site/data.ts` (videos, posters, screenshots, sprites, portraits, bosses) exists on disk under `public/`.
   - Verify `electron/main.cjs` targets `play.html` and `vercel.json` rewrites `/play` → `/play.html`.
2. **Existing Tests Updated Cleanly:**
   - Update game E2E specs (`tests/e2e/smoke.spec.ts`, `pwa.spec.ts`, `gamepad.spec.ts`, `opening-shield.spec.ts`, `portrait-overlay.spec.ts`, `ranking.spec.ts`, `touch-gestures.spec.ts`, `touch-schemes.spec.ts`) to navigate to `/play` or `/play.html` where the game now lives, confirming zero regressions.
   - Run `npm test` and `npm run build` (`tsc --noEmit && vite build`) with zero errors.
3. **New Landing Page E2E Test (`tests/e2e/landing.spec.ts`):**
   - Loads `/` at desktop (`1280×800`) and mobile (`390×844`) viewports with zero console/page errors and zero horizontal overflow.
   - Verifies ES → EN language switch updates headings and persists on reload.
   - Verifies interactive operative switcher (Nacho ↔ Ken) and weapon pose preview.
   - Verifies controls tabs (`Keyboard`, `Gamepad`, `Mobile`), gallery lightbox open/close (`Esc`), `/play` link navigation launching the Phaser canvas, and Windows GitHub Releases link attributes.
4. **Live Visual Audit:**
   - Inspect the rendered site in a live browser (`npx vite --port 5173`) across desktop and mobile widths to verify contrast, typography rhythm, pixel crispness, video playback, and biome transitions.
