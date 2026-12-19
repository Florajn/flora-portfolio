// No DOM or storage dependencies. All IDs are stable keys, independent of labels.
export const rarities = ['普通', '优良', '稀有', '史诗', '传说'];
export const categories = [
  '武器',
  '防具',
  '医疗用品',
  '食物',
  '饮料',
  '弹药',
  '制作材料',
  '工具',
  '任务物品',
  '贵重物品',
  '消耗品',
  '背包',
  '饰品',
];
export const slots = [
  '头部',
  '胸部',
  '手部',
  '腿部',
  '鞋子',
  '主武器',
  '副武器',
  '背包',
  '饰品',
  '快捷装备',
];
export const containers = {
  bag: '随身背包',
  equip: '角色装备',
  store: '个人仓库',
  ground: '地面物品',
  loot: '战利品箱',
  shop: '商店',
  work: '制作容器',
  overflow: '溢出区',
};
export const modes = { grid: '空间网格', fixed: '固定格子', weight: '负重背包' };
export const labels = {
  atk: '攻击力',
  def: '防御力',
  hp: '生命上限',
  speed: '移动速度',
  crit: '暴击率',
  load: '负重上限',
  rows: '扩展行数',
  scout: '侦察',
  stamina: '耐力消耗',
};
export const effects = {
  health: '生命值',
  food: '饱食度',
  water: '水分',
  main: '主武器装填',
  side: '副武器装填',
  repair: '装备耐久',
  atk: '攻击力',
  speed: '移动速度',
};
export const list = (s, c) => s.items.filter((a) => a.c === c);
export const def = (s, a) => s.db[a.type];
export const find = (s, id) => s.items.find((a) => a.id === id);
export const gear = (s, slot) => list(s, 'equip').find((a) => a.slot === slot);
export const has = (s, type) => list(s, 'bag').some((a) => a.type === type);
export const check = (ok, msg) => {
  if (!ok) throw Error(msg);
};
export const int = (n, min = 0, max = 1e7) => Number.isSafeInteger(n) && n >= min && n <= max;
export const unit = (k) => (['speed', 'crit', 'stamina'].includes(k) ? '%' : k === 'load' ? ' kg' : '');
const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const str = (v, n = 60) => typeof v === 'string' && v.trim().length > 0 && v.length <= n;
const validKey = (k) =>
  typeof k === 'string' && /^[a-z][a-z0-9_-]{0,39}$/.test(k) && !(k in Object.prototype);
function attrs(o) {
  return (
    obj(o) &&
    Object.entries(o).every(
      ([k, v]) =>
        Object.hasOwn(labels, k) &&
        k !== 'stamina' &&
        int(v, k === 'rows' ? 0 : -50, k === 'rows' ? 5 : 500),
    )
  );
}
export function definitions(data) {
  check(
    data?.version === 2 &&
      Array.isArray(data.items) &&
      data.items.length > 0 &&
      data.items.length <= 250,
    '需要 version 2 物品库，包含 1–250 条 items',
  );
  const db = {};
  for (const [i, d] of data.items.entries()) {
    const test = (ok, msg) => check(ok, `第 ${i + 1} 条 · ${msg}`);
    test(obj(d) && validKey(d.id) && !db[d.id], 'id 格式错误或重复');
    test(
      str(d.name) &&
        str(d.description, 300) &&
        categories.includes(d.category) &&
        rarities.includes(d.rarity),
      '名称、描述、类别或稀有度无效',
    );
    test(
      int(d.icon, 0, 47) && int(d.width, 1, 6) && int(d.height, 1, 5),
      '图标应为 0–47，尺寸应在 1×1 到 6×5 之间',
    );
    test(
      Number.isFinite(d.weight) &&
        d.weight >= 0.001 &&
        d.weight <= 100 &&
        int(d.maxStack, 1, 999) &&
        int(d.basePrice, 0, 1e6) &&
        int(d.durability, 0, 1000) &&
        int(d.magazine, 0, 200),
      '重量、堆叠、售价、耐久或弹匣无效',
    );
    const slotTypes = ['防具', '防具', '防具', '防具', '防具', '武器', '武器', '背包', '饰品', '工具'];
    test(
      attrs(d.attributes) &&
        (d.slot === null
          ? !d.durability && !d.magazine
          : slotTypes[slots.indexOf(d.slot)] === d.category &&
            d.maxStack === 1 &&
            d.durability > 0 &&
            (!d.magazine || d.category === '武器')),
      '装备槽位、类别、耐久或属性无效',
    );
    for (const k of ['tradeable', 'droppable', 'rotatable'])
      test(typeof d[k] === 'boolean', k + ' 必须为布尔值');
    test(
      Array.isArray(d.tags) && d.tags.length <= 16 && d.tags.every((t) => str(t)),
      'tags 应为标签列表',
    );
    const e = d.useEffect;
    test(
      e === null ||
        (!d.slot &&
          obj(e) &&
          typeof e.kind === 'string' &&
          Object.hasOwn(effects, e.kind) &&
          int(e.amount, 1, 200) &&
          int(e.seconds, ['atk', 'speed'].includes(e.kind) ? 1 : 0, 3600)),
      '使用效果无效',
    );
    db[d.id] = d;
  }
  return db;
}
export const total = (s, items, k = 'weight') => items.reduce((v, a) => v + a.qty * def(s, a)[k], 0);
export const weight = (s) =>
  +total(
    s,
    s.items.filter((a) => ['bag', 'equip', 'work'].includes(a.c)),
  ).toFixed(4);
