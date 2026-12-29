'use strict';

// Guide p. 4. The pad correction falls smoothly to unity at eight metres.
const groundBoost = (h: number) => 1 + .14 * clip(1 - h / 8) ** 2;

function helicopter(s: VehicleState, st: number, sig: number, g: number, dt: number): Forces {
  // Lumped rotor energy with a torque-limited governor and descent inflow.
  const r = s.rpm,
    omega = 40 * r,
    J = 550,
    rho = 1.225 * sig;
  const on = s.engine && s.fuel > 0,
    govern = on ? 1 : 0;
  s.collective += (s.u - s.collective) * (1 - exp(-dt / .16));
  // Project air-relative velocity onto the rotor normal. A negative
  // axial velocity can return energy to the rotor during descent.
  const axial = s.vy * cos(s.b + s.disc) + (s.vx - s.wind) * sin(s.b + s.disc);
  const aug = clip(-axial * .017, 0, .32);
  const L = 21500 * sig * r * r * (s.collective + aug) * groundBoost(s.y);
  const induced = 1.12 * L * sqrt(L / max(1e-9, 2 * rho * 80)) / groundBoost(s.y);
  const load = 28000 * sig * r ** 3 + induced + L * axial * (axial < 0 ? .85 : 1);
  // Load power divided by angular speed gives torque. The denominator
  // is bounded at startup. The governor has both power and torque limits.
  const tauL = load / max(omega, .5);
  const tauE = govern ? clip(tauL + 11800 * (1 - r), 0, min(7300, 280000 / max(1, omega))) : 0;
  const brake = max(0, r - 1.08) * 65000;
  s.rpm = max(0, r + dt * (tauE - tauL - brake) / (40 * J));
  s.rotorPhase[0] = (s.rotorPhase[0] + 20 * (r + s.rpm) * dt) % TAU;
  s.power = tauE * omega;
  if (on) {
    s.fuel = max(0, s.fuel - dt * (.0012 + s.power * 8e-8));
    if (!s.fuel) {
      s.engine = false;
      s.assist = '';
      message(s, 'Fuel empty · engine off');
    }
  }
  if (r < .95 && s.rpm >= .95 && on) message(s, 'Rotor ready · 95% RPM');
  // A cyclic command tilts the rotor disc relative to the fuselage.
  const request = clip(4.6 * wrap(.42 * st - s.b) - 2.9 * s.w, -1.4, 1.4);
  s.disc += (clip(request * 1850 / max(L * 1.45, 1000), -.14, .14) - s.disc) * (1 - exp(-dt / .15));
  return [L, s.b + s.disc, L * 1.45 * sin(s.disc) / 1850 - .12 * sig * s.w, 2.3];
}
