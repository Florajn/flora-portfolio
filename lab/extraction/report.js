import { sum, zones, summary } from './core.js';
export const $ = (id) => document.getElementById(id),
  money = (n) => Math.round(n).toLocaleString('en-US'),
  sign = (n) => (n > 0 ? '+' : '') + money(n),
  pct = (n) => (n * 100).toFixed(1) + '%',
  time = (n) => [Math.floor(n / 60), Math.floor(n % 60)].map((i) => ('0' + i).slice(-2)).join(':'),
  color = (n) => (n >= 0 ? 'pos' : 'neg'),
  esc = (s) =>
    String(s)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
export const table = (cols, rows) =>
  '<div class="tablewrap"><table><thead><tr>' +
  cols.map((t) => '<th>' + esc(t) + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows.map((row) => '<tr>' + row.map((s) => '<td>' + esc(s) + '</td>').join('') + '</tr>').join('') +
  '</tbody></table></div>';
export function combined(history, key) {
  const groups = {};
  for (const item of history) {
    const g = (groups[item[key]] ??= { n: 0, net: 0, exits: 0 });
    g.n += item.n;
    g.net += item.net;
    g.exits += item.n * item.success;
  }
  return Object.keys(groups).map((k) => [
    k,
    groups[k].n,
    sign(groups[k].net / groups[k].n),
    pct(groups[k].exits / groups[k].n),
  ]);
}
let chart1,
  chart2,
  version = 0;
export async function report(data, history) {
  const id = ++version,
    rows = data?.rows || [],
    a = summary(rows);
  $('csv').disabled = $('json').disabled = !a;
  $('dataset').textContent = data ? data.name : '';
  $('charts').hidden = !a;
  if (!a) {
    $('results').innerHTML =
      '<div class="empty">暂无结算数据　·　完成一局实战或运行自动实验后，这里会显示资金曲线和收益分布。</div>';
    $('observed').textContent = '尚无本机实测记录。完成实战或实验后，将在这里列出条件与结果。';
    $('details').innerHTML = '';
    return;
  }
  const last = rows.at(-1),
    m = [
      ['最近单局', sign(last.net)],
      ['平均净收益', sign(a.mean)],
      ['收益标准差', money(a.sd)],
      ['撤离率', pct(a.success)],
      ['阵亡率', pct(a.death)],
      ['破产率', pct(a.ruin)],
      ['平均搜索', a.search.toFixed(1) + ' s'],
    ];
  $('results').innerHTML =
    '<div class="metrics">' +
    m
      .map(([k, v], i) => `<span>${k}<b class="${i < 2 ? color([last.net, a.mean][i]) : ''}">${v}</b></span>`)
      .join('') +
    '</div>';
  $('observed').textContent =
    `${data.name} · ${a.n} 局。成功撤离 ${sum(rows, (t) => +(t.outcome === '撤离'))} 局，阵亡 ${sum(rows, (t) => +(t.outcome === '阵亡'))} 局，净收益合计 ${sign(a.net)} 币，平均每局 ${sign(a.mean)} 币，标准差 ${money(a.sd)} 币。${data.auto ? '起始种子 ' + data.seed + '，账户重置仅发生在破产后的下一局。' : '数据来自当前实战账户。'}`;
  const grouped = `<p class="hint">按本机最近 ${history.length} 条实战与实验记录汇总，按局数加权。不同配置可能混合，请用对比记录做控制变量分析。</p>`;
  $('details').innerHTML = `<details open><summary>区域变现收入 · 当前样本</summary>${table(
    ['区域', '带回总值', '每局均值', '收入占比'],
    zones.map((z) => {
      let v = sum(rows, (r) => r.zoneSales[z.id]);
      return [z.name, money(v), money(v / a.n), pct(v / (sum(rows, (t) => t.sold) || 1))];
    }),
  )}</details>
 <details><summary>装备方案与玩家策略收益</summary>${grouped}${table(['装备', '局数', '平均净收益', '撤离率'], combined(history, 'label'))}${table(['策略', '局数', '平均净收益', '撤离率'], combined(history, 'mode'))}</details>
 <details><summary>逐局清算 · 最近 100 局</summary>${table(
   ['序号', '结果', '货款', '装备回收', '投入', '额外费用', '净收益', '总资产'],
   rows
     .slice(-100)
     .reverse()
     .map((r, i) => [
       a.n - i,
       r.outcome,
       money(r.sold),
       money(r.recover),
       money(r.invest),
       r.fee,
       sign(r.net),
       money(r.after),
     ]),
 )}</details>`;
  const { init } = await import('./charts.min.js');
  if (id !== version) return;
  if (!chart1) {
    chart1 = init($('curve'));
    chart2 = init($('hist'));
    const watcher = new ResizeObserver(() => {
      if (!$('charts').hidden) {
        chart1.resize();
        chart2.resize();
      }
    });
    watcher.observe($('curve'));
    watcher.observe($('hist'));
  }
  const style = { color: '#98a09f', fontSize: 11, fontFamily: 'Consolas, monospace' };
  const opts = {
    animation: false,
    grid: { top: 24, left: 12, right: 21, bottom: 22, containLabel: true },
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#101412',
      borderColor: '#687462',
      textStyle: { color: '#edf5f0' },
    },
    yAxis: {
      type: 'value',
      scale: true,
      axisLabel: {
        ...style,
        formatter: (t) =>
          Math.abs(t) >= 1000000
            ? +(t / 1000000).toFixed(1) + 'M'
            : Math.abs(t) >= 1000
              ? +(t / 1000).toFixed(1) + 'k'
              : t,
      },
      splitLine: { lineStyle: { color: '#34393a' } },
    },
  };
  chart1.setOption(
    {
      ...opts,
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: ['局前', ...rows.map((r, i) => '第 ' + (i + 1) + ' 局')],
        axisLabel: { ...style, hideOverlap: true },
      },
      dataZoom: [{ type: 'inside', zoomOnMouseWheel: 'ctrl', moveOnMouseMove: true }],
      series: [
        {
          type: 'line',
          name: '总资产',
          showSymbol: a.n < 25,
          sampling: 'lttb',
          data: [rows[0].before, ...rows.map((r) => r.after)],
          color: '#c8ff00',
          areaStyle: { color: '#9bc70e20' },
        },
      ],
    },
    true,
  );
  const min = Math.min(...rows.map((t) => t.net)),
    max = Math.max(...rows.map((t) => t.net)),
    size = Math.max(1, Math.ceil((max - min + 1) / 10)),
    bins = Array(Math.floor((max - min) / size) + 1).fill(0);
  rows.forEach((r) => bins[Math.floor((r.net - min) / size)]++);
  chart2.setOption(
    {
      ...opts,
      xAxis: {
        type: 'category',
        data: bins.map((b, i) => String(min + i * size)),
        axisLabel: { ...style, formatter: (v) => (Math.abs(+v) > 999 ? +(v / 1000).toFixed(1) + 'k' : v) },
      },
      tooltip: {
        ...opts.tooltip,
        formatter: (a) => {
          const k = +a[0].name;
          return money(k) + ' 至 ' + money(k + size - 1) + ' 币<br>' + a[0].value + ' 局';
        },
      },
      yAxis: { ...opts.yAxis, scale: false, minInterval: 1 },
      series: [
        {
          type: 'bar',
          name: '局数',
          barMaxWidth: 54,
          data: bins.map((v, i) => ({
            value: v,
            itemStyle: { color: min + i * size < 0 ? '#ff856f' : '#c8ff00' },
          })),
        },
      ],
    },
    true,
  );
  chart1.resize();
  chart2.resize();
}
export function download(data, format) {
  let body = JSON.stringify(data);
  if (format === 'csv') {
    const rows = data.rows.map((r, i) => {
      const { zoneSales, items, ...flat } = r;
      return {
        round: i + 1,
        ...Object.fromEntries(
          Object.entries(flat).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : v]),
        ),
        ...Object.fromEntries(zones.map((z, j) => [z.name, zoneSales[j]])),
        items: items.join('、'),
        parameters: JSON.stringify(r.cfg || data.cfg),
      };
    });
    const quote = (v) => '"' + String(v).replaceAll('"', '""') + '"';
    body =
      '\ufeff' +
      [Object.keys(rows[0]), ...rows.map((t) => Object.values(t))]
        .map((row) => row.map(quote).join(','))
        .join('\r\n');
  }
  const url = URL.createObjectURL(
    new Blob([body], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' }),
  );
  const el = document.createElement('a');
  el.href = url;
  el.download = 'FLORALAB-' + Date.now() + '.' + format;
  el.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
export function storage(action, data) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('flora-extraction-v1', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('runs');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('runs', action === 'get' ? 'readonly' : 'readwrite'),
        store = tx.objectStore('runs');
      const cmd = action === 'get' ? store.get('last') : store.put(data, 'last');
      tx.oncomplete = () => {
        resolve(cmd.result);
        db.close();
      };
      tx.onabort = () => reject(tx.error);
    };
  });
}
