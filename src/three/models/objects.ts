import * as THREE from 'three';
import { extrudeCentered, hornMesh, mesh, pedestalGeometry } from '../geometry';
import { emissiveWarm, resinMaterial, type ResinKind } from '../materials';

function roundedRect(width: number, height: number, radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + width - r, y);
  s.quadraticCurveTo(x + width, y, x + width, y + r);
  s.lineTo(x + width, y + height - r);
  s.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  s.lineTo(x + r, y + height);
  s.quadraticCurveTo(x, y + height, x, y + height - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/* ------------------------------------------------------------------ */
/* Рыцарь-стражник: шахматный конь                                      */
/* ------------------------------------------------------------------ */

export function createKnight(): THREE.Group {
  const mat = resinMaterial('gray');
  const group = new THREE.Group();

  group.add(mesh(pedestalGeometry(18.5, 12, 72), mat));
  const collar = mesh(new THREE.TorusGeometry(15.6, 1.9, 14, 72), mat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 12.6;
  group.add(collar);

  const s = new THREE.Shape();
  s.moveTo(-11, 0);
  s.bezierCurveTo(-14, 12, -19, 26, -13, 38);
  s.bezierCurveTo(-10, 44, -7, 47, -5, 51);
  s.lineTo(-7, 63);
  s.lineTo(1, 53);
  s.lineTo(5, 64);
  s.lineTo(8, 51);
  s.bezierCurveTo(15, 49, 22, 44, 28, 40);
  s.bezierCurveTo(33, 38, 37, 35, 37, 31);
  s.bezierCurveTo(37, 27, 33, 25, 27, 25);
  s.bezierCurveTo(21, 25, 16, 26, 12, 28);
  s.bezierCurveTo(9, 30, 9, 34, 11, 37);
  s.bezierCurveTo(13, 31, 14, 22, 12, 14);
  s.bezierCurveTo(11, 9, 10, 4, 10, 0);
  s.closePath();

  const headGeo = extrudeCentered(s, 10, 1.4, 28);
  headGeo.translate(0, 12, 0);
  group.add(mesh(headGeo, mat));

  // Грива.
  const mane: [number, number][] = [
    [-15.5, 30],
    [-14.5, 40],
    [-10.5, 48],
    [-5.5, 54],
  ];
  for (const [x, y] of mane) {
    const geo = hornMesh(new THREE.Vector3(x, y + 12, 0), new THREE.Vector3(x - 9, y + 12 + 4, 0), 3.4, 12);
    group.add(mesh(geo, mat));
  }

  // Глаз.
  const eye = mesh(new THREE.SphereGeometry(1.9, 18, 12), mat);
  eye.scale.set(1.1, 0.8, 0.45);
  eye.position.set(24.5, 41.5 + 12, 6.1);
  group.add(eye);

  return group;
}

/* ------------------------------------------------------------------ */
/* Шестерня редуктора                                                   */
/* ------------------------------------------------------------------ */

export function createGear(teeth = 22, rOut = 23, rRoot = 18.2, kind: ResinKind = 'dark'): THREE.Group {
  const mat = resinMaterial(kind);
  const group = new THREE.Group();

  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  const tipHalf = step * 0.2;
  const rootHalf = step * 0.31;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const p1 = [rRoot * Math.cos(a - rootHalf), rRoot * Math.sin(a - rootHalf)];
    const p2 = [rOut * Math.cos(a - tipHalf), rOut * Math.sin(a - tipHalf)];
    const p3 = [rOut * Math.cos(a + tipHalf), rOut * Math.sin(a + tipHalf)];
    const p4 = [rRoot * Math.cos(a + rootHalf), rRoot * Math.sin(a + rootHalf)];
    if (i === 0) shape.moveTo(p1[0], p1[1]);
    else shape.lineTo(p1[0], p1[1]);
    shape.lineTo(p2[0], p2[1]);
    shape.lineTo(p3[0], p3[1]);
    shape.lineTo(p4[0], p4[1]);
    // Дуга впадины до следующего зуба.
    const aNext = (i + 1) * step - rootHalf;
    for (let k = 1; k <= 4; k++) {
      const t = a + rootHalf + ((aNext - (a + rootHalf)) * k) / 4;
      shape.lineTo(rRoot * Math.cos(t), rRoot * Math.sin(t));
    }
  }
  shape.closePath();

  const bore = new THREE.Path();
  bore.absarc(0, 0, 4.8, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  const geo = extrudeCentered(shape, 8.6, 1.25, 20);
  const body = mesh(geo, mat);
  body.position.y = rOut + 0.8;
  group.add(body);

  for (const side of [-1, 1]) {
    const ring = mesh(new THREE.TorusGeometry(8.6, 1.5, 12, 48), mat);
    ring.position.set(0, rOut + 0.8, side * (4.3 + 1.1));
    group.add(ring);
  }

  return group;
}

/* ------------------------------------------------------------------ */
/* Ручка комода «Лист»                                                  */
/* ------------------------------------------------------------------ */

export function createLeafHandle(): THREE.Group {
  const mat = resinMaterial('dark');
  const group = new THREE.Group();

  const leaf = new THREE.Shape();
  leaf.moveTo(-62, 0);
  leaf.bezierCurveTo(-42, 10, -24, 19, 0, 19);
  leaf.bezierCurveTo(24, 19, 42, 10, 62, 0);
  leaf.bezierCurveTo(42, -10, 24, -19, 0, -19);
  leaf.bezierCurveTo(-24, -19, -42, -10, -62, 0);
  leaf.closePath();

  const leafGeo = extrudeCentered(leaf, 4.2, 1.7, 32);
  leafGeo.rotateX(-Math.PI / 2);
  leafGeo.translate(0, 11.6, 0);
  group.add(mesh(leafGeo, mat));

  // Центральная жилка.
  const rib = new THREE.CylinderGeometry(1.8, 1.8, 106, 12, 1);
  rib.rotateZ(Math.PI / 2);
  const ribMesh = mesh(rib, mat);
  ribMesh.scale.set(1, 0.55, 1.4);
  ribMesh.position.set(0, 15.5, 0);
  group.add(ribMesh);

  // Боковые жилки: от центральной к краям листа, не выходя за контур.
  const halfWidth = (x: number) => 19 * Math.sqrt(Math.max(0, 1 - (x / 62) ** 2));
  for (const x of [-44, -32, -20, -8, 4, 16, 28, 40]) {
    for (const side of [-1, 1]) {
      const x1 = x + 9;
      const z1 = side * halfWidth(x1) * 0.74;
      const dx = x1 - x;
      const dz = z1;
      const len = Math.hypot(dx, dz);
      const vein = new THREE.CylinderGeometry(0.95, 0.65, len, 8, 1);
      vein.rotateZ(Math.PI / 2);
      const m = mesh(vein, mat);
      m.scale.set(1, 0.42, 1.25);
      m.position.set((x + x1) / 2, 15.28, z1 / 2);
      m.rotation.y = -Math.atan2(dz, dx);
      group.add(m);
    }
  }

  // Стойки и шляпки.
  for (const x of [-44, 44]) {
    const post = mesh(new THREE.CylinderGeometry(3.3, 3.6, 12, 24), mat);
    post.position.set(x, 6, 0);
    group.add(post);
    const flange = mesh(new THREE.CylinderGeometry(6.4, 7, 1.8, 32), mat);
    flange.position.set(x, 0.9, 0);
    group.add(flange);
    const ring = mesh(new THREE.TorusGeometry(5.2, 1.1, 10, 32), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 4.3, 0);
    group.add(ring);
  }

  return group;
}

/* ------------------------------------------------------------------ */
/* Ночник «Маяк»                                                        */
/* ------------------------------------------------------------------ */

export function createLighthouse(scale = 1): THREE.Group {
  const clear = resinMaterial('clear');
  const group = new THREE.Group();

  const basePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(21, 0),
    new THREE.Vector2(23.5, 1.4),
    new THREE.Vector2(23.5, 4.4),
    new THREE.Vector2(21, 6.2),
    new THREE.Vector2(0, 6.2),
  ];
  group.add(mesh(new THREE.LatheGeometry(basePts, 72), clear, 'none'));

  // Башня.
  const towerPts: THREE.Vector2[] = [];
  const profile: [number, number][] = [
    [16.5, 6],
    [16, 18],
    [14.6, 34],
    [13.2, 50],
    [11.8, 64],
    [11.2, 74],
  ];
  const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)));
  const sampled = curve.getPoints(40);
  towerPts.push(new THREE.Vector2(0, 6.2));
  for (const p of sampled) towerPts.push(new THREE.Vector2(p.x, p.y));
  towerPts.push(new THREE.Vector2(0, 74));
  group.add(mesh(new THREE.LatheGeometry(towerPts, 72), clear, 'none'));

  // Кольца-рёбра башни.
  for (const [r, y, tube] of [
    [15.7, 22, 1.1],
    [14.1, 42, 1.05],
    [12.4, 60, 0.95],
    [11.9, 72, 1.0],
  ] as [number, number, number][]) {
    const ring = mesh(new THREE.TorusGeometry(r, tube, 12, 72), clear, 'none');
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    group.add(ring);
  }

  // Галерея.
  const deck = mesh(new THREE.CylinderGeometry(15.6, 14.4, 2.6, 64), clear, 'none');
  deck.position.y = 74.6;
  group.add(deck);

  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const post = mesh(new THREE.CylinderGeometry(0.62, 0.62, 7.4, 8), clear, 'none');
    post.position.set(Math.cos(a) * 13.6, 79.4, Math.sin(a) * 13.6);
    group.add(post);
  }
  const rail = mesh(new THREE.TorusGeometry(13.6, 0.66, 10, 64), clear, 'none');
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 83.1;
  group.add(rail);

  // Источник света внутри фонаря.
  const core = mesh(new THREE.CylinderGeometry(5.4, 5.4, 15, 32), emissiveWarm(3.4), 'none');
  core.position.y = 84.5;
  group.add(core);
  const coreCap = mesh(new THREE.SphereGeometry(5.4, 24, 16), emissiveWarm(3.4), 'none');
  coreCap.position.y = 92;
  group.add(coreCap);

  // Стекло фонаря и рёбра.
  const glass = mesh(new THREE.CylinderGeometry(9.6, 9.6, 17.5, 48, 1, true), clear, 'none');
  glass.position.y = 85;
  group.add(glass);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bar = mesh(new THREE.BoxGeometry(1.5, 17.5, 1.5), clear, 'none');
    bar.position.set(Math.cos(a) * 9.6, 85, Math.sin(a) * 9.6);
    bar.rotation.y = -a;
    group.add(bar);
  }

  // Крыша и шпиль.
  const roof = mesh(new THREE.ConeGeometry(12.6, 13, 48, 1), clear, 'none');
  roof.position.y = 100.4;
  group.add(roof);
  const roofEave = mesh(new THREE.TorusGeometry(12.4, 0.9, 10, 48), clear, 'none');
  roofEave.rotation.x = Math.PI / 2;
  roofEave.position.y = 94;
  group.add(roofEave);
  const ball = mesh(new THREE.SphereGeometry(2.5, 24, 16), clear, 'none');
  ball.position.y = 108.4;
  group.add(ball);
  const spire = mesh(new THREE.ConeGeometry(1.1, 8, 16), clear, 'none');
  spire.position.y = 113.4;
  group.add(spire);

  const light = new THREE.PointLight(0xffb35c, 520, 320, 1.8);
  light.position.set(0, 85, 0);
  group.add(light);

  group.scale.setScalar(scale);
  return group;
}

