// Shared file order for the browser, build tool, tests and example flight.
// Classic scripts preserve file:// support in browsers that restrict ES modules.
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { Script } from 'node:vm';

const assemblePage = new Script(
  readFileSync(new URL('../src/assemble.js', import.meta.url), 'utf8') + '\nassemblePage;',
  { filename: 'src/assemble.js' }
).runInNewContext();

export const root = new URL('../', import.meta.url);
const typed = file => file.replace(/\.js$/, '.ts');
export const read = file => model.includes(file)
  ? stripTypeScriptTypes(read(typed(file)))
  : readFileSync(new URL(file, root), 'utf8').replace(/\r\n?/g, '\n');
export const model = [
  'src/physics/transports.js',
  'src/physics/world.js',
  'src/physics/pilot.js',
  'src/physics/quadcopter.js',
  'src/physics/helicopter.js',
  'src/physics/rocket.js',
  'src/physics/integrator.js',
  'src/telemetry.js'
];
export const tests = 'tests/flight-checks.js';
export const scripts = [
  ...model,
  'src/assemble.js',
  'src/view/landscape.js',
  'src/view/ground.js',
  'src/view/transports.js',
  'src/view/aircraft.js',
  'src/view/scene3d.js',
  tests,
  'src/interface/cockpit.js',
  'src/interface/controls.js',
  'src/interface/sound.js',
  'src/interface/panels.js',
  'src/interface/source.js',
  'src/interface/main.js'
];

// The command line uses the same JavaScript files as the browser.
// A single script keeps the test loop fast and leaves the Node global scope clean.
export function loadModel() {
  const source = [...model, tests].map(read).join('\n');
  const api = '{ DT, RAD, start, assist, switchMode, step, cut, deploy, separate, ' +
    'testModels, sampleTelemetry, recordSample, telemetryCsv, channels, density, gravity, groundBoost }';
  const code = '(function () {\n"use strict";\n' + source + '\nreturn ' + api + ';\n})()';
  return new Script(code, { filename: 'flight-model.js' }).runInThisContext();
}

export function buildHtml() {
  const css = 'src/styles.css';
  const files = new Map([[css, read(css)]]);
  for (const path of model.map(typed)) files.set(path, read(path));
  for (const file of scripts) {
    const js = read(file);
    if (/<\/script\b/i.test(js)) throw new Error('Inline closing tag in ' + file);
    new Script(js, {filename: file});
    files.set(file, js);
  }
  // Check global names across files as well as each file's syntax.
  new Script(scripts.map(read).join('\n'));
  return assemblePage(read('src/shell.html'), files);
}
