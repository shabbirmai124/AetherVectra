'use strict';

// Cache distant terrain and draw the moving ground in canvas coordinates.
/* Procedural alpine range. All environment layers are generated locally. */
const $ = id => document.getElementById(id),
  canvas = $('view');
let c = canvas.getContext('2d'),
  W,
  H,
  D,
  seed = 87127;

function rand() {
  seed = 1664525 * seed + 1013904223 >>> 0;
  return seed / 4294967296;
}
const mix = (a, b, t) => a + (b - a) * t;

function rect(x, y, w, h, f) {
  c.fillStyle = f;
  c.fillRect(x, y, w, h);
}

function oval(x, y, a, b, f) {
  c.fillStyle = f;
  c.beginPath();
  c.ellipse(x, y, a, b, 0, 0, TAU);
  c.fill();
}

function line(x, y, a, b, f, w = 1) {
  c.strokeStyle = f;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(a, b);
  c.stroke();
}

function poly(p, f, stroke, w = 1) {
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
  if (f) {
    c.fillStyle = f;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = w;
    c.stroke();
  }
}

function path(d, f, stroke, w = 1) {
  const p = new Path2D(d);
  if (f) {
    c.fillStyle = f;
    c.fill(p);
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = w;
    c.stroke(p);
  }
}

function grad(x, y, a, b, ...colors) {
  const p = c.createLinearGradient(x, y, a, b);
  colors.forEach((v, i) => p.addColorStop(i / (colors.length - 1), v));
  return p;
}

function glow(x, y, r, f) {
  let p = c.createRadialGradient(x, y, 0, x, y, r);
  p.addColorStop(0, f);
  p.addColorStop(1, '#ffffff00');
  rect(x - r, y - r, 2 * r, 2 * r, p);
}

function label(t, x, y, f, size, align = 'center') {
  c.font = 'bold ' + size + 'px Arial';
  c.fillStyle = f;
  c.textAlign = align;
  c.fillText(t, x, y);
}

function buffer(w, h, fn) {
  const old = c,
    b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  c = b.getContext('2d');
  fn();
  c = old;
  return b;
}

function cloud(x, y, w, h) {
  c.save();
  c.translate(x, y);
  c.scale(w / 340, h / 95);
  const p = grad(0, -90, 0, 8, '#fffdf3', '#fffbef', '#f4f4ed', '#e8e9e5');
  for (let i = 0; i < 60; i++) {
    let a = rand() * 300 - 150,
      k = 1 - abs(a) / 160,
      z = (1 + cos(a * .052)) * .13;
    let r = 8 + rand() * 26 * k;
    oval(a, -(38 + 37 * z) * k * rand() - 2, r * 1.45, r, p);
  }
  for (let i = 0; i < 25; i++) {
    let a = rand() * 340 - 170;
    oval(a, rand() * 8, rand() * 58, 2 + rand() * 6, '#e7e9e5');
  }
  c.restore();
}
const noiseTable = Array.from({
  length: 4096
}, () => rand() * 2 - 1);

function noise(t) {
  const n = Math.floor(t),
    r = t - n;
  return mix(noiseTable[n & 4095], noiseTable[n + 1 & 4095], r);
}

function rough(t) {
  return noise(t * .013) * 19 + noise(t * .052) * 8 + noise(t * .18) * 3 + noise(t * .52) * 1.6;
}