/* ------------------------------------------------------------------ */
/* Ваза «Спираль»                                                       */
/* ------------------------------------------------------------------ */

function vaseProfile(t: number): number {
  const pts: [number, number][] = [
    [0, 30],
    [0.06, 31.5],
    [0.22, 21.5],
    [0.42, 33],
    [0.62, 41.5],
    [0.8, 38.5],
    [0.92, 27.5],
    [1, 28.5],
  ];
  for (let i = 0; i < pts.length - 1; i++) {
    const [t0, r0] = pts[i];
    const [t1, r1] = pts[i + 1];
    if (t >= t0 && t <= t1) {
      const u = (t - t0) / (t1 - t0);
      const s = u * u * (3 - 2 * u);
      return r0 + (r1 - r0) * s;
    }
  }
  return pts[pts.length - 1][1];
}

export function createSpiralVase(height = 148, ribs = 9, turns = 1.28): THREE.Mesh {
  const mat = resinMaterial('white');
  const rows = 150;
  const cols = 180;
  const positions: number[] = [];
  const indices: number[] = [];

  const radiusAt = (t: number, theta: number, inner: boolean): number => {
    const base = vaseProfile(t) - (inner ? 2.6 : 0);
    const envelope = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.02) / 0.9))), 0.8);
    const amp = 3.3 * envelope;
    const wave = Math.cos(ribs * theta + turns * Math.PI * 2 * t);
    return base + amp * wave;
  };

  // Внешняя стенка: t от 0 до 1.
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const y = t * height;
    for (let j = 0; j <= cols; j++) {
      const theta = (j / cols) * Math.PI * 2;
      const r = radiusAt(t, theta, false);
      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
    }
  }
  const rowLen = cols + 1;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * rowLen + j;
      const b = a + rowLen;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  // Внутренняя стенка: от горлышка вниз до t = 0.48.
  const innerTopRow = (rows + 1) * rowLen;
  const innerRows = 70;
  const tBottom = 0.48;
  for (let i = 0; i <= innerRows; i++) {
    const t = 1 - (1 - tBottom) * (i / innerRows);
    const y = t * height;
    for (let j = 0; j <= cols; j++) {
      const theta = (j / cols) * Math.PI * 2;
      const r = radiusAt(t, theta, true);
      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
    }
  }
  for (let i = 0; i < innerRows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = innerTopRow + i * rowLen + j;
      const b = a + rowLen;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }

  // Ободок между внешней и внутренней стенкой.
  const outerTop = rows * rowLen;
  for (let j = 0; j < cols; j++) {
    const a = outerTop + j;
    const b = outerTop + j + 1;
    const c = innerTopRow + j;
    const d = innerTopRow + j + 1;
    indices.push(a, c, b, b, c, d);
  }

  // Дно снаружи (нормаль вниз) и внутри (нормаль вверх).
  const outerCenter = positions.length / 3;
  positions.push(0, 0, 0);
  for (let j = 0; j < cols; j++) {
    indices.push(outerCenter, j, j + 1);
  }
  const innerBottom = innerTopRow + innerRows * rowLen;
  const innerCenter = positions.length / 3;
  positions.push(0, tBottom * height, 0);
  for (let j = 0; j < cols; j++) {
    indices.push(innerCenter, innerBottom + j + 1, innerBottom + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Сшиваем нормали на шве.
  const normal = geo.getAttribute('normal') as THREE.BufferAttribute;
  const seamFix = (rowStartIndex: number, count: number) => {
    for (let r = 0; r <= count; r++) {
      const first = rowStartIndex + r * rowLen;
      const last = first + cols;
      const nx = normal.getX(first) + normal.getX(last);
      const ny = normal.getY(first) + normal.getY(last);
      const nz = normal.getZ(first) + normal.getZ(last);
      const len = Math.hypot(nx, ny, nz) || 1;
      normal.setXYZ(first, nx / len, ny / len, nz / len);
      normal.setXYZ(last, nx / len, ny / len, nz / len);
    }
  };
  seamFix(0, rows);
  seamFix(innerTopRow, innerRows);

  const m = mesh(geo, mat);
  return m;
}

/* ------------------------------------------------------------------ */
/* Корпус датчика                                                       */
/* ------------------------------------------------------------------ */

export function createHousing(): THREE.Group {
  const mat = resinMaterial('dark');
  const group = new THREE.Group();

  // Задняя часть корпуса.
  const backShape = roundedRect(60, 37, 8);
  const backGeo = extrudeCentered(backShape, 10, 2.2, 20);
  backGeo.translate(0, 0, -5);
  group.add(mesh(backGeo, mat));

  // Передняя рамка с окном и отверстиями под винты.
  const frame = roundedRect(64, 40, 9);
  const windowHole = new THREE.Path();
  windowHole.absarc(0, -1, 9, 0, Math.PI * 2, true);
  frame.holes.push(windowHole);
  for (const [x, y] of [
    [-24, 12],
    [24, 12],
    [-24, -13],
    [24, -13],
  ]) {
    const hole = new THREE.Path();
    hole.absarc(x, y, 2.3, 0, Math.PI * 2, true);
    frame.holes.push(hole);
  }
  const frameGeo = extrudeCentered(frame, 4.6, 1.5, 24);
  frameGeo.translate(0, 0, 6.4);
  group.add(mesh(frameGeo, mat));

  // Объектив в окне.
  const lens = mesh(new THREE.CylinderGeometry(6.6, 6.6, 3.4, 40), mat);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, -1, 2.8);
  group.add(lens);
  const lensRing = mesh(new THREE.TorusGeometry(7.4, 1.1, 12, 40), mat);
  lensRing.position.set(0, -1, 5.2);
  group.add(lensRing);

  // Боковые рёбра.
  for (const side of [-1, 1]) {
    for (const y of [-10, 0, 10]) {
      const rib = mesh(new THREE.BoxGeometry(6.5, 3.4, 15, 1, 1, 1), mat);
      rib.position.set(side * 30.5, y, -1.4);
      group.add(rib);
    }
  }

  // Ножки.
  for (const x of [-19, 19]) {
    const foot = mesh(new THREE.BoxGeometry(12, 4, 18, 1, 1, 1), mat);
    foot.position.set(x, -21.4, -0.6);
    group.add(foot);
  }

  group.position.y = 23.4;
  return group;
}

