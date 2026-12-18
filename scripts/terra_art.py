"""Build the MK-IV's articulated turret, tracked hull and wreck from registered paintings."""
from math import cos, sin, degrees, pi
from pathlib import Path

from PIL import Image, ImageDraw, ImageChops, ImageFilter

ART = Path(__file__).resolve().parents[1] / 'art-src'
WIDTH, HEIGHT, HEAD = 136, 116, 72
# The sampled pixel centers are (13+11*x, -247+11*y) on the paintings.
STEP = 11
NEAREST = Image.Resampling.NEAREST
CLEAR = (0, 0, 0, 0)
INK = (12, 10, 17, 255)


def silhouette(image):
    # Binary alpha and an exterior keyline keep thin details legible in the dark bunker.
    mask = image.getchannel('A').point(lambda a: 255 if a >= 130 else 0)
    outline = Image.new('RGBA', image.size, INK)
    outline.putalpha(mask.filter(ImageFilter.MaxFilter(3)))
    image.putalpha(mask)
    outline.alpha_composite(image)
    return outline


def native(paint):
    box = (8, -252, 8 + STEP * WIDTH, -252 + STEP * HEIGHT)
    result = paint.crop(box).resize((WIDTH, HEIGHT), NEAREST)
    alpha = result.getchannel('A').point(lambda a: 255 if a >= 130 else 0)
    result.putalpha(alpha)
    result.paste(CLEAR, mask=ImageChops.invert(alpha))
    return result


def cut(paint, polygon):
    mask = Image.new('L', paint.size)
    ImageDraw.Draw(mask).polygon(polygon, 255)
    result = Image.new('RGBA', paint.size)
    result.paste(paint, mask=mask)
    return result


def split(intact, torn):
    # Keep all undamaged pixels in precise registration when armor breaks.
    damaged = intact.copy()
    damaged.alpha_composite(cut(torn, [
        (650,505),(711,497),(729,468),(809,464),(831,480),(874,486),
        (912,543),(935,613),(920,701),(851,724),(746,727),(691,699),
        (673,649),(642,615)]))
    damaged.alpha_composite(cut(torn, [
        (1008,290),(1217,274),(1240,324),(1243,405),(1209,447),
        (1065,451),(1016,435),(1047,388),(1033,346)]))
    heads, bodies = [], []
    for paint in (intact, damaged):
        # Keep the hoist and the running lights on the lower casting.
        seam = [(0,441),(338,441),(371,460),(785,460),(815,453),(848,453),
                (860,412),(886,402),(919,419),(924,438),(1218,439),
                (1259,416),(1275,392),(1275,300),(1510,300)]
        hull = cut(paint, seam + [(1510,1041),(0,1041)])
        head = cut(paint, [(0,0),(1510,0)] + seam[::-1])
        # Rebuild the sloping face behind the guns. The moving cradle hides the socket.
        d = ImageDraw.Draw(head)
        d.rectangle((0,280,327,440), CLEAR)
        d.polygon([(325,282),(395,263),(419,271),(419,431),(369,449),
                   (327,421),(316,394),(317,311)], '#161214')
        d.polygon([(320,310),(338,288),(393,268),(414,276),(377,306)], '#766045')
        d.line((319,310,338,288,393,268,414,276), '#eed593', 7)
        d.line((319,320,364,316,389,294), '#3d332c', 9)
        d.line((319,395,343,426,388,439), '#4a392d', 9)
        d.ellipse((354,289,488,436), '#231916', '#0f0e13', 12)
        heads.append(native(head).crop((0,0,WIDTH,HEAD)))
        bodies.append(native(hull))
    return heads, bodies


def gun_poses(paint):
    # Work at source resolution on a small crop. The two barrels slide inside
    # the breech before the entire assembly pitches about (39,56) in the sprite.
    crop = (118, 188, 547, 551)
    center = (442.5 - crop[0], 369.5 - crop[1])
    top = cut(paint, [(156,298),(185,289),(260,289),(286,300),(427,300),
                      (436,350),(417,356),(272,359),(251,365),(156,365)]).crop(crop)
    bottom = cut(paint, [(155,367),(246,366),(272,372),(429,372),(437,417),
                         (258,433),(154,433)]).crop(crop)
    collar = cut(paint, [(410,292),(478,290),(494,312),(481,411),(468,431),
                         (408,431),(432,406),(432,317)]).crop(crop)
    for row in range(5):
        pair = Image.new('RGBA', top.size)
        for i, tube in enumerate((top,bottom)):
            kick = (row - 2*i)*3 if 2*i < row <= 2*i+2 else 0
            moving = tube.crop((0,0,316 - kick*STEP,tube.height))
            pair.alpha_composite(moving, (kick*STEP,0))
        pair.alpha_composite(collar)
        for col in range(11):
            angle = (col - 5) * 0.068
            rotated = pair.rotate(-degrees(angle), NEAREST, center=center)
            yield row, col, rotated.resize((39,33), NEAREST)