function alpine(profile, base, col, shade, snow, scale, trees = 0) {
  let cy = 0,
    offset = rand() * 3000,
    roof = [];
  for (let x = 0; x <= 2400; x++) {
    if (x > profile[cy + 2]) cy += 2;
    const [a, b, d, e] = profile.slice(cy, cy + 4);
    const y = mix(b, e, (x - a) / (d - a)) + rough(x + offset) * scale;
    roof.push(y);
    rect(x, y, 1, base - y, col);
  }
  if (shade) {
    for (let x = 0; x < 2400; x += 2) {
      const y = roof[x],
        slope = (roof[min(2400, x + 8)] - roof[max(x - 8, 0)]) / 16;
      const depth = base - y,
        dx = (noise((x + offset) * .009) * 128 - 52) * scale;
      const st = clip(.46 - slope * .4 + .3 * noise(x * .15));
      const a = rand() * 5 + 2;
      c.globalAlpha = st * .77;
      poly([x, y, x + a, roof[min(2400, x + Math.floor(a))], x + dx + 22, base, x + dx, base], shade);
      if (snow && y < 468 + rough(x * 1.2) * 1.9) {
        const len = clip((468 - y) / 166 + noise(x * .049) * .26 + noise(x * .151) * .13, .07, .86) * (1 - st * .46);
        c.globalAlpha = .38 + .57 * (1 - st);
        poly([x, y, x + a * .6, roof[min(2400, x + Math.floor(a * .6))], x + dx * len * .54 + 8 + noise(x * .09) * 16, y + depth * len * .56, x + dx * len * .96 + noise(x * .06) * 27, y + depth * len, x + dx * len * .34, y + depth * len * .42], st > .6 ? '#b3cad9' : snow);
      }
      c.globalAlpha = 1;
    }
  }
  if (trees) for (let x = 0; x < 2400; x += 1 + Math.floor(rand() * 4)) {
    const h = rand() * trees + trees * .2;
    pine(x, roof[x] + 3, h, col);
  }
}

function pine(x, y, h, color) {
  rect(x - .015 * h, y - h, .03 * h, h, color);
  for (let i = 1; i < 6; i++) {
    let w = h * (.04 + i * .023),
      b = y - h + i * h * .185;
    poly([x - w, b, x, b - .32 * h, x + w, b, x + .035 * h, b - .03 * h, x, b + .02 * h], color);
  }
}
const skyDetail = buffer(2400, 800, () => {
  for (let i = 0; i < 42; i++) {
    let x = rand() * 2400,
      y = rand() * 365 + 60;
    c.globalAlpha = rand() * .34;
    poly([x, y, x + 150 + rand() * 200, y - 21 * rand(), x + 145, y - 4, x + 44, y + 3], '#fffef3');
  }
  for (const [x, y, w, h] of [[310, 290, 590, 139], [768, 230, 310, 65], [1100, 353, 490, 74], [1740, 316, 840, 183], [2160, 221, 400, 120], [1320, 113, 312, 36], [534, 142, 260, 50], [924, 293, 138, 38], [2000, 397, 590, 135]]) {
    c.globalAlpha = .9;
    cloud(x, y, w, h);
  }
  c.globalAlpha = 1;
});
const range = buffer(2400, 1050, () => {
  alpine([0, 281, 500, 435, 722, 319, 790, 380, 908, 296, 1014, 410, 1166, 461, 1266, 412, 1327, 429, 1500, 284, 1779, 436, 1966, 342, 2400, 451], 652, '#b3cddd', '#91adc9', '#fff9f1', 1);
  alpine([0, 426, 350, 302, 512, 398, 590, 322, 672, 366, 782, 275, 810, 302, 839, 281, 881, 354, 921, 371, 989, 439, 1101, 471, 1194, 506, 1270, 492, 1342, 455, 1379, 430, 1406, 448, 1510, 329, 1577, 369, 1672, 297, 1710, 263, 1732, 292, 1751, 269, 1919, 456, 2134, 324, 2400, 464], 648, '#849fba', '#476f99', '#fff7ec', .95);
  rect(0, 280, 2400, 382, grad(0, 280, 0, 660, '#ffe4cf00', '#ffedde33', '#ffe8cfcc'));
  alpine([0, 408, 328, 398, 535, 428, 845, 479, 1094, 545, 1358, 492, 1610, 452, 1848, 428, 2148, 323, 2400, 435], 645, '#7194aa', '#416989', null, .72, 8);
  rect(0, 422, 2400, 220, grad(0, 422, 0, 642, '#dce7df00', '#f8e7d280'));
  alpine([0, 516, 390, 422, 695, 494, 804, 510, 1100, 580, 1293, 563, 1663, 500, 1889, 445, 2127, 393, 2400, 478], 643, '#517c8f', '#365c79', null, .5, 12);
  rect(0, 514, 2400, 123, grad(0, 514, 0, 637, '#dce7df00', '#bacfcc88'));
  rect(0, 608, 2400, 442, grad(0, 608, 0, 800, '#c5dee0', '#75b4c6', '#538aa0'));
  for (let i = 0; i < 820; i++) rect(rand() * 2400, 608 + rand() * 165, 10 + rand() * 90, rand() * 2, '#eef4e743');
  poly([0, 460, 287, 469, 785, 568, 1050, 620, 0, 620], '#365e69');
  poly([2400, 487, 1800, 538, 1390, 614, 2400, 614], '#476b78');
  for (let x = 0; x < 2400; x += 3) {
    let d = abs(x - 1200);
    if (d > 180) pine(x, 617 - clip((d - 200) / 800) * 150, rand() * 26 * clip(d / 500), '#355b67');
  }
});
const foreground = buffer(2400, 1100, () => {
  for (let x = 0; x < 2400; x += 3) {
    let k = clip(abs(x - 1190) / 850);
    const h = k ** 1.45 * 155 + noise(x * .016) * 18 + 22;
    rect(x, 733 - h, 4, 240, '#264b58');
    pine(x, 750 - h, 19 + rand() * 49 * k, '#264b58');
  }
  for (let x = 0; x < 2400; x += 5) {
    let h = clip(abs(x - 1200) / 990) ** 1.9 * 175;
    pine(x, 759 - h + noise(x * .023) * 22, 27 + rand() * (h * .54 + 30), '#193b45');
  }
  rect(0, 735, 2400, 365, grad(0, 735, 0, 835, '#608371', '#d7ad6e', '#43525a'));
  for (let i = 0; i < 3200; i++) rect(rand() * 2400, 740 + rand() * 68, rand() * 10, 1 + rand() * 2, i % 2 ? '#ffda8c66' : '#22493938');
});
const stars = Array.from({
  length: 440
}, () => [rand(), rand(), .25 + rand() * 1.15]);

