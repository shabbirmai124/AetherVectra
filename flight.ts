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
/** 1976 U.S. Standard Atmosphere approximation for temperature (K), static pressure (Pa), and speed of sound (m/s). */
export function atmosphere(h: number) {
  const z = max(0, h);
  let T = 288.15;
  let P = 101325;
  if (z <= 11000) {
    T = 288.15 - 0.0065 * z;
    P = 101325 * (T / 288.15) ** 5.255877;
  } else if (z <= 20000) {
    T = 216.65;
    P = 22632.06 * exp(-g0 * (z - 11000) / (287.05287 * T));
  } else if (z <= 32000) {
    T = 216.65 + 0.001 * (z - 20000);
    P = 5474.889 * (T / 216.65) ** -34.163195;
  } else if (z <= 47000) {
    T = 228.65 + 0.0028 * (z - 32000);
    P = 868.0187 * (T / 228.65) ** -12.20114;
  } else {
    T = 270.65 - 0.0028 * min(z - 47000, 24000);
    P = max(0.01, 110.9063 * exp(-g0 * (z - 47000) / (287.05287 * 240)));
  }
  const speedOfSound = sqrt(1.4 * 287.05287 * max(180, T));
  return { temperature: T, pressure: P, speedOfSound };
}
export const approach = (a: number, b: number, r: number) => a + (b - a) * (1 - exp(-dt / r));
export const up = new V(0, 1, 0),
  north = new V(0, 0, -1);