/* ------------------------------------------------------------------ */
/* Крыльчатка насоса                                                    */
/* ------------------------------------------------------------------ */

export function createImpeller(): THREE.Group {
  const mat = resinMaterial('dark');
  const group = new THREE.Group();

  const hubProfile = [
    new THREE.Vector2(4.4, 0),
    new THREE.Vector2(10.4, 0),
    new THREE.Vector2(11.6, 1.4),
    new THREE.Vector2(11.6, 17.2),
    new THREE.Vector2(10.2, 19.2),
    new THREE.Vector2(4.4, 19.2),
    new THREE.Vector2(4.4, 0),
  ];
  group.add(mesh(new THREE.LatheGeometry(hubProfile, 64), mat));

  const blades = 6;
  const r0 = 10.4;
  const r1 = 29.4;
  const samples = 18;
  for (let k = 0; k < blades; k++) {
    const a0 = (k / blades) * Math.PI * 2;
    const shape = new THREE.Shape();
    const edgePoints: { x: number; y: number }[] = [];
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const r = r0 + (r1 - r0) * u;
      const phi = a0 + 0.98 * Math.pow(u, 1.25);
      const chord = 5.2 - 3.3 * Math.pow(u, 0.8);
      const delta = Math.atan2(chord / 2, r);
      edgePoints.push({ x: r * Math.cos(phi - delta), y: r * Math.sin(phi - delta) });
    }
    const otherEdge: { x: number; y: number }[] = [];
    for (let i = samples; i >= 0; i--) {
      const u = i / samples;
      const r = r0 + (r1 - r0) * u;
      const phi = a0 + 0.98 * Math.pow(u, 1.25);
      const chord = 5.2 - 3.3 * Math.pow(u, 0.8);
      const delta = Math.atan2(chord / 2, r);
      otherEdge.push({ x: r * Math.cos(phi + delta), y: r * Math.sin(phi + delta) });
    }
    const all = [...edgePoints, ...otherEdge];
    shape.moveTo(all[0].x, all[0].y);
    for (let i = 1; i < all.length; i++) shape.lineTo(all[i].x, all[i].y);
    shape.closePath();

    const geo = extrudeCentered(shape, 12.6, 0.75, 4);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 3.4, 0);
    group.add(mesh(geo, mat));
  }

  const cap = mesh(new THREE.TorusGeometry(7.6, 1.2, 12, 48), mat);
  cap.rotation.x = Math.PI / 2;
  cap.position.y = 19.1;
  group.add(cap);

  return group;
}

