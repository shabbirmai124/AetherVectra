'use strict';

// Side elevations share the camera, lighting and world coordinates of the airfield.
function propeller(x, y, radius, state) {
  c.save();
  c.translate(x, y);
  if (state.power > 1) {
    oval(0, 0, 7, radius, '#c6e9ff66');
    c.scale(1, .15 + .85 * abs(cos(state.rotorPhase[0])));
  }
  rect(-2, -radius, 4, radius * 2, ink);
  for (const d of [-1, 1]) rect(-2, d * (radius - 4) - 3, 4, 6, orange);
  c.restore();
  oval(x, y, 8, 6, '#435769');
}

function drawPlane(v) {
  for (const [x, end] of [[-22, -38], [98, 105]]) {
    line(x, 14, end, 61, '#415262', 6);
    oval(end, 61, 12, 12, ink);
    oval(end, 61, 6, 6, '#b9c5cc');
  }
  path('M-189 -5L-214 -77L-190 -76L-127 -16L-74 -13L-42 -39Q-14 -62 43 -44L86 -15Q139 -14 158 4L147 23Q102 38 -10 33L-200 5Z', paint(-55, 93), ink, 2);
  poly([-210,-74,-191,-74,-139,-23,-195,-31],orange);
  path('M-200 -6L-108 5Q40 19 156 0L149 15Q47 44 -82 17L-194 1Z',orange);
  path('M-60 -14L-35 -37Q0 -55 39 -41L73 -16Z', grad(0,-49,0,-13,'#8cc8da','#162d43'),ink,2);
  line(12,-46,18,-14,white,5);
  line(34,-40,45,-15,'#c5edf877',5);
  poly([-21,4,-110,33,-65,38,60,12],metal(0,44),ink);
  poly([-21,1,-107,29,-65,31,60,10],paint(0,39),ink);
  poly([-110,30,-66,32,-65,33 + v.mode * 13,-104,34 + v.mode * 10],orange);
  poly([-204,-15,-145,-10,-173,-3,-222,-8],white,ink);
  label('AV–04',-108,-1,ink,11);
  propeller(162, 6, 54, v);
  glow(-208,-74,11,'#ff421b');
  oval(-208,-74,3,3,'#ff613b');
}

function drawAirship(v) {
  for (const d of [-1, 1]) {
    c.save();
    c.scale(1, d);
    poly([-190,6,-211,86,-173,86,-107,26],paint(0,90),ink);
    poly([-202,55,-210,84,-175,84,-145,55],orange);
    c.restore();
  }
  path('M-59 52L-40 94H42Q62 91 64 56Z',metal(55,42),ink,2);
  for (let i=-3;i<=3;i++) rect(14*i,74,10,10,'#a6d6e5');
  rect(-33,94,68,6,ink);
  path('M-222 0Q-95 -96 77 -74Q202 -60 202 0Q196 77 46 76Q-113 74 -222 0Z',
    grad(0,-75,0,78,'#fffefa','#fff8e7','#e1e6eb','#879dad','#42596b'),ink,2);
  path('M-222 0Q-90 35 201 0Q195 15 193 18Q-84 50 -222 0Z',orange);
  for (const x of [-115,-50,15,80,142]) {
    const h = 74 - .00161 * (x - 21) ** 2;
    path('M'+x+' '+(-h)+' q-28 '+h+' 0 '+(2*h),null,'#5a6d7f45',1.3);
  }
  label('A E T H E R   /   0 5',17,-10,'#243c50',18);
  for (const x of [-75,85]) {
    rect(x-16,54,32,17,metal(54,17));
    oval(x,72,32,4,'#162735');
    if (v.u > 0) oval(x,74,39,3,'#b5dfff99');
  }
  propeller(-219,0,33,v);
  glow(194,-6,12,'#ff5822');
}

