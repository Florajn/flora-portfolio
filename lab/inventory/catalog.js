export const inventoryProject = {
  id: 'ae8f17c5-ae8b-4fdc-b81a-6c2158100038',
  category: 'prototype',
  status: 'experiment',
  title: 'FLORA LAB｜通用背包与装备系统实验室',
  cover: '/lab/inventory/cover.webp',
  summary:
    'EXP-038 · INVENTORY SYSTEM LAB。在 48 种物资中选择装备，管理网格、负重与补给，在三套规则间切换并观察物品的完整生命周期。',
  tags: ['系统策划', '交互设计', '数据一致性'],
  stack: 'JavaScript / Pointer Events / LocalStorage / Node Test',
  game: {
    enabled: true,
    playUrl: '/lab/inventory/',
    engine: 'JavaScript',
    tags: '装备管理 · 生存制作 · 交易',
    objective: '整备出发所需的武器与补给，开启战利品箱，在仓库和背包间转移物资，制作或交易装备。',
    controls:
      '拖拽摆放，R 旋转，右键或长按打开菜单，Shift 点击转移，Ctrl 点击拆分，数字键 1–8 使用。研发模式提供独立测试和日志。',
    tech: 'JSON 定义与实例分离，所有容器经过同一事务核心。空间网格采用可旋转 First Fit 启发式整理。支持本地存档迁移及 JSON、CSV 和截图导出。',
  },
  links: [{ label: '查看核心架构与实验说明', url: '/lab/inventory/#guide' }],
  screenshots: [{ url: '/lab/inventory/lab.webp', caption: 'EXP-038 · 空间网格与角色装备' }],
};
