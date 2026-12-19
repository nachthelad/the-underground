# The Underground — Official Single-Game Website Implementation Plan

> **For agentic workers:** Execute task-by-task following TDD and verifying every step. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and ship the official single-game website for **The Underground** at `/` while moving the playable Phaser game cleanly to `/play` (`play.html`), capturing 5 real looping gameplay clips (~12–15 s) and 8 crisp screenshots, and keeping PWA offline installability and Electron desktop packaging intact.

**Architecture:** Vite multi-page build (`index.html` = official website, `play.html` = playable game) with a dev/preview middleware and `vercel.json` rewrites mapping `/play` → `/play.html`. All landing page code lives in `src/site/` using pure TypeScript + layered modern CSS (`oklch`, fluid typography, `@container`, `IntersectionObserver`), with zero extra runtime frameworks. Recorded gameplay loops and screenshots live in `public/site/` and are excluded from both the Workbox offline precache and the Electron Windows installer.

**Tech Stack:** Vite 6 (MPA), TypeScript 5, modern CSS (`oklch`, `@container`, `steps()` sprite animations), Playwright + bundled `ffmpeg` for automated crisp pixel-art video/screenshot capture, Node `node:test` + Playwright E2E.

**Spec:** `docs/superpowers/specs/2026-12-19-official-website-design.md` (and `.impeccable.md`)

## Global Constraints
- Zero extra frontend frameworks (no React/Next/Astro/Tailwind); keep `package.json` runtime dependencies unchanged.
- Spanish (`es`) primary language with instant toggle to English (`en`), persisted in `localStorage` (`the_underground_site_lang`).
- Typography: `Big Shoulders Display` (display/stamps) + `Barlow` (body/UI/controls); never use unreadable pixel fonts for body paragraphs.
- Strict visual bans: zero `background-clip: text` gradient text, zero `border-left`/`border-right` > `1px` accent stripes, zero pure `#000`/`#fff`, zero blurry pixel art (`image-rendering: pixelated` on sprites/portraits/bosses/shots, `-sws_flags neighbor` in ffmpeg).
- PWA manifest launches directly into `./play.html`, excludes `site/**` from Workbox precache; Electron loads `play.html` and excludes `dist/site/**` and `dist/index.html` from the `.exe`.

## Review Focus
- **Leviathan spritesheet rendering:** `public/assets/abyss/leviathan.png` is `3072×152` (16 frames of `192×152`), NOT a single-frame image; rendering it via `<img>` would crush it horizontally — must use a fixed-aspect sprite viewport (`background-size: 1600% 100%`) animating idle frames cleanly.
- **PWA offline isolation:** Opening `/` then `/play` must not let the game's Service Worker hijack `/` with `play.html` via `navigateFallback`, nor precache `.mp4`/`.webm` landing videos.
- **`/play` clean URL with query parameters:** Visiting `/play?stage=2` or `/play?practice=1` must preserve query strings through Vite dev/preview rewrite middleware and `vercel.json` so E2E tests and dev shortcuts work identically.
- **`prefers-reduced-motion` and offscreen video pause:** Videos must pause offscreen via `IntersectionObserver`, and under reduced motion must display static posters without auto-playing until manually toggled.
- **Mobile overflow & touch ergonomics:** At `390×844` viewport, no horizontal scroll (`scrollWidth <= innerWidth`), language switcher and primary `Jugar` CTA stay reachable in the header, and lightbox supports keyboard `Esc`/`←`/`→` plus close button.

---

## File Structure

