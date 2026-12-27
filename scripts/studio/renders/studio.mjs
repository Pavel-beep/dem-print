import { THREE } from '../models/lib.mjs';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** Shared photo-studio setup for portfolio / macro renders: grey seamless backdrop, one soft side key, cool fill. */
export function createStudio({
  width = 1600,
  height = 2000,
  bg = '#E5E6E8',
  floorColor = bg,
  exposure = 1.0,
  envIntensity = 0.5,
  keyColor = 0xfff1df,
  keyIntensity = 3.0,
  keyPos = [-90, 115, 80],
  fillColor = 0xd7e3f2,
  fillIntensity = 0.55,
  fillPos = [85, 45, 70],
  rimColor = 0xffffff,
  rimIntensity = 1.1,
  rimPos = [10, 80, -110],
  shadows = true,
  floor = true,
  fogNear = 300,
  fogFar = 640,
  toneMapping = THREE.ACESFilmicToneMapping,
  shadowMapSize = 2048,
  shadowBounds = 110,
  shadowCatcher = false,
  shadowOpacity = 0.17,
} = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = toneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(new THREE.Color(bg), 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  if (fogFar > 0 && !shadowCatcher) scene.fog = new THREE.Fog(new THREE.Color(bg), fogNear, fogFar);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = envIntensity;

  const camera = new THREE.PerspectiveCamera(30, width / height, 1, 2000);

  if (floor && shadowCatcher) {
    // invisible shadow catcher over the exact page colour: photos blend seamlessly into the layout
    const catcher = new THREE.Mesh(
      new THREE.PlaneGeometry(600, 600),
      new THREE.ShadowMaterial({ color: new THREE.Color('#12161a'), opacity: shadowOpacity, transparent: true })
    );
    catcher.rotation.x = -Math.PI / 2;
    catcher.receiveShadow = shadows;
    catcher.name = 'shadow-catcher';
    scene.add(catcher);
  } else if (floor) {
    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, 2400),
      new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.94, metalness: 0 })
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = shadows;
    floorMesh.name = 'floor';
    scene.add(floorMesh);
  }

  const key = new THREE.DirectionalLight(keyColor, keyIntensity);
  key.position.set(...keyPos);
  if (shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    key.shadow.camera.near = 10;
    key.shadow.camera.far = 520;
    key.shadow.camera.left = -shadowBounds;
    key.shadow.camera.right = shadowBounds;
    key.shadow.camera.top = shadowBounds;
    key.shadow.camera.bottom = -shadowBounds;
    key.shadow.bias = -0.00035;
    key.shadow.normalBias = 0.06;
    key.shadow.radius = shadowCatcher ? 6 : 3.5;
  }
  scene.add(key);
  scene.add(key.target);

  const fill = new THREE.DirectionalLight(fillColor, fillIntensity);
  fill.position.set(...fillPos);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(rimColor, rimIntensity);
  rim.position.set(...rimPos);
  scene.add(rim);

  function render() {
    renderer.render(scene, camera);
  }

  return { renderer, scene, camera, key, fill, rim, render, width, height, pmrem };
}

export function resinMaterial(opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(opts.color || '#8d959c'),
    roughness: opts.roughness ?? 0.46,
    metalness: 0,
    clearcoat: opts.clearcoat ?? 0.42,
    clearcoatRoughness: opts.clearcoatRoughness ?? 0.34,
    sheen: opts.sheen ?? 0.25,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(opts.sheenColor || '#cfd6dc'),
    envMapIntensity: opts.envMapIntensity ?? 0.9,
    side: opts.side ?? THREE.FrontSide,
  });
}

export function withShadow(mesh, { cast = true, receive = true } = {}) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/**
 * Frame a box with a camera direction given by azimuth (deg, 0 = from +Z, + to +X) and elevation (deg).
 */
export function frameCamera(camera, box, { azimuth = 25, elevation = 16, fov = 30, margin = 1.16, targetShift = [0, 0, 0], target } = {}) {
  const center = box.getCenter(new THREE.Vector3());
  if (target) center.copy(target);
  center.x += targetShift[0];
  center.y += targetShift[1];
  center.z += targetShift[2];
  const size = box.getSize(new THREE.Vector3());
  const sphereRadius = 0.5 * Math.sqrt(size.x * size.x + size.y * size.y + size.z * size.z);
  const az = THREE.MathUtils.degToRad(azimuth);
  const el = THREE.MathUtils.degToRad(elevation);
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  camera.fov = fov;
  camera.aspect = camera.aspect || 0.8;
  const vFov = THREE.MathUtils.degToRad(fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
  const distV = sphereRadius / Math.sin(vFov / 2);
  const distH = sphereRadius / Math.sin(hFov / 2);
  const dist = Math.max(distV, distH) * margin;
  camera.position.copy(center).addScaledVector(dir, dist);
  camera.near = Math.max(0.5, dist * 0.02);
  camera.far = dist * 8 + 800;
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  return { center, dist, dir };
}

export function buildCoin({ radius = 11.5, thickness = 2.0, material } = {}) {
  const brass = material || new THREE.MeshStandardMaterial({ color: '#b38d55', metalness: 0.92, roughness: 0.32 });
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 72, 1), brass);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.7, 0.45, 12, 72), brass);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = thickness / 2;
  rim.castShadow = true;
  g.add(rim);
  const rimB = rim.clone();
  rimB.position.y = -thickness / 2;
  g.add(rimB);
  // embossed inner ring and a simple geometric emblem
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.68, 0.22, 8, 64), brass);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = thickness / 2 + 0.02;
  g.add(ring);
  const emblemMat = new THREE.MeshStandardMaterial({ color: '#c29b61', metalness: 0.95, roughness: 0.28 });
  for (let i = 0; i < 3; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.5 - i * 1.4, 0.22, 0.7), emblemMat);
    bar.position.set(0, thickness / 2 + 0.02, (i - 1) * 1.8);
    bar.rotation.y = (i - 1) * 0.42;
    g.add(bar);
  }
  // reeded edge marks
  const edgeMat = new THREE.MeshStandardMaterial({ color: '#8f6f40', metalness: 0.9, roughness: 0.4 });
  for (let i = 0; i < 84; i++) {
    const a = (i / 84) * Math.PI * 2;
    const reed = new THREE.Mesh(new THREE.BoxGeometry(0.38, thickness * 0.8, 0.32), edgeMat);
    reed.position.set(Math.cos(a) * (radius + 0.04), 0, Math.sin(a) * (radius + 0.04));
    reed.rotation.y = -a;
    g.add(reed);
  }
  return g;
}

export function boxOf(obj, yMin = false) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (yMin) box.min.y = yMin;
  return box;
}
