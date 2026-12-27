import { THREE } from './lib.mjs';
import { sweepTube, mergeAll } from './lib.mjs';

function signedPoly(points) {
  const s = new THREE.Shape();
  points.forEach((p, i) => (i === 0 ? s.moveTo(p.x, p.y) : s.lineTo(p.x, p.y)));
  s.closePath();
  return s;
}

/** Clip a CCW polygon to the half-plane n·p <= c (Sutherland–Hodgman). */
function clipPolygon(points, nx, ny, c) {
  const out = [];
  const inside = (p) => nx * p.x + ny * p.y <= c + 1e-9;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) {
      const da = nx * a.x + ny * a.y - c;
      const db = nx * b.x + ny * b.y - c;
      const t = da / (da - db);
      out.push(new THREE.Vector2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t));
    }
  }
  return out;
}

function plateOutline(halfH = 31, halfW = 9.4, steps = 120) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const y = -halfH + (2 * halfH * i) / steps;
    const w = 6.5 + 2.1 * Math.pow(Math.cos((Math.PI * y) / halfH), 2) + 0.85 * Math.cos((Math.PI * y * 5) / halfH) * Math.pow(Math.cos((Math.PI * y) / (2 * halfH)), 2);
    pts.push(new THREE.Vector2(w, y));
  }
  for (let i = steps; i >= 0; i--) {
    const p = pts[i];
    pts.push(new THREE.Vector2(-p.x, p.y));
  }
  return pts;
}

function extrudePlate(points, depth, bevel, zCenter = 0) {
  const g = new THREE.ExtrudeGeometry(signedPoly(points), { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 16 });
  g.translate(0, 0, zCenter - depth / 2);
  return g;
}

function catmull(points, count) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
  return curve.getPoints(count);
}

function rosette(radius, z, mat) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.12, 1.6, 32), mat);
  base.rotation.x = Math.PI / 2;
  base.position.z = z + 0.8;
  g.add(base);
  const torus = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.78, 0.5, 10, 32), mat);
  torus.position.z = z + 1.65;
  g.add(torus);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  dome.rotation.x = Math.PI / 2;
  dome.scale.z = 0.45;
  dome.position.z = z + 1.5;
  g.add(dome);
  return g;
}

/**
 * Drawer pull "Волна": carved backplate, fluted wave bow and scroll details.
 * Returns a Group with plate in XY plane, handle bow towards +Z.
 * broken > 0 produces the damaged original (for the before/after slider).
 */
