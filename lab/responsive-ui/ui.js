import { icons } from './icons.js';
import { cases, artPath } from './examples.js';
import {
  kinds,
  flow,
  children,
  descendants,
  modes,
  resolutions,
  policies,
  fits,
  devices,
  insets,
  round,
} from './layout.js';
export const $ = (s) => document.getElementById(s);
export const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('"', '&quot;')
    .replaceAll('>', '&gt;');
export function ic(key, size = 16) {
  return (
    '<svg class="ic" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (icons[key] || icons.square)
      .map(
        ([tag, a]) =>
          '<' +
          tag +
          ' ' +
          Object.entries(a)
            .map(([k, v]) => k + '="' + v + '"')
            .join(' ') +
          '/>',
      )
      .join('') +
    '</svg>'
  );
}
export const btn = (action, icon, label = '', title = label, cls = '', disabled = false) =>
  '<button data-act="' +
  action +
  '" class="' +
  cls +
  '" title="' +
  esc(title) +
  '" aria-label="' +
  esc(title) +
  '" ' +
  (disabled ? 'disabled' : '') +
  '>' +
  (icon ? ic(icon) : '') +
  (label ? '<span>' + label + '</span>' : '') +
  '</button>';
const active = (yes) => (yes ? 'on' : '');
const tab = (a, i, s, b) => btn(a, i, s, s, active(b));
const sep = '<i class="sep"></i>';
const typeIcons = [
  'square',
  'image',
  'type',
  'square-mouse-pointer',
  'toggle-right',
  'sliders-horizontal',
  'activity',
  'panels-top-left',
  'layout-grid',
  'columns-3',
  'rows-3',
  'square-dashed',
];
export const kindIcon = (n) => n.icon || typeIcons[kinds.indexOf(n.kind)];
export const typeLabels = [
  '面板',
  '图片',
  '文本',
  '按钮',
  '开关',
  '滑动条',
  '进度条',
  '滚动视图',
  '网格',
  '横向布局',
  '纵向布局',
  '遮罩',
];
export const select = (key, v, items, desc) =>
  '<select data-key="' +
  key +
  '" aria-label="' +
  desc +
  '" title="' +
  desc +
  '">' +
  items
    .map((o, i) => {
      const [value, label] = Array.isArray(o) ? o : [i, o];
      return (
        '<option value="' + value + '" ' + (value == v ? 'selected' : '') + '>' + esc(label) + '</option>'
      );
    })
    .join('') +
  '</select>';
export const input = (key, v, tag = '', min = -99999, max = 99999, step = 1, type = 'number') =>
  '<label class="field">' +
  (tag ? '<span>' + tag + '</span>' : '') +
  '<input type="' +
  type +
  '" aria-label="' +
  (tag || key) +
  '" data-key="' +
  key +
  '" value="' +
  esc(type === 'number' ? round(v) : v) +
  '" ' +
  (type === 'number' ? 'min="' + min + '" max="' + max + '" step="' + step + '"' : '') +
  '></label>';
export const row = (s, fields) => '<div class="row"><span>' + s + '</span><div>' + fields + '</div></div>';
const check = (k, v, s) =>
  '<label class="check"><input type="checkbox" data-key="' +
  k +
  '" ' +
  (v ? 'checked' : '') +
  '>' +
  s +
  '</label>';
export const quad = (k, a, min = 0) =>
  '<div class="quad">' + a.map((v, i) => input(k + '.' + i, v, 'LTRB'[i], min)).join('') + '</div>';
