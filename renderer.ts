// Shared sky and lighting. The software path projects the same Three.js mesh data
// into a depth buffer on machines that cannot create a WebGL 2 context.
import * as T from "three";
import { buildOutdoorEnvironment } from "./effects";
import { clamp, smooth } from "./flight";
export const sun = new T.Vector3(0.85, 1.1, -0.47).normalize();
const fogColor = new T.Color(0xb7d5e5);
const size = 256;
function detectSoftwareGl() {
  try {
    const probe = document.createElement("canvas").getContext("webgl2");
    if (!probe) return true;
    const ext = probe.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param) ?? "");
    probe.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}
function clouds() {
  const map = new Uint8Array(size * size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      let f = 0,
        w = 0.56;
      for (let k = 5; k <= 160; k *= 2) {
        const x = (k * i) / size,
          z = (k * j) / size;
        const a = (u: number, v: number) => {
          const hash =
            Math.sin(((Math.floor(u) % k) + 20) * 3197 + ((Math.floor(v) % k) + 20) * 197.7) * 43758.54;
          return hash - Math.floor(hash);
        };
        const u = smooth(0, 1, x % 1),
          v = smooth(0, 1, z % 1);
        f +=
          w *
          ((a(x, z) * (1 - u) + a(x + 1, z) * u) * (1 - v) +
            (a(x, z + 1) * (1 - u) + a(x + 1, z + 1) * u) * v);
        w *= 0.52;
      }
      map[j * size + i] = 255 * smooth(0.43, 0.76, f);
    }
  return map;
}
class Sky {
  canvas = document.createElement("canvas");
  ctx = this.canvas.getContext("2d")!;
  map = clouds();
  last = "";
  constructor(view: HTMLCanvasElement) {
    this.canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:-3;pointer-events:none";
    view.before(this.canvas);
  }
  draw(camera: T.PerspectiveCamera) {
    const h = camera.position.y,
      space = smooth(6000, 43000, h);
    const c = this.canvas,
      m = camera.matrixWorld.elements;
    const key = [...m.slice(0, 11), camera.aspect, camera.fov, space, Math.round(h / 75)]
      .map((v) => v.toFixed(4))
      .join();
    if (key === this.last) return;
    this.last = key;
    c.width = Math.min(880, Math.ceil(540 * camera.aspect));
    c.height = Math.round(c.width / camera.aspect);
    const im = this.ctx.createImageData(c.width, c.height),
      out = im.data;
    const scale = (2 * Math.tan((camera.fov * Math.PI) / 360)) / c.height;
    let i = 0;
    for (let j = 0; j < c.height; j++)
      for (let k = 0; k < c.width; k++) {
        const u = (k - c.width / 2) * scale,
          v = (c.height / 2 - j) * scale,
          d = 1 / Math.sqrt(1 + u * u + v * v);
        const x = (m[0] * u + m[4] * v - m[8]) * d,
          y = (m[1] * u + m[5] * v - m[9]) * d,
          z = (m[2] * u + m[6] * v - m[10]) * d;
        const a = y + space * Math.sqrt(Math.max(0, (2 * h) / 6371000));
        const light = clamp(x * sun.x + y * sun.y + z * sun.z);
        const glow = 68 * light ** 10 + 185 * light ** 480 + (light > 0.99982 ? 220 : 0);
        const b = Math.exp(-Math.max(0, y) * 5.0);
        const warm = b * light ** 3 * 24;
        const w = 77 / (0.026 + Math.abs(y));
        const cloud = this.map[((Math.floor(z * w) & 255) << 8) + (Math.floor(x * w) & 255)] / 255;
        const f = cloud * smooth(0.02, 0.18, Math.abs(y)) * (1 - 0.68 * smooth(2200, 4500, h));
        const land = smooth(-0.006, 0.036, -a),
          line = Math.exp(-Math.abs(a) * 52);
        const star =
          a > 0 && Math.sin((x * 4321 + z * 1234) * 19) * Math.cos(y * 9213) > 0.998 ? 165 : 0;
        const base = (1 - space) * (1 - f),
          mist = (1 - space) * f * 248 + glow + space * star;
        out[i++] = (20 + 190 * b) * base + mist + warm + space * (2 + 105 * line + land * (24 + 148 * cloud));
        out[i++] = (92 + 138 * b) * base + mist + warm * 0.62 + space * (6 + 152 * line + land * (72 + 116 * cloud));
        out[i++] = (168 + 80 * b) * base + mist + warm * 0.2 + space * (17 + 205 * line + land * (108 + 105 * cloud));
        out[i++] = 255;
      }
    this.ctx.putImageData(im, 0, 0);
  }
}
type Vertex = {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  q: number;
  r: number;
  g: number;
  b: number;
  u: number;
  v: number;
};
const vertex = (): Vertex => ({ x: 0, y: 0, z: 0, sx: 0, sy: 0, q: 0, r: 0, g: 0, b: 0, u: 0, v: 0 });
const srgb = (x: number) => 255 * Math.sqrt(Math.max(0, x));
class Software {
  ctx: CanvasRenderingContext2D;
  frame: ImageData;
  depth = new Float32Array(0);
  vertices: Vertex[] = [];
  width = 0;
  height = 0;
  zoom = 0;
  near = 0;
  view = new T.Matrix4();
  frustum = new T.Frustum();
  normal = new T.Matrix3();
  matrix = new T.Matrix4();
  tex?: Uint8ClampedArray;
  texSize = 0;
  texW = 0;
  texH = 0;
  opacity = 1;
  depthBiasScale = 0;
  depthWrite = true;
  fogDensity = 0.00022;
  fogCol = fogColor.clone();
  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.frame = this.ctx.createImageData(1, 1);
  }
  resize(w: number, h: number) {
    const ratio = Math.min(1.2, Math.sqrt(920000 / Math.max(1, w * h)));
    this.canvas.width = this.width = Math.max(1, Math.round(w * ratio));
    this.canvas.height = this.height = Math.max(1, Math.round(h * ratio));
    this.frame = this.ctx.createImageData(this.width, this.height);
    this.depth = new Float32Array(this.width * this.height);
  }
  draw(scene: T.Scene, camera: T.PerspectiveCamera) {
    this.zoom = camera.projectionMatrix.elements[5] * this.height * 0.5;
    this.near = camera.near;
    this.view.copy(camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(camera.projectionMatrix, this.view),
    );
    this.frame.data.fill(0);
    this.depth.fill(0);
    if (scene.fog instanceof T.FogExp2) {
      this.fogDensity = scene.fog.density;
      this.fogCol.copy(scene.fog.color);
    } else {
      this.fogDensity = 0;
    }
    const alpha: T.Mesh[] = [];
    scene.traverseVisible((o) => {
      if (!(o instanceof T.Mesh) || !this.frustum.intersectsObject(o)) return;
      if (o.material.transparent) alpha.push(o);
      else this.mesh(o);
    });
    for (const o of alpha.sort((a, b) => a.renderOrder - b.renderOrder)) this.mesh(o);
    this.ctx.putImageData(this.frame, 0, 0);
  }
  project(a: Vertex) {
    a.q = 1 / a.z;
    a.sx = this.width * 0.5 + a.x * this.zoom * a.q;
    a.sy = this.height * 0.5 - a.y * this.zoom * a.q;
  }
  mesh(o: T.Mesh) {
    const g = o.geometry,
      mat = o.material as T.MeshStandardMaterial;
    const { position: p, normal: n, color: c, uv } = g.attributes;
    const m = this.matrix.multiplyMatrices(this.view, o.matrixWorld).elements;
    const N = this.normal.getNormalMatrix(o.matrixWorld).elements;
    const lit = !!mat.isMeshStandardMaterial;
    this.tex = uv ? mat.userData.pixels : undefined;
    this.texSize = mat.userData.side ?? 0;
    this.texW = mat.userData.w ?? this.texSize;
    this.texH = mat.userData.h ?? this.texSize;
    this.opacity = mat.opacity;
    this.depthWrite = mat.depthWrite !== false;
    // Scale relative to reciprocal depth (rawQ * rawQ) so polygonOffset stays constant in world metres at all distances.
    this.depthBiasScale = mat.polygonOffset ? -mat.polygonOffsetFactor * 0.04 : 0;
    const V = this.vertices;
    const shiny = lit ? (1 - mat.roughness) ** 2 : 0;
    const view = this.view.elements;
    const half = sun
      .clone()
      .add(new T.Vector3(view[2], view[6], view[10]))
      .normalize();
    for (let i = 0; i < p.count; i++) {
      const a = V[i] ?? (V[i] = vertex()),
        x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      a.x = m[0] * x + m[4] * y + m[8] * z + m[12];
      a.y = m[1] * x + m[5] * y + m[9] * z + m[13];
      a.z = -(m[2] * x + m[6] * y + m[10] * z + m[14]);
      if (a.z >= this.near) this.project(a);
      let l = 1,
        s = 0;
      if (lit && n) {
        const X = n.getX(i),
          Y = n.getY(i),
          Z = n.getZ(i);
        let nx = N[0] * X + N[3] * Y + N[6] * Z,
          ny = N[1] * X + N[4] * Y + N[7] * Z,
          nz = N[2] * X + N[5] * Y + N[8] * Z;
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz || 1);
        nx *= inv;
        ny *= inv;
        nz *= inv;
        l = 0.39 + 0.2 * ny + 0.78 * Math.max(0, nx * sun.x + ny * sun.y + nz * sun.z);
        s =
          shiny *
          (Math.max(0, nx * half.x + ny * half.y + nz * half.z) ** 32 + 0.14 * Math.max(0, ny) ** 4);
      }
      const fog = mat.fog && this.fogDensity > 0 ? 1 - Math.exp(-Math.max(0, a.z) * this.fogDensity) : 0;
      const b = l * (1 - fog);
      a.r = srgb((c ? c.getX(i) : mat.color.r) * b + s + fog * this.fogCol.r);
      a.g = srgb((c ? c.getY(i) : mat.color.g) * b + s + fog * this.fogCol.g);
      a.b = srgb((c ? c.getZ(i) : mat.color.b) * b + s + fog * this.fogCol.b);
      if (this.tex) {
        a.u = uv.getX(i);
        a.v = 1 - uv.getY(i);
      }
    }
    const idx = g.index?.array;
    for (let i = 0; i < (idx?.length ?? p.count); i += 3) {
      const a = V[idx ? idx[i] : i],
        b = V[idx ? idx[i + 1] : i + 1],
        c = V[idx ? idx[i + 2] : i + 2];
      if (a.z >= this.near && b.z >= this.near && c.z >= this.near) this.face(a, b, c);
      else if (a.z >= this.near || b.z >= this.near || c.z >= this.near) {
        const poly: Vertex[] = [];
        let last = c;
        for (const cur of [a, b, c]) {
          if (cur.z >= this.near !== last.z >= this.near) {
            const dz = cur.z - last.z;
            if (Math.abs(dz) > 1e-6) {
              const w = vertex(),
                t = (this.near - last.z) / dz;
              for (const k of ["x", "y", "r", "g", "b", "u", "v"] as const)
                w[k] = last[k] + (cur[k] - last[k]) * t;
              w.z = this.near;
              this.project(w);
              poly.push(w);
            }
          }
          if (cur.z >= this.near) poly.push(cur);
          last = cur;
        }
        for (let j = 2; j < poly.length; j++) this.face(poly[0], poly[j - 1], poly[j]);
      }
    }
  }
  // Incremental barycentric coordinates. Reciprocal depth keeps ground markings in perspective.
  face(a: Vertex, b: Vertex, c: Vertex) {
    const W = this.width,
      H = this.height,
      ax = a.sx,
      ay = a.sy,
      bx = b.sx,
      by = b.sy,
      cx = c.sx,
      cy = c.sy;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
      x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
      y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy)));
    if (x1 < x0 || y1 < y0) return;
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(det) < 0.0001) return;
    const dx = (by - cy) / det,
      dy = (cx - bx) / det,
      ex = (cy - ay) / det,
      ey = (ax - cx) / det;
    const out = this.frame.data,
      depth = this.depth,
      tex = this.tex,
      texW = this.texW,
      texH = this.texH,
      t = this.opacity,
      biasScale = this.depthBiasScale,
      writeDepth = this.depthWrite;
    for (let y = y0; y <= y1; y++) {
      // Restrict each scanline to the triangle interior before touching pixels.
      let start = x0,
        end = x1;
      if (x1 - x0 > 30) {
        const l0 = dx * -cx + dy * (y - cy),
          m0 = ex * -cx + ey * (y - cy);
        if (dx > 0) start = Math.max(start, Math.floor(-l0 / dx));
        else if (dx < 0) end = Math.min(end, Math.ceil(-l0 / dx));
        if (ex > 0) start = Math.max(start, Math.floor(-m0 / ex));
        else if (ex < 0) end = Math.min(end, Math.ceil(-m0 / ex));
        if (dx + ex < 0) start = Math.max(start, Math.floor((1 - l0 - m0) / (dx + ex)));
        else if (dx + ex > 0) end = Math.min(end, Math.ceil((1 - l0 - m0) / (dx + ex)));
      }
      let l = dx * (start - cx) + dy * (y - cy),
        m = ex * (start - cx) + ey * (y - cy);
      for (let x = start; x <= end; x++, l += dx, m += ex) {
        const n = 1 - l - m;
        if (l < -0.000001 || m < -0.000001 || n < -0.000001) continue;
        const rawQ = l * a.q + m * b.q + n * c.q,
          q = rawQ + biasScale * rawQ * rawQ,
          i = y * W + x;
        if (q <= depth[i]) continue;
        let r = a.r * l + b.r * m + c.r * n,
          g = a.g * l + b.g * m + c.g * n,
          bl = a.b * l + b.b * m + c.b * n;
        if (tex) {
          const u = clamp((l * a.u * a.q + m * b.u * b.q + n * c.u * c.q) / rawQ, 0, 0.999999);
          const v = clamp((l * a.v * a.q + m * b.v * b.q + n * c.v * c.q) / rawQ, 0, 0.999999);
          const idx = 4 * (((u * texW) | 0) + ((v * texH) | 0) * texW);
          r *= tex[idx] / 255;
          g *= tex[idx + 1] / 255;
          bl *= tex[idx + 2] / 255;
        }
        const j = i * 4;
        if (t < 1) {
          const dstA = out[j + 3] / 255;
          const outA = t + dstA * (1 - t);
          if (outA > 0) {
            r = (r * t + out[j] * dstA * (1 - t)) / outA;
            g = (g * t + out[j + 1] * dstA * (1 - t)) / outA;
            bl = (bl * t + out[j + 2] * dstA * (1 - t)) / outA;
          }
          out[j] = r;
          out[j + 1] = g;
          out[j + 2] = bl;
          out[j + 3] = Math.round(outA * 255);
          if (writeDepth && t > 0.95) depth[i] = q;
        } else {
          if (writeDepth) depth[i] = q;
          out[j] = r;
          out[j + 1] = g;
          out[j + 2] = bl;
          out[j + 3] = 255;
        }
      }
    }
  }
}
export class Renderer {
  gpu?: T.WebGLRenderer;
  cpu?: Software;
  sky?: Sky;
  key = "";
  isSoftwareGl = true;
  envReady = false;
  constructor(public canvas: HTMLCanvasElement) {
    this.isSoftwareGl = detectSoftwareGl();
    const context = canvas.getContext("webgl2", {
      antialias: !this.isSoftwareGl,
      alpha: false,
      depth: true,
      powerPreference: "high-performance",
    });
    if (context) {
      try {
        this.gpu = new T.WebGLRenderer({
          canvas,
          context,
          antialias: !this.isSoftwareGl,
          alpha: false,
        });
        this.gpu.outputColorSpace = T.SRGBColorSpace;
        this.gpu.toneMapping = T.ACESFilmicToneMapping;
        this.gpu.toneMappingExposure = 1.08;
        this.gpu.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(devicePixelRatio, 2));
        this.gpu.shadowMap.enabled = !this.isSoftwareGl;
        this.gpu.shadowMap.type = T.PCFSoftShadowMap;
      } catch {
        this.gpu = undefined;
      }
    }
    if (!this.gpu) {
      this.sky = new Sky(canvas);
      this.cpu = new Software(canvas);
    }
  }
  maxAnisotropy() {
    return this.gpu ? Math.min(8, this.gpu.capabilities.getMaxAnisotropy()) : 1;
  }
  ensureEnv(scene: T.Scene) {
    if (!this.gpu || this.envReady) return;
    this.envReady = true;
    try {
      scene.environment = buildOutdoorEnvironment(this.gpu, sun);
    } catch {
      // Keep rendering cleanly without IBL if PMREM fails on a constrained GPU driver.
    }
  }
  afterDraw(cb: () => void, schedule: (fn: () => void, ms: number) => number): void {
    if (!this.gpu || !this.isSoftwareGl) {
      schedule(cb, 0);
      return;
    }
    const gl = this.gpu.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      schedule(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        schedule(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        schedule(cb, 80);
      }
    };
    schedule(poll, 5);
  }
  render(scene: T.Scene, camera: T.PerspectiveCamera) {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.ensureEnv(scene);
    if (this.key !== w + "x" + h) {
      this.key = w + "x" + h;
      this.gpu?.setSize(w, h, false);
      this.cpu?.resize(w, h);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (this.gpu) {
      this.gpu.render(scene, camera);
    } else {
      this.sky?.draw(camera);
      scene.updateMatrixWorld();
      this.cpu!.draw(scene, camera);
    }
  }
}
