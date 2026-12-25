import * as THREE from 'three';
import { mulberry32, makeNoise2D, getFoliageCardTexture, IS_MOBILE } from './textures.js';

export const CHOP_Y = 1.08;
export const NOTCH_BELOW = 0.14;
export const NOTCH_ABOVE = 0.38;

export const TREE_SPECIES = {
  pine: {
    id: 'pine',
    name: '高山红松',
    en: 'Alpine Pine',
    seed: 103,
    radius: 0.42,
    height: 12.2,
    chopsNeeded: 6,
    barkStyle: 'platy',
    barkDark: [44, 28, 19],
    barkLight: [128, 86, 56],
    innerLight: [244, 216, 164],
    innerDark: [194, 144, 88],
    chipColor: 0xe6c185,
    leafColors: [0x264d2b, 0x2f5e34, 0x3b6e3c],
    foliageType: 'conifer',
    canopyType: 'conifer',
  },
  maple: {
    id: 'maple',
    name: '秋日红枫',
    en: 'Autumn Maple',
    seed: 211,
    radius: 0.4,
    height: 10.2,
    chopsNeeded: 5,
    barkStyle: 'furrowed',
    barkDark: [48, 38, 32],
    barkLight: [118, 98, 82],
    innerLight: [238, 206, 166],
    innerDark: [188, 142, 96],
    chipColor: 0xe0b987,
    leafColors: [0xc63626, 0xdc5a28, 0xe8942c, 0xa82422],
    foliageType: 'maple',
    canopyType: 'broad',
  },
  birch: {
    id: 'birch',
    name: '林间白桦',
    en: 'Silver Birch',
    seed: 317,
    radius: 0.33,
    height: 10.8,
    chopsNeeded: 4,
    barkStyle: 'birch',
    barkDark: [36, 32, 28],
    barkLight: [244, 240, 232],
    innerLight: [244, 228, 198],
    innerDark: [212, 184, 144],
    chipColor: 0xeddcb8,
    leafColors: [0xe6ba3c, 0xd8a32c, 0xf2cf5c, 0x8aa83b],
    foliageType: 'birch',
    canopyType: 'airy',
  },
  oak: {
    id: 'oak',
    name: '千年巨橡',
    en: 'Ancient Oak',
    seed: 439,
    radius: 0.56,
    height: 12.6,
    chopsNeeded: 9,
    barkStyle: 'furrowed',
    barkDark: [34, 24, 17],
    barkLight: [108, 86, 62],
    innerLight: [228, 186, 132],
    innerDark: [172, 122, 72],
    chipColor: 0xd6a96e,
    leafColors: [0x355e2b, 0x447332, 0x2a4d22, 0x568238],
    foliageType: 'oak',
    canopyType: 'grand',
  },
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clampB(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const speciesAssetCache = new Map();

export function getSpeciesAssets(speciesId) {
  if (speciesAssetCache.has(speciesId)) return speciesAssetCache.get(speciesId);
  const sp = TREE_SPECIES[speciesId] || TREE_SPECIES.pine;

  const w = IS_MOBILE ? 256 : 512;
  const h = IS_MOBILE ? 256 : 512;
  const barkCanvas = makeCanvas(w, h);
  const bumpCanvas = makeCanvas(w, h);
  const innerCanvas = makeCanvas(w, h);

  const bCtx = barkCanvas.getContext('2d');
  const bpCtx = bumpCanvas.getContext('2d');
  const iCtx = innerCanvas.getContext('2d');

  const bImg = bCtx.createImageData(w, h);
  const bpImg = bpCtx.createImageData(w, h);
  const iImg = iCtx.createImageData(w, h);

  const fbm = makeNoise2D(sp.seed, IS_MOBILE ? 64 : 128);
  const fbm2 = makeNoise2D(sp.seed + 71, IS_MOBILE ? 64 : 128);
  const rand = mulberry32(sp.seed + 19);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const v = y / h;
      const idx = (y * w + x) * 4;

      let hVal = 0.5;
      let r, g, b;

      if (sp.barkStyle === 'birch') {
        const band = fbm(u * 6, v * 16, 4);
        const lenticel = fbm(u * 14, v * 84, 3);
        const darkPatch = fbm2(u * 5, v * 7, 4);
        let paper = 0.72 + band * 0.28;
        if (lenticel > 0.67) {
          paper *= 0.16;
          hVal = 0.22;
        } else if (darkPatch > 0.72) {
          paper *= 0.28;
          hVal = 0.3;
        } else {
          hVal = 0.6 + band * 0.3;
        }
        r = lerp(sp.barkDark[0], sp.barkLight[0], paper);
        g = lerp(sp.barkDark[1], sp.barkLight[1], paper);
        b = lerp(sp.barkDark[2], sp.barkLight[2], paper);
      } else if (sp.barkStyle === 'platy') {
        const warp = fbm2(u * 8, v * 6, 3) * 1.4;
        const plates = fbm(u * 18 + warp, v * 8, 4);
        const fissure = Math.abs(Math.sin((u * 18 + warp * 1.5) * Math.PI));
        const moss = fbm2(u * 7, v * 7, 3);
        hVal = Math.min(1, Math.pow(fissure, 0.45) * (0.65 + plates * 0.52));
        r = lerp(sp.barkDark[0], sp.barkLight[0], hVal);
        g = lerp(sp.barkDark[1], sp.barkLight[1], hVal);
        b = lerp(sp.barkDark[2], sp.barkLight[2], hVal);
        // Subtle green woodland moss nestled inside deep bark crevices!
        if (moss > 0.68 && fissure < 0.48) {
          const m = (moss - 0.68) * 2.2;
          r = lerp(r, 74, m);
          g = lerp(g, 102, m);
          b = lerp(b, 52, m);
        }
      } else {
        const warp = fbm2(u * 10, v * 4, 3) * 1.25;
        const ridge = Math.pow(Math.abs(Math.sin((u * 24 + warp * 2.1) * Math.PI)), 0.55);
        const detail = fbm(u * 36, v * 12, 4);
        const moss = fbm2(u * 6, v * 6, 3);
        hVal = ridge * 0.72 + detail * 0.28;
        r = lerp(sp.barkDark[0], sp.barkLight[0], hVal);
        g = lerp(sp.barkDark[1], sp.barkLight[1], hVal);
        b = lerp(sp.barkDark[2], sp.barkLight[2], hVal);
        if (moss > 0.67 && ridge < 0.46) {
          const m = (moss - 0.67) * 2.4;
          r = lerp(r, 78, m);
          g = lerp(g, 106, m);
          b = lerp(b, 56, m);
        }
      }

      const noise = (rand() - 0.5) * 8;
      bImg.data[idx] = clampB(r + noise);
      bImg.data[idx + 1] = clampB(g + noise);
      bImg.data[idx + 2] = clampB(b + noise);
      bImg.data[idx + 3] = 255;

      const bv = clampB(hVal * 255);
      bpImg.data[idx] = bpImg.data[idx + 1] = bpImg.data[idx + 2] = bv;
      bpImg.data[idx + 3] = 255;

      // Fresh exposed fibrous heartwood grain
      const iw = (fbm(u * 5, v * 3, 3) - 0.5) * 0.25;
      const stripes = Math.sin((u * 28 + iw * 5) * Math.PI * 2) * 0.5 + 0.5;
      const fibers = fbm2(u * 80, v * 10, 3);
      const it = stripes * 0.32 + fibers * 0.68;
      iImg.data[idx] = clampB(lerp(sp.innerDark[0], sp.innerLight[0], it) + noise * 0.7);
      iImg.data[idx + 1] = clampB(lerp(sp.innerDark[1], sp.innerLight[1], it) + noise * 0.7);
      iImg.data[idx + 2] = clampB(lerp(sp.innerDark[2], sp.innerLight[2], it) + noise * 0.7);
      iImg.data[idx + 3] = 255;
    }
  }

  bCtx.putImageData(bImg, 0, 0);
  bpCtx.putImageData(bpImg, 0, 0);
  iCtx.putImageData(iImg, 0, 0);

  const barkTex = new THREE.CanvasTexture(barkCanvas);
  barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
  barkTex.repeat.set(1.6, 2.4);
  barkTex.colorSpace = THREE.SRGBColorSpace;
  barkTex.anisotropy = 8;

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(1.6, 2.4);

  const innerTex = new THREE.CanvasTexture(innerCanvas);
  innerTex.wrapS = innerTex.wrapT = THREE.RepeatWrapping;
  innerTex.colorSpace = THREE.SRGBColorSpace;
  innerTex.anisotropy = 8;

  // End-grain stump top texture
  const rSize = IS_MOBILE ? 256 : 512;
  const rHalf = rSize * 0.5;
  const rScale = rHalf - 3;
  const ringCanvas = makeCanvas(rSize, rSize);
  const rCtx = ringCanvas.getContext('2d');
  const rImg = rCtx.createImageData(rSize, rSize);
  for (let y = 0; y < rSize; y++) {
    for (let x = 0; x < rSize; x++) {
      const dx = (x - rHalf) / rScale;
      const dy = (y - rHalf) / rScale;
      const dist = Math.hypot(dx, dy);
      const wob = (fbm(dx * 2.5 + 3, dy * 2.5 + 3, IS_MOBILE ? 2 : 3) - 0.5) * 0.1;
      const ring = Math.pow(0.5 + 0.5 * Math.sin((dist + wob) * 26 * Math.PI * 2), 2.2);
      const sap = Math.max(0, Math.min(1, (dist - 0.5) / 0.38));
      let rr = lerp(sp.innerDark[0], sp.innerLight[0], sap * 0.7 + 0.25);
      let gg = lerp(sp.innerDark[1], sp.innerLight[1], sap * 0.7 + 0.25);
      let bb = lerp(sp.innerDark[2], sp.innerLight[2], sap * 0.7 + 0.25);
      rr = lerp(rr, sp.innerDark[0] * 0.58, ring * 0.48);
      gg = lerp(gg, sp.innerDark[1] * 0.58, ring * 0.48);
      bb = lerp(bb, sp.innerDark[2] * 0.58, ring * 0.48);
      if (dist > 0.91) {
        const bt = Math.min(1, (dist - 0.91) / 0.08);
        rr = lerp(rr, sp.barkLight[0], bt);
        gg = lerp(gg, sp.barkLight[1], bt);
        bb = lerp(bb, sp.barkLight[2], bt);
      }
      const idx = (y * rSize + x) * 4;
      rImg.data[idx] = clampB(rr);
      rImg.data[idx + 1] = clampB(gg);
      rImg.data[idx + 2] = clampB(bb);
      rImg.data[idx + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);
  const ringTex = new THREE.CanvasTexture(ringCanvas);
  ringTex.colorSpace = THREE.SRGBColorSpace;
  ringTex.anisotropy = 8;

  // GPU PBR trunk shader with warm ambient occlusion inside deep carved notch!
  const carvableTrunkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    bumpMap: bumpTex,
    bumpScale: sp.barkStyle === 'birch' ? 0.022 : 0.075,
    roughness: 0.92,
    metalness: 0.0,
  });

  carvableTrunkMat.onBeforeCompile = (shader) => {
    shader.uniforms.uInnerTex = { value: innerTex };
    shader.vertexShader =
      `
      attribute float aCarved;
      attribute float aNotchAO;
      varying float vCarved;
      varying float vNotchAO;
      ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vCarved = aCarved;
        vNotchAO = aNotchAO;
        `
      );
    shader.fragmentShader =
      `
      uniform sampler2D uInnerTex;
      varying float vCarved;
      varying float vNotchAO;
      ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
          #include <map_fragment>
          if (vCarved > 0.005) {
            vec3 innerWood = texture2D(uInnerTex, vMapUv * vec2(1.8, 2.2)).rgb;
            // Warm sapwood rim + subtle depth shading into the V-notch crevice!
            float blend = smoothstep(0.03, 0.22, vCarved);
            vec3 shadedInner = innerWood * (1.0 - vNotchAO * 0.36);
            diffuseColor.rgb = mix(diffuseColor.rgb, shadedInner, blend);
          }
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.58, smoothstep(0.04, 0.28, vCarved));
          `
        );
  };

  const plainBarkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    bumpMap: bumpTex,
    bumpScale: sp.barkStyle === 'birch' ? 0.018 : 0.06,
    roughness: 0.93,
    metalness: 0.0,
  });

  const endGrainMat = new THREE.MeshStandardMaterial({
    map: ringTex,
    roughness: 0.72,
    metalness: 0.0,
  });

  // Alpha-cutout photorealistic foliage card material!
  const foliageTex = getFoliageCardTexture(sp.foliageType);
  const foliageMat = new THREE.MeshStandardMaterial({
    map: foliageTex,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.0,
  });

  const innerWoodMat = new THREE.MeshStandardMaterial({
    map: innerTex,
    roughness: 0.72,
    metalness: 0.0,
  });

  const bundle = {
    species: sp,
    carvableTrunkMat,
    plainBarkMat,
    innerWoodMat,
    endGrainMat,
    foliageMat,
    // Material array matching slicer.js groups: [0: bark, 1: inner split wood, 2: end grain]
    splitMaterials: [plainBarkMat, innerWoodMat, endGrainMat],
  };
  speciesAssetCache.set(speciesId, bundle);
  return bundle;
}

