import * as T from "../../vendor/three.min.js";
import { part } from "./studio.js";
import { source, canvas } from "./material.js";
let field;
export async function loadCase() {
  if (field) return;
  const { img } = await source("./maps/case-height.png", 1024),
    c = canvas(768, 512).getContext("2d");
  c.drawImage(img, 0, 0);
  field = c.getImageData(0, 0, 768, 512).data;
}
export function supply(m, high = false, single = false) {
  const root = new T.Group(),
    S = 256;
  const faces = [
    [2, 1.33, 0, 0, 0.69, 0, 0],
    [2, 1.33, 0, 0, -0.69, 0, Math.PI],
    [1.38, 1.33, 1, 0, 0, 0, Math.PI / 2],
    [1.38, 1.33, -1, 0, 0, 0, -Math.PI / 2],
    [2, 1.38, 0, 0.665, 0, -Math.PI / 2, 0],
    [2, 1.38, 0, -0.665, 0, Math.PI / 2, 0],
  ];
  for (let i = 0; i < (single ? 1 : 6); i++) {
    const [w, h, x, y, z, rx, ry] = faces[i],
      seg = high ? 255 : 1,
      g = new T.PlaneGeometry(w, h, seg, seg);
    const { uv, position } = g.attributes;
    for (let j = 0; j < uv.count; j++) {
      const a = (i % 3) * S + Math.round(uv.getX(j) * 255),
        b = Math.floor(i / 3) * S + Math.round((1 - uv.getY(j)) * 255);
      uv.setXY(j, (a + 0.5) / 768, 1 - (b + 0.5) / 512);
      if (high) position.setZ(j, (field[(b * 768 + a) * 4] * 0.1) / 255);
    }
    if (high) g.computeVertexNormals();
    const panel = part(root, g, m, x, y, single ? 0 : z);
    panel.rotation.set(rx, ry, 0);
  }
  root.rotation.y = single ? -0.38 : -0.46;
  return root;
}
export function uvLayout(root) {
  const el = canvas(768, 512),
    c = el.getContext("2d");
  c.fillStyle = "#111315";
  c.fillRect(0, 0, 768, 512);
  c.strokeStyle = "#bbff57";
  c.lineWidth = 1;
  root.traverse((o) => {
    if (!o.geometry) return;
    const {
      index,
      attributes: { uv },
    } = o.geometry;
    if (!uv) return;
    c.beginPath();
    for (let i = 0; i < (index?.count || uv.count); i += 3) {
      for (let j = 0; j < 3; j++) {
        const v = index ? index.getX(i + j) : i + j;
        c[j ? "lineTo" : "moveTo"](uv.getX(v) * 768, (1 - uv.getY(v)) * 512);
      }
      c.closePath();
    }
    c.stroke();
  });
  return el;
}
