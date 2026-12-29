// Atmospheric GLSL shaders, realistic animated water, reentry plasma sheath,
// Mach shock-diamond rocket plumes, and pooled exhaust/smoke/downwash particles.
import * as T from "three";
import { clamp, floor, smooth } from "./flight";

const _vA = new T.Vector3();
const _vB = new T.Vector3();
const _vC = new T.Vector3();
const _qA = new T.Quaternion();

/** Procedural outdoor alpine sky/sun/ground environment map for realistic PBR reflections. */
export function buildOutdoorEnvironment(gpu: T.WebGLRenderer, sunDir: T.Vector3): T.Texture {
  const envScene = new T.Scene();
  const domeMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      uSun: { value: sunDir.clone().normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float up = clamp(d.y, 0.0, 1.0);
        float down = clamp(-d.y, 0.0, 1.0);
        vec3 zenith = vec3(0.11, 0.34, 0.72);
        vec3 horizon = vec3(0.76, 0.86, 0.94);
        vec3 ground = vec3(0.24, 0.28, 0.22);
        vec3 col = mix(horizon, zenith, pow(up, 0.55));
        col = mix(col, ground, smoothstep(0.0, 0.28, down));
        float sunDot = max(dot(d, uSun), 0.0);
        // Bright solar softbox lobe for crisp metallic highlights on stainless steel & glass
        col += vec3(1.0, 0.94, 0.82) * (pow(sunDot, 22.0) * 1.4 + pow(sunDot, 160.0) * 4.5);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new T.Mesh(new T.SphereGeometry(20, 32, 20), domeMat));
  // Subtle bright cloud bounce panels overhead so horizontal surfaces get crisp specular contrast
  const bounceMat = new T.MeshBasicMaterial({ color: 0xf6f9ff });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    const p = new T.Mesh(new T.PlaneGeometry(10, 4), bounceMat);
    p.position.set(Math.cos(a) * 11, 9, Math.sin(a) * 11);
    p.lookAt(0, 0, 0);
    envScene.add(p);
  }
  const pmrem = new T.PMREMGenerator(gpu);
  const envTex = pmrem.fromScene(envScene, 0.035).texture;
  pmrem.dispose();
  domeMat.dispose();
  bounceMat.dispose();
  return envTex;
}

