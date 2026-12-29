'use strict';


function separate(s: VehicleState) {
  if (s.id !== 2 || s.stage !== 1 || s.done || s.chute) return false;
  if (!s.up || s.y < 20) {
    message(s, 'Separation locked below 20 m');
    return false;
  }
  // Paired axial spring impulses. The shared reference point is continuous at release.
  const total = airframeMass(s),
    mb = dryOne + s.f1,
    mu = total - mb;
  const ux = sin(s.b),
    uy = cos(s.b),
    dv = 3;
  s.booster = {
    x: s.x,
    y: s.y,
    vx: s.vx - dv * mu / total * ux,
    vy: s.vy - dv * mu / total * uy,
    b: s.b,
    w: s.w + .6,
    m: mb
  };
  s.vx += dv * mb / total * ux;
  s.vy += dv * mb / total * uy;
  s.separationTime = s.t;
  s.stage = 2;
  s.u = 1;
  s.gim = 0;
  s.m = mu;
  s.thrust = s.fx = s.fy = 0;
  s.q = .5 * density(s.y) * ((s.vx - s.wind) ** 2 + s.vy ** 2);
  message(s, 'Booster released · stage 2 ignition');
  return true;
}

function deploy(s: VehicleState) {
  if (s.id !== 2 || s.done || s.chute) return false;
  const fail = s.stage !== 2 ? 'Separate the booster first' : s.y < 100 ? 'Too low · minimum 100 m' : s.y > 8000 ? 'Thin air · wait until 8 km' : s.vy >= 0 ? 'Wait for descent' : s.q > 16000 ? 'Air load high · wait for q ≤ 16 kPa' : '';
  if (fail) {
    message(s, fail);
    return false;
  }
  cut(s);
  s.chute = true;
  message(s, 'Drogue deployed · main automatic');
  return true;
}

// Guide pp. 5–6. The final step can burn only the remaining fuel.
// Thrust already includes exhaust momentum.

function rocket(s: VehicleState, st: number, sig: number, g: number, dt: number): Forces {
  if (s.autoStage && s.stage === 1 && !s.f1 && s.y >= 20) separate(s);
  let k = s.stage - 1,
    key: 'f1' | 'f2' = k ? 'f2' : 'f1';
  if (!s[key]) s.u = 0;
  let used = min(s[key], s.chute ? 0 : s.u * rated[k] * dt / ve[k]);
  const T = used * ve[k] / dt;
  s[key] = max(0, s[key] - used);
  if (used && !s[key]) {
    s.u = 0;
    message(s, k ? 'Upper stage burnout · coasting' : !s.up ? 'Booster empty · reset to refuel' : s.autoStage ? 'Booster burnout' : 'Booster spent · separate now');
  }
  // Apply the same gimbal deflection to the pitch moment and the force
  // direction. A positive nozzle displacement pushes the tail to the left.
  const arm = k ? 3.5 : 8,
    J = airframeMass(s) * (k ? 6 : 31);
  const demand = J * clip(2.3 * wrap(st * .38 - s.b) - 2.65 * s.w, -.65, .65);
  const angle = T ? Math.asin(clip(demand / (T * arm), -.11, .11)) : 0;
  s.gim += (angle - s.gim) * (1 - exp(-dt / .095));
  let tau = T * arm * sin(s.gim);
  // Upper-stage coast control consumes 1 kg of gas per 1250 N·m·s.
  s.jet = 0;
  if (k && !T && !s.chute && s.gas > 0 && abs(demand) > 8) {
    s.jet = clip(demand, -min(3500, s.gas * 1250 / dt), min(3500, s.gas * 1250 / dt));
    s.gas = max(0, s.gas - abs(s.jet) * dt / 1250);
    tau += s.jet;
  }
  let area = k ? 2.1 : 4.2;
  if (s.chute) {
    s.u = 0;
    s.drogue = min(1, s.drogue + dt / 2);
    if (s.y <= 850 && s.q < 1800 && s.drogue === 1 || s.main) {
      if (!s.main) message(s, 'Main canopy opening');
      s.main = min(1, s.main + dt / 4);
    }
    // Interpolate the effective canopy area as each chute opens.
    const smooth = (t: number) => t * t * (3 - 2 * t);
    area += 14 * smooth(s.drogue) + 584 * smooth(s.main);
    tau += J * (-4 * s.b - 3.4 * s.w) * s.drogue;
  }
  return [T, s.b - s.gim, tau / J - .4 * sig * s.w, area];
}

function debris(s: VehicleState, dt: number) {
  const p = s.booster;
  if (!p) return;
  const u = p.vx - s.wind,
    drag = .5 * density(p.y) * hypot(u, p.vy) * 10 / p.m;
  p.vx -= drag * u * dt;
  p.vy -= (gravity(p.y) + drag * p.vy) * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.b += p.w * dt;
  if (p.y <= 0) s.booster = null;
}
