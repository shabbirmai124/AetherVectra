// Procedural PBR texture library (100% code-generated, zero external assets).
// Color maps use SRGBColorSpace; bump/roughness maps remain linear (NoColorSpace).
import * as T from "three";

const tau = Math.PI * 2;

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  return [cv, ctx];
}

function configure(
  cv: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
) {
  const tex = new T.CanvasTexture(cv);
  if (isColor) tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

export interface TextureLibrary {
  stainless: T.MeshPhysicalMaterial;
  chrome: T.MeshPhysicalMaterial;
  heatTile: T.MeshStandardMaterial;
  fuselageWhite: T.MeshPhysicalMaterial;
  fuselageRed: T.MeshPhysicalMaterial;
  fuselageNavy: T.MeshPhysicalMaterial;
  fuselageOrange: T.MeshPhysicalMaterial;
  goldFoil: T.MeshPhysicalMaterial;
  solarCell: T.MeshPhysicalMaterial;
  corrugatedLight: T.MeshStandardMaterial;
  corrugatedDark: T.MeshStandardMaterial;
  terrainBump: T.CanvasTexture;
  propBlur: T.MeshBasicMaterial;
  rotorBlur: T.MeshBasicMaterial;
  softGlow: T.CanvasTexture;
  smokePuff: T.CanvasTexture;
  contactShadow: T.CanvasTexture;
}

function buildStainlessMaps(anisotropy: number) {
  const w = 512,
    h = 512;
  const rng = seeded(1041);
  const [cCv, cCtx] = makeCanvas(w, h);
  const [bCv, bCtx] = makeCanvas(w, h);
  const [rCv, rCtx] = makeCanvas(w, h);

  cCtx.fillStyle = "#cfd8df";
  cCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = "#3a3a3a";
  rCtx.fillRect(0, 0, w, h);

  // Brushed horizontal steel grain
  for (let y = 0; y < h; y++) {
    const k = (rng() - 0.5) * 18;
    const tone = Math.round(208 + k);
    cCtx.fillStyle = `rgb(${tone},${tone + 4},${tone + 8})`;
    cCtx.fillRect(0, y, w, 1);
    const rv = Math.round(52 + (rng() - 0.5) * 26);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, w, 1);
  }

  // Subtle welded ring bands with slight heat tinting
  for (let r = 0; r < 6; r++) {
    const ry = Math.round(((r + 0.5) * h) / 6);
    const grad = cCtx.createLinearGradient(0, ry - 6, 0, ry + 6);
    grad.addColorStop(0, "rgba(170,155,140,0)");
    grad.addColorStop(0.5, "rgba(150,145,138,0.45)");
    grad.addColorStop(1, "rgba(170,155,140,0)");
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, ry - 6, w, 12);

    bCtx.fillStyle = "#525252";
    bCtx.fillRect(0, ry - 1, w, 2);
    bCtx.fillStyle = "#a8a8a8";
    bCtx.fillRect(0, ry + 1, w, 1);

    rCtx.fillStyle = "#8a8a8a";
    rCtx.fillRect(0, ry - 3, w, 6);

    // Occasional panel tint shift between rings
    const shade = (rng() - 0.5) * 0.08;
    cCtx.fillStyle = shade > 0 ? `rgba(255,255,255,${shade})` : `rgba(30,40,55,${-shade})`;
    cCtx.fillRect(0, ry + 2, w, Math.round(h / 6));
  }

  // Subtle vertical weld seams
  for (let v = 0; v < 2; v++) {
    const vx = Math.round((v + 0.5) * (w / 2) + (rng() - 0.5) * 40);
    cCtx.fillStyle = "rgba(110,120,130,0.28)";
    cCtx.fillRect(vx, 0, 2, h);
    bCtx.fillStyle = "#606060";
    bCtx.fillRect(vx, 0, 2, h);
  }

  return {
    map: configure(cCv, anisotropy, true, 1, 2),
    bumpMap: configure(bCv, anisotropy, false, 1, 2),
    roughnessMap: configure(rCv, anisotropy, false, 1, 2),
  };
}

