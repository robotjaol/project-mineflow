import * as THREE from 'three';
import type { LightingMode, WeatherMode } from '../../types/mine';

// Fast deterministic integer hash returning [0, 1]
function hash2Periodic(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  n = (n ^ (n >>> 16)) >>> 0;
  return n / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

// Seamless periodic value noise on [0, 1] x [0, 1]
function periodicNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);
  const a = hash2Periodic(ix, iy, period, seed);
  const b = hash2Periodic(ix + 1, iy, period, seed);
  const c = hash2Periodic(ix, iy + 1, period, seed);
  const d = hash2Periodic(ix + 1, iy + 1, period, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

// Tileable multi-octave fractal Brownian motion returning ~[0, 1]
export function tileableFbm(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += amp * periodicNoise(u, v, period, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return norm > 0 ? sum / norm : 0.5;
}

// Convert a scalar heightfield Float32Array [0..1] into a seamless tangent-space normal CanvasTexture
function buildNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const at = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heights[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Sobel 3x3 gradient for crisp smooth normals
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, nz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  return tex;
}

function buildGrayTexture(
  values: Float32Array,
  size: number,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    const idx = i * 4;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  return tex;
}

function buildRgbTexture(
  rgb: Uint8ClampedArray,
  size: number,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
  isSrgb = true,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  img.data.set(rgb);
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  return tex;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export interface PbrMapSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap?: THREE.CanvasTexture;
}

export interface PbrTextureSuite {
  terrain: PbrMapSet;
  paintYellow: PbrMapSet;
  paintDarkYellow: PbrMapSet;
  rubberTread: PbrMapSet;
  weatheredSteel: PbrMapSet;
  concrete: PbrMapSet;
  corrugatedRoof: PbrMapSet;
  haulRoad: PbrMapSet;
  interiorWindow: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture };
  dustTex: THREE.CanvasTexture;
  hazardTex: THREE.CanvasTexture;
  shadowTex: THREE.CanvasTexture;
  dispose: () => void;
}

function buildTerrainMaps(maxAniso: number): PbrMapSet {
  const size = 256;
  const h = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const ao = new Float32Array(size * size);
  const rgb = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const warp = tileableFbm(u, v, 4, 3, 11) * 0.08;
      // Subtle sedimentary rock strata mixed with fine rock grain (no harsh dark mud cracks)
      const strata =
        Math.sin((v + warp) * Math.PI * 2 * 6) * 0.12 +
        Math.sin((v + warp * 1.4) * Math.PI * 2 * 14) * 0.06 +
        Math.cos((v - warp * 0.6) * Math.PI * 2 * 3) * 0.08;
      const macro = tileableFbm(u, v, 4, 4, 29);
      const fine = tileableFbm(u, v, 16, 3, 73);
      const ridgeRaw = tileableFbm(u, v, 8, 3, 131);
      const crack = Math.pow(1.0 - Math.abs(ridgeRaw * 2.0 - 1.0), 8.0);

      const heightVal = clamp01(0.52 + strata * 0.42 + (macro - 0.5) * 0.3 + (fine - 0.5) * 0.24 - crack * 0.12);
      h[i] = heightVal;
      rough[i] = clamp01(0.82 + (1.0 - heightVal) * 0.14 + crack * 0.04 + (fine - 0.5) * 0.08);
      ao[i] = clamp01(0.82 + heightVal * 0.16 - crack * 0.14);

      // Clean neutral-warm rock detail albedo so vertex colors stay natural and balanced
      const bandWarm = clamp01(0.5 + Math.sin((v + warp) * Math.PI * 2 * 6) * 0.5);
      const base = clamp01(0.84 + (heightVal - 0.5) * 0.26 - crack * 0.09);
      const r = clamp01(base * (1.01 + bandWarm * 0.04));
      const g = clamp01(base * (0.99 + bandWarm * 0.01));
      const b = clamp01(base * (0.96 - bandWarm * 0.03));
      const idx = i * 4;
      rgb[idx] = Math.round(r * 255);
      rgb[idx + 1] = Math.round(g * 255);
      rgb[idx + 2] = Math.round(b * 255);
      rgb[idx + 3] = 255;
    }
  }

  return {
    map: buildRgbTexture(rgb, size, 1, 1, maxAniso, true),
    normalMap: buildNormalTexture(h, size, 2.2, 8, 8, maxAniso),
    roughnessMap: buildGrayTexture(rough, size, 8, 8, maxAniso),
    aoMap: buildGrayTexture(ao, size, 8, 8, maxAniso),
  };
}

