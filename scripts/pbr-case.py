"""F-10. Sample a six-panel relief, then bake tangent normals and horizon AO."""
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
out=Path(__file__).resolve().parents[1]/'lab/pbr/maps'
S=256
rng=np.random.default_rng(1010)
y,x=np.indices((S,S))
clip=lambda a:np.clip(a,0,1)
def rect(a,b,w,h,r=2):
    u,v=abs(x-a)-w+r,abs(y-b)-h+r
    return np.hypot(np.maximum(u,0),np.maximum(v,0))+np.minimum(np.maximum(u,v),0)-r
def paint(mask,c,r,m):
    base[mask]=c;rough[mask]=r;metal[mask]=m
sheets={i:Image.new('RGB',(S*3,S*2)) for i in ('base','normal','orm','height')}
for i,(W,H) in enumerate([(2,1.33)]*2+[(1.38,1.33)]*2+[(2,1.38)]*2):
    d=rect(127,127,113,112,17)
    plate=rect(127,125,80,67,13)
    inner=rect(127,125,73,61,9)
    rim=rect(127,127,101,101,12)
    z=.007+.021*clip(-d/5)+.015*clip(-rim/4)+.035*clip(-plate/5)-.020*clip(-inner/4)
    base=np.full((S,S,3),[36,45,46],dtype=float);rough=np.full_like(x,170);metal=np.full_like(x,190)
    paint(d<0,[81,93,92],128,217);paint(rim<0,[207,90,22],158,36)
    paint(plate<0,[31,36,37],145,204);paint(inner<0,[60,75,73],166,119)
    for a in (36,219):
        for b in (42,212):
            f=np.hypot(x-a,y-b)
            z-=.017*clip((9-f)/2);z+=.026*clip((6-f)/2)
            paint(f<10,[24,29,29],120,228);paint(f<6,[177,165,126],111,243)
    for a in ([77,90,103,116,129,142,155,168,181] if i>=2 else [163,177]):
        d=rect(128,a,57,4,3)
        z-=.027*clip(-d/3);paint(d<0,[16,22,20],202,62)
    paint((x>55)&(x<201)&(y>206)&(y<223)&((x+y)%22<10),[27,31,32],182,51)
    if i<2:
        label=Image.new('L',(S,S));ctx=ImageDraw.Draw(label)
        try:font=ImageFont.truetype('arialbd.ttf',41)
        except OSError:font=ImageFont.load_default(41)
        ctx.text((128,119),'F–10',font=font,anchor='mm',fill=255)
        paint(np.asarray(label)>127,[248,234,194],190,5)
        d=rect(128,80,39,5)
        z+=.021*clip(-d/3);paint(d<0,[162,255,66],85,20)
    z[:4]=z[-4:]=z[:,:4]=z[:,-4:]=0
    z=np.rint(z/.1*255)/255*.1
    sy,sx=np.gradient(z,H/(S-1),W/(S-1))
    n=np.stack([-sx,sy,np.ones_like(x)],axis=2);n/=np.linalg.norm(n,axis=2,keepdims=True)
    blocked=0.
    for u,v in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,-1),(-1,1),(1,-1)):
        slope=np.zeros_like(z)
        for r in (1,2,3,4,6,8,12,16,24,32):
            slope=np.maximum(slope,(np.roll(z,(v*r,u*r),axis=(0,1))-z)*(S-1)/(r*np.hypot(u*W,v*H)))
        blocked+=np.sin(np.arctan(slope))/8
    wear=rng.normal(0,6,(S,S))
    paint((np.hypot(sx,sy)>.48)&(wear>6),[193,187,170],95,229)
    for key,img in dict(base=base+wear[:,:,None],normal=(n+1)*127.5,orm=np.stack([255*(1-blocked),rough+wear,metal],axis=2),height=z*2550).items():
        sheets[key].paste(Image.fromarray(np.rint(np.clip(img,0,255)).astype('uint8')),(i%3*S,i//3*S))
for k,s in sheets.items():s.save(out/f'case-{k}.png')
