import {
  zones,
  dist,
  zone,
  cases,
  gates,
  free,
  visible,
  populate,
  start,
  settle,
  speed,
  add,
  cargo,
  heal,
  reserve,
  meds,
  reload,
  exitAllowed,
  risk,
} from './core.js';
export function enter(cfg, sel, seed, balance, label) {
  const s = start(cfg, sel, seed, balance, label);
  Object.assign(s, {
    ...populate(seed, cfg),
    ground: [],
    cd: 0,
    hit: 0,
    angle: 0,
    noise: 0,
    traces: [],
    marked: [],
    task: null,
    risk: 0,
    hitMark: 0,
  });
  log(s, '进入西岸。按 E 搜索面前的补给箱。');
  return s;
}
export function log(s, msg) {
  s.events.push({ time: +s.time.toFixed(1), msg });
}
export function near(s) {
  const g = gates.find((t) => dist(s.player, t) < 50);
  if (g) return { type: '撤离', g, total: g.id ? 3 : 5, target: g };
  const pick = s.ground.find((t) => dist(s.player, t) < 48 && visible(s.player, t));
  if (pick) return { type: '拾取', target: pick };
  const b = cases
    .filter((t) => !s.opened.includes(t.id) && dist(t, s.player) < 60 && visible(s.player, t))
    .sort((a, b) => dist(a, s.player) - dist(b, s.player))[0];
  if (b) return { type: '搜索', target: b, total: 2.4 };
}
export function pickUp(s, t, k) {
  if (!s.ground.includes(t) || dist(s.player, t) > 48 || !visible(s.player, t)) return false;
  if (!add(s, t.item, k)) {
    log(s, '空间不足，按 Tab 整理背包');
    return false;
  }
  s.ground.splice(s.ground.indexOf(t), 1);
  log(s, '拾取 ' + t.item.name);
  return true;
}
export function discard(s, t) {
  if (!s.bag.includes(t) || s.task) return;
  s.bag.splice(s.bag.indexOf(t), 1);
  s.ground.push({ ...s.player, item: t });
  log(s, '丢下 ' + t.name);
}
export function action(s, key) {
  if (s.result) return;
  if (s.task) {
    if (key === 'e') {
      s.task = null;
      log(s, '中止操作');
    }
    return;
  }
  let t;
  if (key === 'e') {
    t = near(s);
    if (!t) return log(s, '靠近箱子、地面物品或撤离点后再按 E');
    if (t.g && !exitAllowed(s, t.g.id)) return log(s, '东闸还差 ' + (s.cfg.gate - cargo(s)) + ' 货值');
    if (t.type === '拾取') return pickUp(s, t.target);
  } else if (key === 'r') {
    if (!reserve(s) || s.clip === s.kit.mag) return log(s, reserve(s) ? '当前弹匣已满' : '没有备用弹药');
    t = { type: '换弹', total: 1.35 };
  } else if (key === 'h') {
    if (!meds(s) || s.hp >= 100) return log(s, meds(s) ? '生命已满' : '没有急救贴');
    t = { type: '治疗', total: 1.6 };
  }
  if (t) s.task = { ...t, left: t.total };
}
function complete(s, t) {
  s.task = null;
  if (t.type === '撤离') {
    if (!exitAllowed(s, t.g.id)) return log(s, '货值不足，东闸关闭');
    return end(s, '撤离', t.g.id);
  }
  if (t.type === '治疗') {
    heal(s);
    log(s, '使用急救贴，生命 ' + Math.ceil(s.hp));
    return;
  }
  if (t.type === '换弹') {
    reload(s);
    log(s, '完成换弹');
    return;
  }
  const b = t.target,
    item = s.boxes[b.id];
  s.opened.push(b.id);
  if (!item) log(s, zone(b).name + ' · 箱内为空');
  else {
    item.z = b.z;
    if (add(s, item)) log(s, '入包 ' + item.name + '  +' + item.value);
    else {
      s.ground.push({ ...b, item, x: s.player.x, y: s.player.y });
      log(s, item.name + ' 放在脚边，按 Tab 腾出空间');
    }
  }
}
export function end(s, outcome, id = -1) {
  if (s.result) return s.result;
  log(s, outcome + (id >= 0 ? ' · ' + gates[id].name : ''));
  return settle(s, outcome, id);
}
function move(p, x, y) {
  if (free(p.x + x, p.y)) p.x += x;
  if (free(p.x, p.y + y)) p.y += y;
}
function fire(s) {
  if (s.cd > 0 || s.task || s.clip <= 0) return;
  s.clip--;
  s.ammoSpent++;
  s.cd = s.kit.rate;
  s.noise = 0.9;
  const a = s.angle,
    p = s.player,
    vx = Math.cos(a),
    vy = Math.sin(a);
  let d = 0,
    enemy;
  for (; d < 430; d += 5) {
    const x = p.x + vx * d,
      y = p.y + vy * d;
    if (!free(x, y, 1)) break;
    enemy = s.enemies.find((e) => e.hp > 0 && (x - e.x) ** 2 + (y - e.y) ** 2 < 17 ** 2);
    if (enemy) break;
  }
  s.traces.push({ x: p.x, y: p.y, X: p.x + vx * d, Y: p.y + vy * d, left: 0.085 });
  if (enemy) {
    enemy.hp -= s.kit.dmg;
    enemy.alert = 3;
    enemy.last = { ...p };
    s.hitMark = 0.13;
    if (enemy.hp <= 0) {
      s.kills++;
      log(s, '清除巡逻哨 · ' + zones[enemy.z].name);
    }
  }
  if (!s.clip) log(s, reserve(s) ? '弹匣空了，按 R 换弹' : '弹药耗尽，避开巡逻线');
}
function patrol(s, e, dt, run) {
  const z = zones[e.z],
    p = s.player,
    d = dist(p, e);
  e.cool = Math.max(0, e.cool - dt);
  const range = z.sight + (run ? 45 : 0) + (s.noise > 0 ? 105 : 0) + (s.time / s.cfg.limit) * 25;
  const sight = d < range && visible(e, p);
  if (sight) {
    if (e.state === '巡逻') {
      e.cool = 0.87;
      log(s, z.name + ' · 巡逻哨警戒');
    }
    e.alert = 3;
    e.last = { ...p };
  } else e.alert = Math.max(0, e.alert - dt);
  let target, rate;
  if (e.alert > 0) {
    if (sight && d < z.sight * 0.8) {
      e.state = e.cool > 0.48 ? '警戒' : '攻击';
      if (e.cool <= 0) {
        s.traces.push({ x: e.x, y: e.y, X: p.x, Y: p.y, left: 0.14, bad: true });
        e.cool = 0.94;
        s.hit = 0.23;
        s.hp = Math.max(0, s.hp - ((z.damage * s.cfg.power) / 100) * (1 - s.kit.reduction));
      }
      return;
    }
    e.state = '追踪';
    target = e.last;
    rate = 51;
  } else {
    e.state = '巡逻';
    rate = 23;
    const a = s.time * 0.48 + e.phase;
    target = { x: e.home.x + Math.cos(a) * 47, y: e.home.y + Math.sin(a) * 42 };
  }
  const l = Math.max(1, dist(target, e));
  move(e, ((target.x - e.x) / l) * dt * rate, ((target.y - e.y) / l) * dt * rate);
}
export function step(s, input, dt) {
  if (s.result) return;
  s.time += dt;
  if (s.time >= s.cfg.limit) return end(s, '超时');
  s.cd -= dt;
  s.hit -= dt;
  s.hitMark -= dt;
  s.noise -= dt;
  s.traces = s.traces.filter((t) => (t.left -= dt) > 0);
  const p = s.player,
    { x, y, run, shoot } = input,
    l = Math.hypot(x, y) || 1;
  if ((x || y) && s.task && ['搜索', '撤离'].includes(s.task.type)) {
    s.task = null;
    log(s, '移动取消交互');
  }
  const rate = (speed(s) * dt * (run ? 1.62 : 1)) / l;
  move(p, x * rate, y * rate);
  let last = s.path.at(-1);
  if (Math.hypot(last[0] - p.x, last[1] - p.y) > 13) s.path.push([Math.round(p.x), Math.round(p.y)]);
  const z = zone(p).id;
  if (s.marked.at(-1) !== z) {
    s.marked.push(z);
    log(s, '抵达 ' + zones[z].name);
  }
  if (shoot) fire(s);
  let local = 0;
  for (const e of s.enemies)
    if (e.hp > 0) {
      patrol(s, e, dt, run && (x || y));
      if (dist(p, e) < 220) local++;
    }
  s.risk = risk(s, local);
  s.peak = Math.max(s.risk, s.peak);
  if (s.hp <= 0) return end(s, '阵亡');
  if (s.task) {
    if (s.task.type === '搜索') s.search += Math.min(dt, s.task.left);
    if ((s.task.left -= dt) <= 0) complete(s, s.task);
  }
}
