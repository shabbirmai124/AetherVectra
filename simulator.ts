import { Flight, Craft, clamp, dt, density, rad, names } from "./flight";
import { pilotDisplay } from "./instruments";
import { View } from "./scene";
import { injectStyles } from "./ui/styles";
import { mountAppLayout } from "./ui/layout";
import { iconMarkup, type IconName } from "./ui/icons";

injectStyles();
const ui = mountAppLayout();
const { app, viewCanvas, pilotCanvas, modal, speed, tabs } = ui;

const $ = (id: string) => document.getElementById(id)!;
const ico = (k: IconName) => iconMarkup(k);
const put = (id: string, val: string) => {
  if ($(id).textContent !== val) $(id).textContent = val;
};
function button(id: string, html: string) {
  if ($(id).dataset.last !== html) {
    $(id).innerHTML = html;
    $(id).dataset.last = html;
  }
}
function toggle(id: string, a: boolean) {
  $(id).classList.toggle("on", a);
  $(id).setAttribute("aria-pressed", String(a));
}
const time = (seconds: number) =>
  [Math.floor(seconds / 60), Math.floor(seconds) % 60].map((x) => String(x).padStart(2, "0")).join(":");
const pct = (x: number) => Math.round(100 * x) + "%";
const fixed = (x: number) => (!Number.isFinite(x) || Math.abs(x) < 0.05 ? "0.0" : x.toFixed(1));
let timeout = 0;
function say(message: string) {
  clearTimeout(timeout);
  put("toast", message);
  timeout = window.setTimeout(() => put("toast", ""), 2300);
}
const view = new View(viewCanvas);
let s = new Flight(0),
  pause = false,
  audioOn = false,
  zenMode = false,
  acc = 0,
  prev = 0,
  ticks = 0,
  notices = 0;
