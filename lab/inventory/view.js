import icons from './icons.js';
import {
  rarities,
  categories,
  slots,
  containers,
  modes,
  labels,
  effects,
  list,
  def,
  find,
  gear,
  has,
  total,
  weight,
  stats,
  shape,
  box,
  size,
  unit,
  metrics,
  price,
  validate,
  accessible,
} from './model.js';
import { sorts, verbs } from './core.js';
export const esc = (v) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('"', '&quot;')
    .replaceAll('>', '&gt;');
const skins = {
  fantasy: {
    'user-round': 'swords',
    backpack: 'shield',
    'gamepad-2': 'sparkles',
    'shopping-cart': 'coins',
    warehouse: 'archive',
    zap: 'wand-sparkles',
  },
  sunny: {
    'user-round': 'star',
    backpack: 'shopping-bag',
    'gamepad-2': 'heart',
    'shopping-cart': 'shopping-bag',
    warehouse: 'package',
    utensils: 'apple',
    zap: 'star',
  },
};
let map = {};
export const icon = (k, n = 17) =>
  `<svg class="icon" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[map[k] || k] || icons.box}</svg>`;
export const btn = (key, text, k = '', cls = '', args = '') =>
  `<button data-act="${key}" class="${cls}" ${args}>${k ? icon(k) : ''}${text}</button>`;
export const ib = (act, k, title, args = '') =>
  btn(act, '', k, 'square', `title="${title}" aria-label="${title}" ${args}`);
const options = (o, v) =>
  Object.entries(o)
    .map(([key, t]) => `<option value="${key}" ${key === v ? 'selected' : ''}>${t}</option>`)
    .join('');
export const select = (id, obj, v, k = '', label = '') =>
  `<label class="selector">${k ? icon(k) : ''}<select id="${id}" aria-label="${label || id}">${options(obj, v)}</select>${icon('chevron-down', 14)}</label>`;
export const money = (n) => Number(n).toLocaleString('en-US');
export const art = (d, rotate = false) =>
  `<img class="art ${rotate ? 'rotated' : ''}" draggable="false" src="./art/${d.icon}.webp" alt="">`;
