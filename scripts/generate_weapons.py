#!/usr/bin/env python3
"""
Fase 8 (v2) — Genera los assets pixel-art 16-bit Neo Geo de armas, proyectiles y
fogonazos en public/assets/weapons/, y limpia por completo el rifle original en
public/assets/sprites/player_bare.png.

Las armas están proporcionadas a la escala real del sprite de Nacho (64x64,
rifle original ~20x6 px) y usan paleta sombreada 16-bit sin contornos cartoon.

  weapons/weapon_pistol.png   (11x6)   pistola táctica compacta
  weapons/weapon_shotgun.png  (21x6)   escopeta de combate [S]
  weapons/weapon_rocket.png   (24x8)   lanzacohetes al hombro [R]
  weapons/weapon_laser.png    (22x7)   rifle láser con núcleo cian [L]

  weapons/proj_pistol.png     (12x4)   bala dorada con estela corta
  weapons/proj_shotgun.png    (5x5)    perdigón incandescente
  weapons/proj_rocket.png     (18x8)   cohete detallado
  weapons/proj_laser.png      (192x12) rayo con doble onda senoidal (4 frames)

  weapons/muzzle_pistol.png   (10x10)
  weapons/muzzle_shotgun.png  (18x16)
  weapons/muzzle_rocket.png   (14x14)
  weapons/muzzle_laser.png    (12x12)

  sprites/player_bare.png     sprite sheet del jugador SIN el rifle ni el cargador
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image

ROOT_DIR = Path(__file__).resolve().parent.parent
WEAPONS_DIR = ROOT_DIR / "public" / "assets" / "weapons"
SPRITES_DIR = ROOT_DIR / "public" / "assets" / "sprites"

Color = tuple[int, int, int, int]


def rgba(hex_str: str, a: int = 255) -> Color:
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


# 16-bit shaded Neo Geo palette matched to player.png
PAL: dict[str, Color] = {
    "K": rgba("1a181e"),  # deep shadow / subtle dark edge
    "D": rgba("343640"),  # dark gunmetal
    "M": rgba("585c6b"),  # mid steel
    "L": rgba("8b92a3"),  # light steel
    "W": rgba("cfd6e3"),  # specular glint
    "B": rgba("4a2816"),  # dark wood shadow
    "b": rgba("7d4a26"),  # aged wood
    "h": rgba("b0723e"),  # wood highlight
    "O": rgba("2c361e"),  # dark military olive
    "o": rgba("4c5c30"),  # mid olive
    "g": rgba("768a4c"),  # light olive
    "R": rgba("cc2a2a"),  # warhead red
    "r": rgba("7d1818"),  # dark red
    "Y": rgba("eab308"),  # hazard yellow
    "y": rgba("b45309"),  # amber shadow
    "C": rgba("22d3ee"),  # laser cyan
    "c": rgba("0891b2"),  # deep cyan
    "w": rgba("e0fcff"),  # bright cyan-white
    "S": rgba("a8b2c2"),  # metallic silver housing
}


class Canvas:
    def __init__(self, w: int, h: int) -> None:
        self.w = w
        self.h = h
        self.im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        self.px = self.im.load()

    def put(self, x: int, y: int, col: Color | str) -> None:
        if isinstance(col, str):
            col = PAL[col]
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[x, y] = col

    def rect(self, x: int, y: int, w: int, h: int, col: Color | str) -> None:
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.put(xx, yy, col)

    def paint_pattern(self, rows: list[str]) -> None:
        for y, row in enumerate(rows):
            for x, ch in enumerate(row):
                if ch != "." and ch in PAL:
                    self.put(x, y, ch)

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        self.im.save(path)
        print(f"  wrote {path.relative_to(ROOT_DIR)} ({self.w}x{self.h})")


# ---------------------------------------------------------------------------
# Equipped weapon sprites — 16-bit shaded, true character scale (facing right)
# ---------------------------------------------------------------------------


def make_pistol() -> Canvas:
    # 11x6 compact tactical sidearm
    c = Canvas(11, 6)
    c.paint_pattern([
        ".KLLWLLLLK.",
        "KDMMLMMMMDK",
        ".KDDDDDDDK.",
        ".KDMDKKK...",
        "..KDK......",
        "..KK.......",
    ])
    return c


def make_shotgun() -> Canvas:
    # 21x6 pump-action combat shotgun (aged wood stock & forend + blued steel)
    c = Canvas(21, 6)
    c.paint_pattern([
        "......KKLLWLLLLLLLLK.",
        "KhhhbbDMDMLMMMMMMMMDK",
        "KbbbBBDKDDDDhhbhbhDK.",
        "KBBBK..KDK..KbbbbBK..",
        "........K............",
        ".....................",
    ])
    return c


def make_rocket() -> Canvas:
    # 24x8 shoulder-mounted olive launcher with top optic, hazard band & red tip
    c = Canvas(24, 8)
    c.paint_pattern([
        ".........KMCK...........",
        ".KDggggggggggggggYYKMK..",
        "KKDooooooooooooooYKYMRK.",
        "KMDooooooooooooooKYKMRRK",
        "KKDOOOOOOOOOOOOOOyOyMRK.",
        ".KDKKKDDKKKKDDKKKKKKMK..",
        "......KD....KD..........",
        "......KK................",
    ])
    return c


def make_laser() -> Canvas:
    # 22x7 industrial sci-fi laser rifle with glowing cyan core
    c = Canvas(22, 7)
    c.paint_pattern([
        "....KLLWWLLLLLLKK.....",
        "KDDKSScwwwwwwcSSDKKDD.",
        "KDMKSSCCCCCCCCSSMMCCwK",
        "KDDKMMccccccccMMDKCCCK",
        "....KKDDKKKKDDKKKKKDD.",
        "......KD..............",
        "......KK..............",
    ])
    return c


# ---------------------------------------------------------------------------
# Projectiles
# ---------------------------------------------------------------------------


def make_proj_pistol() -> Canvas:
    c = Canvas(12, 4)
    for x in range(0, 7):
        a = int(40 + x * 30)
        c.put(x, 1, rgba("f59e0b", a))
        c.put(x, 2, rgba("fbbf24", min(255, a + 20)))
    c.rect(7, 0, 4, 4, "y")
    c.rect(7, 1, 5, 2, "Y")
    c.rect(9, 1, 2, 2, rgba("fff7cc"))
    return c


def make_proj_shotgun() -> Canvas:
    c = Canvas(5, 5)
    c.rect(1, 0, 3, 5, rgba("f97316"))
    c.rect(0, 1, 5, 3, rgba("f97316"))
    c.rect(1, 1, 3, 3, rgba("fdba74"))
    c.put(2, 2, rgba("ffffff"))
    return c


def make_proj_rocket() -> Canvas:
    c = Canvas(18, 8)
    # Exhaust flame
    c.rect(0, 3, 2, 2, "Y")
    c.put(1, 2, "y")
    c.put(1, 5, "y")
    c.rect(2, 3, 1, 2, rgba("fff7cc"))
    # Tail fins
    c.rect(4, 1, 3, 6, "r")
    c.rect(4, 1, 1, 6, "R")
    # Fuselage with red stripe
    c.rect(5, 2, 9, 4, "S")
    c.rect(5, 2, 9, 1, "W")
    c.rect(5, 5, 9, 1, "L")
    c.rect(10, 2, 1, 4, "R")
    # Warhead cone
    c.rect(14, 2, 2, 4, "R")
    c.rect(16, 3, 1, 2, "R")
    c.put(14, 2, rgba("f87171"))
    # Subtle 1px dark edge
    src = c.im.copy()
    sp = src.load()
    for y in range(8):
        for x in range(3, 18):
            if sp[x, y][3] != 0:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 3 <= nx < 18 and 0 <= ny < 8 and sp[nx, ny][3] > 200:
                    c.put(x, y, "K")
                    break
    return c


LASER_FRAME_W = 48
LASER_FRAME_H = 12
LASER_FRAMES = 4


def make_proj_laser() -> Canvas:
    """4-frame horizontal sheet: solid core beam + two continuous counter-phased sine strands."""
    c = Canvas(LASER_FRAME_W * LASER_FRAMES, LASER_FRAME_H)
    mid = (LASER_FRAME_H - 1) / 2.0
    for f in range(LASER_FRAMES):
        ox = f * LASER_FRAME_W
        phase = f * (math.pi / 2)
        prev1: int | None = None
        prev2: int | None = None
        for x in range(LASER_FRAME_W):
            edge = min(x, LASER_FRAME_W - 1 - x)
            fade = min(1.0, (edge + 1) / 6.0)
            c.put(ox + x, 4, rgba("0891b2", int(150 * fade)))
            c.put(ox + x, 7, rgba("0891b2", int(150 * fade)))
            c.put(ox + x, 5, rgba("67e8f9", int(255 * fade)))
            c.put(ox + x, 6, rgba("ffffff", int(255 * fade)))
            amp = 3.4 + 1.0 * math.sin(x * (2 * math.pi / 24.0) + phase)
            t = (x / 16.0) * 2 * math.pi + phase
            y1 = int(round(mid + amp * math.sin(t)))
            y2 = int(round(mid - amp * math.sin(t)))
            for prev, cur, col, alpha in (
                (prev1, y1, "22d3ee", 255),
                (prev2, y2, "e0fcff", 235),
            ):
                lo, hi = (cur, cur) if prev is None else (min(prev, cur), max(prev, cur))
                for yy in range(lo, hi + 1):
                    c.put(ox + x, yy, rgba(col, int(alpha * fade)))
            prev1, prev2 = y1, y2
        for nx in range(0, LASER_FRAME_W, 6):
            sx = ox + nx + (f * 3) % 6
            c.put(sx, 5, rgba("ffffff"))
    return c


# ---------------------------------------------------------------------------
# Muzzle flashes
# ---------------------------------------------------------------------------


def make_muzzle_pistol() -> Canvas:
    c = Canvas(10, 10)
    c.rect(1, 3, 8, 4, rgba("ff9f1c"))
    c.rect(3, 1, 4, 8, rgba("ff9f1c"))
    c.rect(2, 4, 7, 2, rgba("fde047"))
    c.rect(4, 2, 2, 6, rgba("fde047"))
    c.rect(3, 4, 3, 2, rgba("fffbeb"))
    c.put(9, 4, rgba("fde047"))
    c.put(9, 5, rgba("fde047"))
    return c


def make_muzzle_shotgun() -> Canvas:
    w, h = 18, 16
    c = Canvas(w, h)
    cy = (h - 1) / 2.0
    for x in range(w):
        half = 1.0 + x * 0.42
        for y in range(h):
            d = abs(y - cy)
            if d > half:
                continue
            if d > half - 1 and (x + y) % 3 == 0:
                continue
            ratio = d / max(half, 0.01)
            if x < 5 and ratio < 0.75:
                col = rgba("fffbeb")
            elif ratio < 0.35 and x < 11:
                col = rgba("fde047")
            elif ratio < 0.7:
                col = rgba("fb923c")
            else:
                col = rgba("ea580c", 220)
            if x > 13:
                col = (col[0], col[1], col[2], int(col[3] * (1 - (x - 13) / 6)))
            c.put(x, y, col)
    return c


def make_muzzle_rocket() -> Canvas:
    c = Canvas(14, 14)
    for y in range(14):
        for x in range(14):
            d = math.hypot(x - 6.5, y - 6.5)
            if d <= 6.6 and not (d > 5.6 and (x * 7 + y * 3) % 4 == 0):
                if d < 2.4:
                    c.put(x, y, rgba("fffbeb"))
                elif d < 4.2:
                    c.put(x, y, rgba("fde047"))
                elif d < 5.6:
                    c.put(x, y, rgba("f97316"))
                else:
                    c.put(x, y, rgba("dc2626", 220))
    return c


def make_muzzle_laser() -> Canvas:
    c = Canvas(12, 12)
    for y in range(12):
        for x in range(12):
            d = math.hypot(x - 5.5, y - 5.5)
            if d <= 2.2:
                c.put(x, y, rgba("ffffff"))
            elif d <= 3.6:
                c.put(x, y, rgba("67e8f9"))
            elif 4.4 <= d <= 5.4:
                c.put(x, y, rgba("22d3ee", 200))
    for i in range(12):
        if c.px[i, 5][3] == 0:
            c.put(i, 5, rgba("a5f3fc", 200))
        if c.px[5, i][3] == 0:
            c.put(5, i, rgba("a5f3fc", 200))
    return c


# ---------------------------------------------------------------------------
# Player sheet: fully strip the baked-in rifle (barrel, receiver, magazine,
# muzzle flash) and cleanly restore dark tank-top & denim underneath.
# ---------------------------------------------------------------------------


def _is_skin(c: Color) -> bool:
    r, g, b, a = c
    return a >= 128 and r > 118 and r - b > 36 and r >= g - 4


def _is_jeans(c: Color) -> bool:
    r, g, b, a = c
    return a >= 128 and b > r + 8 and b > 70


def _draw_pixel_line(
    px,
    x0: int,
    y0: int,
    x1: int,
    y1: int,
    thickness: int,
    col: Color,
    w: int = 64,
    h: int = 64,
) -> None:
    steps = max(abs(x1 - x0), abs(y1 - y0), 1)
    r = thickness // 2
    for i in range(steps + 1):
        cx = int(round(x0 + (x1 - x0) * i / steps))
        cy = int(round(y0 + (y1 - y0) * i / steps))
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                nx, ny = cx + dx, cy + dy
                if 0 <= nx < w and 0 <= ny < h:
                    px[nx, ny] = col


def _draw_arm_segment(
    px,
    x0: int,
    y0: int,
    x1: int,
    y1: int,
    ox: int = 0,
) -> None:
    """Draws a shaded 16-bit tattooed arm segment matching Nacho's skin palette."""
    outline = (38, 24, 22, 255)
    skin_sh = (158, 96, 68, 255)
    skin_mid = (208, 144, 104, 255)
    skin_hi = (234, 178, 134, 255)
    wrist = (34, 34, 40, 255)

    steps = max(abs(x1 - x0), abs(y1 - y0), 1)
    # Outline pass
    for i in range(steps + 1):
        cx = int(round(x0 + (x1 - x0) * i / steps))
        cy = int(round(y0 + (y1 - y0) * i / steps))
        for dy in range(-2, 3):
            for dx in range(-2, 3):
                if abs(dx) == 2 and abs(dy) == 2:
                    continue
                nx, ny = cx + dx, cy + dy
                if 0 <= nx < 64 and 0 <= ny < 64:
                    px[ox + nx, ny] = outline
    # Shaded skin fill pass
    for i in range(steps + 1):
        cx = int(round(x0 + (x1 - x0) * i / steps))
        cy = int(round(y0 + (y1 - y0) * i / steps))
        is_wrist = i >= steps - 1
        for dy in range(-1, 2):
            for dx in range(-1, 2):
                nx, ny = cx + dx, cy + dy
                if 0 <= nx < 64 and 0 <= ny < 64:
                    if is_wrist:
                        px[ox + nx, ny] = wrist if (dx == 0 or dy == 0) else skin_sh
                    elif dx <= 0 and dy <= 0:
                        px[ox + nx, ny] = skin_hi
                    elif dx >= 1 or dy >= 1:
                        px[ox + nx, ny] = skin_sh
                    else:
                        px[ox + nx, ny] = skin_mid
    # Fist/hand at end
    for dy in range(-1, 2):
        for dx in range(-1, 2):
            nx, ny = x1 + dx, y1 + dy
            if 0 <= nx < 64 and 0 <= ny < 64:
                px[ox + nx, ny] = skin_hi if dy < 0 else skin_mid


