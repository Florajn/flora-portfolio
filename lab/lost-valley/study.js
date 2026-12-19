import { nodes, area, clamp } from './world.js';
import { baseline } from './baseline.js';
export const modes = { A: '强引导', B: '弱引导', C: '无额外引导' };
export const cueNames = {
  beacon: '地标强化',
  frame: '视觉框景',
  light: '光照引导',
  road: '道路引导',
  color: '色彩引导',
  sound: '声音引导',
  sign: '环境标识',
};
export const debugNames = {
  fov: '玩家视野',
  sight: '目标可见性',
  nodes: '关卡关键节点',
  route: '设计推荐路线',
  trace: '真实探索轨迹',
  over: '俯视调试视角',
};
export const questions = ['方向清晰度', '迷失感', '探索自由度', '场景沉浸感', '继续探索意愿'];
export const defaults = (m) => Object.fromEntries(Object.keys(cueNames).map((k) => [k, m !== 'C']));
export const id = () =>
  crypto.randomUUID?.() ||
  Array.from(crypto.getRandomValues(new Uint8Array(18)), (v) => v.toString(16).padStart(2, '0')).join('');
export const round = (x) => Number(x.toFixed(3));
export const clock = (s) =>
  [Math.floor(s / 60), Math.floor(s % 60)].map((a) => String(a).padStart(2, '0')).join(':');
