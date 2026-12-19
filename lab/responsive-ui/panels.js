import { $, btn, esc, select, input, quad, row, fmt } from './ui.js';
import { nine, source, loadImage, paint, measure } from './paint.js';
import { layout, atlas, round, sweep, modes, resolutions } from './layout.js';
import { listPresets, hierarchy, csv } from './project.js';
export function modal(title, html) {
  $('dialogTop').innerHTML =
    '<b>' + title + '</b><div class="spacer"></div>' + btn('dismiss', 'x', '', '关闭');
  $('content').innerHTML = html;
  if (!$('dialog').open) $('dialog').showModal();
  $('dialog').scrollTop = 0;
}
export function download(data, name, type = 'application/json') {
  const a = document.createElement('a'),
    url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  a.href = url;
  a.download = 'EXP036-' + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
export async function png(c, name) {
  const blob = await new Promise((resolve) => c.toBlob(resolve));
  if (!blob) throw Error('当前分辨率超出浏览器导出能力');
  download(blob, name + '.png');
}
export async function exportProject(key, s) {
  const d = s.d;
  if (key === 'csv') download(csv(s.report || sweep(d, measure), d), 'report.csv', 'text/csv;charset=utf-8');
  else if (key === 'png') await png(paint(canvas(1, 1), d), 'scene-' + d.w + 'x' + d.h);
  else if (key === 'collage' || key === 'modes') {
    const frames =
      key === 'collage'
        ? resolutions.map(([w, h]) => ({ ...d, w, h }))
        : modes.map((_, mode) => ({ ...d, mode }));
    const out = canvas(2880, Math.ceil(frames.length / 3) * 670),
      ctx = out.getContext('2d');
    ctx.fillStyle = '#101113';
    ctx.fillRect(0, 0, out.width, out.height);
    for (const [i, q] of frames.entries()) {
      const z = Math.min(920 / q.w, 570 / q.h),
        w = Math.round(z * q.w),
        h = Math.round(z * q.h),
        x = (i % 3) * 960,
        y = Math.floor(i / 3) * 670;
      ctx.drawImage(paint(canvas(1, 1), q, layout(q), w, h), x + (960 - w) / 2, y + 20 + (570 - h) / 2);
      ctx.fillStyle = '#c8ff00';
      ctx.font = '24px monospace';
      ctx.fillText(fmt(q.w, q.h) + '   ' + modes[q.mode], x + 20, y + 635);
    }
    await png(out, key);
  } else download(JSON.stringify(key === 'tree' ? hierarchy(d) : d, null, 2), key + '.json');
}
export async function files(s) {
  s.keys = (await listPresets()).filter((k) => k !== '@last');
  modal(
    '导入、导出与本地预设',
    '<h3>布局配置</h3>' +
      btn('save', 'save', '本地保存') +
      btn('restore', 'history', '恢复上次保存') +
      btn('import', 'upload', '导入 JSON') +
      btn('export:layout', 'file-json', '布局 JSON') +
      btn('export:tree', 'list-tree', '层级 JSON') +
      '<h3>截图与报告</h3>' +
      btn('export:png', 'image', '当前画面 PNG') +
      btn('export:collage', 'monitor-smartphone', '13 种分辨率 PNG') +
      btn('export:modes', 'columns-3', '三模式对比 PNG') +
      btn('export:csv', 'file-down', '检测 CSV') +
      '<h3>命名预设</h3><div class="row"><input type="text" id="presetName" maxlength="60" placeholder="输入新的预设名称">' +
      btn('preset', 'plus', '保存预设') +
      '</div>' +
      s.keys
        .map(
          (k, i) =>
            '<div class="issue"><span>' +
            esc(k) +
            '</span><div class="spacer"></div>' +
            btn('load:' + i, 'folder-open', '加载') +
            btn('remove:' + i, 'trash-2', '', '删除预设') +
            '</div>',
        )
        .join('') +
      '<p>本地保存仅在此浏览器与当前站点有效。两种 JSON 都可导入，包含当前案例和上传的图片。可用撤销回退加载操作。</p>' +
      btn('reset', 'rotate-ccw', '重置当前案例'),
  );
}
export function help(d) {
  const rows = sweep(d, measure);
  modal(
    'EXP-036　游戏UI多分辨率适配实验室',
    '<p>这是网页实现的游戏 UI 布局模拟器。坐标原点在左上，向右、向下为正。计算约定与 Unity UGUI、NGUI、UE5 UMG 存在差异，暂不支持引擎 Prefab 转换。</p>' +
      '<h3>操作</h3><p>点击组件库新建，拖动层级行到父节点完成嵌套。按 Shift 多选，方向键微调，按住 Alt 暂停吸附。选中后拖动绿色手柄缩放，橙色方框表示锚点，白色圆心表示轴心。拖动屏幕边缘改变分辨率。滚轮缩放或滚动列表，空格拖动画布，F 复位。Ctrl+D 复制，Delete 删除，Ctrl+Z 撤销，Ctrl+Shift+Z 重做。纯净预览可操作开关、滑动条和示例按钮。</p>' +
      '<h3>布局计算与组件化</h3><p>先扣除父级 Padding 和子级 Margin。Anchor Min、Max 定义父内容区内的相对坐标。两端相等时，起点 = 锚点 + Position − Size × Pivot。两端分离时用锚点跨度减去两侧边距，Pivot 仍决定旋转与缩放中心。局部变换逐层相乘，点击时使用逆矩阵。横排、竖排和网格由父级分配起点，子级位置用于微调。滚动容器与遮罩逐层裁切。</p>' +
      '<h3>适配策略与安全区</h3><p>逻辑尺寸 = 屏幕像素 ÷ DPR。固定模式保留参考坐标，统一缩放模式等比居中。响应式模式重算父级可用区域。宽高匹配使用两个比例的加权几何平均，Fit 取小值，Fill 取大值。物理模式由输入 DPI ÷ 96 得到物理像素倍率。安全区使用设备模拟或手动边距，绑定后与父级内容区相交。</p>' +
      '<h3>九宫格与图集</h3><p>切片固定四角，四边沿单轴拉伸，中心沿双轴拉伸。目标小于边距总和时等比压缩对应边。图集按高度降序逐行装箱，利用率为源矩形总面积除以图集面积。内存按未压缩 RGBA8 估算。</p>' +
      '<h3>当前案例实测 · ' +
      modes[d.mode] +
      ' · ' +
      rows.filter((r) => !r.issues.length).length +
      '/13 通过</h3><table>' +
      rows
        .map(
          (r) =>
            '<tr><td>' +
            fmt(r.w, r.h) +
            '</td><td>' +
            r.issues.length +
            ' 项</td><td>' +
            ([...new Set(r.issues.map((i) => i.type))].join('、') || '通过') +
            '</td></tr>',
        )
        .join('') +
      '</table>' +
      '<h3>检测与局限</h3><p>按变换后的轴对齐包围盒检查同级重叠、越界、裁切和关键按钮的几何可见性。对角旋转、透明图层和相互遮挡可能误判。按单行字体度量检测文本，按 44 逻辑像素检测点击短边，图片宽高比对数偏差阈值为 0.16。屏幕缺口使用保守矩形内缩，不能替代真机测试。原画仅用于场景，游戏交互只演示 UI 状态。</p>' +
      '<h3>版本记录</h3><p>v0.1　布局求解、父子变换与基础组件<br>v0.2　四套场景、设备模拟与多屏对照<br>v1.0　九宫格、图集分析、批量检测与导入导出</p>',
  );
}
const builtin = [
  ['sample', '合金边框', 144, 96],
  ['hex', '能量晶石', 96, 96],
  ['circle', '圆形徽章', 128, 128],
];
export async function samples() {
  for (const [id, name, w, h] of builtin) {
    const cv = canvas(w, h),
      c = cv.getContext('2d');
    c.lineWidth = 4;
    c.strokeStyle = '#d0fe54';
    c.fillStyle = '#1d343b';
    c.beginPath();
    if (id === 'sample') c.roundRect(4, 4, w - 8, h - 8, 19);
    else if (id === 'circle') c.arc(w / 2, h / 2, 52, 0, Math.PI * 2);
    else
      for (let i = 0; i < 6; i++)
        c.lineTo(48 + 40 * Math.cos((i * Math.PI) / 3), 48 + 40 * Math.sin((i * Math.PI) / 3));
    c.closePath();
    c.fill();
    c.stroke();
    if (id === 'sample') {
      for (const x of [17, w - 17])
        for (const y of [17, h - 17]) {
          c.fillStyle = '#fff';
          c.fillRect(x - 3, y - 3, 6, 6);
        }
    } else {
      c.fillStyle = '#b7ef47';
      c.translate(w / 2, h / 2);
      c.rotate(Math.PI / 4);
      c.fillRect(-12, -12, 24, 24);
    }
    await loadImage(id, cv.toDataURL());
  }
}
export async function readPNG(file) {
  const src = await new Promise((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = bad;
    r.readAsDataURL(file);
  });
  if (!src.startsWith('data:image/png;base64,')) throw Error('请选择 PNG 图像');
  const key = 'png_' + crypto.randomUUID(),
    img = await loadImage(key, src);
  if (img.width > 4096 || img.height > 4096) throw Error('单张图片最大为 4096 × 4096');
  return [key, { src, name: file.name, w: img.width, h: img.height }];
}
function alpha(img) {
  const c = canvas(img.width, img.height).getContext('2d');
  c.drawImage(img, 0, 0);
  const { data, width: w, height: h } = c.getImageData(0, 0, img.width, img.height);
  let l = w,
    t = h,
    r = -1,
    b = -1;
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3]) {
      const x = (i / 4) % w,
        y = Math.floor(i / 4 / w);
      l = Math.min(l, x);
      r = Math.max(r, x);
      t = Math.min(t, y);
      b = Math.max(b, y);
    }
  return r < 0 ? '全透明' : [l, t, w - r - 1, h - b - 1].join(' / ');
}
export function slicePanel(s) {
  const a = s.cut;
  a.items = [
    ...builtin.map(([key, name, w, h]) => ({ key, name, w, h })),
    ...Object.entries(s.d.images).map(([key, o]) => ({ key, ...o })),
  ];
  a.items.forEach((i) => (i.bounds = alpha(source(i.key))));
  modal(
    '九宫格拉伸与 Sprite Atlas',
    '<div class="row">' +
      select(
        'cut.key',
        a.key,
        a.items.map((i) => [i.key, i.name]),
        '源图',
      ) +
      btn('upload', 'upload', '上传 PNG') +
      '</div><div class="cut"><div><h3>源图与切片边界</h3><canvas id="original"></canvas>' +
      quad('cut.borders', a.borders) +
      '</div><div><h3>普通拉伸</h3><canvas id="plain"></canvas><h3>九宫格拉伸</h3><canvas id="sliced"></canvas></div></div>' +
      row('目标尺寸', input('cut.w', a.w, 'W', 20, 1400) + input('cut.h', a.h, 'H', 20, 720)) +
      btn('apply', 'check', '应用到选中图片或新建 Image', '应用切片', 'primary') +
      '<h3>Sprite Atlas</h3>' +
      row(
        'Padding',
        input('cut.pad', a.pad, 'px', 0, 128) +
          select(
            'cut.width',
            a.width,
            [256, 512, 1024, 2048, 4096].map((i) => [i, '宽度 ' + i]),
            '图集最小宽度',
          ),
      ) +
      '<p id="usage"></p><canvas id="atlas"></canvas><table id="regions"></table>',
  );
  redrawCut(s);
}
export function redrawCut(s) {
  const a = s.cut,
    img = source(a.key),
    {
      w,
      h,
      borders: [l, t, r, b],
    } = a;
  const c = $('original').getContext('2d');
  c.canvas.width = img.width;
  c.canvas.height = img.height;
  c.drawImage(img, 0, 0);
  c.strokeStyle = '#ff675b';
  c.lineWidth = Math.max(1, img.width / 190);
  for (const x of [l, img.width - r]) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, img.height);
    c.stroke();
  }
  for (const y of [t, img.height - b]) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(img.width, y);
    c.stroke();
  }
  for (const id of ['plain', 'sliced']) {
    const cv = $(id);
    cv.width = w;
    cv.height = h;
    const g = cv.getContext('2d');
    if (id === 'plain') g.drawImage(img, 0, 0, w, h);
    else nine(g, img, w, h, a.borders);
  }
  const pack = atlas(a.items, a.pad, a.width),
    cv = $('atlas'),
    scale = Math.min(1, 1024 / Math.max(pack.width, pack.height));
  cv.width = pack.width * scale;
  cv.height = pack.height * scale;
  const g = cv.getContext('2d');
  g.scale(scale, scale);
  g.strokeStyle = '#c8ff0088';
  g.lineWidth = 1 / scale;
  for (const i of pack.sprites) {
    g.drawImage(source(i.key), i.x, i.y);
    g.strokeRect(i.x, i.y, i.w, i.h);
  }
  $('usage').textContent =
    fmt(pack.width, pack.height) +
    ' · 利用率 ' +
    round(pack.usage * 100) +
    '% · RGBA8 ' +
    round((pack.width * pack.height) / 262144) +
    ' MiB';
  $('regions').innerHTML =
    '<tr><td>Sprite</td><td>X, Y</td><td>尺寸</td><td>透明边距 L / T / R / B</td></tr>' +
    pack.sprites
      .map(
        (i) =>
          '<tr><td>' +
          esc(i.name) +
          '</td><td>' +
          i.x +
          ', ' +
          i.y +
          '</td><td>' +
          fmt(i.w, i.h) +
          '</td><td>' +
          i.bounds +
          '</td></tr>',
      )
      .join('');
}
