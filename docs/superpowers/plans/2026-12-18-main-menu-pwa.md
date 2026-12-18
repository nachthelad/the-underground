# Main Menu, Settings & 100% PWA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Neo Geo–style 4-item main menu (`NEW GAME`, `CONFIGURACION`, `RANKING [PROXIMAMENTE]`, `DESCARGAR AL CEL`), persistent Music/SFX volume settings with adaptive mobile/desktop Controls + Practice, a dedicated 16-bit pixel-art PWA emblem across all icon/favicon sizes, and a complete installable offline-first PWA flow.

**Architecture:** Pure Phaser-free modules (`AudioSettings`, `installState`) encapsulate persistence and platform/install detection for deterministic `node:test` coverage. `SoundManager` adds an `sfxGain` node alongside `musicGain`, `pwaInstallManager` initializes before Phaser in `main.ts` to capture `beforeinstallprompt`, and Phaser scenes cleanly split responsibilities (`TitleScene` → `SettingsScene` → `ControlsScene`).

**Tech Stack:** TypeScript 5.7, Phaser 3.88, Vite 6 + `vite-plugin-pwa` 2.0, Python 3 + Pillow (`Image.Resampling.NEAREST`), Node test runner (`node --experimental-strip-types --test`), Playwright E2E.

**Spec:** `docs/superpowers/specs/2026-12-18-main-menu-pwa-design.md`

## Global Constraints
- Pixel art scaling MUST use `Image.Resampling.NEAREST` (never bilinear/bicubic).
- `public/icons/apple-touch-icon.png` (`180x180`) and `maskable` icons (`192x192`, `512x512`) MUST be 100% opaque (no transparent pixels), with `maskable` artwork confined within the inner 80% safe zone.
- `public/assets/ui/app_emblem.png` (`48x48`) MUST be registered in `src/config/assets.ts` with a procedural fallback in `src/scenes/BootScene.ts`.
- Pure modules imported by `tests/*.test.ts` MUST use explicit `.ts` extensions on relative imports (for Node `--experimental-strip-types`).
- `NEW GAME` is focused by default in `TitleScene` so pressing `Enter` immediately advances to `CharacterSelectScene`.
- Practice mode remains accessible only via `ControlsScene` (`{ practice: true }`) and never mutates high scores.

## Review Focus
1. **Unmuting from 0% volume**: If a user drags `MUSICA` or `EFECTOS` down to `0%` and later presses `[M]` or toggles `SONIDO GENERAL` back ON, the channel must recover to `50%` (`0.5`) instead of remaining silently stuck at `0%`.
2. **Corrupt or restricted `localStorage`**: Private browsing or invalid JSON under `the_underground_audio_settings` must fall back cleanly to defaults without throwing.
3. **One-shot `beforeinstallprompt` consumption**: Calling `promptInstall()` clears the consumed deferred prompt; if the user cancels, subsequent clicks must gracefully fall back to the manual install guide modal rather than failing or doing nothing.
4. **Practice mode return path**: Entering `PROBAR` from `ControlsScene` (both touch and desktop) and choosing `SALIR` in pause must return to `ControlsScene`, and `VOLVER` from `ControlsScene` must return to `SettingsScene` (and then `TitleScene`).
5. **Offline precache completeness**: Every newly generated icon and `assets/ui/app_emblem.png` must be included in the built Workbox precache manifest in `dist/sw.js` with zero 404s.

---

### Task 1: 16-Bit PWA Emblem & Icons Pipeline

**Files:**
- Create: `scripts/generate_pwa_icons.py`
- Create: `tests/pwa-assets.test.ts`
- Modify: `package.json`
- Modify: `src/config/assets.ts`
- Modify: `src/scenes/BootScene.ts`

**Interfaces:**
- Produces:
  - `public/icons/icon-192.png` (`192x192`, opaque)
  - `public/icons/icon-512.png` (`512x512`, opaque)
  - `public/icons/icon-192-maskable.png` (`192x192`, opaque, 80% safe-zone)
  - `public/icons/icon-512-maskable.png` (`512x512`, opaque, 80% safe-zone)
  - `public/icons/apple-touch-icon.png` (`180x180`, opaque)
  - `public/icons/favicon-32.png` (`32x32`), `public/icons/favicon-48.png` (`48x48`), `public/favicon.ico` (`16/32/48`)
  - `public/assets/ui/app_emblem.png` (`48x48`, RGBA transparent exterior)
  - `ASSET_KEYS.UI_APP_EMBLEM = 'ui_app_emblem'`

- [ ] **Step 1: Write failing asset integrity test (`tests/pwa-assets.test.ts`)**
  Verify all 8 icon/favicon files + `public/assets/ui/app_emblem.png` exist, match exact PNG dimensions (and ICO header for `favicon.ico`), and assert `apple-touch-icon.png` and both `*-maskable.png` files contain zero transparent pixels.