export const rate = (r) => (r.done && r.distance > 0 ? (100 * r.shortest) / r.distance : null);
export const label = (r) => (r.debug ? '调试' : r.order > 1 ? '复玩' : r.random ? '随机首玩' : '自选首玩');
export const version = 'valley-1';
export function cohort(records) {
  const seen = new Set();
  return records
    .slice()
    .sort((a, b) => a.date - b.date)
    .filter((r) => {
      if (r.debug || !r.random || r.order !== 1 || seen.has(r.player)) return false;
      seen.add(r.player);
      return true;
    });
}
export function newTrial(player, order, mode, cues, random, debug, p) {
  const r = {
    version,
    id: id(),
    player,
    order,
    date: Date.now(),
    mode,
    cues: { ...cues },
    random,
    debug,
    done: false,
    duration: 0,
    distance: 0,
    shortest: baseline.length,
    visits: [],
    hidden: [],
    side: 0,
    dwell: 0,
    turns: 0,
    repeats: 0,
    views: 0,
    events: [],
    points: [],
    stops: [],
    ratings: null,
    coverage: 0,
  };
  let region = -1,
    candidate = -1,
    since = 0,
    idle = 0,
    seen = false,
    shown = 0,
    absent = 2,
    prior = null,
    lastTurn = -5;
  let px = p.x,
    pz = p.z,
    last = -1,
    rest = null,
    still = false;
  const tiles = new Set();
  function log(msg) {
    r.events.push([round(r.duration), msg]);
  }
  function sample(p, cut = false) {
    r.points.push([round(r.duration), round(p.x), round(p.z), region, +cut, round(p.y)]);
    last = r.duration;
    tiles.add(Math.floor((p.x + 150) / 10) + 30 * Math.floor((p.z + 150) / 10));
    r.coverage = tiles.size;
  }
  function visit(n) {
    if (r.visits.some((v) => v[1] === n)) r.repeats++;
    region = n;
    r.visits.push([round(r.duration), n]);
    log('进入 ' + (n === 5 ? '隐藏区域' : nodes[n][2]));
  }
  function discover(name) {
    if (!r.hidden.includes(name)) {
      r.hidden.push(name);
      log('发现 ' + name);
    }
  }
  visit(0);
  sample(p);
  function tick(p, dt, distance, visible) {
    r.duration += dt;
    if (distance < 0) {
      log('跌落复位');
      sample(p, true);
      prior = null;
      px = p.x;
      pz = p.z;
      idle = 0;
      rest = null;
      return;
    }
    r.distance += distance;
    const n = area(p.x, p.z);
    if (n !== candidate) {
      candidate = n;
      since = r.duration;
    }
    if (n !== region && r.duration - since >= 0.8) visit(n);
    if (n === 5) r.side += dt;
    if (Math.abs(p.x + 84) < 2.9 && p.z < 21.5 && p.z > 12.6) discover('回声洞窟');
    if (Math.hypot(p.x - 84, p.z + 42) < 9) discover('废弃营地');
    if (r.duration - last >= 0.24) sample(p);
    still = distance < 0.18 * dt;
    if (still) {
      idle += dt;
      if (idle >= 2) {
        if (!rest) {
          rest = [round(p.x), round(p.z), 0, round(r.duration - idle)];
          r.stops.push(rest);
          r.dwell += idle - dt;
        }
        rest[2] = round(idle);
        r.dwell += dt;
      }
    } else {
      idle = 0;
      rest = null;
    }
    const dx = p.x - px,
      dz = p.z - pz,
      len = Math.hypot(dx, dz);
    if (len >= 2) {
      const dir = [dx / len, dz / len];
      if (
        prior &&
        prior[0] * dir[0] + prior[1] * dir[1] <= Math.cos((120 * Math.PI) / 180) &&
        r.duration - lastTurn >= 2
      ) {
        r.turns++;
        lastTurn = r.duration;
        log('行进方向反转');
      }
      prior = dir;
      px = p.x;
      pz = p.z;
    }
    if (visible) {
      shown += dt;
      absent = 0;
    } else {
      shown = 0;
      absent += dt;
    }
    if (absent >= 0.6) seen = false;
    if (shown >= 0.35 && !seen) {
      seen = true;
      r.views++;
    }
  }
  function finish(p, done) {
    r.done = done;
    sample(p);
    log(done ? '观测塔已激活' : '提前结束');
    for (const k of ['duration', 'distance', 'dwell', 'side']) r[k] = round(r[k]);
    return r;
  }
  return { r, tick, log, discover, finish };
}
export function randomMode() {
  let a;
  do {
    a = crypto.getRandomValues(new Uint8Array(1))[0];
  } while (a === 255);
  return 'ABC'[a % 3];
}
export function database() {
  const db = new Promise((resolve, reject) => {
    const op = indexedDB.open('flora-valley', 1);
    op.onupgradeneeded = () => op.result.createObjectStore('runs', { keyPath: 'id' });
    op.onsuccess = () => resolve(op.result);
    op.onerror = () => reject(op.error);
  });
  return async function records(rows) {
    const tx = (await db).transaction('runs', rows ? 'readwrite' : 'readonly'),
      store = tx.objectStore('runs');
    for (const r of rows || []) store.put(r);
    const req = store.getAll();
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(req.result.sort((a, b) => b.date - a.date));
      tx.onabort = () => reject(tx.error);
    });
  };
}
const nums = [
  'order',
  'date',
  'distance',
  'duration',
  'shortest',
  'side',
  'dwell',
  'turns',
  'repeats',
  'views',
  'coverage',
];
export function validate(rows) {
  const validId = (v) => typeof v === 'string' && /^[a-f0-9-]{36}$/.test(v);
  const num = (v) => Number.isFinite(v) && v >= 0;
  const list = (a, test) => Array.isArray(a) && a.every(test);
  const row = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
  const text = (v) => typeof v === 'string' && v.length < 260;
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    !rows.every(
      (r) =>
        r?.version === version &&
        validId(r.id) &&
        validId(r.player) &&
        Object.hasOwn(modes, r.mode) &&
        nums.every((k) => num(r[k])) &&
        r.shortest === baseline.length &&
        r.date < 9e15 &&
        ['done', 'random', 'debug'].every((k) => typeof r[k] === 'boolean') &&
        Object.keys(cueNames).every(
          (k) => typeof r.cues?.[k] === 'boolean' && (r.debug || defaults(r.mode)[k] === r.cues[k]),
        ) &&
        list(r.points, (a) => row(a, 6) && Math.abs(a[1]) <= 150 && Math.abs(a[2]) <= 150) &&
        r.points.length &&
        list(r.visits, (a) => row(a, 2) && nodes[a[1]]) &&
        list(r.events, (a) => Array.isArray(a) && num(a[0]) && text(a[1])) &&
        list(r.hidden, text) &&
        list(r.stops, (a) => row(a, 4) && num(a[2])) &&
        (r.ratings === null ||
          (row(r.ratings, 5) && r.ratings.every((v) => Number.isInteger(v) && v >= 1 && v <= 5))),
    )
  )
    throw Error('文件格式或实验版本不匹配');
  return rows;
}
export function download(rows, format) {
  const fields = [
    'id',
    'player',
    'mode',
    'random',
    'debug',
    'done',
    ...nums,
    'efficiency',
    'visits',
    'hidden',
    'ratings',
    'cues',
    'events',
    'points',
    'stops',
  ];
  const quote = (v) =>
    '"' + String(typeof v === 'object' ? JSON.stringify(v) : v).replaceAll('"', '""') + '"';
  const body =
    format === 'json'
      ? JSON.stringify(rows)
      : '\ufeff' +
        [
          fields.join(','),
          ...rows.map((r) =>
            fields
              .map((k) => quote(k === 'efficiency' ? (rate(r) === null ? '' : round(rate(r) / 100)) : r[k]))
              .join(','),
          ),
        ].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([body], { type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8' }),
  );
  a.download = 'FLORA-EXP003-' + new Date().toISOString().slice(0, 10) + '.' + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function ambience() {
  let context,
    gain,
    pan,
    bell,
    next = 0;
  return (p, on) => {
    if (!context) {
      if (!on || !window.AudioContext) return;
      context = new AudioContext();
      const buf = context.createBuffer(1, context.sampleRate * 3, context.sampleRate),
        a = buf.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
      const src = context.createBufferSource(),
        low = context.createBiquadFilter();
      src.buffer = buf;
      src.loop = true;
      low.frequency.value = 1150;
      pan = context.createStereoPanner();
      gain = context.createGain();
      gain.gain.value = 0;
      src.connect(low).connect(pan).connect(gain).connect(context.destination);
      src.start();
      bell = context.createGain();
      bell.connect(context.destination);
    }
    const t = context.currentTime;
    gain.gain.setTargetAtTime(on ? 0.43 * clamp(1 - Math.hypot(p.x + 102, p.z) / 92) ** 2 : 0, t, 0.12);
    pan.pan.value = clamp(((-102 - p.x) * Math.cos(p.yaw) - p.z * Math.sin(p.yaw)) / 49, -1, 1);
    bell.gain.value = on ? 1 : 0;
    if (t < next || !on) return;
    const focus = [
      [-24, 0],
      [48, 0],
      [-21, -49],
      [12, -106],
    ].sort((a, b) => Math.hypot(p.x - a[0], p.z - a[1]) - Math.hypot(p.x - b[0], p.z - b[1]))[0];
    const dx = focus[0] - p.x,
      dz = focus[1] - p.z,
      v = clamp(1 - Math.hypot(dx, dz) / 52);
    if (v > 0)
      for (const [i, hz] of [659, 988, 1318].entries()) {
        const osc = context.createOscillator(),
          g = context.createGain(),
          st = context.createStereoPanner(),
          at = t + i * 0.21;
        st.pan.value = clamp((dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw)) / 26, -1, 1);
        osc.frequency.value = hz;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.046 * v + 0.0001, at + 0.034);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 2);
        osc.connect(g).connect(st).connect(bell);
        osc.start(at);
        osc.stop(at + 2.1);
      }
    next = t + 4.7;
  };
}