let rows: number[][] = [];
const keys = new Set<string>();
const virtual = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };
function release() {
  keys.clear();
  virtual.throttle = virtual.yaw = virtual.pitch = virtual.roll = 0;
}
function reset(id: Craft = s.id) {
  const wind = s.windEnabled;
  s = new Flight(id);
  s.windEnabled = wind;
  prev = acc = ticks = notices = 0;
  rows = [];
  sample();
  pause = false;
  throttleRate = 0;
  release();
  speed.value = "1";
  say("");
  $("result").hidden = true;
  view.reset(id);
  tabs.forEach((el, j) => {
    el.classList.toggle("on", j === id);
    el.setAttribute("aria-pressed", String(j === id));
  });
  hud();
}
tabs.forEach((el, i) => (el.onclick = () => reset(i as Craft)));
const cameras = ["Orbit", "Chase", "Pilot", "Tower"];
$("camera").onclick = () => {
  view.mode = (view.mode + 1) % 4;
  view.zoom = 1;
  view.dirty = true;
  say(cameras[view.mode] + " view" + (!view.mode ? " · drag to rotate" : ""));
};
$("wind").onclick = () => {
  toggle("wind", (s.windEnabled = !s.windEnabled));
  say(s.windEnabled ? "Gusts enabled" : "Wind easing");
};
$("forces").onclick = () => {
  toggle("forces", (view.forces = !view.forces));
  view.dirty = true;
  if (view.forces) say("Orange thrust · Pink weight · Cyan drag");
};
$("zen").onclick = () => {
  zenMode = !zenMode;
  app.classList.toggle("zen", zenMode);
  toggle("zen", zenMode);
  view.dirty = true;
  say(zenMode ? "HUD hidden · press H to restore" : "HUD restored");
};
$("reset").onclick = () => reset();
$("pause").onclick = () => {
  if (!s.impact) {
    pause = !pause;
    release();
  }
};
$("go").onclick = () => {
  if (s.impact) return reset();
  if (pause) {
    pause = false;
    return;
  }
  if (s.chute) {
    speed.value = speed.value === "1" ? "16" : "1";
    return;
  }
  s.action();
};
$("action").onclick = () => {
  if (!pause && !s.impact) {
    if (s.chute) $("log").click();
    else s.secondary();
  }
};
$("cut").onclick = () => {
  if (!pause && !s.impact) {
    s.cut();
    say(s.id === 1 ? "Collective lowered" : s.isFixedWing ? "Throttle cut · brakes on" : "Throttle cut");
  }
};
$("sat").onclick = () => {
  if (!pause && !s.impact) s.deploySatellite();
};
speed.onchange = () => speed.blur();
const commands: Record<string, string> = {
  KeyC: "source",
  KeyG: "wind",
  KeyK: "pause",
  KeyR: "reset",
  KeyM: "audio",
  KeyX: "cut",
  KeyF: "forces",
  KeyH: "zen",
  KeyL: "log",
  Slash: "help",
  KeyT: "go",
  Space: "action",
  KeyV: "camera",
};
const axisKeys = [
  "KeyW",
  "KeyS",
  "KeyA",
  "KeyD",
  "KeyQ",
  "KeyE",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
];
window.addEventListener("keydown", (e) => {
  if (modal.open || e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.code;
  if (e.target === speed && (k.startsWith("Arrow") || k === "Space")) return;
  if (axisKeys.includes(k)) {
    e.preventDefault();
    keys.add(k);
    return;
  }
  if (k === "Space" || k === "Slash") e.preventDefault();
  if (e.repeat) return;
  if (commands[k]) $(commands[k]).click();
  else if (k === "KeyP" && !pause && !s.impact) s.deploy();
  else if (k === "KeyO" && !pause && !s.impact) s.deploySatellite();
  else if (k === "Equal" || k === "Minus") view.magnify(k === "Equal" ? 0.82 : 1.22);
  else if (/^Digit[1-7]$/.test(k)) reset((+k[5] - 1) as Craft);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", release);
document.addEventListener("visibilitychange", () => {
  release();
  if (document.hidden && !s.impact && (s.airborne || s.auto !== "off" || s.throttle > 0)) pause = true;
  prev = 0;
  audioFrame();
});
// Rate input for throttle lets both physical and virtual sticks spring to centre.
for (const id of ["lx", "rx"]) {
  const el = $(id);
  let pointer = -1;
  function move(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    const r = el.getBoundingClientRect();
    const dead = (n: number) => Math.sign(n) * clamp((Math.abs(n) - 0.09) / 0.91);
    const x = dead((e.clientX - r.left - r.width / 2) / (0.34 * r.width)),
      y = dead((r.top + r.height / 2 - e.clientY) / (0.34 * r.height));
    if (id === "lx") {
      virtual.throttle = y;
      virtual.yaw = x;
    } else {
      virtual.pitch = y;
      virtual.roll = x;
    }
  }
  el.onpointerdown = (e) => {
    if (pointer < 0) {
      pointer = e.pointerId;
      el.setPointerCapture(pointer);
      move(e);
    }
  };
  el.onpointermove = move;
  el.onlostpointercapture =
    el.onpointerup =
    el.onpointercancel =
      (e) => {
        if (e.pointerId !== pointer) return;
        pointer = -1;
        if (id === "lx") virtual.throttle = virtual.yaw = 0;
        else virtual.roll = virtual.pitch = 0;
      };
}
let throttleRate = 0;
let padPressed: boolean[] = [];
function inputs() {
  let pad: Gamepad | undefined;
  try {
    pad =
      Array.from(navigator.getGamepads?.() ?? []).find(
        (p) => p?.connected && p.mapping === "standard",
      ) ?? undefined;
  } catch {}
  const axis = (i: number) => {
    const v = pad?.axes[i] ?? 0;
    return Math.sign(v) * clamp((Math.abs(v) - 0.14) / 0.86);
  };
  const next = pad?.buttons.map((b) => b.pressed) ?? [];
  if (!modal.open)
    ["go", "cut", "action", "camera", "wind", "forces", "", "", "reset", "pause"].forEach((id, i) => {
      if (id && next[i] && !padPressed[i]) $(id).click();
    });
  padPressed = next;
  const key = (k: string) => Number(keys.has(k));
  const limit = (v: number) => clamp(v, -1, 1);
  return {
    throttle: limit(key("KeyW") - key("KeyS") + virtual.throttle - axis(1)),
    yaw: limit(key("KeyE") - key("KeyQ") + virtual.yaw + axis(0)),
    roll: limit(
      key("KeyD") + key("ArrowRight") - key("KeyA") - key("ArrowLeft") + virtual.roll + axis(2),
    ),
    pitch: limit(key("ArrowUp") - key("ArrowDown") + virtual.pitch - axis(3)),
  };
}
window.addEventListener("gamepadconnected", (e) =>
  say(e.gamepad.mapping === "standard" ? "Gamepad connected" : "Use a standard gamepad layout"),
);
window.addEventListener("gamepaddisconnected", () => {
  release();
  if (s.airborne) pause = true;
});
function stick(id: string, x: number, y: number) {
  $(id).style.left = 50 + 31 * x + "%";
  $(id).style.top = 50 - 31 * y + "%";
}
function hud() {
  const id = s.id,
    r = id === 2,
    st = id === 6,
    h = id === 1,
    fw = s.isFixedWing,
    as = id === 4,
    rk = s.isRocketType,
    alt = s.altitude;
  const heading = String((Math.round(s.heading / rad) + 360) % 360).padStart(3, "0") + "°";
  put("alt", fixed(alt > 9999 ? alt / 1000 : alt));
  put("aunit", alt > 9999 ? "km" : "m");
  put("vx", fixed(s.horizontal) + " m/s");
  put("vy", fixed(s.v.y) + " m/s");
  put("hdg", heading);
  put("course", heading);
  $("needle").style.display = "inline-flex";
  $("needle").style.transform = "rotate(" + s.heading + "rad)";
  put("pitch", fixed(s.tilt) + "°");
  put("wx", fixed(s.wind.length()) + " m/s");
  put("rho", density(s.p.y).toFixed(3) + " kg/m³");
  put("timer", "T+ " + time(s.elapsed));
  put("statusText", pause ? "Paused" : s.status);
  button(
    "resLabel",
    ico(rk || h || fw ? "tank" : "charge") +
      (rk ? "Stage " + (s.stage + 1) : h || fw ? "Fuel" : as ? "Helium / Bat" : "Battery"),
  );
  put("res", pct(s.resource));
  $("bar").style.width = pct(s.resource);
  button("powerLabel", ico("motor") + (h ? "Rotor" : fw ? "Prop" : "Thrust"));
  const force = s.thrust.length();
  const maxRef = r
    ? s.stage
      ? 98000
      : 350000
    : st
      ? s.stage
        ? 780000
        : 2600000
      : id === 3
        ? 3450
        : id === 5
          ? 44000
          : as
            ? 24000
            : 46;
  put(
    "power",
    h
      ? Math.round(382 * s.rpm) + " rpm"
      : rk || id === 5
        ? fixed(force / 1000) + " kN"
        : fixed(force) + " N",
  );
  $("tbar").style.width = pct(clamp(h ? s.rpm : fw ? s.throttle : force / maxRef));
  put(
    "mode",
    st
      ? s.satellite
        ? "Sat in LEO"
        : s.landingBurn
          ? "Hover-slam"
          : s.flipping
            ? "Flip burn"
            : s.bellyFlop
              ? "Belly-flop"
              : s.automatic
                ? "Auto orbital"
                : "Manual ship"
      : r
        ? s.satellite
          ? "Sat in LEO"
          : s.chute
            ? s.main
              ? "Main chute"
              : "Drogue"
            : s.automatic
              ? "Auto sequence"
              : "Manual staging"
        : fw
          ? s.flaps
            ? "Flaps down"
            : "Clean wing"
          : as
            ? s.brakes
              ? "Station trim"
              : "Buoyant cruise"
            : h
              ? s.engine
                ? "Governor on"
                : "Engine off"
              : s.acro
                ? "Acro mode"
                : "Stabilized",
  );
  put(
    "aux",
    s.satellite
      ? "LEO " +
        fixed(s.satellite.alt / 1000) +
        " km · " +
        fixed(s.satellite.speed / 1000) +
        " km/s · T " +
        fixed(s.satellite.period / 60) +
        " min"
      : st
        ? "q " + fixed(s.pressure / 1000) + " kPa · M " + fixed(s.mach) + " · Heat " + pct(s.heating)
        : r
          ? "q " + fixed(s.pressure / 1000) + " kPa · M " + fixed(s.mach)
          : fw
            ? "AoA " + fixed(s.aoa / rad) + "° · M " + fixed(s.mach) + " · " + fixed(s.fuel) + " kg"
            : as
              ? fixed(s.power / 1000) + " kW · " + fixed(s.battery / 1000) + " kWh"
              : h
                ? fixed(s.power / 1000) + " kW · " + fixed(s.fuel) + " kg"
                : Math.round(s.power) + " W · " + fixed(s.battery) + " Wh",
  );
  put("leftLabel", h ? "Collective · yaw" : as ? "Buoyancy · yaw" : "Throttle · yaw");
  put("leftNum", pct(s.throttle));
  put("rightNum", pct(clamp(Math.hypot(s.inputs.pitch, s.inputs.roll))));
  $("lx").setAttribute("aria-valuenow", String(Math.round(100 * s.throttle)));
  $("rx").setAttribute("aria-valuenow", String(Math.round(100 * s.inputs.roll)));
  stick("lk", s.inputs.yaw, throttleRate);
  stick("rk", s.inputs.roll, s.inputs.pitch);
  put("camLabel", cameras[view.mode]);
  button("pause", ico(pause ? "play" : "pause"));
  const main = s.impact
    ? "New flight"
    : pause
      ? "Resume"
      : rk
        ? s.chute
          ? speed.value === "1"
            ? "Fast descent"
            : "Normal speed"
          : !s.airborne
            ? st
              ? "Auto Starship"
              : "Auto launch"
            : s.automatic
              ? "Manual sequence"
              : "Auto sequence"
        : fw
          ? s.auto === "hold"
            ? "Approach"
            : s.auto !== "off"
              ? "Take control"
              : s.airborne
                ? "Cruise hold"
                : "Take off"
          : s.auto === "hold"
            ? "Land"
            : s.auto !== "off"
              ? "Take control"
              : s.airborne
                ? "Hover"
                : "Take off";
  button(
    "go",
    ico(
      s.impact
        ? "reset"
        : pause
          ? "play"
          : st
            ? "starship"
            : r
              ? "rocket"
              : s.auto === "hold"
                ? "down"
                : s.airborne
                  ? "hold"
                  : "up",
    ) +
      main +
      " <kbd>T</kbd>",
  );
  const altAction = rk
    ? s.chute
      ? "Flight log"
      : !s.airborne
        ? "Ignite"
        : !s.stage
          ? "Separate"
          : st
            ? s.bellyFlop
              ? "Vertical"
              : "Belly-flop"
            : "Deploy chute"
    : fw
      ? s.flaps
        ? "Flaps up"
        : "Flaps down"
      : as
        ? s.brakes
          ? "Free drift"
          : "Station trim"
        : h
          ? s.engine
            ? "Engine off"
            : "Start engine"
          : s.acro
            ? "Stabilize"
            : "Acro";
  button("action", altAction + " <kbd>Space</kbd>");
  button("cut", (h ? "Lower" : fw ? "Brake / Cut" : "Cut power") + " <kbd>X</kbd>");
  const satBtn = $("sat") as HTMLButtonElement;
  satBtn.hidden = !rk;
  if (rk) {
    satBtn.disabled = !!s.impact || pause || !s.canDeploySat;
    button(
      "sat",
      ico("satellite") +
        (s.satellite
          ? "Satellite in LEO (" + fixed(s.satellite.alt / 1000) + " km)"
          : s.canDeploySat
            ? "Launch satellite <kbd>O</kbd>"
            : "Satellite (stage 2, ≥ 2 km)"),
    );
  }
  for (const id of ["cut", "action"]) ($(id) as HTMLButtonElement).disabled = !!s.impact || pause;
  if (s.events.length > notices) {
    notices = s.events.length;
    say(s.events[notices - 1].text);
  }
  if (s.impact && $("result").hidden) {
    const a = s.impact;
    $("result").hidden = false;
    $("result").innerHTML =
      "<h2>" +
      (a.safe ? "Safe landing" : escapeHtml(a.reason)) +
      "</h2><p>" +
      fixed(a.down) +
      " m/s down · " +
      fixed(a.lateral) +
      " m/s lateral<br>" +
      fixed(a.tilt) +
      "° tilt · " +
      fixed(a.rotation) +
      "°/s spin<br>Peak " +
      fixed(s.peak) +
      " m · Max q " +
      fixed(s.maxQ / 1000) +
      " kPa · " +
      time(s.elapsed) +
      '</p><button id="review">Review log</button> <button id="again" class="hot">New flight</button>';
    $("review").onclick = () => $("log").click();
    $("again").onclick = () => reset();
  }
}

// Web Audio synthesis. No audio files or network requests are needed.
let audioSys: ReturnType<typeof soundSetup> | undefined;

function soundSetup() {
  const ctx = new AudioContext();
  const tone = ctx.createOscillator(),
    tone2 = ctx.createOscillator(),
    vol = ctx.createGain(),
    vol2 = ctx.createGain(),
    noise = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    gain = ctx.createGain(),
    windSrc = ctx.createBufferSource(),
    windFilter = ctx.createBiquadFilter(),
    windGain = ctx.createGain(),
    lfo = ctx.createOscillator(),
    depth = ctx.createGain();
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate),
    data = buffer.getChannelData(0);
  for (let j = 0; j < data.length; j++) data[j] = Math.random() * 2 - 1;
  vol.gain.value = vol2.gain.value = gain.gain.value = windGain.gain.value = depth.gain.value = 0;
  tone.type = "triangle";
  tone2.type = "sawtooth";
  tone.connect(vol).connect(ctx.destination);
  tone2.connect(vol2).connect(ctx.destination);
  noise.buffer = buffer;
  noise.loop = true;
  filter.type = "lowpass";
  noise.connect(filter).connect(gain).connect(ctx.destination);
  windSrc.buffer = buffer;
  windSrc.loop = true;
  windFilter.type = "highpass";
  windFilter.frequency.value = 620;
  windSrc.connect(windFilter).connect(windGain).connect(ctx.destination);
  lfo.connect(depth).connect(gain.gain);
  lfo.start();
  tone.start();
  tone2.start();
  noise.start();
  windSrc.start();
  return {
    ctx,
    tone,
    tone2,
    vol,
    vol2,
    gain,
    filter,
    windFilter,
    windGain,
    lfo,
    depth,
  };
}
$("audio").onclick = async () => {
  try {
    audioSys ??= soundSetup();
    await audioSys.ctx.resume();
    audioOn = !audioOn;
    toggle("audio", audioOn);
    button("audio", ico(audioOn ? "audio" : "mute"));
    audioFrame();
  } catch {
    say("Audio unavailable in this browser");
  }
};
// Use short gain ramps to avoid audible clicks on pause or power loss.

function audioFrame() {
  if (!audioSys) return;
  const { ctx, tone, tone2, vol, vol2, gain, filter, windFilter, windGain, lfo, depth } = audioSys,
    t = ctx.currentTime;
  const k = s.id;
  const r =
    k === 0
      ? s.motors.reduce((a, b) => a + b, 0) / 4
      : k === 1
        ? s.rpm
        : k === 2 || k === 6
          ? s.thrust.length() / (s.stageSpecs[s.stage]?.thrust ?? 350000)
          : s.isFixedWing
            ? s.fuel > 0
              ? s.throttle
              : 0
            : s.battery > 0
              ? clamp(Math.abs(s.throttle - 0.5) * 2 + Math.hypot(s.inputs.pitch, s.inputs.roll) * 0.5)
              : 0;
  const a =
    audioOn && !pause && !s.impact && !modal.open && !document.hidden
      ? Math.sqrt(density(s.p.y) / 1.225)
      : 0;
  function set(param: AudioParam, val: number) {
    param.setTargetAtTime(val, t, 0.06);
  }
  const toneVol = [0.06, 0.084, 0, 0.055, 0.04, 0.072, 0][k] ?? 0.04;
  const toneFreq =
    k === 0
      ? 90 + r * 331
      : k === 3
        ? 58 + r * 95
        : k === 4
          ? 70 + r * 80
          : k === 5
            ? 44 + r * 70
            : 25 + 47 * r;
  const harmRatio = k === 0 ? 1.5 : k === 1 ? 2.0 : k === 3 ? 2.0 : k === 5 ? 1.98 : 1.5;
  const harmGain = k === 2 || k === 6 ? 0 : k === 5 ? 0.028 : 0.016;
  const noiseVol = [0.08, 0.23, 0.56, 0.14, 0.07, 0.24, 0.68][k] ?? 0.12;
  const slipstream = clamp(s.airspeed / 180, 0, 0.18) * (s.airborne ? 1 : 0);
  set(vol.gain, a * r * toneVol);
  set(tone.frequency, toneFreq);
  set(vol2.gain, a * r * harmGain);
  set(tone2.frequency, toneFreq * harmRatio);
  set(lfo.frequency, 2 + 11 * r);
  set(gain.gain, a * (r * noiseVol + slipstream * 0.55 + 0.005 * s.wind.length()));
  set(windGain.gain, a * (slipstream * 0.42 + 0.006 * s.wind.length()));
  set(windFilter.frequency, 520 + 1800 * clamp(s.airspeed / 260, 0, 1));
  set(depth.gain, k === 1 ? 0.18 * a * r : 0);
  set(filter.frequency, k === 2 || k === 6 ? 480 + 760 * r : 350 + 528 * r);
}
function panel(title: string, html: string, reader = false) {
  release();
  put("title", title);
  modal.classList.toggle("reader", reader);
  $("body").innerHTML = html;
  modal.showModal();
  modal.scrollTop = 0;
  audioFrame();
}
$("close").onclick = () => modal.close();
modal.onclose = () => {
  release();
  prev = 0;
};
$("help").onclick = () =>
  panel(
    "Flight guide",
    "<p>Choose from 7 vehicles and press <b>T</b> for an assisted flight. Airplanes and the Cargo Transport launch from Runway 36. Starship launches from the orbital complex on the west side with hot-stage separation, belly-flop aero glide, reentry glow, and propulsive flip-and-burn landing. Rockets and Starship can deploy a real orbiting <b>Satellite</b> with live Keplerian telemetry.</p>" +
      "<table>" +
      [
        ["W / S", "Raise or lower throttle, collective, or airship buoyancy"],
        ["Q / E", "Turn left or right (rudder / yaw / nose wheel)"],
        ["↑ / ↓", "Pitch forward or back (elevator)"],
        ["A / D", "Roll left or right (aileron)"],
        ["Space", "Acro, engine governor, flaps, trim, stage, or belly-flop"],
        ["T", "Take off, cruise/hover, approach/land, or auto launch"],
        ["O", "Deploy orbital satellite (Rocket/Starship stage 2, ≥ 2 km)"],
        ["X / P", "Cut power & brake / deploy rocket parachute"],
        ["V", "Orbit, chase, pilot or tower camera"],
        ["Drag / pinch / wheel", "Rotate in Orbit / zoom with wheel or + and −"],
        ["1 – 7", "Quad, Heli, Rocket, Plane, Airship, Transport, Starship"],
        ["K / R", "Pause / reset"],
        ["G / F / M", "Gusts / force vectors / sound"],
        ["L / C / H / ?", "Flight log / source / toggle HUD / guide"],
      ]
        .map(([a, b]) => "<tr><td>" + a + "</td><td>" + b + "</td></tr>")
        .join("") +
      "</table>" +
      "<h3>Orbital Satellite</h3><p>After separating the booster and climbing past 2 km AGL on the Rocket or Starship, click <b>Launch satellite</b> or press <b>O</b>. The payload fairing opens, solar arrays unfold, and Velocity Verlet two-body gravity propagates the orbit (LEO velocity, apoapsis, periapsis, eccentricity, and period).</p>" +
      "<h3>Fixed-Wing & Airship</h3><p>Airplane and Transport use smooth airfoil lift/stall curves with induced drag and wheel brakes on Runway 36/18. Toggle flaps with <b>Space</b> for lower takeoff/landing speeds. The Airship floats on helium buoyancy and steers with twin vectored ducted thrusters.</p><p>Renderer · " +
      (view.renderer.gpu ? "WebGL 2" : "Software 3D") +
      " · Physics 240 Hz</p>",
  );
function save(file: string, body: string) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([body], { type: "application/octet-stream" }));
  a.href = url;
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
$("source").onclick = () => {
  const filesEl = document.getElementById("files");
  const files: Record<string, string> = JSON.parse(filesEl?.textContent || "{}");
  panel(
    "Project source",
    '<div class="sourceBar"><select aria-label="Source file" id="file">' +
      Object.keys(files)
        .map((n) => "<option>" + n + "</option>")
        .join("") +
      '</select><button id="copy">Copy</button><button id="save">Save file</button><button class="hot" id="folder" hidden>Save project</button></div><div class="sourceInfo"><span id="lines"></span><span id="copyResult"></span></div><textarea id="sourceText" readonly spellcheck="false" aria-label="Source code"></textarea><div class="sourceHint">Save all listed files in one folder. See README.md for the build, tests and GitHub steps.</div>',
    true,
  );
  const select = $("file") as HTMLSelectElement,
    box = $("sourceText") as HTMLTextAreaElement;
  function show() {
    box.value = files[select.value];
    box.scrollTop = box.scrollLeft = 0;
    put("lines", box.value.split("\n").length + " lines");
    put("copyResult", "");
  }
  select.onchange = show;
  show();
  $("save").onclick = () => save(select.value, box.value);
  // This command only writes to a user-selected empty folder. Keep individual
  // downloads available on browsers without the File System Access API.
  const picker = (
    window as Window & {
      showDirectoryPicker?: (opts: { mode: "readwrite" }) => Promise<FileSystemDirectoryHandle>;
    }
  ).showDirectoryPicker;
  if (picker) {
    const folder = $("folder") as HTMLButtonElement;
    folder.hidden = false;
    folder.onclick = async () => {
      folder.disabled = true;
      try {
        const dir = await picker.call(window, { mode: "readwrite" });
        for await (const entry of dir.values()) {
          put("copyResult", "Choose an empty folder");
          return;
        }
        for (const [name, source] of Object.entries(files)) {
          const file = await dir.getFileHandle(name, { create: true });
          const writer = await file.createWritable();
          await writer.write(source);
          await writer.close();
        }
        put("copyResult", "Saved project files");
      } catch (e) {
        put(
          "copyResult",
          e instanceof Error && e.name === "AbortError" ? "Cancelled" : "Use Save file instead",
        );
      } finally {
        folder.disabled = false;
      }
    };
  }
  $("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(box.value);
      put("copyResult", "Copied");
    } catch {
      box.select();
      put("copyResult", "Press Ctrl+C or ⌘C");
    }
  };
};
const columns =
  "time_s,altitude_agl_m,east_m,up_m,south_m,vx_ms,vy_ms,vz_ms,heading_deg,tilt_deg,omega_x,omega_y,omega_z,quat_x,quat_y,quat_z,quat_w,throttle,pitch,roll,yaw,thrust_N,drag_N,mass_kg,dynamic_Pa,resource_fraction,wind_x,wind_z,stage,airspeed_ms,pitch_deg,bank_deg,contact_down_ms,contact_lateral_ms,contact_tilt_deg,contact_spin_dps";
