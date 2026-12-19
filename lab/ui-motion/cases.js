import { copy } from './tween.js';
export const catalog = [
  ['按钮交互', 'MousePointerClick', '点击按钮'],
  ['弹窗进出', 'PanelsTopLeft', '打开弹窗'],
  ['金币飞入', 'Coins', '领取金币'],
  ['宝箱开启', 'PackageOpen', '开启宝箱'],
  ['抽奖揭晓', 'GalleryHorizontalEnd', '揭晓奖励'],
  ['任务完成', 'ListChecks', '完成任务'],
  ['经验升级', 'TrendingUp', '获得经验'],
  ['受击反馈', 'HeartPulse', '承受攻击'],
  ['页面切换', 'PanelsLeftBottom', '切换页面'],
  ['物品入包', 'Backpack', '拾取物品'],
  ['技能冷却', 'Timer', '释放技能'],
  ['战斗结算', 'Trophy', '查看结算'],
];
export const sounds = [
  '按钮点击',
  '页面打开',
  '页面关闭',
  '奖励获得',
  '金币飞入',
  '宝箱开启',
  '等级提升',
  '错误提示',
];
export const types = ['星星', '金币', '光点', '烟雾', '光环', '闪光', '彩带', '拖尾', '稀有度光柱'];
export const defaults = {
  count: 54,
  rate: 186,
  life: 1.12,
  speed: 220,
  gravity: 125,
  spread: 270,
  color: '#c0ff49',
  size: 5,
  alpha: 0.93,
  blend: 'lighter',
  type: 0,
  pool: true,
};
const sound = (t, sound) => ({ t, kind: 'audio', sound, target: 0, amount: 0 });
const burst = (t, target = 0) => ({ t, kind: 'burst', target, amount: 1, sound: 3 });
const K = (...items) => items.map(([t, v]) => ({ t, v }));
const obj = (name, icon, duration, tracks, delay = 0, ease = 'Cubic Bezier') => ({
  name,
  icon,
  duration,
  delay,
  ease,
  points: [0.22, 0.84, 0.32, 1],
  hidden: false,
  tracks,
});
const scale = (...pairs) => ({ sx: K(...pairs), sy: K(...pairs) });
const fade = (time = 0.32) => ({ opacity: K([0, 0], [time, 1]) });
const rules = [
  ['Normal', 'enter', 'Hover'],
  ['Hover', 'leave', 'Normal'],
  ['Hover', 'down', 'Pressed'],
  ['Normal', 'down', 'Pressed'],
  ['Pressed', 'leave', 'Normal'],
  ['Pressed', 'release', 'Hover'],
  ['Pressed', 'click', 'Selected'],
  ['Selected', 'click', 'Normal'],
  ['Normal', 'click', 'Selected'],
  ['Hover', 'click', 'Selected'],
  ['Disabled', 'enable', 'Normal'],
  ['Closed', 'open', 'Opening'],
  ['Opening', 'finish', 'Opened'],
  ['Opening', 'close', 'Closing'],
  ['Opened', 'close', 'Closing'],
  ['Closing', 'open', 'Opening'],
  ['Closing', 'finish', 'Closed'],
].map(([from, on, to]) => ({ from, on, to }));
export function make(id) {
  const p = {
    id,
    seq: { mode: 'Parallel', delay: 0, stagger: 0.18, loop: false, yoyo: false, repeat: 0, rate: 1 },
    particles: { ...defaults },
    audio: { enabled: true, volume: 0.28, pitch: 1, delay: 0 },
    state: { rules: copy(rules), duration: 0.14, ease: 'Back', disabled: false },
    options: { coins: 18, bend: 140, batches: 3 },
    events: [],
    objects: [],
  };
  const def = (objects, events, type = 0, color = '#baff35') => {
    p.objects = objects;
    p.events = events;
    Object.assign(p.particles, { type, color });
  };
  switch (id) {
    case 0:
      def(
        [
          obj(
            '操作按钮',
            'MousePointerClick',
            0.82,
            {
              ...scale([0, 1], [0.11, 0.87], [0.42, 1.1], [0.75, 1]),
              y: K([0, 0], [0.11, 8], [0.42, -4], [0.75, 0]),
              color: K([0, '#baff35'], [0.18, '#f5ffdf'], [0.62, '#baff35']),
              glow: K([0, 0.3], [0.2, 1.3], [0.7, 0.3]),
            },
            0,
            'Back',
          ),
          obj(
            '扩散光圈',
            'Radio',
            0.65,
            { ...scale([0, 0.8], [0.65, 1.6]), opacity: K([0, 0], [0.1, 0.7], [0.64, 0]) },
            0.08,
          ),
        ],
        [sound(0.02, 0), burst(0.16)],
        2,
      );
      break;
    case 1:
      def(
        [
          obj('背景遮罩', 'Layers', 0.62, { opacity: K([0, 0], [0.42, 0.86]), blur: K([0, 0], [0.55, 8]) }),
          obj(
            '确认弹窗',
            'PanelsTopLeft',
            0.8,
            { ...scale([0, 0.64], [0.72, 1]), y: K([0, 145], [0.66, 0]), ...fade() },
            0.07,
            'Back',
          ),
        ],
        [sound(0, 1), burst(0.49, 1)],
        2,
      );
      break;
    case 2:
      def(
        [
          obj(
            '金币轨迹',
            'Coins',
            1.76,
            { value: K([0, 0], [1.76, 1]), glow: K([0, 0.6], [1.6, 1]) },
            0,
            'Linear',
          ),
          obj('资源栏', 'Box', 2, {
            value: K([0, 1260]),
            ...scale([0, 1], [0.72, 1], [0.9, 1.08], [1.07, 1], [1.6, 1.09], [1.88, 1]),
          }),
        ],
        [sound(0, 3), sound(0.72, 4), sound(1.12, 4), sound(1.48, 4), burst(1.68, 1)],
        1,
        '#ffca58',
      );
      break;
    case 3:
      def(
        [
          obj('宝箱主体', 'Box', 2.5, {
            y: K([0, 0], [0.3, -16], [0.54, 0], [0.75, 38], [1.1, 28], [2.5, 28]),
            rotation: K([0, 0], [0.12, -4], [0.23, 4], [0.35, -3], [0.46, 3], [0.54, 0]),
            ...scale([0, 1], [0.48, 0.96], [0.65, 1.06], [0.96, 1]),
            glow: K([0, 0.34], [0.5, 1.3], [1.1, 0.35]),
          }),
          obj(
            '宝箱上盖',
            'Cuboid',
            1.3,
            {
              y: K([0, 0], [0.52, 0], [0.96, -217], [1.3, -246]),
              rotation: K([0, 0], [0.55, 0], [1.3, 13]),
              opacity: K([0, 1], [0.66, 1], [1.18, 0]),
            },
            0,
            'Quad',
          ),
          obj(
            '稀有度光柱',
            'Zap',
            1.98,
            {
              ...scale([0, 0.24], [0.37, 1.1], [0.88, 0.92], [1.98, 0.83]),
              opacity: K([0, 0], [0.22, 0.98], [1.05, 0.65], [1.98, 0.21]),
            },
            0.52,
          ),
          obj(
            '奖励晶核',
            'Gem',
            1.68,
            {
              ...fade(),
              ...scale([0, 0.18], [0.66, 1]),
              y: K([0, 0], [0.6, -124], [1.68, -117]),
              rotation: K([0, -26], [0.65, 0]),
            },
            0.82,
            'Back',
          ),
          obj(
            '星芒粒子',
            'Sparkles',
            1.95,
            {
              power: K([0, 0.8], [0.22, 1.4], [0.8, 1], [1.95, 0.64]),
              glow: K([0, 0.44], [0.45, 1], [1.5, 0.4]),
            },
            0.55,
          ),
        ],
        [sound(0.02, 0), sound(0.49, 5), burst(0.56, 4), sound(0.92, 3), burst(1.06, 3)],
      );
      break;
    case 4:
      def(
        [0, 1, 2].map((i) =>
          obj(
            '奖励卡 0' + (i + 1),
            'GalleryHorizontalEnd',
            1.26,
            {
              sx: K([0, 1], [0.36, 0], [0.78, 1]),
              value: K([0, 0], [0.35, 0], [0.36, 1]),
              y: K([0, 0], [0.58, -28], [1.18, 0]),
              glow: K([0, 0], [0.45, 1], [1.2, 0.55]),
              color: K([0, ['#63daff', '#c29cff', '#ffcf60'][i]]),
            },
            i * 0.34,
            'Sine',
          ),
        ),
        [
          sound(0, 0),
          sound(0.36, 3),
          burst(0.41),
          sound(0.7, 3),
          burst(0.75, 1),
          sound(1.04, 3),
          burst(1.09, 2),
        ],
        5,
        '#ffda87',
      );
      break;
    case 5:
      def(
        [
          obj('任务标题', 'ListChecks', 2.7, {
            x: K([0, -137], [0.45, 0], [2.2, 0], [2.7, 190]),
            opacity: K([0, 0.67], [0.36, 1], [2.24, 1], [2.7, 0]),
          }),
          obj(
            '完成印章',
            'CircleCheck',
            2.1,
            { ...scale([0, 1.8], [0.48, 1]), opacity: K([0, 0], [0.21, 1], [1.8, 1], [2.1, 0]) },
            0.38,
            'Bounce',
          ),
          obj(
            '奖励面板',
            'Gift',
            1.86,
            { mask: K([0, 0], [0.54, 1], [1.48, 1], [1.86, 0]), y: K([0, -55], [0.51, 0]) },
            0.78,
          ),
        ],
        [sound(0, 1), sound(0.42, 3), burst(0.51, 1), sound(2.35, 2)],
        6,
      );
      break;
    case 6:
      def(
        [
          obj(
            '经验进度',
            'TrendingUp',
            2.2,
            {
              fill: K([0, 0.24], [1.19, 1], [1.2, 0], [2.18, 0.37]),
              value: K([0, 24], [1.19, 100], [1.2, 0], [2.18, 37]),
            },
            0,
            'Sine',
          ),
          obj('等级徽章', 'Star', 2.2, {
            value: K([0, 17], [1.19, 17], [1.2, 18]),
            ...scale([0, 1], [1.16, 1], [1.4, 1.36], [1.86, 1]),
          }),
          obj('升级标题', 'Zap', 1, { ...fade(), y: K([0, 42], [0.61, 0]) }, 1.2, 'Elastic'),
        ],
        [sound(0, 0), sound(1.2, 6), burst(1.21, 1)],
        0,
        '#bfff44',
      );
      break;
    case 7:
      def(
        [
          obj('即时生命', 'HeartPulse', 1.6, {
            fill: K([0, 0.86], [0.12, 0.17]),
            value: K([0, 860], [0.12, 170]),
            x: K([0, 0], [0.06, -14], [0.12, 12], [0.17, -6], [0.27, 0]),
            color: K([0, '#baff35'], [0.1, '#ff5266']),
          }),
          obj('延迟血条', 'Activity', 1.12, { fill: K([0, 0.86], [0.96, 0.17]) }, 0.33),
          obj('受击提示', 'Zap', 1.55, {
            opacity: K([0, 0], [0.05, 1], [0.24, 0.32], [0.72, 0.86], [1.55, 0.6]),
            color: K([0, '#ff4562']),
          }),
        ],
        [sound(0.01, 7), burst(0.08)],
        7,
        '#ff5266',
      );
      break;
    case 8:
      def(
        [
          obj('行动地图', 'PanelsLeftBottom', 0.85, {
            x: K([0, 0], [0.78, -376]),
            opacity: K([0, 1], [0.71, 0]),
          }),
          obj(
            '档案面板',
            'PanelsTopLeft',
            0.94,
            { x: K([0, 388], [0.85, 0]), ...fade(0.71), mask: K([0, 0], [0.84, 1]) },
            0.17,
          ),
          obj('前景标题', 'Star', 0.65, { ...fade(0.48), x: K([0, 68], [0.61, 0]) }, 0.54),
        ],
        [sound(0, 2), sound(0.27, 1)],
        2,
      );
      break;
    case 9:
      def(
        [
          obj(
            '拾取晶核',
            'Gem',
            1.28,
            {
              x: K([0, -176], [0.25, -176], [1.23, 152]),
              y: K([0, 38], [0.58, -116], [1.23, 26]),
              ...scale([0, 1], [0.38, 1.23], [1.23, 0.48]),
              rotation: K([0, -12], [1.23, 360]),
            },
            0,
            'Ease In Out',
          ),
          obj('背包格子', 'Backpack', 1.9, {
            glow: K([0, 0], [1.13, 0], [1.28, 1.36], [1.86, 0.54]),
            ...scale([0, 1], [1.16, 1], [1.28, 1.17], [1.52, 1]),
          }),
        ],
        [sound(0.01, 0), sound(1.19, 3), burst(1.23, 1)],
        7,
      );
      break;
    case 10:
      def(
        [
          obj('技能徽章', 'Zap', 3.4, {
            ...scale([0, 1], [0.11, 0.78], [0.31, 1], [3, 1], [3.16, 1.17], [3.4, 1]),
            glow: K([0, 1], [0.23, 0.2], [2.97, 0.2], [3.07, 1.65], [3.38, 0.63]),
          }),
          obj(
            '冷却遮罩',
            'Timer',
            3,
            { fill: K([0, 0], [0.05, 1], [3, 0]), value: K([0, 3], [0.05, 3], [3, 0]) },
            0,
            'Linear',
          ),
        ],
        [sound(0, 0), burst(0.1), sound(3, 6), burst(3.03)],
        5,
      );
      break;
    case 11:
      def(
        [
          obj('胜利标题', 'Trophy', 0.62, { ...scale([0, 1.65], [0.6, 1]), ...fade() }, 0, 'Back'),
          ...[0, 1, 2].map((i) =>
            obj(
              '星级 0' + (i + 1),
              'Star',
              0.58,
              { ...fade(0.19), ...scale([0, 0.14], [0.46, 1]) },
              0.46 + i * 0.22,
              'Back',
            ),
          ),
          obj('结算分数', 'Activity', 1.35, { value: K([0, 0], [1.34, 98560]), ...fade() }, 0.65),
          obj('结算奖励', 'Gift', 0.58, { ...fade(), y: K([0, 30], [0.52, 0]) }, 1.49),
          ...[0, 1].map((i) =>
            obj(
              i ? '继续' : '回顾',
              'MousePointerClick',
              0.45,
              { ...fade(), y: K([0, 32], [0.45, 0]) },
              1.98 + i * 0.24,
            ),
          ),
        ],
        [sound(0, 6), sound(0.57, 4), sound(0.81, 4), sound(1.02, 4), burst(1.1, 2), sound(1.5, 3)],
        6,
        '#ffd563',
      );
      break;
  }
  return p;
}

function example(id, name, edit) {
  const p = make(id);
  edit(p);
  return { name, p };
}
export const examples = [
  example(3, '宝箱 · 快速开启', (p) => {
    p.seq.rate = 1.5;
    p.particles.type = 5;
    p.particles.count = 28;
  }),
  example(4, '卡牌 · 交错揭晓', (p) => {
    p.seq.mode = 'Stagger';
    p.seq.stagger = 0.34;
    p.objects.forEach((o) => {
      o.delay = 0;
      o.ease = 'Cubic';
    });
    p.particles.type = 0;
  }),
  example(0, '按钮 · 弹性回馈', (p) => {
    p.objects[0].ease = 'Elastic';
    p.state.ease = 'Elastic';
    p.state.duration = 0.32;
  }),
  example(8, '转场 · 顺序播放', (p) => {
    p.seq.mode = 'Sequence';
    p.objects.forEach((o) => {
      o.delay = 0;
      o.ease = 'Ease In Out';
    });
    p.events[1].t = 0.85;
  }),
];
