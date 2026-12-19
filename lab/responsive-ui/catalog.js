export const responsiveUILab = {
  id: '9e5a07ec-1b42-41e8-8da3-460e5ba96036',
  category: 'prototype',
  status: 'experiment',
  title: 'EXP-036｜游戏UI多分辨率适配实验室',
  cover: '/lab/responsive-ui/cover.webp',
  summary:
    '在四套原创游戏界面中拖动控件，调整锚点与安全区域。并排比较三种适配模式，用 13 种屏幕尺寸检查布局问题。',
  tags: ['游戏 UI', '适配检测', '组件化'],
  stack: 'Canvas 2D / JavaScript / ES Modules',
  game: {
    enabled: true,
    playUrl: '/lab/responsive-ui/',
    engine: 'Canvas 2D',
    tags: 'RESPONSIVE UI LAB · 布局编辑器',
    objective:
      '通过科幻射击、模拟经营、活动奖励和竖屏闯关四套案例，观察固定坐标、统一缩放与响应式布局在不同设备上的表现。',
    controls:
      '选择节点后拖动或调整属性，拖动画布边缘改变分辨率。按住 Shift 多选，Ctrl+D 复制，Ctrl+Z 撤销。运行检测后点击问题定位控件。实验室内的技术说明包含计算原理和实时检测结果。',
    tech: '网页布局模拟器沿层级递归计算父级内容区、Anchor 约束、Pivot 和局部变换，使用相同的布局结果绘制场景、处理命中测试和导出 PNG。九宫格按源图边界拆分绘制，检测器逐个重算 13 种预设，检查安全边界、文本、触控与裁切。坐标以左上为原点，结果不等同于引擎内部实现。',
  },
};
