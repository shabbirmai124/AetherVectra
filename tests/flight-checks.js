'use strict';

/* Deterministic acceptance checks. These use fresh state and cannot change a live run. */

function testModels() {
  const results = [],
    flights = [],
    profiles = [];
  function check(label, ok, detail = '') {
    results.push({
      label,
      ok: !!ok,
      detail
    });
  }
  function run(v, t, axis = 0, dt = DT) {
    for (let j = 0; j < Math.round(t / dt) && !v.done; j++) step(v, axis, dt);
  }
  for (let id of [0, 1, 2]) {
    let v = start(id);
    v.breeze = true;
    run(v, 10, 1);
    check(['Quad', 'Helicopter', 'Rocket'][id] + ' stays on pad with wind', !v.up && !v.done && v.y === 0 && v.x === 0 && v.b === 0);
    for (let i = 0; i < 5; i++) {
      let a = start(id);
      a.y = .0005;
      a.up = true;
      a.vy = -.9;
      if (i === 1) a.vy = -10;
      if (i === 2) a.vx = 11;
      if (i === 3) a.b = 32 * RAD;
      if (i === 4) a.w = 80 * RAD;
      step(a);
      check(['Quad', 'Helicopter', 'Rocket'][id] + ' · ' + ['gentle landing', 'fast descent', 'side impact', 'excessive tilt', 'excessive rotation'][i], a.done && a.safe === (i === 0));
    }
  }
  const v = start();
  v.up = true;
  v.y = 30;
  v.u = .5;
  run(v, 5);
  check('Quad holds height', abs(v.y - 30) < .05 && abs(v.vy) < .01, v.y.toFixed(3) + ' m');
  check('Hover thrust balances weight', abs(v.thrust - 2 * gravity(v.y)) < .02, v.thrust.toFixed(3) + ' N');
  run(v, .08, 1);
  check('Right command increases left thrust', v.motors[0] > v.motors[2] && v.w > 0);
  run(v, 2);
  check('Stabilize levels the airframe', abs(v.b) < .003);
  switchMode(v);
  run(v, .18, .5);
  run(v, .5);
  check('Acro retains tilt', v.b > .25);
  v.energy = .000001;
  run(v, 1, 1);
  check('Battery depletion', v.energy === 0 && v.thrust < .0001 && v.vy < 0);
  const h = start(1);
  run(h, 1);
  let a = h.rpm;
  run(h, 5);
  check('Rotor startup', a < .5 && h.rpm > .95, (100 * h.rpm).toFixed(1) + '% at 6 s');
  h.up = true;
  h.y = 300;
  h.u = .55;
  h.fuel = .000001;
  run(h, 1);
  check('Fuel depletion and rotor coast', h.fuel === 0 && !h.engine && h.rpm > .35 && h.rpm < 1, h.rpm.toFixed(3) + ' rated');
  run(h, 12);
  check('Airflow sustains a descending rotor', h.rpm > .5 && h.vy < 0);
  check('Ground effect ends at 8 m', groundBoost(0) > groundBoost(4) && groundBoost(8) === 1 && groundBoost(30) === 1);
  const r = start(2);
  r.u = 1;
  check('Full stack mass', r.m === 21000);
  run(r, 1);
  check('Propellant flow', abs(r.m - (21000 - 350000 / 1450)) < .0001, r.m.toFixed(2) + ' kg');
  check('Low separation lock', !separate(r));
  run(r, 5, .3);
  const m = r.m,
    px = m * r.vx,
    py = m * r.vy;
  check('Gimbal changes attitude', r.b > .08);
  separate(r);
  let d = r.booster;
  check('Separation balances momentum', d && abs(r.m + d.m - m) < 1e-6 && abs(r.m * r.vx + d.m * d.vx - px) < 1e-6 && abs(r.m * r.vy + d.m * d.vy - py) < 1e-6);
  r.u = 0;
  run(r, .5, -.5);
  check('Finite gas supply', r.gas < 12 && r.gas >= 0);
  r.f2 = .001;
  r.u = 1;
  run(r, .1);
  check('Burnout removes thrust', !r.f2 && r.thrust === 0);
  let q = start(2);
  q.stage = 2;
  q.up = true;
  q.vy = -90;
  q.y = 66000;
  check('Thin air lock', !deploy(q));
  q.y = 90;
  check('Minimum altitude lock', !deploy(q));
  q.y = 1400;
  q.vy = 10;
  check('Ascent lock', !deploy(q));
  q.vy = -100;
  q.q = 18000;
  check('Pressure lock', !deploy(q));
  const dragAt = y => {
    let z = start(2);
    z.y = y;
    z.up = true;
    z.vx = 100;
    step(z);
    return z.dx;
  };
  check('Drag halves with half density', abs(dragAt(400 + 8500 * Math.log(2)) / dragAt(400) - .5) < 1e-8);
  const gust = start();
  gust.breeze = true;
  step(gust);
  check('Wind starts smoothly', gust.wind > 0 && gust.wind < .03);
  const free = start(2);
  free.y = 100000;
  free.up = true;
  step(free);
  check('Free fall at 100 km', abs(free.vy / DT + gravity(100000)) < 1e-9);
  for (let wind of [false, true]) for (let id of [0, 1, 2]) {
    let x = start(id);
    x.breeze = wind;
    if (id < 2) {
      assist(x);
      run(x, 18);
      assist(x);
      run(x, 20);
    } else {
      x.autoStage = true;
      switchMode(x);
      for (let j = 0; j < 850 * 240 && !x.done; j++) {
        step(x);
        if (!wind && j % 240 === 0) profiles.push([x.t, x.y, x.vy, x.m, x.q]);
      }
    }
    check(['Quad', 'Helicopter', 'Rocket'][id] + ' full flight · ' + (wind ? 'wind' : 'calm'), x.done && x.safe && (id !== 2 || x.main === 1 && x.peak > 100000), (x.impact?.[0] || 0).toFixed(2) + ' m/s down');
    flights.push({
      id,
      wind,
      t: x.t,
      peak: x.peak,
      impact: x.impact,
      speed: x.peakV,
      q: x.peakQ,
      events: x.events
    });
  }
  let fine = start(2);
  fine.autoStage = true;
  switchMode(fine);
  run(fine, 850, 0, DT / 2);
  const err = abs(flights[2].peak - fine.peak);
  check('Rocket with half time step', fine.safe && err < 20, err.toFixed(2) + ' m peak difference');
  // Check the extended fleet separately to preserve the original reference order.
  for (const wind of [false, true]) {
    for (const id of [3,4,5]) {
      const craft = start(id);
      craft.breeze = wind;
      const prefix = transports[id - 3].name + (wind ? ' · gusts' : ' · calm');
      assist(craft);
      run(craft, id === 5 ? 20 : 55);
      const cruise = transports[id - 3].cruise;
      const reached = id === 5 ? abs(craft.vx - cruise) < .1 && craft.sprint > 0
        : abs(craft.y - cruise) < .6 && craft.assist === 'hold';
      check(prefix + ' · cruise', craft.up && reached);
      const energy = craft.energy;
      assist(craft);
      run(craft, 55);
      const valid = id === 5 ? craft.recovered > 0 && craft.energy > energy &&
        craft.energy < transports[2].capacity && !craft.vx : craft.impact && craft.y === 0;
      check(prefix + ' · arrival', craft.done && craft.safe && valid, craft.x.toFixed(1) + ' m traveled horizontally');
    }
  }
  const plane = start(3);
  plane.up = true;
  plane.y = 300;
  plane.vx = 26;
  plane.b = -.33;
  step(plane);
  check('Stall warning above critical angle', plane.stalled && plane.liftY > 0);
  const ship = start(4);
  step(ship);
  check('Buoyancy equals displaced air weight', abs(ship.liftY - 980*1.225*G) < .001);
  const sport = start(5), eco = start(5);
  switchMode(sport);
  sport.u = eco.u = 1;
  run(sport, 3);
  run(eco, 3);
  check('Sport acceleration exceeds Eco', sport.vx > eco.vx && sport.energy < eco.energy);
  const kinetic = .5 * sport.m * sport.vx ** 2;
  run(sport, 10, -1);
  check('Regeneration stays below kinetic energy', sport.done && sport.recovered > 0 && sport.recovered * 3600 < kinetic);
  const idle = start(5);
  idle.breeze = true;
  run(idle, 10);
  check('Parked car resists gusts', !idle.up && idle.x === 0 && idle.energy === 75000);
  const depleted = start(2);
  depleted.f1 = 0;
  switchMode(depleted);
  run(depleted, 1);
  check('Empty booster cannot restart', !depleted.up && !depleted.u && !depleted.thrust);
  const recovery = start(2);
  Object.assign(recovery, {stage:2, up:true, y:500, vy:-20, chute:true});
  step(recovery, 1);
  check('Chute blocks steering input', recovery.lastSteer === 0 && recovery.jet === 0);
  // Exercise the transitions between ground handling, flight and rest.
  const parked = start(3);
  parked.breeze = true;
  run(parked, 3, -1);
  check('Elevator stays level when parked', !parked.b && !parked.w && !parked.x && !elapsedRun(parked));
  const stop = start(3);
  Object.assign(stop,{up:true, y:.001, vx:27, vy:-.8, b:-.04});
  step(stop);
  check('Safe touchdown retains forward momentum', stop.rollout && !stop.done && stop.vx>26 && stop.vx===stop.impact[1]);
  const mark=stop.touchdownX, flightTime=stop.airtime;
  let braking=true;
  for (let i=0;i<15/DT && !stop.done;i++) {
    const previous=stop.vx;
    step(stop,1);
    braking &&= stop.vx < previous && stop.vx >= 0 && !stop.up;
  }
  check('Landing roll brakes smoothly to rest', braking && stop.done && !stop.vx && stop.x-mark>60 && stop.x-mark<150);
  check('Ground roll has a separate clock', stop.airtime===flightTime && stop.groundTime>5 && stop.groundTime<11);
  check('Recorded impact survives braking', sampleTelemetry(stop).at(-3)>26 && !stop.vx && !stop.vy);
  const hard=start(3);
  Object.assign(hard,{up:true,y:.001,vx:27,vy:-5});
  step(hard);
  check('Hard impact ends the run immediately', hard.done && !hard.safe && !hard.rollout && hard.impact[0]>4);
  const landed=start(4);
  Object.assign(landed,{up:true,y:.001,vy:-.8});
  step(landed);
  check('Airship retains static buoyancy at rest', landed.done && abs(landed.liftY-envelope*density(0)*G)<.001);
  const tiny=1e-6;
  for(const id of [0,3,4,5]) {
    const v=start(id);
    Object.assign(v,{energy:tiny,u:1,vx:12,up:true,y:id===5?0:25});
    step(v);
    const cost = v.power*DT;
    check(['Quad','','','Airplane','Airship','EV'][id]+' final battery step',
      v.energy<1e-12 && cost>0 && cost<=tiny*3600+1e-10 &&
      (id!==5 || abs(v.thrust*v.x-.92*tiny*3600)<1e-9));
  }
  const cruiseCar=start(5);
  assist(cruiseCar);
  run(cruiseCar,18);
  check('Eco reaches 100 km/h and holds it', cruiseCar.sprint>0 && abs(3.6*cruiseCar.vx-100)<.01);
  for(let id=0;id<6;id++){
    const craft=start(id);
    craft.breeze=true;
    if (id===2) switchMode(craft);
    else assist(craft);
    run(craft,12);
    const speed=hypot(craft.vx-craft.wind,craft.vy);
    check(['Quad','Helicopter','Rocket','Airplane','Airship','EV'][id]+' pressure matches airspeed',
      abs(craft.q-.5*density(craft.y)*speed**2)<1e-8 && abs(craft.airspeed-speed)<1e-8);
  }
  return {
    results,
    flights,
    profiles
  };
}
