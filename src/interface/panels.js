'use strict';


function openSheet(title, content) {
  $('modal').classList.remove('reader');
  release();
  put('title', title);
  $('body').innerHTML = content;
  $('modal').showModal();
  $('modal').scrollTop = 0;
  audioFrame();
}
$('close').onclick = () => $('modal').close();
$('modal').onclose = () => {
  prev = 0;
  audioFrame();
};
$('modal').onclick = e => {
  if (e.target === $('modal')) $('modal').close();
};
$('help').onclick = () => openSheet('Flight guide', '<p>Choose a vehicle, then use the orange button to start. Drag the sticks for manual control. Close this guide before using shortcuts.</p>' +
    '<p><b>AetherVectra</b> is a flight and driving simulator. Choose a vehicle with keys 1–6. ' +
    'Drag the scene to orbit, use Home to center and V to switch between 3D and side view. Press C for the TypeScript source. Switching vehicles or resetting clears the log. This guide pauses time.</p>' +
    '<button id="test" onclick="showTests()">Run physics checks</button>' +
    '<table><tr><td>W / S · ↑ / ↓</td><td>Raise or lower the left stick. It holds position.</td></tr>' +
    '<tr><td>A / D · ← / →</td><td>Steer. Release to centre the right stick.</td></tr>' +
    '<tr><td>T · Space · X</td><td>Main action, secondary action, cut throttle or collective</td></tr>' +
    '<tr><td>K · R · P</td><td>Pause, reset, rocket parachute</td></tr>' +
    '<tr><td>F · G · L · M</td><td>Force arrows, gusts, log, sound</td></tr></table>' +
    '<h3>Quadcopter</h3>' +
    '<p>Choose <b>Take off</b> to hover near 5 m. ' +
    'Tap <b>Land</b> to descend. ' +
    'Moving a stick takes over. ' +
    'Fly manually above 54% to climb, below 46% to descend, or use 46–54% to hold height. ' +
    'At 2% or less the motors wind down. ' +
    'Space toggles Acro rate control with direct thrust. ' +
    'In Acro, release holds pitch approximately, and 43% is near level hover at sea level.</p>' +
    '<h3>Helicopter</h3>' +
    '<p>Take off waits for 95% RPM, then climbs to 12 m. ' +
    'In manual flight, raise collective gently past 49% near the pad. ' +
    'Level hover takes about 55% above 8 m. ' +
    'Space toggles the engine. X lowers collective. ' +
    'Stored rotor energy and descent airflow affect RPM after shutdown.</p>' +
    '<h3>Two-stage rocket</h3>' +
    '<p><b>Auto launch</b> separates at booster burnout and deploys the drogue when eligible. ' +
    'Cancel auto during stage 1 returns staging and recovery to manual. ' +
    'Cancel auto after staging selects manual recovery. ' +
    'Space launches manually. ' +
    'After liftoff, Space separates above 20 m and ignites stage 2. ' +
    'W and S can also vary power. ' +
    'Steering requests a pitch, using the nozzle under thrust and limited gas jets while the upper engine is off. ' +
    'X cancels automatic staging and recovery.</p>' +
    '<p>Try 16× or 32× for the coast. ' +
    'For manual recovery, on descent press <b>P</b> between 8,000 m and 100 m when dynamic pressure is at most 16 kPa. ' +
    'Deploy early. ' +
    'The drogue slows the upper stage, then the main opens automatically below 850 m with q under 1.8 kPa. ' +
    'A late deployment may still crash.</p>' +
    '<h3>Electric airplane</h3>' +
    '<p>Take off accelerates along the runway, rotates at 25 m/s airspeed and climbs to 60 m. ' +
    'Select Land to deploy flaps and approach at 27 m/s. For manual flight, W adds power, A raises the nose, D lowers it and Space toggles flaps. ' +
    'Flap changes disengage assist. Reduce pitch if the stall warning appears. Level flight captures the current altitude. After a safe touchdown the wheel brakes engage automatically. The log includes the runway roll.</p>' +
    '<h3>Helium airship</h3>' +
    '<p>Take off climbs to 25 m. The envelope supplies buoyancy and electric lift fans supply the balance. ' +
    'In assisted flight, Space toggles between holding ground speed near zero and cruising right at 5 m/s. ' +
    'W and S adjust lift, A and D drive left and right. Land arrests drift and lowers the ship.</p>' +
    '<h3>Electric car</h3>' +
    '<p>Drive accelerates toward 100 km/h. Stop brakes to a halt and closes the trip. ' +
    'Use W or the accelerator for manual driving. A brakes, D adds power and X coasts. ' +
    'Space toggles Eco and Sport. Braking can return energy to the battery. The green trace shows speed.</p>' +
    '<h3>Reading the instruments</h3>' +
    '<p>Positive pitch is clockwise from the starting attitude. The green trace shows the last 30 seconds of altitude during flight. Force arrows use the fixed side-view axes. ' +
    'Positive horizontal speed is right. Density is in kg/m³. ' +
    'Force arrows show directions and magnitudes with compressed lengths. ' +
    'The camera follows altitude and enlarges the craft. ' +
    'The flat ground is the only contact surface. ' +
    'The log samples every 0.2 seconds of motion.</p>' +
    '<table><tr><td>Landing limits</td><td>Down</td><td>Ground</td><td>Tilt</td><td>Rate</td></tr>' +
    limits.map((v, i) => '<tr><td>' + ['Quad', 'Helicopter', 'Rocket', 'Airplane', 'Airship'][i] + '</td><td>' + v[0] + ' m/s</td><td>' + v[1] + ' m/s</td><td>' + v[2] + '°</td><td>' + v[3] + '°/s</td></tr>').join('') + '</table>' +
    '<h3>Controller · ' + (GP ? 'connected' : 'no gamepad detected') + '</h3>' +
    '<p>Drag the vertical and horizontal sticks with mouse or touch. ' +
    'This is a planar subset of Mode 2. ' +
    'On a standard gamepad, left vertical changes power, right horizontal steers. ' +
    'A selects the main action, Y the secondary, B the chute, X cuts power and Start pauses. ' +
    'Press a controller button to connect. Browser permissions can limit local gamepad access.</p>' +
    '<p>3D changes the viewing angle. The physics model tracks horizontal and vertical motion and pitch. The car moves along one axis.</p>' +
    '<p>All vehicles are fictional. This is an educational model with a simplified atmosphere and rotor dynamics. It is unsuitable for real vehicle operation or design.</p>');

