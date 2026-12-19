import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeNode,
  layout,
  inspect,
  hit,
  inverse,
  pt,
  pairKey,
  moveNode,
  resizeNode,
  viewport,
  slices,
  atlas,
  intersect,
  sweep,
  resolutions,
} from '../lab/responsive-ui/layout.js';
import { example, orientationPreset } from '../lab/responsive-ui/examples.js';
import { parseProject, hierarchy, csv } from '../lab/responsive-ui/project.js';
const fixture = (...nodes) => ({ ...example(), nodes });
test('跨方向预设仅调整布局，保留安全边距、组件资源、锁定与检测规则', () => {
  for (const id of [0, 1, 2]) {
    const before = example(id);
    const after = orientationPreset(before);
    assert.equal(sweep(after, () => [0, 0]).flatMap((r) => r.issues).length, 0);
    assert.equal(after.nodes.length, before.nodes.length);
    assert.deepEqual(after.pairs, before.pairs);
    assert.deepEqual(after.images, before.images);
    assert.deepEqual(after.insets, before.insets);
    assert.deepEqual(before, example(id));
  }
  const d = example(0);
  const hp = orientationPreset(d, new Set(['prompt'])).nodes.find((n) => n.id === 'prompt');
  assert.equal(hp.h, 78);
});
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.0001, a + ' != ' + b);
const issues = (d) => inspect(d).map((i) => i.type);
test('全部案例和全部预设在三种模式下都能完成布局与序列化', () => {
  for (let i = 0; i < 4; i++) {
    const d = example(i);
    for (const raw of [d, hierarchy(d)]) assert.deepEqual(parseProject(JSON.parse(JSON.stringify(raw))), d);
    assert.equal(sweep(d).length, 13);
    for (const [w, h] of resolutions)
      for (let mode = 0; mode < 3; mode++) {
        const g = layout({ ...d, w, h, mode });
        assert.equal(g.list.length, d.nodes.length);
        for (const e of g.list)
          assert.ok([...e.m, e.w, e.h, ...Object.values(e.rect)].every(Number.isFinite));
      }
  }
});
test('九个锚点与独立轴心分别作用于父级比例坐标和自身尺寸', () => {
  for (const x of [0, 0.5, 1])
    for (const y of [0, 0.5, 1]) {
      const n = makeNode('n', 'Panel', '测试', 9, 14, 100, 80, x, y, { px: 0.2, py: 0.7 });
      const d = fixture(n),
        e = layout(d).list[0];
      near(e.rect.x, 1920 * x + 9 - 20);
      near(e.rect.y, 1080 * y + 14 - 56);
      n.px = 0.7;
      near(layout(d).list[0].x, e.x - 50);
    }
});
test('嵌套、内外边距和双向拉伸随父级尺寸实时重算', () => {
  const p = makeNode('p', 'Panel', '', 12, 15, 400, 250, 0, 0, { padding: [10, 11, 20, 22] });
  const a = makeNode('a', 'Button', '', 0, 0, 50, 60, 0, 0, {
    parent: 'p',
    margin: [2, 3, 4, 5],
    bx: 1,
    by: 1,
    l: 6,
    t: 7,
    r: 8,
    b: 9,
  });
  const d = fixture(p, a);
  assert.deepEqual(layout(d).list[1].rect, { x: 30, y: 36, w: 350, h: 193 });
  p.w += 42;
  p.h += 24;
  const e = layout(d).list[1];
  assert.equal(e.w, 392);
  assert.equal(e.h, 217);
  moveNode(a, 20, -5);
  assert.deepEqual(layout(d).list[1].rect, { x: 50, y: 31, w: 392, h: 217 });
  a.by = 0;
  assert.equal(layout(d).list[1].h, 60);
  a.bx = 0;
  a.by = 1;
  assert.equal(layout(d).list[1].w, 50);
});
test('父级旋转缩放、子级逆矩阵命中及对角缩放固定点', () => {
  const p = makeNode('p', 'Panel', '', 0, 0, 600, 500, 0.5, 0.5, { angle: 40, sx: 1.5, sy: 0.6 });
  const a = makeNode('a', 'Button', '', 10, 22, 90, 40, 0.5, 0.5, { parent: 'p', angle: -30 });
  const d = fixture(p, a),
    g = layout(d),
    e = g.list[1],
    q = pt(e.m, 40, 20),
    v = pt(inverse(e.m), ...q);
  near(v[0], 40);
  near(v[1], 20);
  assert.equal(hit(g, ...q).n.id, 'a');
  const corner = pt(e.m, 0, 0);
  resizeNode(e, 20, 10, 1, 1);
  const z = layout(d).list[1];
  assert.equal(z.w, 110);
  assert.equal(z.h, 50);
  const fixed = pt(z.m, 0, 0);
  near(corner[0], fixed[0]);
  near(corner[1], fixed[1]);
  p.locked = true;
  assert.equal(hit(layout(d), ...q), undefined);
});
test('恒定像素、宽高权重、Fit、Fill、DPR 和真实输入 DPI', () => {
  const d = { ...example(), w: 3840, h: 1080 };
  [2, 1, Math.sqrt(2), 1, 2].forEach((k, fit) => near(viewport({ ...d, fit }).scale, k));
  near(viewport({ ...d, match: 0.25 }).scale, 2 ** 0.75);
  d.dpr = 2;
  d.policy = 0;
  assert.equal(viewport(d).lw, 1920);
  assert.equal(viewport(d).s, 2);
  d.policy = 2;
  assert.throws(() => viewport(d), /DPI/);
  d.dpi = 288;
  assert.equal(viewport(d).s, 3);
});
test('三种布局坐标与安全区绑定', () => {
  const n = makeNode('n', 'Button', '', -20, 0, 100, 64, 1, 0);
  const d = { ...fixture(n), w: 2400, device: 7, insets: [100, 40, 60, 0] };
  assert.equal(layout({ ...d, mode: 0 }).list[0].x, 1800);
  assert.equal(layout({ ...d, mode: 1 }).list[0].rect.x, 2040);
  d.fit = 1;
  assert.deepEqual(layout(d).list[0].rect, { x: 2220, y: 40, w: 100, h: 64 });
  n.safe = false;
  assert.ok(issues(d).includes('控件超出安全区域'));
  for (let device = 0; device < 8; device++) assert.ok(layout({ ...d, device }).safe.h > 0);
});
test('横向、纵向、网格、遮罩与滚动裁切', () => {
  const p = makeNode('p', 'Horizontal Layout', '', 0, 0, 300, 220, 0, 0, { gap: 10, cols: 2 });
  const cc = ['a', 'b', 'c'].map((id) => makeNode(id, 'Text', '', 0, 0, 80, 60, 0, 0, { parent: 'p' }));
  const d = fixture(p, ...cc);
  assert.equal(layout(d).list[3].x, 180);
  p.kind = 'Vertical Layout';
  assert.equal(layout(d).list[3].y, 140);
  p.kind = 'Grid';
  const e = layout(d).list[3];
  assert.equal(e.y, 70);
  assert.equal(e.w, 145);
  p.kind = 'Mask';
  cc[2].y = 201;
  assert.equal(layout(d).list[3].visible.h, 19);
  p.kind = 'Scroll View';
  p.scroll = 200;
  const g = layout(d);
  assert.equal(g.list[0].limit, 41);
  assert.equal(g.list[3].visible.h, 60);
});
test('九项检测、预期重叠和 CSV 均来自布局', () => {
  const a = makeNode('a', 'Button', 'A', 0, 0, 30, 30, 0, 0),
    b = makeNode('b', 'Image', 'B', 4, 5, 150, 60, 0, 0, { aspect: 1 });
  const d = { ...fixture(a, b), device: 7, insets: [50, 10, 0, 0] };
  assert.ok(!issues(d).includes('控件超出安全区域'));
  a.safe = b.safe = false;
  assert.deepEqual(
    new Set(issues(d)),
    new Set(['点击区域过小', '图片异常拉伸', '非预期控件重叠', '控件超出安全区域']),
  );
  d.pairs.push(pairKey('b', 'a'));
  assert.ok(!issues(d).includes('非预期控件重叠'));
  a.x = -400;
  assert.ok(issues(d).includes('关键按钮不可见'));
  assert.ok(issues(d).includes('控件超出屏幕'));
  a.text = 'Long text';
  assert.ok(issues(d).includes('文本溢出'));
  a.x = 0;
  a.kind = 'Scroll View';
  b.parent = 'a';
  assert.ok(issues(d).includes('滚动区域裁切异常'));
  a.kind = 'Horizontal Layout';
  assert.ok(issues(d).includes('布局容器溢出'));
  assert.match(csv(sweep(d), d), /布局容器溢出/);
});
test('九宫格的四角固定，目标过小时无负尺寸；图集有真实边距且区域不相交', () => {
  for (const [w, h] of [
    [590, 124],
    [18, 19],
  ]) {
    const parts = slices(96, 96, w, h, [14, 20, 15, 18]);
    near(
      parts.reduce((n, p) => n + p[6] * p[7], 0),
      w * h,
    );
    if (w === 590) {
      assert.equal(parts.length, 9);
      assert.deepEqual(parts[0], [0, 0, 14, 20, 0, 0, 14, 20]);
    }
  }
  const pack = atlas(
    [
      { w: 100, h: 80 },
      { w: 100, h: 70 },
      { w: 40, h: 50 },
    ],
    5,
    160,
  );
  near(pack.usage, 17000 / (pack.width * pack.height));
  for (const i of pack.sprites) {
    assert.ok(i.x >= 5 && i.y >= 5 && i.x + i.w + 5 <= pack.width && i.y + i.h + 5 <= pack.height);
    for (const j of pack.sprites)
      if (i !== j) {
        const r = intersect(i, j);
        assert.equal(r.w * r.h, 0);
      }
  }
});
test('拒绝循环、非法节点、错误 DPI 与外部图片', () => {
  const d = example();
  d.nodes[0].parent = 'hp';
  assert.throws(() => parseProject(d));
  assert.throws(() => parseProject({ ...example(), policy: 2 }));
  assert.throws(() =>
    parseProject({ ...example(), images: { png_test: { src: 'https://invalid.invalid/' } } }),
  );
  const bad = example();
  bad.nodes[0].kind = 'Unknown';
  assert.throws(() => parseProject(bad));
});
