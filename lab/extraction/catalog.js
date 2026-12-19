export const labProject = {
  id: 'f2010fc9-38ae-41a9-95cb-91b3710a665e',
  category: 'prototype',
  status: 'experiment',
  title: 'FLORA LAB｜搜打撤风险收益模拟器',
  cover: '/lab/extraction/cover.webp',
  summary:
    '在雾岬港搜集物资、对抗巡逻队，带着战利品撤离。切换到自动实验，比较装备投入与撤离时机对净收益的影响。',
  tags: ['系统策划', '数值平衡', '资源投放'],
  stack: 'Canvas 2D / JavaScript / Web Worker / ECharts',
  game: {
    enabled: true,
    playUrl: '/lab/extraction/',
    engine: 'Canvas 2D',
    tags: '手动实战 · 批量模拟',
    objective:
      '从西侧进入雾岬港。沿外围收集物资，或穿过仓区前往高价值的潮芯站。携带战利品前往常规撤离点，或达到货值门槛后走东侧快线。',
    controls:
      'WASD 移动，Shift 奔跑，鼠标瞄准，左键开火，R 换弹，H 治疗。E 搜索或撤离，Tab 整理背包，M 战术地图，Esc 暂停。',
    tech: '手动模式逐帧处理碰撞、视线、巡逻和交互。批量实验在独立线程沿可通行路径模拟移动与交火，复用装备、投放、背包和结算规则。固定随机种子后可复现实验，逐局数据可导出为 CSV 或 JSON。',
  },
};
