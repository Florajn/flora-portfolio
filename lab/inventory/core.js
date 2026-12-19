import {
  definitions,
  int,
  rarities,
  check,
  def,
  find,
  gear,
  list,
  shape,
  size,
  weight,
  has,
  stats,
  effects,
  accessible,
  compatible,
  price,
  metrics,
  footprint,
  occupancy,
  insert,
  validate,
  containers,
  modes,
} from './model.js';

const clone = structuredClone;
function take(s, a) {
  s.items.splice(s.items.indexOf(a), 1);
}
function create(s, type, qty = 1) {
  const d = s.db[type];
  check(d && int(qty, 1, d.maxStack), '数量超出堆叠上限');
  const affix = {};
  if (d.slot && rarities.indexOf(d.rarity) >= 2) {
    const k = d.category === '武器' ? 'atk' : d.category === '防具' ? 'def' : 'scout';
    affix[k] = 1 + Math.floor(Math.random() * 3);
  }
  return {
    id: ++s.seq,
    type,
    qty,
    dur: d.durability,
    ammo: Math.floor(d.magazine / 3),
    affix,
    bound: !d.tradeable,
    r: false,
    slot: null,
  };
}
function merge(a, b, d) {
  const n = Math.min(a.qty, d.maxStack - b.qty);
  a.qty -= n;
  b.qty += n;
  return n;
}
function put(s, a, c) {
  for (const b of list(s, c)) if (compatible(a, b) && merge(a, b, def(s, b)) && !a.qty) return;
  check(insert(s, a, c), containers[c] + ' 没有足够的连续空间');
}
function spawn(s, type, qty, c = 'bag') {
  check(int(qty, 1, 5000) && Object.hasOwn(s.db, type), '物品或数量无效');
  while (qty > 0) {
    const n = Math.min(qty, s.db[type].maxStack);
    put(s, create(s, type, n), c);
    qty -= n;
  }
}
function equip(a, slot) {
  Object.assign(a, { c: 'equip', slot, x: 0, y: 0, r: false });
}
export function initial(data) {
  const db = definitions(data);
  const s = {
    limits: { store: [8, 10], ground: [8, 7], loot: [8, 6] },
    recipes: null,
    version: 2,
    configVersion: data.version,
    db,
    seq: 0,
    rev: 0,
    coins: 12860,
    mode: 'grid',
    items: [],
    bar: Array(8).fill(null),
    hero: { health: 76, food: 68, water: 54 },
    buffs: [],
    job: null,
  };
  for (const type of [
    'cap',
    'vest',
    'glove',
    'pants',
    'boot',
    'sr',
    'pistol',
    'pack',
    'watch',
    'radio',
  ]) {
    const a = create(s, type);
    equip(a, db[type].slot);
    a.dur = type === 'vest' ? 52 : 86;
    s.items.push(a);
  }
  // Curated first load. Coordinates are validated just like a saved game.
  for (const [type, x, y, qty = 1] of [
    ['ar', 0, 0],
    ['med', 4, 0, 2],
    ['gauze', 4, 1, 5],
    ['syringe', 5, 1, 3],
    ['helm', 6, 0],
    ['water', 8, 0, 2],
    ['soda', 9, 0, 2],
    ['tin', 9, 1, 3],
    ['pistol', 0, 2],
    ['round', 2, 2, 42],
    ['ammo', 3, 2, 24],
    ['kit', 4, 2],
    ['knife', 6, 2],
    ['boost', 9, 2, 2],
    ['day', 0, 3],
    ['steel', 2, 3, 4],
    ['cloth', 4, 3, 6],
    ['tape', 5, 3, 4],
    ['chip', 6, 3, 2],
    ['gem', 7, 3],
    ['wire', 2, 4, 3],
    ['cell', 3, 4, 2],
    ['serum', 4, 4, 3],
    ['bar', 5, 4, 5],
    ['apple', 6, 4, 3],
    ['map', 0, 5],
    ['pass', 2, 5],
    ['grain', 3, 5, 4],
    ['gold', 5, 5],
  ]) {
    const a = create(s, type, qty);
    if (type === 'ar') a.dur = 92;
    s.items.push({ ...a, c: 'bag', x, y });
  }
  for (const [c, types] of Object.entries({
    store: [
      'plate',
      'boot',
      'flask',
      'wrench',
      'compass',
      'dog',
      'carbon',
      'med',
      'gauze',
      'flare',
      'soda',
      'ar',
    ],
    loot: ['wing', 'steak', 'pills', 'watch', 'gold', 'chip', 'boost'],
    ground: ['bar', 'wire', 'cap'],
  })) {
    for (const t of types) spawn(s, t, 1, c);
  }
  for (const d of Object.values(db)) if (d.tradeable) spawn(s, d.id, d.maxStack, 'shop');
  ['med', 'gauze', 'water', 'bar', 'round', 'boost'].forEach(
    (type, i) => (s.bar[i] = list(s, 'bag').find((a) => a.type === type).id),
  );
  validate(s);
  return s;
}

