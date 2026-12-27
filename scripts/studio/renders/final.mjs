import { THREE } from '../models/lib.mjs';
import { createStudio, frameCamera, buildCoin } from './studio.mjs';
import { buildAmmonite } from '../models/ammonite.mjs';
import { buildChapel } from '../models/chapel.mjs';
import { gearAssembly } from '../models/gear.mjs';
import { buildHandle } from '../models/handle.mjs';
import { buildMapMedallion } from '../models/medallion.mjs';
import { buildRose } from '../models/rose.mjs';
import { buildHousing } from '../models/housing.mjs';
import { buildGyroid } from '../models/gyroid.mjs';
import { buildMushroom } from '../models/mushroom.mjs';
import { buildLayerMacroModel } from '../models/layer-macro.mjs';
import { buildClearVase } from '../models/clear-vase.mjs';
import { buildSignetRing } from '../models/ring.mjs';

function shadowAll(obj, cast = true, receive = true) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; } });
}

function card(opts = {}) {
  return createStudio({
    width: 1400, height: 1400, bg: '#E5E6E8',
    keyIntensity: 2.55, envIntensity: 0.4, exposure: 0.97,
    keyPos: [-52, 170, 45], keyIntensity: 2.85, fillIntensity: 0.55, rimIntensity: 1.0,
    shadowCatcher: true, shadowOpacity: 0.14, shadowBounds: 96,
    ...opts,
  });
}

function darkStudio({ width, height, bg = '#242A2F', floorColor = '#272D32', ...rest } = {}) {
  return createStudio({
    width, height, bg, floorColor, fogNear: 180, fogFar: 460,
    keyColor: 0xfff0de, keyIntensity: 3.1, keyPos: [-98, 128, 100],
    fillColor: 0xbdd3ea, fillIntensity: 0.42,
    rimColor: 0xd7e7f8, rimIntensity: 2.0, rimPos: [72, 55, -95],
    envIntensity: 0.36, exposure: 1.0,
    ...rest,
  });
}

function resinMat(overrides = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: '#7f8891', roughness: 0.43, clearcoat: 0.42, clearcoatRoughness: 0.34,
    sheen: 0.26, sheenRoughness: 0.55, sheenColor: new THREE.Color('#d0d8df'),
    envMapIntensity: 1.0, side: THREE.DoubleSide, ...overrides,
  });
}

