#!/usr/bin/env python3
"""
Genera los assets 16-bit Neo Geo nativos para Stage 3 (Armored Convoy) en public/assets/convoy/:
  - rail_main.png           (64x36, tileable X, RGBA): via principal con riel metalico, durmientes, balasto y viga viaducto
  - rail_upper.png          (64x18, tileable X, RGBA): via superior elevada con celosia metalica calada
  - fg_pillar.png           (96x270, RGBA): pilar/viga en primer plano para parallax de alta velocidad
  - parachute.png           (32x24, RGBA): paracaidas tactico para drops de suministros
  - board_arrow.png         (24x24, RGBA): flecha arcade para abordar/bajar entre vagones
  - jet_trooper_sheet.png   (288x48, 6 frames de 48x48, RGBA): jet trooper animado (4 hover + 2 drop)
  - rifleman_leap.png       (192x64, 3 frames de 64x64, RGBA): despegue, salto en aire, aterrizaje
  - trooper_leap.png        (192x64, 3 frames de 64x64, RGBA): despegue, salto en aire, aterrizaje
  - deck_fire.png           (120x26, 6 frames de 20x26, RGBA): fuego incendiario sobre cubierta
  - glow.png                (96x96, RGBA): halo radial con dithering ordenado (sin blur)
  - tunnel_haze.png         (128x48, tileable X, RGBA): bruma atmosferica del tunel con dithering ordenado
  - tunnel_lamp.png         (28x54, RGBA): lampara industrial colgante del tunel ferroviario
  - gantry.png              (48x270, RGBA): portico estructural de acero en plano medio
  - semaphore.png           (128x64, 4 frames de 32x64, RGBA): semaforo ferroviario animado
  - steam_puff.png          (28x20, RGBA): bocanada de vapor presurizado con dithering ordenado
  - rail_spark.png          (6x6, RGBA): chispa metalica de riel 16-bit
  - fuel_drum.png           (24x28, RGBA): barril de combustible presurizado disparable
  - steam_valve.png         (36x44, RGBA): valvula de vapor presurizado (cerrada)
  - steam_valve_open.png    (36x44, RGBA): valvula de vapor abierta/ventando
  - signal_beacon.png       (128x36, 4 frames de 32x36, RGBA): baliza/repetidor de senal opcional (5 -> 1UP!)
  - player_cart_sheet.png   (580x25, 4 frames de 145x25, RGBA): carro del jugador con ruedas animadas
  - wagon_rescue_sheet.png  (380x17, 4 frames de 95x17, RGBA): vagon de rescate con ruedas y farol animado
  - wagon_guard_sheet.png   (380x14, 4 frames de 95x14, RGBA): vagon de escolta con ruedas animadas
  - locomotive_sheet.png    (3760x75, 16 frames de 235x75, RGBA): jefe ARMORED LOCOMOTIVE animado (Fase 1 + Fase 2 danada)
  - viaduct_arch.png        (160x168, tileable X, RGBA): arcos monumentales de viaducto subterraneo en plano lejano
  - bg_silo.png             (96x136, RGBA): silo/caldera industrial subterranea de fondo con rejilla luminosa
  - bg_train.png            (240x38, RGBA): tren de carga lejano circulando por el viaducto del abismo
  - exhaust_fan.png         (256x64, 4 frames de 64x64, RGBA): ventilador industrial gigante de tunel animado
  - winch_gear.png          (84x84, RGBA): engranaje gigante de traccion ferroviaria
  - light_shaft.png         (96x156, RGBA): haz de luz diagonal con dithering ordenado para lamparas de tunel
  - catenary_cable.png      (160x36, tileable X, RGBA): catenaria electrica colgante de alta tension
  - substation.png          (72x132, RGBA): subestacion/cabina de control ferroviario con consola y tubos de vapor

Usa exclusivamente resampleo NEAREST, contornos tinta oscura, dithering ordenado y keyline binario silhouette().
"""

from __future__ import annotations

import math
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw, ImageFilter

ROOT_DIR = Path(__file__).resolve().parent.parent
CONVOY_DIR = ROOT_DIR / "public" / "assets" / "convoy"
SPRITES_DIR = ROOT_DIR / "public" / "assets" / "sprites"

NEAREST = Image.Resampling.NEAREST
RNG = Random(3031)

INK = "#0e1018"
INK_RGBA = (14, 16, 24, 255)
STEEL = (INK, "#202634", "#3a4354", "#626f84", "#9aa6b8", "#dde4ee")
BRONZE = (INK, "#3b1f1a", "#6e3824", "#a85a2e", "#dc8d46", "#ffd57a")
GOLD = (INK, "#4a2414", "#984b14", "#dc8418", "#ffc43b", "#fff2a6")
CRIMSON = (INK, "#4a1018", "#961c22", "#dc3826", "#ff7c3a", "#ffe69c")
STEAM_CYAN = (INK, "#0f2c3c", "#195670", "#2c92b0", "#6edbf0", "#e6fdff")
WHITE = "#fff9e0"


def h2(x: int, y: int, seed: int = 0) -> int:
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return (n ^ (n >> 16)) & 0xFF


def put(px, x: int, y: int, w: int, h: int, col: tuple[int, int, int, int]) -> None:
    if 0 <= x < w and 0 <= y < h:
        px[x, y] = col


def silhouette(image: Image.Image) -> Image.Image:
    """Binary alpha + 1px dark-ink exterior keyline for crisp 16-bit silhouettes."""
    mask = image.getchannel("A").point(lambda a: 255 if a >= 128 else 0)
    outline = Image.new("RGBA", image.size, INK_RGBA)
    outline.putalpha(mask.filter(ImageFilter.MaxFilter(3)))
    clean = image.copy()
    clean.putalpha(mask)
    outline.alpha_composite(clean)
    return outline


def draw_plate(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    w: int,
    h: int,
    p: tuple[str, ...] = STEEL,
) -> None:
    r, b = x + w - 1, y + h - 1
    draw.rectangle((x, y, r, b), p[2], INK)
    if w > 2 and h > 2:
        draw.line((x + 1, b - 1, x + 1, y + 1, r - 1, y + 1), p[4])
        draw.line((r - 1, y + 2, r - 1, b - 1, x + 1, b - 1), p[1])
    if w > 4 and h > 4:
        draw.line((x + 2, y + 2, r - 2, y + 2), p[3])
        draw.point((x + 1, y + 1), p[5])


def draw_disk(draw: ImageDraw.ImageDraw, x: int, y: int, r: int, col) -> None:
    draw.ellipse((x - r, y - r, x + r, y + r), col)


def draw_bolt(draw: ImageDraw.ImageDraw, x: int, y: int, p: tuple[str, ...] = STEEL) -> None:
    draw_disk(draw, x, y, 1, INK)
    draw.point((x, y - 1), p[5])
    draw.point((x, y), p[3])


