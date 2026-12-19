// 雾岬港 · 两种模式共用的地图、装备、掉落、容器和资产账。
export const W = 1440,
  H = 960,
  spawn = { x: 85, y: 472 };
export const gates = [
  { x: 90, y: 856, id: 0, name: '南堤渡口' },
  { x: 1350, y: 473, id: 1, name: '东闸快线' },
];
export const clamp = (n, l, h) => Math.max(l, Math.min(h, n)),
  dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export const zones = [
  // 名称，矩形，补给率，稀有度权重，岗哨基数，警戒距离，伤害，血量，基础风险
  ['西岸外围', [0, 0, W, H], 0.74, [62, 26, 10, 2, 0, 0], 1, 118, 6, 55, 10],
  ['旧居住区', [190, 126, 438, 300], 0.82, [45, 33, 15, 6, 1, 0], 2, 143, 8, 68, 28],
  ['中转货仓', [190, 520, 438, 300], 0.87, [24, 34, 27, 11, 3, 1], 3, 157, 10, 82, 46],
  ['北哨军港', [732, 126, 510, 300], 0.91, [14, 25, 32, 19, 8, 2], 4, 173, 12, 98, 68],
  ['潮芯站', [732, 520, 510, 300], 0.97, [6, 14, 32, 28, 16, 4], 5, 187, 14, 115, 88],
].map(([name, rect, chance, weights, count, sight, damage, hp, base], i) => ({
  id: i,
  name,
  rect,
  chance,
  weights,
  count,
  sight,
  damage,
  hp,
  base,
}));
export function zone(p) {
  return (
    zones.slice(1).find((z) => {
      const [x, y, w, h] = z.rect;
      return p.x >= x && p.x < x + w && p.y >= y && p.y < y + h;
    }) || zones[0]
  );
}
export const blocks = [
  [236, 160, 87, 72],
  [350, 160, 92, 72],
  [513, 158, 82, 104],
  [234, 310, 104, 76],
  [391, 300, 54, 94],
  [507, 331, 88, 62],
  [232, 555, 110, 176],
  [430, 565, 152, 65],
  [433, 710, 150, 76],
  [215, 766, 52, 22],
  [277, 766, 52, 22],
  [776, 162, 152, 71],
  [780, 300, 76, 88],
  [879, 300, 58, 88],
  [1006, 167, 68, 120],
  [1112, 168, 81, 58],
  [1035, 345, 162, 45],
  [778, 559, 88, 94],
  [778, 722, 88, 59],
  [933, 568, 122, 63],
  [933, 702, 122, 79],
  [1121, 561, 75, 73],
  [1121, 701, 75, 82],
  [50, 194, 63, 92],
  [365, 56, 102, 29],
  [887, 53, 88, 31],
  [1335, 202, 50, 63],
  [1350, 637, 47, 89],
  [492, 887, 86, 34],
  [1035, 873, 110, 42],
  [303, 450, 56, 19],
  [658, 240, 21, 65],
  [687, 601, 19, 51],
  [1065, 478, 64, 20],
  [628, 875, 66, 22],
  [478, 265, 20, 34],
  [368, 572, 23, 41],
  [822, 263, 44, 15],
  [1154, 285, 42, 19],
  [898, 660, 18, 44],
  [1086, 632, 15, 30],
];
export const cases = [
  [135, 474],
  [114, 660],
  [150, 340],
  [300, 82],
  [505, 470],
  [654, 825],
  [725, 94],
  [1285, 365],
  [1290, 785],
  [902, 873],
  [218, 260],
  [360, 265],
  [475, 180],
  [475, 372],
  [568, 290],
  [350, 760],
  [387, 655],
  [460, 669],
  [602, 600],
  [605, 752],
  [212, 743],
  [761, 248],
  [945, 262],
  [982, 360],
  [1091, 238],
  [1190, 323],
  [1140, 144],
  [894, 583],
  [806, 685],
  [968, 669],
  [1092, 724],
  [1160, 666],
  [1218, 602],
  [1020, 799],
].map(([x, y], id) => ({ x, y, id, z: zone({ x, y }).id }));
export const posts = [
  [
    [1300, 100],
    [160, 160],
    [1255, 905],
  ],
  [
    [513, 299],
    [286, 275],
    [469, 154],
    [361, 367],
  ],
  [
    [390, 707],
    [603, 658],
    [306, 540],
    [368, 789],
    [205, 617],
    [590, 542],
  ],
  [
    [957, 356],
    [1095, 273],
    [854, 246],
    [1205, 238],
    [980, 164],
    [803, 405],
    [1102, 321],
    [753, 280],
  ],
  [
    [884, 675],
    [1090, 588],
    [1090, 764],
    [1212, 650],
    [956, 647],
    [813, 696],
    [922, 548],
    [763, 628],
    [975, 801],
    [1152, 689],
  ],
];
export function free(x, y, r = 11) {
  if (x < r || x > W - r || y < r || y > H - r) return false;
  for (const [a, b, w, h] of blocks)
    if (x > a - r && x < a + w + r && y > b - r && y < b + h + r) return false;
  return true;
}
export function visible(p, t) {
  const n = Math.ceil(dist(p, t) / 9);
  for (let i = 1; i < n; i++)
    if (!free(p.x + ((t.x - p.x) * i) / n, p.y + ((t.y - p.y) * i) / n, 1)) return false;
  return true;
}
export const defaults = {
  fund: 100000,
  price: 100,
  spawn: 100,
  rare: 100,
  density: 100,
  power: 100,
  expand: 0,
  limit: 240,
  gate: 18000,
  loss: 100,
  sale: 100,
};
export const fields = [
  ['fund', '初始资金', 10000, 1000000, 1000, '币'],
  ['price', '装备价格', 25, 250, 5, '%'],
  ['spawn', '补给箱出货率', 0, 150, 5, '%'],
  ['rare', '史诗以上权重', 0, 400, 10, '%'],
  ['density', '敌人密度', 0, 200, 10, '%'],
  ['power', '敌人伤害', 0, 250, 5, '%'],
  ['expand', '背包扩容', 0, 12, 4, '格'],
  ['limit', '行动时限', 60, 420, 10, '秒'],
  ['gate', '东闸最低货值', 0, 80000, 1000, '币'],
  ['loss', '阵亡损失比例', 0, 100, 5, '%'],
  ['sale', '物资售价', 25, 250, 5, '%'],
];
export const kits = ['轻装', '标准', '重装', '自定义'],
  strategies = ['保守型', '均衡型', '激进型'];
