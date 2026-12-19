export function brdf(host, b) {
  const rad = (a) => (a * Math.PI) / 180,
    clamp = (x) => Math.max(0.0001, Math.cos(x));
  const a2 = b.rough ** 4,
    l = rad(b.angle),
    fres = (h) => b.f0 + (1 - b.f0) * (1 - Math.cos(h)) ** 5;
  function evalAt(theta) {
    const v = rad(theta),
      nl = clamp(l),
      nv = clamp(v),
      h = (v - l) / 2;
    const D = a2 / (Math.PI * (clamp(h) ** 2 * (a2 - 1) + 1) ** 2),
      G = (n) => (2 * n) / (n + Math.sqrt(a2 + (1 - a2) * n * n));
    const F = fres((l + v) / 2);
    return { D, F, diff: (1 - F) / Math.PI, spec: (D * G(nl) * G(nv) * F) / (4 * nl * nv) };
  }
  const values = Array.from({ length: 171 }, (_, i) => evalAt(i - 85));
  function plot(k, color) {
    const peak = Math.max(...values.map((v) => v[k]), 0.00001);
    return (
      '<polyline stroke="' +
      color +
      '" fill="none" stroke-width="1.6" points="' +
      values.map((v, i) => 15 + i * 1.5 + "," + (185 - (67 * v[k]) / peak)).join(" ") +
      '"/>'
    );
  }
  function ray(a, c, t) {
    const x = 142 + 85 * Math.sin(rad(a)),
      y = 98 - 85 * Math.cos(rad(a));
    return (
      '<path d="M142 98L' +
      x +
      " " +
      y +
      '" stroke="' +
      c +
      '" stroke-width="2"/><text x="' +
      (x - 4) +
      '" y="' +
      (y - 3) +
      '" fill="' +
      c +
      '">' +
      t +
      "</text>"
    );
  }
  host.innerHTML =
    '<svg viewBox="0 0 285 198" style="font:11px monospace;width:100%;background:#101215;margin:10px auto"><path d="M10 98H275 M142 5V98 M10 186H275" stroke="#797d84" stroke-dasharray="4 3"/>' +
    ray(-b.angle, "#ffc274", "L") +
    ray(b.view, "#bafa53", "V") +
    plot("spec", "#bafa53") +
    plot("D", "#ffc274") +
    plot("F", "#80c9ff") +
    plot("diff", "#e3a2ed") +
    '<path stroke="#fff" opacity=".65" d="M' +
    (142.5 + b.view * 1.5) +
    ' 113v74"/></svg>' +
    Object.entries(evalAt(b.view))
      .map(
        ([k, v], i) =>
          '<div class="option" style="color:' +
          ["#ffc274", "#80c9ff", "#e3a2ed", "#bafa53"][i] +
          '">' +
          ["GGX 分布 D", "Fresnel F", "Diffuse", "Specular"][i] +
          "<code>" +
          v.toFixed(4) +
          "</code></div>",
      )
      .join("") +
    "<small>理论曲线 · 横轴 −85° 至 85°。各曲线独立归一化，数值为白线处的 BRDF 与分项。</small>";
}
export function notes() {
  const entries = [
    [
      "物理渲染原理",
      "PBR 将表面响应分成漫反射与镜面反射。入射方向、视线和法线共同决定每个像素的出射辐射亮度。用实验 D 观察 GGX 分布、Smith 遮蔽和 Schlick 菲涅耳项。",
    ],
    [
      "金属度与粗糙度",
      "裸金属的基色决定有色镜面反射，非金属则将大部分基色用于漫反射。粗糙度增大会拓宽反射波瓣。实验 A 将两个参数各取五个等间距值。",
    ],
    [
      "贴图通道规范",
      "ORM 以 R 存放环境遮蔽、G 存放粗糙度、B 存放金属度。独立灰度图也按此约定采样。Height 使用红色通道的局部差分，Opacity 取绿色通道。",
    ],
    [
      "颜色空间管理",
      "Base Color 与 Emissive 默认按 sRGB 解码，在线性空间参与光照计算。法线和标量数据保持原值。颜色输出应用色调映射，标量调试直接写入通道数值。",
    ],
    [
      "F-10 资产制作",
      "补给箱采用六面低模与 3 × 2 UV 图集。低模有 12 个三角面，高模有 780,300 个三角面。先定义面板、散热槽、铆钉与标记的高度，再以每面 256 × 256 个采样点构建高模。工具脚本同时生成分区颜色和材质掩码。",
    ],
    [
      "高低模与法线烘焙",
      "将高模面板的物理宽高代入中心差分，在切线空间归一化坡度。AO 使用八方向局部地平线估算，未包含跨面遮挡。实验 B 展示了轮廓和遮挡无法由法线还原的部分。",
    ],
    [
      "Shader 调试",
      "通过 onBeforeCompile 插入 GLSL，从标准光照流程读取金属度、粗糙度、经贴图扰动的世界法线，以及直接和间接反射分量。深度按相机到原点的距离居中显示。",
    ],
    [
      "HDRI 与反射",
      "程序在等距柱状全景上计算浮点辐射亮度。PMREM 为不同粗糙度预过滤环境反射，旋转环境即可改变高光位置。关闭环境光可隔离直接照明。",
    ],
    [
      "材质节点系统",
      "从 PBR Output 反向读取依赖，检查端口类型与有向环，再按拓扑顺序生成 GLSL 局部变量。材质 JSON 与节点 JSON 分开保存，完整实验包含二者。",
    ],
    [
      "实时性能管理",
      "内置贴图按需解码并限制分辨率，切换模型时释放旧几何、材质和贴图。多视口共用 WebGL 上下文，逐帧累计绘制次数。GPU 计时依赖 WebGL 2 disjoint 扩展。",
    ],
    [
      "本机实测数据",
      '<span id="live">等待浏览器完成采样。</span> 数据面板保留最近 600 组采样。帧时间按实际帧间隔求平均，GPU 耗时由异步计时查询独立给出。<br><a href="./benchmark.csv" download>下载本次开发实测 CSV ↗</a>　Chrome 159 · Intel UHD · 827 × 579。20 组数据含首次编译与后台负载，适合核查绘制量，不作跨设备排名。',
    ],
    [
      "版本记录与资源",
      "v0.1 摄影棚与基础材质 · v0.2 贴图和对比实验 · v0.3 节点、性能采样与 F-10。预设贴图、HDR 与模型由 FLORA 原创程序生成。渲染使用 Three.js r170，图标使用 Lucide。",
    ],
  ];
  return (
    '<a href="#app">↑ 返回编辑器</a><h2>EXP-010　技术说明</h2><section>' +
    entries
      .map(
        ([h, p], i) =>
          '<div><span class="sub accent">' +
          String(i + 1).padStart(2, "0") +
          " / 12</span><h3>" +
          h +
          "</h3><p>" +
          p +
          "</p></div>",
      )
      .join("") +
    "</section>"
  );
}