function buildHeatTileMaps(anisotropy: number) {
  const s = 512;
  const rng = seeded(2099);
  const [cCv, cCtx] = makeCanvas(s, s);
  const [bCv, bCtx] = makeCanvas(s, s);

  cCtx.fillStyle = "#0b0e12";
  cCtx.fillRect(0, 0, s, s);
  bCtx.fillStyle = "#181818";
  bCtx.fillRect(0, 0, s, s);

  const hexR = 16;
  const dx = hexR * 1.52;
  const dy = hexR * Math.sqrt(3) * 1.02;

  for (let col = -1; col < s / dx + 2; col++) {
    for (let row = -1; row < s / dy + 2; row++) {
      const cx = col * dx;
      const cy = row * dy + (col & 1 ? dy * 0.5 : 0);
      const v = Math.round(22 + rng() * 18);
      const blue = v + Math.round(rng() * 6);

      const drawHex = (ctx: CanvasRenderingContext2D, rad: number) => {
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * tau) / 6;
          const x = cx + Math.cos(a) * rad;
          const y = cy + Math.sin(a) * rad;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
      };

      cCtx.fillStyle = `rgb(${v},${v + 2},${blue})`;
      drawHex(cCtx, hexR - 1.35);
      cCtx.fill();

      const bv = Math.round(185 + rng() * 55);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      drawHex(bCtx, hexR - 1.5);
      bCtx.fill();
    }
  }

  return {
    map: configure(cCv, anisotropy, true, 3, 5),
    bumpMap: configure(bCv, anisotropy, false, 3, 5),
  };
}

function buildFuselageMaps(baseHex: number, anisotropy: number) {
  const s = 512;
  const rng = seeded(baseHex ^ 0x55aa);
  const r0 = (baseHex >> 16) & 255;
  const g0 = (baseHex >> 8) & 255;
  const b0 = baseHex & 255;

  const [cCv, cCtx] = makeCanvas(s, s);
  const [bCv, bCtx] = makeCanvas(s, s);

  cCtx.fillStyle = `rgb(${r0},${g0},${b0})`;
  cCtx.fillRect(0, 0, s, s);
  bCtx.fillStyle = "#909090";
  bCtx.fillRect(0, 0, s, s);

  // Faint tonal variation across aluminum skin panels
  for (let py = 0; py < 4; py++) {
    for (let px = 0; px < 4; px++) {
      const delta = (rng() - 0.5) * 14;
      cCtx.fillStyle = `rgb(${Math.min(255, Math.max(0, Math.round(r0 + delta)))},${Math.min(
        255,
        Math.max(0, Math.round(g0 + delta)),
      )},${Math.min(255, Math.max(0, Math.round(b0 + delta)))})`;
      cCtx.fillRect(px * 128, py * 128, 128, 128);
    }
  }

  // Panel seams
  cCtx.strokeStyle = "rgba(25,35,45,0.16)";
  cCtx.lineWidth = 1.5;
  bCtx.strokeStyle = "#484848";
  bCtx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    cCtx.beginPath();
    cCtx.moveTo(0, p);
    cCtx.lineTo(s, p);
    cCtx.moveTo(p, 0);
    cCtx.lineTo(p, s);
    cCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(0, p);
    bCtx.lineTo(s, p);
    bCtx.moveTo(p, 0);
    bCtx.lineTo(p, s);
    bCtx.stroke();
  }

  // Subtle rivet lines
  cCtx.fillStyle = "rgba(20,30,40,0.2)";
  bCtx.fillStyle = "#d8d8d8";
  for (let i = 0; i < 4; i++) {
    const line = i * 128 + 6;
    for (let r = 8; r < s; r += 16) {
      cCtx.fillRect(r, line, 2, 2);
      cCtx.fillRect(line, r, 2, 2);
      bCtx.fillRect(r, line, 2, 2);
      bCtx.fillRect(line, r, 2, 2);
    }
  }

  return {
    map: configure(cCv, anisotropy, true, 1, 1),
    bumpMap: configure(bCv, anisotropy, false, 1, 1),
  };
}

