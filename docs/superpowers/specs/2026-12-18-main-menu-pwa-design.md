# Main Menu, Settings & 100% PWA Design Spec

**Date:** 2026-12-18
**Project:** The Underground (16-bit Neo Geo–style arcade run-and-gun)
**Approach:** Dedicated scenes + pure testable modules (`TitleScene` → `SettingsScene` → `ControlsScene`, `AudioSettings`, `pwaInstallManager`, reproducible 16-bit PWA icon pipeline)

---

## 1. Goals & Scope

Deliver a cohesive 16-bit Neo Geo main menu and complete PWA experience across desktop and mobile:

1. **Main Menu (`TitleScene`)** with 4 options:
   - `NEW GAME`
   - `CONFIGURACION`
   - `RANKING` (`PROXIMAMENTE`)
   - `DESCARGAR AL CEL` (or `APP INSTALADA` when already running as an installed PWA)
2. **Settings (`SettingsScene`)** with:
   - **Audio (`SONIDO`)**: independent `MUSICA` and `EFECTOS` volumes (`0%–100%` in `10%` steps) + `SONIDO GENERAL` mute toggle, persisted in `localStorage` and synced with `[M]` and HUD/touch mute buttons.
   - **Controls (`CONTROLES`)**: opens adaptive `ControlsScene` — touch scheme selector + `PROBAR` (practice mode) on touch devices; keyboard guide + `PROBAR` (practice mode) on desktop.
3. **100% PWA & Dedicated 16-Bit Emblem Logo**:
   - New original 16-bit industrial subterranean emblem (beveled octagonal steel shield, diagonal yellow/orange hazard stripes, drill motif + bold `"U"` monogram, embers) generated at crisp pixel-art fidelity via `scripts/generate_pwa_icons.py` (`Image.Resampling.NEAREST`).
   - Used as app icon (Android `any` + `maskable`, iOS `apple-touch-icon`), Android splash icon, browser favicon (`favicon.ico`, `favicon-32.png`, `favicon-48.png`), and miniature preview inside the `DESCARGAR AL CEL` modal (`public/assets/ui/app_emblem.png`, registered centrally in `src/config/assets.ts` with fallback in `BootScene.ts`).
   - Early `beforeinstallprompt` capture, `appinstalled` & `display-mode` tracking, native install trigger on supported browsers, platform-specific in-canvas guide modal on iOS/manual browsers, complete Web App Manifest, offline precaching verification, SW update-on-resume without interrupting gameplay, and `vercel.json` cache headers.

---

## 2. Architecture & File Boundaries

### New Modules
- `src/systems/AudioSettings.ts` — Pure TypeScript (Phaser-free) audio settings store persisted to `localStorage` (`the_underground_audio_settings`). Manages `musicVolume` (`0..1`), `sfxVolume` (`0..1`), `musicMuted`, `sfxMuted`, step helpers (`stepMusicVolume`, `stepSfxVolume`), mute toggling, and observer subscriptions.
- `src/pwa/installState.ts` — Pure TypeScript (DOM-free / injectable) PWA install state classifier and helper functions (`detectInstallPlatform`, `computeInstallStatus`, `getInstallInstructions`). Fully unit-testable with `node:test`.
- `src/pwa/installManager.ts` — Singleton browser controller initialized in `src/main.ts` before `new Phaser.Game(config)`. Captures `beforeinstallprompt`, listens to `appinstalled` and `matchMedia('(display-mode: standalone)')` / `'(display-mode: fullscreen)'`, exposes `getStatus()`, `promptInstall()`, `subscribe()`, and syncs `document.documentElement.dataset.pwaState`.
- `src/scenes/SettingsScene.ts` — Dedicated Phaser scene (`SCENE_KEYS.SETTINGS = 'SettingsScene'`) for Audio settings and entry into `ControlsScene`.
- `scripts/generate_pwa_icons.py` — Python + Pillow generator creating all PWA icons, favicons, and the in-game emblem sprite (`public/assets/ui/app_emblem.png`, `48x48`) using `Image.Resampling.NEAREST`.