def draw_hazard(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    w: int,
    h: int,
    p: tuple[str, ...] = GOLD,
) -> None:
    draw.rectangle((x, y, x + w - 1, y + h - 1), INK)
    for j in range(h):
        for i in range(w):
            if (i + j) % 8 < 4:
                draw.point((x + i, y + j), p[4 if j < 2 else 3 if j < h - 1 else 2])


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

    for x in range(w):
        n = h2(x, 0, 31)
        px[x, 0] = STEEL_HI if (x % 8 != 0 and n < 210) else STEEL_MD
        px[x, 1] = STEEL_MD if n < 200 else RUST_HI
        px[x, 2] = STEEL_SH if x % 16 != 0 else OUTLINE
        px[x, 3] = OUTLINE

    for y in range(4, 12):
        for x in range(w):
            local = x % 16
            n = h2(x, y, 71)
            if 2 <= local <= 9:
                if y == 4:
                    col = STEEL_MD if local in (3, 8) else WOOD_HI
                elif y == 11:
                    col = OUTLINE
                elif local in (2, 9):
                    col = WOOD_SH
                else:
                    col = WOOD_HI if n > 190 else (WOOD_SH if n < 60 else WOOD_MD)
            else:
                if n > 205:
                    col = ROCK_HI
                elif n > 125:
                    col = ROCK_MD
                elif n > 55:
                    col = ROCK_SH
                else:
                    col = ROCK_DK
            px[x, y] = col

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

    for y in range(17, h):
        for x in range(w):
            px[x, y] = (14, 17, 24, 235)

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

    for x in range(w):
        px[x, 0] = STEEL_HI if x % 6 != 0 else STEEL_MD
        px[x, 1] = STEEL_MD
        px[x, 2] = OUTLINE

    for y in range(3, 7):
        for x in range(w):
            local = x % 16
            if 2 <= local <= 8:
                px[x, y] = WOOD_HI if y == 3 else (OUTLINE if y == 6 else WOOD_MD)
            elif y == 5:
                px[x, y] = STEEL_SH
            elif y == 6:
                px[x, y] = OUTLINE

    for x in range(w):
        px[x, 7] = STEEL_SH
        px[x, 16] = STEEL_SH
        px[x, 17] = OUTLINE

    for seg in (0, 32):
        for y in range(7, 17):
            put(px, seg, y, w, h, OUTLINE)
            put(px, seg + 1, y, w, h, STEEL_MD)
            put(px, seg + 2, y, w, h, STEEL_DK)
            put(px, seg + 3, y, w, h, OUTLINE)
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

    for y in range(h):
        for x in range(36, 58):
            if x in (36, 57):
                px[x, y] = SIL_DK
            elif x in (37, 38):
                px[x, y] = SIL_HI
            elif x in (55, 56):
                px[x, y] = SIL_DK
            else:
                in_hole = (42 <= x <= 51) and ((y % 28) in range(6, 20))
                if not in_hole:
                    px[x, y] = SIL_MD if h2(x, y, 5) < 220 else RUST

    for y in range(0, 14):
        for x in range(12, 84):
            px[x, y] = SIL_DK if y in (0, 13) else (SIL_HI if y == 1 else SIL_MD)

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

    for sx in (3, 10, 21, 28):
        draw.line([(sx, 11), (16, 23)], fill=CORD, width=1)

    draw.pieslice([2, 1, 29, 22], start=180, end=360, fill=CANOPY_MD, outline=OUTLINE)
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

    bob_offsets = [0, -1, -2, -1, 1, 2]
    angles = [0, -2, 0, 2, 10, 14]
    flame_lengths = [7, 11, 9, 13, 15, 17]

    for i in range(6):
        frame = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
        base = src.copy()
        if angles[i] != 0:
            base = base.rotate(angles[i], resample=NEAREST, expand=False)
        frame.paste(base, (0, bob_offsets[i]), base)

        draw = ImageDraw.Draw(frame)
        fl = flame_lengths[i]
        ny = 25 + bob_offsets[i]
        for nx in (36, 40):
            draw.polygon(
                [(nx - 1, ny), (nx + 1, ny), (nx + (i % 2), ny + fl)],
                fill=(251, 146, 60, 235),
            )
            draw.polygon(
                [(nx, ny), (nx + 1, ny), (nx, ny + max(3, fl // 2))],
                fill=(186, 230, 253, 255),
            )
            if i % 2 == 0 and ny + fl + 2 < fh:
                draw.point((nx + 1, ny + fl + 2), fill=(254, 240, 138, 255))

        if i in (1, 4):
            draw.rectangle([16, 13 + bob_offsets[i], 19, 14 + bob_offsets[i]], fill=(254, 202, 202, 255))

        sheet.paste(frame, (i * fw, 0), frame)

    return sheet


# ---------------------------------------------------------------------------
# 7. Enemy Leap Spritesheets (192x64, 3 frames of 64x64)
# ---------------------------------------------------------------------------
def make_enemy_leap_sheet(src_path: Path) -> Image.Image:
    src = Image.open(src_path).convert("RGBA")
    fw, fh = 64, 64
    stride_a = src.crop((fw * 2, 0, fw * 3, fh))
    stride_b = src.crop((fw * 4, 0, fw * 5, fh))
    idle_f = src.crop((0, 0, fw, fh))

    out = Image.new("RGBA", (fw * 3, fh), (0, 0, 0, 0))

    f0_sq = idle_f.resize((fw, fh - 5), resample=NEAREST)
    f0 = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    f0.paste(f0_sq, (0, 5), f0_sq)
    out.paste(f0, (0, 0), f0)

    upper = stride_a.crop((0, 0, fw, 42))
    legs = stride_b.crop((0, 42, fw, fh))
    f1 = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    f1.paste(legs, (2, 35), legs)
    f1.paste(upper, (0, -3), upper)
    f1 = f1.rotate(-8, resample=NEAREST, expand=False)
    out.paste(f1, (fw, 0), f1)

    f2_sq = stride_a.resize((fw, fh - 4), resample=NEAREST)
    f2 = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    f2.paste(f2_sq, (0, 4), f2_sq)
    out.paste(f2, (fw * 2, 0), f2)

    return out


# ---------------------------------------------------------------------------
# 8. Deck Fire (120x26, 6 frames of 20x26)
# ---------------------------------------------------------------------------
def make_deck_fire() -> Image.Image:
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


# ---------------------------------------------------------------------------
# 9. Native 16-Bit Tunnel Atmosphere: Glow, Haze, Lamp, Gantry, Semaphore, Steam, Spark
# ---------------------------------------------------------------------------
def make_glow() -> Image.Image:
    """Ordered-dithered radial light halo (96x96, neutral warm white for crisp tinting)."""
    im = Image.new("RGBA", (96, 96), (0, 0, 0, 0))
    px = im.load()
    for y in range(96):
        for x in range(96):
            dist = math.hypot(x - 47.5, y - 47.5) / 48.0
            if dist >= 1.0:
                continue
            k = (1.0 - dist) ** 1.45
            bayer = ((x & 1) * 2 + ((x ^ y) & 1)) / 4.0
            if k > 0.72:
                px[x, y] = (255, 250, 232, 210)
            elif k > 0.45:
                px[x, y] = (255, 236, 198, 160 if k - 0.45 > bayer * 0.27 else 110)
            elif k > 0.20:
                if k - 0.20 > bayer * 0.25:
                    px[x, y] = (255, 218, 168, 102)
            elif k > 0.06 and ((x ^ y) & 1) == 0 and (x & 1) == 0:
                px[x, y] = (240, 196, 146, 58)
    return im


def make_tunnel_haze() -> Image.Image:
    """Seamless tileableX ordered-dithered tunnel depth/heat haze ribbon (128x48)."""
    im = Image.new("RGBA", (128, 48), (0, 0, 0, 0))
    px = im.load()
    for y in range(48):
        vert = (y / 47.0) ** 1.35
        for x in range(128):
            w1 = 0.5 + 0.5 * math.sin(2 * math.pi * x / 32.0 + y * 0.14)
            w2 = 0.5 + 0.5 * math.cos(2 * math.pi * x / 64.0 - y * 0.09)
            strength = vert * (0.42 + 0.58 * (0.65 * w1 + 0.35 * w2))
            if strength < 0.22:
                continue
            dither = ((x ^ y) & 1) == 0
            if strength > 0.72:
                px[x, y] = (232, 236, 245, 92 if dither else 58)
            elif strength > 0.46 and dither:
                px[x, y] = (206, 214, 228, 64)
            elif strength > 0.26 and ((x + y) % 3 == 0):
                px[x, y] = (176, 188, 208, 42)
    return im


def make_tunnel_lamp() -> Image.Image:
    """Swaying industrial railway tunnel cage lamp (28x54)."""
    im = Image.new("RGBA", (28, 54), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Chain links down from ceiling
    for y in range(0, 34, 5):
        d.ellipse((12, y, 15, y + 6), outline=INK, width=2)
        d.point((12, y + 1), STEEL[4])
    # Mounting socket & hood
    draw_plate(d, 9, 32, 10, 7, BRONZE)
    d.polygon([(1, 45), (8, 37), (19, 37), (26, 45)], STEEL[2], INK)
    d.line((3, 44, 8, 38, 18, 38), STEEL[4])
    draw_plate(d, 0, 43, 28, 5, STEEL)
    # Glass bulb & protective iron cage
    d.rectangle((5, 47, 22, 52), GOLD[3], INK)
    d.rectangle((7, 47, 20, 50), GOLD[5])
    d.line((9, 48, 18, 48), WHITE)
    for cx in (9, 14, 19):
        d.line((cx, 47, cx, 52), STEEL[1])
    return silhouette(im)


def make_gantry() -> Image.Image:
    """Midground riveted steel railway tunnel gantry column & catenary arch (48x270)."""
    im = Image.new("RGBA", (48, 270), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # Top overhead catenary beam
    draw_plate(d, 0, 0, 48, 16, STEEL)
    draw_hazard(d, 2, 11, 44, 4, GOLD)
    for rx in (4, 14, 24, 34, 43):
        draw_bolt(d, rx, 5, STEEL)

    # Twin diagonal overhead knee braces
    for side in (-1, 1):
        cx0 = 24 + side * 6
        cx1 = 24 + side * 22
        d.line((cx0, 42, cx1, 16), INK, 6)
        d.line((cx0, 42, cx1, 16), STEEL[2], 3)
        d.line((cx0 - side, 40, cx1 - side, 17), STEEL[4], 1)

    # Central lattice steel pillar (x=15..32)
    draw_plate(d, 15, 15, 4, 255, STEEL)
    draw_plate(d, 29, 15, 4, 255, STEEL)
    for y in range(20, 266, 20):
        d.line((18, y, 29, y + 10), INK, 4)
        d.line((18, y, 29, y + 10), STEEL[3], 2)
        d.line((29, y + 10, 18, y + 20), INK, 4)
        d.line((29, y + 10, 18, y + 20), STEEL[2], 2)
        draw_bolt(d, 17, y + 4, STEEL)
        draw_bolt(d, 31, y + 4, STEEL)

    # Mid-height pipe clamp & junction box
    draw_plate(d, 12, 122, 24, 18, BRONZE)
    draw_hazard(d, 14, 134, 20, 4, GOLD)
    draw_bolt(d, 15, 126, BRONZE)
    draw_bolt(d, 32, 126, BRONZE)

    return silhouette(im)


def make_semaphore_sheet() -> Image.Image:
    """Animated 4-frame railway tunnel signal semaphore (128x64, 4 frames of 32x64)."""
    fw, fh = 32, 64
    sheet = Image.new("RGBA", (fw * 4, fh), (0, 0, 0, 0))
    for f in range(4):
        cell = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
        d = ImageDraw.Draw(cell)
        # Mounting pole & bracket
        draw_plate(d, 13, 28, 6, 36, STEEL)
        draw_plate(d, 9, 56, 14, 8, BRONZE)
        draw_bolt(d, 11, 60, BRONZE)
        draw_bolt(d, 20, 60, BRONZE)
        # Armored signal housing
        draw_plate(d, 7, 4, 18, 30, STEEL)
        draw_hazard(d, 9, 30, 14, 3, GOLD)
        # Visor hoods over top and bottom lamps
        d.rectangle((5, 7, 26, 10), STEEL[1], INK)
        d.rectangle((5, 19, 26, 22), STEEL[1], INK)

        top_lit = f in (0, 1)
        bot_lit = f in (2, 3)
        bright = f % 2 == 0

        # Top crimson caution lamp
        draw_disk(d, 16, 13, 4, INK)
        if top_lit:
            draw_disk(d, 16, 13, 3, CRIMSON[3])
            draw_disk(d, 16, 13, 2, CRIMSON[5] if bright else CRIMSON[4])
            if bright:
                d.line((13, 13, 19, 13), WHITE)
                d.line((16, 10, 16, 16), WHITE)
        else:
            draw_disk(d, 16, 13, 3, CRIMSON[1])

        # Bottom amber/gold track lamp
        draw_disk(d, 16, 25, 4, INK)
        if bot_lit:
            draw_disk(d, 16, 25, 3, GOLD[3])
            draw_disk(d, 16, 25, 2, GOLD[5] if bright else GOLD[4])
            if bright:
                d.line((13, 25, 19, 25), WHITE)
                d.line((16, 22, 16, 28), WHITE)
        else:
            draw_disk(d, 16, 25, 3, GOLD[1])

        sheet.paste(silhouette(cell), (f * fw, 0))
    return sheet


def make_steam_puff() -> Image.Image:
    """Ordered-dithered pressurized steam puff (28x20)."""
    im = Image.new("RGBA", (28, 20), (0, 0, 0, 0))
    px = im.load()
    blobs = [(9, 11, 7), (15, 9, 8), (20, 12, 6), (13, 13, 6)]
    for y in range(20):
        for x in range(28):
            best = 0.0
            for cx, cy, r in blobs:
                dist = math.hypot(x - cx, y - cy) / r
                if dist < 1.0:
                    best = max(best, 1.0 - dist)
            if best <= 0.0:
                continue
            dither = ((x ^ y) & 1) == 0
            if best > 0.56:
                px[x, y] = (232, 246, 252, 220)
            elif best > 0.30:
                px[x, y] = (176, 208, 224, 185 if dither else 145)
            elif best > 0.14 and dither:
                px[x, y] = (120, 152, 174, 125)
    return im


def make_rail_spark() -> Image.Image:
    """Crisp 16-bit diamond rail spark (6x6)."""
    im = Image.new("RGBA", (6, 6), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.polygon([(3, 0), (5, 3), (3, 5), (0, 3)], fill=GOLD[3], outline=INK)
    d.rectangle((2, 2, 3, 3), GOLD[5])
    d.point((2, 2), WHITE)
    return im


# ---------------------------------------------------------------------------
# 10. Interactive Tactical Props & Optional 5 Signal Beacons (1UP!)
# ---------------------------------------------------------------------------
def make_fuel_drum() -> Image.Image:
    """Shootable pressurized crimson-amber explosive fuel drum (24x28)."""
    im = Image.new("RGBA", (24, 28), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Top valve cap
    draw_plate(d, 8, 1, 8, 4, STEEL)
    # Main cylindrical barrel body
    draw_plate(d, 3, 4, 18, 22, CRIMSON)
    # Specular vertical steel highlight & shadow rim
    d.line((6, 6, 6, 24), CRIMSON[4], 2)
    d.line((7, 6, 7, 24), CRIMSON[5], 1)
    d.line((18, 6, 18, 24), CRIMSON[1], 2)
    # Two protruding reinforcement ribs
    draw_plate(d, 2, 9, 20, 3, STEEL)
    draw_plate(d, 2, 19, 20, 3, STEEL)
    # Center hazard chevron stripe & pressure emblem
    draw_hazard(d, 4, 12, 16, 7, GOLD)
    draw_disk(d, 12, 15, 2, CRIMSON[5])
    d.point((12, 15), WHITE)
    return silhouette(im)


def make_steam_valve(open_state: bool) -> Image.Image:
    """Shootable tunnel cooling steam extinguisher valve (36x44)."""
    im = Image.new("RGBA", (36, 44), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Vertical steel riser pipe from upper rail
    draw_plate(d, 12, 2, 12, 40, STEAM_CYAN if open_state else STEEL)
    draw_plate(d, 9, 2, 18, 5, STEEL)
    draw_plate(d, 9, 37, 18, 5, STEEL)
    # Side horizontal exhaust nozzle pointing right toward rescue deck
    draw_plate(d, 22, 16, 11, 10, BRONZE)
    draw_plate(d, 30, 14, 4, 14, STEEL)
    # Central pressure housing
    draw_plate(d, 7, 12, 18, 18, STEAM_CYAN if open_state else BRONZE)
    # Handwheel
    draw_disk(d, 16, 21, 7, INK)
    draw_disk(d, 16, 21, 6, STEAM_CYAN[4] if open_state else CRIMSON[3])
    draw_disk(d, 16, 21, 4, STEEL[1])
    if open_state:
        d.line((11, 16, 21, 26), STEAM_CYAN[5], 2)
        d.line((21, 16, 11, 26), STEAM_CYAN[5], 2)
        # Vented pressurized cyan-white frost burst at nozzle mouth
        for py in (15, 18, 21, 24, 26):
            d.point((34, py), STEAM_CYAN[5])
        d.line((32, 19, 34, 19), WHITE)
        d.line((32, 22, 34, 22), WHITE)
    else:
        d.line((16, 15, 16, 27), CRIMSON[4], 2)
        d.line((10, 21, 22, 21), CRIMSON[4], 2)
        # Armed bright cyan-white pressure dial at top
        draw_disk(d, 16, 8, 3, INK)
        draw_disk(d, 16, 8, 2, STEAM_CYAN[4])
        d.point((16, 7), WHITE)
    draw_disk(d, 16, 21, 2, WHITE if open_state else GOLD[5])
    return silhouette(im)


def make_signal_beacon_sheet() -> Image.Image:
    """High-detail 16-bit Neo Geo armored signal transceiver beacon (128x36, 4 frames of 32x36)."""
    fw, fh = 32, 36
    sheet = Image.new("RGBA", (fw * 4, fh), (0, 0, 0, 0))
    for f in range(4):
        cell = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
        d = ImageDraw.Draw(cell)
        px = cell.load()

        # Top suspension trolley clamp & coiled armored conduit
        draw_plate(d, 10, 0, 12, 4, STEEL)
        draw_bolt(d, 12, 2, STEEL)
        draw_bolt(d, 19, 2, STEEL)
        d.rectangle((14, 4, 17, 7), BRONZE[2], INK)
        d.line((15, 4, 15, 7), BRONZE[4])
        # Small looped side power wire
        d.arc((6, 2, 14, 10), 90, 270, INK, 2)
        d.point((8, 6), STEEL[4])

        # Octagonal weathered gunmetal/bronze armored chassis (no boxy rectangle!)
        chassis = [
            (9, 7), (22, 7), (26, 11), (26, 23),
            (22, 27), (9, 27), (5, 23), (5, 11),
        ]
        d.polygon(chassis, BRONZE[2], INK)
        # Weathered metallic bevel & pixel-dithered rust patina
        d.line([(9, 8), (22, 8), (25, 11)], BRONZE[4])
        d.line([(6, 11), (6, 23), (9, 26)], STEEL[3])
        d.line([(25, 12), (25, 23), (22, 26), (10, 26)], BRONZE[1])
        for y in range(9, 26):
            for x in range(7, 25):
                if px[x, y][3] > 0:
                    n = h2(x, y, 811)
                    if n > 218:
                        px[x, y] = (168, 90, 46, 255)
                    elif n < 38:
                        px[x, y] = (46, 26, 22, 255)

        # Top recessed hazard vents & corner rivets
        draw_hazard(d, 9, 9, 14, 3, GOLD)
        for bx, by in ((8, 12), (23, 12), (8, 22), (23, 22)):
            draw_bolt(d, bx, by, STEEL)

        # Curved steel parabolic emitter dishes flanking left & right
        # Left dish
        d.polygon([(1, 13), (5, 11), (5, 23), (1, 21)], STEEL[2], INK)
        d.line((2, 14, 2, 20), STEEL[4])
        d.line((4, 13, 4, 21), STEEL[1])
        # Right dish
        d.polygon([(26, 11), (30, 13), (30, 21), (26, 23)], STEEL[2], INK)
        d.line((29, 14, 29, 20), STEEL[4])
        d.line((27, 13, 27, 21), STEEL[1])

        # Lower cooling fin manifold & twin tapered transceiver prongs
        draw_plate(d, 10, 27, 12, 3, STEEL)
        for lx in (12, 15, 18):
            d.point((lx, 28), INK)
        d.line((11, 30, 8, 34), INK, 2)
        d.point((9, 32), STEEL[4])
        d.line((20, 30, 23, 34), INK, 2)
        d.point((22, 32), STEEL[4])
        d.line((16, 30, 16, 35), INK, 2)
        d.point((16, 33), GOLD[5] if f % 2 == 0 else GOLD[3])

        # Recessed heavy iron lens bezel & multi-ring Fresnel beacon crystal
        draw_disk(d, 16, 18, 6, INK)
        draw_disk(d, 16, 18, 5, STEEL[1])
        draw_disk(d, 16, 18, 4, CRIMSON[2] if f == 3 else GOLD[2])
        draw_disk(d, 16, 18, 3, GOLD[4] if f in (1, 2) else GOLD[3])
        draw_disk(d, 16, 18, 2, GOLD[5])

        # Rotating internal Fresnel specular bar & lens cage ribs
        if f == 0:
            d.line((13, 18, 19, 18), WHITE)
            d.point((14, 16), WHITE)
        elif f == 1:
            d.line((14, 16, 18, 20), WHITE)
            d.line((16, 15, 16, 21), GOLD[5])
        elif f == 2:
            d.line((16, 14, 16, 22), WHITE)
            d.line((13, 18, 19, 18), WHITE)
        else:
            d.line((18, 16, 14, 20), WHITE)
            d.point((15, 17), WHITE)

        # Tiny metallic guard cage cross-ticks on the glass rim
        for gx, gy in ((16, 13), (16, 23), (11, 18), (21, 18)):
            d.point((gx, gy), STEEL[4])

        # Pulsing transmission sparks on dish tips & micro status LEDs
        if f % 2 == 0:
            d.point((1, 17), GOLD[5])
            d.point((30, 17), GOLD[5])
            d.point((10, 25), STEAM_CYAN[5])
            d.point((21, 25), CRIMSON[4])
        else:
            d.point((0, 17), WHITE)
            d.point((31, 17), WHITE)
            d.point((10, 25), STEAM_CYAN[3])
            d.point((21, 25), CRIMSON[5])

        sheet.paste(silhouette(cell), (f * fw, 0))
    return sheet


# ---------------------------------------------------------------------------
# 11. Animated Rolling Stock Sheets (Wheel Spin + Lantern Flicker)
# ---------------------------------------------------------------------------
def draw_spinning_wheel(
    draw: ImageDraw.ImageDraw,
    cx: int,
    cy: int,
    r: int,
    phase: int,
    rim_col: str = STEEL[4],
) -> None:
    """Draws crisp rotating spokes inside an existing wheel well."""
    draw_disk(draw, cx, cy, r, INK)
    draw_disk(draw, cx, cy, r - 1, STEEL[1])
    angle = phase * (math.pi / 4.0)
    for k in range(2):
        a = angle + k * (math.pi / 2.0)
        dx = int(round(math.cos(a) * (r - 1)))
        dy = int(round(math.sin(a) * (r - 1)))
        draw.line((cx - dx, cy - dy, cx + dx, cy + dy), rim_col, 1)
    draw.point((cx, cy), GOLD[5] if phase % 2 == 0 else STEEL[5])


def make_rolling_cart_sheet(
    src_name: str,
    wheels: list[tuple[int, int, int]],
    lantern_pos: tuple[int, int] | None = None,
) -> Image.Image:
    src = Image.open(CONVOY_DIR / src_name).convert("RGBA")
    w, h = src.size
    sheet = Image.new("RGBA", (w * 4, h), (0, 0, 0, 0))
    for f in range(4):
        frame = src.copy()
        d = ImageDraw.Draw(frame)
        for cx, cy, r in wheels:
            draw_spinning_wheel(d, cx, cy, r, f)
        if lantern_pos is not None:
            lx, ly = lantern_pos
            if f in (1, 2):
                d.rectangle((lx, ly, lx + 1, ly + 2), WHITE)
            else:
                d.rectangle((lx, ly, lx + 1, ly + 2), GOLD[4])
        sheet.paste(silhouette(frame), (f * w, 0))
    return sheet


# ---------------------------------------------------------------------------
# 12. Animated ARMORED LOCOMOTIVE Boss Spritesheet (3760x75, 16 frames of 235x75)
#     Bank 0 (0..7) Intact Phase 1:
#       0..3: Closed rolling (wheels, rods, pistons, cab beacon, stack heat)
#       4..5: Charging / core hatch sliding open with glowing thermal slit
#       6..7: Core fully open pulsing white-gold overdrive
#     Bank 1 (8..15) Damaged Phase 2 (<= 50% HP):
#       8..11: Breached hull closed rolling (cracks, exposed coils, sparks)
#       12..13: Breached charging
#       14..15: Breached open overdrive
# ---------------------------------------------------------------------------
def make_locomotive_sheet() -> Image.Image:
    closed_src = Image.open(CONVOY_DIR / "locomotive_closed.png").convert("RGBA")
    open_src = Image.open(CONVOY_DIR / "locomotive.png").convert("RGBA")
    if closed_src.size != (235, 75) or open_src.size != (235, 75):
        raise ValueError(f"Expected locomotive sprites at 235x75, got {closed_src.size} / {open_src.size}")

    w, h = 235, 75
    core_cx, core_cy = 116, 33
    wheel_xs = (67, 116, 165)
    wheel_cy = 60

    def apply_phase2_damage(base: Image.Image) -> Image.Image:
        out = base.copy()
        d = ImageDraw.Draw(out)
        # Jagged armor fissures radiating from the reactor housing across the boiler
        cracks = [
            [(74, 24), (82, 28), (90, 26), (97, 31)],
            [(78, 41), (86, 39), (94, 42)],
            [(134, 25), (143, 29), (151, 27), (159, 32)],
            [(136, 40), (145, 38), (155, 42)],
            [(34, 34), (42, 38), (48, 36)],
        ]
        for pts in cracks:
            d.line(pts, INK, 3)
            d.line(pts, CRIMSON[3], 1)

        # Exposed forward boiler breach cavity revealing glowing copper/cyan coils
        cavity = [(150, 20), (168, 21), (171, 33), (152, 34)]
        d.polygon(cavity, CRIMSON[1], INK)
        d.line([(150, 20), (168, 21), (171, 33)], BRONZE[4], 1)
        for cy in (23, 27, 31):
            d.line((153, cy, 167, cy), CRIMSON[3], 2)
            d.line((155, cy, 165, cy), GOLD[5], 1)

        # Secondary scorched breach above rear wheel arch
        d.polygon([(76, 19), (87, 17), (90, 25), (78, 26)], STEEL[1], INK)
        d.line((79, 21, 86, 22), CRIMSON[4], 1)
        # Chimney heat scorch
        d.line((186, 4, 198, 4), CRIMSON[3], 1)
        return out

    closed_dmg = apply_phase2_damage(closed_src)
    open_dmg = apply_phase2_damage(open_src)

    sheet = Image.new("RGBA", (w * 16, h), (0, 0, 0, 0))

    for bank in range(2):
        c_base = closed_dmg if bank == 1 else closed_src
        o_base = open_dmg if bank == 1 else open_src

        for pose in range(8):
            is_charge = pose in (4, 5)
            is_open = pose in (6, 7)
            flicker = pose % 2
            wheel_phase = pose % 4 if pose < 4 else (0 if pose == 4 else 2 if pose == 5 else 1 if pose == 6 else 3)

            if is_open:
                frame = o_base.copy()
            else:
                frame = c_base.copy()

            # 1. Core hatch charge transition (frames 4-5): split shutter & expose glowing thermal slit
            if is_charge:
                slit_half = 5 if pose == 4 else 10
                # Paste central glowing core band from open sprite
                core_slice = o_base.crop((core_cx - slit_half, 21, core_cx + slit_half, 45))
                frame.paste(core_slice, (core_cx - slit_half, 21))
                # Draw receding heavy armored shutter edges flanking the slit
                cd = ImageDraw.Draw(frame)
                for sx in (core_cx - slit_half - 2, core_cx + slit_half):
                    cd.rectangle((sx, 21, sx + 2, 44), STEEL[3], INK)
                    cd.line((sx + 1, 22, sx + 1, 43), GOLD[4])

            px = frame.load()

            # 2. Pulse glowing open/charging core aperture in-place
            if is_charge or is_open:
                core_boost = (1.28 if pose == 4 else 1.48) if is_charge else (1.16 if pose == 6 else 1.44)
                if bank == 1:
                    core_boost *= 1.12
                for y in range(20, 46):
                    for x in range(100, 132):
                        r, g, b, a = px[x, y]
                        if a < 128:
                            continue
                        dist = math.hypot(x - core_cx, y - core_cy)
                        if dist <= 13 and r > 120 and r > b * 1.25:
                            wt = max(0.0, min(1.0, (13.0 - dist) / 7.0))
                            fm = 1.0 + (core_boost - 1.0) * wt
                            nr = min(255, round(r * fm))
                            ng = min(255, round(g * (fm ** 1.12)))
                            nb = min(255, round(b * (fm ** 1.3) + (44 * wt if is_open and flicker else 16 * wt)))
                            px[x, y] = (nr, ng, nb, a)

            d = ImageDraw.Draw(frame)

            # 3. Animate the 3 heavy driving wheels & reciprocating steel connecting rod
            theta = wheel_phase * (math.pi / 2.0) + math.pi / 8.0
            rod_dx = int(round(math.cos(theta) * 4.0))
            rod_dy = int(round(math.sin(theta) * 3.0))

            for wx in wheel_xs:
                # Preserve outer tire rim (r=11..14), redraw inner spoked wheel cavity (r=10)
                draw_disk(d, wx, wheel_cy, 10, INK)
                draw_disk(d, wx, wheel_cy, 9, "#1c1718")
                # 6 rotating beveled iron spokes
                for s_idx in range(6):
                    sa = theta + s_idx * (math.pi / 3.0)
                    sx = wx + int(round(math.cos(sa) * 9))
                    sy = wheel_cy + int(round(math.sin(sa) * 9))
                    d.line((wx, wheel_cy, sx, sy), BRONZE[2], 2)
                    d.line((wx, wheel_cy, sx, sy), BRONZE[4] if s_idx % 2 == 0 else STEEL[3], 1)
                # Central axle hub
                draw_disk(d, wx, wheel_cy, 3, INK)
                draw_disk(d, wx, wheel_cy, 2, BRONZE[4])
                d.point((wx - 1, wheel_cy - 1), GOLD[5])

            # Heavy horizontal steel coupling rod linking all 3 crankpins
            ry = wheel_cy + rod_dy
            rx0 = wheel_xs[0] + rod_dx
            rx1 = wheel_xs[2] + rod_dx
            d.rectangle((rx0 - 2, ry - 2, rx1 + 2, ry + 2), INK)
            d.line((rx0 - 1, ry - 1, rx1 + 1, ry - 1), STEEL[5], 1)
            d.line((rx0 - 1, ry, rx1 + 1, ry), BRONZE[4], 1)
            d.line((rx0 - 1, ry + 1, rx1 + 1, ry + 1), BRONZE[2], 1)
            for wx in wheel_xs:
                kx = wx + rod_dx
                draw_disk(d, kx, ry, 2, INK)
                d.rectangle((kx - 1, ry - 1, kx + 1, ry + 1), GOLD[4])
                d.point((kx, ry - 1), WHITE)

            # Front cylinder piston shaft reciprocating into front piston box
            piston_x0 = rx1 + 2
            piston_x1 = min(194, rx1 + 24)
            d.line((piston_x0, wheel_cy, piston_x1, wheel_cy), INK, 3)
            d.line((piston_x0, wheel_cy, piston_x1, wheel_cy), STEEL[4], 1)

            # 4. Cab warning beacon strobe & stack heat shimmer
            beacon_on = (pose % 2 == 0) or is_charge or is_open or bank == 1
            d.rectangle((60, 10, 62, 15), CRIMSON[5] if beacon_on else CRIMSON[2])
            if beacon_on:
                d.point((61, 11), WHITE)
            if is_charge or is_open or (pose % 2 == 1):
                d.line((188, 1, 196, 1), GOLD[4] if (is_charge or is_open) else BRONZE[4])

            # 5. Crisp pixel energy star & aperture ring when charging/open
            if is_open:
                ring_r = 11 + flicker
                d.ellipse(
                    (core_cx - ring_r, core_cy - ring_r, core_cx + ring_r, core_cy + ring_r),
                    outline=GOLD[5] if flicker else GOLD[4],
                    width=1,
                )
                star = 6 if flicker else 4
                d.line((core_cx - star, core_cy, core_cx + star, core_cy), WHITE, 1)
                d.line((core_cx, core_cy - star, core_cx, core_cy + star), WHITE, 1)
            elif is_charge:
                d.line((core_cx, 23, core_cx, 43), WHITE if flicker else GOLD[5], 1)

            # 6. Phase 2 live coil sparks & boiler vent flares
            if bank == 1:
                spark_col = WHITE if flicker else GOLD[5]
                d.line((155, 25 + flicker * 2, 162, 23 + flicker), spark_col, 1)
                d.line((82, 26, 86 + flicker * 2, 29), CRIMSON[5], 1)
                if flicker:
                    d.point((143, 29), WHITE)
                    d.point((166, 31), STEAM_CYAN[5])

            # Subtle 1px vertical chassis boiler rumble on alternate frames
            if pose in (1, 3, 5, 7) and bank == 1:
                rumbled = Image.new("RGBA", (w, h), (0, 0, 0, 0))
                rumbled.paste(frame.crop((0, 0, w, 46)), (0, 1))
                rumbled.paste(frame.crop((0, 46, w, h)), (0, 46))
                frame = rumbled

            sheet.paste(silhouette(frame), ((bank * 8 + pose) * w, 0))

    return sheet


# ---------------------------------------------------------------------------
# 13. Rich Multi-Layer Subterranean Railway Background Set-Pieces
#     (Matches Stage 1 Mine / Stage 2 Foundry / Stage 4 Abyss visual density)
# ---------------------------------------------------------------------------
def make_viaduct_arch() -> Image.Image:
    """Monumental subterranean masonry & steel viaduct bridge arch (160x168, tileable X)."""
    w, h = 160, 168
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    px = im.load()

    ARCH_DK = (16, 24, 34, 245)
    ARCH_SH = (26, 38, 52, 245)
    ARCH_MD = (42, 56, 72, 245)
    ARCH_HI = (68, 84, 102, 245)
    STEEL_DK = (22, 28, 38, 250)
    STEEL_MD = (50, 60, 74, 250)
    STEEL_HI = (90, 104, 120, 250)

    # Upper viaduct deck cornice & parapet (y=0..18)
    for y in range(18):
        for x in range(w):
            n = h2(x, y, 401)
            if y in (0, 17):
                px[x, y] = INK_RGBA
            elif y in (1, 2):
                px[x, y] = STEEL_HI if n < 190 else ARCH_HI
            elif y in (14, 15, 16):
                px[x, y] = STEEL_DK
            else:
                px[x, y] = STEEL_MD if (x % 16 != 0 and n < 210) else STEEL_DK
    for rx in range(6, w, 16):
        d.point((rx, 6), STEEL[5])
        d.point((rx + 1, 7), INK)

    # Massive viaduct piers at x=0..25 and x=134..159 + semi-circular masonry arch spanning x=26..133
    arch_cx = 80
    arch_cy = 82
    arch_rx = 54
    arch_ry = 52
    for y in range(18, h):
        for x in range(w):
            in_void = False
            if 26 <= x <= 133:
                if y >= arch_cy:
                    in_void = True
                else:
                    nx = (x - arch_cx) / arch_rx
                    ny = (y - arch_cy) / arch_ry
                    if nx * nx + ny * ny < 1.0:
                        in_void = True
            if in_void:
                # Deep recessed subterranean arch interior with distant horizontal catwalk & faint struts
                if y == 94 or y == 95:
                    px[x, y] = STEEL_DK if y == 95 else ARCH_SH
                elif y in (88, 89, 90, 91, 92, 93) and x % 12 == 0:
                    px[x, y] = ARCH_SH
                continue

            # Masonry block coursing & riveted iron pier faces
            block_row = y // 12
            block_col = (x + (block_row % 2) * 10) // 20
            bx = (x + (block_row % 2) * 10) % 20
            by = y % 12
            n = h2(block_col, block_row, 517)
            if bx == 0 or by == 0:
                px[x, y] = ARCH_DK
            elif bx == 1 or by == 1:
                px[x, y] = ARCH_HI if n > 140 else ARCH_MD
            else:
                px[x, y] = ARCH_MD if n > 110 else ARCH_SH

    # Beveled inner arch voussoir rim
    for deg in range(180, 361):
        rad = math.radians(deg)
        for dr, col in ((0, INK_RGBA), (1, ARCH_HI), (2, ARCH_MD), (3, ARCH_DK)):
            ax = int(round(arch_cx + math.cos(rad) * (arch_rx + dr)))
            ay = int(round(arch_cy + math.sin(rad) * (arch_ry + dr)))
            if 18 <= ay < h and 0 <= ax < w:
                px[ax, ay] = col

    # Diagonal lower steel cross-bracing inside the arch cavern (y=96..167)
    for step in range(106):
        t = step / 105.0
        x = 27 + step
        y1 = int(round(96 + t * 68))
        y2 = int(round(164 - t * 68))
        for dy, col in ((-1, ARCH_MD), (0, STEEL_DK), (1, INK_RGBA)):
            if 96 <= y1 + dy < h:
                px[x, y1 + dy] = col
            if 96 <= y2 + dy < h:
                px[x, y2 + dy] = col

    # Glowing industrial maintenance windows embedded in the thick piers
    for wx in (6, 142):
        for wy in (42, 74, 112):
            d.rectangle((wx, wy, wx + 11, wy + 13), INK)
            d.rectangle((wx + 1, wy + 1, wx + 10, wy + 12), BRONZE[2])
            d.rectangle((wx + 2, wy + 2, wx + 9, wy + 10), GOLD[4])
            d.line((wx + 3, wy + 3, wx + 8, wy + 3), WHITE)
            # Mullion bars
            d.line((wx + 5, wy + 1, wx + 5, wy + 12), INK)
            d.line((wx + 1, wy + 6, wx + 10, wy + 6), INK)

    return im


def make_bg_silo() -> Image.Image:
    """Subterranean industrial boiler/power silo tower with glowing furnace grate (96x136)."""
    im = Image.new("RGBA", (96, 136), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # Exhaust smokestacks at top
    draw_plate(d, 16, 2, 14, 30, STEEL)
    draw_plate(d, 13, 2, 20, 5, BRONZE)
    draw_plate(d, 64, 8, 16, 26, STEEL)
    draw_plate(d, 61, 8, 22, 5, BRONZE)

    # Main cylindrical armored silo body
    draw_plate(d, 12, 28, 72, 106, STEEL)
    # Cylindrical bevel shading bands
    d.rectangle((16, 30, 26, 132), STEEL[3])
    d.rectangle((18, 30, 22, 132), STEEL[4])
    d.rectangle((66, 30, 81, 132), STEEL[1])

    # Horizontal riveted steel reinforcement rings
    for ry in (36, 62, 96, 124):
        draw_plate(d, 9, ry, 78, 7, BRONZE)
        for rx in range(14, 84, 12):
            draw_bolt(d, rx, ry + 3, BRONZE)

    # Diagonal hazard band above furnace grate
    draw_hazard(d, 14, 69, 68, 5, GOLD)

    # Incandescent recessed furnace grate (y=76..94)
    d.rectangle((22, 76, 73, 94), CRIMSON[2], INK)
    d.rectangle((25, 78, 70, 92), CRIMSON[4])
    d.rectangle((30, 81, 65, 89), GOLD[5])
    d.line((34, 85, 61, 85), WHITE)
    for gx in range(28, 70, 7):
        d.line((gx, 76, gx, 94), INK, 2)

    # External pressurized side pipe
    draw_plate(d, 3, 44, 8, 86, BRONZE)
    draw_plate(d, 85, 44, 8, 86, BRONZE)
    for py in (54, 86, 114):
        draw_plate(d, 2, py, 10, 5, STEEL)
        draw_plate(d, 84, py, 10, 5, STEEL)

    return silhouette(im)


def make_bg_train() -> Image.Image:
    """High-detail 16-bit distant freight train built from real weathered convoy ironwork (240x38)."""
    im = Image.new("RGBA", (240, 38), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # 1. Lead armored engine derived directly from locomotive_closed.png (flipped left, NEAREST)
    loco_src = Image.open(CONVOY_DIR / "locomotive_closed.png").convert("RGBA")
    loco_mini = loco_src.transpose(Image.Transpose.FLIP_LEFT_RIGHT).resize((104, 34), NEAREST)
    im.alpha_composite(loco_mini, (2, 3))

    # Crisp headlamp glow & warm cab slit on lead locomotive
    draw_disk(d, 14, 17, 2, GOLD[4])
    d.point((13, 17), WHITE)
    d.line((78, 10, 86, 10), GOLD[4])

    # 2. Two heavily weathered armored ore/cargo wagons built from real wagon textures + ribbed hulls
    wagon_base = Image.open(CONVOY_DIR / "wagon_rescue.png").convert("RGBA")
    wagon_mini = wagon_base.resize((60, 12), NEAREST)

    for idx, cx in enumerate((110, 175)):
        # Heavy forged iron coupler & hydraulic buffer
        d.rectangle((cx - 5, 26, cx, 29), STEEL[1], INK)
        d.line((cx - 4, 27, cx - 1, 27), STEEL[4])

        # Textured molten ore / slag cargo mound with dithered rocky chunks
        mound_pts = [
            (cx + 5, 19), (cx + 12, 13), (cx + 22, 11),
            (cx + 38, 12), (cx + 49, 14), (cx + 55, 19),
        ]
        d.polygon(mound_pts, BRONZE[1], INK)
        px = im.load()
        for y in range(11, 20):
            for x in range(cx + 6, cx + 55):
                if px[x, y][3] == 0 or px[x, y] == INK_RGBA:
                    continue
                n = h2(x, y, 919 + idx * 31)
                if y <= 14 and n > 130:
                    px[x, y] = (232, 118, 42, 255) if n > 190 else (168, 56, 28, 255)
                elif n > 175:
                    px[x, y] = (142, 74, 38, 255)
                elif n > 95:
                    px[x, y] = (86, 46, 32, 255)
                else:
                    px[x, y] = (46, 26, 24, 255)

        # Riveted & ribbed armored hopper wall with weathered rust patina
        hull_pal = BRONZE if idx == 0 else STEEL
        draw_plate(d, cx + 2, 18, 56, 12, hull_pal)
        for y in range(20, 29):
            for x in range(cx + 4, cx + 56):
                n = h2(x, y, 607 + idx * 17)
                if n > 215:
                    px[x, y] = (138, 76, 42, 255)
                elif n < 45:
                    px[x, y] = (32, 28, 34, 255)
        # Vertical structural steel ribs & bolts along wagon side
        for rx in range(cx + 8, cx + 54, 11):
            d.line((rx, 19, rx, 28), INK)
            d.line((rx + 1, 19, rx + 1, 28), hull_pal[4])
            d.point((rx + 1, 20), hull_pal[5])
            d.point((rx + 1, 27), hull_pal[1])
        # Subtle recessed hazard strip
        draw_hazard(d, cx + 10, 24, 16, 3, GOLD)

        # Real weathered underframe & bogie chassis composited underneath
        im.alpha_composite(wagon_mini, (cx, 25))

    # Rear lantern & ladder detail on tail wagon
    d.line((233, 18, 233, 29), BRONZE[4])
    draw_disk(d, 235, 21, 2, CRIMSON[4])
    d.point((235, 21), WHITE)

    return silhouette(im)


def make_exhaust_fan_sheet() -> Image.Image:
    """Huge animated 4-frame backlit tunnel ventilation fan (256x64, 4 frames of 64x64)."""
    fw, fh = 64, 64
    sheet = Image.new("RGBA", (fw * 4, fh), (0, 0, 0, 0))
    cx, cy = 32, 32

    for f in range(4):
        cell = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
        d = ImageDraw.Draw(cell)
        # Heavy square mounting shroud with corner rivets
        draw_plate(d, 2, 2, 60, 60, STEEL)
        for bx, by in ((6, 6), (57, 6), (6, 57), (57, 57)):
            draw_bolt(d, bx, by, STEEL)
        # Circular duct housing rim
        draw_disk(d, cx, cy, 27, INK)
        draw_disk(d, cx, cy, 25, BRONZE[2])
        draw_disk(d, cx, cy, 23, INK)
        # Backlit tunnel cavern glow visible behind spinning blades
        draw_disk(d, cx, cy, 21, "#2a3b4c")
        draw_disk(d, cx, cy, 16, "#4c6c7c")
        draw_disk(d, cx, cy, 10, "#7ca6b2")

        # 6 heavy angled steel fan blades rotating smoothly across 4 phases
        base_angle = f * (math.pi / 12.0)
        for k in range(6):
            a0 = base_angle + k * (math.pi / 3.0)
            a1 = a0 + 0.34
            p0 = (cx + int(round(math.cos(a0) * 6)), cy + int(round(math.sin(a0) * 6)))
            p1 = (cx + int(round(math.cos(a0) * 21)), cy + int(round(math.sin(a0) * 21)))
            p2 = (cx + int(round(math.cos(a1) * 21)), cy + int(round(math.sin(a1) * 21)))
            p3 = (cx + int(round(math.cos(a1) * 6)), cy + int(round(math.sin(a1) * 6)))
            d.polygon([p0, p1, p2, p3], STEEL[2], INK)
            d.line([p0, p1], STEEL[4], 1)

        # Central riveted turbine hub & protective cross-bars
        d.line((cx - 22, cy, cx + 22, cy), INK, 2)
        d.line((cx, cy - 22, cx, cy + 22), INK, 2)
        draw_disk(d, cx, cy, 7, INK)
        draw_disk(d, cx, cy, 6, BRONZE[3])
        draw_disk(d, cx, cy, 3, STEEL[4])
        d.point((cx - 1, cy - 1), WHITE)

        sheet.paste(silhouette(cell), (f * fw, 0))
    return sheet


def make_winch_gear() -> Image.Image:
    """Giant riveted iron railway haulage winch gear (84x84)."""
    im = Image.new("RGBA", (84, 84), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, cy = 42, 42

    # 12 outer heavy beveled gear teeth
    for k in range(12):
        a = k * (2 * math.pi / 12.0)
        tx = cx + math.cos(a) * 35
        ty = cy + math.sin(a) * 35
        px_v = -math.sin(a) * 4.5
        py_v = math.cos(a) * 4.5
        bx = cx + math.cos(a) * 27
        by = cy + math.sin(a) * 27
        poly = [
            (round(bx - px_v), round(by - py_v)),
            (round(tx - px_v * 0.72), round(ty - py_v * 0.72)),
            (round(tx + px_v * 0.72), round(ty + py_v * 0.72)),
            (round(bx + px_v), round(by + py_v)),
        ]
        d.polygon(poly, BRONZE[3], INK)
        d.line([poly[0], poly[1]], BRONZE[5], 1)

    # Outer & inner riveted rims
    draw_disk(d, cx, cy, 31, INK)
    draw_disk(d, cx, cy, 30, BRONZE[2])
    draw_disk(d, cx, cy, 27, STEEL[2])
    draw_disk(d, cx, cy, 22, INK)

    # 6 open spoke cutouts (transparent holes so background peeks through!)
    px = im.load()
    for y in range(84):
        for x in range(84):
            r = math.hypot(x - cx, y - cy)
            if 12 < r < 22:
                ang = (math.atan2(y - cy, x - cx) + math.pi) % (math.pi / 3.0)
                if 0.16 < ang < (math.pi / 3.0) - 0.16:
                    px[x, y] = (0, 0, 0, 0)

    # Reinforce spoke edges + central axle hub
    for k in range(6):
        a = k * (math.pi / 3.0)
        sx = cx + int(round(math.cos(a) * 24))
        sy = cy + int(round(math.sin(a) * 24))
        d.line((cx, cy, sx, sy), STEEL[3], 4)
        d.line((cx, cy, sx, sy), STEEL[4], 1)
        bx = cx + int(round(math.cos(a) * 26))
        by = cy + int(round(math.sin(a) * 26))
        draw_bolt(d, bx, by, BRONZE)

    draw_disk(d, cx, cy, 12, INK)
    draw_disk(d, cx, cy, 10, BRONZE[3])
    draw_disk(d, cx, cy, 5, INK)
    draw_disk(d, cx, cy, 4, STEEL[4])
    d.point((cx - 1, cy - 1), WHITE)

    return silhouette(im)


def make_light_shaft() -> Image.Image:
    """Ordered-dithered diagonal volumetric light cone for tunnel lamps (96x156)."""
    w, h = 96, 156
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = im.load()
    for y in range(h):
        t = y / float(h - 1)
        half_w = 10.0 + t * 37.0
        cx = 48.0
        for x in range(w):
            dx = abs(x - cx) / half_w
            if dx >= 1.0:
                continue
            strength = ((1.0 - dx) ** 1.25) * ((1.0 - t) ** 1.15)
            bayer = ((x & 1) * 2 + ((x ^ y) & 1)) / 4.0
            if strength > 0.58:
                px[x, y] = (255, 246, 212, 118 if strength - 0.58 > bayer * 0.25 else 82)
            elif strength > 0.28:
                if strength - 0.28 > bayer * 0.30:
                    px[x, y] = (255, 224, 168, 68)
            elif strength > 0.10 and ((x ^ y) & 1) == 0 and (x & 1) == 0:
                px[x, y] = (240, 200, 140, 38)
    return im


def make_catenary_cable() -> Image.Image:
    """Seamless overhead sagging railway power catenary wires & insulators (160x36, tileable X)."""
    w, h = 160, 36
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # Top messenger wire (sagging catenary parabola) + lower contact wire
    for x in range(w):
        t = (x / float(w)) * 2.0 - 1.0
        sag = int(round(18 - 14 * (t * t)))
        d.point((x, sag - 1), INK)
        d.point((x, sag), STEEL[3])
        d.point((x, sag + 1), INK)

        # Lower steady wire
        d.point((x, 26), INK)
        d.point((x, 27), BRONZE[4])
        d.point((x, 28), INK)

        # Vertical dropper hangers every 20px
        if x % 20 == 10:
            d.line((x, sag + 1, x, 26), STEEL[2], 1)

    # Ceramic insulator clamp posts at period edges (x=0..4, x=156..159)
    for ix in (2, 157):
        d.rectangle((ix - 2, 1, ix + 2, 10), BRONZE[3], INK)
        d.point((ix, 4), STEAM_CYAN[4])
        d.point((ix, 7), STEAM_CYAN[4])

    return im


def make_substation() -> Image.Image:
    """Trackside railway signal cabin & transformer substation with console & steam pipe (72x132)."""
    im = Image.new("RGBA", (72, 132), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # Rooftop steam exhaust chimney & antenna mast
    draw_plate(d, 50, 2, 12, 26, BRONZE)
    draw_plate(d, 47, 2, 18, 5, STEEL)
    d.line((18, 4, 18, 24), INK, 3)
    d.line((18, 4, 18, 24), STEEL[4], 1)
    draw_disk(d, 18, 4, 2, CRIMSON[5])

    # Main riveted armored substation cabin
    draw_plate(d, 6, 24, 60, 106, STEEL)
    draw_plate(d, 4, 22, 64, 6, BRONZE)
    draw_hazard(d, 8, 120, 56, 7, GOLD)

    # Glowing telemetry observation window (top half)
    d.rectangle((14, 34, 57, 56), INK)
    d.rectangle((16, 36, 55, 54), "#102838")
    # Glowing cyan/amber radar & track schematic lines inside window
    d.line((18, 44, 53, 44), STEAM_CYAN[4], 1)
    d.line((18, 49, 44, 49), GOLD[4], 1)
    d.rectangle((20, 39, 30, 42), STEAM_CYAN[5])
    d.rectangle((36, 39, 48, 42), CRIMSON[4])
    d.line((35, 36, 35, 54), STEEL[1], 2)

    # Lower armored transformer door & louver vents
    draw_plate(d, 12, 64, 26, 50, BRONZE)
    draw_bolt(d, 15, 68, BRONZE)
    draw_bolt(d, 34, 68, BRONZE)
    draw_bolt(d, 15, 110, BRONZE)
    draw_bolt(d, 34, 110, BRONZE)
    for vy in range(74, 104, 5):
        d.line((16, vy, 33, vy), INK, 2)
        d.line((16, vy + 1, 33, vy + 1), BRONZE[4], 1)

    # High-voltage transformer coils & status LEDs on right side
    draw_plate(d, 42, 64, 18, 50, STEEL)
    for cy in (72, 82, 92, 102):
        d.rectangle((45, cy, 57, cy + 5), BRONZE[3], INK)
        d.line((47, cy + 1, 55, cy + 1), GOLD[5])
    draw_disk(d, 48, 60, 2, STEAM_CYAN[5])
    draw_disk(d, 55, 60, 2, CRIMSON[5])

    return silhouette(im)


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
        ("glow.png", make_glow()),
        ("tunnel_haze.png", make_tunnel_haze()),
        ("tunnel_lamp.png", make_tunnel_lamp()),
        ("gantry.png", make_gantry()),
        ("semaphore.png", make_semaphore_sheet()),
        ("steam_puff.png", make_steam_puff()),
        ("rail_spark.png", make_rail_spark()),
        ("fuel_drum.png", make_fuel_drum()),
        ("steam_valve.png", make_steam_valve(False)),
        ("steam_valve_open.png", make_steam_valve(True)),
        ("signal_beacon.png", make_signal_beacon_sheet()),
        (
            "player_cart_sheet.png",
            make_rolling_cart_sheet("player_cart.png", [(19, 20, 4), (72, 20, 4), (124, 20, 4)]),
        ),
        (
            "wagon_rescue_sheet.png",
            make_rolling_cart_sheet("wagon_rescue.png", [(14, 13, 3), (81, 13, 3)], lantern_pos=(7, 1)),
        ),
        (
            "wagon_guard_sheet.png",
            make_rolling_cart_sheet("wagon_guard.png", [(14, 10, 3), (81, 10, 3)]),
        ),
        ("locomotive_sheet.png", make_locomotive_sheet()),
        ("viaduct_arch.png", make_viaduct_arch()),
        ("bg_silo.png", make_bg_silo()),
        ("bg_train.png", make_bg_train()),
        ("exhaust_fan.png", make_exhaust_fan_sheet()),
        ("winch_gear.png", make_winch_gear()),
        ("light_shaft.png", make_light_shaft()),
        ("catenary_cable.png", make_catenary_cable()),
        ("substation.png", make_substation()),
    ]
    for name, img in outputs:
        dst = CONVOY_DIR / name
        img.save(dst, format="PNG", optimize=True)
        print(f"[CONVOY]  {name:<26} {img.width}x{img.height} {img.mode}")


if __name__ == "__main__":
    main()