- **Create:**
  - `play.html` — Exact playable game entry (migrated from current `index.html`).
  - `scripts/capture_site_media.mjs` — Playwright + bundled `ffmpeg` automated capture script for 5 looping gameplay clips (MP4 + WebM + WebP poster) and 8 crisp PNG screenshots.
  - `public/site/video/{hero-reel,stage1,stage2,stage3,stage4}.{mp4,webm}` + `public/site/video/{hero-poster,stage1-poster,stage2-poster,stage3-poster,stage4-poster}.webp`
  - `public/site/shots/{01-title,02-select,03-mine-action,04-mine-boss,05-foundry-boss,06-convoy-action,07-abyss-action,08-abyss-boss}.png`
  - `src/site/config.ts` — Centralized URLs, game version, GitHub repo & Windows Releases link.
  - `src/site/i18n.ts` — Strongly typed bilingual (`es` / `en`) dictionary, persistence, DOM translation helper.
  - `src/site/data.ts` — Structured data for 4 sectors & bosses, operatives (matching `src/config/characters.ts`), weapons, controls tabs, and gallery screenshots.
  - `src/site/videoController.ts` — `IntersectionObserver` playback manager + reduced-motion guard + play/pause toggles.
  - `src/site/lightbox.ts` — Accessible screenshot lightbox (`Esc`, `←`, `→`, backdrop click).
  - `src/site/render.ts` — DOM builders & interactive state binders (language switcher, operative dossier + animated weapon sprite switcher, controls tabs, gallery).
  - `src/site/main.ts` — Site entrypoint.
  - `src/site/styles/tokens.css`, `src/site/styles/base.css`, `src/site/styles/sections.css`
  - `tests/site.test.ts` — Deterministic unit tests (i18n parity, asset existence, Electron/Vercel routing checks).
  - `tests/e2e/landing.spec.ts` — Playwright E2E suite for `/` (desktop + mobile, ES/EN toggle, interactive dossier, tabs, lightbox, `/play` navigation, zero errors/overflow).
- **Modify:**
  - `index.html` — Replace with semantic official website shell loading Google Fonts (`Big Shoulders Display` + `Barlow`) and `/src/site/main.ts`.
  - `vite.config.ts` — Multi-page `rollupOptions.input`, `/play` dev/preview rewrite middleware, PWA `start_url: './play.html'`, `globIgnores: ['site/**', 'index.html']`, `navigateFallbackAllowlist`.
  - `vercel.json` — Add `/play` and `/play/` rewrites to `/play.html`.
  - `electron/main.cjs` — Load `play.html` instead of `index.html`.
  - `electron-builder.yml` — Exclude `!dist/site/**` and `!dist/index.html`.
  - `package.json` — Add `"site:media": "node scripts/capture_site_media.mjs"` script.
  - `tests/e2e/{gamepad,opening-shield,portrait-overlay,pwa,ranking,smoke,touch-gestures,touch-schemes}.spec.ts` — Update game entry URLs from `/` to `/play` (and PWA manifest expectations for `./play.html`).

---

### Task 1: Multi-Page Routing, PWA Isolation & Electron Entry Migration

**Files:**
- Create: `play.html`
- Modify: `vite.config.ts`, `vercel.json`, `electron/main.cjs`, `electron-builder.yml`
- Test: `tests/site.test.ts` (routing/config assertions), existing `tests/desktop-bridge.test.ts`

- [ ] **Step 1:** Copy current `index.html` verbatim to `play.html` so the game entry is preserved with zero regressions.
- [ ] **Step 2:** Update `vite.config.ts` to add:
  - A small Vite plugin `playRouteRewritePlugin()` that rewrites `/play` and `/play/` (preserving `?query`) to `/play.html` in both `configureServer` and `configurePreviewServer`.
  - `build.rollupOptions.input = { main: resolve(__dirname, 'index.html'), play: resolve(__dirname, 'play.html') }`.
  - `VitePWA` manifest: `id: './play.html'`, `start_url: './play.html'`, `scope: './'`.
  - `workbox`: `globIgnores: ['site/**', 'index.html']`, `navigateFallback: 'play.html'`, `navigateFallbackAllowlist: [/^\/play(\/.*|\.html)?$/]`.
