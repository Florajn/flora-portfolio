import * as T from '../../vendor/three.min.js';
import * as W from './world.js';

export function createView(canvas, grey = false) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(55, 1, 0.09, 680);
  const sun = new T.DirectionalLight(0xffecd0, 2.04),
    fill = new T.HemisphereLight(0xfff6ed, 0xa1b1cb, 1.73);
  sun.position.set(-62, 92, -42);
  scene.add(sun, sun.target, fill);
  scene.background = new T.Color(0xc4d9e3);
  scene.fog = new T.FogExp2(0xb7ced3, 0.0037);
  const geom = new T.PlaneGeometry(300, 300, 300, 300).rotateX(-Math.PI / 2);
  for (let i = 0; i < W.grid.length; i++) geom.attributes.position.setY(i, W.grid[i]);
  geom.computeVertexNormals();
  const land = new T.Mesh(geom, new T.MeshLambertMaterial({ color: 0xb4b9ba, flatShading: true }));
  land.receiveShadow = true;
  scene.add(land);
  const hero = new T.Group();
  scene.add(hero);
  let art,
    over = false,
    res = 1;
  const followCamera = new T.Vector3();
  const v = new T.Vector3(),
    pivot = new T.Vector3(),
    target = new T.Vector3(12, 71, -106);
  const clip = new T.Vector3(),
    look = new T.Vector3(),
    sight = new T.Vector3();
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w && h) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.55, 1720 / w) * res);
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    }
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  const ctx = {
    scene,
    renderer,
    land,
    sun,
    fill,
    hero,
    cam,
    resize,
    setQuality(q) {
      res = q;
      resize();
    },
    useArt(a) {
      art = a;
    },
    update(p, dt, t, opt = {}) {
      const snap = over !== !!opt.over || !dt;
      over = !!opt.over;
      hero.position.set(p.x, p.y, p.z);
      hero.rotation.y = -p.face;
      {
        pivot.set(p.x, p.y + 1.48, p.z);
        const d = 6.1 * Math.cos(p.pitch);
        v.set(-Math.sin(p.yaw) * d, 6.1 * Math.sin(p.pitch), Math.cos(p.yaw) * d).add(pivot);
        v.y = Math.max(v.y, W.floor(v.x, v.z) + 0.65);
        if (!snap) v.lerp(followCamera, Math.exp(-21 * dt));
        const count = Math.ceil(v.distanceTo(pivot) / 0.17);
        for (let i = 1; i <= count; i++) {
          clip.lerpVectors(pivot, v, i / count);
          if (
            clip.y < W.floor(clip.x, clip.z) + 0.32 ||
            W.blocked(clip.x, clip.z, clip.y - 0.16, 0.23, 0.36, true)
          ) {
            v.lerpVectors(pivot, v, Math.max(0, i - 2) / count);
            break;
          }
        }
        cam.position.copy(v);
        followCamera.copy(v);
        look.copy(pivot);
        look.y +=
          (opt.preview ? (cam.aspect < 1 ? 0.12 : 0.38) : 0.64) * W.clamp(cam.position.distanceTo(pivot) / 4);
        cam.lookAt(look);
      }
      const close = cam.position.distanceTo(pivot) < 2.9;
      hero.visible = over || !close;
      if (close) {
        // Use an unobstructed shoulder view instead of filling the frame with the hood.
        cam.position.copy(pivot);
        cam.position.y += 0.24;
        cam.lookAt(p.x + Math.sin(p.yaw), p.y + 1.72 - Math.tan(p.pitch), p.z - Math.cos(p.yaw));
      }
      cam.updateMatrixWorld();
      sight.copy(target).project(cam);
      const inside = Math.abs(sight.x) < 1 && Math.abs(sight.y) < 1 && sight.z < 1 && sight.z > 0;
      ctx.visible = inside && W.lineClear(cam.position, target);
      if (over) {
        const x = W.clamp(p.x, -65, 65),
          z = W.clamp(p.z, -103, 103);
        cam.position.set(x, 138, z + 0.01);
        cam.lookAt(x, 0, z);
        cam.updateMatrixWorld();
      }
      if (art) art.frame(p, dt, t, opt);
      renderer.render(scene, cam);
    },
  };
  if (grey) greybox(ctx);
  return ctx;
}
function greybox({ scene, hero }) {
  const box = new T.BoxGeometry();
  function batch(items, color, parent = scene) {
    const m = new T.InstancedMesh(box, new T.MeshLambertMaterial({ color }), items.length);
    const b = new T.Object3D();
    items.forEach(([x, y, z, w, h, d], i) => {
      b.position.set(x, y + h / 2, z);
      b.scale.set(w, h, d);
      b.updateMatrix();
      m.setMatrixAt(i, b.matrix);
    });
    parent.add(m);
  }
  batch(
    W.props.map((a) => [a.x, a.y, a.z, a.w * 2, a.h, a.d * 2]),
    0xe2e4e3,
  );
  batch(
    W.trees.map((a) => [a.x, a.y, a.z, a.r * 2, a.h, a.r * 2]),
    0x798389,
  );
  batch(
    W.bridges.map((b) => [b, 1, W.river(b), 5, 0.27, 22]),
    0xe9eff0,
  );
  batch(
    Array.from({ length: 150 }, (_, i) => [i * 2 - 149, -0.22, W.river(i * 2 - 149), 2, 0.24, 14]),
    0x697f95,
  );
  batch(
    [
      [0, 0, 0, 0.78, 1.48, 0.5],
      [0, 1.48, 0, 0.55, 0.55, 0.52],
    ],
    0x454d55,
    hero,
  );
  const marks = [];
  for (const line of W.trails)
    for (let i = 1; i < line.length; i++) {
      for (let j = 0; j < 30; j++) {
        const [x, z] = line[i].map((x, k) => line[i - 1][k] + ((x - line[i - 1][k]) * j) / 30);
        if (W.floor(x, z) > 0.1) marks.push([x, W.floor(x, z), z, 0.4, 0.08, 0.4]);
      }
    }
  batch(marks, 0xf9fbff);
}
