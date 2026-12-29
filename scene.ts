import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  Flight,
  clamp,
  rad,
  floor,
  terrain,
  noise,
  water,
  tau,
  up,
  rotorMix,
  gravity,
  smooth,
} from "./flight";
import { Renderer, sun } from "./renderer";
const { sin, cos, max, min, PI } = Math,
  V = T.Vector3;
type Parent = T.Object3D;
type Point = [number, number, number];
type Paint = T.Material | number;
const white = 0xf6f9fa,
  orange = 0xff5015,
  dark = 0x202a33,
  black = 0x10151d,
  steel = 0x8294a3;
const gloss = (color: number, roughness = 0.3) =>
  new T.MeshStandardMaterial({ color, roughness, metalness: 0.12 });
const bright = (color: number) => new T.MeshBasicMaterial({ color });
const glass = gloss(0x15344a, 0.1),
  lens = gloss(0x065587, 0.03);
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
function oval(p: Parent, c: Paint, pos: Point, w: number, h: number, d: number) {
  const m = mesh(p, new T.SphereGeometry(1, 28, 16), c, pos);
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
  cylinder(upper, white, [0, 6.7, 0], 1.24, 3.4, 0.193, 40);
  cylinder(upper, orange, [0, 8.58, 0], 0.196, 0.37, 0.037);
  oval(upper, black, [0, 8.768, 0], 0.06, 0.076, 0.06);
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
  };
}
function airfield(world: T.Scene, software: boolean) {
  let seed = 3927;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const N = software ? 142 : 290;
  const geo = new T.PlaneGeometry(2, 2, N, N).rotateX(-PI / 2),
    p = geo.attributes.position;
  const colors = [];
  const stretch = (v: number) => v * (680 + 5300 * Math.abs(v));
  for (let i = 0; i < p.count; i++) {
    const x = stretch(p.getX(i)),
      z = stretch(p.getZ(i)),
      h = terrain(x, z);
    p.setXYZ(i, x, h, z);
    const c = new T.Color(0x8e995f).lerp(new T.Color(0x385849), smooth(120, 680, Math.hypot(x, z)));
    c.lerp(new T.Color(0x6f777e), smooth(35, 205, h));
    c.lerp(new T.Color(0xf5faff), smooth(260, 362, h + noise(x / 95, z / 95) * 80));
    colors.push(...c.multiplyScalar(0.75 + 0.47 * random()).toArray());
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const landscape = group(world);
  const ground = mesh(
    landscape,
    geo,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }),
    [0, -0.014, 0],
  );
  mesh(landscape, new T.PlaneGeometry(10240, 10240).rotateX(-PI / 2), 0x498d9e, [0, water, 0]);
  const forest: T.BufferGeometry[] = [];
  for (let i = 0; i < (software ? 520 : 2400); i++) {
    const a = random() * tau,
      d = 124 + random() ** 1.6 * 1410,
      x = d * sin(a),
      z = d * cos(a),
      y = terrain(x, z);
    if (y < water || y > 470) continue;
    const h = random() * 11 + 4;
    const g = new T.LatheGeometry(
      [
        new T.Vector2(0.01, 0),
        new T.Vector2(0.21, 0),
        new T.Vector2(0.116, 0.32),
        new T.Vector2(0.193, 0.32),
        new T.Vector2(0.088, 0.61),
        new T.Vector2(0.131, 0.61),
        new T.Vector2(0, 1),
      ],
      5,
    )
      .scale(h, h, h)
      .translate(x, y - 1, z);
    const c = new T.Color(0x163d35).lerp(new T.Color(0x456844), random()),
      col = [];
    for (let j = 0; j < g.attributes.position.count; j++) col.push(...c.toArray());
    g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    forest.push(g);
  }
  mesh(landscape, mergeGeometries(forest), ground.material, [0, 0, 0]);
  const base = group(landscape);
  mesh(base, new T.PlaneGeometry(112, 142).rotateX(-PI / 2), 0x67747c, [0, -0.002, 0]);
  for (const x of [-1, 1]) {
    for (let j = -2; j < 3; j++) box(base, white, [x * 38, 0.002, j * 23], 0.47, 0.005, 11);
    box(base, 0xebb043, [x * 29, 0.002, 0], 0.22, 0.005, 135);
    for (let j = -3; j <= 3; j++) cylinder(base, bright(0xffd274), [x * 30, 0.13, j * 10], 0.17, 0.27);
    for (let j = 0; j < 3; j++) {
      const hangar = group(base, [x * (18 + j * 25), 0, x * 92]);
      if (x > 0) hangar.rotation.y = PI;
      box(hangar, 0xd9e2e7, [0, 4, 0], 23, 8, 15);
      box(hangar, 0x536270, [0, 8, 0], 24, 0.45, 16);
      box(hangar, 0x445669, [0, 3.6, 7.54], 18, 7, 0.1);
      box(hangar, orange, [0, 7.38, 7.59], 22, 0.41, 0.12);
      for (let k = -2; k < 3; k++) box(hangar, 0x92a5b0, [k * 4, 3.5, 7.64], 0.13, 7, 0.07);
    }
  }
  const tower = group(base, [-88, 0, 19]);
  cylinder(tower, 0xcad2d4, [0, 9, 0], 3, 18, 2.25, 8);
  cylinder(tower, steel, [0, 17, 0], 2.8, 2, 5, 8);
  cylinder(tower, glass, [0, 19.57, 0], 4.6, 3, 5.32, 8);
  cylinder(tower, white, [0, 21.23, 0], 5.7, 0.43, 5.7, 8);
  cylinder(tower, orange, [0, 18, 0], 5, 0.45, 5, 8);
  cylinder(tower, black, [0, 24, 0], 0.098, 6);
  for (const x of [-29, 29]) {
    cylinder(base, white, [x, 4, 22], 0.058, 8);
    for (let i = 0; i < 3; i++) cylinder(base, orange, [x, 1 + i * 2.7, 22], 0.061, 1.25);
    box(base, orange, [x + 0.91, 7.48, 22], 1.82, 0.95, 0.045);
    box(base, white, [x + 0.8, 7.48, 22], 0.25, 0.95, 0.052);
  }
  // Expansion joints and a pair of dashed taxi lanes give a sense of scale in flight.
  for (const x of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      box(base, 0x78848d, [x * 15, 0.0001, i * 9], 29, 0.0001, 0.04);
      box(base, 0xe1d5ac, [x * 8, 0.0002, 6 * i], 0.18, 0.0001, 2.85);
    }
  }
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
  for (let i of [-1, 1]) ctx.fillRect(i * 133 - 38, -230, 76, 460);
  ctx.fillRect(-130, -39, 260, 78);
  const pixels = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const k = (random() - 0.5) * 32;
    for (let n = 0; n < 3; n++) pixels.data[i + n] += k;
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = new T.CanvasTexture(map);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  const mat = new T.MeshStandardMaterial({ map: texture, roughness: 0.94 });
  mat.userData = { pixels: pixels.data, side: size };
  const pad = mesh(base, new T.PlaneGeometry(1, 1).rotateX(-PI / 2), mat, [0, 0.001, 0]);
  return (s: Flight) => {
    pad.scale.setScalar([1.57, 30, 49][s.id]);
    landscape.visible = s.p.y < 16500;
  };
}
function shade(parent: Parent) {
  const shadow = group(parent);
  for (let j = 0; j < 14; j++) {
    const m = cylinder(
      shadow,
      new T.MeshBasicMaterial({ color: 0x071523, transparent: true, opacity: 0.043, depthWrite: false }),
      [0, j * 0.00008, 0],
      1 - j * 0.058,
      0.00001,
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
    this.world.fog = new T.FogExp2(0xb7d5e5, 0.000287);
    this.world.add(new T.HemisphereLight(0xd4edff, 0xc5b4a7, 1.72), this.light, this.light.target);
    this.light.castShadow = true;
    this.light.shadow.mapSize.setScalar(1024);
    this.field = airfield(this.world, !!this.renderer.cpu);
    this.animations = [quad, helicopter, (g: Parent) => rocket(g, this.world)].map((fn) => {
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
    this.az = [2.59, 2.28, 2.47][id];
    this.el = [0.12, 0.095, 0.02][id];
    this.zoom = 1;
    this.dirty = true;
  }
  draw(s: Flight) {
    this.dirty = false;
    const i = s.id,
      rocket = i === 2,
      root = this.models[i],
      cam = this.cam,
      wide = this.canvas.clientWidth / max(this.canvas.clientHeight, 1);
    this.models.forEach((g, j) => (g.visible = j === i && this.mode !== 2));
    if (!rocket) this.world.getObjectByName("Recovery")!.visible = false;
    this.world.visible = true;
    const center = s.p.clone();
    if (rocket) center.addScaledVector(up.clone().applyQuaternion(s.q), s.stage ? 6.9 : 12);
    else center.y += i === 0 ? 0.097 : 1.525;
    root.position.copy(center);
    root.quaternion.copy(s.q);
    this.animations[i](s);
    this.field(s);
    const radius = [0.39, 6.5, s.stage ? 9 : 16][i];
    const at = center.clone();
    if (i === 1) at.add(new V(0, 0, 0.58).applyQuaternion(s.q));
    if (rocket) at.y += s.chute ? 2.2 * s.drogue + 12 * s.main : s.stage ? 0 : 1.9;
    const dist =
      [1.03, 15.9, s.stage ? 34 : 61][i] *
      (1 + 0.14 * s.drogue + s.main * 1.21) *
      this.zoom *
      max(1, (rocket ? 0.64 : 1.52) / wide);
    const view = this.mode;
    cam.fov = view === 2 ? 76 : 41;
    if (view === 2) {
      cam.position.copy(center);
      cam.quaternion.copy(s.q);
      if (rocket) cam.rotateX(-PI * 0.45);
      cam.fov = clamp(76 * this.zoom, 28, 100);
    } else {
      const az = view === 1 ? -s.heading : this.az;
      const el = view === 1 ? (rocket ? 0.35 : 0.23) : this.el;
      cam.position
        .set(sin(az) * cos(el), sin(el), cos(az) * cos(el))
        .multiplyScalar(dist)
        .add(at);
      if (view === 3) {
        const towerRadius = [0.39, 6.5, 16][i];
        cam.position.set(towerRadius * 2, 1.65 + towerRadius * 0.2, -towerRadius * 3);
        cam.fov = clamp((105 * radius) / cam.position.distanceTo(at) / this.zoom, 0.003, 60);
      }
      cam.position.y = max(floor(cam.position.x, cam.position.z) + 0.045, cam.position.y);
      cam.lookAt(at);
    }
    cam.near =
      view === 3 ? max(0.025, cam.position.distanceTo(at) - radius * 5) : i === 0 ? 0.018 : 0.15;
    cam.far = max(15000, cam.position.distanceTo(at) + 2500);
    this.shadow.visible = s.altitude < radius * 3 && this.mode !== 2;
    this.shadow.position.copy(s.p);
    this.shadow.position.y += 0.002 - s.altitude;
    this.shadow.scale.set(radius * 0.63, 1, radius * 0.52).multiplyScalar(1 / (1 + s.altitude / radius));
    const l = this.light,
      shadow = l.shadow.camera;
    l.position.copy(center).addScaledVector(sun, radius * 5);
    l.target.position.copy(center);
    shadow.left = shadow.bottom = -radius * 2;
    shadow.right = shadow.top = radius * 2;
    shadow.near = 0.01;
    shadow.far = radius * 10;
    shadow.updateProjectionMatrix();
    l.shadow.bias = -0.00012;
    l.shadow.normalBias = 0.003 * radius;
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
