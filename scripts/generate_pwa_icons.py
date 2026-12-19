"""Generate 16-bit Neo Geo pixel-art PWA icons, favicons, and in-game emblem.

Outputs:
  - public/icons/icon-192.png           (192x192, opaque)
  - public/icons/icon-512.png           (512x512, opaque)
  - public/icons/icon-192-maskable.png  (192x192, opaque, 80% safe-zone)
  - public/icons/icon-512-maskable.png  (512x512, opaque, 80% safe-zone)
  - public/icons/apple-touch-icon.png   (180x180, opaque)
  - public/icons/favicon-32.png         (32x32, RGBA)
  - public/icons/favicon-48.png         (48x48, RGBA)
  - public/favicon.ico                  (16x16, 32x32, 48x48 multi-size ICO)
  - public/assets/ui/app_emblem.png     (48x48, RGBA transparent exterior)

All scaling strictly uses Image.Resampling.NEAREST to preserve crisp pixel art.
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ICONS_DIR = ROOT / "public" / "icons"
UI_DIR = ROOT / "public" / "assets" / "ui"
PUBLIC_DIR = ROOT / "public"
BUILD_DIR = ROOT / "build"

# 16-bit Neo Geo Subterranean Industrial Palette
INK = (8, 18, 31, 255)
BG_DEEP = (9, 11, 16, 255)
BG_SLATE = (14, 20, 32, 255)
BG_PLATE = (20, 29, 44, 255)
BG_LINE = (30, 42, 62, 255)

GLOW_DARK = (74, 23, 12, 255)
GLOW_MID = (138, 44, 16, 255)
GLOW_HOT = (214, 84, 22, 255)

STEEL_DARK = (24, 34, 52, 255)
STEEL_BASE = (42, 58, 82, 255)
STEEL_MID = (68, 89, 118, 255)
STEEL_HI = (116, 142, 174, 255)
STEEL_SPEC = (176, 198, 222, 255)

HAZ_DARK = (22, 24, 32, 255)
HAZ_AMBER = (234, 152, 18, 255)
HAZ_YELLOW = (250, 204, 21, 255)

DRILL_DARK = (32, 44, 64, 255)
DRILL_MID = (82, 102, 128, 255)
DRILL_HI = (158, 178, 202, 255)
DRILL_SPEC = (226, 236, 248, 255)

GOLD_SPEC = (255, 251, 220, 255)
GOLD_TOP = (254, 240, 138, 255)
GOLD_MID = (250, 204, 21, 255)
GOLD_LOW = (249, 115, 22, 255)
GOLD_DEEP = (174, 56, 14, 255)

CYAN_CORE = (56, 189, 248, 255)
SPARK_HI = (254, 249, 195, 255)
SPARK_MID = (251, 146, 60, 255)


def put(px, w: int, h: int, x: int, y: int, color: tuple[int, int, int, int]) -> None:
    if 0 <= x < w and 0 <= y < h:
        px[x, y] = color


def in_oct(x: int, y: int, x0: int, y0: int, x1: int, y1: int, cut: int) -> bool:
    if x < x0 or x > x1 or y < y0 or y > y1:
        return False
    dx_l = x - x0
    dx_r = x1 - x
    dy_t = y - y0
    dy_b = y1 - y
    if dx_l + dy_t < cut:
        return False
    if dx_r + dy_t < cut:
        return False
    if dx_l + dy_b < cut:
        return False
    if dx_r + dy_b < cut:
        return False
    return True


def oct_border_dist(x: int, y: int, x0: int, y0: int, x1: int, y1: int, cut: int) -> int:
    """Minimum Manhattan-like inward distance from the octagonal perimeter."""
    d_edges = min(x - x0, x1 - x, y - y0, y1 - y)
    d_diag = min(
        (x - x0) + (y - y0) - cut,
        (x1 - x) + (y - y0) - cut,
        (x - x0) + (y1 - y) - cut,
        (x1 - x) + (y1 - y) - cut,
    )
    return min(d_edges, d_diag)


def draw_rivet(px, w: int, h: int, cx: int, cy: int) -> None:
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            c = STEEL_DARK
            if dx == -1 and dy == -1:
                c = STEEL_SPEC
            elif dx <= 0 and dy <= 0:
                c = STEEL_HI
            elif dx == 1 and dy == 1:
                c = INK
            put(px, w, h, cx + dx, cy + dy, c)


def draw_backdrop(img: Image.Image, glow_radius: float) -> None:
    w, h = img.size
    px = img.load()
    cx = w / 2.0
    cy = h / 2.0 + 1.0

    for y in range(h):
        for x in range(w):
            # Dark industrial metal plate tiling with subtle seams
            base = BG_DEEP
            if (x % 16 == 0 or y % 16 == 0) and ((x + y) & 1) == 0:
                base = BG_PLATE
            elif ((x ^ y) & 3) == 0:
                base = BG_SLATE

            # Ordered-dithered molten subterranean radial glow (proper 2x2 Bayer matrix)
            dist = math.hypot(x - cx, y - cy)
            bayer = ((x & 1) * 2 + ((x ^ y) & 1))
            bayer_2x2 = (0, 2, 3, 1)[((y & 1) << 1) | (x & 1)]
            norm = dist / glow_radius
            if norm < 0.74:
                base = GLOW_MID if ((x + y) & 1) == 0 else GLOW_DARK
            elif norm < 0.90 and bayer_2x2 < 2:
                base = GLOW_DARK
            elif norm < 1.06 and bayer_2x2 == 0:
                base = BG_PLATE
            elif bayer == 0 and norm < 1.15:
                base = BG_SLATE

            px[x, y] = base

    # Subtle diagonal corner hazard brackets on outer bulkhead (nice for maskable bleed)
    for y in range(h):
        for x in range(w):
            if x == 1 or x == w - 2 or y == 1 or y == h - 2:
                if ((x + y) & 1) == 0:
                    px[x, y] = BG_LINE


def draw_emblem_core(
    img: Image.Image,
    *,
    x0: int,
    y0: int,
    x1: int,
    y1: int,
    cut: int,
) -> None:
    """Draw the 16-bit octagonal steel crest, hazard bars, drill, and gold U monogram."""
    w, h = img.size
    px = img.load()
    cx = (x0 + x1) // 2
    cy = (y0 + y1) // 2
    inner_x0, inner_y0 = x0 + 4, y0 + 4
    inner_x1, inner_y1 = x1 - 4, y1 - 4
    inner_cut = max(2, cut - 2)

    # 1. Octagonal outer armor shell with crisp 1px dark-ink keyline & directional bevel
    for y in range(y0 - 1, y1 + 2):
        for x in range(x0 - 1, x1 + 2):
            if in_oct(x, y, x0, y0, x1, y1, cut):
                d = oct_border_dist(x, y, x0, y0, x1, y1, cut)
                if d == 0:
                    put(px, w, h, x, y, INK)
                elif d == 1:
                    # Top-left bright bevel, bottom-right shadow bevel
                    if (x - cx) + (y - cy) < 0:
                        put(px, w, h, x, y, STEEL_SPEC if y < cy - 6 else STEEL_HI)
                    else:
                        put(px, w, h, x, y, STEEL_DARK)
                elif d == 2:
                    put(px, w, h, x, y, STEEL_MID if (x - cx) + (y - cy) < 4 else STEEL_BASE)
                else:
                    put(px, w, h, x, y, STEEL_BASE)
            elif in_oct(x, y, x0 - 1, y0 - 1, x1 + 1, y1 + 1, cut + 1):
                # Exterior 1px dark-ink drop shadow/outline
                if px[x, y][3] == 0:
                    put(px, w, h, x, y, INK)

    # 2. Inner recessed chamber + molten dithered core + hazard stripe bands
    band_h = max(4, (inner_y1 - inner_y0) // 9)
    top_band_y1 = inner_y0 + band_h
    bot_band_y0 = inner_y1 - band_h

    for y in range(inner_y0, inner_y1 + 1):
        for x in range(inner_x0, inner_x1 + 1):
            if not in_oct(x, y, inner_x0, inner_y0, inner_x1, inner_y1, inner_cut):
                continue
            d = oct_border_dist(x, y, inner_x0, inner_y0, inner_x1, inner_y1, inner_cut)
            if d == 0:
                put(px, w, h, x, y, INK)
                continue

            if y <= top_band_y1 or y >= bot_band_y0:
                # Diagonal hazard chevrons
                stripe = ((x + y) // 3) & 1
                if y == top_band_y1 or y == bot_band_y0:
                    put(px, w, h, x, y, INK)
                elif stripe == 0:
                    put(px, w, h, x, y, HAZ_YELLOW if y < cy else HAZ_AMBER)
                else:
                    put(px, w, h, x, y, HAZ_DARK)
            else:
                # Recessed subterranean forge cavity with radial molten dither
                dist = math.hypot(x - cx, (y - (cy + 2)) * 1.1)
                max_r = (inner_x1 - inner_x0) * 0.56
                ratio = dist / max(1.0, max_r)
                check = (x ^ y) & 1
                if ratio < 0.36:
                    c = GLOW_HOT if check == 0 else GLOW_MID
                elif ratio < 0.62:
                    c = GLOW_MID if check == 0 else GLOW_DARK
                elif ratio < 0.82:
                    c = GLOW_DARK if check == 0 else BG_SLATE
                else:
                    c = BG_DEEP if check == 0 else BG_SLATE
                put(px, w, h, x, y, c)

    # Corner steel rivets tucked cleanly inside the octagonal armor bezel
    rivet_x = cut + 2
    draw_rivet(px, w, h, x0 + rivet_x, y0 + 2)
    draw_rivet(px, w, h, x1 - rivet_x, y0 + 2)
    draw_rivet(px, w, h, x0 + rivet_x, y1 - 2)
    draw_rivet(px, w, h, x1 - rivet_x, y1 - 2)

    # 3. Industrial subterranean drill behind/below the "U"
    drill_top = top_band_y1 + 2
    drill_bot = bot_band_y0 - 2
    drill_span = drill_bot - drill_top
    collar_h = max(3, drill_span // 7)
    shaft_half_w = max(4, (inner_x1 - inner_x0) // 6)

    # Top drill chuck collar
    for y in range(drill_top, drill_top + collar_h + 1):
        for x in range(cx - shaft_half_w - 2, cx + shaft_half_w + 3):
            if (
                y == drill_top
                or y == drill_top + collar_h
                or x == cx - shaft_half_w - 2
                or x == cx + shaft_half_w + 2
            ):
                put(px, w, h, x, y, INK)
            elif x < cx - 1:
                put(px, w, h, x, y, DRILL_HI)
            elif x < cx + 2:
                put(px, w, h, x, y, DRILL_SPEC)
            else:
                put(px, w, h, x, y, DRILL_DARK)

    # Tapered helical auger cone piercing downward to a crisp pointed drill bit
    cone_top = drill_top + collar_h + 1
    cone_h = max(1, drill_bot - cone_top)
    for y in range(cone_top, drill_bot + 1):
        t = (y - cone_top) / cone_h
        # Keep broad flutes through the U interior, then sharpen cleanly to a tip
        if t < 0.68:
            half_w = max(2, int(round(shaft_half_w * (1.0 - t * 0.45))))
        else:
            tip_t = (t - 0.68) / 0.32
            half_w = max(0, int(round(shaft_half_w * 0.68 * (1.0 - tip_t))))
        for x in range(cx - half_w - 1, cx + half_w + 2):
            if x == cx - half_w - 1 or x == cx + half_w + 1 or (y == drill_bot and half_w == 0):
                put(px, w, h, x, y, INK)
            else:
                # Diagonal spiral auger flutes
                flute = (x + y * 2) % 6
                if t > 0.80:
                    # Superheated glowing drill tip
                    put(px, w, h, x, y, SPARK_HI if abs(x - cx) <= max(0, half_w - 1) else GOLD_LOW)
                elif flute == 0:
                    put(px, w, h, x, y, DRILL_SPEC if x <= cx else DRILL_HI)
                elif flute in (1, 2):
                    put(px, w, h, x, y, DRILL_HI if x <= cx else DRILL_MID)
                elif flute == 3:
                    put(px, w, h, x, y, DRILL_MID)
                else:
                    put(px, w, h, x, y, DRILL_DARK)
    put(px, w, h, cx, drill_bot, SPARK_HI)
    put(px, w, h, cx, drill_bot + 1, INK)

    # 4. Bold beveled Neo Geo "U" monogram centered in chamber
    # Compute pixel mask first so we can stamp a crisp 1px dark-ink outline around it
    u_w = max(18, int((inner_x1 - inner_x0) * 0.62))
    u_h = max(18, int((bot_band_y0 - top_band_y1) * 0.68))
    if u_w % 2 == 1:
        u_w += 1
    ux0 = cx - u_w // 2
    ux1 = ux0 + u_w - 1
    uy0 = top_band_y1 + max(4, (bot_band_y0 - top_band_y1 - u_h) // 2 - 1)
    uy1 = uy0 + u_h - 1
    stem = max(4, u_w // 4)
    base_h = max(4, u_h // 4)
    outer_cut = max(3, stem - 1)
    inner_u_cut = max(2, stem // 2)

    u_mask: set[tuple[int, int]] = set()
    for y in range(uy0, uy1 + 1):
        for x in range(ux0, ux1 + 1):
            # Outer bottom-corner chamfer
            if (x - ux0) + (uy1 - y) < outer_cut:
                continue
            if (ux1 - x) + (uy1 - y) < outer_cut:
                continue

            # Inner cutout
            ix0 = ux0 + stem
            ix1 = ux1 - stem
            iy1 = uy1 - base_h
            in_hole = ux0 + stem <= x <= ux1 - stem and y <= iy1
            if in_hole:
                # Keep small chamfered corner fill at bottom of inner hole
                if (x - ix0) + (iy1 - y) < inner_u_cut:
                    in_hole = False
                elif (ix1 - x) + (iy1 - y) < inner_u_cut:
                    in_hole = False
            if not in_hole:
                u_mask.add((x, y))

    # Stamp 1px dark-ink outline + subtle 2px drop shadow below "U"
    for x, y in u_mask:
        put(px, w, h, x, y + 2, INK)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if (x + dx, y + dy) not in u_mask:
                    put(px, w, h, x + dx, y + dy, INK)

    # Fill beveled metallic gold-to-orange gradient inside "U"
    for x, y in u_mask:
        t = (y - uy0) / max(1, uy1 - uy0)
        is_top_edge = (x, y - 1) not in u_mask
        is_left_edge = (x - 1, y) not in u_mask
        is_bot_edge = (x, y + 1) not in u_mask
        is_right_edge = (x + 1, y) not in u_mask

        if is_top_edge:
            c = GOLD_SPEC
        elif is_bot_edge:
            c = GOLD_DEEP
        elif is_left_edge and t < 0.65:
            c = GOLD_TOP
        elif is_right_edge and t > 0.35:
            c = GOLD_DEEP
        elif t < 0.28:
            c = GOLD_TOP
        elif t < 0.58:
            c = GOLD_MID
        elif t < 0.82:
            c = GOLD_LOW
        else:
            c = GOLD_DEEP
        put(px, w, h, x, y, c)

    # Subtle cyan energy core dot centered in the lower bar of the "U"
    core_y = uy1 - base_h // 2
    for dx in (-1, 0, 1):
        put(px, w, h, cx + dx, core_y, CYAN_CORE if dx == 0 else INK)

    # 5. Crisp pixel sparks flanking the heated drill tip & chamber
    sparks = [
        (cx - 5, drill_bot - 2, SPARK_HI),
        (cx + 5, drill_bot - 1, SPARK_MID),
        (cx - 7, drill_bot - 4, SPARK_MID),
        (cx + 7, drill_bot - 3, SPARK_HI),
        (inner_x0 + 4, top_band_y1 + 4, SPARK_MID),
        (inner_x1 - 4, top_band_y1 + 5, SPARK_HI),
    ]
    for sx, sy, sc in sparks:
        if in_oct(sx, sy, inner_x0 + 1, top_band_y1 + 1, inner_x1 - 1, bot_band_y0 - 1, inner_cut):
            if (sx, sy) not in u_mask:
                put(px, w, h, sx, sy, sc)


def render_standard_base() -> Image.Image:
    """64x64 opaque icon base for 'any' icons and apple-touch-icon."""
    img = Image.new("RGBA", (64, 64), BG_DEEP)
    draw_backdrop(img, glow_radius=30.0)
    draw_emblem_core(img, x0=5, y0=5, x1=58, y1=58, cut=11)
    return img.convert("RGB")


def render_maskable_base() -> Image.Image:
    """64x64 opaque icon base with emblem strictly inside Android's 80% safe zone."""
    img = Image.new("RGBA", (64, 64), BG_DEEP)
    draw_backdrop(img, glow_radius=28.0)

    # Outer industrial armor framing in bleed area (safe to clip by OS mask)
    px = img.load()
    for i in range(64):
        for b in (0, 1, 2, 61, 62, 63):
            stripe = ((i + b) // 4) & 1
            if b in (0, 63):
                px[i, b] = BG_SLATE
                px[b, i] = BG_SLATE
            elif stripe == 0 and (i < 14 or i > 49):
                px[i, b] = GLOW_DARK
                px[b, i] = GLOW_DARK

    # Emblem inside x/y 11..52 -> corners max distance ~21px <= 25.6px (80% safe circle)
    draw_emblem_core(img, x0=11, y0=11, x1=52, y1=52, cut=8)
    return img.convert("RGB")


def render_ui_emblem_48() -> Image.Image:
    """48x48 RGBA emblem with transparent exterior for in-canvas modal rendering."""
    img = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    draw_emblem_core(img, x0=2, y0=2, x1=45, y1=45, cut=9)
    return img


def render_favicon_32() -> Image.Image:
    """32x32 crisp RGBA favicon emblem."""
    img = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    draw_emblem_core(img, x0=1, y0=1, x1=30, y1=30, cut=6)
    return img


def main() -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    UI_DIR.mkdir(parents=True, exist_ok=True)

    std64 = render_standard_base()
    mask64 = render_maskable_base()
    emblem48 = render_ui_emblem_48()
    fav32 = render_favicon_32()

    # Standard 'any' icons (exact multiples of 64: 3x and 8x with NEAREST)
    std64.resize((192, 192), Image.Resampling.NEAREST).save(ICONS_DIR / "icon-192.png")
    std64.resize((512, 512), Image.Resampling.NEAREST).save(ICONS_DIR / "icon-512.png")

    # Maskable icons (exact multiples of 64: 3x and 8x with NEAREST)
    mask64.resize((192, 192), Image.Resampling.NEAREST).save(ICONS_DIR / "icon-192-maskable.png")
    mask64.resize((512, 512), Image.Resampling.NEAREST).save(ICONS_DIR / "icon-512-maskable.png")

    # Apple touch icon (180x180, opaque): center 176x176 crisp emblem or 180x180 NEAREST
    # Draw cleanly onto 180x180 opaque canvas using 3x of a 60x60 base to keep uniform pixels!
    apple60 = Image.new("RGBA", (60, 60), BG_DEEP)
    draw_backdrop(apple60, glow_radius=28.0)
    draw_emblem_core(apple60, x0=5, y0=5, x1=54, y1=54, cut=10)
    apple60.convert("RGB").resize((180, 180), Image.Resampling.NEAREST).save(
        ICONS_DIR / "apple-touch-icon.png"
    )

    # Favicons (32x32, 48x48, and multi-size ICO)
    fav32.save(ICONS_DIR / "favicon-32.png")
    emblem48.save(ICONS_DIR / "favicon-48.png")
    emblem48.save(
        PUBLIC_DIR / "favicon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48)],
    )

    # In-game UI emblem (48x48 RGBA)
    emblem48.save(UI_DIR / "app_emblem.png")

    # Desktop installer / Windows .exe icon (256x256 PNG + multi-size ICO, NEAREST)
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    desktop256 = std64.resize((256, 256), Image.Resampling.NEAREST)
    desktop256.save(BUILD_DIR / "icon.png")
    desktop256.save(
        BUILD_DIR / "icon.ico",
        format="ICO",
        sizes=[
            (16, 16),
            (24, 24),
            (32, 32),
            (48, 48),
            (64, 64),
            (128, 128),
            (256, 256),
        ],
    )

    print("Generated all 16-bit PWA icons, favicons, desktop icon.ico, and public/assets/ui/app_emblem.png.")


if __name__ == "__main__":
    main()