function calculationTable(v) {
  const airspeed = hypot(v.vx - v.wind, v.vy);
  const rho = density(v.y), g = gravity(v.y);
  const entries = [
    ['Gravity', g.toFixed(4) + ' m/s²'],
    ['Weight', unit(v.m * g) + ' N'],
    ['Air density', rho.toPrecision(4) + ' kg/m³'],
    ['Airspeed', unit(airspeed) + ' m/s'],
    ['Dynamic pressure', (.5 * rho * airspeed ** 2).toFixed(2) + ' Pa']
  ];
  if (v.rollout || v.done && v.id === 3 && v.safe) {
    entries.push(['Landing roll', unit(v.x - v.touchdownX) + ' m']);
    if (v.rollout) entries.push(['Wheel brakes', unit(v.brake) + ' N'],
      ['Rolling resistance', unit(v.rolling) + ' N'], ['Acceleration', v.acceleration.toFixed(2) + ' m/s²']);
  }
  if (v.done) {
    if (v.impact) {
      entries.push(['Vertical speed at contact', v.impact[0].toFixed(2) + ' m/s'],
        ['Horizontal speed at contact', v.impact[1].toFixed(2) + ' m/s'],
        ['Pitch at contact', v.impact[2].toFixed(2) + '°'],
        ['Pitch rate at contact', v.impact[3].toFixed(2) + '°/s']);
    }
  } else {
    entries.push(['Aerodynamic drag', unit(hypot(v.dx, v.dy)) + ' N']);
    if (v.id === 5) {
      entries.push(['Motor force', unit(v.thrust) + ' N'], ['Braking force', unit(v.brake) + ' N'],
        ['Rolling resistance', unit(v.rolling) + ' N'],
        ['Acceleration', v.acceleration.toFixed(2) + ' m/s²']);
    } else {
      entries.push(['Horizontal thrust', unit(v.fx) + ' N'], ['Vertical thrust', unit(v.fy) + ' N']);
      if (v.id === 3) entries.push(['Angle of attack', unit(v.angleOfAttack / RAD) + '°'],
        ['Flaps', v.mode ? 'Extended' : 'Retracted']);
      if (v.up) entries.push(['Horizontal acceleration', ((v.fx + v.dx + v.liftX) / v.m).toFixed(3) + ' m/s²'],
        ['Vertical acceleration', ((v.fy + v.dy + v.liftY) / v.m - g).toFixed(3) + ' m/s²']);
    }
  }
  if (v.id === 5 && v.sprint !== null) entries.push(['0–100 km/h', v.sprint.toFixed(3) + ' s']);
  if (v.id === 0 || v.id >= 3) entries.push(['Battery remaining', v.energy.toFixed(2) + ' Wh']);
  if (v.id === 2) entries.push(['Upper propellant', v.f2.toFixed(2) + ' kg'],
    ['Control gas', v.gas.toFixed(2) + ' kg']);
  return '<details class="calculations"><summary>Physics calculations</summary><table>' +
    entries.map(([name,value]) => '<tr><td>' + name + '</td><td>' + value + '</td></tr>').join('') +
    '</table></details>';
}

