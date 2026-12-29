'use strict';

/* Guide p. 3. Each aircraft returns the same tuple:
   [thrust in N, force axis in rad, pitch acceleration in rad/s², CdA in m²].
   st is steering in [-1,1], sig = density / sea-level density.
   In Acro the pilot asks for a rotation rate. Stabilize tracks an angle. */

function drone(s: VehicleState, st: number, sig: number, g: number, dt: number): Forces {
  let T = 0;
  if (s.u > .02 && s.energy > 0) {
    if (s.mode) {
      T = s.u * 46 * sig;
    } else {
      // Capture a reference altitude once, on entry into the centre band.
      // Reset the integral outside the band and clamp it while holding.
      const center = s.u >= .46 && s.u <= .54;
      if (center && s.hold === null) s.hold = s.y;
      if (!center) {
        s.hold = null;
        s.integral = 0;
      }
      const e = center && s.hold !== null ? s.hold - s.y : 0;
      const rate = center ? 0 : s.u > .54 ? 6 * (s.u - .54) / .46 : 3.5 * (s.u - .46) / .44;
      if (center && s.up) s.integral = clip(s.integral + e * dt, -1, 1);
      let a = center ? 5 * e + .72 * s.integral - 4.1 * s.vy : 2.8 * (rate - s.vy);
      T = s.m * max(0, g + a) / max(.55, cos(s.b));
      if (!s.up && s.u <= .54) T = 0;
    }
  } else {
    s.hold = null;
    s.integral = 0;
  }
  const J = .048,
    arm = .18,
    cap = 11.5 * sig;
  const acc = s.mode ? 18 * (st * 5.3 - s.w) : 106 * wrap(.60 * st - s.b) - 17 * s.w;
  // With +df on each left motor and -df on each right motor,
  // the commanded torque is 4 * arm * df. Reserve actuator headroom.
  const df = T > 0 ? clip(J * acc / (4 * arm), -cap * .48, cap * .48) : 0;
  const base = clip(T / 4, abs(df), cap - abs(df));
  let sum = 0,
    moment = 0,
    p = 0;
  for (let i = 0; i < 4; i++) {
    const sign = i < 2 ? 1 : -1;
    // Invert F = cap * r², then allow the rotor to spool toward its target.
    const target = sqrt(clip((base + sign * df) / max(cap, 1e-12)));
    const r = s.motors[i] += (target - s.motors[i]) * (1 - exp(-dt / .045));
    s.rotorPhase[i] = (s.rotorPhase[i] + r * dt * 440) % TAU;
    const f = cap * r * r;
    sum += f;
    moment += sign * arm * f;
    p += 185 * sig * r ** 3;
  }
  s.power = s.energy > 0 && s.u > .02 ? p + 8 : 0;
  // Convert watts times seconds to watt-hours.
  const old = s.energy;
  s.power = min(s.power, s.energy * 3600 / dt);
  s.energy = s.power >= old * 3600 / dt ? 0 : max(0, old - s.power * dt / 3600);
  if (old && !s.energy) {
    cut(s);
    message(s, 'Battery empty · motors spooling down');
  }
  return [sum, s.b, moment / J - .18 * sig * s.w, .11];
}
