#!/usr/bin/env python3
"""
Pipeline completo de procesamiento y normalización de assets para "The Underground".

1. Normaliza todos los assets estáticos en public/assets/ (UI, fondos parallax y jefes)
   a las medidas exactas de public/assets/ASSETS_GUIDE.md usando muestreo nearest-neighbor.
2. Procesa los sprite sheets en bruto (con chroma-key magenta #FF00FF), elimina halos,
   recorta y alinea cada frame manteniendo escala consistente por personaje, y exporta
   las tiras horizontales finales en PNG RGBA transparente.

Uso:
    python scripts/process_assets.py
"""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass
from pathlib import Path
from PIL import Image, ImageDraw


ROOT_DIR = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT_DIR / "public" / "assets"
ART_SRC_DIR = ROOT_DIR / "art-src"
RAW_ARTIFACT_DIR = Path(
    r"C:\Users\nacht\.gemini\antigravity\brain\d26ce984-23f6-4ce3-a7f7-e110a366e700"
)
SUPPORTED_EXTS = (".png", ".jpeg", ".jpg", ".webp")


@dataclass(frozen=True)
class StaticAssetSpec:
    rel_path: str
    width: int
    height: int
    mode: str = "exact"  # "exact" | "contain_bottom"


STATIC_SPECS: tuple[StaticAssetSpec, ...] = (
    # UI y Pantallas
    StaticAssetSpec("ui/portrait_1p.png", 48, 48, "exact"),
    StaticAssetSpec("ui/portrait_ken.png", 48, 48, "exact"),
    StaticAssetSpec("ui/title_bg.png", 480, 270, "exact"),
    StaticAssetSpec("ui/victory_bg.png", 480, 270, "exact"),
    StaticAssetSpec("ui/epilogue_bg.png", 480, 270, "exact"),
    StaticAssetSpec("ui/victory_bg_ken.png", 480, 270, "exact"),
    StaticAssetSpec("ui/epilogue_bg_ken.png", 480, 270, "exact"),
    # Fondos Parallax (tileables horizontalmente)
    StaticAssetSpec("backgrounds/stage1_far.png", 480, 270, "exact"),
    StaticAssetSpec("backgrounds/stage1_mid.png", 480, 270, "exact"),
    StaticAssetSpec("backgrounds/stage2_far.png", 480, 270, "exact"),
    StaticAssetSpec("backgrounds/stage2_mid.png", 480, 270, "exact"),
    # Jefes (preservan proporción y anclaje inferior)
    StaticAssetSpec("bosses/terra_dreadnought.png", 136, 116, "contain_bottom"),
    StaticAssetSpec("bosses/vulcan_02.png", 140, 132, "contain_bottom"),
    StaticAssetSpec("bosses/vulcan_claw.png", 44, 30, "exact"),
    StaticAssetSpec("bosses/vulcan_arm.png", 32, 12, "exact"),
    StaticAssetSpec("sprites/pickup_1up.png", 24, 24, "exact"),
    # Tiles de entorno y cajas destructibles
    StaticAssetSpec("tiles/stage1_ground.png", 64, 32, "exact"),
    StaticAssetSpec("tiles/stage1_platform.png", 64, 12, "exact"),
    StaticAssetSpec("tiles/stage2_ground.png", 64, 32, "exact"),
    StaticAssetSpec("tiles/stage2_platform.png", 64, 12, "exact"),
    StaticAssetSpec("tiles/stage2_lava.png", 64, 32, "exact"),
    StaticAssetSpec("tiles/crate.png", 24, 24, "exact"),
    StaticAssetSpec("tiles/crate_damaged.png", 24, 24, "exact"),
)


# ---------------------------------------------------------------------------
# 1. Utilidades de Chroma-Key Magenta y Recorte de Frames
# ---------------------------------------------------------------------------


def magenta_score(r: int, g: int, b: int) -> int:
    """Devuelve qué tan 'magenta chroma-key' (#FF00FF) es un píxel RGB."""
    return min(r, b) - g


def remove_magenta_background(img: Image.Image) -> Image.Image:
    """
    Convierte el fondo magenta #FF00FF (incluyendo variaciones de compresión JPEG)
    en transparencia alfa 0 mediante flood-fill exterior + limpieza de huecos
    internos puramente magenta + despill de halos en los bordes.
    """
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    bg_mask = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def is_outer_magenta(r: int, g: int, b: int) -> bool:
        ms = magenta_score(r, g, b)
        return ms > 52 and r > 95 and b > 95 and g < 165

    def is_inner_hole_magenta(r: int, g: int, b: int) -> bool:
        ms = magenta_score(r, g, b)
        return ms > 95 and r > 140 and b > 140 and g < 120

    # Sembrar todo el perímetro exterior
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, a = px[x, y]
            if a == 0 or is_outer_magenta(r, g, b):
                if not bg_mask[y][x]:
                    bg_mask[y][x] = True
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, a = px[x, y]
            if a == 0 or is_outer_magenta(r, g, b):
                if not bg_mask[y][x]:
                    bg_mask[y][x] = True
                    q.append((x, y))

    # Flood-fill BFS exterior
    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not bg_mask[ny][nx]:
                r, g, b, a = px[nx, ny]
                if a == 0 or is_outer_magenta(r, g, b):
                    bg_mask[ny][nx] = True
                    q.append((nx, ny))

    # Limpiar también huecos internos entre piernas/brazos/patas que son magenta puro
    for y in range(h):
        for x in range(w):
            if not bg_mask[y][x]:
                r, g, b, a = px[x, y]
                if a == 0 or is_inner_hole_magenta(r, g, b):
                    bg_mask[y][x] = True
                    q.append((x, y))

    # Expandir 1 paso desde huecos internos a píxeles de compresión JPEG adyacentes
    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not bg_mask[ny][nx]:
                r, g, b, a = px[nx, ny]
                if is_outer_magenta(r, g, b):
                    bg_mask[ny][nx] = True
                    q.append((nx, ny))

    # Aplicar máscara de transparencia
    for y in range(h):
        for x in range(w):
            if bg_mask[y][x]:
                px[x, y] = (0, 0, 0, 0)

    # Pasada de limpieza de halo/fringe (2 iteraciones en píxeles pegados a alfa=0)
    for _ in range(2):
        to_clear: list[tuple[int, int]] = []
        to_despill: list[tuple[int, int, tuple[int, int, int, int]]] = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                touches_bg = False
                for nx, ny in (
                    (x - 1, y),
                    (x + 1, y),
                    (x, y - 1),
                    (x, y + 1),
                ):
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        touches_bg = True
                        break
                if not touches_bg:
                    continue
                ms = magenta_score(r, g, b)
                if ms > 35:
                    to_clear.append((x, y))
                elif ms > 12:
                    # Despill suave: neutralizar exceso de R y B sobre G
                    cap = min(255, g + 10)
                    nr = min(r, cap)
                    nb = min(b, cap)
                    to_despill.append((x, y, (nr, g, nb, 255)))
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)
        for x, y, col in to_despill:
            px[x, y] = col

    return rgba


