// Edit this file to try other pilot inputs without opening the browser.
// Run node examples/fly.mjs quad > quad.csv to save the measurements.
import { loadModel } from '../tools/project.mjs';
const { start, assist, switchMode, step, DT, recordSample, telemetryCsv } = loadModel();
const id = ['quad', 'heli', 'rocket', 'plane', 'airship', 'ev'].indexOf(process.argv[2] ?? 'quad');
if (id === -1) throw new Error('Choose quad, heli, rocket, plane, airship or ev');
const state = start(id);
state.breeze = process.argv.includes('--wind');
if (id === 2) {
  state.autoStage = true;
  switchMode(state);
} else {
  assist(state);
}

const samples = [];
for (let tick = 0; tick < 900 / DT && !state.done; tick++) {
  if (id !== 2 && tick === Math.round((id === 5 ? 20 : id >= 3 ? 55 : 18) / DT)) assist(state);
  step(state, 0);
  recordSample(state, samples);
}
if (!state.done) throw new Error('The flight exceeded the 900 s example window.');
process.stdout.write(telemetryCsv(samples));
if (id === 5) console.error('Distance %s m | peak %s km/h | recovered %s Wh', state.x.toFixed(1),
  (state.peakV * 3.6).toFixed(1), state.recovered.toFixed(1));
else console.error('Peak %s m | descent at contact %s m/s | %s',
  state.peak.toFixed(2), state.impact[0].toFixed(2), state.safe ? 'Safe' : 'Hard impact');
