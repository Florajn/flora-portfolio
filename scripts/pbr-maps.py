"""Original FLORA periodic material fields. Python 3, numpy, scipy, Pillow."""
from pathlib import Path
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from PIL import Image
out = Path(__file__).resolve().parents[1]/'lab/pbr/maps'
clip=lambda x: np.clip(x,0,1)
def noise(a,b=None):
    b=b or a
    return map_coordinates(rng.standard_normal((a,b),dtype=np.float32),[v*a,u*b],order=1,mode='grid-wrap')
def fb(k,n=6,d=.64):
    return sum(noise(k*2**i)*d**i for i in range(n))
def rgb(a,b,f):
    return np.stack([c+(d-c)*f for c,d in zip(a,b)],axis=2)
def bake(i,N):
    global rng,u,v
    rng=np.random.default_rng(i+86)
    v,u=np.indices((N,N),dtype=np.float32)/N
    A=fb(5,7,.73);B=fb(11,6,.75);f=noise(512);g=rng.standard_normal((N,N),dtype=np.float32)
    h=.1*A+.24*f+.24*g;r=.82+.09*B;m=1+0*g;scale=.25
    c=rgb((207,192,164),(255,255,255),clip(.68+.14*A+.1*g))
    if i==1:
        brush=noise(924,8)+.6*noise(424,3)
        h=brush*.65+.2*g
        c=rgb((107,112,120),(255,255,255),clip(.68+brush*.16+.08*g))
        r=.73+.19*brush+.06*f
    if i in (2,3):
        t=clip((A+.36*B+.16*f+.11*g+(.13 if i==2 else -.03))*4+.5)
        pit=clip(.4+.29*B+.12*f+.13*g)
        col=rgb((37,18,14),(243,113,41),pit) if i==2 else rgb((6,31,29),(87,215,178),clip(pit+.13*A))
        metal=rgb((47,40,38),(197,196,193),clip(.6+.17*B+.08*g)) if i==2 else rgb((80,32,15),(255,164,86),clip(.68+.19*B+.05*f+.09*g))
        c=metal+(col-metal)*t[:,:,None]
        m=1-.94*t;r=.29+.54*t+.09*B+.06*g;h=1.2*t+.42*B+(.15+.52*t)*f+.24*g;scale=.64
    if i==4:
        h=fb(4,8,.84)+.5*g;scale=1.32
        c=rgb((41,34,30),(198,192,178),clip(.55+.18*h+.11*A));r=.84+.1*B
    if i==5:
        vein=np.abs(np.sin(6.28318*(u*2-v)+A*1.75+.36*B))
        s=clip(1-vein*4)
        c=rgb((238,235,220),(53,53,62),clip(.64*s+.21*B+.11*f))
        h=.2*s+.04*g;scale=.1;r=.52+.45*s
    if i==6:
        w=(u*10+.47*fb(3,5,.45)+noise(2,22)*.1)*6.28318
        grain=np.sin(w)+.35*np.sin(6*w)+.36*noise(8,521)
        h=.26*grain+.3*noise(7,840)+.1*g;scale=.56
        c=rgb((55,18,6),(236,158,81),clip(.47+.22*grain+.1*A+.1*g));r=.81+.12*grain
    if i==7:
        pts=rng.random((3800,2))
        dist,_=cKDTree(pts,boxsize=1).query(np.stack([(u+.002*A)%1,(v+.002*B)%1],axis=2),k=2)
        h=clip((dist[:,:,1]-dist[:,:,0])*350)+.06*g+.13*f;scale=1.3
        c=rgb((28,12,9),(144,66,39),clip(.45*h+.15*A+.1*f));r=.95-.22*h
    if i==8:
        pits=clip((noise(167)+.3*B-1.36)*4);h=.27*A+.35*f+.22*g-pits;scale=.77
        c=rgb((64,62,56),(216,209,192),clip(.53+.14*h+.13*B-.38*pits))
    if i>=9:
        h=.1*g+.16*f+.1*B;scale=[.21,.11,.028][i-9]
        c=rgb((224,228,231),(255,255,255),clip(.75+.13*A+.07*g))
    if i>=4:m=0*g
    ao=clip(.96+.15*h-.12*np.abs(f))
    ny,nx=np.gradient(h*scale*(N/1024)**.28)
    norm=np.stack([-nx,ny,np.ones_like(nx)],axis=2)
    norm=.5+.5*norm/np.linalg.norm(norm,axis=2,keepdims=True)
    prefix=str(i)+('-4k' if N==4096 else '')
    for key,data in [('base',c/255),('normal',norm),('orm',np.stack([ao,clip(r),m],axis=2)),('height',.46+.19*h)]:
        im=Image.fromarray((clip(data)*255).astype('uint8'))
        im.save(out/f'{prefix}-{key}.webp',quality=91,method=3)
        if N==4096:
            im.resize((1024,1024),Image.Resampling.LANCZOS).save(out/f'{i}-{key}.webp',quality=94)
    print(prefix,flush=True)
if __name__=='__main__':
    for i in range(12):bake(i,1024)
    bake(3,4096)
