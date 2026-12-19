import * as T from '../../vendor/three.min.js';
import * as W from './world.js';

export function terrain({ land }, grey, rand) {
  const n = 1200,
    c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d'),
    pixels = ctx.createImageData(n, n),
    a = pixels.data;
  const mix = (x, y, t) => x + (y - x) * t;
  // Sample the signed distance field once per metre, then filter it at 4 texels/m.
  const field = W.grid.map((_, i) => W.road((i % 301) - 150, Math.floor(i / 301) - 150));
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / 4,
        v = j / 4,
        x = u - 150,
        z = v - 150,
        l = (v | 0) * 301 + (u | 0);
      const rough =
        Math.sin(x * 0.23 + z * 0.33) * 0.17 +
        Math.sin(x * 0.42 - z * 0.164) * 0.14 +
        Math.cos(x * 0.074 - z * 0.104) * 0.25;
      const d = mix(mix(field[l], field[l + 1], u % 1), mix(field[l + 301], field[l + 302], u % 1), v % 1);
      const sand = grey ? 0 : 1 - W.smooth(1.64, 2.7, d + rough * 0.53 + rand() * 0.43);
      const f = W.clamp(0.38 + rough + rand() * 0.1),
        h = W.grid[l],
        slope = Math.hypot(W.grid[l + 1] - h, W.grid[l + 301] - h);
      const rock = W.smooth(0.68, 1.15, slope + rand() * 0.14),
        shore = 1 - W.smooth(0, 1.5, h);
      const grain = rand() * 13 - 6 + Math.sin(3 * x + z) * 3 + Math.cos(z * 2 - x * 4) * 4;
      a[k++] = mix(mix(74 + f * 98, 134, rock), 211, Math.max(sand, shore)) + grain;
      a[k++] = mix(mix(126 + f * 63, 128, rock), 171, Math.max(sand, shore)) + grain;
      a[k++] = mix(mix(73 - f * 5, 114, rock), 110, Math.max(sand, shore)) + grain;
      a[k++] = 255;
    }
  ctx.putImageData(pixels, 0, 0);
  function shadow(x, z, r, alpha) {
    const u = (150 + x) * 4,
      v = (150 + z) * 4;
    const g = ctx.createRadialGradient(u, v, 0.1, u, v, r * 4);
    g.addColorStop(0, 'rgba(6,36,44,' + alpha + ')');
    g.addColorStop(1, 'rgba(14,44,51,0)');
    ctx.fillStyle = g;
    ctx.fillRect(u - 4 * r, v - 4 * r, 8 * r, 8 * r);
  }
  for (const t of W.trees) {
    shadow(t.x, t.z, t.h * 0.4, 0.63);
    shadow(t.x, t.z, 1.7, 0.58);
  }
  for (const o of W.props) if (o.type !== 'rail' && o.type !== 'lintel') shadow(o.x, o.z, o.w * 1.9, 0.79);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
