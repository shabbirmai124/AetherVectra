'use strict';

// Web Audio synthesis. No audio files or network requests are needed.
let audioSys;

function soundSetup() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const tone = ctx.createOscillator(),
    vol = ctx.createGain(),
    noise = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    gain = ctx.createGain(),
    lfo = ctx.createOscillator(),
    depth = ctx.createGain();
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate),
    data = buffer.getChannelData(0);
  for (let j = 0; j < data.length; j++) data[j] = Math.random() * 2 - 1;
  vol.gain.value = gain.gain.value = depth.gain.value = 0;
  tone.type = 'triangle';
  tone.connect(vol).connect(ctx.destination);
  noise.buffer = buffer;
  noise.loop = true;
  filter.type = 'lowpass';
  noise.connect(filter).connect(gain).connect(ctx.destination);
  lfo.connect(depth).connect(gain.gain);
  lfo.start();
  tone.start();
  noise.start();
  audioSys = {
    ctx,
    tone,
    vol,
    gain,
    filter,
    lfo,
    depth
  };
}
$('audio').onclick = async () => {
  try {
    if (!audioSys) soundSetup();
    await audioSys.ctx.resume();
    audioOn = !audioOn;
    toggle('audio', audioOn);
    button('audio', ico(audioOn ? 'audio' : 'mute'));
    audioFrame();
  } catch {
    say('Audio unavailable in this browser');
  }
};
// Use short gain ramps to avoid audible clicks on pause or power loss.

function audioFrame() {
  if (!audioSys) return;
  const {
      ctx,
      tone,
      vol,
      gain,
      filter,
      lfo,
      depth
    } = audioSys,
    t = ctx.currentTime;
  let k = s.id,
    r = k >= 3 ? sqrt(abs(s.power) / [90000, 55000, 360000][k - 3]) : !k ? s.motors.reduce((a, b) => a + b, 0) / 4 : k === 1 ? s.rpm : s.thrust / rated[s.stage - 1];
  let a = audioOn && !pause && !s.done && !$('modal').open && !document.hidden ? sqrt(density(s.y) / 1.225) : 0;
  function set(param, val) {
    param.setTargetAtTime(val, t, .06);
  }
  set(vol.gain, a * r * [.06, .084, 0, .055, .038, .025][k]);
  set(tone.frequency, k === 5 ? 95 + s.vx * 8 : k === 0 ? 90 + r * 331 : 25 + 47 * r);
  set(lfo.frequency, 2 + 11 * r);
  set(gain.gain, a * (r * [.08, .23, .56, .14, .065, .04][k] + .007 * abs(s.wind)));
  set(depth.gain, k === 1 ? .18 * a * r : 0);
  set(filter.frequency, k === 2 ? 580 + 650 * r : 350 + 528 * r);
}
