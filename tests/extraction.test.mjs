import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../lab/extraction/core.js';
import * as f from '../lab/extraction/field.js';
import { batch, route } from '../lab/extraction/model.js';
const kit = c.presets[1];
const field = (patch = {}, seed = 314) => f.enter({ ...c.defaults, ...patch }, kit, seed, 100000, '标准');
const advance = (s, n, input = {}) => {
  for (let i = 0; i < Math.round(60 * n); i++) f.step(s, { x: 0, y: 0, ...input }, 1 / 60);
};
const trial = { cfg: c.defaults, sel: kit, seed: 202612, policy: 2, n: 100, label: '标准' };
const goods = (value, z = 2) => ({ w: 2, h: 2, kg: 2, value, name: '测试货物', kind: 'loot', z });
test('可达性、阻挡与射线遮挡', () => {
  for (const t of [...c.cases, ...c.gates, ...c.guards({ ...c.defaults, density: 200 }, c.rng(7))])
    assert.ok(c.free(t.x, t.y));
  for (const t of [...c.cases, ...c.gates]) assert.ok(route(c.spawn, t).length > 0);
  assert.equal(c.visible({ x: 210, y: 180 }, { x: 340, y: 180 }), false);
  const s = field({ density: 0 });
  s.player = { x: 210, y: 180 };
  advance(s, 1, { x: 1, run: true });
  assert.ok(s.player.x <= 225);
});
test('批量和实战使用相同的种子地图，抽样不依赖访问顺序', () => {
  const s = field(),
    map = c.populate(s.seed, s.cfg);
  assert.deepEqual(map.boxes, s.boxes);
  assert.deepEqual(map.enemies, s.enemies);
  assert.ok(c.populate(27, { ...s.cfg, spawn: 0 }).boxes.every((o) => o === null));
  assert.ok(c.populate(27, { ...s.cfg, rare: 0 }).boxes.every((t) => !t || t.r < 3));
});
test('出发前必须负担得起整套装备', () => {
  assert.throws(() => c.start(c.defaults, kit, 64, 0, '标准'), /资产不足/);
  assert.equal(c.equip(kit, c.defaults).cost, 10320);
});
test('背包形状、移位、丢弃与拾取不能复制货物', () => {
  const s = field(),
    a = goods(4321),
    b = goods(552);
  assert.equal(c.add(s, a, 3), false);
  assert.equal(c.add(s, a, 4), true);
  assert.equal(c.add(s, b, 5), false);
  assert.equal(c.add(s, a, 6), true);
  assert.equal(c.add(s, b, 4), true);
  assert.equal(c.add(s, goods(5)), false);
  f.discard(s, b);
  assert.equal(c.cargo(s), 4321);
  const t = s.ground[0];
  assert.ok(f.pickUp(s, t));
  assert.equal(f.pickUp(s, t), false);
  assert.equal(c.cargo(s), 4873);
});
test('按 E 读条，移动打断，第二次搜索不重复入包，南堤零门槛', () => {
  const s = field({ density: 0, spawn: 150 });
  f.action(s, 'e');
  advance(s, 0.6);
  advance(s, 0.1, { x: 1 });
  assert.equal(s.opened.length, 0);
  f.action(s, 'e');
  advance(s, 2.5);
  assert.equal(s.opened.length, 1);
  f.action(s, 'e');
  advance(s, 3);
  assert.equal(s.opened.length, 1);
  advance(s, 4.9, { y: 1 });
  f.action(s, 'e');
  advance(s, 4.9);
  assert.ok(!s.result);
  advance(s, 0.2);
  assert.equal(s.result.outcome, '撤离');
  assert.equal(s.result.fee, 0);
  assert.ok(s.result.sold > 0);
  assert.equal(s.result.after, 100000 - 10320 + s.result.sold + 8580);
});
test('东闸有门槛，手续费只计一次，结算幂等', () => {
  const s = field();
  s.player = { ...c.gates[1] };
  f.action(s, 'e');
  assert.equal(s.task, null);
  c.add(s, goods(18000));
  f.action(s, 'e');
  advance(s, 3.1);
  assert.equal(s.result.fee, 900);
  assert.equal(s.result.net, 18000 + 8580 - 10320 - 900);
  assert.equal(c.settle(s, '阵亡'), s.result);
});
test('受伤、治疗、射击和补弹，预付消耗品不再额外扣费', () => {
  const s = field({ density: 0 });
  s.hp = 25;
  f.action(s, 'h');
  advance(s, 1.7);
  assert.equal(s.hp, 70);
  advance(s, 0.5, { shoot: true });
  assert.ok(s.clip < 20);
  f.action(s, 'r');
  advance(s, 1.5);
  assert.equal(s.clip, 20);
  assert.equal(c.reserve(s) + s.ammoSpent, 40);
  const r = c.settle(s, '撤离', 0);
  assert.equal(r.fee, 0);
  assert.equal(r.recover, Math.floor(6960 + 490 + (320 * c.reserve(s)) / 20));
});
test('敌人由巡逻到警戒、追踪、攻击，阵亡全损', () => {
  const s = field();
  const e = s.enemies[0];
  s.enemies = [e];
  s.player = { x: 1050, y: 100 };
  e.x = 1164;
  e.y = 100;
  advance(s, 0.1);
  assert.equal(e.state, '追踪');
  e.x = 1100;
  advance(s, 0.1);
  assert.equal(e.state, '警戒');
  advance(s, 0.35);
  assert.equal(e.state, '攻击');
  c.add(s, goods(20000));
  advance(s, 34);
  assert.equal(s.result.outcome, '阵亡');
  assert.equal(s.result.net, -10320);
  assert.equal(s.result.after, 89680);
});
test('枪械命中会移除敌人的攻击能力', () => {
  const s = field();
  const e = s.enemies[0];
  e.x = 150;
  e.y = 472;
  advance(s, 0.7, { shoot: true });
  assert.equal(s.kills, 1);
  assert.equal(s.hp, 100);
});
test('时间上限与损失比例，分区收入合计和实际货款一致', () => {
  const s = field({ loss: 55 });
  s.time = 239.9;
  c.add(s, goods(20001));
  advance(s, 0.2);
  assert.equal(s.result.outcome, '超时');
  assert.equal(s.result.sold, 9000);
  assert.equal(c.sum(s.result.zoneSales), s.result.sold);
  assert.equal(s.result.recover, 3861);
});
test('100 局完全复现，改变售价、箱子出货率和敌人强度产生差异', () => {
  const a = batch(trial);
  assert.deepEqual(a, batch(trial));
  const alt = (p) => batch({ ...trial, cfg: { ...c.defaults, ...p } });
  assert.notDeepEqual(a, alt({ sale: 180 }));
  assert.ok(alt({ spawn: 0 }).every((r) => r.goods === 0));
  assert.ok(alt({ power: 0 }).every((r) => r.outcome !== '阵亡'));
  assert.ok(a.some((r) => r.outcome === '阵亡'));
  assert.ok(a.some((r) => r.outcome === '撤离'));
});
test('1000 局破产重开衔接与 10000 局资金逐笔核对', () => {
  const a = batch({ ...trial, n: 1000, cfg: { ...c.defaults, fund: 11000, spawn: 0 } });
  assert.ok(a.some((r) => r.bankrupt === 1));
  for (let i = 1; i < a.length; i++) assert.equal(a[i].before, a[i - 1].bankrupt ? 11000 : a[i - 1].after);
  const b = batch({ ...trial, n: 10000, policy: 1 });
  for (const r of b) {
    assert.equal(r.after - r.before, r.sold + r.recover - r.invest - r.fee);
    assert.equal(c.sum(r.zoneSales), r.sold);
    assert.ok(r.after >= 0 && r.seconds <= 240);
  }
  assert.equal(c.summary(b).n, 10000);
  assert.equal(c.summary([]), null);
});
