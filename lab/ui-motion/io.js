import { make } from './cases.js';
import { properties, layout, eases, states, copy, round } from './tween.js';
import { toast } from './ui.js';
const valid = (ok) => {
  if (!ok) throw Error('配置格式或参数范围不正确');
};
const range = (n, a, b) => valid(Number.isFinite(n) && n >= a && n <= b);
const hex = (s) => valid(typeof s === 'string' && /^#[\da-f]{6}$/i.test(s));
const isEase = (x) => valid(typeof x === 'string' && Object.hasOwn(eases, x));
function points(arr) {
  valid(Array.isArray(arr) && arr.length === 4);
  arr.forEach((x, i) => range(x, i % 2 ? -0.25 : 0, i % 2 ? 1.25 : 1));
}
export function validate(p) {
  valid(Number.isInteger(p.id) && p.id >= 0 && p.id < 12);
  const base = make(p.id);
  const { seq: q, objects, events, particles: f, audio: a, options: b, state: s } = p;
  for (const k of ['seq', 'audio', 'particles', 'options', 'state'])
    for (const [field, val] of Object.entries(base[k])) {
      valid(typeof p[k][field] === typeof val);
    }
  valid(['Parallel', 'Sequence', 'Stagger'].includes(q.mode));
  range(q.rate, 0.1, 4);
  range(q.delay, 0, 20);
  range(q.repeat, 0, 99);
  range(q.stagger, 0.01, 10);
  for (const [k, min, max] of [
    ['count', 1, 800],
    ['rate', 1, 2500],
    ['life', 0.1, 6],
    ['speed', 0, 850],
    ['gravity', -600, 900],
    ['spread', 0, 360],
    ['size', 0.5, 30],
    ['alpha', 0, 1],
    ['type', 0, 8],
  ])
    range(f[k], min, max);
  valid(['screen', 'lighter', 'source-over'].includes(f.blend));
  hex(f.color);
  range(a.volume, 0, 1);
  range(a.pitch, 0.25, 3);
  range(a.delay, 0, 4);
  range(b.coins, 1, 250);
  range(b.bend, -160, 260);
  range(b.batches, 1, 12);
  range(s.duration, 0, 1);
  isEase(s.ease);
  valid(Array.isArray(s.rules) && s.rules.length <= 48);
  for (const r of s.rules)
    valid(
      states.includes(r.from) && states.includes(r.to) && base.state.rules.some((rule) => r.on === rule.on),
    );
  valid(Array.isArray(objects) && objects.length === base.objects.length);
  objects.forEach((o, i) => {
    valid(
      o.icon === base.objects[i].icon &&
        typeof o.name === 'string' &&
        o.name.length < 32 &&
        typeof o.hidden === 'boolean',
    );
    range(o.duration, 0.05, 30);
    range(o.delay, 0, 20);
    points(o.points);
    isEase(o.ease);
    valid(o.tracks && typeof o.tracks === 'object' && !Array.isArray(o.tracks));
    for (const [n, ks] of Object.entries(o.tracks)) {
      valid(Object.hasOwn(properties, n) && Array.isArray(ks) && ks.length && ks.length <= 500);
      let prev = -1;
      for (const k of ks) {
        range(k.t, 0, o.duration);
        valid(k.t > prev);
        prev = k.t;
        if (n === 'color') hex(k.v);
        else range(k.v, properties[n][2], properties[n][3]);
        if (k.ease !== undefined && k.ease !== '') isEase(k.ease);
        if (k.points !== undefined) points(k.points);
      }
    }
  });
  valid(Array.isArray(events) && events.length <= 200);
  for (const e of events) {
    valid(
      ['audio', 'number', 'burst', 'next'].includes(e.kind) &&
        Number.isInteger(e.target) &&
        Number.isInteger(e.sound),
    );
    range(e.target, 0, objects.length - 1);
    range(e.sound, 0, 7);
    range(e.t, 0, 1000);
    range(e.amount, -999999, 999999);
  }
  return p;
}
const prefix = 'flora.motion.1.';
export function storage(key, val) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(val));
    return true;
  } catch {
    toast('本地存储不可用，请导出文件备份');
    return false;
  }
}
export function read(key, fallback) {
  try {
    const result = JSON.parse(localStorage.getItem(prefix + key));
    if (result === null) return fallback;
    if (key === 'current') return validate(result);
    if (key === 'presets') result.forEach((item) => validate(item.p));
    return result;
  } catch {
    return fallback;
  }
}
export function bundle(p, kind, oi = 0) {
  const { id, seq, objects, events, particles } = p,
    { ease, points } = objects[oi];
  const body = {
    preset: p,
    timeline: { id, objects, events, seq },
    sequence: { id, seq, objects, events, options: p.options },
    curve: { ease, points },
    particles,
  };
  return { format: 'flora-motion', version: 1, kind, data: body[kind] };
}
export function unpack(data, p, oi) {
  valid(data.format === 'flora-motion' && data.version === 1);
  const v = data.data;
  let target = copy(p);
  switch (data.kind) {
    case 'preset':
      target = v;
      break;
    case 'curve':
      Object.assign(target.objects[oi], { ease: v.ease, points: v.points });
      break;
    case 'particles':
      target.particles = v;
      break;
    case 'timeline':
    case 'sequence':
      if (v.id !== target.id) target = make(v.id);
      target.objects = v.objects;
      target.seq = v.seq;
      target.events = v.events;
      if (v.options) target.options = v.options;
      break;
    default:
      throw Error('不支持的文件类型');
  }
  return validate(target);
}
export async function loadFile(ed, file) {
  if (!file) return;
  try {
    valid(file.size < 2_000_000);
    const data = JSON.parse(await file.text()),
      p = unpack(data, ed.p, ed.oi),
      index = ed.oi;
    ed.remember();
    ed.load(p);
    if (data.kind === 'curve') {
      ed.oi = index;
      ed.refresh();
    }
    toast('已导入，可撤销');
  } catch {
    toast('导入失败，请检查文件版本、轨道和数值范围');
  }
}
export function download(name, body, type = 'application/json') {
  const a = document.createElement('a');
  a.download = 'FLORA-037-' + name;
  a.href = URL.createObjectURL(body instanceof Blob ? body : new Blob([body], { type }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export function csv(rows) {
  if (!rows.length) return toast('请先完成一次实验');
  const cols = Object.keys(rows[0]);
  const quote = (v) =>
    '"' +
    String(v ?? '')
      .replace(/^[=+@-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  download(
    'data.csv',
    '\ufeff' +
      [cols, ...rows.map((o) => cols.map((k) => o[k]))].map((a) => a.map(quote).join(',')).join('\r\n'),
    'text/csv;charset=utf-8',
  );
}
export function dotween(p) {
  const q = p.seq,
    plan = layout(p);
  const lines = ['// RectTransform[] nodes, CanvasGroup[] groups', 'var seq = DOTween.Sequence();'];
  const f = (v) => round(v) + 'f';
  const map = {
    Linear: 'Linear',
    Quad: 'OutQuad',
    Cubic: 'OutCubic',
    Quart: 'OutQuart',
    Sine: 'OutSine',
    Expo: 'OutExpo',
    Back: 'OutBack',
    Bounce: 'OutBounce',
  };
  p.objects.forEach((obj, i) => {
    if (obj.hidden) return;
    for (const [n, ks] of Object.entries(obj.tracks)) {
      if (!['x', 'y', 'sx', 'sy', 'rotation', 'opacity'].includes(n)) continue;
      const method =
        n === 'opacity'
          ? 'groups[' + i + '].DOFade'
          : 'nodes[' +
            i +
            '].' +
            {
              x: 'DOAnchorPosX',
              y: 'DOAnchorPosY',
              sx: 'DOScaleX',
              sy: 'DOScaleY',
              rotation: 'DOLocalRotate',
            }[n];
      const val = (v) => (n === 'rotation' ? 'new Vector3(0, 0, ' + f(-v) + ')' : f(n === 'y' ? -v : v));
      lines.push('// ' + n + '   initial = ' + val(ks[0].v));
      for (let j = 1; j < ks.length; j++) {
        const a = ks[j - 1],
          b = ks[j],
          name = a.ease || obj.ease,
          time = f(plan.spans[i].start + a.t);
        const set = map[name]
          ? 'Ease.' + map[name]
          : 'new AnimationCurve(' +
            Array.from(
              { length: 25 },
              (_, k) =>
                'new Keyframe(' + f(k / 24) + ', ' + f(eases[name](k / 24, a.points || obj.points)) + ')',
            ).join(', ') +
            ')';
        lines.push(
          'seq.Insert(' +
            time +
            ', ' +
            method +
            '(' +
            val(b.v) +
            ', ' +
            f(b.t - a.t) +
            (n === 'rotation' ? ', RotateMode.FastBeyond360' : '') +
            ').SetEase(' +
            set +
            '));',
        );
      }
    }
  });
  lines.push(
    'if (seq.Duration(false) < ' +
      f(plan.duration) +
      ') seq.AppendInterval(' +
      f(plan.duration) +
      ' - seq.Duration(false));',
    'seq.timeScale = ' + f(q.rate) + ';',
    'seq.SetLoops(' + (q.loop ? -1 : q.repeat + 1) + ', LoopType.' + (q.yoyo ? 'Yoyo' : 'Restart') + ');',
  );
  return lines.join('\n');
}
