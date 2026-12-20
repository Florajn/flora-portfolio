export const valleyProject = {
  id: '20bf0d39-d00e-47bf-9f42-f6a97c1e3003',
  category: 'prototype',
  status: 'experiment',
  title: 'FLORALAB｜失落山谷',
  cover: '/lab/lost-valley/valley.webp',
  summary:
    '在失落山谷的两条山路之间选择，穿过森林与河谷，寻找山顶的古代观测塔。切换三种引导条件，对照探索轨迹与停留热力图。',
  tags: ['关卡策划', '环境引导', '玩家行为分析'],
  stack: 'Three.js / WebGL 2 / glTF / Web Audio / IndexedDB',
  game: {
    enabled: true,
    playUrl: '/lab/lost-valley/',
    engine: 'Three.js',
    tags: '第三人称探索 · 开放世界弱引导',
    objective:
      '从出生营地找到观测塔，靠近塔基后按 E 激活。可自选模式，也能以匿名身份参加随机分配的正式体验。',
    controls:
      'WASD 移动，Shift 奔跑，空格跳跃，拖动鼠标转动镜头，单击画面锁定指针，E 交互，Esc 暂停，H 切换纯净模式。',
    tech: '同一张 300 × 300 米地图保留两条通往山顶的动线。碰撞和寻路共用地表采样，实验控制台独立开关七类环境线索。通过实测轨迹、区域访问与自评比较三种引导条件。',
  },
  links: [{ label: '查看地图设计与实验报告', url: '/lab/lost-valley/#report' }],
  screenshots: [
    { url: '/lab/lost-valley/grey.webp', caption: '出生营地 · 灰盒视线测试' },
    { url: '/lab/lost-valley/valley.webp', caption: '出生营地 · 正式美术' },
  ],
};