export const accessible = (a) => a && ['bag', 'equip'].includes(a.c);
export function stats(s, now = Date.now()) {
  const p = { atk: 10, def: 0, hp: 100, speed: 100, crit: 5, load: 30, rows: 0, scout: 0, stamina: 100 };
  for (const a of list(s, 'equip'))
    for (const o of [def(s, a).attributes, a.affix]) for (const [k, v] of Object.entries(o)) p[k] += v;
  for (const b of s.buffs) if (b.end > now) p[b.kind] += b.amount;
  check(p.hp > 0 && p.load > 0, '生命或负重上限无效');
  if (s.mode === 'weight') {
    const ratio = weight(s) / p.load;
    p.speed -= Math.round(32 * ratio ** 2);
    p.stamina += Math.round(65 * ratio ** 2);
  }
  p.speed = Math.max(1, p.speed);
  return p;
}
export function shape(s, c) {
  const rows = stats(s).rows;
  if (c === 'bag') return [10, s.mode === 'weight' ? Infinity : (s.mode === 'fixed' ? 2 : 5) + rows];
  if (s.limits?.[c]) return s.limits[c];
  return {
    store: [8, 10],
    ground: [8, 7],
    loot: [8, 6],
    overflow: [8, Infinity],
    shop: [6, 50],
    work: [4, 2],
    equip: [2, 5],
  }[c];
}
export function size(s, a, c = a.c, r = a.r) {
  if (s.mode !== 'grid' || !['bag', 'store', 'ground', 'loot'].includes(c)) return [1, 1];
  const d = def(s, a);
  return r ? [d.height, d.width] : [d.width, d.height];
}
export const compatible = (a, b) =>
  a.id !== b.id &&
  a.type === b.type &&
  a.bound === b.bound &&
  a.dur === b.dur &&
  a.ammo === b.ammo &&
  JSON.stringify(a.affix) === JSON.stringify(b.affix);
export const price = (s, a, buy) =>
  Math.round(
    def(s, a).basePrice *
      (buy ? 1 : 0.55) *
      (def(s, a).durability ? 0.5 + (0.5 * a.dur) / def(s, a).durability : 1),
  );
