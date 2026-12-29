import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  Flight,
  clamp,
  floor,
  terrain,
  noise,
  water,
  tau,
  up,
  rotorMix,
  gravity,
  smooth,
  RUNWAY_X,
  RUNWAY_START_Z,
  STARSHIP_X,
  STARSHIP_Z,
} from "./flight";
import { Renderer, sun } from "./renderer";
const { sin, cos, max, min, PI, abs, hypot } = Math,
  V = T.Vector3;
type Parent = T.Object3D;
type Point = [number, number, number];
type Paint = T.Material | number;
const white = 0xf6f9fa,
  orange = 0xff5015,
  dark = 0x202a33,
  black = 0x10151d,
  steel = 0x8294a3;
const gloss = (color: number, roughness = 0.3, metalness = 0.12) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });
const bright = (color: number) => new T.MeshBasicMaterial({ color });
const glass = gloss(0x15344a, 0.08, 0.35),
  lens = gloss(0x065587, 0.03, 0.4),
  stainless = gloss(0xd4dce2, 0.24, 0.84),
  chrome = gloss(0xeaf0f5, 0.16, 0.92),
  heatTile = gloss(0x161b21, 0.88, 0.08),
  tire = gloss(0x17191c, 0.95, 0.02),
  goldFoil = gloss(0xe0aa32, 0.28, 0.88),
  solarCell = gloss(0x143c7a, 0.18, 0.48);
const paints = new Map<number, T.Material>();
function paint(c: Paint) {
  if (typeof c !== "number") return c;
  if (!paints.has(c)) paints.set(c, gloss(c, 0.72));
  return paints.get(c)!;
}
function place<O extends Parent>(parent: Parent, o: O, p: Point) {
  parent.add(o);
  o.position.set(...p);
  return o;
}
const group = (parent: Parent, p: Point = [0, 0, 0]) => place(parent, new T.Group(), p);
function mesh(p: Parent, g: T.BufferGeometry, c: Paint, pos: Point) {
  const m = place(p, new T.Mesh(g, paint(c)), pos);
  m.receiveShadow = true;
  return m;
}
const box = (p: Parent, c: Paint, pos: Point, w: number, h: number, d: number, r = 0) =>
  mesh(p, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), c, pos);