function resize() {
  W = canvas.clientWidth;
  H = canvas.clientHeight;
  D = min(devicePixelRatio || 1, 2);
  canvas.width = W * D;
  canvas.height = H * D;
  c.setTransform(D, 0, 0, D, 0, 0);
  if (W && H) render(s, forces);
}

function airfield(x, y, scale) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  rect(-38, -125, 76, 125, '#54636a');
  rect(-38, -125, 41, 125, '#d8dbd2');
  for (let i = 0; i < 4; i++) {
    rect(-31, -107 + i * 28, 26, 11, '#44525d');
    rect(13, -107 + i * 28, 18, 11, '#293c4c');
  }
  poly([-50, -116, -77, -156, 77, -156, 50, -116], '#8c9799');
  rect(-67, -145, 134, 12, '#c65836');
  rect(-67, -145, 74, 12, '#ff8950');
  rect(-81, -155, 162, 9, '#223e52');
  poly([-67, -154, -82, -195, 82, -195, 67, -154], grad(0, -195, 0, -154, '#1a3349', '#477888'));
  for (let i = -3; i <= 3; i++) line(i * 24, -195, i * 20, -154, '#a8afb1', 3);
  rect(-88, -199, 176, 6, '#394653');
  rect(-78, -206, 156, 7, '#dad6c7');
  for (let i = -2; i < 3; i++) line(26 * i, -206, 26 * i, -215 - randFixed(i) * 37, '#30455a', 1.7);
  rect(-5, -273, 4, 68, '#384958');
  rect(-5, -269, 4, 18, '#f06a40');
  glow(-3, -273, 7, '#ff612b');
  oval(-3, -273, 2, 2, '#ff7f52');
  for (let i = 0; i < 3; i++) {
    let tx = 25 + i * 96;
    rect(tx, -42, 96, 42, '#677782');
    rect(tx + 5, -35, 84, 29, '#2b4656');
    rect(tx - 4, -47, 104, 6, '#d6d4bb');
    for (let j = 0; j < 4; j++) rect(tx + 7 + j * 21, -32, 18, 9, '#628795');
  }
  c.restore();
}

