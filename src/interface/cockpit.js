'use strict';

// Shared elements, flight selection and HUD.
const icons = {
  cube: '<path d="M12 2 2 7v10l10 5 10-5V7ZM2 7l10 5 10-5m-10 5v10M7 4.5l10 5"/>',
  car: '<path d="M2 17v-5l4-1 4-5h6l4 5 2 1v5H2ZM6 11h14M4 17v2h3v-2m10 0v2h3v-2M5 14h2m10 0h2"/>',
  plane: '<path d="m2 9 8 1 1-7q1-3 2 0l1 7 8-1v3l-8 3v4l3 1v2l-5-1-5 1v-2l3-1v-4l-8-3Z"/>',
  ship: '<ellipse cx="13" cy="10" rx="9" ry="6"/><path d="M4 9 1 5v10l3-3M9 16l1 3h6l1-3M5 10h16"/>',
  source: '<path d="M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18"/>',
  quad: '<circle cx="5" cy="5" r="3.5"/><circle cx="19" cy="5" r="3.5"/><circle cx="5" cy="19" r="3.5"/><circle cx="19" cy="19" r="3.5"/><path d="M5 5l14 14M5 19 19 5"/><rect x="9.5" y="8" width="5" height="8" rx="1.5" fill="currentColor"/>',
  heli: '<path d="M2 7l3 5h5l3-3h4q4 1 5 6l-2 2h-9l-3-3-5-1ZM8 5h13M14 5v4M12 17v3m6-3v3M9 20h11l2-1m-6-9v4h5M1 5l3 4M1 9l3-4"/>',
  rocket: '<path d="M8.5 16V9Q9 5 12 2q3 3 3.5 7v7zM8.5 11l-4 4v4l4-2m7-6 4 4v4l-4-2M11 19l1 3 1-3"/><circle cx="12" cy="9" r="1.5"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m-5 0 5-5"/>',
  audio: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  wind: '<path d="M3 8h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-2-5M5 16h9a3 3 0 1 1-3 3"/>',
  book: '<path d="M12 6q-5-3-10-1v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  mount: '<path d="M2 19 9 7l3 5 4-9 7 16zm11-9 4 2 2-2"/>',
  charge: '<rect x="2" y="6" width="18" height="12" rx="2"/><path d="M23 10v4M6 10v4m4-4v4m4-4v4"/>',
  motor: '<path d="M3 18a10 10 0 1 1 18 0M12 14l5-6"/><circle cx="12" cy="14" r="2"/>',
  tank: '<path d="M4 21V3h10v18M2 21h14M5 10h8m1 3h2q2 0 2 2v2a2 2 0 0 0 4 0V8l-4-4m4 6h-3V6"/>',
  up: '<path d="M12 17V3m-6 6 6-6 6 6M4 20h16"/>',
  down: '<path d="M12 3v13m6-6-6 6-6-6M4 20h16"/>',
  reset: '<path d="M3 5v6h6M3.2 11a9 9 0 1 1 2 7"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  pause: '<path d="M8 5v14m8 0V5" stroke-width="4"/>',
  play: '<path d="M6 4v16l14-8z" fill="currentColor"/>',
  graph: '<path d="M3 3v17h18M6 15l5-6 4 3 6-7"/>',
  force: '<path d="M5 19 19 5M10 5h9v9M5 7v12h12"/>',
  hold: '<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>',
  chute: '<path d="M2 11a10 10 0 0 1 20 0H2l10 11 10-11M12 2q-7 5 0 20 7-15 0-20"/>'
};
const ico = k => '<svg aria-hidden="true" viewBox="0 0 24 24">' + icons[k] + '</svg>';
const put = (id, txt) => {
  if ($(id).textContent !== String(txt)) $(id).textContent = txt;
};

function button(id, html) {
  if ($(id).dataset.last !== html) {
    $(id).innerHTML = html;
    $(id).dataset.last = html;
  }
}

function toggle(id, a) {
  $(id).classList.toggle('on', a);
  $(id).setAttribute('aria-pressed', a);
}
let s = start(),
  pause = false,
  forces = false,
  audioOn = false,
  acc = 0,
  prev = 0,
  rows = [],
  notifier,
  GP = false,
  oldButtons = [],
  waitForNeutral = false,
  historyDirty = false,
  gpX = 0,
  gpY = 0,
  keys = {},
  stick = 0,
  leftHeld = false,
  afterImpact = false;
const dead = n => Math.sign(n) * clip((abs(n) - .11) / .89),
  pct = x => Math.round(x * 100) + '%',
  unit = x => (abs(x) < .05 ? 0 : x).toFixed(1);

