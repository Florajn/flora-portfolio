import * as T from "../../vendor/three.min.js";
export const slots = {
  base: ["Base Color", "基础颜色", "map"],
  normal: ["Normal", "法线", "normalMap"],
  rough: ["Roughness", "粗糙度", "roughnessMap", 1],
  metal: ["Metallic", "金属度", "metalnessMap", 2],
  ao: ["AO", "环境遮蔽", "aoMap", 0],
  height: ["Height", "高度", "bumpMap"],
  emit: ["Emissive", "自发光", "emissiveMap"],
  alpha: ["Opacity", "透明度", "alphaMap"],
};
export const presets = [
  [
    "抛光黄金",
    "Polished Gold",
    "#ffd16a",
    1,
    0.19,
    0.16,
    "纯金属反射由基色着色。旋转摄影棚，观察窄高光沿曲面移动。",
  ],
  [
    "拉丝金属",
    "Brushed Alloy",
    "#dce3ec",
    1,
    0.42,
    0.46,
    "定向划痕与各向异性共同拉长高光，旋转 UV 可以改变丝纹方向。",
    { aniso: 0.72 },
  ],
  [
    "生锈钢铁",
    "Rusted Steel",
    "#fff5ec",
    1,
    0.98,
    0.94,
    "氧化层是粗糙的非金属。对照金属度通道，检查锈蚀边界。",
  ],
  [
    "氧化铜",
    "Oxidized Copper",
    "#ffffff",
    0.94,
    0.84,
    0.88,
    "铜绿覆盖裸露金属。对照金属度与粗糙度，观察两种表面的反射差异。",
  ],
  ["粗糙岩石", "Basalt", "#c6bdaf", 0, 0.97, 1.34, "多尺度凹凸使高光分散，AO 只衰减间接光。"],
  [
    "大理石",
    "Marble",
    "#fffefa",
    0,
    0.34,
    0.29,
    "浅色矿物脉络搭配抛光表面。打开清漆可叠加独立高光。",
    { coat: 0.26 },
  ],
  ["木材", "Walnut", "#ffebce", 0, 0.67, 0.85, "纵向孔隙与年轮使用同一套 UV，旋转贴图可调整木纹走向。"],
  ["皮革", "Leather", "#eab99f", 0, 0.76, 1.14, "细胞状皮纹和不均匀的油脂高光共同表现软皮表面。"],
  ["混凝土", "Concrete", "#dfdfdb", 0, 0.95, 1.08, "细小孔洞影响法线和环境遮蔽。漫反射在大多数角度占主导。"],
  ["塑料", "Polymer", "#ea4029", 0, 0.38, 0.6, "非金属塑料具有无色表面高光，可通过 IOR 控制正入射反射。"],
  [
    "陶瓷",
    "Porcelain",
    "#eaf3ff",
    0,
    0.28,
    0.36,
    "透明釉层覆盖白色陶胎。提高涂层粗糙度会拓宽第二层高光。",
    { coat: 0.86, coatR: 0.09 },
  ],
  [
    "玻璃",
    "Glass",
    "#bdeaff",
    0,
    0.11,
    0.1,
    "透射使用屏幕空间背景，厚度改变折射偏移。透射与透明混合是两种机制。",
    { trans: 0.98, thick: 0.9, ior: 1.52 },
  ],
  [
    "补给箱 F-10",
    "Field Supply",
    "#ffffff",
    1,
    1,
    1,
    "六块面板共用 3 × 2 图集，亮边、凹槽、铆钉来自同一高度场。",
  ],
];
export const modes = [
  "Final Render",
  "Base Color",
  "Metallic",
  "Roughness",
  "Normal Map",
  "World Normal",
  "Ambient Occlusion",
  "Emissive",
  "UV Checker",
  "Wireframe",
  "Depth",
  "Direct Lighting",
  "Indirect Lighting",
];
export const modeCN = [
  "最终渲染",
  "基础颜色",
  "金属度",
  "粗糙度",
  "切线法线",
  "世界法线",
  "环境遮蔽",
  "自发光",
  "UV 检查",
  "线框",
  "深度",
  "直接光",
  "间接光",
];
export const tones = ["ACES Filmic", "AgX", "Neutral", "Reinhard", "Linear", "None"];
export function defaultMap(k, id) {
  return {
    on: !["emit", "alpha", "height"].includes(k) && !(k === "metal" && id >= 4 && id < 12),
    srgb: ["base", "emit"].includes(k),
    src: "",
    name: "",
    fileSize: 0,
    packed: slots[k][3] != null,
  };
}
export function preset(id) {
  const [name, , color, metal, rough, normal, , special] = presets[id];
  return {
    id,
    name,
    color,
    metal,
    rough,
    normal,
    ao: 1,
    emit: "#000000",
    power: 0,
    opacity: 1,
    physical: true,
    ior: 1.5,
    coat: 0,
    coatR: 0.16,
    trans: 0,
    thick: 0.5,
    aniso: 0,
    bump: 0.012,
    ...special,
    uv: { x: 1, y: 1, u: 0, v: 0, angle: 0 },
    maps: Object.fromEntries(Object.keys(slots).map((k) => [k, defaultMap(k, id)])),
  };
}
export const lightDefaults = {
  env: 0,
  ibl: true,
  intensity: 0.76,
  rotation: 0,
  key: "#fff3df",
  strength: 1.65,
  az: -44,
  el: 47,
  fill: 0.68,
  rim: 1.55,
  shadow: true,
  exposure: 1.02,
  tone: 0,
  bg: "#373a3f",
};
export const rad = T.MathUtils.degToRad;
export const canvas = (w, h = w) => Object.assign(document.createElement("canvas"), { width: w, height: h });
const cache = new Map();
export function clearCache() {
  cache.clear();
}
export function source(url, limit) {
  const key = limit + "|" + url;
  if (!cache.has(key)) {
    const task = (async () => {
      const blob = await (await fetch(url)).blob(),
        image = new Image(),
        u = URL.createObjectURL(blob);
      try {
        image.src = u;
        await image.decode();
      } finally {
        URL.revokeObjectURL(u);
      }
      const w = image.width,
        h = image.height,
        f = Math.min(1, limit / Math.max(w, h));
      if (!w || !h || w * h > 67108864) throw Error("贴图尺寸超出上限 8192²");
      let img = image;
      if (f < 1) {
        img = canvas(Math.max(1, Math.round(w * f)), Math.max(1, Math.round(h * f)));
        let c = img.getContext("2d");
        c.imageSmoothingQuality = "high";
        c.drawImage(image, 0, 0, img.width, img.height);
      }
      return { img, w, h, bytes: blob.size };
    })();
    cache.set(key, task);
    task.catch(() => cache.delete(key));
    if (cache.size > 12) cache.delete(cache.keys().next().value);
  }
  return cache.get(key);
}
export function mapURL(p, k, limit) {
  const s = p.maps[k];
  if (s.src) return s.src;
  if (k === "emit" || k === "alpha") return "";
  const stem = p.id === 12 ? "case" : p.id + (p.id === 3 && limit > 1024 ? "-4k" : "");
  return "./maps/" + stem + "-" + (s.packed ? "orm" : k) + (p.id === 12 ? ".png" : ".webp");
}
export async function loadMaps(p, limit, all = false) {
  const pack = {},
    pool = new Map();
  await Promise.all(
    Object.entries(p.maps).map(async ([k, s]) => {
      const url = mapURL(p, k, limit);
      if (!url || (!all && !s.on)) return;
      const { img, w, h, bytes } = await source(url, limit);
      let t = pool.get(img)?.[String(s.srgb)];
      if (!t) {
        t = new T.Texture(img);
        t.colorSpace = s.srgb ? T.SRGBColorSpace : T.NoColorSpace;
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.needsUpdate = true;
        t.anisotropy = 4;
        pool.set(img, { ...pool.get(img), [String(s.srgb)]: t });
      }
      pack[k] = { t, img, w, h, bytes, channel: s.packed ? slots[k][3] : undefined };
    }),
  );
  return pack;
}
export function release(pack) {
  for (const t of new Set(Object.values(pack).map((m) => m.t))) t.dispose();
}
export function preview(map, size = 192, ch = map?.channel) {
  if (!map) return;
  const { img } = map,
    f = Math.min(1, size / Math.max(img.width, img.height)),
    el = canvas(Math.max(1, Math.round(img.width * f)), Math.max(1, Math.round(img.height * f))),
    ctx = el.getContext("2d");
  ctx.drawImage(img, 0, 0, el.width, el.height);
  if (ch != null && ch >= 0) {
    const buf = ctx.getImageData(0, 0, el.width, el.height),
      d = buf.data;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = d[i + ch];
    ctx.putImageData(buf, 0, 0);
  }
  return el;
}
export function orm(pack, p, limit) {
  const keys = ["ao", "rough", "metal"],
    inputs = keys.map((k) => p.maps[k].on && pack[k]);
  const side = (axis) => Math.min(limit, Math.max(1, ...inputs.map((m) => m?.img[axis] || 0)));
  const w = side("width"),
    h = side("height"),
    out = canvas(w, h),
    ctx = out.getContext("2d", { willReadFrequently: true }),
    buf = ctx.createImageData(w, h);
  buf.data.fill(255);
  inputs.forEach((m, i) => {
    let data;
    if (m) {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(m.img, 0, 0, w, h);
      data = ctx.getImageData(0, 0, w, h).data;
    }
    for (let j = 0; j < w * h; j++)
      buf.data[j * 4 + i] = data ? data[j * 4 + i] : 255 * [1, p.rough, p.metal][i];
  });
  ctx.putImageData(buf, 0, 0);
  return out;
}
export function paint(m, p, pack, wire, flip = true) {
  m.color.set(p.color);
  m.metalness = p.metal;
  m.roughness = p.rough;
  m.normalScale.setScalar(p.normal);
  m.aoMapIntensity = p.ao;
  m.emissive.set(p.emit);
  m.emissiveIntensity = p.power;
  m.opacity = p.opacity;
  m.wireframe = wire;
  m.bumpScale = p.bump;
  let changed = false;
  for (const [k, [, , slot]] of Object.entries(slots)) {
    const t = p.maps[k].on ? pack[k]?.t : null;
    if (t) {
      if (t.flipY !== flip) {
        t.flipY = flip;
        t.needsUpdate = true;
      }
      const { x, y, u, v, angle } = p.uv;
      t.repeat.set(x, y);
      t.offset.set(u, v);
      t.center.set(0.5, 0.5);
      t.rotation = rad(angle);
    }
    if (m[slot] !== (t || null)) {
      changed = true;
      m[slot] = t || null;
    }
  }
  const transparent = p.opacity < 1 || !!m.alphaMap;
  if (m.transparent !== transparent) {
    m.transparent = transparent;
    m.depthWrite = !transparent;
    changed = true;
  }
  if (m.isMeshPhysicalMaterial) {
    m.ior = p.ior;
    m.clearcoat = p.coat;
    m.clearcoatRoughness = p.coatR;
    m.transmission = p.trans;
    m.thickness = p.thick;
    m.anisotropy = p.aniso;
  }
  if (changed) m.needsUpdate = true;
}
export function shader(m, mode, graph = {}) {
  const views = [
    "",
    "diffuseColor.rgb",
    "vec3(metalnessFactor)",
    "vec3(roughnessFactor)",
    "labTangent",
    "inverseTransformDirection(normal,viewMatrix)*0.5+0.5",
    "vec3(labAO)",
    "totalEmissiveRadiance",
    "vec3(0.06+0.83*mod(dot(floor(vUv*10.),vec2(1.)),2.))",
    "",
    "vec3(clamp(.5+(length(cameraPosition)-vViewPosition.z)*.34,0.,1.))",
    "reflectedLight.directDiffuse+reflectedLight.directSpecular",
    "reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular",
  ];
  m.defines = { ...m.defines, USE_UV: "" };
  m.toneMapped = !mode || mode >= 11 || mode === 7;
  m.customProgramCacheKey = () => mode + JSON.stringify(graph);
  m.onBeforeCompile = (s) => {
    let code = s.fragmentShader
      .replace(
        "#include <normal_fragment_maps>",
        `vec3 labTangent=vec3(.5,.5,1.);
 ${graph.code || ""}
 ${T.ShaderChunk.normal_fragment_maps.replace("mapN.xy *= normalScale;", graph.normal ? "mapN.xy *= " + graph.normal + ";" : "mapN.xy *= normalScale;").replace("normal = normalize( tbn * mapN );", "labTangent=normalize(mapN)*.5+.5;normal = normalize( tbn * mapN );")}
 #if defined(USE_NORMALMAP) && defined(USE_BUMPMAP)
 normal=perturbNormalArb(-vViewPosition,normal,dHdxy_fwd(),faceDirection);
 #endif`,
      )
      .replace(
        "#include <aomap_fragment>",
        `#include <aomap_fragment>
 float labAO=1.;
 #ifdef USE_AOMAP
 labAO=ambientOcclusion;
 #endif`,
      );
    if (views[mode])
      code = code.replace(
        "#include <opaque_fragment>",
        `outgoingLight=${views[mode]};
 #include <opaque_fragment>`,
      );
    if ([2, 3, 4, 5, 6, 8, 10].includes(mode)) code = code.replace("#include <colorspace_fragment>", "");
    s.fragmentShader = code;
    m.shaderSource = code;
  };
  m.needsUpdate = true;
}
