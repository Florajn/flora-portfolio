import { modal } from './panels.js';
import { esc, $ } from './ui.js';

// Case-specific UI actions are only active in clean preview. They use the same
// editable properties and history as the inspector, including after JSON import.
export function playButton(d, n, change, notice) {
  const by = (k) => d.nodes.find((t) => t.id === k);
  const number = (k) => Number((by(k)?.text || '0').replace(/[^0-9]/g, '')) || 0;
  const amount = (k, delta) => {
    const node = by(k);
    if (node) node.text = Math.max(0, number(k) + delta).toLocaleString('en-US');
  };
  const set = (k, text) => {
    const node = by(k);
    if (node) node.text = text;
  };
  function panel(title, copy, label, action) {
    modal(
      esc(title),
      '<p>' +
        esc(copy) +
        '</p>' +
        (label ? '<button class="primary" id="demoAction">' + esc(label) + '</button>' : ''),
    );
    if (label)
      $('demoAction').onclick = () => {
        $('dialog').close();
        if (action) change(title, action);
      };
  }
  const id = n.id;
  if (d.caseId === 0 && ['prompt', 'key0', 'key1', 'key2', 'key3'].includes(id)) {
    const descriptions = {
      prompt: '扫描完成，已标记最近的目标',
      key0: '脉冲扫描，更新目标距离',
      key1: '快速推进，消耗 10 点护甲',
      key2: '脉冲射击，消耗 3 发弹药',
      key3: '护盾充能，恢复 25 点护甲',
    };
    change(descriptions[id], () => {
      const shield = by('armor');
      if (id === 'key2') {
        set('ammo', String(Math.max(0, number('ammo') - 3)).padStart(2, '0'));
      } else if (id === 'key3' || id === 'key1') {
        if (shield) {
          shield.value = Math.max(0, Math.min(100, shield.value + (id === 'key1' ? -10 : 25)));
          shield.text = String(shield.value);
        }
      } else set('quest', '目标已标记');
      if (['prompt', 'key0', 'key1'].includes(id))
        set('pin', Math.max(0, number('pin') - (id === 'key1' ? 30 : 8)) + ' m');
    });
    notice(descriptions[id]);
    return;
  }
  if (d.caseId === 1) {
    const bag = by('bag'),
      coins = number('res0');
    if (id === 'store' && bag)
      return panel(
        '麦穗湾商店',
        '木材包 · 120 金币。当前金币 ' + coins,
        coins >= 120 ? '购买木材包' : '余额不足',
        coins >= 120
          ? () => {
              amount('res0', -120);
              bag.value++;
              notice('木材包已放入背包');
            }
          : null,
      );
    if (id === 'bag')
      return panel(
        '背包',
        '木材包 × ' + n.value + '　｜　已建造花圃 × ' + (by('build')?.value || 0),
        '返回农场',
      );
    if (id === 'build' && bag)
      return panel(
        '建造花圃',
        '每座花圃消耗 1 个木材包。当前持有 ' + bag.value + ' 个。',
        bag.value ? '建造' : '请先到商店购买木材包',
        bag.value
          ? () => {
              bag.value--;
              n.value++;
              notice('已建造花圃 × ' + n.value);
            }
          : null,
      );
    if (id === 'nav0')
      return panel('家园订单', [by('task1')?.text, by('task2')?.text].join('　'), '返回家园');
    if (id === 'nav1')
      return panel(
        '农场图鉴',
        '番茄 · 种植后可以交付订单。鸡蛋 · 在鸡舍收集。木材包 · 用于建造花圃。',
        '收起图鉴',
      );
    if (id === 'nav2')
      return panel('邻里互助', '给邻居浇水，获得 30 金币。已帮助 ' + n.value + ' 次。', '去浇水', () => {
        amount('res0', 30);
        n.value++;
      });
  }
  if (d.caseId === 3) {
    if (id === 'start')
      return panel(
        '月球航线 · ' + n.text,
        '点击结算来测试过关后的关卡与星星数值变化。',
        '模拟通关　+50 ★',
        () => {
          n.text = '第  ' + (number('start') + 1) + '  关';
          n.value++;
          amount('stars', 50);
        },
      );
    if (id === 'daily') {
      const canClaim = (by('start')?.value || 0) > 0 && !n.value;
      return panel(
        '每日任务',
        '完成一次关卡结算，获得 100 颗星星。',
        canClaim ? '领取 100 ★' : n.value ? '已领取' : '返回闯关',
        canClaim
          ? () => {
              n.value = 1;
              amount('stars', 100);
            }
          : null,
      );
    }
    if (id === 'rank')
      return panel(
        '本地排行榜',
        '1　当前玩家　' +
          (by('level')?.text || '') +
          '　·　' +
          number('stars') +
          ' ★　·　通关 ' +
          (by('start')?.value || 0) +
          ' 次',
        '返回',
      );
  }
  change('触发按钮 · ' + n.name, () => n.value++);
  notice(n.name + ' · 已触发 ' + n.value + ' 次');
}
