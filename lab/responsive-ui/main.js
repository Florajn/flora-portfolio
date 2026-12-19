import {
  layout,
  inspect,
  sweep,
  resolutions,
  makeNode,
  kinds,
  clamp,
  pt,
  inverse,
  flow,
  children,
  descendants,
  moveNode,
  pairKey,
  insets,
} from './layout.js';
import { example, defaults, cases, orientationPreset } from './examples.js';
import { loadAssets, measure, source } from './paint.js';
import { $, btn, esc, header, toolbar, tools, tree, inspector, dock, typeLabels, fmt } from './ui.js';
import { attachStage, stage, films, movable, shiftWorld } from './stage.js';
import { modal, files, help, samples, readPNG, slicePanel, redrawCut, exportProject } from './panels.js';
import { parseProject, persist, recall, removePreset } from './project.js';
import { playButton } from './interactions.js';

const s = {
  d: example(),
  sel: ['hp'],
  fold: new Set(['skills', 'grid']),
  library: false,
  ins: 0,
  tab: 0,
  view: 0,
  snap: true,
  grid: false,
  guides: true,
  zoom: 1,
  pan: [0, 0],
  past: [],
  future: [],
  logs: [],
  cut: { key: 'sample', borders: [24, 24, 24, 24], w: 440, h: 98, pad: 6, width: 512 },
};
const clone = structuredClone,
  projects = [],
  dialog = $('dialog');
