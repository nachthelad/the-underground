# AGENTS.md — The Underground

Guidance for coding agents working on **The Underground** (2D Neo Geo–style arcade run-and-gun).

## Stack & Commands
- **Runtime**: TypeScript + Vite 6 + Phaser 3 (`Phaser.Physics.Arcade`, `480x270` base resolution, `pixelArt: true`, `Phaser.Scale.FIT`).
- **Asset pipeline**: Python 3 + Pillow (`scripts/process_assets.py`, `scripts/generate_weapons.py`, `scripts/generate_tiles.py`, `scripts/generate_convoy_assets.py`, plus stage generators `scripts/generate_mine.py` + `scripts/terra_art.py`, `scripts/generate_abyss.py`, `scripts/generate_abyss_enemies.py`, `scripts/generate_leviathan.py`, `scripts/generate_tide_assets.py`).
- **Key scripts**:
  - `npm run dev` — start Vite dev server (`npx vite --port 5173` if you need an explicit port; avoid `npm run dev -- --port 5173` on npm because it passes `5173` as Vite's root dir).
  - `npm run typecheck` — `tsc --noEmit`.
  - `npm run build` — `tsc --noEmit && vite build`.
  - `npm test` — runs deterministic Node unit tests (`tests/*.test.ts`, requires Node `>=22.18` or `--experimental-strip-types`), covering clock/pause logic, mobile input models, stage physics, boss/pattern fairness proofs, and PNG/spritesheet manifest integrity.
  - `npm run test:e2e` — builds, serves `vite preview`, and runs Playwright smoke + production-guard E2E tests (`tests/e2e/*.spec.ts`).
  - `npm run assets:resize` — runs `python scripts/process_assets.py` (reading raw character sheets from `art-src/`) and validates all expected asset dimensions.
  - `npm run assets:mine` / `npm run assets:abyss` / `npm run assets:citadel` — regenerate native-resolution Stage 1 (Mine), Stage 4 (Abyss) and Stage 5 (Último Frente) assets. Stage 5 uses the `citadel` modules for the surface fortress and `art-src/front-*.png` for its valley, military props and Bastion tank.

## Project Structure
- `src/config/` — centralized manifests & tuning:
  - `assets.ts`: `ASSET_KEYS`, `ANIM_KEYS`, `IMAGE_ASSETS`, `SPRITESHEET_ASSETS`, `PlayerAnimState`, `getPlayerAnimKey()`, and runtime real-asset load tracking.
  - `characters.ts`: playable characters (`CharacterConfig`, `CharacterWeaponSheets`, per-weapon `MuzzleAnchorOffset`).
  - `weapons.ts`: weapon definitions (`PISTOL`, `SHOTGUN`, `ROCKET`, `LASER`).
  - `levels.ts` (plus stage-specific configs like `mine.ts`, `abyss.ts`): stage layouts, wave zones, platforms, hazards, crates, interactive props, and bosses.
  - `constants.ts`: physics, depths, player/crate constants, scene & fallback texture keys.
- `src/scenes/` — `BootScene` (loads real PNGs, generates procedural fallbacks, registers all animations from `SPRITESHEET_ASSETS`), `TitleScene`, `ControlsScene`, `CharacterSelectScene`, `GameScene` (side-scrolling Stages 1, 2, 4 & 5), `ConvoyScene` (Stage 3), `HudScene`, `VictoryScene`.
- `src/entities/` — `Player`, `Enemy`, `Rifleman`, `ShieldTrooper`, `SpiderDrone`, `MechWalker`, `VoltRay`, `DepthMine`, `Dynamo`, `TerraDreadnought`, `VulcanBoss`, `Leviathan` (with pure pattern module `leviathanPattern.ts`), `AllyNpc`, `Pickup`, `Projectile`.
- `src/systems/` — `GameClock`, `InputManager` (unified keyboard/mouse/touch), `SoundManager` and `CombatSamples` (sampled effects, procedural Web Audio SFX and BGM), `WaveManager`, `PixelFont`, `HighScoreManager`, plus pure stage-math modules & scene controllers (`tide.ts` + `TideEffects.ts`, `mineMath.ts` + `MineDecor.ts` + `MineEquipment.ts`).
- `src/utils/spriteHelpers.ts` — `applyAnchoredHitbox`, `safePlay`.
- `src/ui/TouchControls.ts`, `src/ui/controlSchemes.ts`, `src/ui/touchInputModel.ts`, `src/systems/ControlScheme.ts`, `src/ui/joystickMath.ts` & `src/ui/gestureMath.ts` — mobile DOM touch overlay supporting 3 persisted schemes (`button-tap` default, `gestures`, `classic`) via a pure `TouchInputModel` + `ControlScheme` (`localStorage` key `the_underground_control_scheme`) and touch-only `ControlsScene`; PWA service worker (`vite-plugin-pwa` `generateSW` with `autoUpdate`) is registered in production via `src/pwa/registerSw.ts` and reloads once on SW controller update (deferred while in `GameScene` until scene exit or visibility change).
- `scripts/process_assets.py` — normalizes static assets, builds horizontal PNG sprite sheets with `NEAREST` resampling, and verifies exact output dimensions in `verify_all_outputs()`.

## Conventions & Invariants
- **Pixel art & scaling**: Always use `Image.Resampling.NEAREST` when resizing assets in Python; never introduce blurry bilinear/bicubic scaling.
- **Playable character weapon sheets (`1280x64`, 20 frames of `64x64`)**:
  - Frame layout shared by Nacho (`nacho_*.png`) and Ken (`ken_*.png`) across `pistol`, `shotgun`, `rocket`, and `laser`:
    - `0-1`: `idle` | `2-3`: `aim_up` | `4-7`: `run` | `8-9`: `jump` | `10-11`: `jump_down` | `12-13`: `crouch` | `14-15`: `shoot` | `16-17`: `jump_up` | `18-19`: `melee`.
  - When adding frames from external raw sheets in `art-src/` (outside `public/` so they are excluded from `dist/`) with a different cell resolution (e.g. `art-src/nacho_shoot_up.png` at `720x720` vs `art-src/nacho_*_raw.png` at `512x512`), scale relative to the source cell ratio so existing frames keep their exact proportions.
  - Always update `verify_all_outputs()` in `scripts/process_assets.py` and `expectedFrames` / `animations` in `src/config/assets.ts` (`BootScene` registers animations dynamically from `SPRITESHEET_ASSETS`).
- **Practice mode (`src/systems/runMode.ts`)**: Entered only via `ControlsScene` (`{ practice: true }`, never URL params); players cannot lose lives, game over, progress past Stage 1, or persist high scores (`submitScoreForMode` guards all `highScoreManager.submitScore` call sites).
- **Debug shortcuts (DEV-only)**: `F2` (jump to Stage 2), `F3` (warp to boss arena in `GameScene` and `ConvoyScene`), `F4` (jump to Stage 3), `F6` (jump to Stage 5 from GameScene), and `/?stage=2` / `/?stage=3` / `/?stage=4` / `/?stage=5` are strictly gated behind `import.meta.env.DEV` and completely ignored in production builds.
- **Pausable gameplay clock**: `GameScene` drives gameplay timers (`Player`, enemies, bosses, magma hazards, tides, ambient machinery, cranes, valves, blast doors) from a single pausable `GameClock` (`src/systems/GameClock.ts`) rather than wall-clock `time.now` / `game.loop.time`; projectiles use `delta`-based lifespans in `preUpdate`.
- **Pure headless stage & boss math**: Keep `GameScene.ts` thin. Extract stage physics, kinematics, weak-point hit projection, projectile impact prediction, and boss attack selection into small Phaser-free pure modules (e.g., `src/systems/tide.ts`, `src/systems/mineMath.ts`, `src/entities/leviathanPattern.ts`), and encapsulate stage ambience/interactive props in dedicated controllers (`TideEffects`, `MineDecor`, `MineEquipment`).
- **Deterministic playability & manifest tests**: Every new stage mechanic, interactive prop, or boss pattern MUST ship with fast `node:test` unit tests (following `tests/abyss.test.ts`, `tests/leviathan.test.ts`, `tests/mine.test.ts`) that prove:
  - Frame-rate independence (30/60/120 FPS) for movement/swim/drop kinematics.
  - Guaranteed escape paths, clearance, and reaction windows for boss combos/hazards (e.g., beam + curtain crawl clearance, ram stopping clear of scaffolding).
  - Asset manifest integrity: every declared PNG exists at its exact pixel dimensions (single-row or multi-row grid) and 100% of spritesheet frames are mapped to animations or pose lookups.
- **Elapsed stage time & time bonus**: HUD `TIME` counts up from `gameClock.now` only (never wall-clock or Phaser timers) and never penalizes the player; stage clear awards `max(0, 150 - elapsedSeconds) * 50` (max `7500`, defined in `src/systems/stageTime.ts`).
- **Muzzle offsets & hitboxes**:
  - `Player` uses `origin(0.5, 1)` on `64x64` frames (`(32, 64)` in cell coordinates). A barrel tip at `(fx, fy)` facing right maps to offset `(dx = fx - 32, dy = fy - 64)`; `flipX` mirrors `dx` via `this.facing`.
  - Keep `MuzzleAnchorOffset` entries in `src/config/characters.ts` calibrated to the actual sprite pixels.
- **Procedural fallbacks**: Any new texture key added to `assets.ts` should have a safe fallback in `BootScene.ts` so the game never crashes if a PNG is missing.
- **Arcade Physics groups**: Keep overlap/collider callbacks order-independent and avoid letting `PhysicsGroup` defaults override entity gravity or velocity.

## 16-Bit Neo Geo Visual, Animation & Stage Consistency Rules (CRITICAL)
Every new or reworked stage, scene, enemy, or boss MUST match the 16-bit Neo Geo arcade craft established across Stage 1 (Mine), Stage 2 (`VulcanBoss`), Stage 3 (`ConvoyScene`), and Stage 4 (Abyss). **Never ship flat placeholder geometry, stiff static sprites, or inconsistent mechanics.**

1. **Native-Resolution 16-Bit Art & No Boxy `Graphics` Placeholders**:
   - **Three-quarter perspective for vehicles and mechanical bosses.** Use the Stage 1 Terra Dreadnought (`art-src/terra_mk4.png`) and MechWalker as references. Turn the entire silhouette slightly toward the viewer while keeping the direction of travel clear. Show the front, a broad side and a sliver of roof. Stagger the near and far tracks or limbs, foreshorten the barrels and recess their mounts into the armor. A flat side view with an angled turret still reads as flat.
   - Check the assembled sprite at native gameplay size against the stage background. Keep the same perspective and lighting through aim, recoil and damage. Broken plates should reveal machinery behind torn edges. Verify that projectiles leave the visible muzzle at both aim extremes and that detached parts start from their last on-screen pose.
   - Never draw rails, floors, platforms, bridges, support poles, or structural props as flat solid `fillRect` / `strokeRect` boxes. Generate proper **16-bit pixel-art PNGs** via Python + Pillow at native game resolution (`Image.Resampling.NEAREST`, tinted dark-ink outlines such as `#08121f`/`#110d22` instead of flat black, beveled metallic highlights/shadows, ordered dithering `((i ^ j) & 1)` for light halos/atmospheric depth instead of soft blur, rivets, rust/wear dithering, seamless wrap splitting edge silhouettes across `-x` and `W - x`) and render them with `Phaser.GameObjects.TileSprite` or `Image`.
   - When deriving articulated spritesheets (e.g., multi-row hull + pitching/recoiling turret sheets like `mine/terra.png` and `mine/turret.png`) from registered high-res paintings in `art-src/` (see `scripts/terra_art.py`), keep intact and breached paintings pixel-registered at identical dimensions, articulate moving barrels/parts at source resolution before `NEAREST` downsample, and apply binary alpha + 1px dark exterior keyline (`silhouette()`) so silhouettes stay crisp over dark arenas.
   - Never draw flat colored rectangles or crude ellipses for interactive cues (boarding indicators, target markers, boss weak-points). Use pixel-art icons/arrows (e.g. `CONVOY_BOARD_ARROW`), glowing radial energy rings, or the established telegraph language below.
   - Register **all** stage images and spritesheets centrally in `src/config/assets.ts` (`ASSET_KEYS`, `ANIM_KEYS`, `IMAGE_ASSETS`, `SPRITESHEET_ASSETS`) with safe fallbacks in `BootScene.ts` — never write ad-hoc `this.load.image()` calls inside gameplay scenes.

2. **Consistent Boss & Hazard Telegraph Language & Fairness Invariants**:
   - **Aerial / drop attacks (bombs, missiles, mortars)**: Draw a pulsing red/gold downward triangle reticle near the top of the screen (`0xfef08a` / `0xef4444`, toggling every ~65ms) with a vertical red laser sightline down to the exact predicted impact deck (accounting for one-way platforms, as in `mortarImpact`) and crisp impact boundary ticks — **never** flat ovals/ellipses on the floor.
   - **Horizontal / sweep / beam attacks**: Draw a pulsing red danger corridor (`0xdc2626`, alpha `0.10–0.24`) bounded by parallel pulsing red/yellow warning lines (`0xfef08a` / `0xef4444`), a multi-layered glowing reactor charge orb at the emitter (`0xf97316` → `0xfef08a` → `0xffffff`), and a laser sightline from emitter to target. On fire, render a layered thermal beam (`0xb91c1c` → `0xf97316` → `0xfef08a` → `0xffffff`).
   - **Immutable telegraphs & fair combat**: Commit target positions/angles *before* starting a telegraph — no mid-flight homing, and crossing 50% HP / Phase 2 must never mutate an already-telegraphed attack. Passive/gliding/spawning airborne enemies (`VoltRay`, `DepthMine`, `Dynamo`) must keep `dealsContactDamage = false` until armed clear of the player or actively attacking. Use `Enemy.setChargeTint(heat)` so charge glows never clobber white hit flashes.
   - **Honest hitboxes & `x2` weak-point crits**: Exclude decorative appendages (tails, fins, lures) from contact hitboxes. Reward precision on bosses and heavy enemies with clearly telegraphed `x2` weak points (open mouth, breached Phase 2 reactor, vented/stunned `MechWalker`) paired with sparks and throttled callouts (`HIT x2`, `ATURDIDO x2`).
   - **Boss entrance & defeat**: Always emit `HUD_EVENTS.BOSS_WARNING` (`{ name }`), play `soundManager.playBossWarning()` + `soundManager.playMusic('boss')`, trigger camera shake, support dramatic depth-layered entrances where fitting (e.g., `bunkerEntry` rolling out of an opening blast door), and on defeat run hitstop (`GAME_CONFIG.BOSS_HITSTOP_MS`), a staggered multi-blast chained explosion sequence with heavy camera shakes, `soundManager.stopMusic()` + `soundManager.playMissionComplete()` (final boss) or `playStageClear()`, and a smooth `fadeOut` on both gameplay and `HudScene`.

3. **Animated Sprites, Environmental Storytelling & Interactive Stages**:
   - **Enemies**: Never leave an enemy as a static 1-frame image or standing frozen on a single pixel playing `IDLE`. Every enemy must animate its state (`IDLE`, `WALK` while actively patrolling/repositioning, `SHOOT` with muzzle telegraph, `CHARGE`/`DIVE`/`STOMP`/`VENT` where applicable, damaged armor swaps at 50% HP preserving frame phase, and dedicated `LEAP`/`JUMP` frames when jumping between platforms/vehicles — e.g. `rifleman_leap.png`, `trooper_leap.png` at 3 frames `192x64`). Keep enemy scale at `1.0` matching Stages 1 & 2.
   - **Flying / vehicle enemies** (e.g. `jet_trooper_sheet.png`, `volt_ray.png`, `depth_mine.png`): Must use multi-frame spritesheets with animated thrusters/flames/wings, bobbing motion, distinct charge/attack frames, and smoke/spark/bubble trails.
   - **Alive environments & interactive props**: Give every stage a distinct visual arc via progressive zone tinting (`MINE_SECTORS` / `cityTint`), hanging sector signs, ambient animated machinery/fauna (swaying lamps, turning gears, background mine carts, swimming shoals, water/steam/spark emitters), and interactive combat props (shootable pressure valves, crane hooks that drop real one-way platforms and stun/crush enemies, or synchronized water tides that adapt grenades into bullet-clearing sonar pulses).
   - **Moving stages / vehicles**: Never lock the player's vehicle or track to one static `(x, y)` coordinate for the entire stage. Add dynamic track elevation grades, horizontal cart surge/inertia, subtle rail-joint suspension bumps, wheel sparks, progressive speed scaling, ambient lighting shifts for boss zones, and fast foreground parallax silhouettes (`fg_pillar.png`).

4. **Combat, Pacing & Juice Parity Across All Scenes**:
   - **Seamless stage flow**: Each stage (`STAGE 1-1`, `STAGE 2-1`, `STAGE 3-1`, `STAGE 4-1`, `STAGE 5-1`) plays continuously without artificial mid-stage `STAGE CLEAR` tally screens interrupting the action. Use `HUD_EVENTS.GO_PROMPT` + `soundManager.playGoAlert()` + floating callouts for mid-stage transitions.
   - **Arcade weapon, ally & side-objective cadence**: Never leave the player stuck on the Pistol for long stretches. Regularly provide weapon pickups (`SHOTGUN`, `ROCKET`, `LASER`), `BOMB` refills, destructible crates, and rescuable `AllyNpc` prisoners (via parachute supply drops, passing railcars, or arena cages), including periodic supply drops during boss fights. Pair each stage with an optional destructible side objective that rewards `1UP!` when completed (e.g., 5 Ammo Caches in Stage 1, 4 Dynamos in Stage 4).
   - **Player feel & feedback**: Use `PLAYER_CONFIG` speeds, jump buffer, `INVULNERABILITY_MS` (`2000ms`, 75ms blink at `0.28` alpha, 90ms white hit flash, `HURT_SHAKE`, no jarring forced teleports on damage), full `'melee'` animation + `FX_MELEE` slash + `MELEE +150` bonus, shell casings, weapon-specific muzzle particles, flying scrap/debris (`throwMetal`), enemy white hit-flash, floating score/feedback text (`+300`, `+500`, `BLOCK`, `ARMOR`, `RESCUE +1000`, `HIT x2`), and `DEPTHS` constants.
   - **Directional ShieldTrooper blocking**: Riot shields block frontal bullets only; explosions, lasers, melee strikes, shots from above, and flanking shots from behind must bypass the shield. Blocked hits must play `soundManager.playShieldBlock()`, emit `PARTICLE_SHIELD_SPARK`, apply shield dent/recoil feedback, and spawn `'BLOCK'` floating text.
   - **Pause parity**: Pausing (`PAUSE_OPENED` / `ORIENTATION_LOCKED`) must pause `GameClock`, `this.tweens`, `this.time`, and `soundManager.pauseMusic()`, and resume them cleanly.

5. **Required sound effects and stage music**
   - **Every new gameplay feature or UI interaction MUST ship with sound effects in the same PR.** This includes weapons, enemies, bosses, attack patterns, machinery, hazards, interactive props, pickups, stage events and menus. Create distinct sounds for new actions and reuse the established cue when the same action appears elsewhere.
   - Trigger effects through `SoundManager` at the moment the action occurs. Play one sound per volley for simultaneous projectiles and one per round for timed bursts. Preserve SFX volume, mute, pause and background behavior.
   - For new combat sounds, follow [the ElevenLabs sample workflow](./docs/combat-audio.md). Update `src/audio/combat.wav`, `COMBAT_CLIPS`, the source list and audio tests together. Keep a procedural fallback for loading or decode failures.
   - Every new stage must have its own original procedural BGM track in `SoundManager.ts` (`MusicTrackId` / `MUSIC_PATTERNS`, e.g. `'stage1'`, `'stage2'`, `'stage3'`, `'stage4'`, `'stage5'`, `'boss'`) with a distinct tempo, key, and rhythmic identity — never reuse an earlier stage's BGM for a new stage. Add dedicated throttled Web Audio SFX helpers for new stage mechanics (`playMachinery`, `playSwim`, `playDischarge`, `playSonar`).

6. **Clean UI Overlays & Menus**:
   - Never cram stage-specific text onto `TitleScene` borders or add per-scene CSS hacks to `TouchControls.ts`. Show brief, adaptive contextual in-stage hints (tailored to keyboard vs. touch/gestures) in the dead `32px` fascia below `GROUND_Y` (`y = GROUND_Y + 16`) using `GameScene`'s Neo Geo plate style (`0x101722` fill, `1px` `0xfbbf24` border, uppercase `PixelFont` text at `DEPTHS.FLOATING_TEXT - 1`).

## Verification Checklist
Before finishing a task:
1. If assets changed, run the relevant generator (`assets:mine`, `assets:abyss`, etc.) and `npm run assets:resize` to confirm all expected dimensions pass verification.
2. Run `npm test` and confirm all deterministic unit tests (physics, fairness proofs, manifest integrity) pass.
3. Run `npm run build` (`tsc --noEmit && vite build`) with zero errors.
4. For gameplay, visual or audio changes, verify in a live browser (`npx vite --port 5173`) with zero console errors. Trigger each new action and listen for missing, delayed or duplicate sounds. Check SFX volume, mute and pause, then stop any background dev server before finishing.

## Roadmap
See [ROADMAP.md](./ROADMAP.md) for planned features and future milestones.
