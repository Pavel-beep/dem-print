import * as THREE from 'three';

function lathe(points: [number, number][], segments = 56, samples = 44): THREE.LatheGeometry {
  const spline = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)));
  return new THREE.LatheGeometry(spline.getPoints(samples), segments);
}

export interface CatFigurine {
  group: THREE.Group;
  /** Высота фигурки в локальных единицах (мм). */
  height: number;
}

/**
 * Демо-фигурка «Кот-хранитель»: сидящий кот на круглой подставке с ошейником,
 * бубенчиком и хвостом, обвивающим лапы. Собрана из гладких тел вращения —
 * хорошо читается в серой смоле и красиво смотрится вверх ногами под платформой.
 * Низ подставки на y = 0, ось симметрии — x = 0, z ≈ 0.
 */
export function createCatFigurine(material: THREE.Material): CatFigurine {
  const group = new THREE.Group();

  const add = (
    geo: THREE.BufferGeometry,
    pos?: [number, number, number],
    rot?: [number, number, number],
    scale?: [number, number, number],
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
    group.add(mesh);
    return mesh;
  };

  // Круглая подставка.
  add(
    lathe(
      [
        [0, 0],
        [14.4, 0],
        [16.5, 1.0],
        [17, 3.2],
        [16.3, 4.2],
        [15.2, 4.5],
        [0, 4.5],
      ],
      72,
      30,
    ),
  );

  // Туловище — округлое тело вращения.
  add(
    lathe(
      [
        [0, 4.1],
        [11.0, 4.3],
        [13.5, 7.6],
        [14.6, 13],
        [14.0, 19.5],
        [11.9, 25.5],
        [9.3, 30.2],
        [7.1, 33.5],
        [4.9, 35.1],
        [0, 35.6],
      ],
      64,
      64,
    ),
    [0, 0, 0.2],
  );

  // Бёдра.
  for (const side of [-1, 1]) {
    add(new THREE.SphereGeometry(7.5, 40, 30), [side * 8.7, 12.4, -0.5], [0, 0, side * 0.08], [0.84, 1.06, 1.18]);
  }

  // Голова, щёки, подбородок.
  add(new THREE.SphereGeometry(11, 56, 42), [0, 45.4, 1.6], [0, 0, 0], [1.08, 0.95, 1.0]);
  for (const side of [-1, 1]) {
    add(new THREE.SphereGeometry(4.6, 32, 24), [side * 7.0, 42.3, 5.3], [0, 0, 0], [1.0, 0.82, 0.8]);
    add(new THREE.SphereGeometry(2.5, 28, 20), [side * 2.2, 42.5, 11.35], [0, 0, 0], [1.04, 0.82, 0.8]);
    add(new THREE.SphereGeometry(1.75, 28, 20), [side * 4.55, 46.75, 10.95], [0, side * 0.24, 0], [0.86, 1.0, 0.44]);
  }
  add(new THREE.SphereGeometry(3.4, 32, 24), [0, 40.4, 10.0], [0, 0, 0], [1.15, 0.8, 0.82]);
  // Носик.
  add(new THREE.SphereGeometry(1.25, 24, 18), [0, 43.75, 13.3], [0.3, 0, 0], [1.22, 0.82, 0.86]);

  // Уши с внутренним рельефом.
  const earProfile: [number, number][] = [
    [0, 0],
    [3.9, 0],
    [3.75, 1.4],
    [3.25, 3.9],
    [2.4, 6.8],
    [1.25, 9.2],
    [0, 10.4],
  ];
  const innerEarProfile: [number, number][] = [
    [0, 0],
    [2.5, 0.2],
    [2.25, 1.5],
    [1.65, 3.4],
    [0.85, 5.2],
    [0, 6.4],
  ];
  for (const side of [-1, 1]) {
    add(lathe(earProfile, 40, 26), [side * 6.7, 50.3, 0.9], [0.05, 0, side * 0.17], [1, 1, 0.62]);
    add(lathe(innerEarProfile, 32, 22), [side * 6.6, 51.6, 2.0], [0.05, 0, side * 0.17], [1, 1, 0.5]);
  }

  // Передние лапы и пальцы.
  for (const side of [-1, 1]) {
    add(new THREE.CapsuleGeometry(2.25, 5.2, 10, 24), [side * 4.15, 8.5, 11.0], [0.1, 0, side * 0.03]);
    add(new THREE.SphereGeometry(2.2, 28, 20), [side * 4.15, 4.95, 13.2], [0, 0, 0], [1.06, 0.72, 0.95]);
    add(new THREE.SphereGeometry(1.15, 20, 16), [side * 3.35, 4.85, 14.05], [0, 0, 0], [1, 0.75, 0.9]);
    add(new THREE.SphereGeometry(1.15, 20, 16), [side * 4.95, 4.85, 14.05], [0, 0, 0], [1, 0.75, 0.9]);
  }

  // Ошейник с бубенчиком.
  add(new THREE.TorusGeometry(8.85, 1.15, 22, 80), [0, 36.6, 1.1], [Math.PI / 2 + 0.16, 0, 0]);
  add(new THREE.SphereGeometry(1.9, 28, 20), [0, 34.35, 10.75]);
  add(new THREE.TorusGeometry(0.62, 0.28, 10, 24), [0, 36.0, 10.3], [0.2, 0, 0]);

  // Хвост, обвивающий кота справа и лежащий у лап.
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.6, 8.6, -12.6),
    new THREE.Vector3(8.6, 6.7, -12.5),
    new THREE.Vector3(14.6, 5.9, -6.8),
    new THREE.Vector3(16.0, 5.7, 2.2),
    new THREE.Vector3(14.0, 6.3, 10.0),
    new THREE.Vector3(9.6, 7.0, 13.6),
    new THREE.Vector3(7.0, 7.6, 14.5),
  ]);
  add(new THREE.TubeGeometry(tailCurve, 96, 2.85, 24, false));
  add(new THREE.SphereGeometry(3.0, 32, 24), [6.9, 7.7, 14.5]);
  add(new THREE.SphereGeometry(2.9, 28, 20), [0.6, 8.6, -12.6]);

  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  return { group, height: box.max.y - box.min.y };
}
