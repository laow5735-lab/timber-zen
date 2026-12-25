import * as THREE from 'three';
import { getSpeciesAssets } from './trees.js';

const SAWHORSE_Y = 0.92;
const SEG_LEN = 0.62;
const GRAVITY = -14.0;

/**
 * Stage 2 Workstation: Sawhorse Bucking Station (截木架).
 * Takes collected full-length fallen trunks from inventory and lets the player
 * chop them into uniform cylindrical firewood rounds!
 */
export class BuckingStation {
  constructor(parentScene, audio, spawnChipsFn) {
    this.scene = parentScene;
    this.audio = audio;
    this.spawnChips = spawnChipsFn;

    this.root = new THREE.Group();
    this.root.visible = false;
    this.scene.add(this.root);

    this.trunkGroup = new THREE.Group();
    this.root.add(this.trunkGroup);

    this.activeTrunk = null; // { speciesId, radius, segments: [...], activeCutIdx, cutProgress }
    this.fallingRounds = [];
    this.cutRingMesh = null;
    this.notchWedgeMesh = null;

    this._buildSawhorses();
    this._buildCutIndicators();
  }

  _buildSawhorses() {
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x6f5339,
      roughness: 0.9,
    });
    const darkBeamMat = new THREE.MeshStandardMaterial({
      color: 0x523c28,
      roughness: 0.92,
    });

    // Build two sturdy rustic X-frame wooden sawhorses supporting the trunk
    const positions = [-0.95, 0.72];
    for (const sx of positions) {
      const horse = new THREE.Group();
      horse.position.set(sx, 0, 0);

      for (const side of [-1, 1]) {
        const legGeo = new THREE.CylinderGeometry(0.055, 0.065, 1.32, 8);
        const leg = new THREE.Mesh(legGeo, woodMat);
        leg.position.set(0, 0.56, side * 0.14);
        leg.rotation.x = side * 0.44;
        leg.castShadow = true;
        leg.receiveShadow = true;
        horse.add(leg);
      }
      // Horizontal brace bar
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.78), darkBeamMat);
      brace.position.set(0, 0.34, 0);
      brace.castShadow = true;
      horse.add(brace);

      this.root.add(horse);
    }

    // Long stretcher beam connecting both sawhorses at base
    const stretcher = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.11), darkBeamMat);
    stretcher.position.set(-0.12, 0.34, 0);
    stretcher.castShadow = true;
    this.root.add(stretcher);
  }

  _buildCutIndicators() {
    // Luminous warm chalk-line ring wrapping around the active bucking seam
    const ringGeo = new THREE.TorusGeometry(0.32, 0.014, 10, 36);
    ringGeo.rotateY(Math.PI / 2);
    this.cutRingMesh = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffdf8a,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.cutRingMesh.visible = false;
    this.root.add(this.cutRingMesh);

    // Bright carved golden groove indicator that deepens on first chop before severing
    const wedgeGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.09, 20);
    wedgeGeo.rotateZ(Math.PI / 2);
    this.notchWedgeMesh = new THREE.Mesh(
      wedgeGeo,
      new THREE.MeshStandardMaterial({
        color: 0xe6be7e,
        roughness: 0.7,
      })
    );
    this.notchWedgeMesh.visible = false;
    this.root.add(this.notchWedgeMesh);
  }

  setVisible(visible) {
    this.root.visible = visible;
  }

  clearTrunk() {
    while (this.trunkGroup.children.length > 0) {
      const m = this.trunkGroup.children.pop();
      m.geometry?.dispose();
    }
    this.activeTrunk = null;
    this.cutRingMesh.visible = false;
    this.notchWedgeMesh.visible = false;
  }

  clearFallingRounds() {
    for (const r of this.fallingRounds) {
      this.root.remove(r.mesh);
      r.mesh.geometry?.dispose();
    }
    this.fallingRounds.length = 0;
  }

  /**
   * Loads one collected felled tree trunk onto the sawhorses!
   */
  loadTrunk(trunkItem) {
    this.clearTrunk();
    if (!trunkItem) return;

    const assets = getSpeciesAssets(trunkItem.speciesId);
    const radius = Math.min(0.32, Math.max(0.22, trunkItem.radius * 0.72));
    const count = trunkItem.roundsCount || 5;
    const totalLen = count * SEG_LEN;
    const startX = -totalLen * 0.5 + SEG_LEN * 0.5;

    const segments = [];
    for (let i = 0; i < count; i++) {
      const segR = radius * (1.03 - (i / count) * 0.08);
      const geo = new THREE.CylinderGeometry(segR * 0.98, segR, SEG_LEN - 0.004, 24);
      geo.rotateZ(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, [
        assets.plainBarkMat,
        assets.endGrainMat,
        assets.endGrainMat,
      ]);
      mesh.position.set(startX + i * SEG_LEN, SAWHORSE_Y + segR * 0.86, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.trunkGroup.add(mesh);

      segments.push({
        mesh,
        x: startX + i * SEG_LEN,
        radius: segR,
        severed: false,
      });
    }

    this.activeTrunk = {
      speciesId: trunkItem.speciesId,
      species: assets.species,
      radius,
      segments,
      // Always chop off the rightmost overhanging log round cleanly!
      remainingCount: count,
      cutProgress: 0,
      shudder: 0,
    };

    this._positionCutRing();
  }

  _positionCutRing() {
    const tr = this.activeTrunk;
    if (!tr || tr.remainingCount <= 1) {
      this.cutRingMesh.visible = false;
      this.notchWedgeMesh.visible = false;
      return;
    }
    // Cut seam sits cleanly between segment (remainingCount - 2) and (remainingCount - 1)
    const rightSeg = tr.segments[tr.remainingCount - 1];
    const cutX = rightSeg.x - SEG_LEN * 0.5;
    const cutY = rightSeg.mesh.position.y;

    this.cutRingMesh.visible = true;
    this.cutRingMesh.position.set(cutX, cutY, 0);
    const s = (rightSeg.radius + 0.025) / 0.32;
    this.cutRingMesh.scale.set(1, s, s);

    if (tr.cutProgress > 0.05) {
      this.notchWedgeMesh.visible = true;
      this.notchWedgeMesh.position.set(cutX, cutY + rightSeg.radius * (0.85 - tr.cutProgress * 0.6), 0);
      this.notchWedgeMesh.scale.set(0.6 + tr.cutProgress * 0.8, rightSeg.radius / 0.28, rightSeg.radius / 0.28);
    } else {
      this.notchWedgeMesh.visible = false;
    }
  }

  getActiveCutWorldPos() {
    const tr = this.activeTrunk;
    if (!tr || tr.remainingCount === 0) return new THREE.Vector3(0, SAWHORSE_Y + 0.3, 0);
    if (tr.remainingCount === 1) {
      const seg = tr.segments[0];
      return seg.mesh.position.clone();
    }
    const rightSeg = tr.segments[tr.remainingCount - 1];
    return new THREE.Vector3(rightSeg.x - SEG_LEN * 0.5, rightSeg.mesh.position.y, 0);
  }

  /**
   * Executes one axe chop on the active sawhorse cut seam!
   * Returns { severedRound: {speciesId, radius, height} | null, trunkFinished: boolean }
   */
  applyChop(isPower = false) {
    const tr = this.activeTrunk;
    if (!tr || tr.remainingCount <= 0) {
      return { severedRound: null, trunkFinished: false };
    }

    const cutPos = this.getActiveCutWorldPos();
    const step = isPower ? 1.05 : 0.55;
    tr.cutProgress += step;
    tr.shudder = isPower ? 0.065 : 0.038;

    this.audio.playChopHit(Math.min(1, tr.cutProgress), isPower);
    this.spawnChips(cutPos, 0, 1, tr.species.chipColor, isPower ? 24 : 14, isPower);

    let severedRound = null;
    let trunkFinished = false;

    // Sever the rightmost log round when cut reaches 100%!
    if (tr.cutProgress >= 1.0) {
      tr.cutProgress = 0;
      const idx = tr.remainingCount - 1;
      const seg = tr.segments[idx];
      seg.severed = true;
      tr.remainingCount--;

      // Launch severed cylindrical round tumbling off the right end of the sawhorse!
      this.trunkGroup.remove(seg.mesh);
      this.root.add(seg.mesh);
      this.fallingRounds.push({
        mesh: seg.mesh,
        vx: 1.45 + Math.random() * 0.85,
        vy: 1.15 + Math.random() * 0.55,
        vz: (Math.random() - 0.5) * 1.1,
        rx: (Math.random() - 0.5) * 5,
        ry: (Math.random() - 0.5) * 4,
        rz: -(2.8 + Math.random() * 2.5),
        radius: seg.radius,
        bounces: 0,
        resting: false,
      });

      this.audio.playSplitCrack(0.8);
      severedRound = {
        speciesId: tr.speciesId,
        radius: seg.radius,
        height: SEG_LEN,
      };

      // If only 1 final round remains on the sawhorse, automatically pop it too as the final collected round!
      if (tr.remainingCount === 1) {
        const lastSeg = tr.segments[0];
        lastSeg.severed = true;
        tr.remainingCount = 0;
        this.trunkGroup.remove(lastSeg.mesh);
        this.root.add(lastSeg.mesh);
        this.fallingRounds.push({
          mesh: lastSeg.mesh,
          vx: -1.1 - Math.random() * 0.5,
          vy: 1.2 + Math.random() * 0.4,
          vz: (Math.random() - 0.5) * 0.9,
          rx: (Math.random() - 0.5) * 4,
          ry: (Math.random() - 0.5) * 3,
          rz: 2.2 + Math.random() * 2.0,
          radius: lastSeg.radius,
          bounces: 0,
          resting: false,
        });
        trunkFinished = true;
        // Return bonus last round as array or signal count = 2
        severedRound.bonusLastRound = {
          speciesId: tr.speciesId,
          radius: lastSeg.radius,
          height: SEG_LEN,
        };
      }
    }

    this._positionCutRing();
    return { severedRound, trunkFinished };
  }

  update(dt, elapsed) {
    if (!this.root.visible) return;

    // Gentle pulse on chalk cut ring
    if (this.cutRingMesh.visible) {
      this.cutRingMesh.material.opacity = 0.62 + Math.sin(elapsed * 5.0) * 0.24;
    }

    // Damped shudder on trunk when chopped
    if (this.activeTrunk && this.activeTrunk.shudder > 0.001) {
      this.activeTrunk.shudder *= Math.exp(-18 * dt);
      this.trunkGroup.position.y = -Math.sin(elapsed * 55) * this.activeTrunk.shudder;
    } else {
      this.trunkGroup.position.y = 0;
    }

    // Rigid-body bounce for severed log rounds rolling on the mossy floor
    for (const r of this.fallingRounds) {
      if (r.resting) continue;
      r.vy += GRAVITY * dt;
      r.mesh.position.x += r.vx * dt;
      r.mesh.position.y += r.vy * dt;
      r.mesh.position.z += r.vz * dt;
      r.mesh.rotation.x += r.rx * dt;
      r.mesh.rotation.y += r.ry * dt;
      r.mesh.rotation.z += r.rz * dt;

      const floorY = r.radius;
      if (r.mesh.position.y <= floorY) {
        r.mesh.position.y = floorY;
        const spd = Math.abs(r.vy);
        if (spd > 0.7 && r.bounces < 3) {
          r.bounces++;
          this.audio.playWoodClatter(spd, false);
          r.vy = spd * 0.3;
          r.vx *= 0.65;
          r.vz *= 0.65;
          r.rx *= 0.55;
          r.ry *= 0.55;
          r.rz *= 0.6;
        } else {
          r.vy = 0;
          r.vx *= Math.exp(-6 * dt);
          r.vz *= Math.exp(-6 * dt);
          r.rx *= Math.exp(-8 * dt);
          r.ry *= Math.exp(-8 * dt);
          r.rz *= Math.exp(-6 * dt);
          if (Math.hypot(r.vx, r.vz) < 0.04) r.resting = true;
        }
      }
    }

    // Cap ground rounds so FPS stays locked at 60fps
    while (this.fallingRounds.length > 24) {
      const old = this.fallingRounds.shift();
      this.root.remove(old.mesh);
      old.mesh.geometry?.dispose();
    }
  }
}
