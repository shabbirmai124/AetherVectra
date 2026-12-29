// Reproduce documentation from fixed-step flights and the actual software rasterizer.
// This small canvas adapter only supplies the drawing surface required by View.
import { createCanvas } from "@napi-rs/canvas";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { build } from "esbuild";
import { marked } from "marked";
import assert from "node:assert/strict";
await mkdir("docs", { recursive: true });
const code = await build({
  stdin: {
    contents: 'export * from "./flight";export * from "./scene";export * from "./instruments";',
    resolveDir: process.cwd(),
  },
  format: "esm",
  bundle: true,
  platform: "node",
  write: false,
});
const { View, Flight, dt, attitudeScale, neutral } = await import(
  "data:text/javascript;base64," + Buffer.from(code.outputFiles[0].contents).toString("base64")
);
function surface() {
  const c = createCanvas(1280, 680);
  const context = c.getContext.bind(c);
  c.getContext = (key, ...args) => (key === "webgl2" ? null : context(key, ...args));
  Object.assign(c, { style: {}, clientWidth: 1280, clientHeight: 680, before() {} });
  return c;
}
globalThis.document = { createElement: () => surface() };
globalThis.ResizeObserver = class {
  observe() {}
};
const canvas = surface(),
  scene = new View(canvas);
const light = "#f3f9ff",
  muted = "#acc5d7",
  orange = "#ff854d",
  green = "#70e8c4",
  ink = "#0b1926";
const drawText = (ctx, text, x, y, size, color = light, weight = "bold", align = "left") => {
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.font = weight + " " + size + 'px "DejaVu Sans",sans-serif';
  ctx.fillText(text, x, y);
};
function badge(ctx, x, y, w, h, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
}
const picture = async (file, c) => {
  await writeFile("docs/" + file + ".png", c.toBuffer("image/png"));
  console.log("Rendered", file);
};
const go = (s, seconds, axes = neutral) => {
  for (let t = 0; t < Math.round(seconds / dt); t++) s.step(axes);
};
function render(s, el, az, zoom, mode = 0) {
  scene.reset(s.id);
  Object.assign(scene, { el, az, zoom, mode });
  const before = JSON.stringify(s);
  scene.draw(s);
  assert.equal(JSON.stringify(s), before, "Rendering must not modify the simulation");
  const photo = createCanvas(1280, 680),
    ctx = photo.getContext("2d");
  ctx.drawImage(scene.renderer.sky.canvas, 0, 0, 1280, 680);
  ctx.drawImage(canvas, 0, 0, 1280, 680);
  if (mode === 2) attitudeScale(ctx, s, 1280, 680);
  return photo;
}
async function plate(file, title, subtitle, image, s, extra) {
  const c = createCanvas(1280, 744),
    ctx = c.getContext("2d");
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, 1280, 744);
  ctx.drawImage(image, 0, 0);
  badge(ctx, 28, 26, 357, 80, "#0b1926e6");
  drawText(ctx, title, 49, 60, 23);
  drawText(ctx, subtitle, 49, 86, 15, green);
  drawText(ctx, "AGL   " + s.altitude.toFixed(1) + " m", 34, 720, 19);
  drawText(ctx, "Vertical   " + (Math.abs(s.v.y) < 0.05 ? 0 : s.v.y).toFixed(1) + " m/s", 395, 720, 19);
  drawText(ctx, extra, 1246, 720, 19, orange, "bold", "right");
  await picture(file, c);
}
const q = new Flight(0),
  h = new Flight(1),
  r = new Flight(2);
const first = render(q, 0.165, 2.57, 0.83);
const hero = createCanvas(1560, 640),
  hc = hero.getContext("2d");
hc.fillStyle = ink;
hc.fillRect(0, 0, 1560, 640);
hc.drawImage(first, 395, -24);
const grad = hc.createLinearGradient(390, 0, 703, 0);
grad.addColorStop(0, ink);
grad.addColorStop(1, "#0b192600");
hc.fillStyle = grad;
hc.fillRect(390, 0, 314, 640);
badge(hc, 52, 96, 249, 41, "#183649");
drawText(hc, "FLIGHT STUDIO    /    3.1", 69, 123, 16, green);
drawText(hc, "Aether", 49, 235, 88);
drawText(hc, "Vectra", 49, 324, 88, orange);
drawText(hc, "3D flight simulator", 54, 392, 33);
drawText(hc, "Drone   /   Helicopter   /   Rocket", 54, 452, 21, muted, "normal");
drawText(hc, "TYPESCRIPT     +     THREE.JS", 54, 557, 17, green);
await picture("cover", hero);
q.action();
go(q, 8);
await plate(
  "quadcopter",
  "01    Quadcopter",
  "Position hold",
  render(q, 0.24, 2.53, 0.88),
  q,
  "Thrust   " + q.thrust.length().toFixed(1) + " N",
);
h.action();
go(h, 15);
await plate(
  "helicopter",
  "02    Helicopter",
  "Governed hover",
  render(h, 0.17, 2.39, 0.94),
  h,
  "Main rotor   " + Math.round(382 * h.rpm) + " rpm",
);
h.manual();
go(h, 1.35, { pitch: 0.41, roll: 0.64, yaw: 0.1 });
await plate(
  "pilot",
  "Pilot view",
  "Pitch ladder and bank reference",
  render(h, 0, 0, 1, 2),
  h,
  "Airspeed   " + h.airspeed.toFixed(1) + " m/s",
);
r.action();
const record = [[0, 0, 0, r.pressure, r.mass]],
  events = r.events.map((e) => ({ ...e, h: 0 }));
