import { $, btn, icon, num, check, color, row, select, heading, drag, esc } from './ui.js';
import { properties, local, eases, ease, evaluate, clamp, round, states } from './tween.js';
import { sounds, types } from './cases.js';
import { eventNames } from './timeline.js';
const list = Object.keys(eases);
const indexed = (arr) => arr.map((s, i) => [i, s]);
const group = (title, body, extra = '') =>
  '<section class="group">' + heading(title, extra) + body + '</section>';
const field = (k, v, label, min, max, step = 0.01) => row(label, num(k, v, min, max, step, label));
const choose = (k, list, v, label) => row(label, select(k, list, v, label));
const toggle = (k, v, label) => row(label, check(k, v, label));
export const switchNames = {
  enter: '指针进入',
  leave: '指针离开',
  down: '按下',
  release: '释放',
  click: '点击',
  enable: '启用',
  open: '打开',
  close: '关闭',
  finish: '播放结束',
};
export function inspect(ed) {
  const { p, oi, selected: k, plan, tab, clock } = ed;
  const o = p.objects[oi],
    q = p.seq,
    s = p.state,
    f = p.particles,
    a = p.audio;
  $('#tabs').innerHTML = [
    ['props', '属性'],
    ['tween', 'Tween'],
    ['fx', '粒子'],
    ['sound', '音效'],
  ]
    .map(([id, n]) => btn('tab/' + id, '', n, n, tab === id ? 'on' : ''))
    .join('');
  let html = `<div class="objectName">${icon(o.icon, 17)}<b>${esc(o.name)}</b>${btn('reset', 'RotateCcw', '还原当前案例', '', 'push')}${btn('state', 'Settings2', '交互状态机')}</div>`;
  if (tab === 'props') {
    if (k?.kind) {
      html += group(
        '事件标记',
        choose('event.kind', Object.entries(eventNames), k.kind, '事件类型') +
          field('event.t', k.t, '时间 (s)', 0, plan.duration) +
          (k.kind === 'audio'
            ? choose('event.sound', indexed(sounds), k.sound, '声音')
            : choose('event.target', indexed(p.objects.map((o) => o.name)), k.target, '目标对象')) +
          (k.kind === 'number'
            ? field('event.amount', k.amount, '更新为', -999999, 999999, 1)
            : k.kind === 'burst'
              ? field('event.amount', k.amount, '强度', 0, 3)
              : '') +
          (k.kind === 'next' ? '<p class="note">此标记决定目标对象的起始时间，优先于序列延迟。</p>' : ''),
        btn('delete', 'Trash2', '删除事件'),
      );
    } else if (k) {
      html += group(
        '关键帧 · ' + properties[ed.prop][0],
        field('key.t', k.t, '局部时间 (s)', 0, o.duration, 0.001) +
          choose('key.ease', [['', '跟随对象'], ...list], k.ease || '', '出段缓动'),
        btn('delete', 'Trash2', '删除关键帧'),
      );
    }
    const value = evaluate(p, plan, clock.t, ed.mode, ed.reduced).values[oi];
    const props = Object.entries(properties).map(([name, [label, init, min, max, step]]) => {
      const keys = o.tracks[name],
        here = keys?.some((z) => z.t === local(plan.spans[oi], clock.t));
      return `<label class="prop ${k && !k.kind && name === ed.prop ? 'focus' : ''}"><span>${label}</span><div>${name === 'color' ? color('value.color', value.color, label) : num('value.' + name, round(value[name]), min, max, step, label)}${btn('add/' + name, 'Diamond', label + ' 添加关键帧', '', (keys ? 'tracked' : '') + (here ? ' here' : ''))}</div></label>`;
    });
    html += group(
      '<span>' + icon('Move', 15) + '变换</span>',
      '<div class="props">' + props.slice(0, 6).join('') + '</div>',
      btn('add/' + ed.prop, 'DiamondPlus', '为当前属性添加关键帧'),
    );
    const cu = ed.curve();
    html += group(
      '<span>' + icon('ChartSpline', 15) + '缓动曲线</span>',
      '<div class="curveBar">' +
        select('curve.ease', list, cu.ease, '缓动曲线') +
        '</div><svg id="curve" viewBox="0 0 260 150" preserveAspectRatio="none"></svg><div class="controlValues" id="coords"></div>',
      btn('compare', 'ArrowRightLeft', '对比两条缓动曲线', '对比'),
    );
    html += group(
      '<span>' + icon('SlidersHorizontal', 15) + '外观与特效</span>',
      '<div class="props">' + props.slice(6).join('') + '</div>',
    );
    if (p.id === 2)
      html += group(
        '金币飞行',
        field('options.coins', p.options.coins, '金币数量', 1, 250, 1) +
          field('options.batches', p.options.batches, '批次', 1, 12, 1) +
          field('options.bend', p.options.bend, '贝塞尔弧高', -160, 260, 1),
      );
  } else if (tab === 'tween') {
    html += group(
      '对象 Tween',
      field('obj.duration', o.duration, '时长 (s)', 0.05, 30) +
        field('obj.delay', o.delay, '延迟 (s)', 0, 20) +
        choose('obj.ease', list, o.ease, '缓动') +
        '<p class="note">时长会按比例缩放本对象的关键帧。</p>',
    );
    html += group(
      '序列编排',
      choose(
        'seq.mode',
        [
          ['Parallel', '并行 Parallel'],
          ['Sequence', '顺序 Sequence'],
          ['Stagger', '交错 Stagger'],
        ],
        q.mode,
        '播放方式',
      ) +
        (q.mode === 'Stagger' ? field('seq.stagger', q.stagger, '间隔 (s)', 0.01, 10) : '') +
        field('seq.delay', q.delay, '整体延迟 (s)', 0, 20) +
        field('seq.rate', q.rate, '时间倍率', 0.1, 4, 0.1) +
        field('seq.repeat', q.repeat, '额外重复', 0, 99, 1) +
        toggle('seq.loop', q.loop, '无限循环') +
        toggle('seq.yoyo', q.yoyo, '往返 Yoyo') +
        '<p class="note">按层级从上到下排列。事件保留绝对时间。往返需要额外重复或循环。</p>' +
        btn('newPreset', 'Save', '保存当前序列', '保存为预设', 'wide outline'),
    );
    html += group(
      '状态机',
      row('当前状态', '<b id="stateVal">' + ed.state + '</b>') +
        btn('state', 'Settings2', '配置条件', '编辑状态切换', 'outline wide'),
    );
  } else if (tab === 'fx') {
    html += group(
      '粒子发射器',
      (ed.mode !== 'C' || ed.reduced ? '<div class="note">粒子需使用 C 模式，并关闭低动效。</div>' : '') +
        choose('particles.type', indexed(types), f.type, '粒子类型') +
        [
          ['count', '发射数量', 1, 800, 1],
          ['rate', '每秒发射', 1, 2500, 1],
          ['life', '生命周期 (s)', 0.1, 6],
          ['speed', '初速度', 0, 850, 1],
          ['gravity', '重力', -600, 900, 1],
          ['spread', '扩散角度 °', 0, 360, 1],
          ['size', '尺寸', 0.5, 30, 0.5],
          ['alpha', '透明度', 0, 1],
        ]
          .map(([k, n, lo, hi, step]) => field('particles.' + k, f[k], n, lo, hi, step))
          .join('') +
        row('颜色', color('particles.color', f.color, '粒子颜色')) +
        choose(
          'particles.blend',
          [
            ['lighter', '叠加'],
            ['source-over', '正常'],
            ['screen', '滤色'],
          ],
          f.blend,
          '混合模式',
        ) +
        toggle('particles.pool', f.pool, '对象池') +
        btn('testFX', 'Sparkles', '在播放头插入粒子事件并预览', '插入并预览粒子', 'wide outline'),
    );
    html += group('性能实验', btn('perf', 'Gauge', '压力测试', '打开压力测试', 'wide outline'));
  } else {
    html += group(
      '合成音效',
      toggle('audio.enabled', a.enabled, '启用声音') +
        field('audio.volume', a.volume, '音量', 0, 1) +
        field('audio.pitch', a.pitch, '音高倍率', 0.25, 3) +
        field('audio.delay', a.delay, '延迟 (s)', 0, 4) +
        '<p class="note">仅在完整动效模式正向播放时触发事件。点击试听，或用加号插入音效。</p>',
    );
    html += group(
      '声音库',
      sounds
        .map((n, i) =>
          row(
            n,
            '<div class="inline">' +
              btn('hear/' + i, 'Play', '试听' + n) +
              btn('cue/' + i, 'Plus', '添加' + n) +
              '</div>',
          ),
        )
        .join(''),
    );
  }
  $('#fields').innerHTML = html;
  if ($('#curve')) {
    drawCurve(ed);
    $('#curve').onpointerdown = (e) => {
      const svg = e.currentTarget,
        b = svg.getBoundingClientRect(),
        obj = ed.curve();
      const h = e.target.dataset.handle;
      if (h === undefined) return;
      ed.pause();
      ed.remember();
      obj.ease = 'Cubic Bezier';
      obj.points ??= [...o.points];
      $('[data-field="curve.ease"]').value = obj.ease;
      drag(
        e,
        (v) => {
          obj.points[+h * 2] = round(clamp((((v.clientX - b.left) * 260) / b.width - 15) / 230));
          obj.points[+h * 2 + 1] = round(
            clamp((124 - ((v.clientY - b.top) * 150) / b.height) / 98, -0.25, 1.25),
          );
          drawCurve(ed);
          ed.paint();
        },
        () => ed.refresh(),
      );
    };
  }
}
export function drawCurve(ed) {
  const { points = [0.22, 0.84, 0.32, 1], ease: name } = ed.curve();
  const [x1, y1, x2, y2] = points;
  const X = (x) => 15 + x * 230,
    Y = (y) => 124 - y * 98;
  const path = Array.from(
    { length: 101 },
    (_, i) => (i ? 'L' : 'M') + X(i / 100) + ' ' + Y(ease(name, i / 100, points)),
  ).join(' ');
  $('#curve').innerHTML =
    `<defs><pattern id="grid" x="15" y="26" width="28.75" height="24.5" patternUnits="userSpaceOnUse"><path d="M0 24.5V0H28.75" fill="none" stroke="#34383a"/></pattern><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#baff35" stop-opacity=".16"/><stop offset="1" stop-color="#baff35" stop-opacity=".01"/></linearGradient></defs>
 <rect width="260" height="150" fill="url(#grid)"/><path d="M15 124L245 26" stroke="#606762" stroke-dasharray="4 5"/>
 <path d="${path}V124Z" fill="url(#wash)"/><path d="${path}" stroke="#baff35" stroke-width="2.4" fill="none"/>
 <path d="M15 124L${X(x1)} ${Y(y1)} M245 26L${X(x2)} ${Y(y2)}" stroke="#d6dcdf" stroke-opacity=".65" stroke-dasharray="4 2"/>
 <g fill="#baff35"><circle cx="15" cy="124" r="3.5"/><circle cx="245" cy="26" r="3.5"/></g>
 <g fill="#212420" stroke="#e2e8dd" stroke-width="2"><circle cx="${X(x1)}" cy="${Y(y1)}" r="5" data-handle="0"/><circle cx="${X(x2)}" cy="${Y(y2)}" r="5" data-handle="1"/></g>
 <circle id="dot" r="3.5" fill="white"/>`;
  $('#coords').innerHTML =
    name === 'Cubic Bezier'
      ? '<span>P1 <b>' +
        x1.toFixed(2) +
        ', ' +
        y1.toFixed(2) +
        '</b></span><span>P2 <b>' +
        x2.toFixed(2) +
        ', ' +
        y2.toFixed(2) +
        '</b></span>'
      : '<span>0 · ' + name + '</span><span>拖动切换至贝塞尔</span>';
}
