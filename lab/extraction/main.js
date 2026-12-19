import {
  fields,
  defaults,
  kits,
  strategies,
  presets,
  zones,
  cases,
  colors,
  grades,
  parts,
  equip,
  guards,
  rng,
  zone,
  clamp,
  add,
  start,
  pool,
  summary,
  dist,
  visible,
  sum,
  cargo,
  meds,
  reserve,
  speed,
} from './core.js';
import { enter, near, pickUp, discard, action, step, end, log } from './field.js';
import { paint } from './map.js';
import { $, money, sign, pct, time, color, esc, table, report, download, storage } from './report.js';
import { gun, gearRows, bagView, bar, row, btn } from './ui.js';
const key = 'flora:extraction:1';
let memory;
try {
  memory = JSON.parse(localStorage.getItem(key));
} catch {}
let state = memory || {
  cfg: { ...defaults },
  balance: defaults.fund,
  stock: 0,
  kit: 1,
  sel: [...presets[1]],
  policy: 1,
  n: 1000,
  seed: 202612,
  history: [],
  configs: [],
  manual: [],
  serial: 1,
  track: [],
  run: null,
  auto: false,
};
const ui = { auto: state.auto, layer: 0, over: false, trackOn: true, track: state.track, cfg: state.cfg };
const pointer = {},
  keys = new Set(),
  popup = $('popup');
let s = state.run,
  paused = !!s,
  worker = null,
  batchData = null,
  progress = 0,
  dialog = '',
  selected = -1,
  drag,
  toastTimer,
  lastBag,
  lastLog;
let updates = 0,
  dirty = true,
  manualNotice = '',
  saveFailed = false;
const params = () => state.cfg,
  kit = () => equip(state.sel, state.cfg),
  title = () => kits[state.kit];
