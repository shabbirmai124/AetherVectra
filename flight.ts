// AetherVectra 3D | SI units. World +X east, +Y up, -Z north.
// The quaternion maps body vectors to world vectors. Angular rates are body-local.
import { Vector3 as V, Quaternion as Q } from "three";
export const dt = 1 / 240,
  g0 = 9.80665,
  rad = Math.PI / 180,
  tau = Math.PI * 2;
const { sin, cos, abs, min, max, hypot, sqrt, exp } = Math;
export const clamp = (x: number, a = 0, b = 1) => max(a, min(b, x));
export const density = (h: number) => 1.225 * exp(-max(0, h) / 8500);
export const gravity = (h: number) => g0 * (6371000 / (6371000 + max(h, 0))) ** 2;
export const approach = (a: number, b: number, r: number) => a + (b - a) * (1 - exp(-dt / r));
export const up = new V(0, 1, 0),
  north = new V(0, 0, -1);
export const names = ["Quadcopter", "Helicopter", "Rocket"];
export type Craft = 0 | 1 | 2;
export type Axes = { pitch: number; roll: number; yaw: number };
export const neutral: Axes = { pitch: 0, roll: 0, yaw: 0 };
export const limits = [
  [2, 2.5, 16, 65],
  [2.2, 3, 12, 35],
  [7, 9, 23, 40],
];
export function smooth(a: number, b: number, x: number) {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
}
function hash(x: number, z: number) {
  let i = Math.imul(x, 1779033703) ^ Math.imul(z, 1597334677);
  i = Math.imul(i ^ (i >>> 16), 2246822519);
  return ((i ^ (i >>> 13)) >>> 0) / 4294967296;
}
export function noise(x: number, z: number) {
  const a = Math.floor(x),
    b = Math.floor(z),
    u = smooth(0, 1, x - a),
    v = smooth(0, 1, z - b);
  return (
    (hash(a, b) * (1 - u) + hash(a + 1, b) * u) * (1 - v) +
    (hash(a, b + 1) * (1 - u) + hash(a + 1, b + 1) * u) * v
  );
}
// Continuous valley height in metres. Keep the entire concrete apron level.
export function terrain(x: number, z: number) {
  const d = hypot(x, z);
  if (d < 170) return 0;
  const valley = smooth(170, 650, d);
  const ridge = smooth(470, 2200, d);
  const valleyFloor = (noise(x / 360, z / 360) * 70 - 29) * valley;
  const peaks =
    abs(noise(x / 1010 + 39, z / 1010) - 0.5) * 1420 +
    noise(x / 497, z / 497) * 294 +
    noise(x / 202, z / 202) * 152 +
    noise(x / 87, z / 87) * 62 +
    noise(x / 42, z / 42) * 28;
  return valleyFloor + 0.426 * ridge * peaks;
}
export const water = -8;
export const floor = (x: number, z: number) => max(terrain(x, z), water);
export function slopeNormal(x: number, z: number) {
  return new V(
    floor(x - 0.5, z) - floor(x + 0.5, z),
    1,
    floor(x, z - 0.5) - floor(x, z + 0.5),
  ).normalize();
}
const X = new V(1, 0, 0);
const stages = [
  { dry: 4200, prop: 12000, thrust: 350000, ve: 1450 },
  { dry: 1188, prop: 3600, thrust: 98000, ve: 1600 },
];
type Booster = { p: V; v: V; q: Q; m: number };
export type Assist = "off" | "climb" | "hold" | "land";
export type Impact = {
  down: number;
  lateral: number;
  tilt: number;
  rotation: number;
  safe: boolean;
  water: boolean;
  reason: string;
};
const mix = [
  [-1, -1, 1],
  [1, -1, -1],
  [1, 1, 1],
  [-1, 1, -1],
] as const;
export const rotorMix = mix;
export class Flight {
  p = new V();
  v = new V();
  q = new Q();
  w = new V();
  wind = new V();
  windEnabled = false;
  thrust = new V();
  drag = new V();
  moment = new V();
  inertia = new V();
  air = new V();
  time = 0;
  elapsed = 0;
  peak = 0;
  maxSpeed = 0;
  maxQ = 0;
  airborne = false;
  impact: Impact | null = null;
  throttle = 0;
  inputs = { ...neutral };
  auto: Assist = "off";
  target = 0;
  reference = new V();
  power = 0;
  motors = [0, 0, 0, 0];
  phases = [0, 0, 0, 0];
  battery = 28;
  acro = false;
  hold: number | null = null;
  integral = 0;
  engine = true;
  rpm = 0;
  collective = 0;
  fuel = 50;
  disc = new V();
  tail = 0;
  stage = 0;
  prop = [stages[0].prop, stages[1].prop];
  gas = 12;
  automatic = false;
  gimbal = new V();
  chute = false;
  drogue = 0;
  main = 0;
  debris: Booster | null = null;
  events: { time: number; text: string }[] = [];
  phase = 0;
  constructor(public id: Craft) {}
  get mass() {
    if (this.id === 0) return 2;
    if (this.id === 1) return 1150 + this.fuel;
    return (
      stages[1].dry + this.prop[1] + this.gas + (this.stage === 0 ? stages[0].dry + this.prop[0] : 0)
    );
  }
  get altitude() {
    return max(0, this.p.y - floor(this.p.x, this.p.z));
  }
  get resource() {
    return this.id === 0
      ? this.battery / 28
      : this.id === 1
        ? this.fuel / 50
        : this.prop[this.stage] / stages[this.stage].prop;
  }
  get airspeed() {
    return this.v.clone().sub(this.wind).length();
  }
  get pressure() {
    return 0.5 * density(this.p.y) * this.v.clone().sub(this.wind).lengthSq();
  }
  get heading() {
    const f = north.clone().applyQuaternion(this.q);
    return Math.atan2(f.x, -f.z);
  }
  // Resolve pitch and bank in a yaw-first frame. Positive bank is right wing down.
  get attitude() {
    const localUp = up.clone().applyQuaternion(this.q.clone().invert());
    return { pitch: Math.asin(clamp(-localUp.z, -1, 1)), bank: Math.atan2(-localUp.x, localUp.y) };
  }
  get tilt() {
    return Math.acos(clamp(up.clone().applyQuaternion(this.q).y, -1, 1)) / rad;
  }
  get horizontal() {
    return hypot(this.v.x, this.v.z);
  }
  get status() {
    if (this.impact) return this.impact.safe ? "Landed" : "Impact";
    if (!this.airborne) return this.id === 1 && this.engine && this.rpm < 0.95 ? "Spooling" : "On pad";
    if (this.id === 2)
      return this.chute
        ? "Recovery"
        : this.v.y < 0
          ? "Descent"
          : this.thrust.length() > 0
            ? "Ascent"
            : "Coast";
    return { off: "Manual", climb: "Climbing", hold: "Hover", land: "Landing" }[this.auto];
  }
  note(text: string) {
    this.events.push({ time: this.time, text });
  }
  manual() {
    this.auto = "off";
  }
  cut() {
    this.throttle = 0;
    this.manual();
    this.hold = null;
    this.integral = 0;
    this.automatic = false;
  }
  action() {
    if (this.impact) return;
    if (this.id === 2) {
      if (!this.airborne) {
        this.throttle = 1;
        this.automatic = true;
        this.note("Automatic launch");
      } else if (!this.chute) {
        this.automatic = !this.automatic;
        this.note(this.automatic ? "Automatic sequence on" : "Manual staging and recovery");
      }
      return;
    }
    if (!this.resource) return this.note("Energy depleted");
    this.acro = false;
    this.engine = true;
    this.integral = 0;
    this.hold = null;
    if (this.auto === "land" || this.auto === "climb") {
      this.manual();
      return;
    }
    this.reference.copy(this.p);
    if (!this.airborne) {
      this.auto = "climb";
      this.target = this.p.y + (this.id === 0 ? 5 : 12);
    } else if (this.auto === "hold") {
      this.auto = "land";
    } else {
      this.auto = "hold";
      this.target = this.p.y;
    }
  }
  secondary() {
    if (this.impact) return;
    this.manual();
    if (this.id === 0) {
      this.acro = !this.acro;
      this.hold = null;
      this.integral = 0;
      if (this.airborne && this.throttle > 0.02)
        this.throttle = this.acro
          ? clamp(this.thrust.length() / ((46 * density(this.p.y)) / 1.225))
          : 0.5;
      this.note(this.acro ? "Acro · direct rate control" : "Stabilize · self-level");
    } else if (this.id === 1) {
      if (this.fuel <= 0) return this.note("Tank empty");
      this.engine = !this.engine;
      this.note(this.engine ? "Governor active" : "Engine off · rotor coasting");
    } else if (!this.airborne) {
      this.throttle = 1;
      this.automatic = false;
      this.note("Manual launch");
    } else if (!this.stage) this.separate();
    else this.deploy();
  }
  separate() {
    if (this.id !== 2 || this.stage || this.impact) return false;
    if (!this.airborne || this.altitude < 20) {
      this.note("Separation locked below 20 m");
      return false;
    }
    const mass = this.mass,
      mb = stages[0].dry + this.prop[0],
      axis = up.clone().applyQuaternion(this.q);
    // Equal and opposite spring impulses along the axis conserve linear momentum.
    this.debris = {
      m: mb,
      p: this.p.clone().addScaledVector(axis, 7),
      v: this.v.clone().addScaledVector(axis, (-3 * (mass - mb)) / mass),
      q: this.q.clone(),
    };
    // Move the contact reference from the booster bell to the upper bell.
    // Both rigid bodies then continue from their pre-release visual positions.
    this.p.addScaledVector(axis, 14);
    this.v.addScaledVector(axis, (3 * mb) / mass);
    this.stage = 1;
    this.gimbal.setScalar(0);
    this.throttle = 1;
    this.note("Booster released · stage 2 ignition");
    return true;
  }
  recoveryBlock() {
    if (!this.airborne) return "Recovery requires flight";
    if (!this.stage) return "Separate the booster first";
    if (this.v.y >= 0) return "Wait for descent";
    if (this.altitude < 100) return "Below 100 m";
    if (this.altitude > 8000) return "Wait until 8 km AGL";
    if (this.pressure > 16000) return "Wait for q ≤ 16 kPa";
    return "";
  }
  deploy() {
    if (this.id !== 2 || this.impact || this.chute) return false;
    const why = this.recoveryBlock();
    if (why) {
      this.note(why);
      return false;
    }
    this.cut();
    this.chute = true;
    this.note("Drogue opening");
    return true;
  }
  // Height and position feedback generate normal pilot commands. No direct velocity overrides.
  director(input: Axes, g: number, sigma: number) {
    if (this.auto === "off") return { ...input };
    const heli = this.id === 1;
    if (!this.airborne && heli && this.rpm < 0.95) {
      this.throttle = 0;
      return { ...neutral };
    }
    if (this.auto === "climb" && this.p.y >= this.target - 0.18) this.auto = "hold";
    const speed =
      this.auto === "land"
        ? -clamp(this.altitude * 0.56, 0.48, heli ? 2 : 1.55)
        : clamp((this.target - this.p.y) * 1.4, -2, heli ? 3.2 : 2.5);
    if (heli) {
      const a = clamp(1.9 * (speed - this.v.y), -4, 4);
      const liftAxis = this.disc.clone().setY(1).normalize().applyQuaternion(this.q);
      this.throttle = clamp(
        (this.mass * (g + a)) /
          (21500 * sigma * this.groundBoost() * max(0.5, this.rpm ** 2) * max(0.7, liftAxis.y)) -
          0.017 * max(0, -this.v.y),
      );
    } else
      this.throttle =
        abs(speed) < 0.07 ? 0.5 : speed > 0 ? 0.54 + (0.46 * speed) / 6 : 0.46 + (0.44 * speed) / 3.5;
    const correction = this.reference
      .clone()
      .sub(this.p)
      .multiplyScalar(heli ? 0.18 : 0.58)
      .addScaledVector(this.v, heli ? -0.86 : -1.65)
      .addScaledVector(this.drag, -1 / this.mass);
    const local = correction
      .setY(0)
      .applyAxisAngle(up, this.heading)
      .multiplyScalar(1 / (g * (heli ? 0.41 : 0.6)));
    return { pitch: clamp(-local.z, -0.62, 0.62), roll: clamp(local.x, -0.62, 0.62), yaw: 0 };
  }
  // Desired thrust normal in the heading frame, transformed to the body frame.
  // Cross product supplies the shortest tilt correction. Yaw is independently rate-controlled.
  control(a: Axes, angle: number, kp: number, kd: number, yawRate: number) {
    const goal = new V(Math.tan(a.roll * angle), 1, -Math.tan(a.pitch * angle))
      .normalize()
      .applyAxisAngle(up, -this.heading)
      .applyQuaternion(this.q.clone().invert());
    const err = up.clone().cross(goal);
    if (goal.y < -0.999 && err.length() < 0.001) err.x = 1;
    return err
      .multiplyScalar(kp)
      .addScaledVector(this.w, -kd)
      .setY((-a.yaw * yawRate - this.w.y) * kd);
  }
  private quad(a: Axes, g: number, sigma: number) {
    this.inertia.set(0.048, 0.074, 0.048);
    let total = 0;
    if (this.throttle > 0.02 && this.battery > 0) {
      if (this.acro) total = this.throttle * 46 * sigma;
      else {
        const u = this.throttle,
          center = u >= 0.46 && u <= 0.54;
        if (center) this.hold ??= this.p.y;
        else {
          this.hold = null;
          this.integral = 0;
        }
        const e = (this.hold ?? this.p.y) - this.p.y;
        if (center && this.airborne) this.integral = clamp(this.integral + e * dt, -1, 1);
        const speed = u > 0.54 ? (6 * (u - 0.54)) / 0.46 : (3.5 * (u - 0.46)) / 0.44;
        const acc = center ? 5 * e + 0.72 * this.integral - 4.1 * this.v.y : 2.8 * (speed - this.v.y);
        total = (this.mass * max(0, g + acc)) / max(0.55, up.clone().applyQuaternion(this.q).y);
        if (!this.airborne && u <= 0.54) total = 0;
      }
    } else {
      this.hold = null;
      this.integral = 0;
    }
    const request = this.acro
      ? new V(-a.pitch * 5.3, -a.yaw * 2.5, -a.roll * 5.3).sub(this.w).multiplyScalar(18)
      : this.control(a, 0.6, 106, 17, 2.3);
    request.multiply(this.inertia);
    // X layout. Each moment is r cross F plus propeller reaction torque.
    const cap = 11.5 * sigma,
      arm = 0.18,
      reaction = 0.028;
    const offsets = mix.map(
      ([x, z, d]) => ((-z * request.x) / arm + (x * request.z) / arm + (d * request.y) / reaction) / 4,
    );
    let lo = min(...offsets),
      hi = max(...offsets);
    const scale = total > 0 ? min(1, cap / max(1e-9, hi - lo)) : 0;
    const base = clamp(total / 4, -lo * scale, cap - hi * scale);
    let watts = 8;
    mix.forEach(([x, z, d], i) => {
      const desired = sqrt(clamp((base + offsets[i] * scale) / max(1e-12, cap)));
      const r = (this.motors[i] = approach(this.motors[i], desired, 0.045));
      const f = cap * r * r;
      this.thrust.y += f;
      this.moment.x -= arm * z * f;
      this.moment.z += arm * x * f;
      this.moment.y += d * reaction * f;
      this.phases[i] = (this.phases[i] + r * dt * 360) % tau;
      watts += 185 * sigma * r ** 3;
    });
    this.power = this.battery > 0 && this.throttle > 0.02 ? watts : 0;
    this.battery = max(0, this.battery - (this.power * dt) / 3600);
    if (!this.battery && this.power) {
      this.cut();
      this.note("Battery empty");
    }

    this.moment.addScaledVector(this.w.clone().multiply(this.inertia), -0.18 * sigma);
    return 0.11;
  }
  groundBoost() {
    return 1 + 0.14 * clamp(1 - this.altitude / 8) ** 2;
  }
  private helicopter(a: Axes, sigma: number) {
    this.inertia.set(1850, 2300, 1230);
    const r = this.rpm,
      omega = 40 * r,
      boost = this.groundBoost();
    this.collective = approach(this.collective, this.throttle, 0.16);
    const axis = this.disc.clone().setY(1).normalize();
    const axial = this.air.dot(axis.clone().applyQuaternion(this.q));
    const lift = 21500 * sigma * r * r * (this.collective + clamp(-axial * 0.017, 0, 0.32)) * boost;
    // A lumped shaft model. Descent can drive the rotor through the axial power term.
    const induced = (1.12 * lift * sqrt(lift / max(1e-9, 2 * 1.225 * sigma * 80))) / boost;
    const load =
      (28000 * sigma * r ** 3 + induced + lift * axial * (axial < 0 ? 0.85 : 1)) / max(omega, 0.5);
    const engineTorque =
      this.engine && this.fuel > 0
        ? clamp(load + 11800 * (1 - r), 0, min(7300, 280000 / max(1, omega)))
        : 0;
    this.rpm = max(0, r + (dt * (engineTorque - load - max(0, r - 1.08) * 65000)) / (40 * 550));
    this.power = engineTorque * omega;
    this.phase += omega * dt;
    if (this.engine) {
      this.fuel = max(0, this.fuel - dt * (0.0012 + this.power * 8e-8));
      if (!this.fuel) {
        this.engine = false;
        this.manual();
        this.note("Fuel empty · rotor coasting");
      }
      if (r < 0.95 && this.rpm >= 0.95) this.note("Rotor ready");
    }
    const acc = this.control(a, 0.41, 4.6, 3.05, 1.3);
    // Hub tilt produces real lateral thrust, then a moment about the centre of mass.
    const factor = max(lift * 1.45, 1000);
    this.disc.x = approach(this.disc.x, clamp((-acc.z * 1230) / factor, -0.14, 0.14), 0.15);
    this.disc.z = approach(this.disc.z, clamp((acc.x * 1850) / factor, -0.14, 0.14), 0.15);
    this.thrust.copy(this.disc).setY(1).normalize().multiplyScalar(lift);
    this.moment.crossVectors(new V(0, 1.45, 0), this.thrust);
    // Tail-rotor anti-torque with ideal trim compensation for side force.
    this.tail = clamp((engineTorque + acc.y * 2300) / 5.5, -1450 * r * r, 1450 * r * r);
    this.moment.y = 5.5 * this.tail - engineTorque;
    this.moment.addScaledVector(this.w.clone().multiply(this.inertia), -0.12 * sigma);
    return this.projectedArea(2.3, 1.65);
  }
  // Interpolate effective drag area from nose-on to broadside. A squared
  // direction cosine is unchanged when switching from ascent to descent.
  private projectedArea(axial: number, cross: number) {
    if (this.air.lengthSq() < 1e-12) return axial;
    const y = up.clone().applyQuaternion(this.q).dot(this.air);
    return cross + (axial - cross) * clamp((y * y) / this.air.lengthSq());
  }
  private rocket(a: Axes, sigma: number) {
    if (this.chute || !this.prop[this.stage]) this.throttle = 0;
    const k = this.stage,
      spec = stages[k];
    const used = min(this.prop[k], this.chute ? 0 : (this.throttle * spec.thrust * dt) / spec.ve);
    const thrust = (used * spec.ve) / dt;
    this.prop[k] = max(0, this.prop[k] - used);
    if (used && !this.prop[k]) {
      this.throttle = 0;
      this.note(k ? "Upper burnout · coasting" : "Booster burnout");
    }
    const arm = k ? 3.5 : 8,
      J = this.mass * (k ? 6 : 31);
    this.inertia.set(J, this.mass * (k ? 0.62 : 1.12), J);
    const demand = this.control(a, 0.38, 2.3, 2.65, 0.9).clampScalar(-0.65, 0.65).multiply(this.inertia);
    // The thrust direction and its torque use the same two-axis gimbal.
    const target = thrust
      ? new V(demand.z, 0, -demand.x).divideScalar(arm * thrust).clampLength(0, 0.11)
      : new V();
    this.gimbal.lerp(target, 1 - exp(-dt / 0.095));
    this.thrust
      .copy(this.gimbal)
      .setY(sqrt(1 - this.gimbal.lengthSq()))
      .multiplyScalar(thrust);
    this.moment.crossVectors(new V(0, -arm, 0), this.thrust);
    if (!this.chute && this.gas > 0) {
      const jets = k && !thrust ? demand : new V(0, demand.y, 0);
      if (jets.length() > 8) {
        jets.clampLength(0, min(3500, (this.gas * 1250) / dt));
        this.gas = max(0, this.gas - (jets.length() * dt) / 1250);
        this.moment.add(jets);
      }
    }
    this.moment.addScaledVector(this.w.clone().multiply(this.inertia), -0.4 * sigma);
    let area = k ? this.projectedArea(2.1, 20) : this.projectedArea(4.2, 42);
    if (this.chute) {
      this.drogue = min(1, this.drogue + dt / 2);
      if (this.main > 0 || (this.drogue >= 1 && this.altitude <= 850 && this.pressure < 1800)) {
        if (this.main === 0) this.note("Main canopy opening");
        this.main = min(1, this.main + dt / 4);
      }
      area += 14 * smooth(0, 1, this.drogue) + 584 * smooth(0, 1, this.main);
      this.moment.addScaledVector(
        this.control(neutral, 0, 4, 3.4, 0).multiply(this.inertia),
        this.drogue,
      );
    }
    return area;
  }
  private touch() {
    const n = slopeNormal(this.p.x, this.p.z),
      down = max(0, -this.v.dot(n));
    const lateral = this.v.clone().projectOnPlane(n).length();
    const tilt = up.clone().applyQuaternion(this.q).angleTo(n) / rad,
      rotation = this.w.length() / rad;
    const wet = terrain(this.p.x, this.p.z) <= water;
    const violation = [down, lateral, tilt, rotation].findIndex(
      (value, i) => value > limits[this.id][i],
    );
    this.impact = {
      down,
      lateral,
      tilt,
      rotation,
      water: wet,
      safe: !wet && violation < 0,
      reason: wet
        ? "Water contact"
        : (["Descent rate", "Side speed", "Tilt", "Spin rate"][violation] ?? "Within limits"),
    };
    this.airborne = false;
    this.cut();
    this.v.setScalar(0);
    this.w.setScalar(0);
    this.power = 0;
    this.thrust.setScalar(0);
    this.drag.setScalar(0);
    this.moment.setScalar(0);
    this.air.copy(this.wind).negate();
    this.inputs = { ...neutral };
    this.note(this.impact.safe ? "Safe landing" : "Impact · " + this.impact.reason);
  }
  // Pilot overrides belong to the physics kernel so the CLI tests and
  // the browser apply the same interlocks, dead-stick behavior and limits.
  pilot(axes: Axes, rate = 0) {
    if (this.impact || this.chute) return;
    if (rate || axes.pitch || axes.roll || axes.yaw) this.manual();
    if (rate)
      this.throttle = clamp(this.throttle + clamp(rate, -1, 1) * dt * (this.id === 1 ? 0.31 : 0.59));
  }
  step(input: Axes = neutral) {
    if (this.impact) return;
    this.time += dt;
    const windScale = Math.sqrt(density(this.p.y) / 1.225);
    const targetWind = new V(
      3.8 * sin(0.45 * this.time) + 1.6 * cos(1.3 * this.time) + 1.4,
      0,
      2.7 * cos(0.31 * this.time),
    );
    this.wind.lerp(targetWind.multiplyScalar(this.windEnabled ? windScale : 0), 1 - exp(-dt / 0.65));
    this.air.copy(this.v).sub(this.wind);
    if (this.id === 2 && this.automatic) {
      if (!this.stage && !this.prop[0] && this.altitude >= 20) {
        this.separate();
        this.air.copy(this.v).sub(this.wind);
      }
      if (!this.recoveryBlock()) this.deploy();
    }
    const rho = density(this.p.y),
      sigma = rho / 1.225,
      g = gravity(this.p.y);
    const a = (this.inputs = this.director(this.chute ? neutral : input, g, sigma));
    this.throttle = this.id === 0 && !this.battery ? 0 : clamp(this.throttle);
    const before = this.mass;
    this.moment.setScalar(0);
    this.thrust.setScalar(0);
    const area =
      this.id === 0
        ? this.quad(a, g, sigma)
        : this.id === 1
          ? this.helicopter(a, sigma)
          : this.rocket(a, sigma);
    this.thrust.applyQuaternion(this.q);
    this.drag.copy(this.air).multiplyScalar(-0.5 * rho * area * this.air.length());
    const acc = this.drag
      .clone()
      .add(this.thrust)
      .multiplyScalar(2 / (before + this.mass));
    acc.y -= g;
    if (this.airborne || acc.y > 1e-6) {
      if (!this.airborne) {
        this.airborne = true;
        this.note("Liftoff");
      }
      this.elapsed += dt;
      // Rigid-body Euler equation, followed by the quaternion exponential map.
      const spin = this.w.clone().cross(this.w.clone().multiply(this.inertia));
      this.w.addScaledVector(this.moment.clone().sub(spin).divide(this.inertia), dt);
      const rate = this.w.length();
      if (rate > 1e-11)
        this.q
          .multiply(new Q().setFromAxisAngle(this.w.clone().divideScalar(rate), rate * dt))
          .normalize();
      this.v.addScaledVector(acc, dt);
      this.p.addScaledVector(this.v, dt);
      this.peak = max(this.peak, this.p.y);
      this.maxQ = max(this.maxQ, this.pressure);
      this.maxSpeed = max(this.maxSpeed, this.v.length());
      const h = floor(this.p.x, this.p.z);
      if (this.p.y <= h) {
        this.p.y = h;
        this.touch();
      }
    }
    const b = this.debris;
    if (b) {
      const rel = b.v.clone().sub(this.wind);
      b.v.addScaledVector(rel, (-0.5 * density(b.p.y) * rel.length() * 10 * dt) / b.m);
      b.v.y -= gravity(b.p.y) * dt;
      b.p.addScaledVector(b.v, dt);
      b.q.multiply(new Q().setFromAxisAngle(X, 0.48 * dt)).normalize();
      const reach = 7 * abs(up.clone().applyQuaternion(b.q).y);
      if (b.p.y - reach <= floor(b.p.x, b.p.z)) this.debris = null;
    }
  }
}