def split_horizontal_frames(
    rgba: Image.Image, expected_count: int
) -> list[Image.Image]:
    """
    Detecta exactamente `expected_count` frames en una tira horizontal usando
    proyección vertical de píxeles opacos y fusionando fragmentos cercanos
    (como chispas, humo o casquillos) que pertenecen al mismo frame.
    """
    w, h = rgba.size
    alpha = rgba.getchannel("A")
    a_px = alpha.load()

    col_counts = [0] * w
    for x in range(w):
        cnt = 0
        for y in range(h):
            if a_px[x, y] > 16:
                cnt += 1
        col_counts[x] = cnt

    # Extraer segmentos horizontales contiguos con píxeles opacos
    segments: list[list[int]] = []
    in_seg = False
    start = 0
    for x, cnt in enumerate(col_counts):
        if cnt > 0 and not in_seg:
            start = x
            in_seg = True
        elif cnt == 0 and in_seg:
            segments.append([start, x])
            in_seg = False
    if in_seg:
        segments.append([start, w])

    # Filtrar ruido aislado de 1-2 px de ancho y muy poca altura
    cleaned: list[list[int]] = []
    for s, e in segments:
        total_px = sum(col_counts[s:e])
        if total_px >= 12:
            cleaned.append([s, e])
    segments = cleaned

    # Fusionar el par de segmentos con menor hueco entre sí hasta quedar con expected_count
    while len(segments) > expected_count:
        best_idx = 0
        best_gap = 10**9
        for i in range(len(segments) - 1):
            gap = segments[i + 1][0] - segments[i][1]
            if gap < best_gap:
                best_gap = gap
                best_idx = i
        segments[best_idx][1] = segments[best_idx + 1][1]
        segments.pop(best_idx + 1)

    # Si por alguna razón dos sprites se tocaron y quedaron menos segmentos,
    # dividir el segmento más ancho en su columna de menor densidad central
    while len(segments) < expected_count and segments:
        widest_idx = max(
            range(len(segments)), key=lambda i: segments[i][1] - segments[i][0]
        )
        s, e = segments[widest_idx]
        mid_l = s + (e - s) // 3
        mid_r = e - (e - s) // 3
        split_x = min(range(mid_l, max(mid_l + 1, mid_r)), key=lambda x: col_counts[x])
        segments[widest_idx : widest_idx + 1] = [[s, split_x], [split_x, e]]

    frames: list[Image.Image] = []
    for s, e in segments:
        slice_im = rgba.crop((s, 0, e, h))
        bbox = slice_im.getbbox()
        if bbox:
            frames.append(slice_im.crop(bbox))
        else:
            frames.append(slice_im)
    return frames


def place_frame(
    sprite: Image.Image,
    cell_w: int,
    cell_h: int,
    scale: float,
    anchor: str = "bottom",
    y_shift: int = 0,
    x_bias: int = 0,
) -> Image.Image:
    """
    Escala un frame recortado con NEAREST manteniendo proporción y lo ubica
    en una celda `cell_w x cell_h` anclado abajo o centrado.
    """
    sw, sh = sprite.size
    nw = max(1, round(sw * scale))
    nh = max(1, round(sh * scale))

    # Salvaguarda si algún frame sobresale de la celda (ej. muzzle flash muy ancho)
    if nw > cell_w or nh > cell_h:
        clamp = min(cell_w / nw, cell_h / nh)
        nw = max(1, round(nw * clamp))
        nh = max(1, round(nh * clamp))

    resized = sprite.resize((nw, nh), Image.Resampling.NEAREST)
    cell = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
    ox = (cell_w - nw) // 2 + x_bias
    ox = max(0, min(cell_w - nw, ox))
    if anchor == "bottom":
        oy = cell_h - nh + y_shift
    else:
        oy = (cell_h - nh) // 2 + y_shift
    oy = max(0, min(cell_h - nh, oy))
    cell.paste(resized, (ox, oy), resized)
    return cell


def pack_strip(cells: list[Image.Image], cell_w: int, cell_h: int) -> Image.Image:
    strip = Image.new("RGBA", (cell_w * len(cells), cell_h), (0, 0, 0, 0))
    for i, cell in enumerate(cells):
        strip.paste(cell, (i * cell_w, 0), cell)
    return strip


def find_raw_artifact(prefix: str) -> Path | None:
    matches = sorted(RAW_ARTIFACT_DIR.glob(f"{prefix}*.jpg")) + sorted(
        RAW_ARTIFACT_DIR.glob(f"{prefix}*.png")
    )
    return matches[-1] if matches else None


# ---------------------------------------------------------------------------
# 2. Normalización de Assets Estáticos (UI, Fondos, Jefes)
# ---------------------------------------------------------------------------


def find_static_source(spec: StaticAssetSpec) -> Path | None:
    target = ASSETS_DIR / spec.rel_path
    stem = target.stem
    parent = target.parent
    for ext in SUPPORTED_EXTS:
        cand = parent / f"{stem}{ext}"
        if cand.is_file():
            return cand
    for ext in SUPPORTED_EXTS:
        matches = list(ASSETS_DIR.rglob(f"{stem}{ext}"))
        if matches:
            return matches[0]
    return None


def process_static_assets() -> None:
    print("=== 1. Normalizando assets estáticos (UI, fondos, jefes) ===")
    for spec in STATIC_SPECS:
        src = find_static_source(spec)
        dst = ASSETS_DIR / spec.rel_path
        if src is None:
            print(f"[SKIP]    {spec.rel_path:<32} (no encontrado)")
            continue

        with Image.open(src) as im:
            orig_w, orig_h = im.size
            orig_fmt = (im.format or src.suffix.lstrip(".")).upper()
            orig_kb = src.stat().st_size / 1024

            already_exact = (
                src.resolve() == dst.resolve()
                and orig_w == spec.width
                and orig_h == spec.height
                and orig_fmt == "PNG"
            )
            if already_exact:
                print(
                    f"[OK]      {spec.rel_path:<32} {orig_w}x{orig_h} PNG ({orig_kb:.1f} KB)"
                )
                continue

            rgba = im.convert("RGBA")
            if spec.mode == "contain_bottom":
                bbox = rgba.getbbox()
                if bbox:
                    rgba = rgba.crop(bbox)
                sw, sh = rgba.size
                scale = min(spec.width / sw, spec.height / sh)
                out = place_frame(rgba, spec.width, spec.height, scale, anchor="bottom")
            else:
                out = rgba.resize((spec.width, spec.height), Image.Resampling.NEAREST)

        dst.parent.mkdir(parents=True, exist_ok=True)
        out.save(dst, format="PNG", optimize=True)
        if src.resolve() != dst.resolve() and src.exists():
            src.unlink()
        new_kb = dst.stat().st_size / 1024
        print(
            f"[RESIZED] {spec.rel_path:<32} {orig_w}x{orig_h} ({orig_kb:.1f} KB) -> "
            f"{spec.width}x{spec.height} NEAREST ({new_kb:.1f} KB)"
        )


