#!/usr/bin/env python3
"""
Construye los sprites nuevos de la feature de combate cuerpo a cuerpo + Rifleman.
Es idempotente y NO toca el resto de assets (a diferencia de process_assets.py).

  1. public/assets/sprites/rifleman.png      512x64   (8 frames de 64x64)
       0-1 idle | 2-5 walk | 6-7 shoot
     fuente: art-src/rifleman_raw.(png|jpg) -> tira horizontal de 8 frames, fondo magenta.
  2. public/assets/sprites/nacho_<arma>.png  1280x64  (20 frames de 64x64)
       frames 18-19 = melee (wind-up, punch), compartidos por las 4 armas.
     fuente: art-src/nacho_melee_raw.(png|jpg) -> tira de >=2 frames, fondo magenta.
  3. public/assets/fx/melee_slash.png        192x48   (4 frames de 48x48), procedural.

Uso:
    python scripts/build_new_sprites.py
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw

from process_assets import (
    ART_SRC_DIR,
    ASSETS_DIR,
    lift_infantry_contrast,
    pack_strip,
    place_frame,
    remove_magenta_background,
    split_horizontal_frames,
)

NACHO_SHEETS = ("nacho_pistol", "nacho_shotgun", "nacho_rocket", "nacho_laser")
KEN_SHEETS = ("ken_pistol", "ken_shotgun", "ken_rocket", "ken_laser")
BASE_FRAMES = 18


def find_raw(stem: str) -> Path | None:
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = ART_SRC_DIR / f"{stem}{ext}"
        if p.is_file():
            return p
    return None


def build_rifleman() -> None:
    src = find_raw("rifleman_raw")
    if not src:
        print("[WARN]    rifleman.png: falta art-src/rifleman_raw")
        return
    frames = split_horizontal_frames(remove_magenta_background(Image.open(src)), 8)
    ref_h = max(f.height for f in frames[:6])
    scale = 52 / ref_h
    cells = [
        place_frame(f, 64, 64, scale, anchor="bottom", x_bias=3 if i == 6 else 0)
        for i, f in enumerate(frames)
    ]
    out = pack_strip([lift_infantry_contrast(cell) for cell in cells], 64, 64)
    dst = ASSETS_DIR / "sprites/rifleman.png"
    out.save(dst, format="PNG", optimize=True)
    print(f"[SHEET]   sprites/rifleman.png  8 frames -> {out.width}x{out.height}")


def build_character_melee(raw_stem: str, sheets: tuple[str, ...]) -> None:
    src = find_raw(raw_stem)
    if not src:
        print(f"[WARN]    {raw_stem}: falta art-src/{raw_stem}")
        return

    frames = split_horizontal_frames(remove_magenta_background(Image.open(src)), 3)[:2]

    # Escala: igualar la altura de la pose de guardia (frame 0) con la altura del idle actual
    ref_sheet = ASSETS_DIR / f"sprites/{sheets[0]}.png"
    with Image.open(ref_sheet) as ref:
        idle_bbox = ref.crop((0, 0, 64, 64)).getbbox()
    idle_h = idle_bbox[3] - idle_bbox[1] if idle_bbox else 52
    scale = (idle_h * 0.95) / frames[0].height

    target_cx = 30  # mismo centro de torso que build_character_weapon_sheets()

    def hips_center(sprite: Image.Image) -> float:
        sw, sh = sprite.size
        px = sprite.load()
        y0, y1 = max(0, sh - 28), max(1, sh - 18)
        xs = [x for y in range(y0, min(sh, y1)) for x in range(sw) if px[x, y][3] >= 128]
        return sum(xs) / len(xs) if xs else sw / 2

    cells: list[Image.Image] = []
    for f in frames:
        nw, nh = max(1, round(f.width * scale)), max(1, round(f.height * scale))
        if nw > 64 or nh > 64:
            clamp = min(64 / nw, 64 / nh)
            nw, nh = max(1, round(nw * clamp)), max(1, round(nh * clamp))
        resized = f.resize((nw, nh), Image.Resampling.NEAREST)
        # umbral duro de alfa (pixel art limpio)
        r, g, b, a = resized.split()
        resized = Image.merge("RGBA", (r, g, b, a.point(lambda v: 255 if v >= 128 else 0)))
        x_bias = round(target_cx - hips_center(resized)) - (64 - nw) // 2
        cells.append(place_frame(resized, 64, 64, 1.0, anchor="bottom", x_bias=x_bias))

    for name in sheets:
        dst = ASSETS_DIR / f"sprites/{name}.png"
        if not dst.is_file():
            print(f"[WARN]    {name}.png no existe")
            continue
        with Image.open(dst) as im:
            base = im.convert("RGBA").crop((0, 0, BASE_FRAMES * 64, 64))
        out = pack_strip(
            [base.crop((i * 64, 0, (i + 1) * 64, 64)) for i in range(BASE_FRAMES)] + cells,
            64,
            64,
        )
        out.save(dst, format="PNG", optimize=True)
        print(f"[SHEET]   sprites/{name}.png  {BASE_FRAMES}+2 frames -> {out.width}x{out.height}")


def build_nacho_melee() -> None:
    build_character_melee("nacho_melee_raw", NACHO_SHEETS)


def build_ken_melee() -> None:
    build_character_melee("ken_melee_raw", KEN_SHEETS)


def build_melee_slash_fx() -> None:
    """4 frames 48x48: arco de tajo blanco->amarillo que se expande y se desvanece (mira a la derecha)."""
    cells: list[Image.Image] = []
    palette = [
        ((255, 255, 255, 255), 14, 4),
        ((255, 244, 180, 255), 17, 4),
        ((255, 200, 90, 220), 19, 3),
        ((255, 140, 50, 130), 21, 2),
    ]
    for color, radius, thick in palette:
        cell = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
        d = ImageDraw.Draw(cell)
        cx, cy = 14, 24
        for step in range(0, 121, 2):
            ang = math.radians(-60 + step)
            for t in range(thick):
                rr = radius + t
                x = round(cx + math.cos(ang) * rr)
                y = round(cy + math.sin(ang) * rr)
                d.point((x, y), fill=color)
        # chispas en el centro del arco
        d.rectangle((cx + radius + thick, cy - 1, cx + radius + thick + 1, cy), fill=color)
        cells.append(cell)
    out = pack_strip(cells, 48, 48)
    dst = ASSETS_DIR / "fx/melee_slash.png"
    dst.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst, format="PNG", optimize=True)
    print(f"[SHEET]   fx/melee_slash.png  4 frames -> {out.width}x{out.height}")


def main() -> None:
    build_rifleman()
    build_nacho_melee()
    build_ken_melee()
    build_melee_slash_fx()


if __name__ == "__main__":
    main()
