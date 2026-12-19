import * as T from '../../vendor/three.min.js';
import * as W from './world.js';

export function createView(canvas,grey=false){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(55,1,.09,680);
  const sun=new T.DirectionalLight(0xffecd0,2.04),fill=new T.HemisphereLight(0xfff6ed,0xa1b1cb,1.73);
  sun.position.set(-62,92,-42);
  scene.add(sun,sun.target,fill);
  scene.background=new T.Color(0xc4d9e3);
  scene.fog=new T.FogExp2(0xb7ced3,.0037);
  const geom=new T.PlaneGeometry(300,300,300,300).rotateX(-Math.PI/2);
  for(let i=0;i<W.grid.length;i++)geom.attributes.position.setY(i,W.grid[i]);
  geom.computeVertexNormals();
  const land=new T.Mesh(geom,new T.MeshLambertMaterial({color:0xb4b9ba,flatShading:true}));
  land.receiveShadow=true;
  scene.add(land);
  const hero=new T.Group();
  scene.add(hero);
  let art,over=false,res=1;
  const v=new T.Vector3(),pivot=new T.Vector3(),target=new T.Vector3(12,71,-106);
  const clip=new T.Vector3(),look=new T.Vector3(),sight=new T.Vector3();
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w&&h){
      renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.55,1720/w)*res);
      renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();
    }
  }
  new ResizeObserver(resize).observe(canvas);resize();
  const ctx={scene,renderer,land,sun,fill,hero,cam,resize,
    setQuality(q){res=q;resize()},
    useArt(a){art=a}, update(p,dt,t,opt={}){
      const snap=over!==!!opt.over||!dt;
      over=!!opt.over;
      hero.position.set(p.x,p.y,p.z);hero.rotation.y=-p.face;
      if(over){
        cam.position.set(p.x,115+p.y,p.z+.01);
        cam.lookAt(p.x,p.y,p.z);
      }else{
        pivot.set(p.x,p.y+1.48,p.z);
        const d=6.1*Math.cos(p.pitch);
        v.set(-Math.sin(p.yaw)*d,6.1*Math.sin(p.pitch),Math.cos(p.yaw)*d).add(pivot);
        v.y=Math.max(v.y,W.floor(v.x,v.z)+.65);
        if(!snap)v.lerp(cam.position,Math.exp(-21*dt));
        const count=Math.ceil(v.distanceTo(pivot)/.17);
        for(let i=1;i<=count;i++){
          clip.lerpVectors(pivot,v,i/count);
          if(clip.y<W.floor(clip.x,clip.z)+.32||W.blocked(clip.x,clip.z,clip.y-.16,.23,.36,true)){
            v.lerpVectors(pivot,v,Math.max(0,i-2)/count);break;
          }
        }
        cam.position.copy(v);
        look.copy(pivot);look.y+=.64*W.clamp(cam.position.distanceTo(pivot)/4);
        cam.lookAt(look);
      }
      hero.visible=over||cam.position.distanceTo(pivot)>.9;
      cam.updateMatrixWorld();
      sight.copy(target).project(cam);
      const inside=Math.abs(sight.x)<1&&Math.abs(sight.y)<1&&sight.z<1&&sight.z>0;
      ctx.visible=inside&&W.lineClear(cam.position,target);
      if(art)art.frame(p,dt,t,opt);
      renderer.render(scene,cam);
    }};
  if(grey)greybox(ctx);
  return ctx;
}
function greybox({scene,hero}){
  const box=new T.BoxGeometry();
  function batch(items,color,parent=scene){
    const m=new T.InstancedMesh(box,new T.MeshLambertMaterial({color}),items.length);
    const b=new T.Object3D();
    items.forEach(([x,y,z,w,h,d],i)=>{
      b.position.set(x,y+h/2,z);b.scale.set(w,h,d);b.updateMatrix();m.setMatrixAt(i,b.matrix);
    });
    parent.add(m);
  }
  batch(W.props.map(a=>[a.x,a.y,a.z,a.w*2,a.h,a.d*2]),0xe2e4e3);
  batch(W.trees.map(a=>[a.x,a.y,a.z,a.r*2,a.h,a.r*2]),0x798389);
  batch(W.bridges.map(b=>[b,1,b===-24?W.river(-24):W.river(48),5,.27,22]),0xe9eff0);
  batch(Array.from({length:150},(_,i)=>[i*2-149,-.22,W.river(i*2-149),2,.24,14]),0x697f95);
  batch([[0,0,0,.78,1.48,.5],[0,1.48,0,.55,.55,.52]],0x454d55,hero);
  const marks=[];
  for(const line of W.trails)for(let i=1;i<line.length;i++){
    for(let j=0;j<30;j++){
      const [x,z]=line[i].map((x,k)=>line[i-1][k]+(x-line[i-1][k])*j/30);
      if(W.floor(x,z)>.1)marks.push([x,W.floor(x,z),z,.4,.08,.4]);
    }
  }
  batch(marks,0xf9fbff);
}