def _build_aim_up_frame(base_frame: Image.Image, crouch: bool) -> Image.Image:
    """
    Creates a Metal-Slug-style Aim-Up frame from a cleaned Nacho base frame:
    removes low horizontal forearms/hands and raises both tattooed arms up
    overhead to grip the vertical weapon.
    """
    fr = base_frame.copy()
    px = fr.load()

    # Erase original low front hand & forearm protruding right of torso
    torso_right = 36 if not crouch else 37
    arm_y_lo = 31 if not crouch else 38
    arm_y_hi = 43 if not crouch else 50
    for y in range(arm_y_lo, min(64, arm_y_hi)):
        for x in range(torso_right, 64):
            px[x, y] = (0, 0, 0, 0)

    # Smooth the lowered rear arm & elbow completely into clean tank top / transparent
    tank_dark = (34, 35, 42, 255)
    tank_mid = (46, 48, 56, 255)
    erase_x0 = 16
    erase_y0 = 28 if not crouch else 36
    erase_y1 = 42 if not crouch else 49
    for y in range(erase_y0, min(64, erase_y1)):
        for x in range(erase_x0, torso_right):
            if _is_skin(px[x, y]):
                if x < 26:
                    px[x, y] = (0, 0, 0, 0)
                else:
                    px[x, y] = tank_mid if (x + y) % 3 == 0 else tank_dark
            elif x < 25 and y > erase_y0 + 3:
                px[x, y] = (0, 0, 0, 0)

    if not crouch:
        # Raise both arms from shoulders (25, 29) & (35, 29) up to grip overhead (31, 15) & (35, 15)
        _draw_arm_segment(px, 24, 29, 25, 21)
        _draw_arm_segment(px, 25, 21, 30, 15)
        _draw_arm_segment(px, 36, 29, 37, 21)
        _draw_arm_segment(px, 37, 21, 34, 15)
    else:
        # Crouched shoulders ~(24, 38) & (35, 38) raised up to overhead grip ~(30, 24) & (35, 24)
        _draw_arm_segment(px, 23, 38, 25, 30)
        _draw_arm_segment(px, 25, 30, 30, 24)
        _draw_arm_segment(px, 36, 38, 37, 30)
        _draw_arm_segment(px, 37, 30, 34, 24)

    return fr