/** GPU Rayleigh + Mie atmospheric sky dome with drifting volumetric FBM clouds, stars, moon, and space limb. */
export class AtmosphericSkyDome {
  mesh: T.Mesh;
  mat: T.ShaderMaterial;
  constructor(sunDir: T.Vector3) {
    this.mat = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
      uniforms: {
        uSun: { value: sunDir.clone().normalize() },
        uTime: { value: 0 },
        uSpace: { value: 0 },
        uCamAlt: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position.z = gl_Position.w * 0.99999;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun;
        uniform float uTime;
        uniform float uSpace;
        uniform float uCamAlt;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.56);
          return fract(p.x * p.y);
        }

        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.52;
          mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 5; i++) {
            v += a * vnoise(p);
            p = m * p * 2.03 + vec2(17.1, 9.2);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float y = dir.y;
          float sunCos = max(dot(dir, uSun), 0.0);

          // Rayleigh sky gradient (crisp alpine daylight)
          vec3 zenithCol = vec3(0.06, 0.25, 0.62);
          vec3 midCol = vec3(0.24, 0.52, 0.84);
          vec3 horizonCol = vec3(0.74, 0.86, 0.94);
          float hCurve = exp(-max(y, 0.0) * 4.4);
          vec3 sky = mix(midCol, zenithCol, smoothstep(0.08, 0.72, max(y, 0.0)));
          sky = mix(sky, horizonCol, hCurve * 0.92);

          // Mie forward scattering haze + warm golden solar halo
          vec3 warmSun = vec3(1.0, 0.88, 0.68);
          sky += warmSun * (0.24 * pow(sunCos, 6.0) * (0.35 + 0.65 * hCurve));
          sky += vec3(1.0, 0.95, 0.86) * (0.75 * pow(sunCos, 96.0));
          // Crisp solar disc
          float disc = smoothstep(0.99945, 0.99982, sunCos);
          sky += vec3(2.8, 2.55, 2.15) * disc;

          // Subtle opposite-horizon alpine blue-gray band below horizon
          if (y < 0.0) {
            vec3 groundFade = mix(horizonCol, vec3(0.28, 0.42, 0.52), smoothstep(0.0, -0.35, y));
            sky = mix(sky, groundFade, smoothstep(0.0, -0.05, y));
          }

          // Layered drifting procedural cumulus & high cirrus clouds
          if (y > 0.015 && uSpace < 0.95) {
            vec2 uvCumulus = dir.xz / (y + 0.14) * 1.45 + vec2(uTime * 0.014, uTime * 0.005);
            float n1 = fbm(uvCumulus);
            float n2 = fbm(uvCumulus * 2.1 + vec2(-uTime * 0.008, 3.1));
            float density = smoothstep(0.47, 0.78, n1 * 0.75 + n2 * 0.25);
            // Sunward bright edge shading
            vec2 sunOff = normalize(uSun.xz + 0.001) * 0.12;
            float nLit = fbm(uvCumulus + sunOff);
            float light = clamp(1.12 - (nLit - n1) * 2.8, 0.42, 1.25);
            vec3 cloudCol = mix(vec3(0.68, 0.78, 0.89), vec3(1.02, 0.99, 0.95), clamp(light * 0.7 + sunCos * 0.3, 0.0, 1.0));
            // Fade clouds smoothly near the horizon and above cloud deck
            float mask = smoothstep(0.015, 0.18, y) * (1.0 - smoothstep(2600.0, 9500.0, uCamAlt));
            sky = mix(sky, cloudCol, density * mask * 0.86);

            // Delicate high cirrus wisps
            vec2 uvCirrus = dir.xz / (y + 0.08) * 3.1 + vec2(uTime * 0.009, -uTime * 0.003);
            float cir = smoothstep(0.62, 0.88, fbm(uvCirrus * vec2(1.8, 0.65)));
            sky = mix(sky, vec3(0.95, 0.97, 1.0), cir * smoothstep(0.05, 0.25, y) * (1.0 - uSpace) * 0.28);
          }

          // Smooth high-altitude transition into deep space + Earth limb + stars
          if (uSpace > 0.001) {
            float dip = sqrt(max(0.0, (2.0 * max(uCamAlt, 0.0)) / 6371000.0));
            float elev = y + uSpace * dip * 0.95;
            vec3 spaceCol = vec3(0.006, 0.012, 0.028);

            // Twinkling stars above horizon
            vec2 starCell = floor(dir.xz / max(0.08, abs(dir.y) + 0.12) * 140.0 + dir.y * 90.0);
            float sh = hash21(starCell + vec2(floor(dir.y * 23.0), 0.0));
            if (elev > 0.02 && sh > 0.9955) {
              float tw = 0.65 + 0.35 * sin(uTime * 3.2 + sh * 180.0);
              float bright = (sh - 0.9955) / 0.0045;
              spaceCol += vec3(0.86, 0.92, 1.0) * bright * tw * 1.4;
            }

            // Luminous blue atmospheric limb hugging Earth's curvature
            float limb = exp(-abs(elev) * 28.0);
            spaceCol += vec3(0.18, 0.52, 0.98) * limb * 1.15;
            float innerGlow = exp(-abs(elev - 0.015) * 65.0);
            spaceCol += vec3(0.55, 0.82, 1.0) * innerGlow * 0.55;

            // Curved sunlit Earth disc below the limb
            if (elev < 0.0) {
              vec2 earthUv = dir.xz / max(0.15, -elev + 0.12) * 1.2 + vec2(uTime * 0.004, 0.0);
              float ec = smoothstep(0.45, 0.78, fbm(earthUv * 2.2));
              vec3 earthBase = mix(vec3(0.04, 0.19, 0.44), vec3(0.85, 0.9, 0.95), ec * 0.72);
              spaceCol = mix(spaceCol, earthBase, smoothstep(0.0, -0.04, elev));
            }
            // Keep crisp solar disc in space
            spaceCol += vec3(3.0, 2.8, 2.4) * disc;
            sky = mix(sky, spaceCol, uSpace);
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    this.mesh = new T.Mesh(new T.SphereGeometry(12000, 48, 32), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -100;
  }

  update(camera: T.PerspectiveCamera, time: number, altitude: number) {
    this.mesh.position.copy(camera.position);
    const scale = Math.max(1, camera.far * 0.65 / 12000);
    this.mesh.scale.setScalar(scale);
    this.mat.uniforms.uTime.value = time;
    this.mat.uniforms.uCamAlt.value = Math.max(0, altitude);
    this.mat.uniforms.uSpace.value = smooth(6000, 42000, altitude);
  }
}

/** Extend a PBR MeshStandardMaterial with animated alpine lake ripples & crisp Fresnel sky sheen. */
export function enhanceWaterMaterial(mat: T.MeshStandardMaterial, sunDir: T.Vector3) {
  const uniforms = {
    uTime: { value: 0 },
    uSun: { value: sunDir.clone().normalize() },
  };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uSun = uniforms.uSun;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        varying vec3 vWaterWorld;
      `,
      )
      .replace(
        "#include <worldpos_vertex>",
        /* glsl */ `
        #include <worldpos_vertex>
        vWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform vec3 uSun;
        varying vec3 vWaterWorld;
      `,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `
        #include <color_fragment>
        vec2 wp = vWaterWorld.xz;
        float w1 = sin(wp.x * 0.085 + uTime * 1.1 + sin(wp.y * 0.05) * 1.5);
        float w2 = cos(wp.y * 0.12 - uTime * 0.85 + cos(wp.x * 0.07) * 1.2);
        float w3 = sin((wp.x + wp.y) * 0.21 + uTime * 1.65);
        float ripple = (w1 + w2 + w3) * 0.333;
        // Subtle alpine turquoise-to-deep-cobalt tint + sky Fresnel reflection
        vec3 deepCol = vec3(0.06, 0.24, 0.38);
        vec3 shallowCol = vec3(0.16, 0.48, 0.56);
        diffuseColor.rgb = mix(deepCol, shallowCol, clamp(ripple * 0.25 + 0.5, 0.0, 1.0));
      `,
      )
      .replace(
        "#include <dithering_fragment>",
        /* glsl */ `
        vec3 viewD = normalize(cameraPosition - vWaterWorld);
        vec2 p = vWaterWorld.xz;
        vec3 wN = normalize(vec3(
          cos(p.x * 0.11 + uTime * 1.1) * 0.045 + sin(p.y * 0.23 - uTime * 1.5) * 0.025,
          1.0,
          sin(p.y * 0.13 - uTime * 0.9) * 0.045 + cos(p.x * 0.19 + uTime * 1.3) * 0.025
        ));
        float fres = pow(1.0 - max(dot(viewD, wN), 0.0), 4.0);
        vec3 skyRefl = vec3(0.56, 0.78, 0.94);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, skyRefl, fres * 0.52);
        vec3 halfV = normalize(uSun + viewD);
        float spec = pow(max(dot(wN, halfV), 0.0), 220.0);
        gl_FragColor.rgb += vec3(1.0, 0.93, 0.78) * spec * 1.4;
        #include <dithering_fragment>
      `,
      );
  };
  return (time: number) => {
    uniforms.uTime.value = time;
  };
}

/** Volumetric animated plasma bow-shock shader for Starship atmospheric reentry. */
export function createPlasmaMaterial(): T.ShaderMaterial {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uHeat: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNorm;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNorm = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHeat;
      varying vec2 vUv;
      varying vec3 vNorm;
      varying vec3 vView;
      void main() {
        float streak = sin(vUv.x * 38.0 + uTime * 18.0) * 0.5 + 0.5;
        float streak2 = cos(vUv.x * 19.0 - uTime * 27.0 + vUv.y * 10.0) * 0.5 + 0.5;
        float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        float tail = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
        float fres = pow(1.0 - abs(dot(vNorm, vView)), 1.6);
        vec3 core = mix(vec3(1.0, 0.32, 0.08), vec3(1.0, 0.88, 0.52), streak * 0.65 + vUv.y * 0.35);
        vec3 violet = vec3(0.85, 0.25, 0.95);
        vec3 col = mix(core, violet, (1.0 - tail) * 0.32 * streak2);
        float alpha = uHeat * edge * (0.35 + 0.45 * fres) * (0.55 + 0.45 * (streak * 0.6 + streak2 * 0.4));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
      }
    `,
  });
}

