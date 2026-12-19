import * as W from './world.js';
import * as S from './study.js';
import { createView } from './engine.js';
import { decorate } from './art.js';
import { baseline } from './baseline.js';
import { setup, tabs, touch } from './ui.js';
import { drawMap, debugHUD, single, groups } from './analysis.js';

const $ = (id) => document.getElementById(id),
  show = (id, yes) => ($(id).hidden = !yes);
const canvas = $('world'),
  stage = $('stage'),
  hud = document.querySelector('.hud'),
  form = $('result').querySelector('form');
const keys = new Set(),
  sound = S.ambience(),
  records = S.database(),
  p = W.spawn();
const blind = document.body.classList.contains('study');
if (blind) document.title = '失落山谷 · 匿名探索实验';
const coarse = matchMedia('(pointer:coarse)').matches;
const help = {
  A: '跟随箭头、距离与地图上的推荐路线前进。',
  B: '留意地标、路面、灯光与声音，自主判断方向。',
  C: '保留自然地形和建筑，关闭额外的环境提示。',
};
let mode = 'B',
  cues = S.defaults(mode),
  flags = {},
  view,
  trial,
  rows = [],
  selected,
  tab = 0;
let state = 'loading',
  clean = blind,
  chest = false,
  quality = 1,
  elapsed = 0,
  mutated = false,
  ready = false,
  storageOK = true;
let last = 0,
  frames = 0,
  fpsAt = 0,
  uiAt = 0,
  dirty = true,
  noticeTimer,
  player,
  nextOrder = 1;