function buildPaintMaps(
  baseHex: [number, number, number],
  seed: number,
  maxAniso: number,
): PbrMapSet {
  const size = 256;
  const h = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rgb = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const f = tileableFbm(u, v, 6, 4, seed);
      const fine = tileableFbm(u, v, 20, 2, seed + 41);

      // Subtle industrial steel panel seams + corner rivets
      const seamX = Math.min(Math.abs(u - 0.5), u, 1 - u);
      const seamY = Math.min(Math.abs(v - 0.5), v, 1 - v);
      const isSeam = seamX < 0.008 || seamY < 0.008 ? 1 : 0;

      // Edge wear / light dust accumulation in lower third & seams
      const dustMask = clamp01((f - 0.54) * 2.2 + (v > 0.68 ? (v - 0.68) * 1.4 : 0) + isSeam * 0.45);
      // Fine micro-scratches
      const scratchNoise = tileableFbm(u * 1.8, v * 0.4, 16, 2, seed + 99);
      const scratch = scratchNoise > 0.82 ? (scratchNoise - 0.82) * 3.8 : 0;

      h[i] = clamp01(0.55 + (fine - 0.5) * 0.14 - isSeam * 0.35 - scratch * 0.18);
      rough[i] = clamp01(0.32 + dustMask * 0.38 + (f - 0.5) * 0.18 + scratch * 0.15);

      const dustyR = 0.56;
      const dustyG = 0.49;
      const dustyB = 0.39;
      const metalR = 0.72;
      const metalG = 0.74;
      const metalB = 0.77;

      let r = baseHex[0] * (0.9 + f * 0.18);
      let g = baseHex[1] * (0.9 + f * 0.18);
      let b = baseHex[2] * (0.9 + f * 0.18);

      r = r + (dustyR - r) * dustMask * 0.48;
      g = g + (dustyG - g) * dustMask * 0.48;
      b = b + (dustyB - b) * dustMask * 0.48;

      if (scratch > 0.02) {
        const s = clamp01(scratch * 0.55);
        r = r + (metalR - r) * s;
        g = g + (metalG - g) * s;
        b = b + (metalB - b) * s;
      }
      if (isSeam) {
        r *= 0.62;
        g *= 0.62;
        b *= 0.62;
      }

      const idx = i * 4;
      rgb[idx] = Math.round(clamp01(r) * 255);
      rgb[idx + 1] = Math.round(clamp01(g) * 255);
      rgb[idx + 2] = Math.round(clamp01(b) * 255);
      rgb[idx + 3] = 255;
    }
  }

  return {
    map: buildRgbTexture(rgb, size, 1, 1, maxAniso, true),
    normalMap: buildNormalTexture(h, size, 1.8, 1, 1, maxAniso),
    roughnessMap: buildGrayTexture(rough, size, 1, 1, maxAniso),
  };
}

function buildRubberTreadMaps(maxAniso: number): PbrMapSet {
  const size = 256;
  const h = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rgb = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const dust = tileableFbm(u, v, 8, 3, 211);
      // Chevron heavy mining tire lugs
      const chevron = Math.sin((v * 10 + Math.abs(u - 0.5) * 3.8) * Math.PI * 2);
      const centerGroove = Math.abs(u - 0.5) < 0.055 ? 0 : 1;
      const lug = chevron > -0.15 ? 1 : 0;
      const raised = lug * centerGroove;

      h[i] = clamp01(0.2 + raised * 0.68 + (dust - 0.5) * 0.08);
      rough[i] = clamp01(0.84 + (1 - raised) * 0.14);

      const grooveDust = (1 - raised) * dust * 0.34;
      const base = 0.09 + raised * 0.045;
      const idx = i * 4;
      rgb[idx] = Math.round(clamp01(base + grooveDust * 0.52) * 255);
      rgb[idx + 1] = Math.round(clamp01(base + grooveDust * 0.45) * 255);
      rgb[idx + 2] = Math.round(clamp01(base + grooveDust * 0.36) * 255);
      rgb[idx + 3] = 255;
    }
  }

  return {
    map: buildRgbTexture(rgb, size, 1, 2, maxAniso, true),
    normalMap: buildNormalTexture(h, size, 3.2, 1, 2, maxAniso),
    roughnessMap: buildGrayTexture(rough, size, 1, 2, maxAniso),
  };
}

function buildWeatheredSteelMaps(maxAniso: number): PbrMapSet {
  const size = 256;
  const h = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rgb = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const brush = tileableFbm(u * 0.5, v * 4.0, 12, 2, 307);
      const grime = tileableFbm(u, v, 6, 4, 313);
      const rustMask = clamp01((grime - 0.62) * 2.8);

      h[i] = clamp01(0.5 + (brush - 0.5) * 0.16 + (grime - 0.5) * 0.24 - rustMask * 0.14);
      rough[i] = clamp01(0.36 + rustMask * 0.52 + (grime - 0.5) * 0.22);

      let r = 0.32 + (brush - 0.5) * 0.08;
      let g = 0.37 + (brush - 0.5) * 0.08;
      let b = 0.43 + (brush - 0.5) * 0.08;
      r = r + (0.42 - r) * rustMask;
      g = g + (0.26 - g) * rustMask;
      b = b + (0.18 - b) * rustMask;

      const idx = i * 4;
      rgb[idx] = Math.round(clamp01(r) * 255);
      rgb[idx + 1] = Math.round(clamp01(g) * 255);
      rgb[idx + 2] = Math.round(clamp01(b) * 255);
      rgb[idx + 3] = 255;
    }
  }

  return {
    map: buildRgbTexture(rgb, size, 1, 1, maxAniso, true),
    normalMap: buildNormalTexture(h, size, 1.8, 1, 1, maxAniso),
    roughnessMap: buildGrayTexture(rough, size, 1, 1, maxAniso),
  };
}