function softShadowPlane({ size = 70, opacity = 0.5, x = 0, z = 0, y = 0.06 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const gr = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
  gr.addColorStop(0, `rgba(8,11,14,${opacity})`);
  gr.addColorStop(0.5, `rgba(8,11,14,${opacity * 0.42})`);
  gr.addColorStop(1, 'rgba(8,11,14,0)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
  return m;
}

function placeOnFloor(obj, x = 0, z = 0) {
  obj.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj);
  obj.position.y += -b.min.y + 0.06;
  obj.position.x += x;
  obj.position.z += z;
  obj.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(obj);
}

// ============================ GALLERY WORKS ============================

export function workAmmonite({ width = 1440, height = 1800 } = {}) {
  const s = card({ width, height });
  const geo = buildAmmonite({ Rmax: 18.4, segments: 920, radialSegments: 28 });
  const mesh = new THREE.Mesh(geo, resinMat({ color: '#7c858e', roughness: 0.44 }));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.rotation.y = -0.16;
  mesh.rotation.x = -0.06;
  s.scene.add(mesh);
  const b = placeOnFloor(mesh);
  const coin = buildCoin(); coin.position.set(b.max.x + 5.5, 1.02, 15.5); coin.rotation.y = 0.3; s.scene.add(coin);
  frameCamera(s.camera, b, { azimuth: 22, elevation: 12, fov: 27, margin: 1.13, targetShift: [5.8, -0.5, 2.0] });
  s.render();
  return s.renderer.domElement;
}

export function workChapel({ width = 1440, height = 1280 } = {}) {
  const s = card({ width, height });
  const mat = resinMat({ color: '#808991', roughness: 0.46, clearcoat: 0.34, side: THREE.FrontSide });
  const cav = new THREE.MeshStandardMaterial({ color: '#242a2f', roughness: 0.86 });
  const model = buildChapel({ material: mat, cavityMaterial: cav });
  shadowAll(model);
  s.scene.add(model);
  const b = new THREE.Box3().setFromObject(model);
  const coin = buildCoin(); coin.position.set(b.max.x + 2.6, 1.02, b.max.z + 1.5); coin.rotation.y = -0.15; s.scene.add(coin);
  frameCamera(s.camera, b, { azimuth: 29, elevation: 14, fov: 27, margin: 1.03, targetShift: [2.4, 0.5, 2.6] });
  s.render();
  return s.renderer.domElement;
}

export function workGear({ width = 1600, height = 1120 } = {}) {
  const s = card({ width, height });
  const mat = resinMat({ color: '#9a9fa2', roughness: 0.38, clearcoat: 0.36, side: THREE.FrontSide, sheenColor: new THREE.Color('#e9e6df') });
  const model = gearAssembly(mat);
  shadowAll(model);
  s.scene.add(model);
  const b = new THREE.Box3().setFromObject(model);
  const coin = buildCoin(); coin.position.set(b.max.x + 4.8, 1.02, b.max.z - 1.5); coin.rotation.y = 0.15; s.scene.add(coin);
  frameCamera(s.camera, b, { azimuth: 17, elevation: 33, fov: 27, margin: 1.05, targetShift: [4.5, 0, 4.0] });
  s.render();
  return s.renderer.domElement;
}

export function workHandle({ width = 1400, height = 1400, broken = false } = {}) {
  const s = broken
    ? createStudio({ width, height, bg: '#DCD6CD', floorColor: '#D3CCC1', keyColor: 0xffe8c8, keyIntensity: 2.75, keyPos: [-95, 120, 92], fillColor: 0xd4dee8, fillIntensity: 0.42, rimIntensity: 0.85, envIntensity: 0.46, exposure: 0.96, fogNear: 260, fogFar: 620 })
    : card({ width, height });
  const mat = broken
    ? new THREE.MeshStandardMaterial({ color: '#87693f', metalness: 0.7, roughness: 0.46 })
    : resinMat({ color: '#828a91', roughness: 0.44, clearcoat: 0.35, side: THREE.FrontSide });
  const model = buildHandle({ material: mat, broken });
  shadowAll(model);
  model.rotation.x = -0.06;
  s.scene.add(model);
  const b = placeOnFloor(model, 0, 0);
  const coin = buildCoin(); coin.position.set(b.max.x + 3.2, 1.02, 11.5); coin.rotation.y = 0.2; s.scene.add(coin);
  frameCamera(s.camera, b, { azimuth: 21, elevation: 13, fov: 27, margin: 1.1, targetShift: [1.4, 0.5, 2.8] });
  s.render();
  return s.renderer.domElement;
}

export function workMap({ width = 1280, height = 1600 } = {}) {
  const s = card({ width, height });
  const mat = resinMat({ color: '#808991', roughness: 0.44, clearcoat: 0.34, side: THREE.DoubleSide });
  const model = buildMapMedallion({ material: mat });
  shadowAll(model);
  s.scene.add(model);
  const b = placeOnFloor(model, 0, 0);
  const coin = buildCoin(); coin.position.set(b.max.x + 4.5, 1.02, 9.5); coin.rotation.y = 0.25; s.scene.add(coin);
  frameCamera(s.camera, b, { azimuth: -20, elevation: 11, fov: 27, margin: 1.08, targetShift: [6.4, 0.5, 0] });
  s.render();
  return s.renderer.domElement;
}

export function workRose({ width = 1100, height = 1760 } = {}) {
  const s = card({ width, height, envIntensity: 0.44, keyIntensity: 2.7 });
  const mat = resinMat({ color: '#858d95', roughness: 0.42, clearcoat: 0.38, sheen: 0.3, side: THREE.DoubleSide });
  const model = buildRose({ material: mat });
  shadowAll(model);
  model.scale.setScalar(0.9);
  s.scene.add(model);
  const b = placeOnFloor(model, 0, 2);
  const coin = buildCoin(); coin.position.set(b.max.x + 3.0, 1.02, b.max.z - 6); coin.rotation.y = 0.25; s.scene.add(coin);
  frameCamera(s.camera, b, { azimuth: 28, elevation: 22, fov: 27, margin: 1.09, targetShift: [2.6, -1.5, 1.0] });
  s.render();
  return s.renderer.domElement;
}

export function workHousing({ width = 1360, height = 1640 } = {}) {
  const s = card({ width, height });
  const mat = resinMat({ color: '#b0afa8', roughness: 0.48, clearcoat: 0.25, sheen: 0.2, sheenColor: new THREE.Color('#f0eee7'), side: THREE.FrontSide });
  const cav = new THREE.MeshStandardMaterial({ color: '#252b30', roughness: 0.6 });
  const model = buildHousing({ material: mat, cavityMaterial: cav });
  // LED: neutral clear instead of orange accent in a product photo
  model.traverse((o) => { if (o.isMesh && o.material && o.material.color && o.material.color.getHexString() === 'f07a13') o.material = new THREE.MeshStandardMaterial({ color: '#5d666e', roughness: 0.3 }); });
  shadowAll(model);
  s.scene.add(model);
  const b = placeOnFloor(model, 0, 1);
  const coin = buildCoin(); coin.position.set(b.min.x - 7.5, 1.02, 15.0); coin.rotation.y = -0.2; s.scene.add(coin);
  frameCamera(s.camera, b, { azimuth: 33, elevation: 17, fov: 27, margin: 1.24, targetShift: [0.2, -1.0, 0.5] });
  s.render();
  return s.renderer.domElement;
}

export function workGyroid({ width = 1800, height = 1020 } = {}) {
  const s = card({ width, height });
  const mat = resinMat({ color: '#7c858e', roughness: 0.4, clearcoat: 0.42 });
  const model = buildGyroid({ material: mat, N: 42, L: 36, period: 19.5, thickness: 0.5 });
  shadowAll(model);
  s.scene.add(model);
  const b = new THREE.Box3().setFromObject(model);
  const coin = buildCoin(); coin.position.set(b.max.x + 8.5, 1.02, 14.5); coin.rotation.y = 0.2; s.scene.add(coin);
  frameCamera(s.camera, b, { azimuth: 26, elevation: 17, fov: 27, margin: 1.07, targetShift: [8.0, -0.5, 3.0] });
  s.render();
  return s.renderer.domElement;
}

// ============================ BEFORE / AFTER ============================

function exampleFrame(s, model, { azimuth, elevation, margin = 1.24, shift = [0, 0, 0], coin = null } = {}) {
  shadowAll(model);
  s.scene.add(model);
  const b = placeOnFloor(model, 0, 0);
  if (coin) { coin.position.set(b.max.x + 2.5, 1.02, 10.5); coin.rotation.y = 0.2; s.scene.add(coin); }
  frameCamera(s.camera, b, { azimuth, elevation, fov: 27, margin, targetShift: shift });
}

export function exampleHandle({ width = 1200, height = 1200, after = false } = {}) {
  const s = after
    ? card({ width, height, bg: '#E4E5E6' })
    : createStudio({ width, height, bg: '#DCD7CE', floorColor: '#D5CEC3', keyColor: 0xffe9ca, keyIntensity: 2.65, keyPos: [-95, 120, 90], fillColor: 0xd4dee8, fillIntensity: 0.4, rimIntensity: 0.8, envIntensity: 0.45, exposure: 0.96, fogNear: 250, fogFar: 600 });
  const mat = after
    ? resinMat({ color: '#808990', roughness: 0.44, clearcoat: 0.35, side: THREE.FrontSide })
    : new THREE.MeshStandardMaterial({ color: '#886a40', metalness: 0.72, roughness: 0.45 });
  const model = buildHandle({ material: mat, broken: !after });
  model.rotation.x = -0.07;
  shadowAll(model);
  s.scene.add(model);
  const b = placeOnFloor(model, 0, 0);
  frameCamera(s.camera, b, { azimuth: 21, elevation: 13, fov: 27, margin: 1.26, targetShift: [0.5, 0.5, 2.5], target: new THREE.Vector3(0, 32, 6) });
  s.render();
  return s.renderer.domElement;
}

export function exampleMushroom({ width = 1200, height = 1200, before = false } = {}) {
  const s = before
    ? createStudio({ width, height, bg: '#D9D1C5', floorColor: '#CFC1AC', keyColor: 0xffe7c5, keyIntensity: 2.65, keyPos: [-90, 120, 90], fillColor: 0xd8dfe6, fillIntensity: 0.42, rimIntensity: 0.9, envIntensity: 0.45, exposure: 0.96, fogNear: 230, fogFar: 560 })
    : card({ width, height, bg: '#E5E6E8' });
  const paint = before ? {
    cap: new THREE.MeshPhysicalMaterial({ color: '#a25b1e', roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.22 }),
    stem: new THREE.MeshPhysicalMaterial({ color: '#d8c7a4', roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.35 }),
    spot: new THREE.MeshPhysicalMaterial({ color: '#ead9b8', roughness: 0.5, clearcoat: 0.35 }),
    base: new THREE.MeshPhysicalMaterial({ color: '#687349', roughness: 0.36, clearcoat: 0.75, clearcoatRoughness: 0.28 }),
    gill: new THREE.MeshPhysicalMaterial({ color: '#bfa780', roughness: 0.55, clearcoat: 0.2 }),
  } : null;
  const model = buildMushroom({ material: resinMat({ color: '#838b93', roughness: 0.43, clearcoat: 0.36, side: THREE.FrontSide }), paint });
  shadowAll(model);
  s.scene.add(model);
  const b = new THREE.Box3().setFromObject(model);
  const coin = buildCoin(); coin.position.set(b.max.x - 4.5, 1.02, 16.5); coin.rotation.y = 0.3; s.scene.add(coin);
  frameCamera(s.camera, b, { azimuth: 24, elevation: 14, fov: 27, margin: 1.3, targetShift: [2.0, 0, 1.5], target: new THREE.Vector3(3, 31, 2) });
  s.render();
  return s.renderer.domElement;
}

// ============================ MATERIAL SAMPLES (dark studio) ============================

export function materialStandard({ width = 1600, height = 1100 } = {}) {
  const s = darkStudio({ width, height, bg: '#23292E', floorColor: '#282E33' });
  const geo = buildAmmonite({ Rmax: 18.2, segments: 920, radialSegments: 28 });
  const mesh = new THREE.Mesh(geo, resinMat({ color: '#828b94', roughness: 0.42, clearcoat: 0.48 }));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.rotation.y = -0.22; mesh.rotation.x = -0.04;
  s.scene.add(mesh);
  placeOnFloor(mesh, 0, 0);
  const b = new THREE.Box3().setFromObject(mesh);
  frameCamera(s.camera, b, { azimuth: 27, elevation: 12, fov: 27, margin: 1.03, targetShift: [0, -1, 2] });
  s.render();
  return s.renderer.domElement;
}

export function materialAbs({ width = 1600, height = 1100 } = {}) {
  const s = darkStudio({ width, height, bg: '#23292E', floorColor: '#282E33', keyColor: 0xfff4e8, keyIntensity: 3.2 });
  const mat = resinMat({ color: '#b9b6ad', roughness: 0.42, clearcoat: 0.3, side: THREE.FrontSide, sheen: 0.22, sheenColor: new THREE.Color('#f0ede6') });
  const model = gearAssembly(mat);
  shadowAll(model);
  s.scene.add(model);
  const b = new THREE.Box3().setFromObject(model);
  frameCamera(s.camera, b, { azimuth: 18, elevation: 27, fov: 27, margin: 1.02, targetShift: [1.5, 0, 1.5] });
  s.render();
  return s.renderer.domElement;
}

export function materialClear({ width = 1600, height = 1100 } = {}) {
  const s = createStudio({
    width, height, bg: '#22282D', floorColor: '#262C31', fogNear: 170, fogFar: 420,
    keyIntensity: 3.2, envIntensity: 0.75, exposure: 1.04, fillIntensity: 0.35, rimIntensity: 3.0,
    keyPos: [-85, 105, 88], rimColor: 0xffffff, rimPos: [55, 85, -85],
    fillColor: 0xdce8f5, fillPos: [80, 35, 75],
  });
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', roughness: 0.03, metalness: 0, transmission: 1, thickness: 10, ior: 1.5,
    attenuationColor: new THREE.Color('#f2dcbe'), attenuationDistance: 38, clearcoat: 1, clearcoatRoughness: 0.03,
    specularIntensity: 1.4, envMapIntensity: 1.8, transparent: true, side: THREE.DoubleSide,
  });
  const model = buildClearVase({ material: mat });
  s.scene.add(model);
  s.scene.add(softShadowPlane({ size: 78, opacity: 0.5, x: 4, z: 2 }));
  const b = new THREE.Box3().setFromObject(model);
  frameCamera(s.camera, b, { azimuth: 21, elevation: 15, fov: 27, margin: 1.07, targetShift: [0, 0, 0] });
  s.render();
  return s.renderer.domElement;
}

