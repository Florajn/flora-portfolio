import { initial, inventory, restore, simulate } from './core.js';
import { validate, find, list, stats, gear, check } from './model.js';

export function runChecks(data, recipes) {
  const results = [];
  const eq = (a, b) =>
    check(
      JSON.stringify(a) === JSON.stringify(b),
      '预期 ' + JSON.stringify(b) + '，实际 ' + JSON.stringify(a),
    );
  const test = (title, run) => {
    const start = performance.now();
    try {
      const base = initial(data),
        core = inventory(data, recipes, base, () => 100000);
      const go = (o, ok = true) => {
        const prev = core.state,
          raw = JSON.stringify(prev),
          event = core.dispatch(o);
        check(event.ok === ok, event.note || '事务结果错误');
        check(raw === JSON.stringify(prev), '原快照被修改');
        if (!ok) check(prev === core.state, '失败事务改变了状态');
        validate(core.state);
        return core.state;
      };
      const item = (type, c = 'bag') => list(core.state, c).find((a) => a.type === type);
      const id = (type, c) => item(type, c).id;
      const count = (s) => s.items.reduce((n, a) => n + a.qty, 0);
      run({ base, go, item, id, core, count });
      results.push({ title, ok: true, error: '', ms: +(performance.now() - start).toFixed(2) });
    } catch (e) {
      results.push({ title, ok: false, error: e.message, ms: +(performance.now() - start).toFixed(2) });
    }
  };
  test('跨容器移动数量守恒', ({ count, base, go, id }) => {
    const key = id('apple');
    const s = go({ op: 'move', id: key, c: 'store' });
    eq(count(s), count(base));
    eq(find(s, key).c, 'store');
  });
  test('交换保持两个实例', ({ go, id, item, base }) => {
    const a = id('wire'),
      b = id('cell');
    const s = go({ op: 'move', id: a, c: 'bag', x: 3, y: 4 });
    eq([item('wire').x, item('cell').x, s.items.length], [3, 2, base.items.length]);
    eq([item('wire').id, item('cell').id], [a, b]);
  });
  test('堆叠上限与余量', ({ go, id, item, core }) => {
    go({ op: 'spawn', type: 'gauze', qty: 9 });
    const stacks = list(core.state, 'bag').filter((a) => a.type === 'gauze');
    eq(
      stacks.map((a) => a.qty),
      [10, 4],
    );
    go({ op: 'move', id: stacks[1].id, c: 'bag', x: item('gauze').x, y: item('gauze').y }, false);
  });
  test('拆分拒绝负数和过量', ({ go, id, item }) => {
    for (const qty of [-2, 0, 5, 8, 1.5]) go({ op: 'split', id: id('gauze'), qty }, false);
    go({ op: 'split', id: id('gauze'), qty: 2 });
    eq(item('gauze').qty, 3);
  });
  test('词条与绑定隔离', ({ base, go, id }) => {
    find(base, id('gauze')).bound = true;
    const s = go({ op: 'spawn', type: 'gauze', qty: 1 });
    eq(list(s, 'bag').filter((a) => a.type === 'gauze').length, 2);
  });
  test('非法装备与属性回滚', ({ base, go, id }) =>
    eq(stats(go({ op: 'move', id: id('med'), c: 'equip', slot: '头部' }, false)), stats(base)));
  test('穿戴和弹药联动', ({ base, go, id }) => {
    const s = go({ op: 'move', id: id('ar'), c: 'equip' });
    check(stats(s).atk !== stats(base).atk, '攻击力未变化');
    eq(gear(go({ op: 'use', id: id('round') }), '主武器').ammo, 30);
  });
  test('背包缩容占用保护', ({ go, id }) => {
    go({ op: 'move', id: id('chip'), c: 'bag', x: 9, y: 6 });
    go({ op: 'move', id: id('day'), c: 'equip' }, false);
  });
  test('购买资金不足原子回滚', ({ go, id, base }) => {
    base.coins = 0;
    go({ op: 'trade', buy: true, lines: [{ id: id('gem', 'shop'), qty: 1 }] }, false);
  });
  test('交易中途失败整单回滚', ({ go, id }) => {
    go(
      {
        op: 'trade',
        buy: false,
        lines: [
          { id: id('gold'), qty: 1 },
          { id: id('pass'), qty: 1 },
        ],
      },
      false,
    );
  });
  test('出售清理快捷栏', ({ go, id }) => {
    const s = go({ op: 'trade', buy: false, lines: [{ id: id('med'), qty: 2 }] });
    eq(s.bar[0], null);
    check(s.coins > 12860, '余额未增加');
  });
  test('所有整理方式守恒', ({ go, count, base }) => {
    for (const sort of ['space', 'name', 'category', 'weight', 'basePrice', 'rarity'])
      for (const rotate of [true, false])
        eq(count(go({ op: 'sort', sort, rotate, c: 'bag' })), count(base));
  });
  test('旋转和越界回滚', ({ go, id, item }) => {
    go({ op: 'move', id: id('knife'), c: 'bag', x: 9, y: 4, r: true });
    eq(item('knife').r, true);
    go({ op: 'move', id: id('knife'), c: 'bag', x: 9, y: 6, r: true }, false);
  });
  test('三种模式往返与溢出', ({ go, count }) => {
    const before = go({ op: 'fill' });
    go({ op: 'mode', mode: 'fixed' });
    const light = go({ op: 'mode', mode: 'weight' });
    check(list(light, 'overflow').length > 0, '缺少溢出物品');
    eq(count(go({ op: 'mode', mode: 'grid' })), count(before));
  });
  test('存档序列化后恢复', ({ go, id }) => {
    const s = go({ op: 'use', id: id('water') });
    eq(restore(JSON.stringify(s), data, recipes), s);
  });
  test('旧版本快捷栏迁移', ({ base }) => {
    base.version = 1;
    base.bar.pop();
    delete base.buffs;
    eq(restore(JSON.stringify(base), data, recipes).bar.length, 8);
  });
  test('损坏存档与重复 ID', ({ base }) => {
    base.items[1].id = base.items[0].id;
    let thrown = false;
    try {
      restore(JSON.stringify(base), data, recipes);
    } catch {
      thrown = true;
    }
    check(thrown, '重复 ID 被接受');
  });
  test('快速重复使用仅扣一次', ({ go, item, id }) => {
    const action = { op: 'use', id: id('gauze') };
    go(action);
    go(action, false);
    eq(item('gauze').qty, 4);
  });
  test('满状态禁止使用', ({ go, base, id }) => {
    base.hero.water = 100;
    go({ op: 'use', id: id('water') }, false);
  });
  test('制作取消原位退还', ({ go, base }) => {
    const w = go({ op: 'craft', type: 'med' });
    eq(list(w, 'work').length, 3);
    const restored = restore(JSON.stringify(w), data, recipes);
    eq(restored.job, w.job);
    const s = go({ op: 'cancel' });
    eq(
      [...s.items].sort((a, b) => a.id - b.id),
      base.items,
    );
  });
  test('制作预演与完成扣料', ({ go, id }) => {
    const w = go({ op: 'craft', type: 'med' });
    go({ op: 'finish' }, false);
    const s = simulate(w, { op: 'finish' }, recipes, w.job.end).s;
    eq(find(s, id('med')).qty, 3);
    eq(list(s, 'bag').find((a) => a.type === 'cloth').qty, 4);
  });
  test('交易版本防重复提交', ({ go, base, id }) => {
    const order = { op: 'trade', buy: true, rev: base.rev, lines: [{ id: id('bar', 'shop'), qty: 2 }] };
    go(order);
    go(order, false);
  });
  test('满背包购买不扣款不减库存', ({ go, id }) => {
    go({ op: 'fill' });
    go({ op: 'trade', buy: true, lines: [{ id: id('ar', 'shop'), qty: 1 }] }, false);
  });
  test('多件入库超容量整批回滚', ({ go }) => {
    go({ op: 'clear', c: 'store' });
    go({ op: 'limits', data: { store: [6, 5], loot: [8, 6], ground: [8, 7] } });
    go({ op: 'batch', from: 'bag', c: 'store' }, false);
  });
  test('背包满时制作不锁材料', ({ go }) => {
    go({ op: 'fill' });
    go({ op: 'craft', type: 'vest' }, false);
  });
  test('制作托管拒绝异常归还数据', ({ go }) => {
    const s = structuredClone(go({ op: 'craft', type: 'med' }));
    Object.values(s.job.home)[0].qty = 9;
    let rejected = false;
    try {
      restore(JSON.stringify(s), data, recipes);
    } catch {
      rejected = true;
    }
    check(rejected, '损坏的托管数据被接受');
  });
  test('制作时快捷引用暂停，取消后恢复', ({ go, id }) => {
    const key = id('cloth');
    go({ op: 'bind', id: key, index: 7 });
    eq(go({ op: 'craft', type: 'med' }).bar[7], null);
    eq(go({ op: 'cancel' }).bar[7], key);
  });
  test('重量限制与耐力联动', ({ go }) => {
    const heavy = stats(go({ op: 'mode', mode: 'weight' }));
    go({ op: 'spawn', type: 'gold', qty: 10 }, false);
    const light = stats(go({ op: 'batch', from: 'bag', c: 'store' }));
    check(heavy.speed < light.speed && heavy.stamina > light.stamina, '负重未改变移速和耐力');
  });
  test('维修与增益到期', ({ go, id }) => {
    const repaired = go({ op: 'use', id: id('kit') });
    eq(gear(repaired, '胸部').dur, 100);
    const buffed = simulate(repaired, { op: 'use', id: id('boost') }, recipes, 101000).s;
    eq(stats(buffed, 101000).atk - stats(buffed, 161000).atk, 15);
  });
  test('满堆叠部分合并与异词条隔离', ({ go, id, base, item }) => {
    const extra = go({ op: 'split', id: id('gauze'), qty: 2 });
    const copy = structuredClone(extra);
    const [a, b] = list(copy, 'bag').filter((i) => i.type === 'gauze');
    a.qty = 9;
    const action = { op: 'move', id: b.id, c: 'bag', x: a.x, y: a.y };
    const merged = simulate(copy, action, recipes).s;
    eq([find(merged, a.id).qty, find(merged, b.id).qty], [10, 1]);
    b.affix = { atk: 1 };
    const swapped = simulate(copy, action, recipes).s;
    eq([find(swapped, a.id).qty, find(swapped, b.id).qty], [9, 2]);
  });
  test('战利品访问和任务绑定限制', ({ go, id }) => {
    go({ op: 'move', id: id('pass'), c: 'ground' }, false);
    go({ op: 'move', id: id('map'), c: 'store' });
    go({ op: 'move', id: id('wing', 'loot'), c: 'bag' }, false);
  });
  test('自定义定义与非法字段', ({ go, base }) => {
    const d = { ...base.db.water, id: 'sample_water' };
    go({ op: 'import', data: { version: 2, items: [{ ...d, width: 0 }] } }, false);
    go({ op: 'import', data: { version: 2, items: [d] } });
    const extended = go({ op: 'spawn', type: d.id, qty: 1 });
    eq(restore(JSON.stringify(extended), data, recipes).db[d.id].name, d.name);
  });
  return results;
}