const live = () => state === 'running' || state === 'paused';
const locked = () => live() && trial?.r.random && !trial.r.debug;
const phase = { loading: '载入中', idle: '准备就绪', running: '探索中', paused: '已暂停', result: '已结束' };
function notice(msg) {
  clearTimeout(noticeTimer);
  $('notice').textContent = msg;
  show('notice', true);
  noticeTimer = setTimeout(() => show('notice', false), 3300);
}
function identify() {
  try {
    player = localStorage.getItem('valley.player') || S.id();
    nextOrder = Number(localStorage.getItem('valley.order.' + player) || 0) + 1;
    localStorage.setItem('valley.player', player);
  } catch {
    player = S.id();
    storageOK = false;
  }
}
function sync() {
  $('modeLabel').textContent = mode + ' · ' + S.modes[mode];
  $('status').textContent = phase[state];
  $('hint').textContent = locked() ? '实验条件已锁定。解锁后本次将转为调试记录。' : help[mode];
  $('live').textContent = live() ? (trial.r.debug ? 'DEBUG' : locked() ? 'LOCKED' : 'LIVE') : 'STANDBY';
  $('live').classList.toggle('active', state === 'running');
  for (const b of $('modes').children) {
    b.setAttribute('aria-pressed', b.dataset.mode === mode);
    b.disabled = locked();
  }
  for (const b of document.querySelectorAll('.switch')) {
    const k = b.dataset.key;
    b.setAttribute('aria-pressed', String(!!(cues[k] ?? flags[k])));
    b.disabled = locked();
  }
  $('camera').disabled = $('reset').disabled = locked();
  $('camera').querySelector('span').textContent = flags.over ? '第三人称' : '俯视视角';
  $('viewMode').textContent = flags.over ? 'TOP VIEW' : '3RD PERSON';
  $('pause').disabled = $('again').disabled = !live();
  $('pause').lastChild.textContent = state === 'paused' ? '继续' : '暂停';
  $('participant').disabled = live() || state === 'result';
  $('clean').lastChild.textContent = clean ? '显示控制台' : '纯净模式';
  $('full').lastChild.textContent = document.fullscreenElement ? '退出全屏' : '全屏体验';
  $('privacy').textContent =
    '本机匿名保存 · ' +
    (nextOrder === 1 ? '首次随机体验可纳入对照' : '下一次为第 ' + nextOrder + ' 次体验，单列复玩');
  $('brief').textContent = mutated
    ? '自定义参数 · 本次探索将标记为调试'
    : '沿山谷探索，找到古代观测塔并按 E 激活';
  $('pausedInfo').textContent = locked() ? '正式实验已锁定 · 暂停时间不计入用时' : '当前实验已暂停计时';
  show('launch', state === 'loading' || state === 'idle');
  show('launchPanel', ready);
  document.querySelector('.loading').hidden = ready;
  show('pausePanel', state === 'paused');
  show('result', state === 'result');
  $('exitClean').textContent = locked() ? '解锁并转为调试记录' : '显示实验控制台';
  show('exitClean', clean);
  show(
    'showUI',
    !document.body.classList.contains('study') &&
      clean &&
      state !== 'result' &&
      state !== 'paused' &&
      !locked(),
  );
  show('touch', coarse && state === 'running');
  show('unlock', locked());
  show('lookHint', false);
  show('prompt', false);
  hud.hidden = !(state === 'running' && mode === 'A');
  if (state !== 'running') {
    keys.clear();
    drag = null;
    if (document.pointerLockElement) document.exitPointerLock();
    sound(p, false);
  }
  dirty = true;
  updateStats();
}
function setClean(value) {
  clean = value;
  document.body.classList.toggle('clean', clean);
  if (!clean && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  sync();
  view?.resize();
}
function leaveClean() {
  if (locked() && state === 'running') pause();
  if (locked()) mark('显示实验控制台');
  setClean(false);
}
function mark(reason) {
  if (live()) {
    const first = !trial.r.debug;
    trial.r.debug = true;
    trial.log('调试 · ' + reason);
    if (first) notice('本次已转为调试，排除出正式统计');
  }
  mutated = true;
}
function choose(m) {
  if (locked()) return;
  if (live()) mark('切换到 ' + m + ' · ' + S.modes[m]);
  else mutated = false;
  mode = m;
  cues = S.defaults(m);
  flags = {};
  sync();
  refreshMap();
}
function toggle(group, key) {
  if (locked()) return;
  const opts = group === 'cues' ? cues : flags;
  opts[key] = !opts[key];
  mark((S.cueNames[key] || S.debugNames[key]) + (opts[key] ? ' 开' : ' 关'));
  sync();
  refreshMap();
}
setup(choose, toggle);
tabs('switchTabs', (i) => {
  show('cues', !i);
  show('debug', i);
});
tabs('mapTabs', (i) => {
  tab = i;
  refreshMap();
});
$('unlock').onclick = () => {
  mark('主动解锁');
  sync();
};
$('reset').onclick = () => choose(mode);
$('camera').onclick = () => toggle('debug', 'over');
$('showUI').onclick = $('exitClean').onclick = leaveClean;
$('clean').onclick = () => setClean(true);
$('full').onclick = async () => {
  if (document.fullscreenElement) {
    await document.exitFullscreen();
    return;
  }
  setClean(true);
  try {
    await document.documentElement.requestFullscreen();
  } catch {
    notice('浏览器未允许系统全屏，已使用窗口全屏');
  }
};
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && clean) {
    if (state === 'running') pause();
    if (!locked()) setClean(false);
  }
  sync();
});
function start(random) {
  if (!ready || state !== 'idle') return;
  if (blind) document.body.classList.remove('study');
  if (random) {
    mode = S.randomMode();
    cues = S.defaults(mode);
    flags = {};
    mutated = false;
  }
  Object.assign(p, W.spawn());
  chest = false;
  try {
    const key = 'valley.order.' + player;
    nextOrder = Math.max(nextOrder, Number(localStorage.getItem(key) || 0) + 1);
    localStorage.setItem(key, String(nextOrder));
  } catch {
    storageOK = false;
  }
  trial = S.newTrial(player, nextOrder++, mode, cues, random, mutated, p);
  trial.log((random ? '随机分配' : '自选模式') + ' · ' + mode + ' ' + S.modes[mode]);
  state = 'running';
  last = performance.now();
  keys.clear();
  selected = null;
  uiAt = 0;
  if (random || coarse) setClean(true);
  else sync();
  stage.focus({ preventScroll: true });
  if (!clean) stage.scrollIntoView({ block: 'nearest' });
  sound(p, cues.sound);
  refreshMap();
}
function pause() {
  if (state !== 'running') return;
  trial.log('暂停');
  state = 'paused';
  sync();
}
function resume() {
  if (state !== 'paused') return;
  last = performance.now();
  trial.log('继续探索');
  state = 'running';
  sync();
  stage.focus({ preventScroll: true });
  sound(p, cues.sound);
}
function reset() {
  trial = null;
  keys.clear();
  chest = false;
  state = 'idle';
  Object.assign(p, W.spawn());
  flags = {};
  mutated = false;
  cues = S.defaults(mode);
  form.reset();
  if (clean) setClean(false);
  else sync();
  refreshRecords();
  last = 0;
}
function again() {
  if (!live()) return;
  const random = locked(),
    wasClean = clean;
  const r = trial.finish(p, false);
  trial.log('重新开始');
  persist([r]);
  reset();
  if (wasClean) setClean(true);
  start(random);
}
$('play').onclick = () => start(false);
$('formal').onclick = () => start(true);
$('pause').onclick = () => (state === 'paused' ? resume() : pause());
$('again').onclick = $('restart').onclick = again;
$('resume').onclick = resume;
$('end').onclick = () => finish(false);
function finish(done) {
  if (!live()) return;
  const r = trial.finish(p, done);
  state = 'result';
  $('outcome').textContent = done ? '观测塔已激活' : '本次探索结束';
  $('summary').textContent =
    mode +
    ' · ' +
    S.modes[mode] +
    '　' +
    S.clock(r.duration) +
    '　' +
    r.distance.toFixed(1) +
    ' m　' +
    S.label(r);
  selected = r;
  sync();
  persist([r]);
}
function review(send) {
  if (state !== 'result') return;
  const r = trial.r;
  if (send) {
    const data = new FormData(form);
    r.ratings = S.questions.map((q, i) => Number(data.get('q' + i)));
    persist([r]);
  }
  selected = r;
  reset();
  $('analysis').scrollIntoView({ behavior: 'smooth' });
}
form.onsubmit = (e) => {
  e.preventDefault();
  review(true);
};
$('skip').onclick = () => review(false);

