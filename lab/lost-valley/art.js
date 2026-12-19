import * as T from '../../vendor/three.min.js';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';
import * as W from './world.js';
import { terrain, skyAndPeaks, meadow } from './landscape.js';

const PI = Math.PI,
  TAU = PI * 2;
function rig(hero, model) {
  hero.add(model);
  const part = (name) => model.getObjectByName(name);
  const mat = new T.MeshLambertMaterial({ flatShading: true, vertexColors: true });
  model.traverse((o) => {
    if (o.isMesh) {
      o.material = mat;
      o.castShadow = true;
    }
  });
  const torso = part('Torso'),
    hood = part('Hood'),
    tail = part('Tail');
  const legs = [0, 2].map((i) => [part('Leg' + i), part('Shin' + i), part('Arm' + i)]);
  return (p, t) => {
    const jumping = !p.grounded,
      run = p.speed > 5.7,
      walk = W.clamp(p.speed / 4),
      a = p.phase;
    for (let i = 0; i < 2; i++) {
      const [leg, shin, arm] = legs[i],
        s = i === 0 ? -1 : 1,
        phase = Math.sin(a) * s;
      leg.rotation.x = jumping ? 0.22 + s * 0.53 : phase * walk * (run ? 0.88 : 0.59) + 0.1 * walk;
      shin.rotation.x = jumping ? -0.81 : -walk * (0.11 + Math.max(0, Math.cos(a) * s) * (run ? 1.15 : 0.76));
      arm.rotation.x = jumping ? -0.86 : -phase * walk * (run ? 1.02 : 0.63) + 0.09;
      arm.rotation.z = s * (jumping ? 0.98 : 0.12);
    }
    torso.position.y = 0.9 + 0.014 * Math.sin(t * 2.6) + Math.abs(Math.cos(a)) * 0.062 * walk;
    torso.rotation.set(-0.04 - 0.13 * walk, 0.104 * Math.sin(a) * walk, 0.05 * Math.cos(a) * walk);
    hood.rotation.y = Math.sin(1.25 * t) * 0.06;
    tail.rotation.set(0.21 * Math.sin(t * 5), walk * 0.67, 0.23 * Math.sin(t * 6) - 0.19 * walk);
  };
}

