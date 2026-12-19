import {
  layout,
  inspect,
  resolutions,
  round,
  modes,
  pt,
  inverse,
  hit,
  inside,
  clamp,
  moveNode,
  resizeNode,
} from './layout.js';
import { paint, measure } from './paint.js';
import { $, fmt, ratio, ic } from './ui.js';
const lime = '#c8ff00';
export function stage(s) {
  const { d, scene: g } = s,
    root = $('stage'),
    canvas = $('scene'),
    ov = $('overlay'),
    multi = $('multi'),
    W = root.clientWidth,
    H = root.clientHeight;
  if (!g || !W || !H) return;
  const preview = s.view === 1,
    compare = s.view === 2;
  ov.hidden = canvas.hidden = compare;
  multi.hidden = !compare;
  const issues = inspect(d, g, measure);
  $('status').innerHTML =
    '<strong>' +
    ratio(d.w, d.h) +
    '</strong><span>逻辑 <b>' +
    fmt(round(g.lw), round(g.lh)) +
    '</b></span><span>DPR <b>' +
    d.dpr +
    '</b></span><span>缩放 <b>' +
    round(g.scale) +
    '×</b></span><span>安全区 <b>' +
    fmt(g.safe.w, g.safe.h) +
    '</b></span><div class="spacer"></div>' +
    (issues.length
      ? '<button data-act="current" style="color:#ffb958">' +
        ic('triangle-alert', 13) +
        issues.length +
        ' 项</button>'
      : '<span style="color:#b3df88">' + ic('circle-check', 13) + ' 正常</span>');
  if (compare) {
    multi.innerHTML = modes
      .map(
        (t, i) =>
          '<article><b><strong>' + 'ABC'[i] + '</strong>' + t + '</b><canvas></canvas><p></p></article>',
      )
      .join('');
    [...multi.children].forEach((art, i) => {
      const q = { ...d, mode: i },
        v = layout(q);
      mini(art.querySelector('canvas'), q, v, 1050);
      art.querySelector('p').textContent =
        fmt(d.w, d.h) + ' · ' + round(v.scale) + '× · ' + inspect(q, v, measure).length + ' 项问题';
    });
    return;
  }
  const pad = preview ? 0 : W < 550 ? 17 : 38;
  const fit = Math.max(0.01, Math.min((W - pad * 2) / d.w, (H - pad * 2) / d.h));
  const z = s.resizeZoom || fit * s.zoom,
    fw = d.w * z,
    fh = d.h * z,
    x = (W - fw) / 2 + s.pan[0],
    y = (H - fh) / 2 + s.pan[1];
  s.frame = { x, y, z, w: fw, h: fh, handles: [] };
  $('zoom').textContent = Math.round(z * 100) + '%';
  Object.assign(canvas.style, { left: x + 'px', top: y + 'px', width: fw + 'px', height: fh + 'px' });
  const quality = Math.min(1, Math.max(0.25, z * 1.8), 4096 / Math.max(d.w, d.h));
  paint(canvas, d, g, Math.round(d.w * quality), Math.round(d.h * quality));
  const k = window.devicePixelRatio || 1;
  ov.width = W * k;
  ov.height = H * k;
  if (preview) return;
  const c = ov.getContext('2d');
  c.scale(k, k);
  c.font = '10px Consolas, monospace';
  function stroke(a, b, X, Y, col) {
    c.beginPath();
    c.moveTo(a, b);
    c.lineTo(X, Y);
    c.strokeStyle = col;
    c.stroke();
  }
  const pos = (X, Y) => [x + X * z, y + Y * z];
  if (s.grid) {
    for (let i = 0; i < fw; i += Math.max(8, 64 * z)) stroke(x + i, y, x + i, y + fh, '#ffffff38');
    for (let i = 0; i < fh; i += Math.max(8, 64 * z)) stroke(x, y + i, x + fw, y + i, '#ffffff38');
  }
  c.strokeStyle = '#ffffff52';
  c.strokeRect(x - 0.5, y - 0.5, fw + 1, fh + 1);
  if (W > 550) {
    c.fillStyle = '#8a9099';
    c.textAlign = 'center';
    for (let i = 0; i <= d.w; i += Math.max(10, Math.ceil(7 / z / 10) * 10)) {
      let l = x + i * z;
      const major = Math.round(i / Math.max(10, Math.ceil(7 / z / 10) * 10)) % 10 === 0;
      stroke(l, y - 5, l, y - (major ? 13 : 9), '#55585e');
      if (major) c.fillText(i, l, y - 17);
    }
    c.save();
    c.translate(x - 14, y);
    c.rotate(-Math.PI / 2);
    for (let i = 0; i <= d.h; i += Math.max(10, Math.ceil(7 / z / 10) * 10)) {
      let t = -i * z,
        major = Math.round(i / Math.max(10, Math.ceil(7 / z / 10) * 10)) % 10 === 0;
      stroke(t, 9, t, major ? 1 : 5, '#55585e');
      if (major) c.fillText(i, t, -3);
    }
    c.restore();
  }
  if (s.guides) {
    const a = g.safe,
      p = pos(a.x, a.y),
      r = pos(a.x + a.w, a.y + a.h);
    c.save();
    c.fillStyle = '#ff63402d';
    c.beginPath();
    c.rect(x, y, fw, fh);
    c.rect(...p, a.w * z, a.h * z);
    c.fill('evenodd');
    c.strokeStyle = '#c8ff00b0';
    c.setLineDash([5, 5]);
    c.strokeRect(p[0] + 1, p[1] + 1, a.w * z - 2, a.h * z - 2);
    c.restore();
    for (const i of [x, x + fw])
      for (const j of [y, y + fh]) {
        c.lineWidth = 2;
        stroke(i, j, i + (i === x ? 11 : -11), j, lime);
        stroke(i, j, i, j + (j === y ? 11 : -11), lime);
      }
  }
  c.lineWidth = 2;
  for (const a of [x - 5, x + fw + 5]) stroke(a, y + fh / 2 - 15, a, y + fh / 2 + 15, '#b2b5b9');
  for (const b of [y - 5, y + fh + 5]) stroke(x + fw / 2 - 15, b, x + fw / 2 + 15, b, '#b2b5b9');
  c.lineWidth = 1.3;
  for (const id of s.sel) {
    const e = g.byId.get(id);
    if (!e) continue;
    const loc = (hx, hy) => pos(...pt(e.m, (e.w * (hx + 1)) / 2, (e.h * (hy + 1)) / 2));
    const a = loc(-1, -1),
      b = loc(1, -1),
      r = loc(1, 1),
      l = loc(-1, 1);
    c.beginPath();
    for (const t of [a, b, r, l]) c.lineTo(...t);
    c.closePath();
    c.strokeStyle = lime;
    c.stroke();
    if (id !== s.sel.at(-1)) continue;
    for (const hx of [-1, 0, 1])
      for (const hy of [-1, 0, 1])
        if (hx || hy) {
          const [i, j] = loc(hx, hy);
          if (!e.locked) {
            c.fillStyle = lime;
            c.fillRect(i - 3, j - 3, 6, 6);
            c.strokeStyle = '#263800';
            c.strokeRect(i - 3, j - 3, 6, 6);
            s.frame.handles.push({ i, j, hx, hy });
          }
        }
    const [px, py] = pos(...e.pivot);
    for (const anc of e.anchor) {
      const [ax, ay] = pos(...anc);
      c.save();
      c.setLineDash([4, 4]);
      stroke(px, py, ax, ay, '#ffb05b');
      c.restore();
      c.strokeStyle = '#ffad41';
      c.lineWidth = 2;
      c.strokeRect(ax - 6, ay - 6, 12, 12);
    }
    c.beginPath();
    c.arc(px, py, 4.5, 0, Math.PI * 2);
    c.fillStyle = '#151619';
    c.fill();
    c.strokeStyle = '#fff';
    c.stroke();
    const text = fmt(Math.round(e.w), Math.round(e.h)),
      width = text.length * 6.6 + 10;
    const tx = clamp(pos(e.rect.x + e.rect.w / 2, 0)[0], width / 2 + 3, W - width / 2 - 3),
      ty = clamp(Math.min(a[1], b[1]) - 27, 5, H - 25);
    c.fillStyle = lime;
    c.beginPath();
    c.roundRect(tx - width / 2, ty, width, 18, 3);
    c.fill();
    c.textAlign = 'center';
    c.fillStyle = '#101211';
    c.font = 'bold 11px Consolas,monospace';
    c.fillText(text, tx, ty + 13);
  }
}
export function mini(c, d, g = layout(d), max = 360) {
  const k = Math.min(max / d.w, max / d.h);
  paint(c, d, g, Math.max(1, Math.round(d.w * k)), Math.max(1, Math.round(d.h * k)));
}
export function films(s) {
  document.querySelectorAll('[data-res]').forEach((c) => {
    const [w, h] = resolutions[+c.dataset.res];
    mini(c, { ...s.d, w, h });
  });
}
export function movable(s) {
  return s.scene.list.filter((e) => {
    if (!s.sel.includes(e.n.id) || e.locked) return false;
    for (let p = e.parent; p; p = p.parent) if (s.sel.includes(p.n.id)) return false;
    return true;
  });
}
export function shiftWorld(e, dx, dy) {
  const [a, b, c, d] = inverse(e.pm);
  moveNode(e.n, a * dx + c * dy, b * dx + d * dy);
}
export function attachStage(s, { render, record, select, preview, zoom, update }) {
  const ov = $('overlay');
  let drag,
    space = false;
  function point(evt) {
    const r = ov.getBoundingClientRect(),
      a = evt.clientX - r.left,
      b = evt.clientY - r.top,
      { x, y, w, h, z, handles } = s.frame;
    const X = (a - x) / z,
      Y = (b - y) / z;
    const handle = handles.find((p) => Math.hypot(a - p.i, b - p.j) < 7);
    const hx =
      b >= y - 10 && b <= y + h + 10 ? (Math.abs(a - x) < 9 ? -1 : Math.abs(a - x - w) < 9 ? 1 : 0) : 0;
    const hy =
      a >= x - 10 && a <= x + w + 10 ? (Math.abs(b - y) < 9 ? -1 : Math.abs(b - y - h) < 9 ? 1 : 0) : 0;
    const target = inside(s.scene.screen, X, Y) ? hit(s.scene, X, Y) : null;
    return { a, b, X, Y, hx, hy, handle, target };
  }
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !/INPUT|SELECT/.test(e.target.tagName)) space = true;
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') space = false;
  });
  window.addEventListener('blur', () => (space = false));
  ov.onpointerdown = (ev) => {
    if (!s.frame || ev.button === 2) return;
    ev.preventDefault();
    const p = point(ev),
      { a, b, target, handle, hx, hy } = p;
    if (s.view === 1) {
      let scroll = target;
      while (scroll && scroll.n.kind !== 'Scroll View') scroll = scroll.parent;
      if (scroll || target?.n.kind === 'Slider') {
        drag = {
          type: target.n.kind === 'Slider' ? 'slider' : 'scroll',
          a,
          b,
          z: s.frame.z,
          old: structuredClone(s.d),
          primary: target,
          scroll,
        };
        ov.setPointerCapture(ev.pointerId);
      } else preview(target, p);
      return;
    }
    const type = space || s.hand || ev.button === 1 ? 'pan' : handle ? 'size' : hx || hy ? 'frame' : 'move';
    if (type === 'move') {
      if (!target) {
        select('');
        return;
      }
      if (ev.shiftKey || ev.ctrlKey || ev.metaKey) {
        select(target.n.id, true);
        return;
      }
      if (!s.sel.includes(target.n.id)) select(target.n.id);
    }
    drag = {
      type,
      a,
      b,
      hx,
      hy,
      handle,
      z: s.frame.z,
      old: structuredClone(s.d),
      pan: [...s.pan],
      items: movable(s),
      primary: s.scene.byId.get(s.sel.at(-1)),
    };
    ov.setPointerCapture(ev.pointerId);
  };
  ov.onpointermove = (ev) => {
    if (!s.frame) return;
    const p = point(ev);
    if (!drag) {
      const { hx, hy } = p.handle || p;
      ov.style.cursor =
        s.view === 1
          ? p.target
            ? 'pointer'
            : 'default'
          : s.hand || space
            ? 'grab'
            : hx && hy
              ? hx === hy
                ? 'nwse-resize'
                : 'nesw-resize'
              : hx
                ? 'ew-resize'
                : hy
                  ? 'ns-resize'
                  : p.target
                    ? 'move'
                    : 'default';
      return;
    }
    const { type, a, b, hx, hy, handle, z, old, pan, items, primary: e } = drag;
    const dx = (p.a - a) / z,
      dy = (p.b - b) / z;
    if (!drag.moved && Math.hypot(dx * z, dy * z) < 2) return;
    drag.moved = true;
    if (type === 'pan') {
      s.pan = [pan[0] + dx * z, pan[1] + dy * z];
      stage(s);
      return;
    }
    if (type === 'scroll') {
      drag.scroll.n.scroll = clamp(drag.scroll.offset - dy / s.scene.s, 0, drag.scroll.limit);
    } else if (type === 'slider') {
      e.n.value = clamp(Math.round((pt(inverse(e.m), p.X, p.Y)[0] / e.w) * 100), 0, 100);
    } else if (type === 'frame') {
      s.resizeZoom = z;
      s.d.w = clamp(Math.round(old.w + hx * dx * 2), 100, 8192);
      s.d.h = clamp(Math.round(old.h + hy * dy * 2), 100, 8192);
    } else if (type === 'size') {
      Object.assign(
        e.n,
        old.nodes.find((n) => n.id === e.n.id),
      );
      const [a, b, c, d] = inverse(e.m);
      resizeNode(e, dx * a + dy * c, dx * b + dy * d, handle.hx, handle.hy);
    } else {
      const snap = s.snap && !ev.altKey;
      let vx = dx,
        vy = dy;
      if (snap && items.length) {
        const first = items[0],
          step = 8 * s.scene.s;
        const adjust = (v, k, t) => {
          const edge = first.rect[k],
            len = first.rect[t];
          for (const area of [s.scene.safe, s.scene.screen])
            for (const ratio of [0, 0.5, 1]) {
              const delta = area[k] + area[t] * ratio - edge - len * ratio;
              if (Math.abs(v - delta) * z < 5) return delta;
            }
          return Math.round((v + edge) / step) * step - edge;
        };
        vx = adjust(dx, 'x', 'w');
        vy = adjust(dy, 'y', 'h');
      }
      for (const item of items) {
        Object.assign(
          item.n,
          old.nodes.find((n) => n.id === item.n.id),
        );
        shiftWorld(item, vx, vy);
      }
    }
    update(true);
  };
  ov.onlostpointercapture = (ev) => {
    if (!drag) return;
    s.resizeZoom = 0;
    if (!drag.moved && ['scroll', 'slider'].includes(drag.type)) preview(drag.primary, point(ev));
    if (drag.moved && drag.type !== 'pan') {
      record(
        drag.old,
        {
          size: '调整控件尺寸',
          move: '拖动控件',
          frame: '改变画布尺寸',
          slider: '调整滑动条',
          scroll: '滚动视图',
        }[drag.type],
      );
      render();
    }
    drag = null;
  };
  ov.onwheel = (ev) => {
    ev.preventDefault();
    const p = point(ev);
    let el = p.target;
    while (el && el.n.kind !== 'Scroll View') el = el.parent;
    if (el && !ev.ctrlKey) {
      const old = structuredClone(s.d);
      el.n.scroll = clamp(el.offset + ev.deltaY / s.frame.z / s.scene.s, 0, el.limit);
      record(old, '滚动视图');
      update(true);
      if (!s.view) {
        $('tools').querySelector('[data-act="undo"]').disabled = false;
        $('tools').querySelector('[data-act="redo"]').disabled = true;
      }
      return;
    }
    zoom(ev.deltaY < 0 ? 1.12 : 1 / 1.12);
  };
  new ResizeObserver(() => stage(s)).observe($('stage'));
}