function interact() {
  if (state !== 'running') return;
  const target = W.interaction(p);
  if (target === 'tower') finish(true);
  if (target === 'chest' && !chest) {
    chest = true;
    trial.discover('星盘宝箱');
    notice('发现星盘残片 · 箱底刻着两座桥的轮廓');
  }
  if (target === 'camp') {
    trial.log('查看营火余烬');
    notice('熄灭的营火旁，散落着观测员留下的炭笔。');
  }
}
touch(keys, () => W.jump(p), interact, pause);
addEventListener('keydown', (e) => {
  if (document.body.classList.contains('study')) return;
  if (e.target.matches?.('input,textarea') || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code === 'Escape' && !e.repeat) {
    if (state === 'running') pause();
    else if (state === 'paused') resume();
    else if (clean && state === 'idle') leaveClean();
    return;
  }
  if (e.code === 'KeyH' && !e.repeat && state !== 'result') {
    if (locked()) {
      pause();
      return;
    }
    if (clean) leaveClean();
    else setClean(true);
    return;
  }
  if (state !== 'running') return;
  if (/^(Key[WASDE]|ShiftLeft|ShiftRight|Space)$/.test(e.code)) {
    e.preventDefault();
    keys.add(e.code);
    if (e.code === 'Space' && !e.repeat) W.jump(p);
    if (e.code === 'KeyE' && !e.repeat) interact();
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement) pause();
});
let drag;
canvas.onpointerdown = (e) => {
  if (state !== 'running' || document.pointerLockElement || e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId, amount: 0 };
};
canvas.onpointerup = (e) => {
  if (drag?.id === e.pointerId && drag.amount < 4 && e.pointerType === 'mouse' && state === 'running') {
    canvas.requestPointerLock?.()?.catch(() => notice('请拖动鼠标旋转镜头'));
  }
  drag = null;
};
canvas.onpointercancel = () => (drag = null);
function rotate(dx, dy) {
  if (state !== 'running') return;
  p.yaw += dx * 0.0045;
  p.pitch = W.clamp(p.pitch + dy * 0.0033, -0.45, 1.12);
}
canvas.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId || document.pointerLockElement) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  drag.x = e.clientX;
  drag.y = e.clientY;
  drag.amount += Math.hypot(dx, dy);
  rotate(dx, dy);
};
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas) rotate(e.movementX, e.movementY);
});

