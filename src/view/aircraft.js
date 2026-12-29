'use strict';

// Vehicle drawings consume simulation state. Zoom affects only the rendered image.
const ink = '#152735',
  white = '#eef2f0',
  orange = '#ff692e';

function paint(y, h) {
  return grad(0, y, 0, y + h, '#fffef7', '#f9faf7', '#c9d3d9', '#768d9f');
}

function metal(y, h) {
  return grad(0, y, 0, y + h, '#536978', '#223645', '#0b1924');
}

function blade(x, y, len, phase, r, light) {
  c.save();
  c.translate(x, y);
  if (r > .18) {
    oval(0, 0, len, 8, '#1c30423d');
    oval(0, 0, len * .9, 5, '#26394638');
  }
  c.scale(.32 + .68 * abs(cos(phase)), 1);
  c.globalAlpha = r > .25 ? .35 : 1;
  for (let j of [-1, 1]) {
    c.save();
    c.scale(j, 1);
    path('M-3 -1 Q15 -7 42 -4 L' + len + ' -2 Q' + (len + 3) + ' 0 ' + (len - 3) + ' 1 L20 2Z', '#172735');
    rect(len - 9, -2.4, 5, 3.7, '#ff7431');
    c.restore();
  }
  c.restore();
  rect(x - 12, y + 5, 24, 16, metal(y + 4, 17));
  oval(x, y + 5, 12, 3, '#536875');
  rect(x - 6, y - 4, 12, 10, metal(y - 4, 10));
  oval(x, y - 4, 6, 2, '#8292a0');
  rect(x - 12, y + 16, 24, 4, light);
  glow(x, y + 17, 12, light + 'b0');
}

function drawQuad(v) {
  for (let d of [-1, 1]) {
    c.save();
    c.scale(d, 1);
    poly([25, 0, 79, -27, 85, -16, 34, 20], metal(-28, 48));
    blade(84, -46, 65, v.rotorPhase[d < 0 ? 0 : 3], v.motors[d < 0 ? 0 : 3], '#ff7137');
    poly([33, 36, 54, 35, 77, 80, 64, 85], metal(35, 48));
    rect(58, 80, 34, 8, ink);
    rect(60, 80, 28, 2, '#5a6c7a');
    poly([32, 9, 129, -5, 132, 13, 34, 30], metal(-5, 34));
    poly([31, 10, 126, -6, 129, 1, 36, 19], paint(-5, 26));
    poly([92, -1, 103, -3, 106, 4, 95, 6], orange);
    rect(119, -9, 21, 23, ink);
    blade(129, -24, 77, v.rotorPhase[d < 0 ? 1 : 2], v.motors[d < 0 ? 1 : 2], d < 0 ? '#ff5134' : '#61ffd0');
    c.restore();
  }
  path('M-62 4 L-36 -12 H35 L61 4 L53 33 Q48 46 30 47 H-30 Q-48 46 -53 33 Z', metal(0, 40), ink, 2);
  path('M-61 4 L-40 -14 Q-34 -19 -16 -19 H18 Q34 -19 42 -13 L61 4 L53 23 L35 26 L25 18 H-25 L-35 26 L-53 23Z', paint(-19, 47), '#526978');
  path('M-49 -4 Q0 -18 49 -4 L39 0 H-37Z', '#ffffff');
  path('M-11 -18 L10 -18 L6 -7 H-6Z', orange);
  for (let d of [-1, 1]) {
    c.save();
    c.scale(d, 1);
    path('M29 8 L53 5 L49 15 L32 15Z', ink);
    oval(40, 11, 4, 4, '#02080e');
    oval(39, 10, 1.5, 1.5, '#98d9fb');
    rect(32, 31, 16, 3, '#ffa449');
    rect(32, 37, 14, 2, '#030c13');
    c.restore();
  }
  path('M-9 12 L-2 1 H2 L-5 12ZM-2 12 L4 3 L10 12 H5 L4 9 L2 12Z', '#465967');
  rect(-16, 40, 32, 15, '#1c2b36');
  rect(-26, 46, 52, 27, metal(45, 26));
  rect(-22, 43, 44, 34, metal(43, 33));
  rect(-20, 43, 39, 2, '#7c8c94');
  oval(0, 60, 16, 16, '#8796a2');
  oval(0, 60, 14, 14, '#0c1926');
  oval(0, 60, 11, 11, '#355773');
  oval(0, 60, 8, 8, '#071529');
  oval(-3, 57, 3, 3, '#829acf');
  oval(4, 61, 2, 2, '#6ee7df');
}

