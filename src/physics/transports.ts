// SI units. A positive body angle is nose-down for horizontal vehicles.
// This file is the source of the JS embedded by tools/project.mjs.
interface TransportState {
  id: number;
  up: boolean;
  assist: string;
  target: number;
  mode: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  wind: number;
  m: number;
  b: number;
  w: number;
  q: number;
  u: number;
  energy: number;
  power: number;
  liftX: number;
  liftY: number;
  angleOfAttack: number;
  stalled: boolean;
  airspeed: number;
}

type Forces = [number, number, number, number];
const transports = [
  { name: 'Airplane', mass: 620, capacity: 36000, cruise: 60 },
  { name: 'Airship', mass: 1240, capacity: 48000, cruise: 25 },
  { name: 'EV', mass: 1890, capacity: 75000, cruise: 100 / 3.6 }
];
const wingArea = 16, envelope = 980;
const degree = Math.PI / 180;
const bound = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const polar = (cl: number, flaps: number) => .032 + .047 * cl * cl + .038 * flaps;

function guideTransport(v: TransportState, rho: number, g: number): number {
  const plane = v.id === 3, landing = v.assist === 'land';
  if (v.assist === 'climb' && v.y >= v.target - .5) v.assist = 'hold';
  const vertical = landing ? -bound(.36 * v.y, .65, plane ? 2.5 : 1.5)
    : bound(.6 * (v.target - v.y), -2, plane ? 3 : 1.8);
  if (plane) {
    const speed = Math.max(0, v.vx - v.wind);
    v.mode = landing ? 1 : 0;
    if (!v.up) {
      v.u = 1;
      return speed < 25 ? 0 : -.55;
    }
    const cruise = landing ? 27 : 32;
    const qS = .5 * rho * Math.max(22, speed) ** 2 * wingArea;
    const trim = (v.m * g / qS - .30 - .32 * v.mode) / 4.8;
    const pitch = trim + Math.atan2(vertical, Math.max(speed, 20)) + .018 * (vertical - v.vy);
    const drag = qS * polar(v.m * g / qS, v.mode);
    const needed = drag + v.m * (g * vertical / Math.max(20, speed) + .8 * (cruise - speed));
    v.u = bound(needed / Math.min(2400, 76000 / Math.max(speed, 1)));
    return -bound(pitch / (18 * degree), -.9, .92);
  }
  // Vertical fans balance the difference between weight and buoyancy.
  const net = (v.m - rho * envelope) * g;
  v.u = bound((net + v.m * 1.25 * (vertical - v.vy)) / 2400);
  const drift = v.mode && !landing ? 5 : 0;
  const rel = drift - v.wind;
  return bound((v.m * .65 * (drift - v.vx) + .5 * rho * 6 * rel * Math.abs(rel)) / 1600, -1, 1);
}

function transportForces(v: TransportState, steer: number, rho: number, g: number, dt: number): Forces {
  const ux = v.vx - v.wind;
  const speed = v.airspeed = Math.hypot(ux, v.vy);
  let fx: number, fy: number, area: number, angular: number;
  if (v.id === 3) {
    const pathAngle = ux > 0 ? Math.atan2(v.vy, ux) : 0;
    const alpha = v.angleOfAttack = -v.b - pathAngle;
    const stall = (15 + 2 * v.mode) * degree;
    v.stalled = v.up && Math.abs(alpha) > stall;
    const excess = Math.max(0, Math.abs(alpha) - stall);
    const cl = (.30 + .32 * v.mode + 4.8 * bound(alpha, -stall, stall)) / (1 + 5 * excess);
    const lift = ux > 0 ? v.q * wingArea * cl : 0;
    v.liftX = -lift * Math.sin(pathAngle);
    v.liftY = lift * Math.cos(pathAngle);
    area = wingArea * (polar(cl, v.mode) + .8 * Math.sin(excess) ** 2);
    const thrust = (v.energy ? v.u : 0) * Math.min(2400, 76000 / Math.max(1, speed));
    fx = thrust * Math.cos(v.b);
    fy = -thrust * Math.sin(v.b);
    // Elevator authority rises with dynamic pressure. The nose wheel
    // prevents a parked airplane from pitching or rotating in a light gust.
    const authority = bound((v.q - 60) / 260);
    angular = 24 * (authority * steer * 18 * degree - v.b) - 8 * v.w;
    v.power = thrust * Math.max(speed, 20) / .85;
  } else {
    v.liftX = 0;
    v.liftY = rho * envelope * g;
    fx = v.energy > 0 ? 1600 * steer : 0;
    fy = v.energy > 0 ? 2400 * v.u : 0;
    area = 6;
    angular = 3 * (.055 * fx / 1600 - v.b) - 2.8 * v.w;
    v.power = (Math.abs(fx) * Math.max(10, speed) + fy * Math.max(9, Math.abs(v.vy))) / .78;
  }
  // Scale the last motor impulse by the fraction of this step we can power.
  const budget = v.energy * 3600 / dt;
  if (v.power >= budget && v.power > 0) {
    fx *= budget / v.power;
    fy *= budget / v.power;
    v.power = budget;
    v.energy = 0;
  } else v.energy -= v.power * dt / 3600;
  return [Math.hypot(fx, fy), Math.atan2(fx, fy), angular, area];
}

