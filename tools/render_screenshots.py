#!/usr/bin/env python3
"""Render Skylark Run screenshots from the same scene palette/layout as game/src/scene.js.
Used because this machine has no desktop browser; the game itself is plain canvas."""
import math, os
from PIL import Image, ImageDraw, ImageFont

W,H=1280,720
OUT=os.path.join(os.path.dirname(__file__),'..','screenshots')
def font(sz,bold=True):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else
              '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']:
        if os.path.exists(p): return ImageFont.truetype(p,sz)
    return ImageFont.load_default()
def lerp(a,b,t): return tuple(int(a[i]+(b[i]-a[i])*t) for i in range(3))

def scene(alt,spd,hdg,rings,score,roll,ring_xy,runway=False,title=None,msg=None):
    im=Image.new('RGB',(W,H)); d=ImageDraw.Draw(im,'RGBA')
    horizon=int(H*0.46)
    for y in range(horizon): d.line([(0,y),(W,y)],fill=lerp((47,127,196),(223,242,251),y/horizon))
    d.ellipse([W*0.84-64,H*0.13-64,W*0.84+64,H*0.13+64],fill=(255,243,176,90))
    d.ellipse([W*0.84-42,H*0.13-42,W*0.84+42,H*0.13+42],fill=(255,243,176))
    for i in range(9):
        cx=(i*337)%(W+200)-100; cy=44+(i*53)%170; s=0.7+(i%3)*0.35
        for dx,dy,r in [(0,0,34),(34,6,26),(-34,8,24),(12,-14,24)]:
            d.ellipse([cx+(dx-r)*s,cy+(dy-r*0.55)*s,cx+(dx+r)*s,cy+(dy+r*0.55)*s],fill=(255,255,255,235))
    for base,amp,col,seed in [(60,120,(109,147,184),1.7),(20,80,(78,125,107),4.2)]:
        pts=[(0,horizon)]+[(x,horizon-base-abs(math.sin(x*0.011+seed))*amp-math.sin(x*0.004+seed*2)*amp*0.4)
                           for x in range(0,W+40,40)]+[(W,horizon)]
        d.polygon(pts,fill=col)
    for i in range(5):
        x=i*293+120; d.polygon([(x-26,horizon-128),(x,horizon-168),(x+26,horizon-128),
                                (x+10,horizon-140),(x,horizon-130),(x-12,horizon-142)],fill=(255,255,255,210))
    for y in range(horizon,H): d.line([(0,y),(W,y)],fill=lerp((143,191,111),(63,125,58),(y-horizon)/(H-horizon)))
    for i in range(16):
        t=i/16; y=horizon+t**2.1*(H-horizon); y2=horizon+min(1,t+1/16)**2.1*(H-horizon)
        d.rectangle([0,y,W,y2],fill=(255,240,170,40) if i%2 else (20,70,25,40))
    pts=[]
    for i in range(23):
        t=i/22; pts.append((W*0.24+math.sin(t*7)*W*0.1*(1-t*0.4), horizon+t*t*(H-horizon)))
    for a,b in zip(pts,pts[1:]): d.line([a,b],fill=(90,180,230,230),width=int(3+((a[1]-horizon)/(H-horizon))*46))
    for i in range(46):
        t=((i*197.3)%1); y=horizon+t**2.2*(H-horizon)
        x=W/2+(1 if i%2 else -1)*(120+((i*137)%560))*(0.25+t); s=3+t*30
        d.rectangle([x-1.5,y-s*0.4,x+1.5,y],fill=(91,58,34))
        d.polygon([(x,y-s*1.5),(x-s*0.55,y),(x+s*0.55,y)],fill=(39,99,58) if i%3 else (53,128,74))
    if runway:
        cx,top,bot=W/2,horizon+30,H-40
        d.polygon([(cx-60,top),(cx+60,top),(cx+250,bot),(cx-250,bot)],fill=(60,65,72))
        d.line([(cx-60,top),(cx-250,bot)],fill='white',width=5)
        d.line([(cx+60,top),(cx+250,bot)],fill='white',width=5)
        for i in range(6):
            t=i/6; y=top+(bot-top)*t; w=6+26*t
            d.rectangle([cx-w/2,y,cx+w/2,y+(12+50*t)*0.55],fill='white')
        for i in range(-3,4): d.rectangle([cx+i*30-7,top+8,cx+i*30+7,top+52],fill='white')
        for i in range(7):
            t=i/6; y=top+(bot-top)*t; half=60+190*t
            for sd in (-1,1): d.ellipse([cx+sd*(half+14)-6,y-6,cx+sd*(half+14)+6,y+6],fill=(255,226,122))
        d.text((cx,top-34),'▼ RUNWAY — slow down & land gently',font=font(24),fill='white',anchor='mm')
    if ring_xy:
        x,y,r=ring_xy
        d.ellipse([x-r,y-r,x+r,y+r],outline=(255,210,62),width=16)
        d.ellipse([x-r-10,y-r-10,x+r+10,y+r+10],outline=(255,210,62,90),width=8)
        d.text((x,y-r-34),'▼ NEXT RING',font=font(26),fill='white',anchor='mm')
    # geese
    for i in range(7):
        gx=180+i*64; gy=150+abs(i-3)*22
        d.line([(gx-17,gy-6),(gx,gy+4),(gx+17,gy-6)],fill=(40,60,80),width=3)
    plane(d,roll)
    hud(d,alt,spd,hdg,rings,score)
    if msg:
        f=font(32); tw=d.textlength(msg,font=f)
        d.rounded_rectangle([W/2-tw/2-24,H*0.20,W/2+tw/2+24,H*0.20+54],14,fill=(8,28,48,170))
        d.text((W/2,H*0.20+27),msg,font=f,fill=(255,215,106),anchor='mm')
    if title:
        d.rectangle([0,0,W,H],fill=(8,28,48,110))
        d.text((W/2,H*0.34),title[0],font=font(76),fill=(255,215,106),anchor='mm')
        d.text((W/2,H*0.43),title[1],font=font(25),fill='white',anchor='mm')
        d.text((W/2,H*0.50),title[2],font=font(20),fill=(207,232,255),anchor='mm')
    return im

