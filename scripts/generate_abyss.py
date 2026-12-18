#!/usr/bin/env python3
"""Draw the submerged city and brass pressure-lock tiles at native resolution."""

from math import cos, hypot, pi, sin, sqrt, tau
from pathlib import Path
from random import Random

from PIL import Image, ImageColor, ImageDraw


OUT = Path(__file__).resolve().parents[1] / 'public' / 'assets' / 'abyss'
W, H = 960, 270
INK = '#08121f'
STEEL = ['#101a2c', '#16283a', '#203950', '#315465', '#4e7780', '#70948e']
BRASS = ['#191829', '#3e3135', '#634637', '#916344', '#bc8953', '#f0c480']


def mix(a, b, t):
    return tuple(round(u + (v - u) * t) for u, v in zip(a, b))


def halo(im, x, y, radius, color, amount=0.5):
    """Stepped, dithered pool of light around a lamp."""
    px = im.load()
    rgb = ImageColor.getrgb(color)
    for j in range(max(0, y - radius), min(im.height, y + radius + 1)):
        for i in range(max(0, x - radius), min(im.width, x + radius + 1)):
            v = max(0, 1 - hypot(i - x, j - y) / radius)
            alpha = amount * int(16 * v * v + ((i ^ j) & 1) / 2) / 16
            if alpha:
                if px[i, j][3]:
                    px[i, j] = mix(px[i, j], rgb, alpha)
                else:
                    px[i, j] = (*rgb, round(255 * alpha))