- [ ] **Step 3:** Update `vercel.json` to add `"rewrites": [{ "source": "/play", "destination": "/play.html" }, { "source": "/play/", "destination": "/play.html" }]`.
- [ ] **Step 4:** Update `electron/main.cjs` to load `${APP_ORIGIN}/play.html` (and `${devUrl.replace(/\/$/, '')}/play.html` in dev), and update `electron-builder.yml` to exclude `!dist/site/**` and `!dist/index.html`.
- [ ] **Step 5:** Update all existing game E2E specs (`tests/e2e/*.spec.ts`) to navigate to `/play` (and update `pwa.spec.ts` assertions for `manifest.id === './play.html'` and `manifest.start_url === './play.html'`).

### Task 2: Automated Real Gameplay Video & Screenshot Capture Pipeline

**Files:**
- Create: `scripts/capture_site_media.mjs`
- Modify: `package.json` (add `"site:media"`)
- Output: `public/site/video/*.{mp4,webm}`, `public/site/video/*-poster.webp`, `public/site/shots/*.png`

- [ ] **Step 1:** Write `scripts/capture_site_media.mjs` that:
  - Auto-locates Playwright's bundled `ffmpeg` (`%LOCALAPPDATA%/ms-playwright/ffmpeg-*/ffmpeg.exe` on Windows or PATH `ffmpeg`).
  - Starts a local Vite dev server on an ephemeral/free port (`5179`) so `/play?stage=1..4` and `F3` boss warp work.
  - Uses Playwright Chromium (`viewport: 960x540`, `recordVideo: { size: { width: 960, height: 540 } }`) to capture:
    - Stage 1 (Mine): running, shooting, jumping, valves/enemies + `F3` Terra-Dreadnought action.
    - Stage 2 (Molten Core): platforming/combat + `F3` Vulcan-02 boss battle.
    - Stage 3 (El Convoy): mine cart chase, firing at train & jetpack troops.
    - Stage 4 (Ciudad Sumergida): swimming/tides/sonar + `F3` Leviathan boss encounter.
  - Captures 8 crisp `960×540` PNG screenshots (`01-title`, `02-select`, `03-mine-action`, `04-mine-boss`, `05-foundry-boss`, `06-convoy-action`, `07-abyss-action`, `08-abyss-boss`).
  - Trims leading boot black frames and encodes each stage loop (12–15 s) into MP4 (`libx264`, `yuv420p`, `+faststart`, `-sws_flags neighbor`) + WebM (`libvpx-vp9` or `libvpx`) + WebP poster, and concatenates 4 fast 3.5-second action cuts into `hero-reel.mp4` + `hero-reel.webm` + `hero-poster.webp`.
  - Cleanly shuts down the temporary Vite dev server in `finally`.
- [ ] **Step 2:** Run `npm run site:media`, verify all 5 videos (MP4 + WebM + WebP poster) and 8 screenshots exist, have sane file sizes, and visually inspect sample screenshots via `read_file`.

### Task 3: Site Configuration, Bilingual Dictionary (`ES` / `EN`) & Game Data Module

**Files:**
- Create: `src/site/config.ts`, `src/site/i18n.ts`, `src/site/data.ts`
- Test: `tests/site.test.ts`