function buildConcreteMaps(maxAniso: number): PbrMapSet {
  const size = 256;
  const h = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rgb = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const macro = tileableFbm(u, v, 4, 4, 409);
      const agg = tileableFbm(u, v, 24, 2, 419);
      const joint = Math.abs(u - 0.5) < 0.008 || Math.abs(v - 0.5) < 0.008 || u < 0.008 || v < 0.008 ? 1 : 0;

      h[i] = clamp01(0.55 + (macro - 0.5) * 0.22 + (agg - 0.5) * 0.28 - joint * 0.42);
      rough[i] = clamp01(0.8 + (macro - 0.5) * 0.16 + (agg - 0.5) * 0.1);

      const stain = macro < 0.4 ? (0.4 - macro) * 0.45 : 0;
      const base = 0.4 + (macro - 0.5) * 0.14 + (agg - 0.5) * 0.1 - stain - joint * 0.16;
      const idx = i * 4;
      rgb[idx] = Math.round(clamp01(base * 1.02) * 255);
      rgb[idx + 1] = Math.round(clamp01(base * 1.0) * 255);
      rgb[idx + 2] = Math.round(clamp01(base * 0.96) * 255);
      rgb[idx + 3] = 255;
    }
  }

  return {
    map: buildRgbTexture(rgb, size, 2, 2, maxAniso, true),
    normalMap: buildNormalTexture(h, size, 2.0, 2, 2, maxAniso),
    roughnessMap: buildGrayTexture(rough, size, 2, 2, maxAniso),
  };
}

function buildCorrugatedRoofMaps(maxAniso: number): PbrMapSet {
  const size = 256;
  const h = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rgb = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const rib = Math.sin(u * Math.PI * 2 * 18) * 0.5 + 0.5;
      const wear = tileableFbm(u, v, 6, 3, 503);

      h[i] = clamp01(0.18 + rib * 0.72 + (wear - 0.5) * 0.08);
      rough[i] = clamp01(0.42 + (1 - rib) * 0.14 + (wear - 0.5) * 0.22);

      const shade = 0.72 + rib * 0.34 - (wear - 0.5) * 0.14;
      const idx = i * 4;
      rgb[idx] = Math.round(clamp01(0.22 * shade) * 255);
      rgb[idx + 1] = Math.round(clamp01(0.27 * shade) * 255);
      rgb[idx + 2] = Math.round(clamp01(0.33 * shade) * 255);
      rgb[idx + 3] = 255;
    }
  }

  return {
    map: buildRgbTexture(rgb, size, 3, 2, maxAniso, true),
    normalMap: buildNormalTexture(h, size, 3.0, 3, 2, maxAniso),
    roughnessMap: buildGrayTexture(rough, size, 3, 2, maxAniso),
  };
}

function buildHaulRoadMaps(maxAniso: number): PbrMapSet {
  const size = 256;
  const h = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rgb = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const gravel = tileableFbm(u, v, 18, 3, 607);
      const streak = tileableFbm(u * 2.0, v * 0.5, 10, 3, 619);

      // Dual compacted haul-truck wheel ruts at u=0.28 and u=0.72
      const rutL = Math.exp(-Math.pow((u - 0.28) / 0.11, 2));
      const rutR = Math.exp(-Math.pow((u - 0.72) / 0.11, 2));
      const rut = Math.max(rutL, rutR);
      // Raised gravel shoulders near outer edges
      const edge = Math.pow(Math.max(0, Math.abs(u - 0.5) - 0.34) / 0.16, 1.5);

      h[i] = clamp01(0.5 + (gravel - 0.5) * 0.3 + edge * 0.28 - rut * 0.24);
      rough[i] = clamp01(0.84 - rut * 0.18 + edge * 0.12 + (gravel - 0.5) * 0.1);

      const rutDark = 1.0 - rut * 0.22;
      const baseR = (0.48 + (gravel - 0.5) * 0.1 + (streak - 0.5) * 0.06) * rutDark;
      const baseG = (0.42 + (gravel - 0.5) * 0.09 + (streak - 0.5) * 0.05) * rutDark;
      const baseB = (0.35 + (gravel - 0.5) * 0.08 + (streak - 0.5) * 0.04) * rutDark;

      const idx = i * 4;
      rgb[idx] = Math.round(clamp01(baseR + edge * 0.08) * 255);
      rgb[idx + 1] = Math.round(clamp01(baseG + edge * 0.06) * 255);
      rgb[idx + 2] = Math.round(clamp01(baseB + edge * 0.04) * 255);
      rgb[idx + 3] = 255;
    }
  }

  return {
    map: buildRgbTexture(rgb, size, 1, 18, maxAniso, true),
    normalMap: buildNormalTexture(h, size, 2.4, 1, 18, maxAniso),
    roughnessMap: buildGrayTexture(rough, size, 1, 18, maxAniso),
  };
}