function showLog() {
  const car = s.id === 5;
  const duration = elapsedRun(s);
  const peak = car ? s.peakV * 3.6 : s.peak;
  const stats = car
    ? [['Driving', clock(s.airtime)], ['Distance', unit(s.x) + ' m'], ['Top speed', unit(peak) + ' km/h']]
    : [['Airborne', clock(s.airtime)], ['Peak altitude', unit(peak) + ' m'], ['Top speed', unit(s.peakV) + ' m/s']];
  openSheet(car ? 'Trip log' : 'Flight log', '<div class="summary">' +
    stats.map(([label, val]) => '<div>' + label + '<b>' + val + '</b></div>').join('') + '</div>' +
    '<canvas id="plot" width="1100" height="310"></canvas>' +
    '<p>' + (car ? 'Speed in km/h' : 'Altitude in metres') + ' against time in seconds · Peak q ' + (s.peakQ / 1000).toFixed(2) + ' kPa</p>' +
    '<p>Mass <b>' + s.m.toFixed(2) + ' kg</b> · ' + (s.done ? 'Run ended' : 'Thrust <b>' + s.thrust.toFixed(1) + ' N</b>') + ' · Range <b>' + s.x.toFixed(1) + ' m</b></p>' +
    (s.id === 0 ? '<p>Motor speeds, left pair then right pair<br><b>' + s.motors.map(pct).join(' &nbsp; / &nbsp; ') + '</b> of rated speed</p>'
    : s.id === 1 ? '<p>Rotor power ' + (s.power / 1000).toFixed(1) + ' kW · Ground effect ' + groundBoost(s.y).toFixed(3) + '×</p>'
    : car ? '<p>Battery ' + (s.energy / 1000).toFixed(2) + ' kWh · Recovered ' + unit(s.recovered) + ' Wh</p>'
    : s.id >= 3 ? '<p>Battery <b>' + (s.energy / 1000).toFixed(2) + ' kWh</b> · ' +
      (s.id === 3 ? 'Wing lift ' + unit(hypot(s.liftX, s.liftY)) + ' N' : 'Buoyancy ' + unit(s.liftY) + ' N') + '</p>'
    : '<p>Gimbal ' + unit(s.gim / RAD) + '° · Gas ' + s.gas.toFixed(2) + ' kg · ' + (s.booster ? 'Booster at ' + Math.round(s.booster.y) + ' m' : 'Stage ' + s.stage) + '</p>') + '<div class="group"><button id="csv" class="hot" ' + (rows.length ? '' : 'disabled') + '>Export CSV</button><span>' + rows.length + ' samples</span></div>' +
    calculationTable(s) +
    '<h3>Events since reset</h3><table><tr><td>00:00</td><td>Ready for departure</td></tr>' +
    s.events.map(e => '<tr><td>' + clock(e.t) + '</td><td>' + e.txt + '</td></tr>').join('') + '</table>');
  const g = $('plot').getContext('2d');
  g.font = '22px monospace';
  if (!rows.length) {
    g.textAlign = 'center';
    g.fillStyle = '#bcd2dd';
    g.fillText(car ? 'Start driving to record speed' : s.id === 3 ? 'Recording starts on the runway' : 'Altitude recording starts at liftoff', 550, 160);
  } else {
    g.fillStyle = '#bdd4e4';
    g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      g.strokeStyle = '#23394a';
      let y = 26 + i * 60;
      g.beginPath();
      g.moveTo(129, y);
      g.lineTo(1064, y);
      g.stroke();
      g.fillText((max(peak, 1) * (1 - i / 4)).toFixed(peak >= 1e4 ? 0 : 1), 12, y + 8);
      g.fillText((duration * i / 4).toFixed(duration < 4 ? 1 : 0), 126 + 227 * i, 298);
    }
    if (s.id === 3 && s.impact) {
      const contact = rows.find(r => r.at(-4) !== null);
      if (contact) {
        const x = 130 + 930 * contact[0] / duration;
        g.fillStyle = '#71e4c025';
        g.fillRect(x, 26, 1060 - x, 240);
        g.fillStyle = '#85e7ce';
        g.fillText('Touchdown', x - 125, 53);
      }
    }
    g.lineWidth = 4;
    g.strokeStyle = '#ff804c';
    g.beginPath();
    rows.forEach(r => g.lineTo(130 + 930 * r[0] / max(.01, duration), 266 - 240 * (car ? r[3] * 3.6 : r[2]) / max(1, peak)));
    g.stroke();
  }
  $('csv').onclick = () => {
    const blob = new Blob([telemetryCsv(rows)], {
      type: 'text/csv;charset=utf-8'
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'AetherVectra_' + ['Quad', 'Heli', 'Rocket', 'Airplane', 'Airship', 'EV'][s.id] + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}
$('log').onclick = showLog;

function showTests() {
  const {
    results
  } = testModels();
  put('title', 'Physics checks');
  $('body').innerHTML = '<p><b>' + results.filter(v => v.ok).length + ' / ' + results.length + ' checks passed</b> · Independent test flights</p>' +
    '<table>' +
    results.map(v => '<tr><td style="color:' + (v.ok ? '#74e9bb' : '#ff936e') + '">' + (v.ok ? 'PASS' : 'FAIL') + '</td><td>' + v.label + '</td><td>' + v.detail + '</td></tr>').join('') + '</table><p>These checks verify behavior in the model. They do not establish real-world accuracy.</p>';
  $('modal').scrollTop = 0;
}
