import { $, all, btn, icon, select, esc, idx, toast } from './ui.js';
import { catalog, make, examples } from './cases.js';
import {
  layout,
  evaluate,
  put,
  local,
  clamp,
  round,
  transport,
  advance,
  seek,
  ease,
  transition,
  copy,
  mix,
  properties,
} from './tween.js';
import { Timeline } from './timeline.js';
import { Stage } from './stage.js';
import { Meter, Synth } from './effects.js';
import { inspect } from './inspector.js';
import { panel, dialogAction, trialEnd, recordFrame } from './panels.js';
import { read, storage, loadFile } from './io.js';

const sep = '<i class="sep"></i>';
const on = (b) => (b ? 'on' : '');
const title = (i, n) => '<div class="title">' + icon(i, 17) + '<b>' + n + '</b></div>';
class Editor {
  audio = new Synth();
  meter = new Meter();
  stage = new Stage($('#stage'));
  undo = [];
  redo = [];
  docs = {};
  presets = read('presets', []);
  trials = read('trials', []);
  benchmarks = read('benchmarks', []);
  fold = true;
  oi = 0;
  prop = 'y';
  tab = 'props';
  lib = 'cases';
  selected = null;
  mode = 'C';
  clock = transport();
  reduced = read('reduced', matchMedia('(prefers-reduced-motion: reduce)').matches);
  from = 0;
  to = 0;
  changed = 0;
  last = 0;
  constructor() {
    this.p = read('current', make(3));
    this.plan = layout(this.p);
    this.timeline = new Timeline($('#timeline'), this);
    this.bind();
    this.resetState();
    this.refresh();
    requestAnimationFrame((now) => this.loop(now));
  }
  get obj() {
    return this.p.objects[this.oi];
  }
  curve() {
    return this.selected?.ease ? this.selected : this.obj;
  }
  restoreRules() {
    this.remember();
    this.p.state = make(this.p.id).state;
    this.resetState();
    this.refresh();
  }
  resetState() {
    this.state = this.p.state.disabled ? 'Disabled' : this.p.id === 1 ? 'Closed' : 'Normal';
    this.from = this.to = 0;
  }
  feedback(now) {
    const cfg = this.p.state;
    return mix(
      this.from,
      this.to,
      ease(
        this.mode === 'C' ? cfg.ease : 'Linear',
        this.reduced || this.mode === 'A' || !cfg.duration ? 1 : (now - this.changed) / (cfg.duration * 1000),
      ),
    );
  }
  stateInput(input) {
    const next = transition(this.state, input, this.p.state.rules);
    if (next === this.state) return false;
    const now = performance.now();
    this.from = this.feedback(now);
    this.changed = now;
    this.state = next;
    this.to = { Hover: 1, Pressed: -1.4, Selected: 0.42 }[next] || 0;
    if ($('#stateVal')) $('#stateVal').textContent = next;
    this.triggerLabel();
    return true;
  }
  remember() {
    this.undo.push(copy(this.p));
    if (this.undo.length > 80) this.undo.shift();
    this.redo = [];
    this.historyButtons();
  }
  historyButtons() {
    if (!$('[data-act=undo]')) return;
    $('[data-act=undo]').disabled = !this.undo.length;
    $('[data-act=redo]').disabled = !this.redo.length;
  }
  load(p) {
    this.pause();
    this.docs[this.p.id] = this.p;
    this.p = p;
    this.resetState();
    this.selected = null;
    this.oi = 0;
    this.tab = 'props';
    this.prop = 'y';
    this.clock = transport();
    this.timeline.open.clear();
    this.timeline.zoom = 1;
    $('#fields').scrollTop = 0;
    this.refresh();
  }
  cancelTest() {
    if (!this.test) return;
    this.test = null;
    this.stage.stress = 0;
    this.dirty = true;
    toast('测试条件已变化，本轮未计入结果');
  }
  pause(interrupted = true) {
    this.cancelTest();
    this.clock.playing = false;
    this.audio.stop();
    if (this.trial && interrupted) trialEnd(this, true);
    this.playButton();
  }
  seek(t) {
    this.pause();
    seek(this.clock, t, this.plan.duration);
    if (this.p.id === 1 && !this.p.state.disabled) {
      this.state = this.clock.t === 0 ? 'Closed' : this.clock.t === this.plan.duration ? 'Opened' : 'Opening';
      this.triggerLabel();
    }
    this.paint();
  }
  start(dir = 1, restart = false) {
    const c = this.clock;
    this.audio.unlock();
    if (restart || (dir > 0 && c.t >= this.plan.duration) || (dir < 0 && c.t <= 0)) {
      c.t = dir > 0 ? 0 : this.plan.duration;
      c.first = true;
      c.pass = 0;
    }
    if (dir > 0 && c.t === 0) c.first = true;
    this.last = performance.now();
    c.dir = dir;
    c.playing = true;
    if (this.p.id === 1 && !this.p.state.disabled) this.state = dir > 0 ? 'Opening' : 'Closing';
    this.playButton();
    this.triggerLabel();
  }
  trigger() {
    this.cancelTest();
    if (this.state === 'Disabled' || this.p.state.disabled) return;
    const { clock: c, p, mode } = this;
    if (this.trial) this.trial.repeats++;
    const pop = p.id === 1;
    if (!pop && c.playing) {
      if (this.state === 'Pressed') this.stateInput('release');
      return;
    }
    const close = pop && ['Opening', 'Opened'].includes(this.state);
    if (pop && !this.stateInput(close ? 'close' : 'open')) return;
    if (pop && !['Opening', 'Closing'].includes(this.state)) {
      this.pause();
      if (this.state === 'Opened') c.t = this.plan.duration;
      if (this.state === 'Closed') c.t = 0;
      this.paint();
      return;
    }
    if (!pop && p.id === 0) this.stateInput('click');
    if (this.trial) trialEnd(this, true);
    c.pass = 0;
    const now = performance.now();
    this.trial = {
      case: catalog[p.id][0],
      mode,
      reduced: this.reduced,
      rate: p.seq.rate,
      sound: p.audio.enabled,
      action: close ? '关闭' : '触发',
      start: now,
      wait: 0,
      repeats: 0,
      frames: 0,
      drops: 0,
      interruptions: 0,
    };
    this.audio.stop();
    this.audio.unlock();
    // A second pointer event may arrive before the first animation frame.
    // Resolve an already reached boundary without wrapping to the far end.
    if (mode === 'A' || (pop && (close ? c.t === 0 : c.t >= this.plan.duration))) {
      c.t = close ? 0 : this.plan.duration;
      c.playing = false;
      this.finish();
      this.paint();
      return;
    }
    if (close && mode === 'C') this.audio.play(2, p.audio);
    this.start(close ? -1 : 1, !pop);
    this.paint();
  }
  finish() {
    this.stateInput('finish');
    this.triggerLabel();
    this.playButton();
    if (this.trial) trialEnd(this, false);
    this.dirty = true;
    this.inspector();
  }
  triggerLabel() {
    const { p, state } = this,
      pop = p.id === 1;
    const trigger = $('#trigger');
    trigger.innerHTML =
      icon(p.id === 3 ? 'PackageOpen' : catalog[p.id][1]) +
      (state === 'Disabled'
        ? '已禁用'
        : pop && ['Opening', 'Opened'].includes(state)
          ? '关闭弹窗'
          : catalog[p.id][2]);
    trigger.disabled = state === 'Disabled';
  }
  playButton() {
    const b = $('[data-act=play]');
    if (!b) return;
    b.innerHTML = icon(this.clock.playing ? 'Pause' : 'Play');
    b.title = this.clock.playing ? '暂停 · 空格' : '播放 · 空格';
    b.setAttribute('aria-label', b.title);
  }
  loop(now) {
    const dt = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    const c = this.clock;
    if (c.playing) {
      if (this.trial) {
        this.trial.frames++;
        this.trial.wait += dt * 1000;
        if (dt > 0.025) this.trial.drops++;
      }
      const seq = this.p.seq;
      advance(c, Math.min(dt, 0.25), this.plan.duration, seq, (a, b, first) => {
        if (this.mode !== 'C') return;
        for (const e of this.p.events)
          if (e.kind === 'audio' && (e.t > a || (first && e.t === a)) && e.t <= b)
            this.audio.play(e.sound, this.p.audio);
      });
      if (this.p.id === 1 && !this.p.state.disabled) {
        const moving = c.dir > 0 ? 'Opening' : 'Closing';
        if (this.state !== moving) {
          this.state = moving;
          this.triggerLabel();
        }
      }
      if (!c.playing) this.finish();
    }
    if (c.playing || this.wasPlaying || this.stage.stress || now - this.changed < 1100 || this.dirty)
      this.paint(now);
    this.wasPlaying = c.playing;
    recordFrame(this, now);
    if (this.meter.tick(now)) this.stats();
    requestAnimationFrame((t) => this.loop(t));
  }
  paint(now = performance.now()) {
    this.dirty = false;
    const frame = this.stage.draw(this, now);
    if (!frame) return;
    const v = frame.values[this.oi];
    const read = $('#timeRead');
    if (read)
      read.innerHTML = this.clock.t.toFixed(2) + 's <span>/ ' + this.plan.duration.toFixed(2) + 's</span>';
    $('#resolution').textContent = this.stage.canvas.width + ' × ' + this.stage.canvas.height;
    for (const field of all('input[data-field^="value."]')) {
      const key = field.dataset.field.split('.')[1];
      if (field !== document.activeElement) field.value = key === 'color' ? v[key] : round(v[key]);
      field.nextElementSibling.classList.toggle(
        'here',
        this.obj.tracks[key]?.some((k) => Math.abs(k.t - v.time) < 0.0001) ?? false,
      );
    }
    const dot = $('#dot');
    if (dot) {
      const ks = this.obj.tracks[this.prop] || [];
      const idx = ks.findLastIndex((k) => k.t <= v.time);
      const cur = ks[idx]?.ease ? ks[idx] : this.obj;
      const progress =
        idx < 0
          ? 0
          : idx === ks.length - 1
            ? ks.length === 1
              ? v.progress
              : 1
            : (v.time - ks[idx].t) / (ks[idx + 1].t - ks[idx].t);
      dot.setAttribute('cx', 15 + 230 * progress);
      dot.setAttribute('cy', 124 - 98 * ease(cur.ease, progress, cur.points || this.obj.points));
    }
    this.timeline.update();
  }
  stats() {
    const m = this.meter,
      s = this.stage.stats;
    if (!s) return;
    const metric = (n, v, cls = '') => '<span class="' + cls + '">' + n + '<b>' + v + '</b></span>';
    const html =
      btn('perf', 'Activity', '性能监测', '性能', 'fps') +
      metric('FPS', m.fps ? m.fps.toFixed(0) : '—', 'fps') +
      `<svg viewBox="0 0 84 20" class="spark optional"><polyline points="${m.points.map((y, i) => i * 2 + ',' + (19 - (y * 17) / Math.max(75, ...m.points))).join(' ')}" stroke="#baff35" fill="none" stroke-width="1.4"/></svg>` +
      metric('帧耗时', m.fps ? m.ms.toFixed(1) + ' ms' : '—') +
      metric('动画对象', s.objects) +
      metric('Tween', s.tweens) +
      metric('粒子', s.particles) +
      metric('Canvas', s.canvas, 'extra') +
      metric('最长任务', m.lt === null ? '不支持' : m.lt + ' ms', 'optional') +
      btn('experiment', 'FlaskConical', '交互体验对照', '体验对照', 'push') +
      btn('perf', 'Gauge', '性能压力测试', '压力测试') +
      btn('help', 'BookOpen', '说明与快捷键', '技术说明');
    if (!$('#stats b')) $('#stats').innerHTML = html;
    else {
      const frag = document.createElement('template');
      frag.innerHTML = html;
      const values = frag.content.querySelectorAll('b');
      all('#stats b').forEach((el, i) => {
        el.textContent = values[i].textContent;
      });
      $('#stats polyline').setAttribute(
        'points',
        frag.content.querySelector('polyline').getAttribute('points'),
      );
    }
  }
  library() {
    const cases = this.lib === 'cases';
    $('#libraryTabs').innerHTML =
      btn('library', 'LayoutGrid', '案例库', '案例库', on(cases)) +
      btn('presets', 'Layers', '动画预设', '预设', on(!cases));
    if (!$('#search'))
      $('#searchbar').innerHTML =
        icon('Search', 14) +
        '<input id="search" type="search" placeholder="搜索案例" aria-label="搜索"><kbd>/</kbd>';
    $('#search').placeholder = cases ? '搜索案例' : '搜索预设';
    const term = $('#search').value.toLowerCase();
    $('#cases').innerHTML = cases
      ? catalog
          .map(([n, ic], i) =>
            (n + idx(i)).includes(term)
              ? btn(
                  'case/' + i,
                  ic,
                  n,
                  n + '<span class="num">' + idx(i) + '</span>',
                  'case ' + on(this.p.id === i),
                )
              : '',
          )
          .join('')
      : btn('newPreset', 'Plus', '保存预设', '保存当前序列', 'wide outline') +
        '<p class="note">内置预设</p>' +
        examples
          .map(({ name, p }, i) =>
            name.toLowerCase().includes(term)
              ? btn('example/' + i, catalog[p.id][1], name, name, 'case')
              : '',
          )
          .join('') +
        (this.presets.length ? '<p class="note">本机预设</p>' : '') +
        this.presets
          .map(({ name }, i) =>
            name.toLowerCase().includes(term)
              ? '<div class="inline">' +
                btn('preset/' + i, 'Layers', name, esc(name), 'case') +
                btn('removePreset/' + i, 'Trash2', '删除预设') +
                '</div>'
              : '',
          )
          .join('');
    if (!$('#cases').innerHTML) $('#cases').innerHTML = '<p class="note">没有匹配的案例</p>';
    $('#objects').innerHTML =
      '<h3 data-act="tree"><span>' +
      icon('Layers3', 15) +
      '对象层级 <small class="mono dim">' +
      idx(this.p.objects.length - 1) +
      '</small></span>' +
      btn('tree', this.fold ? 'ChevronDown' : 'ChevronUp', '折叠或展开层级') +
      '</h3>' +
      (this.fold
        ? ''
        : this.p.objects
            .map(
              (o, i) =>
                '<div class="treeItem ' +
                (this.oi === i ? 'active' : '') +
                '">' +
                btn('object' + i, o.icon, o.name, esc(o.name)) +
                btn('visible' + i, o.hidden ? 'EyeOff' : 'Eye', '显示或隐藏对象') +
                '</div>',
            )
            .join(''));
  }
  tools() {
    const { p, clock, stage, timeline: t } = this;
    const rates = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
    if (!rates.includes(p.seq.rate)) rates.push(p.seq.rate);
    $('#transport').innerHTML =
      btn('restart', 'RotateCcw', '重新播放') +
      btn('reverse', 'Play', '倒放') +
      btn('prev', 'StepBack', '上一帧 · 左箭头') +
      btn('play', 'Play', '播放', '', 'primary') +
      btn('next', 'StepForward', '下一帧 · 右箭头') +
      btn('stop', 'Square', '取消并回到起点') +
      btn('loop', 'Repeat2', '循环播放', '', on(p.seq.loop)) +
      sep +
      select(
        'seq.rate',
        rates.map((r) => [r, r + '×']),
        p.seq.rate,
        '播放速度',
      );
    this.playButton();
    $('#files').innerHTML =
      btn('undo', 'Undo2', '撤销 · Ctrl Z') +
      btn('redo', 'Redo2', '重做 · Ctrl Shift Z') +
      sep +
      btn('save', 'Save', '保存到本机 · Ctrl S') +
      btn('import', 'Upload', '导入 JSON', '<span class="label">导入</span>', 'outline') +
      btn(
        'export',
        'Download',
        '导出',
        '<span class="label">导出</span>' + icon('ChevronDown', 13),
        'primary',
      );
    this.historyButtons();
    $('#previewTools').innerHTML =
      title('Monitor', '实时预览') +
      icon('ChevronRight', 13) +
      '<span class="caseName">' +
      catalog[p.id][0] +
      '</span><div class="push">' +
      btn('grid', 'Grid2X2', '显示网格', '', on(stage.grid)) +
      select(
        'zoom',
        [
          [0.75, '75%'],
          [1, '100%'],
          [1.25, '125%'],
          [1.5, '150%'],
        ],
        stage.zoom,
        '画布缩放',
      ) +
      sep +
      btn('png', 'Camera', '保存画布截图') +
      btn('full', document.fullscreenElement ? 'Minimize' : 'Maximize', '全屏预览') +
      '</div>';
    $('#modes').innerHTML = ['A', 'B', 'C']
      .map((m, i) =>
        btn('mode/' + m, '', ['无动画反馈', '基础线性动画', '完整动效'][i], m, on(this.mode === m)),
      )
      .join('');
    $('#assist').innerHTML =
      btn('reduce', 'WandSparkles', '低动效模式', '', on(this.reduced)) +
      btn('sound', p.audio.enabled ? 'Volume2' : 'VolumeX', '音效开关');
    this.triggerLabel();
    $('#timeTools').innerHTML =
      title('Clapperboard', '时间轴') +
      '<span id="timeRead"></span>' +
      sep +
      btn('add/' + this.prop, 'DiamondPlus', '添加关键帧', '<span class="minor">关键帧</span>') +
      btn('event', 'Flag', '添加事件', '<span class="minor">事件</span>') +
      btn('delete', 'Trash2', '删除选中项') +
      '<div class="push">' +
      btn('snap', 'Magnet', '关键帧吸附 · Alt 临时关闭', '', on(t.snap)) +
      sep +
      btn('out', 'Minus', '缩小时间轴') +
      '<input type="range" aria-label="时间轴缩放" data-field="timeline" min="1" max="8" step=".25" value="' +
      t.zoom +
      '">' +
      btn('in', 'Plus', '放大时间轴') +
      btn('fit', 'Scan', '适应时间轴') +
      '</div>';
  }
  inspector() {
    inspect(this);
  }
  refresh() {
    this.plan = layout(this.p);
    this.clock.t = clamp(this.clock.t, 0, this.plan.duration);
    this.tools();
    this.library();
    this.inspector();
    this.timeline.render();
    this.paint();
    this.stats();
  }
  key(n, value) {
    this.pause();
    this.remember();
    const o = this.obj,
      t = local(this.plan.spans[this.oi], this.clock.t);
    const v = value ?? evaluate(this.p, this.plan, this.clock.t).values[this.oi][n];
    this.selected = put((o.tracks[n] ??= []), t, v);
    this.prop = n;
    this.tab = 'props';
    this.timeline.open.add(this.oi);
    this.clock.t = round(t + this.plan.spans[this.oi].start);
    this.refresh();
  }
  action(cmd) {
    if (!['perf', 'close', 'endTest'].includes(cmd)) this.cancelTest();
    const [op, arg] = cmd.split('/'),
      i = +arg,
      { p, clock: c, timeline: t, stage } = this;
    if (/^(object|expand|visible|prop|key)\d+$/.test(op)) {
      const j = +op.match(/\d+/)[0];
      if (op.startsWith('expand')) {
        t.open.has(j) ? t.open.delete(j) : t.open.add(j);
        t.render();
        return;
      }
      if (op.startsWith('visible')) {
        this.remember();
        p.objects[j].hidden = !p.objects[j].hidden;
      } else {
        this.oi = j;
        this.selected = null;
        this.prop = arg || Object.keys(this.obj.tracks)[0] || 'x';
        if (op.startsWith('key')) return this.key(arg);
      }
      this.refresh();
      return;
    }
    switch (op) {
      case 'trigger':
        this.trigger();
        return;
      case 'play':
        c.playing ? this.pause() : this.start(c.dir);
        return;
      case 'restart':
        this.pause();
        this.start(1, true);
        return;
      case 'reverse':
        this.pause();
        this.start(-1);
        return;
      case 'stop':
        this.resetState();
        this.seek(0);
        this.selected = null;
        break;
      case 'prev':
      case 'next':
        this.seek((Math.round(c.t * 60) + (op === 'next' ? 1 : -1)) / 60);
        this.selected = null;
        break;
      case 'loop':
        this.remember();
        p.seq.loop = !p.seq.loop;
        break;
      case 'undo':
      case 'redo': {
        const stack = this[op];
        if (!stack.length) return;
        this[op === 'undo' ? 'redo' : 'undo'].push(copy(p));
        const previous = stack.pop(),
          oi = this.oi,
          tab = this.tab,
          prop = this.prop,
          time = c.t;
        if (p.id === previous.id) {
          this.pause();
          this.p = previous;
          this.selected = null;
          this.resetState();
          this.oi = oi;
          this.tab = tab;
          this.prop = prop;
          this.clock = transport(time);
          this.refresh();
        } else this.load(previous);
        return;
      }
      case 'example':
        this.remember();
        this.load(copy(examples[i].p));
        return;
      case 'case':
        this.remember();
        this.load(this.docs[i] || make(i));
        return;
      case 'reset':
        this.remember();
        this.load(make(p.id));
        return;
      case 'tree':
        this.fold = !this.fold;
        this.library();
        return;
      case 'library':
      case 'presets':
        this.lib = op === 'library' ? 'cases' : 'presets';
        $('#search').value = '';
        this.library();
        return;
      case 'tab':
        this.tab = arg;
        this.inspector();
        $('#fields').scrollTop = 0;
        return;
      case 'grid':
        stage.grid = !stage.grid;
        break;
      case 'full':
        (document.fullscreenElement ? document.exitFullscreen() : $('main').requestFullscreen()).catch(() =>
          toast('当前浏览器不支持全屏'),
        );
        return;
      case 'mode':
        this.pause();
        this.mode = arg;
        this.resetState();
        this.clock = transport();
        this.selected = null;
        break;
      case 'sound':
        this.remember();
        p.audio.enabled = !p.audio.enabled;
        this.audio.stop();
        break;
      case 'reduce':
        this.reduced = !this.reduced;
        storage('reduced', this.reduced);
        toast(this.reduced ? '已启用低动效' : '已关闭低动效');
        break;
      case 'snap':
        t.snap = !t.snap;
        break;
      case 'in':
      case 'out':
      case 'fit':
        t.zoom = op === 'fit' ? 1 : clamp(t.zoom + (op === 'in' ? 0.5 : -0.5), 1, 8);
        break;
      case 'add':
        return this.key(arg);
      case 'event':
      case 'cue':
      case 'testFX': {
        this.pause();
        this.remember();
        if (op === 'testFX' && c.t >= this.plan.duration - 0.05) c.t = 0;
        const k = {
          kind: op === 'testFX' ? 'burst' : 'audio',
          sound: i || 0,
          target: this.oi,
          t: round(c.t),
          amount: 1,
        };
        if (p.events.length >= 200) return toast('事件轨最多容纳 200 个标记');
        p.events.push(k);
        this.selected = k;
        if (op === 'event') {
          this.tab = 'props';
          $('#fields').scrollTop = 0;
        }
        if (op === 'testFX') {
          this.mode = 'C';
          this.start(1);
          c.first = true;
          if (this.reduced) toast('低动效模式已隐藏粒子');
        } else if (op === 'cue') toast('已添加音效事件');
        break;
      }
      case 'hear':
        this.audio.unlock();
        this.audio.play(i, { ...p.audio, enabled: true });
        return;
      case 'delete': {
        const k = this.selected;
        if (!k) return toast('先选择关键帧或事件');
        this.remember();
        if (k.kind) p.events = p.events.filter((e) => e !== k);
        else {
          const ks = this.obj.tracks[this.prop];
          ks.splice(ks.indexOf(k), 1);
          if (!ks.length) delete this.obj.tracks[this.prop];
        }
        this.selected = null;
        break;
      }
      case 'save':
        if (storage('current', p)) toast('当前案例已保存在本机');
        return;
      case 'import':
        $('#file').click();
        return;
      default:
        if (!dialogAction(this, op, arg)) panel(this, op);
        return;
    }
    this.refresh();
  }
  change(el, live = false) {
    const field = el.dataset.field;
    if (!field) return;
    this.cancelTest();
    const [name, k] = field.split('.'),
      { p, selected, clock, plan } = this;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.type === 'number') {
      if (v === '') {
        if (!live) {
          this.edit = null;
          this.inspector();
        }
        return;
      }
      v = clamp(+v, +el.min, +el.max);
      if (el.step === '1') v = Math.round(v);
    }
    if (name === 'zoom') {
      this.stage.zoom = +v;
      this.paint();
      return;
    }
    if (name === 'timeline') {
      this.timeline.zoom = +v;
      this.timeline.render();
      return;
    }
    if (name === 'value') {
      if (live) {
        if (this.edit !== el) {
          this.pause();
          this.remember();
          this.edit = el;
        }
        const t = local(plan.spans[this.oi], clock.t);
        this.selected = put((this.obj.tracks[k] ??= []), t, v);
        this.prop = k;
        clock.t = round(plan.spans[this.oi].start + t);
        this.timeline.render();
        this.paint();
        return;
      }
      if (this.edit === el) {
        this.edit = null;
        this.refresh();
        return;
      }
      return this.key(k, v);
    }
    if (live) return;
    if (name === 'stateRule') {
      this.remember();
      const item = p.state.rules[+k];
      item[field.split('.')[2]] = v;
      return;
    }
    const target = { obj: this.obj, key: selected, event: selected, curve: this.curve() }[name] || p[name];
    if (!target) return;
    if (name !== 'seq' || k !== 'rate') this.pause();
    this.remember();
    if (typeof target[k] === 'number') v = +v;
    if (name === 'obj' && k === 'duration') {
      for (const keys of Object.values(this.obj.tracks))
        for (const key of keys) key.t = Math.min(v, Math.round(((key.t * v) / target.duration) * 1e8) / 1e8);
    }
    if (name === 'key' && k === 't') {
      put(this.obj.tracks[this.prop], v, selected.v, selected);
      clock.t = plan.spans[this.oi].start + v;
    } else target[k] = v;
    if (name === 'key' && k === 'ease' && v === 'Cubic Bezier') target.points ??= copy(this.obj.points);
    if (name === 'event' && k === 't') clock.t = v;
    if (name === 'event' && k === 'kind' && v === 'burst') target.amount = 1;
    if (name === 'seq' && k === 'yoyo' && v && !p.seq.loop && !p.seq.repeat) p.seq.repeat = 1;
    if (name === 'state' && k === 'disabled') this.resetState();
    if (name === 'audio' && !p.audio.enabled) this.audio.stop();
    if (name === 'audio' && p.audio.enabled && !this.audio.unlock()) toast('此浏览器未提供 Web Audio');
    this.refresh();
  }
  bind() {
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (b) this.action(b.dataset.act);
    });
    document.addEventListener('input', (e) => {
      if (e.target.id === 'search') this.library();
      else if (e.target.matches('input')) this.change(e.target, true);
    });
    document.addEventListener('change', (e) => this.change(e.target));
    document.addEventListener('fullscreenchange', () => this.tools());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
    });
    $('#file').onchange = (e) => {
      loadFile(this, e.target.files[0]);
      e.target.value = '';
    };
    const pointer = (e) => {
      const { canvas, r, zoom } = this.stage,
        b = canvas.getBoundingClientRect();
      return [
        ((e.clientX - b.left - b.width / 2) * canvas.width) / b.width / r / zoom,
        ((e.clientY - b.top - b.height / 2) * canvas.height) / b.height / r / zoom,
      ];
    };
    const hit = (e) => {
      const [x, y] = pointer(e);
      return this.stage.hits.findLast((o) => Math.abs(o.x - x) < o.w / 2 && Math.abs(o.y - y) < o.h / 2);
    };
    const stage = $('#stage');
    stage.onpointermove = (e) => {
      if (this.p.id === 0 && this.state !== 'Pressed') this.stateInput(hit(e) ? 'enter' : 'leave');
    };
    stage.onpointerleave = () => this.stateInput('leave');
    stage.onpointerdown = (e) => {
      if (this.p.id === 0 && hit(e)) this.stateInput('down');
    };
    stage.onpointercancel = () => this.stateInput('leave');
    stage.onpointerup = () => {
      if (this.p.id === 0 && this.state === 'Pressed')
        setTimeout(() => {
          if (this.state === 'Pressed') this.stateInput('release');
        }, 70);
    };
    stage.onclick = (e) => {
      const h = hit(e);
      if (this.p.id === 11 && h?.i === 6) return this.action('restart');
      if (this.p.id === 11 && h?.i === 7) return this.action('stop');
      if (this.p.id !== 0 || h) this.trigger();
      else this.stateInput('leave');
    };
    window.addEventListener('keydown', (e) => {
      if ($('#popup').open || e.target.matches('input,select,textarea')) return;
      const action =
        e.ctrlKey || e.metaKey
          ? { z: e.shiftKey ? 'redo' : 'undo', y: 'redo', s: 'save' }[e.key.toLowerCase()]
          : { ' ': 'play', ArrowRight: 'next', ArrowLeft: 'prev', Delete: 'delete' }[e.key];
      if (action) {
        e.preventDefault();
        this.action(action);
      }
      if (e.key === '/') {
        e.preventDefault();
        $('#search').focus();
      }
    });
    new ResizeObserver(() => (this.dirty = true)).observe(stage);
    window.addEventListener('load', () => (this.dirty = true));
  }
}
new Editor();
