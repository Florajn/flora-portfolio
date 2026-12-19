import { kinds, children, makeNode } from './layout.js';
import { example } from './examples.js';
export function hierarchy(d) {
  function branch(id) {
    return children(d.nodes, id).map((n) => ({ ...n, children: branch(n.id) }));
  }
  const { nodes, ...meta } = d;
  return { ...meta, hierarchy: branch('') };
}
export function parseProject(input) {
  const fail = () => {
    throw new Error('布局数据无效，请选择本实验室导出的 JSON');
  };
  if (input?.version !== 1 || ![0, 1, 2, 3].includes(input.caseId)) fail();
  if (input.hierarchy) {
    const flat = [];
    function walk(arr, p, depth) {
      if (depth > 64 || !Array.isArray(arr)) fail();
      for (const { children, ...n } of arr) {
        flat.push({ ...n, parent: p });
        walk(children, n.id, depth + 1);
      }
    }
    walk(input.hierarchy, '', 0);
    input = { ...input, nodes: flat };
  }
  const d = example(input.caseId);
  function copy(to, src) {
    for (const key of Object.keys(to)) {
      if (['nodes', 'pairs', 'images'].includes(key)) continue;
      const a = to[key],
        b = src[key];
      if (typeof a !== typeof b) fail();
      if (Array.isArray(a)) {
        if (!Array.isArray(b) || b.length !== a.length || !b.every(Number.isFinite)) fail();
      } else if (typeof a === 'number' && (!Number.isFinite(b) || Math.abs(b) > 1e7)) fail();
      else if (typeof a === 'string' && b.length > 4096) fail();
      to[key] = b;
    }
  }
  copy(d, input);
  function range(v, min, max) {
    if (!Number.isFinite(v) || v < min || v > max) fail();
  }
  function index(v, max) {
    range(v, 0, max);
    if (!Number.isInteger(v)) fail();
  }
  for (const k of ['w', 'h', 'rw', 'rh']) {
    range(d[k], 100, 8192);
    index(d[k], 8192);
  }
  range(d.dpr, 0.25, 8);
  range(d.match, 0, 1);
  range(d.dpi, 0, 3000);
  index(d.device, 7);
  index(d.mode, 2);
  index(d.policy, 2);
  index(d.fit, 4);
  if (d.policy === 2 && !d.dpi) fail();
  if (!Array.isArray(input.nodes) || input.nodes.length > 1500) fail();
  const ids = new Map();
  function valid(id) {
    return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id) && !(id in Object.prototype);
  }
  d.nodes = input.nodes.map((item) => {
    if (!valid(item.id) || ids.has(item.id) || !kinds.includes(item.kind)) fail();
    const n = makeNode('', '', '');
    copy(n, item);
    if (item.icon && valid(item.icon)) n.icon = item.icon;
    if (item.aspect > 0 && Number.isFinite(item.aspect)) n.aspect = item.aspect;
    if (n.image && !valid(n.image)) fail();
    for (const k of ['color', 'fill']) if (!/^#[0-9a-f]{6}$/i.test(n[k])) fail();
    range(n.ax, 0, n.bx);
    range(n.ay, 0, n.by);
    range(n.bx, 0, 1);
    range(n.by, 0, 1);
    range(n.px, 0, 1);
    range(n.py, 0, 1);
    range(n.sx, 0.01, 50);
    range(n.sy, 0.01, 50);
    range(n.w, 0, 1e7);
    range(n.h, 0, 1e7);
    range(n.cols, 1, 50);
    if (n.borders.some((v) => v < 0)) fail();
    ids.set(n.id, n);
    return n;
  });
  for (const n of d.nodes) {
    let p = n.parent,
      depth = 0;
    while (p) {
      if (!ids.has(p) || ++depth > 64) fail();
      p = ids.get(p).parent;
    }
  }
  if (
    !Array.isArray(input.pairs) ||
    !input.pairs.every(
      (p) => typeof p === 'string' && p.split('|').length === 2 && p.split('|').every((id) => ids.has(id)),
    )
  )
    fail();
  d.pairs = input.pairs;
  for (const [key, v] of Object.entries(input.images)) {
    if (
      !valid(key) ||
      !key.startsWith('png_') ||
      typeof v.name !== 'string' ||
      !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v.src)
    )
      fail();
    range(v.w, 1, 4096);
    range(v.h, 1, 4096);
    d.images[key] = { name: v.name, src: v.src, w: v.w, h: v.h };
  }
  return d;
}
function store(mode, task) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('flora-exp036', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('projects');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('projects', mode),
        r = task(tx.objectStore('projects'));
      tx.oncomplete = () => {
        db.close();
        resolve(r.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
export const persist = (key, d) => store('readwrite', (s) => s.put(d, key));
export const recall = (key) => store('readonly', (s) => s.get(key));
export const listPresets = () => store('readonly', (s) => s.getAllKeys());
export const removePreset = (key) => store('readwrite', (s) => s.delete(key));
export function csv(rows, d) {
  const escape = (v) =>
    '"' +
    String(v)
      .replace(/^[=+@\-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const data = [['分辨率', '适配模式', 'DPR', '节点 ID', '控件', '检测结果', '详情']];
  for (const { w, h, issues } of rows)
    for (const i of issues.length ? issues : [{ type: '通过' }])
      data.push([
        w + '×' + h,
        ['固定', '统一', 'Anchor'][d.mode],
        d.dpr,
        i.id || '',
        i.name || '',
        i.type,
        i.detail || '',
      ]);
  return '\ufeff' + data.map((row) => row.map(escape).join(',')).join('\r\n');
}
