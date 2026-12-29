// Exercise real control handlers against a minimal DOM, without browser packages.
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { model, read } from '../tools/project.mjs';

const handlers = {}, nodes = {};
function element(id) {
  return nodes[id] ??= {
    id, style:{}, dataset:{}, tagName:'BUTTON', value:'1', classList:{toggle(){}},
    click() { if (!this.disabled) this.onclick(); },
    setAttribute(key, value) { this[key] = value; },
    getContext: () => new Proxy({}, { get: () => () => {} }),
    getBoundingClientRect: () => ({width:100, height:100, top:0, left:0}),
    setPointerCapture(pid) { this.pid = pid; },
    hasPointerCapture(pid) { return pid === this.pid; },
    releasePointerCapture() { this.pid = null; }
  };
}
const vehicles = Array.from({length:6}, (_,i) => element('nav'+i));
const target = { addEventListener(name, fn) { handlers[name] = fn; } };
const context = { $:element, window:target, document:{ ...target, querySelectorAll:()=>vehicles },
  clearTimeout(){}, setTimeout(){}, centerCamera(){}, render(){}, audioFrame(){} };
const files = [...model,'src/interface/cockpit.js','src/interface/controls.js'];
const ctrl = runInNewContext(files.map(read).join('\n') +
  '\n({ reset, tick, update, gamepad, state:()=>s, count:()=>rows.length, paused:()=>pause })', context);
const key = (code, repeat=false, tagName='BODY') =>
  handlers.keydown({code, repeat, target:{tagName}, preventDefault(){}});
ctrl.reset(0);
key('KeyT');
for (let i=0;i<1600;i++) ctrl.tick();
ctrl.update();
const flight = ctrl.state(), count = ctrl.count();
assert.ok(flight.up && count > 20);
vehicles[0].click();
key('Digit1');
key('Digit3',false,'SELECT');
assert.equal(ctrl.state(), flight);
assert.equal(ctrl.count(), count);
key('KeyK');
key('KeyK',true);
assert.ok(ctrl.paused());
assert.ok(nodes.action.disabled && nodes.cut.disabled);
key('KeyD');
key('KeyT');
ctrl.tick();
assert.equal(ctrl.state().assist, 'hold');
const pointer = {pointerId:1, button:0, clientX:85, clientY:40};
nodes.rx.onpointerdown(pointer);
ctrl.tick();
assert.equal(ctrl.state().lastSteer,1);
key('KeyK');
assert.equal(nodes.rx.pid,null);
key('KeyK');
nodes.rx.onpointermove(pointer);
ctrl.tick();
assert.equal(ctrl.state().lastSteer,0);
key('Digit6');
assert.equal(ctrl.count(),0);
assert.equal(ctrl.state().id,5);
key('Space');
key('KeyT');
ctrl.tick();
assert.equal(ctrl.state().mode,1);
assert.ok(ctrl.state().vx>0);
key('KeyT');
for (let i=0;i<30 && !ctrl.state().done;i++) ctrl.tick();
ctrl.update();
assert.ok(ctrl.state().done && nodes.result.innerHTML.includes('Trip complete'));
for (const [index, vehicle] of vehicles.entries()) {
  vehicle.click();
  assert.equal(ctrl.state().id,index);
  assert.ok(!nodes.powerLabel.innerHTML.includes('undefined'));
}
const pad = {connected:true, axes:[0,-.9,0], buttons:[]};
context.navigator = {getGamepads:()=>[pad]};
ctrl.gamepad();
ctrl.tick();
assert.ok(ctrl.state().u>0);
key('KeyX');
ctrl.gamepad();
ctrl.tick();
assert.equal(ctrl.state().u,0,'Held stick defeated power cut');
pad.axes[1] = 0;
ctrl.gamepad();
pad.axes[1] = -1;
ctrl.gamepad();
ctrl.tick();
assert.ok(ctrl.state().u>0);
key('Digit4');
Object.assign(ctrl.state(),{up:true,vx:26,vy:-1,y:.0001});
ctrl.tick();
ctrl.update();
assert.ok(ctrl.state().rollout && nodes.go.disabled && nodes.action.disabled);
key('KeyT');
key('KeyW');
key('Space');
ctrl.tick();
assert.ok(ctrl.state().rollout && !ctrl.state().u && !ctrl.state().mode);
console.log('Gamepad neutral lockout and landing roll controls passed.');
console.log('Cockpit selection, pause, keyboard, pointer release and EV controls passed.');
