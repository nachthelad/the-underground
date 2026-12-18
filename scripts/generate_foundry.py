"""Native 16-bit Neo Geo metalwork, volcanic foundry props, and Vulcan-02 sheets."""
from math import cos, hypot, pi, sin
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw, ImageFilter

ASSETS = Path(__file__).resolve().parents[1] / "public" / "assets"
OUT = ASSETS / "foundry"
OUT.mkdir(parents=True, exist_ok=True)
NEAREST = Image.Resampling.NEAREST

rng = Random(2042)

INK = "#12090e"
INK_RGBA = (18, 9, 14, 255)
IRON = (INK, "#231921", "#3e3139", "#65555b", "#9a8784", "#d9c8be")
BRONZE = (INK, "#3d1d1a", "#723624", "#ad582a", "#df8c42", "#ffd67a")
GOLD = (INK, "#4d2316", "#9a4714", "#dc7e18", "#ffc23a", "#fff2a2")
MAGMA = (INK, "#4a0f1c", "#981c1e", "#e4401c", "#ff8426", "#fff09c")
CRYO = (INK, "#0b2436", "#124c6b", "#1e83a8", "#5ad2eb", "#e2fdff")
WHITE = "#fff9dc"

im: Image.Image
d: ImageDraw.ImageDraw


def canvas(w: int, h: int) -> None:
    global im, d
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)


def save(name: str, image: Image.Image | None = None) -> None:
    target = image if image is not None else im
    target.save(OUT / f"{name}.png", format="PNG", optimize=True)
    print(f"[FOUNDRY] {name}.png {target.width}x{target.height}")


def silhouette(image: Image.Image) -> Image.Image:
    """Binary alpha + 1px dark-ink exterior keyline for crisp 16-bit silhouettes."""
    mask = image.getchannel("A").point(lambda a: 255 if a >= 128 else 0)
    outline = Image.new("RGBA", image.size, INK_RGBA)
    outline.putalpha(mask.filter(ImageFilter.MaxFilter(3)))
    clean = image.copy()
    clean.putalpha(mask)
    outline.alpha_composite(clean)
    return outline


