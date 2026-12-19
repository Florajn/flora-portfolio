import * as W from './world.js';
import * as S from './study.js';
import * as T from '../../vendor/three.min.js';
const $ = (id) => document.getElementById(id),
  green = '#c8ff00',
  amber = '#ffc36c';
const grid = document.createElement('canvas');
grid.width = grid.height = 600;
const bg = grid.getContext('2d'),
  pixels = bg.createImageData(600, 600);
for (let j = 0, k = 0; j < 600; j++)
  for (let i = 0; i < 600; i++) {
    const x = i / 2 - 150,
      z = j / 2 - 150,
      h = W.ground(x, z);
    const contour = Math.abs(h / 5 - Math.round(h / 5)) < 0.035 ? 14 : 0;
    const shade = contour + h * 0.38 + 12 * (W.ground(x + 1, z + 1) - h);
    const rgb = h < 0.13 ? [37, 100, 121] : [32 + shade, 51 + shade, 45 + shade];
    for (const v of rgb) pixels.data[k++] = v;
    pixels.data[k++] = 255;
  }
bg.putImageData(pixels, 0, 0);
for (const a of W.trees) {
  bg.fillStyle = '#0d282569';
  bg.beginPath();
  bg.arc(a.x * 2 + 300, a.z * 2 + 300, 3, 0, 7);
  bg.fill();
}
for (let i = 0; i <= 600; i += 100) {
  bg.fillStyle = '#ffffff14';
  bg.fillRect(i, 0, 1, 600);
  bg.fillRect(0, i, 600, 1);
}
for (const b of W.bridges) {
  bg.fillStyle = '#b3ab87';
  bg.fillRect(295 + b * 2, 278 + W.river(b) * 2, 10, 44);
}
function line(c, points, col, w, dotted = false) {
  c.beginPath();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = col;
  c.lineWidth = w;
  c.setLineDash(dotted ? [7, 6] : []);
  let first = true;
  for (const [x, z, cut] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      first = true;
      continue;
    }
    if (first || cut) c.moveTo(x, z);
    else c.lineTo(x, z);
    first = false;
  }
  c.stroke();
  c.setLineDash([]);
}
function dot(c, x, z, color, r, label = '') {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, z, r, 0, 7);
  c.fill();
  if (label) {
    c.fillStyle = '#111';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold ' + r * 1.35 + 'px monospace';
    c.fillText(label, x, z + 0.3);
  }
}
const mapPoints = (points) => points.map(([x, z]) => [x + 150, z + 150]);
export function drawMap(canvas, r, tab = 0, p = null, debug = {}, hint = false) {
  const c = canvas.getContext('2d'),
    k = canvas.width / 300;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.drawImage(grid, 0, 0, 300, 300);
  const mini = canvas.id === 'mini';
  const reveal = mini || !p || debug.nodes || hint;
  if (!p || debug.route || hint) line(c, mapPoints(W.west), amber, mini ? 4 : 1.8, true);
  if (!mini && tab === 2 && r) {
    const tally = Array(6).fill(0);
    for (const [, n] of r.visits) tally[n]++;
    const max = Math.max(...tally, 1);
    for (let z = -150; z < 150; z += 3)
      for (let x = -150; x < 150; x += 3) {
        const n = W.area(x, z);
        c.fillStyle = 'rgba(255,130,38,' + (tally[n] / max) * 0.57 + ')';
        c.fillRect(x + 150, z + 150, 3, 3);
      }
    for (const [n, [x, z]] of W.nodes.slice(0, 6).entries())
      dot(c, x + 169, z + 150, '#ffb152', 7, String(tally[n]));
  } else if (!mini && tab === 1 && r) {
    for (const [a, b, seconds] of r.stops) {
      const x = a + 150,
        z = b + 150,
        s = 8 + Math.min(seconds, 22),
        g = c.createRadialGradient(x, z, 0, x, z, s);
      g.addColorStop(0, '#fff692');
      g.addColorStop(0.3, '#fe832eee');
      g.addColorStop(1, '#ed432800');
      c.fillStyle = g;
      c.fillRect(x - s, z - s, s * 2, s * 2);
    }
  } else if (r && !mini && (!p || debug.trace))
    line(
      c,
      r.points.map((a) => [a[1] + 150, a[2] + 150, a[4]]),
      green,
      2.25,
    );
  if (reveal)
    for (const [i, [x, z]] of W.nodes.entries()) {
      if (mini && i !== 4) continue;
      dot(c, x + 150, z + 150, i === 4 ? amber : '#69d7ff', mini ? 11 : 6.5, 'ABCDEFF'[i]);
    }
  if (p) {
    c.save();
    c.translate(p.x + 150, p.z + 150);
    c.rotate(p.yaw);
    if (debug.fov) {
      const angle = debug.half ?? 0.65;
      c.fillStyle = '#c8ff0044';
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 62, -Math.PI / 2 - angle, -Math.PI / 2 + angle);
      c.fill();
    }
    c.fillStyle = '#fff';
    const s = mini ? 2 : 1;
    c.scale(s, s);
    c.beginPath();
    c.moveTo(0, -8);
    c.lineTo(-5, 5);
    c.lineTo(0, 3);
    c.lineTo(5, 5);
    c.fill();
    c.restore();
  }
  if (!mini) {
    c.textAlign = 'left';
    c.fillStyle = '#f0f4eb';
    c.font = 'bold 9px monospace';
    c.fillText('↑ N', 12, 19);
    c.fillRect(12, 284, 50, 1);
    c.fillText('50 m', 12, 276);
    $('legend').innerHTML =
      tab === 0
        ? '<span>玩家</span><span>推荐路线</span><span>实际轨迹</span><span>区域节点</span>'
        : tab === 1
          ? r?.stops.length
            ? '半径随停留时间增加，单点上限 22 秒'
            : '等待连续停留满 2 秒'
          : '颜色越深代表访问次数越多，F 区合并统计两处支线';
  }
}
const vec = new T.Vector3();
export function debugHUD(view, p, r, flags, strong) {
  const canvas = $('overlay'),
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, w, h);
  const project = (x, z, y = W.floor(x, z) + 0.33) => {
    vec.set(x, y, z).project(view.cam);
    if (vec.z > 1 || vec.z < 0) return [NaN, NaN];
    return [(1 + vec.x) * w * 0.5, (1 - vec.y) * h * 0.5];
  };
  if (strong || flags.route) {
    const route = [];
    for (let i = 1; i < W.west.length; i++)
      for (let j = 0; j < 32; j++) {
        const [x, z] = W.west[i].map((v, k) => W.west[i - 1][k] + ((v - W.west[i - 1][k]) * j) / 32);
        if (!flags.over && Math.hypot(p.x - x, p.z - z) > 34) {
          route.push([NaN, NaN]);
          continue;
        }
        const [u, v] = project(x, z);
        if (!flags.over && v > h * 0.5 && v < h * 0.91 && Math.abs(u - w / 2) < h * 0.105)
          route.push([NaN, NaN]);
        else route.push([u, v]);
      }
    line(c, route, '#ffdf79', flags.over ? 3 : 4, true);
  }
  if (flags.trace && r)
    line(
      c,
      r.points.map((a) => [...project(a[1], a[2]), a[4]]),
      green,
      2.8,
    );
  if (flags.nodes)
    for (const [i, [x, z]] of W.nodes.entries()) {
      const [u, v] = project(x, z, W.floor(x, z) + 3.2);
      if (Number.isFinite(u)) dot(c, u, v, '#7ddefd', 10, 'ABCDEFF'[i]);
    }
  if (flags.sight) {
    c.fillStyle = '#101411db';
    c.fillRect(13, h - 47, 148, 32);
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.font = '13px sans-serif';
    c.fillStyle = view.visible ? green : '#ffe4a2';
    c.fillText(view.visible ? '塔顶 · 视线可达' : '塔顶 · 遮挡或画外', 24, h - 26);
  }
  if (flags.over) {
    const [u, v] = project(p.x, p.z, p.y + 2);
    c.save();
    c.translate(u, v);
    c.rotate(p.yaw);
    c.beginPath();
    c.moveTo(0, -9);
    c.lineTo(6, 7);
    c.lineTo(0, 4);
    c.lineTo(-6, 7);
    c.closePath();
    c.strokeStyle = '#172018';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = green;
    c.fill();
    c.restore();
  }
  if (flags.fov) {
    const radius = Math.min(w * 0.15, 76),
      angle = Math.atan(Math.tan((view.cam.fov * Math.PI) / 360) * view.cam.aspect);
    flags.half = angle;
    c.save();
    c.translate(w - radius - 20, h - radius - 21);
    dot(c, 0, 0, '#131915b8', radius);
    c.fillStyle = '#cbff0077';
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, radius, p.yaw - Math.PI / 2 - angle, p.yaw - Math.PI / 2 + angle);
    c.fill();
    dot(c, 0, 0, '#fff', 3);
    c.restore();
  }
}
const empty = (msg) => '<div class="empty">' + msg + '</div>';
const metric = (a, b) => '<div class="metric"><span>' + a + '</span><strong>' + b + '</strong></div>';
export function single(r) {
  $('sessionId').textContent = r ? r.mode + ' · ' + S.label(r) + ' #' + r.order : '';
  if (!r) {
    $('single').innerHTML = empty('等待实验记录');
    return;
  }
  $('single').innerHTML =
    metric('任务状态', r.done ? '已完成' : '未完成') +
    metric('用时 / 里程', S.clock(r.duration) + ' · ' + r.distance.toFixed(1) + ' m') +
    metric('最短可通行路线（估计）', r.shortest.toFixed(2) + ' m') +
    metric('路径效率', S.rate(r) === null ? '—' : S.rate(r).toFixed(1) + '%') +
    metric(
      '区域 / 隐藏发现',
      new Set(r.visits.map((a) => a[1])).size + ' / 6 · ' + r.hidden.length + ' / 3',
    ) +
    metric('探索范围 / 支线时间', r.coverage + ' 格 · ' + r.side.toFixed(1) + ' s') +
    metric('停留 / 回头 / 重访', r.dwell.toFixed(1) + ' s · ' + r.turns + ' · ' + r.repeats) +
    metric('塔顶进入视野', r.views + ' 次') +
    (r.ratings
      ? '<details><summary>查看主观评价</summary>' +
        S.questions.map((q, i) => metric(q, r.ratings[i] + ' / 5')).join('') +
        '</details>'
      : '<p>未填写主观评价</p>') +
    (r.order > 1 ? '<p>重复体验可能受到地图记忆影响，已排除。</p>' : '');
  const details = document.createElement('details'),
    title = document.createElement('summary');
  title.textContent = '区域访问与事件日志';
  details.append(title);
  for (const [t, msg] of r.events) {
    const a = document.createElement('p');
    a.textContent = S.clock(t) + '　' + msg;
    details.append(a);
  }
  $('single').append(details);
}
export function groups(rows) {
  const runs = S.cohort(rows),
    n = runs.length;
  $('count').textContent = 'N = ' + n;
  if (!n) {
    $('charts').innerHTML = empty(
      '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 40h38M10 35V23h6v12m5 0V10h6v25m5 0V18h6v17"/></svg><strong>等待随机首玩数据</strong><span>首次随机实验结束后显示分组统计</span>',
    );
    $('finding').textContent = '当前没有符合条件的正式记录。尚不能判断引导方式对玩家行为的影响。';
    return;
  }
  const sets = Object.keys(S.modes).map((m) => runs.filter((r) => r.mode === m));
  function plot(name, fn, unit = '', base = 0) {
    const data = sets.map((s) => s.map(fn).filter(Number.isFinite));
    const mean = data.map((a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null));
    const max = Math.max(base, 0.01, ...mean);
    return (
      '<h4>' +
      name +
      '</h4>' +
      mean
        .map(
          (v, i) =>
            '<div class="bar"><span>' +
            'ABC'[i] +
            ' n=' +
            data[i].length +
            '</span><i><b style="width:' +
            (v / max) * 100 +
            '%;background:' +
            ['#8bc7ff', green, '#ffbb6c'][i] +
            '"></b></i><span>' +
            (v === null ? '—' : v.toFixed(1) + unit) +
            '</span></div>',
        )
        .join('')
    );
  }
  $('charts').innerHTML =
    plot('任务完成率', (r) => (r.done ? 100 : 0), '%', 100) +
    plot('平均完成时间', (r) => (r.done ? r.duration : null), ' s') +
    plot('平均路径效率', S.rate, '%', 100) +
    plot('平均探索范围', (r) => r.coverage, ' 格') +
    S.questions.map((q, i) => plot(q, (r) => r.ratings?.[i], ' / 5', 5)).join('');
  $('finding').textContent =
    '本机汇总 ' +
    n +
    ' 名匿名首玩者，其中 ' +
    runs.filter((r) => r.done).length +
    ' 名完成任务。' +
    sets.map((s, i) => 'ABC'[i] + ' 组 ' + s.length + ' 人').join('，') +
    '。以上为描述性统计，尚未进行显著性检验。';
}
