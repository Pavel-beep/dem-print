import * as THREE from 'three';

/** Выдавливает замкнутый контур в объём по центру оси Z. */
export function extrudeCentered(
  shape: THREE.Shape,
  depth: number,
  bevel = 1.2,
  curveSegments = 24,
): THREE.BufferGeometry {
  if (bevel <= 0) {
    // Без фаски: сами строим замкнутое тело (боковины + крышки-веер из центра
    // многоугольника). Каждая грань использует одни и те же вершины контура,
    // поэтому STL получается без разрывов даже на сложных кривых.
    const raw = shape.getPoints(curveSegments);
    const pts: THREE.Vector2[] = [];
    for (const p of raw) {
      const last = pts[pts.length - 1];
      if (!last || last.distanceToSquared(p) > 1e-10) pts.push(p);
    }
    while (pts.length > 1 && pts[0].distanceToSquared(pts[pts.length - 1]) < 1e-10) pts.pop();
    const n = pts.length;
    // Приводим контур к обходу против часовой стрелки.
    let area2 = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      area2 += a.x * b.y - b.x * a.y;
    }
    if (area2 < 0) pts.reverse();
    let cx = 0;
    let cy = 0;
    for (const p of pts) {
      cx += p.x;
      cy += p.y;
    }
    cx /= n;
    cy /= n;
    const h = depth / 2;
    const positions: number[] = [];
    const push = (x: number, y: number, z: number) => positions.push(x, y, z);
    // Индексы: [0..n-1] — передний контур (z=+h), [n..2n-1] — задний (z=-h), 2n — центр переда, 2n+1 — центр зада.
    for (const p of pts) push(p.x, p.y, h);
    for (const p of pts) push(p.x, p.y, -h);
    push(cx, cy, h);
    push(cx, cy, -h);
    const indices: number[] = [];
    const frontCenter = 2 * n;
    const backCenter = 2 * n + 1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      indices.push(frontCenter, i, j); // крышка спереди (+z)
      indices.push(backCenter, n + j, n + i); // крышка сзади (-z)
      indices.push(i, j, n + j, i, n + j, n + i); // боковина
    }
    const geoFlat = new THREE.BufferGeometry();
    geoFlat.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geoFlat.setIndex(indices);
    geoFlat.computeVertexNormals();
    return geoFlat;
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    steps: 1,
    curveSegments,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.92,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Конус от основания base к острию tip. */
export function hornMesh(base: THREE.Vector3, tip: THREE.Vector3, radius: number, segments = 14): THREE.ConeGeometry {
  const dir = new THREE.Vector3().subVectors(tip, base);
  const length = dir.length();
  const geo = new THREE.ConeGeometry(radius, length, segments, 1);
  geo.translate(0, length / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  geo.applyQuaternion(q);
  geo.translate(base.x, base.y, base.z);
  geo.computeVertexNormals();
  return geo;
}

/** Замкнутая ступенчатая подставка-цилиндр. */
export function pedestalGeometry(radius: number, height: number, segments = 72): THREE.LatheGeometry {
  const r = radius;
  const h = height;
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(r * 0.9, 0),
    new THREE.Vector2(r, h * 0.12),
    new THREE.Vector2(r, h * 0.34),
    new THREE.Vector2(r * 0.93, h * 0.46),
    new THREE.Vector2(r * 0.86, h * 0.5),
    new THREE.Vector2(r * 0.86, h * 0.72),
    new THREE.Vector2(r * 0.82, h * 0.9),
    new THREE.Vector2(r * 0.76, h),
    new THREE.Vector2(0, h),
  ];
  return new THREE.LatheGeometry(pts, segments);
}

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, shadows: 'both' | 'cast' | 'none' = 'both'): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadows !== 'none';
  m.receiveShadow = shadows === 'both';
  return m;
}
