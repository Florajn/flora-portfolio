import { writeFileSync } from 'node:fs';
import { defaults, presets, kits, strategies, summary, sum, zones } from '../lab/extraction/core.js';
import { batch } from '../lab/extraction/model.js';

const csv = [
  [
    '装备',
    '策略',
    '随机种子',
    '初始资金',
    '局数',
    '装备投入',
    '撤离局数',
    '阵亡局数',
    '超时局数',
    '破产次数',
    '撤离率',
    '阵亡率',
    '破产率',
    '平均耗时(秒)',
    '平均搜索(秒)',
    '平均净收益',
    '收益标准差',
    '净收益合计',
    ...zones.map((t) => t.name + '平均变现'),
  ],
];
const n = 10000,
  seed = 202612;
const pct = (x) => (x * 100).toFixed(2) + '%';
for (const [i, sel] of presets.entries()) {
  for (const [policy, mode] of strategies.entries()) {
    const label = kits[i];
    const rows = batch({ cfg: defaults, n, sel, label, seed, policy });
    const { mean, net, sd, success, death, ruin, search } = summary(rows);
    const count = (k) => rows.filter((r) => r.outcome === k).length;
    csv.push([
      label,
      mode,
      seed,
      defaults.fund,
      n,
      rows[0].invest,
      count('撤离'),
      count('阵亡'),
      count('超时'),
      sum(rows, (r) => r.bankrupt),
      pct(success),
      pct(death),
      pct(ruin),
      (sum(rows, (r) => r.seconds) / n).toFixed(2),
      search.toFixed(2),
      mean.toFixed(2),
      sd.toFixed(2),
      net,
      ...zones.map((z) => (sum(rows, (r) => r.zoneSales[z.id]) / n).toFixed(2)),
    ]);
  }
}
const result = csv.map((row) => row.join(',')).join('\r\n') + '\r\n';
writeFileSync(new URL('../lab/extraction/benchmark.csv', import.meta.url), '\ufeff' + result);
console.log(result);
