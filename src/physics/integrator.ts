'use strict';

// Guide p. 8. Grade the first contact before changing the velocities.

function touchdown(s: VehicleState) {
  const [a, b, c, d] = limits[s.id],
    v = [abs(s.vy), abs(s.vx), abs(s.b / RAD), abs(s.w / RAD)];
  s.impact = v;
  s.safe = v[0] <= a && v[1] <= b && v[2] <= c && v[3] <= d;
  s.rollout = s.id === 3 && s.safe && s.vx > .05;
  s.touchdownX = s.x;
  s.done = !s.rollout;
  s.up = false;
  if (!s.rollout) s.vx = 0;
  s.vy = s.w = s.lastSteer = 0;
  s.jet = s.liftX = s.liftY = 0;
  s.stalled = false;
  if (s.id === 4) s.liftY = density(0) * envelope * G;
  cut(s);
  s.thrust = s.fx = s.fy = s.dx = s.dy = s.power = 0;
  s.engine = false;
  if (s.rollout) {
    message(s, 'Touchdown · wheel braking');
    return;
  }
  if (s.safe) s.b = 0;
  message(s, (s.safe ? 'Safe landing' : 'Hard impact') + ' · ' + v[0].toFixed(2) + ' m/s down');
}

// Ground spoilers dump most residual lift. Braking builds over the
// first second as the nose wheel settles and weight transfers to the tires.
function rolloutStep(s: VehicleState, rho: number, g: number, dt: number) {
  const vx = s.vx, relative = vx - s.wind;
  s.groundTime += dt;
  s.b *= exp(-dt / .38);
  s.w = -s.b / .38;
  s.angleOfAttack = -s.b;
  s.liftX = 0;
  s.liftY = .5 * rho * max(0, relative) ** 2 * wingArea * .18;
  const normal = max(0, s.m * g - s.liftY);
  s.dx = -.5 * rho * relative * abs(relative) * wingArea * .15;
  s.rolling = .025 * normal;
  s.brake = normal * .34 * clip((s.x - s.touchdownX) / max(1, s.impact?.[1] ?? 1) + .08);
  s.acceleration = (s.dx - s.rolling - s.brake) / s.m;
  s.vx = max(0, vx + s.acceleration * dt);
  s.x += (vx + s.vx) * .5 * dt;
  if (!s.vx) {
    s.dx = s.liftY = 0;
    s.b = s.w = s.angleOfAttack = s.rolling = s.brake = s.acceleration = 0;
    s.rollout = false;
    s.done = true;
    message(s, 'Stopped · ' + (s.x - s.touchdownX).toFixed(1) + ' m landing roll');
  }
}

// Force calculations use start-of-step conditions. Instruments and CSV
// describe the state at the end of the step, including the contact response.
function updateAirData(s: VehicleState) {
  s.airspeed = hypot(s.vx - s.wind, s.vy);
  s.q = .5 * density(s.y) * s.airspeed ** 2;
  if (s.up || s.rollout || s.id === 3 && s.vx) s.peakQ = max(s.peakQ, s.q);
}

// Guide p. 2. One fixed step of semi-implicit Euler integration.
// Visual frame rate and time controls only change how many steps run.

function step(s: VehicleState, input = 0, dt = DT) {
  if (!Number.isFinite(input) || !Number.isFinite(dt) || !(dt > 0 && dt <= DT)) throw new RangeError('Invalid command or time step');
  if (s.done) return;
  s.t += dt;
  const g = gravity(s.y),
    rho = density(s.y),
    sig = rho / 1.225;
  const wx = s.breeze ? (3.8 * sin(.45 * s.t) + 1.6 * cos(1.3 * s.t) + 1.4) * sqrt(sig) : 0;
  s.wind += (wx - s.wind) * (1 - exp(-dt / .65));
  if (s.rollout) {
    rolloutStep(s, rho, g, dt);
    updateAirData(s);
    return;
  }
  if (s.id === 5) {
    const moving = s.up, charged = s.energy > 0;
    drive(s, clip(input, -1, 1), rho, g, dt);
    if (!moving && s.up) message(s, 'Drive started');
    if (charged && !s.energy) {
      cut(s);
      message(s, 'Battery empty · coasting');
    }
    if (s.done) message(s, 'Stopped');
    updateAirData(s);
    return;
  }
  const st = director(s, clip(input, -1, 1), sig, g);
  const u = s.vx - s.wind,
    speed = hypot(u, s.vy);
  s.q = .5 * rho * speed * speed;
  if (s.id === 2 && s.stage === 2 && s.autoStage && s.vy < 0 && s.y <= 8000 && s.y >= 100 && s.q <= 16000 && !s.chute) deploy(s);
  s.lastSteer = s.chute ? 0 : st;
  const charged = s.energy > 0;
  const [T, axis, alpha, area] = s.id >= 3
    ? transportForces(s, st, rho, g, dt)
    : [drone, helicopter, rocket][s.id](s, st, sig, g, dt);
  // Estimated propeller angular speed for the two electric aircraft.
  // Integrating phase avoids a discontinuous jump as power changes.
  if (s.id === 3 || s.id === 4) {
    const omega = s.id === 3 ? 215 * Math.cbrt(s.power / 90000) : 152 * sqrt(s.u);
    s.rotorPhase[0] = (s.rotorPhase[0] + omega * dt) % TAU;
  }
  if (s.id >= 3 && charged && !s.energy) {
    cut(s);
    message(s, 'Battery empty · propulsion off');
  }
  // The mass after any staging event is the starting mass of this burn step.
  const mass = airframeMass(s),
    mid = (s.m + mass) / 2;
  s.thrust = T;
  s.m = mass;
  s.fx = T * sin(axis);
  s.fy = T * cos(axis);
  // Multiply by the relative velocity vector to give quadratic drag.
  const drag = .5 * rho * area * speed;
  s.dx = -drag * u;
  s.dy = -drag * s.vy;
  const ax = (s.fx + s.dx + s.liftX) / mid,
    ay = (s.fy + s.dy + s.liftY) / mid - g;
  if (s.up || ay > 1e-6) {
    if (!s.up) {
      s.up = true;
      s.liftAt = s.t;
      s.rolling = 0;
      message(s, 'Liftoff');
    }
    s.airtime += dt;
    s.w += alpha * dt;
    s.b = wrap(s.b + s.w * dt);
    s.vx += ax * dt;
    s.vy += ay * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.peak = max(s.peak, s.y);
    s.peakV = max(s.peakV, hypot(s.vx, s.vy));
    s.peakQ = max(s.q, s.peakQ);
    if (s.y <= 0) {
      s.y = 0;
      touchdown(s);
    }
  } else if (s.id === 3) {
    // Wheels constrain vertical motion during the takeoff roll.
    const oldSpeed = s.vx;
    s.rolling = min(.025 * max(0, -ay) * mid, max(0, mid * (ax + oldSpeed / dt)));
    s.vx = max(0, oldSpeed + (ax - s.rolling / mid) * dt);
    if (s.vx < 1e-10) s.vx = 0;
    s.x += (oldSpeed + s.vx) * .5 * dt;
    if (oldSpeed || s.vx) s.groundTime += dt;
    s.peakV = max(s.peakV, s.vx);
    s.w += alpha * dt;
    s.b = clip(s.b + s.w * dt, -.22, 0);
    if (s.b === 0 && s.w > 0 || s.b === -.22 && s.w < 0) s.w = 0;
  } else {
    s.b = s.w = s.y = s.vx = s.vy = 0;
  }
  updateAirData(s);
  debris(s, dt);
}
