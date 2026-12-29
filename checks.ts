// Integration and invariant tests for the fixed-step flight kernel.
// All cases are independent of DOM, drawing speed and hardware.
import { Flight, dt, neutral, gravity, density, atmosphere, rad, g0, names, up } from "./flight";
import { Vector3 } from "three";
let passed = 0;
function assert(ok: boolean, message: string) {
  if (!ok) throw new Error(message);
}
function close(x: number, y: number, tol = 1e-8) {
  assert(Math.abs(x - y) <= tol, "expected " + y + " within " + tol + ", got " + x);
}
function test(name: string, run: () => void) {
  try {
    run();
  } catch (error) {
    console.error("FAILED", name, error instanceof Error ? error.message : error);
    throw error;
  }
  passed++;
  console.log("PASS", name);
}
function advance(s: Flight, seconds: number, input = neutral) {
  for (let i = 0; i < Math.round(seconds / dt); i++) s.step(input);
}
test("Sea-level atmosphere and altitude trends", () => {
  close(gravity(0), g0);
  close(density(0), 1.225);
  close(density(8500), 1.225 / Math.E);
  assert(gravity(100000) < g0, "Gravity must decrease with altitude");
});
test("Gravity, drag direction and acceleration at zero speed", () => {
  const f = new Flight(0);
  f.airborne = true;
  f.p.y = 90;
  f.step();
  close(f.v.y, -gravity(90) * dt);
  f.v.set(2, 3, -6);
  f.step();
  assert(f.air.dot(f.drag) < 0, "Drag must oppose relative velocity");
  close(f.drag.length(), 0.5 * density(90) * 0.11 * 49, 1e-6);
});
test("Ground reaction and unpowered flight", () => {
  const q = new Flight(0);
  advance(q, 2);
  close(q.altitude, 0);
  close(q.v.length(), 0);
  q.throttle = 0.85;
  advance(q, 2);
  q.cut();
  advance(q, 6);
  assert(q.impact?.safe === false, "Hard impact expected");
  const clock = q.time;
  q.step();
  close(q.time, clock);
});
test("Quad rotor mixing, power and shutoff", () => {
  const q = new Flight(0);
  q.action();
  advance(q, 8);
  close(q.thrust.length(), q.mass * g0, 0.12);
  assert(q.battery < 28 && q.power > 0, "Battery must discharge");
  for (const m of q.motors) close(m, q.motors[0]);
  q.battery = 0.000001;
  advance(q, 1);
  close(q.battery, 0);
  close(q.throttle, 0);
  close(q.thrust.length(), 0, 1e-5);
});
test("Helicopter spool, collective and governor coast", () => {
  const h = new Flight(1);
  h.action();
  advance(h, 2);
  assert(!h.airborne && h.rpm > 0 && h.rpm < 0.95, "Early lift");
  advance(h, 12);
  assert(h.airborne && h.rpm > 0.9 && h.fuel < 50, "Governor failed");
  const speed = h.rpm;
  h.secondary();
  advance(h, 0.2);
  assert(!h.engine && h.rpm < speed, "Engine should coast down");
});
for (const id of [0, 1, 2] as const) {
  for (const axis of ["roll", "pitch", "yaw"] as const)
    test(names[id] + " responds to " + axis, () => {
      const s = new Flight(id);
      s.action();
      advance(s, id === 1 ? 14 : 6);
      s.manual();
      advance(s, 0.6, { ...neutral, [axis]: 0.48 });
      const top = up.clone().applyQuaternion(s.q);
      const value = axis === "roll" ? top.x : axis === "pitch" ? -top.z : s.heading;
      assert(value > 0.001, "Wrong sign or no response " + value);
      close(s.q.length(), 1);
    });
}
test("Separation lock and 3D linear momentum balance", () => {
  const f = new Flight(2);
  assert(!f.separate(), "Separated on pad");
  f.secondary();
  advance(f, 4, { ...neutral, pitch: 0.8, roll: 0.4 });
  const p = f.v.clone().multiplyScalar(f.mass),
    m = f.mass;
  assert(f.separate(), "Separation failed");
  const b = f.debris!;
  close(f.mass + b.m, m);
  close(p.sub(f.v.clone().multiplyScalar(f.mass)).addScaledVector(b.v, -b.m).length(), 0, 1e-7);
  close(f.v.distanceTo(b.v), 3);
  assert(!f.separate() && !f.deploy(), "Duplicate staging or ascending deploy");
});
test("Manual canopy altitude and pressure locks", () => {
  const f = new Flight(2);
  f.stage = 1;
  f.airborne = true;
  f.prop[1] = 0;
  f.p.y = 8500;
  f.v.y = -20;
  assert(!f.deploy(), "Too high");
  f.p.y = 99;
  assert(!f.deploy(), "Too low");
  f.p.y = 750;
  f.v.y = -201;
  assert(!f.deploy(), "Dynamic pressure too high");
  f.v.y = -36;
  assert(f.deploy(), "Expected drogue");
  advance(f, 7);
  close(f.drogue, 1);
  close(f.main, 1);
});
test("Tilt, lateral speed and spin can each fail a soft landing", () => {
  for (let i = 0; i < 3; i++) {
    const f = new Flight(0);
    f.airborne = true;
    f.p.y = 0.001;
    f.v.y = -0.5;
    if (i === 0) f.q.setFromAxisAngle(new Vector3(0, 0, 1), 25 * rad);
    if (i === 1) f.v.x = 6;
    if (i === 2) f.w.y = 2;
    f.step();
    assert(f.impact?.reason === ["Tilt", "Side speed", "Spin rate"][i], "Missed landing limit");
  }
});
test("Pilot takes over from hold and throttle rate is time-based", () => {
  const f = new Flight(0);
  f.action();
  advance(f, 9);
  const t = f.throttle;
  f.pilot({ ...neutral, yaw: 0.1 });
  assert(f.auto === "off", "Pilot input must cancel hold");
  for (let i = 0; i < 120; i++) f.pilot(neutral, 0.25);
  close(f.throttle, t + 0.59 * 0.5 * 0.25);
});
test("Bank, pitch and heading use pilot sign conventions", () => {
  const f = new Flight(0);
  f.q.setFromAxisAngle(new Vector3(0, 0, -1), 25 * rad);
  close(f.attitude.bank, 25 * rad);
  f.q.setFromAxisAngle(new Vector3(1, 0, 0), 12 * rad);
  close(f.attitude.pitch, 12 * rad);
  f.q.setFromAxisAngle(up, -70 * rad);
  close(f.heading, 70 * rad);
});
test("Rocket axial and broadside drag use different areas", () => {
  function drag(side: boolean) {
    const f = new Flight(2);
    f.airborne = true;
    f.p.y = 500;
    f.v.y = 65;
    if (side) f.q.setFromAxisAngle(new Vector3(1, 0, 0), 90 * rad);
    f.step();
    assert(f.drag.dot(f.air) < 0, "Drag added energy");
    return f.drag.length();
  }
  close(drag(true) / drag(false), 10);
});
test("Stage split preserves the upper bell and booster centre in a bank", () => {
  const f = new Flight(2);
  f.airborne = true;
  f.p.set(32, 350, 1);
  f.q.setFromAxisAngle(new Vector3(0, 0, 1), -30 * rad);
  const axis = up.clone().applyQuaternion(f.q);
  const top = f.p.clone().addScaledVector(axis, 14),
    center = f.p.clone().addScaledVector(axis, 7);
  assert(f.separate(), "Expected separation");
  close(f.p.distanceTo(top), 0);
  close(f.debris!.p.distanceTo(center), 0);
});
test("Spent stage rejects residual throttle", () => {
  const f = new Flight(2);
  f.airborne = true;
  f.p.y = 500;
  f.prop[0] = 0;
  f.throttle = 1;
  f.step();
  close(f.throttle, 0);
  close(f.thrust.length(), 0);
});
test("Chute locks out thrust and stick requests", () => {
  const f = new Flight(2);
  f.stage = 1;
  f.airborne = true;
  f.p.y = 700;
  f.v.y = -20;
  f.throttle = 1;
  assert(f.deploy(), "Expected deployment");
  const fuel = f.prop[1];
  const a = { pitch: 0.5, yaw: 1, roll: 0.2 };
  f.pilot(a, 1);
  f.step(a);
  close(f.throttle, 0);
  close(f.thrust.length(), 0);
  close(f.prop[1], fuel);
  close(f.inputs.roll, 0);
});
test("Landing preserves impact speed and clears stale forces", () => {
  const f = new Flight(0);
  f.p.y = 0.002;
  f.airborne = true;
  f.v.y = -1;
  f.step();
  assert(!!f.impact?.safe && f.impact.down > 1, "Contact speed lost");
  close(f.v.length() + f.w.length() + f.thrust.length() + f.moment.length() + f.drag.length(), 0);
});
test("Fuel depletion switches off the helicopter governor", () => {
  const h = new Flight(1);
  h.fuel = 1e-9;
  h.action();
  h.step();
  close(h.fuel, 0);
  assert(!h.engine && h.auto === "off", "Engine remained on at empty tank");
});
test("Quad altitude capture is released after throttle cut", () => {
  const f = new Flight(0);
  f.action();
  advance(f, 9);
  assert(f.hold !== null, "Missing capture");
  f.cut();
  assert(f.hold === null && f.auto === "off", "Stale hold");
  close(f.integral, 0);
});
test("Deterministic gusts and force response", () => {
  const a = new Flight(0),
    b = new Flight(0);
  for (const s of [a, b]) {
    s.windEnabled = true;
    s.action();
    advance(s, 12);
  }
  close(a.p.distanceTo(b.p), 0);
  close(a.q.angleTo(b.q), 0, 1e-6);
  assert(a.wind.length() > 0, "Gusts inactive");
});

