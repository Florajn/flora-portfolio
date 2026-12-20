export const pbrProject = {
  id: "b70d9e11-245a-4052-a383-743feebb4010",
  category: "prototype",
  status: "experiment",
  title: "FLORALAB｜PBR 实时材质实验室",
  cover: "/lab/pbr/cover.webp",
  summary: "实时编辑氧化铜、拉丝金属与玻璃等 12 种 PBR 材质，在同一光照下分屏检查贴图、反射和几何细节。",
  tags: ["技术美术", "PBR", "GLSL"],
  stack: "Three.js / WebGL 2 / GLSL",
  game: {
    enabled: true,
    playUrl: "/lab/pbr/",
    engine: "Three.js · WebGL 2",
    tags: "实时材质 · Shader 调试",
    objective:
      "从材质库选择预设，调整粗糙度、金属度与环境光。进入原理实验检查反射规律，或在 F-10 补给箱上比较几何和法线烘焙。",
    controls:
      "左键旋转，右键平移，滚轮缩放。点击底部通道预览贴图，在节点编辑器中依次点击输出和输入端口建立连接。",
    tech: "标准与物理材质共享一组线性工作流参数。程序生成的浮点 HDR 全景经过 PMREM 过滤。GLSL 从实际着色过程读取通道，并将已验证的节点图编译为表达式。性能采样由浏览器逐帧记录。",
  },
  links: [{ label: "查看实验数据与技术说明", url: "/lab/pbr/#notes" }],
};
