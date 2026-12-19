import { inventory, restore, simulate, sorts, verbs } from './core.js';
import {
  find,
  def,
  list,
  shape,
  size,
  containers,
  categories,
  price,
  accessible,
  check,
} from './model.js';
import { screen, art, info, btn, ib, select, actions, analysis, entries, money, esc } from './view.js';
import { help } from './help.js';
import { runChecks } from './checks.js';

const $ = (q) => document.querySelector(q),
  all = (q) => Array.from(document.querySelectorAll(q));
const read = async (f) => {
  const response = await fetch('./' + f + '.json');
  if (!response.ok) throw Error('无法读取 ' + f + '.json');
  return response.json();
};
const [data, { recipes }] = await Promise.all([read('items'), read('recipes')]).catch((error) => {
  $('.loading').textContent = '配置加载失败，请刷新重试 · ' + error.message;
  throw error;
});
const app = $('#app'),
  dialog = $('#dialog'),
  tooltip = $('#tooltip'),
  menu = $('#menu'),
  ghost = $('#ghost'),
  mark = $('#mark');
const key = 'flora.inventory.exp038',
  settingsKey = key + '.skin';
let loaded,
  warning = '',
  theme = 'tactical',
  timer,
  drag,
  longPress,
  hover,
  menuID,
  dialogCommit,
  fileKind,
  dragOp,
  dragError;