### Modified Modules
- `src/config/constants.ts` — Add `SCENE_KEYS.SETTINGS = 'SettingsScene'`.
- `src/config/assets.ts` & `src/scenes/BootScene.ts` — Register `ASSET_KEYS.UI_APP_EMBLEM = 'ui_app_emblem'` (`assets/ui/app_emblem.png`, `48x48`) with a procedural fallback in `BootScene.ts`.
- `src/systems/SoundManager.ts` — Wire `AudioSettings` on init and on every mute/volume change; add dedicated `sfxGain: GainNode` routed into `masterOut` so all SFX scale cleanly by `sfxVolume` (while `musicGain` scales by `MUSIC_VOLUME * musicVolume`). Add `playMenuBlocked()` soft feedback tone for disabled/coming-soon actions.
- `src/scenes/TitleScene.ts` — Replace `PRESS ENTER / START` + touch-only `CONTROLES` button with the 4-item interactive arcade menu, `RANKING` coming-soon banner toast, and in-canvas `DESCARGAR AL CEL` install guide modal (featuring the 48×48 emblem).
- `src/scenes/ControlsScene.ts` — Accept optional scene data `{ returnTo?: string }` (defaults to `SCENE_KEYS.SETTINGS` when coming from `SettingsScene` or practice exit, falls back cleanly). Render touch scheme cards on touch devices (`touchControls.isTouchEnabled()`) or keyboard reference cards on desktop (`!touchControls.isTouchEnabled()`), keeping `VOLVER` and `PROBAR` on both platforms.
- `src/scenes/GameScene.ts` & `src/scenes/ConvoyScene.ts` — Preserve existing practice-mode exit to `ControlsScene` (passing `{ returnTo: SCENE_KEYS.SETTINGS }`).
- `src/main.ts` — Register `SettingsScene` in Phaser scene list and call `pwaInstallManager.init()` before game startup.
- `src/pwa/registerSw.ts` — Keep deferred reload outside gameplay and add passive `registration.update()` checks when returning from background (`visibilitychange` to visible) so installed mobile users pick up new builds cleanly.
- `vite.config.ts` — Expand `VitePWA` manifest (`id`, `lang`, `dir`, `categories`, `prefer_related_applications`, `icon-192-maskable.png`) and confirm Workbox precache covers 100% of `dist/` assets.
- `index.html` — Update `<link rel="icon">` to `./icons/favicon-48.png` and `./icons/favicon-32.png` alongside `./favicon.ico` and `./icons/apple-touch-icon.png`, plus `<meta name="description">`.
- `vercel.json` — Add strict cache headers for `/sw.js` (`no-cache, no-store, must-revalidate`) and `/manifest.webmanifest` (`Content-Type: application/manifest+json; charset=utf-8`, `max-age=0, must-revalidate`).
- `package.json` — Add `"assets:pwa": "python scripts/generate_pwa_icons.py"`.

---

## 3. Detailed UI & Interaction Spec (`480x270`)

### 3.1 `TitleScene` (Main Menu)
- **Top HUD bar (`y: 0..22`)**: Unchanged (`CREDIT 02`, `HIGH SCORE 000000`, `[M] SOUND ON/OFF`).
- **Title Banner (`y: 28..98`, `w: 380`, `h: 70`, centered)**: Compact hazard-striped plate retaining `OPERATION: DEEP STRIKE // 199X ARCADE`, layered `THE UNDERGROUND` (`24px`), and `SUBTERRANEAN RUN & GUN ACTION`.
- **Main Menu List (`y: 108..244`, centered, `w: 264`, 4 buttons of `h: 28`, `gap: 6`)**:
  1. `NEW GAME` (index 0, focused by default): plays `playCoinStart()`, flashes, fades to `CharacterSelectScene`. Pressing `Enter` or `Space` immediately on load starts a new game (preserves arcade speed & existing E2E flows).
  2. `CONFIGURACION` (index 1): plays `playMenuConfirm()`, fades to `SettingsScene`.
  3. `RANKING` (index 2): displays right-aligned badge `PROX.` in amber/slate. Focusing is allowed; activating plays `playMenuBlocked()` and shows a timed inline status banner (`RANKING GLOBAL — PROXIMAMENTE`) at `y: 256` without leaving the scene.
  4. `DESCARGAR AL CEL` (index 3):
     - When `status === 'installed'`: label switches to `APP INSTALADA` with subtle green/cyan badge (`OK`), muted border; activating plays a gentle info chirp and shows `APP YA INSTALADA EN ESTE DISPOSITIVO`.
     - When `status === 'prompt-ready'`: activating calls `pwaInstallManager.promptInstall()`. If accepted, state updates to `'installed'` on `appinstalled`; if dismissed, stays available (or falls back to manual instructions if browser revokes the deferred prompt).
     - When `status === 'ios-safari' | 'ios-other' | 'android-manual' | 'desktop-manual'`: activating opens the **Install Guide Modal** in-canvas.