def _build_aim_down_frame(jump_frame: Image.Image) -> Image.Image:
    """
    Creates a Metal-Slug-style airborne Aim-Down frame from cleaned jump frame:
    rear arm extends back for balance while front arm aims straight down.
    """
    fr = jump_frame.copy()
    px = fr.load()

    # Erase original horizontal front hand protruding right
    for y in range(20, 34):
        for x in range(36, 64):
            px[x, y] = (0, 0, 0, 0)

    # Clean rear forearm across chest into tank top
    tank_dark = (34, 35, 42, 255)
    tank_mid = (46, 48, 56, 255)
    for y in range(23, 31):
        for x in range(24, 36):
            if _is_skin(px[x, y]):
                px[x, y] = tank_mid if (x + y) % 3 == 0 else tank_dark

    # Rear balance arm arched out to the left (Metal Slug style!)
    _draw_arm_segment(px, 23, 21, 17, 24)
    _draw_arm_segment(px, 17, 24, 15, 29)

    # Front arm reaching downward to hold vertical down-aiming weapon
    _draw_arm_segment(px, 36, 22, 37, 29)
    _draw_arm_segment(px, 37, 29, 34, 35)

    return fr


def strip_player_sheet() -> list[tuple[int, int]]:
    """
    Completely removes the baked-in rifle & hanging magazine from all 16 frames
    of sprites/player.png, appends 3 dedicated Metal-Slug-style Aim-Up / Aim-Down
    frames (16: aim_up, 17: crouch_aim_up, 18: aim_down) -> 19 frames (1216x64),
    and returns per-frame weapon grip anchors (dx, dy) relative to (32, 64).
    """
    src_path = SPRITES_DIR / "player.png"
    if not src_path.exists():
        print("  [skip] sprites/player.png not found")
        return []

    im = Image.open(src_path).convert("RGBA")
    px = im.load()
    fw = 64
    num_base = im.width // fw

    # Output sheet has 19 frames (0..15 cleaned base + 16 aim_up + 17 crouch_aim_up + 18 aim_down)
    out = Image.new("RGBA", (fw * (num_base + 3), 64), (0, 0, 0, 0))
    out.paste(im, (0, 0))
    op = out.load()

    front_hand_override = {14: 41}
    anchors: list[tuple[int, int]] = []

    tank_dark = (34, 35, 42, 255)
    tank_mid = (46, 48, 56, 255)
    jeans_mid = (66, 94, 134, 255)
    jeans_sh = (48, 70, 104, 255)

    for f in range(num_base):
        ox = f * fw
        # 1. Find rightmost gunmetal pixel (barrel tip)
        tip = None
        for x in range(fw - 1, -1, -1):
            for y in range(14, 51):
                c = px[ox + x, y]
                if c[3] >= 128 and not _is_skin(c) and not _is_jeans(c):
                    mx, mn = max(c[:3]), min(c[:3])
                    if mx - mn <= 30 and mx < 160:
                        tip = (x, y)
                        break
            if tip:
                break
        if tip is None:
            anchors.append((3, -27))
            continue

        tx, ty = tip
        skin_r = -1
        for y in range(max(0, ty - 6), min(64, ty + 7)):
            for x in range(0, max(1, tx - 2)):
                if _is_skin(px[ox + x, y]) and x > skin_r:
                    skin_r = x
        if f in front_hand_override:
            skin_r = front_hand_override[f]
        if skin_r < 0:
            anchors.append((3, -27))
            continue

        # 2. Gun centerline Y
        gun_rows = [
            y
            for y in range(max(0, ty - 6), min(64, ty + 7))
            if any(
                px[ox + x, y][3] >= 128
                and not _is_skin(px[ox + x, y])
                and not _is_jeans(px[ox + x, y])
                for x in range(skin_r + 1, fw)
            )
        ]
        gun_y = (min(gun_rows) + max(gun_rows)) // 2 if gun_rows else ty

        # 3. Erase barrel & baked muzzle flash completely to the right of front hand
        for y in range(max(0, gun_y - 10), min(64, gun_y + 10)):
            for x in range(skin_r + 1, fw):
                op[ox + x, y] = (0, 0, 0, 0)

        # 4. Measure true torso left/right bounds above the gun (clean chest row)
        chest_y = max(0, gun_y - 6)
        chest_xs = [
            x
            for x in range(18, 46)
            if px[ox + x, chest_y][3] >= 128 and not _is_skin(px[ox + x, chest_y])
        ]
        torso_left = min(chest_xs) if chest_xs else max(22, skin_r - 13)
        torso_right = max(chest_xs) if chest_xs else max(torso_left + 8, skin_r - 3)

        # Find waist row (first row with >= 3 jeans pixels)
        waist_y = gun_y + 3
        for y in range(gun_y, min(63, gun_y + 12)):
            if sum(1 for x in range(torso_left - 2, torso_right + 4) if _is_jeans(px[ox + x, y])) >= 3:
                waist_y = y
                break

        # 5. Thoroughly wipe ALL non-skin, non-jeans rifle/magazine pixels in the gun band
        for y in range(max(0, gun_y - 4), min(64, gun_y + 9)):
            for x in range(max(18, torso_left - 2), min(fw, skin_r + 1)):
                c = op[ox + x, y]
                if c[3] == 0 or _is_skin(c) or _is_jeans(c):
                    continue

                if x > torso_right:
                    # Gun barrel/receiver protruding between chest and front hand -> erase!
                    op[ox + x, y] = (0, 0, 0, 0)
                elif y < waist_y:
                    # On tank top -> clean shaded dark tank top (zero rifle silhouette!)
                    op[ox + x, y] = tank_mid if (x + y) % 3 == 0 else tank_dark
                else:
                    # Below waist (magazine area) -> restore jeans or erase to transparent
                    has_jeans_left = any(_is_jeans(px[ox + lx, y]) for lx in range(max(0, x - 3), x))
                    has_jeans_right = any(_is_jeans(px[ox + rx, y]) for rx in range(x + 1, min(64, x + 4)))
                    if has_jeans_left and has_jeans_right:
                        op[ox + x, y] = jeans_mid if (x + y) % 2 == 0 else jeans_sh
                    elif has_jeans_left and x <= torso_right - 1:
                        op[ox + x, y] = jeans_sh
                    else:
                        op[ox + x, y] = (0, 0, 0, 0)

        anchor_x = skin_r - 4 - 32
        anchor_y = gun_y - 64
        anchors.append((anchor_x, anchor_y))

    # 6. Build and append the 3 dedicated Metal-Slug-style vertical aim frames
    clean_idle = out.crop((0, 0, fw, 64))
    clean_jump = out.crop((10 * fw, 0, 11 * fw, 64))
    clean_crouch = out.crop((12 * fw, 0, 13 * fw, 64))

    aim_up_fr = _build_aim_up_frame(clean_idle, crouch=False)
    crouch_aim_up_fr = _build_aim_up_frame(clean_crouch, crouch=True)
    aim_down_fr = _build_aim_down_frame(clean_jump)

    out.paste(aim_up_fr, (16 * fw, 0))
    out.paste(crouch_aim_up_fr, (17 * fw, 0))
    out.paste(aim_down_fr, (18 * fw, 0))

    # Anchors for frames 16, 17, 18 (grip point between raised hands / lowered hand)
    anchors.append((0, -49))  # Frame 16: standing aim up
    anchors.append((0, -40))  # Frame 17: crouch aim up
    anchors.append((2, -29))  # Frame 18: airborne aim down

    dst = SPRITES_DIR / "player_bare.png"
    out.save(dst)
    print(f"  wrote {dst.relative_to(ROOT_DIR)} ({out.width}x{out.height})")
    print("  per-frame weapon anchors (dx, dy) relative to bottom-centre:")
    print("    " + ", ".join(f"[{x}, {y}]" for x, y in anchors))
    return anchors


def main() -> None:
    print("Generating Phase 8 v2 16-bit weapon assets...")
    make_pistol().save(WEAPONS_DIR / "weapon_pistol.png")
    make_shotgun().save(WEAPONS_DIR / "weapon_shotgun.png")
    make_rocket().save(WEAPONS_DIR / "weapon_rocket.png")
    make_laser().save(WEAPONS_DIR / "weapon_laser.png")

    make_proj_pistol().save(WEAPONS_DIR / "proj_pistol.png")
    make_proj_shotgun().save(WEAPONS_DIR / "proj_shotgun.png")
    make_proj_rocket().save(WEAPONS_DIR / "proj_rocket.png")
    make_proj_laser().save(WEAPONS_DIR / "proj_laser.png")

    make_muzzle_pistol().save(WEAPONS_DIR / "muzzle_pistol.png")
    make_muzzle_shotgun().save(WEAPONS_DIR / "muzzle_shotgun.png")
    make_muzzle_rocket().save(WEAPONS_DIR / "muzzle_rocket.png")
    make_muzzle_laser().save(WEAPONS_DIR / "muzzle_laser.png")

    strip_player_sheet()


if __name__ == "__main__":
    main()
