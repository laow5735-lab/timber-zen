import * as THREE from 'three';

/**
 * Watertight 2D-convex-polygon arbitrary-plane slicer & organic 3D log mesh builder
 * with smooth radial normals on bark and fibrous vertical grain on split inner faces.
 */
export function createInitialLogPolygon(radius, segments = 28, seed = 1) {
  const verts = [];
  const p1 = (seed * 1.37) % (Math.PI * 2);
  const p2 = (seed * 2.91) % (Math.PI * 2);
  const p3 = (seed * 4.73) % (Math.PI * 2);
  const ovalX = 0.95 + ((seed * 17) % 11) * 0.01;
  const ovalZ = 2.0 - ovalX;

  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const wobble =
      1.0 +
      Math.sin(a * 2 + p1) * 0.028 +
      Math.sin(a * 3 + p2) * 0.02 +
      Math.sin(a * 5 + p3) * 0.012;
    const r = radius * wobble;
    verts.push({
      x: Math.cos(a) * r * ovalX,
      z: -Math.sin(a) * r * ovalZ,
      bark: true,
      angle: a,
    });
  }
  return verts;
}

export function polygonAreaAndCentroid(verts) {
  let area2 = 0;
  let cx = 0;
  let cz = 0;
  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    const cross = a.x * (-b.z) - b.x * (-a.z);
    area2 += cross;
    cx += (a.x + b.x) * cross;
    cz += (a.z + b.z) * cross;
  }
  const area = Math.abs(area2) * 0.5;
  if (Math.abs(area2) < 1e-8) return { area: 0, cx: 0, cz: 0 };
  return { area, cx: cx / (3 * area2), cz: cz / (3 * area2) };
}

export function slicePolygon(verts, px, pz, nx, nz) {
  const EPS = 1e-5;
  const side = verts.map((v) => (v.x - px) * nx + (v.z - pz) * nz);

  let minS = Infinity;
  let maxS = -Infinity;
  for (const s of side) {
    if (s < minS) minS = s;
    if (s > maxS) maxS = s;
  }
  if (minS >= -0.02 || maxS <= 0.02) return null;

  const pos = [];
  const neg = [];
  const intersections = [];

  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const cur = verts[i];
    const nxt = verts[(i + 1) % n];
    const dCur = side[i];
    const dNxt = side[(i + 1) % n];

    if (dCur >= -EPS) pos.push({ ...cur });
    if (dCur <= EPS) neg.push({ ...cur });

    if ((dCur > EPS && dNxt < -EPS) || (dCur < -EPS && dNxt > EPS)) {
      const t = dCur / (dCur - dNxt);
      const ix = cur.x + (nxt.x - cur.x) * t;
      const iz = cur.z + (nxt.z - cur.z) * t;
      const iAngle = Math.atan2(-iz, ix);

      const isPosToNeg = dCur > 0;
      pos.push({ x: ix, z: iz, bark: isPosToNeg ? false : cur.bark, angle: iAngle });
      neg.push({ x: ix, z: iz, bark: isPosToNeg ? cur.bark : false, angle: iAngle });
      intersections.push({ x: ix, z: iz });
    }
  }

  const clean = (poly) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const prev = out[out.length - 1];
      if (!prev || Math.hypot(p.x - prev.x, p.z - prev.z) > 1e-4) out.push(p);
    }
    if (out.length > 1) {
      const first = out[0];
      const last = out[out.length - 1];
      if (Math.hypot(first.x - last.x, first.z - last.z) <= 1e-4) out.pop();
    }
    return out;
  };

  const left = clean(pos);
  const right = clean(neg);
  if (left.length < 3 || right.length < 3) return null;

  const leftInfo = polygonAreaAndCentroid(left);
  const rightInfo = polygonAreaAndCentroid(right);
  if (leftInfo.area < 0.004 || rightInfo.area < 0.004) return null;

  return {
    pos: left,
    neg: right,
    posInfo: leftInfo,
    negInfo: rightInfo,
    cutSegment: intersections.length >= 2 ? [intersections[0], intersections[1]] : null,
  };
}

export function computeCutPreviewSegment(verts, px, pz, nx, nz) {
  const hits = [];
  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    const da = (a.x - px) * nx + (a.z - pz) * nz;
    const db = (b.x - px) * nx + (b.z - pz) * nz;
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
      const t = da / (da - db);
      hits.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
  }
  return hits.length >= 2 ? [hits[0], hits[1]] : null;
}