- [ ] **Step 1:** Write `src/site/config.ts` exporting `SITE_CONFIG` (`playUrl`, `githubRepoUrl`, `windowsDownloadUrl`, `version`, `storageLangKey`).
- [ ] **Step 2:** Write `src/site/i18n.ts` exporting `Locale`, `TranslationKey`, `TRANSLATIONS`, `detectInitialLocale`, `persistLocale`, and `t(locale, key)`.
- [ ] **Step 3:** Write `src/site/data.ts` exporting typed `SECTORS` (including exact boss frame metadata so Leviathan's 16-frame sheet renders cleanly), `OPERATIVES` (aligned with `src/config/characters.ts`), `ARSENAL_ITEMS`, `CONTROL_TABS`, and `GALLERY_SHOTS`.
- [ ] **Step 4:** Create `tests/site.test.ts` covering i18n ES/EN key parity, non-empty strings, asset file existence on disk under `public/`, and Electron/Vercel routing invariants. Run `npm test` to confirm pass.

### Task 4: Design System CSS (`tokens.css`, `base.css`, `sections.css`) & Semantic `index.html`

**Files:**
- Create: `src/site/styles/tokens.css`, `src/site/styles/base.css`, `src/site/styles/sections.css`
- Modify: `index.html`

- [ ] **Step 1:** Author `tokens.css` with OKLCH dark iron surfaces, warm technical paper contrast surface, 4 biome tint palettes, fluid typography tokens (`Big Shoulders Display` + `Barlow`), 4pt semantic spacing tokens, and easing tokens.
- [ ] **Step 2:** Author `base.css` with clean reset, pixel-art helper (`.pixelated`), accessible focus rings, button hierarchy (primary solid hazard amber, secondary crisp iron outline, ghost), and `prefers-reduced-motion` rules.
- [ ] **Step 3:** Author `sections.css` covering:
  - Sticky compact header + `ES/EN` segmented switch.
  - Asymmetric full-viewport hero with looping video reel, scrim, pause toggle, and hardware spec strip.
  - Biome descent sections (`01`..`04`) with alternating media/copy columns, corner registration ticks, depth readouts, and compact boss dossier strips (with animated frame viewport for multi-frame bosses like Leviathan).
  - Interactive operative dossier with pixel-perfect portrait, real stat bars, and live CSS `steps()` sprite pose preview across weapons.
  - Warm-paper Field Manual band for Arsenal ledger + 3-tab Controls panel.
  - Asymmetric editorial Screenshot Gallery + keyboard-accessible Lightbox.
  - 3-column Play & Download Hub + crisp footer.
  - Zero banned patterns (no `background-clip: text`, no thick `border-left` stripes, no uniform generic card grids).
- [ ] **Step 4:** Author `index.html` with Open Graph / Twitter metadata, Google Fonts preload (`Big Shoulders Display` & `Barlow`), semantic landmarks, and `/src/site/main.ts` module script.

### Task 5: Interactive Site Modules (`videoController.ts`, `lightbox.ts`, `render.ts`, `main.ts`)

**Files:**
- Create: `src/site/videoController.ts`, `src/site/lightbox.ts`, `src/site/render.ts`, `src/site/main.ts`

- [ ] **Step 1:** Implement `src/site/videoController.ts`: `IntersectionObserver` pausing offscreen videos, `prefers-reduced-motion` check, and accessible per-video play/pause toggle buttons.
- [ ] **Step 2:** Implement `src/site/lightbox.ts`: click-to-open screenshot modal with prev/next arrows, keyboard (`Escape`, `ArrowLeft`, `ArrowRight`), focus return, and bilingual caption updates.
- [ ] **Step 3:** Implement `src/site/render.ts` & `src/site/main.ts`: renders the full page from `data.ts` + `i18n.ts`, binds ES/EN toggle, operative selector (Nacho ↔ Ken + weapon pose switcher), controls tabs, scroll reveal observer, video controller, and lightbox.
- [ ] **Step 4:** Run `npm run typecheck && npm run build` to verify clean TypeScript compilation and multi-page bundle output (`dist/index.html` + `dist/play.html`).

### Task 6: E2E Tests, Live Visual Audit & Final Verification

**Files:**
- Create: `tests/e2e/landing.spec.ts`

- [ ] **Step 1:** Write `tests/e2e/landing.spec.ts` verifying desktop (`1280×800`) and mobile (`390×844`) zero errors/404s/overflow, ES ↔ EN switch + reload persistence, operative + weapon preview switching, controls tabs, lightbox keyboard nav, `/play` navigation launching Phaser `TitleScene`, and GitHub Releases download link.
- [ ] **Step 2:** Run `npm test`, `npm run build`, and `npm run test:e2e` (all existing game E2E tests + new landing E2E tests) and fix any failures.
- [ ] **Step 3:** Start local preview/dev server and perform a live visual inspection across desktop & mobile screenshots (verifying typography, contrast, biome shifts, video posters/frames, pixel crispness, and no layout defects), then stop the server cleanly.
