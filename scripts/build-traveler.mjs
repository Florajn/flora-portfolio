// Offline source for the rigid, jointed glTF traveller. One vertex-colour primitive per joint.
import * as T from '../vendor/three.min.js';
import { writeFileSync } from 'node:fs';
const out = {
  asset: { version: '2.0', generator: 'FLORA / Valley' },
  scene: 0,
  scenes: [{ nodes: [] }],
  nodes: [],
  meshes: [],
  materials: [{ pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.87 } }],
  accessors: [],
  bufferViews: [],
  buffers: [{ byteLength: 0 }],
};
let bytes = Buffer.alloc(0);
const padded = (b, c = 0) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]);
function store(data, type, componentType, extra = {}) {
  const v = out.bufferViews.push({ buffer: 0, byteOffset: bytes.length, byteLength: data.byteLength }) - 1;
  bytes = Buffer.concat([bytes, padded(Buffer.from(data.buffer))]);
  return (
    out.accessors.push({
      bufferView: v,
      type,
      componentType,
      count: data.length / (type === 'VEC3' ? 3 : type === 'VEC4' ? 4 : 1),
      ...extra,
    }) - 1
  );
}
const red = 0xce3622,
  rust = 0x922323,
  orange = 0xff6826,
  cream = 0xffdd91,
  dark = 0x272535,
  gold = 0xffb437,
  leather = 0x713629,
  teal = 0x2e6974,
  boots = 0x442932;
