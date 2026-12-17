# AGENTS.md — The Underground

Guidance for coding agents working on **The Underground** (2D Neo Geo–style arcade run-and-gun).

## Stack & Commands
- **Runtime**: TypeScript + Vite 6 + Phaser 3 (`Phaser.Physics.Arcade`, `480x270` base resolution, `pixelArt: true`, `Phaser.Scale.FIT`).
- **Asset pipeline**: Python 3 + Pillow (`scripts/process_assets.py`, `scripts/generate_weapons.py`, `scripts/generate_tiles.py`, `scripts/generate_convoy_assets.py`).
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
- `src/scenes/` — `BootScene` (loads real PNGs, generates procedural fallbacks, registers all animations from `SPRITESHEET_ASSETS`), `TitleScene`, `ControlsScene`, `CharacterSelectScene`, `GameScene` (Stages 1 & 2), `ConvoyScene` (Stage 3), `HudScene`, `VictoryScene`.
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
- **Debug shortcuts (DEV-only)**: `F2` (jump to Stage 2), `F3` (warp to boss arena in `GameScene` and `ConvoyScene`), `F4` (jump to Stage 3), and `/?stage=2` / `/?stage=3` are strictly gated behind `import.meta.env.DEV` and completely ignored in production builds.
- **Pausable gameplay clock**: `GameScene` drives gameplay timers (`Player`, enemies, bosses, magma hazards) from a single pausable `GameClock` (`src/systems/GameClock.ts`) rather than wall-clock `time.now` / `game.loop.time`; projectiles use `delta`-based lifespans in `preUpdate`.
- **Elapsed stage time & time bonus**: HUD `TIME` counts up from `gameClock.now` only (never wall-clock or Phaser timers) and never penalizes the player; stage clear awards `max(0, 150 - elapsedSeconds) * 50` (max `7500`, defined in `src/systems/stageTime.ts`).
- **Muzzle offsets & hitboxes**:
  - `Player` uses `origin(0.5, 1)` on `64x64` frames (`(32, 64)` in cell coordinates). A barrel tip at `(fx, fy)` facing right maps to offset `(dx = fx - 32, dy = fy - 64)`; `flipX` mirrors `dx` via `this.facing`.
  - Keep `MuzzleAnchorOffset` entries in `src/config/characters.ts` calibrated to the actual sprite pixels.
- **Procedural fallbacks**: Any new texture key added to `assets.ts` should have a safe fallback in `BootScene.ts` so the game never crashes if a PNG is missing.
- **Arcade Physics groups**: Keep overlap/collider callbacks order-independent and avoid letting `PhysicsGroup` defaults override entity gravity or velocity.

## 16-Bit Neo Geo Visual, Animation & Stage Consistency Rules (CRITICAL)
Every new stage, scene, enemy, or boss MUST match the 16-bit Neo Geo arcade craft of Stage 1 and Stage 2 (`GameScene`, `Player`, `VulcanBoss`, `scripts/generate_tiles.py`). **Never ship flat placeholder geometry, stiff static sprites, or inconsistent mechanics.**

1. **No flat/boxy `Graphics` environment or UI placeholders**:
   - Never draw rails, floors, platforms, bridges, or structural props as flat solid `fillRect` / `strokeRect` boxes. Always generate proper **16-bit pixel-art tileable PNGs** via Python + Pillow (`Image.Resampling.NEAREST`, dark 1px outlines, beveled metallic highlights/shadows, rivets, rust/wear dithering, transparent lattice cutouts) as in `scripts/generate_tiles.py` and `scripts/generate_convoy_assets.py`, and render them with `Phaser.GameObjects.TileSprite` or `Image`.
   - Never draw flat colored rectangles or crude ellipses for interactive cues (boarding indicators, target markers, boss weak-points). Use pixel-art icons/arrows (e.g. `CONVOY_BOARD_ARROW`), glowing radial energy rings, or the established Stage 2 telegraph language below.
   - Register **all** stage images and spritesheets centrally in `src/config/assets.ts` (`ASSET_KEYS`, `IMAGE_ASSETS`, `SPRITESHEET_ASSETS`) with safe fallbacks in `BootScene.ts` — never write ad-hoc `this.load.image()` calls inside gameplay scenes.

2. **Consistent Boss & Hazard Telegraph Language (Stage 2 `VulcanBoss` Standard)**:
   - **Aerial / drop attacks (bombs, missiles, mortars)**: Draw a pulsing red/gold downward triangle reticle near the top of the screen (`0xfef08a` / `0xef4444`, toggling every ~65ms) with a vertical red laser sightline down to the impact deck and crisp impact boundary ticks — **never** flat ovals/ellipses on the floor.
   - **Horizontal / sweep / beam attacks**: Draw a pulsing red danger corridor (`0xdc2626`, alpha `0.10–0.24`) bounded by parallel pulsing red/yellow warning lines (`0xfef08a` / `0xef4444`), a multi-layered glowing reactor charge orb at the emitter (`0xf97316` → `0xfef08a` → `0xffffff`), and a laser sightline from emitter to target. On fire, render a layered thermal beam (`0xb91c1c` → `0xf97316` → `0xfef08a` → `0xffffff`).
   - **Boss entrance & defeat**: Always emit `HUD_EVENTS.BOSS_WARNING` (`{ name }`), play `soundManager.playBossWarning()` + `soundManager.playMusic('boss')`, trigger camera shake, and on defeat run hitstop (`GAME_CONFIG.BOSS_HITSTOP_MS`), a staggered multi-blast chained explosion sequence with heavy camera shakes, `soundManager.stopMusic()` + `soundManager.playMissionComplete()` (final boss) or `playStageClear()`, and a smooth `fadeOut` on both gameplay and `HudScene`.