const plan = () => ({
  cfg: { ...state.cfg },
  sel: [...state.sel],
  label: title(),
  seed: state.seed,
  policy: state.policy,
  n: state.n,
});
const redraw = () => {
  dirty = true;
};
function notify(t) {
  $('toast').textContent = t;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), 3300);
}
function save() {
  state.run = s;
  state.auto = ui.auto;
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    if (!saveFailed) notify('存档空间不足，请导出数据');
    saveFailed = true;
  }
}
function clearInput() {
  keys.clear();
  pointer.tap = pointer.fire = false;
}
function openBox(type, name, content) {
  clearInput();
  dialog = type;
  $('inner').innerHTML =
    `<div class="heading"><h2><span class="bars">///</span>${name}</h2>${btn('close', '×', 'icon')}</div>${content}`;
  if (!popup.open) popup.showModal();
  $('close').onclick = closeBox;
}
function closeBox() {
  popup.close();
  dialog = '';
  selected = -1;
  redraw();
  if (s) sync(true);
}
popup.oncancel = (e) => {
  e.preventDefault();
  closeBox();
};
function confirmBox(name, msg, fn, yes = '确认') {
  openBox(
    'confirm',
    name,
    `<p class="prose">${msg}</p><div class="tools">${btn('cancel', '取消')}${btn('ok', yes, 'primary')}</div>`,
  );
  $('cancel').onclick = closeBox;
  $('ok').onclick = () => {
    closeBox();
    fn();
  };
}
function dataset() {
  return ui.auto
    ? batchData
    : state.manual.length
      ? { name: '手动实战 · 当前账户', auto: false, rows: state.manual }
      : null;
}
function refreshReport() {
  report(dataset(), state.history).catch(() => notify('图表模块未能加载，请刷新页面重试'));
}
function model() {
  const z = zones[+$('target').value],
    p = +$('prob').value / 100,
    q = params(),
    h = kit();
  const L = pool(z, q).ev * 3,
    R = Math.floor(
      0.8 * h.base +
        ((Math.max(0, state.sel[3] - 1) * 320 + Math.max(0, state.sel[4] - 1) * 490) * q.price) / 100,
    );
  const ev = (L + R) * (p + (1 - p) * (1 - q.loss / 100)) - h.cost;
  $('probv').textContent = Math.round(p * 100) + '%';
  $('expected').textContent = sign(ev) + ' 币';
  $('theory').textContent = '预计货值 ' + money(L) + '　装备残值 ' + money(R) + '　战前投入 ' + money(h.cost);
  $('rates').innerHTML = table(
    ['区域', '补给箱', '出货率', '史诗及以上 / 出货', '每箱期望', '基准哨位 × 密度'],
    zones.map((t) => {
      const v = pool(t, q);
      return [
        t.name,
        cases.filter((b) => b.z === t.id).length,
        pct(v.chance),
        pct(sum(v.weights, (i) => (i.r >= 3 ? i.weight : 0)) / v.total),
        money(v.ev),
        ((t.count * q.density) / 100).toFixed(1),
      ];
    }),
  );
}
$('target').innerHTML = zones.map((z) => `<option value="${z.id}">${z.name}</option>`).join('');
$('target').value = '2';
$('target').onchange = $('prob').oninput = model;
function layers() {
  for (const el of document.querySelectorAll('[data-layer]'))
    el.classList.toggle('active', +el.dataset.layer === ui.layer);
  $('path').classList.toggle('on', ui.trackOn);
  $('legend').innerHTML = [
    '<span><b style="color:#c8ff00">●</b>我方</span><span><b style="color:#ffd782">⊞</b>补给箱</span><span><b style="color:#ff886e">◆</b>巡逻哨</span><span><b style="color:#66f5c0">↙</b>撤离点</span><span>南堤免费 · 东闸 ≥ ' +
      money(params().gate) +
      '</span>',
    '<span><b style="color:#ffe25b">▰</b>低</span><span><b style="color:#ff9147">▰</b>中</span><span><b style="color:#ff4f42">▰</b>高</span><span>数字为地段基准风险 · 热斑显示巡逻范围</span>',
    '<span><b style="color:#56ffbe">⊞</b>未开启的补给箱</span><span>数字为该区单箱理论均值（币）</span>',
  ][ui.layer];
  redraw();
}
document.querySelectorAll('[data-layer]').forEach(
  (el) =>
    (el.onclick = () => {
      ui.layer = +el.dataset.layer;
      layers();
    }),
);
$('path').onclick = () => {
  ui.trackOn = !ui.trackOn;
  layers();
  if (!s && !ui.track.length) notify('完成实战后可回看移动轨迹');
};
function opts(a, value) {
  return a.map((x, i) => `<option value="${i}" ${i === value ? 'selected' : ''}>${x}</option>`).join('');
}
function layout() {
  const h = kit(),
    auto = ui.auto,
    q = params(),
    budget = auto ? q.fund : state.balance;
  ui.cfg = q;
  ui.watch = guards(q, rng(state.seed));
  ui.track = state.track;
  $('leftTitle').textContent = s ? '行动状态' : auto ? '实验配置' : '战前整备';
  $('serial').textContent = 'EX–' + String(state.serial).padStart(3, '0');
  $('status').textContent = worker
    ? '模拟中'
    : s
      ? paused
        ? '已暂停'
        : '行动中'
      : auto
        ? '实验准备'
        : '战前整备';
  $('manual').classList.toggle('active', !auto);
  $('auto').classList.toggle('active', auto);
  $('manual').disabled = !!worker;
  $('auto').disabled = !!s;
  $('params').disabled = !!(s || worker);
  $('manualHelp').hidden = auto;
  $('gear').innerHTML =
    `<div class="balance">${s ? '剩余资金' : auto ? '实验本金' : '可用资产'}<b>₡ ${money(s ? budget - h.cost : budget)}</b></div>
 ${s ? '' : `<div class="tabs">${kits.map((x, i) => btn('kit' + i, x, state.kit === i ? 'active' : '', !!worker)).join('')}</div>`}
 ${!auto ? `<div class="gun">${gun(state.sel[0])}<div class="line"><b>${h.title}</b><small>DMG ${h.dmg}　/　${h.mag} RDS</small></div></div>` : ''}
 ${s ? '<div id="live"></div>' : gearRows(state.sel, state.kit === 3 && !worker)}
 <div class="rule"></div>
 ${
   auto
     ? `<label class="gearRow">决策策略<select id="policy">${opts(strategies, state.policy)}</select></label>
 <label class="gearRow">模拟局数<select id="count">${opts(['100 局', '1,000 局', '10,000 局'], [100, 1000, 10000].indexOf(state.n))}</select></label>
 <label class="gearRow">随机种子<input id="seed" type="number" min="0" max="4294967295" value="${state.seed}"></label>`
     : `<div class="flex hint"><span>减伤 ${pct(h.reduction)}</span><span>容量 ${h.slots} 格</span><span>时限 ${time(q.limit)}</span></div>`
 }
 ${
   !auto && !s && state.stock
     ? `<div class="hint" style="margin-top:7px">含留存装备折价 ${money(state.stock)} · 出发时抵扣${
         state.retained
           ? '<br>' +
             state.retained.sel
               .slice(0, 3)
               .map((v, i) => parts[i][v][0])
               .join(' / ') +
             '<br>余弹 ' +
             state.retained.ammo +
             ' 发 · 急救贴 ' +
             state.retained.meds +
             ' 张'
           : ''
       }</div>`
     : ''
 }`;
  $('launch').innerHTML = s
    ? btn('pause', paused ? '继续行动' : '暂停') + btn('abort', '放弃撤离')
    : `<div class="line"><span>装备投入</span><b>₡ ${money(h.cost)}</b></div>` +
      (worker
        ? btn('stop', '终止模拟')
        : btn(
            'go',
            budget < h.cost ? '资产不足' : auto ? '运行实验　▶' : '进入行动　→',
            'primary',
            budget < h.cost,
          ) + btn('reset', '↻', 'icon'));
  if (!s && !worker) {
    for (let i = 0; i < 4; i++)
      $('kit' + i).onclick = () => {
        state.kit = i;
        if (i < 3) state.sel = [...presets[i]];
        save();
        layout();
      };
    $('gear')
      .querySelectorAll('[data-idx]')
      .forEach(
        (el) =>
          (el.onchange = () => {
            state.sel[+el.dataset.idx] = +el.value;
            save();
            layout();
          }),
      );
    $('go').onclick = auto ? simulate : deploy;
    $('reset').title = auto ? '恢复实验默认参数' : '重新开始实战账户';
    $('reset').setAttribute('aria-label', $('reset').title);
    $('reset').onclick = () =>
      confirmBox(
        auto ? '恢复默认参数' : '重新开始实战账户',
        auto
          ? '重置实验参数、种子与整备选择，保留已完成的数据。'
          : '当前账户的实战曲线将清空，资金按初始值恢复。已归档的对比记录保留。',
        () => {
          if (auto) {
            state.cfg = { ...defaults };
            state.seed = 202612;
            state.policy = 1;
            state.n = 1000;
            state.kit = 1;
            state.sel = [...presets[1]];
          } else {
            state.balance = q.fund;
            state.stock = 0;
            state.retained = null;
            state.manual = [];
            state.track = [];
            manualNotice = '账户已重置';
          }
          save();
          layout();
          refreshReport();
        },
      );
    if (auto) {
      $('policy').onchange = () => {
        state.policy = +$('policy').value;
        save();
        sync(true);
      };
      $('count').onchange = () => {
        state.n = [100, 1000, 10000][+$('count').value];
        save();
        sync(true);
      };
      $('seed').onchange = () => {
        state.seed = clamp(Math.floor(+$('seed').value), 0, 4294967295);
        $('seed').value = state.seed;
        save();
        ui.watch = guards(q, rng(state.seed));
        redraw();
      };
    }
  } else if (worker) {
    $('gear')
      .querySelectorAll('input,select')
      .forEach((el) => (el.disabled = true));
    $('stop').onclick = () => stop('模拟已终止，保留上一次完整结果');
  } else {
    $('pause').onclick = pause;
    $('abort').onclick = () =>
      confirmBox(
        '放弃本局',
        '将按当前失败损失比例清算装备和货物，无法恢复本局。',
        () => {
          end(s, '放弃');
          finish();
        },
        '放弃并清算',
      );
  }
  layers();
  model();
  sync(true);
  overlay();
}
function overlay() {
  const o = $('overlay');
  o.hidden = !paused && !worker;
  if (paused)
    o.innerHTML = `<h2>行动暂停</h2><span>进度已保存在本机</span>${btn('resume', '继续行动', 'primary')}`;
  if (worker)
    o.innerHTML = `<h2>${strategies[state.policy]} · 模拟中</h2><span class="num">${money(progress)} / ${money(state.n)}</span>${bar((progress / state.n) * 100)}`;
  if (paused) $('resume').onclick = pause;
}
function sync(force) {
  const x = s || start(params(), state.sel, 0, Math.max(state.balance, kit().cost), title());
  const token = x.bag.map((t) => t.k + t.name + t.left).join();
  if (force || lastBag !== token) {
    $('inventory').innerHTML = bagView(x);
    lastBag = token;
    $('slots').textContent = x.kit.slots + ' SLOTS';
  }
  const m = cargo(x),
    r = x.risk || 0;
  // 固定假设的边际比较独立于实战攻击和掉落，便于看到沉没货值的影响。
  const extra = pool(zone(x.player), x.cfg).ev;
  const q = +$('prob').value / 100,
    next = Math.max(0, q - 0.1);
  const delta = extra + ((next * (m + extra) - q * m - extra) * x.cfg.loss) / 100;
  $('telemetry').innerHTML =
    `<div class="flex">携带货值<b>₡ ${money(m)}</b></div><div class="flex" style="margin-top:10px">风险指数<span class="mono">${s ? r + ' / 100' : '待入场'}</span></div>${bar(r, r < 40 ? '#c8ff00' : r < 70 ? '#ffb54a' : '#ff6448')}`;
  if (s)
    $('telemetry').insertAdjacentHTML(
      'beforeend',
      `<div class="hint" style="margin-top:9px" title="只比较携带货物。假定立即撤离概率 ${pct(q)}，再搜一箱后为 ${pct(next)}，未计空间与额外消耗。">再搜一箱的期望增量　<span class="${color(delta)}">${sign(delta)}</span><br>假设撤离率 ${pct(q)} → ${pct(next)}</div>`,
    );
  $('ticker').hidden = $('interact').hidden = !s;
  if (s) {
    $('live').innerHTML =
      `<div class="flex">生命值 <b>${Math.ceil(x.hp)} / 100</b></div>${bar(x.hp, x.hp < 35 ? '#ff664a' : '#bbf63c')}${row('弹药', x.clip + ' / ' + reserve(x))}${row('急救贴', meds(x))}${row('清除巡逻哨', x.kills)}${row('已搜箱数', x.opened.length)}${row('行动区域', zone(x.player).name)}`;
    $('ticker').textContent =
      `${time(Math.ceil(x.cfg.limit - x.time))}　 HP ${Math.ceil(x.hp)}　 ◫ ${x.clip} / ${reserve(x)}`;
    const t = x.task,
      b = near(x);
    $('interact').innerHTML = t
      ? `${t.type}中　${t.left.toFixed(1)} s　 E 取消${bar(100 * (1 - t.left / t.total))}`
      : b
        ? `<kbd>E</kbd> ${b.type} ${b.g ? b.g.name : b.target.item?.name || '补给箱'}${b.g?.id && m < x.cfg.gate ? ' · 货值不足' : ''}`
        : ui.over
          ? 'M 返回近景'
          : x.clip
            ? '靠近补给箱搜索　·　M 查看撤离点'
            : reserve(x)
              ? 'R 换弹'
              : '弹药耗尽，寻找撤离点';
  }
  if (force || lastLog !== s?.events.length) {
    lastLog = s?.events.length;
    let logs = s
      ? s.events.slice(-16).reverse()
      : [
          {
            msg: ui.auto
              ? strategies[state.policy] + ' · ' + money(state.n) + ' 局'
              : manualNotice || '西岸出生，面前有补给箱。',
          },
          { msg: ui.auto ? '批次独立结算，不影响实战账户。' : '向南到渡口，按 E 等待 5 秒。' },
          {
            msg: ui.auto
              ? '参数与种子随结果导出。'
              : '东闸需货值 ' + money(params().gate) + '，扣费上限 900。',
          },
        ];
    $('feed').innerHTML = logs.map((l) => `<p><time>${time(l.time || 0)}</time>${esc(l.msg)}</p>`).join('');
  }
}
function toggle(auto) {
  if (s || worker || auto === ui.auto) return;
  ui.auto = auto;
  save();
  layout();
  refreshReport();
}
$('manual').onclick = () => toggle(false);
$('auto').onclick = () => toggle(true);
function pause() {
  if (!s || popup.open) return;
  paused = !paused;
  clearInput();
  save();
  layout();
}
function deploy() {
  clearInput();
  accum = 0;
  ui.over = false;
  ui.layer = 0;
  paused = false;
  s = enter(params(), state.sel, crypto.getRandomValues(new Uint32Array(1))[0], state.balance, title());
  save();
  layout();
  $('viewport').scrollIntoView({ block: 'nearest' });
}
function archive(rows, mode, spec) {
  state.history.unshift({ ...spec, mode, ...summary(rows), index: state.serial++ });
  state.history.length = Math.min(80, state.history.length);
}
function finish() {
  const r = s.result;
  state.retained = r.outcome === '撤离' ? { sel: [...s.kit.sel], ammo: reserve(s), meds: meds(s) } : null;
  state.balance = r.after;
  state.stock = r.outcome === '撤离' ? r.recover : 0;
  state.track = s.path;
  state.manual.push({ ...r, events: s.events, track: s.path, cfg: s.cfg });
  if (state.manual.length > 60) state.manual.shift();
  archive([r], '手动', { ...plan(), n: 1, seed: r.seed });
  manualNotice = r.outcome + ' · 本局 ' + sign(r.net) + ' 币';
  s = null;
  paused = false;
  ui.over = false;
  clearInput();
  save();
  layout();
  refreshReport();
  openBox(
    'end',
    r.outcome === '撤离' ? '撤离成功 · ' + r.gate : '行动结束 · ' + r.outcome,
    `<div class="balance">单局净收益<b style="color:${r.net < 0 ? '#ff8975' : '#c8ff00'}">${sign(r.net)}</b></div>
 ${row('战利品变现', money(r.sold))}${row('装备回收', money(r.recover))}${row('战前投入', '−' + money(r.invest))}${row('额外费用', '−' + r.fee)}
 <div class="rule"></div>${row('结算后资产', money(r.after))}${row('耗时 / 搜索', time(r.seconds) + ' / ' + r.search + ' s')}
 <p class="prose">${r.bankrupt ? '资金不足以再次购买本套装备，已记录一次破产。可更换装备或重新开始账户。' : r.outcome === '撤离' ? '留存装备按回收价计入资产，下局自动抵扣。' : '失败时按设定比例损失货物与装备。'}</p>
 <div class="tools">${btn('review', '查看数据') + btn('again', '再次整备', 'primary')}</div>`,
  );
  $('again').onclick = closeBox;
  $('review').onclick = () => {
    closeBox();
    $('analytics').scrollIntoView();
  };
}
function stop(msg) {
  worker?.terminate();
  worker = null;
  save();
  layout();
  if (msg) notify(msg);
}
function simulate() {
  if (worker || s) return;
  const spec = plan();
  progress = 0;
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onerror = () => stop('实验线程加载失败，请刷新重试');
  worker.onmessage = ({ data }) => {
    if (data.error) return stop(data.error);
    if (data.done) {
      progress = data.done;
      overlay();
      return;
    }
    const mode = strategies[spec.policy];
    batchData = {
      ...spec,
      auto: true,
      rows: data.rows,
      name: `EX–${state.serial} · ${spec.label} / ${mode} / ${money(spec.n)} 局`,
    };
    archive(data.rows, mode, spec);
    stop();
    refreshReport();
    storage('put', batchData).catch(() => notify('完整批次未能存入本机，请及时导出'));
    $('analytics').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  worker.postMessage(spec);
  layout();
}
$('csv').onclick = () => download(dataset(), 'csv');
$('json').onclick = () => download(dataset(), 'json');
function configure(values = params()) {
  if (worker || s) return;
  openBox(
    'config',
    '实验参数',
    `<p class="prose">参数在下一局或下一批次生效。初始资金仅用于新批次和重新开始的实战账户。地图图层和理论撤离率实时生效。</p>
 <form id="settings"><div class="paramgrid">${fields.map(([k, name, min, max, step, unit]) => `<div class="line"><label for="c-${k}">${name}</label><input type="number" required min="${min}" max="${max}" step="${step}" id="c-${k}" value="${values[k]}"><span>${unit}</span></div>`).join('')}</div>
 <div class="rule"></div><div class="line"><input type="text" id="planName" maxlength="24" placeholder="方案名称" style="width:45%"><select id="saved" style="max-width:50%"><option value="">读取已存方案</option>${state.configs.map((v, i) => `<option value="${i}">${esc(v.name)}</option>`).join('')}</select></div>
 <p class="hint">保存方案同时记录当前装备、策略、种子和局数。最多保留 12 套。</p>
 <div class="tools"><button type="button" id="defaults">恢复默认值</button><button type="button" id="savePlan">保存方案</button><button class="primary">应用参数</button></div></form>`,
  );
  const read = () => Object.fromEntries(fields.map(([k]) => [k, +$('c-' + k).value]));
  const fill = (cfg) => fields.forEach(([k]) => ($('c-' + k).value = cfg[k]));
  let loaded;
  $('defaults').onclick = () => {
    fill(defaults);
    loaded = null;
    $('saved').value = '';
    $('planName').value = '';
  };
  $('saved').onchange = () => {
    loaded = state.configs[$('saved').value];
    if (loaded) {
      fill(loaded.cfg);
      $('planName').value = loaded.name;
    }
  };
  $('savePlan').onclick = () => {
    if (!$('settings').reportValidity()) return;
    const name = $('planName').value.trim() || '方案 ' + (state.configs.length + 1);
    state.configs = [
      { ...(loaded || plan()), name, cfg: read() },
      ...state.configs.filter((x) => x.name !== name),
    ].slice(0, 12);
    save();
    configure(read());
    $('saved').value = '0';
    $('saved').onchange();
    $('savePlan').textContent = '已保存';
  };
  $('settings').onsubmit = (e) => {
    e.preventDefault();
    if (loaded) loadSpec(loaded);
    state.cfg = read();
    closeBox();
    save();
    layout();
    notify('参数已应用，下一局或下一批次生效');
  };
}
function loadSpec(p) {
  state.sel = [...p.sel];
  state.kit = kits.indexOf(p.label);
  state.cfg = { ...p.cfg };
  state.seed = p.seed;
  state.policy = p.policy;
  if ([100, 1000, 10000].includes(p.n)) state.n = p.n;
}
$('params').onclick = () => configure();
$('compare').onclick = () => {
  const all = state.history;
  if (!all.length)
    return openBox(
      'compare',
      '对比记录',
      '<p class="prose">尚无记录。完成一次实战或实验后，结果会自动归档。</p>',
    );
  const headings = ['批次', '装备 / 策略', '局数', '平均收益', '撤离率', '波动', '破产率'];
  const list = all.map((a) => 'EX–' + a.index + ' ' + a.label + ' / ' + a.mode);
  openBox(
    'compare',
    '方案对比',
    `<div class="line"><select id="compA" aria-label="方案 A" style="width:48%">${opts(list, 0)}</select><select id="compB" aria-label="方案 B" style="width:48%">${opts(list, Math.min(1, all.length - 1))}</select></div>
 <div id="diff"></div><div class="tools">${btn('repA', '载入左侧方案', '', s || worker)}${btn('repB', '载入右侧方案', '', s || worker)}</div>
 <p class="prose">切换两个记录可核对完整参数。手动记录中的种子用于追溯，实战重新入场使用新种子。</p>
 ${table(
   headings,
   all.map((a) => [
     a.index,
     a.label + ' / ' + a.mode,
     a.n,
     sign(a.mean),
     pct(a.success),
     money(a.sd),
     pct(a.ruin),
   ]),
 )}`,
  );
  const render = () => {
    const a = all[+$('compA').value],
      b = all[+$('compB').value];
    $('diff').innerHTML = table(
      ['配置', 'A', 'B'],
      [
        ['平均收益', sign(a.mean), sign(b.mean)],
        ['收益标准差', money(a.sd), money(b.sd)],
        ['撤离率', pct(a.success), pct(b.success)],
        ['种子', a.seed, b.seed],
        ['局数', a.n, b.n],
        ['装备档位 / 补给数', a.sel.join('/'), b.sel.join('/')],
        ...fields.map(([k, n, , , u, unit]) => [n + ' (' + unit + ')', a.cfg[k], b.cfg[k]]),
      ],
    );
    function restore(t) {
      loadSpec(t);
      closeBox();
      ui.auto = t.mode !== '手动';
      save();
      layout();
      refreshReport();
      window.scrollTo({ top: 0 });
      notify('已载入方案');
    }
    $('repA').onclick = () => restore(a);
    $('repB').onclick = () => restore(b);
  };
  $('compA').onchange = $('compB').onchange = render;
  render();
};
$('help').onclick = () =>
  openBox(
    'help',
    '操作手册',
    `<p class="prose">选择装备后进入行动。用 WASD 移动，按住 Shift 奔跑。靠近黄箱，按一次 E 并站定 2.4 秒。按 M 看全图。出生点沿左侧向下可到南堤，站在绿色标记内按 E，守住 5 秒。东闸需达到货值门槛，耗时 3 秒。</p>
<p class="prose">用鼠标瞄准，按住左键射击。R 换弹，H 治疗。奔跑和开火会扩大警戒范围，绕到建筑后可以脱离追踪。Tab 打开背包，拖动物资调整位置或丢到地面。Esc 暂停，刷新后可继续。</p>
<p class="prose">自动实验独立使用设定的初始资金。选择策略、局数和种子开始模拟。在实验参数中保存配置，在对比记录中加载历史方案。</p>
<p>${grades.map((g, i) => `<span style="color:${colors[i]}">◆ ${g}　</span>`).join('')}</p>`,
  );
$('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    notify('当前浏览器未开放全屏模式');
  }
};
function organize() {
  if (!s || paused) return;
  const item = s.bag.find((t) => t.k === selected),
    ground = s.ground.filter((t) => dist(s.player, t) < 48 && visible(s.player, t));
  openBox(
    'bag',
    '整理背包',
    bagView(s, selected) +
      `<p class="prose">${item ? item.name + ' · ' + grades[item.r] + ' · ' + item.kg + ' kg · ' + money(item.value) + ' 币' : '选择物品后点击空格，或直接拖拽。背包打开时行动暂停。'}</p>
 <div class="tools">${btn('drop', s.task ? '交互结束后可丢弃' : '丢弃选中物品', '', !item || s.task)}${btn('back', '返回行动', 'primary')}</div>
 <div class="rule"></div><h3>附近地面</h3><div class="tools">${ground.map((g, i) => btn('take' + i, '拾取 ' + g.item.name + '　' + money(g.item.value))).join('') || '<span class="hint">没有可拾取物品</span>'}</div><div class="hint" id="bagMsg"></div>`,
  );
  $('drop').onclick = () => {
    discard(s, item);
    selected = -1;
    organize();
    sync(true);
  };
  $('back').onclick = closeBox;
  ground.forEach(
    (g, i) =>
      ($('take' + i).onclick = () => {
        if (pickUp(s, g)) {
          organize();
          sync(true);
        } else $('bagMsg').textContent = '没有可用的连续空间';
      }),
  );
}
function relocate(from, to) {
  if (!s) return;
  const t = s.bag.find((b) => b.k === from);
  if (t && add(s, t, to)) {
    selected = -1;
    sync(true);
    if (dialog === 'bag') organize();
    save();
  } else if (dialog === 'bag') $('bagMsg').textContent = '物品超出边界或与其他格子重叠';
  else notify('物品超出边界或与其他格子重叠');
}
document.addEventListener('dragstart', (e) => {
  const cell = e.target.closest('.item');
  if (!cell) return;
  if (!s || paused) {
    e.preventDefault();
    return;
  }
  drag = +cell.dataset.k;
  e.dataTransfer.setData('text/plain', String(drag));
});
document.addEventListener('dragover', (e) => {
  if (drag != null && e.target.closest('.cell,#drop')) e.preventDefault();
});
document.addEventListener('drop', (e) => {
  if (drag == null || !s) return;
  e.preventDefault();
  const to = e.target.closest('.cell');
  if (to) relocate(drag, +to.dataset.k);
  else if (e.target.closest('#drop')) {
    const t = s.bag.find((t) => t.k === drag);
    discard(s, t);
    selected = -1;
    organize();
    sync(true);
  }
  drag = null;
});
document.addEventListener('dragend', () => (drag = null));
document.addEventListener('click', (e) => {
  const cell = e.target.closest('.cell');
  if (!cell) return;
  if (!s) {
    notify('整备时可用自定义装备调整弹药与医疗品');
    return;
  }
  const k = +cell.dataset.k;
  if (cell.classList.contains('item')) {
    selected = k;
    organize();
  } else if (selected >= 0) relocate(selected, k);
  else organize();
});
window.addEventListener('keydown', (e) => {
  if (!s || e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (popup.open) {
    if (k === 'tab' && dialog === 'bag') {
      e.preventDefault();
      closeBox();
    }
    return;
  }
  if (!['w', 'a', 's', 'd', 'r', 'e', 'h', 'm', 'shift', 'escape', 'tab'].includes(k)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (k === 'escape') return pause();
  if (paused) return;
  if (k === 'tab') return organize();
  if (k === 'm') {
    ui.over = !ui.over;
    redraw();
    return;
  }
  if (['e', 'r', 'h'].includes(k)) action(s, k);
  keys.add(k);
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
$('map').onpointermove = (e) => {
  const r = $('map').getBoundingClientRect();
  pointer.x = e.clientX - r.left;
  pointer.y = e.clientY - r.top;
};
$('map').onpointerdown = (e) => {
  if (e.button === 0 && s && !paused) {
    $('map').onpointermove(e);
    pointer.tap = pointer.fire = true;
  }
};
window.addEventListener('pointerup', () => (pointer.fire = false));
window.addEventListener('blur', () => {
  clearInput();
  if (s && !paused && !popup.open) pause();
});
window.addEventListener('pagehide', save);
let prev = performance.now(),
  accum = 0,
  lastSave = 0;
function frame(now) {
  const elapsed = Math.min(0.12, (now - prev) / 1000);
  prev = now;
  if (s && !paused && !popup.open) {
    const v = ui.view;
    if (pointer.x != null && v)
      s.angle = Math.atan2(
        (pointer.y - v.my) / v.scale - s.player.y,
        (pointer.x - v.mx) / v.scale - s.player.x,
      );
    const input = {
      x: +keys.has('d') - keys.has('a'),
      y: +keys.has('s') - keys.has('w'),
      run: keys.has('shift'),
      shoot: pointer.tap || pointer.fire,
    };
    accum += elapsed;
    while (accum >= 1 / 60 && !s.result) {
      step(s, input, 1 / 60);
      pointer.tap = false;
      accum -= 1 / 60;
    }
    dirty = true;
    if (s.result) finish();
    else if (now - updates > 100) {
      sync(false);
      updates = now;
    }
    if (now - lastSave > 1200) {
      save();
      lastSave = now;
    }
  }
  if (dirty) {
    paint($('map'), s, ui);
    dirty = false;
  }
  requestAnimationFrame(frame);
}
new ResizeObserver(redraw).observe($('map'));
layout();
refreshReport();
requestAnimationFrame(frame);
storage('get')
  .then((data) => {
    if (data && !batchData) {
      batchData = data;
      if (ui.auto) refreshReport();
    }
  })
  .catch(() => notify('浏览器不支持批次存档，本次数据可导出'));