interface RoadState extends TransportState {
  acceleration: number;
  brake: number;
  rolling: number;
  recovered: number;
  lastSteer: number;
  fx: number;
  dx: number;
  thrust: number;
  peakV: number;
  peakQ: number;
  airtime: number;
  done: boolean;
  safe: boolean;
  sprint: number | null;
}

// A longitudinal EV model on a level road. The shared recorder uses "up"
// for an active trip and "airtime" for elapsed time since movement began.
function drive(v: RoadState, input: number, rho: number, g: number, dt: number): void {
  const car = transports[2], speed = v.vx, relative = speed - v.wind;
  const traction = Math.min(v.mode ? 15500 : 9500, (v.mode ? 330000 : 210000) / Math.max(1, speed));
  v.q = .5 * rho * relative ** 2;
  v.dx = -.5 * rho * .51 * relative * Math.abs(relative);
  const rolling = .011 * v.m * g;
  if (v.assist === 'drive') {
    v.u = bound(((car.cruise + (v.sprint === null ? .02 : 0) - speed) * v.m * 1.8 + rolling - v.dx) / traction);
  } else if (v.assist === 'stop') {
    input = -.56;
    v.u = 0;
  }
  v.lastSteer = input;
  if (input < 0 || v.energy <= 0) v.u = 0;
  let driveForce = v.energy > 0 ? bound(v.u + input) * traction * bound((70 - speed) / 2) : 0;
  // Work over a step is F * (v*dt + (F - resistance)*dt²/(2m)).
  // Use its positive quadratic root for battery and motor power limits.
  const workBudget = Math.min(v.energy * 3600 * .92, (v.mode ? 330000 : 210000) * dt);
  const a = .5 * dt * dt / v.m;
  const b = speed * dt + a * (v.dx - rolling);
  const limited = driveForce > 0 && driveForce * (b + a * driveForce) > workBudget;
  if (limited) driveForce = 2 * workBudget / (Math.sqrt(b*b + 4*a*workBudget) + b);
  v.brake = Math.min(16500 * bound(-input), Math.max(0, v.m * speed / dt + v.dx - rolling));
  v.thrust = driveForce;
  v.rolling = rolling;
  v.fx = driveForce - v.brake;
  const net = v.fx + v.dx - rolling;
  v.vx = Math.max(0, speed + net / v.m * dt);
  if (v.vx < 1e-10) v.vx = 0;
  v.acceleration = (v.vx - speed) / dt;
  const distance = (speed + v.vx) * .5 * dt;
  if (!v.up && !v.vx) {
    v.rolling = v.power = 0;
    return;
  }
  v.up = true;
  v.airtime += dt;
  v.x += distance;
  v.peakV = Math.max(v.peakV, v.vx);
  v.peakQ = Math.max(v.peakQ, v.q);
  if (v.sprint === null && v.vx >= car.cruise) v.sprint = v.airtime;
  const regen = Math.min(v.brake * distance * .73 / 3600, 80000 * dt / 3600, car.capacity - v.energy);
  v.recovered += regen;
  const used = Math.min(v.energy, (limited ? workBudget : driveForce * distance) / .92 / 3600) - regen;
  v.power = used * 3600 / dt;
  v.energy = Math.max(0, v.energy - used);
  if (v.energy < 1e-12) v.energy = 0;
  if (!v.vx) {
    v.done = v.safe = true;
    v.up = false;
    v.assist = '';
    v.u = v.thrust = v.fx = v.rolling = v.brake = v.lastSteer = v.acceleration = v.power = 0;
  }
}