export const sorts = {
  space: '空间压缩',
  name: '名称',
  category: '类别',
  basePrice: '价值',
  rarity: '稀有度',
  weight: '重量',
};
function arrange(s, c, sort = 'space', rotate = true, allowOverflow = false) {
  const start = performance.now(),
    before = allowOverflow ? null : metrics(s, c),
    items = list(s, c);
  const area = (a) => size(s, a).reduce((x, y) => x * y);
  const value = (a) =>
    sort === 'space'
      ? area(a)
      : sort === 'rarity'
        ? rarities.indexOf(def(s, a).rarity)
        : def(s, a)[sort] * a.qty;
  const compare = (a, b) =>
    ['name', 'category'].includes(sort)
      ? def(s, a)[sort].localeCompare(def(s, b)[sort], 'zh-CN')
      : value(b) - value(a);
  const packed = [];
  for (const a of items) {
    take(s, a);
    for (const b of packed) if (compatible(a, b)) merge(a, b, def(s, b));
    if (a.qty) packed.push(a);
  }
  const startCount = s.items.length;
  function layout(order) {
    return order.every((a) => insert(s, a, c, rotate));
  }
  if (!layout(packed.slice().sort(compare))) {
    s.items.length = startCount;
    if (!layout(packed.sort((a, b) => area(b) - area(a)))) {
      s.items.length = startCount;
      check(allowOverflow, '启发式整理未找到完整布局，已保留原位');
      for (const a of packed) if (!insert(s, a, c, rotate)) put(s, a, 'overflow');
    }
  }
  return { c, sort, rotate, before, after: metrics(s, c), ms: +(performance.now() - start).toFixed(2) };
}
function access(s, a, c) {
  check(
    ['bag', 'store', 'loot', 'ground', 'equip', 'overflow'].includes(a.c) &&
      ['bag', 'store', 'ground', 'equip'].includes(c),
    '该容器不允许直接移入或移出',
  );
  if (a.c === 'loot') check(has(s, 'map'), '请先将谷地手绘图放入背包');
  if (c === 'ground' && a.c !== 'ground') check(def(s, a).droppable && !a.bound, '绑定物品不能丢弃');
}
function move(s, a, { c, x, y, r = a.r, slot, rotateOnly }) {
  access(s, a, c);
  const d = def(s, a);
  if (c === 'equip') {
    check(d.slot && (!slot || slot === d.slot), '装备类型与槽位不匹配');
    const old = gear(s, d.slot);
    check(old !== a, '已装备');
    const source = a.c;
    if (old) take(s, old);
    equip(a, d.slot);
    if (old) put(s, old, source === 'store' ? 'store' : 'bag');
    return;
  }
  if (x === undefined) {
    check(c !== a.c, '已在此容器');
    take(s, a);
    put(s, a, c);
    return;
  }
  check(!r || d.rotatable, '此物品不可旋转');
  const old = { c: a.c, x: a.x, y: a.y, slot: a.slot, r: a.r };
  const dest = { ...a, c, x, y, r, slot: null };
  const map = occupancy(s, c);
  const targets = [
    ...new Set(
      footprint(s, dest)
        .map((i) => map.get(i))
        .filter((b) => b && b !== a),
    ),
  ];
  const [w, h] = size(s, dest),
    [cols, rows] = shape(s, c);
  check(int(x, 0, cols - w) && int(y, 0, rows - h), '超出容器边界');
  check(targets.length <= 1, '目标区域有多个物品');
  const b = targets[0];
  if (b && compatible(a, b) && d.maxStack > 1) {
    check(merge(a, b, d) > 0, '目标堆叠已满');
    if (!a.qty) take(s, a);
    return;
  }
  if (b) {
    check(!rotateOnly, '旋转空间不足');
    access(s, b, old.c);
    Object.assign(b, { ...old, r: old.c === 'equip' ? false : b.r });
  }
  Object.assign(a, dest);
}
function consume(s, a, now) {
  const d = def(s, a),
    e = d.useEffect;
  check(a.c === 'bag' && e, '请从随身背包使用可用物品');
  const { kind, amount, seconds } = e;
  let count = 1;
  if (Object.hasOwn(s.hero, kind)) {
    const max = kind === 'health' ? stats(s).hp : 100;
    check(s.hero[kind] < max, effects[kind] + '已满');
    s.hero[kind] = Math.min(max, s.hero[kind] + amount);
  } else if (kind === 'main' || kind === 'side') {
    const gun = gear(s, kind === 'main' ? '主武器' : '副武器');
    check(gun && def(s, gun).magazine, '未装备匹配的武器');
    count = Math.min(a.qty, def(s, gun).magazine - gun.ammo);
    check(count, '弹匣已满');
    gun.ammo += count;
  } else if (kind === 'repair') {
    const target = list(s, 'equip')
      .filter((b) => b.dur < def(s, b).durability)
      .sort((a, b) => a.dur - b.dur)[0];
    check(target, '装备无需维修');
    target.dur = Math.min(target.dur + amount, def(s, target).durability);
  } else {
    check(!s.buffs.some((b) => b.kind === kind), '同类增益仍在生效');
    s.buffs.push({ kind, amount, end: now + seconds * 1000 });
  }
  a.qty -= count;
  if (!a.qty) take(s, a);
  return d.name + ' × ' + count;
}
function trade(s, { lines, buy }) {
  check(Array.isArray(lines) && lines.length, '请选择商品');
  let sum = 0;
  for (const { id, qty } of lines) {
    const a = find(s, id);
    check(a && a.c === (buy ? 'shop' : 'bag') && int(qty, 1, a.qty), '库存或交易数量不足');
    check(!a.bound && def(s, a).tradeable, '该物品不可交易');
    sum += qty * price(s, a, buy);
    let part;
    if (qty === a.qty) {
      take(s, a);
      part = a;
    } else {
      a.qty -= qty;
      part = { ...a, id: ++s.seq, qty };
    }
    put(s, part, buy ? 'bag' : 'shop');
  }
  check(!buy || s.coins >= sum, '金币不足');
  s.coins += buy ? -sum : sum;
  return (buy ? '−' : '+') + sum + ' 金币';
}
// Escrow whole input stacks with their exact positions. Mutating actions wait for release.
function release(s, recipe, finish) {
  const job = s.job;
  check(job, '没有制作任务');
  for (const a of list(s, 'work')) {
    const cost = job.cost[a.id];
    Object.assign(a, { c: 'bag', ...job.home[a.id] });
    if (finish) {
      a.qty -= cost;
      if (!a.qty) take(s, a);
    }
  }
  for (const [i, id] of job.shortcuts || []) if (find(s, id)?.c === 'bag') s.bar[i] = id;
  s.job = null;
  if (finish) spawn(s, recipe.output, recipe.count);
}
function reserve(s, recipe, now) {
  check(recipe, '未知配方');
  check(!recipe.unlock || has(s, recipe.unlock), '解锁需要 ' + s.db[recipe.unlock]?.name);
  const job = { output: recipe.output, end: now + recipe.seconds * 1000, cost: {}, home: {} };
  for (const [type, count] of Object.entries(recipe.inputs)) {
    let n = count;
    for (const a of list(s, 'bag').filter((a) => a.type === type)) {
      const i = list(s, 'work').length;
      job.home[a.id] = { x: a.x, y: a.y, r: a.r };
      job.cost[a.id] = Math.min(n, a.qty);
      n -= job.cost[a.id];
      Object.assign(a, { c: 'work', x: i % 4, y: Math.floor(i / 4), r: false });
      if (!n) break;
    }
    check(!n, '材料不足 · ' + s.db[type].name + ' 缺 ' + n);
  }
  job.shortcuts = s.bar.map((id, i) => [i, id]).filter(([, id]) => job.cost[id]);
  s.job = job;
  const preview = clone(s);
  release(preview, recipe, true);
  clean(preview);
  validate(preview);
}
function clean(s) {
  s.bar = s.bar.map((id) => {
    const a = find(s, id);
    return accessible(a) ? id : null;
  });
  s.hero.health = Math.min(s.hero.health, stats(s).hp);
}
export const verbs = {
  move: '移动',
  split: '拆分',
  sort: '整理',
  batch: '批量转移',
  mode: '切换规则',
  use: '使用',
  bind: '快捷绑定',
  trade: '交易',
  craft: '开始制作',
  finish: '制作完成',
  cancel: '制作取消 · 原位退还',
  spawn: '测试生成',
  fill: '测试填充',
  clear: '测试清空',
  import: '导入物品库',
  exercise: '野外训练',
  reset: '重置实验',
  load: '恢复存档',
  limits: '配置容器',
  recipes: '更新配方',
  loadout: '应用装备配置',
};
function apply(s, o, recipes, now) {
  check(!s.job || ['finish', 'cancel'].includes(o.op), '制作中，请等待完成或取消制作');
  s.buffs = s.buffs.filter((b) => b.end > now);
  const a = find(s, o.id),
    result = { note: a ? def(s, a).name : '' };
  if (['move', 'split', 'use'].includes(o.op)) check(a, '找不到该实例');
  const recipe = (s.recipes || recipes).find((r) => r.output === (s.job?.output || o.type));
  switch (o.op) {
    case 'move':
      move(s, a, o);
      break;
    case 'split': {
      check(
        ['bag', 'store', 'ground'].includes(a.c) && int(o.qty, 1, a.qty - 1),
        '拆分数量必须小于当前数量',
      );
      a.qty -= o.qty;
      check(insert(s, { ...a, id: ++s.seq, qty: o.qty }, a.c), '没有空位用于拆分');
      result.note += ' × ' + o.qty;
      break;
    }
    case 'use':
      result.note = consume(s, a, now);
      break;
    case 'exercise':
      for (const k of ['health', 'food', 'water']) s.hero[k] = Math.max(1, s.hero[k] - 20);
      for (const b of list(s, 'equip')) {
        b.dur = Math.max(1, b.dur - 8);
        b.ammo = Math.max(0, b.ammo - 6);
      }
      result.note = '生命、饱食、水分 −20 · 装备磨损 · 消耗已装弹药';
      break;
    case 'bind':
      check(int(o.index, 0, 7) && (o.id === null || accessible(a)), '只能绑定背包或装备中的物品');
      s.bar = s.bar.map((i) => (i === o.id ? null : i));
      s.bar[o.index] = o.id;
      break;
    case 'batch': {
      const batch = list(s, o.from).filter((a) => !o.category || def(s, a).category === o.category);
      check(batch.length, '没有可转移的物品');
      for (const a of batch) move(s, a, { c: o.c });
      result.note = batch.length + ' 组 → ' + containers[o.c];
      break;
    }
    case 'sort':
      check(
        ['bag', 'ground', 'store', 'loot'].includes(o.c) && Object.hasOwn(sorts, o.sort),
        '无法整理',
      );
      result.report = arrange(s, o.c, o.sort, o.rotate);
      result.note = containers[o.c] + ' · ' + result.report.ms + ' ms';
      break;
    case 'mode': {
      check(Object.hasOwn(modes, o.mode), '未知背包规则');
      if (o.mode === s.mode) break;
      s.mode = o.mode;
      for (const c of ['bag', 'store', 'ground', 'loot']) arrange(s, c, 'space', true, true);
      if (o.mode === 'weight') {
        const limit = stats(s).load;
        for (const item of list(s, 'bag').sort(
          (a, b) => def(s, b).weight * b.qty - def(s, a).weight * a.qty,
        )) {
          if (weight(s) <= limit) break;
          take(s, item);
          put(s, item, 'overflow');
        }
      }
      result.note = modes[s.mode] + ' · 溢出区 ' + list(s, 'overflow').length + ' 组';
      break;
    }
    case 'trade':
      result.note = trade(s, o);
      break;
    case 'craft':
      reserve(s, recipe, now);
      result.note = s.db[o.type].name;
      break;
    case 'finish':
      check(s.job && now >= s.job.end, '制作尚未完成');
      release(s, recipe, true);
      result.note = s.db[recipe.output].name + ' × ' + recipe.count;
      break;
    case 'cancel':
      release(s, recipe, false);
      break;
    case 'spawn':
      spawn(s, o.type, o.qty);
      result.note = s.db[o.type].name + ' × ' + o.qty;
      break;
    case 'fill': {
      const n = Math.min(120, Math.floor((stats(s).load - weight(s)) / 0.12));
      for (let i = 0; i < (s.mode === 'weight' ? n : 120); i++)
        if (!insert(s, create(s, 'watch'), 'bag')) break;
      break;
    }
    case 'clear':
      check(['bag', 'store', 'ground', 'loot', 'overflow'].includes(o.c), '禁止清空此容器');
      s.items = s.items.filter((a) => a.c !== o.c);
      break;
    case 'recipes':
      s.recipes = clone(o.data);
      break;
    case 'limits':
      s.limits = clone(o.data);
      break;
    case 'loadout': {
      const set = o.data;
      check(set && typeof set === 'object' && !Array.isArray(set), '配置无效');
      const old = list(s, 'equip');
      for (const [slot, id] of Object.entries(set)) {
        const item = find(s, id);
        check(
          item && ['bag', 'store', 'equip'].includes(item.c) && def(s, item).slot === slot,
          '缺少对应装备实例 · ' + slot,
        );
        equip(item, slot);
      }
      for (const item of old)
        if (set[item.slot] !== item.id) {
          take(s, item);
          put(s, item, 'bag');
        }
      break;
    }
    case 'import': {
      const db = definitions(o.data);
      for (const d of Object.values(db)) {
        check(
          !s.db[d.id] || JSON.stringify(s.db[d.id]) === JSON.stringify(d),
          'ID 已存在且配置冲突 · ' + d.id + '，请使用新 ID',
        );
        s.db[d.id] = d;
      }
      check(Object.keys(s.db).length <= 250, '最多 250 种定义');
      break;
    }
    default:
      throw Error('未知操作');
  }
  return result;
}
function checksum(s) {
  const counts = {};
  for (const a of s.items) counts[a.type] = (counts[a.type] || 0) + a.qty;
  return JSON.stringify(Object.entries(counts).sort());
}
export function simulate(state, o, recipes = [], now = Date.now()) {
  const s = clone(state);
  const result = apply(s, o, recipes, now);
  clean(s);
  s.rev++;
  validate(s);
  if (
    ['move', 'mode', 'sort', 'trade', 'split', 'batch', 'craft', 'cancel', 'bind', 'loadout'].includes(
      o.op,
    )
  )
    check(checksum(s) === checksum(state), '物品数量不守恒');
  return { s, ...result };
}
export function restore(raw, data, recipes) {
  const s = JSON.parse(raw);
  // v1 used a seven-slot bar and had no timed effects or per-instance binding.
  if (s.version === 1) {
    s.version = 2;
    s.configVersion = 2;
    s.limits ??= { store: [8, 10], ground: [8, 7], loot: [8, 6] };
    s.recipes ??= null;
    s.buffs ??= [];
    s.job ??= null;
    if (s.bar.length === 7) s.bar.push(null);
    for (const a of s.items) a.bound ??= !s.db[a.type].tradeable;
  }
  s.db = definitions({ version: s.configVersion, items: Object.values(s.db) });
  for (const d of data.items)
    check(JSON.stringify(s.db[d.id]) === JSON.stringify(d), '内置定义版本不匹配 · ' + d.id);
  validate(s);
  if (s.job) {
    const recipe = (s.recipes || recipes).find((r) => r.output === s.job.output);
    check(recipe, '配方不存在');
    check(
      Array.isArray(s.job.shortcuts) &&
        s.job.shortcuts.length <= 8 &&
        s.job.shortcuts.every(
          (t) =>
            Array.isArray(t) && int(t[0], 0, 7) && s.bar[t[0]] === null && find(s, t[1])?.c === 'work',
        ),
      '制作快捷引用无效',
    );
    const checkState = clone(s);
    release(checkState, recipe, false);
    validate(checkState);
    const cost = {};
    for (const a of list(s, 'work')) cost[a.type] = (cost[a.type] || 0) + s.job.cost[a.id];
    check(
      Object.keys(cost).length === Object.keys(recipe.inputs).length &&
        Object.keys(cost).every((k) => cost[k] === recipe.inputs[k]),
      '制作材料校验失败',
    );
  }
  return s;
}
export function inventory(data, recipes, state = initial(data), clock = Date.now) {
  let current = state,
    lastUse = -Infinity,
    locked = false;
  const listeners = new Set();
  return {
    get state() {
      return current;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    dispatch(o) {
      const now = clock();
      let event = { time: now, op: o.op, ok: false, note: '' };
      if (locked) return { ...event, note: '操作进行中' };
      locked = true;
      try {
        check(o.rev === undefined || o.rev === current.rev, '状态已改变，请重新确认');
        if (o.op === 'use') check(now - lastUse >= 350, '操作过快，请稍候');
        const res =
          o.op === 'load'
            ? { s: restore(o.raw, data, recipes) }
            : o.op === 'reset'
              ? { s: initial(data) }
              : simulate(current, o, recipes, now);
        if (['reset', 'load'].includes(o.op)) res.s.rev = current.rev + 1;
        if (o.op === 'use') lastUse = now;
        const changes = [];
        for (const k of Object.keys(current.hero))
          if (current.hero[k] !== res.s.hero[k])
            changes.push(effects[k] + ' ' + current.hero[k] + ' → ' + res.s.hero[k]);
        for (const prev of current.items) {
          const next = find(res.s, prev.id);
          if (!next || next.c !== prev.c || next.qty !== prev.qty)
            changes.push(
              def(current, prev).name +
                ' ' +
                containers[prev.c] +
                ' ×' +
                prev.qty +
                ' → ' +
                (next ? containers[next.c] + ' ×' + next.qty : '移除'),
            );
        }
        event = {
          ...event,
          changes: changes.slice(0, 5).join(' · '),
          ok: true,
          note: res.note || '',
          report: res.report,
          rev: res.s.rev,
          delta: res.s.items.length - current.items.length,
          coins: res.s.coins - current.coins,
        };
        current = res.s;
      } catch (e) {
        event.note = e.message;
      }
      try {
        listeners.forEach((fn) => fn(event, current));
      } finally {
        locked = false;
      }
      return event;
    },
  };
}
