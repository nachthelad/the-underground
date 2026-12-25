"""Build the final front from registered paintings and native pixel details."""
from math import sin
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw, ImageOps
from terra_art import silhouette, cut

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'art-src'
OUT = ROOT / 'public/assets/citadel'
OUT.mkdir(exist_ok=True)
NEAREST = Image.Resampling.NEAREST
INK = '#17141a'
rng = Random(51)


def canvas(w, h):
    return Image.new('RGBA', (w, h))


def save(name, image):
    image.save(OUT / (name + '.png'), optimize=True)


def sheet(name, frames):
    w, h = frames[0].size
    strip = canvas(w * len(frames), h)
    for i, frame in enumerate(frames):
        strip.alpha_composite(silhouette(frame), (w*i, 0))
    save(name, strip)


def sprite(name):
    return Image.open(ART / ('front-' + name + '.png')).convert('RGBA')


props = sprite('props')
bounds = [(0,110,488,296), (512,25,1022,299), (1050,25,1535,299),
          (0,350,512,672), (620,309,915,685), (1026,440,1536,667),
          (12,740,482,994), (492,696,1024,997), (1040,710,1510,996)]


def prop(index, w, h):
    # Trace the damaged roof lines so the source's translucent dust cannot
    # become an opaque box when the parallax layer is keyed.
    outlines = {
        1: [(516,288),(519,219),(531,218),(541,152),(607,141),(649,101),(697,85),
            (703,48),(894,36),(1006,52),(1015,228),(981,238),(1016,287)],
        3: [(0,627),(48,480),(164,442),(233,419),(288,360),(455,456),(490,531),
            (512,663),(0,669)],
        7: [(495,992),(501,917),(562,872),(511,826),(572,754),(572,698),(622,698),
            (629,754),(682,727),(760,816),(841,827),(907,739),(995,816),
            (967,830),(995,913),(1020,955),(1020,992)],
    }
    part = (cut(props,outlines[index]) if index in outlines else props).crop(bounds[index])
    part.putalpha(part.getchannel('A').point(lambda a: 255 if a>195 else 0))
    box = part.getchannel('A').point(lambda a: 255 if a > 140 else 0).getbbox()
    return part.crop(box).resize((w, h), NEAREST)


