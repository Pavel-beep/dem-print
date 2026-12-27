import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export { THREE };

/** Build a smooth indexed tube/loft along a list of rings. Each ring is an array of Vector3 of equal length, closed in the radial direction. */
export function loftRings(rings, { closeStart = false, closeEnd = false, capStart = false, capEnd = false } = {}) {
  const ringCount = rings.length;
  const seg = rings[0].length;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i < ringCount; i++) {
    const u = i / (ringCount - 1);
    for (let j = 0; j <= seg; j++) {
      const p = rings[i][j % seg];
      positions.push(p.x, p.y, p.z);
      uvs.push(u, j / seg);
    }
  }
  const row = seg + 1;
  for (let i = 0; i < ringCount - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + j + 1;
      const d = i * row + j + 1;
      indices.push(a, d, b, b, d, c);
    }
  }
  const addCap = (ringIndex, flip) => {
    const center = new THREE.Vector3();
    for (const p of rings[ringIndex]) center.add(p);
    center.multiplyScalar(1 / seg);
    const ci = positions.length / 3;
    positions.push(center.x, center.y, center.z);
    uvs.push(0, 0.5);
    for (let j = 0; j < seg; j++) {
      const a = ringIndex * row + j;
      const b = ringIndex * row + j + 1;
      if (flip) indices.push(ci, b, a);
      else indices.push(ci, a, b);
    }
  };
  if (capStart) addCap(0, true);
  if (capEnd) addCap(ringCount - 1, false);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** Sweep a variable cross-section along a CatmullRom curve. radiusFn(t, theta) -> [rNormal, rBinormal]. */
export function sweepTube(points, radiusFn, { tubularSegments = 120, radialSegments = 16, closed = false, tension = 0.5 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', tension);
  const frames = curve.computeFrenetFrames(tubularSegments, closed);
  const rings = [];
  const ringCount = closed ? tubularSegments : tubularSegments + 1;
  for (let i = 0; i < ringCount; i++) {
    const t = i / tubularSegments;
    const P = curve.getPointAt(Math.min(t, 1));
    const N = frames.normals[i % frames.normals.length];
    const B = frames.binormals[i % frames.binormals.length];
    const ring = [];
    for (let j = 0; j < radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const [rn, rb] = radiusFn(t, theta);
      ring.push(new THREE.Vector3().copy(P).addScaledVector(N, Math.cos(theta) * rn).addScaledVector(B, Math.sin(theta) * rb));
    }
    rings.push(ring);
  }
  if (closed) rings.push(rings[0].map((p) => p.clone()));
  return loftRings(rings, { capStart: !closed, capEnd: !closed });
}

export function cylinderBetween(a, b, r1, r2 = r1, radialSegments = 10) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r2, r1, len, radialSegments, 1, false);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  g.applyQuaternion(q);
  g.translate(a.x, a.y, a.z);
  return g;
}

export function mergeAll(geoms, { crease = false } = {}) {
  let list = geoms.map((g) => {
    const c = g.index ? g.toNonIndexed() : g.clone();
    if (!c.getAttribute('uv')) {
      const count = c.getAttribute('position').count;
      c.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const name of Object.keys(c.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) c.deleteAttribute(name);
    }
    if (!c.getAttribute('normal')) c.computeVertexNormals();
    return c;
  });
  const merged = mergeGeometries(list, false);
  if (crease) {
    const creased = toCreasedNormals(merged, crease);
    return creased;
  }
  return merged;
}

export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Deterministic pseudo noise helpers for carving/sculpting */
export function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function smoothNoise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const lerp = (a, b, t) => a + (b - a) * t;
  const n = (dx, dy, dz) => hash3(ix + dx, iy + dy, iz + dz);
  return lerp(
    lerp(lerp(n(0, 0, 0), n(1, 0, 0), ux), lerp(n(0, 1, 0), n(1, 1, 0), ux), uy),
    lerp(lerp(n(0, 0, 1), n(1, 0, 1), ux), lerp(n(0, 1, 1), n(1, 1, 1), ux), uy),
    uz
  );
}

export function fbm3(x, y, z, octaves = 4) {
  let a = 0.5, f = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += a * smoothNoise3(x * f, y * f, z * f);
    norm += a;
    a *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}
