'use strict';


function canPower() {
  if (s.chute || s.done || pause || s.rollout) return false;
  if (s.id === 2) return (s.stage === 1 ? s.f1 : s.f2) > 0;
  return s.id === 1 || s.energy > 0;
}

function requestPower(u) {
  if (!canPower()) return;
  s.assist = '';
  s.u = clip(u);
}

function mainAction() {
  if (s.done) return reset();
  if (pause) {
    return playPause();
  }
  if (s.rollout) return;
  if (s.id === 5 && s.assist === 'stop') {
    s.assist = '';
  } else if (s.id !== 2) {
    if (s.assist === 'land' || s.assist === 'climb') {
      s.assist = '';
      if (!s.up) s.u = 0;
      say('Manual control');
    } else assist(s);
  } else if (!s.up && !s.f1) {
    reset();
  } else if (!s.up) {
    s.autoStage = true;
    switchMode(s);
  } else if (s.chute) {
    $('speed').value = $('speed').value === '1' ? '16' : '1';
  } else if (s.stage === 1) {
    s.autoStage = !s.autoStage;
    say(s.autoStage ? 'Auto staging and recovery on' : 'Manual flight · Space to separate');
  } else if (s.autoStage) {
    s.autoStage = false;
    say('Automatic recovery off · press P on descent');
  } else deploy(s);
}

function secondary() {
  if (!pause && (!s.chute || s.done)) {
    if (s.done) reset();else switchMode(s);
  }
}

function doCut() {
  if (!pause && !s.done && !s.chute && !s.rollout) {
    release();
    cut(s);
    say(s.id === 1 ? 'Collective lowered' : 'Throttle cut');
  }
}

function playPause() {
  if (!s.done) {
    pause = !pause;
    release();
    prev = 0;
    update();
    audioFrame();
  }
}
$('go').onclick = mainAction;
$('action').onclick = secondary;
$('cut').onclick = doCut;
$('reset').onclick = () => reset();
$('pause').onclick = playPause;
$('forces').onclick = () => toggle('forces', forces = !forces);
$('wind').onclick = () => toggle('wind', s.breeze = !s.breeze);
function selectAircraft(id) {
  if (id !== s.id) reset(id);
}
document.querySelectorAll('[data-id]').forEach((el, i) => el.onclick = () => selectAircraft(i));
$('speed').onchange = () => {
  prev = 0;
  $('speed').blur();
};
const commands = {
  KeyV: 'dim',
  Home: 'cameraHome',
  KeyC: 'source',
  KeyG: 'wind',
  KeyK: 'pause',
  KeyR: 'reset',
  KeyM: 'audio',
  KeyX: 'cut',
  KeyF: 'forces',
  KeyL: 'log',
  Slash: 'help',
  KeyT: 'go',
  Space: 'action'
};
// Holding a key is sampled by the fixed-step input mixer. Toggle keys fire only once.
const axes = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
window.addEventListener('keydown', e => {
  if ($('modal').open || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.tagName === 'SELECT' && /^(Arrow|Space|Digit|Home|End|Page)/.test(e.code)) return;
  const k = e.code;
  if (axes.includes(k)) {
    e.preventDefault();
    if (!pause && !s.done && !s.chute && !s.rollout && !e.repeat) keys[k] = true;
    return;
  }
  if (k === 'Space' || k === 'Slash' || k === 'Home') e.preventDefault();
  if (e.repeat) return;
  if (commands[k]) $(commands[k]).click();
  else if (k === 'KeyP' && !pause) deploy(s);
  else if (/^Digit[1-6]$/.test(k)) selectAircraft(+k[5] - 1);
});
window.addEventListener('keyup', e => delete keys[e.code]);
window.addEventListener('blur', release);
document.addEventListener('visibilitychange', () => {
  release();
  if (document.hidden && !s.done && (s.up || s.assist || s.u || s.vx)) pause = true;
  prev = 0;
  audioFrame();
});
const cancelDrags = [];
for (const box of [$('lx'), $('rx')]) {
  const left = box.id === 'lx';
  let pid = null;
  function move(e) {
    if (pid !== e.pointerId || pause || s.done || s.chute || s.rollout) return;
    let b = box.getBoundingClientRect();
    if (left) {
      let n = clip(.5 - (e.clientY - b.top - b.height * .5) / (b.height * .69));
      if (!s.id && !s.mode && abs(n - .5) < .048) n = .5;
      requestPower(n);
    } else {
      stick = clip((e.clientX - b.left - b.width * .5) / (b.width * .34), -1, 1);
      if (abs(stick) < .04) stick = 0;
    }
  }
  box.onpointerdown = e => {
    if (pid !== null || pause || s.done || s.chute || s.rollout || (left && !canPower()) || e.button !== 0) return;
    pid = e.pointerId;
    box.setPointerCapture(pid);
    if (left) leftHeld = true;
    move(e);
  };
  box.onpointermove = move;
  function cancelDrag() {
    if (pid !== null && box.hasPointerCapture(pid)) box.releasePointerCapture(pid);
    pid = null;
    if (left) leftHeld = false;else stick = 0;
  }
  cancelDrags.push(cancelDrag);
  box.onpointercancel = box.onpointerup = box.onlostpointercapture = e => {
    if (e.pointerId === pid) cancelDrag();
  };
}

// Standard mapping. Apply a rescaled 11% dead zone to each axis.

function gamepad() {
  let p = null;
  try {
    p = Array.from(navigator.getGamepads?.() || []).find(x => x && x.connected);
  } catch {}
  if (GP !== !!p) {
    GP = !!p;
    say(GP ? 'Gamepad connected' : 'Gamepad disconnected');
  }
  gpX = gpY = 0;
  if (!p) {
    oldButtons = [];
    waitForNeutral = false;
    return;
  }
  const b = p.buttons.map(n => n.pressed);
  const vertical = -dead(p.axes[1] || 0), horizontal = dead(p.axes[2] || 0);
  if (!vertical && !horizontal) waitForNeutral = false;
  else if (pause || s.done || s.rollout || s.chute || $('modal').open || document.hidden) waitForNeutral = true;
  if (!$('modal').open && !document.hidden) {
    if (!waitForNeutral) {
      gpY = vertical;
      gpX = horizontal;
    }
    const actions = [mainAction, () => {
      if (!pause) deploy(s);
    }, doCut, secondary];
    actions[9] = playPause;
    actions.forEach((f, i) => {
      if (b[i] && !oldButtons[i]) f();
    });
  }
  oldButtons = b;
}

function axis(neg, pos, b, a) {
  return Number(!!(keys[pos] || keys[a])) - Number(!!(keys[neg] || keys[b]));
}

// Input is consumed by the solver at 240 Hz. The recorder samples at 5 Hz.

function tick() {
  const u = axis('KeyS', 'KeyW', 'ArrowDown', 'ArrowUp') + gpY;
  if (!leftHeld && u) requestPower(s.u + clip(u, -1, 1) * DT * .53);
  const turn = clip(axis('KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight') + stick + gpX, -1, 1);
  if (turn) s.assist = '';
  step(s, turn);
  if (recordSample(s, rows)) historyDirty = true;
}
