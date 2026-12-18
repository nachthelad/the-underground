#!/usr/bin/env python3
"""Draw the eight animation cells of each Stage 4 automaton at game resolution.

Cells 0..3 patrol, 4..5 charge, 6..7 attack. Volt Ray faces left, Depth Mine
is front-on. No resampling, external art or fonts are needed.
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "public" / "assets" / "abyss"

INK = "#110d22"
STEEL = ["#27203b", "#3c3755", "#585476", "#8886a2", "#c5c7d6", "#fff7df"]
GOLD = ["#512539", "#914132", "#cd763b", "#f8b74f", "#fff0ab"]
VIOLET = ["#38173d", "#69205a", "#ad2471", "#ed3586", "#ff88bd", "#ffd1ec"]
CORAL = ["#511736", "#9f203d", "#e53a42", "#ff714c", "#ffb75b", "#fff598"]
ARC = ["#307fa5", "#49dedc", "#ccfffb"]


def ray_wing(d, flip, reach, rake, pulse):
    """Articulate a segmented foil around the fixed shoulder, with a lagging tip."""
    def pt(x, y):
        t = y / 22
        return x + round(rake * t), 24 + flip * round(t * reach)

    def edge(color, *points):
        d.line([pt(x, y) for x, y in points], fill=color)

    def plate(color, *points):
        d.polygon([pt(x, y) for x, y in points], fill=color)

    # Indented trailing edge, with a warm, illuminated leading bevel.
    plate(INK, (11, 2), (16, 9), (27, 16), (40, 22), (44, 22),
          (38, 15), (37, 11), (44, 8), (41, 5), (48, 3), (38, 1))
    plate(STEEL[1], (14, 3), (18, 9), (31, 17), (42, 21), (36, 15),
          (35, 10), (41, 8), (38, 5), (44, 3))
    plate(VIOLET[1], (16, 6), (19, 10), (33, 16), (28, 11), (37, 8), (28, 4))
    edge(VIOLET[3 + pulse], (17, 6), (22, 10), (31, 13))
    edge(VIOLET[4 + pulse], (23, 9), (29, 11))
    plate(STEEL[4], (15, 6), (18, 9), (28, 15), (40, 21), (33, 15), (22, 9))
    edge(STEEL[5], (18, 9), (28, 15), (38, 20))
    edge(STEEL[2], (20, 8), (28, 13), (39, 20))
    edge(INK, (24, 10), (25, 12))
    edge(GOLD[3], (36, 19), (42, 21))
    edge(GOLD[2], (37, 18), (41, 20))
    edge(STEEL[2], (31, 14), (35, 15), (34, 12))
    edge(STEEL[3], (34, 11), (38, 9))
    # Armor slats with magenta conduits just underneath.
    for x, y in [(31, 10), (36, 8), (40, 5)]:
        edge(INK, (x, y), (x - 4, y - 4))
        edge(STEEL[4], (x + 1, y), (x - 2, y - 3))
        edge(VIOLET[3 + pulse], (x + 2, y - 1), (x, y - 3))


def volt_ray(frame):
    im = Image.new("RGBA", (64, 48))
    d = ImageDraw.Draw(im)
    charge, dive = frame in (4, 5), frame >= 6
    pulse = int(frame in (1, 3, 5, 6))
    # Far wing is out of phase with the near wing. On the attack both fold back.
    reach = [20, 16, 12, 17, 21, 23, 10, 12]
    rake = [0, 2, 6, 2, -1, -3, 10, 9][frame]
    for side in (-1, 1):
        i = (frame - 1) % 4 if frame < 4 and side < 0 else frame
        ray_wing(d, side, reach[i], rake, pulse)

    # Chain of articulated tail joints and barbed, glowing stinger.
    joints = []
    for i in range(8):
        wave = math.sin(i * .55 - (frame % 4) * math.pi / 2)
        joints.append((38 + i * 3, 24 + round(wave * i * (.2 if dive else .85))))
    d.line(joints, fill=INK, width=4)
    d.line(joints, fill=VIOLET[2 + pulse], width=2)
    for x, y in joints[:-1]:
        d.rectangle((x - 1, y - 2, x + 1, y + 2), INK)
        d.line((x, y - 1, x, y + 1), STEEL[2])
        d.point((x, y - 1), STEEL[5])
        d.point((x, y + 1), VIOLET[4])
    x, y = joints[-1]
    d.polygon([(x - 1, y), (x, y - 3), (x + 4, y), (x, y + 3)], INK)
    d.line((x, y - 1, x + 2, y), VIOLET[5])
    d.line((x, y + 1, x + 2, y), VIOLET[3])

    # Armored fuselage and twin engine nozzles.
    d.polygon([(7, 25), (11, 20), (20, 16), (31, 16), (46, 21),
               (46, 27), (28, 32), (16, 31), (9, 29)], fill=INK)
    d.polygon([(11, 26), (20, 18), (30, 17), (44, 22),
               (44, 26), (29, 31), (17, 30)], fill=STEEL[1])
    for side in (-1, 1):
        y = 24 + side * 5
        d.polygon([(30, y), (38, y - 2), (43, y - 2),
                   (43, y + 2), (38, y + 2)], INK)
        d.line((35, y, 42, y), GOLD[2])
        d.line((38, y - 1, 41, y - 1), GOLD[4])
        d.line((38, y + 1, 41, y + 1), GOLD[0])
        d.line((42, y - 1, 42, y + 1), STEEL[3])
        flame = 4 + (frame + side) % 3 + (7 if dive else 0)
        d.polygon([(43, y - 1), (43 + flame, y), (43, y + 1)], VIOLET[3])
        d.line((43, y, 41 + flame, y), VIOLET[5])
        d.point((44 + flame, y + side), VIOLET[4])

    d.polygon([(13, 21), (21, 17), (30, 17), (38, 20), (35, 23),
               (28, 25), (21, 21)], STEEL[3])
    d.line([(14, 21), (21, 17), (29, 17), (35, 19)], STEEL[5])
    d.line([(19, 20), (23, 18), (30, 18)], STEEL[4])
    d.line([(22, 20), (27, 22), (31, 22)], STEEL[2])
    d.line([(25, 28), (32, 28), (37, 26)], STEEL[3])
    d.line([(27, 29), (32, 29)], STEEL[4])
    for x in (27, 31, 35):
        d.line((x + 1, 20, x - 2, 26), INK, width=3)
        d.line((x + 2, 21, x - 1, 26), VIOLET[3 + pulse])
        d.line((x + 1, 23, x, 24), VIOLET[5])
        d.point((x, 19), STEEL[5])
    # Ribbed cable collar, running lights on the belly.
    for x in (39, 42, 45):
        d.line((x, 22, x, 26), INK if x != 45 else GOLD[0])
        d.line((x, 22, x, 24), STEEL[3] if x != 45 else GOLD[3])
        d.point((x, 22), STEEL[5])
    d.line((18, 29, 23, 29), VIOLET[2 + pulse])
    d.point((24, 29), GOLD[3])

    # Forward cephalic horns framing the recessed visor.
    for side in (-1, 1):
        def horn(*points):
            return [(x, 24 + side * y) for x, y in points]

        d.polygon(horn((15, 1), (7, 2), (2, 7), (9, 6), (14, 4), (19, 3)), INK)
        d.line(horn((6, 5), (9, 3), (14, 2)), GOLD[2], width=2)
        d.line(horn((5, 6), (9, 4), (13, 3)), GOLD[4])
    d.ellipse((10, 19, 24, 29), INK)
    d.line([(11, 23), (16, 20), (21, 20), (24, 23)], GOLD[2])
    d.line([(12, 22), (16, 20), (20, 20)], GOLD[4])
    d.line([(13, 27), (17, 28), (22, 27)], GOLD[1])
    d.polygon([(11, 24), (16, 22), (22, 22), (19, 26), (13, 26)], VIOLET[2])
    d.line([(12, 24), (17, 23), (20, 23)], VIOLET[4], width=2)
    d.line((14, 24, 17 + pulse, 24), "white")
    if charge or dive:
        d.line((7 - 5 * pulse, 24, 22 + 4 * pulse, 24), VIOLET[4])
        d.line((10, 24, 20, 24), "white")
        d.line((14, 21 - 3 * pulse, 14, 27 + 3 * pulse), VIOLET[4])
        d.line((14, 22, 14, 26), "white")
    return im


def spine(d, angle, extension):
    """A sliding red harpoon in a brass sleeve, projected along the radial axis."""
    c, s = math.cos(angle), math.sin(angle)

    def p(u, v):
        return round(23.5 + u * c - v * s), round(23.5 + u * s + v * c)

    tip = 19 + extension
    d.polygon([p(12, -4), p(17, -3), p(tip, 0), p(17, 3), p(12, 4)], INK)
    d.polygon([p(13, -2), p(17, -2), p(tip - 1, 0), p(17, 2), p(13, 2)], CORAL[2])
    d.line([p(14, -1), p(17, -1), p(tip - 1, 0)], CORAL[4])
    d.line([p(14, 1), p(17, 1)], CORAL[0])
    d.line([p(15, -3), p(15, 3)], GOLD[1], width=2)
    d.line([p(15, -2), p(15, 0)], GOLD[3])


def depth_mine(frame):
    im = Image.new("RGBA", (48, 48))
    d = ImageDraw.Draw(im)
    charge, shoot = frame in (4, 5), frame >= 6
    pulse = int(frame in (1, 3, 5, 6))
    # Counter-rotating spines retract when the mine vents pressure.
    roll = [0, 4, 0, -4, -2, 2, 0, -1][frame]
    for i in range(10):
        degrees = i * 36 + (roll if i % 2 else -roll)
        extension = [1, 2, 1, 0, 3, 4, 0, 1][frame]
        spine(d, math.radians(degrees), extension)

    # Pair of hydraulic pump housings, saltwater jets and aerated exhaust.
    for side in (-1, 1):
        x = 24 + side * 5
        d.rectangle((x - 3, 34, x + 3, 40), INK)
        d.line((x - 2, 39, x + 2, 39), STEEL[3])
        d.line((x - 1, 38, x + 1, 38), GOLD[2])
        length = (frame + side) % 3 + 2 + (2 if shoot else 0)
        d.polygon([(x - 2, 40), (x + 2, 40), (x, 40 + length)], ARC[0])
        d.line((x, 40, x, 39 + length), ARC[1])
        d.line((x - 1, 40, x + 1, 40), ARC[2])
        d.point((x + side, 41 + length), ARC[1])

    # Faceted iron sphere. Quantized diffuse light with edge reflections.
    d.ellipse((8, 8, 39, 39), INK)
    for y in range(9, 39):
        for x in range(9, 39):
            dx, dy = x - 23.5, y - 23.5
            z2 = 14.7 ** 2 - dx * dx - dy * dy
            if z2 < 0:
                continue
            shine = (-dx * .44 - dy * .75 + math.sqrt(z2) * .48) / 14.7
            level = max(0, round(shine * 4 - .4 + ((x ^ y) & 1) * .28))
            if z2 < 23 and shine < 0:
                level = 2
            d.point((x, y), STEEL[level])

    # Orange armor stripe, upper and lower bolted bands.
    d.arc((10, 9, 36, 27), 200, 333, STEEL[5])
    for i in range(3):
        d.arc((10, 11 + i, 37, 22 + i), 4, 176, [INK, GOLD[2], GOLD[1]][i])
        d.arc((10, 27 + i, 37, 34 + i), 6, 174, [GOLD[1], GOLD[3], INK][i])
    for x in (12, 35):
        for y in (19, 29):
            d.rectangle((x - 1, y - 1, x + 1, y + 1), INK)
            d.point((x, y - 1), GOLD[4])
            d.point((x, y), GOLD[2])
    for x in (19, 23, 27):
        d.line((x + 2, 11, x, 14), INK, width=2)
        d.line((x + 3, 12, x + 2, 14), STEEL[5])
    for x in (11, 32):
        for y in (22, 24, 26):
            d.line((x, y, x + 4, y), INK)
            d.point((x if x == 32 else x + 4, y), CORAL[2 + pulse])
    for x in (18, 21, 24, 27):
        d.line((x, 35, x + 1, 36), STEEL[3])
        d.point((x - 1, 35), INK)

    # Retractable pressure gate, illuminated glass iris and discharge flare.
    radius = 8 + (1 if charge else 2 if shoot else 0)
    for i, shade in enumerate((INK, GOLD[2], GOLD[0], INK, CORAL[1], CORAL[3])):
        r = radius - i
        d.ellipse((24 - r, 24 - r, 23 + r, 23 + r), shade)
    r = radius - 1
    d.arc((24 - r, 24 - r, 23 + r, 23 + r), 180, 303, GOLD[4])
    d.ellipse((21, 21, 26, 26), CORAL[3 + pulse])
    d.ellipse((22, 22, 25, 25), CORAL[5])
    d.line((21, 21, 23, 21), "white")
    if charge or shoot:
        span = 4 + 4 * pulse
        d.line((23 - span, 23, 24 + span, 23), CORAL[5], width=2)
        d.line((23, 23 - span, 23, 24 + span), CORAL[5], width=2)
        d.ellipse((20, 20, 27, 27), "white")
    if shoot:
        r = 11 + (frame - 6) * 3
        for a in range(0, 360, 45):
            d.arc((24 - r, 24 - r, 23 + r, 23 + r), a, a + 23, CORAL[5])
    return im


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True, parents=True)
    for draw_cell in (volt_ray, depth_mine):
        cells = [draw_cell(i) for i in range(8)]
        w, h = cells[0].size
        sheet = Image.new("RGBA", (8 * w, h))
        for index, cell in enumerate(cells):
            sheet.paste(cell, (index * w, 0))
        path = OUT / f"{draw_cell.__name__}.png"
        sheet.save(path, optimize=True)
        print(f"Generated {path.name} ({8 * w}x{h}, 8 frames)")
