// World units are metres. North is -Z. Rendering and navigation share the same triangles.
export const start = [0, 112],
  goal = [12, -106],
  reach = 7.5;
export const west = [
  start,
  [0, 103],
  [4, 88],
  [0, 69],
  [-17, 55],
  [-29, 33],
  [-24, 17],
  [-24, -14],
  [-31, -31],
  [-19, -52],
  [-4, -64],
  [15, -76],
  [23, -93],
  [18, -99],
  goal,
];
export const east = [
  [0, 69],
  [24, 60],
  [49, 40],
  [48, 12],
  [48, -17],
  [55, -36],
  [42, -60],
  [15, -76],
];
export const spur = [
  [-29, 33],
  [-55, 39],
  [-74, 30],
  [-84, 26],
  [-84, 14],
];
export const other = [
  [55, -36],
  [76, -45],
  [85, -42],
];
export const trails = [west, east, spur, other];
export const nodes = [
  [...start, '出生营地'],
  [0, 69, '森林岔路'],
  [-24, 0, '河谷'],
  [-16, -54, '古代遗迹'],
  [...goal, '山顶观测塔'],
  [-84, 17, '回声洞窟'],
  [84, -42, '废弃营地'],
];
export const area = (x, z) =>
  Math.hypot(x + 84, z - 17) < 14 || Math.hypot(x - 84, z + 42) < 17
    ? 5
    : z > 87
      ? 0
      : z > 23
        ? 1
        : z > -23
          ? 2
          : z > -80
            ? 3
            : 4;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function near(x, z, line) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1],
      u = line[i][0] - a,
      v = line[i][1] - b;
    const t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v));
    best = Math.min(best, (x - a - u * t) ** 2 + (z - b - v * t) ** 2);
  }
  return Math.sqrt(best);
}
export const road = (x, z) =>
  Math.min(near(x, z, west), near(x, z, east) * 1.18, near(x, z, spur) * 2, near(x, z, other) * 2);
export const river = (x) => 3 * Math.sin(x * 0.06) + 1.7 * Math.cos(x * 0.115);
export const bridges = [-24, 48];
export const deck = (x, z) => bridges.some((b) => Math.abs(x - b) < 2.45 && Math.abs(z - river(b)) <= 11);
function height(x, z) {
  const r = Math.abs(z - river(x));
  const hill = (a, b, w, d, h) => h * Math.exp(-(((x - a) / w) ** 2 + ((z - b) / d) ** 2));
  let h = 2 + smooth(15, 109, z) * 14 + smooth(-13, -115, z) * 31;
  h +=
    hill(5, -108, 33, 30, 9) +
    hill(7, -36, 22, 21, 10) +
    hill(-46, 68, 27, 30, 12) +
    hill(31, 39, 17, 22, 9) +
    hill(-55, -95, 24, 33, 18) +
    hill(95, -50, 24, 35, 14) +
    hill(-90, 12, 15, 19, 9) +
    hill(63, 85, 25, 25, 16) +
    hill(2, 38, 14, 18, 7);
  const edge = Math.max(Math.abs(x), Math.abs(z));
  h += smooth(108, 151, edge) * (27 + 6 * Math.sin(x * 0.18) + 5 * Math.cos(z * 0.1));
  const rough =
    Math.sin(x * 0.075 + z * 0.055) * 1.4 +
    Math.sin(z * 0.132 - x * 0.043) * 1.6 +
    0.36 * Math.cos(x * 0.24 + z * 0.22) +
    0.22 * Math.sin(z * 0.46 - x * 0.25);
  h += rough * (0.32 + 0.68 * smooth(2, 11, road(x, z)));
  h = -1.6 + (h + 1.6) * smooth(4, 16, r);
  h += (5 - h) * (1 - smooth(7, 14, Math.hypot(x + 84, z - 18)));
  h += (16.9 - h) * (1 - smooth(8, 19, Math.hypot(x, z - 113)));
  const pad = 1 - smooth(6, 27, Math.hypot(x - 12, z + 106));
  h += (40 - h) * pad;
  for (const b of bridges) {
    const d = Math.abs(z - river(b));
    h += (1.25 - h) * (1 - smooth(3, 9, Math.abs(x - b))) * smooth(6, 10, d) * (1 - smooth(11, 21, d));
  }
  return h;
}
export const grid = new Float32Array(301 * 301);
for (let z = -150; z <= 150; z++)
  for (let x = -150; x <= 150; x++) grid[(z + 150) * 301 + x + 150] = height(x, z);
export function ground(x, z) {
  x = clamp(x + 150, 0, 299.999);
  z = clamp(z + 150, 0, 299.999);
  const a = x | 0,
    b = z | 0,
    i = b * 301 + a,
    u = x - a,
    v = z - b;
  return u + v < 1
    ? grid[i] * (1 - u - v) + grid[i + 1] * u + grid[i + 301] * v
    : grid[i + 302] * (u + v - 1) + grid[i + 1] * (1 - v) + grid[i + 301] * (1 - u);
}
export const floor = (x, z) => (deck(x, z) ? Math.max(ground(x, z), 1.27) : ground(x, z));
export const props = [],
  trees = [],
  walls = [],
  buckets = new Map();
