"""Registered Bastion layers: high-res gun poses, armor, engine and running gear."""
from pathlib import Path
from math import cos, degrees, pi, sin
from PIL import Image, ImageDraw
from terra_art import cut, silhouette

NEAREST = Image.Resampling.NEAREST
INK, SHADE, STEEL, EDGE = '#110f1e', '#302539', '#675868', '#bca48a'
GOLD, LIGHT, HOT, RED = '#f9973a', '#fff3ab', '#ff5020', '#a02024'
# Native coordinates on the same 164x104 grid as the hull. The torn edges
# define both the opening and the exact fragment thrown off in combat.
FRONT = [(14,68),(24,66),(31,63),(52,62),(46,70),(50,71),(43,76),
         (31,78),(29,86),(25,84),(22,94),(16,92),(13,85),(6,84)]
SKIRT = [(49,69),(57,70),(61,65),(68,69),(81,67),(85,72),(92,69),
         (88,78),(92,81),(88,86),(76,85),(69,87),(63,84),(59,85),(53,78)]
REAR = [(100,68),(109,68),(107,61),(117,63),(118,54),(128,59),(132,51),
        (145,53),(148,60),(158,60),(156,69),(150,79),(146,87),(132,84),
        (129,88),(119,84),(113,86),(113,80),(103,82),(106,74)]


def blank(w, h):
    return Image.new('RGBA', (w, h))


def steel(image):
    # Cold cast steel in shadow, warmer paint under the low sun.
    for y in range(image.height):
        for x in range(image.width):
            r,g,b,a = image.getpixel((x,y))
            if a < 130:
                continue
            dark = max(0, 1 - r / 190)
            green = max(0, min(g-b, 42)) if r-g < 48 else 0
            image.putpixel((x,y), (max(0,round(r-dark*18-green*.5)),
                min(255,round(g+green*.34)), min(255,round(b+dark*22+green*.23)), 255))
    return image


def cannons(raw):
    # Extend the recoil sleeve behind the original muzzle brake. Work at 10x
    # so both edges, the bore and the cooling slots survive steep elevation.
    gun = blank(700,650)
    d = ImageDraw.Draw(gun)
    for y, color in enumerate([INK,EDGE,'#f4c479','#988066','#605455','#473c47',
                                '#392e34','#342935','#241d27',INK]):
        d.rectangle((298,450+y*10,604,459+y*10),color)
    d.rectangle((342,423,582,437),INK)
    d.line((346,426,575,426),LIGHT,7)
    for x in (372,418,464,510):
        d.polygon([(x,437),(x+17,443),(x+11,555),(x-5,558)],'#5b4436',INK,8)
        d.line((x+4,446,x+11,448),'#ffbe53',10)
        d.line((x,484,x+9,485),'#ab6137',9)
    gun.alpha_composite(raw.crop((44,340,353,522)),(70,408))
    gun.alpha_composite(raw.crop((359,350,470,515)),(517,419))
    d.ellipse((537,428,668,570),INK)
    for i,color in enumerate([EDGE,'#6a5240','#392e37',INK,'#a78152',SHADE]):
        r = 57 - i*9
        d.ellipse((600-r,500-r,600+r,500+r),color)
    d.arc((554,452,646,548),200,306,LIGHT,10)
    d.line((584,505,603,486),EDGE,8)
    # Pivot (60,50), center of the near end of the bore (11,50).
    return [steel(gun.rotate(-degrees(i*.06), center=(600,500), resample=NEAREST)
                  .resize((70,65),NEAREST)) for i in range(13)]


def flag(image, tick, phase):
    d = ImageDraw.Draw(image)
    d.line((107,31,107,6),INK,3)
    d.line((106,29,106,5),GOLD)
    d.point((106,4),LIGHT)
    for i in range(37 if phase<3 else 24):
        wave = sin(i*.26 - tick*pi/2)
        x = 108+i
        y = 7+round(i*.16+wave*i*.09)
        end = 14-max(0,i-22)//2
        shade = round(wave+1)
        for j in range(end):
            if (i>24 and j in (4,5)) or (phase==3 and i+((j*7)%5)>22):
                continue
            color = ['#691825','#ae2028','#de3430'][shade]
            if j == 0 or j == end-1:
                color = '#ff8557' if not j else '#490f24'
            elif (i-abs(j-6)) in (5,6,11,12):
                color = ['#b55b35','#f6a63d',LIGHT][shade]
            d.point((x,y+j),color)


