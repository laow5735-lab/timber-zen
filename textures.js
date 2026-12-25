import * as THREE from 'three';

export const IS_MOBILE =
  typeof window !== 'undefined' &&
  (window.innerWidth <= 820 || /Mobi|Android|iPhone|iPad|MicroMessenger/i.test(navigator.userAgent));

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeNoise2D(seed, size = 128) {
  const rand = mulberry32(seed);
  const grid = new Float32Array(size * size);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();

  function sample(x, y) {
    const xi = ((Math.floor(x) % size) + size) % size;
    const yi = ((Math.floor(y) % size) + size) % size;
    const x1 = (xi + 1) % size;
    const y1 = (yi + 1) % size;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = grid[yi * size + xi];
    const b = grid[yi * size + x1];
    const c = grid[y1 * size + xi];
    const d = grid[y1 * size + x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  return function fbm(x, y, octaves = 4) {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      val += sample(x * freq, y * freq) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.04;
    }
    return val / norm;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function clampB(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Rich 1024x1024 PBR forest floor (moss, rich humus, pine needles, fallen leaves, pebbles)
 * with matching bump/roughness maps so sunlight glints softly off damp moss & soil!
 */
export function createRealisticForestFloorMaps() {
  const size = IS_MOBILE ? 512 : 1024;
  const colC = makeCanvas(size, size);
  const bumpC = makeCanvas(size, size);
  const ctx = colC.getContext('2d');
  const bCtx = bumpC.getContext('2d');

  const img = ctx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const fbm = makeNoise2D(901, IS_MOBILE ? 64 : 128);
  const fbm2 = makeNoise2D(977, IS_MOBILE ? 64 : 128);
  const rand = mulberry32(955);
  const octHi = IS_MOBILE ? 2 : 4;
  const octLo = IS_MOBILE ? 2 : 3;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const u = x / size;
      const v = y / size;

      const macro = fbm(u * 6, v * 6, octHi);
      const med = fbm2(u * 20, v * 20, octHi);
      const micro = fbm(u * 58, v * 58, octLo);
      const grit = (rand() - 0.5) * 14;

      // Blend rich dark forest loam with velvety olive/emerald woodland moss patches
      const mossMask = Math.max(0, Math.min(1, (macro - 0.34) * 2.3 + (med - 0.5) * 0.55));
      const loamR = 54 + med * 26 + micro * 12;
      const loamG = 42 + med * 20 + micro * 8;
      const loamB = 28 + med * 12 + micro * 6;

      const mossR = 46 + micro * 28 + med * 14;
      const mossG = 78 + micro * 38 + med * 22;
      const mossB = 30 + micro * 16;

      const r = lerp(loamR, mossR, mossMask);
      const g = lerp(loamG, mossG, mossMask);
      const b = lerp(loamB, mossB, mossMask);

      img.data[idx] = clampB(r + grit);
      img.data[idx + 1] = clampB(g + grit);
      img.data[idx + 2] = clampB(b + grit * 0.7);
      img.data[idx + 3] = 255;

      const bv = clampB((med * 0.55 + micro * 0.45) * 255);
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Scatter thousands of realistic fallen pine needles, tiny twigs & dry forest leaves!
  for (let i = 0; i < 3600; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const a = rand() * Math.PI * 2;
    const len = 6 + rand() * 14;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a);
    if (i % 9 === 0) {
      // Small dried woodland leaf
      ctx.fillStyle = `rgba(${112 + Math.floor(rand() * 48)}, ${72 + Math.floor(rand() * 34)}, ${32 + Math.floor(rand() * 20)}, ${0.35 + rand() * 0.4})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 3 + rand() * 4, 1.5 + rand() * 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Fallen pine needle
      ctx.strokeStyle = `rgba(${96 + Math.floor(rand() * 42)}, ${68 + Math.floor(rand() * 28)}, ${36 + Math.floor(rand() * 18)}, ${0.32 + rand() * 0.38})`;
      ctx.lineWidth = 0.9 + rand() * 0.9;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.lineTo(len * 0.5, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  const map = new THREE.CanvasTexture(colC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(16, 16);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(16, 16);

  return { map, bumpMap };
}

/**
 * Generates high-detail alpha-cutout foliage bough textures (for photorealistic canopies!)
 * Supports: 'conifer' (pine needle fan), 'maple' (palmate crimson autumn leaves),
 *           'birch' (delicate golden serrated birch twigs), 'oak' (lobed deep-green oak clusters).
 */
const foliageTexCache = new Map();

export function getFoliageCardTexture(type) {
  if (foliageTexCache.has(type)) return foliageTexCache.get(type);

  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const seedMap = { conifer: 11, maple: 22, birch: 33, oak: 44, fern: 55 };
  const rand = mulberry32(seedMap[type] || 11);

  if (type === 'conifer') {
    // Rich radiating evergreen pine bough sprig with hundreds of crisp needles!
    const drawTwig = (x0, y0, angle, length, depth) => {
      const x1 = x0 + Math.cos(angle) * length;
      const y1 = y0 + Math.sin(angle) * length;

      // Woody twig stem
      ctx.strokeStyle = '#3d2a1c';
      ctx.lineWidth = Math.max(2, depth * 2.8);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      // Dense radiating pine needles along both sides of twig
      const steps = Math.floor(length * 0.55);
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        const bx = lerp(x0, x1, t);
        const by = lerp(y0, y1, t);
        for (const side of [-1, 1]) {
          const na = angle + side * (0.45 + rand() * 0.55);
          const nLen = (24 + rand() * 32) * (1 - t * 0.35);
          const shade = rand();
          const r = clampB(24 + shade * 32);
          const g = clampB(58 + shade * 56);
          const b = clampB(26 + shade * 24);
          ctx.strokeStyle = `rgb(${r},${g},${b})`;
          ctx.lineWidth = 2.0 + rand() * 1.4;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(na) * nLen, by + Math.sin(na) * nLen);
          ctx.stroke();
        }
      }

      if (depth > 1) {
        for (const side of [-1, 1]) {
          drawTwig(
            lerp(x0, x1, 0.38),
            lerp(y0, y1, 0.38),
            angle + side * (0.55 + rand() * 0.2),
            length * 0.62,
            depth - 1
          );
          drawTwig(
            lerp(x0, x1, 0.72),
            lerp(y0, y1, 0.72),
            angle + side * (0.48 + rand() * 0.2),
            length * 0.48,
            depth - 1
          );
        }
      }
    };

    drawTwig(256, 465, -Math.PI / 2, 340, 2);
    drawTwig(256, 420, -Math.PI / 2 - 0.62, 230, 1);
    drawTwig(256, 420, -Math.PI / 2 + 0.62, 230, 1);
  } else if (type === 'fern') {
    // Lush woodland sword-fern frond!
    ctx.strokeStyle = '#3c5e27';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(256, 495);
    ctx.quadraticCurveTo(250, 260, 256, 26);
    ctx.stroke();

    for (let i = 0; i < 26; i++) {
      const t = i / 25;
      const y = lerp(455, 42, t);
      const span = Math.sin(t * Math.PI * 0.92 + 0.12) * 145;
      for (const side of [-1, 1]) {
        const gCol = clampB(96 + t * 48 + rand() * 24);
        ctx.fillStyle = `rgb(${clampB(46 + t * 24)}, ${gCol}, ${clampB(28 + rand() * 14)})`;
        ctx.save();
        ctx.translate(256, y);
        ctx.rotate(side * (-0.28 + t * 0.16));
        ctx.beginPath();
        ctx.ellipse(side * span * 0.5, 0, span * 0.52, 8.5 * (1 - t * 0.45), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  } else {
    // Lush natural clustered leaves (Maple / Birch / Oak) on fine dark twigs!
    const palettes = {
      maple: ['#9e1f1c', '#c73822', '#df6026', '#eb962e', '#7a1919'],
      birch: ['#d4a428', '#e8c443', '#f2d96b', '#98a836', '#c28c22'],
      oak: ['#23451d', '#315e26', '#427530', '#54873a', '#1b3817'],
    };
    const pal = palettes[type] || palettes.oak;

    // Fine branching twigs
    ctx.strokeStyle = '#3a2c20';
    ctx.lineWidth = 4;
    for (let b = 0; b < 7; b++) {
      const a = -Math.PI * 0.9 + (b / 6) * Math.PI * 0.8;
      ctx.beginPath();
      ctx.moveTo(256, 310);
      ctx.quadraticCurveTo(
        256 + Math.cos(a) * 90,
        280 + Math.sin(a) * 90,
        256 + Math.cos(a) * 185,
        260 + Math.sin(a) * 185
      );
      ctx.stroke();
    }

    // 75 overlapping organic individual leaves
    const leafCount = type === 'birch' ? 95 : 68;
    for (let i = 0; i < leafCount; i++) {
      const a = rand() * Math.PI * 2;
      const dist = Math.pow(rand(), 0.58) * 195;
      const lx = 256 + Math.cos(a) * dist;
      const ly = 256 + Math.sin(a) * dist;
      const rot = rand() * Math.PI * 2;
      const sc = 0.65 + rand() * 0.72;

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.scale(sc, sc);
      ctx.fillStyle = pal[Math.floor(rand() * pal.length)];

      if (type === 'maple') {
        // 5-pointed palmate maple leaf silhouette!
        const lobes = [
          { la: 0, len: 42, w: 12 },
          { la: -0.78, len: 35, w: 10 },
          { la: 0.78, len: 35, w: 10 },
          { la: -1.5, len: 22, w: 8 },
          { la: 1.5, len: 22, w: 8 },
        ];
        for (const lb of lobes) {
          ctx.save();
          ctx.rotate(lb.la);
          ctx.beginPath();
          ctx.moveTo(0, 6);
          ctx.quadraticCurveTo(lb.w, -lb.len * 0.5, 0, -lb.len);
          ctx.quadraticCurveTo(-lb.w, -lb.len * 0.5, 0, 6);
          ctx.fill();
          ctx.restore();
        }
      } else if (type === 'birch') {
        // Delicate pointed teardrop birch leaf
        ctx.beginPath();
        ctx.moveTo(0, 18);
        ctx.quadraticCurveTo(18, 4, 0, -24);
        ctx.quadraticCurveTo(-18, 4, 0, 18);
        ctx.fill();
      } else {
        // Classic lobed broad oak leaf
        ctx.beginPath();
        ctx.moveTo(0, 26);
        ctx.bezierCurveTo(26, 20, 30, 4, 18, -4);
        ctx.bezierCurveTo(32, -14, 22, -32, 0, -38);
        ctx.bezierCurveTo(-22, -32, -32, -14, -18, -4);
        ctx.bezierCurveTo(-30, 4, -26, 20, 0, 26);
        ctx.fill();
      }

      // Subtle sunlit central vein highlight
      ctx.strokeStyle = 'rgba(255, 245, 210, 0.22)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.lineTo(0, -22);
      ctx.stroke();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  foliageTexCache.set(type, tex);
  return tex;
}

/**
 * Generates photorealistic PBR textures for the hero felling axe:
 * - Warm oiled hickory handle wood grain
 * - Hammered forged dark steel head with subtle micro-pitting
 */
export function createAxeTextures() {
  // 1. Hickory Handle Wood Grain
  const hw = IS_MOBILE ? 128 : 256;
  const hh = IS_MOBILE ? 256 : 512;
  const hc = makeCanvas(hw, hh);
  const hctx = hc.getContext('2d');
  const hImg = hctx.createImageData(hw, hh);
  const fbm = makeNoise2D(303, 64);
  for (let y = 0; y < hh; y++) {
    for (let x = 0; x < hw; x++) {
      const idx = (y * hw + x) * 4;
      const u = x / hw;
      const v = y / hh;
      const warp = (fbm(u * 4, v * 2, 2) - 0.5) * 0.3;
      const ring = Math.sin((u * 14 + warp * 5) * Math.PI * 2) * 0.5 + 0.5;
      const fine = fbm(u * 32, v * 8, 2);
      const t = ring * 0.45 + fine * 0.55;
      hImg.data[idx] = clampB(lerp(118, 184, t));
      hImg.data[idx + 1] = clampB(lerp(76, 132, t));
      hImg.data[idx + 2] = clampB(lerp(42, 82, t));
      hImg.data[idx + 3] = 255;
    }
  }
  hctx.putImageData(hImg, 0, 0);
  const handleMap = new THREE.CanvasTexture(hc);
  handleMap.wrapS = handleMap.wrapT = THREE.RepeatWrapping;
  handleMap.colorSpace = THREE.SRGBColorSpace;

  // 2. Hammered Forged Steel Bump/Roughness Map
  const ss = IS_MOBILE ? 128 : 256;
  const sc = makeCanvas(ss, ss);
  const sctx = sc.getContext('2d');
  const sImg = sctx.createImageData(ss, ss);
  const sNoise = makeNoise2D(404, 64);
  for (let y = 0; y < ss; y++) {
    for (let x = 0; x < ss; x++) {
      const idx = (y * ss + x) * 4;
      const n = sNoise((x / ss) * 18, (y / ss) * 18, IS_MOBILE ? 2 : 4);
      const v = clampB(n * 255);
      sImg.data[idx] = sImg.data[idx + 1] = sImg.data[idx + 2] = v;
      sImg.data[idx + 3] = 255;
    }
  }
  sctx.putImageData(sImg, 0, 0);
  const forgedBump = new THREE.CanvasTexture(sc);
  forgedBump.wrapS = forgedBump.wrapT = THREE.RepeatWrapping;

  return { handleMap, forgedBump };
}

/**
 * Generates mossy granite boulder PBR texture (mossy cap + rough stone body).
 */
let cachedMossyRockTex = null;
export function createMossyRockTexture() {
  if (cachedMossyRockTex) return cachedMossyRockTex;
  const size = IS_MOBILE ? 128 : 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const fbm = makeNoise2D(812, 64);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const u = x / size;
      const v = y / size;
      const n = fbm(u * 10, v * 10, IS_MOBILE ? 2 : 4);
      const moss = Math.max(0, Math.min(1, (0.48 - v) * 3.0 + (n - 0.5) * 0.8));
      const sr = 92 + n * 48;
      const sg = 94 + n * 46;
      const sb = 86 + n * 42;
      img.data[idx] = clampB(lerp(sr, 64 + n * 30, moss));
      img.data[idx + 1] = clampB(lerp(sg, 102 + n * 38, moss));
      img.data[idx + 2] = clampB(lerp(sb, 44 + n * 18, moss));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedMossyRockTex = tex;
  return tex;
}