export function buildLogPieceGeometry(verts, height, origRadius, seed = 1) {
  const { cx, cz } = polygonAreaAndCentroid(verts);
  const heightSegs = 6;

  const groups = [
    { pos: [], norm: [], uv: [] }, // 0: bark
    { pos: [], norm: [], uv: [] }, // 1: inner split grain
    { pos: [], norm: [], uv: [] }, // 2: end grain
  ];

  function pushTri(g, p0, p1, p2, n0, n1, n2, uv0, uv1, uv2) {
    g.pos.push(...p0, ...p1, ...p2);
    g.norm.push(...n0, ...n1, ...n2);
    g.uv.push(...uv0, ...uv1, ...uv2);
  }

  function faceNormal(p0, p1, p2) {
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    return [nx / len, ny / len, nz / len];
  }

  function getRingPoint(v, yNorm, isSplitFace, enx, enz, edgeT) {
    const y = yNorm * height;
    const taper = 1.0 - yNorm * 0.04;
    let x = v.x * taper;
    let z = v.z * taper;

    if (isSplitFace) {
      const env = Math.sin(edgeT * Math.PI);
      const wave =
        Math.sin(yNorm * 7.5 + seed * 3.1 + edgeT * 4.0) * 0.008 +
        Math.sin(yNorm * 16.0 + edgeT * 9.0 + seed) * 0.0035;
      x += enx * wave * env;
      z += enz * wave * env;
    } else if (v.bark) {
      const bump = Math.sin(yNorm * 9.0 + v.angle * 5.0 + seed) * 0.004;
      x += Math.cos(v.angle) * bump;
      z += -Math.sin(v.angle) * bump;
    }

    return [x - cx, y, z - cz];
  }

  const n = verts.length;

  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    const isBark = a.bark;
    const g = groups[isBark ? 0 : 1];

    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const edgeLen = Math.hypot(dx, dz);
    if (edgeLen < 1e-5) continue;

    const enx = -dz / edgeLen;
    const enz = dx / edgeLen;
    const hSub = isBark ? 1 : 4;
    const uStart = isBark ? i / 28 : 0;
    const uEnd = isBark ? (i + 1) / 28 : edgeLen / (origRadius * 2.2);

    for (let hs = 0; hs < hSub; hs++) {
      const t0 = hs / hSub;
      const t1 = (hs + 1) / hSub;
      const va = {
        x: a.x + dx * t0,
        z: a.z + dz * t0,
        bark: isBark,
        angle: Math.atan2(-(a.z + dz * t0), a.x + dx * t0),
      };
      const vb = {
        x: a.x + dx * t1,
        z: a.z + dz * t1,
        bark: isBark,
        angle: Math.atan2(-(a.z + dz * t1), a.x + dx * t1),
      };
      const ua = uStart + (uEnd - uStart) * t0;
      const ub = uStart + (uEnd - uStart) * t1;

      for (let ys = 0; ys < heightSegs; ys++) {
        const y0 = ys / heightSegs - 0.5;
        const y1 = (ys + 1) / heightSegs - 0.5;
        const v0 = ys / heightSegs;
        const v1 = (ys + 1) / heightSegs;

        const p00 = getRingPoint(va, y0, !isBark, enx, enz, t0);
        const p10 = getRingPoint(vb, y0, !isBark, enx, enz, t1);
        const p11 = getRingPoint(vb, y1, !isBark, enx, enz, t1);
        const p01 = getRingPoint(va, y1, !isBark, enx, enz, t0);

        if (isBark) {
          const lenA = Math.hypot(va.x, va.z) || 1;
          const lenB = Math.hypot(vb.x, vb.z) || 1;
          const nA = [va.x / lenA, 0.03, va.z / lenA];
          const nB = [vb.x / lenB, 0.03, vb.z / lenB];
          pushTri(g, p00, p10, p11, nA, nB, nB, [ua, v0], [ub, v0], [ub, v1]);
          pushTri(g, p00, p11, p01, nA, nB, nA, [ua, v0], [ub, v1], [ua, v1]);
        } else {
          const fn1 = faceNormal(p00, p10, p11);
          const fn2 = faceNormal(p00, p11, p01);
          pushTri(g, p00, p10, p11, fn1, fn1, fn1, [ua, v0], [ub, v0], [ub, v1]);
          pushTri(g, p00, p11, p01, fn2, fn2, fn2, [ua, v0], [ub, v1], [ua, v1]);
        }
      }
    }
  }

  // End-grain top & bottom caps preserving original log-center UVs!
  const capGroup = groups[2];
  const topTaper = 1.0 - 0.5 * 0.04;
  const botTaper = 1.0 + 0.5 * 0.04;
  const invD = 1 / (origRadius * 2.15);

  const topCenter = [cx * topTaper - cx, height * 0.5, cz * topTaper - cz];
  const botCenter = [cx * botTaper - cx, -height * 0.5, cz * botTaper - cz];
  const cU = 0.5 + cx * invD;
  const cV = 0.5 - cz * invD;

  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    const uA = 0.5 + a.x * invD;
    const vA = 0.5 - a.z * invD;
    const uB = 0.5 + b.x * invD;
    const vB = 0.5 - b.z * invD;

    const ta = getRingPoint(a, 0.5, false, 0, 0, 0);
    const tb = getRingPoint(b, 0.5, false, 0, 0, 0);
    pushTri(capGroup, topCenter, ta, tb, [0, 1, 0], [0, 1, 0], [0, 1, 0], [cU, cV], [uA, vA], [uB, vB]);

    const ba = getRingPoint(a, -0.5, false, 0, 0, 0);
    const bb = getRingPoint(b, -0.5, false, 0, 0, 0);
    pushTri(capGroup, botCenter, bb, ba, [0, -1, 0], [0, -1, 0], [0, -1, 0], [cU, cV], [uB, vB], [uA, vA]);
  }

  const totalFloats = groups.reduce((s, g) => s + g.pos.length, 0);
  const totalUvFloats = groups.reduce((s, g) => s + g.uv.length, 0);
  const positions = new Float32Array(totalFloats);
  const normals = new Float32Array(totalFloats);
  const uvs = new Float32Array(totalUvFloats);

  const geom = new THREE.BufferGeometry();
  let vOff = 0;
  let uvOff = 0;
  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    const vc = g.pos.length / 3;
    if (vc > 0) {
      positions.set(g.pos, vOff * 3);
      normals.set(g.norm, vOff * 3);
      uvs.set(g.uv, uvOff);
      geom.addGroup(vOff, vc, gi);
      vOff += vc;
      uvOff += g.uv.length;
    }
  }

  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.computeBoundingBox();
  geom.computeBoundingSphere();

  return { geometry: geom, centroidX: cx, centroidZ: cz };
}
