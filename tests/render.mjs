// Exercise the actual drawing functions, including the software depth buffer.
// Only the browser's Canvas2D API is stubbed. Layout is checked in the browser.
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {scripts,read} from '../tools/project.mjs';

let meshes = 0, balance = 0;
const finite = args => {
  for (const n of args) if (typeof n === 'number' && !Number.isFinite(n))
    throw new Error('Invalid canvas coordinate ' + n);
};
function gradient(...args) {
  finite(args);
  return {addColorStop: (...args)=>finite(args)};
}
const ctx = new Proxy({
  save(){balance++}, restore(){balance--},
  createLinearGradient:gradient, createRadialGradient:gradient,
  measureText:txt=>({width:txt.length*6}),
  createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
  putImageData({width,data},x,y,l,t,w,h){
    assert.ok(data.subarray(0,width*h*4).some((n,i)=>i%4===3 && n===255 && ((i>>2)%width)<w),
              'Empty 3D mesh');
    meshes++;
  }
}, {get:(target,key)=>target[key] ?? ((...args)=>finite(args))});
const nodes = {};
function node(){
  return {clientWidth:640,clientHeight:420,style:{},classList:{add(){},toggle(){}},
    setAttribute(){},getContext:()=>ctx};
}
const document = {getElementById:id=>nodes[id] ??= node(),createElement:node};
const code = scripts.filter(x=>x.includes('/view/') || x.includes('/physics/') || x.endsWith('cockpit.js') || x.endsWith('telemetry.js')).map(read).join('\n');
const api = runInNewContext(code + `
  ({resize,start,step,assist,switchMode,separate,deploy,
    draw(v,mode,a,h) { spatial=mode; yaw=a; elevation=h; render(v,true); }})
`,{document,Path2D:class {},devicePixelRatio:1,window:{addEventListener(){}}});
api.resize();
const check = v=>{
  const first = meshes;
  for (const [mode,a,h] of [[false,0,0],[true,-.48,.15],[true,1.57,.035],[true,3.14,.68]]) {
    api.draw(v,mode,a,h);
    assert.equal(balance,0,'Unbalanced canvas state');
  }
  assert.equal(meshes-first,3*(v.booster ? 2 : 1));
};
for(let id=0;id<6;id++){
  const v=api.start(id);
  check(v);
  if(id===2)api.switchMode(v);
  else api.assist(v);
  for(let i=0;i<240*11;i++) api.step(v);
  check(v);
  if(id===2){
    assert.ok(api.separate(v));
    api.step(v,1);
    check(v);
    Object.assign(v,{booster:null,y:300,vy:-12,q:100});
    api.deploy(v);
    for(let i=0;i<240*5;i++)api.step(v);
    assert.ok(v.chute && v.main);
    check(v);
  }
}
console.log('Startup, six vehicles, staging, parachute and force overlays passed in side view and three 3D angles.');
