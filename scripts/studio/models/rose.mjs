import { THREE } from './lib.mjs';
import { sweepTube, loftRings } from './lib.mjs';

/**
 * One petal surface. Local frame: base at origin, +Y growth axis, radial outward +X, lateral +Z.
 * Returns BufferGeometry with vertices indexed (double-sided material required).
 */
function petalGeometry({
  length = 20,
  width = 11,
  tilt = 65,
  curl = 0.45,
  cup = 0.3,
  ruffle = 0.12,
  phase = 0,
  segU = 16,
  segV = 20,
  tipRound = 0.66,
  baseLift = 0,
} = {}) {
  const cols = segU + 1, rows = segV + 1;
  const positions = [], uvs = [], indices = [];
  const tiltR = THREE.MathUtils.degToRad(tilt);
  // precompute spine (in local XY plane, z=0) by integrating angle phi(v) = tilt + curl * v^1.2
  const spine = [];
  const frames = [];
  let x = 0, y = 0;
  const steps = 60;
  const sampleAt = (v) => {
    // integrate from 0..v each time is cheap; cache by steps
    let px = 0, py = 0;
    const n = Math.max(1, Math.round(v * steps));
    for (let i = 0; i < n; i++) {
      const vv = ((i + 0.5) / n) * v;
      const phi = tiltR + curl * Math.pow(vv, 1.25);
      px += (length / steps) * Math.sin(phi) * (v / n) * n; // equals length * sin(phi) * dv
      py += (length / steps) * Math.cos(phi) * (v / n) * n;
    }
    return { px, py };
  };
  // simpler: build cumulative spine at fixed step count once and interpolate
  const cum = [{ x: 0, y: 0, phi: tiltR }];
  for (let i = 1; i <= steps; i++) {
    const v = i / steps;
    const phi = tiltR + curl * Math.pow(v - 0.5 / steps, 1.25);
    const dv = length / steps;
    cum.push({ x: cum[i - 1].x + Math.sin(phi) * dv, y: cum[i - 1].y + Math.cos(phi) * dv, phi });
  }
  const sample = (v) => {
    const f = THREE.MathUtils.clamp(v, 0, 1) * steps;
    const i = Math.min(steps - 1, Math.floor(f));
    const t = f - i;
    const a = cum[i], b = cum[i + 1];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, phi: a.phi + (b.phi - a.phi) * t };
  };

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = (iu / segU) * 2 - 1;
      // rounded silhouette: width grows from base and closes at tip
      const tp = 0.42 + (tipRound - 0.66) * 0.45;
      const wProf = Math.pow(v, 0.55) * Math.pow(Math.max(0, 1 - Math.pow(v, 2.45)), tp);
      const w = width * wProf;
      // edges end slightly earlier so the outline is softly rounded at the top
      const ve = v * (1 - 0.035 * u * u * v);
      const s = sample(ve);
      const phi = s.phi;
      const nx = Math.cos(phi), ny = -Math.sin(phi); // outward/downward normal to spine
      const lat = u * w;
      // cupping bends edges inward (opposite outward normal), ruffle waves them
      const edge = Math.abs(u);
      const cupOff = -cup * w * Math.pow(edge, 1.9) * (0.45 + 0.55 * v);
      const ruf = ruffle * Math.sin(u * 3.6 + phase + v * 2.4) * Math.pow(edge, 1.5) * Math.pow(v, 1.6) * width * 0.45;
      const vein = 0.06 * width * Math.exp(-Math.pow(u / 0.16, 2)) * (1 - v * 0.6);
      const off = cupOff + ruf + vein + baseLift * (1 - v);
      // local lateral axis is Z
      positions.push(s.x + nx * off, s.y + ny * off, lat);
      uvs.push(u * 0.5 + 0.5, v);
    }
  }
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * cols + iu, b = a + 1, c = a + cols, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function transformPetal(geo, angle, baseR, baseY, roll = 0) {
  // rotate lateral axis around local Y (wrap), tilt slightly sideways, then rotate around flower axis
  geo.rotateZ(0);
  geo.translate(baseR, baseY, 0);
  if (roll) geo.rotateX(roll);
  geo.rotateY(angle);
  return geo;
}

