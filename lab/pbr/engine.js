import * as T from "../../vendor/three.min.js";
import { OrbitControls } from "./lib/OrbitControls.js";
import { makeStudio, makeModel, part, drop } from "./studio.js";
import { supply, loadCase } from "./case.js";
import { rad, loadMaps, release, paint, shader, canvas, preset, lightDefaults } from "./material.js";
import { compile } from "./graph.js";

export const compare = [
  "原始 / 当前",
  "低模 / 高模",
  "无贴图 / 有贴图",
  "1K / 2K",
  "2K / 4K",
  "粗糙度",
  "金属度",
  "不同环境",
];
export function initial() {
  return {
    p: preset(3),
    original: preset(3),
    model: 0,
    light: { ...lightDefaults },
    mode: 0,
    lab: 0,
    asset: 0,
    ab: false,
    dual: false,
    split: 50,
    variable: 0,
    a: 0.1,
    b: 0.88,
    envB: 3,
    floor: true,
    grid: true,
    axes: false,
    wire: false,
    spin: false,
    rotation: 0,
    quality: 1,
    res: 1,
    limit: 1024,
    shadowSize: 1024,
    graph: { nodes: [], edges: [], enabled: false },
    saved: null,
  };
}
function timer(gl) {
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  let pending = [],
    current,
    value = null;
  return {
    begin() {
      if (!ext) return;
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (pending.length && (disjoint || gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE))) {
        const q = pending.shift();
        value = disjoint ? null : gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        gl.deleteQuery(q);
      }
      if (pending.length < 6) {
        current = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, current);
      }
    },
    end() {
      if (current) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        pending.push(current);
        current = null;
      }
      return value;
    },
  };
}
export class Engine {
  constructor(host, state, ui) {
    this.host = host;
    this.s = state;
    this.ui = ui;
    this.views = [];
    this.epoch = 0;
    this.history = [];
    const r = (this.r = new T.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    }));
    this.clock = timer(r.getContext());
    this.studio = makeStudio(r);
    host.prepend(r.domElement);
    r.domElement.id = "render";
    r.setPixelRatio(1);
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    r.info.autoReset = false;
    r.debug.onShaderError = (gl, program, vs, fs) => {
      ui.error(gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(vs) || gl.getProgramInfoLog(program));
    };
    const cam = (this.cam = new T.PerspectiveCamera(34, 1, 0.035, 90));
    this.control = new OrbitControls(cam, r.domElement);
    this.control.enableDamping = true;
    this.control.minDistance = 1.1;
    this.control.maxDistance = 15;
    this.control.maxPolarAngle = Math.PI * 0.55;
    this.reset();
    this.scene = new T.Scene();
    const scene = this.scene;
    this.key = new T.DirectionalLight(0xfff0dc, 2);
    this.key.shadow.normalBias = 0.012;
    this.key.shadow.bias = -0.00015;
    Object.assign(this.key.shadow.camera, { left: -2, right: 2, bottom: -2, top: 2, near: 0.1, far: 16 });
    this.key.shadow.camera.updateProjectionMatrix();
    this.fill = new T.DirectionalLight(0xdce8ff, 1);
    this.fill.position.set(3, 1, 2);
    this.rim = new T.DirectionalLight(0xe1edff, 3);
    this.rim.position.set(1.5, 2, -3);
    scene.add(this.key, this.fill, this.rim);
    this.grid = new T.GridHelper(22, 55, 0x989ea5, 0x7d838c);
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.146;
    this.grid.material.depthWrite = false;
    this.grid.material.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        "#include <opaque_fragment>",
        "diffuseColor.a*=1.0-smoothstep(4.,10.,gl_FragCoord.w>0.?1./gl_FragCoord.w:20.);\n#include <opaque_fragment>",
      );
    };
    this.axes = new T.AxesHelper(1.6);
    this.floor = part(scene, new T.PlaneGeometry(40, 40), new T.ShadowMaterial({ opacity: 0.22 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.castShadow = false;
    this.contact = part(
      scene,
      new T.PlaneGeometry(3, 3),
      new T.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        color: 0,
        map: this.blob(),
        opacity: 0.88,
      }),
    );
    this.contact.rotation.x = -Math.PI / 2;
    this.contact.castShadow = false;
    scene.add(this.grid, this.axes);
    this.bg = canvas(512, 512);
    this.back = new T.CanvasTexture(this.bg);
    this.back.colorSpace = T.SRGBColorSpace;
    scene.background = this.back;
    this.scene.fog = new T.FogExp2(0x2d3033, 0.0);
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.visible = true;
    if ("IntersectionObserver" in window)
      new IntersectionObserver(([entry]) => {
        this.visible = entry.isIntersecting;
        this.start = performance.now();
        this.frames = 0;
      }).observe(host);
    this.start = performance.now();
    this.last = this.start;
    this.frames = 0;
    document.addEventListener("visibilitychange", () => {
      this.start = performance.now();
      this.frames = 0;
    });
    r.setAnimationLoop((t) => this.tick(t));
  }
  blob() {
    const c = canvas(256),
      ctx = c.getContext("2d"),
      g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [x, a] of [
      [0, 1],
      [0.46, 0.91],
      [0.63, 0.49],
      [0.82, 0.08],
      [1, 0],
    ])
      g.addColorStop(x, "rgba(0,0,0," + a + ")");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return new T.CanvasTexture(c);
  }
  background(hex) {
    if (this.hex === hex) return;
    this.hex = hex;
    const ctx = this.bg.getContext("2d"),
      gradient = ctx.createRadialGradient(252, 200, 15, 256, 220, 380);
    for (const [at, f] of [
      [0, 2.2],
      [0.54, 1.08],
      [1, 0.235],
    ])
      gradient.addColorStop(at, "#" + new T.Color(hex).multiplyScalar(f).getHexString());
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 512);
    this.back.needsUpdate = true;
  }
  resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    const f = Math.min(devicePixelRatio, 2) * this.s.res;
    this.r.setSize(Math.max(2, Math.round(w * f)), Math.max(2, Math.round(h * f)), false);
  }
  reset() {
    const matrix = this.s.lab === 1;
    this.cam.position.set(0, matrix ? 0 : 1.29, matrix ? 5.36 : 5.48);
    this.control.target.set(0, matrix ? 0 : -0.315, 0);
    this.control.update();
  }
  async rebuild() {
    const seq = ++this.epoch,
      s = this.s;
    this.ui.busy(true);
    const defs = this.plan(),
      next = [];
    try {
      if (s.model === 8 || s.lab === 2) await loadCase();
      for (const d of defs) {
        const match = next.find((v) => v.p === d.p && v.limit === d.limit && !d.bare && !v.bare);
        const pack = d.bare
          ? {}
          : match
            ? match.pack
            : await loadMaps(d.p, d.limit, d.main || defs.some((o) => o.p === d.p && o.main));
        if (seq !== this.epoch) {
          release(pack);
          break;
        }
        const mat = d.p.physical ? new T.MeshPhysicalMaterial() : new T.MeshStandardMaterial();
        const v = { ...d, pack, mat, group: new T.Group() };
        next.push(v);
        if (d.matrix) {
          v.cells = [];
          for (let j = 0; j < 5; j++)
            for (let i = 0; i < 5; i++) {
              const mm = new T.MeshStandardMaterial({ metalness: j / 4, roughness: i / 4, color: s.p.color });
              const sphere = part(
                v.group,
                new T.SphereGeometry(0.241, 48, 32),
                mm,
                (i - 2) * 0.563,
                (j - 2) * 0.563,
              );
              sphere.userData.cell = [i / 4, j / 4];
              v.cells.push(sphere);
            }
        } else {
          const obj = d.panel
            ? supply(mat, d.high, true)
            : s.model === 8
              ? supply(mat, d.high)
              : s.model === 9
                ? this.custom.clone(true)
                : makeModel(s.model, mat, d.q);
          if (s.model === 9 && !d.panel)
            obj.traverse((o) => {
              if (o.isMesh) {
                o.geometry = o.geometry.clone();
                o.material = mat;
                o.castShadow = true;
                o.receiveShadow = true;
              }
            });
          v.group.add(obj);
          v.accents = new Set();
          obj.traverse((o) => {
            if (o.isMesh && o.material !== mat) v.accents.add(o.material);
          });
        }
        v.bottom = new T.Box3().setFromObject(v.group).min.y;
      }
      if (seq !== this.epoch) {
        next.forEach(clean);
        return;
      }
      this.views.forEach(clean);
      this.views = next;
      for (const v of next) this.scene.add(v.group);
      this.refresh(true);
      this.start = performance.now();
      this.frames = 0;
      this.ui.ready();
    } catch (e) {
      if (next !== this.views) next.forEach(clean);
      if (seq === this.epoch) this.ui.error(e.message);
      console.error(e);
    } finally {
      if (seq === this.epoch) this.ui.busy(false);
    }
  }
  plan() {
    const s = this.s,
      base = { p: s.p, q: s.quality, main: true, limit: s.limit, high: s.asset === 1 };
    if (s.lab === 1) return [{ ...base, matrix: true }];
    if (s.lab === 2) {
      const panel = preset(12);
      return [0, 0.35, 1, 2.5, 0].map((normal, i) => ({
        ...base,
        p: panel,
        panel: true,
        normal,
        high: i === 4,
        main: i === 2,
      }));
    }
    if (s.lab === 3) return [0, 1, 3, 4].map((env, i) => ({ ...base, env, main: i === 0 }));
    if (!s.ab) return [base];
    const a = { ...base, main: false },
      b = { ...base };
    switch (s.variable) {
      case 0:
        a.p = s.original;
        break;
      case 1:
        a.q = 0;
        b.q = 2;
        a.high = false;
        b.high = true;
        break;
      case 2:
        a.bare = true;
        break;
      case 3:
      case 4:
        a.limit = s.variable === 3 ? 1024 : 2048;
        b.limit = 2 * a.limit;
        break;
      case 5:
      case 6:
        a.side = "a";
        b.side = "b";
        break;
      case 7:
        a.env = s.light.env;
        b.env = s.envB;
        break;
    }
    return [a, b];
  }
  get main() {
    return this.views.find((v) => v.main);
  }
  refresh(recompile = false) {
    const s = this.s,
      l = s.light;
    const r = this.r;
    r.toneMapping = [
      T.ACESFilmicToneMapping,
      T.AgXToneMapping,
      T.NeutralToneMapping,
      T.ReinhardToneMapping,
      T.LinearToneMapping,
      T.NoToneMapping,
    ][l.tone];
    r.toneMappingExposure = l.exposure;
    this.background(l.bg);
    this.key.position.setFromSphericalCoords(5, rad(90 - l.el), rad(l.az));
    this.key.color.set(l.key);
    this.key.intensity = l.strength;
    this.fill.intensity = l.fill;
    this.rim.intensity = l.rim;
    this.key.castShadow = l.shadow;
    const shadow = this.key.shadow;
    if (shadow.mapSize.x !== s.shadowSize) {
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.setScalar(s.shadowSize);
    }
    this.scene.environmentRotation.y = rad(l.rotation);
    this.scene.environmentIntensity = l.intensity;
    for (const v of this.views) {
      if (v.matrix) {
        v.cells.forEach((o) => {
          o.material.color.set(s.p.color);
          o.material.wireframe = s.wire;
        });
        continue;
      }
      const p = { ...v.p },
        m = v.mat,
        mode = s.lab ? 0 : s.mode;
      if (v.panel || (v.high && s.model === 8)) {
        p.normal = v.normal ?? 0;
        p.maps = { ...p.maps, normal: { ...p.maps.normal, on: !!p.normal } };
      }
      if (v.side) p[s.variable === 5 ? "rough" : "metal"] = s[v.side];
      const pack = v.bare ? {} : v.pack;
      paint(m, p, pack, s.wire || mode === 9, s.model !== 9);
      if (recompile) {
        let graph = {};
        if (!s.lab && s.graph.enabled && !v.bare && !(s.ab && s.variable === 0 && !v.main)) {
          try {
            graph = compile(s.graph, p, pack);
          } catch (e) {
            this.ui.error(e.message);
          }
        }
        shader(m, mode, graph);
        for (const accent of v.accents) shader(accent, mode);
      }
      for (const accent of v.accents) {
        accent.wireframe = s.wire || mode === 9;
      }
    }
  }
  viewRect(i, w, h) {
    const s = this.s,
      n = this.views.length;
    if (n === 4) return [((i % 2) * w) / 2, i < 2 ? h / 2 : 0, w / 2, h / 2];
    if (n === 5) return i < 3 ? [(i * w) / 3, h / 2, w / 3, h / 2] : [((i - 3) * w) / 2, 0, w / 2, h / 2];
    if (n === 2 && s.dual) return [(i * w) / 2, 0, w / 2, h];
    return [0, 0, w, h];
  }
  render() {
    const { s, scene, cam, r } = this,
      w = r.domElement.width,
      h = r.domElement.height;
    const envs = this.views.map((v) =>
      s.light.ibl || v.env != null ? this.studio.get(v.env ?? s.light.env) : null,
    );
    r.info.reset();
    const n = this.views.length;
    r.setScissorTest(n > 1);
    this.views.forEach((v, i) => {
      for (const other of this.views) other.group.visible = v === other;
      const matView = !s.lab || s.lab === 4;
      this.floor.visible = s.floor && matView && s.light.shadow;
      this.contact.visible = this.floor.visible;
      this.grid.visible = s.grid && matView;
      this.axes.visible = s.axes;
      this.floor.position.y = v.bottom - 0.008;
      this.grid.position.y = v.bottom - 0.003;
      this.contact.position.y = v.bottom - 0.001;
      this.contact.scale.setScalar(s.model === 1 ? 0.72 : 1);
      v.group.rotation.y = s.rotation;
      scene.environment = envs[i];
      const rect = this.viewRect(i, w, h),
        aspect = rect[2] / rect[3];
      cam.aspect = aspect;
      cam.zoom =
        Math.min(1, aspect * (v.panel ? 1.2 : 1)) *
        (v.panel ? 1.08 : v.matrix ? 0.91 : s.model === 8 ? 1 : 1.03);
      cam.updateProjectionMatrix();
      r.setViewport(...rect);
      if (n === 2 && !s.dual) {
        const x = Math.round((w * s.split) / 100);
        r.setScissor(i ? x : 0, 0, i ? w - x : x, h);
      } else r.setScissor(...rect);
      r.render(scene, cam);
    });
    r.setScissorTest(false);
  }
  pick(e) {
    const v = this.main;
    if (!v?.matrix) return;
    const rect = this.host.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      ),
      this.cam,
    );
    return ray.intersectObjects(v.cells)[0]?.object.userData.cell;
  }
  tick(t) {
    if (!this.views.length || document.hidden || !this.visible) {
      this.start = t;
      return;
    }
    if (this.s.spin) this.s.rotation += Math.min(0.08, (t - this.last) / 1000) * 0.46;
    this.last = t;
    this.control.update();
    this.clock.begin();
    this.render();
    const gpu = this.clock.end();
    this.ui.gizmo(this.cam);
    this.frames++;
    if (t - this.start > 650 && this.frames >= 2) {
      const dt = (t - this.start) / this.frames;
      this.frames = 0;
      this.start = t;
      const stats = this.stats(dt, gpu);
      this.history.push(stats);
      if (this.history.length > 600) this.history.shift();
      this.ui.stats(stats);
    }
  }
  stats(dt, gpu) {
    let vertices = 0;
    const mats = new Set(),
      tex = new Set();
    for (const v of this.views)
      v.group.traverse((o) => {
        if (!o.geometry) return;
        vertices += o.geometry.attributes.position.count * (o.isInstancedMesh ? o.count : 1);
        mats.add(o.material);
        for (const t of Object.values(o.material)) if (t?.isTexture) tex.add(t);
      });
    const sizes = Array.from(tex, (t) => [t.image.width, t.image.height]),
      dom = this.r.domElement;
    return {
      time: new Date().toISOString(),
      fps: +(1000 / dt).toFixed(1),
      ms: +dt.toFixed(2),
      gpu: gpu == null ? "不可用" : +gpu.toFixed(2),
      calls: this.r.info.render.calls,
      tris: this.r.info.render.triangles,
      vertices,
      materials: mats.size,
      textures: tex.size,
      sizes: [...new Set(sizes.map((d) => d.join("×")))].join(" / ") || "—",
      MiB: +(sizes.reduce((n, [w, h]) => n + (w * h * 4 * 4) / 3, 0) / 1048576).toFixed(2),
      resolution: dom.width + "×" + dom.height,
      dpr: devicePixelRatio,
      model: this.s.model,
      preset: this.s.p.id,
      view: this.s.mode,
      lab: this.s.lab,
      comparison: this.s.ab ? this.s.variable : "",
      environment: this.s.light.env,
      metallic: this.s.p.metal,
      roughness: this.s.p.rough,
      shadow: this.s.light.shadow ? this.s.shadowSize : 0,
      quality: this.s.quality,
      textureCap: this.s.limit,
    };
  }
}
function clean(v) {
  release(v.pack);
  drop(v.group);
  v.mat.dispose();
}
