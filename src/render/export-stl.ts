import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createDragon } from '../three/models/dragon';

declare global {
  interface Window {
    __stlReady?: boolean;
    __stlBase64?: string;
    __stlInfo?: string;
    __stlError?: string;
  }
}

function buildDragonStl(targetHeightMm: number): ArrayBuffer {
  const root = createDragon('gray', { crisp: true });
  root.updateMatrixWorld(true);

  const geos: THREE.BufferGeometry[] = [];
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    let g = m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position') g.deleteAttribute(name);
    }
    g.morphAttributes = {};
    geos.push(g);
  });

  const merged = mergeGeometries(geos, false);
  if (!merged) throw new Error('merge failed');
  merged.computeBoundingBox();
  const bb = merged.boundingBox!;
  const s = targetHeightMm / (bb.max.y - bb.min.y);
  merged.scale(s, s, s);
  // Печатный формат: ось Z — вверх (высота), как в слайсерах.
  merged.rotateX(-Math.PI / 2);
  merged.computeBoundingBox();
  const b2 = merged.boundingBox!;
  merged.translate(-(b2.min.x + b2.max.x) / 2, -(b2.min.y + b2.max.y) / 2, -b2.min.z);

  const pos = merged.getAttribute('position');
  const triCount = pos.count / 3;
  const buffer = new ArrayBuffer(84 + triCount * 50);
  const dv = new DataView(buffer);
  const header = 'DEM print sample - dragon miniature (demo render)';
  for (let i = 0; i < header.length; i++) dv.setUint8(i, header.charCodeAt(i));
  dv.setUint32(80, triCount, true);

  let o = 84;
  for (let t = 0; t < triCount; t++) {
    const ax = pos.getX(t * 3);
    const ay = pos.getY(t * 3);
    const az = pos.getZ(t * 3);
    const bx = pos.getX(t * 3 + 1);
    const by = pos.getY(t * 3 + 1);
    const bz = pos.getZ(t * 3 + 1);
    const cx = pos.getX(t * 3 + 2);
    const cy = pos.getY(t * 3 + 2);
    const cz = pos.getZ(t * 3 + 2);
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    dv.setFloat32(o, nx, true);
    dv.setFloat32(o + 4, ny, true);
    dv.setFloat32(o + 8, nz, true);
    o += 12;
    for (const [x, y, z] of [
      [ax, ay, az],
      [bx, by, bz],
      [cx, cy, cz],
    ]) {
      dv.setFloat32(o, x, true);
      dv.setFloat32(o + 4, y, true);
      dv.setFloat32(o + 8, z, true);
      o += 12;
    }
    dv.setUint16(o, 0, true);
    o += 2;
  }
  window.__stlInfo = `triangles=${triCount} bytes=${buffer.byteLength}`;
  return buffer;
}

try {
  const buffer = buildDragonStl(60);
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  window.__stlBase64 = btoa(binary);
  window.__stlReady = true;
} catch (error) {
  window.__stlError = String((error as Error)?.stack || error);
}
