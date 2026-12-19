import { Effects, star, halo, tau, rand } from './effects.js';
import { clamp, mix, ease, evaluate } from './tween.js';
const green = '#baff35',
  white = '#f5f8f5',
  gray = '#98a3a8',
  dark = '#101416';
let rewards;
function rewardBackdrop(c, blur) {
  if (!rewards) {
    rewards = document.createElement('canvas');
    rewards.width = 686;
    rewards.height = 288;
    const ctx = rewards.getContext('2d');
    ctx.translate(343, 144);
    for (let j = 0; j < 3; j++) {
      plate(ctx, -302 + j * 210, -104, 184, 220);
      gem(ctx, -210 + j * 210, -13, 0.72, [green, '#64cfff', '#bd9aff'][j]);
      text(ctx, ['信标', '芯片', '晶核'][j], -210 + j * 210, 74, 19);
    }
  }
  if (blur > 0.05) c.filter = 'blur(' + blur + 'px)';
  c.drawImage(rewards, -343, -144);
}
const art = ['body', 'lid'].map((name) => {
  const img = new Image();
  img.src = document.getElementById('art-' + name)?.href || new URL(name + '.png', import.meta.url);
  return img;
});
function rect(c, x, y, w, h, col, r = 4, stroke) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = col;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = 1.5;
    c.stroke();
  }
}
function text(c, str, x, y, s, col = white, b = 700, align = 'center') {
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = col;
  c.font = b + ' ' + s + 'px "Segoe UI", "Microsoft YaHei", sans-serif';
  c.fillText(str, x, y);
}
function polygon(c, xy, col) {
  c.beginPath();
  for (let i = 0; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]);
  c.closePath();
  c.fillStyle = col;
  c.fill();
}
function ring(c, x, y, r, sy, col, width = 1, start = 0, end = tau) {
  c.beginPath();
  c.ellipse(x, y, r, r * sy, 0, start, end);
  c.strokeStyle = col;
  c.lineWidth = width;
  c.stroke();
}
function gem(c, x, y, s, col) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  halo(c, 0, 0, 98, col, 0.42);
  polygon(c, [0, -63, 42, -14, 31, 30, 0, 61, -32, 30, -42, -14], col);
  polygon(c, [-42, -14, 0, -63, -16, 3], white + 'bf');
  polygon(c, [42, -14, 0, -63, 12, -5], white + '73');
  polygon(c, [-16, 3, 0, -63, 12, -5, 0, 61], white + '9e');
  polygon(c, [-42, -14, -16, 3, 0, 61, -32, 30], dark + '64');
  polygon(c, [42, -14, 12, -5, 0, 61, 31, 30], dark + '99');
  polygon(c, [0, 61, 31, 30, 12, -5], dark + '63');
  c.fillStyle = white;
  star(c, -20, -39, 14);
  c.restore();
}
function coin(c, x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  halo(c, 0, 0, 48, '#ffc445', 0.3);
  ring(c, 0, 2, 20, 1, '#9a5618', 6);
  c.fillStyle = '#f3a329';
  c.fill();
  ring(c, 0, -1, 20, 1, '#ffde79', 5);
  ring(c, 0, -1, 15, 1, '#ac641e', 1.5);
  polygon(c, [-8, -1, 0, -13, 8, -1, 0, 11], '#ffed96');
  c.restore();
}
function plate(c, x, y, w, h, col = green) {
  rect(c, x, y, w, h, '#14191efe', 10, '#475257');
  rect(c, x + 19, y - 1, 54, 3, col);
  for (let i = 0; i < 4; i++)
    polygon(
      c,
      [
        x + w - 19 - i * 9,
        y + 14,
        x + w - 14 - i * 9,
        y + 14,
        x + w - 19 - i * 9,
        y + 24,
        x + w - 24 - i * 9,
        y + 24,
      ],
      col + '91',
    );
}
function beam(c, col) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createLinearGradient(0, 52, 0, -262);
  g.addColorStop(0, col);
  g.addColorStop(1, col + '00');
  for (let j = 0; j < 18; j++) {
    const x = rand(j + 45) * 260 - 130,
      w = rand(j + 11) * 36;
    c.globalAlpha *= 0.24;
    polygon(c, [x, 63, x * 1.5, -262, (x + w) * 1.5, -262, x + w, 63], g);
    c.globalAlpha /= 0.24;
  }
  halo(c, 0, -8, 160, col, 0.83);
  c.restore();
}
function atmosphere(c, w, h, id, grid) {
  const lg = c.createLinearGradient(0, -280, 0, 280);
  lg.addColorStop(0, '#101315');
  lg.addColorStop(1, '#090b0d');
  c.fillStyle = lg;
  c.fillRect(-w / 2, -h / 2, w, h);
  if (grid) {
    c.fillStyle = '#acbdce29';
    for (let x = 0; x < w / 2; x += 24)
      for (let y = -264; y < 270; y += 24) {
        c.fillRect(x, y, 1.35, 1.35);
        if (x) c.fillRect(-x, y, 1.35, 1.35);
      }
  }
  c.save();
  c.scale(1.6, 1);
  halo(c, 0, -30, 297, id === 7 ? '#6f2636' : '#6a962a', id === 3 ? 0.18 : 0.09);
  c.restore();
  if (id !== 3) return;
  c.save();
  c.translate(0, 104);
  c.scale(1, 0.205);
  halo(c, 0, 0, 364, '#89d616', 0.2);
  ring(c, 0, 0, 206, 1, '#baff3526', 1.9);
  ring(c, 0, 0, 221, 1, '#baff352d', 3);
  ring(c, 0, 0, 185, 1, '#bcff61ab', 5);
  ring(c, 0, 0, 151, 1, '#bfff4b60', 3);
  for (let i = 0; i < 128; i++) {
    const a = (i * tau) / 128;
    ring(c, 0, 0, 234, 1, i % 8 ? '#bfff493d' : '#cbff89a1', i % 8 ? 6 : 13, a, a + 0.009);
  }
  for (const [a, b] of [
    [0.28, 0.77],
    [1.91, 2.6],
    [3.1, 3.86],
    [4.23, 4.59],
    [5.7, 6.15],
  ]) {
    ring(c, 0, 0, 218, 1, '#baff35a3', 7, a, b);
    ring(c, 0, 0, 197, 1, '#d3ff9bc7', 3, a + 0.21, b + 0.06);
  }
  halo(c, 0, 0, 180, '#000000', 0.92);
  c.restore();
}
export class Stage {
  fx = new Effects();
  grid = true;
  zoom = 1;
  stress = 0;
  hits = [];
  cache = document.createElement('canvas');
  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
  }
  resize() {
    const { canvas } = this,
      w = canvas.clientWidth,
      h = canvas.clientHeight,
      d = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
    this.r = Math.min(canvas.height / 540, canvas.width / 660);
  }
  draw(ed, now) {
    const { p, plan, clock, mode, reduced } = ed,
      { c, canvas, fx } = this;
    const frame = evaluate(p, plan, clock.t, mode, reduced),
      v = frame.values;
    const activeFX = mode === 'C' && !reduced,
      t = clock.t,
      ambient = reduced || !activeFX ? 0 : t;
    const w = canvas.width,
      h = canvas.height,
      r = this.r;
    if (!r) return;
    const cacheKey = [w, h, p.id, this.grid, this.zoom].join('/');
    if (this.cacheKey !== cacheKey) {
      this.cacheKey = cacheKey;
      this.cache.width = w;
      this.cache.height = h;
      const g = this.cache.getContext('2d');
      g.setTransform(r * this.zoom, 0, 0, r * this.zoom, w / 2, h / 2);
      atmosphere(g, w / (r * this.zoom), h / (r * this.zoom), p.id, this.grid);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.cache, 0, 0);
    c.setTransform(r * this.zoom, 0, 0, r * this.zoom, w / 2, h / 2);
    fx.begin();
    this.count = 0;
    this.ambient = 0;
    this.hits = [];
    this.origins = [];
    const layer = (i, x, y, draw, width = 320, height = 220, usesFill = false, usesValue = false) => {
      const a = v[i],
        o = p.objects[i];
      this.origins[i] = [x + a.x, y + a.y];
      if (o.hidden || !a.opacity || !a.mask) return;
      this.count++;
      c.save();
      c.translate(x + a.x, y + a.y);
      c.rotate((a.rotation * tau) / 360);
      c.scale(a.sx, a.sy);
      this.hits.push({ i, x: x + a.x, y: y + a.y, w: width * a.sx, h: height * a.sy });
      c.globalAlpha *= a.opacity;
      if (a.blur > 0.05 && !(p.id === 1 && i === 0)) c.filter = 'blur(' + a.blur * r + 'px)';
      if (a.mask < 1 || (!usesFill && a.fill < 1)) {
        c.beginPath();
        c.rect(-width / 2, -height / 2, width * a.mask, height * (usesFill ? 1 : a.fill));
        c.clip();
      }
      if (activeFX && a.glow > 0.01) halo(c, 0, 0, width * 0.64, a.color, a.glow * 0.29);
      draw(a);
      if (o.tracks.color && !(p.id === 0 && i === 0) && p.id !== 4 && !(p.id === 7 && i !== 1)) {
        c.save();
        c.globalCompositeOperation = 'screen';
        halo(c, 0, 0, width * 0.53, a.color, 0.55);
        c.restore();
      }
      if (!usesValue && o.tracks.value)
        text(c, Math.round(a.value).toLocaleString(), 0, height * 0.39, 19, a.color);
      if (activeFX && o.tracks.power && !(p.id === 3 && i === 4))
        // Prewarm continuous emitters so a paused frame shows the edited intensity.
        fx.emit(
          c,
          (t + 0.4 * p.particles.life) % p.particles.life,
          0,
          0,
          { ...p.particles, rate: p.particles.rate * Math.max(0.01, a.power) },
          a.power,
          i + 15,
        );
      c.restore();
    };
    const selected = ed.state === 'Selected',
      disabled = ed.state === 'Disabled';
    const feedback = ed.feedback(now);
    switch (p.id) {
      case 0:
        layer(1, 0, -25, (a) => ring(c, 0, 0, 175, 0.36, a.color, 2), 360, 140);
        layer(
          0,
          0,
          -25,
          (a) => {
            const col = disabled ? '#646b70' : a.color;
            c.translate(0, -5 * feedback);
            c.scale(1 + 0.07 * feedback, 1 + 0.07 * feedback);
            rect(c, -155, -45, 310, 100, '#42600e', 9);
            rect(c, -155, -49, 310, 96, col, 9);
            rect(c, -150, -44, 300, 86, '#ffffff00', 6, '#ffffff66');
            text(c, disabled ? '暂不可用' : selected ? '✓  已选择' : '进入战斗   »', 0, -2, 29, dark, 900);
            text(c, ed.state.toUpperCase(), 0, 96, 15, gray);
          },
          330,
          137,
        );
        break;
      case 1:
        if (!p.objects[0].hidden) {
          c.save();
          c.translate(v[0].x, -28 + v[0].y);
          c.rotate((v[0].rotation * tau) / 360);
          c.scale(v[0].sx, v[0].sy);
          rewardBackdrop(c, v[0].blur * r);
          c.restore();
          this.count += 3;
        }
        layer(0, 0, -28, () => rect(c, -700, -300, 1400, 600, '#05070ac7'), 680, 260);
        layer(
          1,
          0,
          -27,
          (a) => {
            plate(c, -209, -123, 418, 246);
            gem(c, 0, -52, 0.7, a.color);
            text(c, '发现稀有晶核', 0, 21, 28);
            text(c, '已加入你的远征补给', 0, 67, 17, gray);
          },
          418,
          246,
        );
        break;
      case 2: {
        const { coins, batches, bend } = p.options;
        let arrived = 0;
        const flights = Array.from({ length: coins }, (_, i) => {
          const wait = (Math.floor((i * batches) / coins) * 0.43) / Math.max(1, batches - 1) + 0.15 * rand(i);
          const u = clamp((v[0].value - wait) / (1 - 0.58));
          if (u >= 1) arrived++;
          return [
            mix(-180 + rand(i + 1) * 60, 175, u),
            mix(60 + rand(i + 7) * 48, -106, u) - 4 * u * (1 - u) * (bend + 70 * rand(i + 9)),
            u,
          ];
        });
        layer(
          0,
          0,
          0,
          () => {
            for (const [x, y, u] of flights) if (u < 1) coin(c, x, y, u === 0 ? 1 : 0.77);
          },
          550,
          410,
          false,
          true,
        );
        layer(
          1,
          212,
          -106,
          (a) => {
            rect(c, -108, -35, 216, 70, dark, 35, '#736433');
            coin(c, -69, 0, 0.85);
            text(c, (Math.round(a.value) + arrived * 10).toLocaleString(), 16, 0, 33, '#ffde78');
          },
          216,
          70,
          false,
          true,
        );
        text(c, '+' + coins * 10, -150, 18, 26, '#ffd55a');
        break;
      }
      case 3: {
        const a = v[0];
        if (activeFX)
          layer(
            4,
            0,
            -42,
            (b) => {
              const count = Math.min(420, Math.round(p.particles.count * 1.52 * b.power));
              for (let i = 0; i < count; i++) {
                const x = (rand(i * 6) - 0.5) * 601,
                  y = ((rand(i * 6 + 1) + 1 - ambient * (0.04 + rand(i * 6 + 3) * 0.13)) % 1) * 359 - 172;
                const s = ((0.3 + rand(i * 6 + 2) ** 4 * 2.3) * p.particles.size) / 5;
                c.save();
                c.translate(x, y);
                c.globalAlpha *= p.particles.alpha * (0.3 + rand(i * 6 + 4) * 0.7);
                if (s > 1.3) halo(c, 0, 0, 6 * s, p.particles.color, 0.47);
                c.fillStyle = p.particles.color;
                c.rotate(i);
                c.fillRect(-s, -s, 2 * s, 2 * s);
                c.restore();
              }
              this.ambient = count;
            },
            610,
            360,
          );
        c.save();
        c.translate(a.x, -32 + a.y);
        c.rotate((a.rotation * tau) / 360);
        c.scale(a.sx, a.sy);
        const chest = (i, img) => {
          if (i === 0) {
            c.save();
            c.resetTransform();
            c.setTransform(r * this.zoom, 0, 0, r * this.zoom, w / 2, h / 2);
          }
          layer(
            i,
            0,
            i === 0 ? -32 : 0,
            (b) => {
              if (img.complete && img.naturalWidth) c.drawImage(img, -181, -151, 362, 302);
              if (activeFX && b.glow > 0.35) {
                c.globalCompositeOperation = 'screen';
                halo(c, 0, 8, 159, b.color, (b.glow - 0.35) * 0.56);
              }
            },
            362,
            302,
          );
          if (i === 0) c.restore();
        };
        chest(0, art[0]);
        chest(1, art[1]);
        c.restore();
        if (activeFX) layer(2, 0, -14, (b) => beam(c, b.color), 370, 440);
        layer(
          3,
          0,
          -32,
          (b) => {
            gem(c, 0, 0, 0.88, b.color);
            text(c, '稀有晶核  ×1', 0, -78, 18, b.color);
          },
          150,
          173,
        );
        break;
      }
      case 4:
        for (let j = 0; j < 3; j++)
          layer(
            j,
            (j - 1) * 191,
            -30,
            (a) => {
              const front = a.value > 0.5,
                col = front ? a.color : '#737d88';
              plate(c, -83, -120, 166, 240, col);
              rect(c, -76, -113, 152, 226, col + '09', 7, col + '77');
              if (front) {
                gem(c, 0, -11, 0.86, col);
                text(c, ['霜辉', '暮星', '耀金'][j], 0, 76, 19, col);
              } else {
                text(c, '0' + (j + 1), 0, 0, 44, col, 900);
                ring(c, 0, 0, 53, 1, col);
              }
            },
            168,
            242,
            false,
            true,
          );
        break;
      case 5:
        layer(
          0,
          0,
          -79,
          () => {
            plate(c, -229, -53, 458, 106);
            text(c, '远征任务完成', 17, -11, 25);
            text(c, '抵达第 03 号观测站', 22, 21, 16, gray);
          },
          460,
          110,
        );
        layer(
          1,
          -163,
          -79,
          (a) => {
            ring(c, 0, 0, 29, 1, a.color, 4);
            text(c, '✓', 0, 0, 36, a.color);
          },
          70,
          70,
        );
        layer(
          2,
          0,
          43,
          () => {
            rect(c, -199, -39, 398, 78, '#212924');
            coin(c, -122, 0, 0.8);
            text(c, '+ 680', -60, 0, 23);
            gem(c, 53, 0, 0.37, green);
            text(c, '× 3', 113, 0, 23);
          },
          400,
          80,
        );
        break;
      case 6:
      case 7: {
        const hp = p.id === 7;
        plate(c, -280, -103, 560, 166, hp ? '#ff5266' : green);
        rect(c, -240, -5, 480, 25, '#333a3d', 3);
        if (hp) layer(1, 0, 7, (a) => rect(c, -240, -12, 480 * a.fill, 24, '#ffc768'), 480, 25, true);
        layer(
          0,
          0,
          7,
          (a) => {
            rect(c, -240, -12, 480 * a.fill, 24, a.color, 3);
            text(
              c,
              Math.round(a.value) + (hp ? '  /  1,000' : '  /  100 XP'),
              231,
              -51,
              21,
              white,
              700,
              'right',
            );
            if (hp) text(c, '♥   生命值', -232, -51, 24, a.color, 800, 'left');
          },
          490,
          146,
          true,
          true,
        );
        if (!hp)
          layer(
            1,
            -166,
            -44,
            (a) => text(c, 'LV. ' + Math.floor(a.value), 0, 0, 32, a.color, 900),
            153,
            60,
            false,
            true,
          );
        layer(
          2,
          0,
          -161,
          (a) => {
            if (hp && activeFX) halo(c, 0, 80, 360, a.color, 0.23);
            text(c, hp ? '血量过低' : 'LEVEL UP', 0, 0, 35, a.color, 900);
          },
          320,
          92,
        );
        break;
      }
      case 8:
        for (let j = 0; j < 2; j++)
          layer(
            j,
            0,
            -32,
            () => {
              const col = j ? '#80daff' : green;
              plate(c, -239, -132, 478, 264, col);
              rect(c, -224, -115, 448, 229, col + '13');
              for (let k = 0; k < 5; k++)
                polygon(c, [-224, 113, -180 + rand(k + j * 5) * 330, -58 + k * 21, 224, 113], col + '29');
              if (!j) text(c, '01    /    荒原前哨', -185, -63, 27, white, 800, 'left');
              else gem(c, 92, 5, 0.84, col);
            },
            480,
            268,
          );
        layer(2, -78, -86, () => text(c, '02    /    星尘档案', 0, 0, 25), 215, 56);
        break;
      case 9:
        layer(
          1,
          152,
          26,
          (a) => {
            rect(c, -65, -65, 130, 130, '#222a24', 11, a.glow > 0.1 ? a.color : '#546060');
            rect(c, -54, -54, 108, 108, '#101416', 7);
            text(c, '背包  /  03', 0, -99, 17, gray);
          },
          140,
          140,
        );
        layer(0, 0, 0, (a) => gem(c, 0, 0, 1, a.color), 120, 140);
        break;
      case 10:
        layer(
          0,
          0,
          -39,
          (a) => {
            ring(c, 0, 0, 106, 1, a.color, 4);
            ring(c, 0, 0, 93, 1, a.color, 1);
            c.fillStyle = '#29341e';
            c.fill();
            polygon(c, [17, -71, -49, 12, -7, 12, -22, 72, 51, -12, 8, -12], a.color);
          },
          222,
          222,
        );
        layer(
          1,
          0,
          -39,
          (a) => {
            c.beginPath();
            c.moveTo(0, 0);
            c.arc(0, 0, 101, -tau / 4, tau * (a.fill - 0.25));
            c.fillStyle = '#060809cf';
            c.fill();
            if (a.value > 0 && a.fill > 0.01) text(c, a.value.toFixed(1), 0, 0, 47);
          },
          206,
          206,
          true,
          true,
        );
        break;
      case 11:
        if (v[0].opacity < 1 && t < plan.spans[0].stop) {
          c.save();
          c.globalAlpha *= 1 - v[0].opacity;
          plate(c, -203, -133, 406, 194);
          text(c, 'S T A G E    /    0 3', 0, -82, 16, green);
          text(c, '远征行动结束', 0, -30, 30);
          text(c, '等待结算', 0, 18, 16, gray);
          c.restore();
          this.count++;
        }
        layer(0, 0, -188, () => text(c, '战 斗 胜 利', 0, 0, 42, white, 900), 342, 66);
        for (let j = 0; j < 3; j++)
          layer(
            j + 1,
            (j - 1) * 89,
            j === 1 ? -116 : -105,
            () => {
              c.fillStyle = '#ffcf57';
              star(c, 0, 0, j === 1 ? 42 : 34, 5, 0.51);
            },
            82,
            84,
          );
        layer(
          4,
          0,
          -36,
          (a) => text(c, Math.round(a.value).toLocaleString() + '  PTS', 0, 0, 29),
          280,
          52,
          false,
          true,
        );
        layer(
          5,
          0,
          23,
          () => {
            coin(c, -79, 0, 0.71);
            text(c, '+ 920', -27, 0, 21);
            gem(c, 46, 0, 0.32, green);
            text(c, '× 2', 90, 0, 22);
          },
          243,
          50,
        );
        for (let j = 0; j < 2; j++)
          layer(
            j + 6,
            j ? 81 : -81,
            99,
            () => {
              rect(c, -70, -22, 140, 44, j ? green : '#2f363a');
              text(c, j ? '继续' : '回顾', 0, 0, 17, j ? dark : white);
            },
            140,
            44,
          );
        break;
    }
    if (activeFX)
      for (const e of frame.bursts) {
        const a = v[e.target],
          o = p.objects[e.target];
        if (o.hidden || !a.opacity) continue;
        const [x, y] = this.origins[e.target] || [0, 0];
        c.save();
        c.globalAlpha *= a.opacity;
        fx.emit(c, t - e.t, x, y, p.particles, clamp(a.power * e.amount, 0, 3), Math.floor(e.t * 97));
        c.restore();
      }
    fx.load(c, this.stress, now / 1000, p.particles.pool);
    const particles =
      fx.particles.used +
      (activeFX && p.id === 3 && !p.objects[4].hidden && v[4].opacity ? this.ambient || 0 : 0);
    this.stats = {
      objects: (clock.playing ? frame.active : 0) + fx.stress.used,
      tweens: clock.playing ? frame.tweens : 0,
      particles,
      canvas: this.count + particles + fx.stress.used,
    };
    return frame;
  }
}
