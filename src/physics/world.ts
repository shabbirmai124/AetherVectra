'use strict';

/* AetherVectra • Planar flight dynamics. SI units, clockwise pitch from vertical.
   No drawing or wall-clock state enters the solver.

   id 0 = quad, 1 = helicopter, 2 = rocket, 3 = airplane, 4 = airship, 5 = electric car. Angles are in radians internally.
   x,y = horizontal position and height in m. vx,vy are velocities in m/s.
   b,w = pitch and pitch rate. u = input fraction. q = dynamic pressure in Pa.
   fx,fy are the thrust components. dx,dy are the drag components in N.
   t includes time on the ground. airtime begins when the craft lifts off.
   impact captures [vertical speed, horizontal speed, tilt, angular rate]
   in m/s and degrees before the contact response zeros the velocity.
*/
interface Booster {
  x: number; y: number; vx: number; vy: number;
  b: number; w: number; m: number;
}

interface VehicleState extends RoadState {
  t: number; peak: number; liftAt: number;
  groundTime: number; rollout: boolean; touchdownX: number;
  rotorPhase: number[];
  breeze: boolean; integral: number; hold: number | null;
  motors: number[]; fuel: number; engine: boolean;
  rpm: number; disc: number; collective: number;
  stage: 1 | 2; f1: number; f2: number; gas: number;
  gim: number; jet: number; drogue: number; main: number;
  chute: boolean; autoStage: boolean;
  booster: Booster | null; separationTime: number;
  impact: number[] | null; fy: number; dy: number;
  messages: string[]; events: {t: number; txt: string}[];
}

const DT = 1 / 240,
  G = 9.80665,
  RE = 6371000,
  RAD = Math.PI / 180,
  TAU = 2 * Math.PI;
const {
  sin,
  cos,
  exp,
  hypot,
  sqrt,
  abs,
  min,
  max
} = Math;
const clip = (x: number, l = 0, h = 1) => min(h, max(l, x)),
  wrap = (x: number) => Math.atan2(sin(x), cos(x));
const gravity = (h: number) => G * (RE / (RE + max(0, h))) ** 2,
  density = (h: number) => 1.225 * exp(-max(0, h) / 8500);
// Each row holds the four allowed impact magnitudes for one vehicle.
const limits = [[2, 2.5, 16, 65], [2.2, 3, 12, 35], [7, 9, 23, 40], [2.5, 42, 12, 30], [1.8, 4, 10, 20]];
// Dry mass in kg, fuel in kg, thrust in N and effective exhaust speed in m/s.
const dryOne = 4200,
  dryTwo = 1188,
  initial = [12000, 3600],
  rated = [350000, 98000],
  ve = [1450, 1600];

function airframeMass(v: VehicleState) {
  if (v.id >= 3) return transports[v.id - 3].mass;
  return v.id === 0 ? 2 : v.id === 1 ? 1150 + v.fuel : dryTwo + v.gas + v.f2 + (v.stage === 1 ? dryOne + v.f1 : 0);
}

function start(id = 0): VehicleState {
  if (!Number.isInteger(id) || id < 0 || id > 5) throw new RangeError('Unknown vehicle');
  const s: VehicleState = {
    m: 0,
    separationTime: 0,
    target: 0,
    id,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    b: 0,
    w: 0,
    t: 0,
    airtime: 0,
    peak: 0,
    peakV: 0,
    peakQ: 0,
    u: 0,
    wind: 0,
    breeze: false,
    mode: 0,
    integral: 0,
    hold: null,
    motors: [0, 0, 0, 0],
    energy: id >= 3 ? transports[id - 3].capacity : 28,
    liftX: 0,
    liftY: id === 4 ? density(0) * envelope * G : 0,
    airspeed: 0,
    angleOfAttack: 0,
    acceleration: 0,
    brake: 0,
    rolling: 0,
    recovered: 0,
    sprint: null,
    stalled: false,
    fuel: 50,
    engine: true,
    rpm: 0,
    disc: 0,
    collective: 0,
    stage: 1,
    f1: initial[0],
    f2: initial[1],
    gas: 12,
    gim: 0,
    jet: 0,
    drogue: 0,
    main: 0,
    chute: false,
    booster: null,
    up: false,
    done: false,
    safe: false,
    assist: '',
    autoStage: false,
    impact: null,
    thrust: 0,
    fx: 0,
    fy: 0,
    dx: 0,
    dy: 0,
    q: 0,
    power: 0,
    liftAt: 0,
    groundTime: 0,
    rollout: false,
    touchdownX: 0,
    rotorPhase: [.68, -.68, -.68, .68],
    messages: [],
    events: [],
    lastSteer: 0
  };
  s.m = airframeMass(s);
  return s;
}

// The airplane recorder also covers its takeoff roll and braking distance.
function elapsedRun(s: VehicleState): number {
  return s.airtime + s.groundTime;
}

function message(s: VehicleState, txt: string) {
  s.messages.push(txt);
  s.events.push({
    t: s.t,
    txt
  });
}

function cut(s: VehicleState) {
  s.u = 0;
  s.assist = '';
  s.autoStage = false;
  s.hold = null;
  s.integral = 0;
}
