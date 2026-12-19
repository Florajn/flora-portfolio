import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { preset, slots, paint, shader, modes, mapURL } from "../lab/pbr/material.js";
import { hdri, makeModel, drop } from "../lab/pbr/studio.js";
import { starter, compile, validate } from "../lab/pbr/graph.js";
import { Engine, initial } from "../lab/pbr/engine.js";
import { pbrProject } from "../lab/pbr/catalog.js";
import * as T from "../vendor/three.min.js";

test("EXP-010 catalog entry, local assets and channel policy", () => {
  assert.equal(pbrProject.category, "prototype");
  assert.ok(existsSync("." + pbrProject.cover));
  for (let i = 0; i <= 12; i++) {
    const p = preset(i);
    assert.equal(p.maps.base.srgb, true);
    assert.equal(p.maps.emit.srgb, true);
    for (const key of Object.keys(slots)) {
      if (!["base", "emit"].includes(key)) assert.equal(p.maps[key].srgb, false);
      for (const size of [1024, 4096]) {
        const url = mapURL(p, key, size);
        if (url) assert.ok(existsSync(new URL("../lab/pbr/" + url, import.meta.url)), url);
      }
    }
  }
  assert.deepEqual(
    ["ao", "rough", "metal"].map((k) => slots[k][3]),
    [0, 1, 2],
  );
});
test("Independent physical controls and shared UV transform", () => {
  const p = preset(3),
    m = new T.MeshPhysicalMaterial(),
    t = new T.Texture();
  Object.assign(p, { normal: 1.7, opacity: 0.8, ior: 1.6, aniso: 0.5, coat: 0.6, trans: 0.3, thick: 2 });
  p.uv.x = 2;
  p.uv.angle = 90;
  paint(m, p, { base: { t } }, false);
  assert.equal(m.map, t);
  assert.equal(t.repeat.x, 2);
  assert.equal(t.rotation, Math.PI / 2);
  assert.equal(m.ior, 1.6);
  assert.equal(m.opacity, 0.8);
  assert.equal(m.normalScale.x, 1.7);
  assert.equal(m.transmission, 0.3);
  assert.equal(m.thickness, 2);
  assert.equal(m.clearcoat, 0.6);
  assert.equal(m.anisotropy, 0.5);
  p.maps.base.on = false;
  paint(m, p, { base: { t } }, true);
  assert.equal(m.map, null);
  assert.ok(m.wireframe);
  assert.equal(modes.length, 13);
  const s = { fragmentShader: T.ShaderLib.physical.fragmentShader };
  shader(m, 11);
  m.onBeforeCompile(s);
  assert.match(s.fragmentShader, /outgoingLight=reflectedLight.directDiffuse/);
});
test("Six different HDR sources and eight finite UV-mapped geometries", () => {
  const peaks = new Set();
  for (let i = 0; i < 6; i++) {
    const t = hdri(i, 128),
      peak = t.image.data.reduce((n, v) => Math.max(n, v), 0);
    assert.ok(peak > 1);
    peaks.add(peak);
    t.dispose();
  }
  assert.ok(peaks.size > 4);
  for (let i = 0; i < 8; i++) {
    const root = makeModel(i, new T.MeshStandardMaterial(), 0),
      box = new T.Box3().setFromObject(root);
    assert.ok(Number.isFinite(box.max.y) && !box.isEmpty());
    root.traverse((o) => {
      if (o.geometry) assert.ok(o.geometry.attributes.uv);
    });
    drop(root);
  }
});
test("Graph validates endpoints, cycles and types before producing shader code", () => {
  const g = starter();
  validate(g);
  assert.match(compile(g, preset(0), {}).code, /roughnessFactor = clamp/);
  assert.throws(() => validate({ ...g, edges: [[3, 3, 0]] }), /循环/);
  assert.throws(() => validate({ ...g, edges: [[1, 4, 1]] }), /float/);
  assert.throws(
    () =>
      validate({
        ...g,
        edges: [
          [3, 4, 1],
          [2, 4, 1],
        ],
      }),
    /重复/,
  );
  g.nodes.push(
    { id: 5, type: "UV", x: 1, y: 1, value: 2 },
    { id: 6, type: "Texture Sample", x: 1, y: 1, value: "rough" },
  );
  g.edges = [
    [5, 6, 0],
    [6, 4, 2],
  ];
  assert.match(compile(g, preset(3), { rough: {} }).code, /texture2D\(roughnessMap,floraN5\).g/);
  assert.throws(() => compile(g, preset(3), {}), /启用/);
});
test("Comparison isolates environment, texture limit, model complexity and scalar changes", () => {
  const s = initial(),
    plan = () => Engine.prototype.plan.call({ s });
  s.ab = true;
  s.variable = 7;
  s.envB = 3;
  const [a, b] = plan();
  assert.equal(a.p, b.p);
  assert.equal(a.q, b.q);
  assert.notEqual(a.env, b.env);
  s.variable = 4;
  assert.deepEqual(
    plan().map((v) => v.limit),
    [2048, 4096],
  );
  s.variable = 1;
  assert.deepEqual(
    plan().map((v) => v.q),
    [0, 2],
  );
  s.variable = 6;
  assert.deepEqual(
    plan().map((v) => v.side),
    ["a", "b"],
  );
  s.lab = 2;
  assert.deepEqual(
    plan().map((v) => v.normal),
    [0, 0.35, 1, 2.5, 0],
  );
  s.lab = 3;
  assert.deepEqual(
    plan().map((v) => v.env),
    [0, 1, 3, 4],
  );
});