def rivet(d,x,y):
    d.rectangle((x-1,y-1,x+1,y+1),INK)
    d.point((x,y-1),LIGHT)
    d.point((x,y),EDGE)


def rim(d, points):
    for i,(a,b) in enumerate(zip(points,points[1:]+points[:1])):
        d.line((a,b), INK, 3)
        d.line((a,b), [EDGE,'#743539',GOLD,STEEL][i%4])
        d.point(a,LIGHT)


def breech(d, pose, tick):
    # Recessed hatch with an iris of copper vanes around the vented chamber.
    x,y = 86,51
    for r,color in [(12,INK),(11,'#745037'),(10,INK),(8,'#412c2c')]:
        d.ellipse((x-r,y-r,x+r,y+r),color)
    d.arc((75,40,97,62),187,306,'#ffe39a')
    for i in range(8):
        a = i*pi/4
        u,v = round(x+10*cos(a)),round(y+10*sin(a))
        d.point((u,v),LIGHT if i>3 else EDGE)
    if pose != 2:
        d.polygon([(79,46),(82,43),(91,43),(94,47),(94,55),(90,59),(81,59),(78,56)],
                  '#424747',INK)
        d.line([(79,52),(79,47),(83,44),(90,44)],EDGE)
        for v in (47,51,55):
            d.line((81,v,91,v),INK,2)
            d.line((82,v,90,v),[RED,HOT,GOLD,LIGHT][tick] if pose else '#88745b')
        for i in range(5):
            d.point((78+i,49-i),LIGHT if i%2==0 else GOLD)
            d.point((91+i,57-i),STEEL)
        for i in (79,92):
            rivet(d,i,51)
        return
    for r,color in [(9,RED),(7,HOT),(5+tick%2,GOLD),(4,LIGHT),(2,'#ffffff')]:
        d.ellipse((x-r,y-r,x+r,y+r),color)
    for i in range(8):
        a = (i+tick/4)*pi/4
        d.line((x+round(9*cos(a)),y+round(9*sin(a)),
                x+round(6*cos(a+.4)),y+round(6*sin(a+.4))),INK)
    for sign in (-1,1):
        u = x+12*sign
        d.polygon([(u,43),(u+sign*6,46),(u+sign*6,56),(u,60)],'#635139',INK)
        d.line((u,44,u,58),GOLD)
        d.line((u+sign,45,u+sign,57),LIGHT)
        for v in (47,51,55):
            d.line((u+2*sign,v,u+4*sign,v+1),INK)
            d.point((u+3*sign,v),EDGE)


def transmission(d,tick):
    d.polygon(FRONT,INK)
    # Angled radiator and tow linkage under the shattered front shield.
    for i in range(7):
        x = 16+3*i
        y = 80 if i>4 else 90
        d.line((x,69,x-5,y),STEEL,2)
        d.line((x,69,x-4,y-2),EDGE)
        d.line((x-1,73,x-3,79),[RED,HOT,GOLD,HOT][(tick+i)%4])
    for i in (0,3):
        d.line((14,80+i,28,82+i),SHADE,2)
        d.line((14,79+i,28,81+i),'#9b664c')
    for j in range(3):
        y = 65+j*4
        d.line((33,y,43-j*3,y+1),STEEL,2)
        d.line((34,y,42-j*3,y+1),GOLD if j==0 else EDGE)
        d.point((36,y),INK)
    d.line([(23,91),(30,75),(42,74)],SHADE,2)
    rim(d,FRONT)
    d.polygon(SKIRT,INK)
    # Stripped skirt: counter-rotating cogs and copper drive belt.
    for x,y,r,direction in [(63,76,7,1),(75,78,5,-1),(84,75,4,1)]:
        d.ellipse((x-r,y-r,x+r,y+r),'#77232a',SHADE)
        d.arc((x-r,y-r,x+r,y+r),150,325,GOLD)
        for i in range(8):
            a = (i+direction*tick/4)*pi/4
            dx,dy = cos(a),sin(a)
            d.line((x,y,x+round(dx*r),y+round(dy*r)),INK,2)
            d.point((x+round(dx*(r-1)),y+round(dy*(r-1))),EDGE)
        rivet(d,x,y)
    for y in [70,83]:
        d.line((58,y,87,y),SHADE)
        for x in range(59+tick,88,4):
            d.line((x,y,x+1,y),GOLD if y==83 else EDGE)
    rim(d,SKIRT)