// Architectural interior-mapped glass texture (recessed room depth, light strips, mullions)
function buildInteriorWindowMaps(maxAniso: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const eCtx = emCanvas.getContext('2d')!;

  // Cool dark glass exterior reflection backdrop
  const bgGrad = cCtx.createLinearGradient(0, 0, 0, size);
  bgGrad.addColorStop(0, '#182b3f');
  bgGrad.addColorStop(0.55, '#0f1c29');
  bgGrad.addColorStop(1, '#121922');
  cCtx.fillStyle = bgGrad;
  cCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#04080e';
  eCtx.fillRect(0, 0, size, size);

  // Subtle interior ceiling glow & recessed floor rooms (2x4 grid)
  const cols = 4;
  const rows = 2;
  const cw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ox = c * cw;
      const oy = r * rh;
      const isWarm = (r + c) % 3 !== 0;

      // Recessed room ambient gradient
      const roomGrad = eCtx.createLinearGradient(ox, oy, ox, oy + rh);
      roomGrad.addColorStop(0, isWarm ? 'rgba(255, 224, 178, 0.72)' : 'rgba(186, 220, 255, 0.6)');
      roomGrad.addColorStop(0.32, isWarm ? 'rgba(220, 172, 108, 0.34)' : 'rgba(110, 165, 220, 0.28)');
      roomGrad.addColorStop(0.75, isWarm ? 'rgba(65, 48, 32, 0.25)' : 'rgba(24, 48, 72, 0.25)');
      roomGrad.addColorStop(1, 'rgba(18, 24, 34, 0.35)');
      eCtx.fillStyle = roomGrad;
      eCtx.fillRect(ox + 6, oy + 6, cw - 12, rh - 12);

      // Perspective ceiling light bar
      eCtx.fillStyle = isWarm ? '#ffe8c2' : '#d6ecff';
      eCtx.fillRect(ox + 14, oy + 12, cw - 28, 7);

      // Silhouette desk / monitor consoles inside the tower cab
      eCtx.fillStyle = '#08121d';
      eCtx.fillRect(ox + 10, oy + rh - 34, cw - 20, 28);
      if ((c + r) % 2 === 0) {
        eCtx.fillStyle = '#38bdf8';
        eCtx.fillRect(ox + 16, oy + rh - 30, 10, 6);
        eCtx.fillStyle = '#34d399';
        eCtx.fillRect(ox + 30, oy + rh - 30, 8, 6);
      }

      // Subtle exterior color tint mirror
      cCtx.fillStyle = isWarm ? 'rgba(255, 210, 150, 0.16)' : 'rgba(120, 190, 255, 0.16)';
      cCtx.fillRect(ox + 6, oy + 6, cw - 12, rh - 12);

      // Structural aluminum mullions
      cCtx.strokeStyle = '#0b1117';
      cCtx.lineWidth = 6;
      cCtx.strokeRect(ox + 2, oy + 2, cw - 4, rh - 4);
      eCtx.strokeStyle = '#000000';
      eCtx.lineWidth = 7;
      eCtx.strokeRect(ox + 2, oy + 2, cw - 4, rh - 4);
    }
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAniso;
  return { map, emissiveMap };
}

function buildDustTexture(): THREE.CanvasTexture {
  const dustCanvas = document.createElement('canvas');
  dustCanvas.width = 64;
  dustCanvas.height = 64;
  const dCtx = dustCanvas.getContext('2d')!;
  const dGrad = dCtx.createRadialGradient(32, 32, 3, 32, 32, 31);
  dGrad.addColorStop(0, 'rgba(210, 185, 150, 0.72)');
  dGrad.addColorStop(0.45, 'rgba(176, 152, 120, 0.36)');
  dGrad.addColorStop(1, 'rgba(140, 120, 96, 0)');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 64, 64);
  const dustTex = new THREE.CanvasTexture(dustCanvas);
  dustTex.colorSpace = THREE.SRGBColorSpace;
  return dustTex;
}