const rarity = (d) => 'r' + rarities.indexOf(d.rarity);
export const themes = { tactical: '军事战术', fantasy: '奇幻 RPG', sunny: '卡通经营' };
export const navs = {
  equip: ['角色背包', 'backpack'],
  store: ['个人仓库', 'warehouse'],
  ground: ['地面物品', 'layers'],
  loot: ['战利品箱', 'package-open'],
  shop: ['商店', 'shopping-cart'],
  work: ['制作工坊', 'hammer'],
  overflow: ['溢出区', 'triangle-alert'],
};
const head = (k, t, r = '') => `<div class="panelhead"><h2>${icon(k, 19)}${t}</h2>${r}</div>`;
const times = (t) => new Date(t).toLocaleTimeString('zh-CN', { hour12: false });
export function top(s, u) {
  const count = list(s, 'overflow').length;
  return `<header><div class="wrap">
 <a class="logo" href="/#/development?category=prototype" title="返回可玩技术原型"><svg viewBox="0 0 36 32" width="33"><path fill="currentColor" d="M0 29 16 2h18l-4 7H20L8 29zm12 0 9-16h10l-4 7h-3l-5 9z"/></svg> FLORA <em>LAB</em></a>
 <div class="project"><small>EXP-038 <i>/</i> INVENTORY SYSTEM LAB</small><h1>通用背包与装备系统实验室</h1></div>
 <div class="flex controls">${select('mode', modes, s.mode, 'grid-2x2', '背包模式')}${select('theme', themes, u.theme, 'palette', 'UI 主题')}
 <div class="seg">${btn('play', '游戏', 'gamepad-2', u.dev ? '' : 'on')}${btn('dev', '研发', 'square-terminal', u.dev ? 'on' : '')}</div>
 ${ib('files', 'save', '存档与导入导出')}${ib('help', 'circle-help', '操作与技术说明')}
 <a class="back" href="/#/development?category=prototype">${icon('arrow-left', 15)}返回作品集</a></div></div></header>
 <nav class="wrap"><div class="navlist">${Object.entries(navs)
   .filter(([c]) => c !== 'overflow' || count || u.tab === c)
   .map(([c, [t, k]]) =>
     btn(
       'tab',
       t + (c === 'overflow' ? ' ' + count : ''),
       k,
       (u.tab === c ? 'active ' : '') + (c === 'overflow' ? 'warn' : ''),
       'data-tab="' + c + '"',
     ),
   )
   .join('')}</div>
 <div class="balance">${s.buffs
   .filter((b) => b.end > Date.now())
   .map(
     (b) => `<small class="good">${effects[b.kind]} +${b.amount} <i data-timer="${b.end}"></i></small>`,
   )
   .join('')}${icon('coins', 19)} ${money(s.coins)}</div></nav>
 ${s.job ? `<div class="progress wrap">${icon('hammer')}制作 ${esc(s.db[s.job.output].name)} <b data-timer="${s.job.end}"></b> · 材料已锁定，取消将原位退还 ${btn('cancel', '取消制作')}</div>` : ''}`;
}
function tile(s, u, a, extra = '', attrs = '') {
  const d = def(s, a);
  return `<button class="tile ${rarity(d)} ${u.id === a.id ? 'chosen' : ''} ${extra}" data-id="${a.id}" aria-label="${esc(d.name)} × ${a.qty}" ${attrs}>
 ${art(d, s.mode === 'grid' && a.r && !extra)}
 ${d.maxStack > 1 ? `<span class="qty">${a.qty}</span>` : ''}
 ${d.durability ? `<i class="wear" style="width:${(a.dur / d.durability) * 86}%"></i>` : ''}</button>`;
}
export function hero(s) {
  return `<div class="vitals">${[
    ['health', '生命', 'heart-pulse', stats(s).hp],
    ['food', '饱食', 'utensils', 100],
    ['water', '水分', 'droplet', 100],
  ]
    .map(
      ([k, t, ic, max]) =>
        `<div class="meter ${k}">${icon(ic)}${t}<span class="track"><i style="width:${(100 * s.hero[k]) / max}%"></i></span><b>${s.hero[k]} <small>/ ${max}</small></b></div>`,
    )
    .join('')}</div>`;
}
function equipment(s, u) {
  const slotsUI = slots.map((slot) => {
    const a = gear(s, slot);
    return `<div class="socket" data-slot="${slot}">${a ? tile(s, u, a, 'worn') : `<div class="empty">${icon('plus')}</div>`}<span>${slot}</span></div>`;
  });
  return `<section class="panel equipment">${head('user-round', '角色装备', btn('stats', '属性', 'activity', 'link'))}
 <div class="portrait"><div class="radar"></div><img alt="巡林员 · 原创角色立绘" class="operator" src="./art/operator.webp"><div class="rail">${slotsUI.slice(0, 5).join('')}</div><div class="rail">${slotsUI.slice(5).join('')}</div></div>
 ${hero(s)}</section>`;
}
function grid(s, u, c) {
  const [w, h] = box(s, c);
  return `<div class="grid" data-grid="${c}" style="--cols:${w};--rows:${h};aspect-ratio:${w}/${h}">${'<i></i>'.repeat(w * h)}
 ${list(s, c)
   .map((a) => {
     const [dw, dh] = size(s, a);
     return tile(
       s,
       u,
       a,
       '',
       `style="left:${(a.x / w) * 100}%;top:${(a.y / h) * 100}%;width:${(dw / w) * 100}%;height:${(dh / h) * 100}%;--ar:${dw / dh}"`,
     );
   })
   .join('')}</div>`;
}
const sortControls = (c) =>
  `<div class="group">${btn('sort', '自动整理', 'wand-sparkles', '', `data-c="${c}"`)}${ib('sortConfig', 'chevron-down', '排序与整理选项', `data-c="${c}"`)}</div>`;