function randFixed(i) {
  return .5 + .5 * sin(i * 172);
}

function sock(x, y, size, w, t) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  rect(-3, -150, 6, 150, '#263c49');
  rect(-3, -147, 2, 147, '#abb9bb');
  rect(-17, -6, 34, 6, '#384957');
  oval(0, -150, 4, 4, '#ff562c');
  c.translate(0, -141);
  c.scale(w < -.1 ? -1 : 1, 1);
  c.rotate(1.08 - .13 * min(7, abs(w)) + .03 * sin(t * 3));
  line(0, 0, 21, -13, '#313f48', 1.4);
  line(0, 0, 21, 13, '#313f48', 1.4);
  for (let i = 0; i < 5; i++) {
    let xx = 21 + 16 * i,
      hh = 13 - i * 1.3,
      off = j => j * j * (1.6 - clip(abs(w) / 5) * 1.45) + sin(j - t * 6) * j * .8;
    poly([xx, off(i) - hh, xx + 16.3, off(i + 1) - hh + 1.3, xx + 16.3, off(i + 1) + hh - 1.3, xx, off(i) + hh], i % 2 ? '#f9f7e4' : '#fa5725');
  }
  c.restore();
}

function landscape(v, base, px, sz) {
  const h = v.y,
    t = v.t,
    star = clip((h - 12500) / 26000);
  rect(0, 0, W, H, grad(0, 0, 0, H * .88, '#398ac7', '#7bc0e2', '#c6e3ea', '#ffedd1'));
  const rise = clip(h / 2500),
    fade = clip(h / 17000);
  if (fade) {
    c.globalAlpha = fade;
    rect(0, 0, W, H, grad(0, 0, 0, H, '#06112d', '#153d78', '#51a5e0'));
    c.globalAlpha = 1;
  }
  if (star) {
    c.globalAlpha = star;
    rect(0, 0, W, H, '#050a19');
    for (const [x, y, r] of stars) {
      c.globalAlpha = star * (.7 + .25 * sin(t * .8 + x * 90));
      oval(x * W, (y * H + v.y * .00038) % H, r, r, '#e0edff');
    }
    c.globalAlpha = star;
    const l = H * (.69 + .1 * sin(h / 190000));
    const r = W * 1.6;
    let br = c.createRadialGradient(W / 2, l + r, r - H * .15, W / 2, l + r, r + H * .13);
    for (let [a, b] of [[0, '#193d72'], [.32, '#3271a8'], [.51, '#7dccfa'], [.535, '#f4fcff'], [.55, '#61bcff'], [.63, '#215fc299'], [1, '#15358500']]) br.addColorStop(a, b);
    rect(0, 0, W, H, br);
    c.globalAlpha = 1;
  }
  if (h < 5500) {
    const x = W * .696,
      y = H * .231 + h * .026;
    c.globalAlpha = 1 - clip(h / 5500);
    glow(x, y, H * .49, '#fff5c5ee');
    glow(x, y, H * .16, '#fff1b6ce');
    oval(x, y, H * .043, H * .043, '#fffdeb');
    c.globalAlpha = 1;
  }
  const m = max(W / 2060, H / 870),
    w = m * 2400;
  function layer(img, offset, xx, opacity) {
    if (offset > H || opacity <= 0) return;
    c.globalAlpha = opacity;
    // Mirror successive tiles to join the end pixels without reversing motion.
    const scroll = xx * (spatial ? cos(yaw) : 1);
    const start = W/2 - w/2 + scroll % (2*w);
    const first = Math.floor(-start/w);
    for (let i=first; start+i*w<W; i++) {
      c.save();
      c.translate(start+i*w,offset);
      if(i%2) { c.translate(w,0); c.scale(-1,1); }
      c.drawImage(img,0,0,w+.5,img.height*H/980);
      c.restore();
    }
    c.globalAlpha = 1;
  }
  layer(skyDetail, h * .042, -t * .9 - v.x * .031, 1 - clip(h / 4500));
  layer(range, H * .005 + h * .22, -v.x * .32, 1 - clip(h / 2000));
  layer(foreground, H * .004 + h * .77, -v.x * 1.3, 1 - clip(h / 550));
  if (h > 50 && h < 12000) {
    c.globalAlpha = min(clip((h - 50) / 300), clip((12000 - h) / 2800)) * .8;
    for (let j = 0; j < 2; j++) c.drawImage(skyDetail, -W * .45, (h * .48 + j * H) % (H * 2) - H, W * 1.9, H * 1.2);
    c.globalAlpha = 1;
  }
  if (!spatial && base < H * 1.6) {
    const sc = min(H / 645, W / 1050),
      deck = base - H * .082 * sz,
      shift = -v.x * px;
    const tx = W / 2 + shift * .62;
    airfield(tx - W * .322, deck + 2, sc * .56 * sz);
    sock(tx + W * .30, deck + H * .025, sc * sz, v.wind, t);
    rect(0, deck, W, H, grad(0, deck, 0, deck + H * .32, '#87909a', '#596774', '#273844'));
    rect(0, deck, W, 3, '#d0d0c4');
    const stepPx = [5, 20, 60, 30, 20, 15][v.id] * px;
    for (let i = -8; i <= 8; i++) {
      const n = Math.round(v.x / [5, 20, 60, 30, 20, 15][v.id]) + i;
      const x = W / 2 + shift + stepPx * n;
      if (x < -stepPx || x > W + stepPx) continue;
      line(x, deck, x + (x - W / 2) * .65, H, '#25313f66', 1.6);
      rect(x - 3, deck - 6, 6, 7, '#293b47');
      rect(x - 4, deck - 7, 8, 3, '#ffca59');
      if (n !== 0 && stepPx > 80) label(n * [5, 20, 60, 30, 20, 15][v.id] + ' m', x, deck + H * .047, '#f5eee1aa', 11);
    }
    for (let z of [.022, .153, .222]) rect(0, deck + H * z * sz, W, 1.4, '#2131408a');
    rect(0, deck + H * .018 * sz, W, 2, '#f7eee4bb');
    if (v.id === 3 || v.id === 5) {
      const period = max(45, px * (v.id === 3 ? 12 : 5));
      for (let x = shift % period - period; x < W; x += period) {
        rect(x, base + H * .048, period * .54, H * .014, '#f3f2dc');
        rect(x, base - H * .045, period * .29, 2, '#dddcd6a0');
      }
      rect(0, base + H * .098, W, 3, '#f1ba57');
      return;
    }
    const padw = min(W * .27, H * .62) * sz;
    for (let n = 0; n <= 0; n++) {
      let x = W * .5 + shift;
      if (x < -padw || x > W + padw) continue;
      oval(x, base + 4, padw, H * .076 * sz, '#344554');
      oval(x, base, padw, H * .076 * sz, '#dcdcd0');
      oval(x, base, padw * .976, H * .071 * sz, '#465361');
      oval(x, base, padw * .87, H * .062 * sz, '#f7ad48');
      oval(x, base, padw * .82, H * .056 * sz, '#596571');
      c.save();
      c.translate(x, base);
      c.scale(padw / 160, H * .00049 * sz);
      label('H', 0, 66, '#ebeadd', 192);
      c.restore();
      for (let j of [-1, 1]) {
        rect(x + padw * j - 17, base, 34, 4, '#fbad42');
        rect(x + padw * j - 6, base - 13, 12, 11, '#233745');
        oval(x + padw * j, base - 14, 5, 3, '#ffbe59');
        glow(x + padw * j, base - 14, 16, '#ff913599');
      }
    }
  }
}