function buildHazardTexture(): THREE.CanvasTexture {
  const hCanvas = document.createElement('canvas');
  hCanvas.width = 128;
  hCanvas.height = 32;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.fillStyle = '#eab308';
  hCtx.fillRect(0, 0, 128, 32);
  hCtx.fillStyle = '#181c20';
  for (let x = -32; x < 160; x += 24) {
    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.lineTo(x + 12, 0);
    hCtx.lineTo(x + 2, 32);
    hCtx.lineTo(x - 10, 32);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazardTex = new THREE.CanvasTexture(hCanvas);
  hazardTex.colorSpace = THREE.SRGBColorSpace;
  hazardTex.wrapS = hazardTex.wrapT = THREE.RepeatWrapping;
  return hazardTex;
}

function buildContactShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.78)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.42)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPbrTextureSuite(maxAniso: number): PbrTextureSuite {
  const terrain = buildTerrainMaps(maxAniso);
  const paintYellow = buildPaintMaps([0.89, 0.63, 0.11], 101, maxAniso);
  const paintDarkYellow = buildPaintMaps([0.65, 0.44, 0.08], 151, maxAniso);
  const rubberTread = buildRubberTreadMaps(maxAniso);
  const weatheredSteel = buildWeatheredSteelMaps(maxAniso);
  const concrete = buildConcreteMaps(maxAniso);
  const corrugatedRoof = buildCorrugatedRoofMaps(maxAniso);
  const haulRoad = buildHaulRoadMaps(maxAniso);
  const interiorWindow = buildInteriorWindowMaps(maxAniso);
  const dustTex = buildDustTexture();
  const hazardTex = buildHazardTexture();
  const shadowTex = buildContactShadowTexture();

  const dispose = () => {
    const sets: PbrMapSet[] = [
      terrain,
      paintYellow,
      paintDarkYellow,
      rubberTread,
      weatheredSteel,
      concrete,
      corrugatedRoof,
      haulRoad,
    ];
    for (const s of sets) {
      s.map.dispose();
      s.normalMap.dispose();
      s.roughnessMap.dispose();
      s.aoMap?.dispose();
    }
    interiorWindow.map.dispose();
    interiorWindow.emissiveMap.dispose();
    dustTex.dispose();
    hazardTex.dispose();
    shadowTex.dispose();
  };

  return {
    terrain,
    paintYellow,
    paintDarkYellow,
    rubberTread,
    weatheredSteel,
    concrete,
    corrugatedRoof,
    haulRoad,
    interiorWindow,
    dustTex,
    hazardTex,
    shadowTex,
    dispose,
  };
}

// Inject world-space triplanar sedimentary rock strata + macro noise + rain wetness into terrain PBR material
export function applyTerrainTriplanarPatch(
  material: THREE.MeshStandardMaterial,
  uniforms: { uWetness: { value: number } },
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = uniforms.uWetness;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vMfWorldPos;
        varying vec3 vMfWorldNorm;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 mfWp = modelMatrix * vec4(transformed, 1.0);
        vMfWorldPos = mfWp.xyz;
        vMfWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWetness;
        varying vec3 vMfWorldPos;
        varying vec3 vMfWorldNorm;

        float mfHash(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float mfNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = mfHash(i);
          float b = mfHash(i + vec2(1.0, 0.0));
          float c = mfHash(i + vec2(0.0, 1.0));
          float d = mfHash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float mfFbm(vec2 p) {
          float s = 0.0;
          float a = 0.5;
          for (int i = 0; i < 3; i++) {
            s += a * mfNoise(p);
            p *= 2.03;
            a *= 0.5;
          }
          return s;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec3 triW = pow(abs(vMfWorldNorm), vec3(4.0));
          triW /= max(dot(triW, vec3(1.0)), 0.0001);
          float scaleWall = 0.095;
          float scaleFlat = 0.085;
          vec3 sx = texture2D(map, vMfWorldPos.zy * scaleWall).rgb;
          vec3 sy = texture2D(map, vMfWorldPos.xz * scaleFlat).rgb;
          vec3 sz = texture2D(map, vMfWorldPos.xy * scaleWall).rgb;
          vec3 triCol = sx * triW.x + sy * triW.y + sz * triW.z;

          // Macro geological color variation + horizontal sedimentary bands on steep faces
          float macro = mfFbm(vMfWorldPos.xz * 0.032);
          float fine = mfFbm(vMfWorldPos.xz * 0.18);
          float strataBand = sin(vMfWorldPos.y * 1.65 + macro * 2.4) * 0.5 + 0.5;
          float steep = 1.0 - clamp(vMfWorldNorm.y, 0.0, 1.0);

          vec3 flatTex = mix(vec3(0.92 + fine * 0.16), triCol, 0.55);
          vec3 strataTint = mix(vec3(0.86, 0.82, 0.77), vec3(1.14, 1.04, 0.90), strataBand);
          vec3 wallTex = triCol * strataTint * (0.92 + fine * 0.16);
          vec3 detailMul = mix(flatTex, wallTex, smoothstep(0.16, 0.58, steep));
          diffuseColor.rgb *= detailMul;
          // Rain darkening on damp rock & compacted benches
          diffuseColor.rgb *= mix(1.0, 0.66, uWetness * (0.7 + 0.3 * macro));
        #endif`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.26, uWetness * clamp(vMfWorldNorm.y, 0.15, 1.0));`,
      );
  };
  material.customProgramCacheKey = () => 'mineflow-terrain-triplanar-v1';
}