# ---------------------------------------------------------------------------
# 3. Procesamiento de los 7 Sprite Sheets
# ---------------------------------------------------------------------------


def build_player_sheet() -> None:
    idle_src = find_raw_artifact("player_idle")
    run_src = find_raw_artifact("player_run")
    act_src = find_raw_artifact("player_actions")
    if not (idle_src and run_src and act_src):
        print("[WARN]    player.png: faltan tiras en bruto")
        return

    idle_frames = split_horizontal_frames(
        remove_magenta_background(Image.open(idle_src)), 4
    )
    run_frames = split_horizontal_frames(
        remove_magenta_background(Image.open(run_src)), 6
    )
    act_frames = split_horizontal_frames(
        remove_magenta_background(Image.open(act_src)), 6
    )

    jump_frames = act_frames[0:2]
    crouch_frames = act_frames[2:4]
    shoot_frames = act_frames[4:6]

    # Altura objetivo consistente: de pie = 52px dentro de 64x64; agachado = 38px
    stand_target_h = 52
    crouch_target_h = 38

    idle_scale = stand_target_h / max(f.height for f in idle_frames)
    run_scale = stand_target_h / max(f.height for f in run_frames)
    # Usar la altura del frame shoot[0] (sin humo arriba) como referencia de pie en actions
    act_stand_h = shoot_frames[0].height
    act_scale = stand_target_h / act_stand_h
    crouch_scale = crouch_target_h / max(f.height for f in crouch_frames)

    cells: list[Image.Image] = []
    for f in idle_frames:
        cells.append(place_frame(f, 64, 64, idle_scale, anchor="bottom"))
    for f in run_frames:
        cells.append(place_frame(f, 64, 64, run_scale, anchor="bottom"))
    for f in jump_frames:
        cells.append(place_frame(f, 64, 64, act_scale, anchor="bottom", y_shift=-4))
    for f in crouch_frames:
        cells.append(place_frame(f, 64, 64, crouch_scale, anchor="bottom"))
    for idx, f in enumerate(shoot_frames):
        # En shoot[0] el fogonazo extiende el sprite a la derecha: compensar ligeramente hacia derecha
        bias = 3 if idx == 0 else 1
        cells.append(place_frame(f, 64, 64, act_scale, anchor="bottom", x_bias=bias))

    out = pack_strip(cells, 64, 64)
    dst = ASSETS_DIR / "sprites/player.png"
    dst.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst, format="PNG", optimize=True)
    print(
        f"[SHEET]   sprites/player.png             16 frames -> {out.width}x{out.height} ({dst.stat().st_size / 1024:.1f} KB)"
    )


def lift_infantry_contrast(frame: Image.Image) -> Image.Image:
    src = frame.convert("RGBA")
    out = src.copy()
    original, lifted = src.load(), out.load()
    width, height = src.size
    for y in range(height):
        for x in range(width):
            red, green, blue, alpha = original[x, y]
            if alpha < 128:
                continue
            luma = (54 * red + 183 * green + 19 * blue) / 256
            edge = any(
                nx < 0 or ny < 0 or original[nx, ny][3] < 96
                for nx, ny in ((x - 1, y), (x, y - 1))
            )
            lift = max(0, round((145 - luma) * (0.29 if edge else 0.11)))
            lifted[x, y] = (
                min(255, red + lift),
                min(255, green + lift),
                min(255, blue + lift),
                alpha,
            )
    return out


def build_shield_trooper_sheet() -> None:
    src = find_raw_artifact("shield_trooper_raw")
    if not src:
        print("[WARN]    shield_trooper.png: falta tira en bruto")
        return

    frames = split_horizontal_frames(remove_magenta_background(Image.open(src)), 8)
    # Altura uniforme basada en los frames de idle/walk (52px en celda 64x64)
    ref_h = max(f.height for f in frames[:6])
    scale = 52 / ref_h

    cells: list[Image.Image] = []
    for idx, f in enumerate(frames):
        bias = 3 if idx == 6 else 0  # compensar fogonazo en shoot frame 0
        cells.append(place_frame(f, 64, 64, scale, anchor="bottom", x_bias=bias))

    out = pack_strip([lift_infantry_contrast(cell) for cell in cells], 64, 64)
    dst = ASSETS_DIR / "sprites/shield_trooper.png"
    out.save(dst, format="PNG", optimize=True)
    print(
        f"[SHEET]   sprites/shield_trooper.png     8 frames  -> {out.width}x{out.height} ({dst.stat().st_size / 1024:.1f} KB)"
    )


def build_spider_drone_sheet() -> None:
    src = find_raw_artifact("spider_drone_raw")
    if not src:
        print("[WARN]    spider_drone.png: falta tira en bruto")
        return

    frames = split_horizontal_frames(remove_magenta_background(Image.open(src)), 6)
    max_w = max(f.width for f in frames)
    max_h = max(f.height for f in frames)
    scale = min(44 / max_w, 44 / max_h)

    # Ligero vaivén vertical en hover (frames 0-3) y centrado firme en telegraph (4-5)
    hover_shifts = [0, -1, 1, 0, 0, 0]
    cells = [
        place_frame(f, 48, 48, scale, anchor="center", y_shift=hover_shifts[i])
        for i, f in enumerate(frames)
    ]

    out = pack_strip(cells, 48, 48)
    dst = ASSETS_DIR / "sprites/spider_drone.png"
    out.save(dst, format="PNG", optimize=True)
    print(
        f"[SHEET]   sprites/spider_drone.png       6 frames  -> {out.width}x{out.height} ({dst.stat().st_size / 1024:.1f} KB)"
    )


