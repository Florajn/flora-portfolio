import * as T from "../../vendor/three.min.js";
import icons from "./lib/icons.js";
import { Engine, initial, compare } from "./engine.js";
import { models, environments, hdri, drop } from "./studio.js";
import {
  presets,
  preset,
  slots,
  defaultMap,
  modes,
  modeCN,
  tones,
  preview,
  orm,
  source,
  clearCache,
  canvas,
  lightDefaults,
} from "./material.js";
import { uvLayout } from "./case.js";
import { drawGraph, validate, starter, compile } from "./graph.js";
import { brdf, notes } from "./theory.js";

const $ = (id) => document.getElementById(id),
  app = $("app"),
  dialog = $("dialog");
const s = initial(),
  logs = [],
  clone = structuredClone;
s.graph = starter();
let eng,
  lib = 0,
  ins = 0,
  dock = 0,
  search = "",
  tool = "Orbit",
  starred = false,
  stats = {},
  savedSession = null,
  filter = [],
  lastToast;
let br = { angle: 42, view: 28, rough: 0.42, f0: 0.04 };
let fav = JSON.parse(localStorage.getItem("flora.pbr.stars") || "[]");
const esc = (str) =>
  String(str).replace(
    /[&<>"']/g,
    (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[m],
  );
const icon = (i, size = 16) =>
  i
    ? '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      icons[i] +
      "</svg>"
    : "";
function btn(a, i, label = "", title = "", cls = "", active = false) {
  return `<button data-act="${a}" class="${cls} ${active ? "active" : ""}" ${title ? 'title="' + esc(title) + '" aria-label="' + esc(title) + '"' : ""}>${icon(i)}${label}</button>`;
}
const grow = '<span class="grow"></span>',
  line = '<span class="line"></span>',
  help = (t) => '<p class="help">' + t + "</p>",
  pad = (t) => '<div class="padded">' + t + "</div>";
const row = (t) => '<div class="row">' + t + "</div>",
  option = (t, val) => '<div class="option">' + t + val + "</div>";
const tabRow = (name, items, cur) =>
  '<div class="tabs">' + items.map((x, i) => btn(name + ":" + i, "", x, "", "", i === cur)).join("") + "</div>";
const title = (ic, cn, en, extra = "") =>
  '<div class="panelTitle">' + icon(ic) + cn + '<span class="sub">' + en + "</span>" + grow + extra + "</div>";
const group = (cn, en, body) =>
  '<div class="heading" role="button" tabindex="0" data-act="fold">' +
  icon("ChevronDown") +
  cn +
  "<span>" +
  en +
  '</span></div><div class="group">' +
  body +
  "</div>";
const get = (path) => path.split(".").reduce((o, k) => o[k], { s, br });
function set(path, v) {
  const arr = path.split("."),
    k = arr.pop();
  get(arr.join("."))[k] = v;
}
function pick(path, arr, i = "", selected = get(path), caption = "") {
  return `<label class="pick">${icon(i)}<span>${esc(caption || arr[selected])}</span>${icon("ChevronDown")}<select aria-label="${esc(arr[selected])}" data-pick="${path}">${arr.map((a, k) => '<option value="' + k + '" ' + (selected === k ? "selected" : "") + ">" + esc(a) + "</option>").join("")}</select></label>`;
}
function range(path, cn, en = "", max = 1, min = 0, step = 0.01) {
  const v = get(path),
    num = step === 1 ? 0 : step < 0.01 ? 3 : 2;
  const attr = `data-set="${path}" aria-label="${cn}" min="${min}" max="${max}" step="${step}"`;
  return `<div class="param"><label>${cn}<small>${en}</small></label><input type="number" ${attr} value="${v.toFixed(num)}"></div><input type="range" ${attr} value="${v}" style="--fill:${((v - min) / (max - min)) * 100}%">`;
}
const toggle = (path, name) =>
  option(
    name,
    '<input type="checkbox" class="opt" data-set="' +
      path +
      '" aria-label="' +
      name +
      '" ' +
      (get(path) ? "checked" : "") +
      ">",
  );
const color = (path, cn, en) =>
  '<div class="param"><label>' +
  cn +
  "<small>" +
  en +
  '</small></label></div><div class="row colorrow"><input aria-label="' +
  cn +
  '" type="color" data-set="' +
  path +
  '" value="' +
  get(path) +
  '"><input aria-label="HEX" class="hex" maxlength="7" data-set="' +
  path +
  '" value="' +
  get(path).toUpperCase() +
  '"></div>';
function notify(msg, bad = false) {
  logs.unshift([new Date().toLocaleTimeString(), msg]);
  logs.length = Math.min(100, logs.length);
  const t = $("toast");
  t.textContent = msg;
  t.style.color = bad ? "#ffa276" : "";
  t.hidden = false;
  clearTimeout(lastToast);
  lastToast = setTimeout(() => (t.hidden = true), bad ? 5400 : 2300);
  if (dock === 3) lower();
}
const error = (m) => notify(String(m), true);
function modal(name, body, wide = 500) {
  dialog.style.width = "min(94vw," + wide + "px)";
  dialog.innerHTML = title("", name, "", btn("close", "X", "", "关闭")) + pad(body);
  if (!dialog.open) dialog.showModal();
}
const menu = (name, actions, tip = "") =>
  modal(name, '<div class="menu">' + actions.map((x) => btn(...x)).join("") + "</div>" + help(tip), 380);
function header() {
  $("nav").innerHTML = [
    ["SlidersHorizontal", "材质编辑"],
    ["FlaskConical", "原理实验"],
    ["Box", "资产案例"],
  ]
    .map(([ic, t], i) => btn("nav:" + i, ic, t, "", "", i === (s.lab ? 1 : s.model === 8 ? 2 : 0)))
    .join("");
  $("files").innerHTML =
    btn("layout", "PanelsTopLeft", "", "恢复默认布局", "icon") +
    btn("save", "Save", "", "保存实验到本机", "icon") +
    line +
    btn("import", "Upload", "导入" + icon("ChevronDown"), "", "boxed") +
    btn("export", "Download", "导出" + icon("ChevronDown"), "", "primary");
}
const isSmall = () => matchMedia("(max-width:900px)").matches;
function layout() {
  app.className = isSmall() ? "no-left no-right" : "";
  if (document.fullscreenElement) document.exitFullscreen();
  head();
  lower();
}
function head() {
  const full = app.classList.contains("full");
  $("head").innerHTML =
    (!full && app.classList.contains("no-left") ? btn("left", "PanelLeft", "", "资源库") : "") +
    (s.lab
      ? pick(
          "s.lab",
          ["材质编辑", "A · 金属度矩阵", "B · 法线对比", "C · 光照对比", "D · BRDF 原理"],
          "FlaskConical",
        )
      : pick("s.model", models, "Box")) +
    (s.lab
      ? btn("nav:0", "ArrowLeft", "返回编辑")
      : pick(
          "s.mode",
          modes.map((v, i) => v + " · " + modeCN[i]),
          "Aperture",
          s.mode,
          modes[s.mode],
        )) +
    grow +
    (s.lab
      ? ""
      : btn("ab", "FlipHorizontal2", 'A/B <span class="txt">对比</span>', "切换 A/B 对比", "", s.ab)) +
    line +
    btn("png", "Camera", "", "截取 PNG") +
    btn("full", full ? "Minimize" : "Maximize", "", full ? "退出全屏" : "全屏预览") +
    (!full && app.classList.contains("no-right") ? btn("right", "PanelRight", "", "属性检查器") : "");
  const controls = [
    ["Orbit", "轨道旋转"],
    ["Hand", "平移"],
    ["ZoomIn", "缩放"],
    ["Scan", "重置视角"],
    ["Rotate3D", "自动旋转"],
    ["Cuboid", "线框"],
    ["Grid3x3", "地面网格"],
    ["Axis3D", "空间坐标轴"],
  ];
  $("tools").innerHTML = controls
    .map(
      ([ic, t], i) =>
        (i === 4 || i === 5 ? line : "") +
        btn("tool:" + i, ic, "", t, "", i < 3 ? tool === ic : [false, s.spin, s.wire, s.grid, s.axes][i - 3]),
    )
    .join("");
  $("tools").style.display = s.lab === 2 || s.lab === 3 ? "none" : "";
  $("bar").innerHTML = s.ab
    ? pick("s.variable", compare) +
      btn("dual", "Columns2", s.dual ? "双视口" : "分屏", "切换分屏 / 双视口", "", s.dual) +
      btn("snapshot", "Copy", "", "将当前材质设为 A") +
      btn("ab", "X", "", "关闭对比")
    : s.model === 8 && !s.lab
      ? ["低模 + 法线", "高模", "低模", "拓扑", "UV 布局"]
          .map((t, i) => btn("asset:" + i, "", t, "", "", i === s.asset))
          .join("")
      : "";
  const label = (t, x, y) => '<span style="left:' + x + "%;top:" + y + '%">' + t + "</span>";
  let tags = "";
  if (s.ab) {
    const labels = [
      ["原始", "当前"],
      ["低模", "高模"],
      ["无贴图", "有贴图"],
      ["1K", "2K"],
      ["2K", "4K"],
      [s.a, s.b],
      [s.a, s.b],
      [environments[s.light.env], environments[s.envB]],
    ][s.variable];
    tags =
      label("A · " + labels[0], 20, 18) +
      label("B · " + labels[1], 80, 18) +
      (s.dual ? "" : '<div class="split" style="left:' + s.split + '%"><b>' + icon("Move") + "</b></div>");
  }
  if (s.lab === 1) tags = label("Roughness →　0 — 1", 50, 1) + label("0 ↑ 1　Metallic", 10, 48);
  if (s.lab === 2)
    tags = ["无法线", "低 · 0.35", "标准 · 1.0", "高 · 2.5", "高模几何"]
      .map((t, i) => label(t, [16, 50, 83, 25, 75][i], i < 3 ? 43 : 93))
      .join("");
  if (s.lab === 3)
    tags = [0, 1, 3, 4].map((id, i) => label(environments[id], i % 2 ? 75 : 25, i < 2 ? 43 : 93)).join("");
  $("labels").innerHTML = tags;
  $("gizmo").style.display = s.ab || s.lab === 2 || s.lab === 3 ? "none" : "";
  $("fps").style.display = s.ab || s.lab === 2 || s.lab === 3 ? "none" : "";
}
function library() {
  $("library").innerHTML =
    title("Layers", "资源库", "ASSETS", btn("left", "PanelLeftClose", "", "收起资源库")) +
    tabRow("lib", ["材质", "模型", "贴图", "环境"], lib) +
    (lib === 0
      ? '<div class="search"><label>' +
        icon("Search") +
        '<input type="search" id="find" placeholder="搜索材质…" value="' +
        esc(search) +
        '"></label>' +
        btn("starred", "Star", "", "只看收藏", "", starred) +
        "</div>"
      : "") +
    '<div id="libscroll"></div><div id="footnote"></div>';
  list();
  const p = presets[s.p.id];
  $("footnote").innerHTML =
    lib === 0
      ? '<div class="libfoot">' +
        row(
          "<b>" +
            esc(s.p.name) +
            "</b>" +
            grow +
            btn("fav", "Star", "", "收藏预设", "", fav.includes(s.p.id)) +
            btn("savePreset", "Save", "", "另存材质预设"),
        ) +
        '<div class="sub">' +
        p[1] +
        "</div><p>" +
        p[6] +
        "</p></div>"
      : "";
}
function list() {
  const tile = (key, i, src, name, active) =>
    btn(
      key + ":" + i,
      "",
      '<img src="./thumbs/' + src + '.webp" alt=""><i></i><b>' + esc(name) + "</b>",
      name,
      "tile",
      active,
    );
  const section = (t, n) =>
    '<div class="section">' + icon("ChevronDown") + t + '<span class="sub">' + n + "</span></div>";
  const el = $("libscroll");
  if (lib === 0) {
    const arr = presets
      .slice(0, 12)
      .map((p, i) => [p, i])
      .filter(
        ([p, i]) => (!starred || fav.includes(i)) && (p[0] + p[1]).toLowerCase().includes(search.toLowerCase()),
      );
    el.innerHTML =
      section(starred ? "我的收藏" : "材质预设", arr.length) +
      '<div class="cards">' +
      arr.map(([p, i]) => tile("preset", i, i, p[0], s.p.id === i)).join("") +
      "</div>" +
      (!arr.length ? pad("未找到匹配材质") : "") +
      pad(btn("saved", "FolderOpen", "本地预设与实验", "", "boxed wide"));
  } else if (lib === 1) {
    el.innerHTML =
      section("内置模型", "08") +
      '<div class="cards">' +
      models
        .slice(0, 8)
        .map((n, i) => tile("model", i, i + 12, n, i === s.model))
        .join("") +
      "</div>" +
      pad(
        btn("model:8", "PackageOpen", "补给箱 F-10", "", "boxed wide") +
          help("") +
          btn("glb", "Upload", "载入 GLB / GLTF", "", "boxed wide") +
          (eng.custom ? btn("model:9", "Box", "自定义模型", "", "wide") : "") +
          help("切换预览模型保留材质。资产案例使用独立的烘焙贴图。"),
      );
  } else if (lib === 2) {
    el.innerHTML =
      Object.entries(slots)
        .map(([k, [en, cn]]) =>
          btn(
            "map:" + k,
            "",
            '<div id="lib' +
              k +
              '"></div><span>' +
              cn +
              "<small>" +
              en +
              "</small></span>" +
              grow +
              icon("ChevronRight"),
            "",
            "listitem",
          ),
        )
        .join("") + pad(btn("orm", "Blend", "ORM 通道打包", "", "boxed wide"));
    fillMaps("lib");
  } else {
    el.innerHTML =
      section("HDRI 环境", "06") +
      environments
        .map((n, i) =>
          btn(
            "env:" + i,
            "",
            '<canvas id="env' +
              i +
              '" width="140" height="70" style="width:84px"></canvas>' +
              n +
              grow +
              (s.light.env === i ? icon("Check") : ""),
            "",
            "listitem",
            s.light.env === i,
          ),
        )
        .join("") +
      pad(help("程序生成的线性 HDR 全景 · PMREM 预过滤。缩略图为全景的色调压缩预览。"));
    environments.forEach((_, i) => {
      const tex = hdri(i, 140),
        ctx = $("env" + i).getContext("2d"),
        im = ctx.createImageData(140, 70);
      tex.image.data.forEach(
        (v, j) =>
          (im.data[(69 - Math.floor(j / 560)) * 560 + (j % 560)] =
            j % 4 === 3 ? 255 : 255 * Math.pow(v / (1 + v), 0.45)),
      );
      ctx.putImageData(im, 0, 0);
      tex.dispose();
    });
  }
}
function properties() {
  $("inspectHead").innerHTML =
    title(
      "SlidersHorizontal",
      "属性检查器",
      "INSPECTOR",
      btn("reset", "RotateCcw", "", "重置当前参数") + btn("right", "PanelRightClose", "", "收起检查器"),
    ) + tabRow("ins", ["材质", "光照", "Shader", "性能"], ins);
  let body = "";
  const p = (...args) => range("s.p." + args.shift(), ...args),
    l = (...args) => range("s.light." + args.shift(), ...args);
  if (s.ab)
    body += group(
      "同步对比",
      "A / B",
      help("共用相机、姿态与灯光。环境对比仅改变 HDRI。") +
        ([5, 6].includes(s.variable)
          ? range("s.a", "A") + range("s.b", "B")
          : s.variable === 7
            ? option("环境 B", pick("s.envB", environments))
            : ""),
    );
  if (s.graph.enabled && ins === 0)
    body += pad(
      help("节点已启用。PBR Output 相应端口覆盖下方同名参数。") +
        btn("disableGraph", "Unplug", "停用节点", "", "wide boxed"),
    );
  if (s.lab && ins === 0) body += group("原理实验", "PBR LAB", labPanel());
  if (ins === 0 && s.lab === 1)
    body += group(
      "矩阵基色",
      "BASE COLOR",
      color("s.p.color", "基础颜色", "Base Color") +
        help("实验固定模型、粗糙度和金属度。可切换光照面板控制环境。"),
    );
  if (ins === 0 && s.lab === 2)
    body += pad(
      help("此实验固定使用 F-10 面板和烘焙法线，所有视口共用相机。可切换光照面板或查看资产案例。") +
        btn("nav:2", "Box", "查看 F-10 资产", "", "wide boxed"),
    );
  if (ins === 0 && ![1, 2].includes(s.lab))
    body +=
      pad(pick("physical", ["标准材质 · Standard", "物理材质 · Physical"], "Box", +s.p.physical)) +
      group(
        "基础属性",
        "SURFACE",
        color("s.p.color", "基础颜色", "Base Color") +
          p("metal", "金属度", "Metallic") +
          p("rough", "粗糙度", "Roughness") +
          p("normal", "法线强度", "Normal Scale", 4) +
          p("ao", "环境遮蔽", "AO Intensity") +
          p("opacity", "透明度", "Opacity"),
      ) +
      group(
        "自发光",
        "EMISSION",
        color("s.p.emit", "自发光颜色", "Emissive") + p("power", "发光强度", "Intensity", 10),
      ) +
      group(
        "高级属性",
        "PHYSICAL",
        s.p.physical
          ? p("ior", "折射率", "IOR", 2.333, 1, 0.001) +
              p("coat", "清漆层", "Clearcoat") +
              p("coatR", "清漆粗糙度", "Coat Roughness") +
              p("trans", "透射", "Transmission") +
              p("thick", "厚度", "Thickness", 5) +
              p("aniso", "各向异性", "Anisotropy") +
              help("清漆粗糙度依赖清漆层，厚度作用于透射。")
          : help("切换至 Physical 可使用清漆、折射、透射与各向异性。"),
      ) +
      group(
        "贴图坐标",
        "UV",
        uvPanel() +
          p("bump", "高度强度", "Bump", 0.1, -0.1, 0.001) +
          help("法线、AO 和高度强度需要启用对应贴图。高度使用 Bump，不改变轮廓。"),
      );
  if (ins === 1)
    body +=
      group(
        "环境光",
        "IMAGE BASED",
        (s.lab === 3
          ? help("光照对比固定四种 HDRI。")
          : option("HDRI", pick("s.light.env", environments)) +
            (s.ab && s.variable === 7 ? help("对比模式固定启用 HDRI") : toggle("s.light.ibl", "启用环境光"))) +
          l("intensity", "环境强度", "Intensity", 5) +
          l("rotation", "环境旋转", "Rotation", 360, 0, 1),
      ) +
      group(
        "直接光",
        "LIGHTS",
        color("s.light.key", "主光颜色", "Key Color") +
          l("strength", "主光强度", "Key", 10) +
          l("az", "水平方向", "Azimuth", 180, -180, 1) +
          l("el", "垂直方向", "Elevation", 90, -90, 1) +
          l("fill", "补光强度", "Fill", 8) +
          l("rim", "轮廓光", "Rim", 10) +
          toggle("s.light.shadow", "地面阴影"),
      ) +
      group(
        "成像",
        "OUTPUT",
        option("色调映射", pick("s.light.tone", tones)) +
          l("exposure", "曝光", "Exposure", 4) +
          color("s.light.bg", "背景色", "Background") +
          toggle("s.floor", "接收阴影的地面") +
          toggle("s.grid", "地面网格"),
      );
  if (ins === 2)
    body +=
      group(
        "调试通道",
        "GLSL",
        modes
          .map((v, i) =>
            btn("mode:" + i, "", v + grow + "<small>" + modeCN[i] + "</small>", "", "listitem", s.mode === i),
          )
          .join(""),
      ) +
      pad(
        btn("source", "CodeXml", "查看当前片元着色器", "", "wide boxed") +
          help("直接光和间接光读取基础 BRDF 的漫反射与镜面分量，不含清漆、透射与自发光。"),
      );
  if (ins === 3)
    body +=
      group(
        "实时统计",
        "WEBGL 2",
        '<dl id="report"></dl>' + btn("csv", "Download", "导出性能 CSV", "", "wide boxed"),
      ) +
      group(
        "渲染设置",
        "QUALITY",
        option(
          "渲染比例",
          pick("res", ["50%", "75%", "100%", "125%", "150%"], "", [0.5, 0.75, 1, 1.25, 1.5].indexOf(s.res)),
        ) +
          option(
            "阴影分辨率",
            pick("shadowSize", ["512", "1024", "2048", "4096"], "", Math.log2(s.shadowSize) - 9),
          ) +
          option("模型复杂度", pick("s.quality", ["低", "中", "高"])) +
          option("贴图上限", pick("limit", ["512", "1K", "2K", "4K"], "", Math.log2(s.limit) - 9)) +
          help(
            "模型复杂度适用于程序模型。氧化铜提供 4K 母版，其他预设最高 1K。显存按材质 RGBA8 与完整 mip 链估算。",
          ),
      );
  $("properties").innerHTML = body;
  if (s.lab && ins === 0) $("properties").scrollTop = 0;
  for (const [attr, ok, tip] of [
    ["s.p.normal", s.p.maps.normal.on, "请启用法线贴图"],
    ["s.p.ao", s.p.maps.ao.on, "请启用 AO 贴图"],
    ["s.p.bump", s.p.maps.height.on, "请启用高度贴图"],
    ["s.light.exposure", s.light.tone !== 5, "请启用色调映射"],
    ["s.light.intensity", s.light.ibl || s.lab === 3 || (s.ab && s.variable === 7), "请启用环境光"],
    ["s.light.rotation", s.light.ibl || s.lab === 3 || (s.ab && s.variable === 7), "请启用环境光"],
    ["s.p.rough", !(s.ab && s.variable === 5), "使用顶部 A 和 B 控制"],
    ["s.p.metal", !(s.ab && s.variable === 6), "使用顶部 A 和 B 控制"],
  ])
    if (!ok)
      for (const el of $("properties").querySelectorAll('[data-set="' + attr + '"]')) {
        el.disabled = true;
        el.title = tip;
      }
  if (ins === 3 && (s.model >= 8 || s.lab === 1 || s.lab === 2)) {
    const control = $("properties").querySelector('[data-pick="s.quality"]');
    control.disabled = true;
    control.parentElement.querySelector("span").textContent = "固定网格";
  }
  report();
  if ($("curve")) brdf($("curve"), br);
}
function uvPanel() {
  return [
    ["x", "平铺 U", 10, 0.1],
    ["y", "平铺 V", 10, 0.1],
    ["u", "偏移 U", 2, -2],
    ["v", "偏移 V", 2, -2],
    ["angle", "旋转 °", 180, -180, 1],
  ]
    .map(([k, ...a]) => range("s.p.uv." + k, a[0], "", ...a.slice(1)))
    .join("");
}
function labPanel() {
  const details = [
    "",
    "横向粗糙度、纵向金属度，均从 0 递增至 1。点击任意球读取参数。矩阵仅使用当前基础颜色和光照。",
    "前四块采用同一低模与不同法线强度。最后一块使用实际高模。旋转至侧面观察，法线只能改变光照，无法形成几何轮廓。",
    "共用当前材质、灯光与视角，仅切换环境贴图。此模式强制开启环境采样。",
    "理论剖面与实时视口分开计算。改变下方角度、粗糙度或正入射反射率，观察高光波瓣。",
  ];
  return (
    help(details[s.lab]) +
    (s.lab === 1
      ? '<div id="cell" class="accent" style="margin:12px 0">请选择材质球</div>'
      : s.lab === 4
        ? '<div id="curve"></div>' +
          range("br.angle", "光线入射角", "L", 85, 0, 1) +
          range("br.view", "观察角", "V", 85, -85, 1) +
          range("br.rough", "粗糙度", "Roughness", 1, 0.05) +
          range("br.f0", "反射强度", "F₀")
        : "")
  );
}
function fillMaps(prefix) {
  for (const k in slots) {
    const box = $(prefix + k),
      map = eng?.main?.pack[k];
    if (!box) continue;
    if (map) {
      box.replaceChildren(preview(map));
      if (prefix === "tex")
        box.insertAdjacentHTML(
          "beforeend",
          '<span class="led ' +
            (s.p.maps[k].on ? "" : "off") +
            '"></span><em>' +
            (map.img.width % 1024 === 0 ? map.img.width / 1024 + "K" : map.img.width) +
            "</em>",
        );
    } else box.innerHTML = icon("Plus");
  }
}
function applyGraph() {
  if (s.graph.enabled) {
    try {
      if (s.lab) throw Error("原理实验使用固定着色逻辑，请返回材质编辑");
      if (s.ab && [2, 5, 6].includes(s.variable)) throw Error("该对比要求固定材质参数，请退出对比后启用节点");
      compile(s.graph, s.p, eng.main.pack);
    } catch (e) {
      s.graph.enabled = false;
      eng.refresh(true);
      error(e.message);
      queueMicrotask(lower);
      return;
    }
  }
  eng.refresh(true);
  properties();
  notify(s.graph.enabled ? "已更新材质节点" : "节点配置已修改");
}
function lower() {
  const collapsed = app.classList.contains("no-bottom"),
    big = app.classList.contains("big");
  $("docktabs").innerHTML =
    [
      ["Images", "贴图通道"],
      ["Workflow", "节点编辑器"],
      ["ChartSpline", "实验数据"],
      ["Terminal", "运行日志"],
    ]
      .map(([i, t], n) => btn("dock:" + n, i, t, "", "tab", n === dock))
      .join("") +
    grow +
    btn("big", big ? "Shrink" : "Expand", "", "调整面板高度") +
    btn("collapse", collapsed ? "ChevronUp" : "ChevronDown", "", "折叠 / 展开");
  const el = $("lower");
  if (collapsed) {
    el.innerHTML = "";
    return;
  }
  if (dock === 0) {
    el.innerHTML =
      '<div class="strip">' +
      Object.entries(slots)
        .map(([k, [en, cn]]) =>
          btn(
            "map:" + k,
            "",
            '<div class="sample ' + (eng.main?.pack[k] ? "" : "empty") + '" id="tex' + k + '"></div>' + en,
            cn,
            "map",
          ),
        )
        .join("") +
      btn("orm", "Blend", "ORM", "打包通道", "map") +
      "</div>";
    fillMaps("tex");
  } else if (dock === 1) drawGraph(el, s.graph, applyGraph, error, () => downloadJSON(s.graph, "nodes"));
  else if (dock === 2)
    el.innerHTML = pad(
      row("<b>帧时间 · ms</b>" + grow + btn("csv", "Download", "导出 CSV", "", "boxed")) +
        '<canvas id="plot" width="740" height="90" style="width:100%;height:72px"></canvas><div id="sample"></div>',
    );
  else
    el.innerHTML =
      '<div class="logs">' +
      logs.map(([t, msg]) => '<span class="dim">' + t + "</span>　" + esc(msg)).join("<br>") +
      "</div>";
  report();
}
const metricLabels = {
  fps: "FPS",
  ms: "帧时间 · ms",
  gpu: "GPU · ms",
  calls: "Draw Calls",
  tris: "三角面",
  vertices: "模型顶点",
  materials: "模型材质",
  textures: "材质贴图",
  sizes: "贴图分辨率",
  MiB: "贴图估算 · MiB",
  resolution: "渲染分辨率",
  dpr: "设备像素比",
};
function report() {
  if (!stats.time) return;
  const a = stats;
  $("fps").innerHTML =
    "<b>● " +
    a.fps +
    " FPS</b>　<span>" +
    a.ms +
    " ms</span><br>" +
    a.tris.toLocaleString() +
    " <span>TRIS</span>";
  $("numbers").innerHTML = [
    "Draw Calls　" + a.calls,
    "Vertices　" + a.vertices.toLocaleString(),
    "Textures　" + a.textures,
    a.resolution,
    "DPR " + a.dpr,
  ]
    .map((t) => "<span>" + t + "</span>")
    .join("");
  if ($("report"))
    $("report").innerHTML = Object.entries(metricLabels)
      .map(([k, label]) => "<div><dt>" + label + "</dt><dd>" + a[k] + "</dd></div>")
      .join("");
  const summary =
    "本次会话已保留 " +
    eng.history.length +
    " 组采样。最近一组为 " +
    a.fps +
    " FPS，帧时间 " +
    a.ms +
    " ms，" +
    a.calls +
    " 次绘制，" +
    a.tris.toLocaleString() +
    " 个三角面，分辨率 " +
    a.resolution +
    "。";
  if ($("live")) $("live").textContent = summary;
  if ($("plot")) {
    $("sample").textContent = summary;
    const c = $("plot").getContext("2d"),
      values = eng.history.slice(-150).map((t) => t.ms);
    c.clearRect(0, 0, 740, 90);
    c.beginPath();
    c.strokeStyle = "#bafa53";
    c.lineWidth = 2;
    const max = Math.max(...values, 16.67);
    values.forEach((v, i) => c.lineTo((i * 739) / Math.max(1, values.length - 1), 88 - (v * 83) / max));
    c.stroke();
  }
}
const axes = [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1)];
let rotation = "";
function gizmo(cam) {
  const key = cam.quaternion
    .toArray()
    .map((v) => v.toFixed(3))
    .join();
  if (rotation === key) return;
  rotation = key;
  const q = cam.quaternion.clone().invert();
  $("gizmo").innerHTML = axes
    .map((a, i) => [a.clone().applyQuaternion(q), i])
    .sort(([a], [b]) => a.z - b.z)
    .map(([v, i]) => {
      const c = ["#fb6862", "#a5e866", "#62a8ff"][i],
        x = 42 + v.x * 29,
        y = 42 - v.y * 29;
      return `<path d="M42 42 L${84 - x} ${84 - y}" stroke="${c}" opacity=".4"/><path d="M42 42L${x} ${y}" stroke="${c}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="7.5" fill="${c}"/><text x="${x}" y="${y + 3.5}" fill="#111" style="font:bold 10px Arial;text-shadow:none" text-anchor="middle">${"XYZ"[i]}</text>`;
    })
    .join("");
}
function update() {
  header();
  head();
  library();
  properties();
  lower();
}
async function build() {
  update();
  await eng.rebuild();
}
function ready() {
  $("status").innerHTML =
    '<i class="led"></i><span class="accent">WebGL 2.0</span>' +
    line +
    "Three.js r" +
    T.REVISION +
    line +
    "<span>" +
    esc(s.p.name) +
    "</span>";
  logs.unshift([new Date().toLocaleTimeString(), s.p.name + " / " + models[s.model] + " · 资源已载入"]);
  if (lib === 2) list();
  if (dock !== 1) lower();
}
function displayMap(k, ch) {
  const map = eng.main?.pack[k],
    slot = s.p.maps[k];
  if (s.lab === 2) {
    modal(
      "F-10 · " + slots[k][0],
      (map ? '<div class="preview" id="preview"></div>' : "") +
        help("法线对比使用固定面板。请进入资产案例编辑贴图。") +
        btn("caseEdit", "Box", "打开资产案例", "", "boxed"),
    );
    if (map) $("preview").append(preview(map, 1024));
    return;
  }
  const [en, cn] = slots[k];
  modal(
    cn + " · " + en,
    (map
      ? '<div class="preview" id="preview"></div>' +
        row(
          ["RGB", "R", "G", "B"]
            .map((t, i) => btn("ch:" + k + ":" + (i - 1), "", t, "", "", i - 1 === (ch ?? map.channel ?? -1)))
            .join("") +
            grow +
            btn("mapPng:" + k, "Download", "PNG"),
        ) +
        help(
          esc(slot.name || "FLORA · " + presets[s.p.id][1]) +
            "　" +
            map.w +
            " × " +
            map.h +
            "　" +
            (map.bytes / 1024).toFixed(1) +
            " KiB · 当前 " +
            map.img.width +
            " × " +
            map.img.height,
        ) +
        toggle("s.p.maps." + k + ".on", "启用贴图") +
        option("颜色空间", pick("space:" + k, ["Linear · 数据", "sRGB · 颜色"], "", +slot.srgb))
      : "") +
      row(
        btn("upload:" + k, "Upload", map ? "替换贴图" : "上传贴图", "", "boxed") +
          btn("restore:" + k, "RotateCcw", "恢复默认"),
      ) +
      (k === "normal"
        ? range("s.p.normal", "法线强度", "Normal Scale", 4)
        : k === "height"
          ? range("s.p.bump", "凹凸强度", "Bump", 0.1, -0.1, 0.001)
          : "") +
      help("Base Color 和 Emissive 默认为 sRGB。其他通道按线性数据读取。灰度贴图请保持 RGB 三通道相同。") +
      "<details><summary>共享 UV 变换</summary>" +
      uvPanel() +
      "</details>",
  );
  if (map) $("preview").append(preview(map, 1024, ch ?? map.channel));
}
function showORM(ch = -1) {
  const combined = orm(eng.main.pack, eng.main.p, s.limit);
  modal(
    "ORM · 通道打包",
    '<div class="preview" id="packed"></div>' +
      row(
        ["RGB", "R · AO", "G · 粗糙度", "B · 金属度"]
          .map((t, i) => btn("orm:" + (i - 1), "", t, "", "", ch === i - 1))
          .join(""),
      ) +
      help(
        combined.width +
          " × " +
          combined.height +
          " · 按原始纹理通道打包，禁用的通道填入材质常量，AO 缺省为白。",
      ) +
      row(
        btn("upload:orm", "Upload", "载入 ORM", "", "boxed") +
          btn("exportOrm", "Download", "导出 PNG", "", "primary"),
      ),
  );
  $("packed").append(preview({ img: combined }, 720, ch));
}
function file(accept, fn, multi = false) {
  dialog.close();
  const input = $("open");
  input.value = "";
  input.accept = accept;
  input.multiple = multi;
  input.onchange = async () => {
    if (!input.files.length) return;
    try {
      await fn(input.files[0], Array.from(input.files));
    } catch (e) {
      error(e.message);
    }
  };
  input.click();
}
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "FLORALAB-" + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
const downloadJSON = (data, name) =>
  download(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), name + ".json");
