import * as THREE from 'three';
import {
  TREE_SPECIES,
  CHOP_Y,
  createActiveTree,
  addTreeChopAtAngle,
  convertTreeToFalling,
  getSpeciesAssets,
} from './trees.js';
import {
  createRealisticForestFloorMaps,
  getFoliageCardTexture,
  createAxeTextures,
  createMossyRockTexture,
  IS_MOBILE,
} from './textures.js';
import { BuckingStation } from './bucking.js';
import { SplittingStation } from './splitting.js';
import { CampfireStation } from './campfire.js';
import { TimberAudioEngine } from './audio.js';
import { getLang, toggleLang, t, getSpeciesName, getFoodText } from './i18n.js';

// ======================== CONFIGURATION ========================
const SPECIES_ORDER = ['pine', 'maple', 'birch', 'oak'];
const SAVE_KEY = 'timber-zen-inventory-v1';

const ATMOSPHERES = {
  morning: {
    zenith: 0x4b7ea8,
    horizon: 0xdce6d9,
    sunGlow: 0xfff3cc,
    fogColor: 0xc5d8cc,
    fogDensity: 0.022,
    hemiSky: 0xd9eeff,
    hemiGround: 0x3b4a2b,
    hemiInt: 0.92,
    sunColor: 0xfff0cc,
    sunInt: 2.85,
    sunPos: [16, 17, 11],
    rayOpacity: 0.14,
    rayColor: 0xfff2c6,
    ridgeColor: 0x77928d,
    exposure: 1.08,
  },
  autumn: {
    zenith: 0x5c6d8e,
    horizon: 0xebd1ad,
    sunGlow: 0xffba6b,
    fogColor: 0xdcb995,
    fogDensity: 0.025,
    hemiSky: 0xffd9ab,
    hemiGround: 0x4d341d,
    hemiInt: 0.86,
    sunColor: 0xffa652,
    sunInt: 3.1,
    sunPos: [-16, 10, 11],
    rayOpacity: 0.17,
    rayColor: 0xffcc88,
    ridgeColor: 0x9e8c82,
    exposure: 1.05,
  },
  mist: {
    zenith: 0x6c808c,
    horizon: 0xbccad0,
    sunGlow: 0xe6eff2,
    fogColor: 0xb4c4ca,
    fogDensity: 0.036,
    hemiSky: 0xd5e4eb,
    hemiGround: 0x2d3b31,
    hemiInt: 1.05,
    sunColor: 0xe6f0f5,
    sunInt: 1.75,
    sunPos: [10, 16, -8],
    rayOpacity: 0.09,
    rayColor: 0xe2eff5,
    ridgeColor: 0x8d9ea6,
    exposure: 1.02,
  },
  campfire: {
    zenith: 0x0a1324,
    horizon: 0x231d30,
    sunGlow: 0x3b2a3e,
    fogColor: 0x151822,
    fogDensity: 0.042,
    hemiSky: 0x455a85,
    hemiGround: 0x1c140e,
    hemiInt: 0.42,
    sunColor: 0x8ea8d6,
    sunInt: 0.34,
    sunPos: [-12, 18, -14],
    rayOpacity: 0.0,
    rayColor: 0xffe4b8,
    ridgeColor: 0x181f2b,
    exposure: 0.96,
  },
};

// ======================== INVENTORY & PERSISTENCE ========================
function loadSavedInventory() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        treesFelled: Number(parsed.treesFelled) || 0,
        trunks: Array.isArray(parsed.trunks) ? parsed.trunks : [],
        rounds: Array.isArray(parsed.rounds) ? parsed.rounds : [],
        firewoodCount: Number(parsed.firewoodCount) || 0,
        marshmallowsRoasted: Number(parsed.marshmallowsRoasted) || 0,
      };
    }
  } catch {}
  return { treesFelled: 0, trunks: [], rounds: [], firewoodCount: 0, marshmallowsRoasted: 0 };
}

function saveInventory() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state.inv));
  } catch {}
}

// ======================== STATE ========================
const state = {
  stage: 'fell', // 'fell' | 'buck' | 'split' | 'campfire'
  speciesId: 'pine',
  atmosphere: 'morning',
  dayAtmosphere: 'morning',
  autoCycle: true,
  treeSerial: 0,
  inv: loadSavedInventory(),
  treeCollected: false,

  // Camera orbit & vertical framing per stage
  yaw: 0.35,
  targetYaw: 0.35,
  pitch: 0.0,
  targetPitch: 0.0,
  distance: 5.2,
  targetDistance: 5.2,
  camHeight: 1.72,
  targetCamHeight: 1.72,
  lookY: 2.4,
  targetLookY: 2.4,
  shakeTime: 0,
  shakeAmp: 0,

  // Pointer drag vs tap / hold
  pointerDown: false,
  isDragging: false,
  downX: 0,
  downY: 0,
  lastX: 0,
  lastY: 0,
  holdTime: 0,
  pointerNDC: new THREE.Vector2(99, 99),

  // Axe swing state (side-swipe for Fell, overhead vertical chop for Buck & Split!)
  swing: {
    active: false,
    mode: 'side', // 'side' | 'overhead'
    elapsed: 0,
    impacted: false,
    isPower: false,
    swingAngle: 0,
    pendingSplitInfo: null,
  },
  autoFeedTimer: -1,
};

const audio = new TimberAudioEngine();

// ======================== DOM ========================
const wrap = document.getElementById('canvas-wrap');
const loaderEl = document.getElementById('loader');
const loaderTitle = document.getElementById('loader-title');
const loaderBar = document.getElementById('loader-bar');
const loaderStatus = document.getElementById('loader-status');
const badgeTreesEl = document.getElementById('badge-trees');
const badgeTrunksEl = document.getElementById('badge-trunks');
const badgeRoundsEl = document.getElementById('badge-rounds');
const badgeFirewoodEl = document.getElementById('badge-firewood');
const treeNameEl = document.getElementById('tree-name');
const prevTreeBtn = document.getElementById('prev-tree-btn');
const nextTreeBtn = document.getElementById('next-tree-btn');
const subSep = document.getElementById('sub-sep');
const notchBarWrap = document.getElementById('notch-bar-wrap');
const notchBarFill = document.getElementById('notch-bar-fill');
const hintSub = document.getElementById('hint-sub');
const chargeWrap = document.getElementById('charge-ring-wrap');
const chargeArc = document.getElementById('charge-arc');
const chargeLabel = document.getElementById('charge-label');
const actionToast = document.getElementById('action-toast');
const toastTitle = document.getElementById('toast-title');
const toastSub = document.getElementById('toast-sub');
const toastButtons = document.getElementById('toast-buttons');
const menuBtn = document.getElementById('menu-btn');
const menuPanel = document.getElementById('menu-panel');
const soundBtn = document.getElementById('sound-btn');
const langBtn = document.getElementById('lang-btn');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');
const autoCycleBtn = document.getElementById('auto-cycle-btn');
const statTreesEl = document.getElementById('stat-trees');
const statTrunksEl = document.getElementById('stat-trunks');
const statRoundsEl = document.getElementById('stat-rounds');
const statFirewoodEl = document.getElementById('stat-firewood');
const campfireDock = document.getElementById('campfire-dock');
const roastBanner = document.getElementById('roast-banner');
const roastMeterWrap = document.getElementById('roast-meter-wrap');
const roastMeterLabel = document.getElementById('roast-meter-label');
const roastMeterThumb = document.getElementById('roast-meter-thumb');
const tossLogBtn = document.getElementById('toss-log-btn');
const roastHoldBtn = document.getElementById('roast-hold-btn');
const roastBtnText = document.getElementById('roast-btn-text');
const pourTeaBtn = document.getElementById('pour-tea-btn');
const teaBtnText = document.getElementById('tea-btn-text');
const foodPicker = document.getElementById('food-picker');
const cfFirewoodCountEl = document.getElementById('cf-firewood-count');
const cfMarshmallowCountEl = document.getElementById('cf-marshmallow-count');
let bannerTimeout = null;
let teaCupCounter = 0;

// ======================== THREE.JS SCENE & PMREM ========================
const scene = new THREE.Scene();
const renderer = new THREE.WebGLRenderer({
  antialias: !IS_MOBILE,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = IS_MOBILE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
wrap.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.1,
  140
);

function updateResponsiveCamera() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  camera.aspect = aspect;
  // Widen vertical FOV gently on tall portrait phone screens so tree, axe & campfire frame comfortably
  camera.fov = aspect < 0.85 ? Math.min(64, 50 + (0.85 - aspect) * 32) : 50;
  camera.updateProjectionMatrix();
}
updateResponsiveCamera();

const pmremGen = new THREE.PMREMGenerator(renderer);
let envRenderTarget = null;

// Lights
const hemiLight = new THREE.HemisphereLight(0xd9eeff, 0x3b4a2b, 0.92);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff0cc, 2.85);
sunLight.castShadow = true;
const shadowRes = IS_MOBILE ? 1024 : 2048;
sunLight.shadow.mapSize.set(shadowRes, shadowRes);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 60;
sunLight.shadow.camera.left = -16;
sunLight.shadow.camera.right = 16;
sunLight.shadow.camera.top = 16;
sunLight.shadow.camera.bottom = -16;
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.024;
sunLight.shadow.radius = 4.5;
scene.add(sunLight);

const fillLight = new THREE.DirectionalLight(0x9fc4d8, 0.52);
fillLight.position.set(-10, 6, -12);
scene.add(fillLight);

// ======================== SKY DOME & VOLUMETRIC GOD RAYS ========================
const skyUniforms = {
  uZenith: { value: new THREE.Color(0x4b7ea8) },
  uHorizon: { value: new THREE.Color(0xdce6d9) },
  uSunGlow: { value: new THREE.Color(0xfff3cc) },
  uSunDir: { value: new THREE.Vector3(16, 17, 11).normalize() },
};