- **Footer (`y: 256`)**: Contextual navigation hint (`FLECHAS/WASD + ENTER | M: MUTE` on desktop, `TOCA UNA OPCION` on touch), temporarily replaced by transient feedback banners (e.g. `RANKING GLOBAL — PROXIMAMENTE`).
- **Dataset attributes**:
  - `data-scene="TitleScene"`
  - `data-high-score`, `data-control-scheme` (unchanged)
  - `data-pwa-state` (`prompt-ready` | `ios-safari` | `ios-other` | `android-manual` | `desktop-manual` | `installed`)
  - `data-install-modal="open"` (only while the install guide modal is open)

### 3.2 Install Guide Modal (inside `TitleScene`)
- Dark translucent backdrop (`0x090b10`, alpha `0.86`) blocking clicks behind it.
- Centered beveled panel (`w: 396`, `h: 178`, `x: 42`, `y: 46`) with amber/cyan Neo Geo trim.
- Left side inside panel: `48x48` crisp `ASSET_KEYS.UI_APP_EMBLEM` sprite inside a framed plate (`THE UNDERGROUND` icon preview).
- Right side inside panel: platform-specific title & 3 short numbered uppercase steps:
  - `ios-safari`: `INSTALAR EN IPHONE / IPAD` — `1. TOCA COMPARTIR (ICONO ABAJO)`, `2. TOCA AGREGAR A INICIO`, `3. ABRI THE UNDERGROUND COMO APP`.
  - `ios-other`: `ABRIR EN SAFARI` — `1. COPIA EL LINK EN SAFARI`, `2. TOCA COMPARTIR`, `3. AGREGAR A PANTALLA DE INICIO`.
  - `android-manual`: `INSTALAR EN ANDROID` — `1. ABRI EL MENU DEL NAVEGADOR`, `2. TOCA INSTALAR APLICACION`, `3. CONFIRMA PARA JUGAR OFFLINE`.
  - `desktop-manual`: `INSTALAR APP (PWA)` — `1. BUSCA EL ICONO INSTALAR EN LA BARRA`, `2. O MENU -> INSTALAR THE UNDERGROUND`, `3. JUGA OFFLINE EN PANTALLA COMPLETA`.
- Bottom centered button: `ENTENDIDO` (clickable/tappable, or dismiss with `ESC` / `ENTER` / `SPACE`).

### 3.3 `SettingsScene` (`CONFIGURACION`)
- Matches `ControlsScene` backdrop, grid lines, ember particles, and header (`THE UNDERGROUND` / `CONFIGURACION`).
- Centered layout (`x: 42`, `w: 396`):
  - **Row 0 — `MUSICA`**: label left, `-` button, 10-segment neon-amber volume bar (`0%..100%`, directly clickable/tappable per segment), `+` button, right value (`100%` or `OFF`). Left/Right keys adjust by `±10%`.
  - **Row 1 — `EFECTOS`**: same 10-segment bar + `-`/`+` buttons; plays `playMenuMove()` at the new SFX gain on each adjustment so the player hears the exact level immediately.
  - **Row 2 — `SONIDO GENERAL`**: arcade toggle row showing `ACTIVO` (green/cyan) or `SILENCIADO` (red), toggling global mute (`soundManager.toggleMute()`, emitting `HUD_EVENTS.MUTE_CHANGED` and syncing `touchControls.syncMuteState()`).
  - **Row 3 — `CONTROLES`**: full-width action card with subtitle showing current control mode (`ESQUEMA: BOTON + TOQUE` / `GESTOS` / `CLASICO` on touch, or `TECLADO + MODO PRACTICA` on desktop) and right arrow `>`. Opens `ControlsScene` with `{ returnTo: SCENE_KEYS.SETTINGS }`.
  - **Row 4 — `VOLVER`**: bottom centered action button (and `ESC` shortcut) returning to `TitleScene`.