function leafGeometry({ length = 12, width = 4.2, serrate = 0.14, bend = 0.9 } = {}) {
  const segU = 10, segV = 18;
  const cols = segU + 1;
  const pos = [], uvs = [], idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = (iu / segU) * 2 - 1;
      const env = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.82)), 0.8);
      let w = width * env;
      // serrated edge
      w *= 1 + 0.12 * Math.sign(u) * Math.sin(v * 22) * Math.abs(u);
      const x = u * w;
      const y = v * length;
      // bend downward along length and curl edges
      const z = -bend * Math.pow(v, 2.1) + 0.35 * u * u * width * (0.4 + 0.6 * v) + 0.1 * Math.sin(v * 16) * Math.abs(u);
      pos.push(x, y, z);
      uvs.push(u * 0.5 + 0.5, v);
    }
  }
  for (let iv = 0; iv < segV; iv++) for (let iu = 0; iu < segU; iu++) {
    const a = iv * cols + iu, b = a + 1, c = a + cols, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Rose "Виток": sculpted bloom with 22 petals, sepals, curved stem and leaves.
 * Natural orientation: bloom up, stem down; origin at stem base, height ~46mm.
 */
export function buildRose({ material, stemMaterial } = {}) {
  const mat = material || new THREE.MeshStandardMaterial({ color: '#868d92', roughness: 0.45 });
  const mat2 = stemMaterial || mat;
  const group = new THREE.Group();
  const DS = { side: THREE.DoubleSide };

  const addPetal = (p, angle, baseR, baseY, roll = 0, parent = group, materialUsed = mat) => {
    const geo = petalGeometry(p);
    transformPetal(geo, angle, baseR, baseY, roll);
    const mesh = new THREE.Mesh(geo, materialUsed.clone ? mat : mat);
    mesh.material = mat;
    mesh.material.side = THREE.DoubleSide;
    parent.add(mesh);
    return mesh;
  };

  // flower group is built at local origin, then raised.
  const flower = new THREE.Group();
  group.add(flower);
  const flowerY = 25.5;
  flower.position.y = flowerY;

  // outer layer 5 petals
  const layers = [
    { n: 5, off: 0.15, length: 23.0, width: 14.0, tilt: 70, curl: 0.36, cup: 0.34, ruffle: 0.14, baseR: 4.6, baseY: -1.2, phase: 0.4, roll: 0.12 },
    { n: 5, off: 0.15 + Math.PI / 5 + 0.12, length: 21.8, width: 13.4, tilt: 64, curl: 0.4, cup: 0.4, ruffle: 0.12, baseR: 3.5, baseY: 0.8, phase: 1.3, roll: -0.16 },
    { n: 5, off: 0.15 + (2 * Math.PI) / 5 + 0.05, length: 19.2, width: 12.2, tilt: 52, curl: 0.48, cup: 0.48, ruffle: 0.1, baseR: 2.3, baseY: 2.6, phase: 2.2, roll: 0.2 },
    { n: 4, off: 0.5, length: 15.6, width: 10.4, tilt: 38, curl: 0.56, cup: 0.55, ruffle: 0.07, baseR: 1.25, baseY: 4.4, phase: 0.9, roll: -0.25 },
    { n: 3, off: 0.4, length: 12.2, width: 8.6, tilt: 22, curl: 0.7, cup: 0.62, ruffle: 0.04, baseR: 0.5, baseY: 5.7, phase: 1.7, roll: 0.3, tipRound: 0.8 },
  ];
  for (const L of layers) {
    for (let i = 0; i < L.n; i++) {
      const a = L.off + (i / L.n) * Math.PI * 2;
      const p = petalGeometry({
        length: L.length + Math.sin(i * 2.3 + L.off) * 0.9,
        width: L.width * (0.96 + 0.06 * Math.cos(i * 1.7)),
        tilt: L.tilt + Math.sin(i * 1.9 + L.phase) * 4,
        curl: L.curl,
        cup: L.cup,
        ruffle: L.ruffle,
        phase: L.phase + i * 1.6,
        tipRound: L.tipRound ?? 0.66,
      });
      transformPetal(p, a, L.baseR, L.baseY, L.roll * Math.sin(i * 1.3 + 0.4));
      const m = new THREE.Mesh(p, mat);
      flower.add(m);
    }
  }
  // innermost curled bud petals (2)
  for (let i = 0; i < 2; i++) {
    const p = petalGeometry({ length: 9.5 - i * 1.2, width: 6.6 - i * 0.8, tilt: 8 + i * 8, curl: 0.95, cup: 0.7, ruffle: 0.03, phase: i * 2.2, segU: 12, segV: 18, tipRound: 0.86 });
    transformPetal(p, 0.2 + i * 2.4, 0.3, 6.8 + i * 0.8, 0.55 * (i === 0 ? 1 : -1));
    flower.add(new THREE.Mesh(p, mat));
  }

  // sepals: narrow, arching down below the outer petals
  for (let i = 0; i < 5; i++) {
    const a = 0.55 + (i / 5) * Math.PI * 2;
    const p = petalGeometry({ length: 14.5, width: 4.4, tilt: 108, curl: 0.6, cup: 0.35, ruffle: 0.1, phase: 0.5 + i, segU: 10, segV: 16, tipRound: 0.95 });
    transformPetal(p, a, 3.1, -2.6, 0.1);
    flower.add(new THREE.Mesh(p, mat));
  }

  // calyx / hip under the petals
  const hip = new THREE.Mesh(new THREE.SphereGeometry(4.4, 24, 16), mat);
  hip.scale.set(1, 0.9, 1);
  hip.position.y = -2.8;
  flower.add(hip);

  // stem: S-curved sweep from base y=0 up to flower bottom
  const stemPts = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = 1.0 + t * (flowerY - 4.6);
    const x = Math.sin(t * Math.PI * 1.15) * 3.4 - 1.6 * (1 - t);
    const z = Math.sin(t * Math.PI * 0.9 + 0.4) * 2.2;
    stemPts.push(new THREE.Vector3(x, y, z));
  }
  const stemGeo = sweepTube(stemPts, (t, theta) => {
    const r = 2.15 - 0.55 * t + 0.12 * Math.cos(theta * 3 + t * 2) * (1 - t);
    return [r, r * 0.95];
  }, { tubularSegments: 80, radialSegments: 18 });
  group.add(new THREE.Mesh(stemGeo, mat2));

  // thorns
  for (let i = 0; i < 5; i++) {
    const t = 0.22 + i * 0.13;
    const idx = Math.floor(t * steps);
    const p = stemPts[idx];
    const thorn = new THREE.Mesh(new THREE.ConeGeometry(1.0, 3.4, 8), mat2);
    const ang = i * 2.3;
    thorn.position.set(p.x + Math.cos(ang) * 1.5, p.y, p.z + Math.sin(ang) * 1.5);
    thorn.rotation.z = -Math.cos(ang) * 1.15;
    thorn.rotation.x = Math.sin(ang) * 1.15;
    group.add(thorn);
  }

  // leaves
  const addLeaf = (t, ang, scale = 1, lift = 1.3) => {
    const idx = Math.round(t * steps);
    const p = stemPts[idx];
    const g = leafGeometry({ length: 13.5 * scale, width: 4.8 * scale, bend: 2.6 });
    const m = new THREE.Mesh(g, mat);
    // stem leaf grows along +Y of geometry: rotate to grow outward/downward
    const holder = new THREE.Group();
    holder.position.copy(p);
    holder.rotation.y = ang;
    m.rotation.x = 0.15;
    m.rotation.z = -Math.PI / 2 - 0.35 + lift * 0.15;
    m.position.set(1.1, 0, 0);
    holder.add(m);
    group.add(holder);
    // petiole
    const pet = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 3.0, 8), mat2);
    pet.rotation.z = -Math.PI / 2;
    pet.position.set(1.5, 0.2, 0);
    holder.add(pet);
  };
  addLeaf(0.34, 0.4, 1.0, 1.3);
  addLeaf(0.52, 2.9, 0.88, 1.0);
  addLeaf(0.66, 1.25, 0.74, 1.2);

  // shift so lowest point is y=0
  group.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(group);
  group.position.y = -bb.min.y;
  return group;
}
