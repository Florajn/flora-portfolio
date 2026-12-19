import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../lab/lost-valley/world.js';
import * as S from '../lab/lost-valley/study.js';
import { baseline } from '../lab/lost-valley/baseline.js';

function follow(path, trigger) {
  const p = W.spawn(),
    keys = new Set(['KeyW', 'ShiftLeft']);
  for (const [x, z] of path) {
    let k = 0;
    while (Math.hypot(p.x - x, p.z - z) > 0.16 && W.interaction(p) !== trigger) {
      p.yaw = Math.atan2(x - p.x, p.z - z);
      W.move(p, keys, 1 / 90);
      assert.ok(++k < 1000, 'blocked at ' + p.x + ' ' + p.z);
      assert.equal(W.blocked(p.x, p.z, p.y), false);
    }
    if (W.interaction(p) === trigger) return p;
  }
  assert.fail('missed ' + trigger);
}
test('continuous walking reaches the same tower from both bridges', () => {
  for (const path of [W.west, [...W.west.slice(0, 4), ...W.east.slice(1), ...W.west.slice(-4)]]) {
    const p = follow(path, 'tower');
    assert.ok(Math.hypot(p.x - W.goal[0], p.z - W.goal[1]) <= W.reach);
  }
});
test('cave chest and eastern camp can be reached from spawn', () => {
  follow([...W.west.slice(0, 6), ...W.spur], 'chest');
  follow([...W.west.slice(0, 4), ...W.east.slice(1, 6), ...W.other], 'camp');
});
test('baseline edges stay passable including substeps through bridge entry and slopes', () => {
  let total = 0;
  assert.deepEqual(baseline.path[0], W.start);
  for (let k = 1; k < baseline.path.length; k++) {
    const [x, z] = baseline.path[k - 1],
      [u, v] = baseline.path[k],
      n = Math.ceil(Math.hypot(x - u, z - v) * 8);
    let a = x,
      b = z;
    for (let j = 1; j <= n; j++) {
      const X = x + ((u - x) * j) / n,
        Z = z + ((v - z) * j) / n;
      assert.ok(W.passage(a, b, X, Z));
      total += Math.hypot(a - X, b - Z, W.floor(a, b) - W.floor(X, Z));
      a = X;
      b = Z;
    }
  }
  assert.equal(S.round(total), baseline.length);
  const [x, z] = baseline.path.at(-1);
  assert.equal(W.interaction({ x, z, grounded: true }), 'tower');
});
test('water, obstacles, walls, slopes and bridge rails block movement', () => {
  const p = W.spawn(),
    keys = new Set(['KeyW', 'ShiftLeft']);
  for (const o of W.props.filter((a) =>
    ['tent', 'column', 'rail', 'cave', 'tower', 'chest'].includes(a.type),
  )) {
    assert.ok(W.blocked(o.x, o.z, o.y + 0.1));
  }
  assert.equal(W.passage(0, 1, 0, 0), false);
  assert.equal(W.passage(147, 2, 147.1, 2), false);
  Object.assign(p, { x: -24, z: 0, y: W.floor(-24, 0), yaw: Math.PI / 2 });
  for (let i = 0; i < 120; i++) W.move(p, keys, 1 / 90);
  assert.ok(p.x < -22 && p.x > -23);
  const t = W.trees[0];
  assert.ok(W.blocked(t.x, t.z, t.y));
  assert.ok(!W.lineClear({ x: t.x - 1, y: t.y + 2, z: t.z }, { x: t.x + 1, y: t.y + 2, z: t.z }, 0.05));
});
test('jump, gravity, landing, fall recovery', () => {
  const p = W.spawn(),
    k = new Set();
  W.jump(p);
  W.move(p, k, 0.02);
  assert.ok(!p.grounded);
  const before = p.vy;
  W.jump(p);
  assert.equal(p.vy, before);
  for (let i = 0; i < 100; i++) W.move(p, k, 0.01);
  assert.equal(p.y, W.floor(p.x, p.z));
  assert.ok(p.grounded);
  p.y = -10;
  assert.equal(W.move(p, k, 0.01), -1);
  assert.deepEqual(p, W.spawn());
});
test('stop, reversal, revisits and visibility use hysteresis; completed and unfinished runs differ', () => {
  const p = W.spawn(),
    sess = S.newTrial(S.id(), 1, 'B', S.defaults('B'), true, false, p),
    r = sess.r;
  for (let i = 0; i < 25; i++) sess.tick(p, 0.1, 0, true);
  assert.equal(r.stops.length, 1);
  assert.equal(r.views, 1);
  p.z -= 3;
  sess.tick(p, 0.1, 3, false);
  p.z += 3;
  sess.tick(p, 0.1, 3, true);
  assert.equal(r.turns, 1);
  for (const z of [80, 112]) {
    p.z = z;
    for (let i = 0; i < 14; i++) sess.tick(p, 0.1, 0.2, z === 112);
  }
  assert.equal(r.views, 2);
  assert.equal(r.repeats, 1);
  assert.equal(S.rate(r), null);
  sess.finish(p, true);
  assert.equal(r.dwell, 2.5);
  assert.equal(S.rate(r), (100 * baseline.length) / r.distance);
  assert.equal(S.validate(JSON.parse(JSON.stringify([r]))).length, 1);
  assert.equal(
    S.cohort([
      r,
      { ...r, debug: true, player: S.id() },
      { ...r, order: 2, player: S.id() },
      { ...r, random: false, player: S.id() },
      r,
    ]).length,
    1,
  );
  assert.throws(() => S.validate([{ ...r, points: [['oops']] }]));
});
test('A and B use identical environment, C disables optional cues', () => {
  assert.deepEqual(S.defaults('A'), S.defaults('B'));
  assert.ok(Object.values(S.defaults('C')).every((v) => !v));
  for (let i = 0; i < 100; i++) assert.ok(Object.hasOwn(S.modes, S.randomMode()));
});
