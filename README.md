# The Underground

Arcade 2D run-and-gun inspired by *Metal Slug*, built with **Vite + TypeScript + Phaser 3 (Arcade Physics)** at a crisp retro `480x270` (16:9) base resolution scaled with `pixelArt: true` and `Phaser.Scale.FIT`.

**Play live:** https://the-underground.nachthelad.com.ar/

## Playable Features
- **Character Select & 16-bit Pixel Art**: Play as **Nacho Cheese** or **Ken Burgees**, with dedicated 20-frame per-weapon sprite sheets for movement, aiming, shooting, and melee, custom projectiles, muzzle flashes, Neo Geo–style tiles, destructible crates, supply cages, and crisp bitmap `PixelFont` typography.
- **4-Directional Run-and-Gun Combat**: Left, Right, Up (grounded & mid-air `jump_up`), and mid-air Down shooting, crouching hitbox reduction, coyote time + jump buffer, one-way catwalk drop-through, and parabolic grenades.
- **Arsenal**: Infinite Pistol, `[S]` Shotgun (5-pellet spread), `[R]` Rocket Launcher (accelerating smoke-trail splash rockets), and `[L]` Laser Gun (fast piercing wave beam). Weapons and remaining ammo are preserved across respawns.
- **5-Stage Arcade Campaign**
  - **Stage 1-1 (Subterranean Sector)**: Shoot pressure valves to scald enemies and break crane hooks to drop steel platforms. A direct hit stuns the `MechWalker`. Jump over its stomp and hit it while it vents for double damage. Break all five ammo caches for an extra life. When **TERRA-DREADNOUGHT MK-IV** sheds its armor, aim for its glowing reactor.
  - **Stage 2 (Molten Core)**: Volcanic platforms, lava hazards, thermal troopers, and the **MAGMA-CRUSHER "VULCAN-02"** boss with hydraulic pincer claw.
  - **Stage 3 (El Convoy)**: Ride a gold mine cart, fight beside an armored train, and dodge telegraphed bombs from jetpack troops. Jump toward a marked wagon to board and optionally rescue an operative. Attack the locomotive when its core opens; boarding is not required to win. A missed crossing returns you to your cart without a fall penalty.
  - **Stage 4 (Ciudad Sumergida)** brings your inventory and score from the train into a flooded city. Fight through Esclusa, Central, Acuario and Bombeo. Dive under crossfire, ride the tide to the upper decks, and watch for electric rays and floating mines. Destroy all four dynamos for an extra life. In Fosa Abisal, shoot into **Leviathan**’s open mouth for double damage.
  - **Stage 5-1 (Último Frente)** opens at the tunnel mouth above the flooded city. Push through trenches, an army camp, a windswept bridge and the bunker line. Destroy four fuel depots for an extra life. Move clear of marked mortar lanes even on upper platforms. Shells pass through to the ground. Dodge the rotating guns, duck under machine-gun bursts and shoot **Bastión 05** through its open loading hatch for double damage. The last tally includes time, credits, rescued allies and remaining lives.
- **Desktop & Mobile Ready (PWA)**: Full keyboard/mouse support plus responsive multi-touch mobile controls (floating left thumbstick + 3 selectable right-side control schemes, dedicated Bomb and Fullscreen buttons, and a Stage 1 Practice mode), installable offline-capable PWA, and pause menu.
- **Audio**: [34 combat effects mixed from ElevenLabs samples](docs/combat-audio.md), procedural fallback effects and 16-bit music, with separate SFX and music controls.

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

**Underwater controls** — Tap jump for one stroke or hold it to swim up. In gesture mode, swipe up once per stroke. Hold down while swimming to dive. When the HUD shows `[SONAR]`, press `L` or tap `BOMB` to spend one grenade on a pulse that damages nearby targets and clears enemy bullets. Above water the same button throws a grenade.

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
npm run dev               # Start Vite dev server, then open /?stage=4 for Ciudad Sumergida
npm run typecheck         # TypeScript check (tsc --noEmit)
npm test                  # Deterministic unit tests (pause clock & boss timing)
npm run build             # Typecheck + production bundle into dist/
npm run test:e2e          # Build + preview + Playwright E2E smoke & prod-guard suite
npm run assets:mine       # Regenerate the 33 Stage 1 PNGs with Python and Pillow
npm run assets:citadel    # Regenerate the 14 Stage 5 PNGs with Python and Pillow
npm run assets:abyss      # Regenerate the 13 Stage 4 PNGs with Python and Pillow
npm run assets:resize     # Process raw sheets from art-src/ and verify asset dimensions
```

Raw high-res Nacho sprite sheets (`nacho_*_raw.png`, `nacho_shoot_up.png`) live in `art-src/` outside `public/` so they are not shipped in production builds. In development, `F2` jumps to Stage 2, `F3` jumps to the current boss, `F4` jumps to the convoy and `F6` jumps from GameScene to Último Frente. Direct starts at `/?stage=2`, `/?stage=3`, `/?stage=4` and `/?stage=5` are also development-only. The `/?preview=convoy` shortcut works only in a build explicitly created with `VITE_CONVOY_PREVIEW=1`. Leave it unset for normal deployments.

The local ranking accepts `ST-5` and all previous codes. The checked-in Supabase constraint still only allows `ST-1` through `ST-4` and `CLEAR`. A server with that constraint cannot store an unfinished Stage 5 run.

## Roadmap
See [ROADMAP.md](./ROADMAP.md) for planned gameplay, content, and arcade polish additions.