def engine(d,tick):
    d.polygon(REAR,INK)
    for i in range(6):
        x = 111+6*i
        y = 71+round(3*sin((tick+i)*pi/2))
        d.line((x,61,x,82),RED,4)
        d.line((x,62,x,81),HOT,2)
        d.line((x,y,x,y+6),EDGE,3)
        d.line((x-2,y,x+2,y),LIGHT)
        d.line((x-2,y+3,x+2,y+3),SHADE,2)
        d.line((x,79,x+3,82),STEEL,2)
    for y in (62,65,80):
        d.line((108,y,149,y),INK,3)
        d.line((112,y,146,y),GOLD if y==65 else STEEL)
    for r,color in [(12,INK),(11,EDGE),(10,SHADE),(9,INK),(8,RED),(6,HOT)]:
        d.ellipse((135-r,71-r,135+r,71+r),color)
    for i in range(6):
        a = pi*(i+tick*.25)/3
        d.line((135,71,135+round(9*cos(a)),71+round(9*sin(a))),INK,3)
        d.line((135,71,135+round(8*cos(a)),71+round(8*sin(a))),EDGE)
    rivet(d,135,71)
    for j in range(3):
        d.line((119+j*5,60,124+j*5,56),STEEL,2)
        d.point((122+j*5,57),GOLD)
    for j in range(5):
        d.line((146,64+3*j,154-j,62+3*j),STEEL)
        d.point((147,64+3*j),GOLD)
    rim(d,REAR)


def fire(image, flames, tick):
    # Reuse the convoy's native fire palette. Stagger the three hot spots.
    for i,(x,y,w,h) in enumerate([(138,56,23,34),(113,54,23,29),(123,54,28,48)]):
        j = (tick+[0,3,1][i])%6
        plume = flames.crop((j*20,0,j*20+20,26)).resize((w,h),NEAREST)
        image.alpha_composite(plume,(x,y-h))


def coaxial():
    # The air-cooled gun stays horizontal even when the howitzer elevates.
    image = blank(35,14)
    d = ImageDraw.Draw(image)
    d.rectangle((1,4,27,10),INK)
    for y,c in enumerate([EDGE,STEEL,'#483d4b','#342939','#1a1523']):
        d.line((2,y+5,26,y+5),c)
    for x in (6,10,14,18):
        d.line((x,6,x,7),INK,2)
        d.point((x,8),EDGE)
    for x in (1,20):
        d.rectangle((x,2,x+4,11),INK)
        d.line((x+1,3,x+3,3),GOLD)
        d.line((x+1,4,x+3,4),EDGE)
        d.line((x+1,5,x+1,9),STEEL)
        d.line((x+2,6,x+2,9),SHADE)
    d.line((1,5,1,9),RED)
    d.polygon([(25,2),(31,1),(34,4),(33,10),(27,12),(24,10)],STEEL,INK)
    d.line((26,3,31,2),LIGHT)
    rivet(d,29,7)
    return silhouette(image)


def tracks():
    # Paint six steps of circulating shoes. Wheel spokes follow the same pitch.
    frames = blank(108*6,16)
    for i in range(6):
        layer = blank(108,16)
        d = ImageDraw.Draw(layer)
        for j in range(7):
            x = 15+round(j*12.9)
            d.arc((x-5,0,x+5,10),192,288,'#a37a50')
            d.arc((x-4,1,x+4,9),150,295,SHADE)
            d.arc((x-5,0,x+5,10),0,150,STEEL)
            for k in range(4):
                a = (k+i/6)*pi/2
                d.line((x+round(2*cos(a)),5+round(2*sin(a)),
                        x+round(4*cos(a)),5+round(4*sin(a))),STEEL)
                d.point((x+round(4*cos(a)),5+round(4*sin(a))),EDGE if k==0 else INK)
            rivet(d,x,5)
        for x in range(6-i,94,6):
            d.line((x,12,x+4,12),STEEL)
            d.line((x,13,x+4,13),SHADE)
            d.line((x,14,x+2,14),INK)
            d.point((x+1,12),EDGE)
        frames.alpha_composite(layer,(108*i,0))
    return frames


