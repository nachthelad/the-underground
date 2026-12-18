"""Pixel layers, shoal and live dynamos for the flooded city. Run from any cwd."""
from math import cos, sin, pi
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "public" / "assets" / "abyss"


def water():
    rng = Random(406)
    sea = Image.new("RGBA", (256, 192))
    for x in range(256):
        u = x * pi / 128
        crest = round(2 + sin(3*u) + .7*sin(7*u))
        for y in range(crest, 192):
            f = y - crest
            # Two interfering fans of light. Dither the penumbra instead of blurring.
            p = u + y * .012
            ray = max(0., sin(5*p) + .6*cos(9*p) + .3*sin(23*p) - .6)
            light = int(ray * max(0, 1-y / 134) * 5 + rng.random())
            a = round(30 + 20*y / 192)
            c = (0, 79 + 18*light, 151 + 10*light, a + light*3)
            if f < 1:
                c = (103, 239, 250, 160)
            elif f < 3:
                c = (0, 153, 184, 114)
            elif f < 8 or (f < 13 and (x+y)%2 == 0):
                c = (5, 127, 173, 62)
            sea.putpixel((x, y), c)
    d = ImageDraw.Draw(sea)
    for _ in range(95):
        x, y = rng.randrange(255), int(5 + 115 * rng.random() ** 3)
        d.line((x, y, x + rng.randrange(2, 12), y), (93, 246, 247, max(14, 80-y)))
    sea.save(OUT / "water.png")
    foam = Image.new("RGBA", (128, 12))
    for x in range(128):
        t = x * pi / 64
        y = round(6 + 1.1*sin(t*3) + .75*cos(t*8) + .27*sin(t*14))
        glint = sin(5*t) + .63*cos(13*t) + .3*sin(27*t)
        if glint > -.45:
            foam.putpixel((x, y), (141, 241, 255, 162))
            foam.putpixel((x, y+1), (22, 189, 217, 180))
        if glint > .35:
            foam.putpixel((x, y-1), (227, 255, 255, 225))
            if rng.randrange(4) == 0:
                foam.putpixel((x, y-3), (222, 255, 255, 211))
    foam.save(OUT / "foam.png")
    bubble = Image.new("RGBA", (6, 6))
    d = ImageDraw.Draw(bubble)
    d.ellipse((0, 0, 5, 5), (9, 63, 124, 80), (86, 207, 238, 180))
    d.line((1, 1, 3, 1), "#ddffff")
    d.point((1, 2), "#ffffff")
    d.point((4, 4), "#89defc")
    bubble.save(OUT / "bubble.png")


def fish(frame):
    im = Image.new("RGBA", (24, 12))
    d = ImageDraw.Draw(im)
    tail = [22, 20, 18, 21][frame]
    d.polygon([(1, 6), (6, 3), (9, 3), (13, 0), (12, 3), (17, 6),
               (tail, 2), (tail-1, 6), (tail, 10), (17, 7), (13, 9),
               (9, 11), (8, 9), (5, 9)], "#092636")
    d.line([(3, 6), (7, 4), (12, 4), (15, 6)], "#247b89")
    d.line((6, 5, 14, 5), "#51a699")
    d.line((10, 6, 7, 8), "#164154")
    d.line((11, 7, 15, 7), "#195975")
    d.point((5, 6), "#d5eaa2")
    return im


def dynamo(frame):
    im = Image.new("RGBA", (56, 48))
    d = ImageDraw.Draw(im)
    state = frame // 4
    ink, shadow, steel, edge = "#080c1b", "#182236", "#495475", "#a8bcc8"
    rust, brass, gold = "#632c23", "#c46826", "#ffbd47"
    hot, light, core = [
        ("#ad1a23", "#ff4b1e", "#ffda59"),
        ("#fd4222", "#ffb318", "#ffed96"),
        ("#cd235e", "#ff666e", "#fffac1"),
    ][state]

    def metal(box):
        x, y, w, h = box
        d.rectangle((x, y, x+w, y+h), shadow, ink)
        d.rectangle((x+1, y+1, x+w-1, y+h-2), steel)
        d.line((x+1, y+1, x+w-1, y+1), edge)
        d.line((x+2, y+2, x+2, y+h-2), shadow)

    for x in [3, 41]:
        metal((x, 14, 10, 27))
        for y in [14, 19, 24, 29, 34]:
            d.rectangle((x, y, x+10, y+3), rust, ink)
            d.line((x+1, y+1, x+8, y+1), brass)
            d.line((x+4, y+1, x+6, y+1), gold)
            d.line((x+3, y+4, x+7, y+4), light if state else steel)
        metal((x+2, 8, 6, 5))
        d.rectangle((x+3, 5, x+7, 9), hot, ink)
        d.point((x+5, 6), core)
    metal((0, 40, 55, 7))
    for x in range(3, 53, 7):
        d.line((x, 44, x+3, 41), ink, 3)
        d.line((x+2, 44, x+5, 41), gold, 2)

    def disk(r, color, cx=27, cy=22):
        d.ellipse((cx-r, cy-r, cx+r, cy+r), color)

    for r, color in [(21, ink), (20, shadow), (19, steel), (18, rust), (17, brass),
                     (16, gold), (15, rust), (14, ink), (13, shadow)]:
        disk(r, color)
    d.arc((8, 3, 46, 41), 188, 295, edge)
    d.arc((10, 5, 44, 39), 210, 302, "#fff8bd")
    for i in range(8):
        a = i*pi/4
        x, y = round(27+16*cos(a)), round(22+16*sin(a))
        disk(1, ink, x, y)
        d.point((x, y-1), edge)
        a += frame*pi/16
        blade = [(round(27+r*cos(a+b)), round(22+r*sin(a+b)))
                 for r, b in [(7, 0), (13, .26), (13, .78), (8, .34)]]
        d.polygon(blade, steel if not state else hot)
        d.line(blade[:3], edge if not state else light)
    disk(10, ink)
    disk(9, hot)
    disk(8, light)
    disk(7, "#66152b" if state == 0 else hot)
    if state and frame%2:
        disk(6, light)
    # High contrast lightning emblem stays upright as the rotor turns.
    bolt = [(27, 16), (31, 16), (28, 21), (32, 21), (24, 29), (26, 23), (23, 23)]
    d.polygon([(x+1, y+1) for x, y in bolt], ink)
    d.polygon(bolt, core)
    if state == 2:
        rng = Random(81 + frame)
        for x in [7, 45]:
            points = [(x + rng.randint(-4, 4), y) for y in range(5, 39, 3)]
            d.line(points, "#ff441d", 3)
            d.line(points, "#fffbda")
    return im


def strip(name, draw, count):
    w, h = draw(0).size
    sheet = Image.new("RGBA", (w * count, h))
    for frame in range(count):
        sheet.paste(draw(frame), (frame*w, 0))
    sheet.save(OUT / name)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    water()
    strip("fish.png", fish, 4)
    strip("dynamo.png", dynamo, 12)