export function buildHandle({ material, broken = false, brokenSeed = 1 } = {}) {
  const mat = material || new THREE.MeshStandardMaterial({ color: '#868d92', roughness: 0.46 });
  const group = new THREE.Group();
  const halfH = 29.5;
  let outline = plateOutline(halfH);

  if (broken) {
    // A diagonal fracture removes the upper-right lobe; add a rough zig-zag edge.
    const lineC = 3.2;
    outline = clipPolygon(outline, Math.SQRT1_2, Math.SQRT1_2, lineC);
    // roughen points lying close to the cut line: subdivide & offset those on the fracture
    const roughened = [];
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i], b = outline[(i + 1) % outline.length];
      const da = Math.abs(a.x + a.y - lineC), db = Math.abs(b.x + b.y - lineC);
      roughened.push(a);
      if (da < 0.08) {
        // add chipped segments along the fracture
        const along = (a.x - a.y) * 0.5;
        const offsets = [0.25, 0.5, 0.75].map((f) => {
          const p = a.clone().lerp(b, f);
          const n = new THREE.Vector2(1, 1).normalize();
          const amp = Math.sin((along + f * 2.1 + brokenSeed) * 7.3) * 0.9 + Math.sin((along - f) * 13.7) * 0.4;
          return p.addScaledVector(n, -Math.abs(amp));
        });
        roughened.push(...offsets);
      }
    }
    outline = roughened;
  }

  // base backplate
  const plateGeo = extrudePlate(outline, 1.8, 0.55, 0.0);
  group.add(new THREE.Mesh(plateGeo, mat));

  if (!broken) {
    // raised inner field with carved border
    const inner = outline.map((p) => new THREE.Vector2(p.x * 0.82, p.y * 0.93));
    group.add(new THREE.Mesh(extrudePlate(inner, 0.8, 0.35, 1.25), mat));
    // rope/bead border following the outer contour
    const rimPts = outline.filter((_, i) => i % 2 === 0).map((p) => new THREE.Vector3(p.x * 0.9, p.y * 0.965, 1.55));
    const rimCurve = new THREE.CatmullRomCurve3(rimPts, true, 'catmullrom', 0.4);
    const rimTube = new THREE.TubeGeometry(rimCurve, 220, 0.48, 8, true);
    group.add(new THREE.Mesh(rimTube, mat));
  }

  // scroll ornaments on plate (top & bottom), symmetrical; top-right ones missing when broken
  const addScroll = (sx, sy, s, flipY = 1) => {
    if (broken && (flipY > 0 || sx > 0)) return;
    const pts = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 8;
      const ang = t * 2.6 * Math.PI + 0.4;
      const r = 4.4 * (1 - 0.62 * t);
      const cx = 1.5 * sx, cy = 0;
      pts.push(new THREE.Vector3(cx + Math.cos(ang) * r * sx, sy + flipY * (Math.sin(ang) * r * 1.15 + 2.2), 1.85 + 0.35 * t));
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    const tube = new THREE.TubeGeometry(curve, 48, 0.72, 8, false);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.82, 10, 8), mat);
    cap.position.copy(pts[0]);
    group.add(new THREE.Mesh(tube, mat), cap);
  };
  for (const sx of [-1, 1]) {
    addScroll(sx, 21.5, 1, 1);
    addScroll(sx, -21.5, 1, -1);
  }
  // posts and rosettes
  const postYs = broken ? [-15.5] : [-15.5, 15.5];
  for (const py of postYs) {
    const ros = rosette(3.35, 1.2, mat);
    ros.position.y = py;
    group.add(ros);
  }

  // bow: wave-shaped fluted handle projecting toward +Z
  const bowPts = [];
  const N = 18;
  const brokenU = 0.56;
  const uMax = broken ? brokenU : 1;
  for (let i = 0; i <= N; i++) {
    const u = (i / N) * uMax;
    const y = -17.5 + u * 35;
    const arch = Math.pow(Math.sin(Math.PI * Math.min(u, 1)), 0.72) * 19.5;
    const wave = Math.sin((u * 2.15 - 0.15) * Math.PI * 2) * 2.7 * Math.sin(Math.PI * Math.min(u, 1));
    const flare = 1 + 0.28 * Math.pow(Math.abs(u - 0.5) * 2, 2.2);
    bowPts.push(new THREE.Vector3(wave * (broken ? 1 : 1), y, 3.2 + arch + wave * 0.45));
    bowPts[i].z *= 1;
    bowPts[i].x += flare * 1.4 * Math.sin((u - 0.5) * Math.PI);
  }
  // lift ends slightly so the bow meets rosettes
  bowPts[0].z = 4.6;
  if (!broken) bowPts[bowPts.length - 1].z = 4.6;
  else bowPts[bowPts.length - 1].z *= 0.95;

  const bowGeo = sweepTube(bowPts, (t, theta) => {
    const base = 2.45 + 0.75 * Math.pow(Math.sin(Math.PI * Math.min(t * (broken ? 1 / brokenU : 1), 1)), 0.8);
    // fluting with a slow twist, stronger at the crest
    const flute = 1 + 0.11 * Math.cos(5 * theta + t * 5.2) + 0.025 * Math.cos(10 * theta);
    const rr = base * flute;
    return [rr, rr * 0.86];
  }, { tubularSegments: broken ? 70 : 120, radialSegments: 26 });
  group.add(new THREE.Mesh(bowGeo, mat));

  if (broken) {
    // jagged broken end: a couple of rough shards
    const endPoint = bowPts[bowPts.length - 1];
    for (let i = 0; i < 3; i++) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.85 - i * 0.14, 2.6 + i * 0.6, 5), mat);
      shard.position.copy(endPoint).add(new THREE.Vector3((i - 1) * 1.1, 0.7 + i * 0.3, 0.2));
      shard.rotation.set(0.9 + i * 0.35, 0.3 * i, 0.4 - i * 0.25);
      group.add(shard);
    }
  }
  return group;
}
