import { THREE } from './lib.mjs';

/**
 * Ammonite "Spiral" вЂ” hero model. Sculpted parametrically from a logarithmic whorl
 * with growth ribs, venter tubercles and a recessed aperture.
 * Natural coordinates: spiral in XY plane, thickness along Z, centred on origin.
 */
export function buildAmmonite(opts = {}) {
  const {
    Rmax = 18.2,
    whorlRatio = 2.25,
    turns = 3.12,
    tubeRatio = 0.30,
    radialStretch = 1.17,
    zStretch = 0.84,
    ribsPerTurn = 30,
    segments = 920,
    radialSegments = 28,
    ribDepth = 0.19,
    nodeDepth = 0.11,
    center = [0, 0, 0],
    scale = 1,
  } = opts;

  const k = Math.log(whorlRatio) * turns;
  const phiMax = turns * Math.PI * 2;
  const frames = [];
  const rings = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const phi = t * phiMax + 0.8;
    const R = Rmax * Math.exp(-k * (1 - t));
    const tubeR = tubeRatio * R;
    const radHalf = tubeR * radialStretch;
    const zHalf = tubeR * zStretch;
    const centerX = R * Math.cos(phi);
    const centerY = R * Math.sin(phi);
    const N = new THREE.Vector3(Math.cos(phi), Math.sin(phi), 0); // radial outward
    const T = new THREE.Vector3(-Math.sin(phi), Math.cos(phi), 0); // tangent (counter-clockwise)
    const Z = new THREE.Vector3(0, 0, 1);

    const ring = [];
    for (let j = 0; j < radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      // squarer venter / shoulder cross-section
      const cx = Math.sign(c) * Math.pow(Math.abs(c), 0.86);
      const sz = Math.sign(s) * Math.pow(Math.abs(s), 0.92);
      const venter = 0.5 + 0.5 * c; // 1 on outer venter, 0 on inner whorl side
      // growth ribs sweep backwards across the whorl
      const phase = ribsPerTurn * Math.PI * 2 * turns * t + 0.95 * s + 0.25 * Math.sin(2 * theta);
      const wave = 0.5 + 0.5 * Math.cos(phase);
      const crest = Math.pow(wave, 2.4);
      const ribMask = 0.38 + 0.62 * Math.pow(venter, 0.8);
      const rib = 1 - 0.11 + ribDepth * crest * ribMask;
      // tubercles along the venter shoulder
      const wrapped = theta > Math.PI ? theta - Math.PI * 2 : theta;
      const shoulder = Math.exp(-Math.pow((Math.abs(wrapped) - 0.48) / 0.27, 2));
      const node = nodeDepth * Math.pow(crest, 2.8) * shoulder * (0.35 + 0.65 * t);
      // subtle asymmetric opening lip
      const lip = 1 + 0.035 * Math.exp(-Math.pow((t - 0.985) / 0.03, 2)) * c;
      const keel = 0.045 * Math.exp(-Math.pow(wrapped / 0.16, 2)) * (0.4 + 0.6 * t);
      const rX = radHalf * cx * (rib + keel) * lip + node * radHalf;
      const rZ = zHalf * sz * (1 + 0.7 * (rib - 1));
      const p = new THREE.Vector3(centerX, centerY, 0)
        .addScaledVector(N, rX)
        .addScaledVector(Z, rZ);
      ring.push(p);
    }
    rings.push(ring);
    frames.push({ C: new THREE.Vector3(centerX, centerY, 0), T, N, Z, radHalf, zHalf });
  }

  // Recessed aperture: lip rolls inward and back into a dark throat.
  const end = frames[frames.length - 1];
  const endRing = rings[rings.length - 1];
  // deterministic non-twisting shrink that keeps each vertex's angular identity
  const lip1 = [];
  const lip2 = [];
  const deep1 = [];
  const deep2 = [];
  for (let j = 0; j < radialSegments; j++) {
    const base = endRing[j].clone();
    const rel = base.clone().sub(end.C);
    const inward = (sc, shiftT, shiftN, zScale = 1) => end.C.clone().addScaledVector(end.N, Ndot(end.N, rel) * sc).addScaledVector(end.Z, rel.z * zScale).addScaledVector(end.T, shiftT + shiftN);
    lip1.push(inward(0.97, 0.42, 0.02));
    lip2.push(inward(0.86, 0.62, -0.04, 0.94));
    deep1.push(inward(0.66, 0.18, -0.1, 0.9));
    deep2.push(inward(0.36, -0.35, -0.05, 0.85));
  }
  rings.push(lip1, lip2, deep1, deep2);
  // tiny final ring then center
  const deep3 = deep2.map((p) => p.clone().lerp(end.C.clone().addScaledVector(end.T, -1.1), 0.72));
  rings.push(deep3);

  const ringCount = rings.length;
  const row = radialSegments + 1;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i < ringCount; i++) {
    for (let j = 0; j <= radialSegments; j++) {
      const p = rings[i][j % radialSegments];
      positions.push(p.x, p.y, p.z);
      uvs.push(i / (ringCount - 1), j / radialSegments);
    }
  }
  for (let i = 0; i < ringCount - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + j + 1;
      const d = i * row + j + 1;
      indices.push(a, d, b, b, d, c);
    }
  }
  // end cap
  const centerIdx = positions.length / 3;
  const cEnd = end.C.clone().addScaledVector(end.T, -1.25);
  positions.push(cEnd.x, cEnd.y, cEnd.z);
  uvs.push(1, 0.5);
  const lastRow = (ringCount - 1) * row;
  for (let j = 0; j < radialSegments; j++) indices.push(centerIdx, lastRow + j, lastRow + j + 1);
  // start cap
  const startIdx = positions.length / 3;
  positions.push(frames[0].C.x, frames[0].C.y, frames[0].C.z);
  uvs.push(0, 0.5);
  for (let j = 0; j < radialSegments; j++) indices.push(startIdx, j + 1, j);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  // loft strips were wound inward for the spiral's Frenet frame; flip to outward-facing CCW
  for (let i = 0; i < indices.length; i += 3) { const t = indices[i + 1]; indices[i + 1] = indices[i + 2]; indices[i + 2] = t; }
  g.setIndex(indices);
  g.computeVertexNormals();
  // ICP-like smoothing of normals near the cap seam not needed; normals averaged across shared vertices.
  g.computeBoundingBox();
  g.computeBoundingSphere();

  const geo = g.clone();
  geo.scale(scale, scale, scale);
  geo.translate(center[0], center[1], center[2]);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function Ndot(N, v) {
  return N.x * v.x + N.y * v.y + N.z * v.z;
}

