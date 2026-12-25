"""Native 480p-wide orbital fortress layers, equipment and command walker."""
from pathlib import Path
from math import sin, cos, pi
from random import Random
from PIL import Image, ImageDraw, ImageFilter, ImageOps

OUT = Path(__file__).resolve().parents[1] / 'public/assets/citadel'
OUT.mkdir(exist_ok=True)
rng = Random(51)
ink, dark, steel, light, ice = '#090d21', '#202740', '#415074', '#8398b4', '#d8f6ff'
cyan, blue, rose, red, gold = '#59fafa', '#2387ab', '#ff508a', '#922449', '#ffba54'


def canvas(w, h):
    global im, d
    im = Image.new('RGBA', (w, h))
    d = ImageDraw.Draw(im)


def save(name):
    im.save(OUT / (name+'.png'), optimize=True)


def line(points, c, w=1):
    d.line(points, c, w)


def box(x, y, w, h, c):
    d.rectangle((x, y, x+w-1, y+h-1), c)


def disc(x, y, r, c):
    d.ellipse((x-r, y-r, x+r, y+r), c)


def metal(x, y, w, h, c=steel, rim=light):
    d.polygon([(x+3,y),(x+w-3,y),(x+w,y+3),(x+w,y+h-3),
               (x+w-3,y+h),(x+3,y+h),(x,y+h-3),(x,y+3)], c, ink)
    line([(x+1,y+h-4),(x+1,y+3),(x+3,y+1),(x+w-3,y+1)], rim)
    line([(x+3,y+h-1),(x+w-3,y+h-1),(x+w-1,y+h-3),(x+w-1,y+3)], dark, 2)
    for a in (x+4,x+w-5):
        box(a,y+3,2,2,ink)
        box(a,y+3,1,1,ice)


