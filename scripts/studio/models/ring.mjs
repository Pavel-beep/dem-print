import { THREE } from './lib.mjs';

/** Castable-wax signet ring with an oval bezel and a "D" monogram, ready for investment casting. Band axis Y. */
export function buildSignetRing({ material } = {}) {
  const mat = material || new THREE.MeshPhysicalMaterial({ color: '#4a825f', roughness: 0.36, clearcoat: 0.45, clearcoatRoughness: 0.3 });
  const group = new THREE.Group();

  // band — slimmer, jewellery proportions
  const bandR = 10.6, tube = 1.95;
  const band = new THREE.Mesh(new THREE.TorusGeometry(bandR, tube, 36, 128), mat);
  band.rotation.x = Math.PI / 2;
  band.position.y = 10.2;
  band.scale.set(1.0, 1.0, 0.95);
  group.add(band);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(bandR - tube + 0.55, 0.42, 16, 120), mat);
  inner.rotation.x = Math.PI / 2;
  inner.position.y = 10.2;
  group.add(inner);

  // shoulders flowing into the bezel
  for (const sx of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(3.0, 32, 20), mat);
    sh.scale.set(1.45, 0.8, 0.95);
    sh.position.set(sx * 4.2, 10.2 + tube + 0.7, 0);
    group.add(sh);
  }

  // oval bezel
  const bezelBase = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 4.2, 72), mat);
  bezelBase.scale.set(6.7, 1, 5.6);
  bezelBase.position.y = 14.0;
  group.add(bezelBase);
  const bezelTop = new THREE.Mesh(new THREE.CylinderGeometry(6.15, 6.7, 1.65, 72), mat);
  bezelTop.scale.set(1, 1, 0.86);
  bezelTop.position.y = 16.8;
  group.add(bezelTop);
  const faceY = 17.65;

  // raised oval border
  const border = new THREE.Mesh(new THREE.TorusGeometry(4.95, 0.5, 16, 112), mat);
  border.rotation.x = Math.PI / 2;
  border.scale.set(1, 0.86, 1);
  border.position.y = faceY + 0.14;
  group.add(border);
  // beaded inner line
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), mat);
    bead.position.set(Math.cos(a) * 4.2, faceY + 0.12, Math.sin(a) * 4.2 * 0.86);
    group.add(bead);
  }

  // monogram D — sculpted tube
  const pts = [];
  const stem = [-1.95, 0];
  const tubeR = 0.56;
  pts.push(new THREE.Vector3(stem[0], faceY + 0.4, -2.05));
  pts.push(new THREE.Vector3(stem[0], faceY + 0.4, 2.05));
  const arcN = 18;
  for (let i = 0; i <= arcN; i++) {
    const t = i / arcN;
    const a = -Math.PI / 2 + t * Math.PI;
    const x = stem[0] + Math.cos(a) * 3.95 * (0.94 + 0.06 * Math.sin(t * Math.PI));
    const z = Math.sin(a) * 2.05 * 1.08;
    pts.push(new THREE.Vector3(x, faceY + 0.4, z));
  }
  pts.push(new THREE.Vector3(stem[0], faceY + 0.4, -2.05));
  const dCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.18);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(dCurve, 180, tubeR, 14, false), mat));
  for (const z of [-2.05, 2.05]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(tubeR, 14, 10), mat);
    cap.position.set(stem[0], faceY + 0.4, z);
    group.add(cap);
  }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), mat);
  gem.scale.set(0.85, 0.6, 0.85);
  gem.position.set(0.78, faceY + 0.55, 0);
  gem.rotation.y = 0.78;
  group.add(gem);

  group.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(group);
  group.position.y = -bb.min.y + 0.05;
  group.position.x = -(bb.min.x + bb.max.x) / 2;
  group.position.z = -(bb.min.z + bb.max.z) / 2;
  return group;
}
