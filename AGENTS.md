# AGENTS.md — The Underground

Guidance for coding agents working on **The Underground** (2D Neo Geo–style arcade run-and-gun).

## Stack & Commands
- **Runtime**: TypeScript + Vite 6 + Phaser 3 (`Phaser.Physics.Arcade`, `480x270` base resolution, `pixelArt: true`, `Phaser.Scale.FIT`).
- **Asset pipeline**: Python 3 + Pillow (`scripts/process_assets.py`, `scripts/generate_weapons.py`, `scripts/generate_tiles.py`).
- **Key scripts**:
  - `npm run dev` — start Vite dev server (`npx vite --port 5173` if you need an explicit port; avoid `npm run dev -- --port 5173` on npm because it passes `5173` as Vite's root dir).
  - `npm run typecheck` — `tsc --noEmit`.
  - `npm run build` — `tsc --noEmit && vite build`.
  - `npm test` — runs deterministic Node unit tests (`tests/pause-clock.test.ts`, requires Node `>=22.18` or `--experimental-strip-types`).
  - `npm run test:e2e` — builds, serves `vite preview`, and runs Playwright smoke + production-guard E2E tests (`tests/e2e/smoke.spec.ts`).
  - `npm run assets:resize` — runs `python scripts/process_assets.py` (reading raw Nacho sheets from `art-src/`) and validates all expected asset dimensions.

## Project Structure
- `src/config/` — centralized manifests & tuning:
  - `assets.ts`: `ASSET_KEYS`, `IMAGE_ASSETS`, `SPRITESHEET_ASSETS`, `PlayerAnimState`, `getPlayerAnimKey()`, and runtime real-asset load tracking.
  - `characters.ts`: playable characters (`CharacterConfig`, `CharacterWeaponSheets`, per-weapon `MuzzleAnchorOffset`).
  - `weapons.ts`: weapon definitions (`PISTOL`, `SHOTGUN`, `ROCKET`, `LASER`).
  - `levels.ts`: Stage 1-1 & Stage 2 layouts, wave zones, platforms, lava pits, crates, and bosses.
  - `constants.ts`: physics, depths, player/crate constants, scene & fallback texture keys.
- `src/scenes/` — `BootScene` (loads real PNGs, generates procedural fallbacks, registers all animations from `SPRITESHEET_ASSETS`), `TitleScene`, `ControlsScene`, `CharacterSelectScene`, `GameScene`, `HudScene`, `VictoryScene`.
- `src/entities/` — `Player`, `Enemy`, `ShieldTrooper`, `SpiderDrone`, `MechWalker`, `TerraDreadnought`, `VulcanBoss`, `AllyNpc`, `Pickup`, `Projectile`.
- `src/systems/` — `InputManager` (unified keyboard/mouse/touch), `SoundManager` (procedural Web Audio SFX + BGM), `WaveManager`, `PixelFont`, `HighScoreManager`.
- `src/utils/spriteHelpers.ts` — `applyAnchoredHitbox`, `safePlay`.
- `src/ui/TouchControls.ts`, `src/ui/controlSchemes.ts`, `src/ui/touchInputModel.ts`, `src/systems/ControlScheme.ts`, `src/ui/joystickMath.ts` & `src/ui/gestureMath.ts` — mobile DOM touch overlay supporting 3 persisted schemes (`button-tap` default, `gestures`, `classic`) via a pure `TouchInputModel` + `ControlScheme` (`localStorage` key `the_underground_control_scheme`) and touch-only `ControlsScene`; PWA service worker (`vite-plugin-pwa` `generateSW` with `autoUpdate`) is registered in production via `src/pwa/registerSw.ts` and reloads once on SW controller update (deferred while in `GameScene` until scene exit or visibility change).
- `scripts/process_assets.py` — normalizes static assets and builds horizontal PNG sprite sheets with `NEAREST` resampling.

## Conventions & Invariants
- **Pixel art & scaling**: Always use `Image.Resampling.NEAREST` when resizing assets in Python; never introduce blurry bilinear/bicubic scaling.
- **Nacho Cheese weapon sheets (`1152x64`, 18 frames of `64x64`)**:
  - Frame layout shared by `nacho_pistol.png`, `nacho_shotgun.png`, `nacho_rocket.png`, `nacho_laser.png`:
    - `0-1`: `idle` | `2-3`: `aim_up` | `4-7`: `run` | `8-9`: `jump` | `10-11`: `jump_down` | `12-13`: `crouch` | `14-15`: `shoot` | `16-17`: `jump_up`.
  - When adding frames from external raw sheets in `art-src/` (outside `public/` so they are excluded from `dist/`) with a different cell resolution (e.g. `art-src/nacho_shoot_up.png` at `720x720` vs `art-src/nacho_*_raw.png` at `512x512`), scale relative to the source cell ratio so existing frames keep their exact proportions.
  - Always update `verify_all_outputs()` in `scripts/process_assets.py` and `expectedFrames` / `animations` in `src/config/assets.ts` (`BootScene` registers animations dynamically from `SPRITESHEET_ASSETS`).
- **Practice mode (`src/systems/runMode.ts`)**: Entered only via `ControlsScene` (`{ practice: true }`, never URL params); players cannot lose lives, game over, progress past Stage 1, or persist high scores (`submitScoreForMode` guards all `highScoreManager.submitScore` call sites).
- **Debug shortcuts (DEV-only)**: `F2` (jump to Stage 2), `F3` (warp to boss arena), and `/?stage=2` are strictly gated behind `import.meta.env.DEV` and completely ignored in production builds.
- **Pausable gameplay clock**: `GameScene` drives gameplay timers (`Player`, enemies, bosses, magma hazards) from a single pausable `GameClock` (`src/systems/GameClock.ts`) rather than wall-clock `time.now` / `game.loop.time`; projectiles use `delta`-based lifespans in `preUpdate`.
- **Elapsed stage time & time bonus**: HUD `TIME` counts up from `gameClock.now` only (never wall-clock or Phaser timers) and never penalizes the player; stage clear awards `max(0, 150 - elapsedSeconds) * 50` (max `7500`, defined in `src/systems/stageTime.ts`).
- **Muzzle offsets & hitboxes**:
  - `Player` uses `origin(0.5, 1)` on `64x64` frames (`(32, 64)` in cell coordinates). A barrel tip at `(fx, fy)` facing right maps to offset `(dx = fx - 32, dy = fy - 64)`; `flipX` mirrors `dx` via `this.facing`.
  - Keep `MuzzleAnchorOffset` entries in `src/config/characters.ts` calibrated to the actual sprite pixels.
- **Procedural fallbacks**: Any new texture key added to `assets.ts` should have a safe fallback in `BootScene.ts` so the game never crashes if a PNG is missing.
- **Arcade Physics groups**: Keep overlap/collider callbacks order-independent and avoid letting `PhysicsGroup` defaults override entity gravity or velocity.

## Verification Checklist
Before finishing a task:
1. If assets changed, run `npm run assets:resize` and confirm all expected dimensions pass verification.
2. Run `npm run build` (`tsc --noEmit && vite build`) with zero errors.
3. For gameplay/visual changes, verify in a live browser (`npx vite --port 5173`) with zero console errors, then stop any background dev server before finishing.

## Roadmap
See [ROADMAP.md](./ROADMAP.md) for planned features and future milestones.