def treads(base, phase):
    """Follow the two projected track runs, keeping the suspension and fenders fixed."""
    frame = base.copy()
    # upper and ground runs have opposite velocities, 4 pixels per link
    for x0, x1, y0, y1, shift in [(49,127,92,95,-phase),(49,125,112,115,phase)]:
        for y in range(y0, y1):
            for x in range(x0, x1):
                if y < 95 and (58 <= x <= 62 or 91 <= x <= 94 or 122 <= x <= 125):
                    continue
                src = x + shift
                if src < x0:
                    src += 4
                if src >= x1:
                    src -= 4
                frame.putpixel((x,y),base.getpixel((src,y)))
    # Links climbing the front of the two tracks.
    for x0,x1,y0,y1 in [(33,43,97,109),(3,8,100,105)]:
        for y in range(y0,y1):
            for x in range(x0,x1):
                src = y + phase
                if src >= y1:
                    src -= 4
                frame.putpixel((x,y),base.getpixel((x,src)))
    ink = ImageDraw.Draw(frame)
    for x in range(59,120,12):
        for j in range(3):
            a = j*2*pi/3 - phase*pi/6
            ink.point((x+round(3*cos(a)),107+round(3*sin(a))), '#846140')
    return frame


def hull_frame(source, state, phase, rolling=False):
    frame = treads(source, phase if rolling else 0)
    for cx,cy in [(18,67),(124,56),(12,88)]:
        radius = 7 if cy == 88 else 2
        intensity = (0.84, 1., 1.25, 1.)[phase]
        for y in range(cy-radius,cy+radius+1):
            for x in range(cx-radius,cx+radius+1):
                r,g,b,a = frame.getpixel((x,y))
                if r > 144 and r > g*1.65:
                    frame.putpixel((x,y),(min(255,round(r*intensity)),min(255,round(g*intensity)),b,a))
    # Illumination follows the painted aperture, preserving the wire and tooth silhouettes.
    heat = ((0.85,0.98,1.14,0.98),(0.29,0.33,0.38,0.33),(0.9,1.12,1.4,1.12))[state][phase]
    for y in range(69,89):
        for x in range(60,80):
            r,g,b,a = frame.getpixel((x,y))
            if (x-70)**2+(y-79)**2 > 36 and (r < 135 or g > r*0.86 or b > 145):
                continue
            weight = max(0, min(1,(10-((x-70)**2+(y-79)**2)**0.5)/4))
            f = 1 + (heat-1)*weight
            frame.putpixel((x,y),(min(255,round(r*f)),min(255,round(g*f*f)),
                                  min(255,round(b*f*f)),a))
    return silhouette(frame)


def build_terra(out):
    intact, torn = [Image.open(ART / name).convert('RGBA') for name in
                    ('terra_mk4.png','terra_mk4_breach.png')]
    if intact.size != (1510,1041) or torn.size != intact.size:
        raise ValueError('MK-IV artwork must stay registered at 1510 x 1041')
    heads, bodies = split(intact, torn)
    turret = Image.new('RGBA',(WIDTH*11,HEAD*10))
    for row,col,tubes in gun_poses(intact):
        for status,head in enumerate(heads):
            pose = head.copy()
            pose.alpha_composite(tubes, (10,40))
            turret.alpha_composite(silhouette(pose),(WIDTH*col,HEAD*(row + status*5)))
    hull = Image.new('RGBA',(WIDTH*4,HEIGHT*5))
    for row,(state,rolling) in enumerate([(0,True),(1,False),(2,False),(0,False),(1,True)]):
        for phase in range(4):
            frame = hull_frame(bodies[min(state,1)],state,phase,rolling)
            hull.alpha_composite(frame,(WIDTH*phase,HEIGHT*row))

    wreck = hull_frame(bodies[1],1,0)
    d = ImageDraw.Draw(wreck)
    d.polygon([(31,66),(40,61),(79,62),(95,65),(82,67),(37,68)],INK)
    for x,y in [(37,59),(42,61),(51,56),(69,61),(72,58),(80,60)]:
        d.line((x,65,x-2,y+2,x+1,y),INK,3)
        d.line((x,65,x-2,y+2,x+1,y),'#ba5929')
    for name,asset in [('turret',turret),('terra',hull),('wreck',wreck)]:
        asset.save(out / (name+'.png'))
        print(name,*asset.size)