export const box = (s, c) => {
  const [w, h] = shape(s, c);
  return [
    w,
    isFinite(h)
      ? h
      : Math.max(
          c === 'bag' ? 5 : 2,
          ...list(s, c).map((a) => a.y + 1),
          Math.ceil((list(s, c).length + 1) / w),
        ),
  ];
};
export function footprint(s, a) {
  const [w, h] = size(s, a);
  return Array.from({ length: w * h }, (_, i) => (a.y + Math.floor(i / w)) * 100 + a.x + (i % w));
}
export function occupancy(s, c) {
  const map = new Map();
  for (const a of list(s, c))
    for (const i of footprint(s, a)) {
      check(!map.has(i), containers[c] + ' 物品重叠');
      map.set(i, a);
    }
  return map;
}
export function insert(s, a, c, rotate = true) {
  const [cols, rows] = shape(s, c),
    occupied = occupancy(s, c);
  const turns =
    s.mode === 'grid' && def(s, a).rotatable && ['bag', 'ground', 'loot', 'store'].includes(c)
      ? rotate
        ? [a.r, !a.r]
        : [a.r]
      : [false];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++)
      for (const r of turns) {
        const [w, h] = size(s, a, c, r);
        if (x + w > cols || y + h > rows) continue;
        const placed = { ...a, c, x, y, r, slot: null };
        if (footprint(s, placed).every((i) => !occupied.has(i))) {
          s.items.push(placed);
          return true;
        }
      }
  return false;
}
// Maximum all-empty axis-aligned rectangle. Each row updates a histogram of free heights.
export function metrics(s, c = 'bag') {
  const [w, h] = box(s, c),
    map = occupancy(s, c),
    heights = Array(w).fill(0);
  let largest = 0,
    rect = '0×0';
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      heights[x] = map.has(y * 100 + x) ? 0 : heights[x] + 1;
      for (let j = x, min = h; j >= 0; j--) {
        min = Math.min(min, heights[j]);
        const area = min * (x - j + 1);
        if (area > largest) {
          largest = area;
          rect = `${x - j + 1}×${min}`;
        }
      }
    }
  return {
    occupied: map.size,
    free: w * h - map.size,
    percent: Math.round((100 * map.size) / (w * h)),
    largest,
    rect,
  };
}
export function validateLimits(limits) {
  check(
    obj(limits) &&
      Object.keys(limits).length === 3 &&
      ['store', 'ground', 'loot'].every(
        (k) =>
          Array.isArray(limits[k]) &&
          limits[k].length === 2 &&
          int(limits[k][0], 6, 12) &&
          int(limits[k][1], 5, 16),
      ),
    '仓库、地面、战利品箱的列数需为 6–12，行数为 5–16',
  );
}
export function validateRecipes(recipes, db) {
  const seen = new Set();
  check(Array.isArray(recipes) && recipes.length > 0 && recipes.length <= 100, '配方数量应为 1–100');
  for (const r of recipes) {
    check(
      obj(r) &&
        validKey(r.output) &&
        db[r.output] &&
        !seen.has(r.output) &&
        int(r.count, 1, 100) &&
        int(r.seconds, 1, 120) &&
        (!r.unlock || (validKey(r.unlock) && db[r.unlock])),
      '产出、时间、解锁条件无效或产物重复',
    );
    seen.add(r.output);
    check(
      obj(r.inputs) &&
        Object.keys(r.inputs).length > 0 &&
        Object.keys(r.inputs).length <= 8 &&
        Object.entries(r.inputs).every(([k, n]) => validKey(k) && db[k] && int(n, 1, 999)),
      '配方材料或数量无效',
    );
  }
}
export function validate(s) {
  validateLimits(s.limits);
  if (s.recipes !== null) validateRecipes(s.recipes, s.db);
  check(
    s.version === 2 &&
      s.configVersion === 2 &&
      typeof s.mode === 'string' &&
      Object.hasOwn(modes, s.mode) &&
      int(s.coins, 0, 1e12) &&
      int(s.seq) &&
      int(s.rev),
    '存档版本、模式或余额无效',
  );
  check(
    Array.isArray(s.items) && s.items.length <= 1500 && Array.isArray(s.bar) && s.bar.length === 8,
    '实例或快捷栏数据损坏',
  );
  check(
    Array.isArray(s.buffs) &&
      s.buffs.every(
        (b) => ['atk', 'speed'].includes(b.kind) && int(b.amount, 1, 200) && int(b.end, 1, 1e14),
      ) &&
      new Set(s.buffs.map((b) => b.kind)).size === s.buffs.length,
    '增益数据损坏',
  );
  const ids = new Set(),
    worn = new Set();
  for (const a of s.items) {
    check(int(a.id, 1, s.seq) && !ids.has(a.id), '实例 ID 重复或无效');
    ids.add(a.id);
    check(
      typeof a.c === 'string' &&
        Object.hasOwn(containers, a.c) &&
        validKey(a.type) &&
        Object.hasOwn(s.db, a.type),
      '容器或物品定义不存在',
    );
    const d = def(s, a);
    check(
      int(a.qty, 1, d.maxStack) &&
        int(a.dur, 0, d.durability) &&
        int(a.ammo, 0, d.magazine) &&
        attrs(a.affix) &&
        typeof a.bound === 'boolean' &&
        typeof a.r === 'boolean' &&
        (!a.r || d.rotatable),
      '数量、耐久、弹匣、绑定或词条异常',
    );
    if (a.c === 'equip') {
      check(a.slot && d.slot === a.slot && !worn.has(a.slot), '装备类型不匹配或槽位已占用');
      worn.add(a.slot);
    } else {
      const [w, h] = shape(s, a.c),
        [dw, dh] = size(s, a);
      check(
        a.slot === null && int(a.x, 0, w - dw) && int(a.y, 0, Math.min(h - dh, 2000)),
        containers[a.c] + ' 空间不足或位置越界',
      );
      if (a.c === 'ground') check(d.droppable && !a.bound, '地面存在不可丢弃物品');
      if (a.c === 'shop') check(d.tradeable && !a.bound, '商店存在不可交易物品');
    }
  }
  for (const c of Object.keys(containers)) if (c !== 'equip') occupancy(s, c);
  const p = stats(s);
  check(s.mode !== 'weight' || weight(s) <= p.load, '超出负重上限');
  check(
    int(s.hero.health, 0, p.hp) && int(s.hero.food, 0, 100) && int(s.hero.water, 0, 100),
    '角色状态越界',
  );
  check(
    s.bar.every((i) => i === null || accessible(find(s, i))) &&
      new Set(s.bar.filter(Boolean)).size === s.bar.filter(Boolean).length,
    '快捷栏引用无效',
  );
  const work = list(s, 'work');
  const j = s.job;
  check(
    j === null
      ? !work.length
      : obj(j) &&
          work.length > 0 &&
          int(j.end, 1, 1e14) &&
          validKey(j.output) &&
          s.db[j.output] &&
          obj(j.cost) &&
          obj(j.home) &&
          Object.keys(j.cost).length === work.length &&
          Object.keys(j.home).length === work.length &&
          work.every((a) => {
            const loc = j.home[a.id];
            return (
              int(j.cost[a.id], 1, a.qty) &&
              obj(loc) &&
              Object.keys(loc).length === 3 &&
              int(loc.x, 0, 9) &&
              int(loc.y, 0, 2000) &&
              typeof loc.r === 'boolean'
            );
          }),
    '制作记录不完整',
  );
  return true;
}