def synthesize_mech_move_frames(base_cell: Image.Image) -> list[Image.Image]:
    """
    A partir del frame base real del Mech Walker (96x96), genera 2 frames de idle
    y 4 frames de caminata cuadrúpeda pesada separando el torso/pelvis central de
    las patas exteriores izquierda y derecha para evitar cualquier grieta central.
    """
    w, h = base_cell.size
    split_y = 60

    # Bajar ligeramente el tinte rojo del cañón en el frame base para estado neutral
    neutral = base_cell.copy()
    px = neutral.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0 and x > 55 and 38 <= y <= 60 and r > 170 and g < 90 and b < 70:
                px[x, y] = (int(r * 0.72), int(g * 0.95 + 18), int(b * 0.95 + 22), a)

    upper = neutral.crop((0, 0, w, split_y + 4))
    pelvis = neutral.crop((32, split_y, 64, h))
    leg_back = neutral.crop((0, split_y, 38, h))
    leg_front = neutral.crop((58, split_y, w, h))

    def compose(body_dy: int, back_dx: int, back_dy: int, front_dx: int, front_dy: int) -> Image.Image:
        frame = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        # Pelvis central anclada siempre debajo para cero grietas
        frame.paste(pelvis, (32, min(h - pelvis.height, split_y + max(0, body_dy))), pelvis)
        # Patas exteriores animadas (siempre con margen interior solapado a la pelvis)
        bx = max(0, min(w - leg_back.width, back_dx))
        by = min(h - leg_back.height, split_y + back_dy)
        fx = max(0, min(w - leg_front.width, 58 + front_dx))
        fy = min(h - leg_front.height, split_y + front_dy)
        frame.paste(leg_back, (bx, by), leg_back)
        frame.paste(leg_front, (fx, fy), leg_front)
        # Torso superior encima
        frame.paste(upper, (0, max(0, body_dy)), upper)
        return frame

    # 0-1: Idle (respiración/vibración hidráulica)
    idle_0 = compose(0, 0, 0, 0, 0)
    idle_1 = compose(1, 0, 0, 0, 0)

    # 2-5: Walk (ciclo de 4 pasos cuadrúpedo pesado sin grietas)
    walk_0 = compose(-1, 1, -2, -1, 0)
    walk_1 = compose(1, 0, 0, 0, 0)
    walk_2 = compose(-1, -1, 0, 1, -2)
    walk_3 = compose(1, 0, 0, 0, 0)

    return [idle_0, idle_1, walk_0, walk_1, walk_2, walk_3]


def build_mech_walker_sheet() -> None:
    atk_src = find_raw_artifact("mech_attack")
    if not atk_src:
        print("[WARN]    mech_walker.png: falta mech_attack en bruto")
        return

    atk_frames = split_horizontal_frames(remove_magenta_background(Image.open(atk_src)), 4)
    # Escala basada en los frames de telegraph (sin el fogonazo gigante del shoot)
    ref_w = max(f.width for f in atk_frames[:2])
    ref_h = max(f.height for f in atk_frames[:2])
    scale = min(84 / ref_w, 82 / ref_h)

    telegraph_0 = place_frame(atk_frames[0], 96, 96, scale, anchor="bottom", x_bias=-2)
    telegraph_1 = place_frame(atk_frames[1], 96, 96, scale, anchor="bottom", x_bias=-2)
    shoot_0 = place_frame(atk_frames[2], 96, 96, scale, anchor="bottom", x_bias=3)
    shoot_1 = place_frame(atk_frames[3], 96, 96, scale, anchor="bottom", x_bias=0)

    move_src = find_raw_artifact("mech_move")
    if move_src:
        move_frames = split_horizontal_frames(
            remove_magenta_background(Image.open(move_src)), 6
        )
        m_scale = min(
            84 / max(f.width for f in move_frames),
            82 / max(f.height for f in move_frames),
        )
        move_cells = [
            place_frame(f, 96, 96, m_scale, anchor="bottom", x_bias=-2)
            for f in move_frames
        ]
    else:
        move_cells = synthesize_mech_move_frames(telegraph_0)

    cells = move_cells + [telegraph_0, telegraph_1, shoot_0, shoot_1]
    out = pack_strip(cells, 96, 96)
    dst = ASSETS_DIR / "sprites/mech_walker.png"
    out.save(dst, format="PNG", optimize=True)
    print(
        f"[SHEET]   sprites/mech_walker.png        10 frames -> {out.width}x{out.height} ({dst.stat().st_size / 1024:.1f} KB)"
    )