/* ------------------------------------------------------------------ */
/* Ваза с ручками для слайдера «было / стало»                           */
/* ------------------------------------------------------------------ */

export function createAmphora(options: { broken?: boolean; material: THREE.Material }): THREE.Group {
  const mat = options.material;
  const group = new THREE.Group();

  const pts: [number, number][] = [
    [0, 0],
    [13, 0],
    [14.5, 2],
    [14, 5],
    [19, 13],
    [21.5, 24],
    [20, 35],
    [14.5, 44],
    [9.5, 49],
    [9, 55],
    [12.5, 59.5],
    [13.5, 61],
    [11.2, 61],
    [9, 57],
    [0, 56],
  ];
  const geo = new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    72,
  );
  group.add(mesh(geo, mat));

  const handle = (side: -1 | 1) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 10.5, 52, 0),
      new THREE.Vector3(side * 21, 51, 0),
      new THREE.Vector3(side * 25.5, 42, 0),
      new THREE.Vector3(side * 21.5, 33, 0),
      new THREE.Vector3(side * 17.5, 30, 0),
    ]);
    const tube = new THREE.TubeGeometry(curve, 32, 2.2, 12, false);
    const h = mesh(tube, mat);
    group.add(h);
  };
  handle(-1);
  if (!options.broken) {
    handle(1);
  } else {
    // Обломок ручки.
    const stump = mesh(new THREE.CylinderGeometry(2.1, 2.4, 5, 12), mat);
    stump.rotation.z = -1.1;
    stump.position.set(19.5, 40, 0);
    group.add(stump);
  }

  return group;
}

