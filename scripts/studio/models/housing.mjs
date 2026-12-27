import { THREE } from './lib.mjs';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { roundedRectShape } from './lib.mjs';

function circleHole(cx, cy, r, seg = 24) {
  const p = new THREE.Path();
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
  }
  p.closePath();
  return p;
}

function roundedFrameShape(w, h, r, border) {
  const outer = roundedRectShape(w + border * 2, h + border * 2, r + border);
  const hole = roundedRectShape(w, h, r);
  outer.holes.push(hole);
  return outer;
}

/** "Корпус датчика" — functional prototype enclosure with display window, buttons, cable gland and mounting ears. */
export function buildHousing({ material, cavityMaterial } = {}) {
  const mat = material || new THREE.MeshStandardMaterial({ color: '#aaa9a2', roughness: 0.46 });
  const cav = cavityMaterial || new THREE.MeshStandardMaterial({ color: '#2c3135', roughness: 0.75 });
  const group = new THREE.Group();
  const add = (mesh) => { group.add(mesh); return mesh; };
  const rbox = (w, h, d, r, x, y, z, m = mat) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), m);
    mesh.position.set(x, y, z);
    return add(mesh);
  };
  const cyl = (rt, rb, h, x, y, z, m = mat, seg = 32, axis = 'z') => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
    if (axis === 'z') mesh.rotation.x = Math.PI / 2;
    if (axis === 'x') mesh.rotation.z = Math.PI / 2;
    mesh.position.set(x, y, z);
    return add(mesh);
  };

  // main shell
  const W = 35, H = 45, D = 20;
  const baseY = 0.2;
  rbox(W, H, D, 2.8, 0, baseY + H / 2, 0);

  // slightly recessed front bezel plate
  rbox(W - 5.5, H - 5.5, 1.7, 2.0, 0, baseY + H / 2, D / 2 + 0.45);
  const zFront = D / 2 + 1.3;

  // display window: raised bezel + dark glass
  const bezelShape = roundedFrameShape(17.2, 9.2, 1.6, 1.15);
  const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, { depth: 1.3, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 2, curveSegments: 10 });
  const bezel = new THREE.Mesh(bezelGeo, mat);
  bezel.position.set(0, baseY + 31.8, zFront - 0.1);
  add(bezel);
  const glass = rbox(17.0, 9.0, 0.6, 1.5, 0, baseY + 31.8, zFront + 0.25, cav);
  // glass reflections: a thin raised diagonal bar (same dark material, slightly lighter highlight via geometry)
  const glint = rbox(8.5, 0.55, 0.15, 0.25, -3.6, baseY + 33.2, zFront + 0.56, new THREE.MeshStandardMaterial({ color: '#596168', roughness: 0.3 }));
  glint.rotation.z = 0.52;
  const glint2 = rbox(3.0, 0.45, 0.15, 0.2, 2.6, baseY + 30.1, zFront + 0.56, glint.material);
  glint2.rotation.z = 0.52;
  // tiny status LED
  cyl(0.75, 0.75, 0.5, 5.6, baseY + 34.2, zFront + 0.45, new THREE.MeshStandardMaterial({ color: '#f07a13', roughness: 0.35 }), 20, 'z');

  // control cluster: 3 round buttons + rotary knob
  for (let i = 0; i < 3; i++) {
    const bx = -10.6 + i * 7.0, by = baseY + 20.6;
    cyl(2.65, 2.85, 1.1, bx, by, zFront + 0.45, mat, 28, 'z');
    cyl(2.0, 2.0, 0.55, bx, by, zFront + 1.15, mat, 28, 'z');
    // small icon marks: bars/triangle/dot as thin raised boxes
    const mark = rbox(i === 1 ? 1.9 : 0.55, i === 1 ? 0.55 : (i === 0 ? 1.9 : 0.55), 0.25, 0.1, bx - (i === 2 ? 0.5 : 0), by, zFront + 1.47, cav);
    if (i === 2) { const m2 = mark.clone(); m2.position.x = bx + 0.5; group.add(m2); }
  }
  // large rotary encoder on the right side front
  cyl(4.4, 4.7, 3.0, 0, baseY + 10.5, zFront + 0.8, mat, 36, 'z');
  cyl(3.5, 3.5, 1.4, 0, baseY + 10.5, zFront + 2.75, mat, 36, 'z');
  cyl(1.0, 1.0, 0.4, -1.7, baseY + 10.5, zFront + 3.5, cav, 20, 'z');
  // knurling ribs around knob
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rib = rbox(0.55, 0.55, 2.8, 0.16, Math.cos(a) * 4.65, baseY + 10.5 + Math.sin(a) * 4.65, zFront + 0.85);
    rib.rotation.z = a;
  }

  // side ventilation slots (left side, facing -X)
  for (let i = 0; i < 6; i++) {
    // raised lip behind, dark slot slightly proud of it
    rbox(0.55, 2.0, 7.2, 0.3, -W / 2 - 0.1, baseY + 10.0 + i * 3.2, 1.8, mat);
    rbox(0.32, 1.05, 5.7, 0.2, -W / 2 - 0.38, baseY + 10.0 + i * 3.2, 1.8, cav);
  }
  // right side label recess (visible from 3/4)
  rbox(0.5, 12, 10, 0.6, W / 2 + 0.05, baseY + 29, 0.4, cav);

  // mounting ears (two per side) with screw holes
  for (const sx of [-1, 1]) {
    for (const sy of [baseY + 7.2, baseY + H - 6.4]) {
      const earX = sx * (W / 2 + 1.1);
      rbox(6.5, 7.2, 7.0, 1.5, earX, sy, 0.2);
      // reinforcement rib
      rbox(1.6, 8.2, 9.0, 0.5, sx * (W / 2 - 0.2), sy, 0.2);
      // screw hole: dark circle with metallic-looking collar
      const collar = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.52, 12, 28), mat);
      collar.position.set(earX + sx * 0.6, sy, 3.62);
      add(collar);
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 0.4, 24), cav);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(earX + sx * 0.6, sy, 3.68);
      add(hole);
    }
  }

  // cable gland under the body
  cyl(3.2, 3.8, 4.8, -6.5, baseY - 1.2, 0, mat, 32, 'y');
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.52, 12, 32), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(-6.5, baseY - 3.0 + i * 1.25, 0);
    add(ring);
  }
  cyl(2.15, 2.55, 5.8, -6.5, baseY - 5.8, 0, mat, 28, 'y');
  // cable tail (curved) leaving gland and lying on the floor
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-6.5, baseY - 8.4, 0),
    new THREE.Vector3(-6.5, baseY - 10.8, 2.5),
    new THREE.Vector3(-5.4, 1.1, 8.5),
    new THREE.Vector3(-2.0, 1.2, 14.0),
    new THREE.Vector3(5.5, 1.2, 17.0),
    new THREE.Vector3(14.5, 1.2, 16.0),
  ], false, 'catmullrom', 0.5);
  const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 1.55, 14, false), mat);
  add(cable);
  // cable ferrule at end
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.95, 3.4, 24), mat);
  ferrule.rotation.z = Math.PI / 2;
  ferrule.position.set(16.2, 1.2, 15.7);
  add(ferrule);
  cyl(1.2, 1.2, 1.2, 18.2, 1.2, 15.55, cav, 20, 'x');

  // top cap seam + four shell screws on front
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cx = sx * (W / 2 - 4.1), cy = baseY + H / 2 + sy * (H / 2 - 4.1);
    cyl(1.25, 1.25, 0.5, cx, cy, zFront + 0.1, mat, 20, 'z');
    const cross1 = rbox(1.2, 0.26, 0.2, 0.08, cx, cy, zFront + 0.42, cav);
    const cross2 = cross1.clone(); cross2.rotation.z = Math.PI / 2; group.add(cross2);
  }

  // rear gasket line (visible slightly from side)
  const seam = new THREE.Mesh(new THREE.TorusGeometry(1, 0.2, 6, 8), mat);
  seam.visible = false;
  add(seam);

  return group;
}