function buildGoldFoilMaps(anisotropy: number) {
  const s = 256;
  const rng = seeded(7717);
  const [cCv, cCtx] = makeCanvas(s, s);
  const [bCv, bCtx] = makeCanvas(s, s);

  cCtx.fillStyle = "#e0aa2e";
  cCtx.fillRect(0, 0, s, s);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, s, s);

  // Crinkled Kapton facets
  for (let i = 0; i < 240; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const sz = 10 + rng() * 24;
    const shade = 140 + Math.round(rng() * 115);
    cCtx.fillStyle = `rgba(${shade},${Math.round(shade * 0.72)},${Math.round(shade * 0.16)},0.42)`;
    bCtx.fillStyle = `rgba(${Math.round(rng() * 255)},${Math.round(rng() * 255)},${Math.round(
      rng() * 255,
    )},0.45)`;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + sz, y + (rng() - 0.5) * sz);
    cCtx.lineTo(x + (rng() - 0.5) * sz, y + sz);
    cCtx.closePath();
    cCtx.fill();

    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + sz, y + (rng() - 0.5) * sz);
    bCtx.lineTo(x + (rng() - 0.5) * sz, y + sz);
    bCtx.closePath();
    bCtx.fill();
  }

  return {
    map: configure(cCv, anisotropy, true, 1, 1),
    bumpMap: configure(bCv, anisotropy, false, 1, 1),
  };
}

function buildSolarCellMaps(anisotropy: number) {
  const s = 256;
  const [cCv, cCtx] = makeCanvas(s, s);
  const [bCv, bCtx] = makeCanvas(s, s);

  cCtx.fillStyle = "#0e2f69";
  cCtx.fillRect(0, 0, s, s);
  bCtx.fillStyle = "#a0a0a0";
  bCtx.fillRect(0, 0, s, s);

  // Subtle blue wafer cells + crisp silver busbars
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = col * 64;
      const y = row * 64;
      cCtx.fillStyle = (row + col) % 2 ? "#123879" : "#153f86";
      cCtx.fillRect(x + 2, y + 2, 60, 60);
      cCtx.fillStyle = "rgba(180,215,255,0.45)";
      for (let f = 10; f < 60; f += 12) cCtx.fillRect(x + 3, y + f, 58, 1);
      cCtx.fillStyle = "#c5dcfa";
      cCtx.fillRect(x + 19, y + 2, 1.5, 60);
      cCtx.fillRect(x + 43, y + 2, 1.5, 60);

      bCtx.fillStyle = "#363636";
      bCtx.fillRect(x, y, 64, 2);
      bCtx.fillRect(x, y, 2, 64);
    }
  }

  return {
    map: configure(cCv, anisotropy, true, 1, 1),
    bumpMap: configure(bCv, anisotropy, false, 1, 1),
  };
}

function buildCorrugatedMaps(baseHex: number, anisotropy: number) {
  const s = 256;
  const r = (baseHex >> 16) & 255;
  const g = (baseHex >> 8) & 255;
  const b = baseHex & 255;
  const [cCv, cCtx] = makeCanvas(s, s);
  const [bCv, bCtx] = makeCanvas(s, s);

  for (let x = 0; x < s; x++) {
    const wave = Math.sin((x / s) * tau * 16);
    const k = wave * 16;
    cCtx.fillStyle = `rgb(${Math.min(255, Math.max(0, Math.round(r + k)))},${Math.min(
      255,
      Math.max(0, Math.round(g + k)),
    )},${Math.min(255, Math.max(0, Math.round(b + k)))})`;
    cCtx.fillRect(x, 0, 1, s);
    const bv = Math.round(128 + wave * 90);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, 0, 1, s);
  }

  return {
    map: configure(cCv, anisotropy, true, 2, 1),
    bumpMap: configure(bCv, anisotropy, false, 2, 1),
  };
}

