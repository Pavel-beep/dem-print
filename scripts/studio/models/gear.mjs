import { THREE } from './lib.mjs';

/** Generate a toothed outline sampled CCW. */
export function gearOutline({ radius = 19, rootRadius = 15.4, teeth = 18, samples = 16 }) {
  const pts = [];
  const period = (Math.PI * 2) / teeth;
  for (let k = 0; k < teeth; k++) {
    for (let s = 0; s < samples; s++) {
      const f = s / samples;
      let r;
      // root land 0..0.26, rise 0.26..0.42, tip land 0.42..0.68, fall 0.68..0.84, root 0.84..1
      if (f < 0.24) r = rootRadius;
      else if (f < 0.42) r = THREE.MathUtils.lerp(rootRadius, radius, THREE.MathUtils.smoothstep(f, 0.24, 0.42));
      else if (f < 0.66) r = radius;
      else if (f < 0.84) r = THREE.MathUtils.lerp(radius, rootRadius, THREE.MathUtils.smoothstep(f, 0.66, 0.84));
      else r = rootRadius;
      const a = k * period + f * period;
      pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
  }
  return pts;
}

function circlePath(cx, cy, r, segments = 40, clockwise = true) {
  const p = new THREE.Path();
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2 * (clockwise ? -1 : 1);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
  }
  return p;
}

function polyShape(points) {
  const s = new THREE.Shape();
  points.forEach((p, i) => (i === 0 ? s.moveTo(p.x, p.y) : s.lineTo(p.x, p.y)));
  s.closePath();
  return s;
}

/** Gear "Редуктор" — toothed wheel with lightening holes, keyed bore and raised hub. Z axis = wheel axis, centred at z=0. */
export function buildGear({ radius = 19, rootRadius, teeth = 18, thickness = 6.2, bore = 4.9, hubRadius = 8.0, hubThickness = 9.6, holes = 6, holeRadius = 3.05, holeOrbit = 10.2, bevel = 0.45, material } = {}) {
  const group = new THREE.Group();
  const mat = material || new THREE.MeshStandardMaterial({ color: '#979da1', roughness: 0.42 });
  const rr = rootRadius ?? radius * 0.81;
  const shape = polyShape(gearOutline({ radius, rootRadius: rr, teeth }));
  // keyed bore: circle + rectangular keyway
  const borePath = new THREE.Path();
  const keyW = bore * 0.28, keyD = bore * 0.28;
  const seg = 48;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    let x = Math.cos(a) * bore, y = Math.sin(a) * bore;
    // push outward around +x for keyway
    if (Math.abs(y) < keyW / 2 && x > 0) x += keyD;
    if (i === 0) borePath.moveTo(x, y); else borePath.lineTo(x, y);
  }
  borePath.closePath();
  shape.holes.push(borePath);
  for (let i = 0; i < holes; i++) {
    const a = (i / holes) * Math.PI * 2 + 0.26;
    shape.holes.push(circlePath(Math.cos(a) * holeOrbit, Math.sin(a) * holeOrbit, holeRadius, 36, false));
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 24 });
  g.translate(0, 0, -thickness / 2);
  const body = new THREE.Mesh(g, mat);
  group.add(body);

  // raised hub ring
  const hubShape = new THREE.Shape();
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const x = Math.cos(a) * hubRadius, y = Math.sin(a) * hubRadius;
    if (i === 0) hubShape.moveTo(x, y); else hubShape.lineTo(x, y);
  }
  hubShape.closePath();
  hubShape.holes.push(borePath);
  const hubGeo = new THREE.ExtrudeGeometry(hubShape, { depth: hubThickness, bevelEnabled: true, bevelSize: 0.55, bevelThickness: 0.55, bevelSegments: 3, curveSegments: 24 });
  hubGeo.translate(0, 0, -hubThickness / 2);
  const hub = new THREE.Mesh(hubGeo, mat);
  group.add(hub);

  // raised rim ring on both faces
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.68, 0.62, 12, 96), mat);
    rim.position.z = side * (thickness / 2 + 0.28);
    group.add(rim);
  }
  // spokes relief around each hole: small torus
  for (let i = 0; i < holes; i++) {
    const a = (i / holes) * Math.PI * 2 + 0.26;
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(holeRadius + 0.6, 0.34, 8, 36), mat);
      ring.position.set(Math.cos(a) * holeOrbit, Math.sin(a) * holeOrbit, side * (thickness / 2 + 0.15));
      group.add(ring);
    }
  }
  return group;
}

export function gearAssembly(material) {
  const g = new THREE.Group();
  const main = buildGear({ radius: 19, teeth: 20, holes: 6, holeRadius: 2.9, holeOrbit: 10.4, hubRadius: 7.8, material });
  main.rotation.x = -Math.PI / 2;
  main.position.set(0, 3.1, 0);
  g.add(main);

  const pinion = buildGear({ radius: 9.6, rootRadius: 7.6, teeth: 10, thickness: 5.4, hubThickness: 8.0, bore: 3.4, hubRadius: 5.2, holes: 4, holeRadius: 1.55, holeOrbit: 5.2, material });
  pinion.rotation.x = -Math.PI / 2;
  // place so teeth nearly mesh: distance = R1 + R2 - 1.4 (root clearance)
  const d = 19 + 9.6 - 6.7;
  const ang = -0.48;
  pinion.position.set(Math.cos(ang) * d, 2.7, Math.sin(ang) * d);
  pinion.rotation.y = 0.3;
  g.add(pinion);

  const idler = buildGear({ radius: 6.4, rootRadius: 5.0, teeth: 8, thickness: 4.2, hubThickness: 6.6, bore: 2.2, hubRadius: 3.4, holes: 0, material });
  idler.rotation.x = -Math.PI / 2;
  const d2 = 9.6 + 6.4 - 4.4;
  const ang2 = 0.64;
  idler.position.set(pinion.position.x + Math.cos(ang2) * d2, 2.1, pinion.position.z + Math.sin(ang2) * d2);
  g.add(idler);
  return g;
}