const cell = (x, z) => Math.floor(x / 8) + 64 * Math.floor(z / 8);
export function obstacle(x, z, w, d, h, y = ground(x, z), type = 'solid', round = false) {
  const o = { x, z, w, d, h, y, type, round };
  walls.push(o);
  for (let a = Math.floor((x - w - 1) / 8); a <= Math.floor((x + w + 1) / 8); a++)
    for (let b = Math.floor((z - d - 1) / 8); b <= Math.floor((z + d + 1) / 8); b++) {
      const k = a + 64 * b;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(o);
    }
}
export function blocked(x, z, y, rad = 0.39, head = 1.95, camera = false, ignoreTower = false) {
  const list = buckets.get(cell(x, z));
  if (!list) return false;
  for (const o of list) {
    if (ignoreTower && o.type === 'tower') continue;
    if (o.y >= y + head || o.y + o.h <= y + 0.03) continue;
    const a = Math.abs(x - o.x),
      b = Math.abs(z - o.z);
    if (a > o.w + rad || b > o.d + rad) continue;
    if (o.round && (a / (o.w + rad)) ** 2 + (b / (o.d + rad)) ** 2 > 1) continue;
    if (!camera && o.type === 'crown') continue;
    return true;
  }
  return false;
}
export function passage(x, z, X, Z) {
  if (Math.abs(X) > 147 || Math.abs(Z) > 147) return false;
  const y = floor(X, Z);
  if ((y < 0.13 && !deck(X, Z)) || blocked(X, Z, y)) return false;
  if (Math.abs(y - floor(x, z)) > Math.hypot(x - X, z - Z) * 0.88 + 0.0001) return false;
  return true;
}
function prop(type, x, z, w, d, h, y = ground(x, z), round = false) {
  props.push({ type, x, z, w, d, h, y });
  obstacle(x, z, w, d, h, y, type, round);
}
prop('tower', ...goal, 4.85, 4.85, 33, 39.8, true);
for (const [x, z] of [
  [-7, 108],
  [7, 116],
  [82, -48],
  [89, -41],
])
  prop('tent', x, z, 2, 2, 2.65);
for (const [x, z] of [
  [5, 106],
  [81, -41],
])
  prop('fire', x, z, 1, 1, 1, ground(x, z), true);
prop('chest', -84, 14, 0.85, 0.55, 1);
for (const [x, z] of [
  [-84, 11],
  [-89, 16],
  [-79, 16],
])
  prop('cave', x, z, x === -84 ? 7 : 2.1, x === -84 ? 1.8 : 5.7, 7, 3.8);
prop('roof', -84, 16, 6.9, 5.6, 3, 9.8);
for (const [x, z] of [
  [-21, -49],
  [-4, -64],
  [23, -89],
  [51, -25],
]) {
  const y = ground(x, z);
  for (const s of [-1, 1]) prop('column', x + 4.6 * s, z, 0.96, 0.96, 11, y - 3);
  prop('lintel', x, z, 5.7, 1.12, 1.45, y + 7.8);
}
for (const [x, z, h] of [
  [-39, -38, 7],
  [-22, -40, 5],
  [-32, -52, 11],
  [-27, -58, 6],
  [-22, -64, 8],
  [-15, -67, 4],
  [2, -55, 5],
  [8, -62, 9],
  [38, -51, 8],
  [36, -59, 4],
  [32, -69, 6],
  [5, -91, 9],
  [3, -97, 7],
  [29, -104, 6],
])
  prop('column', x, z, 1.15, 1.15, h + 1, ground(x, z) - 1);
for (const [x, z] of [
  [-25, -46],
  [5, -66],
  [15, -91],
  [31, -61],
])
  prop('statue', x, z, 1.25, 1.25, 6);
