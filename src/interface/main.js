'use strict';

// Schedule the canvas independently of the simulation clock. The accumulator
// carries sub-step time to the next frame. Do not catch up after tab suspension.
let lastDraw = 0, previousScene = '';
// Redraw stationary scenes only when the view or the vehicle changes.
function drawIfChanged() {
  const scene = [s.id, s.t, s.done, spatial, yaw, elevation, forces].join('/');
  if (scene === previousScene) return;
  render(s, forces);
  previousScene = scene;
}

function frame(t) {
  const elapsed = prev ? clip((t - prev) * .001, 0, .35) : 0;
  prev = t;
  gamepad();
  if (!pause && !$('modal').open && !document.hidden && !s.done) {
    acc += (prev ? elapsed : 0) * Number($('speed').value);
    while (acc >= DT && !s.done) {
      tick();
      acc -= DT;
    }
  }
  if (t - lastDraw >= 30 || s.done && !afterImpact) {
    if (historyDirty) drawHistory();
    update();
    if (!document.hidden && !$('modal').open) drawIfChanged();
    audioFrame();
    lastDraw = t;
  }
  requestAnimationFrame(frame);
}

// Index the embedded source files before the first flight.
window.addEventListener('DOMContentLoaded', () => {
  rememberSource();
  document.querySelectorAll('[data-i]').forEach(el => el.outerHTML = ico(el.dataset.i));
  window.addEventListener('resize', resize);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(canvas);
  resize();
  reset(0);
  requestAnimationFrame(frame);
}, {
  once: true
});