function say(txt) {
  clearTimeout(notifier);
  put('toast', txt);
  if (txt) notifier = setTimeout(() => put('toast', ''), max(950, 2500 / sqrt(Number($('speed').value) || 1)));
}

function release() {
  cancelDrags.forEach(cancel => cancel());
  keys = {};
  leftHeld = false;
  if (gpX || gpY) waitForNeutral = true;
  stick = gpX = gpY = 0;
}

function reset(id = s.id) {
  const wind = s.breeze;
  s = start(id);
  centerCamera();
  s.breeze = wind;
  pause = false;
  afterImpact = false;
  release();
  acc = 0;
  rows = [];
  prev = 0;
  drawHistory();
  $('speed').value = 1;
  $('result').hidden = true;
  say('');
  document.querySelectorAll('[data-id]').forEach((b, i) => {
    b.classList.toggle('on', i === id);
    b.setAttribute('aria-pressed', i === id);
  });
  const road = id === 5;
  $('quantity').innerHTML = road ? ico('motor') + ' Speed' : ico('mount') + ' Altitude';
  put('vLabel', road ? 'Distance' : 'Vertical');
  put('hLabel', road ? 'Accel.' : 'Horizontal');
  put('bLabel', road ? '0–100' : 'Pitch');
  put('peakLabel', road ? 'Top speed' : 'Peak altitude');
  put('logLabel', road ? 'Trip log' : 'Flight log');
  $('log').setAttribute('aria-label', $('logLabel').textContent);
  $('log').title = $('logLabel').textContent + ' (L)';
  $('view').setAttribute('aria-label', road ? 'Electric sedan on an alpine test track' : 'Aircraft at an alpine airfield');
  $('trace').setAttribute('aria-label', (road ? 'Speed' : 'Altitude') + ' over the last 30 seconds');
  put('leftLabel', road ? 'Accelerator' : id === 1 ? 'Collective' : id === 4 ? 'Lift fans' : 'Throttle');
  put('rightLabel', ['Pitch', 'Cyclic', 'Steering', 'Elevator', 'Drive', 'Brake / boost'][id]);
  button('cut', (id === 1 ? 'Lower collective' : 'Cut power') + ' <kbd>X</kbd>');
  $('cut').title = id === 1 ? 'Lower collective to zero (X)' : 'Cut throttle (X)';
  $('resLabel').innerHTML = ico(id === 1 || id === 2 ? 'tank' : 'charge') + ['Battery', 'Fuel', 'Propellant', 'Battery', 'Battery', 'Battery'][id];
  $('powerLabel').innerHTML = ico('motor') + ['Throttle', 'Rotor RPM', 'Throttle', 'Throttle', 'Lift fans', 'Drive'][id];
  update();
  render(s, forces);
}
const clock = t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
// Keep displayed actions in the same order as mainAction().

function primaryLabel(v, paused) {
  if (v.done) return ['reset', v.id === 5 ? 'Drive again' : 'Fly again'];
  if (paused) return ['play', 'Resume'];
  if (v.rollout) return ['down', 'Braking'];
  if (v.id === 5) return v.assist === 'stop' ? ['hold', 'Coast'] : v.up ? ['hold', 'Stop'] : ['car', 'Drive'];
  if (!v.up) {
    if (v.id === 2) return v.f1 ? ['rocket', 'Auto launch'] : ['reset', 'Reset'];
    return v.assist ? ['hold', 'Cancel assist'] : ['up', 'Take off'];
  }
  if (v.id === 2) {
    if (v.stage === 1) return ['rocket', v.autoStage ? 'Cancel auto' : 'Enable auto'];
    if (v.chute) return ['down', $('speed').value === '1' ? 'Speed up' : 'Real time'];
    return ['chute', v.autoStage ? 'Cancel auto' : 'Parachute'];
  }
  if (v.assist === 'hold') return ['down', 'Land'];
  return v.assist ? ['hold', 'Cancel assist'] : ['hold', v.id === 3 ? 'Level flight' : 'Hover'];
}

function phase(v, paused) {
  if (v.id === 5) return paused ? 'Paused' : v.done ? 'Stopped' : !v.up ? 'Parked' : v.brake ? 'Braking' : v.assist ? 'Auto drive' : v.u || v.fx ? 'Driving' : 'Coasting';
  if (v.done) return v.safe ? 'Landed' : 'Impact';
  if (paused) return 'Paused';
  if (v.id === 3) {
    if (v.rollout) return 'Landing roll';
    if (!v.up) return v.vx > .1 ? 'Takeoff roll' : 'On runway';
    if (v.stalled) return 'Stall';
    if (v.assist === 'hold') return 'Cruising';
  }
  if (v.id === 4 && v.assist === 'hold' && v.mode) return 'Cruising';
  if (!v.up) return v.id === 1 && v.engine && v.rpm < .95 ? 'Spooling up' : 'On pad';
  if (v.id === 2) {
    if (v.chute) return 'Recovery';
    if (v.vy < 0) return 'Descent';
    return v.thrust ? 'Powered ascent' : 'Coasting';
  }
  return {
    climb: 'Climbing',
    hold: 'Hover',
    land: 'Landing'
  }[v.assist] || 'In flight';
}