for (const b of bridges) for (const s of [-1, 1]) prop('rail', b + s * 2.4, river(b), 0.12, 10.9, 1.3, 1.18);
// A continuous collision surface behind the cascade and permanent trunks beneath optional framing foliage.
export const frames = [
  [-6, 96],
  [7.7, 92],
  [-12, 63],
  [11, 64],
  [-30, 20],
  [-18, 20],
  [10, -72],
  [22, -74],
];
const rand = random(157);
for (let i = 0; i < 430; i++) {
  const x = rand() * 284 - 142,
    z = rand() * 284 - 142;
  const big =
    Math.abs(x) > 97 ||
    Math.abs(z) > 122 ||
    Math.hypot(x - 4, z + 36) < 12 ||
    Math.hypot(x + 52, z - 59) < 16;
  const w = big ? 4 + rand() * 10 : 1 + rand() * 2.7;
  if (
    road(x, z) < w + 4 ||
    Math.hypot(x + 84, z - 17) < 14 ||
    Math.hypot(x - 84, z + 43) < 13 ||
    Math.abs(z) < 14 ||
    (Math.abs(x) < 14 && z > 65)
  )
    continue;
  prop('rock', x, z, w, w * 0.9, w * (1.1 + rand() * 1.7), ground(x, z) - w * 0.47, true);
}
for (let i = 0; i < 3200; i++) {
  const x = rand() * 288 - 144,
    z = rand() * 286 - 143,
    s = rand(),
    k = rand(),
    pine = k < 0.79;
  const h = (pine ? 8 : 6) + s * (pine ? 12 : 8);
  if (
    road(x, z) < 4 + s * 1.6 ||
    ground(x, z) < 1 ||
    blocked(x, z, ground(x, z), 1.8) ||
    Math.hypot(x + 84, z - 17) < 10 ||
    Math.hypot(x - 84, z + 43) < 10 ||
    Math.hypot(x - 12, z + 106) < 18 ||
    (Math.abs(x) < 12 && z > 78) ||
    (Math.abs(x - 5) < 8 && z > 24) ||
    Math.abs(z) < 10 ||
    (Math.sin(x * 0.08 + z * 0.045) + Math.cos(z * 0.127 - x * 0.09) < -0.6 && k < 0.72)
  )
    continue;
  const y = ground(x, z),
    r = 0.12 + h * 0.014;
  trees.push({ x, z, h, y, r, pine, k });
  obstacle(x, z, r, r, h, y - 0.4, 'trunk', true);
  obstacle(x, z, h * 0.139, h * 0.139, h * 0.57, y + h * 0.34, 'crown', true);
}
obstacle(-108, 0, 5.6, 16.2, 26, -2, 'cascade');
for (const [x, z] of frames) obstacle(x, z, 0.31, 0.31, 8, ground(x, z), 'trunk', true);
export function lineClear(a, b, step = 0.6) {
  const n = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / step);
  for (let i = 1; i < n; i++) {
    const f = i / n,
      x = a.x + (b.x - a.x) * f,
      z = a.z + (b.z - a.z) * f,
      y = a.y + (b.y - a.y) * f;
    if (y < ground(x, z) || blocked(x, z, y, 0.05, 0.1, true, true)) return false;
  }
  return true;
}
export function spawn() {
  return {
    x: start[0],
    z: start[1],
    y: floor(...start),
    yaw: 0,
    pitch: 0.172,
    face: 0,
    speed: 0,
    vy: 0,
    grounded: true,
    phase: 0,
  };
}
export function move(p, keys, dt) {
  if (![p.x, p.y, p.z].every(Number.isFinite) || p.y < -8 || Math.max(Math.abs(p.x), Math.abs(p.z)) > 149) {
    Object.assign(p, spawn());
    return -1;
  }
  const fw = +keys.has('KeyW') - keys.has('KeyS'),
    rt = +keys.has('KeyD') - keys.has('KeyA');
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight'),
    dir = p.yaw + Math.atan2(rt, fw);
  const speed = fw || rt ? (run ? 9 : 4.8) : 0;
  p.speed += (speed - p.speed) * (1 - Math.exp(-dt * 18));
  if (speed) p.face += Math.atan2(Math.sin(dir - p.face), Math.cos(dir - p.face)) * (1 - Math.exp(-dt * 19));
  const dist = speed ? p.speed * dt : 0;
  const dx = Math.sin(dir) * dist,
    dz = -Math.cos(dir) * dist;
  const x = p.x,
    z = p.z,
    y0 = floor(x, z);
  function step(a, b) {
    if (!passage(p.x, p.z, a, b)) return false;
    const y = Math.max(p.y, floor(a, b));
    if (blocked(a, b, y)) return false;
    p.x = a;
    p.z = b;
    return true;
  }
  if (dist && !step(x + dx, z + dz)) {
    if (dx) step(x + dx, z);
    if (dz) step(p.x, z + dz);
  }
  const f = floor(p.x, p.z);
  p.vy -= 22 * dt;
  const next = p.y + p.vy * dt;
  if (p.vy > 0 && blocked(p.x, p.z, next)) p.vy = 0;
  else p.y = next;
  if (p.grounded || p.y <= f) {
    p.y = f;
    p.vy = 0;
    p.grounded = true;
  }
  const d = Math.hypot(p.x - x, p.z - z, f - y0);
  p.phase += d * (run ? 1.56 : 2.04);
  return d;
}
export function jump(p) {
  if (p.grounded) {
    p.vy = 8.3;
    p.grounded = false;
  }
}
export function interaction(p) {
  if (Math.hypot(p.x - goal[0], p.z - goal[1]) <= reach && p.grounded) return 'tower';
  if (Math.hypot(p.x + 84, p.z - 14) < 3.1 && p.z > 12.7) return 'chest';
  if (Math.hypot(p.x - 81, p.z + 41) < 3.3) return 'camp';
  return '';
}