let ascent, recovery, stage2;
for (let i = 0; i < 900 / dt && !r.impact; i++) {
  r.step();
  if ((i + 1) % 120 === 0 || r.impact) record.push([r.time, r.altitude, r.v.y, r.pressure, r.mass]);
  for (const e of r.events.slice(events.length)) events.push({ ...e, h: r.altitude });
  if (!ascent && r.altitude > 110) {
    ascent = true;
    await plate(
      "rocket",
      "03    Two-stage rocket",
      "Powered ascent",
      render(r, 0.285, 2.47, 1.14),
      r,
      "Thrust   " + (r.thrust.length() / 1000).toFixed(0) + " kN",
    );
  }
  if (!stage2 && r.p.y > 50000) {
    stage2 = true;
    await plate(
      "upper-stage",
      "Upper stage",
      "Above the lower atmosphere",
      render(r, 0.14, 2.56, 1.08),
      r,
      "Mass   " + Math.round(r.mass) + " kg",
    );
  }
  if (!recovery && r.main === 1 && r.altitude < 230) {
    recovery = true;
    await plate(
      "recovery",
      "Recovery",
      "Main canopy fully inflated",
      render(r, 0.235, 2.58, 1.08),
      r,
      "Vertical speed   " + Math.abs(r.v.y).toFixed(1) + " m/s",
    );
  }
}
assert(r.impact?.safe && ascent && recovery && stage2);
const chart = createCanvas(1280, 593),
  ctx = chart.getContext("2d");
ctx.fillStyle = ink;
ctx.fillRect(0, 0, 1280, 593);
drawText(ctx, "Rocket altitude above ground", 60, 64, 34);
drawText(
  ctx,
  "Automatic sequence   /   Calm air   /   One sample every 0.5 s",
  61,
  100,
  18,
  muted,
  "normal",
);
const X = (t) => 99 + (t / 800) * 1126,
  Y = (a) => 494 - (a / 180000) * 321;
for (let j = 0; j <= 180; j += 30) {
  const y = Y(j * 1000);
  ctx.fillStyle = "#294051";
  ctx.fillRect(98, y, 1127, 1);
  drawText(ctx, j + " km", 83, y + 5, 15, muted, "normal", "right");
}
for (let i = 0; i <= 800; i += 100) drawText(ctx, i + " s", X(i), 527, 16, muted, "normal", "center");
ctx.strokeStyle = orange;
ctx.lineWidth = 4;
ctx.beginPath();
for (const [t, a] of record) ctx.lineTo(X(t), Y(a));
ctx.stroke();
for (const [event, label, dx, dy] of [
  ["Booster released", "Separation", 16, -16],
  ["Upper burnout", "Burnout", 16, -2],
  ["Drogue", "Drogue", -89, -18],
  ["Main canopy", "Main", 8, -24],
]) {
  const e = events.find((e) => e.text.startsWith(event));
  assert(e);
  const x = X(e.time),
    y = Y(e.h);
  ctx.fillStyle = green;
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fill();
  drawText(ctx, label, x + dx, y + dy, 17, green);
}
drawText(ctx, "Peak   " + (r.peak / 1000).toFixed(2) + " km", X(280), 156, 20, orange, "bold", "center");
drawText(ctx, "Touchdown   " + r.impact.down.toFixed(2) + " m/s", 1215, 425, 19, light, "bold", "right");
drawText(ctx, "Elapsed simulation time", 640, 569, 17, muted, "normal", "center");
await picture("trajectory", chart);
await writeFile(
  "docs/rocket-flight.csv",
  "time_s,altitude_agl_m,vertical_ms,dynamic_pressure_Pa,mass_kg\n" +
    record.map((row) => row.map((v) => v.toFixed(5)).join(",")).join("\n") +
    "\n",
);
await writeFile(
  "docs/rocket-events.json",
  JSON.stringify({ events, peak_m: r.peak, impact: r.impact }, null, 2) + "\n",
);
const html = marked.parse(await readFile("README.md", "utf8"));
const style =
  "body{max-width:980px;margin:auto;padding:2rem 6%;background:#fbfcff;color:#162d3e;font:17px/1.6 system-ui,sans-serif}img{display:block;width:100%;height:auto;border-radius:12px}h1,h2,h3{line-height:1.2;color:#102638}h2{margin-top:2.1em;border-top:2px solid #e7edf0;padding-top:1.2rem}a{color:#07599f}pre{background:#102638;color:white;border-radius:12px;padding:1em;overflow:auto}table{display:block;overflow:auto;border-collapse:collapse;font-size:.93em}td,th{padding:.5em .85em;border:1px solid #cfdae0}th{background:#142d3f;color:white}tr:nth-child(even){background:#eef4f6}code{overflow-wrap:anywhere}blockquote{margin:1rem 0;border-left:4px solid #ff854d;padding-left:1rem}@media print{img,table,pre{break-inside:avoid}h2,h3{break-after:avoid}}";
await writeFile(
  "README.html",
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AetherVectra · Flight manual</title><style>' +
    style +
    "</style><body>" +
    html +
    "</body></html>",
);