function drawHistory() {
  historyDirty = false;
  const trace = $('trace'), g = trace.getContext('2d');
  const w = trace.width, h = trace.height;
  g.clearRect(0, 0, w, h);
  const end = rows.at(-1)?.[0] || 0;
  const recent = rows.slice(-151);
  const channel = s.id === 5 ? 3 : 2;
  const top = max(1, ...recent.map(r => r[channel]));
  const x = t => w - 5 - (end - t) * (w - 10) / 30;
  const y = a => h - 6 - a / top * (h - 12);
  g.beginPath();
  g.moveTo(5, y(end >= 30 ? recent[0][channel] : 0));
  for (const row of recent) g.lineTo(x(row[0]), y(row[channel]));
  const lastY = y(recent.at(-1)?.[channel] || 0);
  g.lineTo(w - 5, lastY);
  g.strokeStyle = '#79e4d1';
  g.lineWidth = 3;
  g.stroke();
  g.lineTo(w - 5, h);
  g.lineTo(5, h);
  g.fillStyle = '#5ce1be24';
  g.fill();
  g.beginPath();
  g.arc(w - 5, lastY, 5, 0, TAU);
  g.fillStyle = '#79e4d1';
  g.fill();
}

function secondaryLabel(v) {
  if (v.done) return 'Reset';
  switch (v.id) {
    case 0: return v.mode ? 'Stabilize' : 'Acro';
    case 1: return v.engine ? 'Engine off' : 'Engine on';
    case 2: return !v.up ? 'Ignite' : v.stage === 1 ? 'Separate' : v.chute ? 'Deployed' : 'Chute';
    case 3: return v.mode ? 'Flaps up' : 'Flaps down';
    case 4: return v.mode ? 'Hold position' : 'Cruise';
    case 5: return v.mode ? 'Eco' : 'Sport';
  }
}