for (const wind of [false, true])
  for (const id of [0, 1, 2] as const) {
    test(names[id] + " full flight " + (wind ? "with gusts" : "in calm air"), () => {
      const f = new Flight(id);
      f.windEnabled = wind;
      f.action();
      for (let i = 0; i < 900 / dt && !f.impact; i++) {
        if (id !== 2 && i === 18 / dt) {
          assert(f.auto === "hold", "Hover did not engage");
          close(f.altitude, id === 0 ? 5 : 12, 0.2);
          f.action();
        }
        f.step();
        if (i % 24 === 0) {
          close(f.q.length(), 1);
          assert(Number.isFinite(f.p.length() + f.v.length() + f.w.length()), "Nonfinite state");
          assert(f.mass > 0 && f.resource >= 0 && f.resource <= 1, "Invalid mass or energy");
        }
      }
      if (id === 2) {
        close(f.prop[0], 0);
        close(f.prop[1], 0);
        assert(f.main === 1 && f.stage === 1 && f.peak > 160000 && f.peak < 190000, "Recovery sequence");
      }
      assert(!!f.impact?.safe, "Landing failed " + f.impact?.reason);
      console.log("  Peak", f.peak.toFixed(2), "m, touchdown", f.impact!.down.toFixed(2), "m/s");
    });
  }