function drawCar(v) {
  const velocity = v.vx;
  if (velocity > 7) {
    c.save();
    c.globalAlpha = clip(velocity / 64);
    for (let j = 0; j < 12; j++) {
      const x = -172 - ((v.x * 12 + j * 37) % 150);
      line(x, 10 + j * 4, x - (j % 4 + 1) * 16, 10 + j * 4, '#d6eff991', 1.6);
    }
    c.restore();
  }
  // A subtle pitch response keeps the wheels on the road during braking.
  c.save();
  c.rotate(-v.acceleration * .0026);
  const red = grad(0,-62,0,61,'#ff976e','#e52b29','#ff5441','#bb161c','#660e1b');
  path('M-212 36L-209 -6L-131 -24Q-37 -96 70 -47L132 -12Q196 -6 216 19L220 45L202 56H-186L-218 46Z',red,'#4b1822',2);
  path('M-123 -21Q-50 -77 57 -46L117 -12Z',grad(0,-61,0,-12,'#88b2c8','#304960','#0a1724'),ink,3);
  line(-18,-56,-8,-17,'#182937',8);
  line(25,-50,57,-19,'#bee3f541',7);
  path('M-207 -4Q-31 -18 193 3L201 10Q58 -9 -204 1Z','#ffaea687');
  path('M-199 37Q-17 51 201 29L193 51H-190Z','#820f1e');
  path('M-113 -13L-92 39H80L104 -10M-9 -14L-6 41',null,'#6d1326',1.5);
  for (const x of [-85,7]) rect(x,-4,17,3,'#6b1724');
  poly([162,1,203,9,213,18,183,13], '#f5fcff',ink,1);
  glow(204,12,27,'#ebfcffab');
  poly([-211,1,-168,4,-189,13,-211,12],v.brake ? '#fff2d6' : '#ff5538', '#611427');
  if (v.brake) glow(-206,8,40,'#ff240ccc');
  poly([-206,47,184,47,213,37,220,50,192,58,-188,57],ink);
  c.restore();
  for (const x of [-139,139]) {
    oval(x,45,46,46,'#0c151e');
    oval(x,45,39,39,metal(4,85));
    oval(x,45,32,32,'#a1b4c2');
    oval(x,45,29,29,'#152330');
    rect(x-22,34,9,22,'#ff503a');
    c.save();
    c.translate(x,45);
    c.rotate(v.x / .34);
    for (let i=0;i<10;i++) {
      c.rotate(TAU/10);
      poly([-3,0,-6,-28,1,-29,4,-8],'#a0b4c4');
    }
    c.restore();
    oval(x,45,9,9,ink);
    oval(x,45,4,4,'#e2edf5');
  }
}

function rocketWake(v, floor, py, scale) {
  if (!v.thrust || v.done) return;
  const power = v.thrust / rated[v.stage - 1];
  c.save();
  c.translate(W / 2, py);
  const end = v.stage === 1 ? 124 : -5;
  if (spatial) {
    const project=meshProjector(scale,v.b), tilt=deflectNozzle(end,v.gim);
    const [x,y]=project(tilt([0,end+21,0]));
    const [tx,ty]=project(tilt([0,end+101,0]));
    c.translate(x,y);
    c.rotate(Math.atan2(x-tx,ty-y));
    c.scale(1,clip(hypot(tx-x,ty-y)/(80*scale),.06,1.6));
  } else {
    c.rotate(v.b);
    c.translate(0,end*scale);
    c.rotate(-v.gim);
    c.translate(0,21*scale);
  }
  const air = sqrt(density(v.y) / 1.225);
  glow(0,scale*38,scale*(56+6*sin(v.t*64))*sqrt(power),'#ff7c2cb3');
  for (let j=0;j<48;j++) {
    const u = (v.t * 1.35 + j * .618) % 1;
    c.globalAlpha = (1-u) * power * .35 * air;
    const r = scale * (10 + 38*u);
    oval(sin(j*49)*r*.65, scale*(66+u*280),r,r*1.6, j%4 ? '#ffe7bd' : '#ff7940');
  }
  c.restore();
  if (v.y > 60) return;
  c.save();
  for (let j=0;j<76;j++) {
    const u = (v.t*.67+j*.391)%1;
    c.globalAlpha = (1-u) * .53 * (1-v.y/60) * power;
    const r = (16+u*46)*scale;
    oval(W/2+(j%2?1:-1)*u*scale*370,floor-r*.6+sin(j*61)*r*.6,r*1.7,r,'#efece2');
  }
  c.restore();
}
