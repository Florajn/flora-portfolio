import {
  W,
  H,
  zones,
  cases,
  gates,
  rng,
  free,
  dist,
  visible,
  populate,
  start,
  pool,
  add,
  heal,
  reload,
  risk,
  cargo,
  speed,
  reserve,
  settle,
  exitAllowed,
  strategies,
  clamp,
} from './core.js';
// 通路按起终点缓存。网格步长 12，四向扩展，碰撞半径与实战一致。
const routes = new Map();
export function route(a, b) {
  const key = [a.x, a.y, b.x, b.y].join(':');
  if (routes.has(key)) return routes.get(key);
  const cols = W / 12,
    addr = (p) => Math.floor(p.y / 12) * cols + Math.floor(p.x / 12);
  const coord = (i) => ({ x: (i % cols) * 12 + 6, y: Math.floor(i / cols) * 12 + 6 });
  const n = (cols * H) / 12,
    prev = new Int32Array(n).fill(-1),
    q = [addr(a)],
    end = addr(b);
  prev[q[0]] = q[0];
  for (let j = 0; j < q.length && prev[end] < 0; j++) {
    const i = q[j];
    for (const k of [i + 1, i - 1, i + cols, i - cols]) {
      if (k < 0 || k >= n || prev[k] >= 0) continue;
      const p = coord(k);
      if (!free(p.x, p.y, 11) && k !== end) continue;
      prev[k] = i;
      q.push(k);
    }
  }
  if (prev[end] === -1) throw Error('地图通路不可达 ' + key);
  const path = [b];
  let j = 0;
  for (let i = end; i !== q[0]; i = prev[i]) if (++j % 4 === 0) path.push(coord(i));
  path.push(a);
  path.reverse();
  const res = { path, length: 12 * j + dist(a, coord(addr(a))) + dist(b, coord(end)), encounters: new Map() };
  routes.set(key, res);
  return res;
}
function duel(s, e, r) {
  const z = zones[e.z],
    gun = s.kit,
    dodge = [0.68, 0.38, 0.12][s.policy];
  if (r() < dodge) {
    s.time += 3.8;
    return;
  }
  let delay = 0.12 + r() * 0.35;
  while (e.hp > 0 && s.hp > 0 && s.time < s.cfg.limit) {
    if (!s.clip && !reserve(s)) {
      s.hp -= ((z.damage * s.cfg.power) / 100) * (1 - gun.reduction) * (1 + r() * 3);
      s.time += 6;
      return;
    }
    let dt = gun.rate;
    if (s.clip === 0) {
      reload(s);
      dt += 1.35;
    }
    s.clip--;
    s.ammoSpent++;
    if (r() < 0.43 + 0.015 * s.policy) e.hp -= gun.dmg;
    delay -= dt;
    s.time += dt;
    while (delay <= 0) {
      delay += 0.69;
      if (r() < 0.78) s.hp -= ((z.damage * s.cfg.power) / 100) * (1 - gun.reduction);
    }
  }
  if (e.hp <= 0) s.kills++;
}
function travel(s, next, r) {
  const data = route(s.player, next);
  s.time += data.length / speed(s);
  let close = 0;
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    const k = e.home.x * 1000 + e.home.y;
    let range = data.encounters.get(k);
    if (range === undefined) {
      range = 999;
      for (const p of data.path) {
        const d = dist(e, p);
        if (d < range && d < zones[e.z].sight && visible(e, p)) range = d;
      }
      data.encounters.set(k, range);
    }
    if (range === 999) continue;
    close++;
    if (r() < clamp(1.05 - (range / zones[e.z].sight) * 0.7 + s.time * 0.0007, 0.1, 1)) duel(s, e, r);
    if (s.hp <= 0 || s.time >= s.cfg.limit) break;
    if (s.hp < [78, 64, 47][s.policy] && heal(s)) s.time += 1.6;
  }
  s.player = next;
  s.peak = Math.max(s.peak, risk(s, close));
}
function pack(s, t) {
  if (add(s, t)) return;
  const old = s.bag.slice();
  const priority = (o) => (o.kind === 'loot' ? o.value / (o.w * o.h) : o.kind === 'med' ? 3300 : 2300);
  for (const o of old.slice().sort((a, b) => priority(a) - priority(b))) {
    if (priority(o) >= priority(t)) break;
    s.bag.splice(s.bag.indexOf(o), 1);
    if (add(s, t)) return;
  }
  s.bag = old;
}
export function trial(cfg, sel, label, seed, policy, before, tables = zones.map((z) => pool(z, cfg))) {
  const r = rng(seed ^ 0x85ebca6b),
    s = start(cfg, sel, seed, before, label, strategies[policy]);
  s.policy = policy;
  const { enemies, boxes } = populate(seed, cfg, tables);
  s.enemies = enemies;
  const left = cases.slice(),
    goal = [5500, 14800, 33000][policy],
    max = [6, 10, 14][policy];
  function nearest() {
    return exitAllowed(s, 1) && dist(s.player, gates[1]) < dist(s.player, gates[0]) ? gates[1] : gates[0];
  }
  for (let j = 0; j < max; j++) {
    if (
      cargo(s) >= goal ||
      s.hp < [57, 37, 20][policy] ||
      s.time + dist(s.player, nearest()) / speed(s) + 10 > cfg.limit
    )
      break;
    let best = -Infinity,
      idx = -1;
    left.forEach((b, i) => {
      const z = zones[b.z],
        score =
          tables[b.z].ev * (0.82 + r() * 0.36) -
          dist(b, s.player) * [6, 6.9, 2.8][policy] -
          (((z.base * [62, 36, 4][policy] * cfg.density) / 100) * cfg.power) / 100 +
          r() * 500;
      if (score > best) {
        best = score;
        idx = i;
      }
    });
    const b = left.splice(idx, 1)[0];
    travel(s, b, r);
    if (s.hp <= 0 || s.time >= cfg.limit) break;
    const t = boxes[b.id];
    if (s.time + 2.4 >= cfg.limit) {
      s.search += cfg.limit - s.time;
      s.time = cfg.limit;
      break;
    }
    s.search += 2.4;
    s.time += 2.4 + 7 + r() * 7;
    s.opened.push(b.id);
    if (t) pack(s, { ...t, z: b.z });
    if (s.clip < 5 && reserve(s)) {
      reload(s);
      s.time += 1.35;
    }
  }
  const g = nearest();
  if (s.hp > 0 && s.time < cfg.limit) {
    travel(s, g, r);
    s.time += g.id ? 3 : 5;
  }
  s.time = Math.min(s.time, cfg.limit);
  return settle(s, s.hp <= 0 ? '阵亡' : s.time >= cfg.limit ? '超时' : '撤离', g.id);
}
export function batch({ cfg, sel, label, seed, policy, n }, progress = () => {}) {
  const results = [],
    tables = zones.map((z) => pool(z, cfg));
  let balance = cfg.fund;
  for (let i = 0; i < n; i++) {
    const row = trial(cfg, sel, label, (seed + Math.imul(i, 2654435761)) >>> 0, policy, balance, tables);
    results.push(row);
    balance = row.bankrupt ? cfg.fund : row.after;
    if (i % 100 === 99) progress(i + 1);
  }
  return results;
}
