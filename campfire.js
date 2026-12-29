import * as THREE from 'three';
import { getSpeciesAssets } from './trees.js';
import { createMossyRockTexture, IS_MOBILE } from './textures.js';
import { t, getFoodText } from './i18n.js';

const MAX_BURNING_LOGS = 9;
const SPARK_COUNT = 75;
const FIREFLY_COUNT = 48;
const STEAM_COUNT = 22;

export const ROAST_FOODS = {
  marshmallow: {
    id: 'marshmallow',
    icon: '🍡',
    name: '棉花糖',
    rawLabel: '雪白软绵',
    warmLabel: '微微上色…',
    perfectLabel: '焦糖金黄 · 松手出炉!',
    charredLabel: '烤成小黑炭啦!',
    perfectBanner: '✦ 焦糖流心棉花糖 · 完美出炉！✦',
    charredBanner: '💨 棉花糖烤成小黑炭啦 · 换一颗继续烤',
    colors: [0xfffaf2, 0xf2cb82, 0xc46e22, 0x261a14],
    emissive: 0x883a08,
    roastSpeed: 1.0,
  },
  sweetpotato: {
    id: 'sweetpotato',
    icon: '🍠',
    name: '红薯',
    rawLabel: '紫皮生红薯',
    warmLabel: '烘出薯香…',
    perfectLabel: '焦皮流蜜 · 松手出炉!',
    charredLabel: '皮烤黑啦!',
    perfectBanner: '✦ 焦皮流蜜烤红薯 · 软糯出炉！✦',
    charredBanner: '💨 红薯烤成黑炭球啦 · 换一个继续烘',
    colors: [0x9c3f52, 0x7e2e36, 0x522116, 0x1c1412],
    emissive: 0x9c4808,
    roastSpeed: 0.85,
  },
  sausage: {
    id: 'sausage',
    icon: '🌭',
    name: '香肠',
    rawLabel: '鲜嫩生肠',
    warmLabel: '滋滋冒油…',
    perfectLabel: '外焦里嫩 · 松手出炉!',
    charredLabel: '烤糊啦!',
    perfectBanner: '✦ 炭烤香肠外焦里嫩 · 滋滋爆汁！✦',
    charredBanner: '💨 香肠烤糊啦 · 换一根再来',
    colors: [0xd45b46, 0xb53c26, 0x732110, 0x221410],
    emissive: 0x992e08,
    roastSpeed: 0.95,
  },
  corn: {
    id: 'corn',
    icon: '🌽',
    name: '玉米',
    rawLabel: '水嫩甜玉米',
    warmLabel: '奶香微焦…',
    perfectLabel: '金黄焦斑 · 松手出炉!',
    charredLabel: '烤焦啦!',
    perfectBanner: '✦ 焦香甜玉米 · 奶香金黄出炉！✦',
    charredBanner: '💨 玉米烤黑啦 · 换一根鲜玉米',
    colors: [0xf7dc5c, 0xebb534, 0xc47316, 0x291c12],
    emissive: 0x8a4406,
    roastSpeed: 0.9,
  },
};

/**
 * Stage 4 Workstation: Starlit Woodland Campfire, Cast-Iron Kettle & Marshmallow Roasting (林间篝火围炉).
 * Consumes split firewood from inventory: toss billets into the stone hearth to stoke the flames,
 * boil forest tea in the hanging cast-iron kettle, and hold to toast marshmallows to golden caramel!
 */
export class CampfireStation {
  constructor(parentScene, audio) {
    this.scene = parentScene;
    this.audio = audio;

    this.root = new THREE.Group();
    this.root.visible = false;
    this.scene.add(this.root);

    // Fire thermal simulation
    this.fireHeat = 0.3; // 0.24 (glowing embers) -> 1.0 (roaring campfire)
    this.targetHeat = 0.3;
    this.fuelSeconds = 0;

    // Kettle water thermal simulation (reaches 100°C quickly after adding 1-2 billets!)
    this.kettleTemp = 42;
    this.hadBoiledNotified = false;

    // Burning & airborne tossed logs
    this.tossingLogs = [];
    this.burningLogs = [];

    // Multi-food roasting state
    this.foodType = 'marshmallow';
    this.isRoasting = false;
    this.roastExtend = 0; // 0 resting -> 1 held over flame
    this.toastLevel = 0; // 0 raw -> 0.58..0.86 perfect -> 0.88+ charred
    this.swapCooldown = 0;
    this.sizzleTimer = 0;

    this.hitTargets = [];
    this.kettleTargets = [];

    this._buildStonePit();
    this._buildEmberBed();
    this._buildStarterLogs();
    this._buildFlames();
    this._buildLights();
    this._buildKettleTripod();
    this._buildFirewoodBasket();
    this._buildSparksAndFireflies();
    this._buildSteamPuffs();
    this._buildRoastSkewer();
    this._buildNightStars();
  }

