import { THREE } from './lib.mjs';

/**
 * Macro fragment for the layer-height demonstration: a sculpted shoulder with a
 * blended boss, a raised ring ridge and a rivet. The height field is quantised
 * to the real layer height, so 0.03 / 0.05 / 0.10 mm steps are physically exact.
 */
export function buildLayerMacroModel({ layerMm = 0.05, material, quality = 1 } = {}) {
  const mat = material || new THREE.MeshPhysicalMaterial({ color: '#7d8790', roughness: 0.4, clearcoat: 0.42, clearcoatRoughness: 0.32, sheen: 0.22, sheenColor: new THREE.Color('#d2d9df') });
  const nx = Math.round(525 * quality), nz = Math.round(525 * quality);
  const xMin = -22.2, xMax = 19.8, zMin = -18.0, zMax = 24.0;

  const smoothMax = (a, b, k = 1.4) => {
    const h = THREE.MathUtils.clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
    return a + (b - a) * h + k * h * (1 - h);
  };
  const smoothstep = (e0, e1, x) => { const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

  function baseDome(x, z) {
    const r2 = x * x + z * z;
    return -33.0 + Math.sqrt(Math.max(0, 42 * 42 - r2));
  }
  function boss(x, z) {
    const dx = x - 6.8, dz = z - 3.4;
    return -10.6 + Math.sqrt(Math.max(0, 22 * 22 - dx * dx - dz * dz)) + 1.3;
  }
  function height(x, z) {
    let h = baseDome(x, z);
    const hb = boss(x, z);
    // blend only where boss is valid
    h = smoothMax(h, hb, 1.5);
    // raised ring ridge lying on the shoulder
    const rx = (x + 4.6) / 1.0, rz = (z + 1.8) / 0.86;
    const d = Math.hypot(rx, rz);
    const ring = Math.abs(d - 10.8);
    if (ring < 3.1) {
      const s = Math.sqrt(Math.max(0, 1 - (ring / 3.1) ** 2));
      h += 3.0 * s * (0.8 + 0.2 * smoothstep(-3, 3, x));
    }
    // rivet
    const dr = Math.hypot(x + 11.4, z - 5.6);
    if (dr < 3.5) h += 2.5 * Math.sqrt(Math.max(0, 1 - (dr / 3.5) ** 2));
    // shallow groove between ring and boss
    const dg = Math.abs(d - 6.4);
    if (dg < 1.2) h -= 0.55 * Math.cos((dg / 1.2) * Math.PI * 0.5) ** 2;
    return h;
  }

  const cols = nx + 1, rows = nz + 1;
  const positions = new Float32Array(cols * rows * 3);
  let p = 0;
  for (let iz = 0; iz < rows; iz++) {
    const z = zMin + (iz / nz) * (zMax - zMin);
    for (let ix = 0; ix < cols; ix++) {
      const x = xMin + (ix / nx) * (xMax - xMin);
      const y = Math.floor(height(x, z) / layerMm) * layerMm;
      positions[p++] = x;
      positions[p++] = y;
      positions[p++] = z;
    }
  }
  const indices = new Uint32Array(nx * nz * 6);
  let q = 0;
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * cols + ix, b = a + 1, c = a + cols, d = c + 1;
      indices[q++] = a; indices[q++] = c; indices[q++] = b;
      indices[q++] = b; indices[q++] = c; indices[q++] = d;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