function bag(s, u) {
  const m = metrics(s),
    p = stats(s),
    kg = weight(s);
  const filter = u.filter || '';
  return `<div class="middle"><section class="panel bag">
 ${head('backpack', '随身背包', `<div class="flex">${btn('filter', filter || '分类', 'list-filter', filter ? 'accent' : '')}${sortControls('bag')}</div>`)}
 <div class="capacity"><span>${icon('grid-3x3', 15)} ${s.mode === 'weight' ? '物品组' : '容量'} <b>${s.mode === 'weight' ? list(s, 'bag').length : m.occupied}</b> ${s.mode === 'weight' ? '' : '/ ' + (m.free + m.occupied)}</span>
 <div class="track"><i style="width:${s.mode === 'weight' ? (kg / p.load) * 100 : m.percent}%"></i></div>
 <span class="${kg > p.load ? 'warn' : ''}">${icon('weight', 16)} <b>${kg.toFixed(1)}</b> / ${p.load} kg</span></div>
 <div class="gridspace">${grid(s, u, 'bag')}</div>
 <div class="bagfoot"><span>${s.mode === 'weight' ? '负重率 ' + Math.round((kg / p.load) * 100) + '% · 移速 ' + p.speed + '%' : '空余 ' + m.free + ' 格　·　利用率 ' + m.percent + '%'}</span>
 ${btn('report', '整理分析', 'chart-no-axes-column', 'link')}</div>
 </section><section class="panel quick">
 <div class="flex"><h2>${icon('zap', 18)}快捷栏</h2><small>拖入绑定 · 右键解绑</small></div>
 <div class="bar">${s.bar
   .map((id, i) => {
     const a = find(s, id);
     return `<div class="hot" data-index="${i}">${a ? tile(s, { ...u, id: 0 }, a, 'bound') : btn('emptyKey', '', 'plus', 'empty', 'aria-label="绑定快捷键 ' + (i + 1) + '"')}<kbd>${i + 1}</kbd></div>`;
   })
   .join('')}</div></section></div>`;
}
function other(s, u) {
  const c = u.tab,
    locked = c === 'loot' && !has(s, 'map'),
    [w, h] = shape(s, c);
  return `<section class="panel other">${head(navs[c][1], containers[c], c === 'overflow' ? '' : sortControls(c))}
 <div class="otherbody">${locked ? `<p>${icon('lock')} 在随身背包中携带谷地手绘图后开启。</p>` : grid(s, u, c)}</div>
 <div class="otherfoot"><p>${c === 'overflow' ? '仅可取回 · ' + list(s, c).length + ' 组物品' : `${w} × ${h}　·　剩余 ${metrics(s, c).free} 格`}</p>
 <div class="flex">${c === 'store' ? btn('deposit', '一键存入', 'arrow-left') : ''}${btn('withdraw', '一键取出', 'arrow-right', '', locked ? 'disabled' : '')}</div></div></section>`;
}
function shop(s, u) {
  const stocks = list(s, 'shop');
  const shown = stocks.filter((a) => !u.shopCat || def(s, a).category === u.shopCat);
  return `<section class="panel other">${head('shopping-cart', '补给商店', select('shopCat', Object.fromEntries(['', ...categories].map((k) => [k, k || '全部分类'])), u.shopCat))}
 <div class="scrollList">${shown.map((a) => `<div class="product ${u.id === a.id ? 'selected' : ''}">${tile(s, u, a, 'productArt')}<button data-act="pick" data-pick="${a.id}"><b>${esc(def(s, a).name)}</b><span class="gold">${icon('coins', 14)} ${money(price(s, a, true))}　<small>库存 ${a.qty}</small></span></button>${btn('trade', '购买', '', '', 'data-buyid="' + a.id + '"')}</div>`).join('') || '<p>暂无库存</p>'}</div>
 <div class="otherfoot"><p>选择背包内的物品即可出售。回收基价为售价的 55%，按耐久折算。</p><div class="flex">${btn('buyMany', '批量购买', 'shopping-cart')}${btn('sellMany', '批量出售', 'coins')}</div></div></section>`;
}
function crafts(s, u) {
  return `<section class="panel other">${head('hammer', '制作工坊', '<small>仅使用背包材料</small>')}<div class="scrollList">${(
    s.recipes || u.recipes
  )
    .map((r) => {
      const d = s.db[r.output],
        locked = r.unlock && !has(s, r.unlock);
      return `<div class="recipe"><div class="flex"><div class="sample ${rarity(d)}">${art(d)}</div><b>${esc(d.name)} × ${r.count}</b><small>${r.seconds}s</small>${btn('craft', '制作', '', '', `data-type="${r.output}" ${s.job ? 'disabled' : ''}`)}</div><p>${Object.entries(
        r.inputs,
      )
        .map(([k, n]) => {
          const count = list(s, 'bag')
            .filter((a) => a.type === k)
            .reduce((sum, a) => sum + a.qty, 0);
          return `<span class="${count < n ? 'bad' : ''}">${esc(s.db[k].name)} ${count}/${n}</span>`;
        })
        .join(
          '　',
        )}</p>${r.unlock ? `<div class="${locked ? 'warn' : 'good'}">${locked ? '需要携带' : '已解锁 ·'} ${esc(s.db[r.unlock].name)}</div>` : ''}</div>`;
    })
    .join('')}</div></section>`;
}
export function info(s, a, compact = false) {
  const d = def(s, a),
    old = d.slot && gear(s, d.slot),
    e = d.useEffect;
  const attr = (item) => {
    const o = { ...def(s, item).attributes };
    for (const [k, v] of Object.entries(item.affix)) o[k] = (o[k] || 0) + v;
    return o;
  };
  const vals = attr(a),
    ref = old && old !== a ? attr(old) : {};
  const rows = [...new Set([...Object.keys(vals), ...Object.keys(ref)])]
    .map((k) => {
      const v = vals[k] || 0,
        delta = v - (ref[k] || 0);
      return `<div class="prop"><span>${labels[k]}</span><b>${v > 0 ? '+' : ''}${v}${unit(k)}</b>${old && old !== a && delta ? `<small class="${delta > 0 ? 'good' : 'bad'}">${delta > 0 ? '提升 +' : '降低 '}${delta}${unit(k)}</small>` : ''}</div>`;
    })
    .join('');
  return `<div class="info ${rarity(d)}">${compact ? '' : `<div class="showcase"><i></i>${art(d)}<small>${esc(d.id.toUpperCase())} · ${String(a.id).padStart(4, '0')}</small></div>`}
 <div class="name"><h3>${esc(d.name)}</h3><span>${d.rarity}</span></div>
 <div class="sub">${d.category}　/　${d.slot || '堆叠 ' + a.qty + ' / ' + d.maxStack}${a.bound ? '　·　绑定' : ''}</div>
 <p>${esc(d.description)}</p>
 <div class="facts"> <span>${icon('weight', 15)} ${+(d.weight * a.qty).toFixed(3)} kg</span><span>${icon('grid-2x2', 15)} ${size(s, a).join(' × ')}</span><span class="gold">${icon('coins', 15)} ${money(d.basePrice * a.qty)}</span></div>
 ${d.durability ? `<div class="meter">耐久<span class="track"><i style="width:${(100 * a.dur) / d.durability}%"></i></span><b>${a.dur} <small>/ ${d.durability}</small></b></div>` : ''}
 ${d.magazine ? `<div class="prop"><span>弹匣</span><b>${a.ammo} / ${d.magazine}</b></div>` : ''}
 ${e ? `<p class="good">${effects[e.kind]} ${['main', 'side'].includes(e.kind) ? '至满' : '+' + e.amount + unit(e.kind)} ${e.seconds ? '· ' + e.seconds + ' 秒' : ''}</p>` : ''}
 ${rows ? `<h4>${old && old !== a ? '对比 · ' + esc(def(s, old).name) : '装备属性'}</h4>${rows}` : ''}
 ${Object.entries(a.affix)
   .map(
     ([k, v]) =>
       `<div class="affix">${icon('sparkles', 14)}随机词条 · ${labels[k]} +${v}（已计入）</div>`,
   )
   .join('')}
 </div>`;
}
export function actions(s, u, a) {
  const d = def(s, a),
    bag = a.c === 'bag',
    worn = a.c === 'equip',
    trade = u.tab === 'shop';
  if (a.c === 'shop') return btn('trade', '购买 · ' + price(s, a, true), 'shopping-cart', 'primary');
  if (!bag && !worn)
    return (
      btn('transfer', '取回背包', 'backpack', 'primary') +
      (a.qty > 1 && a.c !== 'loot' && a.c !== 'overflow' ? btn('split', '拆分', 'copy') : '') +
      (s.mode === 'grid' && d.rotatable && ['store', 'ground'].includes(a.c)
        ? btn('rotate', '旋转', 'rotate-cw')
        : '')
    );
  return (
    (trade && bag ? btn('trade', '出售 · ' + price(s, a, false), 'coins', 'primary') : '') +
    (d.slot
      ? btn('use', worn ? '卸下装备' : '装备', 'shield', trade ? '' : 'primary')
      : d.useEffect
        ? btn('use', '使用', 'zap', trade ? '' : 'primary')
        : '') +
    (bag
      ? btn('transfer', '存入仓库', 'archive', !trade && !d.slot && !d.useEffect ? 'primary' : '')
      : '') +
    (bag && a.qty > 1 ? btn('split', '拆分', 'copy') : '') +
    (bag && d.rotatable && s.mode === 'grid' ? btn('rotate', '旋转', 'rotate-cw') : '') +
    btn('bind', '快捷栏', 'keyboard') +
    (bag ? btn('drop', '丢弃', 'arrow-down-to-line') : '')
  );
}
export function attributes(s) {
  const p = stats(s);
  return `${hero(s)}${Object.entries(p)
    .map(([k, v]) => `<div class="prop"><span>${labels[k]}</span><b>${v}${unit(k)}</b></div>`)
    .join(
      '',
    )}<p>负重 ${weight(s).toFixed(2)} kg · ${s.mode === 'weight' ? '负重实时影响移速与耐力消耗。' : '仅负重模式限制重量。'}</p>${s.buffs
    .filter((b) => b.end > Date.now())
    .map((b) => `<p class="good">${effects[b.kind]} +${b.amount} <b data-timer="${b.end}"></b></p>`)
    .join(
      '',
    )}${btn('exercise', '野外训练', 'activity')}<p>每次训练消耗 20 点生命、饱食与水分，并磨损装备、消耗已装填的弹药。</p>`;
}
export function analysis(s, report) {
  const m = metrics(s);
  return `<h4>背包空间 · ${m.percent}%</h4><p>已占 ${m.occupied} 格，剩余 ${m.free} 格。最大连续空区 ${m.rect}，共 ${m.largest} 格。${s.mode === 'weight' ? '此处按显示行统计，实际只限制重量。' : ''}</p>
 ${
   report
     ? `<h4>最近一次 · ${containers[report.c]} / ${sorts[report.sort]}</h4><p>${report.rotate ? '允许旋转' : '保留朝向'}　·　${report.ms} ms</p>
 ${['occupied', 'free', 'percent', 'rect'].map((k, i) => `<div class="prop"><span>${['占用', '空余', '利用率 %', '最大空区'][i]}</span>${report.before[k]} → ${report.after[k]}</div>`).join('')}`
     : '<p>执行自动整理后显示前后对比与耗时。</p>'
 }
 <p>First Fit 启发式整理，逐行寻找首个可放置区域，不保证全局最优。指定顺序无法排下时，回退到大件优先。</p>`;
}
function right(s, u) {
  const a = find(s, u.id);
  const tabs = ['物品详情', '角色属性', '容器配置'];
  return `<section class="panel inspector"><div class="tabs">${tabs.map((t, i) => btn('side', t, '', u.side === i ? 'active' : '', 'data-side="' + i + '"')).join('')}</div>
 <div class="inside">${
   u.side === 1
     ? attributes(s)
     : u.side === 2
       ? `<h4>${modes[s.mode]} · 容器尺寸</h4>${Object.entries(containers)
           .map(
             ([k, t]) =>
               `<div class="prop"><span>${t} · ${list(s, k).length} 组</span>${shape(s, k).join(' × ').replace('Infinity', '自动')}</div>`,
           )
           .join('')}${btn('limits', '调整容器', 'settings-2')} ${analysis(s, u.report)}`
       : a
         ? info(s, a) + `<div class="actions">${actions(s, u, a)}</div>`
         : '<p>选择物品查看详情与操作。</p>'
 }</div></section>`;
}
export function entries(s, u) {
  return (
    Object.values(s.db)
      .filter(
        (d) =>
          (!u.cat || d.category === u.cat) &&
          [d.id, d.name, ...d.tags].join(' ').toLowerCase().includes(u.q.toLowerCase()),
      )
      .map(
        (d) =>
          `<div class="product"><div class="sample ${rarity(d)}">${art(d)}</div><div><b>${esc(d.name)}</b><small>${d.category} · ${d.width}×${d.height}</small></div>${ib('spawn', 'plus', '生成物品', 'data-type="' + d.id + '"')}</div>`,
      )
      .join('') || '<p>无匹配物品</p>'
  );
}
function database(s, u) {
  return `<section class="panel database">${head('database', '物品数据库', '<small>' + Object.keys(s.db).length + ' 种</small>')}
 <div class="filters"><input id="query" type="search" placeholder="搜索名称、ID 或标签" value="${esc(u.q)}">${select('cat', Object.fromEntries(['', ...categories].map((k) => [k, k || '全部分类'])), u.cat)}</div><div id="entries" class="scrollList">${entries(s, u)}</div></section>`;
}
export function testsView(u) {
  return `<h4>自动化测试　${u.tests.filter((t) => t.ok).length} / ${u.tests.length}</h4>${btn('test', '运行测试', 'play')} ${btn('csv', '导出 CSV', 'file-down')}${u.tests.map((t) => `<p class="${t.ok ? 'good' : 'bad'}">${t.ok ? '✓' : '×'} ${esc(t.title)} ${esc(t.error)}</p>`).join('')}`;
}
function debug(s, u) {
  let ok = '一致性校验通过';
  try {
    validate(s);
  } catch (e) {
    ok = e.message;
  }
  return `<section class="panel debug">${head('square-terminal', '研发调试 · 单机沙盒', `<div class="flex">${btn('fill', '填充背包', 'boxes')}${btn('clear', '清空容器', 'trash-2')}${btn('reset', '恢复默认', 'refresh-cw')}</div>`)}
 <div class="debugcols"><div><h4>状态 · REV ${s.rev}</h4>
 <p>${s.items.length} 实例 / ${Object.keys(containers).length} 容器<br>随身 ${weight(s).toFixed(3)} kg · 背包与装备总价值 ${money(total(s, s.items.filter(accessible), 'basePrice'))}<br>${esc(u.saved)} · ${esc(ok)}</p>${attributes(s)}</div>
 <div><h4>操作事件 · 最近 60 条</h4>${u.events.map((e) => `<p class="${e.ok ? '' : 'bad'}"><small>${times(e.time)}</small> ${verbs[e.op]} ${esc(e.note)}<br>${e.ok ? '#' + e.rev + '　实例 Δ ' + e.delta + '　 金币 Δ ' + e.coins + '<br>' + esc(e.changes) : '事务已回滚'}</p>`).join('') || '<p>等待操作</p>'}</div>
 <div>${analysis(s, u.report)}</div><div>${testsView(u)}</div></div></section>`;
}
export function screen(s, u) {
  map = skins[u.theme] || {};
  return (
    top(s, u) +
    `<main class="wrap ${u.dev ? 'dev' : ''}">${u.dev ? database(s, u) : ''}
 ${u.tab === 'equip' ? equipment(s, u) : u.tab === 'shop' ? shop(s, u) : u.tab === 'work' ? crafts(s, u) : other(s, u)}
 ${bag(s, u)}${right(s, u)}</main>
 <footer class="wrap"><div class="legend">${[
   ['拖拽', '移动'],
   ['右键', '操作'],
   ['R', '旋转'],
   ['Shift + 点击', '转移'],
   ['Ctrl + 点击', '拆分'],
   ['1–8', '快捷使用'],
 ]
   .map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`)
   .join('')}</div>
 <span class="status">${icon('cloud-check', 16)}${esc(u.saved)}</span>${btn('help', '技术说明', 'book-open', 'link')}</footer>
 ${u.dev ? `<div class="wrap">${debug(s, u)}</div>` : ''}`
  );
}