3. **Animated Sprites & Alive Motion (No Stiff/Frozen Entities)**:
   - **Enemies**: Never leave an enemy as a static 1-frame image or standing frozen on a single pixel playing `IDLE`. Every enemy must animate its state (`IDLE`, `WALK` while actively patrolling/repositioning, `SHOOT` with muzzle telegraph, and dedicated `LEAP`/`JUMP` frames when jumping between platforms/vehicles — e.g. `rifleman_leap.png`, `trooper_leap.png` at 3 frames `192x64` so base `512x64` sheets remain untouched for `process_assets.py`). Keep enemy scale at `1.0` matching Stages 1 & 2.
   - **Flying / vehicle enemies** (e.g. `jet_trooper_sheet.png`, 6 frames of `48x48`): Must use multi-frame spritesheets with animated thrusters/flames, bobbing motion, distinct attack/dive frames, and smoke/spark particle trails.
   - **Moving stages / vehicles**: Never lock the player's vehicle or track to one static `(x, y)` coordinate for the entire stage. Add dynamic track elevation grades, horizontal cart surge/inertia, subtle rail-joint suspension bumps, wheel sparks, progressive speed scaling, ambient lighting shifts for boss zones, and fast foreground parallax silhouettes (`fg_pillar.png`).

4. **Combat, Pacing & Juice Parity Across All Scenes**:
   - **Seamless stage flow**: Each stage (`STAGE 1-1`, `STAGE 2-1`, `STAGE 3-1`) plays continuously without artificial mid-stage `STAGE CLEAR` tally screens interrupting the action. Use `HUD_EVENTS.GO_PROMPT` + `soundManager.playGoAlert()` + floating callouts for mid-stage transitions.
   - **Arcade weapon & ally cadence**: Never leave the player stuck on the Pistol for long stretches. Regularly provide weapon pickups (`SHOTGUN`, `ROCKET`, `LASER`), `BOMB` refills, destructible crates, and rescuable `AllyNpc` prisoners (via parachute supply drops, passing railcars, or arena cages), including periodic supply drops during boss fights.
   - **Player feel & feedback**: Use `PLAYER_CONFIG` speeds, jump buffer, `INVULNERABILITY_MS` (`2000ms`, 75ms blink at `0.28` alpha, 90ms white hit flash, `HURT_SHAKE`, no jarring forced teleports on damage), full `'melee'` animation + `FX_MELEE` slash + `MELEE +150` bonus, shell casings, weapon-specific muzzle particles, enemy white hit-flash, floating score/feedback text (`+300`, `+500`, `BLOCK`, `ARMOR`, `RESCUE +1000`), and `DEPTHS` constants.
   - **Directional ShieldTrooper blocking**: Riot shields block frontal bullets only; explosions, lasers, melee strikes, shots from above, and flanking shots from behind must bypass the shield. Blocked hits must play `soundManager.playShieldBlock()`, emit `PARTICLE_SHIELD_SPARK`, and spawn `'BLOCK'` floating text.
   - **Pause parity**: Pausing (`PAUSE_OPENED` / `ORIENTATION_LOCKED`) must pause `GameClock`, `this.tweens`, `this.time`, and `soundManager.pauseMusic()`, and resume them cleanly.

5. **Dedicated Stage Audio (`SoundManager.ts`)**:
   - Every new stage must have its own original procedural BGM track in `SoundManager.ts` (`MusicTrackId` / `MUSIC_PATTERNS`, e.g. `'stage1'`, `'stage2'`, `'stage3'`, `'boss'`) with a distinct tempo, key, and rhythmic identity — never reuse an earlier stage's BGM for a new stage.

6. **Clean UI Overlays & Menus**:
   - Never cram stage-specific text onto `TitleScene` borders or add per-scene CSS hacks to `TouchControls.ts`. Show contextual in-stage hints using `GameScene`'s Neo Geo plate style (`0x101722` fill, `1px` `0xfbbf24` border, uppercase `PixelFont` text at `DEPTHS.FLOATING_TEXT - 1`).

## Verification Checklist
Before finishing a task:
1. If assets changed, run `npm run assets:resize` and confirm all expected dimensions pass verification.
2. Run `npm run build` (`tsc --noEmit && vite build`) with zero errors.
3. For gameplay/visual changes, verify in a live browser (`npx vite --port 5173`) with zero console errors, then stop any background dev server before finishing.

## Roadmap
See [ROADMAP.md](./ROADMAP.md) for planned features and future milestones.
