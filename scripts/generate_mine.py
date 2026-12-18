"""Native-resolution metalwork, machinery and articulated sprites for the first mine."""
from pathlib import Path
from math import sin, cos, pi, hypot
from random import Random
from PIL import Image, ImageDraw
from terra_art import build_terra

ASSETS = Path(__file__).resolve().parents[1] / 'public' / 'assets'
OUT = ASSETS / 'mine'
OUT.mkdir(exist_ok=True)
rng = Random(1511)
ink = '#0a0d19'
steel = (ink, '#172032', '#313e50', '#576478', '#91a5b0', '#d0e1da')
rust = (ink, '#361e24', '#6d3528', '#a65a30', '#df9252', '#ffda80')
gold = (ink, '#552a20', '#a34b16', '#da7c16', '#ffbd38', '#fff099')
red = (ink, '#400f22', '#83152b', '#da2720', '#ff6632', '#ffdb75')
teal = (ink, '#092135', '#114254', '#217584', '#5ac2bb', '#defdd9')
white = '#fffbd4'


def canvas(w, h):
    global im, d
    im = Image.new('RGBA', (w, h))
    d = ImageDraw.Draw(im)


def save(name):
    im.save(OUT / (name + '.png'))
    print(name, *im.size)


def plate(x, y, w, h, p=steel):
    r, b = x+w-1, y+h-1
    d.rectangle((x, y, r, b), p[2], ink)
    d.line((x+1, b-2, x+1, y+1, r-1, y+1), p[4])
    d.line((r-1, y+2, r-1, b-1, x+1, b-1), p[1])
    d.line((x+2, y+2, r-2, y+2), p[3])
    d.point((x+1, y+1), p[5])
    for _ in range(w*h//52):
        px, py = rng.randrange(x+2, max(x+3, r-1)), rng.randrange(y+2, max(y+3, b-1))
        d.point((px, py), rng.choice([p[3], p[1], rust[2]]))


def disk(x, y, r, c):
    d.ellipse((x-r, y-r, x+r, y+r), c)


def bolt(x, y):
    disk(x, y, 1, ink)
    d.point((x, y-1), steel[5])
    d.point((x, y), steel[3])


def rim(x, y, r, p):
    for a, c in enumerate((ink, p[4], p[2], p[1], ink)):
        if a <= r:
            disk(x, y, r-a, c)
    d.arc((x-r+1, y-r+1, x+r-1, y+r-1), 6, 115, p[1])


def stripe(x, y, w, h):
    d.rectangle((x, y, x+w-1, y+h-1), ink)
    for j in range(h):
        for i in range(w):
            if (i+j) % 10 < 5:
                d.point((x+i, y+j), gold[4 if j < 2 else 3 if j < h-2 else 2])


def pipe(x, y, h, w=12):
    plate(x, y, w, h, rust)
    for a, c in [(2, 3), (3, 4), (4, 3), (w-3, 1)]:
        d.line((x+a, y+1, x+a, y+h-2), rust[c])
    for j in range(y+6, y+h-2, 32):
        plate(x-2, j, w+4, 6)
        bolt(x+1, j+3)


def lamp(x, y, p=red):
    for r, c in [(4, ink), (3, p[2]), (2, p[4]), (1, p[5]), (0, white)]:
        disk(x, y, r, c)


def light():
    canvas(96, 96)
    for y in range(96):
        for x in range(96):
            k = max(0, 1 - hypot(x-47.5, y-47.5)/48)
            d.point((x, y), (255, 248, 220, round(220*k*k)))
    save('glow')
    canvas(104, 148)
    for y in range(148):
        for x in range(104):
            k = max(0, 1-abs(x-52)/(9+y*.29))**.45
            a = k*(1-y/148)**1.25*(.9+.08*sin(x/(9+y*.29)*102-5304/(9+y*.29)))
            d.point((x, y), (255, 232, 163, round(104*a)))
    save('shaft')
    canvas(28, 61)
    for y in range(0, 42, 5):
        d.ellipse((12, y, 15, y+6), outline=ink, width=2)
        d.point((12, y+1), steel[4])
    plate(9, 40, 10, 8, rust)
    d.polygon([(0, 53), (7, 44), (20, 44), (27, 53)], rust[2], ink)
    d.line((3, 51, 8, 45, 17, 45), rust[4])
    plate(0, 51, 28, 5, gold)
    d.rectangle((5, 55, 22, 59), '#ff9529', ink)
    d.rectangle((7, 55, 20, 57), white)
    for x in (8, 14, 20):
        d.line((x, 55, x, 59), rust[1])
    save('lamp')
    canvas(68, 104)
    for ox, col in [(3, steel[4]), (8, rust[4]), (14, steel[2])]:
        pts = [(ox+int((60-ox)*(t/50)**2), int(t*2)) for t in range(51)]
        d.line(pts, ink, 3)
        d.line(pts, col)
    plate(50, 96, 16, 7, rust)
    save('cable')


def infrastructure():
    canvas(16, 12)
    plate(0, 0, 16, 11, rust)
    stripe(1, 4, 14, 5)
    d.line((1, 0, 14, 0), white)
    for x in (3, 12):
        bolt(x, 6)
    save('cap')
    canvas(12, 32)
    for y in range(0, 32, 16):
        d.line((2, y, 9, y+8, 2, y+16), ink, 5)
        d.line((2, y, 9, y+8, 2, y+16), rust[3], 2)
    for x in [0, 8]:
        plate(x, -1, 4, 34)
    save('post')
    canvas(64, 16)
    for x in range(0, 64, 16):
        d.line((x-1, 13, x+13, 2), ink, 5)
        d.line((x-1, 13, x+13, 2), rust[3], 3)
        d.line((x-2, 12, x+12, 1), rust[4])
        bolt(x+6, 8)
    for y in [0, 11]:
        plate(-1, y, 66, 5)
    save('rail')
    canvas(72, 46)
    for x in (13, 56):
        rim(x, 37, 8, steel)
        bolt(x, 37)
    for i in range(36):
        x = rng.randint(7, 64)
        y = int(5+abs(x-36)*.26+rng.randrange(4))
        disk(x, y, 5, ink)
        disk(x, y-1, 3, rust[2])
        d.point((x-1, y-3), gold[4])
    d.polygon([(0, 13), (71, 13), (62, 36), (9, 36)], rust[2], ink)
    plate(0, 11, 72, 6, rust)
    stripe(12, 20, 46, 7)
    plate(8, 31, 56, 6)
    for x in (13, 32, 52):
        plate(x, 14, 7, 20, rust)
        bolt(x+3, 18)
    save('cart')
    canvas(96, 96)
    rim(48, 48, 41, rust)
    disk(48, 48, 33, (0, 0, 0, 0))
    for i in range(16):
        t = i*pi/8
        def pt(r, a=0):
            return (round(48+r*cos(t+a)), round(48+r*sin(t+a)))
        d.polygon([pt(39, -.11), pt(47, -.08), pt(47, .08), pt(39, .11)], rust[2], ink)
        d.line((pt(46, -.075), pt(46, .06)), rust[4])
        if i%2 == 0:
            d.line((pt(0), pt(36)), ink, 11)
            d.line((pt(0), pt(38)), rust[2], 8)
            d.line((pt(13, .2), pt(35, .08)), rust[4], 2)
            bolt(*pt(37))
    rim(48, 48, 17, steel)
    rim(48, 48, 10, rust)
    bolt(48, 48)
    save('gear')
    canvas(86, 154)
    for x in (5, 23, 61):
        pipe(x, 0, 154, 17)
    for y in (18, 84, 138):
        plate(2, y, 80, 12)
        for x in (8, 74):
            bolt(x, y+6)
    plate(10, 48, 66, 80, teal)
    rim(42, 76, 23, steel)
    disk(42, 76, 17, '#dac895')
    for i in range(11):
        a = pi*(1+i/10)
        d.line((42+13*cos(a), 76+13*sin(a), 42+16*cos(a), 76+16*sin(a)), ink)
    d.line((42, 76, 54, 69), red[3], 2)
    bolt(42, 76)
    for y in range(103, 122, 4):
        d.line((18, y, 66, y), ink, 2)
    save('pump')


def gates():
    canvas(156, 152)
    plate(0, 0, 156, 152)
    for x in (2, 134):
        pipe(x+4, 3, 149)
        for y in (10, 62, 116):
            plate(x, y, 20, 25, rust)
            stripe(x+3, y+7, 14, 10)
            bolt(x+5, y+4)
        lamp(x+10, 48)
    d.rectangle((22, 18, 133, 151), ink)
    for i in range(5):
        y = 21+i*4
        d.line((23+i*4, 150, 23+i*4, y, 132-i*4, y, 132-i*4, 150), steel[1], 2)
    # Receding tread lanes connect the back of the bunker to the playfield.
    for row in range(32):
        y = 120 + row
        half = 34 + row*21//31
        d.line((78-half,y,78+half,y), '#141826' if row < 13 else '#232536')
        if row in (1,4,8,13,20,29):
            d.line((78-half,y,78+half,y), ink)
            d.line((79-half,y+1,77+half,y+1), '#3e3940')
        for side in (-1,1):
            edge = 78 + side*(half-3)
            d.line((edge,y,edge-side*(half//4),y), '#100f19')
            d.point((edge,y), '#a5683c' if row > 17 else '#613729')
            d.point((edge-side*(half//4),y), steel[2])
            if row in (2,5,9,14,21,30):
                d.line((edge-side*2,y,edge-side*(half//4-2),y), '#42373a')
            if row in (5,6,16,17,29,30):
                d.line((edge+side,y,edge+side*3,y), red[4])
    plate(0, 0, 156, 18, rust)
    stripe(19, 5, 118, 8)
    plate(57, 0, 42, 19)
    for x in (64, 78, 92):
        lamp(x, 9)
    save('gate')
    canvas(112, 132)
    for y in range(0, 132, 22):
        plate(0, y, 112, 22)
        plate(8, y+4, 96, 13)
        for x in [4, 107]:
            bolt(x, y+10)
        for x in range(14, 99, 5):
            d.line((x, y+7, x-2, y+13), steel[1], 2)
    for x in (15, 86):
        plate(x, 1, 11, 130, rust)
        for y in range(10, 130, 22):
            bolt(x+5, y)
    stripe(2, 118, 108, 11)
    rim(56, 63, 22, steel)
    rim(56, 63, 16, rust)
    lamp(56, 63)
    save('shutter')
    canvas(112, 132)
    # The blast opens a real view of the next stage's lava cascade.
    core = Image.open(ASSETS / 'backgrounds/stage2_far.png').convert('RGBA')
    im.alpha_composite(core.crop((110, 38, 286, 246)).resize((112,132), Image.Resampling.NEAREST))
    for x in range(112):
        length = int(3 + 14*abs(x-56)/56 + rng.randrange(5))
        d.line((x, 0, x, length), ink)
        d.point((x, length), rust[2])
    for x in (0, 96):
        pipe(x, 0, 132)
    save('furnace')
    canvas(114, 56)
    for _ in range(100):
        x = rng.randrange(114)
        y = int(48-min(30, abs(x-55)*.55)*rng.random())
        r = rng.randint(3, 10)
        pts = [(x-r,y), (x-2,y-r), (x+r,y-r//2), (x+r+1,y+4), (x,y+r)]
        d.polygon(pts, rng.choice([rust[1], steel[2], steel[1]]), ink)
        d.line(pts[:3], rust[3])
    save('rubble')


def equipment():
    canvas(8, 16)
    for y in (0, 8):
        d.ellipse((1, y-1, 6, y+7), outline=ink, width=3)
        d.arc((2, y, 5, y+6), 100, 300, steel[4])
        d.line((4, y+4, 4, y+10), rust[4])
    save('chain')
    canvas(30, 26)
    plate(3, 0, 24, 19, steel)
    stripe(4, 2, 22, 6)
    for x in (5, 22):
        plate(x, 11, 5, 15, gold)
    rim(15, 13, 11, red)
    disk(15, 13, 6, red[3])
    for y in (9, 13):
        d.line((11, y, 15, y+3, 19, y), white, 2)
    save('hook')
    canvas(88, 34)
    plate(0, 0, 88, 34, rust)
    for x in (3, 45):
        plate(x, 5, 40, 24)
        for i in range(3):
            d.line((x+4, 9+i*6, x+35, 9+i*6), ink, 4)
            d.line((x+4, 10+i*6, x+35, 10+i*6), rust[4])
    for x in (0, 19, 39, 60, 80):
        plate(x, 0, 8, 34, gold)
        bolt(x+4, 18)
    stripe(0, 27, 88, 6)
    plate(0, 0, 88, 5, gold)
    d.line((1, 0, 86, 0), white)
    save('cargo')
    canvas(80, 48)
    for x in (5, 60):
        plate(x, 2, 14, 46, rust)
        plate(x-4, 40, 22, 8)
    for y in (4, 22):
        plate(0, y, 80, 17)
        stripe(3, y+4, 74, 9)
        for x in (10, 68):
            bolt(x, y+8)
    save('barricade')
    canvas(36, 34)
    plate(1, 4, 34, 30, teal)
    stripe(3, 25, 30, 6)
    plate(0, 1, 36, 8, gold)
    for x in [4, 25]:
        plate(x, 5, 7, 26)
        bolt(x+3, 19)
    for x in [13, 17, 21]:
        d.rectangle((x, 13, x+2, 21), gold[4])
        d.line((x+1, 11, x+1, 20), white)
        d.line((x, 23, x+2, 23), gold[4])
    lamp(17, 4, gold)
    save('cache')
    for state in ('valve', 'broken'):
        canvas(54, 76)
        pipe(11, 22, 54, 21)
        plate(5, 63, 33, 13)
        plate(9, 16, 39, 24, rust)
        plate(39, 12, 11, 32)
        stripe(40, 15, 9, 13)
        rim(18, 28, 17, steel)
        if state == 'valve':
            rim(18, 28, 14, red)
            for i in range(6):
                a = i*pi/3
                d.line((18, 28, 18+12*cos(a), 28+12*sin(a)), red[3], 3)
            lamp(18, 28)
            d.line((12, 16, 20, 15, 26, 18), '#ffd398')
            d.polygon([(34, 1), (27, 13), (41, 13)], gold[4], ink)
            d.line((34, 5, 34, 8), ink, 2)
            d.point((34, 10), ink)
        else:
            for i in range(8):
                x = rng.randint(43, 49)
                d.line((x, 10+i*5, 53, 14+i*5), (0, 0, 0, 0), 5)
            for i in range(44):
                d.point((rng.randint(9, 26), rng.randint(20, 36)), rng.choice([steel[2], red[2]]))
        save(state)
    canvas(12, 10)
    plate(0, 0, 12, 9, rust)
    bolt(4, 4)
    d.line((1, 7, 8, 1), steel[3])
    save('scrap')
    canvas(12, 14)
    for x, y in [(6, 3), (4, 8), (8, 10)]:
        d.line((x-2, y+1, x+1, y-2), steel[5], 2)
        d.line((x-1, y+1, x+2, y-2), ink, 2)
    save('dent')
    for size, name in [(3, 'round'), (5, 'heavy')]:
        canvas(size*8, size*4)
        x, y = size*4, size*2
        for i in range(x):
            d.line((i, y, x, y), (254, 90, 22, round(210*i/x)), 1+2*(i//9))
        for r, c in [(size+1, (255, 53, 17, 110)), (size, red[3]), (size-1, gold[4]), (size-2, white)]:
            disk(x, y, r, c)
        d.line((x-size, y, x+size-1, y), '#ffffff')
        save(name)
    canvas(30, 20)
    for i in range(32):
        x, y = rng.randint(3, 25), rng.randint(4, 15)
        disk(x, y, rng.randint(2, 4), (202, 226, 241, rng.randint(30, 128)))
    save('mist')
    canvas(6, 8)
    d.polygon([(2, 0), (5, 5), (2, 7), (0, 5)], '#53bbe5', '#155477')
    d.point((2, 4), white)
    save('drop')


def vehicles():
    build_terra(OUT)
    canvas(4*36, 18)
    for i in range(4):
        x = i*36
        for j in range(12):
            px = x + rng.randint(4, 30)
            h = rng.randint(3, 8) if j%2 else rng.randint(9, 16)
            d.polygon([(px-4,17), (px+3,17-h), (px+4,17)], red[4] if j%2==0 else gold[4])
        d.line((x, 17, x+12, 12, x+22, 15, x+26, 8, x+35, 17), white, 2)
    save('shock')
    # The rear foot stays planted. Raise the forward piston before the slam.
    base = Image.open(ASSETS / 'sprites/mech_walker.png').convert('RGBA')
    stomp(base.crop((0,0,96,96)))
    save('stomp')
    damaged = Image.new('RGBA', (18*96, 96))
    for i, (dx, dy) in enumerate([(0,0),(0,1),(0,0),(0,1),(0,0),(0,1),(0,0),(0,0),(-3,1),(2,0)]):
        frame = base.crop((96*i,0,96*i+96,96))
        scar(frame, dx, dy, i)
        damaged.alpha_composite(frame, (96*i,0))
    stomp(damaged.crop((0,0,96,96)))
    damaged.alpha_composite(im, (960,0))
    damaged.save(OUT / 'walker_damaged.png')


def scar(frame, dx, dy, phase):
    # Tear away the rear pauldron, keeping the gun, visor and limb joints intact.
    art = ImageDraw.Draw(frame)
    def points(*xy):
        return [(x+dx,y+dy) for x,y in zip(xy[::2],xy[1::2])]
    def line(color,*xy):
        art.line(points(*xy),color)
    art.polygon(points(12,24,39,24,38,35,34,37,31,36,28,41,24,40,22,45,14,48), (0,0,0,0))
    art.polygon(points(19,47,26,39,34,37,39,35,44,42,40,46,45,51,39,56,35,54,29,58,20,53), ink)
    for x in (24,29,34):
        line(steel[2],x,46,x+6,39,x+7,40,x+1,47)
        line(steel[4],x,45,x+5,40)
    line(rust[3],19,48,23,43,27,43,31,38,36,38,39,34,44,41)
    line(gold[4],31,38,34,38,38,34)
    line(steel[3],21,50,25,53,29,53,31,56,36,52,40,54,44,50)
    line(red[3],22,48,27,51,31,50,34,45,40,44)
    line(rust[4],26,44,29,48,36,48,40,51)
    line(steel[4],31,51,35,49,39,49)
    line(ink,45,40,48,44,45,47,49,51)
    line(rust[5],45,48,47,50)
    line(ink,22,56,27,59,25,63,31,66)
    line(red[4],24,57,29,60,27,62)
    if phase in (1,3,6,8):
        line(teal[4],26,48,29,45,31,47,35,43)
        line(white,29,45,30,46)


def stomp(walker):
    canvas(96*8,96)
    for i,(lift,lean) in enumerate([(0,0),(3,-1),(7,-2),(11,-3),(15,-4),(16,-4),(14,-3),(0,1)]):
        x = i*96
        im.alpha_composite(walker.crop((0,66,49,96)), (x,66))
        im.alpha_composite(walker.crop((0,0,96,68)), (x+lean, min(0,lean)))
        im.alpha_composite(walker.crop((49,66,91,96)), (x+49+lift//4,66-lift))
        if lift:
            d.line((x+55,63,x+68+lift//4,76-lift), rust[1], 5)
            d.line((x+55,62,x+68+lift//4,75-lift), gold[4], 2)
            bolt(x+55,62)
            d.line((x+59,94-lift,x+83,94-lift), red[4])


if __name__ == '__main__':
    light()
    infrastructure()
    gates()
    equipment()
    vehicles()
