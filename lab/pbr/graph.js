import { slots } from "./material.js";
import { Color } from "../../vendor/three.min.js";
const types = {
  Color: [],
  Float: [],
  UV: [],
  "Texture Sample": ["UV"],
  Multiply: ["A", "B"],
  Add: ["A", "B"],
  Lerp: ["A", "B", "T"],
  Clamp: ["值", "Min", "Max"],
  "Normal Strength": ["强度"],
  "PBR Output": ["Base Color", "Metallic", "Roughness", "Normal Scale"],
};
const output = "PBR Output",
  sample = "Texture Sample";
const node = (id, type, x, y, value = 0.5) => ({ id, type, x, y, value });
export function starter() {
  return {
    enabled: false,
    nodes: [
      node(1, "Color", 18, 28, "#ffaa74"),
      node(2, "Float", 18, 147, 0.32),
      node(3, "Multiply", 214, 38),
      node(4, output, 422, 38),
    ],
    edges: [
      [1, 3, 0],
      [2, 3, 1],
      [3, 4, 0],
      [2, 4, 2],
    ],
  };
}
const scalar = (x) => Number(x).toFixed(6);
export function validate(g) {
  if (
    !Array.isArray(g?.nodes) ||
    g.nodes.length > 80 ||
    !Array.isArray(g?.edges) ||
    g.edges.length > 300 ||
    typeof g.enabled !== "boolean"
  )
    throw Error("节点图格式不正确");
  const ids = new Map();
  for (const n of g.nodes) {
    if (
      !Number.isSafeInteger(n.id) ||
      n.id <= 0 ||
      ids.has(n.id) ||
      !Object.hasOwn(types, n.type) ||
      ![n.x, n.y].every(Number.isFinite)
    )
      throw Error("节点编号、位置或类型无效");
    if (
      n.type === "Color"
        ? !/^#[0-9a-f]{6}$/i.test(n.value)
        : n.type === sample
          ? !Object.hasOwn(slots, n.value)
          : !Number.isFinite(n.value) || Math.abs(n.value) > 10000
    )
      throw Error("节点参数无效");
    ids.set(n.id, n);
  }
  if (g.nodes.filter((n) => n.type === output).length !== 1) throw Error("需要一个 PBR Output 节点");
  const connections = new Set();
  for (const [from, to, index] of g.edges) {
    const pin = to + "-" + index;
    if (
      !ids.has(from) ||
      ids.get(from).type === output ||
      !Number.isInteger(index) ||
      !types[ids.get(to)?.type]?.[index] ||
      connections.has(pin)
    )
      throw Error("端口无效或重复");
    connections.add(pin);
  }
  return generate(g);
}
export function compile(g, p, pack) {
  validate(g);
  return generate(g, p, pack);
}
function generate(g, p, pack) {
  const visiting = new Set(),
    done = new Map();
  const inputs = (id, i) => g.edges.find(([, b, j]) => id === b && j === i)?.[0];
  let code = "",
    normal = "";
  function visit(id) {
    if (visiting.has(id)) throw Error("检测到循环依赖，已取消连线");
    if (done.has(id)) return done.get(id);
    visiting.add(id);
    const n = g.nodes.find((x) => x.id === id),
      t = n.type;
    const args = types[t].map((_, i) => (inputs(id, i) ? visit(inputs(id, i)) : null));
    const expect = (i, type, def) => {
      if (args[i] && args[i].type !== type) throw Error(t + " · " + types[t][i] + " 需要 " + type);
      return args[i]?.name || def;
    };
    let expr = "",
      type = "float",
      name = "floraN" + id;
    if (t === "Color") {
      type = "vec3";
      expr = "vec3(" + new Color(n.value).toArray().map(scalar).join(",") + ")";
    }
    if (t === "Float") expr = scalar(n.value);
    if (t === "UV") {
      type = "vec2";
      expr = "vUv*" + scalar(n.value);
    }
    if (t === sample) {
      const key = n.value,
        [, , slot, ch] = slots[key],
        uv = expect(0, "vec2", "v" + slot[0].toUpperCase() + slot.slice(1) + "Uv");
      type = ["base", "normal", "emit"].includes(key) ? "vec3" : "float";
      if (p && (!p.maps[key].on || !pack[key])) throw Error("节点需要启用 " + slots[key][0] + " 贴图");
      const swizzle = type === "vec3" ? "rgb" : ["r", "g", "b"][ch ?? (key === "alpha" ? 1 : 0)];
      expr = "texture2D(" + slot + "," + uv + ")." + swizzle;
    }
    if (["Multiply", "Add", "Lerp", "Clamp"].includes(t)) {
      const first = args[0]?.type,
        second = args[1]?.type;
      if (args.some((a) => a?.type === "vec2")) throw Error("UV 只能连接 Texture Sample");
      type = first === "vec3" || (t !== "Clamp" && second === "vec3") ? "vec3" : "float";
      const wrap = (i, def) => type + "(" + (args[i]?.name || def) + ")";
      const a = wrap(0, "0.0"),
        b = wrap(1, "1.0");
      if (t === "Clamp")
        expr = "clamp(" + a + "," + expect(1, "float", "0.0") + "," + expect(2, "float", "1.0") + ")";
      else if (t === "Lerp") expr = "mix(" + a + "," + b + "," + expect(2, "float", "0.5") + ")";
      else expr = a + (t === "Add" ? "+" : "*") + b;
    }
    if (t === "Normal Strength") expr = "max(0.0," + expect(0, "float", "1.0") + "*" + scalar(n.value) + ")";
    if (t === output) {
      const targets = ["diffuseColor.rgb", "metalnessFactor", "roughnessFactor"];
      targets.forEach((dst, i) => {
        const src = expect(i, i ? "float" : "vec3", "");
        if (src) code += dst + " = clamp(" + src + ",0.0,1.0);\n";
      });
      normal = expect(3, "float", "");
      if (normal && p && (!p.maps.normal.on || !pack.normal)) throw Error("Normal Scale 需要启用法线贴图");
    } else code += type + " " + name + " = " + expr + ";\n";
    const r = { type, name };
    visiting.delete(id);
    done.set(id, r);
    return r;
  }
  visit(g.nodes.find((n) => n.type === output).id);
  if (!p) g.nodes.forEach((n) => visit(n.id));
  return { code, normal };
}
export function drawGraph(el, g, apply, error, save) {
  let pending = null;
  el.innerHTML =
    '<div class="graphbar row"><select class="grow" aria-label="节点类型">' +
    Object.keys(types)
      .filter((t) => t !== output)
      .map((t) => "<option>" + t + "</option>")
      .join("") +
    '</select><button id="addNode" class="boxed">＋ 添加</button><button id="toggleGraph"></button><button id="saveGraph">保存 JSON</button><span class="dim">先点输出，再点输入 · 点击连线删除</span></div><div class="graphwrap"><div class="graph"></div></div>';
  const board = el.querySelector(".graph"),
    enable = el.querySelector("#toggleGraph"),
    wrap = board.parentNode;
  function redraw() {
    enable.textContent = g.enabled ? "已启用" : "启用节点";
    enable.className = g.enabled ? "primary" : "boxed";
    board.style.width = Math.max(780, ...g.nodes.map((n) => n.x + 180)) + "px";
    board.style.height = Math.max(310, ...g.nodes.map((n) => n.y + 200)) + "px";
    board.innerHTML =
      '<svg width="100%" height="100%"></svg>' +
      g.nodes
        .map((n) => {
          const inputs = types[n.type]
            .map((v, i) => '<button class="port" data-in="' + i + '">●　' + v + "</button>")
            .join("");
          const param =
            n.type === sample
              ? '<select aria-label="采样贴图">' +
                Object.entries(slots)
                  .map(
                    ([k, [v]]) =>
                      '<option value="' + k + '" ' + (k === n.value ? "selected" : "") + ">" + v + "</option>",
                  )
                  .join("") +
                "</select>"
              : ["Float", "UV", "Normal Strength", "Color"].includes(n.type)
                ? '<input aria-label="' +
                  n.type +
                  '" type="' +
                  (n.type === "Color" ? "color" : "number") +
                  '" value="' +
                  n.value +
                  '" step=".01">'
                : "";
          return (
            '<section data-node="' +
            n.id +
            '"><div class="handle">' +
            n.type +
            (n.type === output ? "" : "<button data-del>×</button>") +
            "</div>" +
            inputs +
            param +
            (n.type === output ? "" : '<button data-out class="port out">输出　●</button>') +
            "</section>"
          );
        })
        .join("");
    for (const n of g.nodes) {
      const box = board.querySelector('[data-node="' + n.id + '"]');
      function place() {
        box.style.left = n.x + "px";
        box.style.top = n.y + "px";
      }
      place();
      const handle = box.firstElementChild;
      handle.onpointerdown = (e) => {
        if (e.target !== handle) return;
        handle.setPointerCapture(e.pointerId);
        const x = e.clientX - n.x,
          y = e.clientY - n.y;
        handle.onpointermove = (ev) => {
          n.x = Math.max(0, ev.clientX - x);
          n.y = Math.max(0, ev.clientY - y);
          place();
          lines();
        };
        handle.onlostpointercapture = () => {
          handle.onpointermove = null;
          redraw();
        };
      };
      const del = box.querySelector("[data-del]"),
        out = box.querySelector("[data-out]"),
        input = box.querySelector("input,select");
      if (del)
        del.onclick = () => {
          g.nodes = g.nodes.filter((v) => v !== n);
          g.edges = g.edges.filter(([a, b]) => a !== n.id && b !== n.id);
          pending = null;
          redraw();
          apply();
        };
      if (out)
        out.onclick = () => {
          board.querySelectorAll(".out").forEach((b) => b.classList.remove("active"));
          pending = n.id;
          out.classList.add("active");
        };
      if (input)
        input.onchange = () => {
          const old = n.value;
          n.value = input.type === "number" ? +input.value : input.value;
          try {
            validate(g);
            apply();
          } catch (e) {
            error(e.message);
            n.value = old;
            redraw();
          }
        };
      box.querySelectorAll("[data-in]").forEach(
        (b) =>
          (b.onclick = () => {
            if (!pending) {
              error("请先点选节点右侧输出端口");
              return;
            }
            const slot = +b.dataset.in;
            const edges = g.edges
              .filter(([, to, i]) => to !== n.id || i !== slot)
              .concat([[pending, n.id, slot]]);
            try {
              validate({ ...g, edges });
              g.edges = edges;
              apply();
            } catch (e) {
              error(e.message);
            }
            pending = null;
            redraw();
          }),
      );
    }
    lines();
  }
  function lines() {
    const base = board.getBoundingClientRect(),
      svg = board.firstElementChild;
    svg.innerHTML = g.edges
      .map(([a, b, i], j) => {
        const rect = (id, port) =>
          board.querySelector('[data-node="' + id + '"] ' + port).getBoundingClientRect();
        const r = rect(a, "[data-out]"),
          t = rect(b, '[data-in="' + i + '"]');
        const x = r.right - base.x - 10,
          y = r.top - base.y + r.height / 2,
          u = t.x - base.x + 10,
          v = t.top - base.y + t.height / 2;
        return (
          '<path data-edge="' +
          j +
          '" d="M' +
          x +
          " " +
          y +
          " C" +
          (x + 68) +
          " " +
          y +
          " " +
          (u - 68) +
          " " +
          v +
          " " +
          u +
          " " +
          v +
          '" />'
        );
      })
      .join("");
    svg.querySelectorAll("path").forEach(
      (p) =>
        (p.onclick = () => {
          g.edges.splice(+p.dataset.edge, 1);
          redraw();
          apply();
        }),
    );
  }
  el.querySelector("#addNode").onclick = () => {
    const type = el.querySelector("select").value,
      id = Math.max(...g.nodes.map((n) => n.id)) + 1;
    if (id > 100000 || g.nodes.length >= 80) {
      error("已达到 80 个节点上限");
      return;
    }
    const x = 42 + (id % 4) * 148 + wrap.scrollLeft,
      y = 182 + Math.floor(g.nodes.length / 5) * 130;
    g.nodes.push(node(id, type, x, y, type === "Color" ? "#ffffff" : type === sample ? "base" : 1));
    redraw();
    wrap.scrollTop = y - 60;
  };
  enable.onclick = () => {
    g.enabled = !g.enabled;
    redraw();
    apply();
  };
  el.querySelector("#saveGraph").onclick = save;
  redraw();
}