def plate(x: int, y: int, w: int, h: int, p: tuple[str, ...] = IRON) -> None:
    r, b = x + w - 1, y + h - 1
    d.rectangle((x, y, r, b), p[2], INK)
    if w > 2 and h > 2:
        d.line((x + 1, b - 1, x + 1, y + 1, r - 1, y + 1), p[4])
        d.line((r - 1, y + 2, r - 1, b - 1, x + 1, b - 1), p[1])
    if w > 4 and h > 4:
        d.line((x + 2, y + 2, r - 2, y + 2), p[3])
        d.point((x + 1, y + 1), p[5])
        for _ in range(max(1, (w * h) // 58)):
            px = rng.randrange(x + 2, max(x + 3, r - 1))
            py = rng.randrange(y + 2, max(y + 3, b - 1))
            d.point((px, py), rng.choice([p[3], p[1], BRONZE[2]]))


def disk(x: int, y: int, r: int, c) -> None:
    d.ellipse((x - r, y - r, x + r, y + r), c)


def bolt(x: int, y: int, p: tuple[str, ...] = IRON) -> None:
    disk(x, y, 1, INK)
    d.point((x, y - 1), p[5])
    d.point((x, y), p[3])


def rim(x: int, y: int, r: int, p: tuple[str, ...]) -> None:
    for a, c in enumerate((INK, p[4], p[2], p[1], INK)):
        if a <= r:
            disk(x, y, r - a, c)
    if r >= 2:
        d.arc((x - r + 1, y - r + 1, x + r - 1, y + r - 1), 10, 120, p[1])


def stripe(x: int, y: int, w: int, h: int, p: tuple[str, ...] = GOLD) -> None:
    d.rectangle((x, y, x + w - 1, y + h - 1), INK)
    for j in range(h):
        for i in range(w):
            if (i + j) % 10 < 5:
                d.point((x + i, y + j), p[4 if j < 2 else 3 if j < h - 2 else 2])


def pipe(x: int, y: int, h: int, w: int = 12, p: tuple[str, ...] = BRONZE) -> None:
    plate(x, y, w, h, p)
    for a, c in [(2, 3), (3, 4), (4, 3), (w - 3, 1)]:
        if 1 <= a < w - 1:
            d.line((x + a, y + 1, x + a, y + h - 2), p[c])
    for j in range(y + 8, y + h - 6, 30):
        plate(x - 2, j, w + 4, 6, IRON)
        bolt(x + 1, j + 3)


def beacon(x: int, y: int, p: tuple[str, ...] = MAGMA) -> None:
    for r, c in [(4, INK), (3, p[2]), (2, p[4]), (1, p[5]), (0, WHITE)]:
        disk(x, y, r, c)


def generate_atmosphere() -> None:
    # Ordered-dithered radial light/heat glow (no blurry gradients)
    canvas(96, 96)
    px = im.load()
    for y in range(96):
        for x in range(96):
            dist = hypot(x - 47.5, y - 47.5) / 48.0
            if dist >= 1.0:
                continue
            k = (1.0 - dist) ** 1.45
            bayer = ((x & 1) * 2 + ((x ^ y) & 1)) / 4.0
            if k > 0.72:
                px[x, y] = (255, 244, 200, 210)
            elif k > 0.45:
                px[x, y] = (255, 196, 108, 160 if k - 0.45 > bayer * 0.27 else 110)
            elif k > 0.20:
                if k - 0.20 > bayer * 0.25:
                    px[x, y] = (255, 132, 48, 105)
            elif k > 0.06 and ((x ^ y) & 1) == 0 and (x & 1) == 0:
                px[x, y] = (228, 64, 28, 64)
    save("glow")

    # Seamless tileableX rising volcanic heat haze ribbon
    canvas(128, 48)
    px = im.load()
    for y in range(48):
        vert = (y / 47.0) ** 1.4
        for x in range(128):
            wave = 0.5 + 0.5 * sin(2 * pi * x / 32.0 + y * 0.17)
            wave2 = 0.5 + 0.5 * cos(2 * pi * x / 64.0 - y * 0.11)
            strength = vert * (0.45 + 0.55 * (0.6 * wave + 0.4 * wave2))
            if strength < 0.24:
                continue
            dither = ((x ^ y) & 1) == 0
            if strength > 0.72:
                px[x, y] = (255, 152, 54, 96 if dither else 64)
            elif strength > 0.46 and dither:
                px[x, y] = (236, 92, 34, 68)
            elif strength > 0.28 and ((x + y) % 3 == 0):
                px[x, y] = (196, 52, 24, 42)
    save("heat_haze")

    # Hanging industrial foundry cage lamp
    canvas(28, 58)
    for y in range(0, 38, 5):
        d.ellipse((12, y, 15, y + 6), outline=INK, width=2)
        d.point((12, y + 1), IRON[4])
    plate(9, 36, 10, 8, BRONZE)
    d.polygon([(0, 49), (7, 40), (20, 40), (27, 49)], IRON[2], INK)
    d.line((3, 47, 8, 41, 18, 41), IRON[4])
    plate(0, 47, 28, 5, BRONZE)
    d.rectangle((5, 51, 22, 56), MAGMA[3], INK)
    d.rectangle((7, 51, 20, 54), MAGMA[5])
    d.line((9, 52, 18, 52), WHITE)
    for x in (9, 14, 19):
        d.line((x, 51, x, 56), IRON[1])
    save("lamp")

    # Glowing ember/ash particle (6x6)
    canvas(6, 6)
    d.rectangle((1, 1, 4, 4), MAGMA[2], INK)
    d.rectangle((2, 2, 3, 3), MAGMA[4])
    d.point((2, 2), WHITE)
    save("ember")

    # Molten slag droplet (8x10)
    canvas(8, 10)
    d.polygon([(3, 0), (6, 5), (5, 9), (2, 9), (1, 5)], MAGMA[3], INK)
    d.polygon([(3, 2), (5, 6), (4, 8), (2, 6)], MAGMA[5])
    d.point((3, 6), WHITE)
    save("slag_drop")

    # Cryo frost vapor puff (28x20)
    canvas(28, 20)
    for _ in range(30):
        x = rng.randint(4, 23)
        y = rng.randint(4, 15)
        r = rng.randint(2, 4)
        c = rng.choice([(186, 245, 255, 165), (90, 210, 235, 130), (226, 253, 255, 185)])
        disk(x, y, r, c)
    save("cryo_mist")


def generate_structure() -> None:
    # Riveted cast-iron scaffold girder pillar (12x32, vertical-tileable)
    canvas(12, 32)
    for y in range(0, 32, 16):
        d.line((2, y, 9, y + 8, 2, y + 16), INK, 5)
        d.line((2, y, 9, y + 8, 2, y + 16), BRONZE[3], 2)
        d.line((3, y + 1, 9, y + 7), BRONZE[4], 1)
    for x in (0, 8):
        plate(x, -1, 4, 34, IRON)
        d.line((x + 1, 0, x + 1, 31), BRONZE[4] if x == 0 else IRON[3])
    for y in (4, 16, 28):
        d.point((1, y), MAGMA[4])
        d.point((9, y), IRON[5])
    save("post")

    # Solid bridge end-cap (16x12)
    canvas(16, 12)
    plate(0, 0, 16, 12, BRONZE)
    stripe(1, 4, 14, 5, GOLD)
    d.line((1, 0, 14, 0), MAGMA[5])
    for x in (3, 12):
        bolt(x, 6, BRONZE)
    save("cap")

    # Overhead foundry I-beam track (64x16, tileableX)
    canvas(64, 16)
    for x in range(0, 64, 16):
        d.line((x - 1, 13, x + 13, 2), INK, 5)
        d.line((x - 1, 13, x + 13, 2), BRONZE[2], 3)
        d.line((x - 1, 12, x + 12, 2), BRONZE[4], 1)
        bolt(x + 6, 8, BRONZE)
    for y in (0, 11):
        plate(-1, y, 66, 5, IRON)
    d.line((0, 1, 63, 1), BRONZE[5])
    save("rail")

    # Forged iron chain (8x16, vertical-tileable)
    canvas(8, 16)
    for y in (0, 8):
        d.ellipse((1, y - 1, 6, y + 7), outline=INK, width=3)
        d.arc((2, y, 5, y + 6), 100, 300, IRON[4])
        d.line((4, y + 4, 4, y + 10), BRONZE[4])
    save("chain")

    # Industrial blast furnace chimney / exhaust stack (76x150)
    canvas(76, 150)
    for x in (6, 54):
        pipe(x, 0, 150, 16, IRON)
    plate(12, 20, 52, 130, IRON)
    for y in (24, 68, 126):
        plate(4, y, 68, 10, BRONZE)
        for bx in (9, 65):
            bolt(bx, y + 5, BRONZE)
    # Glowing furnace exhaust grate
    d.rectangle((20, 84, 56, 120), MAGMA[1], INK)
    for y in range(87, 118, 2):
        col = MAGMA[4] if y > 100 else MAGMA[3]
        d.line((22, y, 54, y), col)
        if y > 108:
            d.line((26, y, 50, y), MAGMA[5])
    for gx in range(25, 54, 6):
        d.line((gx, 84, gx, 120), INK, 2)
        d.line((gx - 1, 85, gx - 1, 119), IRON[3], 1)
    # Upper pressure gauge + heat stripe
    stripe(16, 12, 44, 7, GOLD)
    rim(38, 48, 14, BRONZE)
    disk(38, 48, 9, "#e6cf9e")
    d.line((38, 48, 45, 42), MAGMA[3], 2)
    bolt(38, 48, IRON)
    save("chimney")

    # 16-bit volcanic armored bulkhead framing right wall of Vulcan's arena (36x210)
    canvas(36, 210)
    plate(0, 0, 36, 210, IRON)
    d.line((1, 0, 1, 209), BRONZE[4], 2)
    stripe(5, 4, 8, 202, GOLD)
    for y in range(12, 198, 28):
        plate(15, y, 19, 22, BRONZE)
        d.line((17, y + 10, 31, y + 10), INK, 2)
        d.line((17, y + 12, 31, y + 12), MAGMA[3], 1)
        bolt(18, y + 4, IRON)
        bolt(30, y + 4, IRON)
        bolt(18, y + 18, IRON)
        bolt(30, y + 18, IRON)
    beacon(24, 8, MAGMA)
    save("bulkhead")


def generate_interactive_props() -> None:
    # Upright hanging slag crucible (56x40)
    canvas(56, 40)
    # Molten brim glow
    d.ellipse((8, 2, 47, 15), MAGMA[3], INK)
    d.ellipse((12, 4, 43, 12), MAGMA[4])
    d.ellipse((17, 6, 38, 10), MAGMA[5])
    d.line((21, 7, 34, 7), WHITE)
    # Iron cauldron body
    d.polygon([(4, 9), (51, 9), (44, 37), (11, 37)], IRON[2], INK)
    d.polygon([(7, 11), (20, 11), (17, 35), (12, 35)], IRON[3])
    d.polygon([(38, 11), (48, 11), (43, 35), (36, 35)], IRON[1])
    plate(2, 8, 52, 6, BRONZE)
    plate(8, 22, 40, 6, BRONZE)
    stripe(12, 23, 32, 4, GOLD)
    plate(10, 34, 36, 5, IRON)
    # Trunnion brackets
    for tx in (0, 50):
        plate(tx, 14, 6, 10, IRON)
        bolt(tx + 3, 19, BRONZE)
    save("crucible")

    # Tipped crucible pouring slag downward (56x40)
    canvas(56, 40)
    # Tilted cauldron polygon spilling from lower-left lip
    d.polygon([(14, 4), (52, 14), (42, 36), (6, 26)], IRON[2], INK)
    d.polygon([(17, 7), (30, 10), (22, 28), (11, 24)], IRON[3])
    d.line((14, 4, 52, 14), BRONZE[4], 4)
    d.line((14, 4, 52, 14), INK, 1)
    d.line((10, 18, 46, 28), BRONZE[3], 4)
    # Molten lip spill
    d.polygon([(6, 11), (18, 7), (22, 18), (16, 39), (6, 39), (4, 24)], MAGMA[3], INK)
    d.polygon([(8, 13), (15, 11), (16, 38), (9, 38)], MAGMA[4])
    d.line((11, 14, 12, 38), MAGMA[5], 2)
    d.line((12, 16, 12, 36), WHITE, 1)
    for bx, by in ((16, 9), (38, 16), (44, 24)):
        bolt(bx, by, BRONZE)
    save("crucible_tipped")

    # Shootable crucible release latch (26x24)
    canvas(26, 24)
    plate(3, 0, 20, 18, IRON)
    stripe(4, 2, 18, 5, GOLD)
    for x in (5, 17):
        plate(x, 12, 4, 12, BRONZE)
    rim(13, 12, 9, MAGMA)
    disk(13, 12, 5, MAGMA[3])
    d.line((10, 10, 13, 13, 16, 10), WHITE, 2)
    d.point((13, 15), GOLD[5])
    save("crucible_latch")

    # Shootable Cryogenic Coolant Valve (intact & open, 48x64)
    for state in ("cryo_valve", "cryo_valve_open"):
        canvas(48, 64)
        # Base mounting pipe
        pipe(16, 24, 40, 16, IRON)
        plate(6, 52, 36, 12, IRON)
        for bx in (10, 38):
            bolt(bx, 58, CRYO)
        # Pressurized cyan cryo canister tank
        plate(8, 12, 32, 36, CRYO)
        d.line((12, 14, 12, 45), CRYO[5], 2)
        d.line((15, 14, 15, 45), CRYO[4], 1)
        stripe(9, 40, 30, 5, CRYO)
        # Top cap / pressure gauge
        plate(14, 4, 20, 9, IRON)
        if state == "cryo_valve":
            rim(24, 26, 11, IRON)
            rim(24, 26, 8, CRYO)
            for i in range(6):
                a = i * pi / 3
                d.line((24, 26, round(24 + 7 * cos(a)), round(26 + 7 * sin(a))), CRYO[4], 2)
            beacon(24, 26, CRYO)
            # Crisp snowflake / cryo diamond emblem at top
            d.polygon([(24, 0), (29, 5), (24, 10), (19, 5)], CRYO[4], INK)
            d.point((24, 5), WHITE)
        else:
            # Cracked venting frost nozzle
            disk(24, 26, 7, INK)
            for i in range(5):
                a = i * 2 * pi / 5 + 0.3
                d.line((24, 26, round(24 + 10 * cos(a)), round(26 + 10 * sin(a))), CRYO[5], 1)
            for fx, fy in ((14, 16), (32, 18), (18, 36), (30, 34)):
                d.rectangle((fx, fy, fx + 2, fy + 2), CRYO[5])
        save(state)

    # Optional destructible Thermal Condenser / Núcleo Térmico (38x38)
    canvas(38, 38)
    plate(2, 4, 34, 32, IRON)
    plate(0, 1, 38, 7, GOLD)
    stripe(3, 28, 32, 5, GOLD)
    # Glowing plasma core window
    d.rectangle((9, 10, 28, 26), MAGMA[1], INK)
    for y in range(12, 25, 3):
        d.line((11, y, 26, y), MAGMA[3], 2)
        d.line((13, y, 24, y), MAGMA[5], 1)
    disk(19, 18, 5, MAGMA[4])
    disk(19, 18, 3, MAGMA[5])
    d.point((19, 18), WHITE)
    # Protective vertical cage bars
    for bx in (13, 19, 25):
        d.line((bx, 10, bx, 26), INK, 1)
    for bx in (5, 32):
        bolt(bx, 18, GOLD)
    beacon(19, 4, GOLD)
    save("condenser")


def generate_fx_sheets() -> None:
    # 1. Animated molten lava surge wave (192x28, 4 frames of 48x28)
    fw, fh = 48, 28
    sheet = Image.new("RGBA", (fw * 4, fh), (0, 0, 0, 0))
    for f in range(4):
        canvas(fw, fh)
        phase = f * pi / 2
        for x in range(fw):
            crest = int(
                10
                + 5.0 * sin(2 * pi * x / 24.0 + phase)
                + 2.5 * cos(2 * pi * x / 12.0 - phase)
            )
            crest = max(3, min(19, crest))
            d.line((x, crest - 1, x, fh - 1), INK)
            d.line((x, crest, x, fh - 1), MAGMA[2])
            d.line((x, crest, x, min(fh - 1, crest + 6)), MAGMA[3])
            d.line((x, crest, x, min(fh - 1, crest + 3)), MAGMA[4])
            if (x + f * 3) % 4 < 2:
                d.point((x, crest + 1), MAGMA[5])
            if (x + f * 5) % 9 == 0 and crest < 12:
                d.rectangle((x - 1, crest - 3, x, crest - 2), MAGMA[4])
                d.point((x, crest - 3), WHITE)
        # Foam/ember pockets inside lower surge
        for i in range(6):
            bx = (i * 8 + f * 4) % (fw - 4) + 2
            by = fh - 4 - ((i + f) % 3) * 3
            d.line((bx, by, bx + 2, by), MAGMA[5])
        sheet.paste(im, (f * fw, 0))
    save("lava_surge", sheet)

    # 2. Animated molten slag pour stream (128x112, 4 frames of 32x112)
    fw, fh = 32, 112
    sheet = Image.new("RGBA", (fw * 4, fh), (0, 0, 0, 0))
    for f in range(4):
        canvas(fw, fh)
        for y in range(fh):
            sway = round(1.5 * sin(y * 0.14 - f * pi / 2))
            half = 10 + ((y // 8 + f) % 2)
            cx = 16 + sway
            d.line((cx - half - 1, y, cx + half + 1, y), INK)
            d.line((cx - half, y, cx + half, y), MAGMA[2])
            d.line((cx - half + 2, y, cx + half - 2, y), MAGMA[3])
            d.line((cx - half + 5, y, cx + half - 5, y), MAGMA[4])
            core_w = 3 if ((y + f * 7) % 14) < 8 else 2
            d.line((cx - core_w, y, cx + core_w, y), MAGMA[5])
            if (y + f * 9) % 16 < 5:
                d.line((cx - 1, y, cx + 1, y), WHITE)
            # Side droplets breaking off the stream
            if (y + f * 11) % 19 == 0:
                side = -1 if ((y // 19) % 2 == 0) else 1
                dx = cx + side * (half + 3)
                if 1 <= dx < fw - 1:
                    d.rectangle((dx - 1, y, dx, y + 1), MAGMA[4], INK)
        sheet.paste(im, (f * fw, 0))
    save("slag_pour", sheet)

    # 3. Animated magma geyser fireball (96x24, 4 frames of 24x24)
    fw, fh = 24, 24
    sheet = Image.new("RGBA", (fw * 4, fh), (0, 0, 0, 0))
    for f in range(4):
        canvas(fw, fh)
        # Trailing flame crown (points upward while rising; GameScene flipsY on descent)
        for i, (tx, len_y) in enumerate(((7, 19), (10, 22), (13, 21), (16, 18))):
            jitter = ((f + i) % 3) - 1
            d.polygon(
                [(tx - 2, 12), (tx + 2, 12), (tx + jitter, min(23, len_y + jitter))],
                MAGMA[3] if i % 2 == 0 else MAGMA[4],
                INK,
            )
        # Molten boulder core
        disk(12, 9, 8, INK)
        disk(12, 9, 7, MAGMA[2])
        disk(12, 9, 5, MAGMA[3])
        disk(12, 8, 4, MAGMA[4])
        disk(12, 8, 2 + (f % 2), MAGMA[5])
        d.point((11, 7), WHITE)
        d.point((12, 8), WHITE)
        # Dark volcanic slag crust flecks rotating slightly
        for ang_i in range(3):
            a = ang_i * 2 * pi / 3 + f * pi / 4
            cx = round(12 + 5 * cos(a))
            cy = round(9 + 5 * sin(a))
            d.point((cx, cy), IRON[1])
        sheet.paste(im, (f * fw, 0))
    save("magma_orb", sheet)


def generate_vulcan_sheets() -> None:
    """Build pixel-registered 16-frame Vulcan-02 hull sheet and 4-frame claw sheet."""
    base_path = ASSETS / "bosses" / "vulcan_02.png"
    base = Image.open(base_path).convert("RGBA")
    if base.size != (140, 132):
        raise ValueError(f"Expected vulcan_02.png at 140x132, got {base.size}")

    w, h = base.size  # 140x132
    # Core center in sprite coords: coreX = this.x + 10 -> 70 + 10 = 80; coreY = this.y - 61 -> 132 - 61 = 71
    core_cx, core_cy = 80, 71
    visor_box = (27, 32, 46, 46)
    vents_box = (92, 58, 122, 94)

    def make_breached(src: Image.Image) -> Image.Image:
        out = src.copy()
        draw = ImageDraw.Draw(out)
        # Jagged armor breach around the reactor ring with torn bronze lip
        breach_poly = [
            (59, 53), (68, 47), (79, 46), (90, 52), (96, 63),
            (94, 78), (86, 87), (73, 89), (62, 83), (57, 70),
        ]
        draw.line(breach_poly + breach_poly[:1], INK, 2)
        draw.line([(59, 53), (68, 47), (79, 46), (90, 52)], BRONZE[4], 1)
        # Exposed hot fractures radiating from the reactor housing
        cracks = [
            [(39, 64), (47, 67), (56, 63), (63, 68)],
            [(47, 81), (55, 79), (62, 82), (68, 79)],
            [(89, 50), (96, 45), (105, 48)],
            [(76, 90), (79, 98), (74, 105)],
            [(34, 34), (39, 38), (43, 36)],
        ]
        for pts in cracks:
            draw.line(pts, INK, 3)
            draw.line(pts, MAGMA[3], 1)
        # Torn chest breach cavity left of core revealing glowing plasma ribs & bent steel lip
        cavity = [(46, 60), (56, 58), (59, 68), (54, 76), (45, 72)]
        draw.polygon(cavity, MAGMA[1], INK)
        draw.line([(45, 60), (56, 57), (59, 68)], BRONZE[4], 1)
        for cy in (63, 68, 72):
            draw.line((48, cy, 56, cy - 1), MAGMA[3], 2)
            draw.line((50, cy, 55, cy - 1), MAGMA[5], 1)
        # Scorched crack on right shoulder pod side plating (keeping missile warheads visible)
        draw.polygon([(88, 16), (101, 19), (104, 28), (91, 26)], IRON[1], INK)
        draw.line([(88, 16), (101, 19)], BRONZE[4], 1)
        draw.line((91, 20, 100, 23), MAGMA[4], 1)
        return out

    breached_base = make_breached(base)
    sheet = Image.new("RGBA", (w * 16, h), (0, 0, 0, 0))

    # 8 poses x 2 banks (0..7 intact, 8..15 breached):
    # 0-3: idle pulse | 4-5: charge flare | 6-7: firing overdrive
    for bank in range(2):
        src = breached_base if bank == 1 else base
        for pose in range(8):
            frame = src.copy()
            px = frame.load()
            is_charge = pose in (4, 5)
            is_fire = pose in (6, 7)
            flicker = pose % 2

            if pose < 4:
                core_boost = (0.86, 1.0, 1.18, 1.0)[pose]
            elif is_charge:
                core_boost = 1.38 if flicker == 0 else 1.58
            else:
                core_boost = 1.65 if flicker == 0 else 1.85

            if bank == 1:
                core_boost *= 1.14

            # 1. Pulse the fusion reactor core pixels in-place while preserving armor housing
            for y in range(core_cy - 18, core_cy + 19):
                for x in range(core_cx - 18, core_cx + 19):
                    r, g, b, a = px[x, y]
                    if a < 128:
                        continue
                    dist = hypot(x - core_cx, y - core_cy)
                    if dist > 17:
                        continue
                    # Only boost warm orange/red/gold reactor aperture pixels
                    if r > 120 and r > b * 1.35:
                        weight = max(0.0, min(1.0, (17.0 - dist) / 7.5))
                        f_mul = 1.0 + (core_boost - 1.0) * weight
                        nr = min(255, round(r * f_mul))
                        ng = min(255, round(g * (f_mul ** 1.12)))
                        nb = min(255, round(b * (f_mul ** 1.35) + (48 * weight if is_fire else 18 * weight if is_charge else 0)))
                        px[x, y] = (nr, ng, nb, a)

            # 2. Visor scan pulse
            v_boost = (0.85, 1.05, 1.25, 1.05, 1.35, 1.5, 1.55, 1.7)[pose]
            for y in range(visor_box[1], visor_box[3]):
                for x in range(visor_box[0], visor_box[2]):
                    r, g, b, a = px[x, y]
                    if a >= 128 and r > 130 and r > g * 1.2:
                        px[x, y] = (
                            min(255, round(r * v_boost)),
                            min(255, round(g * v_boost * 1.1)),
                            min(255, round(b * v_boost)),
                            a,
                        )

            # 3. Rear heat vents + bottom lava reflection shimmer
            for y in range(vents_box[1], vents_box[3]):
                for x in range(vents_box[0], vents_box[2]):
                    r, g, b, a = px[x, y]
                    if a >= 128 and r > 135 and r > b * 1.8:
                        mul = 1.25 if ((y // 4 + pose) % 2 == 0) else 0.84
                        if is_fire or is_charge:
                            mul *= 1.2
                        px[x, y] = (min(255, round(r * mul)), min(255, round(g * mul)), b, a)

            # Bottom skirt lava reflection (y = 122..131)
            for y in range(122, h):
                for x in range(w):
                    r, g, b, a = px[x, y]
                    if a >= 128 and r > 90:
                        wave = 1.18 if ((x // 5 + pose) % 2 == 0) else 0.88
                        px[x, y] = (min(255, round(r * wave)), min(255, round(g * wave)), b, a)

            draw = ImageDraw.Draw(frame)

            # 4. Charge & fire crisp pixel energy details on the core & missile pods
            if is_charge or is_fire:
                ring_r = 12 + flicker * 2
                draw.ellipse(
                    (core_cx - ring_r, core_cy - ring_r, core_cx + ring_r, core_cy + ring_r),
                    outline=MAGMA[5] if is_fire else MAGMA[4],
                    width=1,
                )
                # White-hot center star
                star = 5 if is_fire else 3
                draw.line((core_cx - star, core_cy, core_cx + star, core_cy), WHITE, 1)
                draw.line((core_cx, core_cy - star, core_cx, core_cy + star), WHITE, 1)
                # Shoulder pod armed LED glint
                for px_i, py_i in ((45, 18), (75, 15)):
                    draw.rectangle((px_i - 1, py_i - 1, px_i + 1, py_i + 1), MAGMA[5] if flicker else MAGMA[4])

            if bank == 1:
                # Breached Phase 2 active spark / magma fissure flicker
                spark_col = WHITE if flicker else MAGMA[5]
                draw.line((49, 64 + flicker * 2, 54, 62 + flicker), spark_col, 1)
                draw.line((79, 54, 83 + flicker, 51), MAGMA[5], 1)
                if flicker:
                    draw.point((39, 38), WHITE)

            # Subtle 1px mechanical recoil shift on fire frames
            if is_fire and flicker == 1:
                shifted = Image.new("RGBA", (w, h), (0, 0, 0, 0))
                shifted.paste(frame, (2, 0))
                frame = shifted

            final_frame = silhouette(frame)
            sheet.paste(final_frame, ((bank * 8 + pose) * w, 0))

    save("vulcan_sheet", sheet)

    # Animated 4-frame hydraulic pincer claw sheet (176x30, 4 frames of 44x30)
    claw_path = ASSETS / "bosses" / "vulcan_claw.png"
    claw_base = Image.open(claw_path).convert("RGBA")
    if claw_base.size != (44, 30):
        raise ValueError(f"Expected vulcan_claw.png at 44x30, got {claw_base.size}")

    cw, ch = claw_base.size
    claw_sheet = Image.new("RGBA", (cw * 4, ch), (0, 0, 0, 0))
    top_jaw = claw_base.crop((0, 0, 26, 15))
    bot_jaw = claw_base.crop((0, 15, 26, 30))
    wrist = claw_base.crop((24, 0, 44, 30))

    for f in range(4):
        cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        if f in (0, 1):
            # Idle resting pincer with subtle core pulse
            cell.alpha_composite(claw_base)
            if f == 1:
                cpx = cell.load()
                for y in range(10, 20):
                    for x in range(30, 40):
                        r, g, b, a = cpx[x, y]
                        if a >= 128 and r > 140:
                            cpx[x, y] = (min(255, round(r * 1.22)), min(255, round(g * 1.3)), b, a)
        elif f == 2:
            # Wide-open heated telegraph pose
            cell.alpha_composite(top_jaw, (0, 0))
            cell.alpha_composite(bot_jaw, (0, 15))
            # Shift outer tips apart by 2px for crisp articulated jaw spread
            spread = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
            spread.alpha_composite(top_jaw.rotate(10, NEAREST, expand=False), (-1, -1))
            spread.alpha_composite(bot_jaw.rotate(-10, NEAREST, expand=False), (-1, 16))
            spread.alpha_composite(wrist, (24, 0))
            cell = spread
            cd = ImageDraw.Draw(cell)
            for tx in (4, 9, 14):
                cd.point((tx, 8), WHITE)
                cd.point((tx, 21), WHITE)
            cd.ellipse((33, 12, 38, 17), MAGMA[5])
            cd.point((35, 14), WHITE)
        else:
            # Clamped molten-hot strike pose with glowing heated teeth
            clamp = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
            clamp.alpha_composite(top_jaw.rotate(-9, NEAREST, expand=False), (0, 3))
            clamp.alpha_composite(bot_jaw.rotate(9, NEAREST, expand=False), (0, 12))
            clamp.alpha_composite(wrist, (24, 0))
            cell = clamp
            cd = ImageDraw.Draw(cell)
            for idx, tx in enumerate((4, 8, 12, 16)):
                ty = 13 + (idx % 2) * 2
                cd.rectangle((tx, ty, tx + 1, ty + 1), MAGMA[5])
                if idx % 2 == 0:
                    cd.point((tx, ty), WHITE)
            cd.ellipse((32, 12, 38, 17), MAGMA[5])
            cd.point((35, 14), WHITE)

        claw_sheet.paste(silhouette(cell), (f * cw, 0))

    save("vulcan_claw_sheet", claw_sheet)


if __name__ == "__main__":
    generate_atmosphere()
    generate_structure()
    generate_interactive_props()
    generate_fx_sheets()
    generate_vulcan_sheets()