/** Mach shock-diamond rocket exhaust shader (realistic incandescent supersonic plume). */
export function createPlumeShader(colorOuter: number, colorCore: number): T.ShaderMaterial {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uThrottle: { value: 1 },
      uOuter: { value: new T.Color(colorOuter) },
      uCore: { value: new T.Color(colorCore) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uThrottle;
      uniform vec3 uOuter;
      uniform vec3 uCore;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vView;
      void main() {
        // vUv.y = 1 near nozzle, 0 at tail tip
        float along = vUv.y;
        float rim = pow(abs(dot(vNormalV, vView)), 0.75);
        float flicker = 0.85 + 0.15 * sin(uTime * 95.0 + along * 28.0);
        float diamonds = pow(max(0.0, sin((1.0 - along) * 26.0 - uTime * 22.0)), 6.0) * smoothstep(0.05, 0.9, along);
        vec3 col = mix(uOuter, uCore, clamp(along * 0.72 + diamonds * 0.85, 0.0, 1.0));
        float alpha = rim * smoothstep(0.0, 0.82, along) * (0.45 + 0.55 * flicker) * clamp(uThrottle, 0.0, 1.2);
        gl_FragColor = vec4(col * (1.2 + diamonds * 0.8), clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}

interface Puff {
  active: boolean;
  pos: T.Vector3;
  vel: T.Vector3;
  age: number;
  life: number;
  size0: number;
  size1: number;
  opacity: number;
  color: T.Color;
}

/** Pooled billboarded particle emitter for rocket smoke/steam, rotor dust wash, and high-alt contrails. */
export class ParticleFX {
  points: T.Points;
  private puffs: Puff[] = [];
  private cursor = 0;
  private posArr: Float32Array;
  private sizeArr: Float32Array;
  private alphaArr: Float32Array;
  private colArr: Float32Array;
  private geo: T.BufferGeometry;
  private mat: T.ShaderMaterial;
  private lastEmit = 0;

  constructor(private maxCount: number, texture: T.CanvasTexture) {
    this.posArr = new Float32Array(maxCount * 3);
    this.sizeArr = new Float32Array(maxCount);
    this.alphaArr = new Float32Array(maxCount);
    this.colArr = new Float32Array(maxCount * 3);

    for (let i = 0; i < maxCount; i++) {
      this.puffs.push({
        active: false,
        pos: new T.Vector3(),
        vel: new T.Vector3(),
        age: 0,
        life: 1,
        size0: 1,
        size1: 2,
        opacity: 0,
        color: new T.Color(1, 1, 1),
      });
    }

    this.geo = new T.BufferGeometry();
    this.geo.setAttribute("position", new T.BufferAttribute(this.posArr, 3));
    this.geo.setAttribute("aSize", new T.BufferAttribute(this.sizeArr, 1));
    this.geo.setAttribute("aAlpha", new T.BufferAttribute(this.alphaArr, 1));
    this.geo.setAttribute("aColor", new T.BufferAttribute(this.colArr, 3));

    this.mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMap: { value: texture },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aAlpha;
        attribute vec3 aColor;
        varying float vAlpha;
        varying vec3 vColor;
        uniform float uPixelRatio;
        void main() {
          vAlpha = aAlpha;
          vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * uPixelRatio * (460.0 / max(1.0, -mv.z)), 1.0, 260.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float a = tex.a * vAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vColor * tex.rgb, a);
        }
      `,
    });

    this.points = new T.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }

  clear() {
    for (let i = 0; i < this.maxCount; i++) {
      this.puffs[i].active = false;
      this.alphaArr[i] = 0;
    }
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.lastEmit = 0;
  }

  emit(
    pos: T.Vector3,
    vel: T.Vector3,
    life: number,
    size0: number,
    size1: number,
    opacity: number,
    hex: number,
  ) {
    const p = this.puffs[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxCount;
    p.active = true;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.age = 0;
    p.life = life;
    p.size0 = size0;
    p.size1 = size1;
    p.opacity = opacity;
    p.color.setHex(hex);
  }

  updateFromFlight(
    simTime: number,
    vehicleId: number,
    pos: T.Vector3,
    quat: T.Quaternion,
    vel: T.Vector3,
    wind: T.Vector3,
    altitude: number,
    thrustLen: number,
    throttle: number,
    stage: number,
    rpm: number,
    airspeed: number,
    dtSec: number,
  ) {
    const step = clamp(dtSec, 0, 0.08);
    if (simTime < this.lastEmit - 0.1) this.clear();

    // Emit vehicle-appropriate exhaust / deluge steam / contrail / rotor downwash
    if (simTime - this.lastEmit >= 0.025 && step > 0) {
      this.lastEmit = simTime;
      const isRocket = vehicleId === 2;
      const isStar = vehicleId === 6;

      if ((isRocket || isStar) && thrustLen > 500) {
        const nozzleOffset = isStar ? (stage ? -14.5 : -33.5) : stage ? -7.2 : -12.5;
        _vA.set(0, nozzleOffset, 0).applyQuaternion(quat).add(pos);
        const exhaustDir = _vB.set(0, -1, 0).applyQuaternion(quat);
        const spread = isStar ? 4.8 : 2.6;
        const speed = (isStar ? 38 : 24) * clamp(throttle, 0.3, 1.1);
        const groundY = floor(_vA.x, _vA.z);
        const nearPad = _vA.y - groundY < (isStar ? 22 : 12);
        const vx = (Math.random() - 0.5) * spread;
        const vz = (Math.random() - 0.5) * spread;
        if (nearPad) {
          // Horizontal deluge steam cloud rolling across apron
          const ang = Math.random() * Math.PI * 2;
          const out = (isStar ? 26 : 16) + Math.random() * 14;
          _vC.set(Math.cos(ang) * out, 2.5 + Math.random() * 6, Math.sin(ang) * out);
          _vA.y = Math.max(_vA.y, groundY + 1.2);
          this.emit(_vA, _vC, 2.4 + Math.random() * 1.4, isStar ? 6.5 : 3.4, isStar ? 28 : 14, 0.52, 0xf2f5f8);
        } else {
          // Dense rocket exhaust smoke trail
          _vC.copy(exhaustDir).multiplyScalar(speed).addScaledVector(wind, 0.8);
          _vC.x += vx;
          _vC.z += vz;
          this.emit(_vA, _vC, 1.9 + Math.random() * 1.1, isStar ? 4.2 : 2.0, isStar ? 18 : 9, 0.42, 0xe8edf2);
        }
      } else if (vehicleId === 1 && altitude < 10 && rpm > 0.45) {
        // Subtle helicopter rotor downwash dust ring near pad
        const ang = Math.random() * Math.PI * 2;
        const r = 3.2 + Math.random() * 3.0;
        _vA.set(pos.x + Math.cos(ang) * r, floor(pos.x, pos.z) + 0.35, pos.z + Math.sin(ang) * r);
        _vC.set(Math.cos(ang) * 7.5, 1.2 + Math.random() * 1.4, Math.sin(ang) * 7.5);
        this.emit(_vA, _vC, 0.9 + Math.random() * 0.5, 1.1, 4.2, 0.22, 0xd8d3c8);
      } else if ((vehicleId === 3 || vehicleId === 5) && airspeed > 26 && altitude > 8) {
        // Subtle wingtip condensation contrails
        const wingSpan = vehicleId === 5 ? 10.6 : 4.7;
        for (const side of [-1, 1]) {
          _vA.set(side * wingSpan, vehicleId === 5 ? 3.1 : 0.1, 0.6).applyQuaternion(quat).add(pos);
          _vC.copy(wind).multiplyScalar(0.5);
          this.emit(_vA, _vC, 1.2, vehicleId === 5 ? 0.55 : 0.28, vehicleId === 5 ? 2.4 : 1.1, 0.18, 0xf2f7fb);
        }
      } else if (vehicleId === 6 && altitude > 5000 && vel.length() > 140) {
        // Reentry ionized plasma trail behind Starship
        _vA.copy(pos);
        _vC.copy(vel).multiplyScalar(-0.08);
        this.emit(_vA, _vC, 1.1, 4.5, 14, 0.28, 0xffa86a);
      }
    }

    // Advance active puffs
    for (let i = 0; i < this.maxCount; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;
      p.age += step;
      if (p.age >= p.life) {
        p.active = false;
        this.alphaArr[i] = 0;
        continue;
      }
      const t = p.age / p.life;
      p.pos.addScaledVector(p.vel, step);
      p.vel.multiplyScalar(1 - step * 0.85);
      p.pos.addScaledVector(wind, step * 0.25);

      const i3 = i * 3;
      this.posArr[i3] = p.pos.x;
      this.posArr[i3 + 1] = p.pos.y;
      this.posArr[i3 + 2] = p.pos.z;
      this.sizeArr[i] = p.size0 + (p.size1 - p.size0) * t;
      this.alphaArr[i] = p.opacity * Math.sin(Math.min(1, t * 4) * Math.PI * 0.5) * (1 - t);
      this.colArr[i3] = p.color.r;
      this.colArr[i3 + 1] = p.color.g;
      this.colArr[i3 + 2] = p.color.b;
    }

    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
  }

  /** Suppress unused scratch warning if future emitter expands. */
  get _unused() {
    return _qA;
  }
}
