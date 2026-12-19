import { art, artPath } from './examples.js';
import { layout, mask, clamp, slices, insets } from './layout.js';
import { icons } from './icons.js';
const images = new Map();
export const source = (k) => images.get(k);
export async function loadImage(key, src) {
  if (images.get(key)?.src === src) return images.get(key);
  const img = new Image();
  img.src = src;
  await img.decode();
  images.set(key, img);
  return img;
}
export async function loadAssets(d) {
  const artKey = art[d.caseId];
  if (!images.has(artKey)) await loadImage(artKey, artPath(d.caseId));
  for (const [key, img] of Object.entries(d.images)) await loadImage(key, img.src);
}
const ctx = document.createElement('canvas').getContext('2d');
const font = (size, skin) =>
  'bold ' +
  size +
  'px ' +
  (skin === 'star' ? 'Georgia, SimSun, serif' : 'Arial, "Microsoft YaHei", sans-serif');
export function measure(n) {
  ctx.font = font(n.size, n.skin);
  const reserve =
    { hp: 82, armor: 64, prompt: 86, farm: 108, bubble: n.icon ? 120 : 0, ammo: 180 }[n.skin] ||
    (n.kind === 'Toggle' ? 146 : 0);
  return [ctx.measureText(n.text).width + reserve, n.size];
}
export function nine(c, img, w, h, borders) {
  for (const a of slices(img.width, img.height, w, h, borders)) c.drawImage(img, ...a);
}
function symbol(c, key, x, y, size, color, stroke = 2) {
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = color;
  c.lineWidth = stroke;
  for (const [kind, o] of icons[key] || []) {
    if (kind === 'path') {
      c.stroke(new Path2D(o.d));
      continue;
    }
    c.beginPath();
    if (kind === 'circle') c.arc(+o.cx, +o.cy, +o.r, 0, Math.PI * 2);
    if (kind === 'ellipse') c.ellipse(+o.cx, +o.cy, +o.rx, +o.ry, 0, 0, Math.PI * 2);
    if (kind === 'rect') c.roundRect(+o.x, +o.y, +o.width, +o.height, +(o.rx || 0));
    if (kind === 'line') {
      c.moveTo(+o.x1, +o.y1);
      c.lineTo(+o.x2, +o.y2);
    }
    if (kind === 'polyline' || kind === 'polygon') {
      const a = o.points.split(/[ ,]+/).map(Number);
      for (let j = 0; j < a.length; j += 2) c.lineTo(a[j], a[j + 1]);
      if (kind === 'polygon') c.closePath();
    }
    c.stroke();
  }
  c.restore();
}
function painter(c, e, d) {
  const { n, w, h } = e,
    { color, fill, size, text, skin, icon } = n;
  const u = w / 2,
    v = h / 2,
    white = '#f7ffff',
    cyan = '#58efff',
    gold = '#ffb348',
    dark = '#061622ce',
    ink = '#25205a';
  const line = (x, y, X, Y, col = white, b = 2) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.lineWidth = b;
    c.strokeStyle = col;
    c.stroke();
  };
  const rect = (x, y, W, H, col, r = 0, edge = '', b = 2) => {
    c.beginPath();
    c.roundRect(x, y, W, H, Math.max(0, r));
    if (col) {
      c.fillStyle = col;
      c.fill();
    }
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = b;
      c.stroke();
    }
  };
  const circle = (x, y, r, col, edge = '', b = 2) => {
    c.beginPath();
    c.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    if (col) {
      c.fillStyle = col;
      c.fill();
    }
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = b;
      c.stroke();
    }
  };
  const poly = (p, col) => {
    c.beginPath();
    for (let j = 0; j < p.length; j += 2) c.lineTo(p[j], p[j + 1]);
    c.closePath();
    c.fillStyle = col;
    c.fill();
  };
  const label = (s = text, x = u, y = v, f = size, col = color, align = 'center') => {
    c.font = font(f, skin);
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillStyle = col;
    c.fillText(s, x, y);
  };
  const gradient = (a, b, hor = false) => {
    let g = c.createLinearGradient(0, 0, hor ? w : 0, hor ? 0 : h);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    return g;
  };
  const ico = (k = icon, x = u, y = v, z = 46, col = color, s = 2) => symbol(c, k, x, y, z, col, s);
  const light = () => {
    c.shadowColor = '#00111c';
    c.shadowBlur = 4;
    c.shadowOffsetY = 2;
  };
  const flat = () => {
    c.shadowBlur = 0;
    c.shadowOffsetY = 0;
  };
  const fraction = clamp(n.value / 100, 0, 1);
  if (skin === 'group') return;
  if (skin === 'map') {
    c.scale(w / 272, h / 272);
    circle(136, 136, 133, '#091f2bd9', '#d9faffbb', 3);
    c.save();
    circle(136, 136, 123, '#122c39ba');
    c.clip();
    for (let i = 0; i < 280; i += 28) {
      line(i, 0, i, 272, '#b3eff420', 1);
      line(0, i, 272, i, '#b3eff420', 1);
    }
    c.save();
    c.translate(136, 136);
    c.rotate(-0.32);
    [
      [-144, -55, 87, 22],
      [-88, -111, 41, 49],
      [-36, -100, 45, 40],
      [20, -120, 51, 77],
      [83, -81, 66, 40],
      [-146, -17, 119, 40],
      [-78, 30, 43, 85],
      [-21, 62, 99, 42],
      [57, 13, 74, 40],
      [25, -26, 69, 30],
      [-136, 70, 36, 53],
    ].forEach((a) => rect(...a, '#6493a1a8', 0, '#bcf7ff9c', 2));
    line(-118, 45, 158, -50, '#98b9c2ab', 6);
    line(-12, 128, -12, -130, '#98b9c2ab', 5);
    c.restore();
    poly([136, 136, 48, 31, 220, 31], '#55e8f829');
    circle(136, 136, 82, '', '#8be6fc77');
    for (const [x, y] of [
      [94, 71],
      [187, 83],
      [217, 175],
    ]) {
      circle(x, y, 6, '#ff614e', white, 1);
    }
    circle(71, 157, 5, cyan);
    circle(81, 180, 5, cyan);
    poly([136, 114, 151, 152, 136, 146, 120, 152], cyan);
    c.restore();
    for (let i = 0; i < 64; i++) {
      const a = (i * Math.PI) / 32;
      line(
        136 + Math.cos(a) * 126,
        136 + Math.sin(a) * 126,
        136 + Math.cos(a) * (i % 4 ? 130 : 134),
        136 + Math.sin(a) * (i % 4 ? 130 : 134),
        white,
        1.5,
      );
    }
    rect(119, 0, 34, 32, dark);
    label('N', 136, 16, 25);
    return;
  }
  if (skin === 'compass') {
    light();
    const labels = ['NW', '300', '330', 'N', '30', '60', 'NE'];
    for (let i = 0; i < 37; i++) {
      let x = 18 + ((w - 36) * i) / 36;
      if (i % 6 === 0) label(labels[i / 6], x, 21, i === 18 ? 34 : 22, i === 18 ? gold : white);
      line(x, 44, x, i % 6 ? (i % 3 ? 51 : 57) : 64, i === 18 ? gold : white, i % 6 ? 2 : 3);
    }
    poly([u - 8, 70, u + 8, 70, u, 60], gold);
    return;
  }
  if (skin === 'quest') {
    rect(0, 0, w, h, gradient('#07142138', '#071421ef', true));
    rect(w - 6, 0, 6, h, fill);
    ico('flag', w - 47, 33, 30, fill);
    label('主线任务', w - 76, 33, 24, fill, 'right');
    label(text, w - 32, 79, size, color, 'right');
    return;
  }
  if (skin === 'pin') {
    light();
    c.save();
    c.translate(u, 32);
    c.rotate(Math.PI / 4);
    rect(-17, -17, 34, 34, '#ff953744', 0, gold, 5);
    rect(-6, -6, 12, 12, gold);
    c.restore();
    label(text, u, 83, size, white);
    return;
  }
  if (skin === 'aim') {
    light();
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(u, v);
      c.rotate((i * Math.PI) / 2);
      const reach = i % 2 ? v : u;
      line(reach * 0.4, 0, reach, 0, color, 4);
      c.restore();
    }
    circle(u, v, 3, white);
    return;
  }
  if (skin === 'prompt') {
    rect(0, 0, w, h, '#07131bc9', 5, '#ffffff88');
    rect(11, v - 22, 45, 44, white, 4);
    label('F', 34, v, 28, '#141d29');
    label(text, u + 26, v + 1);
    return;
  }
  if (skin === 'hp' || skin === 'armor') {
    const hp = skin === 'hp';
    rect(0, 0, w, h, gradient('#02121ede', '#03182188', true));
    if (hp) {
      rect(19, v - 6, 38, 12, fill);
      rect(32, v - 19, 12, 38, fill);
    } else ico('shield', 38, v, 33, fill, 3);
    label(text, 76, v + 2, size, hp ? color : fill, 'left');
    const a = hp ? 175 : 149,
      z = (w - a - 18) / 10;
    for (let i = 0; i < 10; i++) {
      let y = hp ? v - 12 : v - 8,
        H = hp ? 24 : 16;
      rect(a + i * z, y, z - 4, H, '#d2f6ff40');
      rect(a + i * z, y, (z - 4) * clamp(fraction * 10 - i, 0, 1), H, fill);
    }
    return;
  }
  if (skin === 'ammo') {
    rect(0, 0, w, h, gradient('#04151b44', '#061622dc', true));
    label('VX-9   /   CARBINE', w - 22, 25, 23, white, 'right');
    line(12, 46, w - 20, 46, '#ffffff80');
    label(text, w - 151, 96, size, color, 'right');
    label('/  120', w - 27, 101, 37, '#d3e8ed', 'right');
    for (let j = 0; j < 3; j++) {
      rect(18 + j * 13, 92, 8, 23, gold);
      poly([18 + j * 13, 89, 22 + j * 13, 79, 26 + j * 13, 89], gold);
    }
    return;
  }
  if (skin === 'skill') {
    const active = icon === 'zap';
    poly([0, 15, 15, 0, w, 0, w, h - 24, w - 16, h - 9, 0, h - 9], active ? '#592f06e6' : dark);
    line(0, 16, 16, 0, fill, 3);
    line(16, 1, w, 1, fill, 3);
    line(0, 16, 0, h - 9, fill, 2);
    line(w, 0, w, h - 24, fill, 2);
    line(w, h - 24, w - 16, h - 9, fill, 3);
    line(w - 16, h - 9, 0, h - 9, fill, 2);
    ico(icon, u, 43, 49, fill);
    rect(u - 18, h - 29, 36, 29, fill, 3);
    label(text, u, h - 13, size, '#0b1722');
    return;
  }
  if (skin === 'paper' || skin === 'farm') {
    rect(1, 6, w - 2, h - 6, '#824e1d', Math.min(44, v));
    rect(
      2,
      0,
      w - 4,
      h - 9,
      gradient('#fffde6', fill === '#243743' ? '#ffe6ad' : fill),
      Math.min(44, v),
      '#a0662c',
      5,
    );
    rect(7, 5, w - 14, h - 19, '', 40, '#fff6d5', 5);
    if (icon) {
      circle(
        48,
        v - 5,
        37,
        {
          gem: '#40bcdf',
          zap: '#96cb46',
          wheat: '#e5a94c',
          store: '#f57854',
          backpack: '#bc7bc5',
          hammer: '#e87032',
        }[icon] || '#eda531',
        '#fff8d4',
        4,
      );
      ico(icon, 48, v - 5, 44, '#fffde9', 2.5);
      label(text, u + 38, v - 2, size, '#703516');
    }
    return;
  }
  if (skin === 'scroll') {
    rect(w - 8, 0, 7, h, '#ffd98b56', 4);
    rect(w - 8, ((h - 108) * e.offset) / (e.limit || 1), 7, 108, '#fadc98', 4);
    return;
  }
  if (skin === 'gold') {
    rect(0, 0, w, h, gradient('#fff1bb', '#d7a667'), 9, '#fff6da', 3);
    rect(8, 8, w - 16, h - 16, '', 6, '#976b46');
    label();
    return;
  }
  if (skin === 'close') {
    circle(u, v, Math.min(u, v) - 4, '#1c144d8a', '#f7d6a6');
    ico('x', u, v, 47, '#ffe6be', 1.3);
    return;
  }
  if (skin === 'gem') {
    rect(3, 3, w - 6, h - 6, gradient('#604488c9', '#201845f0'), 14, '#dab57d', 3);
    rect(10, 10, w - 20, h - 20, '', 10, '#fadaaa4f');
    c.shadowColor = fill;
    c.shadowBlur = 14;
    ico(icon, u, v - 24, 84, fill, 1.5);
    flat();
    label(text, u, h - 40, size, '#fff1d0');
    return;
  }
  if (skin === 'bubble') {
    const col = fill === '#243743' ? '#fff7ee' : fill;
    rect(0, 9, w, h - 9, ink, Math.min(58, v), ink, 8);
    rect(0, 0, w, h - 12, col, Math.min(58, v), ink, 8);
    if (icon) {
      const x = text ? 65 : u;
      ico(icon, x, v - 5, Math.min(71, h * 0.55), ink, 2.5);
    }
    if (text) label(text, u + (icon ? 37 : 0), v - 3, size, ink);
    return;
  }
  if (n.kind === 'Image') {
    const img = source(n.image);
    if (img) {
      if (n.slice) nine(c, img, w, h, n.borders);
      else c.drawImage(img, 0, 0, w, h);
    } else {
      rect(0, 0, w, h, fill, 9);
      ico('image', u, v, Math.min(w, h) * 0.6);
    }
  } else if (n.kind === 'Toggle') {
    rect(w - 135, v - 34, 130, 68, n.value ? '#80dd72' : '#828890', 40, ink, 5);
    circle(w - (n.value ? 41 : 99), v, 25, white, ink, 4);
    label(text, 6, v, size, color, 'left');
  } else if (n.kind === 'Slider' || n.kind === 'Progress Bar') {
    const y = skin === 'meter' ? h - 11 : v;
    rect(0, y - 9, w, 18, '#71699a', 10);
    rect(0, y - 9, w * fraction, 18, fill, 10);
    if (n.kind === 'Slider') circle(w * fraction, y, 24, white, ink, 5);
    if (text) label(text, u, skin === 'meter' ? 11 : v);
  } else if (n.kind === 'Text') {
    label();
  } else if (n.kind === 'Button' || n.kind === 'Panel') {
    rect(0, 0, w, h, fill, 8, '#ffffff88');
    if (text) label();
  } else if (n.kind === 'Scroll View' || n.kind === 'Mask' || !skin) {
    c.setLineDash([10, 6]);
    rect(0, 0, w, h, '#10233044', 4, '#ffffff88');
  }
}
export function paint(canvas, d, scene = layout(d), width = d.w, height = d.h) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const c = canvas.getContext('2d');
  c.save();
  c.scale(width / d.w, height / d.h);
  const img = source(art[d.caseId]);
  c.fillStyle = '#14191e';
  c.fillRect(0, 0, d.w, d.h);
  if (img) {
    const z = Math.max(d.w / img.width, d.h / img.height),
      w = img.width * z,
      h = img.height * z;
    c.drawImage(img, (d.w - w) / 2, (d.h - h) / 2, w, h);
  }
  if (!d.caseId) {
    const g = c.createLinearGradient(0, 0, 0, d.h);
    g.addColorStop(0, '#00112077');
    g.addColorStop(0.35, '#00102300');
    g.addColorStop(0.7, '#00102300');
    g.addColorStop(1, '#000b17a6');
    c.fillStyle = g;
    c.fillRect(0, 0, d.w, d.h);
  }
  c.save();
  c.transform(...scene.m);
  const stack = [];
  for (const e of scene.list) {
    if (e.hidden) continue;
    while (stack.length && stack.at(-1) !== e.parent) {
      c.restore();
      stack.pop();
    }
    c.save();
    stack.push(e);
    c.transform(...e.local);
    c.globalAlpha *= e.n.opacity;
    c.save();
    painter(c, e, d);
    c.restore();
    if (mask(e.n)) {
      c.beginPath();
      c.rect(0, 0, e.w, e.h);
      c.clip();
    }
  }
  for (const e of stack) c.restore();
  c.restore();
  const [l, t] = insets(d),
    k = Math.min(d.w, d.h) / 1080;
  c.fillStyle = '#020303';
  if (d.device === 1 || d.device === 2) {
    if (d.w > d.h) {
      c.translate(0, d.h);
      c.rotate(-Math.PI / 2);
    }
    c.beginPath();
    if (d.device === 1) c.roundRect(390 * k, -30 * k, 300 * k, 30 * k + (d.w > d.h ? l : t), 40 * k);
    else c.arc(147 * k, 40 * k, 30 * k, 0, Math.PI * 2);
    c.fill();
  }
  if (d.device === 3) {
    c.beginPath();
    c.rect(0, 0, d.w, d.h);
    c.roundRect(0, 0, d.w, d.h, 106 * k);
    c.fill('evenodd');
  }
  if (d.device === 4) {
    c.beginPath();
    c.roundRect(d.w / 2 - 147 * k, d.h - 30 * k, 294 * k, 12 * k, 8 * k);
    c.fill();
  }
  c.restore();
  return canvas;
}