export function materialFlex({ width = 1600, height = 1100 } = {}) {
  const s = darkStudio({
    width, height, bg: '#2B3238', floorColor: '#2E353B', fogNear: 170, fogFar: 430,
    keyColor: 0xf2f6fb, keyIntensity: 3.6, keyPos: [-80, 120, 95],
    rimColor: 0xffffff, rimIntensity: 3.4, rimPos: [80, 55, -80],
    fillIntensity: 0.5, envIntensity: 0.5,
  });
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#15191D', roughness: 0.58, metalness: 0.02, sheen: 0.65, sheenRoughness: 0.45,
    sheenColor: new THREE.Color('#6f7d8a'), clearcoat: 0.15, clearcoatRoughness: 0.6, envMapIntensity: 0.8,
  });
  const model = buildGyroid({ material: mat, N: 42, L: 34, period: 17.5, thickness: 0.55 });
  shadowAll(model);
  s.scene.add(model);
  s.scene.add(softShadowPlane({ size: 68, opacity: 0.55, x: 3, z: 2 }));
  const b = new THREE.Box3().setFromObject(model);
  frameCamera(s.camera, b, { azimuth: 27, elevation: 19, fov: 27, margin: 1.05, targetShift: [1.0, 0, 1.0] });
  s.render();
  return s.renderer.domElement;
}

