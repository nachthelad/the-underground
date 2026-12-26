"""Native pixel layers for Last Front. Keep the infantry and walker material ramps."""
from math import sin
from PIL import Image, ImageColor, ImageDraw, ImageOps
from terra_art import cut, silhouette

PALETTE = dict(zip(
    'kabcdeh12345rogw',
    ('#120f1b','#262032','#41394a','#686071','#99939a','#cbd1cb','#fff2c6',
     '#142331','#214355','#367282','#59a8a3','#a5e3c2',
     '#982038','#f54b24','#ffac31','#fffde5')
))


def stamp(image, x, y, rows):
    for v, row in enumerate(rows.split()):
        for u, mark in enumerate(row):
            if mark != '.':
                image.putpixel((x+u,y+v), ImageColor.getrgb(PALETTE[mark]) + (255,))


def blank(w, h):
    return Image.new('RGBA', (w,h))


def scout(infantry, pose):
    # Feet remain registered with the deployed rifleman. Separate torso, cheek
    # and scarf motion so the fabric continues to move during the held sight.
    frame = blank(64,64)
    dx = [0,0,-1,-1,3,1][pose]
    dy = [0,1,1,1,-1,0][pose]
    frame.alpha_composite(infantry.crop((0,37,64,64)), (0,37))
    chest = cut(infantry, [(29,27),(37,21),(48,21),(47,39),(30,40)])
    frame.alpha_composite(chest, (dx,dy))
    x, y = 28+dx, 12+dy
    # A ragged tail behind the pauldron, with a travelling fold.
    for i in range(18):
        u = x+14+i
        v = y+13+round(i*.33 + i*.16*sin(i*.39-pose*1.6))
        for j, color in enumerate('k432231k'[:max(2,min(8,20-i))]):
            frame.putpixel((u,v+j), ImageColor.getrgb(PALETTE[color]))
    stamp(frame,x,y,"""
       .....kkkkkkkk
       ...kkdehhhedck
       ..kdhheedccdbbk
       .kdhdecbbbadcbak
       .kedccccbcckcbbk
       kdeeddddddbkaack
       kkkkkkkkkkkbdcbk
       .kroggorakacbak
       .kaakkkackbcbak
       ..kdcbdcbkaakk
       ..kbckabcak32k
       ...kabaak35431k
       ....kk345432211k
       ...k543322111k
       ....k221111kk
    """)
    stamp(frame,x+10,y+10,"""
        ...kkkkkk
        ..kdehedck
        .kdcbccdbbk
        kdcbbbabcbk
        kboogoorbak
        .krrrraabk
        .kaabbcbak
        kcbcdcbak
        kdcbbbak
        .kaaaak
    """)
    if pose in (2,3):
        ImageDraw.Draw(frame).line((x+2,y+7,x+5,y+7),'#fff4ae' if pose==3 else '#ff8532')
    return frame


def long_rifle():
    # Grip, trigger hand and supporting glove turn with the scope.
    gun = blank(43,18)
    stamp(gun,1,1,"""
        ...................kkk......kkk
        ..................koddeedddedcbk
        ..................kgaccbbabcbak
        ...................kkakkkkakk
        .kkk.........kkkkkkkcdkkkcdkkkkkk
        kdddkkhddddddedccdeddeeeedcccceedck....kk
        kabakbbbbbaaabbbakccbbbabcbkabcbbakkkkcdk
        kccckkkkkkkkkaccckaaaacccakkkaaaabbbbbak
        .kkk.........kkggokkkabbbk..kcdcbakkkkk
        .............kbogrbcakabcbkkabbbak
        ..............kabcbak.kabck.kkaak
        ...............kkakk..kabbk
        .......................kkk
    """)
    return gun


def sentry(walker, pose):
    frame = blank(64,40)
    d = ImageDraw.Draw(frame)
    # Staggered outrigger boots and exposed suspension.
    for x,y in ((11,29),(39,29),(19,32),(44,32)):
        stamp(frame,x,y,"""
          ...kdedck
          ..kbgdbbak
          .kdgcbacbak
          .kcbabbbbak
          khedcbdedcck
          kcbbaaabbabk
          .kkkkkkkkkk
        """)
    dy = [0,1,-1,-1,2,0][pose]
    for x in (23,30,38):
        d.line((x,20,x-2,33),'#171120',6)
        d.line((x,20,x-2,32),'#756172',4)
        d.line((x,22,x-2,31),'#ffe49b')
    # Crop above the walker's old gun line, preserving its angled front
    # optics, hazard paint and engine. Rebuild the underside around the hub.
    hood = cut(walker,[(28,26),(80,26),(80,50),(72,51),(59,51),(44,50),(29,50)])
    hood = hood.crop((28,26,80,52)).resize((39,19),Image.Resampling.NEAREST)
    frame.alpha_composite(hood,(13,2+dy))
    stamp(frame,17,18+dy,"""
        .kroorrkbbbbbcddcbakkkkkkaghggggdcbk
        .krrarrkabccbaabbbbaaccbkaagdbbbccbk
        ..kkkakabcddcbaaaabkdcbbkaagbaakcbak
        ...kcccbccddccbbbbbkbcbakagdbbbcbak
        ....kbbbbaabbbbbbbbkabbakkgcbacbak
        .....kaaaacccccccccaaaaaakkkkkkkk
        ......kdggdccbabaaabbbcdgcbak
        .......kaaabbccdddddccbaaaak
        ........kkkkkkkkkkkkkkkkkk
    """)
    eye = ['#ff7422','#ffa32c','#ff4221','#fff6c9','#fff899','#ff5121'][pose]
    d.line((18,15+dy,23,15+dy),eye,2)
    for i in range(3):
        d.line((43,20+dy+i*2,47,20+dy+i*2),eye if pose>=2 else '#2e1e28')
    if pose>=4:
        for x in (39,49):
            d.line((x,7,x+1,4),'#ff8028',2)
            d.point((x+2,2),'#ffd972')
    return frame


def autocannon():
    gun = blank(37,15)
    stamp(gun,0,0,"""
        .........................kkkkkkkkk
        .......................kkghhggddcck
        .................kkkkkkgdcbbbbaaback
        .....kdddkhddddddeddcdgckabcccbaabck
        .....kbabkbbababaababgckbcdeedcbabak
        .kkkkkccckkkkkkkkkkkgdakbdcbabcdbbak
        khddckeeeeeeeddddcddgcakbdbggabcbaak
        kcbbackbbcbbcbcbbcbagcakbcaggabcbaak
        kabbackkkakakakaakkagcakabcbbccbaabk
        kddcckccbcbbcbcbcbcbagckabdddcbaabk
        .kkkkkkkkkkkkkkkkkkkabgbkabbbaabbck
        ......................kgdccbbbccck
        .......................kbgdccccbk
        .........................kkkkkkk
    """)
    return gun


def build_units(sprites, sheet, save):
    soldier = Image.open(sprites / 'rifleman.png').convert('RGBA')
    infantry = ImageOps.mirror(soldier.crop((384,0,448,64)))
    walker = ImageOps.mirror(Image.open(sprites / 'mech_walker.png').convert('RGBA').crop((0,0,96,96)))
    sheet('sniper', [scout(infantry,i) for i in range(6)])
    sheet('turret', [sentry(walker,i) for i in range(6)])
    save('rifle',silhouette(long_rifle()))
    save('barrels',silhouette(autocannon()))
