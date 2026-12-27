import { THREE } from './lib.mjs';
import { loftRings } from './lib.mjs';

/** Fluted clear-resin vase (hollow, double-walled), height ~46mm. Base at y=0. */
export function buildClearVase({ material, segments = 120, radial = 96 } = {}) {
  const mat = material || new THREE.MeshPhysicalMaterial({
    color: '#eef3f8', roughness: 0.06, metalness: 0, transmission: 1, thickness: 7, ior: 1.5,
    attenuationColor: new THREE.Color('#f1dfc7'), attenuationDistance: 70, clearcoat: 1, clearcoatRoughness: 0.04,
    specularIntensity: 1, envMapIntensity: 1.35, transparent: true, side: THREE.DoubleSide,
  });
  const group = new THREE.Group();
  const H = 46;
  const fluteCount = 11;
  const outerProfile = (t) => {
    // radius profile from base to rim
    const r = 12.5 + 3.0 * Math.sin(t * Math.PI * 1.05) + 5.8 * Math.pow(t, 2.3) - 2.6 * Math.pow(t, 7);
    return r;
  };
  const flute = (t, theta) => {
    const amp = 0.035 + 0.085 * Math.pow(t, 0.8);
    return 1 + amp * Math.cos(fluteCount * theta + 0.5 * Math.sin(t * 2.0)) + 0.018 * Math.cos(2 * fluteCount * theta + 0.3);
  };
  const makeRing = (radius, y, t, twist = 0) => {
    const ring = [];
    for (let j = 0; j < radial; j++) {
      const th = (j / radial) * Math.PI * 2;
      const r = radius * flute(t, th + twist);
      ring.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r));
    }
    return ring;
  };

  const rings = [];
  // outer bottom center → rounded foot → outer wall
  const footN = 14;
  for (let i = 0; i <= footN; i++) {
    const a = (i / footN) * Math.PI * 0.5;
    const r = 0.4 + (outerProfile(0) - 0.4) * Math.sin(a);
    const y = 2.2 - 2.2 * Math.cos(a);
    rings.push(makeRing(r, y, 0, 0));
  }
  const wallSegs = 64;
  for (let i = 1; i <= wallSegs; i++) {
    const t = i / wallSegs;
    // ease in, slight flare, rounded lip
    const y = 2.2 + t * (H - 2.2);
    const r = outerProfile(t) + 0.35 * Math.sin(t * Math.PI);
    rings.push(makeRing(r, y, t, 0));
  }
  // rim roll
  const wallT = 2.1;
  const topR = outerProfile(1) + 0.35 * Math.sin(Math.PI);
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    const rr = topR - wallT * 0.5 + Math.cos(a) * (wallT * 0.5 + 0.25);
    const yy = H + Math.sin(a) * 1.15;
    rings.push(makeRing(rr, yy, 1, 0));
  }
  // inner wall down
  for (let i = wallSegs; i >= 0; i--) {
    const t = i / wallSegs;
    const y = 2.4 + t * (H - 3.0);
    const r = Math.max(1.0, outerProfile(t) + 0.35 * Math.sin(t * Math.PI) - wallT);
    rings.push(makeRing(r, y, t, 0));
  }
  // inner bottom
  const innerBaseR = outerProfile(0) - wallT + 0.4;
  for (let i = 8; i >= 0; i--) {
    const a = (i / 8) * Math.PI * 0.5;
    const r = 0.3 + (innerBaseR - 0.3) * Math.sin(a);
    const y = 4.4 - 2.0 * Math.cos(a);
    rings.push(makeRing(r, y, 0, 0));
  }

  const geo = loftRings(rings, { capStart: true, capEnd: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'vase';
  group.add(mesh);
  return group;
}