const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(95, 32, 20),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunGlow;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.58));
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunGlow * pow(sunAmt, 10.0) * 0.42;
        col += vec3(1.0, 0.98, 0.92) * pow(sunAmt, 160.0) * 0.9;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
);
scene.add(skyDome);

function rebuildEnvironmentReflections() {
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(skyDome.geometry, skyDome.material));
  const envFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    new THREE.MeshBasicMaterial({ color: 0x303e24 })
  );
  envFloor.rotation.x = -Math.PI / 2;
  envFloor.position.y = -2;
  envScene.add(envFloor);

  if (envRenderTarget) envRenderTarget.dispose();
  envRenderTarget = pmremGen.fromScene(envScene, 0.04);
  scene.environment = envRenderTarget.texture;
}

const sunbeamUniforms = {
  uColor: { value: new THREE.Color(0xfff2c6) },
  uOpacity: { value: 0.14 },
};
const sunbeamMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.FrontSide,
  blending: THREE.AdditiveBlending,
  uniforms: sunbeamUniforms,
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vNorm;
    varying vec3 vView;
    void main() {
      vUv = uv;
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      vNorm = normalize(normalMatrix * normal);
      vView = normalize(-mvPos.xyz);
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: `
    uniform vec3 uColor;
    uniform float uOpacity;
    varying vec2 vUv;
    varying vec3 vNorm;
    varying vec3 vView;
    void main() {
      float radial = pow(max(abs(dot(normalize(vNorm), normalize(vView))), 0.0), 2.6);
      float vertFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
      gl_FragColor = vec4(uColor, radial * vertFade * uOpacity);
    }
  `,
});

function buildSunbeams() {
  const beamGeo = new THREE.CylinderGeometry(1.1, 3.2, 20, 24, 1, true);
  for (let i = 0; i < 4; i++) {
    const beam = new THREE.Mesh(beamGeo, sunbeamMat);
    const a = -0.8 + i * 1.15;
    beam.position.set(Math.cos(a) * 5.2, 8.2, Math.sin(a) * 5.2 - 3.5);
    beam.rotation.z = -0.42;
    beam.rotation.x = 0.18;
    scene.add(beam);
  }
}

const MOTE_COUNT = 90;
const moteGeo = new THREE.BufferGeometry();
const motePositions = new Float32Array(MOTE_COUNT * 3);
const motePhases = new Float32Array(MOTE_COUNT);
for (let i = 0; i < MOTE_COUNT; i++) {
  motePositions[i * 3] = (Math.random() - 0.5) * 14;
  motePositions[i * 3 + 1] = 0.5 + Math.random() * 6.5;
  motePositions[i * 3 + 2] = (Math.random() - 0.5) * 14;
  motePhases[i] = Math.random() * Math.PI * 2;
}
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
const motePoints = new THREE.Points(
  moteGeo,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(0xfff2c4) },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: `
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float dist = max(0.1, -mvPos.z);
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = clamp((24.0 * uPixelRatio) / dist, 1.5, 11.0 * uPixelRatio);
        // Fade out completely when too close to camera lens or far in fog
        float nearFade = smoothstep(1.2, 2.8, dist);
        float farFade = 1.0 - smoothstep(10.0, 18.0, dist);
        vAlpha = nearFade * farFade * 0.52;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.06, d);
        gl_FragColor = vec4(uColor, glow * glow * vAlpha);
      }
    `,
  })
);
scene.add(motePoints);

function getTerrainY(x, z) {
  const r = Math.hypot(x, z);
  if (r <= 3.6) return 0;
  return (
    (Math.sin(x * 0.11) * Math.cos(z * 0.1) * 1.15 +
      Math.sin(x * 0.28 + z * 0.22) * 0.32) *
    Math.min(1, (r - 3.6) / 9.0)
  );
}

// ======================== SHARED FOREST & COLLECTED LOG YARD STACK ========================
const logYardStackGroup = new THREE.Group();
logYardStackGroup.position.set(-4.8, getTerrainY(-4.8, -4.4) + 0.02, -4.4);
logYardStackGroup.rotation.y = 0.48;
scene.add(logYardStackGroup);

/**
 * Visually rebuilds the 3D pile of collected fallen tree trunks in the clearing!
 */
function rebuildLogYardStackVisual() {
  while (logYardStackGroup.children.length > 0) {
    const c = logYardStackGroup.children.pop();
    c.geometry?.dispose();
  }

  const trunks = state.inv.trunks;
  logYardStackGroup.visible = trunks.length > 0;
  if (trunks.length === 0) return;

  // Wooden base skids & side stakes for the log yard
  const postMat = new THREE.MeshStandardMaterial({ color: 0x4c3724, roughness: 0.94 });
  for (const sx of [-1.25, 1.25]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 2.8), postMat);
    skid.position.set(sx, 0.05, 0);
    logYardStackGroup.add(skid);
  }
  for (const sz of [-1.22, 1.22]) {
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.5, 8), postMat);
    stake.position.set(0, 0.75, sz);
    stake.castShadow = true;
    logYardStackGroup.add(stake);
  }

  // Stack collected trunks in neat pyramidal rows!
  const maxShow = Math.min(15, trunks.length);
  const rowCaps = [5, 4, 3, 2, 1];
  let idx = 0;

  for (let row = 0; row < rowCaps.length && idx < maxShow; row++) {
    const cols = rowCaps[row];
    for (let col = 0; col < cols && idx < maxShow; col++) {
      const item = trunks[idx++];
      const assets = getSpeciesAssets(item.speciesId);
      const r = 0.21;
      const geo = new THREE.CylinderGeometry(r * 0.94, r, 3.2, 14);
      geo.rotateZ(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, [
        assets.plainBarkMat,
        assets.endGrainMat,
        assets.endGrainMat,
      ]);
      const z = (col - (cols - 1) * 0.5) * (r * 2.15);
      const y = 0.1 + r + row * (r * 1.78);
      mesh.position.set((Math.random() - 0.5) * 0.08, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      logYardStackGroup.add(mesh);
    }
  }
}

