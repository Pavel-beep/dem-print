import { THREE } from './lib.mjs';
import { BELARUS_OUTLINE } from './belarus-outline.mjs';

function smoothClosed(points, n = 220, rate = 60) {
  // keep the true cartographic outline; just resample densely for clean bevels
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.round(len * rate));
    for (let s = 0; s < steps; s++) out.push(new THREE.Vector2(a[0] + (b[0] - a[0]) * s / steps, a[1] + (b[1] - a[1]) * s / steps));
  }
  return out;
}

function shapeFrom(points) {
  const s = new THREE.Shape();
  points.forEach((p, i) => (i === 0 ? s.moveTo(p.x, p.y) : s.lineTo(p.x, p.y)));
  s.closePath();
  return s;
}

/**
 * "Медальон «Карта»": Belarus outline pendant with stepped topographic relief and a jump ring.
 * Map lies in XY, front faces +Z, origin at map centre, bottom near y=-17.
 */
export function buildMapMedallion({ material, unit = 38, detail = 1 } = {}) {
  const mat = material || new THREE.MeshStandardMaterial({ color: '#868d92', roughness: 0.46 });
  const group = new THREE.Group();
  // detail < 1 — облегчённая сетка для лёгкого GLB (без изменения вида по умолчанию).
  const d = Math.min(1, Math.max(0.2, detail));
  const light = d < 1;
  const basePts = smoothClosed(BELARUS_OUTLINE, 260, 60 * d).map((p) => new THREE.Vector2(p.x * unit, p.y * unit));

  const centroid = new THREE.Vector2(0.0, 0.02 * unit);
  const scaleAbout = (pts, s, cx = 0, cy = 0.02 * unit) => pts.map((p) => new THREE.Vector2(cx + (p.x - centroid.x) * s, cy + (p.y - centroid.y) * s));

  const layerSpecs = [
    { s: 1.0, depth: 3.2, z: 0, bevel: 0.85, cx: 0, cy: 0.02 * unit },
    { s: 0.88, depth: 0.95, z: 2.5, bevel: 0.42, cx: 0.0, cy: 0.03 * unit },
    { s: 0.76, depth: 0.95, z: 3.05, bevel: 0.4, cx: 0.0, cy: 0.04 * unit },
    { s: 0.64, depth: 0.9, z: 3.6, bevel: 0.38, cx: -0.01 * unit, cy: 0.045 * unit },
    { s: 0.52, depth: 0.9, z: 4.1, bevel: 0.36, cx: 0.01 * unit, cy: 0.05 * unit },
    { s: 0.4, depth: 0.85, z: 4.6, bevel: 0.34, cx: 0.015 * unit, cy: 0.055 * unit },
    { s: 0.28, depth: 0.8, z: 5.05, bevel: 0.32, cx: 0.02 * unit, cy: 0.06 * unit },
  ];
  for (const L of layerSpecs) {
    const pts = scaleAbout(basePts, L.s, L.cx, L.cy);
    const g = new THREE.ExtrudeGeometry(shapeFrom(pts), {
      depth: L.depth, bevelEnabled: true, bevelSize: L.bevel, bevelThickness: L.bevel, bevelSegments: light ? 2 : 3, curveSegments: light ? 4 : 8,
    });
    g.translate(0, 0, L.z);
    const mesh = new THREE.Mesh(g, mat);
    group.add(mesh);
  }

  // raised contour rim following the outer boundary on the top face
  const rimPts = basePts.map((p) => new THREE.Vector3(p.x, p.y, 3.95));
  const rimCurve = new THREE.CatmullRomCurve3(rimPts, true, 'catmullrom', 0.15);
  const rim = new THREE.Mesh(new THREE.TubeGeometry(rimCurve, Math.max(120, Math.round(520 * d)), 0.5, 8, true), mat);
  group.add(rim);

  // Minsk marker: raised pin on the relief
  const minsk = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.55, 1.2, 24), mat);
  minsk.rotation.x = Math.PI / 2;
  minsk.position.set(-0.125 * unit, 0.095 * unit, 5.55);
  group.add(minsk);
  const minskTip = new THREE.Mesh(new THREE.SphereGeometry(1.05, 18, 12), mat);
  minskTip.position.set(-0.125 * unit, 0.095 * unit, 6.05);
  group.add(minskTip);

  // top loop + jump ring
  const tipY = 0.4298 * unit;
  const loop = new THREE.Mesh(new THREE.TorusGeometry(2.1, 1.05, 12, 28), mat);
  loop.position.set(0.015 * unit, tipY + 0.8, 0);
  group.add(loop);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.55, 1.25, 16, 48), mat);
  ring.position.set(0.015 * unit, tipY + 5.4, 0);
  ring.rotation.y = 0.22;
  group.add(ring);

  // centre map so the full piece (with ring) sits around y=0
  group.position.y = -8.0;
  return group;
}