export const fmt = (w, h) => w + ' × ' + h;
export function ratio(w, h) {
  let a = w,
    b = h;
  while (b) [a, b] = [b, a % b];
  return w / a > 100 ? (w / h).toFixed(3) + '∶1' : w / a + '∶' + h / a;
}
export function header(s) {
  $('header').innerHTML =
    '<a href="/#/development?category=prototype" class="brand" title="返回可玩技术原型"><img width="29" src="../extraction/mark.svg" alt="">FLORA <em>LAB</em></a>' +
    sep +
    '<div class="title"><strong>RESPONSIVE UI LAB</strong><small>EXP-036</small></div><nav>' +
    ['编辑', '纯净预览', '多屏对照']
      .map((t, i) => tab('view:' + i, ['mouse-pointer-2', 'play', 'columns-3'][i], t, s.view === i))
      .join('') +
    '</nav><div class="files">' +
    btn('help', 'book-open', '技术说明') +
    sep +
    btn('save', 'save', '保存', '本地保存 Ctrl+S') +
    btn('files', 'arrow-up-down', '导入导出', '导入、导出与预设', 'bordered') +
    '</div>';
}
export function toolbar(s) {
  const { d } = s,
    cur = resolutions.findIndex(([w, h]) => d.w === w && d.h === h);
  $('toolbar').innerHTML =
    '<div class="identity"><h1>游戏UI多分辨率适配实验室</h1></div><div class="devicebar">' +
    ic('monitor', 18) +
    select(
      'resolution',
      cur,
      [
        ...(cur < 0 ? [[-1, fmt(d.w, d.h)]] : []),
        ...resolutions.map(([w, h], i) => [i, fmt(w, h)]),
        ['custom', '自定义尺寸…'],
      ],
      '预设分辨率',
    ) +
    btn('rotate', 'rotate-cw', '', '切换横竖屏') +
    sep +
    ic('layers') +
    select('d.mode', d.mode, modes, '适配模式') +
    sep +
    btn('settings', 'sliders-horizontal', '画布设置', '分辨率、DPR、缩放与安全区', active(s.ins === 1)) +
    '<div class="spacer"></div>' +
    btn('run', 'scan-line', '运行检测', '遍历全部 13 种预设分辨率', 'primary') +
    '</div>';
}
export function tools(s) {
  $('tools').innerHTML =
    (s.view === 0
      ? btn('showleft', 'panel-left', '', '切换层级面板', 'compact') +
        btn('pointer', 'mouse-pointer-2', '', '选择与拖动 V', active(!s.hand)) +
        btn('hand', 'hand', '', '平移画布 H / 空格', active(s.hand)) +
        sep +
        btn('undo', 'undo-2', '', '撤销 Ctrl+Z', '', !s.past.length) +
        btn('redo', 'redo-2', '', '重做 Ctrl+Shift+Z', '', !s.future.length) +
        sep +
        btn('snap', 'magnet', '', '吸附到 8 单位网格、中心和边缘', active(s.snap)) +
        btn('grid', 'grid-3x3', '', '显示网格', active(s.grid)) +
        btn('guides', 'shield-check', '安全区', '显示或隐藏安全区边界', active(s.guides))
      : '<b>' + cases[s.d.caseId] + '</b>') +
    '<div class="spacer"></div>' +
    (s.view !== 2
      ? btn('minus', 'minus', '', '缩小') +
        '<button data-act="fit" id="zoom" title="恢复适合窗口"></button>' +
        btn('plus', 'plus', '', '放大') +
        sep +
        btn('fit', 'focus', '', '适合窗口 F')
      : '') +
    btn('full', 'maximize', '', '切换全屏') +
    (s.view === 0 ? btn('showright', 'panel-right', '', '切换属性面板', 'compact') : '');
}
export function tree(s) {
  const { d, sel, fold, library } = s;
  $('examples').innerHTML =
    '<div class="heading"><b>案例场景</b><small>SCENES</small></div><div class="cases">' +
    cases
      .map(
        (t, i) =>
          '<button class="' +
          active(d.caseId === i) +
          '" data-act="case:' +
          i +
          '" title="' +
          t +
          '"><img alt="" src="' +
          artPath(i) +
          '"><span>' +
          t +
          '</span><small>' +
          'ABCD'[i] +
          '</small></button>',
      )
      .join('') +
    '</div>';
  $('tabs').innerHTML =
    tab('library:0', 'layers', '组件层级', !library) +
    tab('library:1', 'boxes', '组件库', library) +
    btn('add', library ? 'x' : 'plus', '', library ? '返回组件层级' : '创建组件');
  function branch(id = '', depth = 0) {
    return children(d.nodes, id)
      .map((n) => {
        const sub = children(d.nodes, n.id).length,
          open = !fold.has(n.id),
          c = sel.includes(n.id);
        return (
          '<div class="node ' +
          active(c) +
          (n.hidden ? ' dim' : '') +
          '" draggable="true" data-id="' +
          n.id +
          '" style="padding-left:' +
          (7 + depth * 14) +
          'px">' +
          (sub
            ? btn('fold:' + n.id, open ? 'chevron-down' : 'chevron-right', '', '折叠 / 展开')
            : '<i></i>') +
          ic(kindIcon(n), 15) +
          '<span title="' +
          esc(n.name) +
          '">' +
          esc(n.name) +
          '</span>' +
          btn(
            'lock:' + n.id,
            n.locked ? 'lock' : 'lock-open',
            '',
            n.locked ? '解锁' : '锁定',
            n.locked ? '' : 'faint',
          ) +
          btn('hide:' + n.id, n.hidden ? 'eye-off' : 'eye', '', n.hidden ? '显示' : '隐藏') +
          '</div>' +
          (sub && open ? branch(n.id, depth + 1) : '')
        );
      })
      .join('');
  }
  $('layers').innerHTML = library
    ? '<div class="lib">' +
      kinds
        .map((t, i) => btn('new:' + i, typeIcons[i], typeLabels[i] + '<small>' + t + '</small>', '创建 ' + t))
        .join('') +
      '</div><p class="hint">点击创建，拖动层级行到目标节点即可嵌套。拖回 Canvas 可移到根层。</p>'
    : '<div class="root" data-id="">' +
      ic('frame') +
      ' Canvas <small>' +
      d.nodes.length +
      '</small></div>' +
      branch();
  $('actions').innerHTML = library
    ? btn('slice', 'grid-3x3', '九宫格与图集')
    : btn('up', 'arrow-up', '', '层级前移') +
      btn('down', 'arrow-down', '', '层级后移') +
      btn('copy', 'copy', '', '复制 Ctrl+D') +
      btn('delete', 'trash-2', '', '删除 Delete') +
      sep +
      btn('slice', 'grid-3x3', '切片图集', '九宫格与 Sprite Atlas');
}
const block = (t, icon, content) =>
  '<section class="section"><h3>' + ic(icon, 15) + t + '</h3>' + content + '</section>';