- Dataset attributes:
  - `data-scene="SettingsScene"`
  - `data-music-volume` (`0`..`100`)
  - `data-sfx-volume` (`0`..`100`)
  - `data-muted` (`true` | `false`)

### 3.4 `ControlsScene` (Adaptive Mobile + Desktop)
- Accepts `{ returnTo?: string }` in `init(data)` (defaults to `SCENE_KEYS.SETTINGS`).
- **Touch devices (`touchControls.isTouchEnabled()`)**:
  - Identical 3 scheme cards (`BOTON + TOQUE`, `GESTOS`, `CLASICO`) + `VOLVER` + `PROBAR`.
- **Desktop (`!touchControls.isTouchEnabled()`)**:
  - Replaces the 3 touch cards with a structured 2-column Neo Geo keyboard reference plate inside `y: 54..198`:
    - `MOVER: WASD / FLECHAS`
    - `APUNTAR: W / S`
    - `DISPARAR / MELEE: J / CLICK`
    - `SALTAR: K / ESPACIO`
    - `GRANADA: L`
    - `PAUSA: P / ESC  |  MUTE: M`
    - `CONVOY: W+SALTO SUBIR | S+SALTO BAJAR`
  - Bottom action buttons: `VOLVER` (returns to `returnTo`, i.e., `SettingsScene`) and `PROBAR` (starts Stage 1 in `practice: true` mode, protecting lives/high score/stage progression).

---

## 4. Audio Persistence & Gain Graph (`AudioSettings` + `SoundManager`)

- **Storage key**: `the_underground_audio_settings`
- **Schema**:
  ```ts
  export interface AudioSettingsState {
    readonly musicVolume: number; // 0..1 in 0.1 increments, default 1
    readonly sfxVolume: number;   // 0..1 in 0.1 increments, default 1
    readonly musicMuted: boolean; // default false
    readonly sfxMuted: boolean;   // default false
  }
  ```
- **Invariants**:
  - Values read from `localStorage` are normalized (clamped `0..1`, snapped to nearest `0.1`, invalid/corrupt JSON falls back to defaults without throwing).
  - Setting `musicVolume > 0` clears `musicMuted`; setting `musicVolume === 0` sets `musicMuted = true` (same for SFX).
  - Unmuting globally when a channel's volume is `0` restores that channel to a sensible audible fallback (`0.5`) so unmuting always produces sound.
- **`SoundManager` audio routing**:
  - `sfxGain` (`GainNode`, gain = `sfxMuted ? 0 : sfxVolume`) → `masterOut` (compressor → `ctx.destination`).
  - `musicGain` (`GainNode`, gain = `musicMuted || musicPaused || !currentTrack ? 0 : MUSIC_VOLUME * musicVolume`) → `masterOut`.
  - All procedural SFX methods route to `this.sfxGain` (instead of `this.masterOut`), keeping the compressor protection intact while giving instant real-time SFX volume control.

---

## 5. 16-Bit PWA Emblem & Full PWA Checklist

### 5.1 Emblem Design (`scripts/generate_pwa_icons.py`)
- Drawn natively on a crisp `64x64` pixel-art canvas (plus a dedicated `64x64` safe-zone padded variant for `maskable`, and `48x48` UI emblem) and upscaled strictly with `Image.Resampling.NEAREST`:
  - **Background**: Deep subterranean slate-charcoal (`#090b10` → `#111827`) with subtle dark-steel plate dithering and warm molten-orange core glow (`#7c2d12` / `#c2410c`) behind the shield.
  - **Shield**: Beveled octagonal dark-gunmetal steel crest (`#1e293b`, `#334155`, specular `#64748b`, dark-ink keyline `#08121f`) with corner rivets and top/bottom diagonal **yellow-orange hazard chevrons** (`#facc15` / `#f97316` / `#18181b`).
  - **Centerpiece**: Industrial vertical subterranean drill head piercing downward behind/integrated with a bold metallic-gold **`U`** monogram (`#fef08a` top bevel, `#facc15` mid, `#ea580c` lower bevel, `#08121f` 1px outline) and crisp glowing pixel sparks.
