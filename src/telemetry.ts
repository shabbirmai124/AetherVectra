'use strict';

// One column definition supplies both the CSV heading and the reading.
// A null value means that the instrument is absent from this aircraft.
// The plot uses columns 0 (airtime) and 2 (altitude).
type Sample = (number | null)[];
type Channel = [string, (s: VehicleState) => number | null];
const channels: Channel[] = [
  ['flight_s', elapsedRun],
  ['x_m', s => s.x],
  ['h_m', s => s.y],
  ['vx_m_s', s => s.vx],
  ['vy_m_s', s => s.vy],
  ['pitch_deg', s => s.b / RAD],
  ['rate_deg_s', s => s.w / RAD],
  ['power_input', s => s.u],
  ['steer_input', s => s.lastSteer],
  ['mass_kg', s => s.m],
  ['thrust_N', s => s.thrust],
  ['drag_x_N', s => s.dx],
  ['drag_y_N', s => s.dy],
  ['wind_m_s', s => s.wind],
  ['rho_kg_m3', s => density(s.y)],
  ['q_Pa', s => s.q],
  ['battery_Wh', s => s.id === 0 || s.id >= 3 ? s.energy : null],
  ['rotor_rpm', s => s.id === 1 ? s.rpm * 40 * 60 / TAU : null],
  ['heli_fuel_kg', s => s.id === 1 ? s.fuel : null],
  ['stage', s => s.id === 2 ? s.stage : null],
  ['booster_remaining_kg', s => s.id === 2 ? (s.stage === 1 ? s.f1 : 0) : null],
  ['upper_remaining_kg', s => s.id === 2 ? s.f2 : null],
  ['rcs_kg', s => s.id === 2 ? s.gas : null],
  ['gimbal_deg', s => s.id === 2 ? s.gim / RAD : null],
  ['jet_Nm', s => s.id === 2 ? s.jet : null],
  ['drogue_fraction', s => s.id === 2 ? s.drogue : null],
  ['main_fraction', s => s.id === 2 ? s.main : null],
  ['power_W', s => s.id !== 2 ? s.power : null],
  ...['L1', 'L2', 'R1', 'R2'].map((name, index): Channel => [
    'motor_' + name, s => s.id === 0 ? s.motors[index] : null
  ]),
  ['airspeed_m_s', s => hypot(s.vx - s.wind, s.vy)],
  ['wing_lift_N', s => s.id === 3 ? hypot(s.liftX, s.liftY) : null],
  ['aoa_deg', s => s.id === 3 && !s.done ? s.angleOfAttack / RAD : null],
  ['flaps', s => s.id === 3 ? s.mode : null],
  ['stall', s => s.id === 3 ? Number(s.stalled) : null],
  ['buoyancy_N', s => s.id === 4 ? s.liftY : null],
  ['accel_m_s2', s => s.id === 5 || s.rollout ? s.acceleration : null],
  ['brake_N', s => s.id === 5 || s.id === 3 ? s.brake : null],
  ['recovered_Wh', s => s.id === 5 ? s.recovered : null],
  ['zero_to_100_s', s => s.id === 5 ? s.sprint : null],
  ['vehicle_id', s => s.id],
  ['impact_down_m_s', s => s.impact?.[0] ?? null],
  ['impact_across_m_s', s => s.impact?.[1] ?? null],
  ['impact_tilt_deg', s => s.impact?.[2] ?? null],
  ['impact_rate_deg_s', s => s.impact?.[3] ?? null]
];

function sampleTelemetry(state: VehicleState): Sample {
  return channels.map(([, read]) => read(state));
}

// Sample from first motion at 5 Hz. Also keep the exact final stop.
function recordSample(state: VehicleState, rows: Sample[]) {
  const t = elapsedRun(state);
  if (!state.up && !state.done && !state.groundTime) return false;
  const last = rows[rows.length - 1];
  if (last && (last[0] === t ||
      (!state.done && t - (last[0] ?? 0) < .2 - 1e-9))) return false;
  rows.push(sampleTelemetry(state));
  return true;
}

function telemetryCsv(samples: Sample[]) {
  const header = channels.map(([name]) => name).join(',');
  const lines = samples.map(row => row.map(value =>
    value === null ? '' : value.toFixed(6)
  ).join(','));
  return [header, ...lines].join('\r\n') + '\r\n';
}
