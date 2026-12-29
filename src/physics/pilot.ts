'use strict';

// The secondary control is Space on a keyboard or Y on a standard gamepad.

function switchMode(s: VehicleState) {
  if (s.done || s.rollout) return;
  if (s.id === 5) {
    s.mode = 1 - s.mode;
    message(s, s.mode ? 'Sport mode' : 'Eco mode');
  } else if (s.id >= 3) {
    s.mode = 1 - s.mode;
    if (s.id === 3) {
      s.assist = '';
      message(s, s.mode ? 'Flaps extended' : 'Flaps retracted');
    } else {
      message(s, s.mode ? 'Cruise selected · 5 m/s with assist' : 'Station keeping selected');
    }
  } else if (s.id === 0) {
    s.assist = '';
    s.hold = null;
    s.integral = 0;
    s.mode = 1 - s.mode;
    if (s.up && s.u > .02) s.u = s.mode ? clip(s.thrust / (46 * density(s.y) / 1.225)) : 0.5;
    message(s, s.mode ? 'Acro · stick commands pitch rate' : 'Stabilize · self-level enabled');
  } else if (s.id === 1) {
    if (s.fuel <= 0) return message(s, 'Fuel depleted');
    s.engine = !s.engine;
    s.assist = '';
    message(s, s.engine ? 'Engine on · governor active' : 'Engine off · rotor coasting');
  } else if (!s.up) {
    if (!s.f1) return message(s, 'Booster empty · reset to refuel');
    s.u = 1;
    message(s, 'Main engine ignition');
  } else if (s.stage === 1) separate(s);else deploy(s);
}

// Select a task for the flight director. The director only commands the
// same inputs a human pilot has. It never teleports an aircraft.

function assist(s: VehicleState) {
  if (s.id === 2 || s.done || s.rollout) return;
  if ((s.id === 0 || s.id >= 3) && !s.energy && !(s.id === 5 && s.up) || s.id === 1 && !s.fuel) return message(s, 'No power available');
  if (s.id < 4) s.mode = 0;
  if (s.id === 5) {
    s.assist = s.up ? 'stop' : 'drive';
    return;
  }
  s.engine = true;
  s.assist = !s.up ? 'climb' : s.assist === 'hold' ? 'land' : 'hold';
  s.target = s.up ? s.y : s.id === 0 ? 5 : s.id === 1 ? 12 : transports[s.id - 3].cruise;
  if (s.assist === 'climb' && s.id === 1 && s.rpm < .95) message(s, 'Waiting for 95% rotor speed');
}

function director(s: VehicleState, st: number, sigma: number, g: number) {
  if (!s.assist) return st;
  if (s.id >= 3) return guideTransport(s, 1.225 * sigma, g);
  const heli = s.id === 1;
  if (heli && !s.up && s.rpm < .95) {
    s.u = 0;
    return 0;
  }
  if (s.assist === 'climb' && s.y >= s.target - .2) s.assist = 'hold';
  const land = s.assist === 'land';
  const speed = land ? -clip(.53 * s.y, .52, heli ? 2 : 1.5) : clip((s.target - s.y) * 1.35, -2.3, heli ? 3.2 : 2.4);
  if (!heli) {
    s.u = abs(speed) < .09 ? .5 : speed > 0 ? .54 + .46 * speed / 6 : .46 + .44 * speed / 3.5;
  } else {
    const want = clip(1.9 * (speed - s.vy), -4, 4);
    const corr = .017 * max(0, -s.vy);
    s.u = clip(s.m * (g + want) / (21500 * sigma * groundBoost(s.y) * max(.5, s.rpm ** 2) * max(.72, cos(s.b + s.disc))) - corr);
  }
  // A velocity damper, not a position lock. Neutralize drag from local wind.
  const drag = .5 * 1.225 * sigma * (heli ? 2.3 : .11) * abs(s.wind) * s.wind;
  return clip((-s.vx * (heli ? .78 : 1.5) - drag / s.m) / g / (heli ? .42 : .60), -.58, .58);
}
