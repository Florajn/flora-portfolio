import { clamp, round, properties, colors, put, local } from './tween.js';
import { $, btn, icon, drag, esc } from './ui.js';

export const eventNames = { audio: '音效', burst: '粒子', number: '数值', next: '触发对象' };
export class Timeline {
  constructor(host, editor) {
    this.el = host;
    this.ed = editor;
    this.zoom = 1;
    this.snap = true;
    this.open = new Set();
    host.addEventListener('pointerdown', (e) => this.down(e));
    host.addEventListener('click', (e) => {
      const key = e.target.closest('[data-key],[data-event]');
      if (!key || e.detail !== 0) return;
      const rail = key.closest('[data-rail]');
      if (key.dataset.key) {
        const [prop, j] = key.dataset.key.split('/');
        editor.oi = +rail.dataset.rail;
        editor.prop = prop;
        editor.selected = editor.obj.tracks[prop][j];
        editor.seek(editor.selected.t + editor.plan.spans[editor.oi].start);
      } else {
        editor.selected = editor.p.events[key.dataset.event];
        editor.seek(editor.selected.t);
      }
      editor.tab = 'props';
      editor.refresh();
    });

    new ResizeObserver(() => this.render()).observe(host);
  }
  render() {
    const { el, ed } = this,
      { p, plan, oi, prop } = ed;
    const w = el.clientWidth;
    this.panel = parseInt(getComputedStyle(el).getPropertyValue('--track'));
    this.width = Math.max(185, (w - this.panel - 38) * this.zoom);
    this.unit = this.width / plan.duration;
    const pos = (t) => round(15 + this.unit * t);
    const step =
      [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 30, 60, 120, 180].find((n) => n * this.unit > 60) || 300;
    this.step = step / 5;
    let ticks = '';
    for (let j = 0; j * step <= plan.duration + 0.0001; j++)
      ticks += `<span style="left:${pos(j * step)}px">${+round(j * step)}s</span>`;
    const rail = (id, label, content, cls = '', attr = '') =>
      `<div class="lane ${cls}"><div class="laneLabel">${label}</div><div class="rail" data-rail="${id}" ${attr}>${content}</div></div>`;
    const ruler = rail(
      'ruler',
      '<span class="dim">图层 / 属性</span><span class="dim mono">60 fps</span>',
      ticks,
      'ruler',
    );
    const lanes = p.objects
      .map((o, i) => {
        const { start, stop } = plan.spans[i];
        const expanded = this.open.has(i);
        const track = (name, keys) => {
          const unique = new Set();
          return (
            `<i class="clip" style="left:${pos(start)}px;width:${(stop - start) * this.unit}px"></i>` +
            keys
              .map(([k, n, j]) => {
                if (unique.has(k.t)) return '';
                unique.add(k.t);
                return `<button class="key ${ed.selected === k ? 'chosen' : ''}" style="left:${pos(start + k.t)}px" title="${properties[n][0]} · ${round(start + k.t)}s · ${k.v}" data-key="${n}/${j}"></button>`;
              })
              .join('')
          );
        };
        const entries = Object.entries(o.tracks).sort(([a], [b]) => (a === prop ? -1 : b === prop ? 1 : 0));
        const mapKeys = ([n, ks]) => ks.map((k, j) => [k, n, j]);
        const label =
          btn('expand' + i, expanded ? 'ChevronDown' : 'ChevronRight', '展开或折叠属性') +
          `<button class="objButton" data-act="object${i}">${icon(o.icon, 14)}${esc(o.name)}</button>` +
          btn('visible' + i, o.hidden ? 'EyeOff' : 'Eye', '显示或隐藏对象');
        return (
          `<div style="--trackColor:${colors[i % colors.length]}">` +
          rail(i, label, track('', entries.flatMap(mapKeys)), i === oi ? 'focused' : '') +
          (expanded
            ? entries
                .map(([n, ks]) =>
                  rail(
                    i,
                    `<button class="trackName" data-act="prop${i}/${n}">${properties[n][0]}</button>` +
                      btn('key' + i + '/' + n, 'DiamondPlus', '在播放头添加关键帧'),
                    track(n, mapKeys([n, ks])),
                    (i === oi && prop === n ? 'focused ' : '') + 'sub',
                    `data-prop="${n}"`,
                  ),
                )
                .join('')
            : '') +
          '</div>'
        );
      })
      .join('');
    const lines = [];
    const offsets = p.events.map((e) => {
      const x = pos(e.t);
      let j = 0;
      while (lines[j]?.some((v) => Math.abs(v - x) < 17)) j++;
      (lines[j] ??= []).push(x);
      return j;
    });
    const events = rail(
      'events',
      '<span>' + icon('Flag', 14) + '事件轨道</span>' + btn('event', 'Plus', '新建事件'),
      p.events
        .map(
          (e, i) =>
            `<button class="flag ${ed.selected === e ? 'chosen' : ''}" data-event="${i}" title="${eventNames[e.kind]} · ${e.t}s" style="left:${pos(e.t)}px;top:${((offsets[i] + 0.5) / lines.length) * 100}%">${icon(e.kind === 'audio' ? 'Volume2' : e.kind === 'burst' ? 'Sparkles' : e.kind === 'next' ? 'Play' : 'Flag', 13)}</button>`,
        )
        .join(''),
      'events',
    );
    const x = el.scrollLeft,
      y = el.scrollTop;
    el.innerHTML = `<div class="sheet" style="width:${this.panel + this.width + 32}px;--minor:${this.step * this.unit}px;--major:${step * this.unit}px">${ruler}${lanes}${events}<div class="head"></div></div>`;
    if (lines.length > 1) el.querySelector('.events').style.height = lines.length * 21 + 'px';
    el.scrollLeft = x;
    el.scrollTop = y;
    this.update();
  }
  update() {
    const h = this.el.querySelector('.head');
    if (!h) return;
    const x = this.panel + 15 + this.ed.clock.t * this.unit;
    h.style.left = x + 'px';
    if (
      this.ed.clock.playing &&
      this.zoom > 1 &&
      (x - this.el.scrollLeft > this.el.clientWidth - 8 || x - this.el.scrollLeft < this.panel)
    )
      this.el.scrollLeft = x - this.panel - 25;
  }
  time(e) {
    const raw =
      (e.clientX - this.el.getBoundingClientRect().left + this.el.scrollLeft - this.panel - 15) / this.unit;
    return round(this.snap && !e.altKey ? Math.round(raw / this.step) * this.step : raw);
  }
  seek(e) {
    this.ed.seek(this.time(e));
  }
  down(e) {
    const rail = e.target.closest('[data-rail]');
    if (!rail || e.button !== 0) return;
    const ed = this.ed,
      { p, plan } = ed;
    const b = e.target.closest('button');
    const i = +rail.dataset.rail;
    if (!b) {
      const last = this.tap,
        now = e.timeStamp;
      const track = rail.dataset.rail + '/' + rail.dataset.prop;
      const double =
        last && last.track === track && now - last.time < 350 && Math.abs(e.clientX - last.x) < 5;
      this.tap = double ? null : { track, time: now, x: e.clientX };
      if (Number.isInteger(i)) {
        ed.oi = i;
        ed.prop = rail.dataset.prop || ed.prop;
      }
      ed.selected = null;
      this.seek(e);
      ed.inspector();
      if (double && rail.dataset.rail === 'events') return ed.action('event');
      if (double && rail.dataset.prop) return ed.key(rail.dataset.prop);
      drag(
        e,
        (v) => {
          this.tap = null;
          this.seek(v);
        },
        () => ed.refresh(),
      );
      return;
    }
    let start = 0,
      keys,
      mark;
    if (b.dataset.event != null) mark = p.events[+b.dataset.event];
    else {
      const [name, j] = b.dataset.key.split('/');
      ed.oi = i;
      ed.prop = name;
      keys = p.objects[i].tracks[name];
      mark = keys[j];
      start = plan.spans[i].start;
    }
    ed.selected = mark;
    ed.tab = 'props';
    $('#fields').scrollTop = 0;
    ed.seek(mark.t + start);
    ed.refresh();
    let moved = false;
    drag(
      e,
      (v) => {
        if (!moved && Math.abs(v.clientX - e.clientX) < 3) return;
        if (!moved) ed.remember();
        moved = true;
        const t = round(clamp(this.time(v) - start, 0, keys ? p.objects[i].duration : plan.duration));
        // Preserve neighbouring keys during a drag, merge only on drop.
        mark.t = t;
        if (keys) keys.sort((a, b) => a.t - b.t);
        ed.seek(t + start);
        this.render();
      },
      () => {
        if (moved && keys) put(keys, mark.t, mark.v, mark);
        ed.refresh();
      },
    );
  }
}
