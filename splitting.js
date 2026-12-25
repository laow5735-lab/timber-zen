import * as THREE from 'three';
import { getSpeciesAssets } from './trees.js';
import {
  createInitialLogPolygon,
  polygonAreaAndCentroid,
  slicePolygon,
  computeCutPreviewSegment,
  buildLogPieceGeometry,
} from './slicer.js';

const STUMP_HEIGHT = 0.72;
const STUMP_RADIUS = 0.56;
const GRAVITY = -14.5;
const MAX_FALLING_WEDGES = 36;
const MAX_RACK_BILLETS = 90;

/**
 * Stage 3 Workstation: Firewood Splitting Stump & Covered Woodshed Firewood Rack (劈柴桩 & 柴火垛).
 * Feeds bucked log rounds from inventory onto the stump, splits them along arbitrary 3D planes,
 * and visually stacks every split firewood billet into the growing woodshed rack behind the stump!
 */
export class SplittingStation {
  constructor(parentScene, audio, spawnChipsFn) {
    this.scene = parentScene;
    this.audio = audio;
    this.spawnChips = spawnChipsFn;

    this.root = new THREE.Group();
    this.root.visible = false;
    this.scene.add(this.root);

    this.standingPieces = [];
    this.fallingPieces = [];
    this.rackBillets = [];
    this.roundSerial = 0;
    this.hoverInfo = null;

    this._buildStump();
    this._buildWoodshedRack();
    this._buildPreviewLine();
  }