function buildRealisticForest() {
  const floorMaps = createRealisticForestFloorMaps();
  const gGeo = new THREE.CircleGeometry(68, 72);
  gGeo.rotateX(-Math.PI / 2);
  const gp = gGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i);
    const z = gp.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 3.6) {
      const hill =
        (Math.sin(x * 0.11) * Math.cos(z * 0.1) * 1.15 +
          Math.sin(x * 0.28 + z * 0.22) * 0.32) *
        Math.min(1, (r - 3.6) / 9.0);
      gp.setY(i, hill);
    }
  }
  gGeo.computeVertexNormals();

  const ground = new THREE.Mesh(
    gGeo,
    new THREE.MeshStandardMaterial({
      map: floorMaps.map,
      bumpMap: floorMaps.bumpMap,
      bumpScale: 0.08,
      roughness: 0.94,
    })
  );
  ground.receiveShadow = true;
  scene.add(ground);

  const padGeo = new THREE.CircleGeometry(2.2, 32);
  padGeo.rotateX(-Math.PI / 2);
  const pad = new THREE.Mesh(
    padGeo,
    new THREE.MeshStandardMaterial({
      color: 0x4b3c29,
      roughness: 0.98,
      transparent: true,
      opacity: 0.42,
    })
  );
  pad.position.y = 0.014;
  pad.receiveShadow = true;
  scene.add(pad);

  // Distant alpine mountain ridge
  const ridgeGeo = new THREE.CylinderGeometry(64, 68, 18, 64, 4, true);
  const rPos = ridgeGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const x = rPos.getX(i);
    const y = rPos.getY(i);
    const z = rPos.getZ(i);
    if (y > 0) {
      const a = Math.atan2(z, x);
      const peak =
        Math.sin(a * 5) * 4.5 +
        Math.cos(a * 11 + 1.2) * 2.6 +
        Math.sin(a * 21 - 0.5) * 1.2;
      rPos.setY(i, y + peak);
    }
  }
  ridgeGeo.computeVertexNormals();
  const ridge = new THREE.Mesh(
    ridgeGeo,
    new THREE.MeshBasicMaterial({
      color: 0x77928d,
      side: THREE.BackSide,
      fog: false,
    })
  );
  ridge.name = 'distant-ridge';
  ridge.position.y = 4.2;
  scene.add(ridge);

  // Arching Woodland Sword Ferns
  const fernTex = getFoliageCardTexture('fern');
  const fernMat = new THREE.MeshStandardMaterial({
    map: fernTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.82,
  });
  const frondGeo = new THREE.PlaneGeometry(0.58, 0.95, 2, 5);
  const fp = frondGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const y = fp.getY(i) + 0.475;
    const t = y / 0.95;
    fp.setY(i, y * 0.82);
    fp.setZ(i, t * t * 0.48);
  }
  frondGeo.computeVertexNormals();

  const fernClusters = IS_MOBILE ? 22 : 40;
  for (let cluster = 0; cluster < fernClusters; cluster++) {
    const ca = (cluster / fernClusters) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const dist = 3.2 + Math.pow(Math.random(), 0.72) * 14.0;
    const fx = Math.cos(ca) * dist;
    const fz = Math.sin(ca) * dist;
    const fernGroup = new THREE.Group();
    fernGroup.position.set(fx, 0, fz);
    fernGroup.scale.setScalar(0.65 + Math.random() * 0.7);

    const fronds = IS_MOBILE ? 4 : 5 + (cluster % 3);
    for (let f = 0; f < fronds; f++) {
      const m = new THREE.Mesh(frondGeo, fernMat);
      m.rotation.y = (f / fronds) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      m.rotation.x = 0.25 + Math.random() * 0.22;
      m.castShadow = !IS_MOBILE && dist < 10;
      m.receiveShadow = true;
      fernGroup.add(m);
    }
    scene.add(fernGroup);
  }

  // Wild grass tufts
  const bladeGeo = new THREE.PlaneGeometry(0.036, 0.28, 1, 3);
  const bp = bladeGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const y = bp.getY(i) + 0.14;
    const t = y / 0.28;
    bp.setX(i, bp.getX(i) * (1 - t * 0.92));
    bp.setY(i, y);
    bp.setZ(i, t * t * 0.08);
  }
  bladeGeo.computeVertexNormals();
  const grassCount = IS_MOBILE ? 850 : 2000;
  const grassInst = new THREE.InstancedMesh(
    bladeGeo,
    new THREE.MeshStandardMaterial({
      color: 0x628044,
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
    grassCount
  );
  grassInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  for (let i = 0; i < grassCount; i++) {
    const tuft = Math.floor(i / 5);
    const a = (tuft * 2.39996) % (Math.PI * 2);
    const dist = 2.35 + Math.pow((tuft % 400) / 400, 0.72) * 16.5;
    dummy.position.set(
      Math.cos(a) * dist + (Math.random() - 0.5) * 0.28,
      0,
      Math.sin(a) * dist + (Math.random() - 0.5) * 0.28
    );
    dummy.rotation.set(0, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.28);
    const s = 0.55 + Math.random() * 0.95;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
    cTmp.setHSL(0.22 + (Math.random() - 0.5) * 0.07, 0.32 + Math.random() * 0.14, 0.24 + Math.random() * 0.15);
    grassInst.setColorAt(i, cTmp);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  scene.add(grassInst);

  // Realistic perimeter forest trees (pine, birch, maple foliage cards)
  const pineAssets = getSpeciesAssets('pine');
  const mapleAssets = getSpeciesAssets('maple');
  const birchAssets = getSpeciesAssets('birch');
  const bgCardGeo = new THREE.PlaneGeometry(1, 1);

  const bgTreeCount = IS_MOBILE ? 24 : 40;
  for (let i = 0; i < bgTreeCount; i++) {
    const a = (i / bgTreeCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
    const dist = 13.5 + Math.random() * 23.0;
    const tx = Math.cos(a) * dist;
    const tz = Math.sin(a) * dist;

    const spPick = i % 9 === 0 ? mapleAssets : i % 7 === 0 ? birchAssets : pineAssets;
    const bgTree = new THREE.Group();
    bgTree.position.set(tx, 0, tz);

    const h = 9.5 + Math.random() * 7.5;
    const r = 0.24 + Math.random() * 0.2;

    const tr = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.28, r * 1.1, h * 0.78, 8),
      spPick.plainBarkMat
    );
    tr.position.y = h * 0.39;
    tr.castShadow = !IS_MOBILE && dist < 20;
    bgTree.add(tr);

    const tiers = IS_MOBILE ? 3 : 5;
    for (let t = 0; t < tiers; t++) {
      const frac = t / Math.max(1, tiers - 1);
      const cy = h * 0.34 + frac * (h * 0.62);
      const spread = (1 - frac * 0.6) * 3.4 + 1.1;
      for (let p = 0; p < 2; p++) {
        const card = new THREE.Mesh(bgCardGeo, spPick.foliageMat);
        card.position.set((Math.random() - 0.5) * 0.8, cy, (Math.random() - 0.5) * 0.8);
        card.rotation.y = p * (Math.PI * 0.5) + Math.random() * 0.8;
        card.rotation.x = (Math.random() - 0.5) * 0.32;
        card.scale.set(spread, spread * 0.9, 1);
        card.castShadow = !IS_MOBILE && dist < 19;
        bgTree.add(card);
      }
    }
    scene.add(bgTree);
  }

  // Moss-capped natural boulders
  const rockMat = new THREE.MeshStandardMaterial({
    map: createMossyRockTexture(),
    roughness: 0.92,
  });
  const rockGeo = new THREE.IcosahedronGeometry(0.45, 2);
  const rkp = rockGeo.attributes.position;
  for (let i = 0; i < rkp.count; i++) {
    const vx = rkp.getX(i), vy = rkp.getY(i), vz = rkp.getZ(i);
    const n = 1 + Math.sin(vx * 7 + vy * 5) * 0.14 + Math.cos(vz * 9) * 0.1;
    rkp.setXYZ(i, vx * n, vy * n, vz * n);
  }
  rockGeo.computeVertexNormals();

  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 5.8 + Math.random() * 10;
    const rk = new THREE.Mesh(rockGeo, rockMat);
    rk.position.set(Math.cos(a) * d, 0.14, Math.sin(a) * d);
    rk.scale.set(0.85 + Math.random() * 1.35, 0.45 + Math.random() * 0.55, 0.8 + Math.random() * 1.25);
    rk.rotation.y = Math.random() * Math.PI * 2;
    rk.castShadow = true;
    rk.receiveShadow = true;
    scene.add(rk);
  }
}

// ======================== HERO 3D FELLING / SPLITTING AXE ========================
const axeRig = new THREE.Group();
const axeSwingPivot = new THREE.Group();
axeRig.add(axeSwingPivot);

function buildFellingAxe() {
  const axe = new THREE.Group();
  const { handleMap, forgedBump } = createAxeTextures();

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.62, 0.02),
    new THREE.Vector3(0, -0.25, -0.018),
    new THREE.Vector3(0, 0.16, 0.012),
    new THREE.Vector3(0, 0.52, 0),
  ]);
  const handleGeo = new THREE.TubeGeometry(curve, 22, 0.025, 12, false);
  handleGeo.scale(0.78, 1, 1.28);
  const handle = new THREE.Mesh(
    handleGeo,
    new THREE.MeshStandardMaterial({ map: handleMap, roughness: 0.48, metalness: 0.04 })
  );
  handle.castShadow = true;
  axe.add(handle);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.029, 0.14, 12),
    new THREE.MeshStandardMaterial({ color: 0x452816, roughness: 0.72, metalness: 0.05 })
  );
  collar.scale.set(0.84, 1, 1.32);
  collar.position.set(0, 0.28, 0.004);
  axe.add(collar);

  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a448, roughness: 0.3, metalness: 0.9 });
  for (let r = 0; r < 3; r++) {
    const rv = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 6), brassMat);
    rv.position.set(0.024, 0.24 + r * 0.038, 0.01);
    axe.add(rv);
  }

  const headShape = new THREE.Shape();
  headShape.moveTo(-0.045, -0.055);
  headShape.lineTo(0.045, -0.048);
  headShape.quadraticCurveTo(0.145, -0.068, 0.215, -0.118);
  headShape.quadraticCurveTo(0.24, 0, 0.215, 0.118);
  headShape.quadraticCurveTo(0.145, 0.068, 0.045, 0.048);
  headShape.lineTo(-0.045, 0.055);
  headShape.closePath();

  const headGeo = new THREE.ExtrudeGeometry(headShape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 3,
  });
  headGeo.center();
  headGeo.rotateY(Math.PI);

  const hp = headGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i);
    if (x < -0.02) {
      const t = Math.min(1, (-x - 0.02) / 0.145);
      hp.setZ(i, hp.getZ(i) * (1 - t * 0.88));
    }
  }
  headGeo.computeVertexNormals();

  const head = new THREE.Mesh(
    headGeo,
    new THREE.MeshStandardMaterial({
      color: 0x353b42,
      bumpMap: forgedBump,
      bumpScale: 0.015,
      roughness: 0.36,
      metalness: 0.86,
    })
  );
  head.position.set(-0.068, 0.42, 0);
  head.castShadow = true;
  axe.add(head);

  const bladeEdge = new THREE.Mesh(
    new THREE.BoxGeometry(0.032, 0.22, 0.007),
    new THREE.MeshStandardMaterial({ color: 0xf0f6fa, roughness: 0.1, metalness: 0.98 })
  );
  bladeEdge.position.set(-0.186, 0.42, 0);
  axe.add(bladeEdge);

  axe.position.set(0, 0.26, 0);
  axeSwingPivot.add(axe);
  scene.add(axeRig);
}

// ======================== SHARED PARTICLES ========================
const woodChips = [];
const fallingLeaves = [];
const dustPuffs = [];
const chipGeo = new THREE.BoxGeometry(0.042, 0.11, 0.016);
const leafShape = new THREE.Shape();
leafShape.moveTo(0, -0.09);
leafShape.quadraticCurveTo(0.068, 0, 0, 0.1);
leafShape.quadraticCurveTo(-0.068, 0, 0, -0.09);
const leafGeo = new THREE.ShapeGeometry(leafShape, 5);
const dustGeo = new THREE.DodecahedronGeometry(0.28, 1);

function spawnChopChips(worldPos, outDirX, outDirZ, colorHex, count = 20, isPower = false) {
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.78 });
  const tx = -outDirZ;
  const tz = outDirX;

  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(chipGeo, mat);
    const s = (isPower ? 0.7 : 0.5) + Math.random() * 1.0;
    m.scale.set(s, s * (0.6 + Math.random() * 0.9), s * 0.7);
    m.position.set(
      worldPos.x + (Math.random() - 0.5) * 0.16,
      worldPos.y + (Math.random() - 0.5) * 0.2,
      worldPos.z + (Math.random() - 0.5) * 0.16
    );
    scene.add(m);

    const side = Math.random() > 0.5 ? 1 : -1;
    const spdOut = (1.1 + Math.random() * 2.2) * (isPower ? 1.3 : 1.0);
    const spdSide = (1.3 + Math.random() * 2.5) * side * (isPower ? 1.25 : 1.0);

    woodChips.push({
      mesh: m,
      vx: outDirX * spdOut + tx * spdSide,
      vy: 1.4 + Math.random() * 2.8,
      vz: outDirZ * spdOut + tz * spdSide,
      rx: (Math.random() - 0.5) * 18,
      ry: (Math.random() - 0.5) * 18,
      rz: (Math.random() - 0.5) * 18,
      life: 0,
      maxLife: 0.95 + Math.random() * 0.6,
    });
  }
}