const png = (el, name) =>
  el.toBlob((b) => (b ? download(b, name + ".png") : error("图片编码失败")), "image/png");
const dataURL = (f) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(f);
  });
async function importTexture(k, f) {
  const src = await dataURL(f);
  await source(src, s.limit);
  const packed = k === "orm";
  for (const key of packed ? ["ao", "rough", "metal"] : [k])
    s.p.maps[key] = { ...defaultMap(key), on: true, packed, name: f.name, src, fileSize: f.size };
  if (k === "emit" && s.p.power === 0) {
    s.p.power = 1;
    s.p.emit = "#ffffff";
  }
  if (k === "height" && s.p.bump === 0) s.p.bump = 0.012;
  await build();
  notify(f.name + " 已载入");
}
async function importMesh(f, files) {
  const { GLTFLoader } = await import("../../vendor/GLTFLoader.js");
  const entry = files.find((x) => /\.gl(tf|b)$/i.test(x.name));
  if (!entry) throw Error("请选择 GLB 或 GLTF 文件");
  const manager = new T.LoadingManager(),
    urls = new Map(files.map((t) => [t.name, URL.createObjectURL(t)]));
  manager.setURLModifier((path) => {
    if (/^(data:|blob:)/.test(path)) return path;
    const url = urls.get(decodeURIComponent(path.split("/").pop()));
    if (!url) throw Error("缺少模型依赖，请一起选择 " + path);
    return url;
  });
  try {
    const { scene } = await new GLTFLoader(manager).parseAsync(await entry.arrayBuffer(), "");
    let count = 0,
      missing = false;
    const root = new T.Group();
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (o.isMesh) {
        const g = o.geometry.clone();
        g.applyMatrix4(o.matrixWorld);
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) missing = true;
        root.add(new T.Mesh(g, new T.MeshStandardMaterial()));
        count++;
        for (const m of [].concat(o.material)) for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      }
    });
    drop(scene);
    const box = new T.Box3().setFromObject(root),
      scale = (2 / box.getSize(new T.Vector3()).length()) * 1.36;
    if (!count || !Number.isFinite(scale)) throw Error("没有可预览的三角网格");
    root.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-scale);
    root.scale.setScalar(scale);
    if (eng.custom) drop(eng.custom);
    eng.custom = root;
    model(9);
    notify(missing ? "模型缺少 UV，贴图可能无法正常显示" : "已载入静态网格，应用当前材质");
  } finally {
    for (const url of urls.values()) URL.revokeObjectURL(url);
  }
}
async function exportGLB() {
  const { GLTFExporter } = await import("./lib/GLTFExporter.js");
  const root = eng.main.group.clone(true);
  root.visible = true;
  const result = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: false });
  download(new Blob([result], { type: "model/gltf-binary" }), "material.glb");
  if (s.graph.enabled) {
    downloadJSON(s.graph, "nodes");
    notify("GLB 使用底层材质，节点已单独导出");
  }
}
function record() {
  const { position } = eng.cam;
  return {
    version: 1,
    ...s,
    model: s.model === 9 ? 0 : s.model,
    cam: position.toArray(),
    target: eng.control.target.toArray(),
    br,
  };
}
const db = new Promise((resolve, reject) => {
  const req = indexedDB.open("flora-pbr-010", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("items");
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function dbOp(action, ...args) {
  const database = await db;
  return new Promise((resolve, reject) => {
    const tr = database.transaction("items", "readwrite"),
      req = tr.objectStore("items")[action](...args);
    tr.oncomplete = () => resolve(req.result);
    tr.onabort = () => reject(tr.error);
  });
}
async function store(type) {
  const name = $("saveName").value.trim();
  if (!name) throw Error("请填写名称");
  await dbOp("put", { type, name, value: type === "preset" ? { ...s.p, name } : record() }, type + "-" + name);
  dialog.close();
  notify("已保存到此浏览器 · " + name);
}
let savedKeys = [];
async function saved() {
  savedKeys = await dbOp("getAllKeys");
  modal(
    "本地预设与实验",
    savedKeys
      .map((key, i) =>
        row(
          btn(
            "read:" + i,
            key.startsWith("preset-") ? "Gem" : "FlaskConical",
            esc(key.slice(key.indexOf("-") + 1)),
            "",
            "grow listitem",
          ) + btn("delete:" + i, "Trash2", "", "删除"),
        ),
      )
      .join("") || help("还没有保存记录。可从工具栏保存实验，或在资源库另存预设。"),
  );
}
function valid(p) {
  if (!p || !Number.isInteger(p.id) || !presets[p.id]) throw Error("无法识别该材质");
  const base = preset(p.id);
  function check(template, data) {
    for (const [k, x] of Object.entries(template)) {
      if (
        !Object.hasOwn(data, k) ||
        typeof x !== typeof data[k] ||
        (typeof x === "number" && !Number.isFinite(data[k]))
      )
        throw Error("无效参数 " + k);
      if (typeof x === "object") check(x, data[k]);
    }
  }
  check(base, p);
  if (![p.color, p.emit].every((v) => /^#[a-f\d]{6}$/i.test(v))) throw Error("颜色值无效");
  for (const k of ["metal", "rough", "ao", "opacity", "coat", "coatR", "trans", "aniso"])
    if (p[k] < 0 || p[k] > 1) throw Error("材质参数越界");
  if (
    p.ior < 1 ||
    p.ior > 2.333 ||
    p.normal < 0 ||
    p.normal > 4 ||
    p.power < 0 ||
    p.power > 10 ||
    p.thick < 0 ||
    p.thick > 5 ||
    Math.abs(p.bump) > 0.1 ||
    p.uv.x < 0.1 ||
    p.uv.y < 0.1 ||
    p.uv.x > 10 ||
    p.uv.y > 10 ||
    Math.abs(p.uv.u) > 2 ||
    Math.abs(p.uv.v) > 2 ||
    Math.abs(p.uv.angle) > 180
  )
    throw Error("物理属性超出有效范围");
  for (const [k, m] of Object.entries(p.maps))
    if (!Object.hasOwn(slots, k) || (m.src && !/^data:image\/(png|webp|jpeg|avif|bmp);base64,/i.test(m.src)))
      throw Error("仅支持内嵌的本地图片");
  return p;
}
function validateSession(v) {
  const fail = () => {
    throw Error("实验数据超出范围");
  };
  for (const [k, def] of Object.entries(initial()))
    if (typeof v[k] !== typeof def || (typeof def === "number" && !Number.isFinite(v[k]))) fail();
  for (const [k, def] of Object.entries(lightDefaults))
    if (
      typeof v.light[k] !== typeof def ||
      (typeof def === "number" && !Number.isFinite(v.light[k])) ||
      (typeof def === "string" && !/^#[0-9a-f]{6}$/i.test(v.light[k]))
    )
      fail();
  for (const key of ["cam", "target"])
    if (!Array.isArray(v[key]) || v[key].length !== 3 || !v[key].every(Number.isFinite)) fail();
  for (const key of Object.keys(br)) if (!Number.isFinite(v.br?.[key])) fail();
  for (const [key, max] of Object.entries({ lab: 4, asset: 3, envB: 5, variable: 7, model: 8, mode: 12 }))
    if (!Number.isInteger(v[key]) || v[key] < 0 || v[key] > max) fail();
  if (
    v.split < 0 ||
    v.split > 100 ||
    v.a < 0 ||
    v.a > 1 ||
    v.b < 0 ||
    v.b > 1 ||
    !Number.isInteger(v.light.env) ||
    !Number.isInteger(v.light.tone) ||
    !tones[v.light.tone]
  )
    fail();
}
async function restore(v) {
  if (v.version === 1) {
    valid(v.p);
    valid(v.original);
    validate(v.graph);
    if (
      !environments[v.light.env] ||
      !modes[v.mode] ||
      !models[v.model] ||
      v.model === 9 ||
      ![512, 1024, 2048, 4096].includes(v.limit) ||
      ![0, 1, 2].includes(v.quality) ||
      ![0.5, 0.75, 1, 1.25, 1.5].includes(v.res) ||
      ![512, 1024, 2048, 4096].includes(v.shadowSize)
    )
      throw Error("实验配置无效");
    validateSession(v);
    for (const k of Object.keys(initial())) s[k] = v[k];
    br = v.br;
    eng.cam.position.fromArray(v.cam);
    eng.control.target.fromArray(v.target);
    eng.control.update();
    eng.resize();
  } else {
    valid(v);
    s.p = v;
    s.original = clone(v);
    s.graph.enabled = false;
    s.lab = 0;
    s.ab = false;
    if (v.id === 12) s.model = 8;
    else if (s.model === 8) s.model = 0;
    s.asset = 0;
    s.mode = 0;
  }
  await build();
  notify("已恢复配置");
}
function model(id) {
  if (id === 9 && !eng.custom) {
    file(".glb,.gltf,.bin,image/*", importMesh, true);
    head();
    return;
  }
  if (s.model === 8 && id !== 8 && savedSession) {
    Object.assign(s, savedSession);
    savedSession = null;
  }
  if (id === 8 && s.model !== 8) {
    savedSession = { p: s.p, original: s.original, model: s.model, graph: s.graph };
    s.p = preset(12);
    s.original = preset(12);
    s.graph = starter();
    s.asset = 0;
  }
  s.model = id;
  s.lab = 0;
  s.mode = 0;
  s.ab = false;
  s.rotation = 0;
  s.wire = false;
  if (id !== 8) s.asset = 0;
  if (id === 8) s.quality = 1;
  eng.reset();
  build();
}
function selectPreset(id) {
  s.p = preset(id);
  s.original = preset(id);
  s.graph.enabled = false;
  if (s.model === 8) {
    s.model = 0;
    savedSession = null;
    s.asset = 0;
    s.mode = 0;
  }
  if ([1, 2].includes(s.lab)) {
    s.lab = 0;
    eng.reset();
  }
  if (s.ab && [3, 4].includes(s.variable) && id !== 3) s.ab = false;
  clearCache();
  build();
}
function setLab(id) {
  if (id && s.model === 8) model(0);
  if (id) s.graph.enabled = false;
  s.lab = id;
  s.ab = false;
  s.mode = 0;
  s.spin = false;
  s.rotation = 0;
  s.wire = false;
  ins = 0;
  eng.reset();
  build();
}
function setMode(id) {
  const lab = s.lab;
  s.lab = 0;
  s.mode = id;
  header();
  head();
  properties();
  if (lab) eng.rebuild();
  else eng.refresh(true);
}
function setEnv(id) {
  s.light.env = id;
  s.light.ibl = true;
  list();
  properties();
  head();
  if (s.ab && s.variable === 7) eng.rebuild();
  else eng.refresh();
}
function applyTool(i) {
  if (i < 3) {
    tool = ["Orbit", "Hand", "ZoomIn"][i];
    eng.control.mouseButtons.LEFT = [T.MOUSE.ROTATE, T.MOUSE.PAN, T.MOUSE.DOLLY][i];
    eng.control.touches.ONE = [T.TOUCH.ROTATE, T.TOUCH.PAN, T.TOUCH.DOLLY_PAN][i];
  } else if (i === 3) {
    s.rotation = 0;
    eng.reset();
  } else {
    const k = ["spin", "wire", "grid", "axes"][i - 4];
    s[k] = !s[k];
    if (k === "grid") s.floor = s.grid;
    eng.refresh();
    properties();
  }
  head();
}
function setAB(v) {
  if (
    (v === 3 || v === 4) &&
    s.p.id !== 3 &&
    !Object.values(eng.main?.pack || {}).some((m) => Math.max(m.w, m.h) >= (v === 3 ? 2048 : 4096))
  ) {
    error("当前母版分辨率不足，请使用氧化铜或上传高分辨率贴图");
    head();
    return;
  }
  if ([2, 5, 6].includes(v) && s.graph.enabled) {
    error("请先停用节点，避免覆盖对比参数");
    head();
    return;
  }
  if (v === 1 && s.model === 9) {
    error("自定义模型缺少配套高模");
    head();
    return;
  }
  s.variable = v;
  s.ab = true;
  build();
}

const actions = {
  close: () => dialog.close(),
  disableGraph: () => {
    s.graph.enabled = false;
    applyGraph();
    lower();
  },
  caseEdit: () => {
    dialog.close();
    model(8);
  },
  nav: (i) => (i === 2 ? model(8) : i === 0 && s.model === 8 ? model(savedSession?.model || 0) : setLab(i)),
  lib: (i) => {
    lib = i;
    library();
  },
  ins: (i) => {
    ins = i;
    properties();
  },
  left: () => {
    app.classList.toggle("no-left");
    if (isSmall()) app.classList.add("no-right");
    head();
  },
  right: () => {
    app.classList.toggle("no-right");
    if (isSmall()) app.classList.add("no-left");
    head();
  },
  layout,
  full: async () => {
    if (app.classList.toggle("full")) {
      try {
        await app.requestFullscreen();
      } catch {
        notify("已进入窗口预览，Esc 退出");
      }
    } else if (document.fullscreenElement) await document.exitFullscreen();
    head();
  },
  reset: () => {
    if (ins === 0) {
      s.p = preset(s.p.id);
      s.graph.enabled = false;
      br = { angle: 42, view: 28, rough: 0.42, f0: 0.04 };
    }
    if (ins === 1) s.light = { ...lightDefaults };
    if (ins === 2) {
      s.wire = false;
      s.mode = 0;
    }
    if (ins === 3) {
      Object.assign(s, { res: 1, shadowSize: 1024, quality: 1, limit: 1024 });
      eng.resize();
    }
    build();
  },
  dock: (i) => {
    dock = i;
    app.classList.remove("no-bottom");
    app.classList.toggle("big", dock === 1);
    lower();
  },
  collapse: () => {
    app.classList.toggle("no-bottom");
    lower();
  },
  big: () => {
    app.classList.remove("no-bottom");
    app.classList.toggle("big");
    lower();
  },
  tool: applyTool,
  preset: selectPreset,
  model,
  env: setEnv,
  mode: setMode,
  ab: () => {
    if (s.ab) {
      s.ab = false;
      build();
    } else setAB(0);
  },
  snapshot: () => {
    s.original = clone(s.p);
    setAB(0);
    notify("已锁定 A 侧材质");
  },
  dual: () => {
    s.dual = !s.dual;
    head();
  },
  asset: (i) => {
    if (i === 4) {
      modal(
        "F-10 · 低模 UV 布局",
        '<div class="preview" id="atlas"></div>' +
          help("从低模顶点 UV 读取六个独立面岛。图集分辨率 768 × 512，左下为 UV 原点。"),
      );
      const low = eng.main.group;
      if (s.asset === 1) {
        import("./case.js").then(({ supply }) => {
          const temp = supply(new T.MeshStandardMaterial());
          $("atlas")?.append(uvLayout(temp));
          drop(temp);
        });
      } else $("atlas").append(uvLayout(low));
      return;
    }
    s.asset = i;
    s.mode = i === 3 ? 9 : 0;
    s.p.maps.normal.on = i === 0;
    s.ab = false;
    build();
  },
  starred: () => {
    starred = !starred;
    library();
  },
  fav: () => {
    const id = s.p.id;
    fav = fav.includes(id) ? fav.filter((x) => x !== id) : [...fav, id];
    localStorage.setItem("flora.pbr.stars", JSON.stringify(fav));
    library();
  },
  map: displayMap,
  ch: displayMap,
  orm: showORM,
  exportOrm: () => png(orm(eng.main.pack, eng.main.p, s.limit), "ORM"),
  mapPng: (k) => png(preview(eng.main.pack[k], s.limit), k),
  upload: (k) => file("image/png,image/jpeg,image/webp,image/avif,image/bmp", (f) => importTexture(k, f)),
  restore: (k) => {
    dialog.close();
    s.p.maps[k] = defaultMap(k, s.p.id);
    clearCache();
    build();
  },
  import: () =>
    menu(
      "导入",
      [
        ["glb", "Box", "GLB / GLTF 模型"],
        ["jsonIn", "FileJson", "材质或实验 JSON"],
        ["nodeIn", "Workflow", "节点配置 JSON"],
        ["upload:orm", "Blend", "ORM 通道贴图"],
        ["saved", "FolderOpen", "本地预设与实验"],
      ],
      "GLTF 请同时选择 .bin 和外部贴图。静态网格应用当前材质，不保留动画、骨骼和原材质。",
    ),
  export: () =>
    menu(
      "导出",
      [
        ["json", "FileJson", "材质参数 · JSON"],
        ["experiment", "FlaskConical", "完整实验 · JSON"],
        ["nodeOut", "Workflow", "节点配置 · JSON"],
        ["exportOrm", "Blend", "ORM 贴图 · PNG"],
        ["png", "Camera", "当前视口 · PNG"],
        ["csv", "Activity", "性能采样 · CSV"],
        ["glbOut", "Box", "当前模型与材质 · GLB"],
      ],
      "GLB 导出当前主视图的基础 PBR 属性和受支持扩展。Bump、独立透明贴图与自定义 GLSL 不可完整保留，节点需单独保存。",
    ),
  glb: () => file(".gltf,.glb,.bin,image/*", importMesh, true),
  glbOut: exportGLB,
  json: () => downloadJSON(s.p, "material"),
  experiment: () => downloadJSON(record(), "experiment"),
  nodeOut: () => downloadJSON(s.graph, "nodes"),
  jsonIn: () => file(".json", async (f) => restore(JSON.parse(await f.text()))),
  nodeIn: () =>
    file(".json", async (f) => {
      const v = JSON.parse(await f.text());
      validate(v);
      s.graph = v;
      applyGraph();
      actions.dock(1);
    }),
  png: () => {
    eng.render();
    png(eng.r.domElement, "render");
  },
  csv: () => {
    const samples = eng.history;
    if (!samples.length) throw Error("请等待首次性能采样");
    const keys = Object.keys(samples[0]);
    download(
      new Blob(
        ["\ufeff" + keys.join(",") + "\r\n" + samples.map((v) => keys.map((k) => v[k]).join(",")).join("\r\n")],
        { type: "text/csv;charset=utf-8" },
      ),
      "performance.csv",
    );
  },
  save: () => saveDialog("session"),
  savePreset: () => saveDialog("preset"),
  store,
  saved,
  read: async (i) => {
    const item = await dbOp("get", savedKeys[i]);
    dialog.close();
    await restore(item.value);
  },
  delete: (i) =>
    modal("删除本地记录", help(esc(savedKeys[i])) + btn("confirm:" + i, "Trash2", "确认删除", "", "boxed")),
  confirm: async (i) => {
    await dbOp("delete", savedKeys[i]);
    saved();
  },
  source: () =>
    modal(
      "GLSL · Fragment Shader",
      '<pre style="overflow:auto;font:12px/1.6 var(--num)">' +
        esc(eng.main?.mat.shaderSource || "请返回材质编辑并等待编译") +
        "</pre>",
      900,
    ),
};
function saveDialog(type) {
  modal(
    type === "preset" ? "另存为材质预设" : "保存实验",
    row(
      '<input id="saveName" maxlength="50" class="grow" value="' +
        esc(s.p.name) +
        '">' +
        btn("store:" + type, "Save", "保存", "", "primary"),
    ) + help("仅保存在本机浏览器，同名记录将被覆盖。自定义网格请另存 GLB，恢复实验时以 Shader Ball 代替。"),
  );
}
document.addEventListener("click", async (e) => {
  const button = e.target.closest("[data-act]");
  if (!button) return;
  const [a, ...args] = button.dataset.act.split(":");
  if (a === "fold") {
    button.nextElementSibling.classList.toggle("closed");
    button.querySelector("svg").style.transform = button.nextElementSibling.classList.contains("closed")
      ? "rotate(-90deg)"
      : "";
    return;
  }
  try {
    await actions[a](...args.map((t) => (/^-?\d+$/.test(t) ? +t : t)));
  } catch (err) {
    console.error(err);
    error(err.message);
  }
});
document.addEventListener("input", (e) => {
  const el = e.target,
    path = el.dataset.set;
  if (el.id === "find") {
    search = el.value;
    list();
    return;
  }
  if (!path) return;
  let v = el.value;
  if (el.type === "checkbox") v = el.checked;
  else if (el.type === "range" || el.type === "number") {
    if (v === "" || !el.validity.valid) return;
    v = +v;
  } else if (!/^#[\da-f]{6}$/i.test(v)) return;
  set(path, v);
  for (const other of document.querySelectorAll('[data-set="' + path + '"]')) {
    if (other !== el)
      other.value = other.type === "number" ? v.toFixed(+other.step === 1 ? 0 : +other.step < 0.01 ? 3 : 2) : v;
    if (other.type === "range")
      other.style.setProperty("--fill", ((v - other.min) / (other.max - other.min)) * 100 + "%");
  }
  if (path.startsWith("br.")) {
    brdf($("curve"), br);
    return;
  }
  if (path === "s.light.ibl" || path.includes(".maps.")) properties();
  if (path.includes(".maps.")) {
    fillMaps("tex");
    if (v && !eng.main.pack[path.split(".")[3]]) {
      eng.rebuild();
      return;
    }
  }
  if (s.ab) head();
  if (path.includes(".maps.") && s.graph.enabled) applyGraph();
  else eng.refresh(path.includes(".maps."));
});
document.addEventListener("change", async (e) => {
  const el = e.target,
    path = el.dataset.pick,
    v = +el.value;
  if (!path) {
    if (el.dataset.set && (el.type === "number" || el.className === "hex")) el.value = get(el.dataset.set);
    return;
  }
  if (path === "s.lab") return setLab(v);
  if (path === "s.model") return model(v);
  if (path === "s.mode") return setMode(v);
  if (path === "s.variable") return setAB(v);
  if (path === "s.light.env") return setEnv(v);
  if (path.startsWith("space:")) {
    const k = path.split(":")[1];
    s.p.maps[k].srgb = !!v;
    await build();
    displayMap(k);
    return;
  }
  if (path === "physical") s.p.physical = !!v;
  else if (path === "res") {
    s.res = [0.5, 0.75, 1, 1.25, 1.5][v];
    eng.resize();
    properties();
    return;
  } else if (path === "shadowSize") {
    s.shadowSize = 512 * 2 ** v;
    eng.refresh();
    properties();
    return;
  } else if (path === "limit") s[path] = 512 * 2 ** v;
  else if (path === "s.light.tone") {
    s.light.tone = v;
    eng.refresh();
    properties();
    return;
  } else set(path, v);
  build();
});
document.addEventListener("pointerdown", (e) => {
  const bar = e.target.closest(".split");
  if (!bar) return;
  bar.setPointerCapture(e.pointerId);
  bar.onpointermove = (event) => {
    const r = $("view").getBoundingClientRect();
    s.split = Math.min(98, Math.max(2, (100 * (event.clientX - r.x)) / r.width));
    bar.style.left = s.split + "%";
  };
  bar.onlostpointercapture = () => (bar.onpointermove = null);
});
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement) {
    app.classList.remove("full");
    head();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !dialog.open && app.classList.contains("full")) actions.full();
  if (e.key === "Enter" && e.target.dataset.act === "fold") e.target.click();
});
matchMedia("(max-width:900px)").addEventListener("change", layout);
$("notes").innerHTML = notes();
try {
  eng = new Engine($("view"), s, {
    gizmo,
    stats: (value) => {
      stats = value;
      report();
    },
    busy: (flag) => ($("waiting").hidden = !flag),
    error,
    ready,
  });
  $("render").addEventListener("click", (e) => {
    const hit = eng.pick(e);
    if (hit) {
      const note = "Roughness " + hit[0].toFixed(2) + " · Metallic " + hit[1].toFixed(2);
      if ($("cell")) $("cell").textContent = note;
      notify(note);
    }
  });
  layout();
  build();
} catch (e) {
  console.error(e);
  $("waiting").textContent = "无法启动 WebGL 2。请检查浏览器硬件加速与显卡支持。" + e.message;
}