def plane(d,roll):
    cx,cy=W/2,int(H*0.72)
    # draw on layer then rotate for banking shots
    layer=Image.new('RGBA',(W,H),(0,0,0,0)); p=ImageDraw.Draw(layer)
    p.ellipse([cx-190,cy+130,cx+190,cy+170],fill=(0,0,0,45))
    p.polygon([(cx-14,cy-6),(cx,cy-86),(cx+16,cy-6)],fill=(201,59,59))
    p.rectangle([cx-86,cy-22,cx+86,cy-5],fill=(224,82,82))
    for sd in (-1,1):
        p.polygon([(cx+sd*18,cy+26),(cx+sd*300,cy-16),(cx+sd*316,cy+4),(cx+sd*30,cy+58)],fill=(244,246,248))
        p.polygon([(cx+sd*258,cy-9),(cx+sd*300,cy-16),(cx+sd*316,cy+4),(cx+sd*272,cy+12)],fill=(201,59,59))
        p.ellipse([cx+sd*190-13,cy-1,cx+sd*190+13,cy+25],fill=(43,108,176))
        p.ellipse([cx+sd*190-6,cy+6,cx+sd*190+6,cy+18],fill='white')
    p.ellipse([cx-44,cy-84,cx+44,cy+100],fill=(219,230,238))
    p.rectangle([cx-44,cy+34,cx+44,cy+49],fill=(201,59,59))
    p.ellipse([cx-30,cy-70,cx+30,cy+18],fill=(23,58,82))
    p.ellipse([cx-22,cy-64,cx+4,cy-16],fill=(140,220,255,190))
    for i in range(4): p.ellipse([cx-18+i*10,cy-1,cx-12+i*10,cy+5],fill=(125,255,176))
    p.ellipse([cx-3,cy+11,cx+4,cy+18],fill=(255,210,62))
    p.ellipse([cx-64,cy+83,cx+64,cy+109],outline=(30,30,30,90),width=7)
    p.ellipse([cx-10,cy+86,cx+10,cy+106],fill=(51,51,51))
    if roll: layer=layer.rotate(roll,resample=Image.BICUBIC,center=(cx,cy))
    return layer

# plane() above needs the base image; rework: scene calls plane via global hook
_orig_plane=plane
def plane2(base_img,roll):
    layer=_orig_plane(ImageDraw.Draw(base_img,'RGBA'),roll)
    base_img.paste(Image.alpha_composite(base_img.convert('RGBA'),layer).convert('RGB'),(0,0))