function drawHeli(v) {
  c.save();
  for (let i of [-8, 7]) {
    line(-55 + i, 43, -69 + i, 79, ink, 6);
    line(69 + i, 42, 83 + i, 79, ink, 6);
    path('M' + (-92 + i) + ' 80 H' + (105 + i) + ' Q' + (123 + i) + ' 80 ' + (133 + i) + ' 68', null, i < 0 ? '#34495a' : ink, 6);
  }
  path('M-82 -15 L-229 -42 L-257 -86 L-274 -86 L-263 -24 L-230 -12 L-63 24Z', paint(-47, 70), ink, 1.8);
  path('M-62 -3 L-238 -30 L-268 -71 L-262 -33 L-233 -19 L-63 12Z', orange);
  path('M-255 -30 L-259 14 L-244 17 L-216 -26Z', metal(-26, 45));
  rect(-226, -38, 6, 25, ink);
  rect(-215, -37, 6, 25, ink);
  c.save();
  c.translate(-253, -40);
  c.rotate(v.rotorPhase[0] * 4 + .6);
  for (let j = 0; j < 4; j++) {
    c.rotate(TAU / 4);
    rect(-3, -44, 6, 44, ink);
    rect(-3, -44, 6, 10, '#ffe7c4');
  }
  oval(0, 0, 7, 7, '#9eafb6');
  c.restore();
  rect(-14, -91, 18, 39, metal(-87, 33));
  rect(-29, -85, 48, 7, '#374856');
  line(-24, -84, -37, -54, '#354a58', 4);
  line(11, -84, 25, -52, '#354a58', 4);
  oval(-6, -92, 238, 7, '#1726353b');
  let r = (.6 + .4 * abs(cos(v.rotorPhase[0]))) * 239;
  poly([-r, -96, -16, -97, r, -94, r, -90, -14, -92, -r, -91], ink);
  rect(-r, -96, 15, 5, orange);
  rect(r - 14, -94, 14, 4, orange);
  path('M-92 -32 L-83 -56 Q-72 -66 -48 -66 H25 Q52 -65 65 -36Z', metal(-65, 30), ink);
  rect(-105, -52, 30, 14, '#3b4852');
  rect(-104, -49, 15, 7, ink);
  for (let j = 0; j < 5; j++) rect(-62 + j * 7, -59, 3, 16, '#112130');
  path('M-129 -17 Q-98 -44 -60 -47 L45 -48 Q91 -47 126 -15 Q155 5 154 24 Q148 52 93 58 H-45 Q-73 55 -91 29 L-115 3Z', paint(-47, 105), ink, 2);
  path('M-115 0 L-75 -13 L32 -7 L98 22 L150 15 Q170 51 89 59 H-53 Q-78 51 -87 32Z', grad(0, -20, 0, 61, '#ff9753', '#ff692e', '#db4122'));
  path('M-60 50 L63 53 Q130 53 149 34 Q146 59 94 61 H-44Z', ink);
  const glass = grad(0, -50, 45, 25, '#162533', '#30546d', '#6798b3', '#16334a');
  path('M54 -40 Q89 -42 125 -9 L143 10 Q114 20 87 13 L59 -1Z', glass, ink, 4);
  path('M13 -40 H43 L48 -2 L10 -4Z', glass, ink, 4);
  path('M-38 -39 H0 L-3 -6 H-41Z', glass, ink, 4);
  path('M24 -39 H36 L16 -5 H11Z M61 -37 L78 -34 L65 -4Z M84 -33 L95 -26 L76 4 L71 1Z', '#bdeaff50');
  path('M4 -44 L-2 43 H49 L52 -2 M-48 -42 L-53 39 L-5 43', null, '#23364191', 1.7);
  rect(8, 3, 13, 3, ink);
  rect(-23, 2, 13, 3, ink);
  label('AV–02', -76, 4, white, 11);
  oval(-254, -85, 4, 3, '#ff5536');
  glow(-254, -86, 14, '#ff5b3c');
  c.restore();
}

