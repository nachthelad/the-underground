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
- **Desktop & Mobile Ready**: Full keyboard/mouse support plus responsive multi-touch mobile controls (dedicated Jump, Shoot, Bomb, and Fullscreen buttons), pause menu, and Web Audio API procedural 16-bit SFX + BGM with split mute controls.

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

## Development
```bash
npm install
npm run dev
npm run build
npm run assets:resize   # Process & normalize spritesheets/assets via Python (Pillow)
```

## Roadmap
See [ROADMAP.md](./ROADMAP.md) for planned gameplay, content, and arcade polish additions.