- **Generated files**:
  - `public/icons/icon-192.png` (`192x192`, RGBA/RGB opaque)
  - `public/icons/icon-512.png` (`512x512`, opaque)
  - `public/icons/icon-192-maskable.png` (`192x192`, opaque, emblem confined within inner 80% safe circle `r <= 76px`)
  - `public/icons/icon-512-maskable.png` (`512x512`, opaque, emblem confined within inner 80% safe circle `r <= 204px`)
  - `public/icons/apple-touch-icon.png` (`180x180`, opaque — no alpha channel issues on iOS)
  - `public/icons/favicon-32.png` (`32x32`), `public/icons/favicon-48.png` (`48x48`), `public/favicon.ico` (`16x16`, `32x32`, `48x48` embedded)
  - `public/assets/ui/app_emblem.png` (`48x48`, transparent exterior around the octagonal shield for in-canvas rendering)

### 5.2 Manifest, Service Worker & Hosting
- `vite.config.ts`:
  - `manifest.id: './'`
  - `manifest.lang: 'es'`, `manifest.dir: 'ltr'`
  - `manifest.categories: ['games', 'action', 'arcade']`
  - `manifest.prefer_related_applications: false`
  - `manifest.icons`: `192x192` (`any`), `192x192` (`maskable`), `512x512` (`any`), `512x512` (`maskable`).
  - `workbox.maximumFileSizeToCacheInBytes`: kept `>= 3 MiB` (verified against largest asset in `dist/`).
- `src/pwa/registerSw.ts`:
  - Stores `ServiceWorkerRegistration` and calls `registration.update()` on `visibilitychange` when returning to foreground (throttled to at most once every 5 minutes), while preserving deferred reload outside active `GameScene` / `ConvoyScene`.
- `vercel.json`:
  - Add `headers` rules for `/sw.js` (`Cache-Control: no-cache, no-store, must-revalidate`) and `/manifest.webmanifest` (`Content-Type: application/manifest+json; charset=utf-8`, `Cache-Control: public, max-age=0, must-revalidate`).

---

## 6. Verification & Testing Plan

1. **Deterministic Unit Tests (`npm test`)**:
   - `tests/audio-settings.test.ts`: defaults, clamping, step rounding, mute/unmute synchronization, `localStorage` persistence and malformed JSON recovery.
   - `tests/pwa-install.test.ts`: pure platform detection (`ios-safari`, `ios-other`, `android-manual`, `desktop-manual`), `standalone`/`fullscreen` installed state, `beforeinstallprompt` availability, and transition to `installed` after `appinstalled`.
   - `tests/pwa-assets.test.ts`: verifies existence, PNG signatures, exact pixel dimensions for all generated icons + `app_emblem.png`, ICO header/validity for `favicon.ico`, and full opacity for `apple-touch-icon` and `maskable` icons.
2. **Build & Typecheck (`npm run build`)**:
   - Zero TypeScript errors, clean Vite + `vite-plugin-pwa` SW precache manifest generation.
3. **E2E Tests (`npm run test:e2e`)**:
   - Update `tests/e2e/touch-schemes.spec.ts` to navigate `TitleScene → CONFIGURACION → CONTROLES`, select scheme, test practice, and return cleanly.
   - Expand `tests/e2e/pwa.spec.ts` to validate:
     - Updated manifest fields (`id`, `categories`, 4 icons incl. `192x192` maskable) and favicons.
     - Audio settings adjustment in `SettingsScene` persisting across reload.
     - Desktop `ControlsScene` keyboard guide + practice mode entry.
     - `RANKING` coming-soon feedback.
     - `DESCARGAR AL CEL`: manual install guide modal when no prompt is present, native `beforeinstallprompt` trigger when available, and `APP INSTALADA` state when in `standalone`.
     - Existing offline boot + high score preservation test continues passing.
4. **Live Browser Visual Verification**:
   - Visually inspect generated PWA icons and rendered `TitleScene`, `SettingsScene`, `ControlsScene`, and Install Guide Modal on desktop & mobile viewports with zero console errors.