try {
  const raw = localStorage.getItem(key);
  theme = localStorage.getItem(settingsKey) || theme;
  if (raw) {
    try {
      loaded = restore(raw, data, recipes);
    } catch (e) {
      localStorage.setItem(key + '.invalid', raw);
      warning = '存档校验失败，已保留异常副本并载入默认数据 · ' + e.message;
    }
  }
} catch {
  warning = '浏览器存储不可用，请手动导出存档';
}
const core = inventory(data, recipes, loaded);
let s = core.state;
const u = {
  theme,
  tab: 'equip',
  side: 0,
  id: list(s, 'bag').find((a) => a.type === 'ar')?.id || list(s, 'bag')[0]?.id,
  dev: false,
  recipes,
  cat: '',
  shopCat: '',
  q: '',
  filter: '',
  events: [],
  tests: [],
  saved: '本地存档',
  sort: 'space',
  rotate: true,
};
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(s));
    localStorage.setItem(settingsKey, u.theme);
    u.saved = '已自动保存';
  } catch {
    u.saved = '未保存 · 请导出';
  }
}
function toast(message, error = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' error' : '');
  el.textContent = message;
  $('#toasts').replaceChildren(el);
  setTimeout(() => el.remove(), error ? 3700 : 2200);
}
function hideTip() {
  clearTimeout(hover);
  tooltip.hidden = true;
}
function hideMenu() {
  menu.hidden = true;
  menuID = undefined;
}
function tick() {
  const now = Date.now();
  all('[data-timer]').forEach(
    (el) => (el.textContent = Math.max(0, Math.ceil((el.dataset.timer - now) / 1000)) + ' s'),
  );
  if (s.job && s.job.end <= now) {
    const ev = core.dispatch({ op: 'finish' });
    if (!ev.ok) {
      core.dispatch({ op: 'cancel' });
      toast('产出失败，材料已退还 · ' + ev.note, true);
    }
  }
}
function render() {
  hideTip();
  hideMenu();
  const keep = [
    '.navlist',
    '.otherbody',
    '.scrollList',
    '#entries',
    '.gridspace',
    '.debugcols>div:nth-child(2)',
  ];
  const scroll = keep.map((k) => [$(k)?.scrollLeft || 0, $(k)?.scrollTop || 0]);
  document.body.dataset.theme = u.theme;
  app.innerHTML = screen(s, u);
  keep.forEach((k, i) => $(k)?.scrollTo(...scroll[i]));
  if (u.filter)
    all('[data-grid="bag"] [data-id]').forEach((el) =>
      el.classList.toggle('dim', def(s, find(s, +el.dataset.id)).category !== u.filter),
    );
  all('[data-timer]').forEach(
    (el) => (el.textContent = Math.max(0, Math.ceil((el.dataset.timer - Date.now()) / 1000)) + ' s'),
  );
  clearTimeout(timer);
  const next = Math.min(...s.buffs.map((b) => b.end).filter((t) => t > Date.now()));
  if (isFinite(next)) timer = setTimeout(render, next - Date.now() + 50);
}
core.subscribe((e, next) => {
  s = next;
  u.events.unshift(e);
  u.events.length = Math.min(60, u.events.length);
  if (e.ok) {
    save();
    if (e.report) u.report = e.report;
    if (['load', 'reset'].includes(e.op)) {
      u.id = list(s, 'bag')[0]?.id;
      u.report = null;
      u.filter = '';
      u.tab = 'equip';
      u.side = 0;
    }
    const a = find(s, u.id);
    if (!a || (!accessible(a) && a.c !== u.tab)) u.id = list(s, 'bag')[0]?.id;
  }
  toast((e.ok ? verbs[e.op] + ' ' : '') + e.note, !e.ok);
  render();
});
function send(op, fields = {}) {
  return core.dispatch({ op, ...fields });
}
function modal(title, content, commit) {
  hideTip();
  hideMenu();
  dialogCommit = commit;
  dialog.innerHTML = `<div class="dialoghead"><h2>${esc(title)}</h2>${ib('close', 'x', '关闭')}</div><div class="dialogbody">${content}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
const confirmButton = (text = '确认') => btn('confirm', text, 'check', 'primary');
function confirmOp(title, note, op, fields = {}) {
  const rev = s.rev;
  modal(title, `<p>${esc(note)}</p>${confirmButton()}`, () => send(op, { ...fields, rev }));
}
function detail(a, expand = false) {
  if (!a) return;
  u.id = a.id;
  u.side = 0;
  render();
  if (expand) modal('物品详情', info(s, a, true) + `<div class="actions">${actions(s, u, a)}</div>`);
}
function use(a) {
  if (!a) return toast('快捷栏未绑定', true);
  if (a.c === 'shop') return trade(true, [a]);
  if (!accessible(a)) return transfer(a);
  const d = def(s, a);
  if (d.slot) return send('move', { id: a.id, c: a.c === 'equip' ? 'bag' : 'equip' });
  return send('use', { id: a.id });
}
function transfer(a) {
  if (!a) return;
  if (a.c === 'shop') return trade(true, [a]);
  if (u.tab === 'shop' && a.c === 'bag') return trade(false, [a]);
  const c = a.c === 'bag' ? (u.tab === 'ground' ? 'ground' : 'store') : 'bag';
  send('move', { id: a.id, c });
}
function rotate(a) {
  if (!a || s.mode !== 'grid' || !def(s, a).rotatable || !['bag', 'ground', 'store'].includes(a.c))
    return toast('此处无法旋转', true);
  send('move', { id: a.id, c: a.c, x: a.x, y: a.y, r: !a.r, rotateOnly: true });
}
function quantity(a, type) {
  const split = !!a,
    max = split ? a.qty - 1 : Math.min(5000, s.db[type].maxStack * 5),
    rev = s.rev;
  if (max < 1) return toast('数量不足，无法拆分', true);
  modal(
    split ? '拆分 · ' + def(s, a).name : '测试生成 · ' + s.db[type].name,
    `<label>数量（1–${max}）</label><input id="amount" type="number" min="1" max="${max}" value="${split ? Math.floor(a.qty / 2) : 1}"><div class="flex">${btn('one', '单个')}${split ? btn('half', '平均拆分', '', '', 'data-half="' + Math.floor(a.qty / 2) + '"') : ''}</div>${confirmButton(split ? '确认拆分' : '生成到背包')}`,
    () => send(split ? 'split' : 'spawn', { type, id: a?.id, qty: +$('#amount').value, rev }),
  );
}
function trade(buy, items) {
  const rev = s.rev;
  const targets = items.filter((a) => def(s, a).tradeable && !a.bound);
  if (!targets.length) return toast('没有可交易的商品', true);
  const lines = () =>
    all('[data-trade]')
      .map((el) => ({ id: +el.dataset.trade, qty: +el.value }))
      .filter((line) => line.qty !== 0);
  modal(
    (buy ? '购买' : '出售') + '确认',
    `<p>金币余额　${money(s.coins)}　·　填写交易数量</p><div class="tradeList">${targets.map((a) => `<div class="line"><div class="sample">${art(def(s, a))}</div><span>${esc(def(s, a).name)}<small>单价 ${money(price(s, a, buy))} · 库存 ${a.qty}</small></span><input type="number" aria-label="${esc(def(s, a).name)}数量" value="${items.length === 1 ? 1 : 0}" data-trade="${a.id}" min="0" max="${a.qty}"></div>`).join('')}</div><div class="cost gold"></div>${confirmButton(buy ? '确认购买' : '确认出售')}`,
    () => send('trade', { buy, lines: lines(), rev }),
  );
  const calc = () =>
    ($('.cost').textContent =
      '合计　' +
      money(lines().reduce((sum, l) => sum + price(s, find(s, l.id), buy) * l.qty, 0)) +
      ' 金币');
  $('.tradeList').oninput = calc;
  calc();
}
const exportsMap = {
  items: '物品数据库',
  state: '完整背包存档',
  loadout: '装备配置',
  limits: '容器配置',
  recipes: '制作配方',
};
function files() {
  modal(
    '本地存档与数据',
    `<p>${u.saved} · v${s.version} · REV ${s.rev}。自动保存到当前浏览器，导出完整存档可跨浏览器恢复。</p>
 ${Object.entries(exportsMap)
   .map(
     ([k, t]) =>
       `<div class="line"><span>${t}</span><div class="flex">${btn('export', '导出', 'download', '', `data-kind="${k}"`)}${btn('import', '导入', 'upload', '', `data-kind="${k}"`)}</div></div>`,
   )
   .join('')}
 <p>物品库按新 ID 追加，字段结构可参考导出的 JSON，icon 使用 0–47。装备配置按实例 ID 恢复，需有对应物品。容器仅配置仓库、地面及战利品箱尺寸。</p>
 ${btn('shot', '导出当前界面 PNG', 'camera')}${btn('csv', '运行测试并导出 CSV', 'clipboard-list')}`,
  );
}
function download(filename, url) {
  const a = document.createElement('a');
  a.download = 'EXP038-' + filename;
  a.href = url;
  a.click();
  if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function output(name, text, mime = 'application/json') {
  download(name, URL.createObjectURL(new Blob([text], { type: mime })));
}
function exportFile(k) {
  const obj = {
    items: { items: Object.values(s.db) },
    state: s,
    loadout: { loadout: Object.fromEntries(list(s, 'equip').map((a) => [a.slot, a.id])) },
    limits: { limits: s.limits },
    recipes: { recipes: s.recipes || recipes },
  }[k];
  output(k + '.json', JSON.stringify({ version: 2, ...obj }, null, 2));
}
$('#file').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    check(f.size < 4000000, '文件超过 4 MB');
    const raw = await f.text(),
      json = JSON.parse(raw),
      k = fileKind;
    const o =
      k === 'state'
        ? { op: 'load', raw }
        : { op: k === 'items' ? 'import' : k, data: k === 'items' ? json : json[k] };
    if (k === 'state') restore(raw, data, recipes);
    else {
      check(json.version === 2, '需要 version 2 配置');
      simulate(s, o, recipes);
    }
    confirmOp(
      '导入' + exportsMap[k],
      f.name + ' · 校验通过。' + (k === 'items' ? '同 ID 的相同条目会跳过。' : '将替换当前对应数据。'),
      o.op,
      o,
    );
  } catch (err) {
    modal('导入失败', `<p class="bad">${esc(err.message)}</p>${btn('files', '返回')}`);
  }
};
async function screenshot() {
  dialog.close();
  hideMenu();
  hideTip();
  try {
    if (!window.htmlToImage) await import('./html-to-image.js');
    await Promise.all(all('#app img').map((el) => el.decode().catch(() => {})));
    download(
      'inventory.png',
      await window.htmlToImage.toPng(app, {
        backgroundColor: getComputedStyle(document.body).getPropertyValue('--bg'),
        pixelRatio: Math.min(2, devicePixelRatio),
        skipFonts: true,
      }),
    );
  } catch (e) {
    toast('截图导出失败 · ' + e.message, true);
  }
}
function openMenu(a, x, y, index) {
  hideTip();
  if (!a) return;
  u.id = a.id;
  u.side = 0;
  menuID = a.id;
  menu.innerHTML =
    index !== undefined ? btn('unbind', '取消绑定', 'x', '', `data-index="${index}"`) : actions(s, u, a);

  position(menu, x, y);
}
function position(el, x, y) {
  el.hidden = false;
  el.style.left = Math.max(6, Math.min(x + 12, innerWidth - el.offsetWidth - 8)) + 'px';
  el.style.top = Math.max(6, Math.min(y + 12, innerHeight - el.offsetHeight - 8)) + 'px';
}
function handle(b) {
  const { act, c, type, index, tab, kind } = b.dataset;
  const id = menuID || u.id,
    a = find(s, id);
  if (act !== 'confirm' && act !== 'one' && act !== 'half' && act !== 'export' && act !== 'import')
    dialog.close();
  hideMenu();
  hideTip();
  switch (act) {
    case 'confirm': {
      const run = dialogCommit;
      if (!run) break;
      if (!all('dialog input').every((el) => el.reportValidity())) return;
      dialogCommit = null;
      dialog.close();
      run();
      break;
    }
    case 'close':
      break;
    case 'files':
      files();
      break;
    case 'help':
      modal('实验说明 · EXP-038', help);
      break;
    case 'export':
      exportFile(kind);
      break;
    case 'import':
      fileKind = kind;
      $('#file').value = '';
      $('#file').click();
      break;
    case 'shot':
      screenshot();
      break;
    case 'play':
    case 'dev':
      u.dev = act === 'dev';
      if (u.dev && !u.tests.length) u.tests = runChecks(data, recipes);
      render();
      break;
    case 'tab':
      u.tab = tab;
      u.side = 0;
      if (!accessible(a)) u.id = list(s, 'bag')[0]?.id;
      render();
      $('.navlist .active')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      break;
    case 'stats':
    case 'side':
      u.side = act === 'stats' ? 1 : +b.dataset.side;
      render();
      if (act === 'stats' && innerWidth <= 960) $('.inspector').scrollIntoView({ block: 'nearest' });
      break;
    case 'pick':
      detail(find(s, +b.dataset.pick), innerWidth <= 960);
      break;
    case 'transfer':
      send('move', { id, c: a.c === 'bag' ? 'store' : 'bag' });
      break;
    case 'drop':
      send('move', { id, c: 'ground' });
      break;
    case 'use':
      use(a);
      break;
    case 'rotate':
      rotate(a);
      break;
    case 'split':
      quantity(a);
      break;
    case 'spawn':
      quantity(null, type);
      break;
    case 'one':
    case 'half':
      $('#amount').value = b.dataset.half || 1;
      break;
    case 'bind':
      modal(
        '绑定快捷栏',
        `<p>${esc(def(s, a).name)} · 选择快捷键</p><div class="flex">${s.bar.map((v, i) => btn('key', String(i + 1) + (v ? ' · ' + esc(def(s, find(s, v)).name) : ''), '', '', `data-index="${i}"`)).join('')}</div>`,
      );
      break;
    case 'key':
    case 'unbind':
      send('bind', { id: act === 'key' ? id : null, index: +index });
      break;
    case 'emptyKey': {
      const pos = +b.closest('.hot').dataset.index;
      modal(
        '绑定快捷键 ' + (pos + 1),
        `<div class="flex">${s.items
          .filter(accessible)
          .map((item) =>
            btn(
              'setkey',
              esc(def(s, item).name) + ' × ' + item.qty,
              '',
              '',
              `data-index="${pos}" data-pick="${item.id}"`,
            ),
          )
          .join('')}</div>`,
      );
      break;
    }
    case 'setkey':
      send('bind', { index: +index, id: +b.dataset.pick });
      break;
    case 'filter':
      modal(
        '分类高亮',
        `<p>保留原有坐标，其他类别的物品将变暗。</p><div class="flex">${['', ...categories].map((k) => btn('category', k || '全部', '', k === u.filter ? 'primary' : '', `data-filter="${k}"`)).join('')}</div>`,
      );
      break;
    case 'category':
      u.filter = b.dataset.filter;
      render();
      break;
    case 'report':
      modal('空间与整理分析', analysis(s, u.report));
      break;
    case 'sortConfig':
      modal(
        '整理选项',
        `<p>自动合并兼容堆叠，再进行 First Fit 启发式整理。</p>${select('sortBy', sorts, u.sort)}<label><input id="rotate" type="checkbox" ${u.rotate ? 'checked' : ''}>允许旋转</label>${confirmButton('整理' + containers[c])}`,
        () => {
          u.sort = $('#sortBy').value;
          u.rotate = $('#rotate').checked;
          send('sort', { c, sort: u.sort, rotate: u.rotate });
        },
      );
      break;
    case 'sort':
      send('sort', { c, sort: u.sort, rotate: u.rotate });
      break;
    case 'deposit':
    case 'withdraw':
      send('batch', {
        from: act === 'deposit' ? 'bag' : u.tab,
        c: act === 'deposit' ? 'store' : 'bag',
        category: act === 'deposit' ? u.filter : '',
      });
      break;
    case 'trade': {
      const target = find(s, +b.dataset.buyid) || a;
      trade(target.c === 'shop', [target]);
      break;
    }
    case 'buyMany':
    case 'sellMany':
      trade(act === 'buyMany', list(s, act === 'buyMany' ? 'shop' : 'bag'));
      break;
    case 'craft':
      send('craft', { type });
      break;
    case 'exercise':
    case 'cancel':
    case 'fill':
      send(act);
      break;
    case 'reset':
      confirmOp(
        '恢复默认数据',
        '将替换当前所有容器、角色、配方和自定义物品，建议先导出完整存档。',
        'reset',
      );
      break;
    case 'clear':
      modal(
        '清空测试容器',
        `<p>此操作将删除所选容器的全部实例。</p>${select('clearTarget', Object.fromEntries(['bag', 'store', 'loot', 'ground', 'overflow'].map((k) => [k, containers[k]])), 'bag')}${confirmButton('确认清空')}`,
        () => send('clear', { c: $('#clearTarget').value }),
      );
      break;
    case 'limits':
      modal(
        '容器尺寸',
        `<p>每个容器可设 6–12 列，5–16 行。缩小前应移走越界物品。</p>${Object.entries(s.limits)
          .map(
            ([k, v]) =>
              `<div class="line">${containers[k]}<input aria-label="列" id="w${k}" type="number" min="6" max="12" value="${v[0]}"> × <input aria-label="行" id="h${k}" type="number" min="5" max="16" value="${v[1]}"></div>`,
          )
          .join('')}${confirmButton()}`,
        () =>
          send('limits', {
            data: Object.fromEntries(
              Object.keys(s.limits).map((k) => [k, [+$('#w' + k).value, +$('#h' + k).value]]),
            ),
          }),
      );
      break;
    case 'test':
    case 'csv':
      u.tests = runChecks(data, recipes);
      render();
      if (act === 'csv')
        output(
          'tests.csv',
          '\ufeff测试,结果,毫秒,原因\r\n' +
            u.tests
              .map((t) =>
                [t.title, t.ok ? 'PASS' : 'FAIL', t.ms, t.error]
                  .map((x) => '"' + String(x).replaceAll('"', '""') + '"')
                  .join(','),
              )
              .join('\r\n'),
          'text/csv;charset=utf-8',
        );
      break;
  }
}
document.addEventListener('change', (e) => {
  const { id, value } = e.target;
  if (id === 'mode') send('mode', { mode: value });
  if (id === 'theme') {
    u.theme = value;
    save();
    render();
  }
  if (id === 'cat' || id === 'shopCat') {
    u[id] = value;
    render();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'query') {
    u.q = e.target.value;
    $('#entries').innerHTML = entries(s, u);
  }
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b) {
    handle(b);
    return;
  }
  const el = e.target.closest('[data-id]');
  if (el && e.detail === 0) detail(find(s, +el.dataset.id), true);
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  }
});
document.addEventListener('contextmenu', (e) => {
  const el = e.target.closest('[data-id]');
  if (!el) return;
  e.preventDefault();
  endDrag();
  openMenu(find(s, +el.dataset.id), e.clientX, e.clientY, el.closest('.hot')?.dataset.index);
});
document.addEventListener('pointerover', (e) => {
  const el = e.target.closest('[data-id]');
  if (!el || e.pointerType !== 'mouse' || drag || !menu.hidden || dialog.open) return;
  hideTip();
  hover = setTimeout(() => {
    const a = find(s, +el.dataset.id);
    if (!a || !el.isConnected) return;
    tooltip.innerHTML = info(s, a, true) + '<p>右键操作 · Shift 转移 · Ctrl 拆分</p>';
    position(tooltip, e.clientX, e.clientY);
  }, 430);
});
document.addEventListener('pointerout', hideTip);
document.addEventListener('scroll', hideTip, true);
window.addEventListener('blur', () => {
  endDrag();
  hideTip();
  hideMenu();
});
let previousClick;
function endDrag() {
  clearTimeout(longPress);
  drag?.el.classList.remove('dragging');
  drag = dragOp = null;
  ghost.hidden = mark.hidden = true;
}
function preview(x, y) {
  const { a, el } = drag,
    d = def(s, a);
  const target = document.elementFromPoint(x, y);
  const grid = target?.closest('[data-grid]'),
    socket = target?.closest('[data-slot]'),
    key = target?.closest('.hot');
  drag.x = x;
  drag.y = y;
  dragOp = null;
  dragError = '';
  let rect = (key || socket)?.getBoundingClientRect();
  let w = el.offsetWidth,
    h = el.offsetHeight;
  if (key) dragOp = { op: 'bind', id: a.id, index: +key.dataset.index };
  else if (socket) dragOp = { op: 'move', c: 'equip', slot: socket.dataset.slot, id: a.id };
  else if (grid) {
    const c = grid.dataset.grid,
      box = grid.getBoundingClientRect();
    const unit = box.width / shape(s, c)[0];
    const [cols, rows] = size(s, a, c, drag.r);
    w = unit * cols;
    h = unit * rows;
    const left = Math.floor((x - box.left) / unit) - Math.min(cols - 1, Math.floor(drag.dx * cols));
    const top = Math.floor((y - box.top) / unit) - Math.min(rows - 1, Math.floor(drag.dy * rows));
    dragOp = { op: 'move', id: a.id, c, x: left, y: top, r: drag.r };
    rect = { left: box.left + left * unit, top: box.top + top * unit, width: w, height: h };
  } else if (!target?.closest('.hot') && target?.closest('.equipment') && d.slot)
    dragOp = { op: 'move', id: a.id, c: 'equip' };
  if (dragOp) {
    dragOp.rev = drag.rev;
    try {
      simulate(s, dragOp, recipes);
    } catch (e) {
      dragError = e.message;
    }
  }
  ghost.hidden = false;
  ghost.classList.toggle('invalid', !!dragError);
  ghost.innerHTML = art(d, drag.r);
  Object.assign(ghost.style, {
    left: x - w * drag.dx + 'px',
    top: y - h * drag.dy + 'px',
    width: w + 'px',
    height: h + 'px',
  });
  ghost.style.setProperty('--ar', w / h);
  mark.hidden = !rect;
  if (rect) {
    mark.className = dragError ? 'no' : '';
    for (const k of ['left', 'top', 'width', 'height']) mark.style[k] = rect[k] + 'px';
  }
}
document.addEventListener('pointerdown', (e) => {
  hideTip();
  if (!menu.contains(e.target)) hideMenu();
  const el = e.target.closest('[data-id]');
  if (!el || e.button !== 0 || !e.isPrimary) return;
  endDrag();
  const a = find(s, +el.dataset.id);
  if (!a) return;
  const box = el.getBoundingClientRect(),
    x = e.clientX,
    y = e.clientY;
  drag = {
    a,
    el,
    x,
    y,
    pointer: e.pointerId,
    r: s.mode === 'grid' && a.r,
    rev: s.rev,
    dx: (x - box.left) / box.width,
    dy: (y - box.top) / box.height,
    startX: x,
    startY: y,
  };
  el.setPointerCapture(e.pointerId);
  if (e.pointerType !== 'mouse')
    longPress = setTimeout(() => {
      endDrag();
      openMenu(a, x, y, el.closest('.hot')?.dataset.index);
    }, 480);
});
document.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.pointer) return;
  if (!drag.active && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
  clearTimeout(longPress);
  drag.active = true;
  drag.el.classList.add('dragging');
  preview(e.clientX, e.clientY);
});
document.addEventListener('pointercancel', endDrag);
document.addEventListener('pointerup', (e) => {
  if (!drag || e.pointerId !== drag.pointer) return;
  const { a, el, active } = drag,
    operation = dragOp;
  endDrag();
  if (active) {
    if (operation) {
      u.id = a.id;
      u.side = 0;
      core.dispatch(operation);
    }
    return;
  }
  if (el.closest('.hot')) return use(a);
  if (e.shiftKey) return transfer(a);
  if (e.ctrlKey || e.metaKey) return quantity(a);
  if (previousClick?.id === a.id && Date.now() - previousClick.t < 300 && e.pointerType === 'mouse') {
    previousClick = null;
    return use(a);
  }
  previousClick = { id: a.id, t: Date.now() };
  detail(a, e.pointerType !== 'mouse' || innerWidth <= 960);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    endDrag();
    hideTip();
    hideMenu();
    return;
  }
  if (
    e.repeat ||
    dialog.open ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.target.closest('input,select,textarea')
  )
    return;
  const k = e.key.toLowerCase();
  if (drag) {
    if (k === 'r' && s.mode === 'grid' && def(s, drag.a).rotatable) {
      drag.r = !drag.r;
      const { dx, dy } = drag;
      drag.dx = 1 - dy;
      drag.dy = dx;
      preview(drag.x, drag.y);
    }
    return;
  }
  const a = find(s, +e.target.closest('[data-id]')?.dataset.id || u.id);
  if (/^[1-8]$/.test(k)) {
    e.preventDefault();
    use(find(s, s.bar[+k - 1]));
  }
  if (k === 'r') rotate(a);
  if (k === 'e') use(a);
  if (k === 't') transfer(a);
});
save();
render();
setInterval(tick, 250);
if (warning) toast(warning, true);
if (location.hash === '#guide') modal('实验说明 · EXP-038', help);