def draw_pixel_ally_sheet() -> Image.Image:
    """
    Dibuja un sprite sheet 16-bit artesanal nativo (48x48, 6 frames = 288x48)
    para el operario rebelde con casco amarillo y mameluco naranja mirando derecha:
    Frames 0-1: captive (sentado atado con cuerdas)
    Frames 2-5: run (escapando corriendo y saludando con el brazo en alto)
    """
    OUTLINE = (20, 16, 18, 255)
    HELM_HI = (254, 240, 138, 255)
    HELM_MD = (250, 204, 21, 255)
    HELM_SH = (180, 120, 14, 255)
    SKIN_HI = (247, 204, 152, 255)
    SKIN_MD = (224, 168, 114, 255)
    SKIN_SH = (176, 118, 76, 255)
    HAIR = (68, 44, 32, 255)
    SUIT_HI = (251, 146, 60, 255)
    SUIT_MD = (234, 88, 12, 255)
    SUIT_SH = (154, 52, 18, 255)
    STRAP = (71, 85, 105, 255)
    BUCKLE = (226, 232, 240, 255)
    BOOT_HI = (78, 60, 48, 255)
    BOOT_SH = (38, 30, 28, 255)
    ROPE_HI = (253, 224, 71, 255)
    ROPE_MD = (217, 119, 6, 255)
    ROPE_SH = (120, 53, 15, 255)

    def rect(d: ImageDraw.ImageDraw, x: int, y: int, w: int, h: int, col: tuple[int, int, int, int]) -> None:
        if w > 0 and h > 0:
            d.rectangle([x, y, x + w - 1, y + h - 1], fill=col)

    def draw_head(d: ImageDraw.ImageDraw, cx: int, top_y: int, looking_up: bool = False) -> None:
        # Casco industrial amarillo con contorno oscuro y visera derecha
        rect(d, cx - 5, top_y + 1, 10, 5, OUTLINE)
        rect(d, cx - 4, top_y, 8, 2, OUTLINE)
        rect(d, cx - 4, top_y + 1, 8, 4, HELM_MD)
        rect(d, cx - 3, top_y + 1, 5, 2, HELM_HI)
        rect(d, cx - 4, top_y + 4, 8, 1, HELM_SH)
        # Visera sobresaliendo hacia la derecha
        rect(d, cx - 6, top_y + 5, 14, 2, OUTLINE)
        rect(d, cx - 5, top_y + 5, 12, 1, HELM_MD)
        rect(d, cx + 2, top_y + 5, 5, 1, HELM_HI)

        # Cara mirando derecha
        fy = top_y + 7
        rect(d, cx - 4, fy, 9, 7, OUTLINE)
        rect(d, cx - 3, fy, 7, 6, SKIN_MD)
        rect(d, cx - 1, fy, 4, 4, SKIN_HI)
        rect(d, cx - 3, fy + 4, 7, 2, SKIN_SH)
        # Pelo/patilla izquierda
        rect(d, cx - 3, fy, 2, 4, HAIR)
        # Ojo y boca
        eye_y = fy + (1 if looking_up else 2)
        rect(d, cx + 2, eye_y, 2, 2, OUTLINE)
        rect(d, cx + 1, fy + 4, 2, 1, OUTLINE)

    def make_captive(wiggle: int) -> Image.Image:
        im = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        cx = 24 + wiggle
        # Piernas dobladas/sentado en el suelo (y = 38..48)
        rect(d, cx - 7, 38, 15, 7, OUTLINE)
        rect(d, cx - 6, 39, 13, 5, SUIT_MD)
        rect(d, cx - 5, 39, 10, 2, SUIT_HI)
        rect(d, cx - 6, 42, 13, 2, SUIT_SH)
        # Botas al frente derecho
        rect(d, cx + 5, 42, 6, 6, OUTLINE)
        rect(d, cx + 6, 43, 4, 4, BOOT_HI)
        rect(d, cx + 6, 45, 4, 2, BOOT_SH)
        rect(d, cx - 9, 43, 6, 5, OUTLINE)
        rect(d, cx - 8, 44, 4, 3, BOOT_SH)

        # Torso en mameluco naranja (y = 26..39)
        rect(d, cx - 6, 26, 12, 14, OUTLINE)
        rect(d, cx - 5, 27, 10, 12, SUIT_MD)
        rect(d, cx - 4, 27, 6, 9, SUIT_HI)
        rect(d, cx - 5, 35, 10, 4, SUIT_SH)
        # Tiradores y hebilla
        rect(d, cx - 3, 27, 2, 11, STRAP)
        rect(d, cx + 2, 27, 2, 11, STRAP)
        rect(d, cx - 3, 30, 2, 1, BUCKLE)
        rect(d, cx + 2, 30, 2, 1, BUCKLE)

        # Cuerdas doradas atando el torso
        for ry in (31, 35):
            rect(d, cx - 7, ry, 14, 3, OUTLINE)
            rect(d, cx - 6, ry + 1, 12, 1, ROPE_MD)
            rect(d, cx - 4, ry + 1, 5, 1, ROPE_HI)
        # Nudo central brillante
        rect(d, cx - 1, 32, 4, 4, OUTLINE)
        rect(d, cx, 33, 2, 2, ROPE_HI)
        rect(d, cx, 34, 2, 1, ROPE_SH)

        draw_head(d, cx, 13 + (1 if wiggle else 0), looking_up=bool(wiggle))
        return im

    def make_run(step: int) -> Image.Image:
        im = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        cx = 24
        bob = -2 if step in (0, 2) else 0
        ty = 23 + bob  # top del torso

        # Posiciones de piernas (stride de 4 frames más compacto y natural)
        # (back_leg_dx, back_foot_y, front_leg_dx, front_foot_y)
        strides = [
            (-4, 45, 3, 48),
            (-1, 47, 1, 48),
            (3, 45, -4, 48),
            (1, 47, -1, 48),
        ]
        bdx, bfy, fdx, ffy = strides[step]

        # Pierna trasera (más oscura)
        rect(d, cx + bdx - 2, ty + 11, 5, max(5, bfy - (ty + 11) - 4), OUTLINE)
        rect(d, cx + bdx - 1, ty + 12, 3, max(4, bfy - (ty + 12) - 4), SUIT_SH)
        rect(d, cx + bdx - 2, bfy - 5, 6, 5, OUTLINE)
        rect(d, cx + bdx - 1, bfy - 4, 4, 3, BOOT_SH)

        # Brazo trasero agitándose
        arm_y = ty + (2 if step % 2 == 0 else 4)
        rect(d, cx - 8, arm_y, 5, 4, OUTLINE)
        rect(d, cx - 7, arm_y + 1, 3, 2, SUIT_SH)

        # Torso en mameluco naranja
        rect(d, cx - 5, ty, 11, 13, OUTLINE)
        rect(d, cx - 4, ty + 1, 9, 11, SUIT_MD)
        rect(d, cx - 3, ty + 1, 6, 8, SUIT_HI)
        rect(d, cx - 4, ty + 9, 9, 3, SUIT_SH)
        rect(d, cx - 2, ty + 1, 2, 10, STRAP)
        rect(d, cx + 2, ty + 1, 2, 10, STRAP)
        rect(d, cx - 2, ty + 4, 2, 1, BUCKLE)
        rect(d, cx + 2, ty + 4, 2, 1, BUCKLE)

        # Pierna delantera
        rect(d, cx + fdx - 2, ty + 11, 6, max(5, ffy - (ty + 11) - 4), OUTLINE)
        rect(d, cx + fdx - 1, ty + 12, 4, max(4, ffy - (ty + 12) - 4), SUIT_MD)
        rect(d, cx + fdx, ty + 12, 2, max(3, ffy - (ty + 13) - 4), SUIT_HI)
        rect(d, cx + fdx - 2, ffy - 5, 7, 5, OUTLINE)
        rect(d, cx + fdx - 1, ffy - 4, 5, 3, BOOT_HI)
        rect(d, cx + fdx - 1, ffy - 2, 5, 1, BOOT_SH)

        # Brazo delantero levantado saludando al escapar
        wave_dx = 1 if step in (0, 1) else -1
        rect(d, cx + 4, ty - 6, 4, 10, OUTLINE)
        rect(d, cx + 5, ty - 3, 2, 6, SUIT_HI)
        rect(d, cx + 4 + wave_dx, ty - 8, 4, 4, OUTLINE)
        rect(d, cx + 5 + wave_dx, ty - 7, 2, 2, SKIN_HI)

        draw_head(d, cx + 1, ty - 13, looking_up=False)
        return im

    cells = [
        make_captive(0),
        make_captive(1),
        make_run(0),
        make_run(1),
        make_run(2),
        make_run(3),
    ]
    return pack_strip(cells, 48, 48)


def build_ally_npc_sheet() -> None:
    src = find_raw_artifact("pow_worker_spritesheet") or find_raw_artifact("ally_npc_raw")
    dst = ASSETS_DIR / "sprites/ally_npc.png"
    if src:
        frames = split_horizontal_frames(remove_magenta_background(Image.open(src)), 6)
        # Escala única humana consistente entre arrodillado (captive) y corriendo con brazo en alto (run)
        ref_run_h = max(f.height for f in frames[2:])
        scale = 46 / ref_run_h
        cells = [place_frame(f, 48, 48, scale, anchor="bottom") for f in frames]
        out = pack_strip(cells, 48, 48)
    else:
        out = draw_pixel_ally_sheet()

    out.save(dst, format="PNG", optimize=True)
    print(
        f"[SHEET]   sprites/ally_npc.png           6 frames  -> {out.width}x{out.height} ({dst.stat().st_size / 1024:.1f} KB)"
    )


