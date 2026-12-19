// Pure layout engine. All output matrices map local units to physical screen pixels.
export const resolutions = [
  [1136, 640],
  [1280, 720],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
  [1024, 768],
  [2400, 1080],
  [2560, 1080],
  [3440, 1440],
  [720, 1280],
  [1080, 1920],
  [1080, 2400],
  [1170, 2532],
];
export const modes = ['固定坐标', '统一比例缩放', 'Anchor 响应式'];
export const policies = ['Constant Pixel Size', 'Scale With Screen Size', 'Constant Physical Size'];
export const fits = ['Match Width', 'Match Height', 'Match Width Or Height', 'Fit', 'Fill'];
export const devices = [
  '无安全边距',
  '刘海屏',
  '挖孔屏',
  '圆角屏幕',
  '底部手势',
  '平板设备',
  '超宽显示器',
  '自定义',
];
export const kinds = [
  'Panel',
  'Image',
  'Text',
  'Button',
  'Toggle',
  'Slider',
  'Progress Bar',
  'Scroll View',
  'Grid',
  'Horizontal Layout',
  'Vertical Layout',
  'Mask',
];
export const flow = (n) => kinds.slice(8, 11).includes(n?.kind);
export const mask = (n) => ['Scroll View', 'Mask'].includes(n?.kind);
export const interactive = (n) => ['Button', 'Slider', 'Toggle'].includes(n.kind);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const round = (v) => Math.round(v * 100) / 100;
export const box = (x, y, w, h) => ({ x, y, w, h });
export const pad = (r, [l, t, bx, by]) =>
  box(r.x + l, r.y + t, Math.max(0, r.w - l - bx), Math.max(0, r.h - t - by));
export const intersect = (a, b) =>
  box(
    Math.max(a.x, b.x),
    Math.max(a.y, b.y),
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)),
    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)),
  );
export const outside = (a, b) =>
  a.x < b.x - 0.1 || a.y < b.y - 0.1 || a.x + a.w > b.x + b.w + 0.1 || a.y + a.h > b.y + b.h + 0.1;
