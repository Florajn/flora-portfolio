import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { catalog, make } from '../lab/ui-motion/cases.js';
import {
  ease,
  eases,
  round,
  put,
  layout,
  evaluate,
  advance,
  seek,
  transport,
  transition,
  properties,
} from '../lab/ui-motion/tween.js';
import { bundle, unpack, dotween, validate } from '../lab/ui-motion/io.js';
import { Pool, Meter } from '../lab/ui-motion/effects.js';
import { motionProject } from '../lab/ui-motion/catalog.js';
test('EXP-037 注册到原型栏目，站内链接和静态素材可解析', async () => {
  const src = await readFile(new URL('../game-development.js', import.meta.url), 'utf8');
  assert.match(src, /motionProject/);
  assert.equal(motionProject.category, 'prototype');
  for (const file of ['index.html', 'lab.css', 'body.png', 'lid.png', 'main.js', 'catalog.js'])
    assert.ok((await readFile(new URL('../lab/ui-motion/' + file, import.meta.url))).length);
});
test('全部数学缓动端点与非线性插值', () => {
  for (const name of Object.keys(eases)) {
    assert.equal(Math.abs(round(ease(name, 0))), 0);
    assert.equal(round(ease(name, 1)), 1);
    for (let i = 0; i < 100; i++) assert.ok(Number.isFinite(ease(name, i / 100)));
  }
  assert.ok(ease('Elastic', 0.14) > 1);
  assert.ok(ease('Bounce', 0.56) < ease('Bounce', 0.36));
  assert.ok(ease('Cubic Bezier', 0.5, [0.2, 0.8, 0.3, 1]) > 0.9);
  assert.equal(round(ease('Cubic Bezier', 0.5, [0.3, 0.3, 0.7, 0.7])), 0.5);
});
test('十二个案例，随机访问不积累奖励，每类配置可往返', () => {
  assert.equal(catalog.length, 12);
  catalog.forEach((_, id) => {
    const p = validate(make(id)),
      l = layout(p),
      a = evaluate(p, l, 0),
      b = evaluate(p, l, l.duration);
    assert.notDeepEqual(
      a.values.map((x) => x.value + x.y + x.sx + x.fill + x.opacity + x.glow),
      evaluate(p, l, l.duration * 0.4).values.map((x) => x.value + x.y + x.sx + x.fill + x.opacity + x.glow),
    );
    for (let i = 16; i >= 0; i--) {
      const res = evaluate(p, l, (l.duration * i) / 16);
      for (const obj of res.values)
        for (const key of Object.keys(properties)) if (key !== 'color') assert.ok(Number.isFinite(obj[key]));
    }
    assert.deepEqual(evaluate(p, l, l.duration), b);
    for (const kind of ['preset', 'timeline', 'sequence', 'curve', 'particles'])
      assert.deepEqual(unpack(JSON.parse(JSON.stringify(bundle(p, kind))), make(id), 0), p);
  });
});
test('同时间点替换、拖动排序、属性并行、颜色和线性对照', () => {
  const p = make(0),
    o = p.objects[0],
    ks = (o.tracks.x = []);
  const a = put(ks, 0.1, 0);
  put(ks, 0.5, 100);
  put(ks, 0.5, 160);
  put(ks, 0, 10, a);
  assert.equal(ks.length, 2);
  assert.equal(ks[0].t, 0);
  const linear = evaluate(p, layout(p), 0.25, 'B').values[0],
    curved = evaluate(p, layout(p), 0.25).values[0];
  assert.equal(linear.x, 85);
  assert.notEqual(curved.x, 85);
  assert.match(linear.color, /^#[0-9a-f]{6}$/);
  assert.notEqual(linear.sx, 1);
});
test('顺序、并行、交错和事件触发编排', () => {
  const p = make(3);
  assert.equal(layout(p).duration, 2.5);
  p.seq.mode = 'Sequence';
  assert.equal(layout(p).spans[1].start, 2.5);
  p.seq.mode = 'Stagger';
  p.seq.stagger = 0.45;
  assert.equal(layout(p).spans[1].start, 0.45);
  p.events.push({ kind: 'next', t: 1, target: 1 }, { kind: 'number', t: 0.5, target: 3, amount: 799 });
  assert.equal(layout(p).spans[1].start, 1);
  assert.equal(evaluate(p, layout(p), 0.9).values[3].value, 799);
  assert.equal(evaluate(p, layout(p), 0.4).values[3].value, 0);
});
test('连续正放、暂停、拖动、倒放、往返以及重复边界', () => {
  const c = transport(),
    q = make(3).seq;
  let hits = 0;
  const step = (dt) =>
    advance(c, dt, 1, q, (a, b, first) => {
      if (a < 0.5 && b >= 0.5) hits++;
      if (first && a === 0) hits++;
    });
  c.playing = true;
  step(0.5);
  step(0.25);
  assert.equal(hits, 2);
  seek(c, 0.5, 1);
  step(0.25);
  assert.equal(c.t, 0.5);
  c.playing = true;
  step(0.5);
  assert.equal(hits, 2);
  c.dir = -1;
  c.playing = true;
  step(1);
  assert.equal(c.t, 0);
  assert.equal(hits, 2);
  q.repeat = 2;
  q.yoyo = true;
  Object.assign(c, transport(), { playing: true });
  step(3);
  assert.equal(c.playing, false);
  assert.equal(c.t, 1);
  assert.equal(hits, 6);
  q.loop = true;
  Object.assign(c, transport(), { playing: true });
  step(3.25);
  assert.equal(c.t, 0.75);
});
test('快速打开、关闭、重新打开与禁用', () => {
  const r = make(1).state.rules;
  let s = 'Closed';
  for (const action of ['open', 'open', 'close', 'open', 'finish', 'open']) s = transition(s, action, r);
  assert.equal(s, 'Opened');
  assert.equal(transition('Disabled', 'click', r), 'Disabled');
  assert.equal(transition('Pressed', 'click', r), 'Selected');
});
test('真实对象池复用与 rAF 采样', () => {
  const p = new Pool(),
    a = p.get(true);
  p.reset();
  assert.equal(p.get(true), a);
  p.reset();
  assert.notEqual(p.get(false), a);
  assert.equal(p.created, 2);
  globalThis.document = { hidden: false };
  const m = new Meter();
  for (let i = 1; i <= 51; i++) m.tick(i * 10);
  assert.equal(m.fps, 100);
  assert.equal(m.ms, 10);
  delete globalThis.document;
});
test('拒绝越界导入、无序关键帧与未知缓动', () => {
  for (const change of [
    (p) => (p.objects[0].ease = '__proto__'),
    (p) => (p.objects[0].tracks.y[0].t = 1),
    (p) => (p.seq.rate = -1),
    (p) => (p.particles.count = 999999),
    (p) => (p.events[0].target = 30),
    (p) => (p.objects[1].icon = '<svg>'),
  ]) {
    const p = make(3);
    change(p);
    assert.throws(() => validate(p));
  }
});
test('代码预览包含实际起点、时长、速率、循环和缓动', () => {
  const p = make(3);
  p.seq.rate = 1.5;
  p.seq.repeat = 3;
  p.seq.yoyo = true;
  p.objects[0].ease = 'Quad';
  const cs = dotween(p);
  assert.match(cs, /DOAnchorPosY\(16f, 0.3f\).SetEase\(Ease.OutQuad/);
  assert.match(cs, /seq.timeScale = 1.5f/);
  assert.match(cs, /SetLoops\(4, LoopType.Yoyo\)/);
});
