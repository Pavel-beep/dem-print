import { THREE } from './lib.mjs';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// cube corners and the 6 tetrahedra sharing the 000-111 diagonal
const TETS = [
  [[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
  [[0, 0, 0], [1, 1, 0], [0, 1, 0], [1, 1, 1]],
  [[0, 0, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]],
  [[0, 0, 0], [0, 1, 1], [0, 0, 1], [1, 1, 1]],
  [[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1]],
  [[0, 0, 0], [1, 0, 1], [1, 0, 0], [1, 1, 1]],
];

/**
 * Marching tetrahedra for thickened gyroid sheet |g(x,y,z)| = t inside a cube.
 * Returns smooth-shaded BufferGeometry in local coords (cube spans [-L/2, L/2]^3 around origin).
 */
export function buildGyroidGeometry({ L = 36, period = 18, thickness = 0.46, N = 42, anisotropy = 0, thicknessGrad = 0 } = {}) {
  const k = (Math.PI * 2) / period;
  const half = L / 2;
  const step = L / N;
  const g = (x, y, z) => {
    const zz = z * (1 + anisotropy);
    return (
      Math.sin(k * x) * Math.cos(k * y) +
      Math.sin(k * y) * Math.cos(k * zz) +
      Math.sin(k * zz) * Math.cos(k * x)
    );
  };
  const field = (x, y, z) => Math.abs(g(x, y, z)) - thickness * (1 + thicknessGrad * y / L);
  const eps = 0.015;
  const grad = (x, y, z) => {
    const fx = (field(x + eps, y, z) - field(x - eps, y, z)) / (2 * eps);
    const fy = (field(x, y + eps, z) - field(x, y - eps, z)) / (2 * eps);
    const fz = (field(x, y, z + eps) - field(x, y, z - eps)) / (2 * eps);
    const l = Math.hypot(fx, fy, fz) || 1;
    return [fx / l, fy / l, fz / l];
  };

  // sample field on grid
  const n1 = N + 1;
  const vals = new Float32Array(n1 * n1 * n1);
  const idx = (i, j, kk) => (i * n1 + j) * n1 + kk;
  for (let i = 0; i < n1; i++) {
    const x = -half + i * step;
    for (let j = 0; j < n1; j++) {
      const y = -half + j * step;
      for (let kk = 0; kk < n1; kk++) {
        const z = -half + kk * step;
        vals[idx(i, j, kk)] = field(x, y, z);
      }
    }
  }

  const pos = [], nor = [];
  const edgeVerts = new Map(); // cache edge intersection vertices to weld smoothly
  const corner = (i, j, kk) => [-half + i * step, -half + j * step, -half + kk * step];
  const keyOf = (a, b) => (a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2]))) ? `${a[0]},${a[1]},${a[2]}|${b[0]},${b[1]},${b[2]}` : `${b[0]},${b[1]},${b[2]}|${a[0]},${a[1]},${a[2]}`);

  const edgeVertex = (a, b, fa, fb) => {
    const key = keyOf(a, b);
    if (edgeVerts.has(key)) return edgeVerts.get(key);
    const t = fa / (fa - fb);
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    const z = a[2] + (b[2] - a[2]) * t;
    const n = grad(x, y, z);
    const vi = pos.length / 3;
    pos.push(x, y, z);
    nor.push(n[0], n[1], n[2]);
    edgeVerts.set(key, vi);
    return vi;
  };

  const tri = (ia, ib, ic) => {
    const ax = pos[ia * 3], ay = pos[ia * 3 + 1], az = pos[ia * 3 + 2];
    const bx = pos[ib * 3], by = pos[ib * 3 + 1], bz = pos[ib * 3 + 2];
    const cx = pos[ic * 3], cy = pos[ic * 3 + 1], cz = pos[ic * 3 + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    // orient using average vertex normal
    const mx = nor[ia * 3] + nor[ib * 3] + nor[ic * 3];
    const my = nor[ia * 3 + 1] + nor[ib * 3 + 1] + nor[ic * 3 + 1];
    const mz = nor[ia * 3 + 2] + nor[ib * 3 + 2] + nor[ic * 3 + 2];
    if (nx * mx + ny * my + nz * mz >= 0) indices.push(ia, ib, ic); else indices.push(ia, ic, ib);
  };
  const indices = [];

  // precompute corner coords and field values
  let cX = [0, 1, 2, 3].map(() => [0, 0, 0]);
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      for (let kk = 0; kk < N; kk++) {
        // gather 8 corners values
        const cv = new Float32Array(8);
        let allIn = true, allOut = true;
        for (let ci = 0; ci < 8; ci++) {
          const di = ci & 1, dj = (ci >> 1) & 1, dk = (ci >> 2) & 1;
          const v = vals[idx(i + di, j + dj, kk + dk)];
          cv[ci] = v;
          if (v < 0) allOut = false; else allIn = false;
        }
        if (allIn || allOut) continue;
        const cornerIndex = (d) => d[0] + d[1] * 2 + d[2] * 4;
        const cornerPos = (d) => corner(i + d[0], j + d[1], kk + d[2]);
        for (const tet of TETS) {
          const ids = tet.map(cornerIndex);
          const vv = ids.map((id) => cv[id]);
          const inside = ids.filter((_, q) => vv[q] < 0);
          if (inside.length === 0 || inside.length === 4) continue;
          const localPos = (q) => { const d = tet[q]; return [i + d[0], j + d[1], kk + d[2]]; };
          const ev = (p, q) => {
            const a = localPos(p), b = localPos(q);
            return edgeVertex(corner(...a), corner(...b), vv[p], vv[q]);
          };
          if (inside.length === 1) {
            const a = vv.findIndex((v) => v < 0);
            const others = [0, 1, 2, 3].filter((q) => q !== a);
            tri(ev(a, others[0]), ev(a, others[1]), ev(a, others[2]));
          } else if (inside.length === 3) {
            const a = vv.findIndex((v) => v >= 0);
            const others = [0, 1, 2, 3].filter((q) => q !== a);
            tri(ev(a, others[0]), ev(a, others[1]), ev(a, others[2]));
          } else {
            const ins = [0, 1, 2, 3].filter((q) => vv[q] < 0);
            const outs = [0, 1, 2, 3].filter((q) => vv[q] >= 0);
            const p0 = ev(ins[0], outs[0]), p1 = ev(ins[0], outs[1]);
            const p2 = ev(ins[1], outs[1]), p3 = ev(ins[1], outs[0]);
            tri(p0, p1, p2);
            tri(p0, p2, p3);
          }
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(indices);
  return geo;
}

/** "Решётка «Гироид»" — porous lattice cube on a solid plinth. Base at y=0. */
export function buildGyroid({ material, L = 36, period = 18, thickness = 0.46, N = 42, anisotropy = 0, thicknessGrad = 0, plinthMaterial } = {}) {
  const mat = material || new THREE.MeshStandardMaterial({ color: '#7e8790', roughness: 0.44 });
  const pm = plinthMaterial || mat;
  const group = new THREE.Group();
  const plinthH = 5.5;
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(L + 5.5, plinthH, L + 5.5, 3, 1.5), pm);
  plinth.position.y = plinthH / 2;
  group.add(plinth);
  // raised rim on plinth
  const rim = new THREE.Mesh(new RoundedBoxGeometry(L + 1.0, 1.4, L + 1.0, 2, 0.5), pm);
  rim.position.y = plinthH + 0.2;
  group.add(rim);

  const geo = buildGyroidGeometry({ L, period, thickness, N, anisotropy, thicknessGrad });
  geo.translate(0, plinthH + L / 2 + 0.2, 0);
  const lattice = new THREE.Mesh(geo, mat);
  group.add(lattice);
  return group;
}