export function materialCast({ width = 1600, height = 1100 } = {}) {
  const s = darkStudio({
    width, height, bg: '#20262B', floorColor: '#252B30', keyIntensity: 3.2, envIntensity: 0.42,
    rimColor: 0xf3e9df, rimIntensity: 2.1, keyColor: 0xfff2e4,
  });
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#467c5e', roughness: 0.4, metalness: 0, clearcoat: 0.38, clearcoatRoughness: 0.34,
    sheen: 0.45, sheenRoughness: 0.5, sheenColor: new THREE.Color('#a9dcb8'), envMapIntensity: 0.85,
  });
  const model = buildSignetRing({ material: mat });
  // slightly slimmer, more jewellery-like proportions
  shadowAll(model);
  s.scene.add(model);
  const b = new THREE.Box3().setFromObject(model);
  frameCamera(s.camera, b, { azimuth: 25, elevation: 31, fov: 27, margin: 1.03, targetShift: [0, 0, 0] });
  s.render();
  return s.renderer.domElement;
}

// ============================ LAYER HEIGHT MACROS ============================

export function layerMacro({ width = 2000, height = 1250, layer = 0.05 } = {}) {
  const s = createStudio({
    width, height, bg: '#E5E6E8', floor: false, fogFar: 0,
    envIntensity: 0.2, keyIntensity: 2.6, fillIntensity: 0.14, rimIntensity: 0.35,
    keyColor: 0xfff2e2, keyPos: [-100, 65, 65], fillColor: 0xd9e3ee, fillPos: [80, 30, 70], rimPos: [20, 60, -90],
    exposure: 0.98, shadowMapSize: 4096, shadowBounds: 36,
  });
  const mesh = buildLayerMacroModel({ layerMm: layer, quality: 1 });
  s.scene.add(mesh);
  const target = new THREE.Vector3(-0.2, 8.9, 2.6);
  s.camera.fov = 20; s.camera.aspect = width / height;
  const az = THREE.MathUtils.degToRad(8), el = THREE.MathUtils.degToRad(36);
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  s.camera.position.copy(target).addScaledVector(dir, 47);
  s.camera.near = 5; s.camera.far = 300;
  s.camera.lookAt(target);
  s.camera.updateProjectionMatrix();
  s.key.position.copy(target).add(new THREE.Vector3(-95, 52, 62));
  s.key.target.position.copy(target);
  s.key.target.updateMatrixWorld();
  s.fill.position.copy(target).add(new THREE.Vector3(80, 35, 70));
  s.render();
  return s.renderer.domElement;
}

export const finalScenes = {
  'work-ammonite': workAmmonite,
  'work-chapel': workChapel,
  'work-gear': workGear,
  'work-handle': workHandle,
  'work-map': workMap,
  'work-rose': workRose,
  'work-housing': workHousing,
  'work-gyroid': workGyroid,
  'example-handle-before': (o) => exampleHandle({ ...o, after: false }),
  'example-handle-after': (o) => exampleHandle({ ...o, after: true }),
  'example-mushroom-before': (o) => exampleMushroom({ ...o, before: true }),
  'example-mushroom-after': (o) => exampleMushroom({ ...o, before: false }),
  'material-standard': materialStandard,
  'material-abs': materialAbs,
  'material-clear': materialClear,
  'material-flex': materialFlex,
  'material-cast': materialCast,
  'layer-003': (o) => layerMacro({ ...o, layer: 0.03 }),
  'layer-005': (o) => layerMacro({ ...o, layer: 0.05 }),
  'layer-010': (o) => layerMacro({ ...o, layer: 0.10 }),
};