export const names = [
  "Quadcopter",
  "Helicopter",
  "Rocket",
  "Airplane",
  "Airship",
  "Transport",
  "Starship",
];
export type Craft = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type Axes = { pitch: number; roll: number; yaw: number };
export const neutral: Axes = { pitch: 0, roll: 0, yaw: 0 };
export const limits = [
  [2, 2.5, 16, 65],
  [2.2, 3, 12, 35],
  [7, 9, 23, 40],
  [5.2, 52, 18, 38],
  [3.4, 9, 18, 28],
  [5.8, 66, 15, 30],
  [6.0, 5.0, 15, 30],
];
export const RUNWAY_X = 126;
export const RUNWAY_START_Z = 350;
export const STARSHIP_X = -118;
export const STARSHIP_Z = -86;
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
// Continuous valley height in metres. Keep the concrete apron and runway corridor level.
export function terrain(x: number, z: number) {
  const d = hypot(x, z);
  if (d < 170) return 0;
  const rx = abs(x - RUNWAY_X);
  const rz = abs(z);
  if (rx < 44 && rz < 515) return 0;
  const valley = smooth(170, 650, d);
  const ridge = smooth(470, 2200, d);
  const valleyFloor = (noise(x / 360, z / 360) * 70 - 29) * valley;
  const peaks =
    abs(noise(x / 1010 + 39, z / 1010) - 0.5) * 1420 +
    noise(x / 497, z / 497) * 294 +
    noise(x / 202, z / 202) * 152 +
    noise(x / 87, z / 87) * 62 +
    noise(x / 42, z / 42) * 28;
  const raw = valleyFloor + 0.426 * ridge * peaks;
  // Blend smoothly outward from the flattened runway & safety margin.
  const rwMask = max(smooth(44, 155, rx), smooth(515, 660, rz));
  return raw * rwMask;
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
const starStages = [
  { dry: 18000, prop: 68000, thrust: 2600000, ve: 1900 },
  { dry: 14000, prop: 28000, thrust: 780000, ve: 2100 },
];
type WingSpec = {
  dryMass: number;
  maxFuel: number;
  wingArea: number;
  aspect: number;
  maxThrust: number;
  maxPower: number;
  cd0: number;
  cl0: number;
  stallRad: number;
  cruiseSpeed: number;
  takeoffSpeed: number;
  climbAlt: number;
  inertia: [number, number, number];
  ctrlScale: [number, number, number];
  fuelBurn: number;
  rollRate: number;
  pitchRate: number;
};
const planeSpec: WingSpec = {
  dryMass: 680,
  maxFuel: 80,
  wingArea: 12.2,
  aspect: 8.5,
  maxThrust: 3450,
  maxPower: 145000,
  cd0: 0.032,
  cl0: 0.34,
  stallRad: 0.28,
  cruiseSpeed: 48,
  takeoffSpeed: 22,
  climbAlt: 90,
  inertia: [980, 1450, 760],
  ctrlScale: [1800, 1150, 2100],
  fuelBurn: 0.0085,
  rollRate: 1.65,
  pitchRate: 1.15,
};
const transportSpec: WingSpec = {
  dryMass: 9400,
  maxFuel: 420,
  wingArea: 46,
  aspect: 11.3,
  maxThrust: 44000,
  maxPower: 2600000,
  cd0: 0.028,
  cl0: 0.38,
  stallRad: 0.27,
  cruiseSpeed: 76,
  takeoffSpeed: 33,
  climbAlt: 165,
  inertia: [48000, 62000, 32000],
  ctrlScale: [44000, 34000, 58000],
  fuelBurn: 0.048,
  rollRate: 1.05,
  pitchRate: 0.78,
};
export const MU_EARTH = 3.986004418e14; // m^3 / s^2
export const R_EARTH = 6371000; // m
export type Satellite = {
  p: V; // local world position relative to launch site
  v: V; // local visual drift velocity relative to rocket
  r: V; // ECI position vector (m)
  rv: V; // ECI velocity vector (m/s)
  q: Q;
  alt: number;
  speed: number;
  apoapsis: number;
  periapsis: number;
  ecc: number;
  period: number;
  deployTime: number;
  solar: number; // solar array deployment 0..1
};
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
  satellite: Satellite | null = null;
  events: { time: number; text: string }[] = [];
  phase = 0;
  // Fixed-wing, airship, and Starship state
  flaps = false;
  flapAngle = 0;
  rolling = false;
  brakes = false;
  propPhase = 0;
  liftForce = 0;
  aoa = 0;
  aileron = 0;
  elevator = 0;
  rudder = 0;
  bellyFlop = false;
  flipping = false;
  landingBurn = false;
  heating = 0;
  activeEngines = 0;
  flapFwd = 0;
  flapAft = 0;
  buoyancy = 0;
  constructor(public id: Craft) {
    if (id === 3) {
      this.fuel = planeSpec.maxFuel;
      this.p.set(RUNWAY_X, 0, RUNWAY_START_Z);
    } else if (id === 4) {
      this.battery = 10000;
    } else if (id === 5) {
      this.fuel = transportSpec.maxFuel;
      this.p.set(RUNWAY_X, 0, RUNWAY_START_Z);
    } else if (id === 6) {
      this.prop = [starStages[0].prop, starStages[1].prop];
      this.gas = 100;
      this.p.set(STARSHIP_X, 0, STARSHIP_Z);
    }
  }
  get isFixedWing() {
    return this.id === 3 || this.id === 5;
  }
  get isRocketType() {
    return this.id === 2 || this.id === 6;
  }
  get stageSpecs() {
    return this.id === 6 ? starStages : stages;
  }
  get maxFuel() {
    return this.id === 3 ? planeSpec.maxFuel : this.id === 5 ? transportSpec.maxFuel : 50;
  }
  get maxBattery() {
    return this.id === 4 ? 10000 : 28;
  }
  get mass() {
    if (this.id === 0) return 2;
    if (this.id === 1) return 1150 + this.fuel;
    if (this.id === 3) return planeSpec.dryMass + this.fuel;
    if (this.id === 4) return 1850;
    if (this.id === 5) return transportSpec.dryMass + this.fuel;
    const sp = this.stageSpecs;
    return sp[1].dry + this.prop[1] + this.gas + (this.stage === 0 ? sp[0].dry + this.prop[0] : 0);
  }
  get altitude() {
    return max(0, this.p.y - floor(this.p.x, this.p.z));
  }
  get resource() {
    if (this.id === 0 || this.id === 4) return this.battery / this.maxBattery;
    if (this.id === 1 || this.isFixedWing) return this.fuel / this.maxFuel;
    return this.prop[this.stage] / this.stageSpecs[this.stage].prop;
  }
  get airspeed() {
    return this.v.clone().sub(this.wind).length();
  }
  get speedOfSound() {
    return atmosphere(this.p.y).speedOfSound;
  }
  get temperature() {
    return atmosphere(this.p.y).temperature;
  }
  get mach() {
    return this.airspeed / max(1, this.speedOfSound);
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
    if (!this.airborne) {
      if (this.rolling) return "Rolling";
      if (this.id === 1 && this.engine && this.rpm < 0.95) return "Spooling";
      return this.isFixedWing ? "On runway" : "On pad";
    }
    if (this.id === 6) {
      if (this.landingBurn) return "Landing burn";
      if (this.flipping) return "Flip";
      if (this.bellyFlop) return "Belly-flop";
      return this.v.y < 0 ? "Descent" : this.thrust.length() > 0 ? "Ascent" : "Coast";
    }
    if (this.id === 2)
      return this.chute
        ? "Recovery"
        : this.v.y < 0
          ? "Descent"
          : this.thrust.length() > 0
            ? "Ascent"
            : "Coast";
    if (this.isFixedWing)
      return { off: "Manual", climb: "Climb", hold: "Cruise", land: "Approach" }[this.auto];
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
    this.brakes = true;
    if (this.id === 6) {
      this.landingBurn = false;
      this.flipping = false;
    }
  }
  action() {
    if (this.impact) return;
    if (this.isRocketType) {
      if (!this.airborne) {
        this.throttle = 1;
        this.automatic = true;
        this.note(this.id === 6 ? "Orbital test launch" : "Automatic launch");
      } else if (!this.chute) {
        this.automatic = !this.automatic;
        this.note(
          this.automatic
            ? this.id === 6
              ? "Auto flight computer on"
              : "Automatic sequence on"
            : "Manual control",
        );
      }
      return;
    }
    if (!this.resource) return this.note("Energy depleted");
    this.acro = false;
    this.engine = true;
    this.brakes = false;
    this.integral = 0;
    this.hold = null;
    if (this.auto === "land" || this.auto === "climb") {
      this.manual();
      return;
    }
    this.reference.copy(this.p);
    if (!this.airborne) {
      this.auto = "climb";
      if (this.isFixedWing) {
        this.target = this.p.y + (this.id === 3 ? planeSpec.climbAlt : transportSpec.climbAlt);
        this.flaps = true;
        this.note("Takeoff roll");
      } else {
        this.target = this.p.y + (this.id === 0 ? 5 : this.id === 4 ? 18 : 12);
      }
    } else if (this.auto === "hold") {
      this.auto = "land";
      if (this.isFixedWing) {
        this.flaps = true;
        this.note("Landing approach");
      }
    } else {
      this.auto = "hold";
      this.target = this.p.y;
      if (this.isFixedWing) {
        this.flaps = false;
        this.note("Altitude hold");
      }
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
    } else if (this.isFixedWing) {
      this.flaps = !this.flaps;
      this.note(this.flaps ? "Flaps deployed" : "Flaps retracted");
    } else if (this.id === 4) {
      this.brakes = !this.brakes;
      this.note(this.brakes ? "Station trim active" : "Free drift trim");
    } else if (this.id === 6) {
      if (!this.airborne) {
        this.throttle = 1;
        this.automatic = false;
        this.note("Manual Starship ignition");
      } else if (!this.stage) {
        this.separate();
      } else {
        this.bellyFlop = !this.bellyFlop;
        this.note(this.bellyFlop ? "Belly-flop flaps deployed" : "Vertical attitude mode");
      }
    } else if (!this.airborne) {
      this.throttle = 1;
      this.automatic = false;
      this.note("Manual launch");
    } else if (!this.stage) this.separate();
    else this.deploy();
  }
  separate() {
    if (!this.isRocketType || this.stage || this.impact) return false;
    const minAlt = this.id === 6 ? 40 : 20;
    if (!this.airborne || this.altitude < minAlt) {
      this.note("Separation locked below " + minAlt + " m");
      return false;
    }
    const sp = this.stageSpecs;
    const mass = this.mass,
      mb = sp[0].dry + this.prop[0],
      axis = up.clone().applyQuaternion(this.q);
    const offset = this.id === 6 ? 16 : 7;
    const sepSpeed = this.id === 6 ? 4.2 : 3;
    // Equal and opposite spring impulses along the axis conserve linear momentum.
    this.debris = {
      m: mb,
      p: this.p.clone().addScaledVector(axis, offset),
      v: this.v.clone().addScaledVector(axis, (-sepSpeed * (mass - mb)) / mass),
      q: this.q.clone(),
    };
    // Move the contact reference from the booster bell to the upper bell.
    // Both rigid bodies then continue from their pre-release visual positions.
    this.p.addScaledVector(axis, offset * 2);
    this.v.addScaledVector(axis, (sepSpeed * mb) / mass);
    this.stage = 1;
    this.gimbal.setScalar(0);
    this.throttle = this.id === 6 ? 0.92 : 1;
    this.note(this.id === 6 ? "Hot-stage separation · Ship Raptors lit" : "Booster released · stage 2 ignition");
    return true;
  }
  recoveryBlock() {
    if (this.id === 6) return "Starship uses propulsive landing";
    if (!this.airborne) return "Recovery requires flight";
    if (!this.stage) return "Separate the booster first";
    if (this.v.y >= 0) return "Wait for descent";
    if (this.altitude < 100) return "Below 100 m";
    if (this.altitude > 8000) return "Wait until 8 km AGL";
    if (this.pressure > 16000) return "Wait for q ≤ 16 kPa";
    return "";
  }
  get canDeploySat() {
    return (
      this.isRocketType &&
      this.stage === 1 &&
      !this.satellite &&
      !this.impact &&
      !this.chute &&
      this.altitude >= 2000
    );
  }
  deploySatellite() {
    if (!this.isRocketType || this.impact) return false;
    if (this.satellite) {
      this.note("Satellite already in orbit");
      return false;
    }
    if (!this.stage) {
      this.note("Separate the booster before satellite deploy");
      return false;
    }
    if (this.altitude < 2000) {
      this.note("Reach ≥ 2 km altitude to launch satellite");
      return false;
    }
    const axis = up.clone().applyQuaternion(this.q);
    // Real orbital insertion at current altitude (boosted to LEO circular velocity if suborbital)
    const orbitAlt = max(this.p.y, 180000);
    const r0 = R_EARTH + orbitAlt;
    const vCirc = sqrt(MU_EARTH / r0);
    // Tangent horizontal orbital velocity + small realistic eccentricity from vertical climb
    const rVec = new V(0, r0, 0);
    const radialSpeed = clamp(this.v.y * 0.15, -40, 80);
    const rvVec = new V(vCirc * 1.008, radialSpeed, 0);
    const eps = 0.5 * rvVec.lengthSq() - MU_EARTH / rVec.length();
    const aSemi = -MU_EARTH / (2 * eps);
    const hVec = rVec.clone().cross(rvVec);
    const ecc = sqrt(max(0, 1 + (2 * eps * hVec.lengthSq()) / (MU_EARTH * MU_EARTH)));
    const peri = aSemi * (1 - ecc) - R_EARTH;
    const apo = aSemi * (1 + ecc) - R_EARTH;
    const period = tau * sqrt((aSemi * aSemi * aSemi) / MU_EARTH);
    const releaseOffset = this.id === 6 ? 24 : 10;
    const side = new V(1, 0, 0).applyQuaternion(this.q);
    this.satellite = {
      p: this.p.clone().addScaledVector(axis, releaseOffset).addScaledVector(side, this.id === 6 ? 12 : 7.5),
      v: this.v.clone().addScaledVector(axis, 5.5).addScaledVector(side, 4.2),
      r: rVec,
      rv: rvVec,
      q: this.q.clone(),
      alt: orbitAlt,
      speed: rvVec.length(),
      apoapsis: apo,
      periapsis: peri,
      ecc,
      period,
      deployTime: this.time,
      solar: 0,
    };
    this.note("Satellite deployed · LEO insertion at " + (orbitAlt / 1000).toFixed(1) + " km");
    return true;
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
    if (this.isFixedWing) {
      const spec = this.id === 3 ? planeSpec : transportSpec;
      const fwd = max(0, -this.air.clone().applyQuaternion(this.q.clone().invert()).z);
      const att = this.attitude;
      const sn = sin(this.heading), cs = cos(this.heading);
      const aheadFloor = max(
        floor(this.p.x, this.p.z),
        floor(this.p.x + sn * (fwd * 1.6 + 80), this.p.z - cs * (fwd * 1.6 + 80)),
        floor(this.p.x + sn * (fwd * 3.4 + 160), this.p.z - cs * (fwd * 3.4 + 160)),
        floor(this.p.x + sn * (fwd * 5.2 + 260), this.p.z - cs * (fwd * 5.2 + 260)),
      );
      const hdgToRunway = Math.atan2(RUNWAY_X - this.p.x, -(0 - this.p.z));
      const hdgErrToRwy = Math.atan2(sin(hdgToRunway - this.heading), cos(hdgToRunway - this.heading));
      const distToRwy = hypot(this.p.x - RUNWAY_X, this.p.z);
      const safeAlt = max(this.target, aheadFloor + 75);
      const altErr = safeAlt - this.p.y;
      if (this.auto === "climb") {
        this.throttle = 0.96;
        this.brakes = false;
        this.flaps = !this.airborne || this.altitude < 28 || fwd < spec.takeoffSpeed * 1.45;
        const hdgErr = Math.atan2(sin(0 - this.heading), cos(0 - this.heading));
        const turnInClimb = this.airborne && distToRwy > 620 ? clamp(hdgErrToRwy * 1.15, -0.7, 0.7) : 0;
        const rollCmd = clamp((turnInClimb - att.bank) * 2.4 + this.w.z * 0.6, -0.82, 0.82);
        const yawCmd = clamp(this.airborne && distToRwy > 620 ? turnInClimb * 0.35 + hdgErrToRwy * 0.3 : hdgErr * 1.4, -0.5, 0.5);
        if (!this.airborne) {
          const pitchGoal = fwd > spec.takeoffSpeed * 0.8 ? 0.165 : 0;
          return { pitch: clamp(-(pitchGoal - att.pitch) * 3.5, -0.8, 0.3), roll: 0, yaw: yawCmd };
        }
        if (this.p.y >= this.target - 3) {
          this.auto = "hold";
          this.flaps = false;
        }
        const pitchGoal = clamp(0.11 + altErr * 0.0028, -0.05, 0.21);
        return { pitch: clamp(-(pitchGoal - att.pitch) * 2.8, -0.85, 0.85), roll: rollCmd, yaw: yawCmd };
      }
      if (this.auto === "hold") {
        this.flaps = false;
        const turnHome = distToRwy > 560 ? clamp(hdgErrToRwy * 1.05, -0.68, 0.68) : 0;
        const rollCmd = clamp((turnHome - att.bank) * 2.3 + this.w.z * 0.6, -0.82, 0.82);
        const yawCmd = clamp(turnHome * 0.35 + (distToRwy > 560 ? hdgErrToRwy * 0.25 : 0), -0.45, 0.45);
        this.throttle = clamp(0.56 + (spec.cruiseSpeed - fwd) * 0.025, 0.25, 0.98);
        const vyGoal = clamp(altErr * 0.18, -4.5, 7.5);
        const pitchGoal = clamp(0.02 + (vyGoal - this.v.y) * 0.048, -0.14, 0.22);
        return { pitch: clamp(-(pitchGoal - att.pitch) * 2.6, -0.75, 0.75), roll: rollCmd, yaw: yawCmd };
      }
      // Stabilized ILS Localizer + Glideslope approach to Runway 18 (north-to-south on flat asphalt)
      const hdgSouth = Math.PI;
      const errSouth = Math.atan2(sin(hdgSouth - this.heading), cos(hdgSouth - this.heading));
      const xErr = this.p.x - RUNWAY_X;
      // Latch final approach when aligned north of threshold along the Runway 18 extended centerline
      const onFinal =
        abs(xErr) < 175 &&
        this.p.z < -160 &&
        this.p.z > -1500 &&
        abs(errSouth) < 0.95;
      const overRunway = abs(xErr) < 85 && this.p.z >= -520 && this.p.z <= 520;
      if (overRunway && this.altitude < 48) {
        // Aligned over flat runway — glide gently down and flare on centerline
        this.flaps = true;
        const flare = this.altitude < 10;
        const aimHdg = Math.atan2(-xErr * 0.4, 180); // track centerline south
        const hdgErr = Math.atan2(sin(hdgSouth - aimHdg - this.heading), cos(hdgSouth - aimHdg - this.heading));
        const targetBank = flare ? 0 : clamp(hdgErr * 0.65, -0.22, 0.22);
        const rollCmd = clamp((targetBank - att.bank) * 3.4 + this.w.z * 0.76, -0.88, 0.88);
        const yawCmd = clamp(hdgErr * 0.35 - this.w.y * 0.45, -0.4, 0.4);
        const targetSpd = flare ? spec.takeoffSpeed * 0.85 : spec.takeoffSpeed * 1.08;
        this.throttle = clamp((flare ? 0.04 : 0.16) + (targetSpd - fwd) * 0.04, 0.0, 0.68);
        const vyGoal = flare ? -0.9 : -clamp(this.altitude * 0.14, 1.8, 3.8);
        const pitchGoal = clamp((flare ? 0.07 : 0.0) + (vyGoal - this.v.y) * 0.07, -0.1, 0.16);
        return { pitch: clamp(-(pitchGoal - att.pitch) * 3.4, -0.85, 0.85), roll: rollCmd, yaw: yawCmd };
      }
      if (onFinal) {
        // Track Runway 18 localizer & 4.5° glideslope aiming at touchdown zone (RUNWAY_X, -80)
        this.flaps = true;
        const aimX = RUNWAY_X;
        const aimZ = min(this.p.z + 280, 120);
        const hdgLoc = Math.atan2(aimX - this.p.x, -(aimZ - this.p.z));
        const hdgErr = Math.atan2(sin(hdgLoc - this.heading), cos(hdgLoc - this.heading));
        const lowBlend = smooth(8, 22, this.altitude);
        const targetBank = clamp(hdgErr * 1.25, -0.48, 0.48) * lowBlend;
        const rollCmd = clamp((targetBank - att.bank) * 3.0 + this.w.z * 0.72, -0.86, 0.86);
        const yawCmd = clamp(hdgErr * 0.4 * lowBlend - this.w.y * 0.35, -0.45, 0.45);
        const distTDZ = max(0, -100 - this.p.z);
        const glideAlt = max(aheadFloor + (this.p.z < -620 ? 38 : 12), clamp(distTDZ * 0.085 + 6, 4, 85));
        const targetSpd = spec.takeoffSpeed * 1.18;
        this.throttle = clamp(0.32 + (targetSpd - fwd) * 0.045, 0.08, 0.85);
        const vyGoal = clamp((glideAlt - this.p.y) * 0.24, -4.5, 4.5);
        const pitchGoal = clamp(0.02 + (vyGoal - this.v.y) * 0.065, -0.1, 0.18);
        return { pitch: clamp(-(pitchGoal - att.pitch) * 3.2, -0.85, 0.85), roll: rollCmd, yaw: yawCmd };
      }
      // Downwind / base leg: fly around the valley when south of threshold, then steer straight down the Runway 18 centerline
      const inTurnZone = this.p.z > -560 && abs(xErr) < 280;
      const capX = inTurnZone ? (xErr >= 0 ? RUNWAY_X + 420 : RUNWAY_X - 420) : RUNWAY_X;
      const capZ = inTurnZone ? -720 : -80;
      const hdgCap = Math.atan2(capX - this.p.x, -(capZ - this.p.z));
      const hdgErr = Math.atan2(sin(hdgCap - this.heading), cos(hdgCap - this.heading));
      const lowBlend = smooth(10, 24, this.altitude);
      const targetBank = clamp(hdgErr * 1.35, -0.74, 0.74) * lowBlend;
      const rollCmd = clamp((targetBank - att.bank) * 2.8 + this.w.z * 0.7, -0.88, 0.88);
      const yawCmd = clamp(targetBank * 0.3 + hdgErr * 0.35 * lowBlend, -0.5, 0.5);
      this.flaps = this.p.z < -300 && this.p.z > -900 && abs(xErr) < 350 && fwd < spec.takeoffSpeed * 1.5;
      const holdAlt = max(62, aheadFloor + 58);
      const altErrLeg = holdAlt - this.p.y;
      const targetSpd = spec.takeoffSpeed * 1.24;
      const spdThr = clamp(0.4 + (targetSpd - fwd) * 0.045, 0.12, 0.9);
      this.throttle = this.p.y < aheadFloor + 40 ? max(spdThr, 0.7) : spdThr;
      const vyGoal = clamp(altErrLeg * 0.22, -4.5, 6.2);
      const pitchGoal = clamp(0.02 + (vyGoal - this.v.y) * 0.06, -0.09, 0.2);
      return { pitch: clamp(-(pitchGoal - att.pitch) * 3.0, -0.85, 0.85), roll: rollCmd, yaw: yawCmd };
    }
    if (this.id === 4) {
      if (this.auto === "climb" && this.p.y >= this.target - 0.35) this.auto = "hold";
      const speed =
        this.auto === "land"
          ? -clamp(this.altitude * 0.42, 0.5, 2.2)
          : clamp((this.target - this.p.y) * 0.9, -2.2, 3.2);
      this.throttle = clamp(0.5 + speed * 0.14);
      const corr = this.reference
        .clone()
        .sub(this.p)
        .multiplyScalar(0.16)
        .addScaledVector(this.v, -0.58);
      const local = corr.setY(0).applyAxisAngle(up, this.heading).multiplyScalar(0.12);
      return { pitch: clamp(-local.z, -0.65, 0.65), roll: clamp(local.x, -0.5, 0.5), yaw: 0 };
    }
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
  private fixedWing(a: Axes, g: number, sigma: number, spec: WingSpec) {
    const rho = 1.225 * sigma;
    this.inertia.set(...spec.inertia);
    this.flapAngle = approach(this.flapAngle, this.flaps ? 1 : 0, 0.45);
    this.aileron = approach(this.aileron, a.roll, 0.12);
    this.elevator = approach(this.elevator, a.pitch, 0.12);
    this.rudder = approach(this.rudder, a.yaw, 0.12);
    const invQ = this.q.clone().invert();
    const vLocal = this.air.clone().applyQuaternion(invQ);
    const fwd = -vLocal.z;
    const vy = vLocal.y;
    const vx = vLocal.x;
    const vMagSq = fwd * fwd + vy * vy;
    const vMag = sqrt(vMagSq);
    const alpha = Math.atan2(-vy, max(1.0, abs(fwd)));
    this.aoa = alpha;
    // Smooth airfoil lift curve with realistic stall beyond ~15° AoA
    const clLin = spec.cl0 + 0.55 * this.flapAngle + 5.1 * alpha;
    const stallFade = 1 - smooth(spec.stallRad, spec.stallRad + 0.24, abs(alpha));
    const clPost = Math.sin(2 * alpha) * 1.1;
    const cl = clamp(clLin * stallFade + clPost * (1 - stallFade), -1.25, 1.95 + 0.35 * this.flapAngle);
    // Ground effect cushion within 1 wingspan above terrain (realistic takeoff/flare aerodynamics)
    const wingSpan = sqrt(spec.wingArea * spec.aspect);
    const ge = clamp(1 - this.altitude / wingSpan);
    const geLift = 1 + 0.16 * ge * ge;
    const geDrag = 1 - 0.38 * ge * ge;
    const cd =
      spec.cd0 +
      0.048 * this.flapAngle +
      ((cl * cl) / (Math.PI * spec.aspect * 0.82)) * geDrag +
      0.45 * (1 - stallFade);
    const qDyn = 0.5 * rho * vMagSq;
    // Lift acts perpendicular to local airflow in the body Y-Z plane; drag opposes airflow
    const liftMag = fwd > 0.5 ? qDyn * spec.wingArea * cl * geLift : 0;
    const dragMag = qDyn * spec.wingArea * cd;
    this.liftForce = liftMag;
    const flowDir = vMag > 0.5 ? new V(0, vy / vMag, -fwd / vMag) : new V(0, 0, -1);
    const liftDir = new V(0, -flowDir.z, flowDir.y); // perpendicular to flow toward +Y when flying forward
    const sideDrag = -0.5 * rho * spec.wingArea * 0.42 * vx * abs(vx);
    // Propeller thrust with slight speed lapse (and windmilling spin when gliding)
    const speedLapse = 1 / (1 + max(0, fwd) / (spec.cruiseSpeed * 2.1));
    const propThrust = this.fuel > 0 ? this.throttle * spec.maxThrust * sigma * speedLapse : 0;
    const spinRate = this.fuel > 0 ? 18 + 185 * this.throttle : fwd > 5 ? fwd * 0.9 : 0;
    this.propPhase = (this.propPhase + dt * spinRate) % tau;
    this.power = this.fuel > 0 ? spec.maxPower * (0.04 + 0.96 * this.throttle ** 1.6) * sigma : 0;
    if (this.fuel > 0) {
      this.fuel = max(0, this.fuel - dt * spec.fuelBurn * (0.08 + 0.92 * this.throttle ** 1.3));
      if (!this.fuel) this.note("Fuel empty · gliding");
    }
    // Combine propulsion + aerodynamic lift/drag + keel side force in body frame (thrust vector used in step)
    this.thrust.set(sideDrag, 0, -propThrust);
    this.thrust.addScaledVector(liftDir, liftMag);
    this.thrust.addScaledVector(flowDir, -dragMag);
    // Control moments scaled by dynamic pressure + propwash
    const eff = clamp(qDyn / (spec.wingArea > 20 ? 520 : 280) + 0.25 * this.throttle, 0.22, 2.2);
    const [cx, cy, cz] = spec.ctrlScale;
    // Sign convention matching checks.ts:
    // +roll -> bank right (top.x > 0, -w.z)
    // +pitch -> nose down (-top.z > 0, -w.x)
    // +yaw -> turn right (heading > 0, -w.y)
    const staticPitchStab = -alpha * cx * 0.68 * eff;
    const weathercockYaw = (-vx / max(5, vMag)) * cy * 1.15 * eff;
    this.moment.set(
      -a.pitch * cx * eff + staticPitchStab,
      -a.yaw * cy * eff + weathercockYaw,
      -a.roll * cz * eff,
    );
    // Roll leveling bias from dihedral when stick neutral
    const att = this.attitude;
    this.moment.z += att.bank * cz * 0.14 * eff;
    // Aerodynamic rotational damping
    this.moment.x -= this.w.x * this.inertia.x * 2.6 * clamp(eff, 0.6, 2.2);
    this.moment.y -= this.w.y * this.inertia.y * 2.4 * clamp(eff, 0.6, 2.2);
    this.moment.z -= this.w.z * this.inertia.z * 3.1 * clamp(eff, 0.6, 2.2);
    // Minimal base bluff drag (main wing drag is already applied in body frame above)
    return 0.0;
  }
  private airship(a: Axes, g: number, sigma: number) {
    this.inertia.set(14500, 19000, 7200);
    // Helium buoyancy balances ~100% weight near sea level; throttle modulates vertical ducted trim
    const buoy = this.mass * g * (0.985 + 0.025 * sigma);
    this.buoyancy = buoy;
    const vertCmd = this.battery > 0 && this.throttle > 0.01 ? (this.throttle - 0.5) * 2 : 0;
    const netBuoy = buoy - this.mass * g;
    const vertTrim = this.battery > 0 ? vertCmd * 3200 - this.v.y * 420 : 0;
    // Subtle pitch/roll tilt drives twin side vectored ducted thrusters for majestic directional motion
    const att = this.attitude;
    const fwdThrust = this.battery > 0 ? a.pitch * 4400 : 0;
    const sideThrust = this.battery > 0 ? a.roll * 1600 : 0;
    this.propPhase = (this.propPhase + dt * (10 + 130 * (abs(vertCmd) * 0.5 + hypot(a.pitch, a.roll) * 0.6))) % tau;
    const watts = this.battery > 0 ? 120 + 2800 * (abs(vertCmd) + abs(a.pitch) * 0.8 + abs(a.roll) * 0.4 + abs(a.yaw) * 0.5) : 0;
    this.power = watts;
    // Exact SI energy balance: Wh = W * s / 3600 (10 kWh airship pack)
    this.battery = max(0, this.battery - (watts * dt) / 3600);
    if (!this.battery && watts) {
      this.cut();
      this.note("Battery empty · drifting on helium");
    }
    // Apply buoyancy + vertical vectored thrust in body frame (mostly world Y)
    const invUp = up.clone().applyQuaternion(this.q.clone().invert());
    this.thrust.set(sideThrust, 0, -fwdThrust);
    this.thrust.addScaledVector(invUp, buoy + vertTrim);
    // Keep gondola pendulum upright while letting pitch/roll respond cleanly to commands
    const goal = this.control(a, 0.28, 3.2, 3.6, 0.72);
    this.moment.copy(goal).multiply(this.inertia);
    this.moment.x += -att.pitch * 6800;
    this.moment.z += att.bank * 9400;
    this.moment.addScaledVector(this.w.clone().multiply(this.inertia), -0.55 * sigma);
    return this.projectedArea(18, 92);
  }
  private starship(a: Axes, g: number, sigma: number) {
    const k = this.stage;
    const sp = starStages[k];
    // Autonomous flight computer sequence
    if (this.automatic && !this.impact) {
      if (!k && !this.prop[0] && this.altitude >= 40) {
        this.separate();
        this.air.copy(this.v).sub(this.wind);
      }
      if (k === 1) {
        if (!this.landingBurn && !this.flipping && this.v.y >= 0) {
          // Reserve 9,500 kg propellant for flip & propulsive hover-slam landing
          if (this.prop[1] <= 9500 || this.altitude >= 6800) {
            this.throttle = 0;
          } else {
            this.throttle = 0.92;
          }
        }
        if (this.v.y < -4 && !this.landingBurn && !this.flipping) {
          if (!this.bellyFlop) {
            this.bellyFlop = true;
            this.throttle = 0;
            this.note("Entering belly-flop glide");
          }
          if (this.altitude <= 620) {
            this.bellyFlop = false;
            this.flipping = true;
            this.note("Flip & landing burn ignition");
          }
        }
        if (this.flipping) {
          if (this.tilt < 24 || this.altitude <= 460) {
            this.flipping = false;
            this.landingBurn = true;
          }
        }
      }
    }
    if (!this.prop[k]) this.throttle = 0;
    // Closed-loop hover-slam / flip thrust during autonomous landing burn
    let targetA: Axes = { ...a };
    if (this.automatic && k === 1 && (this.flipping || this.landingBurn)) {
      const m = this.mass;
      const vDown = max(0, -this.v.y);
      const hRem = max(this.altitude - 1.5, 0.8);
      // Horizontal drift damping tilt (keeps touchdown lateral speed well inside 5 m/s limit)
      const driftCorr = new V(-this.v.x, 0, -this.v.z)
        .multiplyScalar(0.06)
        .applyAxisAngle(up, this.heading);
      targetA = {
        pitch: clamp(-driftCorr.z, -0.35, 0.35),
        roll: clamp(driftCorr.x, -0.35, 0.35),
        yaw: 0,
      };
      if (this.flipping) {
        this.throttle = 0.65;
      } else {
        const aReq = max(0, (vDown * vDown - 2.2) / (2 * hRem));
        const vTarget = -clamp(this.altitude * 0.28 + 1.0, 1.4, 52);
        const aTrim = (vTarget - this.v.y) * 1.45;
        const upAxis = up.clone().applyQuaternion(this.q).y;
        const fNeeded = m * (g + (this.altitude < 60 ? max(aReq, aTrim) : aReq * 0.9 + aTrim * 0.25));
        this.throttle = clamp(fNeeded / (sp.thrust * max(0.65, upAxis)), 0.14, 1);
      }
    }
    const used = min(this.prop[k], (this.throttle * sp.thrust * dt) / sp.ve);
    const thrust = (used * sp.ve) / dt;
    this.prop[k] = max(0, this.prop[k] - used);
    if (used && !this.prop[k]) {
      this.throttle = 0;
      this.note(k ? "Starship Raptors MECO" : "Super Heavy MECO");
    }
    this.activeEngines = thrust > 1000 ? (k === 0 ? 33 : this.throttle > 0.72 ? 3 : this.throttle > 0.42 ? 2 : 1) : 0;
    // Animate articulated aero flaps (belly-flop vs flip vs vertical)
    const goalFwd = this.bellyFlop ? 0.85 : this.flipping ? 0.95 : 0.12;
    const goalAft = this.bellyFlop ? 0.78 : this.flipping ? 0.05 : 0.18;
    this.flapFwd = approach(this.flapFwd, goalFwd, 0.28);
    this.flapAft = approach(this.flapAft, goalAft, 0.28);
    // Atmospheric stagnation reentry heating indicator (normalized 0..1)
    const speedSq = this.air.lengthSq();
    this.heating = clamp((sqrt(sigma) * speedSq * sqrt(speedSq)) / 1.4e7);
    const arm = k ? 11.5 : 18,
      J = this.mass * (k ? 42 : 76);
    this.inertia.set(J, this.mass * (k ? 4.5 : 8.5), J);
    let demand: V;
    if (this.bellyFlop && k === 1) {
      // Belly-flop orientation: tilt +Y toward +Z (~84°) so black ceramic heat-shield belly (+Z) faces DOWN
      const bellyGoal = new V(Math.sin(targetA.roll * 0.35), 0.1, 0.995 - targetA.pitch * 0.12)
        .normalize()
        .applyAxisAngle(up, -this.heading)
        .applyQuaternion(this.q.clone().invert());
      const err = up.clone().cross(bellyGoal);
      demand = err
        .multiplyScalar(3.4)
        .addScaledVector(this.w, -3.2)
        .setY((-targetA.yaw * 0.8 - this.w.y) * 2.4)
        .multiply(this.inertia);
      // Flap aerodynamic authority
      this.moment.add(demand.clone().clampLength(0, this.mass * 24 * clamp(sigma, 0.15, 1.0)));
    } else {
      const flipKp = this.flipping ? 5.6 : this.landingBurn ? 4.8 : 2.5;
      const flipKd = this.flipping ? 3.8 : this.landingBurn ? 3.6 : 2.8;
      demand = this.control(targetA, this.landingBurn ? 0.3 : 0.38, flipKp, flipKd, 0.9)
        .clampScalar(-0.9, 0.9)
        .multiply(this.inertia);
    }
    const target = thrust
      ? new V(demand.z, 0, -demand.x).divideScalar(arm * thrust).clampLength(0, 0.24)
      : new V();
    this.gimbal.lerp(target, 1 - exp(-dt / 0.08));
    this.thrust
      .copy(this.gimbal)
      .setY(sqrt(max(0.01, 1 - this.gimbal.lengthSq())))
      .multiplyScalar(thrust);
    this.moment.crossVectors(new V(0, -arm, 0), this.thrust);
    // Cold-gas / hot-gas RCS attitude thrusters
    if (this.gas > 0) {
      const jets = k && (!thrust || this.bellyFlop || this.flipping) ? demand.clone() : new V(0, demand.y, 0);
      if (jets.length() > 80) {
        jets.clampLength(0, min(k ? 650000 : 120000, (this.gas * 32000) / dt));
        this.gas = max(0, this.gas - (jets.length() * dt) / 32000);
        this.moment.add(jets);
      }
    }
    this.moment.addScaledVector(this.w.clone().multiply(this.inertia), -0.42 * sigma);
    if (this.bellyFlop && k === 1) {
      // Huge flat-plate cross-sectional drag in belly-flop slows descent to ~50-60 m/s
      return this.projectedArea(22, 225);
    }
    return k ? this.projectedArea(18, 130) : this.projectedArea(32, 260);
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
    this.rolling = false;
    this.cut();
    this.brakes = this.isFixedWing;
    this.bellyFlop = false;
    this.flipping = false;
    this.landingBurn = false;
    this.v.setScalar(0);
    this.w.setScalar(0);
    this.power = 0;
    this.thrust.setScalar(0);
    this.drag.setScalar(0);
    this.moment.setScalar(0);
    this.heating = 0;
    this.activeEngines = 0;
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
    this.throttle = (this.id === 0 || this.id === 4) && !this.battery ? 0 : clamp(this.throttle);
    const before = this.mass;
    this.moment.setScalar(0);
    this.thrust.setScalar(0);
    const area =
      this.id === 0
        ? this.quad(a, g, sigma)
        : this.id === 1
          ? this.helicopter(a, sigma)
          : this.id === 2
            ? this.rocket(a, sigma)
            : this.id === 3
              ? this.fixedWing(a, g, sigma, planeSpec)
              : this.id === 4
                ? this.airship(a, g, sigma)
                : this.id === 5
                  ? this.fixedWing(a, g, sigma, transportSpec)
                  : this.starship(a, g, sigma);
    this.thrust.applyQuaternion(this.q);
    this.drag.copy(this.air).multiplyScalar(-0.5 * rho * area * this.air.length());
    const acc = this.drag
      .clone()
      .add(this.thrust)
      .multiplyScalar(2 / (before + this.mass));
    acc.y -= g;
    if (this.isFixedWing && !this.airborne) {
      const h = floor(this.p.x, this.p.z);
      const fwdSpd = this.horizontal;
      if (this.throttle > 0.02 || fwdSpd > 0.05) {
        this.rolling = true;
        this.elapsed += dt;
        // Rolling friction & brakes during ground roll
        const fric = (this.brakes && this.throttle < 0.05 ? 0.35 : 0.022) * g;
        if (fwdSpd > 0.05) {
          const brakeDir = new V(-this.v.x, 0, -this.v.z).normalize();
          acc.addScaledVector(brakeDir, min(fric, fwdSpd / dt));
        }
        acc.y = max(0, acc.y);
        // Nose-wheel steering on ground roll
        this.w.set(0, -a.yaw * clamp(fwdSpd / 18, 0.2, 1.0) * 0.65, 0);
        const rate = this.w.length();
        if (rate > 1e-11)
          this.q
            .multiply(new Q().setFromAxisAngle(this.w.clone().divideScalar(rate), rate * dt))
            .normalize();
        // Smooth rotation upward when pilot pulls back at takeoff speed (prevent ground tail-strike > 14°)
        const liftOffReady = fwdSpd > (this.id === 3 ? planeSpec.takeoffSpeed : transportSpec.takeoffSpeed) * 0.85;
        if (liftOffReady && a.pitch < -0.05 && this.attitude.pitch < 0.244) {
          this.q.multiply(new Q().setFromAxisAngle(X, -a.pitch * 0.85 * dt)).normalize();
        }
        this.v.addScaledVector(acc, dt);
        this.v.y = max(0, this.v.y);
        this.p.addScaledVector(this.v, dt);
        this.p.y = max(h, this.p.y);
        this.maxSpeed = max(this.maxSpeed, this.v.length());
        if (acc.y > 0.25 && fwdSpd > (this.id === 3 ? planeSpec.takeoffSpeed : transportSpec.takeoffSpeed) * 0.78) {
          this.airborne = true;
          this.rolling = false;
          this.v.y = max(this.v.y, 1.8);
          this.note("Liftoff");
        }
      } else {
        this.rolling = false;
        this.v.setScalar(0);
      }
    } else if (this.airborne || acc.y > 1e-6) {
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
      b.v.addScaledVector(rel, (-0.5 * density(b.p.y) * rel.length() * (this.id === 6 ? 28 : 10) * dt) / b.m);
      b.v.y -= gravity(b.p.y) * dt;
      b.p.addScaledVector(b.v, dt);
      b.q.multiply(new Q().setFromAxisAngle(X, 0.48 * dt)).normalize();
      const reach = (this.id === 6 ? 16 : 7) * abs(up.clone().applyQuaternion(b.q).y);
      if (b.p.y - reach <= floor(b.p.x, b.p.z)) this.debris = null;
    }
    const sat = this.satellite;
    if (sat) {
      // Unfold solar arrays smoothly over 4.5 s after release
      sat.solar = min(1, sat.solar + dt / 4.5);
      // Visual relative separation drift near rocket
      sat.v.addScaledVector(up, -gravity(sat.p.y) * 0.08 * dt);
      sat.p.addScaledVector(sat.v, dt);
      sat.q.multiply(new Q().setFromAxisAngle(up, 0.08 * dt)).normalize();
      // Exact two-body Newtonian orbital propagation (Velocity Verlet / symplectic leapfrog)
      const r1 = sat.r.length();
      const a1 = sat.r.clone().multiplyScalar(-MU_EARTH / (r1 * r1 * r1));
      sat.r.addScaledVector(sat.rv, dt).addScaledVector(a1, 0.5 * dt * dt);
      const r2 = sat.r.length();
      const a2 = sat.r.clone().multiplyScalar(-MU_EARTH / (r2 * r2 * r2));
      sat.rv.addScaledVector(a1.add(a2), 0.5 * dt);
      // Update live Keplerian orbital elements
      sat.alt = max(0, r2 - R_EARTH);
      sat.speed = sat.rv.length();
      const eps = 0.5 * sat.speed * sat.speed - MU_EARTH / r2;
      const aSemi = -MU_EARTH / (2 * eps);
      const hVec = sat.r.clone().cross(sat.rv);
      sat.ecc = sqrt(max(0, 1 + (2 * eps * hVec.lengthSq()) / (MU_EARTH * MU_EARTH)));
      sat.periapsis = aSemi * (1 - sat.ecc) - R_EARTH;
      sat.apoapsis = aSemi * (1 + sat.ecc) - R_EARTH;
      sat.period = tau * sqrt(max(1, (aSemi * aSemi * aSemi) / MU_EARTH));
    }
  }
}