def wheel(x, y, r, color, phase=0):
    for dr, c in enumerate([ink,light,steel,dark,ink]):
        disc(x,y,r-dr,c)
    for j in range(8):
        t = pi*(j+phase)/4
        line([(x,y),(x+round((r-3)*cos(t)),y+round((r-3)*sin(t)))], steel, 2)
    disc(x,y,r//2,color)
    disc(x,y,r//3,ink)
    disc(x,y,r//5,ice)


def sky():
    canvas(960,270)
    colors = ['#090e2c','#131838','#222254','#3b3272','#674585','#ae5993','#ee839a']
    for y in range(270):
        n = min(5,y//29)
        line([(0,y),(959,y)], colors[n])
        if y%29 > 20 or y>174:
            for x in range(y%2,960,2):
                box(x,y,1,1,colors[n+1])
    for _ in range(450):
        x,y = rng.randrange(960),rng.randrange(145)
        if rng.random()<.08:
            line([(x-2,y),(x+2,y)],blue)
            line([(x,y-2),(x,y+2)],blue)
        box(x,y,1,1,rng.choice([ice,light,rose]))
    for x,y in [(348,99),(764,83)]:
        for r,c in [(53,'#49477d'),(49,'#8385ba'),(48,'#f6dcff'),(46,'#e5bff0')]:
            disc(x,y,r,c)
        for j in range(95):
            a,b = rng.randint(-40,40),rng.randint(-40,40)
            if a*a+b*b<1450:
                disc(x+a,y+b,rng.randint(1,6),'#cea9de')
        disc(x+14,y-6,42,'#7876ab')
        line([(x-86,y+30),(x+86,y-30)],light,3)
        line([(x-86,y+29),(x+86,y-31)],ice)
    for h,c,rim in [(135,'#925087','#cf7eab'),(161,'#523775','#975e95'),(191,'#2c295c','#68447a')]:
        for i in range(130):
            x,y = rng.randrange(960),h+rng.randrange(26)
            r = rng.randrange(4,23)
            for u in (x-960,x,x+960):
                disc(u,y,r,rim)
                disc(u-2,y+2,r,c)
                box(u-r*2,y+r//2,r*4,2,c)
    for layer in range(2):
        for x in range(0,960,24):
            y = rng.randint(111,186)+layer*35
            c = ['#353165','#171d41'][layer]
            box(x,y,24,270-y,c)
            box(x+4,y-6,17,8,c)
            box(x+8,y-20,2,22,c)
            box(x+8,y-20,2,2,rose)
            for v in range(y+3,235,5):
                box(x,v,2,4,steel)
                for u in range(x+4,x+21,4):
                    if rng.random()<.42:
                        box(u,v,2,2,rng.choice([blue,light,red]))
    save('far')
    canvas(960,270)
    for x in range(0,960,240):
        for y in [0,211]:
            box(x,y,240,30,ink)
            for u in range(x,x+240,40):
                metal(u,y,39,18,dark,steel)
                box(u+8,y+9,24,3,blue)
                box(u+10,y+9,20,1,cyan)
        for s in [-1,1]:
            for y,dy in [(24,1),(213,-1)]:
                line([(x+120,y+dy*68),(x+120+s*78,y)],ink,17)
                line([(x+120,y+dy*68),(x+120+s*78,y)],steel,6)
                line([(x+120,y+dy*68),(x+120+s*78,y)],blue,1)
        box(x+105,0,30,270,ink)
        for y in range(0,240,48):
            metal(x+109,y,22,47,dark,steel)
            for u in [114,124]:
                box(x+u,y+8,2,33,steel)
            box(x+118,y+9,3,29,red)
            box(x+118,y+13,1,21,rose)
        for y in (28,193):
            metal(x+100,y,40,19)
            for u in range(106,136,4):
                line([(x+u,y+13),(x+u+3,y+6)],ink,2)
    save('mid')


def tiles():
    for h,name in [(32,'ground'),(12,'platform')]:
        canvas(64,h)
        box(0,0,64,h,ink)
        for x in (0,32):
            metal(x,0,31,10)
            box(x+6,5,20,3,blue)
            box(x+8,5,16,1,cyan)
            if h>12:
                metal(x,11,31,19,dark)
                for u in range(x+6,x+25,4):
                    line([(u,25),(u+4,16)],steel,2)
                    line([(u,24),(u+4,15)],ink)
                box(x+4,28,22,1,rose)
        box(0,0,64,1,ice)
        save(name)
    canvas(12,32)
    for x in [0,8]:
        box(x,0,4,32,ink)
        box(x+1,0,1,32,light)
    for y in (0,16):
        line([(2,y),(9,y+8),(2,y+16)],steel,3)
        line([(2,y),(9,y+8),(2,y+16)],light)
        box(0,y,12,3,ink)
        box(2,y,8,1,blue)
    save('pole')
    canvas(36,24)
    metal(0,0,35,16)
    metal(6,9,23,12,dark)
    for x in (4,27):
        box(x,5,4,2,rose)
    box(11,16,14,6,blue)
    box(14,18,8,4,cyan)
    save('emitter')


def sheet(name,w,h,count,draw):
    strip = Image.new('RGBA',(w*count,h))
    for i in range(count):
        canvas(w,h)
        draw(i)
        border = Image.new('RGBA',(w,h),ink)
        border.putalpha(im.getchannel('A').filter(ImageFilter.MaxFilter(3)))
        border.alpha_composite(im)
        strip.paste(border,(w*i,0))
    strip.save(OUT / (name+'.png'), optimize=True)


def node(i):
    metal(5,36,38,15)
    for x in (5,34):
        metal(x,10,9,32)
        box(x+3,16,3,16,rose)
    wheel(24,22,17,cyan,i/4)
    disc(24,22,9,blue)
    disc(24,22,5+i,cyan)
    disc(23,21,4,ice)
    for a in range(0,360,90):
        t = (a+i*22.5)*pi/180
        disc(24+round(cos(t)*12),22+round(sin(t)*12),2,gold)


def turret(i):
    metal(6,0,36,14)
    for x in [11,30]:
        box(x,9,6,11,light)
    metal(10,12,29,20,dark)
    wheel(26,23,13,cyan if i<2 else rose,i/2)
    x = 2+(i==4)*3
    metal(x,19,19,10)
    box(x,21,5,7,ink)
    box(x,22,2,5,rose if i>=2 else cyan)
    box(9,4,4+i%2*7,2,rose if i>=2 else cyan)
    if i>=4:
        disc(3,24,3,gold)


rifle = Image.open(OUT.parent / 'sprites/rifleman.png').convert('RGBA')


def sniper(i):
    f = [0,1,6,6,7,6][i]
    pose = ImageOps.mirror(rifle.crop((64*f,0,64*f+64,64)))
    mapped = ImageOps.colorize(pose.convert('L'),ink,ice,mid=blue)
    im.paste(mapped,(0,0),pose)
    y = 22+(i==1)
    d.polygon([(29,y),(42,y-1),(51,48),(39,43),(35,32)],dark,ink)
    line([(42,y),(50,45)],blue,2)
    metal(24,y-10,17,10)
    box(23,y-4,11,3,red)
    box(24,y-4,8,1,rose)
    x = 2+3*(i==4)
    box(x,y+3,31,5,ink)
    box(x,y+3,29,1,light)
    box(13,y-1,11,4,ink)
    box(13,y,2,2,cyan if i<2 else rose)
    if i==3:
        line([(10,y),(17,y)],gold)
        box(13,y-2,1,5,ice)
    box(x,y+4,5,2,steel)
    if i==4:
        disc(3,y+5,3,gold)


def shield():
    d.polygon([(9,0),(30,5),(39,20),(35,59),(18,75),(3,63),(0,20)],steel,ink)
    line([(4,61),(2,20),(10,2),(29,7)],ice,2)
    d.polygon([(10,6),(27,10),(32,23),(30,54),(17,67),(7,57),(5,23)],dark,ink)
    for y in range(17,54,8):
        line([(9,y),(16,y+5),(28,y-1)],cyan if y<42 else blue,2)
    wheel(18,36,11,cyan)


def walker(i):
    phase, pose = divmod(i,6)
    bob = pose%2
    armor = [steel,'#80536c','#98304c'][phase]
    rim = [ice,'#ffbf96','#ff865e'][phase]
    heat = [cyan,rose,gold][phase]
    # Offset rear and foreground feet; nested pistons behind knee pauldrons.
    for x,y in [(43,112),(116,119),(82,126)]:
        line([(88,64),(x-6,85),(x+5,y-9)],ink,23)
        line([(88,64),(x-6,85),(x+5,y-9)],light,14)
        line([(88,64),(x-6,85),(x+5,y-9)],dark,7)
        for j in range(4):
            line([(x-12+j*2,91+j*4),(x+5+j*2,89+j*4)],steel,3)
        wheel(x-6,85,16,heat,bob/2)
        metal(x-17,y-16,44,14,armor,rim)
        metal(x-21,y-10,23,10)
        box(x+6,y-10,14,3,heat)
    for x,y in [(52,9),(114,4)]:
        metal(x,y+bob,23,55,dark)
        for j in range(5):
            box(x+5,y+5+j*6,13,4,ink)
            box(x+5,y+5+j*6,12,1,heat if j%2==bob else steel)
    # Angled cabin roof, short bow and long shadowed flank.
    y = 16+bob
    d.polygon([(36,y+17),(64,y),(119,y+2),(145,y+22),(135,y+61),
               (82,y+71),(36,y+51)],dark,ink)
    d.polygon([(36,y+17),(64,y),(119,y+2),(94,y+19)],light,ink)
    for j in range(6):
        line([(66+7*j,y+4),(51+7*j,y+13)],steel,4)
    d.polygon([(36,y+17),(94,y+19),(83,y+67),(34,y+51)],armor,ink)
    line([(37,y+18),(93,y+20),(119,y+3)],rim,2)
    for j in range(6):
        line([(101+j*6,y+23-j*2),(99+j*6,y+49-j)],steel,4)
        box(100+j*6,y+32-j,2,10,heat)
    if phase<2:
        metal(98,y+16,44,43,armor,rim)
        for j in range(5):
            line([(105+j*6,y+44),(110+j*6,y+25)],ink,4)
            line([(105+j*6,y+44),(110+j*6,y+25)],light)
        box(106,y+49,26,3,heat)
    else:
        line([(97,y+21),(109,y+15),(112,y+23),(121,y+11),(141,y+8)],gold,2)
        wheel(116,y+34,14,rose,bob/2)
        disc(116,y+34,6,gold)
    metal(54,y-6,44,23,armor,rim)
    box(56,y+4,34,7,ink)
    box(58,y+5,25,3,red)
    box(59+bob*7,y+5,12,2,rose)
    # Main gun axis is fixed at y=96. The recoil sleeve slides behind the lip.
    metal(9,88,65,16,dark)
    for x in range(18+3*(pose==2),51,6):
        box(x,90,3,12,steel)
        box(x,90,1,12,light)
    metal(5,85,15,21)
    box(5,91,4,11,ink)
    box(5,93,2,7,heat)
    wheel(64,61,25,heat,bob/2)
    if pose>=4:
        for r,c in [(17,red),(14,rose),(10+bob,gold),(7,ice)]:
            disc(64,61,r,c)
    elif pose>=2:
        disc(64,61,9,rose)
        disc(64,61,5+bob,ice)
    if phase==0:
        im.alpha_composite(plate,(14,30))


sky()
tiles()
canvas(40,76)
shield()
save('shield')
plate = im
sheet('node',48,52,4,node)
sheet('sniper',64,64,6,sniper)
sheet('turret',48,40,6,turret)
sheet('overlord',152,128,18,walker)
