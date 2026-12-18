"""Stage 4. Riveted brass bathyscaphe built around an anglerfish skeleton.

16 RGBA cells of 192x152, drawn at native pixel resolution. Each bank has
four swimming poses, two charge poses and two firing poses. The second bank
has a breached hull. Body pivot (76, 90), cannon bore (20, 100).
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw


OUTPUT = Path(__file__).resolve().parents[1] / 'public/assets/abyss/leviathan.png'
SIZE = (192, 152)


def ramp(colors):
    return [tuple(bytes.fromhex(c)) for c in colors.split()]


INK = (10, 9, 20)
BRASS = ramp('241522 482327 703629 98522f c47b3f e99e53 ffc979 fff0b6')
STEEL = ramp('111123 1d2337 2c3d4a 3a5360 557481 78959e aac2bc e6f4dc')
COPPER = ramp('21111e 412332 6a3232 94402e b55a32 d67945 f49c62 ffd39a')
VERDIGRIS = ramp('0c1524 132834 193c45 205659 2e746f 539385 87c0a5 c5ebc7')
RED = ramp('2b0f1f 51182a 812131 ab2a2c d83f2b fb6333 ff9c48 ffd782')
BONE = ramp('432533 764136 965e43 b38753 cfa36b eec784 ffe7ad ffffe3')
HOT = ramp('621630 a51e26 e73a26 ff6624 ff9e2f ffd94e fff5a6 fffff3')


class Hull:
    def __init__(self, pose, breached):
        self.im = Image.new('RGBA', SIZE)
        self.d = ImageDraw.Draw(self.im)
        self.breached = breached
        self.heat = int(pose >= 4) + int(pose >= 6)
        self.phase = (0, -1, 0, 1, -1, 1, 1, -1)[pose]
        self.stroke = (1, 0, -1, 0, -1, 1, 1, -1)[pose]
        self.flicker = pose % 2
        self.armor = RED if breached else COPPER

    def plate(self, points, palette, bias=0):
        """Faceted metal with chipped bright rims, stepped specular and wear."""
        left, top = map(min, zip(*points))
        right, bottom = map(max, zip(*points))
        width, height = right - left + 1, bottom - top + 1
        mask = Image.new('1', (width + 4, height + 4))
        ImageDraw.Draw(mask).polygon([(x - left + 2, y - top + 2) for x, y in points], 1)
        inside = mask.load()
        px = self.im.load()
        for v in range(2, height + 2):
            for u in range(2, width + 2):
                if not inside[u, v]:
                    continue
                x, y = left + u - 2, top + v - 2
                wear = (u * 113 + v * 91 + u * v * 37) % 107
                band = (v - 2) / height + (u - 2) * 0.3 / width
                level = 4 + bias - int(band * 3)
                if 0.28 < band < 0.45:
                    level += 2 if band < 0.33 else 1
                if not inside[u, v - 1] or not inside[u - 1, v]:
                    level = 6 + bias if wear < 90 else 4
                elif not inside[u, v + 1] or not inside[u + 1, v]:
                    level = 1 if not inside[u + 1, v] else 0
                elif not inside[u, v - 2] or not inside[u - 2, v]:
                    level = 4 + bias
                elif not inside[u, v + 2]:
                    level = 3 + bias
                elif wear < 8:
                    level -= 1
                elif wear > 101:
                    level += 1
                px[x, y] = palette[max(0, min(level, 7))]
        self.d.line(points + points[:1], INK)

    def pipe(self, points, palette=BRASS, width=4):
        for dy, w, color in ((1, width + 2, INK), (0, width, palette[1]),
                             (-1, width - 1, palette[3]), (-1, 1, palette[6])):
            self.d.line([(x, y + dy) for x, y in points], color, w, joint='curve')

    def ring(self, x, y, r, palette=BRASS, center=INK):
        a = (x - r, y - r, x + r, y + r)
        b = (x - r + 1, y - r + 1, x + r - 1, y + r - 1)
        self.d.ellipse(a, palette[1], INK)
        self.d.arc(b, 145, 315, palette[6])
        if r >= 4:
            self.d.ellipse((x-r+2, y-r+2, x+r-2, y+r-2), center, palette[3])
        else:
            self.d.line((x-1, y+1, x+1, y-1), INK)

    def bolts(self, points):
        for x, y in points:
            self.d.rectangle((x-1, y-1, x+1, y+1), INK)
            self.d.point((x-1, y-1), BRASS[3])
            self.d.point((x, y-1), BRASS[7])
            self.d.point((x, y), BRASS[4])

    def ember(self, x, y, radius):
        for i in range(radius, 0, -1):
            color = HOT[7 - (i - 1) * 7 // radius]
            self.d.ellipse((x-i, y-i, x+i, y+i), color)
        self.d.line((x-radius//2, y, x+radius//2, y), HOT[7])

    def tail(self):
        dy = 9 * self.phase
        # Forked caudal rudder. The tips pivot farther than the motor.
        for side in (-1, 1):
            ry = 86 + 3 * self.phase
            for length, spread in ((22, 12), (27, 25), (29, 38)):
                x, y = 160 + length - 3 * self.flicker, 86 + spread * side + dy
                self.plate([(148, ry), (157, ry+side*9), (x-7, y), (x, y+side*2),
                            (x-5, y-side*12), (165, ry), (153, ry-side*5)], self.armor)
                self.d.line((161, ry+side*6, x-6, y-side*4), BRASS[5])
                self.d.line((164, ry+side*7, x-6, y-side*6), INK)
        self.pipe([(128, 78), (143, 78), (159, 86 + 3*self.phase)], STEEL, 12)
        self.pipe([(128, 94), (141, 94), (159, 86 + 3*self.phase)], BRASS, 6)
        self.ring(158, 86 + 3*self.phase, 12, BRASS)
        self.ring(158, 86 + 3*self.phase, 8, STEEL)
        self.ember(158, 86 + 3*self.phase, 4)
        for x in (144, 136, 128):
            self.plate([(x-12, 57), (x+7, 70), (x+4, 85), (x+7, 100),
                        (x-12, 116), (x-5, 83)], STEEL if x != 136 else BRASS)

    def fins(self):
        # Dorsal blades swept back above a dark membrane.
        self.d.polygon([(64, 48), (88, 26), (112, 35), (132, 42), (147, 68),
                        (125, 83)], COPPER[1], INK)
        for x, y, tip_x, tip_y in ((117, 62, 159, 49), (104, 54, 146, 34),
                                   (86, 45, 123, 22), (67, 44, 96, 14)):
            tip_x += self.phase * 3
            tip_y += self.phase * 2
            self.plate([(x, y), (x+5, y-10), (tip_x, tip_y), (tip_x-4, tip_y+17),
                        (x+16, y+12)], self.armor)
            self.pipe([(x, y), (x+6, y-9), (tip_x, tip_y)], BRASS, 3)
            self.d.line((x+6, y-4, tip_x-7, tip_y+6), INK, 2)
        # Retractable keel behind the lower jaw.
        self.plate([(69, 119), (90, 114), (114, 141+self.phase*4),
                    (92, 137), (96, 149), (69, 136)], STEEL)
        self.pipe([(72, 125), (77, 135), (94, 147)], COPPER, 3)

    def engine(self):
        self.plate([(32, 74), (51, 54), (82, 38), (103, 40), (128, 54),
                    (137, 78), (129, 107), (99, 127), (65, 131)], STEEL)
        self.pipe([(69, 49), (86, 39), (101, 41), (127, 55), (135, 67)], VERDIGRIS, 6)
        self.pipe([(90, 46), (102, 46), (123, 58), (128, 70)], BRASS)
        for i in reversed(range(4)):
            x = 99 + i * 9
            h = 17 - i * 2
            self.plate([(x-6, 77-h), (x+6, 77-h), (x+10, 77), (x+6, 77+h),
                        (x-7, 84+h), (x-3, 77)], VERDIGRIS)
            self.d.line([(x+2, 80-h), (x+5, 77), (x+2, 74+h)], INK, 5)
            color = HOT[2 + (i+self.flicker)%2 + self.heat] if self.breached else (77, 213, 190)
            self.d.line([(x+2, 80-h), (x+5, 77), (x+2, 74+h)], color, 2)
            self.d.line((x+5, 74, x+5, 79), HOT[7])
        # Hinged circular ballast plates.
        self.ring(82, 82, 33, BRASS)
        self.ring(82, 82, 29, STEEL, VERDIGRIS[2])
        for step in range(16):
            theta = math.tau * step / 16
            x, y = round(82 + math.cos(theta)*26), round(82 + math.sin(theta)*26)
            self.bolts([(x, y)])
        self.plate([(88, 54), (94, 55), (104, 70), (104, 88),
                    (91, 105), (83, 93), (92, 76)], self.armor)
        self.pipe([(76, 47), (88, 55), (96, 70), (95, 84), (82, 100)], BRASS, 5)
        for i in range(3):
            self.d.line((102, 119-i*4, 128, 103-i*4), INK, 3)
            self.d.line((102, 118-i*4, 128, 102-i*4), STEEL[5])

    def flipper(self):
        cx, cy = 94, 106
        swing = self.stroke * 7
        self.plate([(91, 96), (115, 95), (141, 103+swing), (157, 122+swing),
                    (122, 117+swing), (144, 135+swing), (111, 125+swing),
                    (121, 141+swing), (88, 115)], self.armor)
        for x, y in ((155, 121), (143, 134), (119, 140)):
            self.d.line((99, 105, x-5, y+swing-2), INK, 4)
            self.d.line((99, 105, x-5, y+swing-3), BRASS[4])
        self.pipe([(97, 99), (114, 97), (140, 104+swing), (155, 121+swing)], BRASS, 4)
        self.plate([(88, 102), (112, 98), (133, 108+swing), (116, 108+swing),
                    (122, 115+swing), (91, 116)], VERDIGRIS)
        self.ring(cx, cy, 13)
        self.ring(cx, cy, 10, STEEL, STEEL[1])
        for i in range(6):
            a = math.tau * i / 6 + self.flicker * 0.4
            self.d.line((cx, cy, round(cx+7*math.cos(a)), round(cy+7*math.sin(a))), BRASS[4], 2)
        self.ring(cx, cy, 5, COPPER)
        self.ember(cx, cy, 3)

    def jaws(self):
        # Both mandibles recoil to reveal the pressurized cannon in the throat.
        up = (0, 5, 8)[self.heat] + self.flicker
        down = (0, 8, 13)[self.heat] + self.flicker * 2
        self.d.polygon([(19, 84-up), (50, 77), (75, 92), (54, 120), (14, 119+down),
                        (27, 101)], INK)
        self.ring(50, 100, 16, STEEL)
        self.ring(50, 100, 12, COPPER)
        self.ember(50, 100, 4 + 2*self.heat + self.flicker)
        for x in (42, 36, 30):
            self.d.line((x, 95, x, 104), HOT[1+self.heat], 3)
            self.d.line((x, 97, x, 102), HOT[3+self.heat])
        # Backlit, interlocking tusks. The hinge stays put in every pose.
        for i, length in enumerate((20, 12, 15, 10, 13, 8)):
            x = 7 + 8*i
            y = 117 - i*2 + round(down*(6-i)/6)
            self.plate([(x, y), (x, y-length+4), (x+2, y-length), (x+4, y-7),
                        (x+9, y+1)], BONE, 2)
        for i, length in enumerate((23, 15, 19, 12, 15, 10)):
            x = 11 + 8*i
            y = 85 + i - round(up*(6-i)/6)
            self.plate([(x, y-3), (x+10, y-2), (x+6, y+9), (x+7, y+length),
                        (x+2, y+length-4), (x, y+6)], BONE, 2)
        self.plate([(4, 112+down), (18, 114+down), (35, 111+down//2), (60, 99),
                    (83, 106), (75, 126), (49, 133+down//2), (19, 133+down),
                    (6, 125+down)], STEEL)
        self.plate([(6, 116+down), (18, 118+down), (38, 115+down//2), (67, 102),
                    (56, 122+down//2), (28, 131+down), (12, 128+down)], self.armor)
        self.pipe([(8, 117+down), (19, 119+down), (38, 115+down//2), (61, 105)], BRASS, 3)
        self.bolts([(14, 124+down), (24, 124+down), (48, 118+down//2)])
        self.pipe([(46, 130+down//2), (67, 122), (73, 108)], VERDIGRIS)
        self.plate([(7, 87-up), (13, 72-up), (40, 54), (56, 70), (59, 84),
                    (49, 94), (26, 90-up//2)], BRASS)
        self.plate([(7, 85-up), (17, 69-up), (48, 65), (42, 83),
                    (32, 87-up//2)], self.armor)
        self.d.polygon([(13, 81-up), (17, 75-up), (24, 75-up), (20, 81-up)], INK)
        self.d.line((16, 79-up, 20, 76-up), HOT[3])
        self.bolts([(26, 82-up//2), (38, 85-up//2)])

    def face(self):
        self.plate([(19, 68), (35, 51), (62, 41), (77, 43), (91, 61), (87, 85),
                    (75, 100), (59, 101), (42, 85), (36, 72)], BRASS)
        self.plate([(23, 68), (37, 53), (62, 44), (74, 46), (86, 61),
                    (83, 82), (74, 96), (61, 97), (45, 82), (37, 72)], self.armor)
        self.d.line([(56, 91), (67, 89), (80, 74)], STEEL[0], 3)
        self.d.line([(57, 94), (68, 92), (82, 76)], BRASS[5])
        self.bolts([(41, 56), (76, 57), (81, 66), (77, 86), (59, 95)])
        self.ring(68, 104, 13, STEEL)
        self.ring(68, 104, 10, BRASS, COPPER[1])
        self.ring(68, 104, 6, STEEL)
        self.ring(68, 104, 3)
        # The heavy diagonal brow cuts through the upper half of the lens.
        self.ring(54, 70, 18, STEEL)
        self.ring(54, 70, 15, BRASS)
        self.ember(54, 70, 10+self.flicker)
        self.d.polygon([(52, 61), (54, 71), (52, 79), (49, 72)], INK)
        self.d.line((55, 68, 57, 69), HOT[7], 2)
        self.d.point((51, 70), HOT[7])
        self.plate([(19, 63), (47, 53), (82, 38), (73, 56), (43, 72), (24, 72)], BRASS)
        self.plate([(28, 64), (51, 53), (76, 44), (71, 53), (44, 67), (29, 68)], VERDIGRIS)
        self.d.line([(36, 62), (57, 54), (69, 48)], STEEL[7])
        self.bolts([(32, 65), (42, 62), (66, 51)])
        if self.breached:
            # Breached cheek, exposed heater coils and cracked optical armor.
            self.d.polygon([(76, 64), (87, 61), (83, 71), (90, 74), (77, 89),
                            (71, 86), (73, 79), (69, 73)], INK)
            for i in range(4):
                self.d.line((75, 65+i*5, 82, 68+i*5), HOT[1+self.flicker], 3)
                self.d.line((75, 65+i*5, 82, 68+i*5), HOT[4+self.flicker])
            self.d.line([(78, 64), (66, 55), (66, 47), (59, 47), (51, 37)], INK, 2)
            self.d.line([(74, 63), (64, 56), (65, 50), (54, 52)], HOT[4])
            self.d.line([(64, 56), (54, 63), (48, 61), (42, 67)], INK)

    def lure(self):
        x, y = 21 + self.phase * 2, 36 + self.stroke * 3
        stalk = [(66, 45), (68, 30), (64, 19), (55, 10), (41, 6),
                 (30, 7), (21, 12), (x, 21), (x, y)]
        self.pipe(stalk, STEEL, 6)
        self.d.line(stalk, HOT[3 + self.heat])
        for px, py in stalk[1:-1]:
            self.ring(px, py, 4, BRASS)
        self.ring(66, 39, 7, BRASS)
        self.ring(66, 39, 4, STEEL)
        self.ring(x, y, 12, COPPER)
        self.ring(x, y, 10)
        self.ember(x, y, 8+self.heat)
        self.d.line((x-4, y-4, x-2, y-5), HOT[7], 2)
        # A small indexed halo, fully transparent outside the falloff.
        glow = Image.new('RGBA', SIZE)
        g = ImageDraw.Draw(glow)
        for r in range(17+self.heat*2+self.flicker, 2, -1):
            g.ellipse((x-r, y-r, x+r, y+r), (*HOT[3], max(0, 120-r*6)))
        self.im.alpha_composite(glow)
        self.ember(x, y, 6+self.heat)

    def render(self):
        self.tail()
        self.fins()
        self.engine()
        self.jaws()
        self.face()
        self.flipper()
        self.lure()
        return self.im


def main():
    sheet = Image.new('RGBA', (16 * SIZE[0], SIZE[1]))
    for frame in range(16):
        sheet.paste(Hull(frame % 8, frame >= 8).render(), (frame * SIZE[0], 0))
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(OUTPUT)
    print(f'{OUTPUT.name}: {sheet.width}x{sheet.height}, 16 poses')


if __name__ == '__main__':
    main()