const selected = () => s.scene.byId.get(s.sel.at(-1))?.n;
const uid = () => crypto.randomUUID();
let filmTimer, noticeTimer, editStart, dragId;
function log(message) {
  s.logs.unshift([new Date().toLocaleTimeString('zh-CN', { hour12: false }), message]);
  s.logs.length = Math.min(s.logs.length, 150);
}
function notice(message) {
  if (dialog.open) {
    let box = $('feedback');
    if (!box) {
      box = document.createElement('p');
      box.id = 'feedback';
      $('content').prepend(box);
    }
    box.textContent = message;
    dialog.scrollTop = 0;
    return;
  }
  $('notice').textContent = message;
  $('notice').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($('notice').hidden = true), 2400);
}
function safe(fn) {
  return (...args) =>
    Promise.resolve()
      .then(() => fn(...args))
      .catch((err) => notice(err.message || '操作失败，请重试'));
}
function fit() {
  s.zoom = 1;
  s.pan = [0, 0];
}
function zoom(factor) {
  s.zoom = clamp(s.zoom * factor, 0.2, 6);
  stage(s);
}
function record(old, reason) {
  s.past.push(old);
  if (s.past.length > 80) s.past.shift();
  s.future = [];
  s.report = null;
  log(reason);
}
function change(reason, fn) {
  const old = clone(s.d);
  fn();
  record(old, reason);
  render();
}
function render() {
  s.scene = layout(s.d);
  s.sel = s.sel.filter((id) => s.scene.byId.has(id));
  document.body.classList.toggle('wide', s.view !== 0);
  document.body.classList.toggle('preview', s.view === 1);
  document.body.classList.toggle('collapsed', !!s.collapsed);
  header(s);
  toolbar(s);
  tools(s);
  tree(s);
  inspector(s);
  dock(s);
  stage(s);
  if (!s.tab && !s.collapsed) films(s);
}
function update(fields = false) {
  s.scene = layout(s.d);
  stage(s);
  if (fields) {
    inspector(s);
    toolbar(s);
  }
  clearTimeout(filmTimer);
  filmTimer = setTimeout(() => films(s), 95);
}
function select(id, multi = false) {
  s.sel = id ? (multi ? (s.sel.includes(id) ? s.sel.filter((v) => v !== id) : [...s.sel, id]) : [id]) : [];
  s.ins = 0;
  s.library = false;
  for (let p = s.scene.byId.get(id)?.parent; p; p = p.parent) s.fold.delete(p.n.id);
  tree(s);
  inspector(s);
  toolbar(s);
  stage(s);
  if (id)
    $('layers')
      .querySelector('[data-id="' + id + '"]')
      ?.scrollIntoView({ block: 'nearest' });
}
function show(id) {
  document.body.classList.remove('left', 'right');
  if (id) document.body.classList.add(id);
}
function resolution(w, h) {
  if (s.d.w === w && s.d.h === h) return;
  change('切换画布至 ' + fmt(w, h), () => {
    Object.assign(s.d, { w, h });
    fit();
  });
}
async function replace(d, why) {
  const next = parseProject(d);
  await loadAssets(next);
  for (const [k, img] of Object.entries(next.images)) {
    img.w = source(k).width;
    img.h = source(k).height;
  }
  dialog.close();
  s.ins = 0;
  s.library = false;
  s.view = 0;
  fit();
  change(why, () => {
    s.d = next;
    s.sel = [defaults[next.caseId]];
  });
  notice(why);
}
async function switchCase(i) {
  if (i === s.d.caseId) return;
  const project = projects[i] || { d: example(i), sel: [defaults[i]], past: [], future: [] };
  await loadAssets(project.d);
  projects[s.d.caseId] = { d: s.d, sel: s.sel, past: s.past, future: s.future };
  Object.assign(s, project, { report: null, ins: 0, tab: 0, library: false });
  fit();
  log('打开 ' + cases[i]);
  $('inspector').scrollTop = 0;
  render();
  $('layers').scrollTop = 0;
}
function create(i, props = {}) {
  const id = uid(),
    kind = kinds[i],
    text = ['Button', 'Text', 'Toggle'].includes(kind) ? typeLabels[i] : '';
  const isGroup = i >= 7 || i === 0;
  const n = makeNode(
    id,
    kind,
    typeLabels[i] + ' ' + (s.d.nodes.length + 1),
    0,
    0,
    isGroup ? 520 : i === 1 ? 288 : 296,
    isGroup ? 340 : i === 1 ? 192 : 96,
    0.5,
    0.5,
    {
      text,
      fill: i === 6 ? '#9bd52c' : '#243743',
      image: i === 1 ? 'sample' : '',
      aspect: i === 1 ? 1.5 : 0,
      ...props,
    },
  );
  s.d.nodes.push(n);
  s.sel = [id];
  s.ins = 0;
  s.library = false;
}
function reparent(id, to) {
  const e = s.scene.byId.get(id),
    p = s.scene.byId.get(to);
  if (
    !e ||
    e.locked ||
    p?.locked ||
    e.n.parent === to ||
    id === to ||
    descendants(s.d.nodes, id).some((t) => t.id === to)
  ) {
    notice('不能嵌套到自身、子节点或锁定节点');
    inspector(s);
    return;
  }
  change('调整父级 · ' + e.n.name, () => {
    const n = e.n;
    n.parent = to;
    s.fold.delete(to);
    Object.assign(n, { ax: 0, ay: 0, bx: 0, by: 0, w: e.w, h: e.h, x: 0, y: 0 });
    if (!flow(p?.n)) {
      const now = layout(s.d).byId.get(id);
      shiftWorld(now, e.pivot[0] - now.pivot[0], e.pivot[1] - now.pivot[1]);
    }
    s.sel = [id];
  });
}
function modify(op) {
  const group = movable(s);
  if (!group.length) {
    notice('请先选择未锁定的控件');
    return;
  }
  const all = group.flatMap((e) => [e.n, ...descendants(s.d.nodes, e.n.id)]);
  if (op === 'delete' && all.some((n) => n.locked)) {
    notice('请先解锁子节点');
    return;
  }
  change({ copy: '复制控件', delete: '删除控件', up: '层级前移', down: '层级后移' }[op], () => {
    const d = s.d;
    if (op === 'delete') {
      d.nodes = d.nodes.filter((n) => !all.includes(n));
      d.pairs = d.pairs.filter((p) => !p.split('|').some((id) => all.some((n) => n.id === id)));
      s.sel = [];
      return;
    }
    if (op === 'copy') {
      const map = new Map(all.map((n) => [n.id, uid()]));
      for (const n of all) {
        const copy = clone(n);
        copy.id = map.get(n.id);
        if (map.has(n.parent)) copy.parent = map.get(n.parent);
        else {
          copy.name += ' 副本';
          moveNode(copy, 24, 24);
        }
        d.nodes.push(copy);
      }
      s.sel = group.map((e) => map.get(e.n.id));
      return;
    }
    for (const { n } of op === 'up' ? group : group.reverse()) {
      const siblings = children(d.nodes, n.parent),
        target = siblings[siblings.indexOf(n) + (op === 'up' ? -1 : 1)];
      if (target && !s.sel.includes(target.id)) {
        const a = d.nodes.indexOf(target),
          b = d.nodes.indexOf(n);
        [d.nodes[a], d.nodes[b]] = [n, target];
      }
    }
  });
}
function align(i) {
  const group = movable(s);
  if (!group.length) return;
  const k = i < 3 ? 'x' : 'y',
    t = i < 3 ? 'w' : 'h',
    fraction = (i % 3) / 2;
  let container = group[0].parent?.rect || (group[0].n.safe ? s.scene.safe : s.scene.screen);
  if (group.length > 1) {
    const start = Math.min(...group.map((e) => e.rect[k]));
    container = { [k]: start, [t]: Math.max(...group.map((e) => e.rect[k] + e.rect[t])) - start };
  }
  change('对齐控件', () =>
    group.forEach((e) => {
      const delta = container[k] - e.rect[k] + (container[t] - e.rect[t]) * fraction;
      shiftWorld(e, i < 3 ? delta : 0, i < 3 ? 0 : delta);
    }),
  );
}
function anchor(i) {
  change('应用锚点预设', () =>
    movable(s).forEach(({ n }) => {
      const x = i % 4,
        y = i >> 2;
      if (x !== 3) {
        n.ax = n.bx = x / 2;
        n.x = (n.px - n.ax) * n.w;
      } else {
        n.ax = 0;
        n.bx = 1;
        n.l = n.r = 0;
      }
      if (y !== 3) {
        n.ay = n.by = y / 2;
        n.y = (n.py - n.ay) * n.h;
      } else {
        n.ay = 0;
        n.by = 1;
        n.t = n.b = 0;
      }
    }),
  );
}
function scan(current = false) {
  if (s.view === 1) s.view = 0;
  s.report = current ? [{ w: s.d.w, h: s.d.h, issues: inspect(s.d, s.scene, measure) }] : sweep(s.d, measure);
  s.tab = 1;
  s.collapsed = false;
  log('完成检测 · ' + s.report.length + ' 种分辨率');
  render();
  $('strip').scrollTop = 0;
}
function locate(i, j) {
  const r = s.report[i],
    issue = r.issues[j];
  Object.assign(s.d, { w: r.w, h: r.h });
  s.view = 0;
  fit();
  s.sel = [issue.id];
  s.library = false;
  s.ins = 0;
  let entry = layout(s.d).byId.get(issue.id);
  for (let p = entry?.parent; p; p = p.parent) s.fold.delete(p.n.id);
  if (entry?.scrollParent) {
    const p = entry.scrollParent;
    p.n.scroll = clamp(p.offset + (entry.rect.y - p.rect.y) / layout(s.d).s, 0, p.limit);
  }
  log('定位 ' + issue.name + ' · ' + issue.type);
  render();
  $('layers').querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  $('inspector').scrollTop = 0;
  if (
    entry &&
    (entry.rect.x >= r.w ||
      entry.rect.x + entry.rect.w <= 0 ||
      entry.rect.y >= r.h ||
      entry.rect.y + entry.rect.h <= 0)
  ) {
    s.pan = [
      (r.w / 2 - entry.rect.x - entry.rect.w / 2) * s.frame.z,
      (r.h / 2 - entry.rect.y - entry.rect.h / 2) * s.frame.z,
    ];
    stage(s);
  }
  notice(issue.name + ' · ' + issue.type);
}
function rules() {
  const n = selected(),
    siblings = children(s.d.nodes, n.parent).filter((a) => a !== n);
  modal(
    '预期重叠规则',
    '<p>勾选后，检测时忽略与「' +
      esc(n.name) +
      '」的对应重叠。</p>' +
      (siblings
        .map(
          (t) =>
            '<label class="check"><input type="checkbox" data-key="pair.' +
            t.id +
            '" ' +
            (s.d.pairs.includes(pairKey(t.id, n.id)) ? 'checked' : '') +
            '>' +
            esc(t.name) +
            '</label>',
        )
        .join('') || '<p>没有其他同级节点。</p>'),
  );
}
function preview(e, p) {
  if (!e) return;
  const n = e.n,
    id = n.id,
    d = s.d,
    by = (k) => d.nodes.find((n) => n.id === k);
  if (n.kind === 'Toggle') change('切换开关', () => (n.value = n.value ? 0 : 100));
  else if (n.kind === 'Slider')
    change(
      '调整滑动条',
      () => (n.value = clamp(Math.round((pt(inverse(e.m), p.X, p.Y)[0] / e.w) * 100), 0, 100)),
    );
  else if (n.kind === 'Button') {
    if (d.caseId === 3 && ['gear', 'done'].includes(id) && by('popup'))
      change('切换设置弹窗', () => (by('popup').hidden = id === 'done'));
    else if (d.caseId === 2 && id === 'claim') {
      change('领取奖励', () => {
        n.text = '已 领 取';
        if (by('progress')) Object.assign(by('progress'), { value: 100, text: '星轨进度     100 / 100' });
      });
    } else if (d.caseId === 2 && id === 'close') dispatch('view:0');
    else playButton(d, n, change, notice);
  }
}
function choose(type) {
  const f = $('upload');
  f.accept = type === 'image' ? 'image/png' : '.json,application/json';
  f.value = '';
  f.onchange = safe(async () => {
    if (!f.files.length) return;
    const file = f.files[0];
    if (type === 'image') {
      const [key, resource] = await readPNG(file);
      change('导入 PNG · ' + resource.name, () => {
        s.d.images[key] = resource;
        s.cut.key = key;
      });
      s.cut.borders = Array(4).fill(Math.floor(Math.min(resource.w, resource.h) / 4));
      slicePanel(s);
    } else await replace(JSON.parse(await file.text()), '已导入布局');
  });
  f.click();
}
async function dispatch(act) {
  const [a, k, j] = act.split(':'),
    i = +k,
    d = s.d;
  switch (a) {
    case 'view':
      s.view = i;
      fit();
      show();
      break;
    case 'settings':
      s.ins = 1;
      s.view = 0;
      show('right');
      $('inspector').scrollTop = 0;
      break;
    case 'showleft':
      show('left');
      return;
    case 'showright':
      show('right');
      return;
    case 'case':
      await switchCase(i);
      return;
    case 'rotate':
      resolution(d.h, d.w);
      return;
    case 'res':
      resolution(...resolutions[i]);
      return;
    case 'run':
      scan();
      return;
    case 'current':
      scan(true);
      return;
    case 'tab':
      s.tab = i;
      s.collapsed = false;
      break;
    case 'dock':
      s.collapsed = !s.collapsed;
      break;
    case 'back':
    case 'next':
      $('strip').scrollBy({
        left: (a === 'back' ? -1 : 1) * $('strip').clientWidth * 0.83,
        behavior: 'smooth',
      });
      return;
    case 'pointer':
    case 'hand':
      s.hand = a === 'hand';
      break;
    case 'grid':
    case 'snap':
    case 'guides':
      s[a] = !s[a];
      break;
    case 'fit':
      fit();
      stage(s);
      return;
    case 'minus':
    case 'plus':
      zoom(a === 'minus' ? 0.8 : 1.25);
      return;
    case 'full':
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      return;
    case 'ins':
      s.ins = i;
      $('inspector').scrollTop = 0;
      break;
    case 'add':
    case 'library':
      s.library = a === 'add' ? !s.library : !!i;
      $('layers').scrollTop = 0;
      break;
    case 'new':
      change('创建 ' + kinds[i], () => create(i));
      show();
      $('layers').scrollTop = $('layers').scrollHeight;
      return;
    case 'fold':
      if (s.fold.has(k)) s.fold.delete(k);
      else s.fold.add(k);
      tree(s);
      return;
    case 'hide':
    case 'lock': {
      const e = s.scene.byId.get(k),
        key = a === 'hide' ? 'hidden' : 'locked';
      if (e.parent?.locked || (a === 'hide' && e.locked)) {
        notice('请先解锁节点或父级');
        return;
      }
      change((a === 'hide' ? '显隐 · ' : '锁定状态 · ') + e.n.name, () => (e.n[key] = !e.n[key]));
      return;
    }
    case 'copy':
    case 'delete':
    case 'up':
    case 'down':
      modify(a);
      return;
    case 'align':
      align(i);
      return;
    case 'anchor':
      anchor(i);
      return;
    case 'rules':
      rules();
      return;
    case 'ignore': {
      const v = s.report[i].issues[+j],
        single = s.report.length === 1;
      change('添加预期重叠规则', () => s.d.pairs.push(pairKey(v.id, v.other)));
      scan(single);
      return;
    }
    case 'locate':
      locate(i, +j);
      return;
    case 'undo':
    case 'redo': {
      const [from, to] = a === 'undo' ? [s.past, s.future] : [s.future, s.past];
      if (!from.length) return;
      to.push(s.d);
      s.d = from.pop();
      s.report = null;
      log(a === 'undo' ? '撤销' : '重做');
      await loadAssets(s.d);
      break;
    }
    case 'dismiss':
      dialog.close();
      return;
    case 'help':
      help(d);
      return;
    case 'files':
      await files(s);
      return;
    case 'save':
      await persist('@last', d);
      dialog.close();
      log('保存到本地');
      notice('已保存当前案例，可从「导入导出」恢复');
      break;
    case 'preset': {
      const key = $('presetName').value.trim();
      if (!key || key === '@last' || s.keys.includes(key)) {
        notice('请输入未使用的预设名称');
        return;
      }
      await persist(key, d);
      await files(s);
      return;
    }
    case 'restore':
    case 'load': {
      const data = await recall(a === 'load' ? s.keys[i] : '@last');
      if (!data) throw Error('本浏览器还没有保存的布局');
      await replace(data, '已恢复布局');
      return;
    }
    case 'remove':
      if (confirm('删除预设「' + s.keys[i] + '」？')) {
        await removePreset(s.keys[i]);
        await files(s);
      }
      return;
    case 'orientation': {
      const proposed = orientationPreset(d, new Set(s.scene.list.filter((e) => e.locked).map((e) => e.n.id)));
      const count = (model) => sweep(model, measure).filter((row) => !row.issues.length).length;
      modal(
        '跨方向预设 · ' + cases[d.caseId],
        '<h3>13 种分辨率实测</h3><p>当前通过 ' +
          count(d) +
          ' 种，应用后预计通过 ' +
          count(proposed) +
          ' 种。</p>' +
          '<p>切换至 Anchor 响应式与 Fit。将未锁定按钮的宽高下限设为 120 个参考单位，并扩展横排容器。以 1920 宽的设计稿为例，在 720 宽的手机上，120 个参考单位约为 45 个逻辑像素（DPR 1）。</p>' +
          '<p>保留自定义资源、参考尺寸、安全区和检测规则。应用后可撤销。横屏内容转为竖屏时，仍建议人工检查文字可读性和留白。</p>' +
          btn('applyOrientation', 'scan-line', '应用并复测', '应用并复测', 'primary'),
      );
      return;
    }
    case 'applyOrientation':
      dialog.close();
      change('应用跨方向预设', () => {
        s.d = orientationPreset(d, new Set(s.scene.list.filter((e) => e.locked).map((e) => e.n.id)));
      });
      scan();
      return;
    case 'reset':
      await replace(example(d.caseId), '已重置当前案例');
      return;
    case 'import':
      choose('json');
      return;
    case 'csv':
    case 'export':
      await exportProject(k || 'csv', s);
      dialog.close();
      notice('导出完成');
      return;
    case 'slice': {
      const n = selected();
      if (n?.image) {
        s.cut.key = n.image;
        s.cut.borders = [...n.borders];
      }
      if (!source(s.cut.key) || (s.cut.key.startsWith('png_') && !s.d.images[s.cut.key]))
        s.cut.key = 'sample';
      slicePanel(s);
      return;
    }
    case 'upload':
      choose('image');
      return;
    case 'apply': {
      const n = selected(),
        img = source(s.cut.key);
      const props = {
        image: s.cut.key,
        slice: true,
        borders: [...s.cut.borders],
        skin: '',
        aspect: img.width / img.height,
      };
      change('应用九宫格', () => {
        if (n?.kind === 'Image' && !s.scene.byId.get(n.id).locked) Object.assign(n, props);
        else create(1, { ...props, w: s.cut.w, h: s.cut.h });
      });
      dialog.close();
      return;
    }
  }
  render();
}
function fieldValue(el) {
  if (el.type === 'checkbox') return el.checked;
  if (el.type === 'number' || el.type === 'range') {
    if (!el.value || !Number.isFinite(+el.value)) return;
    const v = clamp(+el.value, +el.min, +el.max);
    return parseFloat(el.step) === 1 ? Math.round(v) : v;
  }
  if (el.tagName === 'SELECT') {
    if (el.dataset.key === 'n.safe') return el.value === 'true';
    if (!['parent', 'cut.key', 'n.image', 'resolution'].includes(el.dataset.key)) return +el.value;
  }
  return el.value;
}
function edit(el, end) {
  const key = el.dataset.key,
    [group, prop, index] = key.split('.'),
    v = fieldValue(el);
  if (group === 'cut') {
    if (v === undefined) return;
    if (index === undefined) s.cut[prop] = v;
    else s.cut[prop][index] = v;
    redrawCut(s);
    return;
  }
  if (group === 'pair') {
    if (end) {
      const pair = pairKey(selected().id, prop);
      change(
        '更新预期重叠规则',
        () => (s.d.pairs = v ? [...s.d.pairs, pair] : s.d.pairs.filter((p) => p !== pair)),
      );
    }
    return;
  }
  if (group === 'resolution') {
    if (end) {
      if (v === 'custom') dispatch('settings');
      else if (+v >= 0) resolution(...resolutions[+v]);
    }
    return;
  }
  if (group === 'parent') {
    if (end) reparent(selected().id, v);
    return;
  }
  if (v === undefined) {
    if (end) {
      if (editStart) s.d = editStart;
      editStart = null;
      render();
    }
    return;
  }
  const target = group === 'n' ? selected() : s.d;
  if (!target) return;
  if ((prop === 'policy' && v === 2 && !s.d.dpi) || (prop === 'dpi' && !v && s.d.policy === 2)) {
    if (end) {
      if (editStart) s.d = editStart;
      editStart = null;
      notice('请先输入大于零的实测 DPI');
      render();
    }
    return;
  }
  if (!editStart) editStart = clone(s.d);
  if (prop === 'insets' && s.d.device !== 7) {
    s.d.insets = insets(s.d);
    s.d.device = 7;
  }
  if (index === undefined) target[prop] = v;
  else target[prop][index] = v;
  if (key === 'n.image') {
    if (v) {
      target.skin = '';
      const img = source(v);
      target.aspect = img.width / img.height;
    } else {
      target.slice = false;
      target.aspect = 0;
    }
  }
  if (prop === 'match' && $('match')) $('match').textContent = v;
  if (['w', 'h'].includes(prop) && target === s.d) fit();
  if (end) {
    record(editStart, '修改 ' + (target.name || '画布') + ' · ' + prop);
    editStart = null;
    render();
  } else update();
}
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.dataset.key && el.tagName !== 'SELECT' && el.type !== 'checkbox') edit(el, false);
});
document.addEventListener('change', (ev) => {
  if (ev.target.dataset.key) edit(ev.target, true);
});
document.addEventListener(
  'click',
  safe(async (ev) => {
    const button = ev.target.closest('button'),
      row = ev.target.closest('.node');
    if (!ev.target.closest('aside') && !ev.target.closest('dialog')) show();
    if (button?.dataset.act) {
      await dispatch(button.dataset.act);
      return;
    }
    if (row) {
      select(row.dataset.id, ev.shiftKey || ev.ctrlKey || ev.metaKey);
      $('inspector').scrollTop = 0;
    }
  }),
);
$('layers').addEventListener('dragstart', (ev) => {
  dragId = ev.target.closest('.node')?.dataset.id;
  if (dragId) ev.dataTransfer.setData('text/plain', dragId);
});
$('layers').addEventListener('dragover', (ev) => {
  const row = ev.target.closest('[data-id]');
  if (row && dragId) {
    ev.preventDefault();
    row.classList.add('drop');
  }
});
$('layers').addEventListener('dragleave', (ev) => ev.target.closest('[data-id]')?.classList.remove('drop'));
$('layers').addEventListener('drop', (ev) => {
  ev.preventDefault();
  const row = ev.target.closest('[data-id]');
  if (row && dragId) reparent(dragId, row.dataset.id);
  dragId = null;
});
document.addEventListener('dragend', () => {
  dragId = null;
  document.querySelectorAll('.drop').forEach((el) => el.classList.remove('drop'));
});
document.addEventListener(
  'keydown',
  safe(async (ev) => {
    if (ev.key === 'Enter' && ev.target.matches('input[data-key]')) ev.target.blur();
    if (dialog.open || /INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)) return;
    const cmd = ev.metaKey || ev.ctrlKey,
      k = ev.key.toLowerCase(),
      map = cmd
        ? { s: 'save', d: 'copy', z: ev.shiftKey ? 'redo' : 'undo', y: 'redo' }
        : { delete: 'delete', backspace: 'delete', h: 'hand', v: 'pointer', f: 'fit', escape: 'view:0' };
    if (map[k]) {
      ev.preventDefault();
      await dispatch(map[k]);
      return;
    }
    if (k.startsWith('arrow') && s.view === 0 && s.sel.length) {
      ev.preventDefault();
      const t = ev.shiftKey ? 10 : 1;
      change('方向键微调', () =>
        movable(s).forEach((e) =>
          moveNode(
            e.n,
            k === 'arrowright' ? t : k === 'arrowleft' ? -t : 0,
            k === 'arrowdown' ? t : k === 'arrowup' ? -t : 0,
          ),
        ),
      );
    }
  }),
);
await Promise.all([samples(), loadAssets(s.d)]);
log('载入 ' + cases[0]);
render();
attachStage(s, { render, record, select, preview, zoom, update });
setInterval(() => {
  if (s.d.caseId !== 2) return;
  const n = s.d.nodes.find((n) => n.skin === 'timer');
  if (!n || !/^剩余  \d+ 天  \d+:\d+:\d+$/.test(n.text)) return;
  const [days, h, m, sec] = n.text.match(/\d+/g).map(Number);
  const a = Math.max(0, days * 86400 + h * 3600 + m * 60 + sec - 1),
    two = (v) => String(Math.floor(v)).padStart(2, '0');
  if (!document.activeElement?.matches('[data-key="n.text"]'))
    n.text =
      '剩余  ' +
      two(a / 86400) +
      ' 天  ' +
      two((a / 3600) % 24) +
      ':' +
      two((a / 60) % 60) +
      ':' +
      two(a % 60);
  stage(s);
}, 1000);