function sample() {
  rows.push([
    s.time,
    s.altitude,
    ...s.p.toArray(),
    ...s.v.toArray(),
    (s.heading / rad + 360) % 360,
    s.tilt,
    ...s.w.toArray(),
    ...s.q.toArray(),
    s.throttle,
    s.inputs.pitch,
    s.inputs.roll,
    s.inputs.yaw,
    s.thrust.length(),
    s.drag.length(),
    s.mass,
    s.pressure,
    s.resource,
    s.wind.x,
    s.wind.z,
    s.isRocketType ? s.stage + 1 : 0,
    s.airspeed,
    s.attitude.pitch / rad,
    s.attitude.bank / rad,
    s.impact?.down ?? 0,
    s.impact?.lateral ?? 0,
    s.impact?.tilt ?? 0,
    s.impact?.rotation ?? 0,
  ]);
  if (rows.length > 36000) rows.splice(0, 600);
}
function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) =>
    ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;",
  );
}
$("log").onclick = () => {
  const startClock = rows[0]?.[0] ?? s.time;
  panel(
    names[s.id] + " · Flight log",
    "<p>Peak <b>" +
      fixed(s.peak) +
      " m</b> above datum · Top speed <b>" +
      fixed(s.maxSpeed) +
      " m/s</b> · Max q <b>" +
      fixed(s.maxQ / 1000) +
      ' kPa</b></p><h3>Altitude above ground</h3><canvas id="plot" width="920" height="260"></canvas><p>' +
      time(startClock) +
      " – " +
      time(s.time) +
      " · " +
      rows.length +
      ' samples</p><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="hot" id="csv">Save CSV</button><button id="runPySim">Run Python 6-DOF sim</button></div><div id="pySimBox" style="margin-top:10px;font-size:13px;color:#b8cbd8"></div><h3>Events since reset</h3><table>' +
      s.events.map((e) => "<tr><td>" + time(e.time) + "</td><td>" + escapeHtml(e.text) + "</td></tr>").join("") +
      "</table>",
  );
  const ctx = ($("plot") as HTMLCanvasElement).getContext("2d")!;
  const padL = 68,
    padR = 22,
    padT = 26,
    padB = 34,
    w = 920 - padL - padR,
    h = 260 - padT - padB;
  const top = Math.max(1, ...rows.map((r) => r[1]));
  const fmtAlt = (m: number) => (top >= 10000 ? (m / 1000).toFixed(1) + " km" : Math.round(m) + " m");
  ctx.clearRect(0, 0, 920, 260);
  ctx.font = "600 13px 'SFMono-Regular',Consolas,monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 4; i++) {
    const frac = i / 4;
    const y = padT + h * (1 - frac);
    ctx.strokeStyle = i === 0 ? "#5a7689" : "#2e4656";
    ctx.lineWidth = i === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + w, y);
    ctx.stroke();
    ctx.fillStyle = "#96b3c6";
    ctx.fillText(fmtAlt(top * frac), padL - 10, y);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const span = Math.max(0.1, s.time - startClock);
  for (let i = 0; i <= 4; i++) {
    const frac = i / 4;
    const x = padL + w * frac;
    ctx.strokeStyle = "#223644";
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + h);
    ctx.stroke();
    ctx.fillStyle = "#8aa7ba";
    ctx.fillText(time(startClock + span * frac), x, padT + h + 8);
  }
  if (rows.length > 0) {
    const grad = ctx.createLinearGradient(0, padT, 0, padT + h);
    grad.addColorStop(0, "rgba(255, 135, 71, 0.34)");
    grad.addColorStop(1, "rgba(255, 135, 71, 0.02)");
    let peakIdx = 0;
    for (let i = 1; i < rows.length; i++) if (rows[i][1] > rows[peakIdx][1]) peakIdx = i;
    const px = (i: number) => padL + (w * i) / Math.max(1, rows.length - 1);
    const py = (alt: number) => padT + h * (1 - alt / top);
    ctx.beginPath();
    ctx.moveTo(px(0), padT + h);
    rows.forEach((r, i) => ctx.lineTo(px(i), py(r[1])));
    ctx.lineTo(px(rows.length - 1), padT + h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = "#ff8747";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.beginPath();
    rows.forEach((r, i) => {
      if (i === 0) ctx.moveTo(px(i), py(r[1]));
      else ctx.lineTo(px(i), py(r[1]));
    });
    ctx.stroke();
    const pkX = px(peakIdx),
      pkY = py(rows[peakIdx][1]);
    ctx.fillStyle = "#ff8747";
    ctx.beginPath();
    ctx.arc(pkX, pkY, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(pkX, pkY, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  $("csv").onclick = () =>
    save(
      "flight-" + names[s.id] + ".csv",
      columns + "\n" + rows.map((r) => r.map((x) => +x.toFixed(6)).join(",")).join("\n"),
    );
  const pyBtn = $("runPySim") as HTMLButtonElement;
  const pyBox = $("pySimBox");
  pyBtn.onclick = async () => {
    pyBtn.disabled = true;
    pyBox.textContent = "Running Python 3 6-DOF simulation for " + names[s.id] + "…";
    try {
      const qs = new URLSearchParams({
        vehicle: String(s.id),
        wind: s.windEnabled ? "1" : "0",
      });
      const resp = await fetch("/api/simulate?" + qs.toString());
      if (!resp.ok) throw new Error("Python service returned " + resp.status);
      const data = await resp.json();
      const lines = [
        "Python 6-DOF (" + String(data.vehicle) + (s.windEnabled ? ", gusts" : ", calm") + "): ",
        "Peak " + fixed(Number(data.peak_m)) + " m",
        "Max speed " + fixed(Number(data.max_speed_m_s)) + " m/s",
        "Mach " + fixed(Number(data.max_mach)),
        "Max q " + fixed(Number(data.max_q_kpa)) + " kPa",
        "Duration " + fixed(Number(data.elapsed_s)) + " s (" + String(data.samples) + " samples)",
        "Touchdown " +
          fixed(Number(data.touchdown_down_m_s ?? 0)) +
          " m/s · " +
          (data.landing_safe ? "Safe" : String(data.landing_reason || "Flight complete")),
      ];
      if (data.satellite && typeof data.satellite === "object") {
        lines.push(
          "LEO sat " +
            fixed(Number(data.satellite.alt_km)) +
            " km · " +
            fixed(Number(data.satellite.speed_km_s)) +
            " km/s · T " +
            fixed(Number(data.satellite.period_min)) +
            " min",
        );
      }
      pyBox.textContent = lines.join(" · ");
    } catch {
      pyBox.textContent = "Run `python3 physics_sim.py --all` locally or serve via `npm start`.";
    } finally {
      pyBtn.disabled = false;
    }
  };
};
// Rate changes only the number of fixed integration steps. Bound the catch-up
// window so a suspended browser never fast-forwards through a flight.
let lastHud = 0,
  lastDraw = 0;
let loopTimer = 0;
function scheduleNext() {
  if (view.renderer.isSoftwareGl) {
    view.renderer.afterDraw(
      () => requestAnimationFrame(frame),
      (fn, ms) => {
        clearTimeout(loopTimer);
        loopTimer = window.setTimeout(fn, ms);
        return loopTimer;
      },
    );
  } else {
    requestAnimationFrame(frame);
  }
}
function frame(now: number) {
  const a = inputs(),
    timeSlice = prev ? clamp((now - prev) / 1000, 0, 0.38) : 0;
  prev = now;
  const running = !pause && !modal.open && !s.impact && !document.hidden;
  throttleRate = running ? a.throttle : 0;
  if (running) {
    acc += timeSlice * Number(speed.value);
    while (acc >= dt && !s.impact) {
      s.pilot(a, a.throttle);
      s.step(a);
      ticks++;
      acc -= dt;
      if (ticks % 24 === 0 || s.impact) sample();
    }
  }
  let drew = false;
  if (
    view.dirty ||
    (s.impact && $("result").hidden) ||
    (running && now - lastDraw > (view.renderer.cpu ? 32 : 0))
  ) {
    view.draw(s);
    pilotDisplay(pilotCanvas, s, view.mode === 2);
    lastDraw = now;
    drew = true;
  }
  if (now - lastHud > 49 || (s.impact && $("result").hidden)) {
    hud();
    audioFrame();
    lastHud = now;
  }
  if (drew && view.renderer.isSoftwareGl) scheduleNext();
  else requestAnimationFrame(frame);
}
reset(0);
requestAnimationFrame(frame);
