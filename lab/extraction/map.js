import { W, H, spawn, gates, cases, blocks, zones, zone, rng, dist, clamp, pool, cargo } from './core.js';
const lime = '#c5ff32',
  font = 'Consolas,monospace',
  cn = '"Microsoft YaHei",sans-serif';
const box = (c, x, y, w, h, k) => {
  c.fillStyle = k;
  c.fillRect(x, y, w, h);
};
function line(c, points, k, w = 1, dash = []) {
  c.beginPath();
  c.setLineDash(dash);
  for (const [x, y] of points) c.lineTo(x, y);
  c.lineWidth = w;
  c.strokeStyle = k;
  c.stroke();
  c.setLineDash([]);
}
function dot(c, x, y, r, k, stroke, width = 1) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = k;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
function label(c, t, x, y, k, size = 17, f = font, align = 'center') {
  c.fillStyle = k;
  c.textAlign = align;
  c.font = 'bold ' + size + 'px ' + f;
  c.textBaseline = 'middle';
  c.fillText(t, x, y);
}
function glow(c, x, y, r, k) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, k);
  g.addColorStop(1, 'transparent');
  box(c, x - r, y - r, 2 * r, 2 * r, g);
}
function terrain() {
  let bg = document.createElement('canvas');
  bg.width = W * 1.5;
  bg.height = H * 1.5;
  const c = bg.getContext('2d'),
    r = rng(74063);
  c.scale(1.5, 1.5);
  box(c, 0, 0, W, H, '#293633');
  for (let i = 0; i < 190; i++)
    glow(c, r() * W, r() * H, 30 + r() * 200, r() > 0.48 ? '#72806232' : '#040d1347');
  for (const [x, y] of [
    [0, 0],
    [600, 1000],
    [1260, 120],
    [1270, 950],
    [100, 650],
    [820, 330],
  ]) {
    for (let j = 1; j < 34; j++) {
      let pts = [];
      for (let a = 0; a <= 6.31; a += 0.045) {
        const m =
          j * 10 + Math.sin(5 * a + j * 0.09) * 14 + Math.sin(12 * a) * 6 + Math.cos(a * 2 + j * 0.12) * 32;
        pts.push([x + m * Math.cos(a), y + m * 0.8 * Math.sin(a)]);
      }
      line(c, pts, '#a3bf8b25', 1.3);
    }
  }
  for (let i = 0; i < 1400; i++) {
    const x = r() * W,
      y = r() * H;
    if (zone({ x, y }).id || r() > 0.76) continue;
    const n = r() * 10 + 4;
    dot(c, x + 4, y + 6, n, '#0c151d78');
    dot(c, x, y, n, r() > 0.55 ? '#384a3c' : '#40503e', '#293738', 1);
    dot(c, x - 2, y - 2, n * 0.66, '#5b705040');
  }
  for (const z of zones.slice(1)) {
    const [x, y, w, h] = z.rect;
    box(c, x - 4, y - 4, w + 8, h + 8, '#192426');
    box(c, x, y, w, h, ['', '#444942', '#444945', '#414647', '#434747'][z.id]);
    c.strokeStyle = '#77807a';
    c.lineWidth = 2;
    c.strokeRect(x + 5, y + 5, w - 10, h - 10);
    for (let i = x + 20; i < x + w - 12; i += 24)
      line(
        c,
        [
          [i, y + 12],
          [i, y + h - 12],
        ],
        '#191e2142',
        1,
      );
    for (let i = y + 14; i < y + h - 12; i += 24)
      line(
        c,
        [
          [x + 12, i],
          [x + w - 12, i],
        ],
        '#191e2142',
        1,
      );
    for (let i = 0; i < 7; i++) {
      const f = i * 18 + 22;
      line(
        c,
        [
          [x + f, y + h - 34],
          [x + f, y + h - 11],
        ],
        '#c2b69d66',
        2,
      );
    }
    for (const u of [0, w]) for (const v of [0, h]) box(c, x + u - 4, y + v - 4, 8, 8, '#a7b3a7');
  }
  const roads = [
    [
      [0, 471],
      [W, 471],
    ],
    [
      [77, 969],
      [77, 802],
      [157, 740],
      [157, 114],
      [225, 70],
      [635, 70],
      [679, 130],
      [679, 812],
      [735, 865],
      [1220, 865],
      [1289, 793],
      [1289, 190],
      [1240, 80],
      [1080, 80],
      [985, -5],
    ],
    [
      [680, 585],
      [680, 787],
      [634, 848],
      [189, 848],
      [92, 920],
    ],
    [
      [173, 273],
      [343, 273],
      [390, 273],
      [390, 470],
      [390, 667],
      [690, 667],
    ],
    [
      [968, 75],
      [968, 269],
      [966, 471],
      [901, 530],
      [901, 665],
      [1288, 665],
    ],
    [
      [1289, 470],
      [1354, 534],
      [1354, 593],
      [1450, 677],
    ],
  ];
  for (const [width, k] of [
    [53, '#202b2c'],
    [50, '#56615b'],
    [46, '#353f40'],
    [31, '#30393b'],
    [2, '#c5c1a270'],
  ])
    for (const [i, t] of roads.entries())
      line(c, t, k, i === 3 || i === 4 ? width * 0.65 : width, width === 2 ? [16, 15] : []);
  for (let x = 6; x < 1440; x += 136) {
    for (let i = 0; i < 5; i++) box(c, x + i * 5, 458, 2.7, 25, '#c8cdbc45');
  }
  for (let i = 0; i < 49000; i++)
    box(c, r() * W, r() * H, r() * 4 + 1, r() * 3 + 1, r() > 0.45 ? '#ffffff09' : '#09121521');
  blocks.forEach(([x, y, w, h], i) => {
    const small = w < 62 || h < 40;
    box(c, x + 9, y + 12, w + 2, h, '#09111889');
    box(c, x, y, w, h, '#121a20');
    box(
      c,
      x + 2,
      y + 2,
      w - 4,
      h - 5,
      small ? '#756c55' : i < 6 ? '#818075' : i < 17 ? '#737c7a' : '#798587',
    );
    box(
      c,
      x + 4,
      y + 4,
      w - 8,
      h - 9,
      small ? '#504639' : i < 6 ? '#555754' : i < 17 ? '#4f585a' : '#4a575a',
    );
    for (let j = x + 7; j < x + w - 4; j += 5)
      line(
        c,
        [
          [j, y + 5],
          [j, y + h - 6],
        ],
        '#a5b2ae28',
        1.5,
      );
    line(
      c,
      [
        [x + 2, y + h - 3],
        [x + 2, y + 2],
        [x + w - 2, y + 2],
      ],
      '#a0ad9e',
      2,
    );
    if (small) return;
    if (i < 6) {
      box(c, x + 4, y + 4, w - 8, h * 0.45, '#aba79433');
      line(
        c,
        [
          [x + 3, y + 3],
          [x + 18, y + h / 2],
          [x + w - 18, y + h / 2],
          [x + w - 3, y + 3],
        ],
        '#b2b6a6',
        2,
      );
      line(
        c,
        [
          [x + 3, y + h - 4],
          [x + 18, y + h / 2],
          [x + w - 18, y + h / 2],
          [x + w - 3, y + h - 4],
        ],
        '#323534',
        2,
      );
    } else {
      for (let j = 0; j < Math.floor(w / 42); j++) {
        let a = x + 11 + j * 26;
        box(c, a + 2, y + 12, 19, 18, '#252c2f');
        box(c, a, y + 9, 18, 18, '#87918a');
        dot(c, a + 9, y + 18, 7, '#4a5455', '#283537');
        dot(c, a + 9, y + 18, 3, '#8e9891');
      }
      if (h > 68) box(c, x + w - 25, y + 32, 13, h - 42, '#273639');
    }
    for (let j = 0; j < 3; j++) box(c, x + 12 + j * 10, y + h - 6, 6, 3, '#beb48b');
  });
  // 东侧航道、码头与系缆桩
  for (const x of [1406, 1415, 1428])
    line(
      c,
      [
        [x, 0],
        [x, 440],
        [x + 6, 604],
        [x, 961],
      ],
      '#68969f40',
      3,
    );
  for (let i = 0; i < 10; i++) box(c, 1398, 50 + i * 95, 42, 12, '#7184874d');
  return bg;
}
let base;
function marker(c, x, y, sym, text, color, size) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  glow(c, 0, 0, 59, color + '52');
  dot(c, 0, 0, 35, color + '12', color, 1.5);
  box(c, -17, -17, 34, 34, color);
  label(c, sym, 0, 1, '#152121', 23);
  const a = text.length * 17 + 17;
  box(c, -a / 2, 25, a, 27, '#0e1619ef');
  label(c, text, 0, 39, color, 16, cn);
  c.restore();
}
export function paint(canvas, s, ui) {
  const c = canvas.getContext('2d'),
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const px = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) {
    canvas.width = Math.round(w * px);
    canvas.height = Math.round(h * px);
  }
  const p = s?.player || spawn,
    wide = !s || ui.over || ui.auto || s.result;
  const scale = wide ? Math.min(w / W, h / H) : Math.max(w / 755, h / 570);
  const mx = wide ? (w - W * scale) / 2 : clamp(w / 2 - p.x * scale, w - W * scale, 0);
  const my = wide ? (h - H * scale) / 2 : clamp(h / 2 - p.y * scale, h - H * scale, 0);
  ui.view = { mx, my, scale };
  c.setTransform(px, 0, 0, px, 0, 0);
  box(c, 0, 0, w, h, '#101918');
  c.translate(mx, my);
  c.scale(scale, scale);
  c.drawImage((base ??= terrain()), 0, 0, W, H);
  const sz = clamp(0.65 / scale, 0.79, 1.8);
  // 坐标栅格
  for (let i = 0; i <= 12; i++) {
    line(
      c,
      [
        [i * 120, 0],
        [i * 120, H],
      ],
      '#a7d5d220',
      1.5,
    );
    label(c, String.fromCharCode(65 + i), i * 120 + 60, 19, '#cedcd89c', 16 * sz);
  }
  for (let i = 0; i < 8; i++) {
    line(
      c,
      [
        [0, i * 120],
        [W, i * 120],
      ],
      '#a7d5d220',
      1.5,
    );
    label(c, '0' + (1 + i), 20, 60 + i * 120, '#cedcd89c', 15 * sz);
    for (let j = 1; j <= 11; j++) {
      box(c, j * 120 - 5, i * 120, 10, 1, '#c3d2c883');
      box(c, j * 120, i * 120 - 5, 1, 11, '#c3d2c883');
    }
  }
  const cfg = s?.cfg || ui.cfg;
  if (ui.layer === 1) {
    for (const z of zones.slice(1)) {
      const [x, y, a, b] = z.rect,
        col = ['', '#ecdf56', '#ffad47', '#ff7938', '#ff4242'][z.id];
      box(c, x, y, a, b, col + '32');
      c.strokeStyle = col;
      c.lineWidth = 2;
      c.setLineDash([10, 6]);
      c.strokeRect(x, y, a, b);
      c.setLineDash([]);
    }
    for (const e of s?.enemies || ui.watch)
      if (e.hp > 0) {
        const z = zones[e.z];
        glow(c, e.x, e.y, z.sight * 1.25, 'rgba(255,54,26,' + Math.min(0.78, (0.39 * cfg.power) / 100) + ')');
      }
  }
  const tables = ui.layer === 2 ? zones.map((z) => pool(z, cfg)) : null;
  for (const t of cases) {
    const open = s?.opened.includes(t.id);
    if (tables && !open) glow(c, t.x, t.y, 32 + tables[t.z].ev / 76, '#41ffae99');
    const a = open ? '#76817d' : tables ? '#7dffbe' : '#ffd782';
    c.save();
    c.translate(t.x, t.y);
    c.scale(sz, sz);
    box(c, -11, -9, 22, 18, '#151d1c');
    box(c, -9, -7, 18, 14, a);
    box(c, -7, -5, 14, 10, '#383a2e');
    box(c, -1, -5, 2, 10, a);
    box(c, -8, -1, 16, 2, a);
    if (open)
      line(
        c,
        [
          [-10, 9],
          [10, -9],
        ],
        '#98a39c',
        2,
      );
    c.restore();
  }
  if (wide) {
    for (const z of zones) {
      const [x, y, b] = z.rect,
        tx = z.id ? x + b / 2 : 166,
        ty = z.id ? y + 19 : 80;
      const name =
        (z.id ? '0' + z.id : '00') +
        '  ' +
        z.name +
        (tables ? '  ' + Math.round(tables[z.id].ev) : ui.layer === 1 ? '  ' + z.base : '');
      const a = (130 + (name.length - 8) * 11) * sz;
      box(c, tx - a / 2, ty - 17 * sz, a, 33 * sz, '#101817f0');
      box(
        c,
        tx - a / 2,
        ty - 17 * sz,
        4 * sz,
        33 * sz,
        ['#8ad6af', '#bbbca4', '#ffc365', '#ff895d', '#ff6659'][z.id],
      );
      label(c, name, tx + 2, ty, '#f4f5ec', 17 * sz, cn);
    }
  }
  const path = s?.path || ui.track;
  if (ui.trackOn && path?.length > 1) line(c, path, lime, 3 * sz, [6 * sz, 4 * sz]);
  for (const t of s?.ground || []) marker(c, t.x, t.y, '+', t.item.name, '#ffdf95', sz * 0.7);
  for (const e of s?.enemies || ui.watch) {
    if (e.hp <= 0) continue;
    const alert = e.state !== '巡逻';
    if (ui.layer === 1 || (!s && ui.layer === 0)) {
      c.setLineDash([7, 6]);
      dot(c, e.home.x, e.home.y, 48, '#ff786309', '#fe84696e', 1.6);
      c.setLineDash([]);
    }
    const col = alert ? '#ff563e' : '#ff886e';
    if (wide) {
      c.save();
      c.translate(e.x, e.y);
      c.rotate(Math.PI / 4);
      box(c, -8 * sz, -8 * sz, 16 * sz, 16 * sz, '#201610');
      box(c, -5.6 * sz, -5.6 * sz, 11.2 * sz, 11.2 * sz, col);
      c.restore();
    } else {
      c.save();
      c.translate(e.x, e.y);
      c.rotate(alert ? Math.atan2(p.y - e.y, p.x - e.x) : s.time * 0.48 + e.phase + 1.57);
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 76, -0.35, 0.35);
      c.fillStyle = alert ? '#fa443f63' : '#ff97602f';
      c.fill();
      box(c, 0, -3, 23, 6, '#231b19');
      dot(c, 0, 0, 12, '#592f28', col, 2);
      dot(c, 3, 0, 7, col);
      c.restore();
      box(c, e.x - 17, e.y - 23, 34, 4, '#281716');
      box(c, e.x - 17, e.y - 23, (34 * e.hp) / zones[e.z].hp, 4, col);
      if (alert) label(c, e.state, e.x, e.y - 36, '#ffb099', 13, cn);
    }
  }
  marker(c, 90, 856, '↙', '南堤撤离', '#66f5c0', sz);
  marker(c, 1350, 473, '↗', s && cargo(s) >= cfg.gate ? '东闸开放' : '条件撤离', '#fcd17a', sz);
  if (!s) marker(c, spawn.x, spawn.y, '▶', '出生点', lime, sz);
  else {
    for (const t of s.traces)
      line(
        c,
        [
          [t.x, t.y],
          [t.X, t.Y],
        ],
        t.bad ? '#ff8874' : '#ffffb0',
        3,
      );
    c.save();
    c.translate(p.x, p.y);
    c.rotate(s.angle);
    c.scale(sz, sz);
    glow(c, 0, 0, 55, '#adff2f66');
    dot(c, 0, 0, 22, '#ddff580e', lime, 1.3);
    box(c, 6, -3, 23, 6, '#dae5bb');
    dot(c, 0, 0, 13, '#202e18', lime, 2);
    dot(c, 2, 0, 8, lime);
    c.beginPath();
    c.moveTo(39, 0);
    c.lineTo(28, -6);
    c.lineTo(28, 6);
    c.fillStyle = lime;
    c.fill();
    c.restore();
    if (!wide) {
      const g = cargo(s) >= cfg.gate && dist(p, gates[1]) < dist(p, gates[0]) ? gates[1] : gates[0];
      const gx = g.x * scale + mx,
        gy = g.y * scale + my;
      if (gx < 20 || gx > w - 20 || gy < 20 || gy > h - 20) {
        const x = (clamp(gx, 66, w - 66) - mx) / scale,
          y = (clamp(gy, 40, h - 46) - my) / scale;
        c.save();
        c.translate(x, y);
        c.scale(1 / scale, 1 / scale);
        box(c, -49, -12, 98, 24, '#0b231de8');
        label(c, '撤离 ' + Math.round(dist(g, p) / 5) + ' m', -7, 1, '#8bffd7', 12, cn);
        c.translate(37, 0);
        c.rotate(Math.atan2(g.y - p.y, g.x - p.x));
        line(
          c,
          [
            [-4, -5],
            [2, 0],
            [-4, 5],
          ],
          '#8bffd7',
          2,
        );
        c.restore();
      }
    }
    if (s.hit > 0) {
      c.strokeStyle = '#ff574a';
      c.lineWidth = 12 / scale;
      c.strokeRect(-mx / scale, -my / scale, w / scale, h / scale);
    }
    if (s.hitMark > 0) label(c, '×', p.x + 42 * Math.cos(s.angle), p.y + 42 * Math.sin(s.angle), 'white', 22);
  }
}