def hud(d,alt,spd,hdg,rings,score):
    d.rounded_rectangle([W/2-330,14,W/2+330,78],14,fill=(10,26,42,210),outline=(140,210,255),width=2)
    items=[('ALT',f'{alt} ft'),('SPD',f'{spd} kt'),('HDG',f'{hdg:03d}°'),('RINGS',f'{rings}/8'),('SCORE',str(score))]
    for i,(k,v) in enumerate(items):
        x=W/2-264+i*132
        d.text((x,30),k,font=font(15),fill=(143,208,255),anchor='mm')
        d.text((x,58),v,font=font(27),fill='white',anchor='mm')
    d.rounded_rectangle([18,14,248,100],14,fill=(10,26,42,210),outline=(140,210,255),width=2)
    d.text((34,32),'THROTTLE',font=font(15),fill=(207,232,255))
    d.rectangle([128,24,228,39],fill=(23,58,82)); d.rectangle([128,24,128+62,39],fill=(255,210,62))
    d.text((34,68),'FUEL',font=font(15),fill=(207,232,255))
    d.rectangle([128,60,228,75],fill=(23,58,82)); d.rectangle([128,60,128+84,75],fill=(125,255,176))
    d.rounded_rectangle([W-248,14,W-18,100],14,fill=(10,26,42,210),outline=(140,210,255),width=2)
    d.text((W-133,32),'NEXT RING' if rings<8 else 'LAND ON RUNWAY',font=font(15),fill=(207,232,255),anchor='mm')
    d.text((W-133,64),'▲ 820 m',font=font(24),fill=(255,215,106),anchor='mm')
    # gauges bottom-right, attitude bottom-left
    d.rounded_rectangle([W-372,H-196,W-18,H-18],14,fill=(10,26,42,215),outline=(140,210,255),width=2)
    for cx,val,mx,label,unit,col in [(W-282,spd,200,'AIRSPEED','kt',(255,210,62)),
                                      (W-108,alt,3000,'ALTIMETER','ft',(125,255,176))]:
        cy=H-112; r=66
        d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=(13,32,54),outline=(159,212,255),width=3)
        for i in range(11):
            a=math.pi*0.75+i/10*math.pi*1.5
            d.line([(cx+math.cos(a)*(r-9),cy+math.sin(a)*(r-9)),(cx+math.cos(a)*(r-2),cy+math.sin(a)*(r-2))],
                   fill='white',width=2)
        a=math.pi*0.75+max(0,min(1,val/mx))*math.pi*1.5
        d.line([(cx,cy),(cx+math.cos(a)*(r-14),cy+math.sin(a)*(r-14))],fill=col,width=5)
        d.ellipse([cx-6,cy-6,cx+6,cy+6],fill='white')
        d.text((cx,cy+34),label,font=font(13),fill=(207,232,255),anchor='mm')
        d.text((cx,cy+56),f'{val} {unit}',font=font(19),fill=(255,215,106),anchor='mm')
    d.rounded_rectangle([18,H-196,196,H-18],14,fill=(10,26,42,215),outline=(140,210,255),width=2)
    cx,cy,r=107,H-107,72
    d.pieslice([cx-r,cy-r,cx+r,cy+r],180,360,fill=(61,143,209))
    d.pieslice([cx-r,cy-r,cx+r,cy+r],0,180,fill=(138,98,56))
    d.line([(cx-r,cy),(cx+r,cy)],fill='white',width=4)
    d.line([(57,cy),(92,cy)],fill=(255,215,106),width=5)
    d.line([(122,cy),(157,cy)],fill=(255,215,106),width=5)
    d.text((cx,H-28),'ATTITUDE',font=font(13),fill=(207,232,255),anchor='mm')

# patch scene to composite plane correctly
import types
_src_scene=scene
def scene_fixed(*a,**k):
    roll=a[5] if len(a)>5 else k.get('roll',0)
    # temporarily neutralise plane() inside _src_scene, then add rotated plane + redraw hud/title
    globals()['plane']=lambda d,r: Image.new('RGBA',(W,H),(0,0,0,0))
    im=_src_scene(*a,**k)
    globals()['plane']=_orig_plane
    plane2(im,roll)
    d=ImageDraw.Draw(im,'RGBA')
    hud(d,a[0],a[1],a[2],a[3],a[4])
    if k.get('msg'):
        f=font(32); tw=d.textlength(k['msg'],font=f)
        d.rounded_rectangle([W/2-tw/2-24,H*0.20,W/2+tw/2+24,H*0.20+54],14,fill=(8,28,48,170))
        d.text((W/2,H*0.20+27),k['msg'],font=f,fill=(255,215,106),anchor='mm')
    if k.get('title'):
        t=k['title']; d.rectangle([0,0,W,H],fill=(8,28,48,110))
        d.text((W/2,H*0.34),t[0],font=font(76),fill=(255,215,106),anchor='mm')
        d.text((W/2,H*0.43),t[1],font=font(25),fill='white',anchor='mm')
        d.text((W/2,H*0.50),t[2],font=font(20),fill=(207,232,255),anchor='mm')
    return im

if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True)
    shots=[
      ('1-cover.jpg', scene_fixed(900,118,90,0,0,0,(640,300,120),msg='Take off! Thread the golden rings ✈')),
      ('2-banking.jpg', scene_fixed(1320,126,64,3,900,14,(880,240,86),msg='Ring 3/8 — +300')),
      ('3-runway.jpg', scene_fixed(240,72,90,8,2400,0,None,runway=True,msg='All rings! Line up with the runway ▼')),
      ('4-title.jpg', scene_fixed(850,96,90,0,0,-8,(640,290,100),
          title=('SKYLARK RUN','Thread 8 golden rings over the valley, then land on the runway.',
                 'Click or press Enter to take off · ↑↓ climb/dive · ←→ bank · Shift/Ctrl throttle'))),
    ]
    for name,im in shots:
        path=os.path.join(OUT,name); im.save(path,quality=82)
        print(name,os.path.getsize(path))