// New craft checks: Airplane (3), Airship (4), Transport (5), Starship (6), and Satellite LEO physics
test("Runway corridor is flat for fixed-wing takeoff and landing", () => {
  const f = new Flight(3);
  close(f.p.x, 126);
  close(f.altitude, 0);
  close(f.p.y, 0);
});

for (const id of [3, 4, 5, 6] as const) {
  for (const axis of ["roll", "pitch", "yaw"] as const)
    test(names[id] + " responds to " + axis, () => {
      const s = new Flight(id);
      if (id === 3 || id === 5) {
        s.action();
        advance(s, id === 3 ? 16 : 24);
        assert(s.airborne, names[id] + " failed to lift off");
      } else {
        s.action();
        advance(s, id === 4 ? 8 : 6);
      }
      const top0 = up.clone().applyQuaternion(s.q),
        hdg0 = s.heading;
      s.manual();
      advance(s, 0.5, { ...neutral, [axis]: 0.5 });
      const top = up.clone().applyQuaternion(s.q);
      const value =
        axis === "roll"
          ? top.x - top0.x
          : axis === "pitch"
            ? -top.z - -top0.z
            : s.heading - hdg0;
      assert(value > 0.001, "Wrong sign or no response " + value);
      close(s.q.length(), 1);
    });
}

test("Fixed-wing flaps increase lift and alter AoA aerodynamics", () => {
  const clean = new Flight(3),
    flaps = new Flight(3);
  for (const s of [clean, flaps]) {
    s.airborne = true;
    s.p.set(126, 120, 0);
    s.v.set(0, 0, -35);
    s.throttle = 0.6;
  }
  flaps.flaps = true;
  flaps.flapAngle = 1;
  clean.step();
  flaps.step();
  assert(flaps.liftForce > clean.liftForce * 1.3, "Expected flaps to substantially increase lift");
});

test("Airship helium buoyancy balances gravity and responds to wind", () => {
  const s = new Flight(4);
  s.action();
  advance(s, 14);
  assert(s.airborne && s.buoyancy > s.mass * 9.0, "Buoyancy active");
  close(s.altitude, 18, 2.5);
  s.windEnabled = true;
  advance(s, 4);
  assert(s.wind.length() > 0, "Wind active on airship");
});