function transform(n, e) {
  const f = (k, l = '', a, b, step) => input('n.' + k, n[k], l, a, b, step);
  const align = ['左对齐', '水平居中', '右对齐', '顶部对齐', '垂直居中', '底部对齐']
    .map((t, i) =>
      btn(
        'align:' + i,
        'align-' + ['start', 'center', 'end'][i % 3] + '-' + (i < 3 ? 'vertical' : 'horizontal'),
        '',
        t,
      ),
    )
    .join('');
  const stretchX = n.ax !== n.bx,
    stretchY = n.ay !== n.by;
  const fields =
    row('位置', (stretchX ? f('l', 'L') : f('x', 'X')) + (stretchY ? f('t', 'T') : f('y', 'Y'))) +
    row(
      stretchX || stretchY ? '边距 / 尺寸' : '尺寸',
      (stretchX ? f('r', 'R') : f('w', 'W', 1)) + (stretchY ? f('b', 'B') : f('h', 'H', 1)),
    ) +
    row('缩放', f('sx', 'X', 0.01, 50, 0.1) + f('sy', 'Y', 0.01, 50, 0.1)) +
    row('旋转', f('angle', '°', -3600, 3600));
  let grid = '';
  for (let i = 0; i < 16; i++) {
    let x = i % 4,
      y = i >> 2;
    const on =
      n.ax === (x === 3 ? 0 : x / 2) &&
      n.bx === (x === 3 ? 1 : x / 2) &&
      n.ay === (y === 3 ? 0 : y / 2) &&
      n.by === (y === 3 ? 1 : y / 2);
    const name = ['左', '中', '右', '水平拉伸'][x] + ['上', '中', '下', '垂直拉伸'][y];
    grid +=
      '<button class="' +
      active(on) +
      '" data-act="anchor:' +
      i +
      '" title="' +
      name +
      '" aria-label="' +
      name +
      '">' +
      (x === 3 || y === 3
        ? ic(x === 3 && y === 3 ? 'expand' : x === 3 ? 'move-horizontal' : 'move-vertical', 13)
        : '<i style="left:' + x * 50 + '%;top:' + y * 50 + '%"></i>') +
      '</button>';
  }
  return (
    block(
      '变换 <small>Rect Transform</small>',
      'move',
      '<div class="align">' +
        align +
        '</div>' +
        fields +
        (flow(e.parent?.n)
          ? '<p class="hint">父布局自动排列。位置为排列后的偏移，网格宽度由列数决定。</p>'
          : ''),
    ) +
    block(
      '锚点与轴心 <small>Anchor / Pivot</small>',
      'anchor',
      '<div class="anchor"><div class="anchorGrid">' +
        grid +
        '</div><div>' +
        row('Min', f('ax', '', 0, n.bx, 0.1) + f('ay', '', 0, n.by, 0.1)) +
        row('Max', f('bx', '', n.ax, 1, 0.1) + f('by', '', n.ay, 1, 0.1)) +
        row('Pivot', f('px', '', 0, 1, 0.1) + f('py', '', 0, 1, 0.1)) +
        '</div></div>' +
        row(
          '绑定到',
          select(
            'n.safe',
            String(n.safe),
            [
              ['true', '安全区域边缘'],
              ['false', n.parent ? '父容器边缘' : '屏幕边缘'],
            ],
            '绑定到',
          ),
        ),
    )
  );
}
export function inspector(s) {
  const { scene, d, ins } = s,
    e = scene.byId.get(s.sel.at(-1)),
    n = e?.n;
  $('insTabs').innerHTML =
    tab('ins:0', 'sliders-horizontal', '属性检查器', !ins) + tab('ins:1', 'monitor-cog', '设备与安全区', ins);
  const root = $('inspector');
  const f = (k, l, a, b, step) => input('d.' + k, d[k], l, a, b, step);
  if (ins) {
    root.innerHTML =
      block(
        '设备 <small>Device</small>',
        'monitor',
        row('分辨率', f('w', 'W', 100, 8192) + f('h', 'H', 100, 8192)) +
          row('像素比', f('dpr', 'DPR', 0.25, 8, 0.25)) +
          '<p class="hint">逻辑分辨率 ' +
          fmt(round(scene.lw), round(scene.lh)) +
          ' · ' +
          ratio(d.w, d.h) +
          '</p>',
      ) +
      block(
        '画布缩放 <small>Canvas Scaler</small>',
        'scaling',
        row('参考尺寸', f('rw', 'W', 100, 8192) + f('rh', 'H', 100, 8192)) +
          row('适配模式', select('d.mode', d.mode, modes, '适配模式')) +
          (d.mode === 2
            ? select('d.policy', d.policy, policies, '缩放策略') +
              (d.policy === 1
                ? select('d.fit', d.fit, fits, '匹配方式') +
                  (d.fit === 2
                    ? row(
                        '宽 / 高',
                        '<input data-key="d.match" type="range" min="0" max="1" step=".01" value="' +
                          d.match +
                          '"><b id="match">' +
                          d.match +
                          '</b>',
                      )
                    : '')
                : '') +
              row('物理模式', f('dpi', 'DPI', 0, 3000)) +
              '<p class="hint">浏览器无法可靠获取物理 DPI。请先填写实测值，再启用物理模拟。0 表示未提供。基准为 96 DPI。</p>'
            : '<p class="hint">当前用参考画布计算全部坐标。选择 Anchor 响应式后可独立配置缩放策略。</p>'),
      ) +
      block(
        '安全区域 <small>Safe Area</small>',
        'shield-check',
        select('d.device', d.device, devices, '安全区类型') +
          quad('d.insets', insets(d)) +
          '<p class="hint">左、上、右、下边距使用屏幕像素。调整后自动切换到自定义。</p>' +
          btn('guides', 'scan', s.guides ? '隐藏边界' : '显示边界', '', 'bordered'),
      );
    return;
  }
  if (!n) {
    root.innerHTML = '<p class="hint">从画布或层级选择控件，或打开组件库添加控件。</p>';
    return;
  }
  const textEditable =
    ['Text', 'Toggle'].includes(n.kind) ||
    (!n.skin && ['Panel', 'Button', 'Progress Bar'].includes(n.kind)) ||
    [
      'quest',
      'hp',
      'armor',
      'prompt',
      'ammo',
      'pin',
      'skill',
      'gem',
      'meter',
      'gold',
      'farm',
      'bubble',
    ].includes(n.skin);
  const textColor =
    (textEditable && !['armor', 'farm', 'bubble', 'skill', 'gem', 'pin'].includes(n.skin)) ||
    n.skin === 'aim';
  const fillColor =
    (!n.skin &&
      (['Panel', 'Button', 'Progress Bar', 'Slider'].includes(n.kind) || (n.kind === 'Image' && !n.image))) ||
    ['hp', 'armor', 'quest', 'farm', 'paper', 'skill', 'bubble', 'gem', 'meter'].includes(n.skin);
  const props =
    (n.kind === 'Image'
      ? row(
          '图片',
          select(
            'n.image',
            n.image,
            [
              ['', n.skin ? '原始绘制' : '图标'],
              ['sample', '合金边框'],
              ['hex', '能量晶石'],
              ['circle', '圆形徽章'],
              ...Object.entries(d.images).map(([k, v]) => [k, v.name]),
            ],
            '选择图片',
          ),
        ) +
        (n.image ? check('n.slice', n.slice, '九宫格拉伸') : '') +
        (n.slice ? quad('n.borders', n.borders) : '') +
        btn('slice', 'grid-3x3', '上传 PNG / 编辑切片')
      : '') +
    (textEditable
      ? row('文字', input('n.text', n.text, '', 0, 0, 0, 'text')) +
        row('字号', input('n.size', n.size, 'px', 1, 512))
      : '') +
    (textColor || fillColor
      ? row(
          '颜色',
          (textColor ? input('n.color', n.color, n.skin === 'aim' ? '准星' : '文字', 0, 0, 0, 'color') : '') +
            (fillColor ? input('n.fill', n.fill, '填充', 0, 0, 0, 'color') : ''),
        )
      : '') +
    row('不透明度', input('n.opacity', n.opacity, '', 0, 1, 0.05)) +
    (['Progress Bar', 'Slider', 'Toggle'].includes(n.kind)
      ? row('数值', input('n.value', n.value, '%', 0, 100))
      : '') +
    (flow(n)
      ? row(
          '间距',
          input('n.gap', n.gap, '', 0, 999) + (n.kind === 'Grid' ? input('n.cols', n.cols, '列', 1, 50) : ''),
        )
      : '') +
    (n.kind === 'Scroll View' ? row('滚动', input('n.scroll', e.offset, 'Y', 0, Math.ceil(e.limit))) : '');
  const ids = descendants(d.nodes, n.id).map((t) => t.id);
  root.innerHTML =
    '<div class="object">' +
    ic(kindIcon(n), 22) +
    input('n.name', n.name, '', 0, 0, 0, 'text') +
    '<small>' +
    esc(s.sel.length > 1 ? s.sel.length + ' 个' : n.kind) +
    '</small>' +
    btn('lock:' + n.id, e.locked ? 'lock' : 'lock-open', '', '锁定或解锁') +
    '</div><fieldset ' +
    (e.locked ? 'disabled' : '') +
    '>' +
    transform(n, e) +
    block('外观与内容', 'swatch-book', props) +
    block(
      '布局约束',
      'boxes',
      row(
        '父级',
        select(
          'parent',
          n.parent,
          [
            ['', 'Canvas'],
            ...d.nodes.filter((t) => t !== n && !ids.includes(t.id)).map((t) => [t.id, t.name]),
          ],
          '父级',
        ),
      ) +
        '<p>Padding · 内边距</p>' +
        quad('n.padding', n.padding) +
        '<p>Margin · 外边距</p>' +
        quad('n.margin', n.margin, -9999) +
        check('n.important', n.important, '关键按钮') +
        check('n.overlap', n.overlap, '允许此控件与同级重叠') +
        btn('rules', 'list-checks', '管理成对重叠规则'),
    ) +
    '</fieldset>';
}
export function dock(s) {
  const { d, report, tab: idx } = s;
  $('docknav').innerHTML =
    tab('tab:0', 'monitor-smartphone', '多分辨率对比', idx === 0) +
    tab(
      'tab:1',
      'clipboard-list',
      '检测报告' + (report ? ' (' + report.flatMap((x) => x.issues).length + ')' : ''),
      idx === 1,
    ) +
    tab('tab:2', 'history', '事件日志', idx === 2) +
    '<div class="spacer"></div>' +
    (idx === 1
      ? (d.caseId < 3 ? btn('orientation', 'monitor-smartphone', '跨方向预设') : '') +
        btn('csv', 'download', 'CSV')
      : idx === 0
        ? btn('back', 'chevron-left', '', '上一组') + btn('next', 'chevron-right', '', '下一组')
        : '') +
    btn('dock', s.collapsed ? 'chevron-up' : 'chevron-down', '', '展开 / 收起');
  const strip = $('strip');
  strip.className = ['films', 'reports', 'logs'][idx];
  if (idx === 0) {
    const order = [2, 5, 6, 8, 10, 0, 1, 3, 4, 7, 9, 11, 12];
    strip.innerHTML = order
      .map((i) => {
        const [w, h] = resolutions[i];
        return (
          '<button data-act="res:' +
          i +
          '" class="' +
          active(w === d.w && h === d.h) +
          '"><canvas data-res="' +
          i +
          '"></canvas><span>' +
          fmt(w, h) +
          '</span><small>' +
          ratio(w, h) +
          '</small></button>'
        );
      })
      .join('');
  } else if (idx === 1) {
    strip.innerHTML = report
      ? '<div class="summary">' +
        report.length +
        ' 种尺寸 · ' +
        report.filter((x) => !x.issues.length).length +
        ' 通过 · ' +
        report.flatMap((x) => x.issues).length +
        ' 个问题 <small>点击定位</small></div>' +
        report
          .map(({ w, h, issues }, i) =>
            issues.length
              ? issues
                  .map(
                    (v, j) =>
                      '<div class="issue">' +
                      btn(
                        'locate:' + i + ':' + j,
                        'triangle-alert',
                        fmt(w, h) + '　' + esc(v.name) + ' · ' + v.type + '　' + esc(v.detail),
                        '定位 ' + esc(v.name),
                      ) +
                      (v.other ? btn('ignore:' + i + ':' + j, 'check', '设为预期') : '') +
                      '</div>',
                  )
                  .join('')
              : '<div class="pass">' + ic('circle-check', 14) + fmt(w, h) + '　通过</div>',
          )
          .join('')
      : '<p>当前布局尚未生成报告。' + btn('run', 'scan-line', '检测全部分辨率') + '</p>';
  } else strip.innerHTML = s.logs.map(([t, v]) => '<div><time>' + t + '</time>' + esc(v) + '</div>').join('');
}
