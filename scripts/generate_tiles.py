#!/usr/bin/env python3
"""
Genera los 7 assets PNG 16-bit Neo Geo de entorno en public/assets/tiles/:
  - stage1_ground.png   (64x32, tileable X)
  - stage1_platform.png (64x12, tileable X, con calados transparentes)
  - stage2_ground.png   (64x32, tileable X)
  - stage2_platform.png (64x12, tileable X, con calados transparentes)
  - stage2_lava.png     (64x32, tileable X)
  - crate.png           (24x24, RGBA)
  - crate_damaged.png   (24x24, RGBA)

Usa la paleta real de acero oxidado, rayas diagonales desgastadas, madera
envejecida y basalto/magma de stage1_mid.png y stage2_mid.png.
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image


ROOT_DIR = Path(__file__).resolve().parent.parent
TILES_DIR = ROOT_DIR / "public" / "assets" / "tiles"


def h2(x: int, y: int, seed: int = 0) -> int:
    """Hash determinista rápido 0..255 para textura pixel-art reproducible."""
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return (n ^ (n >> 16)) & 0xFF


def blend(c1: tuple[int, int, int], c2: tuple[int, int, int], t: float) -> tuple[int, int, int, int]:
    return (
        int(round(c1[0] + (c2[0] - c1[0]) * t)),
        int(round(c1[1] + (c2[1] - c1[1]) * t)),
        int(round(c1[2] + (c2[2] - c1[2]) * t)),
        255,
    )


def put(px, x: int, y: int, w: int, h: int, col: tuple[int, int, int, int]) -> None:
    if 0 <= x < w and 0 <= y < h:
        px[x, y] = col


def draw_rivet(px, x: int, y: int, w: int, h: int, hi, sh) -> None:
    put(px, x, y, w, h, hi)
    put(px, x + 1, y + 1, w, h, sh)


# ---------------------------------------------------------------------------
# 1. Stage 1 Ground (64x32, tileable X)
# ---------------------------------------------------------------------------


def make_stage1_ground() -> Image.Image:
    w, h = 64, 32
    im = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    px = im.load()

    OUTLINE = (18, 20, 24, 255)
    DECK_HI = (146, 156, 166, 255)
    DECK_MD = (96, 104, 114, 255)
    DECK_SH = (62, 68, 76, 255)
    RUST_HI = (138, 82, 46, 255)
    RUST_MD = (98, 56, 34, 255)
    RUST_SH = (66, 38, 26, 255)

    HAZ_Y_HI = (238, 190, 74, 255)
    HAZ_Y_MD = (204, 146, 36, 255)
    HAZ_Y_SH = (146, 98, 24, 255)
    HAZ_B_MD = (34, 36, 42, 255)
    HAZ_B_SH = (22, 24, 28, 255)

    CONC_HI = (84, 90, 98, 255)
    CONC_MD = (64, 69, 76, 255)
    CONC_SH = (46, 50, 56, 255)
    CONC_DK = (30, 33, 38, 255)

    # Row 0-2: Walkable riveted steel treadplate deck
    for x in range(w):
        n = h2(x, 0, 11)
        # Crisp bright metallic walkable lip with tread notches
        if x % 4 == 0:
            px[x, 0] = DECK_MD
        elif n > 215:
            px[x, 0] = RUST_HI
        else:
            px[x, 0] = DECK_HI

        # Row 1: diamond plate alternating sheen
        if (x % 4) in (1, 2):
            px[x, 1] = DECK_MD
        else:
            px[x, 1] = DECK_SH
        if h2(x, 1, 13) > 228:
            px[x, 1] = RUST_MD

        # Row 2: bevel shadow under treadplate
        px[x, 2] = OUTLINE if x % 8 == 0 else DECK_SH

    # Rows 3-7: Weathered diagonal hazard stripe beam (matches stage1_mid pillars!)
    for y in range(3, 8):
        for x in range(w):
            # 45-degree diagonal stripe, period 16px (tileable on 64px!)
            phase = (x + (y - 3)) % 16
            is_yellow = phase < 8
            n = h2(x, y, 27)
            if is_yellow:
                if y == 3:
                    col = HAZ_Y_HI
                elif y == 7:
                    col = HAZ_Y_SH
                else:
                    col = HAZ_Y_MD
                # Scratches & rust chips along painted yellow stripe
                if n > 224:
                    col = RUST_MD
                elif n < 24 and y in (4, 5, 6):
                    col = HAZ_Y_SH
            else:
                col = HAZ_B_MD if y in (3, 4) else HAZ_B_SH
                if n > 235:
                    col = RUST_SH
            px[x, y] = col

    # Row 8: Heavy structural shadow seam
    for x in range(w):
        px[x, 8] = OUTLINE

    # Rows 9-31: Two distinct 32px riveted steel/concrete bulkhead panels
    for y in range(9, h):
        for x in range(w):
            lx = x % 32
            panel_id = x // 32
            n = h2(x, y, 41)

            # Deep vertical joint between 32px panels
            if lx == 0:
                px[x, y] = OUTLINE
                continue
            if lx == 1:
                px[x, y] = CONC_HI if y > 11 else CONC_SH
                continue
            if lx == 31:
                px[x, y] = CONC_DK
                continue

            # Cast shadow beneath top hazard ledge
            if y == 9:
                px[x, y] = CONC_DK
                continue
            if y == 10:
                px[x, y] = CONC_SH
                continue

            # Base concrete/steel texture with subtle noise
            if n > 218:
                col = CONC_HI
            elif n < 52:
                col = CONC_SH
            else:
                col = CONC_MD

            # Bottom dark grime near bottom of screen
            if y >= 29:
                col = CONC_DK if n < 160 else CONC_SH
            elif y >= 27 and n < 110:
                col = CONC_SH

            # Rust streak dripping from top beam joints
            if lx in (4, 5, 26, 27) and y <= 17 and n > 130:
                col = RUST_MD if n > 190 else RUST_SH

            px[x, y] = col

            # Panel 0 (left 32px): Recessed industrial louver vent + bolted frame
            if panel_id == 0:
                if 6 <= lx <= 25 and 14 <= y <= 25:
                    if lx == 6 or y == 14:
                        px[x, y] = CONC_DK
                    elif lx == 25 or y == 25:
                        px[x, y] = CONC_HI
                    elif y in (17, 20, 23):
                        px[x, y] = OUTLINE
                    elif y in (16, 19, 22):
                        px[x, y] = CONC_SH
                    else:
                        px[x, y] = CONC_DK if (y in (18, 21, 24)) else CONC_MD

            # Panel 1 (right 32px): Heavy riveted armor inspection plate + diagonal weld/crack
            else:
                if 5 <= lx <= 26 and 13 <= y <= 26:
                    if lx == 5 or y == 13:
                        px[x, y] = CONC_HI
                    elif lx == 26 or y == 26:
                        px[x, y] = CONC_DK
                    elif lx == 6 or y == 14:
                        px[x, y] = CONC_MD
                    else:
                        # Subtle diagonal grime / brushed metal
                        if (lx + y) % 7 == 0 and n > 165:
                            px[x, y] = RUST_SH
                        elif n > 205:
                            px[x, y] = CONC_HI
                        elif n < 60:
                            px[x, y] = CONC_SH
                        else:
                            px[x, y] = CONC_MD
                # Crisp hairline structural crack on right plate
                if (lx, y) in ((16, 16), (17, 17), (17, 18), (18, 19), (19, 19), (20, 20), (16, 19)):
                    px[x, y] = OUTLINE

    # Rivets at panel corners
    for ox in (0, 32):
        for rx, ry in ((3, 11), (28, 11), (3, 27), (28, 27)):
            draw_rivet(px, ox + rx, ry, w, h, DECK_HI, OUTLINE)

    return im


# ---------------------------------------------------------------------------
# 2. Stage 1 Platform (64x12, tileable X, transparent truss cutouts)
# ---------------------------------------------------------------------------


def make_stage1_platform() -> Image.Image:
    w, h = 64, 12
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()

    OUTLINE = (18, 18, 22, 255)
    TOP_HI = (178, 190, 202, 255)
    TOP_MD = (120, 130, 142, 255)
    TOP_SH = (74, 82, 92, 255)
    AMBER = (214, 152, 42, 255)

    STEEL_HI = (118, 86, 62, 255)
    STEEL_MD = (88, 62, 46, 255)
    STEEL_SH = (56, 40, 32, 255)
    TRUSS_DK = (36, 28, 26, 255)

    # Rows 0-3: Walkable bright steel grating deck (high visual readability!)
    for x in range(w):
        lx = x % 16
        n = h2(x, 0, 71)
        # Row 0: crisp bright metallic walkable edge with grating notches
        if lx in (0, 8):
            px[x, 0] = TOP_MD
        elif lx in (1, 2):
            px[x, 0] = AMBER
        else:
            px[x, 0] = TOP_HI

        # Row 1: deck body
        px[x, 1] = TOP_MD if (x % 2 == 0) else TOP_SH
        if n > 220:
            px[x, 1] = STEEL_HI

        # Row 2: steel lip + rivets
        px[x, 2] = TOP_HI if lx in (4, 12) else TOP_SH
        # Row 3: dark shadow line under deck
        px[x, 3] = OUTLINE

    # Rows 4-9: Riveted vertical posts + X-braced rusty steel truss with transparent gaps
    for x in range(w):
        lx = x % 16
        for y in range(4, 10):
            ly = y - 4  # 0..5
            # Vertical support posts at lx = 0, 1, 15
            if lx == 0:
                px[x, y] = STEEL_HI if ly in (1, 4) else STEEL_MD
            elif lx == 1:
                px[x, y] = STEEL_SH
            elif lx == 15:
                px[x, y] = OUTLINE
            else:
                # Diagonal X-brace across lx = 2..14, ly = 0..5
                d1 = abs((lx - 2) - round(ly * 12 / 5))
                d2 = abs((14 - lx) - round(ly * 12 / 5))
                if d1 <= 1 or d2 <= 1:
                    if d1 == 0 or d2 == 0:
                        px[x, y] = STEEL_MD if h2(x, y, 77) > 90 else STEEL_HI
                    else:
                        px[x, y] = TRUSS_DK
                # Otherwise leave transparent so stage1_far/mid shows through!

    # Rows 10-11: Bottom rusted iron flange
    for x in range(w):
        lx = x % 16
        px[x, 10] = STEEL_HI if lx in (0, 8) else STEEL_SH
        px[x, 11] = OUTLINE

    return im


# ---------------------------------------------------------------------------
# 3. Stage 2 Volcanic Ground (64x32, tileable X)
# ---------------------------------------------------------------------------


def make_stage2_ground() -> Image.Image:
    w, h = 64, 32
    im = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    px = im.load()

    OUTLINE = (20, 10, 10, 255)
    DECK_HI = (176, 112, 74, 255)
    DECK_MD = (104, 62, 48, 255)
    DECK_SH = (62, 34, 28, 255)

    HAZ_O_HI = (250, 174, 52, 255)
    HAZ_O_MD = (224, 104, 24, 255)
    HAZ_O_SH = (148, 52, 16, 255)
    HAZ_B_MD = (38, 20, 18, 255)
    HAZ_B_SH = (22, 11, 10, 255)

    ROCK_HI = (82, 46, 40, 255)
    ROCK_MD = (56, 30, 27, 255)
    ROCK_SH = (38, 19, 18, 255)
    ROCK_DK = (24, 11, 11, 255)

    MAGMA_CORE = (254, 240, 138, 255)
    MAGMA_HOT = (249, 115, 22, 255)
    MAGMA_RED = (185, 28, 28, 255)

    # Rows 0-2: Hot forged volcanic iron plate deck
    for x in range(w):
        px[x, 0] = DECK_HI if (x % 4 != 0) else DECK_MD
        px[x, 1] = DECK_MD if (x % 2 == 0) else DECK_SH
        px[x, 2] = OUTLINE if (x % 8 == 0) else DECK_SH

    # Rows 3-7: Volcanic orange-gold diagonal hazard stripe
    for y in range(3, 8):
        for x in range(w):
            phase = (x + (y - 3)) % 16
            is_orange = phase < 8
            n = h2(x, y, 103)
            if is_orange:
                col = HAZ_O_HI if y == 3 else (HAZ_O_SH if y == 7 else HAZ_O_MD)
                if n > 226:
                    col = HAZ_B_MD
            else:
                col = HAZ_B_MD if y in (3, 4) else HAZ_B_SH
            px[x, y] = col

    # Row 8: Deep shadow
    for x in range(w):
        px[x, 8] = OUTLINE

    # Rows 9-31: Jagged volcanic basalt & riveted foundry plates with magma veins
    for y in range(9, h):
        for x in range(w):
            lx = x % 32
            n = h2(x, y, 111)
            if lx == 0:
                px[x, y] = OUTLINE
                continue
            if y == 9:
                px[x, y] = ROCK_DK
                continue

            # Faceted basalt rock clusters
            cell_v = h2(x // 4, y // 4, 119)
            if cell_v > 185:
                col = ROCK_HI if n > 90 else ROCK_MD
            elif cell_v < 70:
                col = ROCK_DK if n < 140 else ROCK_SH
            else:
                col = ROCK_MD if n > 110 else ROCK_SH

            if lx == 1 and y > 11:
                col = ROCK_HI
            elif lx == 31:
                col = ROCK_DK
            px[x, y] = col

    # Glowing magma fissures rising from bottom
    fissures = [
        [(14, 31), (14, 30), (15, 29), (15, 28), (16, 27), (16, 26), (15, 25), (15, 24), (16, 23)],
        [(46, 31), (47, 30), (47, 29), (46, 28), (45, 27), (45, 26), (46, 25), (46, 24), (47, 23), (47, 22)],
        [(28, 31), (28, 30), (27, 29), (27, 28)],
    ]
    for crack in fissures:
        for idx, (cx, cy) in enumerate(crack):
            # Red glow halo around fissure
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nx, ny = (cx + dx) % w, cy + dy
                if 9 <= ny < h:
                    px[nx, ny] = MAGMA_RED
        for idx, (cx, cy) in enumerate(crack):
            px[cx % w, cy] = MAGMA_CORE if idx < 3 else MAGMA_HOT

    # Foundry corner rivets
    for ox in (0, 32):
        for rx, ry in ((3, 11), (28, 11)):
            draw_rivet(px, ox + rx, ry, w, h, DECK_HI, OUTLINE)

    return im


# ---------------------------------------------------------------------------
# 4. Stage 2 Volcanic Platform (64x12, tileable X, transparent cutouts)
# ---------------------------------------------------------------------------


def make_stage2_platform() -> Image.Image:
    w, h = 64, 12
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()

    OUTLINE = (22, 10, 10, 255)
    TOP_HI = (250, 184, 118, 255)
    TOP_MD = (196, 106, 54, 255)
    TOP_SH = (114, 52, 34, 255)

    IRON_HI = (112, 58, 44, 255)
    IRON_MD = (74, 36, 30, 255)
    IRON_SH = (44, 20, 18, 255)
    GLOW_O = (234, 88, 12, 255)
    GLOW_R = (154, 42, 18, 255)

    # Rows 0-3: High-contrast heated copper/iron walkable deck
    for x in range(w):
        lx = x % 16
        px[x, 0] = TOP_MD if lx in (0, 8) else TOP_HI
        px[x, 1] = TOP_MD if (x % 2 == 0) else TOP_SH
        px[x, 2] = TOP_HI if lx in (4, 12) else IRON_HI
        px[x, 3] = OUTLINE

    # Rows 4-9: Forged foundry truss with transparent openings & warm bounce light
    for x in range(w):
        lx = x % 16
        for y in range(4, 10):
            ly = y - 4
            if lx == 0:
                px[x, y] = IRON_HI if ly in (1, 4) else IRON_MD
            elif lx == 1:
                px[x, y] = IRON_SH
            elif lx == 15:
                px[x, y] = OUTLINE
            else:
                d1 = abs((lx - 2) - round(ly * 12 / 5))
                d2 = abs((14 - lx) - round(ly * 12 / 5))
                if d1 <= 1 or d2 <= 1:
                    if ly == 5 and (d1 == 0 or d2 == 0):
                        px[x, y] = GLOW_R
                    elif d1 == 0 or d2 == 0:
                        px[x, y] = IRON_MD if h2(x, y, 131) > 100 else IRON_HI
                    else:
                        px[x, y] = IRON_SH

    # Rows 10-11: Bottom girder catching bright orange lava reflection
    for x in range(w):
        lx = x % 16
        px[x, 10] = GLOW_O if lx in (2, 3, 10, 11) else GLOW_R
        px[x, 11] = OUTLINE

    return im


# ---------------------------------------------------------------------------
# 5. Stage 2 Molten Lava Tile (64x32, tileable X)
# ---------------------------------------------------------------------------


def make_stage2_lava() -> Image.Image:
    w, h = 64, 32
    im = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    px = im.load()

    WHITE_HOT = (255, 251, 220, 255)
    YELLOW = (254, 240, 138, 255)
    ORANGE_HI = (251, 146, 60, 255)
    ORANGE = (234, 88, 12, 255)
    RED = (185, 28, 28, 255)
    DARK_RED = (127, 29, 29, 255)
    CRUST = (44, 16, 14, 255)

    for x in range(w):
        wave = int(round(math.sin(x * (2 * math.pi / 32)) * 1.4))
        for y in range(h):
            wy = y - wave
            n = h2(x, y, 151)
            if wy <= 1:
                col = WHITE_HOT if (x + y) % 5 != 0 else YELLOW
            elif wy <= 3:
                col = YELLOW if n > 95 else ORANGE_HI
            elif wy <= 6:
                col = ORANGE_HI if n > 110 else ORANGE
            elif wy <= 12:
                # Flowing magma bands
                band = math.sin((x * 0.22) + (y * 0.45))
                if band > 0.55:
                    col = ORANGE_HI
                elif band > -0.1:
                    col = ORANGE
                else:
                    col = RED
            elif wy <= 22:
                band = math.sin((x * 0.19) - (y * 0.35))
                if band > 0.65:
                    col = ORANGE
                elif band > -0.2:
                    col = RED
                else:
                    col = DARK_RED
            else:
                col = RED if n > 185 else DARK_RED
            px[x, y] = col

    # Floating irregular cooled volcanic crust blobs with hot rim
    crusts = [(12, 12, 4.5, 1.8), (42, 17, 5.5, 2.0), (55, 10, 3.5, 1.4), (25, 23, 5.0, 1.8)]
    for cx, cy, rx, ry in crusts:
        for y in range(max(4, int(cy - ry - 2)), min(h, int(cy + ry + 3))):
            for x in range(int(cx - rx - 2), int(cx + rx + 3)):
                tx = x % w
                dist = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
                jitter = (h2(tx, y, 163) - 128) / 420.0
                d = dist + jitter
                if d < 0.72:
                    px[tx, y] = CRUST
                elif d < 1.18:
                    px[tx, y] = ORANGE_HI if y <= cy else ORANGE

    # Bright rising magma bubbles
    for bx, by in ((6, 16), (29, 11), (48, 22), (18, 13)):
        px[bx % w, by] = YELLOW
        px[(bx + 1) % w, by] = ORANGE_HI

    return im


# ---------------------------------------------------------------------------
# 6. Destructible Military Supply Crates (24x24, healthy & damaged)
# ---------------------------------------------------------------------------


def make_crate(damaged: bool = False) -> Image.Image:
    w, h = 24, 24
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()

    OUTLINE = (22, 15, 12, 255)
    WOOD_HI = (214, 154, 86, 255)
    WOOD_LT = (182, 120, 58, 255)
    WOOD_MD = (146, 88, 40, 255)
    WOOD_SH = (104, 58, 26, 255)
    WOOD_DK = (64, 34, 16, 255)
    RAW_SPLINTER = (232, 184, 114, 255)

    METAL_HI = (158, 168, 178, 255)
    METAL_MD = (102, 110, 120, 255)
    METAL_SH = (58, 64, 72, 255)
    RUST = (118, 66, 36, 255)
    SCORCH = (36, 24, 20, 255)

    for y in range(h):
        for x in range(w):
            # 1px dark outer border (cut 1px corners slightly beveled)
            if (x in (0, w - 1) and y in (0, h - 1)):
                px[x, y] = (0, 0, 0, 0)
                continue
            if x in (0, w - 1) or y in (0, h - 1):
                px[x, y] = OUTLINE
                continue

            n = h2(x, y, 211 if not damaged else 223)

            # Outer beveled wooden frame (3px wide: 1..3 and 20..22)
            in_frame = x <= 3 or x >= w - 4 or y <= 3 or y >= h - 4
            if in_frame:
                if y == 1 or x == 1:
                    col = WOOD_HI if n > 70 else WOOD_LT
                elif y == h - 2 or x == w - 2:
                    col = WOOD_DK if n < 150 else WOOD_SH
                elif y == 3 or x == 3:
                    col = WOOD_SH
                elif y == h - 4 or x == w - 4:
                    col = WOOD_LT
                else:
                    col = WOOD_MD if n > 90 else WOOD_SH
                px[x, y] = col
                continue

            # Inner recessed planks (4..19)
            if y == 4 or x == 4:
                px[x, y] = WOOD_DK
                continue

            # Horizontal plank seams at y=9, y=14
            if y in (9, 14):
                px[x, y] = WOOD_DK
                continue
            if y in (10, 15):
                px[x, y] = WOOD_LT if n > 110 else WOOD_MD
                continue

            # Subtle horizontal wood grain
            grain = h2(x // 2, y, 233)
            if grain > 195:
                col = WOOD_LT
            elif grain < 65:
                col = WOOD_SH
            else:
                col = WOOD_MD

            # Diagonal X-bracing plank (width ~3px) with cast shadow
            d1 = abs(x - y)
            d2 = abs((w - 1 - x) - y)
            if d1 <= 1 or d2 <= 1:
                if (x - y) == -1 or ((w - 1 - x) - y) == -1:
                    col = WOOD_HI if n > 60 else WOOD_LT
                elif (x - y) == 1 or ((w - 1 - x) - y) == 1:
                    col = WOOD_SH
                else:
                    col = WOOD_LT if n > 100 else WOOD_MD
            elif (x - y) == 2 or ((w - 1 - x) - y) == 2:
                # 1px cast shadow right under the diagonal X-brace
                col = WOOD_DK

            px[x, y] = col

    # 4 Riveted steel corner brackets (5x5 L-shaped reinforced metal)
    corners = [(1, 1, 1, 1), (w - 2, 1, -1, 1), (1, h - 2, 1, -1), (w - 2, h - 2, -1, -1)]
    for cx, cy, sx, sy in corners:
        for dy in range(4):
            for dx in range(4):
                if dx == 3 and dy == 3:
                    continue
                tx, ty = cx + dx * sx, cy + dy * sy
                if dx == 0 or dy == 0:
                    col = METAL_HI if (sx == 1 and sy == 1) else METAL_MD
                elif dx == 2 and dy == 2:
                    col = METAL_SH
                else:
                    col = METAL_MD if h2(tx, ty, 241) > 55 else RUST
                px[tx, ty] = col
        # Dark rivet dot inside bracket
        px[cx + 1 * sx, cy + 1 * sy] = OUTLINE
        px[cx + 2 * sx, cy + 1 * sy] = METAL_HI

    # Subtle dark nail dots along mid-frame edges
    for nx, ny in ((11, 2), (12, 2), (11, 21), (12, 21), (2, 11), (21, 11)):
        px[nx, ny] = WOOD_DK

    if damaged:
        # Deep jagged cracks + broken plank hollow + raw wood splinters + bullet scorch
        cracks = [
            (7, 2), (8, 3), (8, 4), (9, 5), (10, 6), (11, 7), (11, 8),
            (12, 9), (12, 10), (13, 11), (13, 12), (14, 13), (15, 14),
            (15, 15), (16, 16), (17, 17), (17, 18), (18, 19), (18, 20),
            # Secondary branching crack
            (12, 11), (11, 12), (10, 13), (9, 13), (8, 14), (7, 15), (6, 16), (5, 17),
            # Hollow splinter hole at center impact
            (12, 12), (13, 10), (11, 11), (12, 13), (14, 12),
        ]
        # Chipped notch at top edge
        for tx, ty in ((7, 0), (8, 0), (8, 1)):
            px[tx, ty] = (0, 0, 0, 0)
        px[6, 1] = OUTLINE
        px[9, 1] = OUTLINE

        # Scorch halo around center impact
        for sy in range(8, 17):
            for sx in range(8, 17):
                if (sx - 12) ** 2 + (sy - 12) ** 2 <= 14 and h2(sx, sy, 251) > 130:
                    px[sx, sy] = SCORCH

        # Raw exposed wood splinter highlights bordering the cracks
        for cx, cy in cracks:
            for dx, dy in ((1, 0), (0, -1)):
                nx, ny = cx + dx, cy + dy
                if 2 <= nx < w - 2 and 2 <= ny < h - 2:
                    if px[nx, ny] != OUTLINE:
                        px[nx, ny] = RAW_SPLINTER

        # Deep black cracks on top
        for cx, cy in cracks:
            if 1 <= cx < w - 1 and 1 <= cy < h - 1:
                px[cx, cy] = OUTLINE

    return im


def make_vulcan_arm() -> Image.Image:
    """
    Brazo / pistón hidráulico metálico 16-bit tileable horizontalmente (32x12)
    con bisel de acero-bronce oxidado, anillos articulados con remaches y
    conducto central de plasma/calor naranja a juego con vulcan_02.png y vulcan_claw.png.
    """
    w, h = 32, 12
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()

    OUTLINE = (20, 14, 12, 255)
    IRON_HI = (144, 118, 96, 255)
    IRON_MD = (96, 74, 60, 255)
    IRON_SH = (58, 42, 34, 255)
    IRON_DK = (34, 24, 20, 255)
    RUST = (128, 66, 36, 255)
    GLOW_HI = (254, 215, 102, 255)
    GLOW_MD = (249, 115, 22, 255)
    GLOW_SH = (154, 52, 18, 255)

    for x in range(w):
        lx = x % 16
        is_collar = lx in (0, 1, 2, 14, 15)
        n = h2(x, 3, 307)

        if is_collar:
            # Heavy riveted steel joint ring (full height 0..11)
            for y in range(h):
                if y in (0, h - 1):
                    px[x, y] = OUTLINE
                elif y == 1:
                    px[x, y] = IRON_HI
                elif y == 2:
                    px[x, y] = IRON_MD if lx != 1 else IRON_HI
                elif y in (3, 8):
                    px[x, y] = OUTLINE if lx == 1 else IRON_MD
                elif y in (4, 7):
                    px[x, y] = IRON_HI if lx == 1 else IRON_SH
                elif y in (5, 6):
                    px[x, y] = GLOW_MD if lx in (0, 15) else IRON_SH
                elif y == 9:
                    px[x, y] = IRON_SH
                else:
                    px[x, y] = IRON_DK
        else:
            # Recessed hydraulic piston shaft (y = 1..10) with glowing center conduit
            px[x, 1] = OUTLINE
            px[x, 2] = IRON_HI if n > 70 else RUST
            px[x, 3] = IRON_MD
            px[x, 4] = IRON_DK
            px[x, 5] = GLOW_HI if (x % 4 in (1, 2)) else GLOW_MD
            px[x, 6] = GLOW_MD if (x % 2 == 0) else GLOW_SH
            px[x, 7] = IRON_DK
            px[x, 8] = IRON_SH
            px[x, 9] = IRON_DK
            px[x, 10] = OUTLINE

    return im


def make_pickup_1up() -> Image.Image:
    """
    Caja metálica arcade 16-bit de Vida Extra (24x24, anclada al borde inferior)
    con marco de acero remachado idéntico a pickups.png, placa verde esmeralda
    y emblema dorado/blanco '1UP' con brillo superior.
    """
    w, h = 24, 24
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()

    OUTLINE = (18, 16, 18, 255)
    STEEL_HI = (176, 182, 174, 255)
    STEEL_MD = (118, 122, 114, 255)
    STEEL_SH = (72, 74, 68, 255)
    STEEL_DK = (42, 44, 42, 255)

    EM_HI = (74, 222, 128, 255)
    EM_MD = (22, 163, 74, 255)
    EM_SH = (21, 128, 61, 255)
    EM_DK = (14, 78, 40, 255)

    TXT_HI = (255, 251, 214, 255)
    TXT_MD = (250, 204, 21, 255)
    TXT_SH = (180, 83, 9, 255)

    # Box occupies 20x20 centered in X (x=2..21) and bottom-anchored (y=4..23)
    x0, y0, bw, bh = 2, 4, 20, 20
    for ly in range(bh):
        for lx in range(bw):
            x, y = x0 + lx, y0 + ly
            if lx in (0, bw - 1) and ly in (0, bh - 1):
                continue
            if lx in (0, bw - 1) or ly in (0, bh - 1):
                px[x, y] = OUTLINE
                continue
            # 2px riveted steel frame
            if lx <= 2 or lx >= bw - 3 or ly <= 2 or ly >= bh - 3:
                if lx == 1 or ly == 1:
                    px[x, y] = STEEL_HI
                elif lx == bw - 2 or ly == bh - 2:
                    px[x, y] = STEEL_DK
                else:
                    px[x, y] = STEEL_MD if h2(x, y, 331) > 70 else STEEL_SH
                continue
            # Recessed emerald green medical/1UP plate (lx, ly in 3..16)
            if lx == 3 or ly == 3:
                px[x, y] = EM_DK
            elif ly == 4:
                px[x, y] = EM_HI
            elif ly >= bh - 5:
                px[x, y] = EM_SH
            else:
                px[x, y] = EM_MD

    # Corner steel brackets & rivets
    for rx, ry in ((x0 + 2, y0 + 2), (x0 + bw - 3, y0 + 2), (x0 + 2, y0 + bh - 3), (x0 + bw - 3, y0 + bh - 3)):
        px[rx, ry] = OUTLINE

    # Crisp 12x9 pixel emblem "1UP" centered inside plate (top-left at x=6, y=10)
    glyph = [
        ".##..#..#.###.",
        "###..#..#.#..#",
        "..#..#..#.#..#",
        "..#..#..#.###.",
        "..#..#..#.#...",
        "..#..#..#.#...",
        ".###..##..#...",
    ]
    gx0, gy0 = 5, 11
    # Drop shadow
    for r, row in enumerate(glyph):
        for c, ch in enumerate(row):
            if ch == "#":
                px[gx0 + c + 1, gy0 + r + 1] = OUTLINE
    # Main golden-white text
    for r, row in enumerate(glyph):
        for c, ch in enumerate(row):
            if ch == "#":
                col = TXT_HI if r <= 1 else (TXT_SH if r >= 5 else TXT_MD)
                px[gx0 + c, gy0 + r] = col

    return im


def main() -> None:
    TILES_DIR.mkdir(parents=True, exist_ok=True)
    bosses_dir = ROOT_DIR / "public" / "assets" / "bosses"
    sprites_dir = ROOT_DIR / "public" / "assets" / "sprites"
    bosses_dir.mkdir(parents=True, exist_ok=True)
    sprites_dir.mkdir(parents=True, exist_ok=True)

    outputs = [
        (TILES_DIR / "stage1_ground.png", make_stage1_ground()),
        (TILES_DIR / "stage1_platform.png", make_stage1_platform()),
        (TILES_DIR / "stage2_ground.png", make_stage2_ground()),
        (TILES_DIR / "stage2_platform.png", make_stage2_platform()),
        (TILES_DIR / "stage2_lava.png", make_stage2_lava()),
        (TILES_DIR / "crate.png", make_crate(False)),
        (TILES_DIR / "crate_damaged.png", make_crate(True)),
        (bosses_dir / "vulcan_arm.png", make_vulcan_arm()),
        (sprites_dir / "pickup_1up.png", make_pickup_1up()),
    ]
    for dst, img in outputs:
        img.save(dst, format="PNG", optimize=True)
        print(f"[GEN ] {dst.relative_to(ROOT_DIR / 'public' / 'assets').as_posix():<28} {img.width}x{img.height} {img.mode} ({dst.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