export function skyAndPeaks(scene, rand) {
  const sky = new T.Mesh(
    new T.SphereGeometry(550, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 dir;void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 dir;
    void main(){
      vec3 d=normalize(dir);
      float a=clamp(d.y*1.65,0.,1.);
      vec3 color=mix(vec3(1.,.865,.632),vec3(.091,.467,.824),pow(a,.68));
      float sun=max(0.,dot(d,normalize(vec3(-.54,.47,-1.))));
      color+=vec3(1.,.76,.38)*(.36*pow(sun,12.)+1.5*pow(sun,520.));
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  sky.renderOrder = -2;
  scene.add(sky);
  const pos = [],
    cols = [];
  const point = (x, y, z) => new T.Vector3(x, y, z);
  for (let j = 0; j < 70; j++) {
    const a = j * 2.39996,
      r = 185 + rand() * 105;
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r,
      h = (0.37 + rand() * 0.49) * r * (z < 0 && Math.abs(x) < 65 ? 0.51 : 1);
    const radius = 50 + rand() * 82,
      slant = rand() * 48 - 24;
    let prev;
    for (let k = 0; k <= 7; k++) {
      const ring = [],
        fraction = k / 7;
      for (let i = 0; i < 14; i++) {
        const b = (i * Math.PI) / 7,
          w = (1 - fraction) * radius * (0.69 + rand() * 0.49);
        const v = point(
          x + w * Math.sin(b) + slant * fraction,
          (h + 14) * fraction - 14 + rand() * 9,
          z + w * Math.cos(b),
        );
        const scale = Math.max(1, 158 / Math.max(1, Math.abs(v.x), Math.abs(v.z)));
        v.x *= scale;
        v.z *= scale;
        ring.push(v);
      }
      if (prev)
        for (let i = 0; i < 14; i++) {
          const l = (i + 1) % 14;
          for (const tri of [
            [ring[i], prev[i], prev[l]],
            [ring[i], prev[l], ring[l]],
          ]) {
            const normal = new T.Triangle(...tri).getNormal(new T.Vector3());
            const snow = fraction > 0.79 + rand() * 0.17 && h > 112;
            const col = new T.Color(snow ? 0xfff7dd : 0x657693).lerp(
              new T.Color(snow ? 0xb1d9ee : 0x344a66),
              W.clamp(0.36 + normal.x * 0.54 + rand() * 0.16),
            );
            for (const v of tri) {
              const c = col
                .clone()
                .lerp(new T.Color(0xbad9de), W.clamp(0.81 - v.y * 0.0039 + (r - 218) * 0.002, 0.12, 0.94));
              pos.push(...v.toArray());
              cols.push(...c.toArray());
            }
          }
        }
      prev = ring;
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
  const peaks = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }),
  );
  scene.add(peaks);
  return sky;
}

export function meadow(scene, rand) {
  const data = new Map(),
    time = { value: 0 };
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true });
  material.onBeforeCompile = (s) => {
    s.uniforms.wind = time;
    s.vertexShader =
      'uniform float wind;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n transformed.x+=0.062*sin(position.x*.83+position.z*.52+wind*1.7)*step(.33,color.r);',
      );
  };
  for (let i = 0; i < 65000; i++) {
    const x = rand() * 258 - 129,
      z = rand() * 270 - 135;
    const y = W.ground(x, z);
    if (y < 0.2 || W.road(x, z) < 1.72 + rand() * 0.44 || Math.abs(y - W.ground(x + 0.4, z)) > 0.41) continue;
    const k = Math.floor(x / 22) + 32 * Math.floor(z / 22);
    if (!data.has(k)) data.set(k, { x, z, pos: [], col: [] });
    const { pos, col } = data.get(k);
    const h = 0.12 + rand() ** 2 * 0.46,
      c = rand(),
      flower = c > 0.938;
    for (let j = 0; j < 5; j++) {
      const a = rand() * Math.PI * 2,
        b = x + Math.sin(a) * 0.22,
        d = z + Math.cos(a) * 0.22,
        t = W.ground(b, d) - 0.026;
      const w = 0.032 + rand() * 0.052,
        u = Math.cos(a) * w,
        v = Math.sin(a) * w;
      const H = t + h * (0.59 + rand() * 0.66);
      pos.push(b - u, t, d - v, b + u, t, d + v, b + v * 1.4, H, d + u * 1.2);
      col.push(0.1, 0.24, 0.048, 0.12, 0.28, 0.052, 0.35 + c * 0.34, 0.53 + c * 0.34, 0.079 + c * 0.06);
      if (flower && j < 3) {
        pos.push(b + v - 0.042, H, d + u, b + v + 0.054, H, d + u, b + v, H + 0.09, d + u + 0.04);
        for (let n = 0; n < 3; n++) col.push(...(c > 0.976 ? [1, 0.94, 0.68] : [1, 0.58, 0.042]));
      }
    }
  }
  for (const item of data.values()) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(item.pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(item.col, 3));
    const n = new Float32Array(item.pos.length);
    for (let j = 1; j < n.length; j += 3) n[j] = 1;
    g.setAttribute('normal', new T.BufferAttribute(n, 3));
    item.mesh = new T.Mesh(g, material);
    item.mesh.receiveShadow = true;
    scene.add(item.mesh);
    delete item.pos;
    delete item.col;
  }
  return (p, t, over) => {
    time.value = t;
    for (const i of data.values()) i.mesh.visible = !over && Math.hypot(i.x - p.x, i.z - p.z) < 52;
  };
}