/**
 * Builds a high-precision lower trunk mesh (y = 0..2.85) with extra-dense vertical rings
 * concentrated right inside the axe-chopping zone so carved 3D V-notches look razor-sharp!
 */
function buildCarvableLowerTrunk(radius, height, seed, mat) {
  const radSegs = 56;
  // Non-uniform vertical Y rings: super dense (2cm spacing!) across the chop notch band
  const ys = [];
  for (let i = 0; i <= 8; i++) ys.push((i / 8) * 0.78);
  for (let i = 1; i <= 32; i++) ys.push(0.78 + (i / 32) * 0.84); // 0.78..1.62 ultra crisp!
  for (let i = 1; i <= 10; i++) ys.push(1.62 + (i / 10) * (height - 1.62));

  const ringCount = ys.length;
  const cols = radSegs + 1;
  const vertCount = ringCount * cols;

  const positions = new Float32Array(vertCount * 3);
  const restPos = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const carvedAttr = new Float32Array(vertCount);
  const aoAttr = new Float32Array(vertCount);
  const indices = [];

  for (let ri = 0; ri < ringCount; ri++) {
    const y = ys[ri];
    const vNorm = y / height;
    const baseR = lerp(radius * 1.04, radius * 0.88, vNorm);
    const sway = Math.sin(y * 1.1 + seed) * 0.025;

    for (let si = 0; si < cols; si++) {
      const uNorm = si / radSegs;
      const a = uNorm * Math.PI * 2;
      let r = baseR;

      // Sculpted root buttress flares near ground y < 0.82
      if (y < 0.82) {
        const tBot = 1 - y / 0.82;
        const flare =
          Math.pow(tBot, 2.15) *
          radius *
          (0.52 + 0.36 * Math.sin(a * 5 + seed) + 0.2 * Math.cos(a * 3 - seed * 0.7));
        r += flare;
      }

      // Subtle natural bark contour undulation
      r += Math.sin(a * 7 + y * 2.4 + seed) * 0.008;

      const x = Math.cos(a) * r + sway;
      const z = -Math.sin(a) * r;
      const idx = ri * cols + si;

      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;

      restPos[idx * 3] = x;
      restPos[idx * 3 + 1] = y;
      restPos[idx * 3 + 2] = z;

      uvs[idx * 2] = uNorm;
      uvs[idx * 2 + 1] = vNorm;
      carvedAttr[idx] = 0;
      aoAttr[idx] = 0;
    }
  }

  for (let ri = 0; ri < ringCount - 1; ri++) {
    for (let si = 0; si < radSegs; si++) {
      const a = ri * cols + si;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aCarved', new THREE.BufferAttribute(carvedAttr, 1));
  geo.setAttribute('aNotchAO', new THREE.BufferAttribute(aoAttr, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return { mesh, geo, restPos, carvedAttr, aoAttr };
}

/**
 * Builds realistic organic upper trunk, woody limbs, and multi-layered alpha-textured
 * foliage boughs (ZERO cartoon solid cones!) so real sunlight filters through the leaves!
 */
function buildRealisticCanopyGroup(sp, assets, seed) {
  const rand = mulberry32(seed + 555);
  const group = new THREE.Group();

  const lowerTopR = sp.radius * 0.88;
  const startY = 2.8;
  const upperH = sp.height - startY;
  const swayOffset = Math.sin(startY * 1.1 + seed) * 0.025;

  const upperTrunkGeo = new THREE.CylinderGeometry(sp.radius * 0.1, lowerTopR, upperH, 24, 8);
  upperTrunkGeo.translate(swayOffset, startY + upperH * 0.5, 0);
  const upperTrunk = new THREE.Mesh(upperTrunkGeo, assets.plainBarkMat);
  upperTrunk.castShadow = true;
  upperTrunk.receiveShadow = true;
  group.add(upperTrunk);

  const cardGeo = new THREE.PlaneGeometry(1, 1, 2, 2);
  // Gently cup each foliage bough card so it catches 3D sunlight naturally instead of looking flat
  const cp = cardGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const cx = cp.getX(i);
    const cy = cp.getY(i);
    cp.setZ(i, -(cx * cx + cy * cy) * 0.24);
  }
  cardGeo.computeVertexNormals();

  if (sp.canopyType === 'conifer') {
    // Realistic Alpine Pine: gnarled radial branches clothed in layered pine-needle bough cards!
    const whorls = 9;
    for (let w = 0; w < whorls; w++) {
      const frac = w / (whorls - 1);
      const y = 3.55 + frac * (sp.height - 3.9);
      const branchCount = Math.max(4, Math.round(7 - frac * 3));
      const bLen = (1 - frac * 0.72) * 2.85 + 0.45;

      for (let b = 0; b < branchCount; b++) {
        const a = (b / branchCount) * Math.PI * 2 + w * 0.65 + (rand() - 0.5) * 0.35;
        const droop = 0.24 + (1 - frac) * 0.25;

        // Visible wooden branch limb
        const limbGeo = new THREE.CylinderGeometry(0.02, 0.065 * (1 - frac * 0.5), bLen * 0.88, 6);
        limbGeo.translate(0, bLen * 0.44, 0);
        const limb = new THREE.Mesh(limbGeo, assets.plainBarkMat);
        limb.position.set(swayOffset, y, 0);
        limb.rotation.order = 'YXZ';
        limb.rotation.y = a;
        limb.rotation.x = Math.PI * 0.5 + droop;
        limb.castShadow = true;
        group.add(limb);

        // 2 crossed layered pine-needle frond cards along the branch!
        for (let k = 0; k < 2; k++) {
          const card = new THREE.Mesh(cardGeo, assets.foliageMat);
          const dist = bLen * (0.42 + k * 0.42);
          card.position.set(
            swayOffset + Math.sin(a) * dist,
            y - Math.sin(droop) * dist + 0.14,
            Math.cos(a) * dist
          );
          card.rotation.order = 'YXZ';
          card.rotation.y = a + (rand() - 0.5) * 0.45;
          card.rotation.x = -Math.PI * 0.38 + (k === 0 ? 0.16 : -0.14) + (rand() - 0.5) * 0.2;
          card.rotation.z = (rand() - 0.5) * 0.35;
          const sz = (1.55 - frac * 0.65) * (0.85 + rand() * 0.35);
          card.scale.set(sz * 1.15, sz * 1.3, 1);
          card.castShadow = true;
          card.receiveShadow = true;
          group.add(card);
        }
      }
    }

    // Pine crown spire tuft
    for (let i = 0; i < 4; i++) {
      const topCard = new THREE.Mesh(cardGeo, assets.foliageMat);
      topCard.position.set(swayOffset, sp.height - 0.25, 0);
      topCard.rotation.y = (i / 4) * Math.PI;
      topCard.scale.set(1.3, 1.8, 1);
      topCard.castShadow = true;
      group.add(topCard);
    }
  } else {
    // Broadleaf / Maple / Silver Birch / Ancient Oak: sculptural wooden limbs + dense crossed leaf-cluster boughs!
    const limbCount = sp.canopyType === 'grand' ? 10 : 8;
    const crownBaseY = sp.height * 0.31;

    for (let b = 0; b < limbCount; b++) {
      const frac = b / limbCount;
      const a = frac * Math.PI * 2 * 1.618 + (rand() - 0.5) * 0.4;
      const by = crownBaseY + frac * (sp.height * 0.42);
      const bLen = (sp.canopyType === 'grand' ? 3.2 : 2.35) * (0.75 + rand() * 0.45);
      const bRad = sp.radius * (0.28 - frac * 0.12);
      const tilt = 0.62 + rand() * 0.42;

      const limbGeo = new THREE.CylinderGeometry(bRad * 0.38, bRad, bLen, 8);
      limbGeo.translate(0, bLen * 0.5, 0);
      const limb = new THREE.Mesh(limbGeo, assets.plainBarkMat);
      limb.position.set(swayOffset, by, 0);
      limb.rotation.order = 'YXZ';
      limb.rotation.y = a;
      limb.rotation.x = tilt;
      limb.castShadow = true;
      group.add(limb);

      const tipX = swayOffset + Math.sin(a) * Math.sin(tilt) * bLen;
      const tipY = by + Math.cos(tilt) * bLen;
      const tipZ = Math.cos(a) * Math.sin(tilt) * bLen;

      // Crossed 3D clusters of alpha-textured leaf cards at every branch tip!
      const clusters = sp.canopyType === 'grand' ? 5 : 4;
      for (let c = 0; c < clusters; c++) {
        const cx = tipX + (rand() - 0.5) * 1.45;
        const cy = tipY + (rand() - 0.35) * 1.15;
        const cz = tipZ + (rand() - 0.5) * 1.45;
        const sz = (sp.canopyType === 'grand' ? 2.55 : 2.05) * (0.75 + rand() * 0.48);

        for (let plane = 0; plane < 2; plane++) {
          const leafCard = new THREE.Mesh(cardGeo, assets.foliageMat);
          leafCard.position.set(cx, cy, cz);
          leafCard.rotation.set(
            (rand() - 0.5) * 0.85,
            rand() * Math.PI + plane * (Math.PI * 0.5),
            (rand() - 0.5) * 0.65
          );
          leafCard.scale.set(sz, sz, 1);
          leafCard.castShadow = true;
          leafCard.receiveShadow = true;
          group.add(leafCard);
        }
      }
    }

    // Lush crown apex leaf clusters
    for (let i = 0; i < 6; i++) {
      const card = new THREE.Mesh(cardGeo, assets.foliageMat);
      card.position.set(
        swayOffset + (rand() - 0.5) * 1.6,
        sp.height - 0.6 + (rand() - 0.5) * 0.9,
        (rand() - 0.5) * 1.6
      );
      card.rotation.set((rand() - 0.5) * 0.9, rand() * Math.PI, (rand() - 0.5) * 0.6);
      const sz = (sp.canopyType === 'grand' ? 2.8 : 2.3) * (0.8 + rand() * 0.35);
      card.scale.set(sz, sz, 1);
      card.castShadow = true;
      group.add(card);
    }
  }

  return group;
}

export function createActiveTree(speciesId, treeIndex = 1) {
  const assets = getSpeciesAssets(speciesId);
  const sp = assets.species;
  const seed = sp.seed + treeIndex * 37;

  const girthScale = 0.94 + ((treeIndex * 19) % 15) * 0.012;
  const radius = sp.radius * girthScale;

  const root = new THREE.Group();
  const swayGroup = new THREE.Group();
  root.add(swayGroup);

  const lower = buildCarvableLowerTrunk(radius, 2.85, seed, assets.carvableTrunkMat);
  swayGroup.add(lower.mesh);

  const upperCanopy = buildRealisticCanopyGroup(sp, assets, seed);
  swayGroup.add(upperCanopy);

  return {
    root,
    swayGroup,
    lower,
    upperCanopy,
    assets,
    species: sp,
    radius,
    seed,
    cutProgress: 0,
    cuts: [],
    notchAngle: 0,
    fallen: false,
    shudderX: 0,
    shudderZ: 0,
    shudderVX: 0,
    shudderVZ: 0,
    fallPivot: null,
    fallAngle: 0,
    fallVel: 0,
    fallAxis: new THREE.Vector3(1, 0, 0),
    hasCrashed: false,
    bounceCount: 0,
  };
}

export function addTreeChopAtAngle(tree, angle, deltaProgress) {
  tree.cutProgress = Math.min(1.0, tree.cutProgress + deltaProgress);

  let bucket = null;
  for (const c of tree.cuts) {
    const diff = ((angle - c.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    if (Math.abs(diff) < 0.32) {
      bucket = c;
      c.angle = Math.atan2(
        Math.sin(c.angle) * c.weight + Math.sin(angle) * deltaProgress,
        Math.cos(c.angle) * c.weight + Math.cos(angle) * deltaProgress
      );
      c.weight += deltaProgress;
      break;
    }
  }
  if (!bucket) {
    tree.cuts.push({ angle, weight: deltaProgress });
  }

  let sx = 0;
  let sz = 0;
  for (const c of tree.cuts) {
    sx += Math.cos(c.angle) * c.weight;
    sz += Math.sin(c.angle) * c.weight;
  }
  tree.notchAngle = Math.hypot(sx, sz) > 0.12 ? Math.atan2(sz, sx) : angle;

  updateTreeNotchGeometry(tree);
}

export function updateTreeNotchGeometry(tree) {
  const { geo, restPos, carvedAttr, aoAttr } = tree.lower;
  const pos = geo.attributes.position;
  const carved = geo.attributes.aCarved;
  const ao = geo.attributes.aNotchAO;

  const R = tree.radius;
  const cutPlanes = tree.cuts.map((c) => ({
    dx: Math.cos(c.angle),
    dz: Math.sin(c.angle),
    maxDepth: Math.min(1.05, c.weight) * (R * 1.68),
  }));

  for (let i = 0; i < pos.count; i++) {
    const rx = restPos[i * 3];
    const ry = restPos[i * 3 + 1];
    const rz = restPos[i * 3 + 2];

    let x = rx;
    let z = rz;
    let cVal = 0;
    let aoVal = 0;

    if (ry > CHOP_Y - NOTCH_BELOW && ry < CHOP_Y + NOTCH_ABOVE) {
      let vFrac = 0;
      if (ry < CHOP_Y) {
        vFrac = 1 - (CHOP_Y - ry) / NOTCH_BELOW;
      } else {
        vFrac = 1 - (ry - CHOP_Y) / NOTCH_ABOVE;
      }
      vFrac = Math.pow(Math.max(0, vFrac), 0.85);

      for (const cp of cutPlanes) {
        const minPlane = tree.cuts.length > 1 ? 0.04 * R : -0.72 * R;
        const cutPlane = Math.max(minPlane, R - cp.maxDepth * vFrac);
        const proj = x * cp.dx + z * cp.dz;

        if (proj > cutPlane) {
          const push = proj - cutPlane;
          // Subtle wood-fiber chop ridge unevenness so notch doesn't look sterile
          const grainJitter = Math.sin(ry * 48 + rx * 25) * 0.004;
          x -= cp.dx * (push + grainJitter);
          z -= cp.dz * (push + grainJitter);
          cVal = Math.max(cVal, Math.min(1, push / 0.03 + 0.45));
          aoVal = Math.max(aoVal, Math.min(1, vFrac * (push / (R * 0.65))));
        }
      }
    }

    pos.setXYZ(i, x, ry, z);
    carvedAttr[i] = cVal;
    aoAttr[i] = aoVal;
  }

  pos.needsUpdate = true;
  carved.needsUpdate = true;
  ao.needsUpdate = true;
  geo.computeVertexNormals();
}

export function convertTreeToFalling(tree) {
  if (tree.fallen) return;
  tree.fallen = true;

  tree.swayGroup.remove(tree.lower.mesh);
  tree.lower.mesh.geometry.dispose();

  const R = tree.radius;
  const assets = tree.assets;

  // 1. Freshly-Cut Ringed Stump left behind in the mossy clearing
  const stumpGroup = new THREE.Group();
  const stumpSideGeo = new THREE.CylinderGeometry(R * 0.94, R * 1.24, CHOP_Y, 28, 6);
  stumpSideGeo.translate(0, CHOP_Y * 0.5, 0);
  const stumpSide = new THREE.Mesh(stumpSideGeo, assets.plainBarkMat);
  stumpSide.castShadow = true;
  stumpSide.receiveShadow = true;
  stumpGroup.add(stumpSide);

  const stumpCapGeo = new THREE.CircleGeometry(R * 0.94, 28);
  stumpCapGeo.rotateX(-Math.PI / 2);
  const stumpCap = new THREE.Mesh(stumpCapGeo, assets.endGrainMat);
  stumpCap.position.y = CHOP_Y + 0.004;
  stumpCap.receiveShadow = true;
  stumpGroup.add(stumpCap);
  tree.root.add(stumpGroup);

  // 2. Pivoted Falling Upper Giant
  const fallPivot = new THREE.Group();
  fallPivot.position.set(0, CHOP_Y, 0);

  const fallBaseGeo = new THREE.CylinderGeometry(R * 0.88, R * 0.94, 1.75, 24, 4);
  fallBaseGeo.translate(0, 1.75 * 0.5, 0);
  const fallBase = new THREE.Mesh(fallBaseGeo, assets.plainBarkMat);
  fallBase.castShadow = true;
  fallPivot.add(fallBase);

  const fallBottomCapGeo = new THREE.CircleGeometry(R * 0.94, 24);
  fallBottomCapGeo.rotateX(Math.PI / 2);
  const fallBottomCap = new THREE.Mesh(fallBottomCapGeo, assets.endGrainMat);
  fallBottomCap.position.y = 0.002;
  fallPivot.add(fallBottomCap);

  tree.swayGroup.remove(tree.upperCanopy);
  tree.upperCanopy.position.y -= CHOP_Y;
  fallPivot.add(tree.upperCanopy);

  tree.root.add(fallPivot);
  tree.fallPivot = fallPivot;

  tree.fallAxis.set(Math.sin(tree.notchAngle), 0, -Math.cos(tree.notchAngle)).normalize();
  tree.fallAngle = 0.05;
  tree.fallVel = 0.34;
}
