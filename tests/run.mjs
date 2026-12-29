import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { loadModel, read, buildHtml, scripts } from '../tools/project.mjs';

const core = loadModel();
const { results, flights } = core.testModels();
for (const check of results) {
  console.log(check.ok ? 'PASS' : 'FAIL', check.label, check.detail);
}
assert.equal(results.length, 86);
assert.ok(results.every(test => test.ok), 'Flight check failed');
console.log('All 86 physics checks passed.');

// Independent regression targets from the supplied flight guide, p. 9.
// Units are metres and m/s. Heights in the guide are rounded for print.
const references = [
  [5.03, 0.52, 0], [12.46, 0.51, 0], [173415, 5.66, 0],
  [5.02, 0.51, 0.01], [12.45, 0.51, 0], [173408, 5.65, 4.36]
];
assert.equal(flights.length, references.length);
for (const [i, flight] of flights.entries()) {
  const [peak, vertical, lateral] = references[i];
  assert.ok(Math.abs(flight.peak - peak) < (flight.id === 2 ? 1 : 0.01));
  assert.ok(Math.abs(flight.impact[0] - vertical) < 0.01);
  assert.ok(Math.abs(flight.impact[1] - lateral) < 0.01);
}
assert.ok(Math.abs(flights[2].t - 784.08) < 0.02);
assert.ok(Math.abs(flights[2].speed - 1544.5) < 0.1);
assert.ok(Math.abs(flights[2].q / 1000 - 38.13) < 0.01);
console.log('Six flight summaries match the PDF.');

// Test CSV column ownership. Blank cells must stay blank across craft.
for (let id = 0; id < 6; id++) {
  const state = core.start(id);
  const sample = core.sampleTelemetry(state);
  const [header, line] = core.telemetryCsv([sample]).trimEnd().split('\r\n');
  const names = header.split(',');
  const values = line.split(',');
  assert.equal(names.length, 47);
  assert.equal(new Set(names).size, names.length);
  assert.equal(names.length, values.length);
  const value = key => values[names.indexOf(key)];
  assert.equal(value('mass_kg'), [2, 1200, 21000, 620, 1240, 1890][id].toFixed(6));
  assert.equal(value('battery_Wh') !== '', id === 0 || id >= 3);
  assert.equal(value('heli_fuel_kg') !== '', id === 1);
  assert.equal(value('stage') !== '', id === 2);
  assert.equal(value('motor_R2') !== '', id === 0);
  assert.equal(value('impact_rate_deg_s'), '');
  assert.equal(value('wing_lift_N') !== '', id === 3);
  assert.equal(value('buoyancy_N') !== '', id === 4);
  assert.equal(value('recovered_Wh') !== '', id === 5);
  assert.equal(Number(value('vehicle_id')), id);
  const rows = [];
  if (id === 2) {
    state.autoStage = true;
    core.switchMode(state);
  } else core.assist(state);
  const arrival = id < 2 ? 18 : id === 5 ? 20 : 55;
  for (let i=0; i<900/core.DT && !state.done; i++) {
    if (id !== 2 && i === arrival/core.DT) core.assist(state);
    core.step(state);
    core.recordSample(state, rows);
  }
  assert.ok(state.done && state.safe && rows.length > 2);
  assert.equal(core.recordSample(state, rows), false);
  assert.equal(rows.at(-1)[0], state.airtime + state.groundTime);
  assert.equal(rows.at(-1)[3], 0);
  assert.equal(rows.at(-1)[4], 0);
  assert.equal(rows.at(-1).at(-4), state.impact?.[0] ?? null);
  for (const [i,row] of rows.entries()) {
    assert.ok(row.every(x => x === null || Number.isFinite(x)));
    if (i && i < rows.length-1) assert.ok(Math.abs(row[0] - rows[i-1][0] - .2) < 1e-8);
  }
}
console.log('Telemetry schema and vehicle-specific readings passed.');

assert.throws(() => core.start(-1), RangeError);
assert.throws(() => core.step(core.start(), 1, 0), RangeError);
assert.throws(() => core.step(core.start(), NaN), RangeError);
assert.throws(() => core.step(core.start(), 0, '0.002'), RangeError);
console.log('All six recordings passed cadence, contact, finite-value and input checks.');

// Verify that the portable copy was rebuilt and embeds exactly the tested code.
const html = read('AetherVectra_Studio.html');
assert.equal(html, buildHtml(), 'Rebuild with node tools/build.mjs before running tests.');
assert.doesNotMatch(html, /<(?:script|link|img)\b[^>]*\b(?:src|href)=/i);
const matches = Array.from(html.matchAll(/<script data-file="([^"]+)">\n([\s\S]*?)<\/script>/g));
assert.deepEqual(matches.map(match => match[1]), scripts);
for (const [, file, source] of matches) {
  assert.equal(source, read(file));
  new Script(source, {filename:file});
}
console.log('Portable HTML is current and contains all ' + scripts.length + ' scripts.');

// Recreate the Code panel's Complete HTML export from the embedded assets.
const embedded = new Map();
const css = html.match(/<style data-file="src\/styles.css">\n([\s\S]*?)<\/style>/)[1];
embedded.set('src/styles.css', css);
const tsBlocks = html.matchAll(/<script type="text\/plain" data-file="([^"]+)">\n([\s\S]*?)<\/script>/g);
for (const [, path, code] of tsBlocks) {
  assert.equal(code, read(path));
  embedded.set(path, code);
}
for (const [, path, code] of matches) embedded.set(path, code);
const template = html.match(/<template id="originalShell">([\s\S]*?)<\/template>/)[1]
  .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
assert.equal(template, read('src/shell.html'));
const assemble = new Script(embedded.get('src/assemble.js') + '\nassemblePage;').runInNewContext();
assert.equal(assemble(template, embedded), html);
console.log('Complete HTML export matches the portable build byte for byte.');
await import('./controls.mjs');
await import('./render.mjs');