export async function decorate(view) {
  const { scene, hero, renderer, land, sun, fill } = view;
  const glb = new GLTFLoader().loadAsync('./traveler.glb');
  const rand = W.random(3471);
  scene.fog = new T.Fog(0xd2e1d8, 24, 322);
  const sky = skyAndPeaks(scene, rand);
  const path = terrain(view, false, rand),
    plain = terrain(view, true, rand);
  land.material = new T.MeshLambertMaterial({ map: path });
  sun.intensity = 2.27;
  fill.intensity = 1.77;
  fill.color.set(0xd7edff);
  fill.groundColor.set(0xffd5ac);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 2, far: 198 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = 0.055;
  sun.shadow.bias = -0.00032;
  sun.shadow.radius = 2;
  const shapes = {
    box: new T.BoxGeometry(),
    stone: new T.DodecahedronGeometry(1, 0),
    leaf: new T.IcosahedronGeometry(1, 1),
    bud: new T.IcosahedronGeometry(1, 0),
    shaft: new T.CylinderGeometry(0.87, 1, 1, 9),
    drum: new T.CylinderGeometry(1, 1, 1, 12),
    spire: new T.ConeGeometry(1, 1, 9),
    rim: new T.TorusGeometry(1, 0.075, 6, 32),
    pine: new T.CylinderGeometry(0.08, 1, 1, 9, 1, true),
  };
  const layers = {},
    batches = new Map(),
    obj = new T.Object3D();
  const lambert = new T.MeshLambertMaterial({ flatShading: true, side: T.DoubleSide });
  const glow = new T.MeshBasicMaterial({ side: T.DoubleSide });
  function add(shape, col, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, layer = 'world', unlit = false) {
    const key = [shape, layer, unlit].join('-');
    if (!batches.has(key)) batches.set(key, { shape, layer, unlit, items: [] });
    obj.position.set(x, y, z);
    obj.scale.set(w, h, d);
    obj.rotation.set(rx, ry, rz);
    obj.updateMatrix();
    batches.get(key).items.push([obj.matrix.clone(), new T.Color(col)]);
  }
  const box = (...a) => add('box', ...a),
    stone = (...a) => add('stone', ...a);
  function beam(col, x, y, z, w, h, d, x2, y2, z2, layer) {
    const a = new T.Vector3(x, y, z),
      b = new T.Vector3(x2, y2, z2),
      m = a.clone().lerp(b, 0.5);
    const rot = new T.Euler().setFromQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize()),
    );
    box(col, m.x, m.y, m.z, w, Math.hypot(x2 - x, y2 - y, z2 - z), d, rot.x, rot.y, rot.z, layer);
  }
  const timber = 0x623d30,
    bronze = 0xb67a36,
    slate = 0x475568,
    limestone = 0xc4b59b,
    gold = 0xffcd57;
  const rocks = [0x686b72, 0x85887d, 0x76797b, 0x9a9687, 0x687576];
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const lights = [],
    chests = [];
  function lantern(x, y, z, layer = 'light') {
    add('drum', 0xffcf5b, x, y, z, 0.215, 0.58, 0.215, 0, 0, 0, layer, true);
    for (const a of [-1, 1]) add('shaft', bronze, x, y + a * 0.335, z, 0.29, 0.108, 0.29, 0, 0, 0, layer);
    lights.push([x, y, z]);
  }
  // Ruined astronomical instrument. Concentric orbits frame a floating solar lens.
  for (const { x, z, type, w, d, h, y } of W.props) {
    const top = y + h;
    if (type === 'tower') {
      const drum = (c, Y, r, H) => add('drum', c, x, y + Y, z, r, H, r);
      drum(slate, 0.8, 5.15, 2);
      drum(limestone, 2.1, 4.8, 1);
      add('shaft', 0x9a9283, x, y + 11, z, 4, 17, 4);
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12,
          X = x + Math.sin(a) * 3.85,
          Z = z + Math.cos(a) * 3.85;
        box(slate, X, y + 11, Z, 0.39, 16, 0.5, 0, a);
        box(bronze, X, y + 4, Z, 0.8, 5, 0.91, 0, a);
        box(slate, X, y + 22.2, Z, 0.88, 5, 0.88, 0, a);
        box(0xffc960, X, y + 22, Z, 0.27, 4, 0.96, 0, a, 0, 'beacon', true);
      }
      for (const Y of [3, 9, 17, 19, 24.8]) {
        drum(slate, Y, 4.55, 0.85);
        drum(bronze, Y + 0.44, 4.68, 0.22);
      }
      drum(limestone, 18.2, 5.6, 0.94);
      drum(0x394753, 25.6, 5.4, 0.85);
      add('spire', 0x397171, x, y + 27.5, z, 5.62, 3.3, 5.62);
      for (const a of [-1, 1]) add('rim', bronze, x, y + 32, z, 4.8, 4.8, 4.8, a * 0.63, a * 0.37, 0);
      add('bud', gold, x, y + 32, z, 1.55, 2.62, 1.55);
      add('bud', 0xfff391, x, y + 32, z, 1.75, 2.9, 1.75, 0, 0, 0, 'beacon', true);
      box(0x292f3a, x, y + 4, z + 4.3, 2.22, 4, 0.56);
      add('rim', gold, x, y + 4, z + 4.64, 0.81, 0.81, 0.81);
      add('bud', gold, x, y + 4, z + 4.65, 0.33, 0.59, 0.33);
      for (let a = 0; a < 12; a++)
        lantern(x + 4.83 * Math.cos((a * PI) / 6), y + 2.9, z + 4.83 * Math.sin((a * PI) / 6));
    }
    if (type === 'column' || type === 'lintel') {
      const lintel = type === 'lintel',
        n = lintel ? 5 : Math.ceil(h / 1.6);
      for (let i = 0; i < n; i++) {
        const Y = lintel ? y + h / 2 : y + (h * (i + 0.5)) / n;
        box(
          pick([0xb1a992, 0xc6b397, 0x9b9988]),
          lintel ? x - w + (w * (2 * i + 1)) / n : x,
          Y,
          z,
          w * (lintel ? 2 / n : 1.76),
          h / (lintel ? 1 : n) - 0.028,
          d * 1.76,
          0,
          (rand() - 0.5) * 0.089,
        );
      }
      box(0x81806f, x, top - 0.21, z, w * 2.13, 0.51, d * 2.15);
      box(0x7a8c40, x, top + 0.08, z, w * 2.06, 0.15, d * 2.08);
      if (!lintel) {
        box(slate, x, top - 1, z, w * 1.97, 0.5, d * 1.97);
        for (let i = 0; i < 4; i++)
          add('bud', 0x628139, x + rand() * w - w * 0.5, top - rand(), z + d * 0.98, 0.32, rand() * 2, 0.24);
      } else {
        box(0x454e51, x, y + 0.56, z + d, 0.99, 0.99, 0.22, 0, 0, 0.785);
        box(gold, x, y + 0.56, z + d + 0.14, 0.53, 0.53, 0.11, 0, 0, 0.785, 'sign', true);
        lantern(x, y - 0.46, z);
      }
    }
    if (type === 'statue') {
      box(slate, x, y + 0.55, z, 2.53, 2.1, 2.53);
      add('shaft', limestone, x, y + 3.37, z, 1.03, 3.52, 1.14);
      stone(0xcec6af, x, y + 5.47, z, 0.84, 0.85, 0.85);
      box(slate, x, y + 5.48, z + 0.65, 0.91, 0.17, 0.14);
      beam(limestone, x, y + 4.41, z, 0.48, 0, 0.48, x + 0.81, y + 4.53, z - 2.04);
      add('rim', bronze, x, y + 5.4, z - 0.77, 1.24, 1.24, 1.24);
    }
    if (type === 'tent') {
      const cloth = x > 60 ? 0x8e6847 : 0xcf733a;
      for (const s of [-1, 1]) {
        box(cloth, x + s * 0.93, y + 1.1, z, 0.13, 3.65, 4.2, 0, 0, s * 0.557);
        for (const k of [-1, 1])
          box(timber, x + s * 0.94, y + 1.08, z + k * 2.09, 0.127, 3.88, 0.127, 0, 0, s * 0.557);
        box(0xe3bc79, x + s * 1.6, y + 0.12, z, 0.16, 0.26, 4.24, 0, 0, s * 0.557);
      }
      box(0x413237, x, y + 0.64, z - 1.79, 2.2, 1.82, 0.14);
      box(timber, x, y + 2.6, z, 0.15, 0.15, 4.87);
      box(0x4e4040, x, y + 0.13, z, 3.45, 0.28, 3.91);
      box(0xd3a56c, x, y + 0.34, z - 0.38, 1.22, 0.13, 2);
      for (let i = 0; i < 3; i++) box(timber, x + 2.45, y + 0.16 + i * 0.31, z - 0.6, 0.28, 0.28, 1.79);
    }
    if (type === 'fire') {
      for (let i = 0; i < 12; i++)
        stone(
          pick(rocks),
          x + 0.89 * Math.cos(i * 0.524),
          y + 0.1,
          z + 0.89 * Math.sin(i * 0.524),
          0.36,
          0.32,
          0.33,
        );
      for (let i = 0; i < 4; i++) box(timber, x, y + 0.26 + i * 0.118, z, 0.32, 0.23, 1.67, 0, i * 1.47);
      if (x < 10) {
        for (let i = 0; i < 8; i++)
          add(
            'bud',
            i % 2 ? 0xffda45 : 0xff7025,
            x + rand() * 0.85 - 0.425,
            y + 0.82,
            z + rand() * 0.85 - 0.425,
            0.27,
            0.37 + rand() * 0.61,
            0.27,
            0,
            0,
            0.21,
            'light',
            true,
          );
        lights.push([x, y + 1.5, z]);
      }
    }
    if (type === 'rock') {
      const color = pick(rocks);
      stone(color, x, y + h * 0.37, z, w * 1.09, h * 0.72, d * 1.09, 0.06, rand() * 6, 0.09);
      stone(0x788347, x, y + h * 0.859, z, w * 0.719, h * 0.145, d * 0.69, 0, rand());
      for (let j = 0; j < 3; j++)
        stone(
          pick(rocks),
          x + w * (rand() - 0.5) * 2,
          y + h * 0.166,
          z + d * 0.76,
          w * 0.36,
          h * 0.29,
          d * 0.46,
        );
    }
    if (type === 'cave' || type === 'roof') {
      box(0x42424b, x, y + h * 0.5, z, 2 * w, h, 2 * d);
      for (let i = 0; i < 11; i++)
        stone(
          pick(rocks),
          x + w * (rand() - 0.5) * 1.6,
          top - 0.9,
          z + d * (rand() - 0.5) * 2,
          2.24,
          2 + rand() * 2.6,
          2.3,
        );
      if (type === 'roof') {
        for (let i = 0; i < 10; i++) stone(pick(rocks), x + i * 1.42 - 6.4, y + 1, z + d, 1.31, 1.71, 1.4);
        lantern(x + 1.75, 7.21, z);
      }
    }
    if (type === 'chest') {
      box(0x903f23, x, y + 0.45, z, 1.66, 0.88, 1.14);
      box(bronze, x, y + 0.864, z, 1.78, 0.14, 1.19);
      for (const s of [-1, 1]) box(bronze, x + s * 0.61, y + 0.45, z, 0.11, 0.92, 1.18);
      box(gold, x, y + 0.66, z + 0.6, 0.28, 0.34, 0.09);
      const lid = new T.Group();
      lid.position.set(x, y + 0.94, z - 0.55);
      scene.add(lid);
      const panel = new T.Mesh(
        new T.BoxGeometry(1.72, 0.27, 1.12),
        new T.MeshLambertMaterial({ color: timber }),
      );
      panel.position.z = 0.55;
      lid.add(panel);
      chests.push(lid);
    }
  }
  for (const x of W.bridges) {
    const z = W.river(x);
    for (let i = -15; i <= 15; i++)
      box(pick([0xa06a44, 0xb87849, 0x925335]), x, 1.12, z + i * 0.71, 5.18, 0.3, 0.69, 0, 0.015 * rand());
    for (const s of [-1, 1]) {
      box(timber, x + s * 2.36, 2.3, z, 0.16, 0.16, 22.26);
      box(timber, x + s * 2.1, 0.9, z, 0.36, 0.53, 22);
      for (let i = -3; i <= 3; i++) {
        box(timber, x + s * 2.36, 1.17, z + i * 3.6, 0.29, 2.93, 0.29);
        box(bronze, x + s * 2.36, 2.61, z + i * 3.6, 0.34, 0.12, 0.34);
        if (Math.abs(i) === 3) lantern(x + s * 2.36, 3.02, z + i * 3.6);
      }
    }
  }
  // Independent visual cues. None of these decorations participates in collision.
  for (const [x, z] of [
    [-3.8, 100],
    [4, 72],
    [-13, 57],
    [-27, 22],
    [44, 33],
    [-29, -24],
    [33, -62],
    [17, -82],
  ]) {
    const y = W.ground(x, z);
    box(timber, x, y + 1.5, z, 0.13, 3.3, 0.13, 0, 0, 0, 'support');
    box(timber, x + 0.38, y + 3.06, z, 1.27, 0.104, 0.116, 0, 0, 0, 'support');
    box(0xed5824, x + 0.46, y + 2.42, z, 0.62, 1.36, 0.07, 0, 0, 0, 'color');
    box(0xffe78b, x + 0.46, y + 2.5, z + 0.06, 0.259, 0.259, 0.045, 0, 0, 0.785, 'color');
    box(0x9f773c, x - 0.49, y + 2.17, z, 1.03, 0.34, 0.12, 0, 0.18, 0.18, 'sign');
    lantern(x, y + 3.5, z);
  }
  for (const [x, z] of W.frames) {
    const y = W.ground(x, z);
    for (let i = 0; i < 6; i++)
      add(
        'leaf',
        i % 2 ? 0x416936 : 0x557e39,
        x + rand() - 0.5,
        y + 0.49,
        z + rand() * 4 - 2,
        0.86,
        1 + rand(),
        1.22,
        0,
        0,
        0,
        'frame',
      );
    add('shaft', timber, x, y + 4, z, 0.25, 8, 0.29);
    add('pine', 0x386846, x, y + 6.86, z, 1.64, 5.5, 1.64);
    for (let i = 0; i < 8; i++)
      add(
        'leaf',
        pick([0xe58924, 0xffb42c, 0xffd245]),
        x + rand() * 4 - 2,
        y + 6 + rand() * 3,
        z + rand() * 3 - 1.5,
        2.55,
        1.85,
        2.47,
        0,
        rand(),
        0,
        'frame',
      );
  }
  for (let i = 0; i < 3200; i++) {
    const x = rand() * 224 - 112,
      z = rand() * 236 - 118,
      y = W.ground(x, z),
      d = W.road(x, z);
    if (y < 0.12 || d < 1.81) continue;
    if (d < 4.3 && rand() < 0.62) {
      for (let j = 0; j < 6; j++)
        add(
          'bud',
          j % 2 ? 0xff7e21 : 0xffc02e,
          x + rand() - 0.5,
          y + 0.22,
          z + rand() - 0.5,
          0.119,
          0.235,
          0.114,
          0,
          0,
          0,
          'color',
        );
    } else {
      const r = rand() * 0.61 + 0.08;
      stone(pick(rocks), x, y, z, r, 0.62 * r, r * 0.84, 0, rand());
    }
  }
  for (const line of W.trails.slice(0, 2))
    for (let i = 1; i < line.length; i++) {
      for (let j = 0; j < 58; j++) {
        const [x, z] = line[i].map((v, k) => line[i - 1][k] + (v - line[i - 1][k]) * rand());
        if (W.deck(x, z) || W.road(x, z) > 2.3) continue;
        const a = x + rand() * 4 - 2,
          b = z + rand() * 4 - 2;
        stone(
          pick([0x998971, 0xb99e74, 0xc6b599]),
          a,
          W.ground(a, b),
          b,
          0.05 + rand() * 0.22,
          0.045,
          0.079 + rand() * 0.11,
          0,
          rand(),
          0,
          'road',
        );
      }
    }
  const lod = [];
  for (const a of W.trees) {
    const { x, y, z, h, r, pine } = a;
    const bark = pick([0x584234, 0x513838, 0x754734]);
    add('shaft', bark, x, y + h * 0.316, z, r, h * 0.76, r);
    if (pine) {
      const col = new T.Color(pick([0x285c48, 0x326847, 0x336449, 0x275345, 0x40733d]));
      for (let i = 0; i < 4; i++) {
        const w = h * (0.2 - i * 0.035);
        add(
          'pine',
          col.clone().multiplyScalar(0.67 + i * 0.224),
          x,
          y + h * (0.422 + i * 0.151),
          z,
          w,
          h * (0.48 - i * 0.04),
          w,
          0,
          rand() * 6,
        );
      }
    } else {
      const c = pick([0x85a438, 0x638e36, 0xa2ad39, 0x4e893f, 0xd5952c]);
      for (let j = 0; j < 6; j++) {
        const a = (j * TAU) / 5;
        const X = x + Math.cos(a) * h * 0.159,
          Z = z + Math.sin(a) * h * 0.159;
        if (j < 5) beam(bark, x, y + h * 0.34, z, r, 0, r, X, y + h * 0.668, Z);
        add(
          'leaf',
          new T.Color(c).multiplyScalar(0.86 + rand() * 0.49),
          j === 5 ? x : X,
          y + h * (j === 5 ? 0.83 : 0.597 + rand() * 0.108),
          j === 5 ? z : Z,
          h * 0.21,
          h * 0.18,
          h * 0.212,
          0,
          a,
        );
      }
    }
    lod.push(a);
  }
  // A second local LOD adds boughs only around the camera.
  const detail = new T.InstancedMesh(shapes.pine, lambert, 2800);
  detail.frustumCulled = false;
  scene.add(detail);
  let lastX = 999,
    lastZ = 999;
  function branches(p) {
    if (Math.hypot(p.x - lastX, p.z - lastZ) < 6) return;
    lastX = p.x;
    lastZ = p.z;
    let count = 0;
    for (const { x, y, z, h, pine } of lod) {
      if (!pine || Math.hypot(x - p.x, z - p.z) > 49) continue;
      for (let i = 0; i < 16 && count < detail.instanceMatrix.count; i++) {
        const a = i * 2.4 + x,
          s = h * (0.126 - 0.004 * i);
        obj.position.set(x + s * Math.sin(a), y + h * (0.26 + i * 0.034), z + s * Math.cos(a));
        obj.rotation.set(0.55 * Math.cos(a), 0, -0.55 * Math.sin(a));
        obj.scale.set(s * 0.73, s * 1.86, s * 0.73);
        obj.updateMatrix();
        detail.setMatrixAt(count, obj.matrix);
        detail.setColorAt(count++, new T.Color(i % 2 ? 0x386b46 : 0x296347));
      }
    }
    detail.count = count;
    detail.instanceMatrix.needsUpdate = true;
    if (detail.instanceColor) detail.instanceColor.needsUpdate = true;
  }
  // Watercourse and cliff lip.
  const stream = new T.PlaneGeometry(300, 16, 220, 10).rotateX(-PI / 2);
  const sp = stream.attributes.position;
  for (let i = 0; i < sp.count; i++) sp.setZ(i, sp.getZ(i) + W.river(sp.getX(i)));
  const water = new T.Mesh(
    stream,
    new T.MeshPhongMaterial({
      color: 0x1c9ea0,
      shininess: 48,
      specular: 0x9ff5e0,
      transparent: true,
      opacity: 0.88,
    }),
  );
  water.position.y = 0.085;
  water.receiveShadow = true;
  scene.add(water);
  for (let i = 0; i < 950; i++) {
    const x = rand() * 282 - 141;
    box(
      0xb0eee0,
      x,
      0.105 + rand() * 0.024,
      W.river(x) + rand() * 13 - 6.5,
      0.12 + rand() * 1.5,
      0.012,
      0.026 + rand() * 0.046,
      0,
      -0.14 * Math.cos(x * 0.06),
      0,
      'ripples',
    );
  }
  for (let j = 0; j < 35; j++) {
    const z = rand() * 31 - 15;
    stone(pick(rocks), -113 + rand() * 4, 4, z, 5, 10 + rand() * 10, 4.5);
  }
  box(0x596572, -107, 7.4, 0.5, 5, 15.6, 12);
  const drops = new T.Group();
  scene.add(drops);
  for (let i = 0; i < 24; i++) {
    const z = i * 0.48 - 5;
    box(i % 2 ? 0x98e3ec : 0x74cedb, -104.1 + rand() * 0.57, 7.4, z, 0.95, 15.4, 0.6, 0, 0, 0.08);
    stone(0xebffff, -103 + rand() * 4, 0.15, z, 0.94, rand() * 1.34, 0.94);
    const drop = new T.Mesh(new T.BoxGeometry(0.066, rand() * 2 + 1, 0.19), glow);
    drop.position.set(-102.98, rand() * 14, z);
    drops.add(drop);
  }
  for (const batch of batches.values()) {
    const { items, layer, shape, unlit } = batch;
    const mesh = new T.InstancedMesh(shapes[shape], unlit ? glow : lambert, items.length);
    items.forEach(([m, c], i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c);
    });
    mesh.castShadow = !unlit && layer === 'world' && shape !== 'stone';
    mesh.receiveShadow = !unlit;
    if (!layers[layer]) {
      layers[layer] = new T.Group();
      scene.add(layers[layer]);
    }
    layers[layer].add(mesh);
  }
  layers.ripples.children[0].material = new T.MeshBasicMaterial({ transparent: true, opacity: 0.55 });
  const grass = meadow(scene, rand);
  const nearLight = new T.PointLight(0xff9b35, 28, 11, 1.54);
  scene.add(nearLight);
  const lensCanvas = document.createElement('canvas');
  lensCanvas.width = lensCanvas.height = 128;
  const brush = lensCanvas.getContext('2d'),
    gradient = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [stop, c] of [
    [0, '#fffbd4'],
    [0.11, '#ffcd55bb'],
    [0.29, '#ff9b2d66'],
    [1, '#ff8d1600'],
  ])
    gradient.addColorStop(stop, c);
  brush.fillStyle = gradient;
  brush.fillRect(0, 0, 128, 128);
  const spriteMat = new T.SpriteMaterial({
    map: new T.CanvasTexture(lensCanvas),
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    fog: false,
  });
  function aura(x, y, z, s, layer) {
    const m = new T.Sprite(spriteMat);
    m.position.set(x, y, z);
    m.scale.set(s, s, s);
    layers[layer].add(m);
    return m;
  }
  for (const l of lights) aura(...l, 3.45, 'light');
  const lens = aura(12, 72, -102, 19, 'beacon');

  const flecks = new T.BufferGeometry(),
    dots = [];
  for (let i = 0; i < 1200; i++) dots.push(rand() * 94 - 47, rand() * 16 - 3, rand() * 94 - 47);
  flecks.setAttribute('position', new T.Float32BufferAttribute(dots, 3));
  const motes = new T.Points(
    flecks,
    new T.PointsMaterial({ size: 0.054, color: 0xfff9cb, transparent: true, opacity: 0.83 }),
  );
  layers.light.add(motes);
  const animate = rig(hero, (await glb).scene);
  return {
    frame(p, dt, t, opt) {
      animate(p, t);
      branches(p);
      grass(p, t, opt.over);
      const { cues = {} } = opt;
      for (const k of ['beacon', 'light', 'frame', 'color', 'road', 'sign'])
        layers[k].visible = cues[k] !== false;
      layers.support.visible = layers.sign.visible || layers.light.visible || layers.color.visible;
      land.material.map = layers.road.visible ? path : plain;
      const lx = Math.round(p.x * 8) / 8,
        lz = Math.round(p.z * 8) / 8;
      sun.position.set(lx - 41, p.y + 75, lz + 32);
      sun.target.position.set(lx, p.y, lz);
      sky.position.copy(view.cam.position);
      lens.scale.setScalar(19 + Math.sin(t * 1.79) * 2);
      motes.position.set(
        Math.floor(p.x / 20) * 20 + Math.sin(t) * 1.5,
        p.y + Math.cos(t * 0.62),
        Math.floor(p.z / 20) * 20,
      );
      layers.ripples.position.x = Math.sin(t * 0.68) * 1.25;
      for (const [i, d] of drops.children.entries()) d.position.y = 14 - ((t * 12 + i * 2.387) % 14);
      nearLight.visible = layers.light.visible;
      if (nearLight.visible) {
        let min = 1e6;
        for (const [x, y, z] of lights) {
          const d = (x - p.x) ** 2 + (z - p.z) ** 2;
          if (d < min) {
            min = d;
            nearLight.position.set(x, y, z);
          }
        }
        nearLight.intensity = 43 + Math.sin(t * 7) * 4;
      }
      for (const lid of chests) lid.rotation.x = opt.chest ? 1.32 : 0;
    },
  };
}