  _buildNightStars() {
    const STAR_COUNT = 220;
    const pos = new Float32Array(STAR_COUNT * 3);
    const phases = new Float32Array(STAR_COUNT);
    for (let i = 0; i < STAR_COUNT; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.18 + Math.random() * 0.82); // upper sky hemisphere
      const r = 64;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    this.starUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: this.starUniforms,
      vertexShader: `
        uniform float uTime;
        uniform float uPixelRatio;
        attribute float aPhase;
        varying float vAlpha;
        void main() {
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          float tw = 0.55 + 0.45 * sin(uTime * 1.6 + aPhase * 3.0);
          gl_PointSize = (1.6 + fract(aPhase) * 2.0) * uPixelRatio;
          vAlpha = tw * 0.82;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          gl_FragColor = vec4(vec3(0.92, 0.95, 1.0), smoothstep(0.5, 0.1, d) * vAlpha);
        }
      `,
    });
    this.root.add(new THREE.Points(geo, mat));
  }

  _buildStonePit() {
    const rockTex = createMossyRockTexture();
    const stoneMat = new THREE.MeshStandardMaterial({
      map: rockTex,
      roughness: 0.92,
      metalness: 0.04,
      color: 0x9aa09a,
    });

    const count = 14;
    const ringRadius = 0.88;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
      const geo = new THREE.DodecahedronGeometry(0.18 + Math.random() * 0.06, 1);
      const pos = geo.attributes.position;
      for (let v = 0; v < pos.count; v++) {
        const vx = pos.getX(v);
        const vy = pos.getY(v);
        const vz = pos.getZ(v);
        const n = 1 + Math.sin(vx * 8 + i) * 0.14 + Math.cos(vz * 7 - i) * 0.12;
        pos.setXYZ(v, vx * n * 1.15, vy * n * 0.72, vz * n * 1.0);
      }
      geo.computeVertexNormals();

      const stone = new THREE.Mesh(geo, stoneMat);
      stone.position.set(
        Math.cos(a) * (ringRadius + (Math.random() - 0.5) * 0.06),
        0.1 + Math.random() * 0.03,
        Math.sin(a) * (ringRadius + (Math.random() - 0.5) * 0.06)
      );
      stone.rotation.set(
        (Math.random() - 0.5) * 0.35,
        a + Math.random() * 0.6,
        (Math.random() - 0.5) * 0.35
      );
      stone.castShadow = true;
      stone.receiveShadow = true;
      this.root.add(stone);
    }

    // Invisible forgiving click-target dome over the hearth for tossing firewood
    const hitDome = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.98, 0.9, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitDome.position.y = 0.45;
    this.root.add(hitDome);
    this.hitTargets.push(hitDome);

    // Cozy log seating bench off to the back-left
    const oakAssets = getSpeciesAssets('oak');
    const benchGeo = new THREE.CylinderGeometry(0.22, 0.24, 2.2, 16);
    benchGeo.rotateZ(Math.PI / 2);
    const bench = new THREE.Mesh(benchGeo, [
      oakAssets.plainBarkMat,
      oakAssets.endGrainMat,
      oakAssets.endGrainMat,
    ]);
    bench.position.set(-1.75, 0.22, -1.65);
    bench.rotation.y = 0.62;
    bench.castShadow = true;
    bench.receiveShadow = true;
    this.root.add(bench);
  }

  _buildEmberBed() {
    this.emberUniforms = {
      uTime: { value: 0 },
      uHeat: { value: this.fireHeat },
    };

    const emberGeo = new THREE.CircleGeometry(0.84, 36);
    emberGeo.rotateX(-Math.PI / 2);
    const emberMat = new THREE.ShaderMaterial({
      uniforms: this.emberUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uHeat;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          vec2 centered = (vUv - 0.5) * 2.0;
          float r = length(centered);
          float edgeMask = smoothstep(1.0, 0.32, r);

          float n1 = noise(vUv * 12.0 + vec2(uTime * 0.06, -uTime * 0.04));
          float n2 = noise(vUv * 26.0 - vec2(uTime * 0.12, uTime * 0.09));
          float coal = n1 * 0.65 + n2 * 0.35;

          float pulse = 0.78 + 0.22 * sin(uTime * 2.4 + n1 * 6.28);
          float glow = smoothstep(0.36 - uHeat * 0.18, 0.85, coal) * edgeMask * pulse * (0.45 + uHeat * 1.15);

          vec3 ash = vec3(0.065, 0.055, 0.05);
          vec3 deepRed = vec3(0.82, 0.14, 0.02);
          vec3 brightOrange = vec3(1.0, 0.56, 0.12);
          vec3 hotCore = vec3(1.0, 0.9, 0.55);

          vec3 col = mix(ash, deepRed, clamp(glow * 1.3, 0.0, 1.0));
          col = mix(col, brightOrange, clamp((glow - 0.35) * 1.6, 0.0, 1.0));
          col = mix(col, hotCore, clamp((glow - 0.82) * 2.0, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const bed = new THREE.Mesh(emberGeo, emberMat);
    bed.position.y = 0.022;
    this.root.add(bed);
  }

  _buildStarterLogs() {
    // 3 permanent charred base logs cradling the hearth so the fire always looks grounded
    const charredMat = new THREE.MeshStandardMaterial({
      color: 0x261d17,
      roughness: 0.94,
      emissive: new THREE.Color(0xff4200),
      emissiveIntensity: 0.45,
    });
    this.starterLogMat = charredMat;

    const specs = [
      { pos: [-0.14, 0.11, 0.04], rot: [0.16, 0.45, Math.PI / 2 - 0.15] },
      { pos: [0.15, 0.12, -0.05], rot: [-0.18, -0.62, Math.PI / 2 + 0.14] },
      { pos: [0.02, 0.17, 0.06], rot: [0.22, 1.48, Math.PI / 2 - 0.24] },
    ];
    for (const s of specs) {
      const geo = new THREE.CylinderGeometry(0.068, 0.076, 0.68, 7);
      const mesh = new THREE.Mesh(geo, charredMat);
      mesh.position.set(...s.pos);
      mesh.rotation.set(...s.rot);
      mesh.castShadow = true;
      this.root.add(mesh);
    }
  }

  _buildFlames() {
    this.flameUniforms = {
      uTime: { value: 0 },
      uHeat: { value: this.fireHeat },
    };

    const flameMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: this.flameUniforms,
      vertexShader: `
        uniform float uTime;
        uniform float uHeat;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float h = clamp(uv.y, 0.0, 1.0);
          float sway = sin(uTime * 5.2 + h * 4.5 + p.x * 3.0) * 0.08 * h * (0.5 + uHeat * 0.8);
          float swayZ = cos(uTime * 4.3 + h * 3.8) * 0.06 * h * (0.5 + uHeat * 0.8);
          p.x += sway;
          p.z += swayZ;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uHeat;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.55;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.05;
            a *= 0.48;
          }
          return v;
        }

        void main() {
          vec2 uv = vUv;
          float xDist = abs(uv.x - 0.5) * 2.0;

          // Rising turbulent noise
          float n = fbm(vec2(uv.x * 3.4, uv.y * 2.6 - uTime * (2.2 + uHeat * 1.4)));
          float n2 = fbm(vec2(uv.x * 6.5 + 2.1, uv.y * 5.0 - uTime * (3.5 + uHeat * 1.8)));

          // Tapered organic teardrop flame silhouette
          float taper = mix(0.95, 0.05, pow(uv.y, 0.72));
          float distortedX = xDist + (n - 0.5) * 0.58 * (0.35 + uv.y);
          float shape = smoothstep(taper, taper * 0.15, distortedX);

          // Lick tips breaking up near the top
          float topFade = smoothstep(1.0, 0.25, uv.y + (n2 - 0.42) * 0.48);
          float botFade = smoothstep(0.0, 0.14, uv.y);
          float intensity = shape * topFade * botFade;

          if (intensity < 0.02) discard;

          vec3 tipCol = vec3(0.92, 0.16, 0.02);
          vec3 midCol = vec3(1.0, 0.48, 0.06);
          vec3 coreCol = vec3(1.0, 0.94, 0.72);

          vec3 col = mix(tipCol, midCol, smoothstep(0.08, 0.48, intensity));
          col = mix(col, coreCol, smoothstep(0.54, 0.92, intensity * (1.0 - uv.y * 0.55)));

          float alpha = clamp(intensity * (0.65 + uHeat * 0.42), 0.0, 0.95);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.flameGroup = new THREE.Group();
    this.flameGroup.position.y = 0.08;

    const planeGeo = new THREE.PlaneGeometry(0.95, 1.38, 8, 16);
    planeGeo.translate(0, 0.69, 0);

    // 4 crossed flame tongues at rotated angles for volumetric look from any 360° orbit angle
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(planeGeo, flameMat);
      m.rotation.y = (i / 4) * Math.PI + (i % 2) * 0.15;
      const s = i === 0 ? 1.0 : 0.78 + (i % 2) * 0.14;
      m.scale.set(s, i === 0 ? 1.05 : 0.85, s);
      m.position.set(
        (i === 0 ? 0 : Math.cos(i * 2.1) * 0.1),
        0,
        (i === 0 ? 0 : Math.sin(i * 2.1) * 0.1)
      );
      this.flameGroup.add(m);
    }

    this.root.add(this.flameGroup);
  }

  _buildLights() {
    this.fireLight = new THREE.PointLight(0xff7e2b, 4.8, 18, 1.6);
    this.fireLight.position.set(0, 0.95, 0);
    if (!IS_MOBILE) {
      this.fireLight.castShadow = true;
      this.fireLight.shadow.mapSize.set(512, 512);
      this.fireLight.shadow.bias = -0.0012;
    }
    this.root.add(this.fireLight);

    this.emberGlowLight = new THREE.PointLight(0xff3e08, 1.8, 6.5, 1.8);
    this.emberGlowLight.position.set(0, 0.3, 0);
    this.root.add(this.emberGlowLight);
  }

  _buildKettleTripod() {
    this.tripodGroup = new THREE.Group();
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x26292d,
      roughness: 0.48,
      metalness: 0.82,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc99a45,
      roughness: 0.34,
      metalness: 0.88,
    });

    const apex = new THREE.Vector3(-0.34, 1.72, -0.22);
    const feet = [
      new THREE.Vector3(-1.15, 0.0, -0.82),
      new THREE.Vector3(-0.98, 0.0, 0.62),
      new THREE.Vector3(0.46, 0.0, -0.92),
    ];

    for (const f of feet) {
      const dir = new THREE.Vector3().subVectors(apex, f);
      const len = dir.length();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, len, 8), ironMat);
      leg.position.copy(f).addScaledVector(dir, 0.5);
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      leg.castShadow = true;
      this.tripodGroup.add(leg);
    }

    // Iron apex ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 16), ironMat);
    ring.position.copy(apex);
    ring.rotation.x = Math.PI / 2;
    this.tripodGroup.add(ring);

    // Hanging chain rod
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.68, 6), ironMat);
    chain.position.set(apex.x, apex.y - 0.34, apex.z);
    this.tripodGroup.add(chain);

    // Sculpted Cast-Iron Kettle hanging over the edge of the flame
    this.kettleGroup = new THREE.Group();
    this.kettleGroup.position.set(apex.x, apex.y - 0.78, apex.z);

    const bodyGeo = new THREE.SphereGeometry(0.18, 22, 16);
    bodyGeo.scale(1.12, 0.82, 1.12);
    const body = new THREE.Mesh(bodyGeo, ironMat);
    body.castShadow = true;
    this.kettleGroup.add(body);

    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.125, 0.035, 18), ironMat);
    lid.position.y = 0.135;
    this.kettleGroup.add(lid);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), brassMat);
    knob.position.y = 0.168;
    this.kettleGroup.add(knob);

    // Curved spout pointing away from tripod center
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.032, 0.19, 10), ironMat);
    spout.position.set(0.17, 0.05, 0.08);
    spout.rotation.z = -0.82;
    spout.rotation.y = -0.4;
    this.kettleGroup.add(spout);

    // Arched bail handle
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 8, 20, Math.PI), ironMat);
    handle.position.y = 0.08;
    this.kettleGroup.add(handle);

    this.tripodGroup.add(this.kettleGroup);
    this.kettleTargets.push(body, lid);
    this.root.add(this.tripodGroup);
  }

  _buildFirewoodBasket() {
    // Rustic woven log cradle beside the fire pit showing your spare split firewood!
    this.basketGroup = new THREE.Group();
    this.basketGroup.position.set(1.42, 0, 0.72);
    this.basketGroup.rotation.y = -0.65;

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3c2c1f, roughness: 0.92 });
    for (const sz of [-0.26, 0.26]) {
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.05), frameMat);
      leg1.position.set(0, 0.22, sz);
      leg1.rotation.z = 0.42;
      leg1.castShadow = true;
      const leg2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.05), frameMat);
      leg2.position.set(0, 0.22, sz);
      leg2.rotation.z = -0.42;
      leg2.castShadow = true;
      this.basketGroup.add(leg1, leg2);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.58), frameMat);
    bar.position.set(0, 0.18, 0);
    this.basketGroup.add(bar);

    this.basketBilletsGroup = new THREE.Group();
    this.basketGroup.add(this.basketBilletsGroup);
    this.root.add(this.basketGroup);
  }

  syncBasketCount(firewoodCount) {
    while (this.basketBilletsGroup.children.length > 0) {
      const c = this.basketBilletsGroup.children.pop();
      c.geometry?.dispose();
    }
    const show = Math.min(12, firewoodCount);
    const order = ['pine', 'maple', 'birch', 'oak'];
    const rows = [4, 4, 3, 1];
    let idx = 0;
    for (let r = 0; r < rows.length && idx < show; r++) {
      const cols = rows[r];
      for (let c = 0; c < cols && idx < show; c++) {
        const assets = getSpeciesAssets(order[idx % order.length]);
        const geo = new THREE.CylinderGeometry(0.056, 0.06, 0.62, 5);
        geo.rotateX(Math.PI / 2);
        const m = new THREE.Mesh(geo, [
          assets.innerWoodMat,
          assets.endGrainMat,
          assets.endGrainMat,
        ]);
        const x = (c - (cols - 1) * 0.5) * 0.115;
        const y = 0.24 + r * 0.095;
        m.position.set(x, y, 0);
        m.rotation.z = idx * 0.7;
        m.castShadow = true;
        this.basketBilletsGroup.add(m);
        idx++;
      }
    }
  }

  _buildSparksAndFireflies() {
    // 1. Rising golden glowing campfire sparks (soft round bokeh shader!)
    this.sparkData = [];
    const sparkPos = new Float32Array(SPARK_COUNT * 3);
    const sparkLife = new Float32Array(SPARK_COUNT);
    for (let i = 0; i < SPARK_COUNT; i++) {
      this.sparkData.push({
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: Math.random(),
        maxLife: 1.4 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
      });
      sparkPos[i * 3 + 1] = -10;
      sparkLife[i] = 1;
    }
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    this.sparkGeo.setAttribute('aLife', new THREE.BufferAttribute(sparkLife, 1));

    const sparkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        uniform float uPixelRatio;
        attribute float aLife;
        varying float vLife;
        void main() {
          vLife = aLife;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.2, -mvPos.z);
          gl_Position = projectionMatrix * mvPos;
          gl_PointSize = clamp((28.0 * uPixelRatio) / dist * (1.0 - aLife * 0.55), 1.5, 13.0 * uPixelRatio);
        }
      `,
      fragmentShader: `
        varying float vLife;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = smoothstep(0.5, 0.05, d);
          vec3 col = mix(vec3(1.0, 0.92, 0.48), vec3(1.0, 0.25, 0.02), vLife);
          float alpha = glow * glow * (1.0 - vLife) * smoothstep(0.0, 0.12, vLife);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.root.add(new THREE.Points(this.sparkGeo, sparkMat));

    // 2. Twilight woodland fireflies drifting softly around the clearing
    this.fireflyPhases = new Float32Array(FIREFLY_COUNT);
    const ffPos = new Float32Array(FIREFLY_COUNT * 3);
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const a = Math.random() * Math.PI * 2;
      const rad = 2.6 + Math.random() * 9.5;
      ffPos[i * 3] = Math.cos(a) * rad;
      ffPos[i * 3 + 1] = 0.45 + Math.random() * 2.8;
      ffPos[i * 3 + 2] = Math.sin(a) * rad;
      this.fireflyPhases[i] = Math.random() * Math.PI * 2;
    }
    this.fireflyGeo = new THREE.BufferGeometry();
    this.fireflyGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    this.fireflyGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.fireflyPhases, 1));

    this.fireflyUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };
    const ffMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.fireflyUniforms,
      vertexShader: `
        uniform float uTime;
        uniform float uPixelRatio;
        attribute float aPhase;
        varying float vPulse;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.3, -mvPos.z);
          gl_Position = projectionMatrix * mvPos;
          float blink = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * 1.9 + aPhase), 2.5);
          vPulse = blink * smoothstep(1.4, 2.8, dist);
          gl_PointSize = clamp((30.0 * uPixelRatio) / dist * (0.65 + 0.45 * blink), 2.0, 12.0 * uPixelRatio);
        }
      `,
      fragmentShader: `
        varying float vPulse;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = smoothstep(0.5, 0.04, d);
          gl_FragColor = vec4(vec3(0.88, 1.0, 0.48), glow * glow * vPulse * 0.85);
        }
      `,
    });
    this.root.add(new THREE.Points(this.fireflyGeo, ffMat));
  }

  _buildSteamPuffs() {
    this.steamPuffs = [];
    const steamPos = new Float32Array(STEAM_COUNT * 3);
    const steamAlpha = new Float32Array(STEAM_COUNT);
    for (let i = 0; i < STEAM_COUNT; i++) {
      this.steamPuffs.push({
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: i / STEAM_COUNT,
        maxLife: 1.9 + Math.random() * 0.7,
      });
      steamPos[i * 3 + 1] = -10;
      steamAlpha[i] = 0;
    }
    this.steamGeo = new THREE.BufferGeometry();
    this.steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
    this.steamGeo.setAttribute('aAlpha', new THREE.BufferAttribute(steamAlpha, 1));

    const steamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        uniform float uPixelRatio;
        attribute float aAlpha;
        varying float vAlpha;
        void main() {
          vAlpha = aAlpha;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.3, -mvPos.z);
          gl_Position = projectionMatrix * mvPos;
          gl_PointSize = clamp((75.0 * uPixelRatio) / dist, 4.0, 42.0 * uPixelRatio);
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float soft = smoothstep(0.5, 0.05, d);
          gl_FragColor = vec4(vec3(0.95, 0.94, 0.9), soft * soft * vAlpha * 0.28);
        }
      `,
    });
    this.root.add(new THREE.Points(this.steamGeo, steamMat));
  }

  _buildRoastSkewer() {
    // Camera-anchored foreground whittled wooden roasting stick + switchable 3D campfire foods!
    this.roastRig = new THREE.Group();
    this.roastRig.visible = false;
    this.scene.add(this.roastRig);

    this.skewerPivot = new THREE.Group();
    this.roastRig.add(this.skewerPivot);

    // Slender whittled birch twig pointing along -Z
    const stickMat = new THREE.MeshStandardMaterial({ color: 0x8f6b47, roughness: 0.88 });
    const stickGeo = new THREE.CylinderGeometry(0.0085, 0.015, 1.38, 10);
    stickGeo.rotateX(Math.PI / 2);
    const stick = new THREE.Mesh(stickGeo, stickMat);
    stick.position.set(0, 0, -0.52);
    this.skewerPivot.add(stick);

    // Food mount on tip of skewer
    this.foodGroup = new THREE.Group();
    this.foodGroup.position.set(0, 0, -1.16);
    this.skewerPivot.add(this.foodGroup);

    this.foodMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xfffaf2),
      roughness: 0.62,
      metalness: 0.0,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0.0,
    });

    // Build all 4 bespoke 3D food meshes and toggle visibility on selection!
    this.foodMeshes = {};

    // 1. Plump Marshmallow
    const gMarsh = new THREE.Group();
    const mBody = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.105, 20), this.foodMat);
    mBody.rotation.x = Math.PI / 2;
    const mCapF = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), this.foodMat);
    mCapF.scale.set(1, 1, 0.35);
    mCapF.position.z = -0.052;
    const mCapB = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), this.foodMat);
    mCapB.scale.set(1, 1, 0.35);
    mCapB.position.z = 0.052;
    gMarsh.add(mBody, mCapF, mCapB);
    this.foodMeshes.marshmallow = gMarsh;
    this.foodGroup.add(gMarsh);

    // 2. Sculpted Tapered Sweet Potato (红薯)
    const gPotato = new THREE.Group();
    const spGeo = new THREE.SphereGeometry(0.068, 20, 14);
    const spp = spGeo.attributes.position;
    for (let i = 0; i < spp.count; i++) {
      const vx = spp.getX(i);
      const vy = spp.getY(i);
      const vz = spp.getZ(i);
      const nz = vz / 0.068; // -1..1 along length
      const taper = 1.0 - Math.pow(Math.abs(nz), 2.2) * 0.48;
      const bump = 1 + Math.sin(vx * 55 + vz * 35) * 0.06 + Math.cos(vy * 45) * 0.05;
      spp.setXYZ(i, vx * taper * 0.86 * bump, vy * taper * 0.82 * bump, vz * 1.95);
    }
    spGeo.computeVertexNormals();
    const potatoMesh = new THREE.Mesh(spGeo, this.foodMat);
    gPotato.add(potatoMesh);
    gPotato.visible = false;
    this.foodMeshes.sweetpotato = gPotato;
    this.foodGroup.add(gPotato);

    // 3. Grilled Sausage with Diagonal Score Cuts (炭烤香肠)
    const gSausage = new THREE.Group();
    const sBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 18), this.foodMat);
    sBody.rotation.x = Math.PI / 2;
    const sCapF = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 10), this.foodMat);
    sCapF.position.z = -0.11;
    const sCapB = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 10), this.foodMat);
    sCapB.position.z = 0.11;
    gSausage.add(sBody, sCapF, sCapB);
    const scoreMat = new THREE.MeshStandardMaterial({ color: 0x3b1208, roughness: 0.75 });
    for (let i = -2; i <= 2; i++) {
      const cut = new THREE.Mesh(new THREE.TorusGeometry(0.0355, 0.0032, 6, 16), scoreMat);
      cut.position.z = i * 0.036;
      cut.rotation.y = 0.28;
      gSausage.add(cut);
    }
    gSausage.visible = false;
    this.foodMeshes.sausage = gSausage;
    this.foodGroup.add(gSausage);

    // 4. Golden Sweet Corn Cob with Green Husk Collar (焦香玉米)
    const gCorn = new THREE.Group();
    const cGeo = new THREE.CylinderGeometry(0.034, 0.048, 0.23, 18, 12);
    cGeo.rotateX(Math.PI / 2);
    const cp = cGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const vx = cp.getX(i);
      const vy = cp.getY(i);
      const vz = cp.getZ(i);
      const a = Math.atan2(vy, vx);
      const kernel = 1 + Math.sin(a * 12) * 0.045 * Math.sin(vz * 130);
      cp.setX(i, vx * kernel);
      cp.setY(i, vy * kernel);
    }
    cGeo.computeVertexNormals();
    const cMesh = new THREE.Mesh(cGeo, this.foodMat);
    const cTip = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), this.foodMat);
    cTip.position.z = -0.115;
    const huskMat = new THREE.MeshStandardMaterial({ color: 0x5c8a3c, roughness: 0.85, side: THREE.DoubleSide });
    const husk = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.085, 8, 1, true), huskMat);
    husk.rotation.x = -Math.PI / 2;
    husk.position.z = 0.115;
    gCorn.add(cMesh, cTip, husk);
    gCorn.visible = false;
    this.foodMeshes.corn = gCorn;
    this.foodGroup.add(gCorn);

    this._updateFoodColor();
  }

  setFoodType(typeId) {
    if (!ROAST_FOODS[typeId]) return;
    this.foodType = typeId;
    this.toastLevel = 0;
    this.isRoasting = false;
    this.swapCooldown = 0.32;
    for (const [id, group] of Object.entries(this.foodMeshes)) {
      group.visible = id === typeId;
    }
    this._updateFoodColor();
  }

  getCurrentFood() {
    return ROAST_FOODS[this.foodType] || ROAST_FOODS.marshmallow;
  }

  setVisible(visible) {
    this.root.visible = visible;
    this.roastRig.visible = visible;
    if (!visible) {
      this.isRoasting = false;
    }
  }

  /**
   * Launches 1 split firewood billet from the side basket into the stone campfire!
   */
  tossFirewood(speciesId = 'pine') {
    const assets = getSpeciesAssets(speciesId);
    const geo = new THREE.CylinderGeometry(0.058, 0.064, 0.56, 5);
    geo.rotateZ(Math.PI / 2);

    // Clone materials per log so each log independently chars & glows orange as it burns!
    const innerMat = assets.innerWoodMat.clone();
    const endMat = assets.endGrainMat.clone();
    const mesh = new THREE.Mesh(geo, [innerMat, endMat, endMat]);
    mesh.castShadow = true;

    const startPos = new THREE.Vector3(1.38, 0.48, 0.68);
    const endPos = new THREE.Vector3(
      (Math.random() - 0.5) * 0.32,
      0.16 + Math.min(0.22, this.burningLogs.length * 0.03),
      (Math.random() - 0.5) * 0.32
    );
    mesh.position.copy(startPos);
    this.root.add(mesh);

    this.tossingLogs.push({
      mesh,
      innerMat,
      endMat,
      startPos,
      endPos,
      targetRotY: Math.random() * Math.PI,
      targetTiltZ: (Math.random() - 0.5) * 0.38,
      t: 0,
      dur: 0.42,
    });
  }

  burstSparks(count = 24, strength = 1.0) {
    let spawned = 0;
    for (let i = 0; i < SPARK_COUNT && spawned < count; i++) {
      const s = this.sparkData[i];
      if (s.life > 0.55 || spawned < count) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 0.32;
        s.x = Math.cos(a) * r;
        s.y = 0.14 + Math.random() * 0.24;
        s.z = Math.sin(a) * r;
        s.vx = Math.cos(a) * (0.35 + Math.random() * 0.85) * strength;
        s.vy = (1.1 + Math.random() * 1.9) * strength;
        s.vz = Math.sin(a) * (0.35 + Math.random() * 0.85) * strength;
        s.life = 0.01;
        s.maxLife = 1.1 + Math.random() * 1.3;
        spawned++;
      }
    }
  }

  setRoasting(active) {
    if (this.swapCooldown > 0) {
      this.isRoasting = false;
      return;
    }
    this.isRoasting = active;
  }

  /**
   * Called on pointer release after holding to roast — checks if marshmallow is Golden Perfect or Charred!
   * Returns { outcome: 'none' | 'underdone' | 'perfect' | 'charred' }
   */
  finishRoastCheck() {
    this.isRoasting = false;
    const food = this.getCurrentFood();
    if (this.toastLevel >= 0.56 && this.toastLevel <= 0.87) {
      this.audio.playMarshmallowPerfect();
      this.swapCooldown = 0.85;
      this.toastLevel = 0;
      return { outcome: 'perfect', food };
    }
    if (this.toastLevel > 0.87) {
      this.swapCooldown = 0.75;
      this.toastLevel = 0;
      return { outcome: 'charred', food };
    }
    if (this.toastLevel > 0.16) {
      return { outcome: 'underdone', food };
    }
    return { outcome: 'none', food };
  }

  isKettleBoiling() {
    return this.kettleTemp >= 95;
  }

  getKettleTemp() {
    return Math.round(this.kettleTemp);
  }

  pourOneCup() {
    // Slightly dips temp by 2°C when pouring a steaming cup
    this.kettleTemp = Math.max(96, this.kettleTemp - 2);
  }

  getFireStageLabel() {
    const temp = Math.round(this.kettleTemp);
    if (this.isKettleBoiling()) {
      return this.fireHeat >= 0.72 ? t('fireStageRoaring') : t('fireStageBoiling');
    }
    if (this.fireHeat < 0.38) return t('fireStageEmbers', { t: temp });
    return t('fireStageHeating', { t: temp });
  }

  getRoastStatus() {
    const ft = getFoodText(this.foodType);
    if (this.swapCooldown > 0) return { label: t('roastSwap', { name: ft.name }), state: 'fresh' };
    if (this.toastLevel < 0.25) return { label: ft.raw, state: 'raw' };
    if (this.toastLevel < 0.56) return { label: ft.warm, state: 'warming' };
    if (this.toastLevel <= 0.87) return { label: ft.perfect, state: 'perfect' };
    return { label: ft.charred, state: 'charred' };
  }

  _updateFoodColor() {
    const f = this.getCurrentFood();
    const t = Math.min(1, Math.max(0, this.toastLevel));
    const cRaw = new THREE.Color(f.colors[0]);
    const cWarm = new THREE.Color(f.colors[1]);
    const cGold = new THREE.Color(f.colors[2]);
    const cChar = new THREE.Color(f.colors[3]);

    if (t < 0.45) {
      this.foodMat.color.copy(cRaw).lerp(cWarm, t / 0.45);
      this.foodMat.roughness = 0.66 - (t / 0.45) * 0.16;
      this.foodMat.emissive.setHex(0x000000);
      this.foodMat.emissiveIntensity = 0;
    } else if (t < 0.8) {
      const k = (t - 0.45) / 0.35;
      this.foodMat.color.copy(cWarm).lerp(cGold, k);
      this.foodMat.roughness = 0.5 - k * 0.16; // glossy caramelized / sizzling sheen!
      this.foodMat.emissive.setHex(f.emissive);
      this.foodMat.emissiveIntensity = k * 0.26;
    } else {
      const k = (t - 0.8) / 0.2;
      this.foodMat.color.copy(cGold).lerp(cChar, k);
      this.foodMat.roughness = 0.34 + k * 0.58;
      this.foodMat.emissive.setHex(0x661a00);
      this.foodMat.emissiveIntensity = Math.max(0, 0.24 - k * 0.24);
    }
  }

  update(dt, elapsed, camera) {
    if (!this.root.visible) return;

    // 1. Update airborne tossed logs -> land in fire & flare flames!
    for (let i = this.tossingLogs.length - 1; i >= 0; i--) {
      const l = this.tossingLogs[i];
      l.t += dt / l.dur;
      if (l.t >= 1) {
        l.mesh.position.copy(l.endPos);
        l.mesh.rotation.set(0, l.targetRotY, l.targetTiltZ);
        this.tossingLogs.splice(i, 1);

        this.burningLogs.push({
          mesh: l.mesh,
          innerMat: l.innerMat,
          endMat: l.endMat,
          age: 0,
          maxAge: 42 + Math.random() * 14,
        });
        while (this.burningLogs.length > MAX_BURNING_LOGS) {
          const old = this.burningLogs.shift();
          this.root.remove(old.mesh);
          old.mesh.geometry?.dispose();
          old.innerMat?.dispose();
          old.endMat?.dispose();
        }

        // Stoke the fire generously so even 1 log brings the fire & kettle to a lively boil!
        this.fuelSeconds = Math.min(140, this.fuelSeconds + 42);
        this.targetHeat = Math.min(1.0, this.targetHeat + 0.32);
        this.burstSparks(28, 1.25);
        this.audio.playLogTossFlare(this.targetHeat);
      } else {
        const u = l.t;
        l.mesh.position.lerpVectors(l.startPos, l.endPos, u);
        l.mesh.position.y += Math.sin(u * Math.PI) * 0.78;
        l.mesh.rotation.x += dt * 7.5;
        l.mesh.rotation.y += dt * 5.2;
      }
    }

    // 2. Age burning logs (gradually char & glow orange-red!)
    for (let i = this.burningLogs.length - 1; i >= 0; i--) {
      const b = this.burningLogs[i];
      b.age += dt;
      const p = Math.min(1, b.age / b.maxAge);
      const charShade = 1.0 - p * 0.84;
      b.innerMat.color.setRGB(charShade, charShade * 0.92, charShade * 0.84);
      b.endMat.color.setRGB(charShade, charShade * 0.92, charShade * 0.84);

      const emberGlow = Math.sin(Math.min(1, p * 1.25) * Math.PI) * (0.45 + this.fireHeat * 0.9);
      b.innerMat.emissive.setHex(0xff3d00);
      b.innerMat.emissiveIntensity = emberGlow * 0.75;
      b.endMat.emissive.setHex(0xff4a00);
      b.endMat.emissiveIntensity = emberGlow * 0.9;

      if (p > 0.78) {
        const shrink = 1 - ((p - 0.78) / 0.22) * 0.7;
        b.mesh.scale.setScalar(shrink);
      }
      if (p >= 1) {
        this.root.remove(b.mesh);
        b.mesh.geometry?.dispose();
        b.innerMat?.dispose();
        b.endMat?.dispose();
        this.burningLogs.splice(i, 1);
      }
    }

    // 3. Fire heat decay & kettle water thermal physics
    if (this.fuelSeconds > 0) {
      this.fuelSeconds = Math.max(0, this.fuelSeconds - dt);
      const baseFromFuel = 0.32 + Math.min(0.68, (this.fuelSeconds / 80) * 0.68);
      this.targetHeat = Math.max(baseFromFuel, this.targetHeat - dt * 0.008);
    } else {
      this.targetHeat = Math.max(0.28, this.targetHeat - dt * 0.012);
    }
    this.fireHeat += (this.targetHeat - this.fireHeat) * (1 - Math.exp(-3.2 * dt));

    // Kettle heats up briskly whenever fire has fuel (even 1 log boils water in ~4s!) and cools very slowly
    if (this.fireHeat >= 0.42 || this.fuelSeconds > 0) {
      const heatRate = 8.5 + Math.max(0, this.fireHeat - 0.35) * 30.0;
      this.kettleTemp = Math.min(100, this.kettleTemp + heatRate * dt);
      if (this.kettleTemp >= 99 && !this.hadBoiledNotified) {
        this.hadBoiledNotified = true;
        this.audio.playKettleBoilReady?.();
      }
    } else {
      // Gentle resting embers still keep kettle warm (~72°C) and cool very slowly from 100°C
      const targetRestTemp = 72;
      if (this.kettleTemp < targetRestTemp) {
        this.kettleTemp = Math.min(targetRestTemp, this.kettleTemp + 2.5 * dt);
      } else {
        this.kettleTemp = Math.max(targetRestTemp, this.kettleTemp - 1.1 * dt);
      }
      if (this.kettleTemp < 90) this.hadBoiledNotified = false;
    }

    // Update shaders & starter charred logs
    this.emberUniforms.uTime.value = elapsed;
    this.emberUniforms.uHeat.value = this.fireHeat;
    this.flameUniforms.uTime.value = elapsed;
    this.flameUniforms.uHeat.value = this.fireHeat;
    this.starterLogMat.emissiveIntensity = 0.25 + this.fireHeat * 0.85;

    // Flame volumetric scale driven by heat
    const fScaleH = 0.35 + this.fireHeat * 0.95;
    const fScaleW = 0.55 + this.fireHeat * 0.62;
    this.flameGroup.scale.set(fScaleW, fScaleH, fScaleW);

    // Organic flickering campfire lights
    const flicker =
      Math.sin(elapsed * 11.5) * 0.12 +
      Math.sin(elapsed * 19.3 + 1.2) * 0.08 +
      Math.cos(elapsed * 7.1) * 0.07;
    this.fireLight.intensity = (2.2 + this.fireHeat * 5.8) * (1 + flicker);
    this.fireLight.position.x = Math.sin(elapsed * 6.4) * 0.06;
    this.fireLight.position.z = Math.cos(elapsed * 5.7) * 0.06;
    this.emberGlowLight.intensity = 1.0 + this.fireHeat * 1.9 + flicker * 0.5;

    // Gentle kettle sway & boiling rumble
    const boiling = this.isKettleBoiling();
    this.kettleGroup.rotation.z =
      Math.sin(elapsed * 1.5) * 0.018 + (boiling ? Math.sin(elapsed * 26) * 0.008 : 0);

    // 4. Rising sparks simulation
    const spPos = this.sparkGeo.attributes.position;
    const spLife = this.sparkGeo.attributes.aLife;
    const activeSparks = Math.floor(14 + this.fireHeat * (SPARK_COUNT - 14));
    for (let i = 0; i < SPARK_COUNT; i++) {
      const s = this.sparkData[i];
      s.life += dt / s.maxLife;
      if (s.life >= 1) {
        if (i < activeSparks) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * (0.22 + this.fireHeat * 0.2);
          s.x = Math.cos(a) * r;
          s.y = 0.14 + Math.random() * 0.25;
          s.z = Math.sin(a) * r;
          s.vx = (Math.random() - 0.5) * 0.25;
          s.vy = 0.55 + Math.random() * (0.75 + this.fireHeat * 1.05);
          s.vz = (Math.random() - 0.5) * 0.25;
          s.life = 0;
          s.maxLife = 1.3 + Math.random() * 1.5;
        } else {
          spPos.setY(i, -10);
          spLife.setX(i, 1);
          continue;
        }
      }
      s.x += (s.vx + Math.sin(elapsed * 2.5 + s.phase) * 0.24) * dt;
      s.y += s.vy * dt;
      s.z += (s.vz + Math.cos(elapsed * 2.2 + s.phase) * 0.24) * dt;
      spPos.setXYZ(i, s.x, s.y, s.z);
      spLife.setX(i, s.life);
    }
    spPos.needsUpdate = true;
    spLife.needsUpdate = true;

    // 5. Drifting twilight fireflies & twinkling stars
    this.fireflyUniforms.uTime.value = elapsed;
    if (this.starUniforms) this.starUniforms.uTime.value = elapsed;
    const ffPos = this.fireflyGeo.attributes.position;
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const ph = this.fireflyPhases[i];
      ffPos.setX(i, ffPos.getX(i) + Math.sin(elapsed * 0.65 + ph) * 0.003);
      ffPos.setY(i, Math.max(0.35, ffPos.getY(i) + Math.cos(elapsed * 0.8 + ph) * 0.002));
      ffPos.setZ(i, ffPos.getZ(i) + Math.cos(elapsed * 0.55 + ph * 1.3) * 0.003);
    }
    ffPos.needsUpdate = true;

    // 6. Kettle steam puffs when water is hot!
    const stPos = this.steamGeo.attributes.position;
    const stAlpha = this.steamGeo.attributes.aAlpha;
    const spoutWorldX = this.kettleGroup.position.x + 0.24;
    const spoutWorldY = this.kettleGroup.position.y + 0.12;
    const spoutWorldZ = this.kettleGroup.position.z + 0.12;
    for (let i = 0; i < STEAM_COUNT; i++) {
      const p = this.steamPuffs[i];
      p.life += dt / p.maxLife;
      if (p.life >= 1) {
        if (boiling) {
          p.x = spoutWorldX + (Math.random() - 0.5) * 0.03;
          p.y = spoutWorldY;
          p.z = spoutWorldZ + (Math.random() - 0.5) * 0.03;
          p.vx = 0.09 + Math.random() * 0.06;
          p.vy = 0.34 + Math.random() * 0.22;
          p.vz = 0.05 + (Math.random() - 0.5) * 0.06;
          p.life = 0;
        } else {
          stPos.setY(i, -10);
          stAlpha.setX(i, 0);
          continue;
        }
      }
      p.x += (p.vx + Math.sin(elapsed * 2 + i) * 0.04) * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      stPos.setXYZ(i, p.x, p.y, p.z);
      stAlpha.setX(i, boiling ? Math.sin(p.life * Math.PI) : 0);
    }
    stPos.needsUpdate = true;
    stAlpha.needsUpdate = true;

    // 7. Foreground Multi-Food Roasting Skewer
    if (this.swapCooldown > 0) {
      this.swapCooldown = Math.max(0, this.swapCooldown - dt);
      if (this.swapCooldown === 0) {
        this._updateFoodColor();
      }
    }

    const targetExtend = this.isRoasting && this.swapCooldown <= 0 ? 1 : 0;
    this.roastExtend += (targetExtend - this.roastExtend) * (1 - Math.exp(-8.5 * dt));

    if (this.isRoasting && this.roastExtend > 0.55) {
      const f = this.getCurrentFood();
      const rate = (0.1 + this.fireHeat * 0.145) * (f.roastSpeed || 1.0);
      this.toastLevel = Math.min(1.0, this.toastLevel + rate * dt);
      this._updateFoodColor();

      // Subtle cozy sizzling sound while roasting over flames!
      this.sizzleTimer -= dt;
      if (this.sizzleTimer <= 0) {
        this.sizzleTimer = 0.18 + Math.random() * 0.22;
        this.audio.playSizzleTick?.(this.foodType === 'sausage' ? 1.25 : 0.75);
      }
    }

    // Position skewer smoothly in camera foreground
    const fwd = new THREE.Vector3();
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    right.crossVectors(fwd, camera.up).normalize();
    up.crossVectors(right, fwd).normalize();

    const ext = this.roastExtend;
    const isPortrait = camera.aspect < 0.85;
    const rightBase = isPortrait ? 0.28 : 0.44;
    const rightShift = isPortrait ? 0.22 : 0.34;
    this.roastRig.position
      .copy(camera.position)
      .addScaledVector(fwd, 0.72 + ext * 0.62)
      .addScaledVector(right, rightBase - ext * rightShift)
      .addScaledVector(up, -0.34 + ext * 0.04);
    this.roastRig.quaternion.copy(camera.quaternion);

    const idleBreath = Math.sin(elapsed * 1.8) * 0.018;
    const swapDip = this.swapCooldown > 0 ? Math.sin((this.swapCooldown / 0.85) * Math.PI) * 0.42 : 0;
    this.skewerPivot.position.set(0, -swapDip, 0);
    this.skewerPivot.rotation.set(
      0.16 - ext * 0.18 + idleBreath,
      0.24 - ext * 0.24,
      0
    );
    // Gently twist skewer while roasting so food browns evenly!
    this.foodGroup.rotation.z = this.isRoasting ? elapsed * 1.65 : elapsed * 0.2;
  }
}
