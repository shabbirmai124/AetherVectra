import { Flight, rad } from "./flight";

// Angular attitude reference, independent of orbit, window shape or zoom.
// Pitch ticks are relative to the body axis, even with the rocket's downward camera.
export function attitudeScale(
  ctx: CanvasRenderingContext2D,
  state: Flight,
  width: number,
  height: number,
) {
  const { bank, pitch } = state.attitude;
  const size = Math.min(1, width / 680, height / 475);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(size, size);
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.font = "bold 14px monospace";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.shadowColor = "#0b2739";
  ctx.shadowBlur = 4;
  ctx.strokeStyle = ctx.fillStyle = "#faffff";
  ctx.save();
  ctx.rotate(-bank);
  const segment = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  for (let n = -90; n <= 90; n += 5) {
    const y = 5 * (pitch / rad - n);
    if (Math.abs(y) > 110) continue;
    const r = n === 0 ? 103 : n % 10 === 0 ? 64 : 36;
    ctx.setLineDash(n < 0 ? [6, 5] : []);
    for (const side of [-1, 1]) {
      segment(side * 19, y, side * r, y);
      if (n % 10 === 0) ctx.fillText(String(n), side * (r + 24), y);
    }
  }
  ctx.restore();
  ctx.strokeStyle = "#ff8d4d";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-47, 0);
  ctx.lineTo(-15, 0);
  ctx.lineTo(-7, 8);
  ctx.lineTo(0, 0);
  ctx.lineTo(7, 8);
  ctx.lineTo(15, 0);
  ctx.lineTo(47, 0);
  ctx.stroke();
  ctx.fillStyle = "#0d1c2fdb";
  ctx.beginPath();
  ctx.roundRect(-127, 126, 254, 32, 7);
  ctx.fill();
  ctx.fillStyle = "#f2f9ff";
  const pitchDeg = Math.round(pitch / rad) || 0;
  const bankDeg = Math.round(bank / rad) || 0;
  ctx.fillText("PITCH " + pitchDeg + "°   BANK " + bankDeg + "°", 0, 142);
  ctx.restore();
}

export function pilotDisplay(canvas: HTMLCanvasElement, s: Flight, visible: boolean) {
  canvas.hidden = !visible;
  if (!visible) return;
  const width = canvas.clientWidth,
    height = canvas.clientHeight;
  if (!width || !height) return;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(width * scale),
    h = Math.round(height * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  attitudeScale(ctx, s, width, height);
}