def build_pickups_sheet() -> None:
    src = find_raw_artifact("pickups_raw")
    if not src:
        print("[WARN]    pickups.png: falta tira en bruto")
        return

    frames = split_horizontal_frames(remove_magenta_background(Image.open(src)), 4)
    cells: list[Image.Image] = []
    for f in frames:
        scale = min(20 / f.width, 20 / f.height)
        cells.append(place_frame(f, 24, 24, scale, anchor="bottom"))

    out = pack_strip(cells, 24, 24)
    dst = ASSETS_DIR / "sprites/pickups.png"
    out.save(dst, format="PNG", optimize=True)
    print(
        f"[SHEET]   sprites/pickups.png            4 frames  -> {out.width}x{out.height} ({dst.stat().st_size / 1024:.1f} KB)"
    )


def build_explosion_sheet() -> None:
    src = find_raw_artifact("explosion_raw")
    if not src:
        print("[WARN]    explosion.png: falta tira en bruto")
        return

    frames = split_horizontal_frames(remove_magenta_background(Image.open(src)), 8)
    # Escala única global para que la explosión crezca y se disipe de forma natural
    max_dim = max(max(f.width, f.height) for f in frames)
    scale = 60 / max_dim

    cells = [place_frame(f, 64, 64, scale, anchor="center") for f in frames]
    out = pack_strip(cells, 64, 64)
    dst = ASSETS_DIR / "fx/explosion.png"
    dst.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst, format="PNG", optimize=True)
    print(
        f"[SHEET]   fx/explosion.png               8 frames  -> {out.width}x{out.height} ({dst.stat().st_size / 1024:.1f} KB)"
    )


def build_character_weapon_sheets(
    specs: list[tuple[str, str, set[int]]],
    shoot_up_filename: str,
) -> None:
    """
    Procesa los 4 sprite sheets 4x4 de un personaje (pistol, shotgun, rocket, laser)
    desde art-src/<raw_name>, anexa los 2 frames de jump_up desde
    art-src/<shoot_up_filename> (grilla 4x2) y exporta las tiras horizontales
    1152x64 (18 frames de 64x64) con NEAREST (luego build_new_sprites anexa melee
    para completar los 20 frames / 1280x64).

    Mapa de frames (idéntico en los 4 sheets):
      0-1: idle | 2-3: aim_up | 4-7: run | 8-9: jump | 10-11: jump_down
      12-13: crouch | 14-15: shoot | 16-17: jump_up
    """
    jump_indices = {8, 9, 10, 11, 16, 17}
    alpha_threshold = 128

    def clean_and_trim(cell: Image.Image) -> Image.Image:
        rgba = cell.convert("RGBA")
        r, g, b, a = rgba.split()
        a_clean = a.point(lambda v: 255 if v >= alpha_threshold else 0)
        rgba = Image.merge("RGBA", (r, g, b, a_clean))
        bbox = a_clean.getbbox()
        return rgba.crop(bbox) if bbox else rgba

    extracted: list[tuple[str, list[Image.Image]]] = []
    global_max_w = 1
    global_max_h = 1
    raw_cell_h = 512.0

    for raw_name, dst_rel, flip_indices in specs:
        src = ART_SRC_DIR / raw_name
        if not src.is_file():
            print(f"[WARN]    {dst_rel}: falta art-src/{raw_name}")
            continue

        with Image.open(src) as im:
            rgba = im.convert("RGBA")
            w, h = rgba.size
            cw = w / 4
            ch = h / 4
            raw_cell_h = ch

            frames: list[Image.Image] = []
            for idx in range(16):
                row, col = divmod(idx, 4)
                cell = rgba.crop(
                    (
                        round(col * cw),
                        round(row * ch),
                        round((col + 1) * cw),
                        round((row + 1) * ch),
                    )
                )
                trimmed = clean_and_trim(cell)
                if idx in flip_indices:
                    trimmed = trimmed.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                global_max_w = max(global_max_w, trimmed.width)
                global_max_h = max(global_max_h, trimmed.height)
                frames.append(trimmed)

            extracted.append((dst_rel, frames))

    if not extracted:
        return

    # Cargar los 2 frames de jump_up por arma desde art-src/<shoot_up_filename> (4 cols x 2 rows)
    shoot_up_src = ART_SRC_DIR / shoot_up_filename
    shoot_up_by_col: list[list[Image.Image]] = []
    shoot_up_max_w = 1
    shoot_up_max_h = 1
    shoot_up_cell_h = raw_cell_h

    if shoot_up_src.is_file():
        with Image.open(shoot_up_src) as im:
            rgba = im.convert("RGBA")
            w, h = rgba.size
            cw = w / 4
            ch = h / 2
            shoot_up_cell_h = ch
            for col in range(4):
                col_frames: list[Image.Image] = []
                for row in range(2):
                    cell = rgba.crop(
                        (
                            round(col * cw),
                            round(row * ch),
                            round((col + 1) * cw),
                            round((row + 1) * ch),
                        )
                    )
                    trimmed = clean_and_trim(cell)
                    shoot_up_max_w = max(shoot_up_max_w, trimmed.width)
                    shoot_up_max_h = max(shoot_up_max_h, trimmed.height)
                    col_frames.append(trimmed)
                shoot_up_by_col.append(col_frames)
    else:
        print(f"[WARN]    art-src/{shoot_up_filename} no encontrado; se omiten frames jump_up")

    # Escala proporcional uniforme entre los 4 sheets (deja 2px de margen superior para aim_up)
    scale = min(62 / global_max_w, 62 / global_max_h)
    shoot_up_scale = min(
        scale * (raw_cell_h / shoot_up_cell_h),
        62 / shoot_up_max_w,
        62 / shoot_up_max_h,
    )

    def torso_center_x(sprite: Image.Image, frame_idx: int) -> float:
        """
        Estima el centro horizontal del torso/pelvis del frame ya escalado,
        evitando que el cañón del arma o una pierna extendida desplace el cuerpo
        lateralmente durante la animación de correr o disparar.
        """
        sw, sh = sprite.size
        px = sprite.load()
        if frame_idx in (12, 13):  # crouch
            y0, y1 = max(0, sh - 20), max(1, sh - 10)
        elif frame_idx in (10, 11):  # jump_down
            y0, y1 = max(0, sh - 26), max(1, sh - 14)
        else:
            y0, y1 = max(0, sh - 28), max(1, sh - 18)
        xs = [x for y in range(y0, min(sh, y1)) for x in range(sw) if px[x, y][3] >= 128]
        return (sum(xs) / len(xs)) if xs else (sw / 2)

    target_cx = 30  # centro del torso ligeramente a la izquierda para dar espacio al arma a la derecha

    for weapon_idx, (dst_rel, base_frames) in enumerate(extracted):
        extra_frames = (
            shoot_up_by_col[weapon_idx] if weapon_idx < len(shoot_up_by_col) else []
        )
        all_frames: list[tuple[Image.Image, float]] = [
            (f, scale) for f in base_frames
        ] + [(f, shoot_up_scale) for f in extra_frames]

        cells: list[Image.Image] = []
        for idx, (frame, frame_scale) in enumerate(all_frames):
            anchor = "center" if idx in jump_indices else "bottom"
            nw = max(1, round(frame.width * frame_scale))
            nh = max(1, round(frame.height * frame_scale))
            if nw > 64 or nh > 64:
                clamp = min(64 / nw, 64 / nh)
                nw = max(1, round(nw * clamp))
                nh = max(1, round(nh * clamp))
            resized = frame.resize((nw, nh), Image.Resampling.NEAREST)
            cx = torso_center_x(resized, idx)
            default_ox = (64 - nw) // 2
            desired_ox = round(target_cx - cx)
            x_bias = desired_ox - default_ox
            cells.append(
                place_frame(frame, 64, 64, frame_scale, anchor=anchor, x_bias=x_bias)
            )

        out = pack_strip(cells, 64, 64)
        dst = ASSETS_DIR / dst_rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        out.save(dst, format="PNG", optimize=True)
        print(
            f"[SHEET]   {dst_rel:<30} {len(cells)} frames -> {out.width}x{out.height} ({dst.stat().st_size / 1024:.1f} KB)"
        )