def landscape():
    # The full camera travel samples [0,1430] and [0,2856] respectively.
    sky = sprite('valley').resize((1440,270), NEAREST)
    sky = sky.convert('RGB').quantize(192, dither=Image.Dither.NONE).convert('RGBA')
    save('far', sky)
    mid = canvas(2880,270)
    d = ImageDraw.Draw(mid)
    # A heaped earth parapet, a field telephone line, barbed wire and shell craters.
    for x in range(mid.width):
        y = round(217 + 5*sin(x/47) - 3*sin(x/17)) + rng.randrange(6)
        d.line((x,y,x,269), '#292326')
        for i in range(4):
            v = y + rng.randrange(17)
            d.line((x,v,x+rng.randint(1,6),v),rng.choice(['#15141b','#463632','#665242']))
    for x in range(0,2880,50):
        y = 192 + rng.randrange(11)
        d.line((x,y,x+6,219),INK,4)
        d.line((x,y,x+5,218),'#7c5537')
        for v in [199,207]:
            for k in range(0,50,5):
                h = round(3*sin(k/16))
                d.line((x+k,v+h,x+k+5,v+round(3*sin((k+5)/16))),INK)
                if k%10==0:
                    d.line((x+k-1,v+h-2,x+k+2,v+h+2),INK)
    for x,y in [(333,101),(1150,96),(2045,82),(2600,123)]:
        for u,v in [(x,y),(x+172,y+21)]:
            d.line((u,v,u+3,226),INK,5)
            d.line((u-1,v,u+2,226),'#816147',2)
            for dy in (6,17):
                d.line((u-12,v+dy,u+12,v+dy),INK,3)
                for dx in (-10,10):
                    d.line((u+dx,v+dy,u+dx,v+dy-5),'#47423b',3)
        for offset in (3,14):
            d.line([(x+i,y+offset+int(i*21/172+23*sin(i/55))) for i in range(173)],INK)
    # Riveted side girders on the field crossing above the ruined railway.
    for x in range(1430, 1870, 55):
        for a,b in [(188,238),(238,188)]:
            d.line((x,a,x+55,b),INK,7)
            d.line((x,a,x+55,b),'#473e38',4)
            d.line((x,a-1,x+55,b-1),'#916443')
        d.line((x,188,x,238),INK,7)
        d.line((x,188,x,238),'#544a42',4)
        d.line((x-2,188,x-2,238),'#a58260')
        d.rectangle((x,185,x+55,193),'#423837',INK)
        d.line((x,186,x+55,186),'#a48566')
        d.line((x,191,x+55,191),'#2b2526')
        for dx in range(4,55,9):
            d.point((x+dx,188),'#d5a874')
            d.point((x+dx,189),INK)
    for x,index,w,h in [
        (198,5,134,53),(400,4,86,121),(532,0,103,31),(655,1,171,89),
        (862,7,143,92),(1010,3,170,101),(1178,0,130,42),(1349,1,126,64),
        (1495,5,108,49),(1672,5,148,56),(1867,7,147,89),(2100,2,165,94),
        (2286,4,115,154),(2430,0,142,44),(2580,2,201,105),(2770,5,119,51),
    ]:
        mid.alpha_composite(prop(index,w,h),(x,239-h))
    for x in (96,310,504,641,811,924,1255,1483,1620,1834,2060,2201,2373,2536,2748):
        mid.alpha_composite(prop(0,107,31),(x,215))
    # Keep recesses cooler and quieter than the playable deck.
    mid.putalpha(mid.getchannel('A').point(lambda a: 255 if a>128 else 0))
    save('mid', mid)

    # Reuse the mine's actual rock and girders around the opening to daylight.
    bg = OUT.parent / 'backgrounds'
    cave = Image.open(bg / 'stage1_far.png').convert('RGBA')
    cave = cave.resize((480,270), NEAREST)
    cave.alpha_composite(Image.open(bg / 'stage1_mid.png').convert('RGBA').resize((480,270), NEAREST))
    edge = [(0,0),(420,0),(410,29),(352,44),(336,62),(292,54),(253,74),
            (231,70),(211,92),(194,119),(193,157),(165,177),(168,197),(180,238),(0,238)]
    cave = cut(cave,edge)
    d = ImageDraw.Draw(cave)
    d.line(edge[2:-1],INK,5)
    for a,b in zip(edge[2:-2],edge[3:-1]):
        x,y = a
        count = max(2, int(max(abs(a[0]-b[0]),abs(a[1]-b[1])) / 8))
        for i in range(count):
            u = int(x+(b[0]-x)*i/count)
            v = int(y+(b[1]-y)*i/count)
            h = rng.randrange(4,16)
            d.polygon([(u-8,v-6),(u+1,v-8),(u+4,v+3),(u-4,v+h),(u-11,v+2)],
                      rng.choice(['#342b28','#282429','#423630']),INK)
            d.polygon([(u-8,v-5),(u-2,v-6),(u,v-1),(u-5,v+4)],'#453c37')
            d.polygon([(u-4,v+1),(u+2,v-1),(u+3,v+3),(u-4,v+h-2)],'#564237')
            d.line([(u-4,v+h-2),(u-1,v+h//2),(u+3,v+2)],'#b07343')
            d.line((u+3,v+2,u+2,v-3),'#87654a')
            for j in range(7):
                d.point((u-8+(j*7+h)%10,v-4+(j*5+h)%8),INK if j%3 else '#80604b')
    save('exit',cave)


def deck():
    ground = canvas(128,32)
    d = ImageDraw.Draw(ground)
    d.rectangle((0,0,127,31),'#1b171a')
    for y in range(0,32,6):
        for x in range(-12,128,8):
            u = x+rng.randrange(6)
            w = rng.randint(5,14)
            d.polygon([(u,y+2),(u+3,y),(u+w,y+1),(u+w-1,y+5),(u+3,y+6)],
                      rng.choice(['#564537','#3d332f','#453933','#342a27']),INK)
            d.line((u+1,y+2,u+6,y+1),'#79624a')
    for x in range(0,128,16):
        d.rectangle((x,0,x+15,7),'#856546',INK)
        d.line((x+1,1,x+14,1),'#ffd28a')
        for _ in range(11):
            u,v = x+rng.randrange(13),rng.randint(2,6)
            d.line((u,v,u+3,v),rng.choice(['#4c392c','#b18655','#664a34']))
        d.point((x+3,4),INK)
    save('ground',ground)
    wood = canvas(64,12)
    d = ImageDraw.Draw(wood)
    d.rectangle((0,0,63,11),INK)
    for x in (0,32):
        d.rectangle((x,1,x+30,8),'#805135')
        for _ in range(26):
            u,v=x+rng.randrange(26),rng.randrange(2,9)
            d.line((u,v,u+5,v),rng.choice(['#a1744a','#563c2c','#51362b']))
        d.line((x,0,x+31,0),'#ffdb91')
        d.line((x,9,x+30,9),'#4e372d')
        for u in (x+4,x+26):
            d.rectangle((u,1,u+3,10),'#403839',INK)
            d.point((u+1,3),'#fed793')
    save('platform',wood)
    post = canvas(12,32)
    d = ImageDraw.Draw(post)
    d.rectangle((1,0,10,31),'#533f32',INK)
    for x in range(2,10):
        for _ in range(5):
            y = rng.randrange(30)
            d.line((x,y,x,y+rng.randrange(2,10)),rng.choice(['#976c47','#413028','#634331']))
    d.rectangle((0,8,11,14),'#50463c',INK)
    d.line((1,9,10,9),'#9a927a')
    d.rectangle((5,10,7,12),INK)
    d.point((5,10),'#dcc890')
    save('pole',post)
    shell = canvas(10,19)
    d = ImageDraw.Draw(shell)
    d.polygon([(2,1),(7,1),(6,5),(8,8),(7,14),(5,18),(2,14),(1,8),(3,5)],'#554b32',INK)
    d.line((3,7,3,13),'#ffe197')
    d.line((2,13,7,13),'#ed7038')
    save('shell',shell)


def equipment():
    drums, guns, scouts = [], [], []
    rifle = Image.open(OUT.parent / 'sprites/rifleman.png').convert('RGBA')
    for i in range(4):
        frame = canvas(72,52)
        frame.alpha_composite(prop(6,70,45),(1,6))
        d = ImageDraw.Draw(frame)
        d.line((39,26,43,26),['#e99c38','#f9c54f','#ffe991','#ffb33e'][i],2)
        d.line((41,26,40,22-i),'#fff9bd')
        drums.append(frame)
    for i in range(6):
        frame = canvas(64,40)
        frame.alpha_composite(prop(8,58,36),(2,3))
        # Leave the pivot fixed to the pedestal. The guns pitch independently.
        if i == 0:
            barrels = canvas(37,15)
            bd = ImageDraw.Draw(barrels)
            for x,y in [(5,3),(1,9)]:
                bd.rectangle((x,y-1,35,y+2),'#584735',INK)
                bd.line((x+1,y,30,y),'#e7bc7a')
                bd.rectangle((x,y-1,x+3,y+2),INK)
                bd.line((x,y,x,y+1),'#989384')
                for v in range(16,30,4):
                    bd.line((v,y,v,y+1),'#251e20')
            bd.polygon([(27,1),(36,2),(36,12),(28,14),(24,10),(24,4)],'#6c573a',INK)
            bd.line([(25,5),(28,2),(34,3)],'#efc068')
            bd.ellipse((28,5,33,10),'#393130','#a18759')
            save('barrels',silhouette(barrels))
        frame.paste((0,0,0,0),(0,0,25,26))
        d = ImageDraw.Draw(frame)
        d.rectangle((42,10,45,12),['#332c21','#af8440','#d64320','#ffca40','#ffa230','#754526'][i])
        d.line((36,20,36+2*(i%2),25),'#c58d40',2)
        guns.append(frame)
        frame = canvas(64,64)
        j = [0,1,6,6,7,6][i]
        pose = ImageOps.mirror(rifle.crop((64*j,0,64*j+64,64)))
        mapped = ImageOps.colorize(pose.convert('L'),INK,'#f7dfab',mid='#797644')
        frame.paste(mapped,(0,0),pose)
        d = ImageDraw.Draw(frame)
        y = 22+(i==1)
        d.polygon([(28,y+1),(40,y-2),(48,43),(43,40),(39,44),(34,32)],'#42442f',INK)
        d.pieslice((23,y-11,42,y+7),180,360,'#73704b',INK)
        # Broken camouflage, helmet webbing, exposed cheek and canvas shoulder roll.
        d.polygon([(33,y-10),(40,y-6),(41,y-2),(36,y-2)],'#45453a')
        d.line([(25,y-6),(28,y-9),(34,y-10),(38,y-8)],'#e8c37c')
        for k in range(14):
            u,v = 26+(5*k)%13, y-4-(3*k)%5
            d.line((u,v,u+1,v+(k%2)),['#9b925a','#3b3729','#625337'][k%3])
        d.line((24,y-4,39,y-4),'#373031')
        d.line((25,y-3,32,y-3),'#b7935d')
        d.polygon([(26,y-1),(34,y-1),(32,y+5),(28,y+4)],'#ac6b40',INK)
        d.line((26,y,29,y),'#f8c585')
        d.line((30,y,33,y-1),'#402b28')
        d.polygon([(33,y+4),(37,y),(42,y+2),(45,y+11),(40,y+13)],'#60573d',INK)
        d.line([(35,y+4),(38,y+2),(41,y+3)],'#c49e64')
        d.line((38,y+7,43,y+6),'#37332c',2)
        for k in range(17):
            u,v = 36+(k*3)%7, y+5+(k*7)%12
            d.line((u,v,u+1,v+1),['#817444','#2a2924','#a38653'][k%3])
        d.line([(17,y+6),(20,y+10),(28,y+11),(34,y+8)],INK)
        d.line((22,y-2,41,y-2),INK,2)
        x = 2+3*(i==4)
        d.rectangle((x,y+3,32,y+6),'#58392b',INK)
        d.line((x,y+4,22,y+4),'#b69a6d')
        d.line((22,y+4,29,y+4),'#797068')
        d.line((19,y+5,21,y+7),'#c68651',2)
        d.rectangle((14,y,25,y+3),'#2a2525',INK)
        d.line((16,y+1,23,y+1),'#9d8c77')
        d.line((14,y,14,y+2),'#ffae58' if i>=2 else '#897145')
        if i==3:
            d.line((11,y+1,17,y+1),'#fff2b5')
        if i==4:
            d.ellipse((0,y+2,6,y+8),'#ffc647')
        scouts.append(frame)
    sheet('fuel',drums)
    sheet('sniper',scouts)
    sheet('turret',guns)


def tank():
    raw = sprite('tank')
    # Work in the painting's coordinate system. Recess the barrel before sampling.
    gun = cut(raw,[(0,330),(340,330),(338,507),(0,519)])
    # The trunnion stays buried in the mantlet through elevation and recoil.
    tube = gun.crop((0,320,349,520)).resize((37,21),NEAREST)
    save('cannon',silhouette(tube))
    cloth = cut(raw,[(1036,42),(1240,60),(1240,212),(1040,180)])
    base = raw.copy()
    base.paste((0,0,0,0),mask=gun.getchannel('A'))
    base.paste((0,0,0,0),mask=cloth.getchannel('A'))
    plate_box = (144,618,420,804)
    plate = raw.crop(plate_box).resize((29,19),NEAREST)
    save('plate',plate)
    frames = []
    for i in range(18):
        phase, pose = divmod(i,6)
        bob = pose % 2
        image = base.copy()
        mount = ImageDraw.Draw(image)
        mount.ellipse((297,346,417,497),'#39251d',INK,10)
        mount.arc((303,353,411,490),130,302,'#ba8151',11)
        for x in range(1036,1236,4):
            image.alpha_composite(cloth.crop((x,0,x+4,223)),(x,int((x-1036)*0.08*sin(x/33+i*2.5))))
        d = ImageDraw.Draw(image)
        if phase:
            # Shattered glacis and exposed transmission.
            d.polygon([(145,624),(345,612),(314,672),(271,693),(261,792),(141,790)],INK)
            for u in range(161,281,22):
                d.line((u,644,u-8,772),'#996044',11)
                d.line((u+4,644,u-4,772),'#c79352',4)
            d.line((156,620,340,616,312,671,277,682,261,774),'#f9b464',9)
        if phase==2:
            d.polygon([(1040,552),(1170,605),(1260,573),(1235,675),(1285,723),
                       (1160,706),(1070,751),(1106,665)],INK)
            for x in range(1100,1220,24):
                d.line((x,620,x+8,692),'#b54922',13)
                d.line((x,640,x+8,684),'#ffbe45' if bob else '#f9722b',7)
            d.line((1040,552,1170,605,1260,573,1235,675,1285,723),'#ecad62',9)
        if pose>=4:
            d.rounded_rectangle((754,371,890,509),20,INK,'#ffa948',10)
            for y in range(386,500,23):
                d.line((772,y,870,y),'#ff6c27' if bob else '#ffc14d',12)
            d.polygon([(887,385),(955,354),(953,482),(887,505)],'#63412b',INK)
            d.line((890,386,952,359),'#f1d394',9)
        frame = image.crop((0,-50,1572,951)).resize((164,104),NEAREST)
        d = ImageDraw.Draw(frame)
        # Coaxial gun fixed at 32 pixels above the deck.
        d.rectangle((3,69,29,74),'#423a32',INK)
        d.line((4,70,27,70),'#d4bd86')
        d.rectangle((2,70,6,74),INK)
        d.line((3,71,3,73),'#ff982e' if pose in (2,3) else '#857353')
        for u in range(49+3*bob,143,6):
            d.line((u,101,u+2,101),'#a98963')
        for x in range(49,142,16):
            for k in (-1,1):
                d.line((x,94,x+3*k,94+k*(2 if bob else -2)),'#826049')
        frames.append(frame)
    sheet('bastion',frames)


if __name__ == '__main__':
    landscape()
    deck()
    equipment()
    tank()