// Atmospheric Rayleigh/Mie sky dome with procedural FBM clouds & night starfield
export interface AtmosphericSkyDome {
  mesh: THREE.Mesh;
  update: (
    lightingMode: LightingMode,
    weatherMode: WeatherMode,
    sunPos: [number, number, number],
    elapsed: number,
  ) => number; // returns horizon color hex for fog syncing
  dispose: () => void;
}

const SKY_PRESETS: Record<
  LightingMode,
  {
    zenith: number;
    horizon: number;
    ground: number;
    sun: number;
    cloud: number;
    cloudDensity: number;
    stars: number;
    mie: number;
  }
> = {
  day: {
    zenith: 0x2c63a4,
    horizon: 0xaec8e2,
    ground: 0x5c5144,
    sun: 0xfff5dc,
    cloud: 0xf4f7fb,
    cloudDensity: 0.42,
    stars: 0.0,
    mie: 0.55,
  },
  dusk: {
    zenith: 0x1c2c4a,
    horizon: 0xc97b52,
    ground: 0x2c221b,
    sun: 0xffc278,
    cloud: 0xe39e72,
    cloudDensity: 0.48,
    stars: 0.18,
    mie: 0.92,
  },
  night: {
    zenith: 0x030712,
    horizon: 0x0d1b2e,
    ground: 0x05080d,
    sun: 0x8fb4e8,
    cloud: 0x152236,
    cloudDensity: 0.28,
    stars: 0.95,
    mie: 0.28,
  },
};