function update() {
  let k = s.id,
    q = k >= 3 ? s.energy / transports[k - 3].capacity : k === 0 ? s.energy / 28 : k === 1 ? s.fuel / 50 : s.stage === 1 ? s.f1 / initial[0] : s.f2 / initial[1];
  if (k !== 5) {
    const large = s.y >= 10000;
    put('alt', large ? (s.y / 1e3).toFixed(2) : unit(s.y));
    put('aunit', large ? 'km' : 'm');
    put('peak', s.peak >= 10000 ? (s.peak / 1000).toFixed(2) + ' km' : unit(s.peak) + ' m');
    put('vy', unit(s.vy) + ' m/s');
    put('vx', unit(s.vx) + ' m/s');
    put('pitch', unit(s.b / RAD) + '°');
  }
  put('wx', unit(s.wind) + ' m/s');
  put('rho', density(s.y) < .0005 ? '<0.001 kg/m³' : density(s.y).toFixed(3) + ' kg/m³');
  put('res', q > 0 && q < .01 ? '<1%' : pct(q));
  $('bar').style.width = pct(q);
  $('bar').style.background = q < .15 ? '#ff815a' : '#5ce1be';
  const power = k === 1 ? s.rpm : k === 5 ? (s.energy ? clip(s.u + s.lastSteer) : 0) : s.u;
  put('power', pct(power));
  $('tbar').style.width = pct(clip(power));
  if (k < 3) {
    const rocketMode = s.main ? 'Main canopy' : s.chute ? 'Drogue' : 'Stage ' + s.stage + (s.autoStage ? ' · Auto' : ' · Manual');
    put('mode', k === 0 ? s.mode ? 'Acro' : 'Stabilize' : k === 1 ? s.engine ? 'Engine on' : 'Engine off' : rocketMode);
    put('aux', k === 0 ? Math.round(s.power) + ' W · ' + s.energy.toFixed(1) + ' Wh' : k === 1 ? Math.round(s.rpm * 40 * 60 / TAU) + ' rpm · ' + s.fuel.toFixed(1) + ' kg' : Math.round(s.m) + ' kg · ' + (s.q / 1000).toFixed(1) + ' kPa');
  } else if (k === 3) {
    put('mode', s.rollout ? 'Wheel brakes' : s.stalled ? 'Stall · lower nose' : s.mode ? 'Flaps down' : 'Flaps up');
    put('aux', s.rollout ? unit(s.x - s.touchdownX) + ' m · ' + unit(-s.acceleration) + ' m/s²' :
      unit(s.airspeed) + ' m/s air · ' + unit(s.power / 1000) + ' kW');
  } else if (k === 4) {
    put('mode', s.assist === 'land' ? 'Approach' : s.mode ? 'Cruise' : 'Station keeping');
    put('aux', unit(s.liftY / 1000) + ' kN · ' + unit(s.power / 1000) + ' kW');
  }
  if (k === 5) {
    put('alt', unit(s.vx * 3.6));
    put('aunit', 'km/h');
    put('peak', unit(s.peakV * 3.6) + ' km/h');
    put('vy', s.x >= 1000 ? (s.x / 1000).toFixed(2) + ' km' : unit(s.x) + ' m');
    put('vx', unit(s.acceleration) + ' m/s²');
    put('pitch', s.sprint === null ? '—' : s.sprint.toFixed(2) + ' s');
    put('mode', s.power < 0 ? 'Regenerating' : s.mode ? 'Sport' : 'Eco');
    put('aux', unit(s.power / 1000) + ' kW · ' + (s.energy / 1000).toFixed(1) + ' kWh');
  }
  const state = phase(s, pause);
  put('statusText', state);
  $('dot').style.background = pause ? '#fbc367' : (s.done && !s.safe) || s.stalled ? '#ff754c' : '#62e7bc';
  put('timer', 'T+ ' + clock(elapsedRun(s)));
  button('pause', ico(pause ? 'play' : 'pause'));
  $('pause').disabled = $('speed').disabled = s.done;
  $('pause').setAttribute('aria-label', pause ? 'Resume' : 'Pause');
  $('lx').setAttribute('aria-disabled', !canPower());
  $('rx').setAttribute('aria-disabled', pause || s.done || s.chute || s.rollout);
  $('go').disabled = s.rollout && !pause;
  const labelGo = primaryLabel(s, pause);
  button('go', ico(labelGo[0]) + labelGo[1] + ' <kbd>T</kbd>');
  button('action', secondaryLabel(s) + ' <kbd>Space</kbd>');
  $('action').disabled = pause || s.rollout || (!s.done && (s.chute || (k === 2 && !s.up && !s.f1)));
  $('cut').disabled = pause || s.done || s.chute || s.rollout;
  put('leftNum', pct(s.u));
  let steer = s.done ? 0 : s.lastSteer;
  put('rightNum', pct(steer));
  $('lk').style.top = 84.5 - 69 * s.u + '%';
  $('rk').style.left = 50 + 34 * steer + '%';
  $('lx').setAttribute('aria-valuenow', Math.round(s.u * 100));
  $('rx').setAttribute('aria-valuenow', Math.round(steer * 100));
  if (s.messages.length) {
    say(s.messages.at(-1));
    s.messages = [];
  }
  if (s.done && !afterImpact) {
    release();
    afterImpact = true;
    say('');
    const dismiss = '<button class="dismiss" aria-label="Dismiss results" onclick="this.parentElement.hidden=true">' + ico('close') + '</button>';
    if (k === 5) {
      $('result').innerHTML = dismiss + '<h2>Trip complete</h2><p>' + unit(s.x) + ' m · ' + unit(s.peakV * 3.6) +
        ' km/h peak<br>' + unit(s.recovered) + ' Wh recovered</p><button onclick="showLog()">View trip log</button>';
      $('result').hidden = false;
      return;
    }
    const miss = ['sink rate', k === 3 ? 'ground speed' : 'lateral speed', 'pitch', 'rotation'].filter((n, i) => s.impact[i] > limits[k][i]);
    $('result').innerHTML = dismiss + '<h2 style="color:' + (s.safe ? '#64e2bc' : '#ff9462') + '">' + (s.safe ? 'Safe landing' : 'Hard impact') + '</h2><p>' + s.impact[0].toFixed(2) + ' m/s down · ' + s.impact[1].toFixed(2) +  (k === 3 ? ' m/s forward<br>' : ' m/s across<br>') + unit(s.impact[2]) + '° pitch · ' + unit(s.impact[3]) + '°/s</p>' + (k === 3 && s.safe ? '<p>Landing roll · ' + unit(s.x - s.touchdownX) + ' m</p>' : '') + (miss.length ? '<p>Limit exceeded for ' + miss.join(', ') + '</p>' : '') + '<button onclick="showLog()">View flight log</button>';
    $('result').hidden = false;
  }
}
