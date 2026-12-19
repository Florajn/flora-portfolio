import { $, btn, check, esc, num, row, select, toast } from './ui.js';
import { storage, download, bundle, csv, dotween } from './io.js';
import { ease, eases, states, copy } from './tween.js';
import { switchNames } from './inspector.js';
import { catalog } from './cases.js';
import { notes } from './catalog.js';
const button = (cmd, n, i = 'ArrowUpRight') => btn(cmd, i, n, n, 'outline');
function show(title, body) {
  const d = $('#popup');
  d.innerHTML = '<h2>' + title + btn('close', 'X', '关闭') + '</h2><div class="content">' + body + '</div>';
  if (!d.open) d.showModal();
}
const cols = {
  case: '案例',
  mode: '组别',
  timeMs: '完成 ms',
  repeats: '连点',
  waitMs: '等待 ms',
  interruptions: '中断',
  smooth: '流畅 %',
};
function table(rows, fields) {
  return (
    '<table><thead><tr>' +
    Object.values(fields)
      .map((f) => '<th>' + f + '</th>')
      .join('') +
    '</tr></thead><tbody>' +
    rows
      .slice(-8)
      .reverse()
      .map(
        (r) =>
          '<tr>' +
          Object.keys(fields)
            .map((k) => '<td>' + esc(r[k] ?? '—') + '</td>')
            .join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table>'
  );
}
export function trialEnd(ed, interrupted) {
  const trial = ed.trial;
  if (!trial) return;
  const { start, frames, drops, wait, ...rest } = trial;
  ed.trials.push({
    ...rest,
    interruptions: +interrupted,
    timeMs: interrupted ? null : Math.round(performance.now() - start),
    waitMs: Math.round(wait),
    smooth: frames ? +(100 * (1 - drops / frames)).toFixed(1) : null,
    feedback: '',
  });
  ed.trial = null;
  storage('trials', ed.trials);
}
export function panel(ed, id) {
  const { p } = ed;
  switch (id) {
    case 'help':
      show(
        'EXP-037 · 游戏 UI 动效实验室',
        '<p>点击中央按钮触发案例。空格播放或暂停，方向键逐帧。展开图层后双击属性轨道添加关键帧，拖动菱形修改时间，选中后在右侧输入数值。按 Delete 删除，Alt 拖动忽略吸附。Ctrl Z 撤销，Ctrl Shift Z 重做，Ctrl S 保存。</p>' +
          notes.map(([name, text]) => '<h3>' + name + '</h3><p>' + text + '</p>').join(''),
      );
      break;
    case 'newPreset':
      show(
        '保存为预设',
        row(
          '预设名称',
          '<input id="name" type="text" maxlength="20" value="' +
            catalog[p.id][0] +
            ' ' +
            (ed.presets.length + 1) +
            '">',
        ) + btn('confirmPreset', 'Save', '保存预设', '保存预设', 'primary wide'),
      );
      break;
    case 'export':
      show(
        '导出',
        '<div class="grid2">' +
          [
            ['preset', '动画预设 JSON'],
            ['timeline', '时间轴 JSON'],
            ['sequence', 'Tween 序列 JSON'],
            ['curve', '对象缓动曲线 JSON'],
            ['particles', '粒子配置 JSON'],
          ]
            .map(([key, n]) => button('json/' + key, n, 'FileJson'))
            .join('') +
          button('png', '预览截图 PNG', 'Camera') +
          button('csv', '体验数据 CSV', 'FileDown') +
          button('dotween', 'DOTween 代码', 'CodeXml') +
          '</div><p class="note">截图包含画布上的实时游戏对象与特效。此版本未提供 WebM 录制。</p>',
      );
      break;
    case 'dotween':
      show(
        'DOTween · C# 预览',
        '<p>支持位移、双轴缩放、Z 轴旋转、不透明度与序列时间。按索引绑定节点并设置注释中的初值。Canvas 的 Y 轴和角度已反向。贝塞尔与弹性等曲线使用 25 点采样近似。粒子、声音、状态和其他绘制属性需另行接入。</p><pre>' +
          esc(dotween(p)) +
          '</pre>' +
          button('cs', '下载 C# 片段', 'Download'),
      );
      break;
    case 'state': {
      const s = p.state;
      show(
        '交互状态机 · ' + ed.state,
        row('禁用交互', check('state.disabled', s.disabled, '禁用交互')) +
          row('按钮过渡 (s)', num('state.duration', s.duration, 0, 1)) +
          row('按钮过渡缓动', select('state.ease', Object.keys(eases), s.ease, '按钮缓动')) +
          '<p class="note">按钮与弹窗按下列条件切换。弹窗沿当前时间轴打开或反向关闭。相同起点和条件取首条。</p><table><tr><th>当前状态</th><th>触发条件</th><th>目标状态</th></tr>' +
          s.rules
            .map(
              (r, i) =>
                '<tr>' +
                ['from', 'on', 'to']
                  .map(
                    (k) =>
                      '<td>' +
                      select(
                        'stateRule.' + i + '.' + k,
                        k === 'on' ? Object.entries(switchNames) : states,
                        r[k],
                        k,
                      ) +
                      '</td>',
                  )
                  .join('') +
                '</tr>',
            )
            .join('') +
          '</table>' +
          btn('restoreRules', 'RotateCcw', '恢复规则', '恢复默认规则', 'wide outline'),
      );
      break;
    }
    case 'compare': {
      const cur = ed.curve(),
        list = Object.keys(eases);
      show(
        '缓动对照 · 同一位移',
        '<div class="grid2">' +
          [cur.ease, cur.ease === 'Linear' ? 'Elastic' : 'Linear']
            .map((name, i) => select('compare' + i, list, name, '曲线 ' + i))
            .join('') +
          '<div class="compare"><div>FLORA</div></div>'.repeat(2) +
          '</div><p class="note">在相同的 1 秒内移动 68 像素，对比到达速度和过冲。</p>' +
          button('recompare', '重新播放', 'Play'),
      );
      ed.compare = performance.now();
      break;
    }
    case 'experiment': {
      const last = ed.trials.at(-1);
      show(
        '交互体验对照',
        '<p>选择一组并点击同一个触发按钮。A 直接显示结果，B 线性播放，C 使用设定的缓动、特效与声音。低动效与静音设置依然有效。</p><div class="inline">' +
          ['A 无动画', 'B 线性', 'C 完整'].map((n) => button('try/' + n[0], n, 'Play')).join('') +
          '</div><h3>本机最近记录</h3>' +
          (last
            ? table(ed.trials, cols) +
              '<h3>为最近一次操作填写反馈</h3><textarea placeholder="目标是否清晰？等待时间是否合适？" id="feedback" maxlength="600">' +
              esc(last.feedback) +
              '</textarea><div class="inline">' +
              button('feedback', '保存反馈', 'Save') +
              button('csv', '全部记录 CSV', 'FileDown') +
              '</div>'
            : '<p>尚未触发案例。</p>') +
          '<p class="note">完成时间从触发到序列结束，等待为播放帧累计时长。中断不计完成。流畅度为帧间隔不超过 25 ms 的占比，无动画不计。结合重复操作与主观反馈判断体验。</p>',
      );
      break;
    }
    case 'perf': {
      const active = !!ed.test;
      show(
        '性能实验 · Canvas 2D',
        '<p>使用当前案例、粒子数量和对象池设置。每次测试持续 3 秒，在预览中叠加独立变换对象。切换对象池或粒子数量后可复测。</p>' +
          row('复用对象池', check('particles.pool', p.particles.pool, '复用对象池')) +
          row('粒子发射数', num('particles.count', p.particles.count, 1, 800, 1)) +
          '<h3>选择压力规模</h3><div class="inline">' +
          [100, 500, 1000].map((n) => button('stress/' + n, n + ' 对象', 'Gauge')).join('') +
          '</div>' +
          (active ? button('endTest', '结束测试', 'Square') : '') +
          '<h3>本机测量</h3>' +
          table(ed.benchmarks, {
            n: '对象',
            pool: '池',
            count: '发射',
            peak: '峰值粒子',
            fps: 'FPS',
            ms: '帧间隔 ms',
            allocated: '新建',
          }) +
          button('benchCSV', '测试 CSV', 'FileDown') +
          '<p class="note">新建统计测试中压力对象和发射粒子分配的实例。Canvas 统计可见图层、粒子与压力对象，不含背景和编辑器。帧耗时按 rAF 间隔采样，最长任务为本次页面加载以来的最高值。</p>',
      );
      break;
    }
  }
}
export function dialogAction(ed, op, arg) {
  const d = $('#popup'),
    i = +arg;
  switch (op) {
    case 'close':
      d.close();
      break;
    case 'confirmPreset': {
      const name = $('#name').value.trim();
      if (!name) return true;
      ed.presets.push({ name, p: copy(ed.p) });
      storage('presets', ed.presets);
      d.close();
      ed.action('presets');
      break;
    }
    case 'preset':
      ed.remember();
      ed.load(copy(ed.presets[i].p));
      break;
    case 'removePreset':
      ed.presets.splice(i, 1);
      storage('presets', ed.presets);
      ed.library();
      break;
    case 'json':
      download(arg + '.json', JSON.stringify(bundle(ed.p, arg, ed.oi), null, 2));
      break;
    case 'png':
      ed.stage.canvas.toBlob((b) => (b ? download('preview.png', b) : toast('截图失败')));
      break;
    case 'cs':
      download('sequence.cs', dotween(ed.p), 'text/plain');
      break;
    case 'csv':
      csv(ed.trials);
      break;
    case 'benchCSV':
      csv(ed.benchmarks);
      break;
    case 'restoreRules':
      ed.restoreRules();
      panel(ed, 'state');
      break;
    case 'feedback':
      ed.trials.at(-1).feedback = $('#feedback').value;
      storage('trials', ed.trials);
      d.close();
      toast('反馈已保存');
      break;
    case 'try':
      d.close();
      ed.action('mode/' + arg);
      break;
    case 'recompare':
      ed.compare = performance.now();
      break;
    case 'stress':
      d.close();
      ed.pause();
      ed.stage.stress = i;
      ed.start(1, true);
      ed.test = {
        n: i,
        start: 0,
        frames: 0,
        peak: 0,
        created: allocations(ed),
        count: ed.p.particles.count,
        pool: ed.p.particles.pool ? '开' : '关',
      };
      break;
    case 'endTest':
      ed.test = null;
      ed.stage.stress = 0;
      ed.pause();
      ed.refresh();
      d.close();
      break;
    default:
      return false;
  }
  return true;
}
const allocations = (ed) => ed.stage.fx.stress.created + ed.stage.fx.particles.created;
export function recordFrame(ed, now) {
  if (ed.compare && $('#popup').open) {
    const targets = document.querySelectorAll('.compare div');
    targets.forEach((el, i) => {
      const select = $('[data-field="compare' + i + '"]');
      select.onchange = () => {
        ed.compare = performance.now();
      };
      const y = ease(select.value, (now - ed.compare) / 1000, ed.curve().points || ed.obj.points);
      el.style.transform = 'translateY(' + (34 - y * 68) + 'px)';
    });
  }
  const test = ed.test;
  if (!test) return;
  if (document.hidden) {
    ed.test = null;
    ed.stage.stress = 0;
    ed.dirty = true;
    return;
  }
  if (!test.start) test.start = now;
  else test.frames++;
  test.peak = Math.max(test.peak, ed.stage.stats.particles);
  const elapsed = now - test.start;
  if (elapsed < 3000) return;
  const { n, pool, count, frames, peak, created } = test;
  ed.benchmarks.push({
    n,
    pool,
    count,
    peak,
    fps: +((1000 * frames) / elapsed).toFixed(1),
    ms: +(elapsed / frames).toFixed(2),
    allocated: allocations(ed) - created,
    case: catalog[ed.p.id][0],
    mode: ed.mode,
    reduced: ed.reduced,
  });
  storage('benchmarks', ed.benchmarks);
  ed.test = null;
  ed.stage.stress = 0;
  ed.dirty = true;
  ed.pause();
  panel(ed, 'perf');
}