def hull(raw):
    base = raw.copy()
    for polygon in [[(0,330),(340,330),(338,507),(0,519)],
                    [(1036,42),(1240,60),(1240,212),(1040,180)]]:
        base.paste((0,0,0,0),mask=cut(raw,polygon).getchannel('A'))
    original = steel(base.crop((0,-50,1572,951)).resize((164,104),NEAREST))
    d = ImageDraw.Draw(original)
    # Pivot collar and armored skirt with alternating hazard chevrons.
    d.ellipse((30,39,49,58),INK)
    d.arc((31,40,48,57),175,323,EDGE,2)
    for x in (61,77,91,106,122,138):
        d.line((x,70,x,86),INK)
        d.line((x+1,70,x+1,85),EDGE)
        rivet(d,x+3,71)
        rivet(d,x+3,84)
    for x in range(64,100):
        d.line((x,76,x,81),INK)
        for j in range(4):
            if (x+j)%8 < 4:
                d.point((x,77+j),GOLD if j else LIGHT)
    # Gearbox runs along the lower edge behind the side armor.
    d.line((62,87,148,87),INK,2)
    for u in range(64,100):
        if u%4==0:
            d.point((u,77),EDGE)
            d.point((u+1,80),SHADE)
    # A small, high-contrast unit stencil clear of the moving hatch.
    for x in range(98,114):
        for y in range(44,57):
            d.point((x,y),['#4e4f38','#434236','#3e4332'][(x*7+y*11+x*y)%3])
    for x,rows in [(99,['01110','11011','11011','11011','11011','11011','01110']),
                   (106,['11111','11000','11000','11110','00011','00011','11110'])]:
        for j,row in enumerate(rows):
            for i,mark in enumerate(row):
                if mark=='1':
                    u,v = x+i,45+j*3//2
                    d.line((u,v,u,v+1),'#ffeab4' if j<4 else '#ceb98b')
    return original


def build_bastion(raw, save, sheet):
    sheet('cannon',cannons(raw))
    save('coaxial',coaxial())
    save('tracks',tracks())
    flames = Image.open(Path(__file__).resolve().parents[1] / 'public/assets/convoy/deck_fire.png').convert('RGBA')
    original = hull(raw)
    for name,polygon in [('plate',FRONT),('skirt',SKIRT),('engine_cover',REAR)]:
        part = cut(original,polygon)
        save(name,part.crop(part.getbbox()))
    frames = blank(164*12,104*3)
    for phase in (1,2,3):
        for pose in range(3):
            for tick in range(4):
                image = original.copy()
                d = ImageDraw.Draw(image)
                flag(image,tick,phase)
                if phase>=2:
                    transmission(d,tick)
                if phase==3:
                    # Shear off the rear stowage and top of the exhaust stacks.
                    d.polygon([(110,28),(163,21),(163,54),(154,51),(151,54),(145,43),
                               (137,46),(134,42),(129,48),(122,46),(119,40),(115,43)],
                              (0,0,0,0))
                    fire(image,flames,tick)
                    engine(d,tick)
                breech(d,pose,tick)
                # Hairline periscope glint and lit commander's optics.
                for x,y,w in [(75,38,7),(87,29,4),(95,29,4)]:
                    d.line((x,y,x+w,y),RED,2)
                    d.line((x,y,x+w,y),HOT)
                    d.point((x+tick,y),LIGHT)
                for x in ((13,44) if phase==1 else (13,)):
                    d.line((x-2,70,x+2,70),GOLD,3)
                    d.line((x-1,70,x+1,70),LIGHT)
                frames.alpha_composite(silhouette(image),((pose*4+tick)*164,(phase-1)*104))
    save('bastion',frames)

    # Scorched wreck. Cut the cupola away and retain the familiar drive train.
    wreck = original.copy()
    d = ImageDraw.Draw(wreck)
    d.polygon([(0,0),(164,0),(164,60),(150,53),(142,61),(137,53),(127,59),
               (123,49),(110,46),(115,37),(99,43),(101,39),(89,40),(83,46),
               (77,37),(64,35),(60,38),(53,36),(42,41),(36,39),(31,48),(0,50)],
              (0,0,0,0))
    transmission(d,2)
    engine(d,0)
    for x,y,r in [(40,49,9),(85,51,12),(109,51,6),(137,71,8)]:
        d.ellipse((x-r,y-r,x+r,y+r),INK)
        d.arc((x-r,y-r,x+r,y+r),5,155,STEEL,2)
        d.arc((x-r+3,y-r+3,x+r-3,y+r-3),55,133,RED)
    save('wreck',silhouette(wreck))
