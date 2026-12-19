import { makeNode } from './layout.js';
export const cases = ['科幻射击 HUD', '卡通模拟经营', '活动奖励界面', '竖屏休闲游戏'];
export const art = ['frost', 'farm', 'astra', 'bunny'];
export const artPath = (i) => new URL('./' + art[i] + '.webp', import.meta.url).href;
export const defaults = ['hp', 'build', 'claim', 'start'];
// 720 / 1920 is the smallest Fit scale in the landscape designs.
// 120 reference units give a 45 logical pixel target at that scale (DPR 1).
export function orientationPreset(model, locked = new Set()) {
  const d = structuredClone(model);
  d.mode = 2;
  d.policy = 1;
  d.fit = 3;
  for (const n of d.nodes) {
    if (locked.has(n.id) || n.locked) continue;
    if (n.kind === 'Button') {
      n.w = Math.max(n.w, 120);
      n.h = Math.max(n.h, 120);
    }
    if (n.kind === 'Horizontal Layout') {
      const row = d.nodes.filter((child) => child.parent === n.id && !child.hidden);
      if (row.some((child) => child.kind === 'Button')) {
        const width = row.reduce(
          (sum, child) => sum + Math.max(child.w, 120) + child.margin[0] + child.margin[2],
          0,
        );
        n.w = Math.max(n.w, width + (row.length - 1) * n.gap + n.padding[0] + n.padding[2]);
        n.h = Math.max(n.h, 120 + n.padding[1] + n.padding[3]);
      }
    }
  }
  return d;
}
export function example(caseId = 0) {
  const [w, h] = caseId === 3 ? [1080, 1920] : [1920, 1080];
  const nodes = [];
  function add(id, name, kind, x, y, w, h, ax, ay, skin = '', text = '', etc = {}) {
    const n = makeNode(id, kind, name, x, y, w, h, ax, ay, { skin, text, ...etc });
    nodes.push(n);
    return n;
  }
  if (caseId === 0) {
    add('status', '玩家状态', 'Panel', 64, -64, 420, 124, 0, 1, 'group');
    add('hp', '生命值', 'Progress Bar', 0, 0, 420, 66, 0, 1, 'hp', '100', {
      parent: 'status',
      value: 100,
      fill: '#f6fbff',
      size: 48,
      icon: 'heart-pulse',
    });
    add('armor', '护甲值', 'Progress Bar', 0, 0, 420, 50, 0, 0, 'armor', '75', {
      parent: 'status',
      value: 75,
      fill: '#45e7ff',
      size: 34,
      icon: 'shield',
    });
    add('ammo', '弹药数量', 'Panel', -64, -62, 334, 132, 1, 1, 'ammo', '30', { size: 80, icon: 'shell' });
    add('map', '战术小地图', 'Image', 62, 60, 272, 272, 0, 0, 'map', '', { aspect: 1, icon: 'map' });
    add('compass', '方向罗盘', 'Panel', 0, 48, 680, 78, 0.5, 0, 'compass', '', { icon: 'compass' });
    add('target', '瞄准准星', 'Image', 0, 0, 76, 76, 0.5, 0.5, 'aim', '', { aspect: 1, icon: 'crosshair' });
    add('quest', '任务提示', 'Panel', -60, 64, 399, 112, 1, 0, 'quest', '抵达前哨站', {
      size: 35,
      icon: 'flag',
      fill: '#ffaf45',
    });
    add('pin', '目标距离', 'Text', 245, -131, 116, 108, 0.5, 0.5, 'pin', '124 m', {
      size: 26,
      icon: 'locate',
    });
    add('prompt', '交互提示', 'Button', 0, 157, 236, 78, 0.5, 0.5, 'prompt', '扫描区域', {
      size: 27,
      icon: 'scan-line',
    });
    add('skills', '技能栏', 'Horizontal Layout', 0, -58, 445, 108, 0.5, 1, 'group', '', { gap: 19 });
    ['scan', 'wind', 'zap', 'hexagon'].forEach((icon, i) =>
      add('key' + i, ['扫描', '疾行', '脉冲', '护盾'][i], 'Button', 0, 0, 97, 108, 0, 0, 'skill', 'QEXC'[i], {
        parent: 'skills',
        icon,
        fill: i === 2 ? '#ffae3c' : '#f5fdff',
        size: 23,
      }),
    );
  }
  if (caseId === 1) {
    add('logo', '农场等级', 'Panel', 56, 45, 306, 104, 0, 0, 'farm', '麦穗湾  Lv.8', {
      icon: 'wheat',
      size: 35,
    });
    add('resources', '资源栏', 'Horizontal Layout', -60, 50, 788, 90, 1, 0, 'group', '', { gap: 19 });
    ['金币', '钻石', '体力'].forEach((name, i) =>
      add('res' + i, name, 'Panel', 0, 0, 250, 90, 0, 0, 'farm', ['12,580', '360', '86 / 100'][i], {
        icon: ['coins', 'gem', 'zap'][i],
        parent: 'resources',
        size: 35,
      }),
    );
    add('tasks', '任务列表', 'Vertical Layout', 48, -44, 330, 280, 0, 0.5, 'paper', '', {
      padding: [20, 22, 20, 20],
      gap: 10,
    });
    ['今日订单', '收获番茄   3/6', '收集鸡蛋   5/5'].forEach((t, i) =>
      add('task' + i, t, 'Text', 0, 0, 290, 70, 0, 0, 'ink', t, {
        parent: 'tasks',
        size: i === 0 ? 37 : 30,
        color: '#774226',
      }),
    );
    add('store', '商店', 'Button', -52, -98, 202, 108, 1, 0.5, 'farm', '商店', { icon: 'store', size: 36 });
    add('bag', '背包', 'Button', -52, 48, 202, 108, 1, 0.5, 'farm', '背包', { icon: 'backpack', size: 36 });
    add('build', '建造按钮', 'Button', -60, -63, 286, 116, 1, 1, 'farm', '建 造', {
      icon: 'hammer',
      fill: '#ffd44b',
      size: 45,
    });
    add('nav', '底部导航栏', 'Horizontal Layout', 0, -52, 714, 97, 0.5, 1, 'group', '', { gap: 12 });
    ['家园', '图鉴', '好友'].forEach((t, i) =>
      add('nav' + i, t, 'Button', 0, 0, 230, 97, 0, 0, 'farm', t, {
        parent: 'nav',
        icon: ['house', 'book-open', 'users'][i],
        size: 34,
      }),
    );
  }
  if (caseId === 2) {
    add('title', '活动标题', 'Text', -626, 88, 820, 107, 1, 0, 'star', '星轨祈愿', {
      px: 0.5,
      color: '#ffedc4',
      size: 91,
    });
    add('timer', '活动倒计时', 'Text', -626, 201, 590, 55, 1, 0, 'timer', '剩余  06 天  18:24:09', {
      px: 0.5,
      color: '#f4dcaf',
      size: 31,
    });
    add('awards', '奖励列表', 'Scroll View', -145, 309, 962, 409, 1, 0, 'scroll');
    add('grid', '奖励网格', 'Grid', 0, 0, 942, 840, 0, 0, 'group', '', {
      bx: 1,
      r: 20,
      parent: 'awards',
      cols: 5,
      gap: 18,
    });
    [
      'gem',
      'coins',
      'flame',
      'crown',
      'gift',
      'moon',
      'orbit',
      'sun',
      'star',
      'sparkles',
      'gem',
      'flashlight',
      'focus',
      'leaf',
      'gift',
      'shell',
      'crown',
      'coins',
      'sun',
      'orbit',
    ].forEach((icon, i) =>
      add(
        'gem' + i,
        '奖励 ' + (i + 1),
        'Panel',
        0,
        0,
        160,
        193,
        0,
        0,
        'gem',
        '× ' + [30, 600, 5, 1, 8][i % 5],
        {
          icon,
          size: 28,
          parent: 'grid',
          fill: ['#78ddff', '#ffdc90', '#fb9e99', '#cea5ff', '#efffc3'][i % 5],
        },
      ),
    );
    add('progress', '活动进度', 'Progress Bar', -625, -269, 921, 52, 1, 1, 'meter', '星轨进度     60 / 100', {
      px: 0.5,
      value: 60,
      fill: '#fbd594',
      size: 26,
    });
    add('claim', '领取奖励', 'Button', -625, -97, 490, 115, 1, 1, 'gold', '领 取 奖 励', {
      px: 0.5,
      color: '#48295a',
      size: 42,
    });
    add('close', '关闭按钮', 'Button', -50, 49, 88, 88, 1, 0, 'close', '', { icon: 'x' });
  }
  if (caseId === 3) {
    add('level', '玩家等级', 'Panel', 48, 67, 280, 104, 0, 0, 'bubble', 'Lv. 16', {
      size: 45,
      icon: 'smile',
    });
    add('stars', '游戏资源', 'Panel', 0, 67, 308, 104, 0.5, 0, 'bubble', '2,350', { size: 45, icon: 'star' });
    add('gear', '设置', 'Button', -49, 64, 112, 112, 1, 0, 'bubble', '', { icon: 'settings' });
    add('daily', '每日任务', 'Button', 48, 250, 266, 107, 0, 0, 'bubble', '每日任务', {
      size: 34,
      icon: 'gift',
    });
    add('rank', '排行榜', 'Button', -48, 250, 248, 107, 1, 0, 'bubble', '排行榜', {
      size: 34,
      icon: 'trophy',
    });
    add('start', '关卡入口', 'Button', 0, -441, 646, 169, 0.5, 1, 'bubble', '第  28  关', {
      size: 72,
      icon: 'play',
      fill: '#ffda56',
    });
    add('nav', '底部导航', 'Horizontal Layout', 0, -102, 856, 142, 0.5, 1, 'group', '', { gap: 35 });
    ['装扮', '冒险', '图鉴'].forEach((t, i) =>
      add('nv' + i, t, 'Button', 0, 0, 262, 142, 0, 0, 'bubble', t, {
        parent: 'nav',
        icon: ['shirt', 'rocket', 'book'][i],
        size: 42,
      }),
    );
    add('popup', '设置弹窗', 'Panel', 0, 0, 840, 720, 0.5, 0.5, 'bubble', '', {
      hidden: true,
      overlap: true,
    });
    add('title', '弹窗标题', 'Text', 0, 86, 300, 98, 0.5, 0, '', '设 置', {
      size: 62,
      color: '#28205f',
      parent: 'popup',
    });
    add('music', '背景音乐', 'Toggle', 0, -58, 606, 100, 0.5, 0.5, '', '背景音乐', {
      parent: 'popup',
      size: 46,
      color: '#28205f',
    });
    add('volume', '音量', 'Slider', 0, 65, 596, 78, 0.5, 0.5, '', '', { parent: 'popup', fill: '#8976ff' });
    add('done', '完成设置', 'Button', 0, -70, 400, 116, 0.5, 1, 'bubble', '完成', {
      parent: 'popup',
      fill: '#ffda56',
      size: 46,
      important: false,
    });
  }
  return {
    version: 1,
    caseId,
    nodes,
    w,
    h,
    rw: w,
    rh: h,
    dpr: 1,
    dpi: 0,
    policy: 1,
    fit: caseId === 2 ? 3 : 2,
    match: 0.5,
    mode: 2,
    device: 0,
    insets: [0, 0, 0, 0],
    images: {},
    pairs: [],
  };
}