function oval(p: Parent, c: Paint, pos: Point, w: number, h: number, d: number, seg = 24) {
  const m = mesh(p, new T.SphereGeometry(1, seg, Math.round(seg * 0.6)), c, pos);
  m.scale.set(w, h, d);
  return m;
}
function cylinder(p: Parent, c: Paint, pos: Point, r: number, h: number, top = r, n = 24) {
  return mesh(p, new T.CylinderGeometry(top, r, h, n), c, pos);
}
function rod(p: Parent, c: Paint, a: Point, b: Point, r: number, end = r, n = 10) {
  const A = new V(...a),
    B = new V(...b),
    mid = A.clone().lerp(B, 0.5);
  const m = cylinder(p, c, mid.toArray(), r, A.distanceTo(B), end, n);
  m.quaternion.setFromUnitVectors(up, B.sub(A).normalize());
  return m;
}
function fan(parent: Parent, r: number, blades: number, chord: number) {
  const g = group(parent);
  for (let j = 0; j < blades; j++) {
    const a = group(g);
    a.rotation.y = (tau * j) / blades;
    rod(a, steel, [0, 0, 0], [r * 0.2, 0, 0], chord * 0.21);
    const leaf = group(a, [r * 0.12, 0, 0]);
    leaf.rotation.x = 0.16;
    leaf.rotation.y = -0.08;
    box(leaf, black, [r * 0.4, 0, 0], r * 0.8, chord * 0.16, chord, chord * 0.06);
    box(leaf, orange, [r * 0.83, 0, 0], r * 0.065, chord * 0.16, chord * 0.94);
  }
  const blur = cylinder(
    parent,
    new T.MeshBasicMaterial({ color: 0x2b3843, transparent: true, opacity: 0.15, depthWrite: false }),
    [0, 0, 0],
    r,
    0.001,
    r,
    48,
  );
  return (phase: number, speed: number) => {
    g.rotation.y = phase;
    blur.visible = speed > 0.2;
    g.visible = speed < 0.45 || r > 1;
  };
}
function prop(parent: Parent, r: number, blades: number, chord: number) {
  // Forward-facing propeller rotating around local Z axis (aircraft nose = -Z)
  const g = group(parent);
  for (let j = 0; j < blades; j++) {
    const a = group(g);
    a.rotation.z = (tau * j) / blades;
    box(a, black, [r * 0.48, 0, 0], r * 0.84, chord, chord * 0.18, chord * 0.06);
    box(a, orange, [r * 0.86, 0, 0], r * 0.12, chord * 0.92, chord * 0.19);
  }
  const blur = cylinder(
    parent,
    new T.MeshBasicMaterial({ color: 0x2d3a46, transparent: true, opacity: 0.18, depthWrite: false }),
    [0, 0, 0],
    r,
    0.01,
    r,
    36,
  );
  blur.rotation.x = PI / 2;
  return (phase: number, speed: number) => {
    g.rotation.z = phase;
    blur.visible = speed > 0.18;
    g.visible = speed < 0.7;
  };
}
// Build a reusable detailed orbital satellite with unfolding solar wings & parabolic dish
function buildSatellite(parent: Parent, scale = 1) {
  const sat = group(parent);
  sat.scale.setScalar(scale);
  // Octagonal gold MLI foil bus
  cylinder(sat, goldFoil, [0, 0, 0], 0.95, 2.2, 0.95, 8);
  cylinder(sat, dark, [0, 1.15, 0], 0.82, 0.16, 0.72, 8);
  cylinder(sat, dark, [0, -1.15, 0], 0.82, 0.16, 0.72, 8);
  // High-gain parabolic dish antenna
  const dish = group(sat, [0, 1.48, -0.35]);
  dish.rotation.x = 0.55;
  cylinder(dish, white, [0, 0.25, 0], 0.12, 0.52, 1.05, 20);
  rod(dish, steel, [0, 0.1, 0], [0, 0.95, 0], 0.03);
  oval(dish, orange, [0, 0.98, 0], 0.08, 0.08, 0.08, 10);
  // Star tracker & optical payload lens
  box(sat, dark, [0, 0.2, -1.0], 0.42, 0.42, 0.36);
  cylinder(sat, lens, [0, 0.2, -1.2], 0.14, 0.1, 0.14, 16).rotation.x = PI / 2;
  // Ion thruster bell
  cylinder(sat, steel, [0, -1.35, 0], 0.32, 0.38, 0.16, 16);
  cylinder(sat, bright(0x30d8ff), [0, -1.55, 0], 0.24, 0.04, 0.24, 16);
  // Telemetry beacon
  const beacon = oval(sat, bright(0x4bf6ff), [0, 1.32, 0.7], 0.09, 0.09, 0.09, 10);
  // Twin unfolding solar panel wings
  const wings: T.Group[] = [];
  for (const s of [-1, 1]) {
    const boom = group(sat, [s * 0.96, 0, 0]);
    rod(boom, steel, [0, 0, 0], [s * 0.65, 0, 0], 0.05);
    const panel = group(boom, [s * 0.65, 0, 0]);
    for (let j = 0; j < 3; j++) {
      box(panel, steel, [s * (0.9 + j * 1.85), 0, 0], 1.78, 0.05, 1.65);
      box(panel, solarCell, [s * (0.9 + j * 1.85), 0.032, 0], 1.66, 0.02, 1.52);
      // Cell grid divider lines
      box(panel, 0x7cb6f5, [s * (0.9 + j * 1.85), 0.044, -0.35], 1.64, 0.008, 0.03);
      box(panel, 0x7cb6f5, [s * (0.9 + j * 1.85), 0.044, 0.35], 1.64, 0.008, 0.03);
      box(panel, 0x7cb6f5, [s * (0.9 + j * 1.85), 0.044, 0], 0.03, 0.008, 1.5);
    }
    wings.push(panel);
  }
  return (s: Flight) => {
    const satData = s.satellite;
    sat.visible = !!satData;
    if (!satData) return;
    sat.position.copy(satData.p);
    sat.quaternion.copy(satData.q);
    const fold = (1 - smooth(0, 1, satData.solar)) * (PI * 0.48);
    wings[0].rotation.z = fold;
    wings[1].rotation.z = -fold;
    wings[0].rotation.y = 0.25 * sin(s.time * 0.4);
    wings[1].rotation.y = 0.25 * sin(s.time * 0.4);
    beacon.visible = sin(s.time * 8) > 0.2;
  };
}
function quad(parent: Parent) {
  const shell = gloss(0xe5eaed, 0.39);
  box(parent, dark, [0, -0.006, 0.008], 0.121, 0.079, 0.212, 0.027);
  box(parent, shell, [0, 0.025, 0.001], 0.132, 0.058, 0.241, 0.027);
  box(parent, orange, [0, 0.026, 0.056], 0.133, 0.059, 0.036, 0.009);
  box(parent, shell, [0, 0.045, 0.003], 0.094, 0.029, 0.143, 0.014);
  for (let i = 0; i < 5; i++) box(parent, dark, [0, 0.0597, 0.012 + i * 0.009], 0.063, 0.001, 0.003);
  box(parent, black, [0, 0.018, -0.116], 0.094, 0.026, 0.018, 0.009);
  for (const s of [-1, 1]) {
    rod(parent, steel, [s * 0.032, 0.018, -0.123], [s * 0.032, 0.018, -0.127], 0.009);
    rod(parent, glass, [s * 0.032, 0.018, -0.127], [s * 0.032, 0.018, -0.128], 0.007);
    box(parent, bright(0xc4faff), [s * 0.051, 0.018, -0.118], 0.009, 0.004, 0.004);
    rod(parent, steel, [s * 0.035, -0.009, -0.095], [s * 0.035, -0.045, -0.095], 0.008);
    rod(parent, black, [s * 0.023, -0.047, -0.097], [s * 0.04, -0.047, -0.097], 0.016);
    for (let j = 0; j < 6; j++)
      box(parent, black, [s * 0.061, -0.008, 0.009 * j - 0.022], 0.003, 0.018, 0.004);
  }
  box(parent, dark, [0, -0.048, -0.105], 0.06, 0.051, 0.052, 0.012);
  for (const [r, z, c] of [
    [0.024, -0.136, black],
    [0.021, -0.141, steel],
    [0.019, -0.144, black],
    [0.015, -0.145, lens],
    [0.009, -0.146, glass],
  ] as const)
    rod(parent, c, [0, -0.048, z + 0.008], [0, -0.048, z], r, r, 32);
  oval(parent, bright(0xb1eafe), [0.005, -0.042, -0.147], 0.003, 0.002, 0.0006);
  const fans = rotorMix.map(([x, z, d], i) => {
    const arm = group(parent, [x * 0.048, 0.007, z * 0.067]);
    arm.rotation.y = Math.atan2(x * 0.132, z * 0.113);
    box(arm, dark, [0, 0, 0.088], 0.037, 0.031, 0.188, 0.012);
    box(arm, shell, [0, 0.01, 0.076], 0.04, 0.024, 0.153, 0.01);
    box(arm, orange, [0, 0.01, 0.124], 0.041, 0.025, 0.018, 0.005);
    box(arm, black, [0, 0.023, 0.045], 0.022, 0.003, 0.038, 0.001);
    const pod = group(parent, [0.18 * x, 0.018, 0.18 * z]);
    for (const [y, r, h, c] of [
      [-0.013, 0.029, 0.033, dark],
      [0.005, 0.028, 0.007, orange],
      [0.014, 0.026, 0.014, black],
      [0.024, 0.024, 0.008, steel],
      [0.029, 0.019, 0.006, dark],
      [0.039, 0.009, 0.017, steel],
    ])
      cylinder(pod, c, [0, y, 0], r, h);
    for (let j = 0; j < 12; j++) {
      const spoke = group(pod);
      spoke.rotation.y = (j * PI) / 6;
      box(spoke, black, [0, 0.025, 0.021], 0.006, 0.008, 0.008);
    }
    const led = bright(x < 0 ? 0xff2914 : 0x26ffa6);
    cylinder(pod, led, [0, -0.032, 0], 0.021, 0.006);
    rod(pod, dark, [0, -0.034, 0], [-x * 0.015, -0.1, z * 0.009], 0.013, 0.007);
    rod(pod, steel, [-x * 0.015, -0.1, z * 0.009], [-x * 0.015, -0.107, z * 0.009], 0.008);
    oval(pod, black, [-x * 0.015, -0.108, z * 0.009], 0.012, 0.006, 0.015);
    const drive = fan(group(pod, [0, 0.037, 0]), 0.144, 2, 0.022);
    return (s: Flight) => drive(-s.phases[i] * d + i * 1.13 + 0.28, s.motors[i]);
  });
  return (s: Flight) => fans.forEach((f) => f(s));
}
function helicopter(parent: Parent) {
  const red = gloss(0xf44d1b),
    snow = gloss(white, 0.35);
  oval(parent, red, [0, 0.09, 0.31], 1.05, 1.02, 2.04);
  oval(parent, snow, [0, -0.35, -0.36], 1.014, 0.75, 1.9);
  oval(parent, glass, [0, 0.13, -0.92], 1.017, 0.907, 1.39);
  oval(parent, red, [0, -0.55, -0.79], 0.958, 0.54, 1.47);
  rod(parent, dark, [0, -0.26, -2.18], [0, 0.17, -2.31], 0.042);
  rod(parent, white, [0, 0.17, -2.31], [0, 0.73, -1.99], 0.041);
  rod(parent, red, [0, 0.73, -1.99], [0, 1, -1.37], 0.05);
  box(parent, red, [0, 0.82, 0.22], 1.48, 0.69, 2.45, 0.31);
  box(parent, dark, [0, 1.08, 0], 0.88, 0.28, 1.1, 0.12);
  for (const x of [-1, 1]) {
    const a = group(parent);
    a.scale.x = x;
    box(a, red, [0.928, -0.057, -0.068], 0.239, 1.37, 2.04, 0.116);
    for (let j = 0; j < 2; j++) {
      const z = -0.59 + j * 0.965;
      box(a, black, [1.039, 0.213, z], 0.045, 0.822, 0.89, 0.021);
      box(a, glass, [1.066, 0.214, z], 0.027, 0.758, 0.83, 0.012);
      box(a, dark, [1.055, -0.273, z + 0.29], 0.045, 0.049, 0.156, 0.016);
    }
    rod(a, red, [1, -0.32, -1.09], [0.89, 0.67, -1.04], 0.069);
    rod(a, red, [0.9, 0.64, -1.02], [0.49, 1, -0.94], 0.07);
    box(a, snow, [1.029, -0.439, -0.04], 0.038, 0.142, 1.97, 0.015);
    for (let i = 0; i < 7; i++) box(a, black, [0.742, 0.862, -0.32 + i * 0.083], 0.02, 0.19, 0.04);
    rod(a, steel, [0.44, 0.91, 0.96], [0.53, 1.1, 1.69], 0.244, 0.205, 22);
    rod(a, black, [0.53, 1.1, 1.67], [0.536, 1.112, 1.72], 0.174, 0.17, 20);
    for (const z of [-1.2, 0.8]) rod(a, dark, [0.55, -0.6, z], [1.05, -1.452, z + 0.21], 0.059);
    rod(a, dark, [1.05, -1.45, 1.54], [1.05, -1.45, -1.86], 0.071);
    rod(a, dark, [1.05, -1.45, -1.86], [1.05, -1.32, -2.15], 0.071, 0.06);
    oval(a, bright(x === 1 ? 0x16ff90 : 0xff2310), [1.06, -0.407, 0.84], 0.04, 0.052, 0.07);
  }
  rod(parent, red, [0, 0.09, 1], [0, 0.87, 6.77], 0.599, 0.122, 24);
  for (let i = 0; i < 3; i++) {
    const z = 4.5 + i * 0.44,
      y = 0.09 + (z - 1) * 0.135;
    rod(
      parent,
      snow,
      [0, y, z],
      [0, y + 0.024, z + 0.18],
      0.613 - (z - 1) * 0.082,
      0.603 - (z - 1) * 0.082,
      22,
    );
  }
  box(parent, red, [0, 1.13, 6.37], 0.122, 2.19, 0.66, 0.053).rotation.x = 0.4;
  box(parent, white, [0, 1.94, 6.713], 0.14, 0.15, 0.66).rotation.x = 0.4;
  box(parent, dark, [0, 0.55, 5], 2.53, 0.084, 0.5, 0.035);
  const tail = group(parent, [0.208, 1.125, 6.36]);
  tail.rotation.z = -PI / 2;
  cylinder(tail, steel, [0, 0, 0], 0.127, 0.5);
  const turn = fan(tail, 0.927, 4, 0.112);
  cylinder(parent, steel, [0, 1.381, 0], 0.084, 0.654);
  cylinder(parent, dark, [0, 1.59, 0], 0.274, 0.091);
  const hub = group(parent, [0, 1.698, 0]);
  oval(hub, red, [0, 0.04, 0], 0.299, 0.127, 0.299);
  const drive = fan(hub, 5.05, 4, 0.242);
  return (s: Flight) => {
    hub.quaternion.setFromUnitVectors(up, s.disc.clone().setY(1).normalize());
    drive(s.phase + 0.28, s.rpm);
    turn(-s.phase * 5, s.rpm);
  };
}
function rocket(parent: Parent, world: Parent) {
  const lower = group(parent, [0, -5, 0]),
    upper = group(parent, [0, 7, 0]);
  const auxiliary = group(world),
    spent = group(auxiliary),
    flame = group(parent),
    canopy = group(auxiliary);
  const satUpdate = buildSatellite(auxiliary, 1.35);
  auxiliary.visible = false;
  auxiliary.name = "Recovery";
  for (const [p, h, r] of [
    [lower, 14, 1.48],
    [upper, 10, 1.24],
  ] as const) {
    cylinder(p, white, [0, 0.4, 0], r, h - 0.8, r, 40);
    cylinder(p, dark, [0, 1.05 - h / 2, 0], r + 0.025, 0.55);
    cylinder(p, orange, [0, h / 2 - 1, 0], r + 0.018, 1.25, r + 0.018, 40);
    for (let i = 0; i < 4; i++) {
      const a = group(p);
      a.rotation.y = i * PI * 0.5;
      box(a, dark, [0, h / 2 - 2.39, r], 0.65, 1.5, 0.04);
      box(a, steel, [0.63, -1, r * 0.85], 0.094, h * 0.54, 0.21);
      if (p === lower) box(a, orange, [0, -5.1, 1.77], 0.17, 3.65, 1.07).rotation.x = -0.39;
    }
    for (let i = 0; i < 4; i++)
      cylinder(p, steel, [0, -h / 2 + 1.6 + i * 1.85, 0], r + 0.028, 0.059, r + 0.028, 40);
    cylinder(p, black, [0, -h / 2 + 0.4, 0], r * 0.68, 0.8, r * 0.42);
  }
  const fairing = group(upper);
  cylinder(fairing, white, [0, 6.7, 0], 1.24, 3.4, 0.193, 40);
  cylinder(fairing, orange, [0, 8.58, 0], 0.196, 0.37, 0.037);
  oval(fairing, black, [0, 8.768, 0], 0.06, 0.076, 0.06);
  cylinder(lower, dark, [0, 7, 0], 1.51, 1.6, 1.248);
  const separated = lower.clone();
  separated.position.setScalar(0);
  spent.add(separated);
  for (let i = 0; i < 3; i++) {
    const lengths = [8.6, 5.9, 3.1];
    const mat = new T.MeshBasicMaterial({
      color: [0xff5915, 0xffb539, 0xfff7e0][i],
      transparent: i < 2,
      opacity: [0.4, 0.65, 1][i],
      depthWrite: i === 2,
    });
    const a = cylinder(flame, mat, [0, -lengths[i] / 2, 0], 0.02, lengths[i], 1.18 - i * 0.18);
    a.renderOrder = 4 - i;
  }
  for (let i = 0; i < 16; i++) {
    const a = group(canopy);
    a.rotation.y = (i * tau) / 16;
    const m = mesh(
      a,
      new T.SphereGeometry(13.5, 4, 12, 0, tau / 16, 0, PI / 2),
      i % 2 ? white : orange,
      [0, 21, 0],
    );
    m.scale.y = 0.55;
    m.material.side = T.DoubleSide;
    rod(a, steel, [0, 0, 0], [-13.5, 21, 0], 0.04);
  }
  return (s: Flight) => {
    auxiliary.visible = s.id === 2;
    lower.visible = s.stage === 0;
    upper.position.y = s.stage ? -1.9 : 7;
    fairing.visible = !s.satellite;
    spent.visible = !!s.debris;
    if (s.debris) {
      spent.position.copy(s.debris.p);
      spent.quaternion.copy(s.debris.q);
    }
    flame.visible = s.thrust.length() > 1;
    flame.position.y = s.stage ? -6.9 : -12;
    flame.quaternion.setFromUnitVectors(up, s.gimbal.clone().setY(1).normalize());
    flame.scale.y = (1 + sin(s.time * 117) * 0.15) * s.throttle;
    canopy.visible = s.chute;
    canopy.position.copy(s.p);
    canopy.position.addScaledVector(up.clone().applyQuaternion(s.q), 13.78);
    canopy.scale.setScalar(0.16 * s.drogue + 0.84 * s.main);
    satUpdate(s);
  };
}
function airplane(parent: Parent) {
  const body = gloss(0xf2f5f7, 0.32, 0.15);
  const navy = gloss(0x1b3752, 0.4, 0.25);
  // Streamlined fuselage + nose cowling + accent stripe
  oval(parent, body, [0, 0.2, -0.35], 0.62, 0.68, 3.1);
  cylinder(parent, orange, [0, 0.18, -2.55], 0.56, 0.95, 0.34, 24).rotation.x = PI / 2;
  oval(parent, dark, [0, 0.18, -3.12], 0.24, 0.24, 0.42, 16);
  // Tail boom taper
  rod(parent, body, [0, 0.28, 0.9], [0, 0.38, 4.3], 0.54, 0.16, 20);
  box(parent, orange, [0, 0.2, 0.9], 1.26, 0.11, 3.4, 0.03);
  box(parent, navy, [0, 0.06, 0.9], 1.22, 0.09, 3.3, 0.02);
  // Cockpit canopy glass + frame
  oval(parent, glass, [0, 0.62, -0.78], 0.56, 0.44, 1.38, 22);
  box(parent, body, [0, 0.92, -0.2], 0.12, 0.09, 0.95);
  // Main low wings with dihedral, wingtips, flaps & ailerons
  const flapsL: T.Group[] = [];
  const ailerons: T.Group[] = [];
  for (const s of [-1, 1]) {
    const wing = group(parent, [s * 0.52, 0.08, -0.38]);
    wing.rotation.z = s * 0.055;
    box(wing, body, [s * 2.35, 0, 0], 4.75, 0.14, 1.48, 0.05);
    box(wing, orange, [s * 4.2, 0.02, 0], 0.95, 0.15, 1.36, 0.04);
    // Upturned winglet
    box(wing, navy, [s * 4.74, 0.24, 0.12], 0.09, 0.48, 0.85, 0.03).rotation.z = s * -0.18;
    // Wingtip nav light (port red / starboard green)
    oval(wing, bright(s === -1 ? 0xff2816 : 0x1aff8c), [s * 4.78, 0.04, -0.24], 0.07, 0.06, 0.12, 10);
    // Articulated inner flap
    const fl = group(wing, [s * 1.45, -0.02, 0.72]);
    box(fl, steel, [0, 0, 0.19], 1.7, 0.06, 0.36, 0.02);
    flapsL.push(fl);
    // Articulated outer aileron
    const al = group(wing, [s * 3.45, -0.01, 0.68]);
    box(al, navy, [0, 0, 0.17], 1.55, 0.06, 0.32, 0.02);
    ailerons.push(al);
    // Fixed main landing gear strut + wheel pant + tire
    rod(parent, steel, [s * 0.52, -0.18, -0.2], [s * 1.15, -1.02, -0.12], 0.055);
    oval(parent, body, [s * 1.15, -1.02, -0.12], 0.16, 0.2, 0.42, 14);
    cylinder(parent, tire, [s * 1.15, -1.16, -0.12], 0.24, 0.16, 0.24, 18).rotation.z = PI / 2;
  }
  // Nose landing gear
  rod(parent, steel, [0, -0.22, -2.05], [0, -1.12, -2.18], 0.048);
  cylinder(parent, tire, [0, -1.2, -2.18], 0.2, 0.14, 0.2, 18).rotation.z = PI / 2;
  // Horizontal stabilizer & elevator
  box(parent, body, [0, 0.42, 4.05], 3.2, 0.1, 0.92, 0.04);
  const elev = group(parent, [0, 0.42, 4.52]);
  box(elev, orange, [0, 0, 0.18], 3.05, 0.07, 0.34, 0.02);
  // Vertical tail fin & rudder
  box(parent, body, [0, 1.15, 4.18], 0.12, 1.58, 1.05, 0.04).rotation.x = -0.28;
  box(parent, orange, [0, 1.82, 4.4], 0.13, 0.28, 0.82, 0.02);
  const rud = group(parent, [0, 1.1, 4.7]);
  box(rud, navy, [0, 0, 0.22], 0.09, 1.48, 0.44, 0.02);
  const strobe = oval(parent, bright(0xffffff), [0, 1.98, 4.42], 0.08, 0.08, 0.08, 10);
  // Nose propeller
  const spin = prop(group(parent, [0, 0.18, -3.26]), 1.08, 2, 0.11);
  return (s: Flight) => {
    spin(s.propPhase, s.fuel > 0 ? s.throttle : 0);
    flapsL.forEach((f) => (f.rotation.x = s.flapAngle * 0.48));
    ailerons[0].rotation.x = -s.aileron * 0.32;
    ailerons[1].rotation.x = s.aileron * 0.32;
    elev.rotation.x = s.elevator * 0.34;
    rud.rotation.y = s.rudder * 0.38;
    strobe.visible = sin(s.time * 7.5) > 0.85;
  };
}
function airship(parent: Parent) {
  const hull = gloss(0xeaf0f4, 0.38, 0.22);
  const stripe = gloss(0xff5a1f, 0.34, 0.14);
  const navy = gloss(0x183047, 0.4, 0.2);
  // Giant helium envelope
  oval(parent, hull, [0, 4.4, 0], 4.2, 4.1, 14.5, 32);
  // Nose mooring cone & reinforcing bands
  oval(parent, navy, [0, 4.4, -14.1], 1.1, 1.1, 1.1, 18);
  rod(parent, steel, [0, 4.4, -14.8], [0, 4.4, -15.6], 0.18, 0.08);
  for (const [z, r] of [
    [-7.2, 3.68],
    [-2.5, 4.14],
    [2.5, 4.14],
    [7.2, 3.68],
  ])
    cylinder(parent, stripe, [0, 4.4, z], r + 0.03, 0.72, r + 0.03, 32).rotation.x = PI / 2;
  // Side branding trim bars (fitted inside the flat mid-section between inner rings)
  for (const s of [-1, 1]) {
    box(parent, navy, [s * 4.2, 4.4, 0], 0.14, 0.58, 4.6, 0.04);
    oval(parent, bright(s === -1 ? 0xff2816 : 0x1aff8c), [s * 4.3, 4.4, -0.8], 0.15, 0.15, 0.25, 10);
  }
  // Cruciform tail fins (dorsal, ventral, port, starboard)
  for (let i = 0; i < 4; i++) {
    const fin = group(parent, [0, 4.4, 10.6]);
    fin.rotation.z = (i * PI) / 2;
    box(fin, i % 2 ? stripe : navy, [0, 3.6, 0.6], 0.24, 4.1, 4.2, 0.08).rotation.x = -0.35;
    box(fin, white, [0, 3.5, 2.55], 0.18, 3.4, 0.85, 0.04);
  }
  // Suspension cables & underslung panoramic gondola
  for (const s of [-1, 1]) {
    for (const z of [-3.4, 0, 3.4]) {
      rod(parent, steel, [s * 1.15, 0.9, z], [s * 2.5, 2.2, z], 0.045);
    }
  }
  box(parent, white, [0, -0.5, 0], 2.5, 1.9, 7.6, 0.52);
  box(parent, glass, [0, -0.25, -0.6], 2.58, 0.88, 5.2, 0.25);
  box(parent, navy, [0, -1.12, 0], 2.2, 0.5, 6.8, 0.2);
  // Gondola landing bump skids
  for (const s of [-1, 1]) {
    rod(parent, dark, [s * 0.8, -1.35, -2.1], [s * 0.8, -1.65, -2.1], 0.09);
    rod(parent, dark, [s * 0.8, -1.35, 2.1], [s * 0.8, -1.65, 2.1], 0.09);
    oval(parent, tire, [s * 0.8, -1.68, 0], 0.22, 0.16, 2.6, 12);
  }
  // Twin side vectored ducted thrusters
  const pods: T.Group[] = [];
  const spins: ((p: number, sp: number) => void)[] = [];
  for (const s of [-1, 1]) {
    rod(parent, dark, [s * 1.25, -0.45, 0.8], [s * 2.65, -0.35, 0.8], 0.14);
    const pod = group(parent, [s * 2.85, -0.35, 0.8]);
    cylinder(pod, steel, [0, 0, 0], 0.82, 0.95, 0.82, 24).rotation.x = PI / 2;
    oval(pod, orange, [0, 0, 0.3], 0.3, 0.3, 0.55, 12);
    spins.push(prop(group(pod, [0, 0, -0.48]), 0.72, 4, 0.09));
    pods.push(pod);
  }
  const beacon = oval(parent, bright(0xff3c28), [0, 8.6, 0], 0.22, 0.22, 0.22, 10);
  return (s: Flight) => {
    const spd = clamp(Math.abs(s.throttle - 0.5) * 2 + Math.hypot(s.inputs.pitch, s.inputs.roll));
    spins.forEach((fn) => fn(s.propPhase, spd));
    pods.forEach((p) => (p.rotation.x = clamp((s.throttle - 0.5) * 1.6, -0.9, 0.9)));
    beacon.visible = sin(s.time * 4.5) > 0.3;
  };
}
function transport(parent: Parent) {
  const hull = gloss(0xf1f5f7, 0.34, 0.18);
  const navy = gloss(0x163149, 0.42, 0.22);
  // Wide pressurized fuselage
  cylinder(parent, hull, [0, 1.45, -0.6], 1.75, 13.8, 1.75, 28).rotation.x = PI / 2;
  oval(parent, hull, [0, 1.38, -7.5], 1.75, 1.7, 3.2, 24);
  oval(parent, dark, [0, 1.05, -10.55], 0.52, 0.45, 0.48, 14);
  // Tail cone & cargo ramp
  rod(parent, hull, [0, 1.55, 6.2], [0, 2.38, 12.6], 1.72, 0.45, 22);
  // Livery stripes & fuselage windows
  for (const s of [-1, 1]) {
    box(parent, navy, [s * 1.72, 1.2, -0.4], 0.12, 0.36, 13.6, 0.02);
    box(parent, orange, [s * 1.74, 1.48, -0.4], 0.1, 0.16, 13.6, 0.02);
    for (let j = -5; j <= 5; j++) {
      box(parent, glass, [s * 1.74, 1.85, j * 1.1], 0.08, 0.32, 0.44, 0.04);
    }
  }
  // Cockpit windshield (proud curved wraparound glass visible on nose cone)
  oval(parent, glass, [0, 2.18, -8.35], 1.38, 0.56, 1.65, 20);
  box(parent, glass, [0, 2.28, -8.65], 2.02, 0.52, 1.12, 0.14).rotation.x = 0.52;
  // High-mounted swept wing box & fairing
  box(parent, hull, [0, 3.05, -0.4], 2.9, 0.85, 5.4, 0.28);
  const flaps: T.Group[] = [];
  const ailerons: T.Group[] = [];
  const spins: ((p: number, sp: number) => void)[] = [];
  for (const s of [-1, 1]) {
    const wing = group(parent, [s * 1.25, 3.12, -0.35]);
    wing.rotation.z = s * 0.02;
    box(wing, hull, [s * 5.2, 0, 0.25], 10.6, 0.32, 2.95, 0.08);
    box(wing, orange, [s * 9.8, 0.03, 0.5], 1.5, 0.34, 2.3, 0.06);
    oval(wing, bright(s === -1 ? 0xff2816 : 0x1aff8c), [s * 10.65, 0.04, 0.1], 0.14, 0.1, 0.22, 10);
    // Flaps & ailerons
    const fl = group(wing, [s * 3.1, -0.05, 1.7]);
    box(fl, steel, [0, 0, 0.36], 3.8, 0.12, 0.72, 0.03);
    flaps.push(fl);
    const al = group(wing, [s * 7.8, -0.04, 1.55]);
    box(al, navy, [0, 0, 0.28], 3.2, 0.1, 0.55, 0.03);
    ailerons.push(al);
    // Underwing twin-turboprop engine nacelles + 4-blade props
    const eng = group(wing, [s * 3.45, -0.48, -0.55]);
    cylinder(eng, hull, [0, 0, 0], 0.68, 3.4, 0.62, 22).rotation.x = PI / 2;
    oval(eng, orange, [0, 0, -1.85], 0.42, 0.42, 0.68, 16);
    cylinder(eng, dark, [0, -0.25, -1.55], 0.32, 0.45, 0.32, 12).rotation.x = PI / 2;
    cylinder(eng, steel, [0, 0.1, 1.75], 0.36, 0.5, 0.28, 14).rotation.x = PI / 2;
    spins.push(prop(group(eng, [0, 0, -1.96]), 1.92, 4, 0.16));
    // Robust main landing gear sponsor pods + twin bogie wheels
    oval(parent, hull, [s * 1.68, 0.22, 0.3], 0.58, 0.58, 2.4, 16);
    rod(parent, steel, [s * 1.68, 0.0, 0.3], [s * 1.88, -1.22, 0.3], 0.12);
    for (const wz of [-0.35, 0.95]) {
      cylinder(parent, tire, [s * 1.88, -1.32, wz], 0.46, 0.26, 0.46, 18).rotation.z = PI / 2;
    }
  }
  // Twin nose gear
  rod(parent, steel, [0, 0.1, -6.9], [0, -1.25, -7.15], 0.1);
  for (const wx of [-0.22, 0.22])
    cylinder(parent, tire, [wx, -1.35, -7.15], 0.34, 0.18, 0.34, 16).rotation.z = PI / 2;
  // T-Tail vertical fin + high horizontal stabilizer
  box(parent, navy, [0, 4.75, 11.45], 0.36, 4.9, 2.85, 0.1).rotation.x = -0.34;
  box(parent, orange, [0, 6.75, 12.2], 0.38, 0.65, 2.1, 0.06);
  const rud = group(parent, [0, 4.5, 13.0]);
  box(rud, hull, [0, 0, 0.38], 0.24, 4.1, 0.78, 0.04);
  box(parent, hull, [0, 7.12, 12.25], 8.6, 0.22, 1.85, 0.08);
  const elev = group(parent, [0, 7.12, 13.15]);
  box(elev, orange, [0, 0, 0.34], 8.3, 0.14, 0.68, 0.04);
  const strobe = oval(parent, bright(0xff2c1a), [0, 7.36, 12.2], 0.16, 0.16, 0.16, 10);
  return (s: Flight) => {
    spins.forEach((fn, idx) => fn(s.propPhase * (idx ? -1 : 1), s.fuel > 0 ? s.throttle : 0));
    flaps.forEach((f) => (f.rotation.x = s.flapAngle * 0.52));
    ailerons[0].rotation.x = -s.aileron * 0.3;
    ailerons[1].rotation.x = s.aileron * 0.3;
    elev.rotation.x = s.elevator * 0.32;
    rud.rotation.y = s.rudder * 0.34;
    strobe.visible = sin(s.time * 6.5) > 0.7;
  };
}
function starship(parent: Parent, world: Parent) {
  const lower = group(parent, [0, -16, 0]); // Super Heavy Booster
  const upper = group(parent, [0, 12.9, 0]); // Starship Upper Stage flush on hot-stage ring
  const auxiliary = group(world);
  auxiliary.name = "StarshipAux";
  auxiliary.visible = false;
  const spent = group(auxiliary);
  const satUpdate = buildSatellite(auxiliary, 1.8);
  const R = 3.0; // scaled stainless radius
  // --- SUPER HEAVY BOOSTER ---
  cylinder(lower, stainless, [0, 0, 0], R, 30, R, 36);
  // Weld ring bands + dark LOX/CH4 frosting contrast
  for (let i = -3; i <= 3; i++)
    cylinder(lower, dark, [0, i * 4.2, 0], R + 0.03, 0.18, R + 0.03, 36);
  // Vented hot-stage interstage ring
  cylinder(lower, dark, [0, 15.6, 0], R + 0.08, 1.5, R + 0.08, 36);
  for (let j = 0; j < 12; j++) {
    const a = group(lower, [0, 15.6, 0]);
    a.rotation.y = (j * tau) / 12;
    box(a, steel, [0, 0, R + 0.12], 0.32, 1.45, 0.18);
  }
  // Longitudinal chines / downcomers
  for (const x of [-1, 1]) box(lower, steel, [x * (R + 0.08), -2, 0], 0.32, 23, 0.58, 0.08);
  // 4 Titanium waffle grid fins
  for (let i = 0; i < 4; i++) {
    const gf = group(lower, [0, 13.0, 0]);
    gf.rotation.y = i * (PI / 2) + PI / 4;
    box(gf, dark, [0, 0, R + 1.45], 2.25, 0.36, 2.7, 0.05);
    for (let k = -2; k <= 2; k++) box(gf, steel, [k * 0.42, 0.02, R + 1.45], 0.08, 0.38, 2.55);
  }
  // 33-Raptor engine skirt ring
  cylinder(lower, dark, [0, -15.3, 0], R * 0.96, 1.4, R * 0.96, 28);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    cylinder(lower, black, [cos(a) * R * 0.72, -16.1, sin(a) * R * 0.72], 0.38, 0.9, 0.24, 10);
  }
  const separated = lower.clone();
  separated.position.setScalar(0);
  spent.add(separated);

  // --- STARSHIP UPPER STAGE ---
  cylinder(upper, stainless, [0, -2.5, 0], R, 19, R, 36);
  // Ring welds
  for (let i = -2; i <= 2; i++)
    cylinder(upper, steel, [0, -2.5 + i * 3.8, 0], R + 0.025, 0.14, R + 0.025, 36);
  // Ogive stainless nose cone + payload fairing seam
  const nose = group(upper, [0, 7.0, 0]);
  const noseGeo = new T.LatheGeometry(
    [
      new T.Vector2(R, 0),
      new T.Vector2(R * 0.96, 2.5),
      new T.Vector2(R * 0.84, 5.2),
      new T.Vector2(R * 0.62, 7.6),
      new T.Vector2(R * 0.32, 9.4),
      new T.Vector2(0.02, 10.4),
    ],
    32,
  );
  mesh(nose, noseGeo, stainless, [0, 0, 0]);
  // Black hexagonal ceramic heat-shield belly covering +Z hemisphere!
  const shieldCyl = new T.CylinderGeometry(R + 0.045, R + 0.045, 19.2, 24, 1, true, -PI * 0.48, PI * 0.96);
  mesh(upper, shieldCyl, heatTile, [0, -2.5, 0]).material.side = T.DoubleSide;
  const shieldNose = new T.LatheGeometry(
    [
      new T.Vector2(R + 0.05, 0),
      new T.Vector2(R * 0.96 + 0.05, 2.5),
      new T.Vector2(R * 0.84 + 0.05, 5.2),
      new T.Vector2(R * 0.62 + 0.05, 7.6),
      new T.Vector2(R * 0.32 + 0.05, 9.4),
      new T.Vector2(0.04, 10.4),
    ],
    18,
    -PI * 0.48,
    PI * 0.96,
  );
  mesh(nose, shieldNose, heatTile, [0, 0, 0]).material.side = T.DoubleSide;
  // Payload bay door hatch indicator
  box(upper, dark, [0, 5.0, -R - 0.02], 2.1, 4.2, 0.14);
  // 2 Forward & 2 Aft Articulated Aero Flaps
  const fwdFlaps: T.Group[] = [];
  const aftFlaps: T.Group[] = [];
  for (const s of [-1, 1]) {
    const ff = group(upper, [s * (R - 0.15), 11.2, 0.15]);
    box(ff, stainless, [s * 1.4, -0.3, 0], 2.8, 4.2, 0.36, 0.09);
    box(ff, heatTile, [s * 1.4, -0.3, 0.19], 2.75, 4.1, 0.08);
    fwdFlaps.push(ff);
    const af = group(upper, [s * (R - 0.1), -8.6, 0.15]);
    box(af, stainless, [s * 2.25, -0.2, 0], 4.5, 6.2, 0.45, 0.11);
    box(af, heatTile, [s * 2.25, -0.2, 0.24], 4.4, 6.1, 0.09);
    aftFlaps.push(af);
  }
  // 3 Sea-level + 3 Vacuum Raptor nozzles inside upper skirt
  cylinder(upper, dark, [0, -12.3, 0], R * 0.96, 1.1, R * 0.96, 28);
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3;
    cylinder(upper, chrome, [cos(a) * 0.95, -13.1, sin(a) * 0.95], 0.52, 1.15, 0.28, 16);
    const vacA = a + PI / 3;
    cylinder(upper, black, [cos(vacA) * 1.85, -13.2, sin(vacA) * 1.85], 0.78, 1.45, 0.36, 16);
  }
  // Reentry heating plasma glow along +Z heat-shield belly
  const plasmaMat = new T.MeshBasicMaterial({
    color: 0xff6e24,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const plasma = mesh(
    upper,
    new T.CylinderGeometry(R + 0.65, R + 0.65, 27, 16, 1, true, -PI * 0.48, PI * 0.96),
    plasmaMat,
    [0, 1.5, 0],
  );
  plasma.renderOrder = 3;
  // Multi-layer roaring Raptor plume
  const flame = group(parent);
  for (let i = 0; i < 3; i++) {
    const lengths = [18, 12.5, 6.8];
    const mat = new T.MeshBasicMaterial({
      color: [0xff6a24, 0xffd069, 0xfffaf0][i],
      transparent: i < 2,
      opacity: [0.42, 0.68, 1][i],
      depthWrite: i === 2,
    });
    const a = cylinder(flame, mat, [0, -lengths[i] / 2, 0], 0.05, lengths[i], 2.2 - i * 0.38);
    a.renderOrder = 5 - i;
  }
  return (s: Flight) => {
    auxiliary.visible = s.id === 6;
    lower.visible = s.stage === 0;
    upper.position.y = s.stage ? 0 : 12.9;
    spent.visible = !!s.debris;
    if (s.debris) {
      spent.position.copy(s.debris.p);
      spent.quaternion.copy(s.debris.q);
    }
    // Flap articulation matches belly-flop & flip aerodynamics
    fwdFlaps[0].rotation.y = 0.72 * s.flapFwd;
    fwdFlaps[1].rotation.y = -0.72 * s.flapFwd;
    aftFlaps[0].rotation.y = 0.68 * s.flapAft;
    aftFlaps[1].rotation.y = -0.68 * s.flapAft;
    plasmaMat.opacity = clamp(s.heating * 0.55, 0, 0.55);
    plasma.visible = s.heating > 0.04;
    flame.visible = s.thrust.length() > 1000;
    flame.position.y = s.stage ? -13.6 : -32.2;
    flame.quaternion.setFromUnitVectors(up, s.gimbal.clone().setY(1).normalize());
    const engScale = s.stage === 0 ? 1.15 : 0.45 + 0.16 * s.activeEngines;
    flame.scale.set(engScale * 0.85, (1 + sin(s.time * 124) * 0.14) * s.throttle * engScale, engScale * 0.85);
    satUpdate(s);
  };
}
function buildRunwayTexture(random: () => number) {
  const cw = 512,
    ch = 2048;
  const cv = document.createElement("canvas");
  cv.width = cw;
  cv.height = ch;
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  // Rich weathered dark asphalt base
  ctx.fillStyle = "#323b43";
  ctx.fillRect(0, 0, cw, ch);
  // Subtle wheel-track sheen & shoulder border
  ctx.fillStyle = "#293138";
  ctx.fillRect(0, 0, 26, ch);
  ctx.fillRect(cw - 26, 0, 26, ch);
  ctx.fillStyle = "#e8edf0";
  ctx.fillRect(28, 0, 10, ch);
  ctx.fillRect(cw - 38, 0, 10, ch);
  // Tire touchdown rubber marks near both thresholds
  ctx.fillStyle = "rgba(15,18,22,0.42)";
  ctx.fillRect(cw * 0.34, 150, cw * 0.12, 340);
  ctx.fillRect(cw * 0.54, 150, cw * 0.12, 340);
  ctx.fillRect(cw * 0.34, ch - 490, cw * 0.12, 340);
  ctx.fillRect(cw * 0.54, ch - 490, cw * 0.12, 340);
  // Threshold piano keys (both ends)
  ctx.fillStyle = "#eef2f4";
  for (let i = 0; i < 8; i++) {
    const x = 58 + i * 50 + (i >= 4 ? 12 : 0);
    ctx.fillRect(x, 42, 32, 118);
    ctx.fillRect(x, ch - 160, 32, 118);
  }
  // Aiming point blocks
  ctx.fillRect(108, 340, 74, 150);
  ctx.fillRect(cw - 182, 340, 74, 150);
  ctx.fillRect(108, ch - 490, 74, 150);
  ctx.fillRect(cw - 182, ch - 490, 74, 150);
  // Dashed centerline
  for (let y = 260; y < ch - 260; y += 92) ctx.fillRect(cw / 2 - 7, y, 14, 52);
  // Runway numbers: 18 (north/top) and 36 (south/bottom) — compensate 6.25x longitudinal plane aspect
  ctx.fillStyle = "#f2f5f7";
  ctx.font = "bold 170px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.save();
  ctx.translate(cw / 2, ch - 235);
  ctx.scale(1.25, 0.22);
  ctx.fillText("36", 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(cw / 2, 235);
  ctx.rotate(PI);
  ctx.scale(1.25, 0.22);
  ctx.fillText("18", 0, 0);
  ctx.restore();
  // Asphalt aggregate grain
  const px = ctx.getImageData(0, 0, cw, ch);
  for (let i = 0; i < px.data.length; i += 4) {
    const k = (random() - 0.5) * 20;
    px.data[i] = clamp(px.data[i] + k, 0, 255);
    px.data[i + 1] = clamp(px.data[i + 1] + k, 0, 255);
    px.data[i + 2] = clamp(px.data[i + 2] + k, 0, 255);
  }
  ctx.putImageData(px, 0, 0);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new T.MeshStandardMaterial({
    map: tex,
    roughness: 0.88,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  mat.userData = { pixels: px.data, w: cw, h: ch, side: cw };
  return mat;
}
function buildApronTexture(random: () => number) {
  const s = 1024;
  const cv = document.createElement("canvas");
  cv.width = s;
  cv.height = s;
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#69767f";
  ctx.fillRect(0, 0, s, s);
  // Concrete expansion grid
  ctx.fillStyle = "#4d5963";
  for (let i = 0; i <= 10; i++) {
    ctx.fillRect(0, Math.round((i * s) / 10), s, 3);
    ctx.fillRect(Math.round((i * s) / 10), 0, 3, s);
  }
  // Yellow safety taxi boundary lines & lead-in lanes
  ctx.fillStyle = "#eab243";
  ctx.fillRect(92, 24, 9, s - 48);
  ctx.fillRect(s - 101, 24, 9, s - 48);
  ctx.fillStyle = "#eef1ec";
  for (let j = 0; j < 6; j++) {
    const y = 110 + j * 150;
    ctx.fillRect(148, y, 10, 62);
    ctx.fillRect(s - 158, y, 10, 62);
  }
  // Dashed central guide lines
  ctx.fillStyle = "#e3d6ad";
  for (let j = 0; j < 14; j++) {
    ctx.fillRect(s * 0.42 - 3, 45 + j * 70, 6, 36);
    ctx.fillRect(s * 0.58 - 3, 45 + j * 70, 6, 36);
  }
  // Subtle concrete weathering noise
  const px = ctx.getImageData(0, 0, s, s);
  for (let i = 0; i < px.data.length; i += 4) {
    const k = (random() - 0.5) * 26;
    px.data[i] = clamp(px.data[i] + k, 0, 255);
    px.data[i + 1] = clamp(px.data[i + 1] + k, 0, 255);
    px.data[i + 2] = clamp(px.data[i + 2] + k, 0, 255);
  }
  ctx.putImageData(px, 0, 0);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new T.MeshStandardMaterial({
    map: tex,
    roughness: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  mat.userData = { pixels: px.data, side: s, w: s, h: s };
  return mat;
}
function airfield(world: T.Scene, software: boolean) {
  let seed = 3927;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const N = software ? 148 : 296;
  const geo = new T.PlaneGeometry(2, 2, N, N).rotateX(-PI / 2),
    p = geo.attributes.position;
  const colors: number[] = [];
  const stretch = (v: number) => v * (680 + 5300 * Math.abs(v));
  const nearFlatStructure = (x: number, z: number) => {
    const inApron = abs(x) < 92 && abs(z) < 120;
    const inRunway = abs(x - RUNWAY_X) < 38 && abs(z) < 495;
    const inTaxi = x > 45 && x < 130 && abs(z) < 26;
    const inStarPad = hypot(x - STARSHIP_X, z - STARSHIP_Z) < 42;
    return inApron || inRunway || inTaxi || inStarPad;
  };
  for (let i = 0; i < p.count; i++) {
    const x = stretch(p.getX(i)),
      z = stretch(p.getZ(i)),
      rawH = terrain(x, z);
    // Depress visual terrain cleanly under concrete slabs so zero Z-fighting ever happens at any altitude!
    const h = nearFlatStructure(x, z) && rawH < 0.25 ? -0.78 : rawH;
    p.setXYZ(i, x, h, z);
    const c = new T.Color(0x88995a).lerp(new T.Color(0x315442), smooth(140, 680, hypot(x, z)));
    // Sandy/pebble alpine lake shoreline ring
    if (rawH < water + 3.8) c.lerp(new T.Color(0xb2a585), smooth(water + 3.8, water - 0.5, rawH));
    // Exposed granite rock slopes & elevation
    c.lerp(new T.Color(0x6d767e), smooth(34, 210, rawH));
    // Snowcaps above alpine treeline
    c.lerp(new T.Color(0xf4f9fc), smooth(255, 360, rawH + noise(x / 95, z / 95) * 85));
    colors.push(...c.multiplyScalar(0.78 + 0.42 * random()).toArray());
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const landscape = group(world);
  const ground = mesh(
    landscape,
    geo,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }),
    [0, 0, 0],
  );
  // Crisp alpine lake with polygonOffset so shallow shoreline edges never flicker
  const waterMat = new T.MeshStandardMaterial({
    color: 0x3b849b,
    roughness: 0.24,
    metalness: 0.16,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  });
  mesh(landscape, new T.PlaneGeometry(10240, 10240).rotateX(-PI / 2), waterMat, [0, water, 0]);

  // --- VARIED ALPINE FOREST & GRANITE BOULDERS (merged geometry for WebGL + Software 3D speed) ---
  const forest: T.BufferGeometry[] = [];
  const excluded = (x: number, z: number) =>
    (abs(x) < 105 && abs(z) < 126) ||
    (abs(x - RUNWAY_X) < 58 && abs(z) < 505) ||
    (x > 46 && x < 140 && (abs(z) < 34 || abs(abs(z) - 340) < 34)) ||
    hypot(x - STARSHIP_X, z - STARSHIP_Z) < 54;
  for (let i = 0; i < (software ? 620 : 2800); i++) {
    const a = random() * tau,
      d = 128 + random() ** 1.5 * 1480,
      x = d * sin(a),
      z = d * cos(a),
      y = terrain(x, z);
    if (y < water + 1.5 || y > 470 || excluded(x, z)) continue;
    const h = random() * 12 + 4.5;
    const pine = random() > 0.22;
    const rawG = pine
      ? new T.LatheGeometry(
          [
            new T.Vector2(0.01, 0),
            new T.Vector2(0.22, 0),
            new T.Vector2(0.11, 0.32),
            new T.Vector2(0.195, 0.32),
            new T.Vector2(0.088, 0.62),
            new T.Vector2(0.135, 0.62),
            new T.Vector2(0, 1),
          ],
          5,
        ).scale(h, h, h)
      : new T.DodecahedronGeometry(h * 0.28, 0).scale(1.1, 0.9, 1.05).translate(0, h * 0.38, 0);
    const g = rawG.index ? rawG.toNonIndexed() : rawG;
    g.deleteAttribute("uv");
    g.translate(x, y - 0.8, z);
    g.computeVertexNormals();
    const c = pine
      ? new T.Color(0x163d34).lerp(new T.Color(0x426842), random())
      : new T.Color(0x4a6b3d).lerp(new T.Color(0x6e8544), random());
    const col: number[] = [];
    for (let j = 0; j < g.attributes.position.count; j++) col.push(...c.toArray());
    g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    forest.push(g);
  }
  const mergedForest = forest.length ? mergeGeometries(forest) : null;
  if (mergedForest) mesh(landscape, mergedForest, ground.material, [0, 0, 0]);

  // Scattered alpine boulders & shoreline rocks
  const rocks: T.BufferGeometry[] = [];
  for (let i = 0; i < (software ? 65 : 220); i++) {
    const a = random() * tau,
      d = 175 + random() * 1100,
      x = d * sin(a),
      z = d * cos(a),
      y = terrain(x, z);
    if (y < water - 1 || y > 380 || excluded(x, z)) continue;
    const s = 1.4 + random() * 4.5;
    const g = new T.DodecahedronGeometry(s, 0)
      .scale(1 + random() * 0.5, 0.55 + random() * 0.35, 1 + random() * 0.4)
      .rotateY(random() * tau)
      .translate(x, y - s * 0.15, z);
    const c = new T.Color(0x646e75).lerp(new T.Color(0x889197), random());
    const col: number[] = [];
    for (let j = 0; j < g.attributes.position.count; j++) col.push(...c.toArray());
    g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    rocks.push(g);
  }
  mesh(landscape, mergeGeometries(rocks), ground.material, [0, 0, 0]);

  // --- AIRFIELD INFRASTRUCTURE (Generous vertical separation + baked textures = ZERO Z-fighting!) ---
  const base = group(landscape);
  // Central concrete apron slab (base top at -0.18, textured top at -0.02)
  const apronMat = buildApronTexture(random);
  const apron = box(base, 0x56626b, [0, -0.52, 0], 116, 0.68, 146);
  apron.receiveShadow = true;
  mesh(base, new T.PlaneGeometry(114, 144).rotateX(-PI / 2), apronMat, [0, -0.02, 0]);

  // Taxiway connector flush between apron east edge (58) and runway west edge (105)
  box(base, 0x3b454e, [81.5, -0.40, 0], 47, 0.78, 18);
  box(base, 0xeab243, [81.5, 0.03, 0], 45, 0.04, 0.45);
  // Long North-South Runway 36/18 (base top at -0.16, textured asphalt at 0.01)
  box(base, 0x2b333a, [RUNWAY_X, -0.50, 0], 42, 0.68, 920);
  const rwMat = buildRunwayTexture(random);
  mesh(base, new T.PlaneGeometry(36, 900).rotateX(-PI / 2), rwMat, [RUNWAY_X, 0.01, 0]);
  // Runway edge & threshold lights
  const beacons: T.Mesh[] = [];
  for (let z = -440; z <= 440; z += 55) {
    for (const s of [-1, 1]) {
      const col = abs(z) === 440 ? (z > 0 ? 0x30ff8c : 0xff4228) : 0xfff3c8;
      cylinder(base, bright(col), [RUNWAY_X + s * 19.6, 0.38, z], 0.28, 0.76, 0.28, 8);
    }
  }
  // Approach lighting bars beyond runway thresholds
  for (const dir of [-1, 1]) {
    for (let k = 1; k <= 4; k++) {
      const az = dir * (458 + k * 14);
      const ay = max(0, terrain(RUNWAY_X, az));
      box(base, dark, [RUNWAY_X, ay + 0.3, az], 10, 0.6, 0.45);
      for (let j = -2; j <= 2; j++) {
        beacons.push(oval(base, bright(0xffdf8c), [RUNWAY_X + j * 2.2, ay + 0.72, az], 0.26, 0.26, 0.26, 8));
      }
    }
  }
  // Apron edge lights
  for (const x of [-1, 1]) {
    for (let j = -3; j <= 3; j++) cylinder(base, bright(0xffd274), [x * 30, 0.16, j * 10], 0.19, 0.32, 0.19, 8);
    // 3 Detailed Hangars per side
    for (let j = 0; j < 3; j++) {
      const hangar = group(base, [x * (18 + j * 25), 0, x * 92]);
      if (x > 0) hangar.rotation.y = PI;
      box(hangar, 0xd9e2e7, [0, 4, 0], 23, 8, 15);
      box(hangar, 0x536270, [0, 8.15, 0], 24, 0.6, 16);
      // Roof vents & apron floodlight bar
      for (const vx of [-7, 0, 7]) box(hangar, steel, [vx, 8.75, 0], 2.2, 0.7, 2.2);
      box(hangar, 0x445669, [0, 3.6, 7.56], 18, 7, 0.16);
      box(hangar, orange, [0, 7.38, 7.64], 22, 0.45, 0.18);
      for (let k = -2; k < 3; k++) box(hangar, 0x92a5b0, [k * 4, 3.5, 7.7], 0.16, 7, 0.08);
      box(hangar, bright(0xfff6dc), [0, 7.82, 8.1], 3.8, 0.22, 0.22);
    }
  }

  // --- UPGRADED CONTROL TOWER WITH SPINNING RADAR & BLINKING BEACON ---
  const tower = group(base, [-88, 0, 19]);
  cylinder(tower, 0xcad2d4, [0, 9, 0], 3.2, 18, 2.35, 8);
  cylinder(tower, steel, [0, 17, 0], 2.9, 2, 5.1, 8);
  cylinder(tower, glass, [0, 19.57, 0], 4.65, 3, 5.38, 8);
  cylinder(tower, white, [0, 21.23, 0], 5.8, 0.48, 5.8, 8);
  cylinder(tower, orange, [0, 18, 0], 5.15, 0.45, 5.15, 8);
  // Observation deck safety rail
  cylinder(tower, dark, [0, 21.85, 0], 5.65, 0.08, 5.65, 8);
  cylinder(tower, black, [0, 24.4, 0], 0.11, 6.8);
  const radarDish = group(tower, [0, 22.8, 0]);
  box(radarDish, white, [0, 0.35, 0], 4.6, 0.72, 0.25, 0.06);
  box(radarDish, orange, [0, 0.35, 0.16], 1.1, 0.36, 0.1);
  const towerBeacon = oval(tower, bright(0xff2a16), [0, 27.9, 0], 0.32, 0.32, 0.32, 10);

  // --- FUEL DEPOT & WEATHER STATION ---
  const depot = group(base, [-82, 0, 56]);
  box(depot, 0x525d66, [0, 0.22, 0], 22, 0.45, 14);
  for (const fx of [-5.5, 5.5]) {
    cylinder(depot, white, [fx, 2.4, 0], 2.1, 8.6, 2.1, 20).rotation.x = PI / 2;
    cylinder(depot, orange, [fx, 2.4, 0], 2.16, 0.9, 2.16, 20).rotation.x = PI / 2;
    for (const sz of [-2.8, 2.8]) box(depot, steel, [fx, 0.9, sz], 3.2, 1.4, 0.6);
  }
  const wxMast = group(base, [-74, 0, -28]);
  cylinder(wxMast, white, [0, 4.5, 0], 0.1, 9);
  const anemo = group(wxMast, [0, 9.1, 0]);
  for (let i = 0; i < 3; i++) {
    const arm = group(anemo);
    arm.rotation.y = (i * tau) / 3;
    rod(arm, steel, [0, 0, 0], [0.85, 0, 0], 0.04);
    oval(arm, orange, [0.88, 0, 0], 0.14, 0.14, 0.14, 8);
  }

  // --- PARKED AIRFIELD FUEL TANKER & SERVICE TRUCK ---
  const truck = group(base, [-40, 0, 32]);
  box(truck, white, [0, 1.15, -2.1], 2.3, 1.85, 2.4, 0.2);
  box(truck, glass, [0, 1.55, -3.28], 1.95, 0.72, 0.12);
  cylinder(truck, white, [0, 1.6, 1.6], 1.1, 5.4, 1.1, 18).rotation.x = PI / 2;
  cylinder(truck, orange, [0, 1.6, 1.6], 1.13, 0.85, 1.13, 18).rotation.x = PI / 2;
  for (const wx of [-1.15, 1.15])
    for (const wz of [-2.1, 0.4, 2.9])
      cylinder(truck, tire, [wx, 0.5, wz], 0.5, 0.3, 0.5, 14).rotation.z = PI / 2;

  // --- ANIMATED WINDSOCKS ---
  const socks: T.Group[] = [];
  for (const [wx, wz] of [
    [-29, 22],
    [29, 22],
    [RUNWAY_X - 28, 300],
  ]) {
    cylinder(base, white, [wx, 4, wz], 0.07, 8);
    for (let i = 0; i < 3; i++) cylinder(base, orange, [wx, 1 + i * 2.7, wz], 0.074, 1.25);
    const pivot = group(base, [wx, 7.65, wz]);
    for (let k = 0; k < 4; k++) {
      cylinder(
        pivot,
        k % 2 ? white : orange,
        [0.42 + k * 0.48, 0, 0],
        0.34 - k * 0.055,
        0.48,
        0.29 - k * 0.055,
        12,
      ).rotation.z = PI / 2;
    }
    socks.push(pivot);
  }

  // --- STARSHIP ORBITAL LAUNCH COMPLEX (West side: -118, 0, -86) ---
  const starSite = group(base, [STARSHIP_X, 0, STARSHIP_Z]);
  // Raised octagonal concrete pad
  cylinder(starSite, 0x5d676f, [0, -0.35, 0], 26, 0.72, 25, 8);
  // Steel Orbital Launch Mount (OLM) with 6 legs + launch ring
  cylinder(starSite, dark, [0, 3.6, 0], 4.8, 0.9, 4.8, 12);
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    rod(starSite, steel, [cos(a) * 6.8, 0, sin(a) * 6.8], [cos(a) * 4.5, 3.6, sin(a) * 4.5], 0.62, 0.52, 8);
  }
  // Tall Lattice Integration Tower ("Mechazilla") + Chopstick Catch Arms
  const towerM = group(starSite, [-12, 0, 0]);
  for (const sx of [-2.4, 2.4])
    for (const sz of [-2.4, 2.4]) rod(towerM, dark, [sx, 0, sz], [sx, 72, sz], 0.36);
  for (let h = 6; h <= 72; h += 6) {
    box(towerM, steel, [0, h, -2.4], 5.1, 0.32, 0.32);
    box(towerM, steel, [0, h, 2.4], 5.1, 0.32, 0.32);
    box(towerM, steel, [-2.4, h, 0], 0.32, 0.32, 5.1);
    box(towerM, steel, [2.4, h, 0], 0.32, 0.32, 5.1);
  }
  // Twin Chopstick arms
  box(towerM, dark, [6.2, 50, -3.1], 12.2, 1.8, 0.95);
  box(towerM, dark, [6.2, 50, 3.1], 12.2, 1.8, 0.95);
  cylinder(towerM, black, [0, 76, 0], 0.14, 8);
  const starBeacon = oval(towerM, bright(0xff2a16), [0, 80.2, 0], 0.45, 0.45, 0.45, 10);
  // Cryo Tank Farm (LOX & CH4 white vertical tanks)
  for (const [tx, tz] of [
    [-22, 12],
    [-22, 2],
    [-16, 17],
  ]) {
    cylinder(starSite, white, [tx, 5.5, tz], 3.1, 11, 3.1, 20);
    oval(starSite, white, [tx, 11, tz], 3.1, 2.0, 3.1, 16);
    cylinder(starSite, orange, [tx, 2.5, tz], 3.15, 0.7, 3.15, 20);
  }

  // --- HELIPAD DISC (sits solidly at y = 0.04 above apron -0.012 with polygonOffset!) ---
  const map = document.createElement("canvas"),
    size = (map.width = map.height = 1536);
  const ctx = map.getContext("2d", { willReadFrequently: true })!;
  ctx.translate(size / 2, size / 2);
  ctx.fillStyle = "#667582";
  ctx.fillRect(-768, -768, size, size);
  for (let i = -4; i <= 4; i++) {
    ctx.fillStyle = "#455561";
    ctx.fillRect(-768, i * 192, size, 3);
    ctx.fillRect(i * 192, -768, 3, size);
  }
  function circle(r: number, w: number, c: string) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, tau);
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  circle(596, 9, "#fff9de");
  circle(528, 42, "#ff762b");
  circle(390, 9, "#fff9de");
  for (let j = 0; j < 40; j++) {
    ctx.rotate(tau / 40);
    ctx.fillStyle = j % 5 ? "#edf1ef" : "#ffb12c";
    ctx.fillRect(-6, 622, 12, j % 5 ? 24 : 70);
  }
  ctx.fillStyle = "#e9ebdf";
  for (const i of [-1, 1]) ctx.fillRect(i * 133 - 38, -230, 76, 460);
  ctx.fillRect(-130, -39, 260, 78);
  const pixels = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const k = (random() - 0.5) * 32;
    for (let n = 0; n < 3; n++) pixels.data[i + n] = clamp(pixels.data[i + n] + k, 0, 255);
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = new T.CanvasTexture(map);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  const padMat = new T.MeshStandardMaterial({
    map: texture,
    roughness: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  padMat.userData = { pixels: pixels.data, side: size, w: size, h: size };
  const pad = mesh(base, new T.PlaneGeometry(1, 1).rotateX(-PI / 2), padMat, [0, 0.08, 0]);

  // --- SOFT HIGH-ALTITUDE CUMULUS CLOUD CLUSTERS (kept clear of launch corridor) ---
  const cloudGroup = group(landscape);
  const cloudParts: T.BufferGeometry[] = [];
  for (let i = 0; i < (software ? 10 : 22); i++) {
    const angle = (i / (software ? 10 : 22)) * tau + random() * 0.4;
    const dist = 1050 + random() * 1450;
    const cx = sin(angle) * dist,
      cz = cos(angle) * dist,
      cy = 960 + random() * 520;
    const puffs = 3 + Math.floor(random() * 2);
    for (let j = 0; j < puffs; j++) {
      const rx = 70 + random() * 75,
        ry = 16 + random() * 18,
        rz = 55 + random() * 60;
      const g = new T.SphereGeometry(1, 10, 7)
        .scale(rx, ry, rz)
        .translate(cx + (random() - 0.5) * 120, cy + (random() - 0.5) * 14, cz + (random() - 0.5) * 90);
      const raw = g.index ? g.toNonIndexed() : g;
      raw.deleteAttribute("uv");
      raw.computeVertexNormals();
      cloudParts.push(raw);
    }
  }
  const cloudMat = new T.MeshStandardMaterial({
    color: 0xf7fbff,
    roughness: 1,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const mergedClouds = cloudParts.length ? mergeGeometries(cloudParts) : null;
  if (mergedClouds) mesh(cloudGroup, mergedClouds, cloudMat, [0, 0, 0]);

  return (s: Flight) => {
    const padScale = s.id === 0 ? 1.57 : s.id === 1 ? 30 : s.id === 4 ? 34 : s.id === 2 ? 49 : 0.01;
    pad.visible = padScale > 1;
    pad.scale.setScalar(padScale);
    landscape.visible = s.p.y < 18500;
    radarDish.rotation.y = s.time * 1.35;
    anemo.rotation.y = s.time * (1.2 + s.wind.length() * 1.6);
    const blink = sin(s.time * 4.2) > 0.25;
    towerBeacon.visible = blink;
    starBeacon.visible = blink;
    beacons.forEach((b, idx) => (b.visible = sin(s.time * 5.0 - idx * 0.4) > 0));
    const ws = s.wind.length();
    const wAng = ws > 0.1 ? Math.atan2(-s.wind.z, s.wind.x) : 0;
    socks.forEach((sk) => {
      sk.rotation.y = wAng;
      sk.rotation.z = -clamp(0.9 - ws * 0.14, 0.05, 0.9);
    });
    cloudGroup.position.x = (s.time * 4.5) % 800 - 400;
  };
}
function shade(parent: Parent) {
  const shadow = group(parent);
  for (let j = 0; j < 14; j++) {
    const m = cylinder(
      shadow,
      new T.MeshBasicMaterial({ color: 0x071523, transparent: true, opacity: 0.043, depthWrite: false }),
      [0, j * 0.0005, 0],
      1 - j * 0.058,
      0.0001,
      1 - j * 0.058,
      32,
    );
    m.receiveShadow = false;
  }
  return shadow;
}
export class View {
  world = new T.Scene();
  cam = new T.PerspectiveCamera();
  renderer: Renderer;
  models: T.Group[] = [];
  animations: ((s: Flight) => void)[];
  field: (s: Flight) => void;
  light = new T.DirectionalLight(0xfff3df, 2.25);
  shadow = shade(this.world);
  vectors = [0xff7627, 0xed3367, 0x0dd4e9].map((color) => {
    const g = group(this.world);
    rod(g, bright(color), [0, 0, 0], [0, 0.82, 0], 0.014);
    rod(g, bright(color), [0, 0.79, 0], [0, 1, 0], 0.058, 0.001);
    return g;
  });
  forces = false;
  mode = 0;
  az = 2.59;
  el = 0.18;
  zoom = 1;
  dirty = true;
  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas);
    this.world.fog = new T.FogExp2(0xb7d5e5, 0.00028);
    this.world.add(new T.HemisphereLight(0xd4edff, 0xc5b4a7, 1.72), this.light, this.light.target);
    this.light.castShadow = true;
    this.light.shadow.mapSize.setScalar(1024);
    this.field = airfield(this.world, !!this.renderer.cpu);
    this.animations = [
      quad,
      helicopter,
      (g: Parent) => rocket(g, this.world),
      airplane,
      airship,
      transport,
      (g: Parent) => starship(g, this.world),
    ].map((fn) => {
      const root = group(this.world);
      this.models.push(root);
      const update = fn(root);
      root.traverse((o) => {
        if (o instanceof T.Mesh) o.castShadow = !o.material.transparent;
      });
      return update;
    });
    // Track client positions because movementX/Y may be zero for touch.
    const pointers = new Map<number, { x: number; y: number }>();
    const span = () => {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    canvas.onpointerdown = (e) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointerup =
      canvas.onpointercancel =
      canvas.onlostpointercapture =
        (e) => {
          pointers.delete(e.pointerId);
        };
    canvas.onpointermove = (e) => {
      const old = pointers.get(e.pointerId);
      if (!old) return;
      const before = span();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const after = span();
        if (before > 2 && after > 2) this.magnify(before / after);
      } else if (!this.mode) {
        this.az -= (e.clientX - old.x) * 0.007;
        this.el = clamp(this.el + (e.clientY - old.y) * 0.006, -1.46, 1.52);
        this.dirty = true;
      }
    };
    canvas.onwheel = (e) => {
      e.preventDefault();
      this.magnify(Math.exp(e.deltaY * 0.001));
    };
    new ResizeObserver(() => (this.dirty = true)).observe(canvas);
  }
  magnify(factor: number) {
    this.zoom = clamp(this.zoom * factor, 0.48, 12);
    this.dirty = true;
  }
  reset(id: number) {
    this.mode = 0;
    this.az = [2.59, 2.28, 2.47, 2.38, 2.25, 2.32, 2.42][id] ?? 2.4;
    this.el = [0.12, 0.095, 0.02, 0.14, 0.12, 0.12, 0.04][id] ?? 0.12;
    this.zoom = 1;
    this.dirty = true;
  }
  draw(s: Flight) {
    this.dirty = false;
    const i = s.id,
      isRocket = i === 2,
      isStar = i === 6,
      root = this.models[i],
      cam = this.cam,
      wide = this.canvas.clientWidth / max(this.canvas.clientHeight, 1);
    this.models.forEach((g, j) => (g.visible = j === i && this.mode !== 2));
    if (!isRocket) {
      const rAux = this.world.getObjectByName("Recovery");
      if (rAux) rAux.visible = false;
    }
    if (!isStar) {
      const sAux = this.world.getObjectByName("StarshipAux");
      if (sAux) sAux.visible = false;
    }
    this.world.visible = true;
    const center = s.p.clone();
    if (isRocket) center.addScaledVector(up.clone().applyQuaternion(s.q), s.stage ? 6.9 : 12);
    else if (isStar) center.addScaledVector(up.clone().applyQuaternion(s.q), s.stage ? 14 : 34);
    else center.y += [0.097, 1.525, 0, 1.38, 1.88, 1.8, 0][i];
    root.position.copy(center);
    root.quaternion.copy(s.q);
    this.animations[i](s);
    this.field(s);
    const radius = [0.39, 6.5, s.stage ? 9 : 16, 6.5, 16.5, 14.5, s.stage ? 16 : 34][i];
    const at = center.clone();
    if (i === 1) at.add(new V(0, 0, 0.58).applyQuaternion(s.q));
    if (i === 4) at.add(new V(0, 3.2, 0).applyQuaternion(s.q));
    if (isRocket) at.y += s.chute ? 2.2 * s.drogue + 12 * s.main : s.stage ? 0 : 1.9;
    const dist =
      [1.03, 15.9, s.stage ? 34 : 61, 14.8, 34, 30, s.stage ? 58 : 112][i] *
      (1 + 0.14 * s.drogue + s.main * 1.21) *
      this.zoom *
      max(1, (isRocket || isStar ? 0.64 : 1.52) / wide);
    const view = this.mode;
    cam.fov = view === 2 ? 76 : 41;
    if (view === 2) {
      cam.position.copy(center);
      if (i === 3) cam.position.add(new V(0, 0.72, -1.1).applyQuaternion(s.q));
      if (i === 4) cam.position.add(new V(0, -0.3, -2.5).applyQuaternion(s.q));
      if (i === 5) cam.position.add(new V(0, 2.35, -8.5).applyQuaternion(s.q));
      cam.quaternion.copy(s.q);
      if (isRocket || isStar) cam.rotateX(-PI * 0.45);
      cam.fov = clamp(76 * this.zoom, 28, 100);
    } else {
      const az = view === 1 ? -s.heading : this.az;
      const el = view === 1 ? (isRocket || isStar ? 0.35 : 0.21) : this.el;
      cam.position
        .set(sin(az) * cos(el), sin(el), cos(az) * cos(el))
        .multiplyScalar(dist)
        .add(at);
      if (view === 3) {
        const towerRadius = [0.39, 6.5, 16, 7.5, 16, 15, 30][i];
        cam.position.set(
          (i === 3 || i === 5 ? RUNWAY_X : i === 6 ? STARSHIP_X : 0) + towerRadius * 2.2,
          2.5 + towerRadius * 0.25,
          (i === 3 || i === 5 ? RUNWAY_START_Z : i === 6 ? STARSHIP_Z : 0) - towerRadius * 3.2,
        );
        cam.fov = clamp((105 * radius) / cam.position.distanceTo(at) / this.zoom, 0.003, 60);
      }
      cam.position.y = max(floor(cam.position.x, cam.position.z) + 0.12, cam.position.y);
      cam.lookAt(at);
    }
    // Dynamic near plane scales gently with altitude to preserve massive Z-buffer precision (zero apron/water glitching!)
    const baseNear = i === 0 ? 0.03 : 0.35;
    const altNear = clamp(s.altitude * 0.025, baseNear, max(baseNear, cam.position.distanceTo(at) * 0.18));
    cam.near =
      view === 3
        ? max(0.05, cam.position.distanceTo(at) - radius * 5)
        : view === 2
          ? baseNear
          : max(baseNear, min(altNear, cam.position.distanceTo(at) - radius * 1.4));
    cam.far = max(20000, cam.position.distanceTo(at) + 6000);
    this.shadow.visible = s.altitude < radius * 3.5 && this.mode !== 2;
    this.shadow.position.copy(s.p);
    this.shadow.position.y += 0.06 - s.altitude;
    this.shadow.scale.set(radius * 0.63, 1, radius * 0.52).multiplyScalar(1 / (1 + s.altitude / radius));
    const l = this.light,
      shadow = l.shadow.camera;
    l.position.copy(center).addScaledVector(sun, radius * 5);
    l.target.position.copy(center);
    shadow.left = shadow.bottom = -radius * 2;
    shadow.right = shadow.top = radius * 2;
    shadow.near = 0.05;
    shadow.far = radius * 10;
    shadow.updateProjectionMatrix();
    l.shadow.bias = -0.00035;
    l.shadow.normalBias = 0.015 * radius;
    const weight = s.mass * gravity(s.p.y);
    const forces = [s.thrust, new V(0, -weight, 0), s.drag];
    this.vectors.forEach((o, j) => {
      const f = forces[j],
        k = f.length() / weight;
      o.visible = this.forces && k > 0.001 && view !== 2;
      o.position.copy(center);
      o.position.x += radius * (j - 1) * 0.17;
      o.quaternion.setFromUnitVectors(up, f.clone().normalize());
      o.scale.set(radius, radius * clamp(0.7 * k, 0.12, 1.44), radius);
    });
    this.renderer.render(this.world, cam);
  }
}