export const presets = [
  [0, 0, 0, 1, 1],
  [1, 1, 1, 2, 2],
  [2, 2, 2, 3, 3],
];
export const parts = [
  [
    ['苇雀 S9', 1500, 19, 0.185, 12],
    ['隼式 R4', 4600, 27, 0.137, 20],
    ['磐石 X7', 9700, 36, 0.11, 26],
  ],
  [
    ['纤维背心', 650, 0.09],
    ['复合护甲', 2700, 0.29],
    ['陶钢重甲', 6800, 0.48],
  ],
  [
    ['腰挂包', 450, 8],
    ['巡行包', 1400, 12],
    ['远征包', 3100, 16],
  ],
];
export function equip(sel, c) {
  const [g, a, b, ammo, med] = sel,
    gun = parts[0][g],
    armor = parts[1][a],
    bag = parts[2][b],
    factor = c.price / 100;
  const base = Math.round((gun[1] + armor[1] + bag[1]) * factor);
  return {
    sel: [...sel],
    title: gun[0],
    base,
    cost: base + Math.round(factor * (ammo * 320 + med * 490)),
    dmg: gun[2],
    rate: gun[3],
    mag: gun[4],
    reduction: armor[2],
    slots: bag[2] + c.expand,
    speed: 88 - 6 * a - 2 * b - 2 * g,
  };
}
export const grades = ['普通', '优良', '稀有', '史诗', '传说', '极稀有'];
export const colors = ['#e2e6e6', '#77dc91', '#68b0ff', '#c48aff', '#ffc450', '#ff615e'];
export const loot = [
  [
    ['盐蚀线圈', 760, 0.5, 1, 1],
    ['铜片组', 1250, 1.1, 2, 1],
  ],
  [
    ['微光管', 1860, 0.65, 1, 1],
    ['海雾滤芯', 2590, 1.4, 1, 2],
  ],
  [
    ['虹膜镜片', 3650, 0.7, 1, 1],
    ['潮汐记录仪', 5270, 2.4, 2, 1],
  ],
  [
    ['棱光探头', 7310, 1.4, 1, 2],
    ['零漂罗盘', 8930, 1.9, 2, 1],
  ],
  [
    ['琥珀晶匣', 13750, 2.8, 2, 2],
    ['信标密钥', 11800, 0.4, 1, 1],
  ],
  [
    ['赤潮母芯', 24600, 2.2, 2, 1],
    ['日冕样本', 31100, 3.4, 2, 2],
  ],
].map((pair, r) =>
  pair.map(([name, v, kg, w, h], j) => ({ name, v, kg, w, h, r, weight: j ? 4 : 6, kind: 'loot' })),
);
export const sum = (a, f = (x) => x) => a.reduce((n, x) => n + f(x), 0);
export function pool(z, c) {
  const weights = loot.flatMap((pair, r) =>
    pair.map((o) => ({
      ...o,
      weight: o.weight * z.weights[r] * (r >= 3 ? c.rare / 100 : 1),
      value: Math.round((o.v * c.sale) / 100),
    })),
  );
  const chance = Math.min(1, (z.chance * c.spawn) / 100),
    total = sum(weights, (o) => o.weight);
  return { chance, weights, total, ev: (chance * sum(weights, (o) => o.weight * o.value)) / total };
}
export function drop(table, rnd) {
  const chance = rnd();
  let roll = rnd() * table.total;
  if (chance >= table.chance) return null;
  return { ...table.weights.find((t) => (roll -= t.weight) < 0) };
}
// 地图抽样和决策各用独立随机流，开箱顺序不会改变某个固定箱子的内容。
export function populate(seed, cfg, tables = zones.map((z) => pool(z, cfg))) {
  const enemies = guards(cfg, rng(seed));
  const boxes = cases.map((b) => drop(tables[b.z], rng((seed ^ Math.imul(b.id + 1, 2246822507)) >>> 0)));
  return { enemies, boxes };
}
export function fits(bag, slots, item, k) {
  if (!Number.isInteger(k) || k < 0 || (k % 4) + item.w > 4 || k + 4 * (item.h - 1) + item.w > slots)
    return false;
  return !bag.some(
    (t) =>
      t !== item &&
      t.k % 4 < (k % 4) + item.w &&
      (t.k % 4) + t.w > k % 4 &&
      Math.floor(t.k / 4) < Math.floor(k / 4) + item.h &&
      Math.floor(t.k / 4) + t.h > Math.floor(k / 4),
  );
}
export function add(s, t, k) {
  if (k === undefined) {
    k = 0;
    while (k < s.kit.slots && !fits(s.bag, s.kit.slots, t, k)) k++;
  }
  if (!fits(s.bag, s.kit.slots, t, k)) return false;
  t.k = k;
  if (!s.bag.includes(t)) s.bag.push(t);
  return true;
}
export function start(cfg, sel, seed, before, label, mode = '手动') {
  const kit = equip(sel, cfg);
  if (kit.cost > before) throw Error('可用资产不足，请降低投入或重开账户');
  const s = {
    cfg: { ...cfg },
    seed,
    before,
    kit,
    label,
    mode,
    hp: 100,
    clip: kit.mag,
    bag: [],
    time: 0,
    search: 0,
    opened: [],
    kills: 0,
    path: [[spawn.x, spawn.y]],
    events: [],
    player: { ...spawn },
    peak: 0,
    ammoSpent: 0,
    used: 0,
  };
  for (const [kind, n] of [
    ['ammo', sel[3]],
    ['med', sel[4]],
  ])
    for (let i = 0; i < n; i++)
      add(s, {
        name: kind === 'med' ? '急救贴' : '弹匣',
        kind,
        w: 1,
        h: 1,
        kg: kind === 'med' ? 0.3 : 0.55,
        r: kind === 'med' ? 1 : 0,
        value: 0,
        left: kind === 'med' ? 1 : kit.mag,
      });
  return s;
}
export const reserve = (s) => sum(s.bag, (t) => (t.kind === 'ammo' ? t.left : 0)),
  meds = (s) => s.bag.filter((t) => t.kind === 'med').length,
  cargo = (s) => sum(s.bag, (t) => t.value),
  mass = (s) => sum(s.bag, (t) => t.kg),
  speed = (s) => s.kit.speed / (1 + mass(s) * 0.021);