- [ ] **Step 2: Run `node --experimental-strip-types --test tests/pwa-assets.test.ts`**
  Expected: FAIL (missing `icon-192-maskable.png`, `favicon-32.png`, `favicon-48.png`, `app_emblem.png`).
- [ ] **Step 3: Implement `scripts/generate_pwa_icons.py` and add `"assets:pwa"` script to `package.json`**
  Build the crisp 16-bit Neo Geo octagonal steel crest with diagonal yellow-orange hazard stripes, industrial subterranean drill head, bold beveled gold `"U"` monogram, rivets, dark-ink `#08121f` outlines, and embers. Resize strictly with `Image.Resampling.NEAREST`.
- [ ] **Step 4: Register `ASSET_KEYS.UI_APP_EMBLEM` in `src/config/assets.ts` and add procedural fallback in `src/scenes/BootScene.ts`**
- [ ] **Step 5: Run `npm run assets:pwa` and `node --experimental-strip-types --test tests/pwa-assets.test.ts`**
  Expected: PASS; visually inspect `public/icons/icon-512.png`, `public/icons/icon-512-maskable.png`, and `public/assets/ui/app_emblem.png` via `read_file`.
- [ ] **Step 6: Commit Task 1**

---

### Task 2: Audio Settings Persistence & SoundManager Gain Graph

**Files:**
- Create: `src/systems/AudioSettings.ts`
- Create: `tests/audio-settings.test.ts`
- Modify: `src/systems/SoundManager.ts`

**Interfaces:**
- Produces in `src/systems/AudioSettings.ts`:
  - `AUDIO_SETTINGS_STORAGE_KEY = 'the_underground_audio_settings'`
  - `AudioSettingsState { musicVolume: number; sfxVolume: number; musicMuted: boolean; sfxMuted: boolean }`
  - `class AudioSettingsManager` + singleton `audioSettings` (`get()`, `setMusicVolume(v)`, `setSfxVolume(v)`, `stepMusicVolume(delta)`, `stepSfxVolume(delta)`, `setMusicMuted(flag)`, `setSfxMuted(flag)`, `setMuted(flag)`, `toggleMute()`, `isMuted()`, `subscribe(fn)`)
- Produces in `src/systems/SoundManager.ts`:
  - `getMusicVolume()`, `setMusicVolume(v)`, `stepMusicVolume(delta)`
  - `getSfxVolume()`, `setSfxVolume(v)`, `stepSfxVolume(delta)`
  - `playMenuBlocked()`
  - Dedicated `sfxGain: GainNode` connected to `masterOut`

- [ ] **Step 1: Write failing unit tests (`tests/audio-settings.test.ts`)**
  Cover defaults (`1.0`/`1.0`, unmuted), step clamping (`0..1` in `0.1` increments), volume `0` auto-muting and `>0` auto-unmuting, global unmute restoring `0.5` when channel volume was `0`, persistence to storage, and resilience to malformed JSON / throwing storage.
- [ ] **Step 2: Run `node --experimental-strip-types --test tests/audio-settings.test.ts`**
  Expected: FAIL (`AudioSettings.ts` not found).
- [ ] **Step 3: Implement `src/systems/AudioSettings.ts` and wire into `src/systems/SoundManager.ts`**
- [ ] **Step 4: Run `node --experimental-strip-types --test tests/audio-settings.test.ts` and `npm run typecheck`**
  Expected: PASS.
- [ ] **Step 5: Commit Task 2**

---

### Task 3: PWA Install State Machine, Browser Manager, Manifest & Deploy Headers

**Files:**
- Create: `src/pwa/installState.ts`
- Create: `src/pwa/installManager.ts`
- Create: `tests/pwa-install.test.ts`
- Modify: `src/pwa/registerSw.ts`
- Modify: `vite.config.ts`
- Modify: `index.html`
- Modify: `vercel.json`
- Modify: `src/main.ts`

**Interfaces:**
- Produces in `src/pwa/installState.ts`:
  - `type PwaInstallStatus = 'installed' | 'prompt-ready' | 'ios-safari' | 'ios-other' | 'android-manual' | 'desktop-manual'`
  - `detectInstallPlatform(env): Exclude<PwaInstallStatus, 'installed' | 'prompt-ready'>`
  - `computeInstallStatus(input): PwaInstallStatus`
  - `getInstallGuide(status): { title: string; steps: readonly [string, string, string] }`
- Produces in `src/pwa/installManager.ts`:
  - `pwaInstallManager` (`init()`, `getStatus()`, `promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'>`, `subscribe(fn)`)

- [ ] **Step 1: Write failing unit tests (`tests/pwa-install.test.ts`)**
  Test iOS Safari (iPhone + iPadOS desktop-UA with touch), iOS Chrome/Firefox, Android Chrome without prompt, Desktop browser without prompt, `beforeinstallprompt` → `prompt-ready`, `standalone`/`fullscreen`/`navigator.standalone` → `installed`, and one-shot prompt consumption fallback.