function spawnCanopyLeaves(centerX, centerY, centerZ, colors, count = 18, spread = 2.6) {
  for (let i = 0; i < count; i++) {
    const col = colors[i % colors.length];
    const m = new THREE.Mesh(
      leafGeo,
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.82, side: THREE.DoubleSide })
    );
    const a = Math.random() * Math.PI * 2;
    const rad = Math.random() * spread;
    m.position.set(
      centerX + Math.cos(a) * rad,
      centerY + (Math.random() - 0.3) * 2.4,
      centerZ + Math.sin(a) * rad
    );
    m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    m.scale.setScalar(0.65 + Math.random() * 0.95);
    scene.add(m);

    fallingLeaves.push({
      mesh: m,
      vx: (Math.random() - 0.5) * 1.4,
      vy: -(0.7 + Math.random() * 1.1),
      vz: (Math.random() - 0.5) * 1.4,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: 0.6 + Math.random() * 1.0,
      rx: (Math.random() - 0.5) * 5,
      ry: (Math.random() - 0.5) * 5,
      life: 0,
      maxLife: 3.2 + Math.random() * 2.2,
    });
  }
}

function spawnCrashDust(fallDirX, fallDirZ, treeHeight) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xc8b99e,
    roughness: 1,
    transparent: true,
    opacity: 0.48,
  });
  for (let i = 0; i < 24; i++) {
    const dist = 2.0 + Math.random() * (treeHeight * 0.82);
    const side = (Math.random() - 0.5) * 2.6;
    const tx = -fallDirZ;
    const tz = fallDirX;
    const m = new THREE.Mesh(dustGeo, mat.clone());
    m.position.set(
      fallDirX * dist + tx * side,
      0.25 + Math.random() * 0.35,
      fallDirZ * dist + tz * side
    );
    const s = 0.7 + Math.random() * 1.5;
    m.scale.setScalar(s);
    scene.add(m);
    dustPuffs.push({
      mesh: m,
      vx: tx * (Math.random() - 0.5) * 2.2,
      vy: 0.8 + Math.random() * 1.4,
      vz: tz * (Math.random() - 0.5) * 2.2,
      life: 0,
      maxLife: 1.2 + Math.random() * 0.8,
      baseScale: s,
    });
  }
}

function updateParticles(dt, elapsed) {
  const mp = moteGeo.attributes.position;
  for (let i = 0; i < MOTE_COUNT; i++) {
    const ph = motePhases[i];
    mp.setX(i, mp.getX(i) + Math.sin(elapsed * 0.45 + ph) * 0.0025);
    let y = mp.getY(i) + Math.cos(elapsed * 0.35 + ph) * 0.0018;
    if (y > 7.2) y = 0.6;
    mp.setY(i, y);
  }
  mp.needsUpdate = true;

  for (let i = woodChips.length - 1; i >= 0; i--) {
    const c = woodChips[i];
    c.life += dt;
    c.vy -= 13.5 * dt;
    c.mesh.position.x += c.vx * dt;
    c.mesh.position.y += c.vy * dt;
    c.mesh.position.z += c.vz * dt;
    c.mesh.rotation.x += c.rx * dt;
    c.mesh.rotation.y += c.ry * dt;
    c.mesh.rotation.z += c.rz * dt;
    if (c.mesh.position.y < 0.03) {
      c.mesh.position.y = 0.03;
      c.vy = -c.vy * 0.25;
      c.vx *= 0.55;
      c.vz *= 0.55;
    }
    if (c.life >= c.maxLife) {
      scene.remove(c.mesh);
      woodChips.splice(i, 1);
    }
  }

  for (let i = fallingLeaves.length - 1; i >= 0; i--) {
    const l = fallingLeaves[i];
    l.life += dt;
    const sway = Math.sin(l.life * 2.6 + l.swayPhase) * l.swayAmp;
    l.mesh.position.x += (l.vx + sway) * dt;
    l.mesh.position.y += l.vy * dt;
    l.mesh.position.z += (l.vz + Math.cos(l.life * 2.1 + l.swayPhase) * 0.5) * dt;
    l.mesh.rotation.x += l.rx * dt;
    l.mesh.rotation.y += l.ry * dt;
    if (l.mesh.position.y < 0.03) {
      l.mesh.position.y = 0.03;
      l.vy = 0;
      l.vx *= 0.8;
      l.vz *= 0.8;
      l.rx = 0;
      l.ry = 0;
    }
    if (l.life >= l.maxLife) {
      scene.remove(l.mesh);
      l.mesh.material.dispose();
      fallingLeaves.splice(i, 1);
    }
  }

  for (let i = dustPuffs.length - 1; i >= 0; i--) {
    const d = dustPuffs[i];
    d.life += dt;
    const t = d.life / d.maxLife;
    d.mesh.position.x += d.vx * dt;
    d.mesh.position.y += d.vy * (1 - t) * dt;
    d.mesh.position.z += d.vz * dt;
    d.mesh.scale.setScalar(d.baseScale * (1 + t * 1.9));
    d.mesh.material.opacity = 0.48 * (1 - t);
    if (d.life >= d.maxLife) {
      scene.remove(d.mesh);
      d.mesh.material.dispose();
      dustPuffs.splice(i, 1);
    }
  }
}

// ======================== 4 WORKSTATIONS ========================
let activeTree = null;
const buckStation = new BuckingStation(scene, audio, spawnChopChips);
const splitStation = new SplittingStation(scene, audio, spawnChopChips);
const campfireStation = new CampfireStation(scene, audio);

function showCozyBanner(text, ms = 2500) {
  roastBanner.textContent = text;
  roastBanner.classList.remove('hidden');
  if (bannerTimeout) clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => {
    roastBanner.classList.add('hidden');
  }, ms);
}

function updateInventoryUI() {
  badgeTreesEl.textContent = t('badgeTrees', { n: state.inv.treesFelled });
  badgeTrunksEl.textContent = t('badgeTrunks', { n: state.inv.trunks.length });
  badgeRoundsEl.textContent = t('badgeRounds', { n: state.inv.rounds.length });
  badgeFirewoodEl.textContent = t('badgeFirewood', { n: state.inv.firewoodCount });

  cfFirewoodCountEl.textContent = String(state.inv.firewoodCount);
  cfMarshmallowCountEl.textContent = String(state.inv.marshmallowsRoasted || 0);

  statTreesEl.textContent = String(state.inv.treesFelled);
  statTrunksEl.textContent = String(state.inv.trunks.length);
  statRoundsEl.textContent = String(state.inv.rounds.length);
  statFirewoodEl.textContent = String(state.inv.firewoodCount);
  campfireStation.syncBasketCount(state.inv.firewoodCount);
  saveInventory();
}

function refreshStageTexts() {
  if (state.stage === 'fell') {
    treeNameEl.textContent = getSpeciesName(activeTree?.species || TREE_SPECIES.pine);
    hintSub.textContent = t('hintFell');
  } else if (state.stage === 'buck') {
    hintSub.textContent = t('hintBuck');
    if (buckStation.activeTrunk && buckStation.activeTrunk.remainingCount > 0) {
      const tr = buckStation.activeTrunk;
      treeNameEl.textContent = t('buckActiveStatus', {
        sp: getSpeciesName(tr.species),
        n: tr.remainingCount,
      });
    } else {
      treeNameEl.textContent = t('buckEmptyStatus');
    }
  } else if (state.stage === 'split') {
    hintSub.textContent = t('hintSplit');
    if (splitStation.hasStandingPieces()) {
      const piece = splitStation.standingPieces[0];
      const sp = TREE_SPECIES[piece?.speciesId];
      treeNameEl.textContent = sp
        ? t('splitActiveStatus', { sp: getSpeciesName(sp) })
        : t('splitIdleStatus', { n: state.inv.rounds.length });
    } else {
      treeNameEl.textContent = t('splitEmptyStatus');
    }
  } else if (state.stage === 'campfire') {
    hintSub.textContent = t('hintCampfire');
    treeNameEl.textContent = campfireStation.getFireStageLabel();
  }
}

function applyLanguage() {
  document.documentElement.lang = getLang() === 'zh' ? 'zh-CN' : 'en';
  document.title = t('docTitle');
  if (loaderTitle) loaderTitle.textContent = t('brandTitle');

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    el.textContent = t(key);
  });

  langBtn.textContent = t('langBtnLabel');
  langBtn.title = t('langBtnTitle');
  autoCycleBtn.textContent = state.autoCycle ? t('btnAutoCycleOn') : t('btnAutoCycleOff');

  // Update 4 food chips & roast button label
  foodPicker.querySelectorAll('.food-chip').forEach((chip) => {
    const ft = getFoodText(chip.dataset.food);
    chip.textContent = ft.chip;
  });
  const curFood = campfireStation.getCurrentFood();
  const curFt = getFoodText(curFood.id);
  roastBtnText.textContent = t('btnRoastHold', { icon: curFood.icon, name: curFt.name });

  updateInventoryUI();
  refreshStageTexts();

  // Re-render open contextual toast if visible
  if (!actionToast.classList.contains('hidden')) {
    if (state.stage === 'fell' && activeTree?.fallen && !state.treeCollected) {
      showFellCollectToast();
    } else if (state.stage === 'buck' && (!buckStation.activeTrunk || buckStation.activeTrunk.remainingCount === 0)) {
      if (state.inv.trunks.length === 0) feedNextTrunkToSawhorse();
      else showBuckFinishedToast();
    } else if (state.stage === 'split' && !splitStation.hasStandingPieces() && state.inv.rounds.length === 0) {
      feedNextRoundToStump();
    } else {
      hideToast();
    }
  }
}

