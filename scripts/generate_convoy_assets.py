#!/usr/bin/env python3
"""
Genera los assets 16-bit Neo Geo para Stage 3 (Armored Convoy) en public/assets/convoy/:
  - rail_main.png         (64x36, tileable X, RGBA): via principal con riel metalico, durmientes, balasto y viga viaducto
  - rail_upper.png        (64x18, tileable X, RGBA): via superior elevada con celosia metalica calada
  - fg_pillar.png         (96x270, RGBA): pilar/viga en primer plano para parallax de alta velocidad
  - parachute.png         (32x24, RGBA): paracaidas tactico para drops de suministros
  - board_arrow.png       (24x24, RGBA): flecha arcade para abordar/bajar entre vagones
  - jet_trooper_sheet.png (288x48, 6 frames de 48x48, RGBA): jet trooper animado (4 hover + 2 drop)
  - rifleman_leap.png     (192x64, 3 frames de 64x64, RGBA): despegue, salto en aire, aterrizaje
  - trooper_leap.png      (192x64, 3 frames de 64x64, RGBA): despegue, salto en aire, aterrizaje

Usa exclusivamente resampleo NEAREST y paleta industrial 16-bit consistente con generate_tiles.py.
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw

ROOT_DIR = Path(__file__).resolve().parent.parent
CONVOY_DIR = ROOT_DIR / "public" / "assets" / "convoy"
SPRITES_DIR = ROOT_DIR / "public" / "assets" / "sprites"


def h2(x: int, y: int, seed: int = 0) -> int:
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return (n ^ (n >> 16)) & 0xFF


def put(px, x: int, y: int, w: int, h: int, col: tuple[int, int, int, int]) -> None:
    if 0 <= x < w and 0 <= y < h:
        px[x, y] = col


# ---------------------------------------------------------------------------
# 1. Main Foreground Rail & Steel Viaduct Bed (64x36, tileable X)
# ---------------------------------------------------------------------------
def make_rail_main() -> Image.Image:
    w, h = 64, 36
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()

    OUTLINE = (14, 16, 22, 255)
    STEEL_HI = (196, 206, 214, 255)
    STEEL_MD = (132, 140, 148, 255)
    STEEL_SH = (76, 82, 92, 255)
    STEEL_DK = (42, 46, 56, 255)
    RUST_HI = (142, 86, 48, 255)
    RUST_MD = (96, 54, 32, 255)
    WOOD_HI = (144, 106, 72, 255)
    WOOD_MD = (102, 72, 46, 255)
    WOOD_SH = (64, 44, 28, 255)
    ROCK_HI = (94, 92, 96, 255)
    ROCK_MD = (64, 63, 70, 255)
    ROCK_SH = (40, 40, 48, 255)
    ROCK_DK = (22, 23, 30, 255)

    # Rows 0-3: Gleaming steel top rail (beveled 16-bit metallic rail)
    for x in range(w):
        n = h2(x, 0, 31)
        px[x, 0] = STEEL_HI if (x % 8 != 0 and n < 210) else STEEL_MD
        px[x, 1] = STEEL_MD if n < 200 else RUST_HI
        px[x, 2] = STEEL_SH if x % 16 != 0 else OUTLINE
        px[x, 3] = OUTLINE

    # Rows 4-11: Wooden sleepers (period 16px) + iron tie-plates + gravel ballast
    for y in range(4, 12):
        for x in range(w):
            local = x % 16
            n = h2(x, y, 71)
            if 2 <= local <= 9:
                # Weathered oak sleeper
                if y == 4:
                    col = STEEL_MD if local in (3, 8) else WOOD_HI
                elif y == 11:
                    col = OUTLINE
                elif local in (2, 9):
                    col = WOOD_SH
                else:
                    col = WOOD_HI if n > 190 else (WOOD_SH if n < 60 else WOOD_MD)
            else:
                # Crushed stone gravel ballast between sleepers
                if n > 205:
                    col = ROCK_HI
                elif n > 125:
                    col = ROCK_MD
                elif n > 55:
                    col = ROCK_SH
                else:
                    col = ROCK_DK
            px[x, y] = col

    # Rows 12-16: Lower steel flange I-beam with rivets & rust
    for y in range(12, 17):
        for x in range(w):
            n = h2(x, y, 97)
            if y == 12:
                col = STEEL_MD if n < 215 else RUST_HI
            elif y == 16:
                col = OUTLINE
            else:
                col = STEEL_SH if n < 195 else (RUST_MD if n > 225 else STEEL_DK)
            px[x, y] = col
    for rx in range(4, w, 8):
        put(px, rx, 13, w, h, STEEL_HI)
        put(px, rx + 1, 14, w, h, OUTLINE)

    # Rows 17-35: Riveted viaduct steel truss girder over cavern abyss
    for y in range(17, h):
        for x in range(w):
            # Dark shadow backdrop inside viaduct
            px[x, y] = (14, 17, 24, 235)

    # Vertical heavy girder columns every 32px
    for cx in (0, 32):
        for y in range(17, h):
            for dx in range(6):
                x = (cx + dx) % w
                if dx in (0, 5):
                    px[x, y] = OUTLINE
                elif dx == 1:
                    px[x, y] = STEEL_MD
                elif dx == 4:
                    px[x, y] = STEEL_DK
                else:
                    px[x, y] = STEEL_SH if h2(x, y, 131) < 210 else RUST_MD
        for ry in (20, 26, 32):
            put(px, cx + 2, ry, w, h, STEEL_HI)

    # Diagonal X-brace iron struts between columns
    for seg in (0, 32):
        for step in range(26):
            t = step / 25.0
            y1 = int(round(17 + t * 17))
            y2 = int(round(34 - t * 17))
            x = seg + 5 + step
            for dy in (-1, 0, 1):
                for yy in (y1 + dy, y2 + dy):
                    if 17 <= yy < h - 2 and 0 <= x < w:
                        px[x, yy] = STEEL_HI if dy == -1 else (OUTLINE if dy == 1 else STEEL_SH)

    # Bottom steel girder lip
    for x in range(w):
        px[x, h - 2] = STEEL_SH
        px[x, h - 1] = OUTLINE

    return im


# ---------------------------------------------------------------------------
# 2. Upper Parallel Convoy Trestle Rail (64x18, tileable X, RGBA cutouts)
# ---------------------------------------------------------------------------
def make_rail_upper() -> Image.Image:
    w, h = 64, 18
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()

    OUTLINE = (14, 16, 22, 255)
    STEEL_HI = (176, 162, 146, 255)
    STEEL_MD = (118, 108, 98, 255)
    STEEL_SH = (72, 66, 64, 255)
    STEEL_DK = (38, 36, 40, 255)
    WOOD_HI = (128, 94, 64, 255)
    WOOD_MD = (86, 62, 42, 255)

    # Top steel rail (rows 0-2)
    for x in range(w):
        px[x, 0] = STEEL_HI if x % 6 != 0 else STEEL_MD
        px[x, 1] = STEEL_MD
        px[x, 2] = OUTLINE

    # Sleepers (rows 3-6)
    for y in range(3, 7):
        for x in range(w):
            local = x % 16
            if 2 <= local <= 8:
                px[x, y] = WOOD_HI if y == 3 else (OUTLINE if y == 6 else WOOD_MD)
            elif y == 5:
                px[x, y] = STEEL_SH
            elif y == 6:
                px[x, y] = OUTLINE

    # Open diagonal iron lattice truss (rows 7-17) with transparent cutouts
    for x in range(w):
        px[x, 7] = STEEL_SH
        px[x, 16] = STEEL_SH
        px[x, 17] = OUTLINE

    for seg in (0, 32):
        # Vertical post
        for y in range(7, 17):
            put(px, seg, y, w, h, OUTLINE)
            put(px, seg + 1, y, w, h, STEEL_MD)
            put(px, seg + 2, y, w, h, STEEL_DK)
            put(px, seg + 3, y, w, h, OUTLINE)
        # Diagonal brace
        for i in range(28):
            t = i / 27.0
            ya = int(round(8 + t * 8))
            yb = int(round(15 - t * 7))
            x = seg + 3 + i
            put(px, x, ya, w, h, STEEL_MD)
            put(px, x, ya + 1, w, h, OUTLINE)
            put(px, x, yb, w, h, STEEL_SH)

    return im


# ---------------------------------------------------------------------------
# 3. Foreground Fast-Parallax Tunnel Girder Pillar (96x270, RGBA)
# ---------------------------------------------------------------------------
def make_fg_pillar() -> Image.Image:
    w, h = 96, 270
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()

    SIL_DK = (10, 12, 18, 210)
    SIL_MD = (22, 26, 36, 200)
    SIL_HI = (42, 48, 62, 195)
    RUST = (68, 42, 28, 190)

    # Vertical riveted I-beam at x=36..58
    for y in range(h):
        for x in range(36, 58):
            if x in (36, 57):
                px[x, y] = SIL_DK
            elif x in (37, 38):
                px[x, y] = SIL_HI
            elif x in (55, 56):
                px[x, y] = SIL_DK
            else:
                # Cutout lattice holes along center
                in_hole = (42 <= x <= 51) and ((y % 28) in range(6, 20))
                if not in_hole:
                    px[x, y] = SIL_MD if h2(x, y, 5) < 220 else RUST

    # Top overhead cross-bracket
    for y in range(0, 14):
        for x in range(12, 84):
            px[x, y] = SIL_DK if y in (0, 13) else (SIL_HI if y == 1 else SIL_MD)

    # Hanging cable curve across top
    for x in range(0, w):
        cy = int(round(14 + 14 * math.sin(math.pi * x / w)))
        put(px, x, cy, w, h, SIL_DK)
        put(px, x, cy + 1, w, h, SIL_MD)

    return im


# ---------------------------------------------------------------------------
# 4. Military Parachute for Supply Drops (32x24, RGBA)
# ---------------------------------------------------------------------------
def make_parachute() -> Image.Image:
    w, h = 32, 24
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)

    OUTLINE = (16, 20, 18, 255)
    CANOPY_HI = (146, 168, 118, 255)
    CANOPY_MD = (96, 118, 76, 255)
    CANOPY_SH = (62, 78, 50, 255)
    STRIPE = (218, 172, 68, 255)
    CORD = (180, 174, 152, 220)

    # Shroud lines converging to bottom center (16, 23)
    for sx in (3, 10, 21, 28):
        draw.line([(sx, 11), (16, 23)], fill=CORD, width=1)

    # Canopy dome
    draw.pieslice([2, 1, 29, 22], start=180, end=360, fill=CANOPY_MD, outline=OUTLINE)
    # Highlights and ribs
    draw.pieslice([6, 2, 25, 19], start=195, end=345, fill=CANOPY_HI)
    draw.rectangle([14, 2, 17, 10], fill=STRIPE)
    draw.line([(2, 11), (29, 11)], fill=OUTLINE)
    for rx in (9, 15, 22):
        draw.line([(rx, 3), (rx, 11)], fill=CANOPY_SH)

    return im


# ---------------------------------------------------------------------------
# 5. Arcade Boarding Arrow (24x24, RGBA)
# ---------------------------------------------------------------------------
def make_board_arrow() -> Image.Image:
    w, h = 24, 24
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)

    OUTLINE = (18, 14, 10, 255)
    GOLD_HI = (254, 240, 138, 255)
    GOLD_MD = (250, 204, 21, 255)
    GOLD_SH = (217, 119, 6, 255)

    # Upward chevron + shaft (can flipY for downward)
    poly = [(12, 2), (22, 12), (16, 12), (16, 21), (8, 21), (8, 12), (2, 12)]
    draw.polygon(poly, fill=GOLD_MD, outline=OUTLINE)
    draw.polygon([(12, 4), (19, 11), (14, 11), (14, 19), (10, 19), (10, 11), (5, 11)], fill=GOLD_HI)
    draw.line([(8, 20), (16, 20)], fill=GOLD_SH)
    return im


# ---------------------------------------------------------------------------
# 6. Animated Jet Trooper Spritesheet (288x48, 6 frames of 48x48)
# ---------------------------------------------------------------------------
def make_jet_trooper_sheet() -> Image.Image:
    src = Image.open(CONVOY_DIR / "jet_trooper.png").convert("RGBA")
    fw, fh = 48, 48
    sheet = Image.new("RGBA", (fw * 6, fh), (0, 0, 0, 0))

    # Frames 0-3: hover cycle (bob + animated dual thruster flame + visor glint)
    # Frames 4-5: bomb-drop dive tilt + boosted flame
    bob_offsets = [0, -1, -2, -1, 1, 2]
    angles = [0, -2, 0, 2, 10, 14]
    flame_lengths = [7, 11, 9, 13, 15, 17]

    for i in range(6):
        frame = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
        base = src.copy()
        if angles[i] != 0:
            base = base.rotate(angles[i], resample=Image.Resampling.NEAREST, expand=False)
        frame.paste(base, (0, bob_offsets[i]), base)

        draw = ImageDraw.Draw(frame)
        # Dual jetpack nozzle positions (right side of sprite facing left)
        fl = flame_lengths[i]
        ny = 25 + bob_offsets[i]
        for nx in (36, 40):
            # Outer orange-gold plume
            draw.polygon(
                [(nx - 1, ny), (nx + 1, ny), (nx + (i % 2), ny + fl)],
                fill=(251, 146, 60, 235),
            )
            # Inner bright cyan-white jet core
            draw.polygon(
                [(nx, ny), (nx + 1, ny), (nx, ny + max(3, fl // 2))],
                fill=(186, 230, 253, 255),
            )
            # Hot spark below exhaust
            if i % 2 == 0 and ny + fl + 2 < fh:
                draw.point((nx + 1, ny + fl + 2), fill=(254, 240, 138, 255))

        # Visor glint pulse on frames 1 & 4
        if i in (1, 4):
            draw.rectangle([16, 13 + bob_offsets[i], 19, 14 + bob_offsets[i]], fill=(254, 202, 202, 255))

        sheet.paste(frame, (i * fw, 0), frame)

    return sheet


# ---------------------------------------------------------------------------
# 7. Enemy Leap Spritesheets (192x64, 3 frames of 64x64) from real sheets
#    Frame 0: Takeoff crouch (compressed lower stance)
#    Frame 1: Mid-air tucked leap (elevated + forward lean + tucked boots)
#    Frame 2: Braced landing (low wide stance)
# ---------------------------------------------------------------------------
def make_enemy_leap_sheet(src_path: Path) -> Image.Image:
    src = Image.open(src_path).convert("RGBA")
    fw, fh = 64, 64
    # Use walk stride frame 2 (dynamic pose) and frame 4 (opposite stride)
    stride_a = src.crop((fw * 2, 0, fw * 3, fh))
    stride_b = src.crop((fw * 4, 0, fw * 5, fh))
    idle_f = src.crop((0, 0, fw, fh))

    out = Image.new("RGBA", (fw * 3, fh), (0, 0, 0, 0))

    # Frame 0: Takeoff crouch (squash slightly downward toward feet)
    f0_sq = idle_f.resize((fw, fh - 5), resample=Image.Resampling.NEAREST)
    f0 = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    f0.paste(f0_sq, (0, 5), f0_sq)
    out.paste(f0, (0, 0), f0)

    # Frame 1: Mid-air tucked leap (upper body tilted forward + legs tucked up 7px)
    upper = stride_a.crop((0, 0, fw, 42))
    legs = stride_b.crop((0, 42, fw, fh))
    f1 = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    f1.paste(legs, (2, 35), legs)
    f1.paste(upper, (0, -3), upper)
    f1 = f1.rotate(-8, resample=Image.Resampling.NEAREST, expand=False)
    out.paste(f1, (fw, 0), f1)

    # Frame 2: Braced landing (wide stride squashed 4px)
    f2_sq = stride_a.resize((fw, fh - 4), resample=Image.Resampling.NEAREST)
    f2 = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    f2.paste(f2_sq, (0, 4), f2_sq)
    out.paste(f2, (fw * 2, 0), f2)

    return out


def make_deck_fire() -> Image.Image:
    """Six pixel-art frames, with two independent tips and a hot ember bed."""
    width, height = 20, 26
    poses = [(10, 4, 15, 12), (12, 2, 16, 15), (13, 5, 14, 11),
             (11, 7, 15, 9), (8, 5, 18, 13), (9, 3, 17, 14)]
    out = Image.new("RGBA", (width * len(poses), height))
    for index, (tip, top, outer_tip, outer_top) in enumerate(poses):
        frame = Image.new("RGBA", (width, height))
        draw = ImageDraw.Draw(frame)
        draw.polygon(
            [(0, 25), (2, 21), (2, 15), (5, 10), (5, 17), (7, 15),
             (tip - 2, top + 6), (tip, top), (tip + 2, top + 7),
             (13, 16), (outer_tip, outer_top), (outer_tip + 1, 18),
             (19, 21), (19, 25)], fill="#461a16"
        )
        draw.polygon(
            [(1, 24), (3, 21), (3, 16), (5, 19), (8, 16),
             (tip, top + 3), (tip + 1, top + 9), (13, 18),
             (outer_tip, outer_top + 3), (16, 20), (18, 22), (18, 24)],
            fill="#cc3a19"
        )
        draw.polygon(
            [(3, 24), (6, 19), (8, 19), (tip, top + 9),
             (tip + 1, top + 13), (13, 21), (16, 18), (17, 24)], fill="#ff8525"
        )
        draw.polygon(
            [(5, 24), (8, 21), (tip, top + 13), (12, 22), (15, 24)], fill="#ffd25a"
        )
        draw.line([(7, 24), (13, 24)], fill="#fff0a8")
        draw.point((5 + index % 3, 12 - index % 3), fill="#f89a40")
        out.paste(frame, (index * width, 0))
    return out


def main() -> None:
    CONVOY_DIR.mkdir(parents=True, exist_ok=True)
    outputs = [
        ("rail_main.png", make_rail_main()),
        ("rail_upper.png", make_rail_upper()),
        ("fg_pillar.png", make_fg_pillar()),
        ("parachute.png", make_parachute()),
        ("board_arrow.png", make_board_arrow()),
        ("jet_trooper_sheet.png", make_jet_trooper_sheet()),
        ("rifleman_leap.png", make_enemy_leap_sheet(SPRITES_DIR / "rifleman.png")),
        ("trooper_leap.png", make_enemy_leap_sheet(SPRITES_DIR / "shield_trooper.png")),
        ("deck_fire.png", make_deck_fire()),
    ]
    for name, img in outputs:
        dst = CONVOY_DIR / name
        img.save(dst)
        print(f"[CONVOY]  {name:<24} {img.width}x{img.height} {img.mode}")


if __name__ == "__main__":
    main()
