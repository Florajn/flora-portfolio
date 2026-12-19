import * as T from "../../vendor/three.min.js";
import { RoundedBoxGeometry } from "./lib/RoundedBoxGeometry.js";
export const environments = ["专业摄影棚", "户外晴天", "阴天环境", "室内暖光", "夜间冷光", "工业厂房"];
export const models = [
  "Shader Ball",
  "标准材质球",
  "圆角立方体",
  "圆柱体",
  "平面",
  "机械涡轮",
  "岩石",
  "星辉药剂瓶",
  "物资箱 F-10",
  "自定义模型",
];
const pi = Math.PI;
// Radiance is in scene-linear units. Each rectangular emitter is evaluated on a unit sphere.
const rigs = [
  [
    [0.07, 0.08, 0.09],
    [0.48, 0.51, 0.56],
    [
      [-1, 0.58, 0.58, 0.64, 0.44, 6, 5.9, 5.6],
      [1.45, 0.25, 0.24, 0.73, 0.12, 4, 4.3, 5],
      [-2.5, 0.5, 0.2, 0.66, 0, 7, 8, 9],
      [2.4, 1, 0.96, 0.19, 0, 4, 4, 4],
      [0.2, 1.3, 1, 0.15, 0, 3, 3, 3],
    ],
  ],
  [
    [0.23, 0.18, 0.12],
    [0.36, 0.67, 1.45],
    [
      [-0.65, 0.72, 0.06, 0.06, 0, 360, 309, 240],
      [2, 0.18, 1, 0.13, 0, 2, 2, 2],
    ],
  ],
  [[0.18, 0.19, 0.2], [1.15, 1.2, 1.28], [[1.7, 0.85, 1, 0.4, 0.5, 1.6, 1.7, 1.8]]],
  [
    [0.17, 0.07, 0.03],
    [0.37, 0.19, 0.08],
    [
      [-1, 0.3, 0.48, 0.68, 0.07, 9, 4.5, 1.8],
      [2.76, 0.4, 0.4, 0.5, 0.1, 3, 2, 1],
      [0.95, 1.22, 0.84, 0.19, 0, 4, 2, 1],
    ],
  ],
  [
    [0.009, 0.017, 0.045],
    [0.04, 0.085, 0.26],
    [
      [1.2, 0.17, 0.3, 0.59, 0, 0.13, 0.94, 5],
      [-1.96, 0.62, 0.65, 0.1, 0, 1.3, 3.5, 8],
      [0.2, 1, 0.25, 0.2, 0, 0.51, 0.52, 1.2],
    ],
  ],
  [
    [0.08, 0.085, 0.085],
    [0.24, 0.26, 0.28],
    Array.from({ length: 14 }, (_, i) => [
      i * 0.91,
      i % 2 ? 0.96 : 0.24,
      0.23,
      0.057,
      0,
      ...(i % 3 ? [5, 6.1, 6.8] : [8, 3.1, 0.8]),
    ]),
  ],
];
export function hdri(index, width = 512) {
  const [floor, sky, panels] = rigs[index],
    data = new Float32Array(width * width * 2);
  for (let j = 0, k = 0; j < width / 2; j++) {
    const v = (((j + 0.5) * 2) / width - 0.5) * pi,
      y = Math.sin(v);
    for (let i = 0; i < width; i++) {
      const u = ((i + 0.5) / width - 0.5) * pi * 2,
        w = Math.min(1, Math.max(0, 0.42 + 5 * y));
      const c = sky.map((s, b) => s * w * (0.63 + 0.54 * y) + floor[b] * (1 - w));
      for (const [a, b, dx, dy, soft, ...rgb] of panels) {
        const d = Math.max(Math.abs(Math.atan2(Math.sin(u - a), Math.cos(u - a))) / dx, Math.abs(v - b) / dy);
        if (d < 1 + soft)
          for (let h = 0; h < 3; h++) c[h] += rgb[h] * Math.min(1, (1 + soft - d) / (soft || 0.001));
      }
      data[k++] = c[0];
      data[k++] = c[1];
      data[k++] = c[2];
      data[k++] = 1;
    }
  }
  const t = new T.DataTexture(data, width, width / 2, T.RGBAFormat, T.FloatType);
  t.mapping = T.EquirectangularReflectionMapping;
  t.colorSpace = T.LinearSRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
export function makeStudio(renderer) {
  const cache = new Map(),
    gen = new T.PMREMGenerator(renderer);
  return {
    get(i) {
      if (!cache.has(i)) {
        const source = hdri(i),
          target = gen.fromEquirectangular(source);
        source.dispose();
        cache.set(i, target);
      }
      return cache.get(i).texture;
    },
    dispose() {
      gen.dispose();
      for (const t of cache.values()) t.dispose();
    },
  };
}
export function part(group, geo, mat, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
export const steel = (color = 0x1a1c20, roughness = 0.29) =>
  new T.MeshStandardMaterial({ color, metalness: 0.78, roughness });
export function lathe(group, profile, m, n = 144) {
  return part(
    group,
    new T.LatheGeometry(
      profile.map((p) => new T.Vector2(...p)),
      n,
    ),
    m,
  );
}
const smooth = (a, b, x) => {
  let t = T.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
function ball(root, m, q) {
  const g = new T.Group();
  root.add(g);
  g.rotation.z = -0.47;
  g.rotation.x = 0.18;
  const dark = steel(0x101213, 0.38),
    edge = steel(0x61605d);
  // Turn a precision cut shell. UVs follow latitude across every bevel.
  const N = [112, 272, 440][q],
    steps = [72, 172, 272][q];
  const profile = [],
    circle = (h) => Math.sqrt(Math.max(0, 1 - h * h));
  let prev = -1;
  const cuts = [
    [-0.6, 0.026],
    [-0.523, 0.009],
    [0.345, 0.045],
    [0.455, 0.012],
    [0.748, 0.011],
  ];
  for (const [mid, gap] of [...cuts, [1, 0]]) {
    const a = mid - gap,
      b = mid + gap,
      s = Math.asin(prev),
      end = Math.asin(a),
      count = Math.ceil(((end - s) * steps) / pi);
    for (let i = 0; i <= count; i++) {
      const angle = s + ((end - s) * i) / count;
      profile.push([Math.cos(angle), Math.sin(angle)]);
    }
    if (gap) {
      const rad = gap > 0.014 ? 0.046 : 0.018;
      profile.push(
        [circle(a + 0.005) - 0.003, a + 0.005],
        [circle(a + 0.009) - 0.011, a + 0.009],
        [circle(a + 0.009) - rad, a + 0.009],
        [circle(b - 0.009) - rad, b - 0.009],
        [circle(b - 0.009) - 0.011, b - 0.009],
        [circle(b - 0.005) - 0.003, b - 0.005],
      );
    }
    prev = b;
  }
  const body = lathe(g, profile, m, N),
    geo = body.geometry,
    pos = geo.attributes.position,
    uv = geo.attributes.uv;
  const holes = [
    [-0.79, 0.075, 0.122],
    [-0.565, 0.09, 0.066],
    [-0.409, 0.09, 0.041],
    [-0.291, 0.09, 0.024],
    [-0.75, -0.15, 0.041],
    [-0.582, -0.126, 0.029],
    [-0.439, -0.108, 0.017],
  ];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i),
      a = Math.atan2(x, z);
    uv.setY(i, 0.5 + Math.asin(y) / pi);
    if (y < -0.39 || y > 0.31) continue;
    let depth = 0;
    for (const [cx, cy, r] of holes) {
      const d = Math.hypot(a - cx, y - cy) / r;
      depth += r * 0.49 * (1 - smooth(0.65, 1.08, d));
    }
    if (depth) {
      pos.setXYZ(i, x * (1 - depth), y, z * (1 - depth));
    }
  }
  geo.computeVertexNormals();
  for (const [h, r] of cuts.filter((c) => c[1] > 0.014)) {
    const u = h - r + 0.0095,
      v = h + r - 0.0095;
    lathe(
      g,
      [
        [circle(u) - 0.042, u],
        [circle(v) - 0.042, v],
      ],
      dark,
      N,
    );
  }
  // Knurled metal test band
  const teeth = new T.InstancedMesh(new T.BoxGeometry(0.009, 0.024, 0.012), edge, 120);
  for (let i = 0; i < 120; i++) {
    const a = (i * pi) / 60,
      mat = new T.Matrix4().makeRotationY(a);
    mat.setPosition(0.905 * Math.sin(a), 0.344, 0.905 * Math.cos(a));
    teeth.setMatrixAt(i, mat);
  }
  g.add(teeth);
  // Raised three-fin insignia conforming to the spherical surface
  for (let j = 0; j < 3; j++) {
    const shape = new T.Shape();
    shape.moveTo(-0.043, -0.11);
    shape.lineTo(0.018, 0.109);
    shape.lineTo(0.088, 0.109);
    shape.lineTo(0.026, -0.11);
    shape.closePath();
    const fin = new T.ExtrudeGeometry(shape, {
      depth: 0.018,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 3,
    });
    const p = fin.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) + 0.246 + j * 0.108,
        h = p.getY(i) - 0.06,
        rad = circle(h) + p.getZ(i) - 0.005;
      p.setXYZ(i, rad * Math.sin(a), h, rad * Math.cos(a));
    }
    fin.computeVertexNormals();
    part(g, fin, edge);
  }
  const base = new T.Group();
  root.add(base);
  lathe(
    base,
    [
      [0, -1.25],
      [0.84, -1.25],
      [0.88, -1.235],
      [0.93, -1.19],
      [0.93, -1.155],
      [0.917, -1.145],
      [0.917, -1.12],
      [0.935, -1.105],
      [0.935, -1.085],
      [0.91, -1.058],
      [0.82, -1.045],
      [0.77, -1.04],
      [0.705, -0.96],
      [0.7, -0.94],
      [0.65, -0.91],
      [0.49, -0.91],
      [0.41, -0.945],
      [0, -0.945],
    ],
    dark,
    N,
  );
  lathe(
    base,
    [
      [0.917, -1.145],
      [0.924, -1.14],
      [0.924, -1.122],
      [0.917, -1.12],
    ],
    edge,
    N,
  );
  lathe(
    base,
    [
      [0.936, -1.107],
      [0.938, -1.084],
      [0.912, -1.055],
      [0.765, -1.036],
      [0.71, -0.962],
      [0.703, -0.948],
      [0.695, -0.944],
      [0.66, -0.946],
    ],
    m,
    N,
  );
  lathe(
    base,
    [
      [0.7, -0.947],
      [0.69, -0.926],
      [0.65, -0.912],
      [0.602, -0.912],
      [0.587, -0.928],
    ],
    dark,
    N,
  );
}
export function makeModel(id, m, q) {
  const root = new T.Group(),
    n = [16, 48, 96][q],
    box = (w, h, d, r = 0.07) => new RoundedBoxGeometry(w, h, d, q * 2 + 1, r);
  switch (id) {
    case 0:
      ball(root, m, q);
      break;
    case 1:
      part(root, new T.SphereGeometry(1, n * 2, n), m);
      break;
    case 2:
      part(root, box(1.58, 1.58, 1.58, 0.115), m).rotation.y = -0.52;
      break;
    case 3:
      lathe(
        root,
        [
          [0, -0.94],
          [0.8, -0.94],
          [0.84, -0.9],
          [0.84, 0.9],
          [0.8, 0.94],
          [0, 0.94],
        ],
        m,
        n * 2,
      );
      break;
    case 4:
      part(root, new T.PlaneGeometry(1.82, 1.82, n, n), m).rotation.x = -0.18;
      break;
    case 5: {
      root.rotation.x = pi / 2 - 0.32;
      root.rotation.y = 0.34;
      const ring = (r, s, h) =>
        lathe(
          root,
          [
            [r, -h],
            [s - 0.03, -h],
            [s, -h + 0.03],
            [s, h - 0.03],
            [s - 0.03, h],
            [r + 0.02, h],
            [r, h - 0.02],
            [r, -h],
          ],
          m,
          n * 2,
        );
      ring(0.77, 0.95, 0.26);
      ring(0.115, 0.29, 0.34);
      ring(0.23, 0.47, 0.19);
      for (let i = 0; i < 18; i++) {
        const o = new T.Group();
        o.rotation.y = (i * pi) / 9;
        root.add(o);
        const b = part(o, box(0.075, 0.36, 0.56, 0.024), m, 0, 0, 0.55);
        b.rotation.set(0, 0.22, 0.43);
        part(o, box(0.16, 0.38, 0.12, 0.022), m, 0, 0, 0.975);
        part(o, new T.CylinderGeometry(0.032, 0.032, 0.046, 6), steel(), 0, 0.262, 0.86);
      }
      break;
    }
    case 6: {
      const geo = new T.IcosahedronGeometry(0.92, [2, 11, 35][q]),
        p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i),
          r =
            1 +
            0.11 * Math.sin(5 * x + z) * Math.cos(6 * y - z) +
            0.065 * Math.sin(y * 10 + 3 * x + 7 * z) +
            0.025 * Math.cos(22 * x - 9 * z);
        p.setXYZ(i, x * r, Math.max(-0.69, y * r * 0.91), z * r);
      }
      geo.computeVertexNormals();
      part(root, geo, m);
      break;
    }
    case 7: {
      const band = steel(0xde9d49);
      lathe(
        root,
        [
          [0, -1],
          [0.43, -1],
          [0.77, -0.6],
          [0.82, -0.26],
          [0.73, 0.06],
          [0.34, 0.45],
          [0.26, 0.49],
          [0.26, 0.86],
          [0, 0.86],
        ],
        m,
        n / 2,
      );
      for (const [y, r] of [
        [-0.94, 0.52],
        [-0.24, 0.84],
        [0.53, 0.32],
        [0.78, 0.37],
      ])
        part(root, new T.CylinderGeometry(r, r, 0.1, 12), band, 0, y);
      part(root, new T.CylinderGeometry(0.24, 0.19, 0.22, 12), steel(0x78422b, 0.75), 0, 0.94);
      part(root, new T.OctahedronGeometry(0.2), band, 0, -0.24, 0.81).scale.y = 1.45;
      break;
    }
  }
  return root;
}
export function drop(obj, materials = true) {
  const seen = new Set();
  obj.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) o.geometry.dispose();
    if (materials && o.material)
      for (const m of [].concat(o.material))
        if (!seen.has(m)) {
          m.dispose();
          seen.add(m);
        }
  });
  obj.removeFromParent();
}
