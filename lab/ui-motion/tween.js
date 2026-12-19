export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const round = (t) => Math.round(t * 10000) / 10000;
export const copy = (value) => structuredClone(value);
export const colors = ['#baff35', '#5ddcff', '#c59bff', '#ffc360', '#fa779e', '#6ce6bf'];
export const properties = {
  x: ['位置 X', 0, -1200, 1200, 1],
  y: ['位置 Y', 0, -800, 800, 1],
  sx: ['缩放 X', 1, 0, 6, 0.01],
  sy: ['缩放 Y', 1, 0, 6, 0.01],
  rotation: ['旋转 °', 0, -1080, 1080, 1],
  opacity: ['不透明度', 1, 0, 1, 0.01],
  color: ['颜色', '#baff35'],
  blur: ['模糊', 0, 0, 32, 0.1],
  glow: ['发光', 0.3, 0, 3, 0.01],
  mask: ['遮罩进度', 1, 0, 1, 0.01],
  fill: ['填充量', 1, 0, 1, 0.01],
  value: ['数值', 0, -999999, 999999, 1],
  power: ['粒子强度', 1, 0, 3, 0.05],
};
export const bezierDefaults = [0.25, 0.1, 0.25, 1];
const poly = (t, a, b) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
// Solve x(u) = time first. Control points describe geometry, not uniform time.
export function bezier(t, [x1, y1, x2, y2]) {
  if (t === 0 || t === 1) return t;
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 19; i++) {
    const u = (lo + hi) / 2;
    if (poly(u, x1, x2) < t) lo = u;
    else hi = u;
  }
  return poly((lo + hi) / 2, y1, y2);
}
function bounce(x) {
  const n = 7.5625,
    d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x - 1.5 / d) ** 2 + 0.75;
  if (x < 2.5 / d) return n * (x - 2.25 / d) ** 2 + 0.9375;
  return n * (x - 2.625 / d) ** 2 + 0.984375;
}
export const eases = {
  Linear: (t) => t,
  'Ease In': (t) => bezier(t, [0.42, 0, 1, 1]),
  'Ease Out': (t) => bezier(t, [0, 0, 0.58, 1]),
  'Ease In Out': (t) => bezier(t, [0.42, 0, 0.58, 1]),
  Quad: (t) => 1 - (1 - t) ** 2,
  Cubic: (t) => 1 - (1 - t) ** 3,
  Quart: (t) => 1 - (1 - t) ** 4,
  Sine: (t) => Math.sin((t * Math.PI) / 2),
  Expo: (t) => (t === 1 ? 1 : 1 - 2 ** (-10 * t)),
  Back: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  Elastic: (t) =>
    t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin(((10 * t - 0.75) * Math.PI * 2) / 3) + 1,
  Bounce: bounce,
  'Cubic Bezier': bezier,
};
export const ease = (name, t, points = bezierDefaults) => eases[name](clamp(t), points);
function blend(a, b, x) {
  if (typeof a === 'number') return mix(a, b, x);
  return (
    '#' +
    [1, 3, 5]
      .map((i) =>
        Math.round(clamp(mix(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), x), 0, 255))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
export function sample(keys, t, obj, linear = false) {
  if (t <= keys[0].t) return keys[0].v;
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1],
      b = keys[i];
    if (t < b.t)
      return blend(
        a.v,
        b.v,
        ease(linear ? 'Linear' : a.ease || obj.ease, (t - a.t) / (b.t - a.t), a.points || obj.points),
      );
  }
  return keys.at(-1).v;
}
export function put(keys, t, v, old) {
  t = round(t);
  const key = old || keys.find((k) => Math.abs(k.t - t) < 0.0001) || {};
  const collision = keys.findIndex((k) => k !== key && Math.abs(k.t - t) < 0.0001);
  if (collision >= 0) keys.splice(collision, 1);
  if (!keys.includes(key)) keys.push(key);
  Object.assign(key, { t, v });
  keys.sort((a, b) => a.t - b.t);
  return key;
}
export function layout(project) {
  const { mode, stagger, delay } = project.seq;
  let end = delay;
  const spans = project.objects.map((obj, i) => {
    const marker = project.events.find((e) => e.kind === 'next' && e.target === i);
    const start = round(
      marker
        ? marker.t
        : obj.delay + (mode === 'Sequence' ? end : delay + (mode === 'Stagger' ? i * stagger : 0)),
    );
    const stop = round(start + obj.duration);
    end = Math.max(end, stop);
    return { start, stop };
  });
  return { spans, duration: Math.max(end, ...project.events.map((e) => e.t)) };
}
export const local = (span, t) => round(clamp(t - span.start, 0, span.stop - span.start));
export function evaluate(project, plan, t, mode = 'C', reduced = false) {
  let tweens = 0,
    active = 0;
  const values = project.objects.map((obj, i) => {
    const span = plan.spans[i],
      time = local(span, t);
    const value = { time, progress: clamp(time / obj.duration), live: t >= span.start && t < span.stop };
    for (const [name, [, init, min, max]] of Object.entries(properties)) {
      const keys = obj.tracks[name];
      let v = keys ? sample(keys, time, obj, mode !== 'C' || reduced) : init;
      if (!obj.hidden && keys && value.live && time >= keys[0].t && time < keys.at(-1).t) tweens++;
      if (reduced && ['x', 'y', 'sx', 'sy', 'rotation', 'blur', 'glow'].includes(name)) {
        v = mix(keys ? keys.at(-1).v : init, v, 0.08);
        if (name === 'glow') v = Math.min(0.25, v);
      }
      value[name] = name === 'color' ? v : clamp(v, min, max);
    }
    if (!obj.hidden && value.live) active++;
    return value;
  });
  // Markers with visual output are a pure function of time, including backwards seeks.
  const bursts = [],
    latest = [];
  for (const e of project.events)
    if (e.t <= t) {
      if (e.kind === 'number' && e.t >= (latest[e.target] ?? -1)) {
        latest[e.target] = e.t;
        values[e.target].value = e.amount;
      }
      if (e.kind === 'burst') bursts.push(e);
    }
  return { values, bursts, tweens, active };
}
export function transport(t = 0) {
  return { t, playing: false, dir: 1, pass: 0, first: true };
}
export function seek(clock, t, duration) {
  Object.assign(clock, { t: round(clamp(t, 0, duration)), playing: false, first: false, pass: 0 });
}
export function advance(clock, dt, duration, seq, onEvent) {
  if (!clock.playing) return;
  let remaining = dt * seq.rate;
  while (clock.playing && remaining > 0) {
    const from = clock.t,
      stop = clock.dir > 0 ? duration : 0,
      travel = Math.min(remaining, Math.abs(stop - from));
    clock.t = travel === Math.abs(stop - from) ? stop : from + travel * clock.dir;
    if (clock.dir > 0) onEvent(from, clock.t, clock.first);
    clock.first = false;
    remaining -= travel;
    if (clock.t !== stop) break;
    if (!seq.loop && clock.pass >= seq.repeat) {
      clock.playing = false;
      break;
    }
    clock.pass++;
    if (seq.yoyo) clock.dir *= -1;
    else clock.t = duration - stop;
    clock.first = true;
  }
}
export const states = [
  'Normal',
  'Hover',
  'Pressed',
  'Selected',
  'Disabled',
  'Opening',
  'Opened',
  'Closing',
  'Closed',
];
export function transition(current, input, rules) {
  if (current === 'Disabled' && input !== 'enable') return current;
  return rules.find((r) => r.from === current && r.on === input)?.to || current;
}
