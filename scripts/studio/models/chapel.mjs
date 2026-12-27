import { THREE } from './lib.mjs';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fbm3, smoothNoise3, mergeAll, roundedRectShape } from './lib.mjs';

function archShape(w, h, r = w / 2) {
  const s = new THREE.Shape();
  const hw = w / 2;
  s.moveTo(-hw, 0);
  s.lineTo(-hw, h - r);
  s.absarc(0, h - r, hw, Math.PI, 0, true);
  s.lineTo(hw, 0);
  s.lineTo(-hw, 0);
  return s;
}

function archHole(cx, cy, w, h) {
  const p = new THREE.Path();
  const hw = w / 2;
  p.moveTo(cx - hw, cy);
  p.lineTo(cx - hw, cy + h - hw);
  p.absarc(cx, cy + h - hw, hw, Math.PI, 0, true);
  p.lineTo(cx + hw, cy);
  p.lineTo(cx - hw, cy);
  return p;
}

function wallPanel(w, h, depth, holes, mat) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.lineTo(-w / 2, 0);
  for (const hole of holes) s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2, curveSegments: 18 });
  g.translate(0, 0, -depth / 2);
  return new THREE.Mesh(g, mat);
}

function gablePrism(width, height, depth) {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(0, height);
  s.lineTo(-width / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
}

function rockMesh({ rx = 27, rz = 21, top = 21, seed = 1.7 }) {
  const radial = 58, segs = 64, ringsCount = 30;
  const positions = [];
  const uvs = [];
  const indices = [];
  const rows = ringsCount + 1;
  const R = (th) => 1 + 0.10 * Math.sin(3 * th + 0.6 + seed) + 0.06 * Math.sin(5 * th + 1.1) + 0.04 * Math.sin(9 * th + 0.2);
  const H = (th) => top * (1 + 0.05 * Math.sin(2 * th + 0.4) + 0.035 * Math.sin(5 * th + 2.1));
  for (let i = 0; i <= ringsCount; i++) {
    const r = i / ringsCount;
    for (let j = 0; j <= segs; j++) {
      const th = (j / segs) * Math.PI * 2;
      const rr = r * R(th);
      let x = Math.cos(th) * rr * rx;
      let z = Math.sin(th) * rr * rz;
      // rock noise pushes in/out and gives crags
      const n = fbm3(Math.cos(th) * rr * 2.2 + seed, r * 3.2, Math.sin(th) * rr * 2.2, 4);
      const edge = THREE.MathUtils.smoothstep(r, 0.35, 1.0);
      const radialNoise = (n - 0.5) * 6.0 * edge;
      x += Math.cos(th) * radialNoise;
      z += Math.sin(th) * radialNoise;
      // Height profile: plateau then cliff with strata terraces
      const t = THREE.MathUtils.clamp((r - 0.42) / 0.58, 0, 1);
      const fall = t <= 0 ? 0 : Math.pow(t * t * (3 - 2 * t), 1.12);
      let y = H(th) * (1 - fall);
      const detail = (fbm3(x * 0.11 + 4, y * 0.16, z * 0.11 + seed, 4) - 0.5) * 4.2 * edge;
      y += detail;
      // terrace strata on the slopes
      if (t > 0.04) {
        const step = 2.2;
        const q = Math.floor(y / step) * step;
        y = THREE.MathUtils.lerp(y, q + step * 0.42, 0.55 * edge);
      }
      if (i === ringsCount) y = 0.1 + (n - 0.5) * 1.5;
      if (i === 0) {
        x = 0; z = 0; y = top + 0.4;
      }
      positions.push(x, y, z);
      uvs.push((x + 40) / 80, (z + 40) / 80);
    }
  }
  const row = segs + 1;
  for (let i = 0; i < ringsCount; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * row + j, b = (i + 1) * row + j, c = (i + 1) * row + j + 1, d = i * row + j + 1;
      indices.push(a, d, b, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** "Часовня на скале" — miniature with a rock crag, chapel, bell tower and pines. */
export function buildChapel(opts = {}) {
  const { material, cavityMaterial } = opts;
  const mat = material || new THREE.MeshStandardMaterial({ color: '#8b939a', roughness: 0.5 });
  const cav = cavityMaterial || new THREE.MeshStandardMaterial({ color: '#3a4046', roughness: 0.85 });
  const group = new THREE.Group();
  const add = (mesh, parent = group) => { parent.add(mesh); return mesh; };
  const box = (w, h, d, x, y, z, matUsed = mat, radius = 0.25) => {
    const g = radius > 0 ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(g, matUsed);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const parent = group;

  // --- Rock crag ---
  const rock = new THREE.Mesh(rockMesh({}), mat);
  group.add(rock);
  const plateau = 21.0;

  // front cliff outcrops framing the path
  const rockMat = mat;
  const outcrop = (x, y, z, sx, sy, sz, seed) => {
    const g = new THREE.IcosahedronGeometry(1, 3);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      const n = fbm3(px * 1.7 + seed, py * 1.7, pz * 1.7 + seed, 3);
      const k = 0.82 + 0.42 * n;
      pos.setXYZ(i, px * sx * k, py * sy * k, pz * sz * k);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, rockMat);
    m.position.set(x, y, z);
    m.rotation.y = seed;
    group.add(m);
    return m;
  };
  outcrop(-22, 3.2, 11, 9, 5.5, 7, 2.2);
  outcrop(22, 2.4, 9, 8, 4.2, 6.5, 0.7);
  outcrop(-4, 1.9, 21.5, 9, 3.2, 5.5, 3.3);
  outcrop(9, 1.4, 22.5, 6, 2.4, 4.2, 5.1);
  outcrop(-27.5, 8, 2, 5, 8, 5, 4.4);
  outcrop(25.5, 7, -6, 4.5, 7.5, 6, 1.9);
  outcrop(20, 13.2, -10, 5.5, 3.6, 5, 6.3);

  // --- Stone platform under the buildings ---
  box(35, 2.2, 16, 3.2, plateau + 1.5, -0.8, mat, 0.45);
  box(9.2, 2.6, 9.2, -9, plateau + 1.7, 3.0, mat, 0.4);

  const baseY = plateau + 2.6;

  // --- Nave ---
  const naveX = 3.4, naveZ = -1.8, naveW = 23, naveH = 11.2, naveD = 11.2;
  box(naveW, naveH, naveD, naveX, baseY + naveH / 2, naveZ, mat, 0.35);
  // corner pilasters
  for (const dx of [-naveW / 2, -naveW / 6, naveW / 6, naveW / 2]) {
    box(0.85, naveH, 0.55, naveX + dx, baseY + naveH / 2, naveZ + naveD / 2 + 0.1, mat, 0.15);
    box(0.85, naveH, 0.55, naveX + dx, baseY + naveH / 2, naveZ - naveD / 2 - 0.1, mat, 0.15);
  }
  for (const dz of [-naveD / 2, 0, naveD / 2]) {
    box(0.55, naveH, 0.85, naveX + naveW / 2 + 0.1, baseY + naveH / 2, naveZ + dz, mat, 0.15);
  }
  // cornice
  box(naveW + 1.2, 0.9, naveD + 1.0, naveX, baseY + naveH + 0.2, naveZ, mat, 0.25);
  box(naveW + 0.5, 0.5, naveD + 0.4, naveX, baseY + 0.3, naveZ, mat, 0.2);

  // --- Roof ---
  const roofH = 7.2, overhang = 1.3, roofLen = naveW + 1.8;
  const halfRun = naveD / 2 + overhang;
  const slope = Math.hypot(halfRun, roofH);
  const angle = Math.atan2(roofH, halfRun);
  for (const side of [-1, 1]) {
    const slab = box(roofLen, 0.95, slope + 0.5, naveX, baseY + naveH + roofH / 2 + 0.35, naveZ + side * halfRun / 2, mat, 0.2);
    slab.rotation.x = side * angle;
    // shingle battens
    const nBattens = 9;
    for (let b = 1; b <= nBattens; b++) {
      const f = b / (nBattens + 0.4);
      const along = f * slope;
      const dy = Math.sin(angle) * along;
      const dz = side * Math.cos(angle) * along;
      const batten = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, roofLen + 0.15, 8), mat);
      batten.rotation.z = Math.PI / 2;
      batten.position.set(naveX, baseY + naveH + roofH + 0.72 - dy, naveZ + dz + side * 0.18);
      group.add(batten);
    }
  }
  // ridge beam
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, roofLen + 0.6, 12), mat);
  ridge.rotation.z = Math.PI / 2;
  ridge.position.set(naveX, baseY + naveH + roofH + 0.7, naveZ);
  group.add(ridge);
  // gable ends
  for (const gx of [naveX - naveW / 2 - 0.02, naveX + naveW / 2 + 0.02]) {
    const gg = gablePrism(naveD, roofH - 0.15, 0.6);
    gg.rotateY(Math.PI / 2);
    const gm = new THREE.Mesh(gg, mat);
    gm.position.set(gx, baseY + naveH, naveZ);
    group.add(gm);
  }
  // small round window on right gable
  const rose = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.36, 10, 28), mat);
  rose.rotation.y = Math.PI / 2;
  rose.position.set(naveX + naveW / 2 + 0.42, baseY + naveH + roofH * 0.36, naveZ);
  group.add(rose);
  const roseIn = new THREE.Mesh(new THREE.CircleGeometry(1.2, 24), cav);
  roseIn.rotation.y = Math.PI / 2;
  roseIn.position.set(naveX + naveW / 2 + 0.37, baseY + naveH + roofH * 0.36, naveZ);
  group.add(roseIn);

  // --- Nave windows (front + right side) ---
  const addWindow = (x, y, z, rotY = 0, w = 2.2, h = 4.2) => {
    const wg = new THREE.Group();
    const frameShape = archShape(w + 0.9, h + 0.9);
    const hole = archHole(0, 0.42, w, h);
    frameShape.holes.push(hole);
    const fg = new THREE.ExtrudeGeometry(frameShape, { depth: 0.7, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2, curveSegments: 16 });
    const frame = new THREE.Mesh(fg, mat);
    frame.position.set(0, -(h + 0.9) / 2, 0);
    wg.add(frame);
    const inset = new THREE.Mesh(new THREE.ShapeGeometry(archShape(w + 0.1, h + 0.1), 16), cav);
    inset.position.set(0, -(h + 0.9) / 2 + 0.42, 0.05);
    wg.add(inset);
    // mullions
    const mv = new THREE.Mesh(new THREE.BoxGeometry(0.28, h - 0.6, 0.2), mat);
    mv.position.set(0, -(h + 0.9) / 2 + 0.42 + (h - 0.2) / 2, 0.6);
    wg.add(mv);
    const mh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.15, 0.28, 0.2), mat);
    mh.position.set(0, -(h + 0.9) / 2 + 0.42 + h * 0.5, 0.6);
    wg.add(mh);
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    group.add(wg);
  };
  // front (z+) windows right of tower
  addWindow(1.2, baseY + 6.6, naveZ + naveD / 2 + 0.28, 0);
  addWindow(9.2, baseY + 6.6, naveZ + naveD / 2 + 0.28, 0);
  // right side (x+) three windows
  for (const zx of [-4.2, 0, 4.2]) {
    addWindow(naveX + naveW / 2 + 0.25, baseY + 6.4, naveZ + zx, Math.PI / 2, 2.0, 3.8);
  }

  // --- Bell tower ---
  const twX = -9.0, twZ = 3.0, twW = 8.8, twBase = baseY, twH = 22.5;
  const wallT = 1.25;
  const doorHole = archHole(0, 0.2, 2.9, 6.0);
  const belfryHole = archHole(0, 11.0, 3.1, 6.1);
  const frontWall = wallPanel(twW, twH, wallT, [doorHole, belfryHole], mat);
  frontWall.position.set(twX, twBase, twZ + twW / 2 - wallT / 2 + 0.5);
  group.add(frontWall);
  const backWall = wallPanel(twW, twH, wallT, [belfryHole], mat);
  backWall.position.set(twX, twBase, twZ - twW / 2 + wallT / 2 - 0.5);
  backWall.rotation.y = Math.PI;
  group.add(backWall);
  const sideWallL = wallPanel(twW, twH, wallT, [belfryHole], mat);
  sideWallL.rotation.y = -Math.PI / 2;
  sideWallL.position.set(twX - twW / 2 + wallT / 2 - 0.5, twBase, twZ);
  group.add(sideWallL);
  const sideWallR = wallPanel(twW, twH, wallT, [belfryHole], mat);
  sideWallR.rotation.y = Math.PI / 2;
  sideWallR.position.set(twX + twW / 2 - wallT / 2 + 0.5, twBase, twZ);
  group.add(sideWallR);
  // inner dark core so openings read deep, and a bell silhouette
  box(3.4, 15.5, 3.4, twX, twBase + 10.5, twZ, cav, 0.2);
  // door backing cavity
  box(3.0, 5.6, 0.4, twX, twBase + 2.9, twZ + 0.4, cav, 0.05);
  // back door panel for depth when seen from front
  // plinth + cornices
  box(twW + 1.3, 1.1, twW + 1.3, twX, twBase + 0.55, twZ, mat, 0.25);
  box(twW + 1.4, 1.0, twW + 1.4, twX, twBase + 10.0, twZ, mat, 0.22);
  box(twW + 1.7, 1.15, twW + 1.7, twX, twBase + twH + 0.35, twZ, mat, 0.28);
  // corner buttresses / pilasters
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(1.25, twH, 1.25, twX + sx * (twW / 2 - 0.2), twBase + twH / 2, twZ + sz * (twW / 2 - 0.2), mat, 0.2);
  }
  // spire (octagonal tent roof with ribs)
  const spireH = 11.8, spireR = (twW / 2 + 1.7) * 1.12;
  const spire = new THREE.Mesh(new THREE.ConeGeometry(spireR, spireH, 8, 4, false, Math.PI / 8), mat);
  spire.position.set(twX, twBase + twH + 0.85 + spireH / 2, twZ);
  group.add(spire);
  // roof ribs from each corner to apex
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const start = new THREE.Vector3(twX + Math.cos(a) * spireR * 0.98, twBase + twH + 0.8, twZ + Math.sin(a) * spireR * 0.98);
    const end = new THREE.Vector3(twX, twBase + twH + 0.85 + spireH - 0.2, twZ);
    const mid = start.clone().lerp(end, 0.5);
    mid.y -= 0.18;
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const rib = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.3, 6, false), mat);
    group.add(rib);
  }
  // finial + cross
  const finialY = twBase + twH + 0.85 + spireH;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), mat);
  finial.position.set(twX, finialY - 0.1, twZ);
  group.add(finial);
  box(0.42, 4.6, 0.42, twX, finialY + 2.1, twZ, mat, 0.1);
  box(2.4, 0.42, 0.42, twX, finialY + 2.55, twZ, mat, 0.1);

  // --- Steps from plateau down the front slope ---
  const steps = [];
  for (let i = 0; i < 10; i++) {
    const f = i / 9;
    const x = twX + 3.2 + Math.sin(f * 3.3) * 4.5 + f * 4.8;
    const z = twZ + 6.8 + f * 15.0;
    const y = baseY + 1.3 - f * 13.8;
    const st = box(4.4, 0.9, 2.3, x, y, z, mat, 0.3);
    st.rotation.y = 0.28 + f * 0.5;
    steps.push(st);
  }
  // stone balustrade wall beside the top steps
  const rail = box(11.5, 1.2, 1.1, twX + 4.7, baseY + 1.4, twZ + 7.6, mat, 0.3);
  rail.rotation.y = 0.34;

  // --- Pines ---
  const addPine = (x, y, z, s = 1) => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * s, 0.55 * s, 2.2 * s, 8), mat);
    trunk.position.y = 1.1 * s;
    g.add(trunk);
    for (let i = 0; i < 4; i++) {
      const r = (2.35 - i * 0.42) * s;
      const h = (3.3 - i * 0.28) * s;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 12, 2), mat);
      cone.position.y = (2.2 + i * 1.65) * s + h * 0.35;
      cone.rotation.y = i * 0.7;
      g.add(cone);
    }
    g.position.set(x, y, z);
    group.add(g);
  };
  addPine(17.0, baseY - 0.5, -5.0, 0.86);
  addPine(19.8, plateau - 2.4, 1.8, 0.72);
  addPine(12.2, baseY - 0.4, 5.6, 0.6);
  addPine(22.5, 8.2, -4.2, 0.74);
  addPine(-23.2, 11.2, 4.2, 0.62);
  addPine(-2.4, plateau - 1.2, 7.0, 0.64);

  // --- Extra boulders ---
  outcrop(8.5, plateau + 2.0, 6.7, 2.1, 1.5, 1.6, 8.1);
  outcrop(-14.5, plateau + 2.1, 8.5, 2.6, 1.6, 2.0, 2.8);
  outcrop(18.5, 5.2, 17.5, 3.2, 2.2, 2.6, 7.2);

  return group;
}
