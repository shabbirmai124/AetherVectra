'use strict';

// The ground shares the mesh camera's focal length, yaw and elevation.
// Clip each face in camera space before perspective division.
function drawGround(v, scale, origin, floor, px) {
  const road = v.id === 5, runway = v.id === 3;
  const ca = cos(yaw), sa = sin(yaw), ce = cos(elevation), se = sin(elevation);
  const focal = 980, near = 80;
  const height = (floor - origin) / scale;
  const horizon = origin - focal * scale * se / ce;
  const farEdge = max(horizon + (floor - horizon) * .17, floor - H * (.17 + .28 * elevation));
  if (farEdge >= H) return;
  function view(x, z, lift = 0) {
    const d = z * ca - x * sa, y = height - lift;
    return [x * ca + z * sa, y * ce + d * se, focal - d * ce + y * se];
  }
  function project(p) {
    const f = scale * focal / p[2];
    return [W / 2 + p[0] * f, origin + p[1] * f];
  }
  function shape(points, fill) {
    const out = [];
    let prev = points.at(-1);
    for (const next of points) {
      if ((prev[2] < near) !== (next[2] < near)) {
        const t = (near - prev[2]) / (next[2] - prev[2]);
        out.push(...project([mix(prev[0],next[0],t),mix(prev[1],next[1],t),near]));
      }
      if (next[2] >= near) out.push(...project(next));
      prev = next;
    }
    if (out.length >= 6) poly(out, fill);
  }
  function stripe(x, z, dx, dz, fill) {
    shape([view(x,z),view(x+dx,z),view(x+dx,z+dz),view(x,z+dz)],fill);
  }
  function ellipse(x,z,w,d,color) {
    const ring = [];
    for (let i=0;i<64;i++) {
      const a = i*TAU/64;
      ring.push(view(x+w*cos(a),z+d*sin(a)));
    }
    shape(ring,color);
  }

  const travel = v.x * (road ? 94 : runway ? 30 : px / scale);
  const sc = min(H/645, W/1050);
  const baseX = W/2 - travel * scale * ca * .30;
  if (abs(baseX - W/2) < W*1.2) {
    airfield(baseX - W * .29, farEdge + 2, sc*.43);
    sock(baseX + W * .31, farEdge + 1, sc*.78, v.wind*ca, v.t);
  }
  c.save();
  c.beginPath();
  c.rect(0,farEdge,W,H-farEdge);
  c.clip();
  const asphalt = grad(0,farEdge,0,H,'#a2adb1','#737e87','#475563','#303c48');
  const verge = grad(0,farEdge,0,H,'#889c80','#8b9b6c','#687b51','#445b3c');
  rect(0,farEdge,W,H-farEdge,road || runway ? verge : asphalt);
  if (road || runway) {
    const width = road ? 412 : 580;
    stripe(-9500,-width,19000,2*width,asphalt);
    const step = road ? 570 : 740;
    const shift = -(travel % step);
    for (const sign of [-1,1]) {
      const z = width * sign;
      stripe(-9400,z*.92,18800,7,road?'#ffc364':'#e9eae4');
      stripe(-9400,z*.97,18800,4,'#27323e');
      stripe(-9400,sign*79,18800,14,'#19263518');
      stripe(-9400,sign*79+4,18800,3,'#18273513');
      for (let i=-15;i<=15;i++) {
        const x = shift + i*step;
        stripe(x,z*.5,step*.4,9,'#f4f3e3');
        stripe(x,z*.94,38,14,road?'#fffadde0':'#ffbb4c');
        stripe(x,z*1.08,step*.68,sign*800,'#30482a10');
        if (runway) stripe(x,z*.75,100,40,'#eeeedd');
      }
    }
    for (let i=-15;i<=15;i++) {
      const x = shift + i*step;
      stripe(x,-width,2,width*2,'#0b1c2c51');
      if (runway) stripe(x,-8,step*.52,16,'#fffce9');
    }
  } else {
    const offset = -(travel % 300);
    for (let i=-21;i<=21;i++) {
      stripe(offset+i*300,-7000,2,14000,'#192c405c');
      stripe(-7000,i*300,14000,2,'#192c405c');
    }
    stripe(-7500,-401,15000,10,'#fff6d1');
    stripe(-7500,390,15000,7,'#fabb4e');
    if (abs(travel) < 7000) {
      const r = [242,315,225,0,273][v.id];
      ellipse(-travel,0,r,r,'#eceddf');
      ellipse(-travel,0,r-5,r-5,'#354354');
      ellipse(-travel,0,r-21,r-21,'#ffb346');
      ellipse(-travel,0,r-32,r-32,'#52606e');
      for (const d of [-1,1]) {
        if (v.id !== 2) stripe(-travel + d*68 - 13,-96,26,192,'#fffdeb');
        for (const z of [-1,1]) stripe(-travel + d*(r+14)-10,z*71-10,20,20,'#ffcb69');
      }
      if(v.id === 2) {
        ellipse(-travel,0,95,95,'#344051');
        ellipse(-travel,0,67,67,'#192a38');
      } else stripe(-travel-68,-14,136,28,'#fffdeb');
    }
  }
  const haze = grad(0,farEdge,0,farEdge + max(14,(floor-farEdge)*.38),'#d0dcd5bb','#d0dcd500');
  rect(0,farEdge,W,H-farEdge,haze);
  const opacity = clip(1 - v.y/[6,18,55,18,25,1][v.id]);
  if (opacity > 0) {
    const w = [138,165,51,169,193,216][v.id], d = [97,45,49,62,71,91][v.id];
    for(let i=0;i<5;i++) {
      const spread=1.12-i*.055;
      c.globalAlpha = opacity*.155;
      ellipse(-9-v.y*4,0,w*spread,d*spread,'#05101a');
    }
    c.globalAlpha=1;
    if(road) {
      for(const x of [-136,136]) for(const z of [-79,79]) ellipse(x,z,31,20,'#0914209c');
      if (v.brake) ellipse(-236,0,80,72,'#ff40362b');
    }
  }
  c.restore();
}