def sea():
    """Light refracted through two ceiling fissures, banded by depth."""
    rng = Random(9)
    im = Image.new('RGBA', (W, H))
    px = im.load()
    stops = ['#101632', '#142853', '#18436a', '#13607c', '#168394', '#27a99e',
             '#58cec2', '#9de4c9', '#d7f9d5']
    colors = [ImageColor.getrgb(s) for s in stops]
    ramp = [mix(a, b, i / 8) for a, b in zip(colors, colors[1:]) for i in range(8)]
    # Refract the rays outwards as they descend. Narrow, bright slivers run
    # along the edges of broad light shafts and vanish first with depth.
    bands = [(-119, 25, .3), (-91, 7, .34), (-55, 41, .82), (-42, 4, .4),
             (-12, 18, 1.1), (8, 4, .47), (38, 24, .7), (97, 55, .45)]
    rays = []
    for x in range(W // 2):
        d = x - 240
        rays.append(sum(max(0, 1 - abs((d - pos) / width) ** 2) * power
                        for pos, width, power in bands)
                    + 0.13 * (sin(x * .67) + sin(x * .28)))
    for y in range(H):
        for x in range(W):
            d = (x + 30 + .38 * y + 47 * sin(x * tau / W + pi * .42)) % 480 - 240
            radius = hypot(d * .7, y * .78)
            ray = rays[int(d / (1 + y * .003) + 240) % 480]
            depth = max(0, 1 - radius / 244)
            intensity = 5.1 * depth + 1.1 - .003 * y + depth * 1.45 * ray
            # Large cloudy patches and occasional ordered dither.
            intensity += (sin(x * tau / 120 + y * .04) + sin(x * tau / 48 - y * .08)) * .07
            value = intensity * 8 + .7 * ((x + y) % 2) + rng.uniform(-.7, .7)
            px[x, y] = ramp[min(len(ramp) - 1, max(0, int(value)))]
    return im


def cave(d, rng, x, y, width, height, palette):
    """A ragged half-submerged buttress built of overlapping rock facets."""
    for i in range(28):
        dx = rng.randint(-width, width)
        h = int(height * (1 - abs(dx / width)) * rng.uniform(.32, 1.0))
        w = rng.randint(6, 26)
        u = x + dx
        path = [(u - w, y), (u + w, y), (u + w // 2, y + int(h * .64)),
                (u + 4, y + int(h * .78)), (u + 3, y + int(h * .95)),
                (u, y + h), (u - w // 2, y + int(h * .53))]
        d.polygon(path, rng.choice(palette[:2]))
        if dx > 0:
            d.polygon(path[1:5] + [(u + w // 4, y + h // 2)], palette[2])
        else:
            d.polygon(path[-2:] + [(u - w, y), (u - 2, y + h // 2)], palette[2])


def school(d, rng, x, y, direction):
    for _ in range(33):
        xx = x + int(rng.gauss(0, 32))
        yy = y + int(rng.gauss(0, 6) + 9 * sin(xx / 36))
        n = rng.choice([2, 3, 3, 4, 5])
        c = rng.choice(['#165369', '#205e70', '#1b6780'])
        if n > 3:
            d.line((xx, yy - 1, xx + (n - 3) * direction, yy - 1), c)
        d.line((xx, yy, xx + n * direction, yy), c)
        tx = xx + (n + 1) * direction
        d.line((tx, yy - 1, tx, yy + 1), c)


def ray(d, x, y, scale):
    """A manta seen from below, banking into the light."""
    for color, path in [
        ('#175168', [(20, -3), (46, -8), (60, -8), (76, -11), (90, -16),
                     (79, -11), (62, -7), (41, -6), (12, 0)]),
        ('#164862', [(-25, -2), (-23, -5), (-16, -6), (-11, -13), (3, -23),
                     (7, -29), (6, -19), (12, -12), (23, -4), (37, -3),
                     (32, -1), (24, -1), (8, 5), (-4, 13), (-10, 22), (-15, 25),
                     (-13, 21), (-11, 16), (-13, 9), (-18, 5), (-25, 4),
                     (-29, 6), (-27, 2), (-24, 1), (-23, 0), (-31, 0), (-33, -4)]),
        ('#267086', [(-20, 3), (-11, 3), (-4, 1), (16, -1), (7, 2),
                     (-6, 10), (-9, 14), (-12, 7)]),
        ('#257185', [(-14, -6), (-11, -13), (3, -23), (-8, -12)])]:
        d.polygon([(x + round(i * scale), y + round(j * scale)) for i, j in path], color)


# Deepest skyline first. Less contrast, warmer pendant lights at the front.
CITY = [
    ['#176079', '#1a677c', '#1c7084', '#258394', '#329697', '#55a6a2', '#75bdab'],
    ['#153552', '#163f5d', '#174966', '#1b5671', '#257186', '#518e97', '#b9a67d'],
    ['#0f213e', '#102b49', '#153753', '#164660', '#21617a', '#c98357', '#ffcc75'],
]


def tower(d, rng, x, y, w, tier):
    """Setback skyscrapers with fluted piers, vertical window banks and fins."""
    p = CITY[tier]
    style = rng.randrange(3)
    for j in range(3):
        width = max(2, round(w * (.36 + .32 * j)))
        if style == 0 and j == 0:
            d.ellipse((x - width, y - width, x + width, y + width), p[1], p[3])
        elif style == 1 and j == 0:
            d.line((x, y - w * 2, x, y), p[1])
            d.line((x - 1, y - w, x - 1, y), p[2])
            d.point((x, y - w * 2), p[6])
        u, v = x - width, x + width
        d.rectangle((u, y, v, H), p[1], p[0])
        d.rectangle((u + 1, y + 1, x, H), p[2])
        d.line((u, y, v, y), p[3])
        d.line((u, y, u, H), p[4])
        if tier > 0:
            d.line((u + 2, y + 1, u + 2, H), p[3])
            d.line((v - 2, y + 1, v - 2, H), p[0])
        if j < 2:
            d.line((u + 2, y + 2, v - 1, y + 2), p[4])
            y += rng.randint(3, 6 + tier * 3)
    for px in range(u + 3, v - 1, 4 if tier < 2 else 6):
        d.line((px, y - 4, px, H), p[0])
        d.line((px + 1, y - 3, px + 1, H), p[3])
        for py in range(y + 4, 248, 5 + tier):
            light = rng.choices([0, 3, 4, 5, 6], [32, 14, 8, 4, 1])[0]
            d.line((px + 2, py, px + 2, py + 1 + tier), p[light])
            if tier == 2:
                d.line((px + 3, py, px + 3, py + 3), p[max(0, light - 1)])
    if style == 2:
        for yy in range(y + 3, H, 17):
            d.rectangle((u - 1, yy, v + 1, yy + 2), p[1])
            d.line((u - 1, yy, v + 1, yy), p[4])


def dome(d, x, y, r):
    """Ribbed glass cupola with a lit drum and a gilded spire."""
    lo, md, hi, gold = '#0d213d', '#14435d', '#348290', '#edb66c'
    a, b = x - r, x + r
    d.rectangle((a, y, b, H), md, lo)
    # Reflection falls across the glass. The vertical ribs follow meridians.
    grad = ['#112a47', '#103652', '#134966', '#195879', '#1a7187',
            '#2b8c94', '#51a8a2', '#7ebca9', '#b0d8bd']
    for i in range(r):
        w = int(sqrt(r * r - i * i))
        for j in range(-w, w + 1):
            normal = sqrt(max(0, 1 - (i*i + j*j) / (r*r)))
            value = (normal * .45 + (i - j) * .50 / r)
            spec = max(0, 1 - hypot(j / r + .53, i / r - .6) * 4)
            tone = int(value * 6 + spec * 4 + .4 * ((i + j) % 2))
            d.point((x + j, y - i), grad[max(0, min(8, tone))])
        for rib in range(-4, 5):
            u = x + round(w * sin(rib * pi / 8))
            d.point((u, y - i), lo)
            if r > 28:
                d.point((u - 1, y - i), hi if rib < 1 else md)
    for i in (0, r // 2, r * 4 // 5):
        w = int(sqrt(r*r - i*i))
        d.rectangle((x - w, y - i, x + w, y - i + 1), lo)
        d.line((x - w, y - i, x + w // 2, y - i), hi)
    d.line((x, y - r - 25, x, y - r), lo)
    d.rectangle((x - 2, y - r - 12, x + 2, y - r), md, lo)
    d.rectangle((x - 6, y - r - 4, x + 6, y - r + 1), md, lo)
    d.line((x - 5, y - r - 3, x + 3, y - r - 3), '#b48b5d')
    d.point((x, y - r - 25), gold)
    for i in range(a + 2, b - 3, 7):
        d.rectangle((i, y + 3, i + 4, H), lo)
        d.line((i - 1, y + 3, i - 1, H), hi)
        d.line((i + 1, y + 5, i + 1, y + 13), '#915145')
        d.line((i + 2, y + 4, i + 2, y + 13), gold)
        d.line((i + 3, y + 5, i + 3, y + 13), '#c77f51')
        d.line((i, y + 8, i + 4, y + 8), lo)
    for i in (0, 16, 20):
        d.rectangle((a - 2, y + i, b + 2, y + i + 2), lo)
        d.line((a - 2, y + i, b + 2, y + i), hi)
        d.line((a + 4, y + i + 1, x + 2, y + i + 1), '#92634b')
    # A terraced portal down the front of the drum.
    for i in range(3):
        w = r // 2 - i * r // 10
        yy = y + 38 - 6 * i
        d.rectangle((x - w, yy, x + w, H), md, lo)
        d.line((x - w, yy, x - w, H), hi)
        d.line((x - w + 2, yy, x - w + 2, H), lo)
        d.line((x - w, yy, x + w, yy), '#428090')
        d.line((x + w - 2, yy, x + w - 2, H), lo)
    for u in (x - 3, x, x + 3):
        d.line((u, y + 30, u, y + 58), '#be7955')
        d.line((u + 1, y + 31, u + 1, y + 59), lo)


def searchlight(im, x, y, slope):
    px = im.load()
    for h in range(y):
        width = 2 + h // 7
        u = round(x + slope * h)
        for j in range(-width, width + 1):
            if 0 <= u + j < W:
                value = (1 - h / y) ** 2 * (.62 - .22 * (j / width) ** 2)
                px[u + j, y - h] = mix(px[u + j, y - h], (162, 241, 217), value)
    halo(im, x, y, 19, '#79fff8')
    ImageDraw.Draw(im).line((x - 2, y, x + 2, y), '#d0ffed')


def transit(d, x, y, dx, dy):
    """Suspended maglev rail descending into the mist."""
    p = CITY[2]
    for i in range(0, dx, 11):
        u, v = x + i, y + round(i * dy / dx)
        d.line((u, v, u + 10, v + 8), p[1], 2)
        d.line((u, v + 7, u + 10, v + 1), p[1], 2)
        if i % 55 == 0:
            d.rectangle((u - 2, v, u + 3, H), p[0])
            d.line((u - 1, v, u - 1, H), p[3])
            d.line((u - 3, v + 7, u + 3, v + 7), p[4])
            d.point((u - 1, v - 1), p[6])
    for j, color in enumerate([4, 1, 0, 2, 3]):
        d.line((x, y + j, x + dx, y + dy + j), p[color])
    d.line((x, y + 8, x + dx, y + dy + 8), p[0], 2)


def viaduct(d, x1, x2, y, tier):
    p = CITY[tier]
    for x in range(x1, x2 - 39, 40):
        d.rectangle((x - 2, y + 4, x + 2, H), p[0])
        d.line((x, y + 6, x, H), p[2])
        for inset in range(4):
            d.arc((x + inset, y + inset + 1, x + 40 - inset, y + 45),
                  180, 360, p[0 if inset != 1 else 3])
    d.rectangle((x1, y, x2, y + 4), p[0])
    for x in range(x1, x2, 6):
        d.line((x, y - 4, x, y + 1), p[1])
        d.line((x, y + 1, x + 3, y + 1), p[3])
        if x % 5 == 0:
            d.point((x, y - 4), p[6])
    for j in (-4, 0):
        d.line((x1, y + j, x2, y + j), p[3])


def city():
    im = sea()
    d = ImageDraw.Draw(im)
    rng = Random(27)
    cave(d, rng, 467, -10, 144, 150, ['#154667', '#143958', '#1d6072'])
    cave(d, rng, 875, -14, 76, 138, ['#193b5a', '#103151', '#175171'])
    for x in range(12, W - 12, 10):
        tower(d, rng, x, rng.randint(103, 181), rng.randint(4, 9), 0)
    viaduct(d, 0, W, 156, 1)
    for x in range(11, W - 11, 18):
        dx = (x + 60) % 480 - 240
        y = int(151 - .25 * abs(dx)) + rng.randint(-27, 38)
        tower(d, rng, x, y, rng.randint(6, 11), 1)
    viaduct(d, 0, W, 184, 1)
    for x, y, slope in [(139, 148, .58), (298, 131, -.28),
                        (543, 136, .3), (701, 146, .76), (811, 132, -.57)]:
        searchlight(im, x, y, slope)
    school(d, rng, 276, 85, 1)
    school(d, rng, 627, 62, -1)
    ray(d, 145, 85, .83)
    ray(d, 691, 104, .52)
    ray(d, 739, 82, .3)
    # Bright ocean haze keeps the nearer skyline legible.
    for x, y in [(130, 171), (239, 158), (549, 156), (720, 177), (808, 153)]:
        halo(im, x, y, 126, '#56ddd3', .63)
    viaduct(d, 88, 369, 202, 2)
    viaduct(d, 369, 824, 174, 2)
    transit(d, 42, 139, 286, 41)
    transit(d, 480, 134, 132, 29)
    transit(d, 568, 191, 264, -52)
    for spec in [(41, 86, 24), (76, 115, 15), (111, 149, 17), (254, 173, 16),
                 (294, 128, 16), (381, 119, 16), (417, 139, 19), (454, 65, 22),
                 (493, 104, 17), (542, 121, 12), (695, 152, 26), (757, 147, 15),
                 (788, 99, 16), (834, 81, 16), (861, 129, 14), (904, 151, 25)]:
        tower(d, rng, *spec, 2)
    for spec in [(84, 188, 23), (333, 135, 32), (609, 174, 53), (908, 139, 36)]:
        dome(d, *spec)
    for x, y in [(322, 144), (579, 181), (624, 184), (902, 149)]:
        halo(im, x, y, 33, '#ff8939', .39)
    for x, y in [(333, 78), (609, 96), (908, 78)]:
        halo(im, x, y, 10, '#ff8542', .57)
    for x, y in [(20, 270), (199, 270), (427, 270), (761, 270), (950, 270)]:
        cave(d, rng, x, y, 169, -87, ['#0e213b', '#102842', '#183856'])
    for x, y in [(148, 221), (221, 218), (445, 192), (704, 206), (856, 194)]:
        halo(im, x, y, 97, '#3d96ad', .57)
    # Rock at the join, drawn once then split so the panorama wraps cleanly.
    rock = Image.new('RGBA', (134, H))
    cave(ImageDraw.Draw(rock), rng, 67, 270, 47, -246, ['#102842', '#102642', '#183856'])
    for x in (-67, W - 67):
        im.alpha_composite(rock, (x, 0))
    return im


def rivet(d, x, y, p=STEEL):
    d.rectangle((x, y, x + 1, y + 1), INK)
    d.point((x, y), p[5])


def plate(d, u, v, w, h, p=STEEL):
    """Machine panel with chamfered corners and a recessed inner field."""
    a, b = u + w - 1, v + h - 1
    d.rounded_rectangle((u, v, a, b), radius=2, fill=p[2], outline=INK)
    d.line((u + 2, v + 1, a - 2, v + 1), p[4])
    d.line((u + 1, v + 2, u + 1, b - 2), p[3])
    d.line((a - 1, v + 2, a - 1, b - 2), p[0])
    d.line((u + 2, b - 1, a - 2, b - 1), p[1])
    if w >= 9 and h >= 9:
        for x in (u + 2, a - 3):
            for y in (v + 2, b - 3):
                rivet(d, x, y, p)


def cylinder(d, x, y, length, width, p=BRASS, horizontal=False):
    profile = [0, 2, 4, 5, 4, 3, 3, 2, 2, 1, 0, 1, 3, 0]
    for i in range(width):
        color = INK if i == 0 or i == width - 1 else p[profile[i * len(profile) // width]]
        if horizontal:
            d.line((x, y + i, x + length - 1, y + i), color)
        else:
            d.line((x + i, y, x + i, y + length - 1), color)


def turbine(d, x, y, r):
    """Counterweighted vane impeller nested in a bolted cast-iron ring."""
    for i, color in enumerate([INK, STEEL[4], STEEL[2], STEEL[1], BRASS[3], BRASS[1], INK]):
        a = r - i
        d.ellipse((x - a, y - a, x + a, y + a), color)

    def xy(a, scale):
        return x + round(cos(a) * scale), y + round(sin(a) * scale)

    for j in range(12):
        angle = j * tau / 12
        rivet(d, *xy(angle, r - 2))
        path = [xy(angle, 2), xy(angle + .5, r * .51),
                xy(angle + .58, r - 7), xy(angle + .23, r - 7),
                xy(angle + .16, r * .5)]
        d.polygon(path, STEEL[2])
        d.line(path[:3], STEEL[3])
        d.line(path[-2:], STEEL[1])
    for a, c in [(r // 4, INK), (r // 4 - 1, BRASS[3]), (r // 4 - 2, BRASS[1]),
                 (r // 7, STEEL[2]), (r // 7 - 1, STEEL[3])]:
        d.ellipse((x - a, y - a, x + a, y + a), c)


def tread(d, rng):
    for x in range(64):
        local = x % 8
        d.point((x, 0), '#fff7bc' if local else '#ffa945')
        d.point((x, 1), '#dd8731' if local in (1, 2, 5, 6) else '#8c4e2f')
        d.point((x, 2), '#ffe291' if local == 4 else BRASS[2])
        d.point((x, 3), INK)
        if rng.random() < .15:
            d.point((x, 1), BRASS[2])


def floor():
    im = Image.new('RGBA', (64, 32), INK)
    d = ImageDraw.Draw(im)
    rng = Random(10)
    tread(d, rng)
    for x in range(64):
        for y in range(4, 9):
            phase = (x + y) % 16
            paint = ['#f3bc56', '#de8c31', '#e79433', '#ca7229', '#82452c']
            color = paint[y - 4] if phase < 8 else STEEL[3 if y == 4 else 1]
            if rng.random() < .14:
                color = BRASS[rng.randrange(3)]
            d.point((x, y), color)
    cylinder(d, 0, 11, 64, 9, STEEL, horizontal=True)
    cylinder(d, 0, 19, 64, 7, horizontal=True)
    cylinder(d, 0, 27, 64, 6, STEEL, horizontal=True)
    for x in (22, 55):
        plate(d, x - 1, 11, 6, 17)
        rivet(d, x + 1, 14)
        rivet(d, x + 1, 23)
    plate(d, 0, 9, 20, 24)
    plate(d, 27, 9, 27, 24)
    d.rectangle((32, 15, 48, 26), INK)
    for y in range(16, 26, 2):
        d.line((33, y, 47, y), STEEL[3 if y > 18 else 2])
    for i, color in enumerate([INK, BRASS[4], BRASS[1], INK, '#10718d', '#27cabf']):
        d.ellipse((2 + i, 13 + i, 16 - i, 27 - i), color)
    d.line((7, 19, 10, 18), '#adffda')
    return im


def platform():
    im = Image.new('RGBA', (64, 12))
    d = ImageDraw.Draw(im)
    tread(d, Random(19))
    for i in range(0, 64, 8):
        a, b = (4, 10) if i % 16 == 0 else (10, 4)
        d.line((i, a, i + 8, b), INK, 3)
        d.line((i, a, i + 8, b), BRASS[4])
        d.line((i, a + 1, i + 8, b + 1), BRASS[2])
        if i % 16 == 0:
            d.rectangle((i, 4, i + 3, 10), BRASS[3], INK)
            rivet(d, i + 1, 6, BRASS)
    d.line((0, 10, 63, 10), '#7f5842')
    d.line((0, 11, 63, 11), INK)
    return im


def pole():
    im = Image.new('RGBA', (12, 32))
    d = ImageDraw.Draw(im)
    cylinder(d, 1, 0, 32, 10, STEEL)
    for y in (3, 10):
        cylinder(d, 0, y, 4, 12)
        d.line((0, y, 11, y), BRASS[2])
        d.line((0, y + 3, 11, y + 3), INK)
        for x in (2, 7):
            rivet(d, x, y + 1, BRASS)
    return im


def arch(d, x, y, side):
    """Quarter-round rib of a pressure window with brass inlay."""
    for i, c in enumerate([INK, STEEL[4], STEEL[1], STEEL[3], STEEL[2],
                           STEEL[2], STEEL[1], BRASS[3], BRASS[2], INK]):
        r = y - i - 10
        u = x + side * (y + 3)
        d.arc((u - r, y - r, u + r, y + r),
              180 if side > 0 else 270, 270 if side > 0 else 360, c, 2)
    for i in range(1, 9):
        angle = pi * i / 18
        v = y - round((y - 15) * sin(angle))
        u = x + side * (y + 3 - round((y - 15) * cos(angle)))
        rivet(d, u, v)
    # Short angled brace across the corner.
    u, v = x + side * 20, y - 40
    for offset, color in enumerate([INK, STEEL[3], STEEL[2], STEEL[1], INK]):
        d.line((u, v + offset, u + side * (v - 19), 19 + offset), color)


def lamp(im, d, x, y):
    d.line((x, 12, x, y), INK, 2)
    for j in range(22, y, 5):
        d.ellipse((x - 1, j, x + 2, j + 3), INK)
        d.point((x + 1, j + 1), STEEL[4])
    d.polygon([(x - 4, y), (x + 4, y), (x + 9, y + 6), (x - 9, y + 6)],
              BRASS[2], INK)
    d.line((x - 6, y + 4, x + 6, y + 4), BRASS[4])
    d.ellipse((x - 4, y + 6, x + 4, y + 15), '#f59138', INK)
    d.ellipse((x - 2, y + 7, x + 2, y + 13), '#ffea9b')
    for j in (-3, 0, 3):
        d.line((x + j, y + 6, x + j, y + 14), BRASS[1])
    d.line((x - 4, y + 14, x + 4, y + 14), INK, 2)
    halo(im, x, y + 10, 26, '#ff9836', .54)


def wire(d, x1, x2, sag, y, color):
    path = [(x, y + int(sag * 4 * (x - x1) * (x2 - x) / (x2 - x1)**2))
            for x in range(x1, x2 + 1)]
    d.line(path, INK, 3)
    d.line(path, color)


def return_pipe(d, x, y, r, palette):
    """Curved pipe with a bright upper bevel and a shadowed inner bend."""
    for u in (x - r, x + r):
        cylinder(d, u - 7, y, H - y, 15, palette)
    for i, j in enumerate([0, 3, 4, 5, 4, 3, 3, 2, 2, 1, 0, 0, 1, 2, 0]):
        a = r + 7 - i
        d.arc((x - a, y - a, x + a, y + a), 180, 360, palette[j], 2)
    for u in (x - r, x + r):
        plate(d, u - 10, y - 1, 21, 10)
        for v in (u - 4, u, u + 4):
            d.line((v, y + 1, v, y + 6), INK, 2)
            d.line((v, y + 2, v, y + 4), STEEL[4])


def vines(d, rng, x, y, size, palette, up=True):
    """Kelp fronds growing from submerged machinery."""
    for i in range(9):
        xx, yy = x + rng.randrange(-6, 6), y
        lean = rng.uniform(-.65, .65)
        h = rng.randint(size // 3, size)
        for n in range(h):
            tx = round(xx + n * lean + 2 * sin(i + .25 * n))
            ty = yy - n if up else yy + n
            d.point((tx, ty), palette[0])
            d.point((tx + 1, ty), palette[1])
            if n % 5 == 1:
                dx = 2 if n % 10 == 1 else -3
                d.line((tx, ty, tx + dx, ty - 2 if up else ty + 2), palette[2], 2)


def pillar(d, x, y):
    cylinder(d, x - 22, 0, H, 9, STEEL)
    cylinder(d, x + 12, 0, H, 12)
    plate(d, x - 13, -4, 27, H)
    for u in (x - 9, x + 6):
        cylinder(d, u, 18, H, 5)
    d.rectangle((x - 4, 18, x + 5, H), STEEL[1], INK)
    for yy in range(18, H, 8):
        d.line((x - 3, yy, x + 4, yy), STEEL[3])
        d.line((x - 3, yy + 1, x + 4, yy + 1), INK)
    for v in (19, y, 184):
        plate(d, x - 24, v, 51, 12)
        plate(d, x - 14, v - 4, 30, 20, BRASS)
        for ww in (v - 4, v + 12):
            cylinder(d, x - 20, ww, 41, 5, horizontal=True)
        for u in (x - 10, x - 5, x, x + 5, x + 10):
            d.rectangle((u, v + 1, u + 2, v + 10), STEEL[1], INK)
            d.line((u, v + 1, u, v + 6), BRASS[4])
    # Heavy copper pipe with collars and a handwheel hanging off one side.
    cylinder(d, x + 21, 0, H, 12)
    for j in (32, y - 5, y + 10, y + 54, 217):
        cylinder(d, x + 19, j, 7, 16, STEEL)
        d.line((x + 19, j, x + 34, j), STEEL[2])
        d.line((x + 19, j + 6, x + 34, j + 6), INK)
    v = y + 31
    for r, c in [(12, INK), (11, '#a54830'), (10, '#803827'), (9, INK)]:
        d.ellipse((x + 27 - r, v - r, x + 27 + r, v + r), outline=c)
    for a in range(6):
        dx, dy = round(9 * cos(a * pi / 3)), round(9 * sin(a * pi / 3))
        d.line((x + 27, v, x + 27 + dx, v + dy), BRASS[1], 3)
        d.line((x + 27, v, x + 27 + dx, v + dy), '#b44f33')
    d.ellipse((x + 24, v - 3, x + 30, v + 3), BRASS[3], INK)
    rivet(d, x + 26, v - 1)


def weather(im):
    """Coarse patina patches and isolated wear on edges, in pixel clusters."""
    rng = Random(123)
    px = im.load()
    for y in range(H):
        for x in range(W):
            r, g, b, a = px[x, y]
            if a != 255 or max(r, g, b) < 40:
                continue
            patch = sin(x * .29 + y * .11) + sin(y * .27 - x * .54) + rng.uniform(-1, 1)
            if patch > 1.6:
                px[x, y] = mix((r, g, b), (26, 92, 87), .56)
            elif patch < -1.9:
                px[x, y] = mix((r, g, b), (100, 48, 40), .61)
            elif rng.random() < .15:
                px[x, y] = mix((r, g, b), (8, 12, 30), .25)


def lock():
    im = Image.new('RGBA', (W, H))
    d = ImageDraw.Draw(im)
    rng = Random(38)
    # Suspension cables behind the great riveted ribs.
    for a, b, sag in [(25, 195, 36), (25, 315, 30), (287, 407, 44),
                      (414, 540, 58), (414, 549, 51), (545, 750, 35),
                      (744, 938, 48), (759, 943, 41)]:
        wire(d, a, b, sag, 10, STEEL[2])
    for x, y in [(27, 106), (410, 93), (748, 125)]:
        arch(d, x, y, 1)
        if x > 28:
            arch(d, x, y, -1)
        pillar(d, x, y)
    for x, y in [(97, 56), (312, 53), (482, 68), (655, 51), (877, 61)]:
        lamp(im, d, x, y)
    for y, height, p in [(0, 16, STEEL), (12, 10, BRASS), (22, 5, STEEL)]:
        cylinder(d, 0, y, W, height, p, True)
    for x in range(16, W, 80):
        plate(d, x, 0, 15, 28)
        cylinder(d, x + 4, 5, 17, 6)
    # Low pumping machinery framing the visible city.
    for y, height, p in [(223, 12, STEEL), (236, 8, BRASS), (244, 26, STEEL)]:
        cylinder(d, 0, y, W, height, p, True)
    for x in range(6, W, 48):
        plate(d, x, 221, 9, 47)
    for x, y, r in [(81, 201, 32), (430, 201, 46), (784, 219, 34)]:
        for i in range(x - r - 30, x + r, 20):
            if i < 0:
                continue
            top = y + rng.randint(-7, 24)
            cylinder(d, i, top, H - top, 18, rng.choice([BRASS, STEEL]))
            plate(d, i - 2, top - 4, 22, 9)
        plate(d, x - r, y - r + 7, 2 * r, H - y + r)
        turbine(d, x, y, r)
    for x, y, r, p in [(146, 233, 21, STEEL), (352, 219, 24, BRASS),
                       (309, 222, 13, STEEL), (710, 201, 19, STEEL),
                       (671, 223, 25, BRASS), (920, 216, 21, BRASS)]:
        return_pipe(d, x, y, r, p)
    weather(im)
    for x, h in [(51, 78), (134, 50), (226, 28), (334, 34), (396, 97),
                 (479, 52), (620, 40), (691, 56), (773, 86), (921, 31)]:
        vines(d, rng, x, 232, h, ['#0b2336', '#12404d', '#175755'])
        vines(d, rng, x + 17, 231, h // 2, ['#12152e', '#3e314a', '#8c4441'])
    for x, h in [(55, 66), (316, 31), (400, 42), (540, 18), (705, 51), (811, 26)]:
        vines(d, rng, x, 19, h, ['#0a1b29', '#112e3d', '#155054'], False)
    return im


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name, generate in [('far', city), ('mid', lock), ('ground', floor),
                           ('platform', platform), ('pole', pole)]:
        generate().save(OUT / f'{name}.png')