def build_nacho_weapon_sheets() -> None:
    build_character_weapon_sheets(
        [
            ("nacho_pistol_raw.png", "sprites/nacho_pistol.png", {3}),
            ("nacho_shotgun_raw.png", "sprites/nacho_shotgun.png", set()),
            ("nacho_rocket_raw.png", "sprites/nacho_rocket.png", set()),
            ("nacho_laser_raw.png", "sprites/nacho_laser.png", set()),
        ],
        "nacho_shoot_up.png",
    )


def build_ken_weapon_sheets() -> None:
    build_character_weapon_sheets(
        [
            ("ken_pistol_raw.png", "sprites/ken_pistol.png", {3}),
            ("ken_shotgun_raw.png", "sprites/ken_shotgun.png", set()),
            ("ken_rocket_raw.png", "sprites/ken_rocket.png", set()),
            ("ken_laser_raw.png", "sprites/ken_laser.png", set()),
        ],
        "ken_shoot_up.png",
    )


def verify_all_outputs() -> None:
    expected: dict[str, tuple[int, int]] = {
        "ui/portrait_1p.png": (48, 48),
        "ui/portrait_ken.png": (48, 48),
        "ui/title_bg.png": (480, 270),
        "ui/victory_bg.png": (480, 270),
        "ui/epilogue_bg.png": (480, 270),
        "ui/victory_bg_ken.png": (480, 270),
        "ui/epilogue_bg_ken.png": (480, 270),
        "backgrounds/stage1_far.png": (480, 270),
        "backgrounds/stage1_mid.png": (480, 270),
        "backgrounds/stage2_far.png": (480, 270),
        "backgrounds/stage2_mid.png": (480, 270),
        "bosses/terra_dreadnought.png": (136, 116),
        "bosses/vulcan_02.png": (140, 132),
        "bosses/vulcan_claw.png": (44, 30),
        "bosses/vulcan_arm.png": (32, 12),
        "sprites/pickup_1up.png": (24, 24),
        "tiles/stage1_ground.png": (64, 32),
        "tiles/stage1_platform.png": (64, 12),
        "tiles/stage2_ground.png": (64, 32),
        "tiles/stage2_platform.png": (64, 12),
        "tiles/stage2_lava.png": (64, 32),
        "tiles/crate.png": (24, 24),
        "tiles/crate_damaged.png": (24, 24),
        "sprites/player.png": (1024, 64),
        "sprites/nacho_pistol.png": (1280, 64),
        "sprites/nacho_shotgun.png": (1280, 64),
        "sprites/nacho_rocket.png": (1280, 64),
        "sprites/nacho_laser.png": (1280, 64),
        "sprites/ken_pistol.png": (1280, 64),
        "sprites/ken_shotgun.png": (1280, 64),
        "sprites/ken_rocket.png": (1280, 64),
        "sprites/ken_laser.png": (1280, 64),
        "sprites/shield_trooper.png": (512, 64),
        "sprites/rifleman.png": (512, 64),
        "fx/melee_slash.png": (192, 48),
        "sprites/spider_drone.png": (288, 48),
        "sprites/mech_walker.png": (960, 96),
        "sprites/ally_npc.png": (288, 48),
        "sprites/pickups.png": (96, 24),
        "fx/explosion.png": (512, 64),
        "convoy/far.png": (480, 270),
        "convoy/near.png": (480, 270),
        "convoy/player_cart.png": (145, 25),
        "convoy/wagon_rescue.png": (95, 17),
        "convoy/wagon_guard.png": (95, 14),
        "convoy/locomotive_closed.png": (235, 75),
        "convoy/locomotive.png": (235, 75),
        "convoy/jet_trooper.png": (48, 48),
        "convoy/rail_main.png": (64, 36),
        "convoy/rail_upper.png": (64, 18),
        "convoy/fg_pillar.png": (96, 270),
        "convoy/parachute.png": (32, 24),
        "convoy/board_arrow.png": (24, 24),
        "convoy/jet_trooper_sheet.png": (288, 48),
        "convoy/rifleman_leap.png": (192, 64),
        "convoy/trooper_leap.png": (192, 64),
        "convoy/deck_fire.png": (120, 26),
        "convoy/glow.png": (96, 96),
        "convoy/tunnel_haze.png": (128, 48),
        "convoy/tunnel_lamp.png": (28, 54),
        "convoy/gantry.png": (48, 270),
        "convoy/semaphore.png": (128, 64),
        "convoy/steam_puff.png": (28, 20),
        "convoy/rail_spark.png": (6, 6),
        "convoy/fuel_drum.png": (24, 28),
        "convoy/steam_valve.png": (36, 44),
        "convoy/steam_valve_open.png": (36, 44),
        "convoy/signal_beacon.png": (128, 36),
        "convoy/player_cart_sheet.png": (580, 25),
        "convoy/wagon_rescue_sheet.png": (380, 17),
        "convoy/wagon_guard_sheet.png": (380, 14),
        "convoy/locomotive_sheet.png": (3760, 75),
        "convoy/viaduct_arch.png": (160, 168),
        "convoy/bg_silo.png": (96, 136),
        "convoy/bg_train.png": (240, 38),
        "convoy/exhaust_fan.png": (256, 64),
        "convoy/winch_gear.png": (84, 84),
        "convoy/light_shaft.png": (96, 156),
        "convoy/catenary_cable.png": (160, 36),
        "convoy/substation.png": (72, 132),
        "mine/glow.png": (96, 96),
        "mine/shaft.png": (104, 148),
        "mine/lamp.png": (28, 61),
        "mine/cable.png": (68, 104),
        "mine/cap.png": (16, 12),
        "mine/post.png": (12, 32),
        "mine/rail.png": (64, 16),
        "mine/cart.png": (72, 46),
        "mine/gear.png": (96, 96),
        "mine/pump.png": (86, 154),
        "mine/gate.png": (156, 152),
        "mine/shutter.png": (112, 132),
        "mine/furnace.png": (112, 132),
        "mine/rubble.png": (114, 56),
        "mine/chain.png": (8, 16),
        "mine/hook.png": (30, 26),
        "mine/cargo.png": (88, 34),
        "mine/barricade.png": (80, 48),
        "mine/cache.png": (36, 34),
        "mine/valve.png": (54, 76),
        "mine/broken.png": (54, 76),
        "mine/scrap.png": (12, 10),
        "mine/dent.png": (12, 14),
        "mine/round.png": (24, 12),
        "mine/heavy.png": (40, 20),
        "mine/mist.png": (30, 20),
        "mine/drop.png": (6, 8),
        "mine/terra.png": (544, 580),
        "mine/walker_damaged.png": (1728, 96),
        "mine/shock.png": (144, 18),
        "mine/stomp.png": (768, 96),
        "mine/turret.png": (1496, 720),
        "mine/wreck.png": (136, 116),
        "citadel/exit.png": (480, 270),
        "citadel/far.png": (1440, 270),
        "citadel/mid.png": (2880, 270),
        "citadel/ground.png": (128, 32),
        "citadel/platform.png": (64, 12),
        "citadel/pole.png": (12, 32),
        "citadel/shell.png": (10, 19),
        "citadel/plate.png": (47, 33),
        "citadel/skirt.png": (44, 23),
        "citadel/wreck.png": (164, 104),
        "citadel/engine_cover.png": (59, 38),
        "citadel/coaxial.png": (35, 14),
        "citadel/tracks.png": (648, 16),
        "citadel/fuel.png": (288, 52),
        "citadel/sniper.png": (384, 64),
        "citadel/flight.png": (106, 18),
        "citadel/pennant.png": (216, 20),
        "citadel/rifle.png": (43, 18),
        "citadel/barrels.png": (37, 15),
        "citadel/cannon.png": (910, 65),
        "citadel/turret.png": (384, 40),
        "citadel/bastion.png": (1968, 312),
        "abyss/far.png": (960, 270),
        "abyss/mid.png": (960, 270),
        "abyss/ground.png": (64, 32),
        "abyss/platform.png": (64, 12),
        "abyss/pole.png": (12, 32),
        "abyss/water.png": (256, 192),
        "abyss/foam.png": (128, 12),
        "abyss/bubble.png": (6, 6),
        "abyss/fish.png": (96, 12),
        "abyss/dynamo.png": (672, 48),
        "abyss/volt_ray.png": (512, 48),
        "abyss/depth_mine.png": (384, 48),
        "abyss/leviathan.png": (3072, 152),
        "foundry/glow.png": (96, 96),
        "foundry/heat_haze.png": (128, 48),
        "foundry/lamp.png": (28, 58),
        "foundry/ember.png": (6, 6),
        "foundry/slag_drop.png": (8, 10),
        "foundry/cryo_mist.png": (28, 20),
        "foundry/post.png": (12, 32),
        "foundry/cap.png": (16, 12),
        "foundry/rail.png": (64, 16),
        "foundry/chain.png": (8, 16),
        "foundry/chimney.png": (76, 150),
        "foundry/bulkhead.png": (36, 210),
        "foundry/crucible.png": (56, 40),
        "foundry/crucible_tipped.png": (56, 40),
        "foundry/crucible_latch.png": (26, 24),
        "foundry/cryo_valve.png": (48, 64),
        "foundry/cryo_valve_open.png": (48, 64),
        "foundry/condenser.png": (38, 38),
        "foundry/lava_surge.png": (192, 28),
        "foundry/slag_pour.png": (128, 112),
        "foundry/magma_orb.png": (96, 24),
        "foundry/vulcan_sheet.png": (2240, 132),
        "foundry/vulcan_claw_sheet.png": (176, 30),
    }

    print("\n=== 3. Verificación final de los 17 assets de ASSETS_GUIDE.md ===")
    ok = 0
    for rel, (ew, eh) in expected.items():
        p = ASSETS_DIR / rel
        if not p.is_file():
            print(f"[MISSING] {rel}")
            continue
        with Image.open(p) as im:
            w, h = im.size
            status = "OK" if (w, h) == (ew, eh) else f"MISMATCH (esperado {ew}x{eh})"
            if status == "OK":
                ok += 1
            print(
                f"[{status:<7}] {rel:<32} {w}x{h} {im.mode:<4} ({p.stat().st_size / 1024:.1f} KB)"
            )
    print(f"\nTotal verificados: {ok}/{len(expected)} assets exactamente en especificación.")