function showToast(title, sub, buttons) {
  toastTitle.textContent = title;
  toastSub.textContent = sub;
  toastButtons.innerHTML = '';
  for (const b of buttons) {
    const el = document.createElement('button');
    el.className = `toast-btn${b.primary ? ' primary' : ''}`;
    el.textContent = b.label;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.init();
      b.onClick();
    });
    toastButtons.appendChild(el);
  }
  actionToast.classList.remove('hidden');
}

function hideToast() {
  actionToast.classList.add('hidden');
}

// ---- STAGE 1: FELL TREE ----
function disposeTree(tree) {
  if (!tree) return;
  scene.remove(tree.root);
  tree.root.traverse((obj) => {
    if (obj.isMesh && obj.geometry) obj.geometry.dispose();
  });
}

function spawnTree(speciesId = state.speciesId) {
  disposeTree(activeTree);

  state.speciesId = speciesId;
  state.treeSerial++;
  state.treeCollected = false;
  activeTree = createActiveTree(speciesId, state.treeSerial);
  activeTree.root.visible = state.stage === 'fell';
  scene.add(activeTree.root);

  if (state.stage === 'fell') {
    state.targetDistance = 5.2;
    state.targetCamHeight = 1.72;
    state.targetLookY = 2.4;
    treeNameEl.textContent = getSpeciesName(activeTree.species);
    notchBarFill.style.width = '0%';
    hideToast();
  }

  document.querySelectorAll('#species-selector .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.species === speciesId);
  });
}

function collectCurrentFelledTree(goToBuck = false) {
  if (!activeTree || !activeTree.fallen || state.treeCollected) {
    if (goToBuck) switchStage('buck');
    return;
  }
  state.treeCollected = true;
  const sp = activeTree.species;
  const roundsCount = sp.id === 'oak' ? 6 : sp.id === 'birch' ? 4 : 5;
  state.inv.trunks.push({
    speciesId: sp.id,
    radius: activeTree.radius,
    roundsCount,
  });

  audio.playCollectStack();
  rebuildLogYardStackVisual();
  updateInventoryUI();

  if (goToBuck) {
    spawnNextTree();
    switchStage('buck');
  } else {
    spawnNextTree();
  }
}

function spawnNextTree() {
  let nextSp = state.speciesId;
  if (state.autoCycle) {
    const idx = SPECIES_ORDER.indexOf(state.speciesId);
    nextSp = SPECIES_ORDER[(idx + 1) % SPECIES_ORDER.length];
  }
  spawnTree(nextSp);
}

// ---- STAGE 2: BUCK INTO ROUNDS ----
function showBuckFinishedToast() {
  const btns = [];
  if (state.inv.trunks.length > 0) {
    btns.push({
      label: t('buckBtnNextTrunk', { n: state.inv.trunks.length }),
      primary: false,
      onClick: () => feedNextTrunkToSawhorse(),
    });
  }
  btns.push({
    label: t('buckBtnGoSplitCount', { n: state.inv.rounds.length }),
    primary: true,
    onClick: () => switchStage('split'),
  });
  showToast(t('buckDoneTitle'), t('buckDoneSub', { n: state.inv.rounds.length }), btns);
}

function feedNextTrunkToSawhorse() {
  if (state.inv.trunks.length === 0) {
    buckStation.clearTrunk();
    treeNameEl.textContent = t('buckEmptyStatus');
    notchBarFill.style.width = '0%';
    const btns = [
      { label: t('buckBtnBackFell'), primary: true, onClick: () => switchStage('fell') },
    ];
    if (state.inv.rounds.length > 0) {
      btns.push({
        label: t('buckBtnGoSplit', { n: state.inv.rounds.length }),
        primary: false,
        onClick: () => switchStage('split'),
      });
    }
    showToast(t('buckEmptyTitle'), t('buckEmptySub'), btns);
    return;
  }

  hideToast();
  const nextTrunk = state.inv.trunks.shift();
  updateInventoryUI();
  rebuildLogYardStackVisual();

  buckStation.loadTrunk(nextTrunk);
  audio.playCollectStack();
  const spName = getSpeciesName(TREE_SPECIES[nextTrunk.speciesId]);
  treeNameEl.textContent = t('buckActiveStatus', {
    sp: spName,
    n: buckStation.activeTrunk.remainingCount,
  });
  notchBarFill.style.width = '0%';
}

// ---- STAGE 3: SPLIT INTO FIREWOOD ----
function feedNextRoundToStump() {
  if (state.inv.rounds.length === 0) {
    treeNameEl.textContent = t('splitEmptyStatus');
    notchBarFill.style.width = '0%';
    const btns = [];
    if (state.inv.firewoodCount > 0) {
      btns.push({
        label: t('splitBtnGoFire', { n: state.inv.firewoodCount }),
        primary: true,
        onClick: () => switchStage('campfire'),
      });
    }
    if (state.inv.trunks.length > 0) {
      btns.push({
        label: t('splitBtnGoBuck', { n: state.inv.trunks.length }),
        primary: state.inv.firewoodCount === 0,
        onClick: () => switchStage('buck'),
      });
    }
    btns.push({
      label: t('splitBtnGoFell'),
      primary: state.inv.firewoodCount === 0 && state.inv.trunks.length === 0,
      onClick: () => switchStage('fell'),
    });
    showToast(t('splitDoneTitle'), t('splitDoneSub', { n: state.inv.firewoodCount }), btns);
    return;
  }

  hideToast();
  const nextRound = state.inv.rounds.shift();
  updateInventoryUI();
  splitStation.loadRound(nextRound);
  const spName = getSpeciesName(TREE_SPECIES[nextRound.speciesId]);
  treeNameEl.textContent = t('splitActiveStatus', { sp: spName });
  notchBarFill.style.width = '100%';
}

// ---- STAGE 4: CAMPFIRE & MARSHMALLOW ROAST ----
function tossOneFirewoodIntoCampfire() {
  audio.init();
  if (state.inv.firewoodCount <= 0) {
    showToast(t('fireEmptyTitle'), t('fireEmptySub'), [
      {
        label:
          state.inv.rounds.length > 0
            ? t('fireBtnGoSplit', { n: state.inv.rounds.length })
            : t('fireBtnGoFell'),
        primary: true,
        onClick: () => switchStage(state.inv.rounds.length > 0 ? 'split' : 'fell'),
      },
      { label: t('fireBtnWatchEmbers'), primary: false, onClick: () => hideToast() },
    ]);
    return;
  }
  hideToast();
  state.inv.firewoodCount--;
  splitStation.removeBilletFromRack();
  const order = ['pine', 'maple', 'birch', 'oak'];
  campfireStation.tossFirewood(order[state.inv.firewoodCount % order.length]);
  updateInventoryUI();
}

function pourForestTea() {
  audio.init();
  if (!campfireStation.isKettleBoiling()) {
    const temp = campfireStation.getKettleTemp();
    showCozyBanner(t('teaNotBoiled', { t: temp }), 2400);
    return;
  }
  campfireStation.pourOneCup();
  audio.playTeaPour();
  const flavors = t('teaFlavors');
  const flavor = flavors[teaCupCounter % flavors.length];
  teaCupCounter++;
  showCozyBanner(t('teaPoured', { flavor, n: teaCupCounter }), 3000);
}

function handleRoastRelease() {
  roastHoldBtn.classList.remove('roasting');
  const res = campfireStation.finishRoastCheck();
  const ft = getFoodText(res.food.id);
  if (res.outcome === 'perfect') {
    state.inv.marshmallowsRoasted = (state.inv.marshmallowsRoasted || 0) + 1;
    updateInventoryUI();
    showCozyBanner(
      ft.perfectBanner + t('roastPerfectSuffix', { n: state.inv.marshmallowsRoasted }),
      2800
    );
  } else if (res.outcome === 'charred') {
    showCozyBanner(ft.charredBanner, 2500);
  } else if (res.outcome === 'underdone') {
    showCozyBanner(t('roastUnderdone', { name: ft.name }), 2000);
  }
}

