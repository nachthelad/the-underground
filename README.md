# The Underground

Arcade 2D run-and-gun inspired by *Metal Slug*, built with **Vite + TypeScript + Phaser 3 (Arcade Physics)** at a crisp retro `480x270` (16:9) base resolution scaled with `pixelArt: true` and `Phaser.Scale.FIT`.

**Play live:** https://the-underground.nachthelad.com.ar/

## Playable Features
- **Character Select & 16-bit Pixel Art**: Play as **Nacho Cheese** (with 3 additional character slots ready for future characters), featuring dedicated 18-frame per-weapon sprite sheets (`idle`, `aim_up`, `run`, `jump`, `jump_up`, `jump_down`, `crouch`, `shoot`), custom projectiles, muzzle flashes, Neo Geo–style tiles, destructible crates, supply cages, and crisp bitmap `PixelFont` typography.
- **4-Directional Run-and-Gun Combat**: Left, Right, Up (grounded & mid-air `jump_up`), and mid-air Down shooting, crouching hitbox reduction, coyote time + jump buffer, one-way catwalk drop-through, and parabolic grenades.
- **Arsenal**: Infinite Pistol, `[S]` Shotgun (5-pellet spread), `[R]` Rocket Launcher (accelerating smoke-trail splash rockets), and `[L]` Laser Gun (fast piercing wave beam). Weapons and remaining ammo are preserved across respawns.
- **2-Stage Arcade Campaign**:
  - **Stage 1-1 (Subterranean Sector)**: Wave combat arenas, `ShieldTrooper`, `SpiderDrone`, `MechWalker` mini-boss, rescuable `AllyNpc` operatives, 1UP crates, and the armored **TERRA-DREADNOUGHT MK-IV** boss.
  - **Stage 2 (Molten Core)**: Volcanic platforms, lava hazards, thermal troopers, and the **MAGMA-CRUSHER "VULCAN-02"** final boss with hydraulic pincer claw, leading into the Victory / Epilogue sequence and persistent High Score leaderboard.
- **Desktop & Mobile Ready (PWA)**: Full keyboard/mouse support plus responsive multi-touch mobile controls (floating left thumbstick + 3 selectable right-side control schemes, dedicated Bomb and Fullscreen buttons, and a Stage 1 Practice mode), installable offline-capable PWA, pause menu, and Web Audio API procedural 16-bit SFX + BGM with split mute controls.

## Controls
| Key | Action |
| --- | --- |
| `A / D` or `← / →` | Move |
| `W` or `↑` | Aim Up (grounded or mid-air) |
| `S` or `↓` | Crouch (grounded) / Aim Down (airborne) |
| `Space` or `K` | Jump (`S + Space` or double-tap `S` drops through one-way platforms) |
| `J` or `Left Click` | Shoot |
| `L` | Throw Grenade |
| `P` or `Esc` | Pause |
| `M` | Mute / Unmute Audio |
| `Enter` or `R` | Confirm / Restart from `GAME OVER` / `MISSION COMPLETE!` |

## Mobile & PWA
- **Touch Controls**: On touch devices, touch and drag anywhere on the left half during gameplay to summon the floating 8-direction thumbstick (hidden while idle; up aims up), and use the top-right `BOMB` button for grenades. Choose between 3 right-side control schemes from **CONTROLES** on the title screen or live from the touch **PAUSED** menu (`CONTROLES: <scheme>`, persisted in `localStorage`):
  - **BOTÓN + TOQUE** *(default)*: dedicated hold-to-jump `JUMP` button bottom-right (hold longer for a higher jump) + tap or hold anywhere else on the right half to fire.
  - **GESTOS**: tap or hold anywhere on the right half to fire, swipe up to jump.
  - **CLÁSICO**: dedicated `JUMP` and `FIRE` arcade buttons bottom-right (right-half empty taps do nothing).
- **Practice Mode (`PROBAR`)**: Accessible from **CONTROLES** on touch devices to test schemes on Stage 1 without losing lives, reaching game over, progressing stages, or affecting the saved High Score. Pause and tap `SALIR` to return to **CONTROLES**.
- **Install as an App**:
  - **Android (Chrome)**: Open the game, tap the browser menu (`⋮`), and select **Install app** (or accept the install banner).
  - **iOS (Safari)**: Open the game, tap the **Share** button, and select **Add to Home Screen**.
- **Offline Play**: After the first load, the service worker precaches the app bundle and all game assets so you can launch and play offline. Local high scores persist in `localStorage`.

## Development
Requires **Node.js >= 22.18** (see `.nvmrc`).

```bash
npm install
npm run dev               # Start Vite dev server (enables DEV-only shortcuts: F2 Stage 2, F3 Boss Arena, ?stage=2)
npm run typecheck         # TypeScript check (tsc --noEmit)
npm test                  # Deterministic unit tests (pause clock & boss timing)
npm run build             # Typecheck + production bundle into dist/
npm run test:e2e          # Build + preview + Playwright E2E smoke & prod-guard suite
npm run assets:resize     # Process raw sheets from art-src/ & normalize public/assets/ via Python (Pillow)
```

Raw high-res Nacho sprite sheets (`nacho_*_raw.png`, `nacho_shoot_up.png`) live in `art-src/` outside `public/` so they are not shipped in production builds. Debug shortcuts (`F2`, `F3`, `/?stage=2`) are active only in `npm run dev` (`import.meta.env.DEV`) and are ignored in production builds.

## Roadmap
See [ROADMAP.md](./ROADMAP.md) for planned gameplay, content, and arcade polish additions.