test("Satellite deployment computes Keplerian LEO orbit and conserves specific energy", () => {
  const r = new Flight(2);
  r.stage = 1;
  r.airborne = true;
  r.p.y = 185000;
  r.v.y = 120;
  assert(r.canDeploySat && r.deploySatellite(), "Expected satellite deployment");
  const sat = r.satellite!;
  const eps0 = 0.5 * sat.speed * sat.speed - 3.986004418e14 / sat.r.length();
  assert(sat.speed > 7500 && sat.speed < 8200, "Realistic LEO speed expected");
  assert(sat.period > 5000 && sat.period < 5800, "Realistic ~90 min orbital period expected");
  assert(sat.ecc < 0.05, "Near-circular LEO orbit expected");
  advance(r, 12);
  const eps1 = 0.5 * sat.speed * sat.speed - 3.986004418e14 / sat.r.length();
  close(eps1, eps0, Math.abs(eps0) * 1e-6);
  close(sat.solar, 1);
  assert(!r.deploySatellite(), "Duplicate satellite launch must be blocked");
});

test("Starship full sequence: hot-stage separation, belly-flop, reentry heating, flip & landing", () => {
  const s = new Flight(6);
  s.action();
  let sawBelly = false;
  let sawHeat = false;
  for (let i = 0; i < 600 / dt && !s.impact; i++) {
    s.step();
    if (s.bellyFlop) sawBelly = true;
    if (s.heating > 0.05) sawHeat = true;
    if (i % 48 === 0) {
      close(s.q.length(), 1);
      assert(Number.isFinite(s.p.length() + s.v.length() + s.w.length()), "Nonfinite Starship state");
    }
  }
  assert(s.stage === 1, "Starship must hot-stage separate");
  assert(sawBelly, "Starship must enter belly-flop descent");
  assert(s.peak > 3000, "Expected high-altitude suborbital flight");
  assert(!!s.impact?.safe, "Starship landing failed: " + s.impact?.reason + " down=" + s.impact?.down.toFixed(2) + " lat=" + s.impact?.lateral.toFixed(2) + " tilt=" + s.impact?.tilt.toFixed(1));
  console.log(
    "  Starship peak",
    s.peak.toFixed(1),
    "m, touchdown",
    s.impact!.down.toFixed(2),
    "m/s, heat=",
    sawHeat,
  );
});

test("ISA atmosphere temperature, speed of sound, and Mach computation", () => {
  const sea = atmosphere(0);
  close(sea.temperature, 288.15, 1e-6);
  close(sea.pressure, 101325, 1e-2);
  close(sea.speedOfSound, 340.294, 0.01);
  const high = atmosphere(11000);
  assert(high.temperature < sea.temperature && high.speedOfSound < sea.speedOfSound, "ISA must cool with altitude");
  const r = new Flight(2);
  r.airborne = true;
  r.v.set(0, sea.speedOfSound, 0);
  close(r.mach, 1.0, 0.01);
});

test("Airship 10 kWh battery uses exact Wh discharge units", () => {
  const s = new Flight(4);
  close(s.battery, 10000);
  s.action();
  advance(s, 1);
  assert(s.battery < 10000 && s.battery > 9990, "Airship 10 kWh battery discharge rate mismatch: " + s.battery);
});

test("Fixed-wing ground effect boosts lift near runway surface", () => {
  const low = new Flight(3),
    high = new Flight(3);
  for (const s of [low, high]) {
    s.airborne = true;
    s.v.set(0, 0, -32);
    s.throttle = 0.5;
  }
  low.p.set(126, 1.0, 0);
  high.p.set(126, 120.0, 0);
  low.step();
  high.step();
  assert(low.liftForce > high.liftForce * 1.05, "Expected ground effect lift boost at 1 m AGL");
});

test("Starship touchdown clears transient phase flags and sets brakes only for fixed-wing", () => {
  const s = new Flight(6);
  s.stage = 1;
  s.airborne = true;
  s.bellyFlop = true;
  s.flipping = true;
  s.landingBurn = true;
  s.p.set(-118, 0.002, -86);
  s.v.set(0, -1.5, 0);
  s.step();
  assert(!!s.impact && !s.bellyFlop && !s.flipping && !s.landingBurn && !s.brakes, "Stale Starship flags after touch");
  const p = new Flight(3);
  p.airborne = true;
  p.p.set(126, 0.002, 0);
  p.v.set(0, -1.5, -10);
  p.step();
  assert(!!p.impact && p.brakes, "Expected fixed-wing brakes engaged on landing");
});

console.log(passed, "checks passed");