// ---- UNIFIED STAGE SWITCHER ----
function switchStage(nextStage) {
  const prevStage = state.stage;
  state.stage = nextStage;
  state.autoFeedTimer = -1;
  state.swing.active = false;
  hideToast();
  roastBanner.classList.add('hidden');

  document.querySelectorAll('.stage-tab').forEach((tab) => {
    const active = tab.dataset.stage === nextStage;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  if (activeTree) activeTree.root.visible = nextStage === 'fell';
  buckStation.setVisible(nextStage === 'buck');
  splitStation.setVisible(nextStage === 'split');
  campfireStation.setVisible(nextStage === 'campfire');
  axeRig.visible = nextStage !== 'campfire';
  motePoints.visible = nextStage !== 'campfire';
  campfireDock.classList.toggle('hidden', nextStage !== 'campfire');

  // Smoothly switch to starlit twilight for Campfire, restore day atmosphere for Stages 1-3
  if (nextStage === 'campfire' && prevStage !== 'campfire') {
    applyAtmosphere('campfire', false);
    audio.setCampfireAmbience(true, campfireStation.fireHeat);
  } else if (nextStage !== 'campfire' && prevStage === 'campfire') {
    applyAtmosphere(state.dayAtmosphere, true);
    audio.setCampfireAmbience(false, 0);
  }

  // Toggle species arrows only in Fell mode
  const isFell = nextStage === 'fell';
  prevTreeBtn.classList.toggle('hidden', !isFell);
  nextTreeBtn.classList.toggle('hidden', !isFell);
  notchBarWrap.classList.toggle('hidden', nextStage === 'split');
  subSep.classList.toggle('hidden', nextStage === 'split');

  hintSub.classList.remove('faded');

  if (nextStage === 'fell') {
    state.targetYaw = 0.35;
    state.targetDistance = activeTree?.fallen ? 8.4 : 5.2;
    state.targetCamHeight = 1.72;
    state.targetLookY = activeTree?.fallen ? 2.7 : 2.4;
    treeNameEl.textContent = getSpeciesName(activeTree?.species || TREE_SPECIES.pine);
    notchBarFill.style.width = activeTree ? `${Math.round(activeTree.cutProgress * 100)}%` : '0%';
    hintSub.textContent = t('hintFell');
    if (activeTree && activeTree.fallen && activeTree.hasCrashed && !state.treeCollected) {
      showFellCollectToast();
    }
  } else if (nextStage === 'buck') {
    state.targetYaw = 0.22;
    state.targetDistance = 3.9;
    state.targetCamHeight = 2.05;
    state.targetLookY = 1.05;
    hintSub.textContent = t('hintBuck');
    if (!buckStation.activeTrunk || buckStation.activeTrunk.remainingCount === 0) {
      feedNextTrunkToSawhorse();
    } else {
      const tr = buckStation.activeTrunk;
      treeNameEl.textContent = t('buckActiveStatus', {
        sp: getSpeciesName(tr.species),
        n: tr.remainingCount,
      });
      notchBarFill.style.width = `${Math.round(tr.cutProgress * 100)}%`;
    }
  } else if (nextStage === 'split') {
    state.targetYaw = 0.42;
    state.targetDistance = 2.7;
    state.targetCamHeight = 2.15;
    state.targetLookY = 0.96;
    hintSub.textContent = t('hintSplit');
    if (!splitStation.hasStandingPieces()) {
      feedNextRoundToStump();
    } else {
      treeNameEl.textContent = t('splitIdleStatus', { n: state.inv.rounds.length });
    }
  } else if (nextStage === 'campfire') {
    state.targetYaw = 0.38;
    state.targetDistance = 3.25;
    state.targetCamHeight = 1.48;
    state.targetLookY = 0.56;
    campfireStation.syncBasketCount(state.inv.firewoodCount);
    treeNameEl.textContent = campfireStation.getFireStageLabel();
    notchBarFill.style.width = `${Math.round(campfireStation.fireHeat * 100)}%`;
    hintSub.textContent = t('hintCampfire');
  }
}

function showFellCollectToast() {
  const spName = getSpeciesName(activeTree?.species);
  showToast(t('fellTitle'), t('fellSub', { sp: spName }), [
    {
      label: IS_MOBILE ? t('fellBtnCollectMobile') : t('fellBtnCollectDesktop'),
      primary: true,
      onClick: () => collectCurrentFelledTree(false),
    },
    {
      label: t('fellBtnGoBuck'),
      primary: false,
      onClick: () => collectCurrentFelledTree(true),
    },
  ]);
}

// ======================== CHOP ACTIONS ACROSS ALL 3 STAGES ========================
function triggerStageAction(isPower = false, explicitSplitInfo = null) {
  if (state.swing.active && !state.swing.impacted) return;
  audio.init();

  if (state.stage === 'fell') {
    if (!activeTree || activeTree.fallen) return;
    audio.playAxeWhoosh(isPower);
    state.swing.active = true;
    state.swing.mode = 'side';
    state.swing.elapsed = 0;
    state.swing.impacted = false;
    state.swing.isPower = isPower;
    state.swing.swingAngle = Math.atan2(Math.cos(state.yaw), Math.sin(state.yaw));
  } else if (state.stage === 'buck') {
    if (!buckStation.activeTrunk || buckStation.activeTrunk.remainingCount <= 0) return;
    audio.playAxeWhoosh(isPower);
    state.swing.active = true;
    state.swing.mode = 'overhead';
    state.swing.elapsed = 0;
    state.swing.impacted = false;
    state.swing.isPower = isPower;
  } else if (state.stage === 'split') {
    const info = explicitSplitInfo || splitStation.hoverInfo || splitStation.getFallbackTarget(camera);
    if (!info) return;
    audio.playAxeWhoosh(false);
    state.swing.active = true;
    state.swing.mode = 'overhead';
    state.swing.elapsed = 0;
    state.swing.impacted = false;
    state.swing.isPower = false;
    state.swing.pendingSplitInfo = info;
  }
}

function executeStageImpact() {
  const isPower = state.swing.isPower;

  if (state.stage === 'fell') {
    if (!activeTree || activeTree.fallen) return;
    const sp = activeTree.species;
    const delta = (1 / sp.chopsNeeded) * (isPower ? 1.78 : 1.0);
    const chopAngle = state.swing.swingAngle;

    addTreeChopAtAngle(activeTree, chopAngle, delta);
    notchBarFill.style.width = `${Math.round(activeTree.cutProgress * 100)}%`;

    const dx = Math.cos(chopAngle);
    const dz = Math.sin(chopAngle);
    const hitPos = new THREE.Vector3(dx * activeTree.radius * 0.78, CHOP_Y, dz * activeTree.radius * 0.78);

    audio.playChopHit(activeTree.cutProgress, isPower);
    spawnChopChips(hitPos, dx, dz, sp.chipColor, isPower ? 28 : 16, isPower);
    spawnCanopyLeaves(0, sp.height * 0.62, 0, sp.leafColors, isPower ? 18 : 9, 2.5);

    const shudderForce = isPower ? 0.42 : 0.24;
    activeTree.shudderVX += -dz * shudderForce;
    activeTree.shudderVZ += dx * shudderForce;
    state.shakeTime = isPower ? 0.22 : 0.14;
    state.shakeAmp = isPower ? 0.075 : 0.036;

    if (activeTree.cutProgress >= 0.995) {
      convertTreeToFalling(activeTree);
      audio.playTimberCreak(1.25);
      state.targetDistance = 8.4;
      state.targetLookY = 2.7;
      state.targetYaw += 1.05;
      state.inv.treesFelled++;
      updateInventoryUI();
    }
  } else if (state.stage === 'buck') {
    const res = buckStation.applyChop(isPower);
    state.shakeTime = isPower ? 0.18 : 0.12;
    state.shakeAmp = isPower ? 0.05 : 0.025;

    if (res.severedRound) {
      state.inv.rounds.push({
        speciesId: res.severedRound.speciesId,
        radius: res.severedRound.radius,
        height: res.severedRound.height,
      });
      if (res.severedRound.bonusLastRound) {
        state.inv.rounds.push(res.severedRound.bonusLastRound);
      }
      updateInventoryUI();
    }

    if (res.trunkFinished) {
      notchBarFill.style.width = '100%';
      treeNameEl.textContent = t('buckDoneStatus');
      showBuckFinishedToast();
    } else if (buckStation.activeTrunk) {
      const tr = buckStation.activeTrunk;
      treeNameEl.textContent = t('buckActiveStatus', {
        sp: getSpeciesName(tr.species),
        n: tr.remainingCount,
      });
      notchBarFill.style.width = `${Math.round(tr.cutProgress * 100)}%`;
    }
  } else if (state.stage === 'split') {
    const res = splitStation.executeSplit(state.swing.pendingSplitInfo);
    state.swing.pendingSplitInfo = null;
    state.shakeTime = 0.14;
    state.shakeAmp = 0.022;

    if (res.firewoodAdded > 0) {
      state.inv.firewoodCount += res.firewoodAdded;
      updateInventoryUI();
    }
    if (res.roundCompleted) {
      state.autoFeedTimer = 0.75;
    }
  }
}

// ======================== ATMOSPHERE & UI ========================
function applyAtmosphere(mode, saveAsDay = true) {
  const cfg = ATMOSPHERES[mode] || ATMOSPHERES.morning;
  state.atmosphere = mode;
  if (saveAsDay && mode !== 'campfire') {
    state.dayAtmosphere = mode;
  }

  skyUniforms.uZenith.value.setHex(cfg.zenith);
  skyUniforms.uHorizon.value.setHex(cfg.horizon);
  skyUniforms.uSunGlow.value.setHex(cfg.sunGlow);
  skyUniforms.uSunDir.value.set(...cfg.sunPos).normalize();

  scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);
  hemiLight.color.setHex(cfg.hemiSky);
  hemiLight.groundColor.setHex(cfg.hemiGround);
  hemiLight.intensity = cfg.hemiInt;
  sunLight.color.setHex(cfg.sunColor);
  sunLight.intensity = cfg.sunInt;
  sunLight.position.set(...cfg.sunPos);

  sunbeamUniforms.uColor.value.setHex(cfg.rayColor);
  sunbeamUniforms.uOpacity.value = cfg.rayOpacity;

  const ridgeObj = scene.getObjectByName('distant-ridge');
  if (ridgeObj) ridgeObj.material.color.setHex(cfg.ridgeColor);

  renderer.toneMappingExposure = cfg.exposure;
  rebuildEnvironmentReflections();

  if (mode !== 'campfire') {
    document.querySelectorAll('#atmo-selector .chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.atmo === mode);
    });
  }
}

