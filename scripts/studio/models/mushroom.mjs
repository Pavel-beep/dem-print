import { THREE } from './lib.mjs';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Ceramic mushroom figurine "Гриб" — the example for modeling from photos.
 * beforeColored=true paints it like an old glazed ceramic piece; false = single gray resin print.
 */
export function buildMushroom({ material, paint = null } = {}) {
  const gray = material || new THREE.MeshStandardMaterial({ color: '#868e95', roughness: 0.45 });
  const capMat = paint?.cap || gray;
  const stemMat = paint?.stem || gray;
  const spotMat = paint?.spot || gray;
  const baseMat = paint?.base || gray;
  const gillMat = paint?.gill || gray;
  const group = new THREE.Group();

  // --- base mound ---
  const moundGeo = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = moundGeo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const wob = 1 + 0.12 * Math.sin(a * 3 + 0.7) + 0.06 * Math.sin(a * 5 + 1.9);
    const r = Math.hypot(x, z);
    pos.setXYZ(i, x * 22 * wob, y * 6.5 * (0.82 + 0.18 * Math.sin(a * 4)), z * 19 * wob);
  }
  moundGeo.computeVertexNormals();
  const mound = new THREE.Mesh(moundGeo, baseMat);
  mound.position.y = 0.2;
  group.add(mound);

  // --- stem: lathe ---
  const stemProfile = [
    [0.01, 2.2], [8.0, 2.4], [9.0, 4.2], [8.6, 7.0], [7.2, 11.0], [6.3, 16.0], [5.6, 21.0], [5.2, 25.8], [5.0, 30.2],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const stem = new THREE.Mesh(new THREE.LatheGeometry(stemProfile, 56), stemMat);
  group.add(stem);

  // --- skirt ring on the stem ---
  const skirtProfile = [
    [5.1, 23.2], [7.8, 21.5], [11.6, 20.3], [12.8, 19.4], [11.8, 18.8], [8.0, 19.7], [5.4, 20.8],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const skirtGeo = new THREE.LatheGeometry(skirtProfile, 64);
  // ruffle the skirt: displace radius by sine in phi
  {
    const p = skirtGeo.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const r = Math.hypot(x, z);
      if (r < 1e-3) continue;
      const a = Math.atan2(z, x);
      const k = 1 + 0.075 * Math.sin(a * 9 + y * 0.3) + 0.035 * Math.sin(a * 17);
      p.setXYZ(i, x * k, y + 0.55 * Math.sin(a * 9 + 0.5), z * k);
    }
    skirtGeo.computeVertexNormals();
  }
  group.add(new THREE.Mesh(skirtGeo, stemMat));

  // --- gills under the cap ---
  const gillCount = 34;
  for (let i = 0; i < gillCount; i++) {
    const a = (i / gillCount) * Math.PI * 2;
    const long = i % 2 === 0;
    const len = long ? 18.5 : 11.5;
    const gill = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 0.42), gillMat);
    gill.position.set(Math.cos(a) * (5.2 + len / 2), 27.9 - (len / 2) * 0.035, Math.sin(a) * (5.2 + len / 2));
    gill.rotation.y = -a;
    gill.rotation.z = -0.035;
    group.add(gill);
  }

  // --- cap: lathe dome with thick rim and rolled lip ---
  const capProfileRaw = [
    [5.2, 27.3], [10.5, 27.8], [16.0, 28.4], [21.5, 28.9], [25.0, 28.8], [26.4, 29.8], [26.2, 31.6],
    [25.2, 34.2], [23.4, 37.8], [20.6, 41.6], [16.8, 45.2], [12.0, 48.4], [7.2, 50.8], [3.2, 52.1], [0.01, 52.5],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const capGeo = new THREE.LatheGeometry(capProfileRaw, 72);
  // organic wobble of the rim and dome
  {
    const p = capGeo.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const r = Math.hypot(x, z);
      const a = Math.atan2(z, x);
      const edge = THREE.MathUtils.smoothstep(r, 14, 26) * THREE.MathUtils.smoothstep(y, 27, 31) * (1 - THREE.MathUtils.smoothstep(y, 35, 50));
      const k = 1 + 0.032 * Math.sin(a * 5 + 0.4) * edge + 0.018 * Math.sin(a * 9 + 1.2) * edge;
      const dy = 0.5 * Math.sin(a * 4 + 0.3) * edge;
      p.setXYZ(i, x * k, y + dy, z * k);
    }
    capGeo.computeVertexNormals();
  }
  const cap = new THREE.Mesh(capGeo, capMat);
  group.add(cap);

  // --- warts / spots on the cap ---
  // sample dome surface analytically and place flattened irregular blobs
  const spots = [
    [0.0, 0.0, 2.9], [0.28, 0.12, 2.4], [-0.3, 0.2, 2.6], [0.5, -0.18, 2.2], [-0.52, -0.15, 2.3],
    [0.1, 0.5, 2.8], [-0.18, -0.38, 2.0], [0.6, 0.32, 1.9], [-0.62, 0.36, 2.2], [0.25, -0.56, 2.2],
    [-0.3, -0.6, 2.0], [0.72, -0.04, 1.7], [-0.74, -0.08, 1.8], [0.52, 0.56, 1.8], [-0.5, 0.6, 1.9],
    [0.04, -0.76, 2.1], [0.38, -0.78, 1.5], [-0.15, 0.75, 1.9], [0.76, 0.42, 1.5], [-0.76, 0.44, 1.5],
  ];
  // approximate dome height as function of polar radius s (0 apex .. 1 rim)
  const domePoint = (s, az) => {
    const R = 25.6;
    const r = s * R;
    const y = 29.4 + 23.0 * Math.pow(Math.max(0, 1 - Math.pow(s, 2.05)), 0.72);
    return new THREE.Vector3(Math.cos(az) * r, y - 0.1, Math.sin(az) * r);
  };
  const spotSeeds = [0.3, 1.9, 4.2, 0.8];
  for (const [sx, sz, size] of spots) {
    const raw = Math.hypot(sx, sz);
    if (raw > 0.93) continue;
    const az = Math.atan2(sz, sx);
    const s = raw;
    const p = domePoint(s, az);
    const g = new THREE.SphereGeometry(1, 16, 10);
    const pp = g.getAttribute('position');
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i);
      const a = Math.atan2(z, x);
      const rr = 1 + 0.13 * Math.sin(a * 3 + spotSeeds[0] + p.x) + 0.08 * Math.sin(a * 5 + p.z);
      pp.setXYZ(i, x * rr, y * rr, z * rr);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, spotMat);
    m.scale.set(size * 1.25, size * 0.42, size * 1.12);
    m.position.copy(p).add(new THREE.Vector3(0, size * 0.14, 0));
    // tilt outward following dome slope
    const n = new THREE.Vector3(p.x, 14 + s * 15, p.z).normalize();
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    group.add(m);
  }

  // --- grass tufts on the mound ---
  const addGrass = (x, z, h, leanX, leanZ) => {
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(1.1 - i * 0.16, h - i * 3.2, 8), baseMat);
      blade.position.set(x + (i - 1) * 1.6, 4.5 + (h - i * 3.2) / 2, z + (i - 0.5) * 0.9);
      blade.rotation.z = leanX + (i - 1) * 0.24;
      blade.rotation.x = leanZ + (i - 1) * 0.13;
      group.add(blade);
    }
  };
  addGrass(-16, 5, 9.5, 0.3, -0.15);
  addGrass(15, 6.5, 8.5, -0.28, -0.1);
  addGrass(9, -13, 7.5, -0.12, 0.3);
  addGrass(-12, -11, 7.0, 0.16, 0.28);

  // small pebbles
  for (const [x, z, r] of [[-20, -2, 2.8], [20, -3, 2.4], [4, 17, 2.2], [-6, 16, 1.7]]) {
    const peb = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), baseMat);
    const pp = peb.geometry.getAttribute('position');
    for (let i = 0; i < pp.count; i++) {
      const k = 0.82 + 0.3 * Math.sin(pp.getX(i) * 2.1 + i * 1.7);
      pp.setXYZ(i, pp.getX(i) * k, pp.getY(i) * k * 0.7, pp.getZ(i) * k);
    }
    peb.geometry.computeVertexNormals();
    peb.position.set(x, 1.8, z);
    group.add(peb);
  }

  // scale to 62 mm tall and rest on ground
  group.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(group);
  const scale = 62 / (bb.max.y - bb.min.y);
  group.scale.setScalar(scale);
  group.position.y = -bb.min.y * scale + 0.05;
  return group;
}
