import * as THREE from 'three';
import { hornMesh, mesh } from '../geometry';

function lathe(points: [number, number][], segments = 64, samples = 36): THREE.LatheGeometry {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)));
  return new THREE.LatheGeometry(curve.getPoints(samples), segments);
}

/**
 * Фигурка «Барашек — символ года» для иллюстрации к кейсу «Есть только идея».
 * Кудрявый баран с закрученными рогами на круглой подставке. Низ на y = 0, морда смотрит в +Z.
 */
export function createRamFigurine(material: THREE.Material): { group: THREE.Group; height: number } {
  const group = new THREE.Group();

  const add = (
    geo: THREE.BufferGeometry,
    pos?: [number, number, number],
    rot?: [number, number, number],
    scale?: [number, number, number],
  ): THREE.Mesh => {
    const m = mesh(geo, material);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scale) m.scale.set(scale[0], scale[1], scale[2]);
    group.add(m);
    return m;
  };

  // Подставка.
  add(
    lathe([
      [0, 0],
      [24, 0],
      [26.5, 1.4],
      [27, 3.2],
      [25.5, 5.0],
      [24, 5.6],
      [0, 5.6],
    ]),
  );

  // Ноги и копыта.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      add(new THREE.CapsuleGeometry(4.4, 11.5, 8, 20), [sx * 11.4, 13.6, sz * 8.6 + 0.4]);
      add(new THREE.CylinderGeometry(4.9, 5.2, 3.4, 24), [sx * 11.4, 7.4, sz * 8.6 + 0.4]);
    }
  }

  // Туловище.
  add(new THREE.SphereGeometry(18.5, 56, 40), [0, 28.5, -1.5], [0, 0, 0], [1.18, 0.96, 1.22]);

  // Кудри шерсти.
  const curls: [number, number, number, number][] = [
    [0, 46.5, -5, 8.2],
    [-10.5, 44.2, -9, 6.6],
    [10.5, 44.2, -9, 6.6],
    [-15.5, 37.5, -8, 6.8],
    [15.5, 37.5, -8, 6.8],
    [0, 45.4, -15.5, 7.2],
    [-8.5, 42.5, 5.5, 5.8],
    [8.5, 42.5, 5.5, 5.8],
    [0, 41.5, 11.5, 7.4],
    [-17.5, 29.5, -1, 6.6],
    [17.5, 29.5, -1, 6.6],
    [-11, 43.5, -3, 5.6],
    [11, 43.5, -3, 5.6],
  ];
  for (const [x, y, z, r] of curls) add(new THREE.SphereGeometry(r, 32, 24), [x, y, z]);

  // Хвостик.
  add(new THREE.SphereGeometry(5.2, 32, 24), [0, 31.5, -25.2]);

  // Голова и морда.
  add(new THREE.SphereGeometry(11.2, 56, 40), [0, 54.6, 17.2], [0, 0, 0], [1.0, 1.0, 1.08]);
  add(new THREE.SphereGeometry(7.4, 44, 32), [0, 50.4, 26.2], [0, 0, 0], [1.02, 0.86, 0.92]);
  add(new THREE.SphereGeometry(2.25, 28, 20), [0, 52.0, 32.8], [0, 0, 0], [1.25, 0.8, 0.82]);
  // Ноздри-бугорки.
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.95, 18, 14), [s * 1.7, 52.45, 33.75], [0, 0, 0], [1, 0.8, 0.6]);
  // Глаза.
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(2.05, 26, 20), [s * 5.35, 57.3, 26.0], [0, s * 0.38, 0], [0.85, 1.0, 0.45]);
  }
  // Уши.
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(4.3, 30, 22), [s * 13.9, 56.2, 12.6], [0.15, s * 0.35, s * -0.42], [1.55, 0.55, 0.82]);
  }
  // Бородка.
  add(hornMesh(new THREE.Vector3(0, 45.4, 28.6), new THREE.Vector3(0, 35.6, 31.4), 2.9, 18));

  // Закрученные рога.
  for (const s of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    const steps = 46;
    const turns = 1.5;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = u * turns * Math.PI * 2;
      const r = 9.4 * (1 - 0.8 * Math.pow(u, 0.92));
      const x = s * (8.2 + 5.4 * u);
      const y = 58.4 + r * Math.cos(a) * 0.98;
      const z = 12.8 + r * Math.sin(a) * 0.92;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    add(new THREE.TubeGeometry(curve, 90, 2.3, 16, false));
    const tip = pts[pts.length - 1];
    add(new THREE.SphereGeometry(2.0, 22, 16), [tip.x, tip.y, tip.z]);
    // Второй, чуть меньший виток для объёма.
    const pts2: THREE.Vector3[] = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = 0.55 + u * turns * 0.82 * Math.PI * 2;
      const r = 6.2 * (1 - 0.72 * u);
      pts2.push(new THREE.Vector3(s * (12.8 + 2.8 * Math.sin(u * Math.PI)), 59.1 + r * Math.cos(a), 11.8 + r * Math.sin(a) * 0.9));
    }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), 64, 1.35, 12, false));
  }

  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  return { group, height: box.max.y - box.min.y };
}