export function reload(s) {
  for (const t of s.bag.filter((t) => t.kind === 'ammo')) {
    const n = Math.min(t.left, s.kit.mag - s.clip);
    s.clip += n;
    t.left -= n;
    if (!t.left) s.bag.splice(s.bag.indexOf(t), 1);
    if (s.clip === s.kit.mag) break;
  }
}
export function heal(s) {
  let i = s.bag.findIndex((t) => t.kind === 'med');
  if (i < 0 || s.hp >= 100) return false;
  s.used++;
  s.hp = Math.min(100, s.hp + 45);
  s.bag.splice(i, 1);
  return true;
}
export function guards(cfg, rnd) {
  return zones.flatMap((z, i) => {
    const n = (z.count * cfg.density) / 100;
    return posts[i]
      .slice(0, Math.floor(n) + (rnd() < n % 1 ? 1 : 0))
      .map(([x, y], j) => ({
        x,
        y,
        home: { x, y },
        z: i,
        hp: z.hp,
        state: '巡逻',
        phase: j * 1.6 + i,
        cool: 0.5,
        alert: 0,
      }));
  });
}
export function risk(s, local) {
  const q = s.cfg,
    h = s.kit,
    life = (100 - s.hp) * 0.18,
    ammo = 12 * Math.max(0, 1 - (s.clip + reserve(s)) / (h.mag * 1.5));
  const away = Math.min(...gates.map((g) => (g.id && cargo(s) < q.gate ? Infinity : dist(g, s.player))));
  return clamp(
    Math.round(
      zone(s.player).base * 0.27 +
        Math.min(22, (local * 5 * q.power) / 100) +
        life +
        ammo +
        (9 * s.time) / q.limit +
        away * 0.013 +
        Math.min(13, cargo(s) / 2300) -
        h.reduction * 14 -
        (h.dmg - 19) * 0.25,
    ),
    0,
    100,
  );
}
export function exitAllowed(s, id) {
  return !id || cargo(s) >= s.cfg.gate;
}
export function settle(s, outcome, gate = -1) {
  if (s.result) return s.result;
  const ok = outcome === '撤离',
    rate = ok ? 1 : 1 - s.cfg.loss / 100;
  const goods = cargo(s),
    remaining = (reserve(s) / s.kit.mag) * 320 + meds(s) * 490;
  const gear = Math.floor(0.8 * s.kit.base + (remaining * s.cfg.price) / 100);
  const sold = Math.round(goods * rate),
    recover = Math.round(gear * rate),
    fee = ok && gate === 1 ? Math.min(900, sold) : 0;
  const net = sold + recover - s.kit.cost - fee,
    after = s.before + net;
  let running = 0;
  const zonesSold = zones.map((z) => {
    const before = Math.round(running * rate);
    running += sum(s.bag, (t) => (t.z === z.id ? t.value : 0));
    return Math.round(running * rate) - before;
  });
  const row = {
    seed: s.seed,
    kit: s.label,
    loadout: s.kit.sel.join('/'),
    strategy: s.mode,
    outcome,
    gate: ok ? gates[gate].name : '—',
    before: s.before,
    invest: s.kit.cost,
    goods,
    sold,
    recover,
    fee,
    net,
    after,
    bankrupt: after < s.kit.cost ? 1 : 0,
    seconds: +s.time.toFixed(1),
    search: +s.search.toFixed(1),
    boxes: s.opened.length,
    kills: s.kills,
    shots: s.ammoSpent,
    meds: s.used,
    peak: s.peak,
    zoneSales: zonesSold,
    items: s.bag.map((t) => (t.kind === 'ammo' ? t.name + '×' + t.left : t.name)),
  };
  return (s.result = row);
}
export function summary(rows) {
  const n = rows.length;
  if (!n) return null;
  const mean = sum(rows, (t) => t.net) / n;
  return {
    n,
    mean,
    sd: Math.sqrt(sum(rows, (t) => (t.net - mean) ** 2) / n),
    net: sum(rows, (t) => t.net),
    success: sum(rows, (t) => +(t.outcome === '撤离')) / n,
    death: sum(rows, (t) => +(t.outcome === '阵亡')) / n,
    ruin: sum(rows, (t) => t.bankrupt) / n,
    search: sum(rows, (t) => t.search) / n,
  };
}