function setupUI() {
  // Top 3-stage switcher tabs
  document.querySelectorAll('.stage-tab').forEach((tab) => {
    tab.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.init();
      switchStage(tab.dataset.stage);
    });
  });

  menuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.init();
    const hidden = menuPanel.classList.toggle('hidden');
    menuBtn.setAttribute('aria-expanded', String(!hidden));
  });

  soundBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.init();
    const muted = !audio.muted;
    audio.setMuted(muted);
    iconSoundOn.classList.toggle('hidden', muted);
    iconSoundOff.classList.toggle('hidden', !muted);
  });

  langBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleLang();
    applyLanguage();
  });

  prevTreeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.init();
    const idx = SPECIES_ORDER.indexOf(state.speciesId);
    spawnTree(SPECIES_ORDER[(idx - 1 + SPECIES_ORDER.length) % SPECIES_ORDER.length]);
  });

  nextTreeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.init();
    const idx = SPECIES_ORDER.indexOf(state.speciesId);
    spawnTree(SPECIES_ORDER[(idx + 1) % SPECIES_ORDER.length]);
  });

  document.getElementById('spawn-next-btn').addEventListener('click', () => {
    audio.init();
    switchStage('fell');
    spawnNextTree();
  });

  autoCycleBtn.addEventListener('click', () => {
    state.autoCycle = !state.autoCycle;
    autoCycleBtn.textContent = state.autoCycle ? t('btnAutoCycleOn') : t('btnAutoCycleOff');
  });

  document.getElementById('reset-save-btn').addEventListener('click', () => {
    state.inv = { treesFelled: 0, trunks: [], rounds: [], firewoodCount: 0, marshmallowsRoasted: 0 };
    updateInventoryUI();
    rebuildLogYardStackVisual();
    buckStation.clearTrunk();
    buckStation.clearFallingRounds();
    splitStation.loadRound(null);
    splitStation.populateRackCount(0);
    switchStage('fell');
    spawnTree('pine');
  });

  tossLogBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    tossOneFirewoodIntoCampfire();
  });

  roastHoldBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    audio.init();
    roastHoldBtn.classList.add('roasting');
    campfireStation.setRoasting(true);
  });

  const endButtonRoast = (e) => {
    if (!campfireStation.isRoasting) return;
    e.stopPropagation();
    handleRoastRelease();
  };
  roastHoldBtn.addEventListener('pointerup', endButtonRoast);
  roastHoldBtn.addEventListener('pointerleave', endButtonRoast);
  roastHoldBtn.addEventListener('pointercancel', endButtonRoast);

  pourTeaBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    pourForestTea();
  });

  foodPicker.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-food]');
    if (!btn) return;
    e.stopPropagation();
    audio.init();
    const id = btn.dataset.food;
    campfireStation.setFoodType(id);
    const f = campfireStation.getCurrentFood();
    const ft = getFoodText(id);
    roastBtnText.textContent = t('btnRoastHold', { icon: f.icon, name: ft.name });
    foodPicker.querySelectorAll('.food-chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.food === id);
    });
  });

  document.getElementById('species-selector').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-species]');
    if (!btn) return;
    audio.init();
    switchStage('fell');
    spawnTree(btn.dataset.species);
  });

  document.getElementById('atmo-selector').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-atmo]');
    if (!btn) return;
    audio.init();
    state.dayAtmosphere = btn.dataset.atmo;
    if (state.stage !== 'campfire') {
      applyAtmosphere(btn.dataset.atmo, true);
    }
  });

  // Pointer interactions
  wrap.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (!menuPanel.classList.contains('hidden')) {
      menuPanel.classList.add('hidden');
      menuBtn.setAttribute('aria-expanded', 'false');
    }
    audio.init();
    state.pointerDown = true;
    state.isDragging = false;
    state.downX = e.clientX;
    state.downY = e.clientY;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    state.holdTime = 0;
    updatePointerNDC(e.clientX, e.clientY);
  });

  window.addEventListener('pointermove', (e) => {
    updatePointerNDC(e.clientX, e.clientY);
    if (!state.pointerDown) return;
    const totalMove = Math.hypot(e.clientX - state.downX, e.clientY - state.downY);
    if (totalMove > 7) {
      state.isDragging = true;
      wrap.classList.add('dragging');
      chargeWrap.classList.add('hidden');
      if (state.stage === 'campfire' && campfireStation.isRoasting) {
        campfireStation.setRoasting(false);
      }
    }
    if (state.isDragging) {
      const dx = e.clientX - state.lastX;
      state.targetYaw -= dx * 0.0068;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (!state.pointerDown) return;
    const wasDragging = state.isDragging;
    const held = state.holdTime;
    state.pointerDown = false;
    state.isDragging = false;
    state.holdTime = 0;
    wrap.classList.remove('dragging');
    chargeWrap.classList.add('hidden');

    if (!wasDragging) {
      updatePointerNDC(e.clientX, e.clientY);
      if (state.stage === 'fell') {
        if (activeTree && activeTree.fallen && activeTree.hasCrashed && !state.treeCollected) {
          collectCurrentFelledTree(false);
        } else {
          triggerStageAction(held >= 0.42);
        }
      } else if (state.stage === 'buck') {
        triggerStageAction(held >= 0.42);
      } else if (state.stage === 'split') {
        const info = splitStation.updateHover(raycaster, camera, state.pointerNDC, true);
        if (info) triggerStageAction(false, info);
      } else if (state.stage === 'campfire') {
        if (campfireStation.isRoasting || held >= 0.28) {
          handleRoastRelease();
        } else {
          // Quick tap: check if user clicked cast-iron kettle or stone fire pit!
          raycaster.setFromCamera(state.pointerNDC, camera);
          if (raycaster.intersectObjects(campfireStation.kettleTargets, false).length > 0) {
            pourForestTea();
          } else {
            tossOneFirewoodIntoCampfire();
          }
        }
      }
    }
  });

  wrap.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      state.targetDistance = Math.max(
        2.1,
        Math.min(8.8, state.targetDistance + e.deltaY * 0.002)
      );
    },
    { passive: false }
  );

  window.addEventListener('keydown', (e) => {
    if (e.key === '1') switchStage('fell');
    else if (e.key === '2') switchStage('buck');
    else if (e.key === '3') switchStage('split');
    else if (e.key === '4') switchStage('campfire');
    else if ((e.key === 'r' || e.key === 'R') && state.stage === 'campfire' && !e.repeat) {
      audio.init();
      roastHoldBtn.classList.add('roasting');
      campfireStation.setRoasting(true);
    } else if (e.code === 'Space') {
      e.preventDefault();
      audio.init();
      if (state.stage === 'campfire') {
        tossOneFirewoodIntoCampfire();
      } else if (state.stage === 'fell' && activeTree?.fallen && activeTree?.hasCrashed) {
        collectCurrentFelledTree(false);
      } else {
        triggerStageAction(e.shiftKey);
      }
    } else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
      state.targetYaw -= 0.35;
    } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
      state.targetYaw += 0.35;
    } else if (e.key === 'n' || e.key === 'N') {
      audio.init();
      switchStage('fell');
      spawnNextTree();
    } else if (e.key === 'l' || e.key === 'L') {
      toggleLang();
      applyLanguage();
    } else if (e.key === 'm' || e.key === 'M') {
      audio.init();
      const muted = !audio.muted;
      audio.setMuted(muted);
      iconSoundOn.classList.toggle('hidden', muted);
      iconSoundOff.classList.toggle('hidden', !muted);
    }
  });

  window.addEventListener('keyup', (e) => {
    if ((e.key === 'r' || e.key === 'R') && state.stage === 'campfire' && campfireStation.isRoasting) {
      handleRoastRelease();
    }
  });

  window.addEventListener('resize', () => {
    updateResponsiveCamera();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

function updatePointerNDC(cx, cy) {
  state.pointerNDC.x = (cx / window.innerWidth) * 2 - 1;
  state.pointerNDC.y = -(cy / window.innerHeight) * 2 + 1;
}

// ======================== ANIMATION & PHYSICS LOOP ========================
const clock = new THREE.Clock();
const raycaster = new THREE.Raycaster();
const camForward = new THREE.Vector3();
const camRight = new THREE.Vector3();
const camUp = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();

function updateChargeUI(dt) {
  if (state.stage === 'campfire' && state.pointerDown && !state.isDragging) {
    state.holdTime += dt;
    if (state.holdTime > 0.24 && !campfireStation.isRoasting) {
      campfireStation.setRoasting(true);
      roastHoldBtn.classList.add('roasting');
    }
    return;
  }

  const canCharge =
    (state.stage === 'fell' && activeTree && !activeTree.fallen) ||
    (state.stage === 'buck' && buckStation.activeTrunk && buckStation.activeTrunk.remainingCount > 0);

  if (state.pointerDown && !state.isDragging && canCharge) {
    state.holdTime += dt;
    if (state.holdTime > 0.16) {
      chargeWrap.classList.remove('hidden');
      const frac = Math.min(1, (state.holdTime - 0.16) / 0.34);
      chargeArc.style.strokeDashoffset = String(163.36 * (1 - frac));
      const ready = frac >= 0.85;
      chargeWrap.classList.toggle('ready', ready);
      chargeLabel.textContent = ready ? t('chargeReady') : t('chargeHold');
    }
  }
}

function updateAxeRig(dt, elapsed) {
  camera.updateMatrixWorld();
  camera.getWorldDirection(camForward);
  camRight.crossVectors(camForward, camera.up).normalize();
  camUp.crossVectors(camRight, camForward).normalize();

  const isPortrait = camera.aspect < 0.85;
  axeRig.position
    .copy(camera.position)
    .addScaledVector(camForward, isPortrait ? 1.24 : 1.32)
    .addScaledVector(camRight, isPortrait ? 0.34 : 0.5)
    .addScaledVector(camUp, isPortrait ? -0.48 : -0.44);
  axeRig.quaternion.copy(camera.quaternion);

  const breath = Math.sin(elapsed * 2.2) * 0.028;
  const isOverheadStage = state.stage === 'buck' || state.stage === 'split';

  let rotZ = isOverheadStage ? -0.18 + breath : -0.35 + breath;
  let rotY = isOverheadStage ? 1.35 : 0.25;
  let rotX = isOverheadStage ? 0.22 : -0.18;
  let offsetX = 0;
  let offsetY = 0;

  // Power charge pullback (Fell & Buck)
  if (state.pointerDown && !state.isDragging && state.holdTime > 0.12 && state.stage !== 'split') {
    const ch = Math.min(1, (state.holdTime - 0.12) / 0.38);
    if (isOverheadStage) {
      rotX = 0.22 + ch * 0.82;
      offsetY = ch * 0.18;
    } else {
      rotZ = -0.35 - ch * 0.72;
      rotY = 0.25 - ch * 0.45;
      offsetX = ch * 0.18;
    }
  }

  const sw = state.swing;
  if (sw.active) {
    sw.elapsed += dt;
    const pullDur = sw.isPower ? 0.045 : 0.055;
    const strikeDur = sw.isPower ? 0.095 : 0.11;
    const holdDur = 0.04;
    const recDur = 0.2;
    const impactT = pullDur + strikeDur;
    const totalT = impactT + holdDur + recDur;

    if (sw.mode === 'side') {
      if (sw.elapsed < pullDur) {
        const t = sw.elapsed / pullDur;
        rotZ = -0.45 - t * 0.58;
        rotY = 0.2 - t * 0.35;
        offsetX = t * 0.14;
      } else if (sw.elapsed < impactT) {
        const t = (sw.elapsed - pullDur) / strikeDur;
        const ease = t * t * t;
        rotZ = -1.03 + ease * 2.15;
        rotY = -0.15 + ease * 0.85;
        rotX = -0.18 - ease * 0.35;
        offsetX = 0.14 - ease * 0.46;
      } else {
        if (!sw.impacted) {
          sw.impacted = true;
          executeStageImpact();
        }
        if (sw.elapsed < impactT + holdDur) {
          rotZ = 1.12; rotY = 0.7; rotX = -0.53; offsetX = -0.32;
        } else {
          const t = Math.min(1, (sw.elapsed - impactT - holdDur) / recDur);
          const ease = 1 - Math.pow(1 - t, 2);
          rotZ = 1.12 - ease * 1.47;
          rotY = 0.7 - ease * 0.45;
          rotX = -0.53 + ease * 0.35;
          offsetX = -0.32 + ease * 0.32;
        }
      }
    } else {
      // Crisp overhead vertical chop for Stage 2 (Bucking) & Stage 3 (Splitting)!
      rotY = 1.48;
      rotZ = -0.06;
      if (sw.elapsed < pullDur) {
        const t = sw.elapsed / pullDur;
        rotX = 0.28 + t * 0.78;
        offsetY = t * 0.2;
        offsetX = -t * 0.18;
      } else if (sw.elapsed < impactT) {
        const t = (sw.elapsed - pullDur) / strikeDur;
        const ease = t * t * t;
        rotX = 1.06 - ease * 2.38;
        offsetY = 0.2 - ease * 0.34;
        offsetX = -0.18 - ease * 0.18;
      } else {
        if (!sw.impacted) {
          sw.impacted = true;
          executeStageImpact();
        }
        if (sw.elapsed < impactT + holdDur) {
          rotX = -1.32; offsetY = -0.14; offsetX = -0.36;
        } else {
          const t = Math.min(1, (sw.elapsed - impactT - holdDur) / recDur);
          const ease = 1 - Math.pow(1 - t, 2);
          rotX = -1.32 + ease * 1.54;
          offsetY = -0.14 + ease * 0.14;
          offsetX = -0.36 + ease * 0.36;
        }
      }
    }

    if (sw.elapsed >= totalT) {
      sw.active = false;
    }
  }

  axeSwingPivot.position.set(offsetX, offsetY, 0);
  axeSwingPivot.rotation.set(rotX, rotY, rotZ);
}

function updateActiveTreePhysics(dt, elapsed) {
  if (!activeTree || !activeTree.root.visible) return;

  if (!activeTree.fallen) {
    const k = 90;
    const d = 8.5;
    activeTree.shudderVX += (-k * activeTree.shudderX - d * activeTree.shudderVX) * dt;
    activeTree.shudderVZ += (-k * activeTree.shudderZ - d * activeTree.shudderVZ) * dt;
    activeTree.shudderX += activeTree.shudderVX * dt;
    activeTree.shudderZ += activeTree.shudderVZ * dt;

    const windX = Math.sin(elapsed * 0.9) * 0.008;
    const windZ = Math.cos(elapsed * 0.75) * 0.006;

    const leanAmt = Math.max(0, activeTree.cutProgress - 0.62) * 0.12;
    const dx = Math.cos(activeTree.notchAngle);
    const dz = Math.sin(activeTree.notchAngle);

    activeTree.swayGroup.rotation.x = activeTree.shudderX + windX + dz * leanAmt;
    activeTree.swayGroup.rotation.z = activeTree.shudderZ + windZ - dx * leanAmt;
  } else if (activeTree.fallPivot) {
    const maxAngle = Math.PI * 0.485;
    if (!activeTree.hasCrashed || activeTree.bounceCount < 2) {
      const gTorque = 4.8 * Math.sin(Math.max(0.18, activeTree.fallAngle));
      activeTree.fallVel += gTorque * dt;
      activeTree.fallAngle += activeTree.fallVel * dt;

      if (activeTree.fallAngle >= maxAngle) {
        activeTree.fallAngle = maxAngle;
        if (!activeTree.hasCrashed) {
          activeTree.hasCrashed = true;
          activeTree.bounceCount = 1;
          activeTree.fallVel = -activeTree.fallVel * 0.16;

          const fdx = Math.cos(activeTree.notchAngle);
          const fdz = Math.sin(activeTree.notchAngle);
          const sp = activeTree.species;

          audio.playTreeCrash(activeTree.radius / 0.4);
          spawnCrashDust(fdx, fdz, sp.height);
          spawnCanopyLeaves(fdx * (sp.height * 0.62), 1.4, fdz * (sp.height * 0.62), sp.leafColors, 55, 3.8);

          state.shakeTime = 0.48;
          state.shakeAmp = 0.14;
          showFellCollectToast();
        } else {
          activeTree.bounceCount++;
          activeTree.fallVel = 0;
        }
      }
      tmpQuat.setFromAxisAngle(activeTree.fallAxis, activeTree.fallAngle);
      activeTree.fallPivot.quaternion.copy(tmpQuat);
    }
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;

  const damp = 1 - Math.exp(-7.5 * dt);
  state.yaw += (state.targetYaw - state.yaw) * damp;
  state.distance += (state.targetDistance - state.distance) * damp;
  state.camHeight += (state.targetCamHeight - state.camHeight) * damp;
  state.lookY += (state.targetLookY - state.lookY) * damp;

  let shakeX = 0;
  let shakeY = 0;
  if (state.shakeTime > 0) {
    state.shakeTime = Math.max(0, state.shakeTime - dt);
    const decay = Math.min(1, state.shakeTime / 0.35);
    shakeY = Math.sin(elapsed * 42) * state.shakeAmp * decay;
    shakeX = Math.cos(elapsed * 37) * state.shakeAmp * 0.6 * decay;
  }

  camera.position.set(
    Math.sin(state.yaw) * state.distance + shakeX,
    state.camHeight + (state.stage === 'fell' ? (state.distance - 4.4) * 0.22 : 0) + shakeY,
    Math.cos(state.yaw) * state.distance
  );
  camera.lookAt(0, state.lookY + shakeY * 0.4, 0);

  updateChargeUI(dt);
  if (state.stage !== 'campfire') {
    updateAxeRig(dt, elapsed);
  }
  updateActiveTreePhysics(dt, elapsed);
  buckStation.update(dt, elapsed);
  splitStation.update(dt);
  campfireStation.update(dt, elapsed, camera);

  if (state.stage === 'campfire') {
    treeNameEl.textContent = campfireStation.getFireStageLabel();
    notchBarFill.style.width = `${Math.round(campfireStation.fireHeat * 100)}%`;
    audio.setCampfireAmbience(true, campfireStation.fireHeat);

    const boiling = campfireStation.isKettleBoiling();
    const temp = campfireStation.getKettleTemp();
    pourTeaBtn.classList.toggle('tea-ready', boiling);
    teaBtnText.textContent = boiling ? t('btnTeaPour') : t('btnTeaBoiling', { t: temp });

    const showRoastMeter = campfireStation.isRoasting || campfireStation.toastLevel > 0.04;
    roastMeterWrap.classList.toggle('hidden', !showRoastMeter);
    if (showRoastMeter) {
      const rs = campfireStation.getRoastStatus();
      roastMeterLabel.textContent = rs.label;
      roastMeterThumb.style.left = `${Math.round(campfireStation.toastLevel * 100)}%`;
    }
  }

  if (state.stage === 'split') {
    const canHover = !state.isDragging && (!state.swing.active || state.swing.impacted);
    splitStation.updateHover(raycaster, camera, state.pointerNDC, canHover);
    if (state.autoFeedTimer > 0) {
      state.autoFeedTimer -= dt;
      if (state.autoFeedTimer <= 0) {
        state.autoFeedTimer = -1;
        feedNextRoundToStump();
      }
    }
  }

  updateParticles(dt, elapsed);
  renderer.render(scene, camera);
}

// ======================== BOOTSTRAP ========================
async function boot() {
  applyLanguage();
  const yieldFrame = () => new Promise((r) => setTimeout(r, 16));
  loaderBar.style.width = '18%';
  loaderStatus.textContent = t('loaderInit');
  await yieldFrame();

  loaderStatus.textContent = t('loaderForest');
  buildSunbeams();
  buildRealisticForest();
  loaderBar.style.width = '58%';
  await yieldFrame();

  loaderStatus.textContent = t('loaderGear');
  buildFellingAxe();
  applyAtmosphere('morning');
  loaderBar.style.width = '84%';
  await yieldFrame();

  setupUI();
  updateInventoryUI();
  rebuildLogYardStackVisual();
  splitStation.populateRackCount(state.inv.firewoodCount);
  spawnTree('pine');
  applyLanguage();

  loaderBar.style.width = '100%';
  loaderStatus.textContent = t('loaderReady');
  animate();

  setTimeout(() => {
    loaderEl.classList.add('fade-out');
  }, 180);
}

boot();