function updateStats() {
  const r = trial?.r;
  $('time').textContent = S.clock(r?.duration || 0);
  $('dist').innerHTML = (r ? r.distance.toFixed(1) : '0') + ' <small>m</small>';
  $('zones').textContent = new Set(r?.visits.map((v) => v[1])).size + ' / 6';
  $('secrets').textContent = (r?.hidden.length || 0) + ' / 3';
  $('details').innerHTML = [
    ['停留时间', (r?.dwell || 0).toFixed(1) + ' s'],
    ['支线探索', (r?.side || 0).toFixed(1) + ' s'],
    ['回头次数', r?.turns || 0],
    ['重复访问', r?.repeats || 0],
    ['地标入镜', r?.views || 0],
  ]
    .map(([name, v]) => '<div>' + name + '<b>' + v + '</b></div>')
    .join('');
  $('progress').textContent = r?.done ? '已完成' : live() ? '进行中' : r ? '已结束' : '待开始';
  $('visited').textContent = r
    ? r.visits
        .slice(-5)
        .map((v) => 'ABCDEF'[v[1]] + ' ' + (v[1] === 5 ? '隐藏区域' : W.nodes[v[1]][2]))
        .join(' → ')
    : '等待进入出生营地';
  const events = r?.events || [[0, ready ? '场景就绪 · 等待探索' : '正在载入场景']];
  const log = $('log');
  log.replaceChildren();
  for (const [t, msg] of events.slice(-5)) {
    const div = document.createElement('div'),
      time = document.createElement('time');
    time.textContent = S.clock(t);
    div.append(time, document.createTextNode(msg));
    log.append(div);
  }
  log.scrollTop = log.scrollHeight;
  $('coords').textContent = ['x', 'y', 'z'].map((k) => k.toUpperCase() + ' ' + p[k].toFixed(1)).join('  ·  ');
}
function refreshMap() {
  const current = live() || !selected || (state === 'idle' && Object.values(flags).some((v) => v === true));
  const opts = { ...flags, trace: !live() || flags.trace };
  drawMap($('map'), current ? trial?.r : selected, tab, current ? p : null, opts, current && mode === 'A');
  $('mapType').textContent = current
    ? live()
      ? '实时 · ' + mode
      : '场景预览'
    : '单次记录 · ' + selected.mode;
}
function refreshRecords() {
  selected = rows.find((a) => a.id === selected?.id) || rows[0] || null;
  const hist = $('history');
  hist.replaceChildren();
  for (const r of rows) {
    const b = document.createElement('button');
    b.className = 'historyItem';
    b.setAttribute('aria-pressed', String(r === selected));
    for (const s of [
      new Date(r.date).toLocaleString('zh-CN', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      r.mode + ' · ' + S.label(r) + ' #' + r.order,
      r.done ? S.clock(r.duration) : '未完成',
    ]) {
      const span = document.createElement('span');
      span.textContent = s;
      b.append(span);
    }
    b.onclick = () => {
      if (live()) {
        notice('结束当前探索后可回看历史地图');
        return;
      }
      selected = r;
      refreshRecords();
    };
    hist.append(b);
  }
  if (!rows.length) hist.innerHTML = '<p>暂无历史记录</p>';
  $('csv').disabled = $('json').disabled = !rows.length;
  $('storage').textContent =
    (storageOK ? '本机保存' : '当前仅保存在内存，请及时导出') +
    ' · ' +
    rows.length +
    ' 条记录 · 当前玩家 ' +
    player.slice(0, 6);
  single(selected);
  groups(rows);
  refreshMap();
}
async function persist(newRows) {
  rows = [...newRows, ...rows.filter((r) => !newRows.some((n) => n.id === r.id))].sort(
    (a, b) => b.date - a.date,
  );
  refreshRecords();
  try {
    await records(newRows);
  } catch {
    storageOK = false;
    refreshRecords();
    notice('浏览器存储不可用，请在关闭前导出记录');
  }
}
$('participant').onclick = () => {
  player = S.id();
  nextOrder = 1;
  try {
    localStorage.setItem('valley.player', player);
  } catch {
    storageOK = false;
  }
  sync();
  refreshRecords();
  notice('已切换匿名玩家 · 请交由另一位玩家首次体验');
};
$('csv').onclick = () => S.download(rows, 'csv');
$('json').onclick = () => S.download(rows, 'json');
$('import').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const input = e.target,
    file = input.files[0];
  if (!file) return;
  try {
    const seen = new Set(rows.map((r) => r.id));
    const fresh = S.validate(JSON.parse(await file.text())).filter((r) => {
      if (seen.has(r.id)) return false;
      seen.add(r.id);
      return true;
    });
    if (fresh.length) {
      await persist(fresh);
      nextOrder = Math.max(nextOrder, ...fresh.filter((r) => r.player === player).map((r) => r.order + 1));
      sync();
    }
    notice('已导入 ' + fresh.length + ' 条新记录，自动跳过重复编号');
  } catch {
    notice('无法导入，请选择本实验导出的原始 JSON 文件');
  }
  input.value = '';
};
$('method').textContent =
  '路径效率 = 最短可通行路线距离 ÷ 实际移动距离。以 0.5 米网格、16 个邻接方向和相同通行规则运行 A*，到达交互范围的最短估计为 ' +
  baseline.length +
  ' 米。实测里程累计地表弧长，跳跃不累加离地高度。未完成时不计算效率，网格近似可能使效率略高于 100%。';