function rocketSkin(upper = true, lower = true, gim = 0, thr = 0, t = 0) {
  if (lower) {
    for (let dir of [-1, 1]) {
      c.save();
      c.scale(dir, 1);
      poly([15, 48, 48, 114, 47, 142, 14, 128], grad(15, 0, 49, 0, '#ac3619', '#fa6529', '#ffac50'), ink, 1.6);
      c.restore();
    }
    rect(-22, -3, 44, 131, grad(-22, 0, 22, 0, '#8096ac', '#f5f5ed', '#faf1e3', '#b5c6d0', '#586d84'));
    rect(-23, -4, 46, 18, metal(-4, 20));
    rect(-23, 108, 46, 17, metal(108, 17));
    rect(-22, 83, 44, 17, grad(-22, 0, 22, 0, '#a93726', '#ff7635', '#ff9a5b', '#c34b27'));
    rect(-22, 79, 44, 3, ink);
    for (let j = -16; j <= 18; j += 10) rect(j, 13, 2, 62, '#0d273631');
    rect(-21, 24, 42, 3, '#40536480');
  }
  if (upper) {
    path('M-21 -4 V-108 Q-20 -147 0 -183 Q19 -148 21 -108 V-4Z', grad(-21, 0, 21, 0, '#94aabc', '#fffdf0', '#fafaf3', '#c2cbd1', '#6c8494'), ink, 1.1);
    path('M-16 -141 Q-10 -165 0 -183 Q11 -162 16 -141Z', grad(-16, 0, 16, 0, '#bf4624', '#ff994f', '#ed4f20'));
    rect(-21, -115, 42, 6, orange);
    rect(-21, -107, 42, 2, ink);
    rect(-21, -23, 42, 10, ink);
    oval(0, -91, 10, 10, '#486277');
    oval(0, -91, 7.4, 7.4, '#102231');
    oval(-2, -93, 3, 3, '#92c8eb');
    c.save();
    c.translate(0, -53);
    c.rotate(-Math.PI / 2);
    label('AV  03', 0, 4, ink, 12);
    c.restore();
  }
  c.save();
  c.translate(0, lower ? 124 : -5);
  c.rotate(-gim);
  poly([-11, 0, -18, 21, 18, 21, 11, 0], metal(0, 22), ink);
  if (thr > 0) {
    const k = thr * (1 + .09 * sin(t * 49));
    glow(0, 40, 84 * k, '#ff8928');
    path('M-17 20 Q-24 47 0 ' + (31 + k * 133) + ' Q27 49 17 20Z', grad(0, 20, 0, 151, '#fffcbd', '#ff9a23', '#ff562655'));
    path('M-12 20 Q-11 53 0 ' + (28 + k * 73) + ' Q17 44 12 20Z', '#fff9c7');
  }
  c.restore();
}

function chute(v) {
  let r = 30 * min(v.drogue * 4, 1) + 97 * v.main;
  c.save();
  c.translate(0, -184);
  for (let i = -4; i <= 4; i++) line(0, 0, i * r / 4, -r * 1.46, '#46556a', 1.6);
  c.translate(0, -r * 1.46);
  c.scale(r / 100, r / 100);
  for (let i = 0; i < 8; i++) {
    const x = -100 + i * 25;
    path('M' + x + ' 0 Q' + x * .8 + ' -110 0 -90 Q' + (x + 25) * .8 + ' -110 ' + (x + 25) + ' 0 Q' + (x + 12) + ' -11 ' + x + ' 0Z', i % 2 ? '#fff7e7' : '#ff6531', '#914330', 1);
  }
  c.restore();
}

const forceLabels = [];
function arrow(x, y, fx, fy, color, name, wt) {
  let magnitude = hypot(fx, fy);
  if (magnitude < .003 * wt) return;
  let a = Math.atan2(-fy, fx),
    l = min(H * .26, 65 + min(H * .12, 55) * sqrt(magnitude / wt));
  const tx = x + l * cos(a),
    ty = y + l * sin(a);
  line(x, y, tx, ty, '#102a3a99', 6);
  line(x, y, tx, ty, color, 3);
  c.save();
  c.translate(tx, ty);
  c.rotate(a);
  poly([4, 0, -10, -6, -10, 6], color);
  c.restore();
  let txt = name + ' ' + (magnitude > 1000 ? (magnitude / 1000).toFixed(1) + ' kN' : magnitude.toFixed(1) + ' N');
  c.font = 'bold 11px Arial';
  const size = c.measureText(txt).width + 14,
    x0 = clip(tx + cos(a) * 25, size * .5 + 3, W - size * .5 - 3);
  const bottom = max(40, H - (W < 671 ? 58 : H < 360 ? 52 : 73));
  const top = min(bottom, W < 671 && H > 230 ? 119 : H < 360 ? 44 : 78);
  const y0 = clip(ty + sin(a) * 17, top, bottom);
  // Search near the vector tip for the closest unoccupied label position.
  const options = [];
  for (const dx of [0, -size-5, size+5]) {
    const xx = clip(x0+dx,size*.5+3,W-size*.5-3);
    for (let j=-7;j<=7;j++) {
      const yy = y0+j*24;
      if (yy<top || yy>bottom) continue;
      if (forceLabels.some(p=>abs(p.xx-xx)<(size+p.size)/2+4 && abs(p.yy-yy)<23)) continue;
      options.push({xx,yy,d:hypot(xx-x0,yy-y0)});
    }
  }
  const {xx,yy} = options.sort((a,b)=>a.d-b.d)[0] || {xx:x0,yy:y0};
  forceLabels.push({xx, yy, size, txt, color});
}