export const inside = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
export const mul = ([a, b, c, d, e, f], [A, B, C, D, E, F]) => [
  a * A + c * B,
  b * A + d * B,
  a * C + c * D,
  b * C + d * D,
  a * E + c * F + e,
  b * E + d * F + f,
];
export const shift = (x, y) => [1, 0, 0, 1, x, y];
export const pt = ([a, b, c, d, e, f], x, y) => [a * x + c * y + e, b * x + d * y + f];
export function inverse([a, b, c, d, e, f]) {
  const z = a * d - b * c;
  return [d, -b, -c, a, c * f - d * e, b * e - a * f].map((v) => v / z);
}
export function bounds(m, { x, y, w, h }) {
  const p = [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ].map((a) => pt(m, ...a)),
    xs = p.map((t) => t[0]),
    ys = p.map((t) => t[1]);
  const l = Math.min(...xs),
    t = Math.min(...ys);
  return box(l, t, Math.max(...xs) - l, Math.max(...ys) - t);
}
export function insets(d) {
  const { w, h, device } = d,
    k = Math.min(w, h) / 1080;
  const raw =
    device === 7
      ? d.insets
      : [
          [0, 0, 0, 0],
          w > h ? [92, 24, 50, 48] : [24, 100, 24, 52],
          w > h ? [80, 0, 0, 32] : [0, 82, 0, 32],
          [38, 38, 38, 38],
          [0, 0, 0, 58],
          [40, 42, 40, 50],
          [Math.max(0, (w - (h * 16) / 9) / 2 / k), 0, Math.max(0, (w - (h * 16) / 9) / 2 / k), 0],
        ][device].map((v) => Math.round(v * k));
  let [l, t, r, b] = raw.map((x) => Math.max(0, x));
  l = Math.min(w - 1, l);
  t = Math.min(h - 1, t);
  return [l, t, Math.min(r, w - l - 1), Math.min(b, h - t - 1)];
}
export function viewport(d) {
  const { w, h, dpr, rw, rh, mode, dpi } = d,
    lw = w / dpr,
    lh = h / dpr,
    a = lw / rw,
    b = lh / rh;
  let scale = 1,
    ox = 0,
    oy = 0;
  if (mode === 1) {
    scale = Math.min(a, b);
    ox = (lw - rw * scale) / 2;
    oy = (lh - rh * scale) / 2;
  }
  if (mode === 2) {
    if (d.policy === 1)
      scale = [a, b, a ** (1 - d.match) * b ** d.match, Math.min(a, b), Math.max(a, b)][d.fit];
    if (d.policy === 2) {
      if (!Number.isFinite(dpi) || dpi <= 0) throw new Error('物理尺寸模拟需要输入有效的设备 DPI');
      scale = dpi / (96 * dpr);
    }
  }
  const s = scale * dpr,
    screen = box(0, 0, w, h),
    safe = pad(screen, insets(d)),
    m = [s, 0, 0, s, ox * dpr, oy * dpr];
  return {
    screen,
    safe,
    m,
    s,
    scale,
    lw,
    lh,
    root: box(0, 0, mode === 2 ? w / s : rw, mode === 2 ? h / s : rh),
  };
}
export function makeNode(id, kind, name, x = 0, y = 0, w = 200, h = 72, ax = 0.5, ay = 0.5, extra = {}) {
  return {
    id,
    kind,
    name,
    parent: '',
    x,
    y,
    w,
    h,
    ax,
    ay,
    bx: ax,
    by: ay,
    px: ax,
    py: ay,
    l: 0,
    r: 0,
    t: 0,
    b: 0,
    angle: 0,
    sx: 1,
    sy: 1,
    padding: [0, 0, 0, 0],
    margin: [0, 0, 0, 0],
    safe: true,
    hidden: false,
    locked: false,
    important: kind === 'Button',
    overlap: false,
    gap: 12,
    cols: 3,
    scroll: 0,
    text: '',
    size: 32,
    color: '#ffffff',
    fill: '#243743',
    value: kind === 'Button' ? 0 : 75,
    skin: '',
    image: '',
    slice: false,
    borders: [24, 24, 24, 24],
    opacity: 1,
    ...extra,
  };
}
export function children(nodes, parent = '') {
  return nodes.filter((n) => n.parent === parent);
}
export function descendants(nodes, id) {
  return children(nodes, id).flatMap((n) => [n, ...descendants(nodes, n.id)]);
}
export function layout(d) {
  const view = viewport(d),
    list = [],
    byId = new Map(),
    groups = new Map();
  for (const n of d.nodes) {
    if (!groups.has(n.parent)) groups.set(n.parent, []);
    groups.get(n.parent).push(n);
  }
  function walk(parent, pm, area, clip, scrollParent) {
    const siblings = groups.get(parent?.n.id || '') || [],
      pn = parent?.n;
    const scrolling = pn?.kind === 'Scroll View',
      auto = flow(pn);
    let cx = 0,
      cy = 0,
      maxH = 0,
      i = 0,
      extent = 0;
    // Measure scrollable children before applying the scroll offset.
    const items = siblings.map((n) => {
      let base = area;
      if (n.safe && d.mode === 2) base = intersect(area, bounds(inverse(pm), view.safe));
      const [ml, mt, mr, mb] = n.margin;
      base = pad(base, n.margin);
      const dx = n.bx - n.ax,
        dy = n.by - n.ay;
      const u = base.x + n.ax * base.w,
        v = base.y + n.ay * base.h;
      let w = dx ? Math.max(0, base.w * dx - n.l - n.r) : n.w,
        h = dy ? Math.max(0, base.h * dy - n.t - n.b) : n.h;
      let x = u + (dx ? n.l : n.x - n.px * w),
        y = v + (dy ? n.t : n.y - n.py * h);
      if (auto) {
        const grid = pn.kind === 'Grid',
          hor = pn.kind === 'Horizontal Layout';
        if (grid && i > 0 && i % pn.cols === 0) {
          cx = 0;
          cy += maxH + pn.gap;
          maxH = 0;
        }
        const cell = (area.w - pn.gap * (pn.cols - 1)) / pn.cols;
        if (grid) w = Math.max(0, cell - ml - mr);
        x = area.x + cx + ml + n.x;
        y = area.y + cy + mt + n.y;
        if (!n.hidden) {
          if (hor || grid) cx += (grid ? cell : w + ml + mr) + pn.gap;
          else cy += h + mt + mb + pn.gap;
          maxH = Math.max(maxH, h + mt + mb);
          i++;
        }
      }
      if (!n.hidden) extent = Math.max(extent, y + h + mb - area.y);
      return { n, x, y, w, h, anchor: [pt(pm, u, v), pt(pm, u + base.w * dx, v + base.h * dy)], base };
    });
    if (parent) {
      parent.limit = Math.max(0, extent - area.h);
      parent.offset = scrolling ? clamp(pn.scroll, 0, parent.limit) : 0;
    }
    for (const it of items) {
      const { n, x, w, h } = it,
        y = it.y - (parent?.offset || 0),
        px = w * n.px,
        py = h * n.py;
      const a = (n.angle * Math.PI) / 180,
        c = Math.cos(a),
        s = Math.sin(a);
      const local = mul([c * n.sx, s * n.sx, -s * n.sy, c * n.sy, x + px, y + py], shift(-px, -py));
      const m = mul(pm, local),
        rect = bounds(m, box(0, 0, w, h));
      const hidden = !!(parent?.hidden || n.hidden || !n.opacity),
        locked = !!(parent?.locked || n.locked);
      const entry = {
        ...it,
        y,
        hidden,
        locked,
        pm,
        m,
        rect,
        local,
        clip,
        scrollParent,
        parent,
        pivot: pt(m, px, py),
        visible: clip ? intersect(clip, rect) : rect,
        limit: 0,
        offset: 0,
      };
      list.push(entry);
      byId.set(n.id, entry);
      walk(
        entry,
        m,
        pad(box(0, 0, w, h), n.padding),
        mask(n) ? (clip ? intersect(clip, rect) : rect) : clip,
        n.kind === 'Scroll View' ? entry : scrollParent,
      );
    }
  }
  walk(null, view.m, view.root, null, null);
  return { ...view, list, byId };
}
export function hit(scene, x, y) {
  return scene.list.findLast((e) => {
    if (
      e.hidden ||
      e.locked ||
      !inside(e.visible, x, y) ||
      !inside(box(0, 0, e.w, e.h), ...pt(inverse(e.m), x, y))
    )
      return false;
    for (let p = e.parent; p; p = p.parent)
      if (mask(p.n) && !inside(box(0, 0, p.w, p.h), ...pt(inverse(p.m), x, y))) return false;
    return true;
  });
}
export function moveNode(n, dx, dy) {
  if (n.ax !== n.bx) {
    n.l += dx;
    n.r -= dx;
  } else n.x += dx;
  if (n.ay !== n.by) {
    n.t += dy;
    n.b -= dy;
  } else n.y += dy;
}
export function resizeNode(e, dx, dy, hx, hy) {
  const { n, w, h, local } = e;
  const dw = hx ? Math.max(4 - w, hx * dx) : 0,
    dh = hy ? Math.max(4 - h, hy * dy) : 0;
  // Keep the opposite corner fixed even when rotated or mirrored by a parent.
  const vx = (n.px - (hx < 0 ? 1 : 0)) * dw,
    vy = (n.py - (hy < 0 ? 1 : 0)) * dh;
  const x = local[0] * vx + local[2] * vy,
    y = local[1] * vx + local[3] * vy;
  moveNode(n, x, y);
  if (n.ax === n.bx) n.w = w + dw;
  else {
    n.l -= dw * n.px;
    n.r -= dw * (1 - n.px);
  }
  if (n.ay === n.by) n.h = h + dh;
  else {
    n.t -= dh * n.py;
    n.b -= dh * (1 - n.py);
  }
}
export const pairKey = (a, b) => [a, b].sort().join('|');
export function inspect(d, scene = layout(d), measure = (n) => [n.text.length * n.size, n.size]) {
  const issues = [],
    seen = [];
  function issue(n, type, detail = '', other = '') {
    issues.push({ id: n.id, name: n.name, type, detail, other, w: d.w, h: d.h, mode: d.mode });
  }
  for (const e of scene.list) {
    const { n, visible: r, rect, clip, parent: p } = e;
    const shown = intersect(r, scene.screen);
    const sc = e.scrollParent;
    const rel = sc && bounds(mul(inverse(sc.m), e.m), box(0, 0, e.w, e.h));
    const reachable =
      sc &&
      rel.x + rel.w > 0 &&
      rel.x < sc.w &&
      rel.y + sc.offset + rel.h > 0 &&
      rel.y + sc.offset < sc.h + sc.limit &&
      intersect(sc.visible, scene.screen).w > 0 &&
      intersect(sc.visible, scene.screen).h > 0;
    if (n.important && (e.hidden || ((shown.w < 1 || shown.h < 1) && !reachable))) issue(n, '关键按钮不可见');
    if (e.hidden) continue;
    if (
      sc &&
      (rel.x < -0.1 ||
        rel.x + rel.w > sc.w + 0.1 ||
        rel.y + sc.offset < -0.1 ||
        rel.y + sc.offset + rel.h > sc.h + sc.limit + 0.1)
    )
      issue(n, '滚动区域裁切异常', '内容超出可滚动范围');
    if (
      p &&
      flow(p.n) &&
      outside(bounds(e.local, box(0, 0, e.w, e.h)), pad(box(0, 0, p.w, p.h), p.n.padding))
    )
      issue(n, '布局容器溢出', p.n.name);
    if (n.text) {
      const [w, h] = measure(n, e);
      if (w > e.w + 0.1 || h > e.h + 0.1) issue(n, '文本溢出', Math.round(w) + ' × ' + Math.round(h));
    }
    const src = d.images[n.image],
      ratio = src ? src.w / src.h : n.aspect;
    const renderedRatio = (e.w * Math.hypot(e.m[0], e.m[1])) / (e.h * Math.hypot(e.m[2], e.m[3]));
    if (n.kind === 'Image' && ratio && !n.slice && Math.abs(Math.log(renderedRatio / ratio)) > 0.16)
      issue(n, '图片异常拉伸', '原比例 ' + round(ratio));
    if (
      interactive(n) &&
      Math.min(e.w * Math.hypot(e.m[0], e.m[1]), e.h * Math.hypot(e.m[2], e.m[3])) / d.dpr < 44
    )
      issue(n, '点击区域过小', '短边不足 44 逻辑像素');
    if (!r.w || !r.h) continue;
    if (outside(r, scene.screen)) issue(n, '控件超出屏幕');
    else if (outside(r, scene.safe)) issue(n, '控件超出安全区域', n.important ? '关键按钮' : '');
    if (n.overlap) continue;
    for (const b of seen) {
      if (b.n.parent !== n.parent || d.pairs.includes(pairKey(n.id, b.n.id))) continue;
      const area = intersect(r, b.visible);
      if (area.w > 1 && area.h > 1) issue(n, '非预期控件重叠', b.n.name, b.n.id);
    }
    seen.push(e);
  }
  return issues;
}
export function sweep(d, measure) {
  return resolutions.map(([w, h]) => {
    const model = { ...d, w, h };
    return { w, h, issues: inspect(model, layout(model), measure) };
  });
}
export function slices(sw, sh, w, h, [l, t, r, b]) {
  const ratio = (x, a, b) => Math.min(1, x / Math.max(1, a + b));
  // Preserve at least one source pixel in each stretchable strip.
  const rx = ratio(sw - 1, l, r),
    ry = ratio(sh - 1, t, b);
  l *= rx;
  r *= rx;
  t *= ry;
  b *= ry;
  const qx = ratio(w, l, r),
    qy = ratio(h, t, b);
  const X = [0, l, sw - r, sw],
    Y = [0, t, sh - b, sh],
    U = [0, l * qx, w - r * qx, w],
    V = [0, t * qy, h - b * qy, h],
    out = [];
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++) {
      const part = [
        X[i],
        Y[j],
        X[i + 1] - X[i],
        Y[j + 1] - Y[j],
        U[i],
        V[j],
        U[i + 1] - U[i],
        V[j + 1] - V[j],
      ];
      if ([2, 3, 6, 7].every((k) => part[k] > 0)) out.push(part);
    }
  return out;
}
// Next-fit decreasing height shelf packing. Return actual sprite rectangles, excluding gutters.
export function atlas(items, padding = 4, width = 512) {
  const ordered = [...items].sort((a, b) => b.h - a.h);
  let x = padding,
    y = padding,
    row = 0,
    used = 0;
  while (ordered.some((i) => i.w + 2 * padding > width)) width *= 2;
  const sprites = ordered.map((i) => {
    if (x + i.w + padding > width) {
      x = padding;
      y += row + padding;
      row = 0;
    }
    const sprite = { ...i, x, y };
    x += i.w + padding;
    row = Math.max(row, i.h);
    used += i.w * i.h;
    return sprite;
  });
  const height = 2 ** Math.ceil(Math.log2(Math.max(1, y + row + padding)));
  return { sprites, width, height, usage: used / (width * height) };
}
