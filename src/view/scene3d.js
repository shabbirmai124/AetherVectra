'use strict';

// A small perspective renderer. Local axes are right, down and toward
// the observer. Attitude is physical, camera angles are inspection only.
let spatial = true, yaw = -.48, elevation = .19, orbitDrag = null;
function centerCamera() {
  yaw = s.id === 5 ? -.68 : -.48;
  elevation = s.id === 5 ? .08 : .15;
  orbitDrag = null;
}
$('dim').onclick = () => {
  spatial = !spatial;
  canvas.classList.toggle('orbit', spatial);
  $('cameraHome').disabled = !spatial;
  $('dim').setAttribute('aria-pressed', spatial);
  if (spatial) centerCamera();
};
$('cameraHome').onclick = centerCamera;
canvas.classList.add('orbit');
canvas.onpointerdown = e => {
  if (!spatial || orbitDrag || e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  orbitDrag = { id:e.pointerId, x:e.clientX, y:e.clientY, yaw, elevation };
};
canvas.onpointermove = e => {
  if (!spatial || orbitDrag?.id !== e.pointerId) return;
  yaw = orbitDrag.yaw + (e.clientX - orbitDrag.x) * .012;
  elevation = clip(orbitDrag.elevation + (e.clientY - orbitDrag.y) * .008, .035, .68);
};
canvas.onlostpointercapture = () => { orbitDrag = null; };

// A reusable depth buffer keeps overlapping surfaces in the correct order,
// including the near and far wheels when the car is viewed end-on.
const meshLayer = document.createElement('canvas');
const raster = meshLayer.getContext('2d');
let pixels, depthBuffer;
function paintMesh(faces) {
  let left=Infinity, top=Infinity, right=-Infinity, bottom=-Infinity;
  for (const face of faces) for (const [x,y] of face.p) {
    left=min(x,left); right=max(x,right); top=min(y,top); bottom=max(y,bottom);
  }
  const detail = min(2, 780/max(1,right-left,bottom-top));
  const width = Math.ceil((right-left)*detail)+2, height = Math.ceil((bottom-top)*detail)+2;
  if (!pixels || width>pixels.width || height>pixels.height) {
    meshLayer.width = max(pixels?.width || 0, Math.ceil(width/64)*64);
    meshLayer.height = max(pixels?.height || 0, Math.ceil(height/64)*64);
    pixels = raster.createImageData(meshLayer.width,meshLayer.height);
    depthBuffer = new Float32Array(pixels.width*pixels.height);
  }
  depthBuffer.fill(-Infinity,0,pixels.width*height);
  const colors = new Uint32Array(pixels.data.buffer);
  colors.fill(0,0,pixels.width*height);
  for (const {p,color} of faces) {
    for (const a of p) {
      a[0]=(a[0]-left)*detail;
      a[1]=(a[1]-top)*detail;
      a[2]=1/(980-a[2]);
    }
    const [x,y,z] = p[0];
    for (let i=2;i<p.length;i++) {
      const [x1,y1,z1]=p[i-1], [x2,y2,z2]=p[i];
      const dx=x1-x, dy=y1-y, ex=x2-x, ey=y2-y, det=dx*ey-dy*ex;
      if (abs(det)<1e-5) continue;
      const x0=Math.floor(min(x,x1,x2)), xmax=Math.ceil(max(x,x1,x2));
      const ymax=Math.ceil(max(y,y1,y2));
      for(let row=Math.floor(min(y,y1,y2));row<ymax;row++) {
        const ry=row+.5-y;
        let idx=row*pixels.width+x0;
        for(let col=x0;col<xmax;col++,idx++) {
          const rx=col+.5-x;
          const a=(rx*ey-ry*ex)/det, b=(ry*dx-rx*dy)/det;
          if(a<0 || b<0 || a+b>1) continue;
          const depth=z+a*(z1-z)+b*(z2-z);
          if(depth>depthBuffer[idx]) {
            depthBuffer[idx]=depth;
            colors[idx]=color;
          }
        }
      }
    }
  }
  raster.putImageData(pixels,0,0,0,0,width,height);
  c.drawImage(meshLayer,0,0,width,height,left,top,width/detail,height/detail);
}

function meshProjector(scale, pitch) {
  const ca = cos(pitch), sa = sin(pitch), cy = cos(yaw), sy = sin(yaw);
  const ce = cos(elevation), se = sin(elevation);
  return ([x,y,z]) => {
    const a = ca*x - sa*y, b = sa*x + ca*y;
    const d = z*cy - a*sy, depth = d*ce - b*se;
    const f = scale * 980 / (980 - depth);
    return [(a*cy + z*sy)*f, (b*ce + d*se)*f, depth];
  };
}

// Rotate about the engine mount. The bell, exhaust and smoke use this
// same transformation and the same thrust axis as the solver.
function deflectNozzle(end, gim) {
  const ca = cos(gim), sa = sin(gim);
  return ([x,y,z]) => [x*ca + (y-end)*sa, end + (y-end)*ca - x*sa, z];
}

function drawSpatial(v, scale, pitch, booster = false) {
  const faces = [], project = meshProjector(scale, pitch);
  let nozzle = null;
  function face(points, color) {
    const p = nozzle ? points.map(nozzle).map(project) : points.map(project);
    const [a,b,d] = p;
    const x = b[0]-a[0], y = b[1]-a[1], z = (b[2]-a[2])*scale;
    const u = d[0]-a[0], w = d[1]-a[1], h = (d[2]-a[2])*scale;
    const nx = y*h-z*w, ny = z*u-x*h, nz = x*w-y*u;
    const light = (.3*nx-.86*ny+.42*nz)*Math.sign(nz)/(hypot(nx,ny,nz)||1);
    const shade = .73 + .32*light + .13*Math.max(0,light)**10;
    const value = parseInt(color.slice(1),16);
    const rgb = [16,8,0].map(i => min(255,Math.round((value>>i & 255)*shade)));
    faces.push({ p, color: 0xff000000 | rgb[2]<<16 | rgb[1]<<8 | rgb[0] });
  }
  // Revolve elliptical sections along x, y or z. Subdivide long sections
  // to keep depth ordering stable as the camera passes the vehicle.
  function hull(axis, x, y, z, rings, color, sides = 14) {
    const ring = ([t, r, b = r, offset = 0]) => Array.from({length:sides},(_,j) => {
      const a = j * TAU / sides;
      const m = r*cos(a), n = b*sin(a);
      if (axis === 0) return [x+t, y+m+offset, z+n];
      if (axis === 1) return [x+m, y+t, z+n];
      return [x+m, y+n, z+t];
    });
    let last = ring(rings[0]);
    face(last,color);
    for (let i=1;i<rings.length;i++) {
      const next = ring(rings[i]);
      for (let j=0;j<sides;j++) {
        const k = (j+1)%sides;
        face([last[j],last[k],next[k],next[j]],color);
      }
      last = next;
    }
    face(last,color);
  }
  function block(x,y,z,dx,dy,dz,color) {
    const pts = Array.from({length:8},(_,i)=>[x+(i&1?dx:-dx)/2,y+(i&2?dy:-dy)/2,z+(i&4?dz:-dz)/2]);
    for (const indices of [[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]])
      face(indices.map(i=>pts[i]),color);
  }
  // Project the area swept during exposure. Keep the solid blades in
  // the depth buffer so that the hub still occludes the far blade.
  function sweep(point, speed) {
    if (speed < .05 || v.done) return;
    const rim=[];
    for(let i=0;i<52;i++){
      const a=i*TAU/52, [x,y]=project(point(cos(a),sin(a)));
      rim.push(x,y);
    }
    c.save();
    c.globalAlpha=clip(speed*1.6)*.34;
    poly(rim,'#2a4c6280','#e7f6ff',1.3);
    c.restore();
  }
  function rotor(x,y,z,r,a,speed) {
    sweep((u,w)=>[x+r*u,y,z+r*w],speed);
    for (let j=0;j<2;j++) {
      const dx = cos(a+j*Math.PI), dz = sin(a+j*Math.PI);
      const at = (l,w) => [x+l*dx-w*dz,y,z+l*dz+w*dx];
      face([at(0,-4),at(r,-3),at(r,3),at(0,5)],dark);
      face([at(r-9,-3),at(r,-3),at(r,3),at(r-9,3)],trim);
    }
  }
  const dark='#263c51', snow='#f5fafc', trim='#ff6423', glass='#396a87', tire='#162433', metal3='#9cb2c2';
  const both = [-1,1];
  if (v.id === 2) {
    const lower = booster || v.stage === 1;
    if (!booster) {
      hull(1,0,0,0,[[-183,.3],[-163,10],[-143,16]],trim,22);
      hull(1,0,0,0,[[-143,16],[-120,20],[-114,21]],snow,22);
      hull(1,0,0,0,[[-114,21],[-107,21]],trim,22);
      hull(1,0,0,0,[[-107,21],[-87,21],[-67,21],[-42,21],[-22,21]],snow,22);
      hull(1,0,0,0,[[-22,21],[-11,21]],dark,22);
      hull(1,0,0,0,[[-11,21],[-4,21]],snow,22);
      for (const d of both) {
        hull(2,0,-84,21*d,[[-2,10],[2,10]],dark);
        hull(2,0,-84,23*d,[[-1,7],[1,7]],glass);
        block(0,-48,21*d,4,24,2,trim);
      }
    }
    if (lower) {
      hull(1,0,0,0,[[-4,23],[16,23]],dark,22);
      hull(1,0,0,0,[[16,22],[40,22],[60,22],[80,22]],snow,22);
      hull(1,0,0,0,[[80,22],[103,22]],trim,22);
      hull(1,0,0,0,[[103,22],[124,22]],dark,22);
      for (let j=0;j<4;j++) {
        const a=j*TAU/4;
        face([[20,42],[50,115],[50,143],[20,122]].map(([r,h])=>[r*cos(a),h,r*sin(a)]),trim);
      }
    }
    const end=lower?124:-5;
    if (!booster) nozzle = deflectNozzle(end,v.gim);
    hull(1,0,end,0,[[0,12],[8,13],[21,18]],tire);
    hull(1,0,end,0,[[16,17],[19,18]],metal3);
    if (!booster && v.thrust) {
      const power = v.thrust/rated[v.stage-1];
      hull(1,0,end+21,0,[[0,15],[29*power,19],[(123+9*sin(v.t*49))*power,.1]],'#ff9928');
      hull(1,0,end+21,0,[[0,16],[30*power,20],[62*power,.5]],'#fffcc2');
    }
    nozzle=null;
    if (v.chute && !booster) {
      const r = 30*min(v.drogue*4,1)+97*v.main;
      for (let j=0;j<16;j++) {
        const a = j*TAU/16;
        const pt = (angle,radius,h) => [radius*r*cos(angle),-184-r*h,radius*r*sin(angle)];
        const m = project(pt(a,1,1.46)), n=project([0,-184,0]);
        line(m[0],m[1],n[0],n[1],'#475970',1);
        const b = a+TAU/16;
        const color = j%2 ? snow : trim;
        face([pt(a,1,1.46),pt(b,1,1.46),pt(b,.69,2.09),pt(a,.69,2.09)],color);
        face([pt(a,.69,2.09),pt(b,.69,2.09),pt(a,0,2.29)],color);
      }
    }
  } else if (v.id === 0) {
    hull(0,0,0,0,[[-68,9,21],[-35,28,53],[18,29,53],[60,15,28]],snow);
    block(0,25,0,82,26,74,dark);
    block(23,51,0,32,31,35,tire);
    hull(0,42,52,0,[[0,14],[6,12]],glass);
    for (const d of both) {
      block(0,59,d*48,7,52,7,dark);
      block(0,84,d*48,125,8,10,tire);
      block(d*87,0,0,20,14,196,dark);
      block(d*56,0,0,91,17,24,snow);
      for (const f of both) {
        const x = d*87,z=f*95;
        hull(1,x,0,z,[[-25,13],[7,13]],dark);
        hull(1,x,0,z,[[-21,14],[-14,14]],d>0?'#49ffc2':trim);
        const motor = (d < 0 ? 0 : 2) + (f < 0 ? 0 : 1);
        rotor(x,-27,z,75,v.rotorPhase[motor]*d*f,v.motors[motor]);
      }
    }
  } else if (v.id === 1) {
    hull(0,0,0,0,[[-252,6,5,-37],[-119,15,13,-20],[-41,46,38],[46,60,52],[105,50,43],[150,15,18,12]],trim,18);
    hull(0,0,-22,0,[[-24,24,45],[16,45,55],[62,40,55],[107,30,47,6],[142,14,25,18]],glass,18);
    block(-245,-51,0,20,68,5,trim);
    block(0,-67,0,9,53,9,dark);
    rotor(0,-96,0,234,v.rotorPhase[0],v.rpm);
    sweep((u,w)=>[-245+41*u,-37+41*w,9],v.rpm);
    hull(1,0,-96,0,[[-4,8],[4,9]],metal3);
    for (const d of both) {
      block(0,81,d*44,198,6,7,tire);
      for (const f of both) block(f*55,58,d*44,5,47,5,dark);
      const a = v.rotorPhase[0]*4, x=cos(a)*41,y=sin(a)*41;
      face([[-245,-37,9],[-251,-37,9],[-251+x*d,-37+y*d,9],[-245+x*d,-37+y*d,9]],dark);
    }
  } else if (v.id === 3) {
    hull(0,0,0,0,[[-212,6,6,-14],[-99,14,14,-4],[0,31,34],[99,25,28],[152,15,16]],snow);
    hull(0,10,-22,0,[[-64,4,9],[-35,25,25],[25,26,26],[69,6,14]],glass);
    face([[-200,-12,0],[-215,-78,0],[-193,-78,0],[-128,-10,0]],trim);
    block(-164,-13,0,37,6,136,dark);
    sweep((u,w)=>[157,56*u,56*w],v.power/35000);
    hull(0,154,0,0,[[0,10],[10,8],[15,2]],trim);
    hull(0,10,-22,0,[[2,27,27],[7,27,27]],snow);
    for (const d of both) {
      block(0,10,d*107,65,7,172,snow);
      block(0,10,d*195,66,8,17,trim);
      block(-36,12+v.mode*5,d*82,16,5,105,dark);
      block(-13,40,d*39,6,47,5,dark);
      hull(2,-13,61,d*39,[[-5,12],[5,12]],tire);
      const a = v.rotorPhase[0];
      const at = (r,w) => [157,(r*cos(a)-w*sin(a))*d,(r*sin(a)+w*cos(a))*d];
      face([at(0,-4),at(0,4),at(56,3),at(56,-3)],dark);
      face([at(49,-3),at(49,3),at(56,3),at(56,-3)],trim);
      hull(2,-13,61,d*44,[[-1,6],[1,6]],metal3);
      block(19,8,d*204,10,5,4,d<0?'#3bffd5':'#f6283a');
    }
    block(107,40,0,5,44,5,dark);
    hull(2,107,62,0,[[-5,11],[5,11]],tire);
  } else if (v.id === 4) {
    hull(0,0,0,0,[[-215,4],[-164,30],[-90,58],[-22,73],[50,78],[115,70],[164,52],[191,30],[202,1]],snow,22);
    for (const d of both) {
      face([[-187,0,0],[-214,89*d,0],[-166,89*d,0],[-99,0,0]],trim);
      block(-153,0,d*51,58,5,89,trim);
      block(14,78,d*38,38,12,28,dark);
      rotor(14,86,d*38,34,v.rotorPhase[0]*d,v.u);
    }
    block(12,79,0,99,41,49,dark);
    block(16,86,0,91,10,51,'#84ddf2');
  } else {
    const ruby='#f13332';
    hull(0,0,4,0,[[-211,15,61,13],[-183,33,84,11],[-106,38,89,7],[30,36,89,8],[145,31,87,13],[201,23,79,17],[215,15,65,24]],ruby,18);
    hull(0,0,-18,0,[[-158,4,62],[-70,30,72],[-10,39,71],[51,32,69],[133,5,65,7]],'#264761',18);
    block(0,49,0,358,11,155,tire);
    for (const d of both) {
      block(207,12,d*49,11,7,46,'#ecffff');
      block(-207,9,d*48,10,9,53,v.brake?'#fff0ba':'#ff3922');
      block(56,-8,d*91,27,10,16,ruby);
      block(-11,-30,d*70,6,35,4,tire);
      for (const f of both) {
        const x=f*136;
        hull(2,x,51,d*79,[[-16,40],[16,40]],tire,22);
        hull(2,x,51,d*96,[[-2,29],[2,29]],metal3,18);
        hull(2,x,51,d*99,[[-1,23],[1,23]],dark);
        for(let j=0;j<7;j++) {
          const a=j*TAU/7+v.x/.34;
          face([[x,51,d*101],[x+27*cos(a),51+27*sin(a),d*101],[x+26*cos(a+.28),51+26*sin(a+.28),d*101]],snow);
        }
      }
    }
  }
  paintMesh(faces);
}