function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden || !ready) return;
  const running = state === 'running';
  if (!dirty && !running && document.body.classList.contains('study')) return;
  if (!dirty && !running && (state !== 'idle' || now - last < 55 || stage.getBoundingClientRect().bottom < 0))
    return;
  const dt = last ? Math.max(0, (now - last) / 1000) : 0;
  last = now;
  if (running) {
    if (dt > 1) {
      pause();
      return;
    }
    let d = 0;
    for (let rem = dt; rem > 0; rem -= 1 / 90) {
      const step = W.move(p, keys, Math.min(1 / 90, rem));
      if (step < 0) {
        d = -1;
        break;
      }
      d += step;
    }
    if (mode === 'A') {
      $('range').textContent = Math.round(Math.hypot(W.goal[0] - p.x, W.goal[1] - p.z)) + ' m';
      $('arrow').style.transform =
        'rotate(' + (Math.atan2(W.goal[0] - p.x, p.z - W.goal[1]) - p.yaw) + 'rad)';
    }
    const target = W.interaction(p);
    const msg = {
      tower: 'E　激活观测塔',
      chest: chest ? '已开启星盘宝箱' : 'E　打开宝箱',
      camp: 'E　查看营火',
    }[target];
    show('prompt', !!msg);
    if (msg) $('prompt').textContent = msg;
    show('lookHint', !coarse && !document.pointerLockElement && trial.r.duration < 4);
    trial.tick(p, dt, d, view.visible);
    sound(p, cues.sound);
  }
  if (running || state === 'idle') elapsed += Math.min(dt, 0.12);
  view.update(p, dirty ? 0 : Math.min(dt, 0.1), elapsed, {
    cues,
    over: flags.over,
    chest,
    preview: state === 'idle',
  });
  debugHUD(view, p, trial?.r, flags, running && mode === 'A');
  if (running && now - uiAt > 200) {
    uiAt = now;
    if (!clean) {
      updateStats();
      if ($('analysis').getBoundingClientRect().top < innerHeight) refreshMap();
    }
    if (mode === 'A') drawMap($('mini'), null, 0, p, {}, true);
  }
  if (running && frames === 0) fpsAt = now;
  if (running && ++frames > 10 && now - fpsAt >= 1100) {
    const fps = Math.round(((frames - 1) * 1000) / (now - fpsAt));
    $('fps').textContent = fps + ' FPS';
    if (fps < 35 && quality > 0.64) {
      quality -= 0.13;
      view.setQuality(quality);
    }
    frames = 0;
  }
  if (!running) {
    frames = 0;
    $('fps').textContent = state === 'paused' ? 'PAUSED' : 'WEBGL 2';
  }
  dirty = false;
}
async function init() {
  identify();
  sync();
  try {
    rows = await records();
    nextOrder = Math.max(nextOrder, ...rows.filter((r) => r.player === player).map((r) => r.order + 1));
  } catch {
    storageOK = false;
  }
  refreshRecords();
  try {
    view = createView(canvas);
    view.useArt(await decorate(view));
    view.resize();
    view.update(p, 0, 0, { cues });
    ready = true;
    state = 'idle';
    sync();
    requestAnimationFrame(frame);
    new ResizeObserver(() => {
      dirty = true;
    }).observe(stage);
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      pause();
      notice('图形上下文丢失，请等待浏览器恢复');
    });
    canvas.addEventListener('webglcontextrestored', () => {
      dirty = true;
      view.resize();
    });
  } catch (error) {
    console.error(error);
    $('status').textContent = '载入失败';
    document.querySelector('.loading').innerHTML = '请检查 WebGL 2 加速与网络连接　<button>重新载入</button>';
    document.querySelector('.loading').style.pointerEvents = 'auto';
    document.querySelector('.loading button').onclick = () => location.reload();
  }
}
init();