  _buildStump() {
    const oakAssets = getSpeciesAssets('oak');
    const stumpGroup = new THREE.Group();

    const radialSegs = 40;
    const stumpSideGeo = new THREE.CylinderGeometry(
      STUMP_RADIUS,
      STUMP_RADIUS * 1.2,
      STUMP_HEIGHT,
      radialSegs,
      10,
      true
    );
    const sp = stumpSideGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i);
      const y = sp.getY(i);
      const z = sp.getZ(i);
      const a = Math.atan2(z, x);
      const r = Math.hypot(x, z);
      const tBot = Math.max(0, 0.5 - y / STUMP_HEIGHT);
      const flare = Math.pow(tBot, 2.1) * (0.18 + 0.14 * Math.sin(a * 5 + 0.6));
      const sc = (r + flare) / (r || 1);
      sp.setX(i, x * sc);
      sp.setZ(i, z * sc);
    }
    stumpSideGeo.computeVertexNormals();
    const side = new THREE.Mesh(stumpSideGeo, oakAssets.plainBarkMat);
    side.position.y = STUMP_HEIGHT * 0.5;
    side.castShadow = true;
    side.receiveShadow = true;
    stumpGroup.add(side);

    const topGeo = new THREE.CircleGeometry(STUMP_RADIUS * 1.005, radialSegs);
    topGeo.rotateX(-Math.PI / 2);
    const top = new THREE.Mesh(topGeo, oakAssets.endGrainMat);
    top.position.y = STUMP_HEIGHT + 0.002;
    top.receiveShadow = true;
    stumpGroup.add(top);

    this.root.add(stumpGroup);
  }

  /**
   * Rustic 3D Covered Woodshed Firewood Rack behind the chopping stump —
   * fills up billet by billet with every piece of firewood you split!
   */
  _buildWoodshedRack() {
    this.rackGroup = new THREE.Group();
    this.rackGroup.position.set(0, 0, -2.55);

    const postMat = new THREE.MeshStandardMaterial({ color: 0x523b27, roughness: 0.92 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.94 });

    // Base skids keeping firewood off damp forest floor
    for (const sz of [-0.22, 0.22]) {
      const skid = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.08, 0.1), postMat);
      skid.position.set(0, 0.04, sz);
      skid.castShadow = true;
      skid.receiveShadow = true;
      this.rackGroup.add(skid);
    }

    // 4 upright corner posts
    for (const sx of [-1.26, 1.26]) {
      for (const sz of [-0.28, 0.28]) {
        const h = sz < 0 ? 1.55 : 1.78;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, 0.1), postMat);
        post.position.set(sx, h * 0.5, sz);
        post.castShadow = true;
        this.rackGroup.add(post);
      }
      // Side X cross-braces holding stacked firewood neatly
      const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.62), postMat);
      sideBar.position.set(sx, 0.72, 0);
      this.rackGroup.add(sideBar);
    }

    // Slanted rustic timber plank roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.09, 0.96), roofMat);
    roof.position.set(0, 1.72, 0);
    roof.rotation.x = -0.26;
    roof.castShadow = true;
    roof.receiveShadow = true;
    this.rackGroup.add(roof);

    this.root.add(this.rackGroup);
  }

  /**
   * Visually stacks one split firewood billet into the 3D Woodshed Rack!
   */
  addBilletToRack(speciesId = 'pine') {
    if (this.rackBillets.length >= MAX_RACK_BILLETS) return;
    const idx = this.rackBillets.length;
    const assets = getSpeciesAssets(speciesId);

    const cols = 15;
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const x = -1.08 + col * 0.154 + (row % 2) * 0.04 + (Math.random() - 0.5) * 0.018;
    const y = 0.145 + row * 0.142;
    const z = (Math.random() - 0.5) * 0.06;

    // Triangular/wedge-shaped split firewood billet with bark + bright inner grain!
    const billetGeo = new THREE.CylinderGeometry(0.075, 0.08, 0.58, 5);
    billetGeo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(billetGeo, [
      assets.innerWoodMat,
      assets.endGrainMat,
      assets.endGrainMat,
    ]);
    m.position.set(x, y, z);
    m.rotation.z = (Math.random() - 0.5) * 1.4;
    m.castShadow = true;
    m.receiveShadow = true;
    this.rackGroup.add(m);
    this.rackBillets.push(m);
  }

  /**
   * Removes 1 billet from the woodshed rack when burned in Stage 4 campfire.
   */
  removeBilletFromRack() {
    if (this.rackBillets.length === 0) return;
    const m = this.rackBillets.pop();
    this.rackGroup.remove(m);
    m.geometry?.dispose();
  }

  /**
   * Restores saved firewood count into the 3D rack on startup.
   */
  populateRackCount(count, defaultSpecies = 'pine') {
    while (this.rackBillets.length > Math.min(MAX_RACK_BILLETS, count)) {
      this.removeBilletFromRack();
    }
    const toAdd = Math.min(MAX_RACK_BILLETS, count) - this.rackBillets.length;
    const order = ['pine', 'maple', 'birch', 'oak'];
    for (let i = 0; i < toAdd; i++) {
      this.addBilletToRack(i < 4 ? defaultSpecies : order[i % order.length]);
    }
  }

  _buildPreviewLine() {
    this.previewGroup = new THREE.Group();
    this.previewTopLine = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 0.016),
      new THREE.MeshBasicMaterial({
        color: 0xfff4d6,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthTest: false,
      })
    );
    this.previewTopLine.rotation.x = -Math.PI / 2;
    this.previewTopLine.renderOrder = 20;

    this.previewGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 0.06),
      new THREE.MeshBasicMaterial({
        color: 0xffcc70,
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        depthTest: false,
      })
    );
    this.previewGlow.rotation.x = -Math.PI / 2;
    this.previewGlow.renderOrder = 19;

    this.previewGroup.add(this.previewGlow, this.previewTopLine);
    this.previewGroup.visible = false;
    this.root.add(this.previewGroup);
  }

  setVisible(visible) {
    this.root.visible = visible;
    if (!visible) this.previewGroup.visible = false;
  }

  hasStandingPieces() {
    return this.standingPieces.length > 0;
  }

  /**
   * Drops one bucked cylindrical round from inventory onto the chopping stump!
   */
  loadRound(roundItem) {
    for (const p of this.standingPieces) {
      this.root.remove(p.mesh);
      p.mesh.geometry?.dispose();
    }
    this.standingPieces.length = 0;
    if (!roundItem) return;

    this.roundSerial++;
    const seed = this.roundSerial * 23 + Math.floor(Math.random() * 90);
    const radius = roundItem.radius || 0.27;
    const height = roundItem.height || 0.62;
    const speciesId = roundItem.speciesId || 'pine';

    const verts = createInitialLogPolygon(radius, 28, seed);
    const { area } = polygonAreaAndCentroid(verts);
    const { geometry, centroidX, centroidZ } = buildLogPieceGeometry(verts, height, radius, seed);
    const assets = getSpeciesAssets(speciesId);

    const mesh = new THREE.Mesh(geometry, assets.splitMaterials);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const restY = STUMP_HEIGHT + height * 0.5;
    mesh.position.set(centroidX, restY + 1.0, centroidZ);
    this.root.add(mesh);

    this.standingPieces.push({
      mesh,
      verts,
      height,
      origRadius: radius,
      origArea: area,
      area,
      seed,
      speciesId,
      offsetX: 0,
      offsetZ: 0,
      centroidX,
      centroidZ,
      restY,
      vy: -1.8,
      vx: 0,
      vz: 0,
      dropping: true,
      hasLanded: false,
      wobbleX: 0,
      wobbleZ: 0,
      wobbleVX: 0,
      wobbleVZ: 0,
    });
  }

  updateHover(raycaster, camera, pointerNDC, allowSplit) {
    if (!this.root.visible || !allowSplit || this.standingPieces.length === 0) {
      this.previewGroup.visible = false;
      this.hoverInfo = null;
      return null;
    }

    const activeMeshes = this.standingPieces.filter((p) => !p.dropping).map((p) => p.mesh);
    if (activeMeshes.length === 0) {
      this.previewGroup.visible = false;
      this.hoverInfo = null;
      return null;
    }

    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    fwd.normalize();
    const nx = -fwd.z;
    const nz = fwd.x;

    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(activeMeshes, false);

    let piece = null;
    let localPX = 0;
    let localPZ = 0;

    if (hits.length > 0) {
      const hit = hits[0];
      piece = this.standingPieces.find((p) => p.mesh === hit.object);
      if (piece) {
        localPX = hit.point.x - piece.offsetX;
        localPZ = hit.point.z - piece.offsetZ;
      }
    }

    if (!piece) {
      this.previewGroup.visible = false;
      this.hoverInfo = null;
      return null;
    }

    let test = slicePolygon(piece.verts, localPX, localPZ, nx, nz);
    if (!test) {
      for (const blend of [0.35, 0.7, 1.0]) {
        const bx = localPX + (piece.centroidX - localPX) * blend;
        const bz = localPZ + (piece.centroidZ - localPZ) * blend;
        test = slicePolygon(piece.verts, bx, bz, nx, nz);
        if (test) {
          localPX = bx;
          localPZ = bz;
          break;
        }
      }
    }
    if (!test) {
      this.previewGroup.visible = false;
      this.hoverInfo = null;
      return null;
    }

    const seg = computeCutPreviewSegment(piece.verts, localPX, localPZ, nx, nz);
    if (!seg) {
      this.previewGroup.visible = false;
      this.hoverInfo = null;
      return null;
    }

    const p0 = new THREE.Vector3(
      seg[0].x + piece.offsetX,
      piece.mesh.position.y + piece.height * 0.5 + 0.006,
      seg[0].z + piece.offsetZ
    );
    const p1 = new THREE.Vector3(
      seg[1].x + piece.offsetX,
      piece.mesh.position.y + piece.height * 0.5 + 0.006,
      seg[1].z + piece.offsetZ
    );
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const len = p0.distanceTo(p1);
    const angle = Math.atan2(-(p1.z - p0.z), p1.x - p0.x);

    this.previewGroup.position.copy(mid);
    this.previewGroup.rotation.y = angle;
    this.previewTopLine.scale.set(len * 1.04, 1, 1);
    this.previewGlow.scale.set(len * 1.08, 1, 1);
    this.previewGroup.visible = true;

    this.hoverInfo = { piece, localPX, localPZ, nx, nz, midWorld: mid };
    return this.hoverInfo;
  }

  /**
   * Builds a fallback target (largest standing piece center) for Spacebar chopping.
   */
  getFallbackTarget(camera) {
    const piece = this.standingPieces.find((p) => !p.dropping);
    if (!piece) return null;
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    return {
      piece,
      localPX: piece.centroidX,
      localPZ: piece.centroidZ,
      nx: -fwd.z,
      nz: fwd.x,
      midWorld: new THREE.Vector3(
        piece.offsetX + piece.centroidX,
        piece.mesh.position.y + piece.height * 0.5,
        piece.offsetZ + piece.centroidZ
      ),
    };
  }

  /**
   * Executes the arbitrary-plane 3D split!
   * Returns { firewoodAdded: number, roundCompleted: boolean }
   */
  executeSplit(splitInfo) {
    if (!splitInfo) return { firewoodAdded: 0, roundCompleted: false };
    const { piece, localPX, localPZ, nx, nz, midWorld } = splitInfo;
    const idx = this.standingPieces.indexOf(piece);
    if (idx === -1) return { firewoodAdded: 0, roundCompleted: false };

    const result = slicePolygon(piece.verts, localPX, localPZ, nx, nz);
    if (!result) return { firewoodAdded: 0, roundCompleted: false };

    this.standingPieces.splice(idx, 1);
    this.root.remove(piece.mesh);
    piece.mesh.geometry?.dispose();

    const areaRatio = piece.area / piece.origArea;
    const isHeavy = areaRatio > 0.55;
    let firewoodAdded = 0;

    firewoodAdded += this._spawnChild(piece, result.pos, result.posInfo, +1, nx, nz, isHeavy);
    firewoodAdded += this._spawnChild(piece, result.neg, result.negInfo, -1, nx, nz, isHeavy);

    const sp = getSpeciesAssets(piece.speciesId).species;
    this.audio.playSplitCrack(areaRatio);
    this.spawnChips(midWorld, nx, nz, sp.chipColor, isHeavy ? 20 : 14, isHeavy);

    return {
      firewoodAdded,
      roundCompleted: this.standingPieces.length === 0,
    };
  }

  _spawnChild(parent, childVerts, childInfo, pushSign, nx, nz, isHeavy) {
    const { geometry, centroidX, centroidZ } = buildLogPieceGeometry(
      childVerts,
      parent.height,
      parent.origRadius,
      parent.seed + (pushSign > 0 ? 3 : 7)
    );
    const assets = getSpeciesAssets(parent.speciesId);
    const mesh = new THREE.Mesh(geometry, assets.splitMaterials);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const worldX = parent.offsetX + centroidX;
    const worldZ = parent.offsetZ + centroidZ;
    const restY = STUMP_HEIGHT + parent.height * 0.5;
    mesh.position.set(worldX, parent.mesh.position.y, worldZ);
    this.root.add(mesh);

    const areaRatio = childInfo.area / parent.origArea;
    const distFromCenter = Math.hypot(worldX, worldZ);
    const shouldFlyOff =
      areaRatio < 0.27 ||
      distFromCenter > STUMP_RADIUS * 0.72 ||
      (this.standingPieces.length >= 3 && areaRatio < 0.35);

    if (!shouldFlyOff) {
      const sep = isHeavy ? 0.036 : 0.028;
      const spd = isHeavy ? 0.5 : 0.4;
      const child = {
        mesh,
        verts: childVerts,
        height: parent.height,
        origRadius: parent.origRadius,
        origArea: parent.origArea,
        area: childInfo.area,
        seed: parent.seed + (pushSign > 0 ? 11 : 19),
        speciesId: parent.speciesId,
        offsetX: parent.offsetX + nx * pushSign * sep,
        offsetZ: parent.offsetZ + nz * pushSign * sep,
        centroidX,
        centroidZ,
        restY,
        vy: 0.72 + Math.random() * 0.24,
        vx: nx * pushSign * spd,
        vz: nz * pushSign * spd,
        dropping: false,
        hasLanded: true,
        wobbleX: -nz * pushSign * 0.08,
        wobbleZ: nx * pushSign * 0.08,
        wobbleVX: -nz * pushSign * 1.4,
        wobbleVZ: nx * pushSign * 1.4,
      };
      child.mesh.position.x = child.offsetX + centroidX;
      child.mesh.position.z = child.offsetZ + centroidZ;
      this.standingPieces.push(child);
      return 0;
    }

    // Flying finished firewood wedge! Count it & stack a billet into the 3D Woodshed Rack!
    const latSpeed = 1.65 + (1 - Math.min(0.5, areaRatio)) * 1.4 + Math.random() * 0.5;
    const tx = -nz;
    const tz = nx;
    const tj = (Math.random() - 0.5) * 0.7;
    const bb = geometry.boundingBox;
    const approxR = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.38;

    this.fallingPieces.push({
      mesh,
      vx: nx * pushSign * latSpeed + tx * tj,
      vy: 1.55 + Math.random() * 1.0,
      vz: nz * pushSign * latSpeed + tz * tj,
      rx: -nz * pushSign * (5 + Math.random() * 3.5),
      ry: (Math.random() - 0.5) * 4.2,
      rz: nx * pushSign * (5 + Math.random() * 3.5),
      radius: Math.max(0.06, approxR),
      bounces: 0,
      resting: false,
    });

    while (this.fallingPieces.length > MAX_FALLING_WEDGES) {
      const old = this.fallingPieces.shift();
      this.root.remove(old.mesh);
      old.mesh.geometry?.dispose();
    }

    this.addBilletToRack(parent.speciesId);
    return 1;
  }

  update(dt) {
    if (!this.root.visible) return;

    for (const p of this.standingPieces) {
      if (p.mesh.position.y > p.restY || p.vy !== 0) {
        p.vy += GRAVITY * dt;
        p.mesh.position.y += p.vy * dt;
        if (p.mesh.position.y <= p.restY) {
          p.mesh.position.y = p.restY;
          if (p.dropping && !p.hasLanded) {
            p.hasLanded = true;
            p.dropping = false;
            this.audio.playCollectStack();
            p.vy = 0;
          } else if (Math.abs(p.vy) > 0.6) {
            this.audio.playWoodClatter(Math.abs(p.vy) * 0.6, true);
            p.vy = -p.vy * 0.14;
          } else {
            p.vy = 0;
          }
        }
      }

      if (Math.abs(p.vx) > 0.001 || Math.abs(p.vz) > 0.001) {
        p.offsetX += p.vx * dt;
        p.offsetZ += p.vz * dt;
        p.mesh.position.x = p.offsetX + p.centroidX;
        p.mesh.position.z = p.offsetZ + p.centroidZ;
        const fric = Math.exp(-12 * dt);
        p.vx *= fric;
        p.vz *= fric;
      }

      p.wobbleVX += (-85 * p.wobbleX - 11 * p.wobbleVX) * dt;
      p.wobbleVZ += (-85 * p.wobbleZ - 11 * p.wobbleVZ) * dt;
      p.wobbleX += p.wobbleVX * dt;
      p.wobbleZ += p.wobbleVZ * dt;
      p.mesh.rotation.x = p.wobbleX;
      p.mesh.rotation.z = p.wobbleZ;
    }

    for (const d of this.fallingPieces) {
      if (d.resting) continue;
      d.vy += GRAVITY * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
      d.mesh.rotation.z += d.rz * dt;

      const distR = Math.hypot(d.mesh.position.x, d.mesh.position.z);
      if (d.mesh.position.y < STUMP_HEIGHT + d.radius * 0.6 && distR < STUMP_RADIUS + d.radius * 0.75) {
        if (d.mesh.position.y > STUMP_HEIGHT - 0.14 && d.vy < 0) {
          d.mesh.position.y = STUMP_HEIGHT + d.radius * 0.6;
          d.vy = Math.abs(d.vy) * 0.35;
          const pushOut = 1.2 / (distR || 1);
          d.vx += d.mesh.position.x * pushOut;
          d.vz += d.mesh.position.z * pushOut;
          this.audio.playWoodClatter(Math.abs(d.vy) + 1.1, true);
        } else {
          const nx = d.mesh.position.x / (distR || 1);
          const nz = d.mesh.position.z / (distR || 1);
          const tr = STUMP_RADIUS + d.radius * 0.85;
          d.mesh.position.x = nx * tr;
          d.mesh.position.z = nz * tr;
          d.vx = nx * Math.max(0.8, Math.abs(d.vx) * 0.55);
          d.vz = nz * Math.max(0.8, Math.abs(d.vz) * 0.55);
        }
      }

      const terrainY =
        distR <= 3.6
          ? 0
          : (Math.sin(d.mesh.position.x * 0.11) * Math.cos(d.mesh.position.z * 0.1) * 1.15 +
              Math.sin(d.mesh.position.x * 0.28 + d.mesh.position.z * 0.22) * 0.32) *
            Math.min(1, (distR - 3.6) / 9.0);
      const floorY = terrainY + Math.max(0.09, d.radius * 1.08);
      if (d.mesh.position.y <= floorY) {
        d.mesh.position.y = floorY;
        const spd = Math.abs(d.vy);
        if (spd > 0.75 && d.bounces < 4) {
          d.bounces++;
          this.audio.playWoodClatter(spd, false);
          d.vy = spd * 0.28;
          d.vx *= 0.62;
          d.vz *= 0.62;
          d.rx *= 0.58;
          d.ry *= 0.58;
          d.rz *= 0.58;
        } else {
          d.vy = 0;
          d.vx *= Math.exp(-9 * dt);
          d.vz *= Math.exp(-9 * dt);
          d.rx *= Math.exp(-10 * dt);
          d.ry *= Math.exp(-10 * dt);
          d.rz *= Math.exp(-10 * dt);
          const targetRotX = Math.PI * 0.5;
          d.mesh.rotation.x += (targetRotX - d.mesh.rotation.x) * (1 - Math.exp(-7 * dt));
          if (Math.hypot(d.vx, d.vz) < 0.04 && Math.abs(d.rx) < 0.08) {
            d.resting = true;
          }
        }
      }
    }
  }
}