def build_boss_sprites() -> None:
    """
    Si existen sprites 16-bit generados de jefes con fondo magenta en
    RAW_ARTIFACT_DIR, limpia el chroma-key, recorta y ancla con NEAREST.
    """
    boss_jobs = [
        ("terra_dreadnought_laser_eye", "bosses/terra_dreadnought.png", 136, 116, "bottom"),
        ("vulcan02_boss_sprite", "bosses/vulcan_02.png", 140, 132, "bottom"),
        ("vulcan_hydraulic_pincer_claw", "bosses/vulcan_claw.png", 44, 30, "center"),
    ]
    for prefix, rel_dst, tw, th, anchor in boss_jobs:
        src = find_raw_artifact(prefix)
        if not src:
            continue
        rgba = remove_magenta_background(Image.open(src))
        bbox = rgba.getbbox()
        if bbox:
            rgba = rgba.crop(bbox)
        sw, sh = rgba.size
        scale = min(tw / sw, th / sh)
        out = place_frame(rgba, tw, th, scale, anchor=anchor)
        dst = ASSETS_DIR / rel_dst
        dst.parent.mkdir(parents=True, exist_ok=True)
        out.save(dst, format="PNG", optimize=True)
        print(
            f"[BOSS]    {rel_dst:<32} {sw}x{sh} -> {out.width}x{out.height} NEAREST ({dst.stat().st_size / 1024:.1f} KB)"
        )


def build_new_sprites() -> None:
    # Rifleman, melee de Nacho (frames 18-19 de las hojas de armas) y FX de tajo
    from build_new_sprites import main as build_new

    build_new()


def main() -> None:
    process_static_assets()
    print("\n=== 2. Procesando y ensamblando sprite sheets y jefes ===")
    build_boss_sprites()
    build_nacho_weapon_sheets()
    build_ken_weapon_sheets()
    build_player_sheet()
    build_shield_trooper_sheet()
    build_spider_drone_sheet()
    build_mech_walker_sheet()
    build_ally_npc_sheet()
    build_pickups_sheet()
    build_explosion_sheet()
    build_new_sprites()
    verify_all_outputs()


if __name__ == "__main__":
    main()