export function createAtmosphericSkyDome(): AtmosphericSkyDome {
  const geo = new THREE.SphereGeometry(480, 40, 24);
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.36).normalize() },
    uZenithColor: { value: new THREE.Color(SKY_PRESETS.day.zenith) },
    uHorizonColor: { value: new THREE.Color(SKY_PRESETS.day.horizon) },
    uGroundColor: { value: new THREE.Color(SKY_PRESETS.day.ground) },
    uSunColor: { value: new THREE.Color(SKY_PRESETS.day.sun) },
    uCloudTint: { value: new THREE.Color(SKY_PRESETS.day.cloud) },
    uCloudDensity: { value: SKY_PRESETS.day.cloudDensity },
    uStarStrength: { value: SKY_PRESETS.day.stars },
    uMieStrength: { value: SKY_PRESETS.day.mie },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunColor;
      uniform vec3 uCloudTint;
      uniform float uCloudDensity;
      uniform float uStarStrength;
      uniform float uMieStrength;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }
      float vNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float s = 0.0;
        float a = 0.52;
        for (int i = 0; i < 4; i++) {
          s += a * vNoise(p);
          p = p * 2.04 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return s;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = dir.y;

        // Rayleigh-inspired horizon to zenith scattering curve
        float skyFactor = pow(clamp(elev, 0.0, 1.0), 0.58);
        vec3 col = mix(uHorizonColor, uZenithColor, skyFactor);

        // Soft Mie forward-scattering halo + crisp solar/lunar disk
        float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);
        float mieGlow = pow(sunCos, 6.0) * 0.36 * uMieStrength + pow(sunCos, 42.0) * 0.52 * uMieStrength;
        float sunDisk = smoothstep(0.9978, 0.9992, sunCos) * 1.45;
        col += uSunColor * (mieGlow + sunDisk) * smoothstep(-0.08, 0.08, elev);

        // Wispy procedural cloud canopy projected onto sky plane
        if (elev > 0.01) {
          vec2 cloudUv = dir.xz / (elev + 0.16) * 1.35 + vec2(uTime * 0.008, uTime * 0.003);
          float c = fbm(cloudUv);
          float cMask = smoothstep(0.56 - uCloudDensity * 0.38, 0.84 - uCloudDensity * 0.18, c);
          float horizonFade = smoothstep(0.01, 0.18, elev);
          vec3 cloudCol = mix(uCloudTint * 0.82, uSunColor * 1.08, pow(sunCos, 3.0) * 0.48);
          col = mix(col, cloudCol, cMask * horizonFade * (0.42 + uCloudDensity * 0.44));
        }

        // Subtle crisp starfield at dusk/night above horizon
        if (uStarStrength > 0.02 && elev > 0.04) {
          vec2 stUv = dir.xz / (elev + 0.32) * 110.0;
          vec2 stCell = floor(stUv);
          float star = hash21(stCell);
          if (star > 0.992) {
            vec2 f = fract(stUv) - 0.5;
            float sparkle = smoothstep(0.32, 0.02, length(f));
            col += vec3(0.86, 0.92, 1.0) * sparkle * uStarStrength * smoothstep(0.04, 0.25, elev);
          }
        }

        // Blend below horizon cleanly into muted ground bounce
        if (elev < 0.0) {
          col = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.25, elev));
        }

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  const targetZenith = new THREE.Color();
  const targetHorizon = new THREE.Color();
  const targetGround = new THREE.Color();
  const targetSun = new THREE.Color();
  const targetCloud = new THREE.Color();
  const stormGray = new THREE.Color(0x3a4654);
  const rainGray = new THREE.Color(0x526171);

  const update = (
    lightingMode: LightingMode,
    weatherMode: WeatherMode,
    sunPos: [number, number, number],
    elapsed: number,
  ): number => {
    const p = SKY_PRESETS[lightingMode];
    targetZenith.setHex(p.zenith);
    targetHorizon.setHex(p.horizon);
    targetGround.setHex(p.ground);
    targetSun.setHex(p.sun);
    targetCloud.setHex(p.cloud);

    let cloudDens = p.cloudDensity;
    let mie = p.mie;
    let stars = p.stars;

    if (weatherMode === 'overcast') {
      targetZenith.lerp(rainGray, 0.52);
      targetHorizon.lerp(rainGray, 0.45);
      cloudDens = 0.85;
      mie *= 0.4;
      stars *= 0.15;
    } else if (weatherMode === 'rain') {
      targetZenith.lerp(stormGray, 0.65);
      targetHorizon.lerp(rainGray, 0.58);
      targetCloud.lerp(stormGray, 0.45);
      cloudDens = 0.96;
      mie *= 0.25;
      stars = 0;
    } else if (weatherMode === 'storm') {
      targetZenith.lerp(stormGray, 0.82);
      targetHorizon.lerp(stormGray, 0.72);
      targetCloud.lerp(new THREE.Color(0x222c38), 0.68);
      cloudDens = 1.0;
      mie *= 0.15;
      stars = 0;
    }

    uniforms.uTime.value = elapsed;
    uniforms.uSunDir.value.set(sunPos[0], sunPos[1], sunPos[2]).normalize();
    uniforms.uZenithColor.value.copy(targetZenith);
    uniforms.uHorizonColor.value.copy(targetHorizon);
    uniforms.uGroundColor.value.copy(targetGround);
    uniforms.uSunColor.value.copy(targetSun);
    uniforms.uCloudTint.value.copy(targetCloud);
    uniforms.uCloudDensity.value = cloudDens;
    uniforms.uStarStrength.value = stars;
    uniforms.uMieStrength.value = mie;

    return targetHorizon.getHex();
  };

  return {
    mesh,
    update,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

// Animated GLSL open-pit dewatering sump pond with wave normals, Fresnel, caustics & rain ripples
export interface SumpWaterSurface {
  mesh: THREE.Mesh;
  update: (
    elapsed: number,
    sunPos: [number, number, number],
    sunColorHex: number,
    skyHorizonHex: number,
    rainStrength: number,
    lightingMode: LightingMode,
  ) => void;
  dispose: () => void;
}

export function createSumpWaterSurface(): SumpWaterSurface {
  const geo = new THREE.CircleGeometry(10.8, 48);
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.36).normalize() },
    uSunColor: { value: new THREE.Color(0xfff6e0) },
    uSkyColor: { value: new THREE.Color(0x9bc0e0) },
    uShallowColor: { value: new THREE.Color(0x21525b) },
    uDeepColor: { value: new THREE.Color(0x091d2b) },
    uRainStrength: { value: 0 },
    uNightFactor: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUvLocal;
      varying vec3 vWorldPos;
      void main() {
        vUvLocal = uv * 2.0 - 1.0;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform float uRainStrength;
      uniform float uNightFactor;
      varying vec2 vUvLocal;
      varying vec3 vWorldPos;

      float waveHeight(vec2 p, float t) {
        float w = 0.0;
        w += sin(dot(p, vec2(1.4, 0.9)) + t * 1.9) * 0.035;
        w += sin(dot(p, vec2(-1.1, 1.7)) + t * 2.4) * 0.025;
        w += cos(dot(p, vec2(2.6, -1.5)) - t * 2.9) * 0.014;
        // Expanding organic rain ripples with jittered per-cell centers when raining/storming
        if (uRainStrength > 0.02) {
          vec2 pR = p * 0.65;
          vec2 cell = floor(pR);
          vec2 seed = vec2(
            fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453),
            fract(sin(dot(cell, vec2(269.5, 183.3))) * 43758.5453)
          );
          vec2 fp = fract(pR) - 0.5 - (seed - 0.5) * 0.42;
          float ph = fract(t * 0.95 + seed.x);
          float d = length(fp);
          float env = (1.0 - ph) * smoothstep(0.45, 0.12, d);
          float ring = sin((d - ph * 0.38) * 34.0) * exp(-abs(d - ph * 0.38) * 14.0) * env;
          w += ring * 0.018 * uRainStrength;
        }
        return w;
      }

      float causticPattern(vec2 p, float t) {
        // Organic domain-warped multi-angle wave interference (no straight grid lines)
        vec2 q = vec2(
          p.x * 0.82 - p.y * 0.57 + sin(p.y * 1.1 + t * 0.7) * 0.35,
          p.x * 0.57 + p.y * 0.82 + cos(p.x * 1.05 - t * 0.6) * 0.35
        );
        float c1 = sin(q.x * 2.1 + sin(q.y * 1.8 + t * 0.9) * 1.3);
        float c2 = sin(q.y * 2.3 + cos(q.x * 1.7 - t * 0.8) * 1.3);
        float c3 = sin((q.x + q.y) * 1.7 + t * 0.65);
        float ridge = 1.0 - abs(c1 * 0.45 + c2 * 0.4 + c3 * 0.25);
        return pow(clamp(ridge, 0.0, 1.0), 5.0);
      }

      void main() {
        float r = length(vUvLocal);
        if (r > 1.0) discard;

        float depth = smoothstep(1.0, 0.12, r);
        vec2 wp = vWorldPos.xz;
        float eps = 0.09;
        float hC = waveHeight(wp, uTime);
        float hX = waveHeight(wp + vec2(eps, 0.0), uTime);
        float hZ = waveHeight(wp + vec2(0.0, eps), uTime);
        vec3 N = normalize(vec3(hC - hX, eps * 1.65, hC - hZ));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        // Schlick Fresnel reflection of sky horizon
        float NoV = max(dot(N, V), 0.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - NoV, 4.2);

        // Beer-Lambert shallow-to-deep absorption tint + subtle organic mineral caustics
        vec3 waterBody = mix(uShallowColor, uDeepColor, pow(depth, 0.72));
        float caust = causticPattern(wp * 0.42 + N.xz * 2.1, uTime);
        waterBody += vec3(0.24, 0.46, 0.50) * caust * (1.0 - depth * 0.55) * 0.28 * (1.0 - uNightFactor * 0.72);

        // Crisp sun/moon specular highlight + night-calibrated sky reflection
        float spec = pow(max(dot(N, H), 0.0), 96.0) * (1.2 - uRainStrength * 0.85);
        vec3 skyRefl = uSkyColor * mix(0.68, 0.24, uNightFactor);
        float reflWeight = fresnel * mix(0.68, 0.38, uNightFactor);
        vec3 col = mix(waterBody, skyRefl, reflWeight) + uSunColor * spec * mix(1.15, 0.35, uNightFactor);

        // Subtle shoreline mineral foam rim
        float foam = smoothstep(0.85, 0.97, r) * (0.3 + 0.2 * sin(r * 42.0 - uTime * 2.0));
        col = mix(col, mix(vec3(0.56, 0.58, 0.55), skyRefl, 0.3), foam * mix(0.36, 0.14, uNightFactor));

        // Soft alpha edge fade into pit shale floor
        float alpha = smoothstep(1.0, 0.86, r) * mix(0.8, 0.94, depth);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(3, -17.62, -2);

  const update = (
    elapsed: number,
    sunPos: [number, number, number],
    sunColorHex: number,
    skyHorizonHex: number,
    rainStrength: number,
    lightingMode: LightingMode,
  ) => {
    uniforms.uTime.value = elapsed;
    uniforms.uSunDir.value.set(sunPos[0], sunPos[1], sunPos[2]).normalize();
    uniforms.uSunColor.value.setHex(sunColorHex);
    uniforms.uSkyColor.value.setHex(skyHorizonHex);
    uniforms.uRainStrength.value = rainStrength;
    uniforms.uNightFactor.value = lightingMode === 'night' ? 1 : lightingMode === 'dusk' ? 0.45 : 0;
  };

  return {
    mesh,
    update,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

// Soft-edged volumetric additive floodlight shaft ShaderMaterial (fades vertically & at grazing edges)
export function createVolumetricShaftMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xffefc2) },
      uOpacity: { value: 0.0 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUvShaft;
      varying vec3 vNormView;
      varying vec3 vViewPos;
      void main() {
        vUvShaft = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUvShaft;
      varying vec3 vNormView;
      varying vec3 vViewPos;
      void main() {
        // vUvShaft.y == 1.0 at lamp apex, 0.0 at ground base
        float verticalFade = smoothstep(0.0, 0.72, vUvShaft.y) * smoothstep(1.0, 0.9, vUvShaft.y);
        float edgeFade = pow(abs(dot(normalize(vNormView), normalize(vViewPos))), 1.7);
        float alpha = verticalFade * edgeFade * uOpacity;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}