- [ ] **Step 2: Run `node --experimental-strip-types --test tests/pwa-install.test.ts`**
  Expected: FAIL (`installState.ts` not found).
- [ ] **Step 3: Implement `src/pwa/installState.ts`, `src/pwa/installManager.ts`, and update `src/pwa/registerSw.ts`, `vite.config.ts`, `index.html`, `vercel.json`, `src/main.ts`**
- [ ] **Step 4: Run `node --experimental-strip-types --test tests/pwa-install.test.ts` and `npm run typecheck`**
  Expected: PASS.
- [ ] **Step 5: Commit Task 3**

---

### Task 4: `SettingsScene` & Adaptive `ControlsScene`

**Files:**
- Modify: `src/config/constants.ts`
- Create: `src/scenes/SettingsScene.ts`
- Modify: `src/scenes/ControlsScene.ts`
- Modify: `src/scenes/GameScene.ts`
- Modify: `src/scenes/ConvoyScene.ts`
- Modify: `src/main.ts`

**Interfaces:**
- `SCENE_KEYS.SETTINGS = 'SettingsScene'`
- `ControlsScene.init(data?: { returnTo?: string })` (defaults to `SCENE_KEYS.SETTINGS`)
- `SettingsScene` sets `data-scene="SettingsScene"`, `data-music-volume`, `data-sfx-volume`, `data-muted`

- [ ] **Step 1: Add `SCENE_KEYS.SETTINGS` in `src/config/constants.ts` and register `SettingsScene` in `src/main.ts`**
- [ ] **Step 2: Implement `src/scenes/SettingsScene.ts`**
  Neo Geo arcade settings panel with 10-segment clickable/keyboard-controlled `MUSICA` and `EFECTOS` bars, `SONIDO GENERAL` toggle synced with `HUD_EVENTS.MUTE_CHANGED` & `touchControls`, `CONTROLES` card showing current mode, and `VOLVER` button (`ESC` returns to `TitleScene`).
- [ ] **Step 3: Adapt `src/scenes/ControlsScene.ts` for touch + desktop and update `GameScene.ts` / `ConvoyScene.ts` practice exits**
  Touch shows 3 scheme cards + `VOLVER`/`PROBAR`; desktop shows clean 2-column keyboard reference plate + `VOLVER`/`PROBAR`; `VOLVER` returns to `returnTo` (`SettingsScene` by default).
- [ ] **Step 4: Run `npm run typecheck` and `npm test`**
  Expected: PASS.
- [ ] **Step 5: Commit Task 4**

---

### Task 5: `TitleScene` Arcade Main Menu & Install Guide Modal

**Files:**
- Modify: `src/scenes/TitleScene.ts`

**Interfaces:**
- 4 interactive menu items (`NEW GAME`, `CONFIGURACION`, `RANKING [PROX.]`, `DESCARGAR AL CEL` / `APP INSTALADA`) with keyboard (`ArrowUp/Down/W/S`, `Enter/Space`, `M`, `Esc`) and pointer/touch support.
- Inline transient status toast for `RANKING` (`RANKING GLOBAL — PROXIMAMENTE`) and installed notice.
- In-canvas Install Guide Modal with `ASSET_KEYS.UI_APP_EMBLEM` (`48x48`), platform steps from `getInstallGuide()`, and `ENTENDIDO` dismiss button (`data-install-modal="open"` while shown).

- [ ] **Step 1: Refactor `src/scenes/TitleScene.ts` to implement the 4-item menu, status toast, and install modal**
  Keep `NEW GAME` focused initially (`focusIndex = 0`), preserve top status bar + `[M]` mute sync + rising embers + real/parallax backdrop + strict `SHUTDOWN` cleanup (including unsubscribing from `pwaInstallManager`).
- [ ] **Step 2: Run `npm run typecheck` and `npm test`**
  Expected: PASS.
- [ ] **Step 3: Commit Task 5**

---

### Task 6: E2E Tests, Full Build & Live Visual Verification

**Files:**
- Modify: `tests/e2e/touch-schemes.spec.ts`
- Modify: `tests/e2e/pwa.spec.ts`

- [ ] **Step 1: Update `tests/e2e/touch-schemes.spec.ts` for the new `TitleScene → CONFIGURACION → CONTROLES` navigation**
- [ ] **Step 2: Expand `tests/e2e/pwa.spec.ts` to test new manifest/icons, `SettingsScene` audio persistence, desktop `ControlsScene` + practice, `RANKING` toast, and `DESCARGAR AL CEL` modal + `beforeinstallprompt` + `standalone` states**
- [ ] **Step 3: Run `npm test`, `npm run build`, and `npm run test:e2e`**
  Expected: All unit tests, production build, and Playwright E2E tests pass with zero errors.
- [ ] **Step 4: Live browser visual verification on `npx vite --port 5173`**
  Inspect `TitleScene`, `SettingsScene`, `ControlsScene` (desktop + mobile), and Install Guide Modal via browser subagent (and stop the background dev server afterward).
- [ ] **Step 5: Commit Task 6**
