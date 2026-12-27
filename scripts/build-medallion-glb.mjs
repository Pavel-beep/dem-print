/**
 * Сборка public/models/medallion.glb — медальон «Карта» (контур Беларуси с
 * многослойным рельефом и подвесным кольцом) для печати в герое. Без поддержек:
 * в симуляции модель печатается чистой, а коробка подогнана под её размер.
 *
 * Формат: модель стоит вертикально, низ — yMin, верх — maxY; рельеф смотрит
 * в −Z, поэтому во время печати (переворот на 180° вокруг X) он обращён к
 * зрителю, а на подиум модель встаёт после доворота на 180° вокруг Y
 * (printer.hero.modelYawDeg = 180 в public/config.json).
 *
 * Запуск: node scripts/build-medallion-glb.mjs
 */
import fs from 'node:fs';
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildMapMedallion } from './studio/models/medallion.mjs';
import { writeGLB } from './studio/models/glb.mjs';

fs.mkdirSync('public/models', { recursive: true });

/* ---------- 1. Медальон: собираем детали в одну лёгкую сетку ---------- */

const DETAIL = 0.55;
const group = buildMapMedallion({ detail: DETAIL });
group.updateMatrixWorld(true);

const rawParts = [];
group.traverse((obj) => {
  if (!obj.isMesh) return;
  const g = obj.geometry.clone();
  g.applyMatrix4(obj.matrixWorld);
  for (const name of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
  }
  rawParts.push(g.index ? g.toNonIndexed() : g);
});
const welded = mergeVertices(mergeGeometries(rawParts, false), 1e-3);
welded.computeBoundingBox();
const b0 = welded.boundingBox;
console.log('medallion bbox', b0.min.toArray().map((v) => +v.toFixed(2)), b0.max.toArray().map((v) => +v.toFixed(2)));
console.log('medallion verts', welded.getAttribute('position').count, 'tris', welded.getIndex().count / 3);

/* ---------- 2. Поворот на 180° вокруг Y: рельеф смотрит в −Z (к зрителю при печати) ---------- */

welded.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI));
welded.computeBoundingBox();

const size = b0.getSize(new THREE.Vector3());
console.log(`medallion ${size.y.toFixed(2)} mm tall, ${size.x.toFixed(2)} wide, ${size.z.toFixed(2)} thick`);

/* ---------- 3. GLB ---------- */

const glb = writeGLB(
  [{ name: 'Medallion', geometry: welded, material: 'Resin' }],
  [{ name: 'Resin', color: '#838c95', roughness: 0.32, metallic: 0 }],
);
fs.writeFileSync('public/models/medallion.glb', glb);
console.log('public/models/medallion.glb', (glb.length / 1024).toFixed(1), 'KB');