function joint(name, translation, parent, build) {
  const n = out.nodes.push({ name, translation, mesh: out.meshes.length }) - 1;
  if (parent == null) out.scenes[0].nodes.push(n);
  else (out.nodes[parent].children ??= []).push(n);
  const pos = [],
    colors = [],
    indices = [],
    seen = new Map();
  function part(g, c, x, y, z, rx = 0, ry = 0, rz = 0) {
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const col = new T.Color(c).toArray().map((x) => Math.round(x * 255)),
      a = g.getAttribute('position');
    for (const i of g.index?.array || Array.from({ length: a.count }, (_, i) => i)) {
      const p = [a.getX(i), a.getY(i), a.getZ(i)].map((x) => Math.round(x * 10000) / 10000),
        key = p.join(',') + ':' + c;
      if (!seen.has(key)) {
        seen.set(key, pos.length / 3);
        pos.push(...p);
        colors.push(...col, 255);
      }
      indices.push(seen.get(key));
    }
  }
  build({
    box: (c, x, y, z, w, h, d, ...r) => part(new T.BoxGeometry(w, h, d), c, x, y, z, ...r),
    ring: (c, x, y, z, t, b, h, ...r) => part(new T.CylinderGeometry(t, b, h, 12), c, x, y, z, ...r),
    ball: (c, x, y, z, w, h, d, ...r) =>
      part(new T.IcosahedronGeometry(1, 1).scale(w, h, d), c, x, y, z, ...r),
  });
  const limits = (fn) => [0, 1, 2].map((k) => fn(...pos.filter((_, i) => i % 3 === k)));
  out.meshes.push({
    primitives: [
      {
        attributes: {
          POSITION: store(new Float32Array(pos), 'VEC3', 5126, {
            min: limits(Math.min),
            max: limits(Math.max),
          }),
          COLOR_0: store(new Uint8Array(colors), 'VEC4', 5121, { normalized: true }),
        },
        indices: store(new Uint16Array(indices), 'SCALAR', 5123),
        material: 0,
      },
    ],
  });
  return n;
}
const torso = joint('Torso', [0, 0.9, 0], null, ({ box, ring, ball }) => {
  ring(teal, 0, 0.27, 0, 0.285, 0.23, 0.55);
  ring(dark, 0, 0.015, 0, 0.25, 0.34, 0.27);
  ring(leather, 0, 0.14, 0, 0.256, 0.25, 0.08);
  ring(rust, 0, 0.302, 0.025, 0.25, 0.456, 0.44);
  ring(red, 0, 0.36, 0.025, 0.245, 0.46, 0.38);
  ring(cream, 0, 0.182, 0.025, 0.444, 0.47, 0.033);
  ring(orange, 0, 0.571, 0, 0.29, 0.38, 0.125);
  ball(red, 0, 0.646, 0, 0.328, 0.12, 0.313);
  box(leather, 0, 0.27, 0.34, 0.477, 0.44, 0.23);
  box(0xbc622e, 0, 0.38, 0.458, 0.5, 0.188, 0.052);
  box(boots, 0, 0.15, 0.464, 0.35, 0.136, 0.05);
  box(gold, 0, 0.316, 0.506, 0.086, 0.087, 0.032, 0, 0, 0.785);
  ring(0x487f81, 0, 0.557, 0.363, 0.105, 0.105, 0.68, 0, 0, 1.571);
  for (const s of [-1, 1]) {
    box(0x412931, s * 0.15, 0.275, 0.487, 0.04, 0.4, 0.024);
    ring(leather, s * 0.155, 0.557, 0.363, 0.113, 0.113, 0.048, 0, 0, 1.571);
    ring(cream, s * 0.344, 0.557, 0.363, 0.079, 0.079, 0.012, 0, 0, 1.571);
    box(gold, s * 0.15, 0.314, 0.51, 0.055, 0.065, 0.028);
  }
});
joint('Hood', [0, 0.782, -0.022], torso, ({ ball, ring, box }) => {
  ball(red, 0, 0.024, 0.028, 0.33, 0.36, 0.35);
  ring(red, 0, 0.302, 0.144, 0.034, 0.23, 0.192, 0.617);
  ball(rust, 0, 0.012, -0.137, 0.31, 0.307, 0.213);
  ball(0x341f28, 0, -0.016, -0.18, 0.258, 0.249, 0.19);
  for (const s of [-1, 1]) {
    ball(0xffef9a, 0.094 * s, -0.03, -0.359, 0.023, 0.053, 0.021);
    ball(gold, s * 0.313, 0.008, 0.015, 0.036, 0.083, 0.064, 0.5);
  }
  box(gold, 0, 0.088, 0.368, 0.091, 0.091, 0.018, -0.18, 0, 0.785);
});
joint('Tail', [-0.253, 0.59, 0.18], torso, ({ box }) => {
  box(orange, -0.24, -0.052, 0.055, 0.541, 0.13, 0.042, 0, 0.23, 0.21);
  box(cream, -0.431, -0.092, 0.103, 0.038, 0.141, 0.045, 0, 0.23, 0.21);
});
for (const s of [-1, 1]) {
  joint('Arm' + (s + 1), [s * 0.31, 0.438, 0], torso, ({ ring, ball }) => {
    ring(teal, s * 0.057, -0.21, 0, 0.111, 0.092, 0.36, 0, 0, 0.26 * s);
    ring(gold, s * 0.101, -0.37, 0, 0.099, 0.098, 0.046);
    ball(boots, s * 0.099, -0.46, -0.024, 0.091, 0.127, 0.105);
  });
  const thigh = joint('Leg' + (s + 1), [s * 0.145, 0.016, 0], torso, ({ ring }) => {
    ring(dark, 0, -0.195, 0, 0.13, 0.097, 0.446);
  });
  joint('Shin' + (s + 1), [0, -0.4, 0], thigh, ({ box, ring }) => {
    ring(boots, 0, -0.234, 0, 0.107, 0.096, 0.44);
    ring(0xa6502b, 0, -0.135, 0, 0.126, 0.117, 0.108);
    ring(gold, 0, -0.114, 0, 0.129, 0.129, 0.023);
    box(leather, 0, -0.411, -0.052, 0.205, 0.14, 0.34);
    box(dark, 0, -0.485, -0.052, 0.216, 0.06, 0.35);
  });
}
out.buffers[0].byteLength = bytes.length;
const json = padded(Buffer.from(JSON.stringify(out)), 32),
  header = Buffer.alloc(20),
  bh = Buffer.alloc(8);
[0x46546c67, 2, 28 + json.length + bytes.length, json.length, 0x4e4f534a].forEach((v, i) =>
  header.writeUInt32LE(v, i * 4),
);
bh.writeUInt32LE(bytes.length);
bh.writeUInt32LE(0x004e4942, 4);
writeFileSync(
  new URL('../lab/lost-valley/traveler.glb', import.meta.url),
  Buffer.concat([header, json, bh, bytes]),
);
