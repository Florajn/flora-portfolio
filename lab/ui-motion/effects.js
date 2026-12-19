import { clamp } from './tween.js';
export const tau = 2 * Math.PI;
export function rand(i) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
export function star(c, x, y, r, n = 4, inner = 0.29) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n - Math.PI / 2,
      l = i % 2 ? inner * r : r;
    c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
  }
  c.closePath();
  c.fill();
}
export function halo(c, x, y, r, color, alpha = 1) {
  c.save();
  c.globalAlpha *= clamp(alpha);
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}
export class Pool {
  items = [];
  used = 0;
  created = 0;
  reset() {
    this.used = 0;
  }
  get(reuse) {
    const index = this.used++;
    if (reuse && this.items[index]) return this.items[index];
    const item = { x: 0, y: 0, r: 0, rotation: 0, fade: 0, type: 0 };
    this.created++;
    if (reuse) this.items[index] = item;
    return item;
  }
}
export class Effects {
  particles = new Pool();
  stress = new Pool();
  begin() {
    this.particles.reset();
    this.stress.reset();
  }
  emit(c, age, x, y, cfg, power, seed = 0) {
    const { count, rate, life, speed, gravity, spread, color, size, alpha, blend, type, pool } = cfg;
    if (age < 0 || age > life + (count * 3) / rate) return;
    c.save();
    c.globalCompositeOperation = blend;
    c.strokeStyle = c.fillStyle = color;
    const n = Math.min(2400, Math.round(count * power));
    const start = Math.max(0, Math.ceil((age - life) * rate));
    const stop = Math.min(n, Math.floor(age * rate) + 1);
    for (let i = start; i < stop && this.particles.used < 4000; i++) {
      const t = age - i / rate,
        k = i * 9 + seed + 1;
      const angle = ((rand(k) - 0.5) * spread * Math.PI) / 180,
        v = speed * (0.5 + rand(k + 1));
      const a = this.particles.get(pool);
      a.type = type;
      a.x = x + Math.sin(angle) * v * t;
      a.y = y - Math.cos(angle) * v * t + 0.5 * gravity * t * t;
      a.rotation = rand(k + 2) * tau + 3 * t;
      a.fade = 1 - t / life;
      a.r = Math.max(0.1, size * (0.5 + rand(k + 3)) * Math.sqrt(clamp(a.fade)));
      const r = a.r;
      c.save();
      c.translate(a.x, a.y);
      c.globalAlpha *= clamp(alpha * a.fade);
      if (![4, 5, 7, 8].includes(type)) c.rotate(a.rotation);
      switch (type) {
        case 0:
          star(c, 0, 0, 1.8 * r);
          break;
        case 1:
          c.beginPath();
          c.ellipse(0, 0, r * 1.6, r, 0, 0, tau);
          c.fill();
          c.strokeStyle = '#fffceb';
          c.stroke();
          break;
        case 2:
          c.beginPath();
          c.arc(0, 0, r * 0.64, 0, tau);
          c.fill();
          break;
        case 3:
          halo(c, 0, 0, r * 6, color, 0.17);
          break;
        case 4:
          c.beginPath();
          c.arc(0, 0, r * 4, 0, tau);
          c.stroke();
          break;
        case 5:
          c.fillRect(-r * 4, -0.6, r * 8, 1.2);
          star(c, 0, 0, r * 2);
          break;
        case 6:
          c.fillRect(-r, -r * 0.42, 2 * r, r * 0.84);
          break;
        case 7:
          c.rotate(angle);
          c.fillRect(-r * 0.25, 0, r * 0.5, r * 5);
          break;
        case 8:
          c.globalAlpha *= 0.3;
          c.fillRect(-r * 0.5, -r * 27, r, r * 27);
          break;
      }
      c.restore();
    }
    c.restore();
  }
  load(c, n, t, pool) {
    if (!n) return;
    for (let i = 0; i < n; i++) {
      const a = this.stress.get(pool);
      a.x = 460 * Math.sin(i * 99 + t * (0.75 + (i % 7) * 0.12));
      a.y = 254 * Math.cos(i * 184 + t * (0.68 + (i % 5) * 0.07));
      a.rotation = t + i;
      a.r = 2 + (i % 6);
      c.save();
      c.translate(a.x, a.y);
      c.rotate(a.rotation);
      c.fillStyle = i % 2 ? '#afff4ea1' : '#7bdeffb5';
      c.fillRect(-a.r, -a.r, a.r * 2, a.r * 2);
      c.restore();
    }
  }
}
// All cues are synthesized from oscillators. Only called from gesture-unlocked playback.
const notes = [
  [780, 420],
  [360, 554, 830],
  [640, 410, 285],
  [659, 830, 988, 1318],
  [1175, 1568],
  [124, 88, 392, 588],
  [392, 494, 587, 784, 988, 1175],
  [156, 112],
];
export class Synth {
  nodes = new Set();
  unlock() {
    if (!window.AudioContext) return false;
    this.ctx ??= new AudioContext();
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return true;
  }
  stop() {
    for (const o of this.nodes) o.stop();
    this.nodes.clear();
  }
  play(id, cfg) {
    if (!this.ctx || !cfg.enabled) return;
    const ctx = this.ctx,
      short = id === 0 || id === 4;
    notes[id].forEach((freq, i) => {
      const o = ctx.createOscillator(),
        g = ctx.createGain();
      const at = ctx.currentTime + cfg.delay + i * (short ? 0.033 : 0.075);
      o.type = id === 7 || id === 5 ? 'triangle' : 'sine';
      o.frequency.value = freq * cfg.pitch;
      g.gain.setValueAtTime(0.00001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.00001, cfg.volume * 0.29), at + 0.009);
      g.gain.exponentialRampToValueAtTime(0.00001, at + (short ? 0.13 : 0.46));
      o.connect(g).connect(ctx.destination);
      o.start(at);
      o.stop(at + 0.5);
      this.nodes.add(o);
      o.onended = () => this.nodes.delete(o);
    });
  }
}
export class Meter {
  fps = null;
  ms = 0;
  lt = null;
  points = [];
  frames = 0;
  last = 0;
  start = 0;
  constructor() {
    if (globalThis.PerformanceObserver?.supportedEntryTypes.includes('longtask')) {
      this.lt = 0;
      this.observer = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) this.lt = Math.max(this.lt, e.duration);
      });
      this.observer.observe({ type: 'longtask' });
    }
  }
  tick(now) {
    if (!this.start || document.hidden || now - this.last > 1000) {
      this.start = now;
      this.frames = 0;
    }
    this.last = now;
    this.frames++;
    if (now - this.start < 500 || this.frames < 5) return false;
    this.ms = (now - this.start) / (this.frames - 1);
    this.fps = 1000 / this.ms;
    this.points.push(this.fps);
    if (this.points.length > 42) this.points.shift();
    this.start = now;
    this.frames = 1;
    return true;
  }
}