function render(v, forces) {
  if (!W || !H) return;
  const mobile = W < 671,
    k = v.id,
    h = v.y;
  const z = 1 / (1 + .23 * Math.log1p(h / [3, 12, 60, 35, 25, 1][k]) + .0018 * abs(v.vy));
  const wide = min(W / 1300, H / 620),
    base = H * (mobile ? .826 : .788);
  const px = [73, 16, 7, 6, 10, 19][k] * z * min(1.3, H / 590);
  const rise = (k === 2 ? .13 : mobile ? .206 : .292) * H;
  const y = base - rise * (1 - exp(-h * px / rise));
  const floor = y + h * px;
  landscape(v, floor, px, z);
  const zoom = (.42 + .58 * z) * (mobile ? min(W / 660, H / 540) : min(1.22, wide));
  const scale = [.90, .95, .97, 1.05, 1.1, 1.1][k] * zoom * (spatial && k === 0 ? 1.24 : 1);
  const release = v.stage === 1 ? 0 : 1 - exp(-max(0, v.t - v.separationTime) * 1.1);
  const off = [88, 84, 145 - 129 * release, 73, 100, 91][k];
  const py = y - off * scale,
    cx = W / 2;
  if (spatial) drawGround(v, scale, py, floor, px);
  else if (floor < H + 50) {
    c.save();
    c.globalAlpha = clip(1 - h / [5, 15, 45, 12, 15, 1][k]) * .56;
    oval(cx + 12, floor + 3, [149, 193, 53, 160, 165, 222][k] * scale, 10 * scale, '#101d2c');
    c.restore();
  }
  if (k === 2) rocketWake(v, floor, py, scale);
  if (k < 2 && v.thrust > 2 && h < [3, 9][k] && !v.done) {
    c.save();
    c.globalAlpha = clip(1 - h / [3, 9, 70][k]) * .35;
    for (let j = 0; j < 42; j++) {
      let a = (v.t * 1.9 + j * .361) % 1;
      c.globalAlpha = (1 - a) * .35 * clip(1 - h / [3, 9][k]);
      oval(cx + (j % 2 * 2 - 1) * scale * (30 + 243 * a), floor - sin(a * 3) * scale * (12 + 8 * sin(j)), scale * 22, scale * 8, '#edd6b3');
    }
    c.restore();
  }
  if (v.booster) {
    const p = v.booster;
    c.save();
    c.translate(cx + (p.x - v.x) * px, py + (h - p.y) * px + 129 * release * scale);
    if (spatial) drawSpatial(v, scale, p.b, true);
    else {
      c.rotate(p.b);
      c.scale(scale, scale);
      rocketSkin(false, true);
    }
    c.restore();
  }
  c.save();
  c.translate(cx, py);
  if (spatial) {
    drawSpatial(v, scale, v.b);
  } else {
    c.rotate(v.b);
    c.scale(scale, scale);
    if (k === 0) drawQuad(v);
    if (k === 1) drawHeli(v);
    if (k === 3) drawPlane(v);
    if (k === 4) drawAirship(v);
    if (k === 5) drawCar(v);
    if (k === 2) {
      if (v.chute) chute(v);
      rocketSkin(true, v.stage === 1, v.gim, v.thrust / rated[v.stage - 1], v.t);
    }
  }
  c.restore();
  if (forces && !v.done) {
    forceLabels.length = 0;
    const cy = py + [20, 0, v.stage === 1 ? -9 : -71, 0, 0, 10][k] * scale,
      wt = v.m * gravity(v.y);
    arrow(cx - 14, cy, 0, -wt, '#ffb06a', 'Weight', wt);
    arrow(cx + 10, cy, v.fx, v.fy, '#80ffcc', k === 1 ? 'Lift' : k === 5 ? (v.brake ? 'Brake' : 'Drive') : 'Thrust', wt);
    if (k === 5 || k === 3) arrow(cx - 15, cy + 9, -v.rolling, 0, '#dbe8ff', 'Rolling', wt);
    if (v.rollout) arrow(cx, cy + 17, -v.brake, 0, '#ff9281', 'Brake', wt);
    if (k === 3 || k === 4) arrow(cx - 32, cy, v.liftX, v.liftY, '#ffe982', k === 3 ? 'Lift' : 'Buoyancy', wt);
    if (v.up || k === 3) arrow(cx - 22, cy, v.dx, v.dy, '#92dfff', 'Drag', wt);
    if (!v.up || k === 5) arrow(cx - 31, cy, 0, max(0, wt - v.fy - v.dy - v.liftY), '#ffffff', 'Support', wt);
    for (const {xx, yy, size, txt, color} of forceLabels) {
      rect(xx - size / 2, yy - 11, size, 21, '#0c1d2bef');
      label(txt, xx, yy + 4, color, 11);
    }
  }
}