/* ------------------------------------------------------------------ */
/* Сова: керамическая фигурка и напечатанная копия                      */
/* ------------------------------------------------------------------ */

export function createOwl(variant: 'ceramic' | 'print'): THREE.Group {
  const group = new THREE.Group();
  const printMat = resinMaterial('gray');

  const mats =
    variant === 'print'
      ? { body: printMat, belly: printMat, eye: printMat, pupil: printMat, beak: printMat, base: printMat }
      : {
          body: new THREE.MeshPhysicalMaterial({ color: 0xa9744a, roughness: 0.28, clearcoat: 0.75, clearcoatRoughness: 0.15 }),
          belly: new THREE.MeshPhysicalMaterial({ color: 0xe6d3b3, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
          eye: new THREE.MeshPhysicalMaterial({ color: 0xf1e6cf, roughness: 0.25, clearcoat: 0.8 }),
          pupil: new THREE.MeshPhysicalMaterial({ color: 0x2a2b2e, roughness: 0.2, clearcoat: 0.9 }),
          beak: new THREE.MeshPhysicalMaterial({ color: 0x6e4b2a, roughness: 0.3, clearcoat: 0.7 }),
          base: new THREE.MeshPhysicalMaterial({ color: 0x3f3a37, roughness: 0.45, clearcoat: 0.4 }),
        };

  // Подставка.
  const basePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(22, 0),
    new THREE.Vector2(23.5, 1.5),
    new THREE.Vector2(23.5, 4.5),
    new THREE.Vector2(21.5, 7),
    new THREE.Vector2(0, 7),
  ];
  group.add(mesh(new THREE.LatheGeometry(basePts, 72), mats.base));

  // Тело.
  const body = mesh(new THREE.SphereGeometry(21, 48, 36), mats.body);
  body.scale.set(1, 1.28, 0.86);
  body.position.y = 34;
  group.add(body);

  // Живот.
  const belly = mesh(new THREE.SphereGeometry(16.5, 40, 30), mats.belly);
  belly.scale.set(0.92, 1.2, 0.5);
  belly.position.set(0, 30, 11.2);
  group.add(belly);

  // Голова.
  const head = mesh(new THREE.SphereGeometry(18.5, 48, 36), mats.body);
  head.scale.set(1.08, 0.94, 0.92);
  head.position.set(0, 64, 1);
  group.add(head);

  // Ушки-пучки.
  for (const side of [-1, 1]) {
    const earGeo = hornMesh(new THREE.Vector3(side * 12.5, 75, 0), new THREE.Vector3(side * 18.5, 91, -1), 5.2, 18);
    group.add(mesh(earGeo, mats.body));
  }

  // Глаза.
  for (const side of [-1, 1]) {
    const disc = mesh(new THREE.SphereGeometry(7.6, 32, 24), mats.eye);
    disc.scale.set(1, 1, 0.36);
    disc.position.set(side * 7.6, 66.5, 15.6);
    disc.rotation.y = side * 0.28;
    group.add(disc);
    const pupil = mesh(new THREE.SphereGeometry(3.7, 24, 18), mats.pupil);
    pupil.scale.set(1, 1, 0.4);
    pupil.position.set(side * 7.2, 66.3, 18.1);
    pupil.rotation.y = side * 0.28;
    group.add(pupil);
  }

  // Клюв.
  const beakGeo = hornMesh(new THREE.Vector3(0, 61.5, 17.5), new THREE.Vector3(0, 54.5, 24.5), 4.2, 16);
  group.add(mesh(beakGeo, mats.beak));

  // Крылья.
  for (const side of [-1, 1]) {
    const wing = mesh(new THREE.SphereGeometry(12.5, 32, 24), mats.body);
    wing.scale.set(0.5, 1.45, 0.95);
    wing.position.set(side * 18.2, 34, 2);
    wing.rotation.z = side * 0.16;
    group.add(wing);
  }

  // Лапки.
  for (const side of [-1, 1]) {
    const foot = mesh(new THREE.SphereGeometry(5, 24, 16), mats.beak);
    foot.scale.set(1.15, 0.55, 1.5);
    foot.position.set(side * 7.5, 8.2, 5.5);
    group.add(foot);
  }

  return group;
}

/* ------------------------------------------------------------------ */
/* Образцы смолы                                                        */
/* ------------------------------------------------------------------ */

export function createCalibrationCube(size = 16): THREE.Mesh {
  const geo = new THREE.BoxGeometry(size, size, size, 1, 1, 1);
  const m = mesh(geo, resinMaterial('gray'));
  m.position.y = size / 2;
  m.rotation.y = 0.5;
  return m;
}

export function createClearCone(): THREE.Group {
  const mat = resinMaterial('clear');
  const group = new THREE.Group();
  const base = mesh(new THREE.CylinderGeometry(22, 24, 4, 56), mat, 'none');
  base.position.y = 2;
  group.add(base);
  const cone = mesh(new THREE.ConeGeometry(19, 58, 56, 1), mat, 'none');
  cone.position.y = 33;
  group.add(cone);
  const ball = mesh(new THREE.SphereGeometry(12, 40, 28), mat, 'none');
  ball.position.set(34, 12, 10);
  group.add(ball);
  return group;
}
