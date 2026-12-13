# The Underground

Arcade 2D run-and-gun inspired by *Metal Slug*, built with **Vite + TypeScript + Phaser 3 (Arcade Physics)** at a crisp retro `480x270` (16:9) base resolution scaled with `pixelArt: true` and `Phaser.Scale.FIT`.

**Play live:** https://the-underground.nachthelad.com.ar/

## Playable Scope (Stage 1-1 — Complete Vertical Slice)
- **4-directional run-and-gun combat**: Left, Right, Up, and mid-air Down shooting, crouching hitbox reduction, coyote time + jump buffer, one-way catwalk drop-through, and parabolic grenades.
- **Arsenal**: Infinite Pistol, `[S]` Shotgun (5-pellet spread), `[R]` Rocket Launcher (accelerating smoke-trail splash rockets), and `[L]` Laser Gun (fast piercing beam). Weapons and remaining ammo are preserved across respawns.
- **Enemies & Allies**: `ShieldTrooper` (frontal riot shield blocking bullets, vulnerable to grenades/rockets/laser/flanks), `SpiderDrone` (sinusoidal hover + telegraphed aimed orbs), `MechWalker` (quadruped mini-boss with HP bar & chained explosions), and rescuable `AllyNpc` operatives dropping weapon pickups.
- **Wave Combat Zones & Procedural 16-bit Audio**: Camera-locked arenas with `GO ➔` prompts, Web Audio API retro SFX (no external audio assets), and `M` mute toggle.
- **Final Boss (`TERRA-DREADNOUGHT MK-IV`)**: Multi-pattern armored tunneling boss with cannon volleys, arcing mortar shells, telegraphed lower-deck plasma cutter beam, enraged Phase 2, reinforcement supply drops, Boss HP bar, and `MISSION COMPLETE!` score tally.

## Controls
| Key | Action |
| --- | --- |
| `A / D` or `← / →` | Move |
| `W` or `↑` | Aim Up |
| `S` or `↓` | Crouch (grounded) / Aim Down (airborne) |
| `Space` or `K` | Jump (`S + Space` drops through one-way platforms) |
| `J` or `Left Click` | Shoot |
| `L` | Throw Grenade |
| `M` | Mute / Unmute SFX |
| `Enter` or `R` | Restart from `GAME OVER` / `MISSION COMPLETE!` |

## Development
```bash
npm install
npm run dev
npm run build
```