function buildTerrainBump(anisotropy: number) {
  const s = 256;
  const rng = seeded(8821);
  const [cv, ctx] = makeCanvas(s, s);
  const img = ctx.createImageData(s, s);
  for (let i = 0; i < img.data.length; i += 4) {
    const x = (i / 4) % s;
    const y = Math.floor(i / 4 / s);
    const n =
      Math.sin(x * 0.14) * Math.cos(y * 0.11) * 28 +
      Math.sin(x * 0.37 + y * 0.29) * 18 +
      (rng() - 0.5) * 52;
    const v = Math.min(255, Math.max(0, Math.round(128 + n)));
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return configure(cv, anisotropy, false, 26, 26);
}

function buildPropBlurTexture(anisotropy: number, withOrangeTip: boolean) {
  const s = 256;
  const [cv, ctx] = makeCanvas(s, s);
  const half = s / 2;
  ctx.clearRect(0, 0, s, s);
  const g = ctx.createRadialGradient(half, half, half * 0.08, half, half, half * 0.99);
  g.addColorStop(0, "rgba(20,28,36,0.42)");
  g.addColorStop(0.28, "rgba(35,45,56,0.18)");
  g.addColorStop(0.75, "rgba(45,58,72,0.14)");
  g.addColorStop(0.84, withOrangeTip ? "rgba(255,104,44,0.34)" : "rgba(45,58,72,0.18)");
  g.addColorStop(0.93, withOrangeTip ? "rgba(255,104,44,0.20)" : "rgba(45,58,72,0.14)");
  g.addColorStop(1, "rgba(45,58,72,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(half, half, half, 0, tau);
  ctx.fill();

  // Subtle spinning blade streak arcs
  ctx.strokeStyle = "rgba(18,24,32,0.28)";
  ctx.lineWidth = 10;
  for (let i = 0; i < 4; i++) {
    const a0 = i * (Math.PI / 2) + 0.12;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.56, a0, a0 + 0.55);
    ctx.stroke();
  }

  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function buildRadialTexture(inner: string, mid: string, outer: string, size = 128) {
  const [cv, ctx] = makeCanvas(size, size);
  const h = size / 2;
  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export function createTextureLibrary(anisotropy: number, isCpuFallback: boolean): TextureLibrary {
  if (isCpuFallback) {
    // Keep materials super lean for the pure CPU software rasterizer fallback
    const dummy = buildRadialTexture("rgba(0,0,0,0.45)", "rgba(0,0,0,0.18)", "rgba(0,0,0,0)", 64);
    return {
      stainless: new T.MeshPhysicalMaterial({ color: 0xd4dce2, roughness: 0.22, metalness: 0.86 }),
      chrome: new T.MeshPhysicalMaterial({ color: 0xeaf0f5, roughness: 0.14, metalness: 0.94 }),
      heatTile: new T.MeshStandardMaterial({ color: 0x161b21, roughness: 0.86, metalness: 0.08 }),
      fuselageWhite: new T.MeshPhysicalMaterial({ color: 0xf2f5f7, roughness: 0.32, metalness: 0.15 }),
      fuselageRed: new T.MeshPhysicalMaterial({ color: 0xf44d1b, roughness: 0.3, metalness: 0.12 }),
      fuselageNavy: new T.MeshPhysicalMaterial({ color: 0x1b3752, roughness: 0.4, metalness: 0.24 }),
      fuselageOrange: new T.MeshPhysicalMaterial({ color: 0xff5015, roughness: 0.36, metalness: 0.1 }),
      goldFoil: new T.MeshPhysicalMaterial({ color: 0xe0aa32, roughness: 0.26, metalness: 0.9 }),
      solarCell: new T.MeshPhysicalMaterial({ color: 0x143c7a, roughness: 0.16, metalness: 0.52 }),
      corrugatedLight: new T.MeshStandardMaterial({ color: 0xdce4e9, roughness: 0.65, metalness: 0.15 }),
      corrugatedDark: new T.MeshStandardMaterial({ color: 0x3f4e5c, roughness: 0.55, metalness: 0.3 }),
      terrainBump: dummy,
      propBlur: new T.MeshBasicMaterial({
        color: 0x2d3a46,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      }),
      rotorBlur: new T.MeshBasicMaterial({
        color: 0x2b3843,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
      softGlow: dummy,
      smokePuff: dummy,
      contactShadow: dummy,
    };
  }

  const steelMaps = buildStainlessMaps(anisotropy);
  const tileMaps = buildHeatTileMaps(anisotropy);
  const whiteMaps = buildFuselageMaps(0xf2f5f7, anisotropy);
  const redMaps = buildFuselageMaps(0xeb451a, anisotropy);
  const navyMaps = buildFuselageMaps(0x18344e, anisotropy);
  const orangeMaps = buildFuselageMaps(0xff5a1a, anisotropy);
  const goldMaps = buildGoldFoilMaps(anisotropy);
  const solarMaps = buildSolarCellMaps(anisotropy);
  const hangarWall = buildCorrugatedMaps(0xdce4e9, anisotropy);
  const hangarRoof = buildCorrugatedMaps(0x415160, anisotropy);

  return {
    stainless: new T.MeshPhysicalMaterial({
      color: 0xffffff,
      map: steelMaps.map,
      bumpMap: steelMaps.bumpMap,
      bumpScale: 0.04,
      roughnessMap: steelMaps.roughnessMap,
      roughness: 0.85,
      metalness: 0.92,
      anisotropy: 0.65,
      clearcoat: 0.18,
      clearcoatRoughness: 0.28,
    }),
    chrome: new T.MeshPhysicalMaterial({
      color: 0xeef3f7,
      roughness: 0.14,
      metalness: 0.96,
      anisotropy: 0.7,
    }),
    heatTile: new T.MeshStandardMaterial({
      color: 0xffffff,
      map: tileMaps.map,
      bumpMap: tileMaps.bumpMap,
      bumpScale: 0.055,
      roughness: 0.84,
      metalness: 0.12,
    }),
    fuselageWhite: new T.MeshPhysicalMaterial({
      color: 0xffffff,
      map: whiteMaps.map,
      bumpMap: whiteMaps.bumpMap,
      bumpScale: 0.015,
      roughness: 0.34,
      metalness: 0.18,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
    }),
    fuselageRed: new T.MeshPhysicalMaterial({
      color: 0xffffff,
      map: redMaps.map,
      bumpMap: redMaps.bumpMap,
      bumpScale: 0.015,
      roughness: 0.3,
      metalness: 0.15,
      clearcoat: 0.78,
      clearcoatRoughness: 0.16,
    }),
    fuselageNavy: new T.MeshPhysicalMaterial({
      color: 0xffffff,
      map: navyMaps.map,
      bumpMap: navyMaps.bumpMap,
      bumpScale: 0.015,
      roughness: 0.36,
      metalness: 0.28,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22,
    }),
    fuselageOrange: new T.MeshPhysicalMaterial({
      color: 0xffffff,
      map: orangeMaps.map,
      bumpMap: orangeMaps.bumpMap,
      bumpScale: 0.014,
      roughness: 0.34,
      metalness: 0.14,
      clearcoat: 0.6,
      clearcoatRoughness: 0.22,
    }),
    goldFoil: new T.MeshPhysicalMaterial({
      color: 0xffffff,
      map: goldMaps.map,
      bumpMap: goldMaps.bumpMap,
      bumpScale: 0.08,
      roughness: 0.32,
      metalness: 0.94,
    }),
    solarCell: new T.MeshPhysicalMaterial({
      color: 0xffffff,
      map: solarMaps.map,
      bumpMap: solarMaps.bumpMap,
      bumpScale: 0.03,
      roughness: 0.14,
      metalness: 0.45,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
    corrugatedLight: new T.MeshStandardMaterial({
      color: 0xffffff,
      map: hangarWall.map,
      bumpMap: hangarWall.bumpMap,
      bumpScale: 0.06,
      roughness: 0.62,
      metalness: 0.22,
    }),
    corrugatedDark: new T.MeshStandardMaterial({
      color: 0xffffff,
      map: hangarRoof.map,
      bumpMap: hangarRoof.bumpMap,
      bumpScale: 0.05,
      roughness: 0.54,
      metalness: 0.35,
    }),
    terrainBump: buildTerrainBump(anisotropy),
    propBlur: new T.MeshBasicMaterial({
      map: buildPropBlurTexture(anisotropy, true),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    rotorBlur: new T.MeshBasicMaterial({
      map: buildPropBlurTexture(anisotropy, true),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    softGlow: buildRadialTexture(
      "rgba(255,255,245,0.95)",
      "rgba(255,190,120,0.42)",
      "rgba(255,120,40,0)",
      128,
    ),
    smokePuff: buildRadialTexture(
      "rgba(246,249,252,0.72)",
      "rgba(220,230,240,0.34)",
      "rgba(200,214,226,0)",
      128,
    ),
    contactShadow: buildRadialTexture(
      "rgba(6,16,28,0.58)",
      "rgba(8,20,34,0.28)",
      "rgba(8,20,34,0)",
      128,
    ),
  };
}
