import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface StudioOptions {
  width: number;
  height: number;
  bg?: number;
  floor?: number;
  exposure?: number;
  keyIntensity?: number;
  fov?: number;
  envIntensity?: number;
}

export interface Studio {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  key: THREE.DirectionalLight;
  render(): void;
}

let blobTexture: THREE.CanvasTexture | null = null;

function getBlobTexture(): THREE.CanvasTexture {
  if (blobTexture) return blobTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(20, 24, 28, 0.62)');
  gradient.addColorStop(0.42, 'rgba(20, 24, 28, 0.3)');
  gradient.addColorStop(1, 'rgba(20, 24, 28, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  blobTexture = new THREE.CanvasTexture(canvas);
  return blobTexture;
}

export function addContactShadow(
  scene: THREE.Object3D,
  x: number,
  z: number,
  sizeX: number,
  sizeZ: number,
  opacity = 0.55,
): THREE.Mesh {
  const material = new THREE.MeshBasicMaterial({
    map: getBlobTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sizeX, sizeZ), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.12, z);
  mesh.renderOrder = 1;
  scene.add(mesh);
  return mesh;
}

export function createStudio(options: StudioOptions): Studio {
  const { width, height } = options;
  const bgColor = new THREE.Color(options.bg ?? 0xe5e6e8);
  const floorColor = new THREE.Color(options.floor ?? 0xe9eaec);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = options.exposure ?? 0.94;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;

  const scene = new THREE.Scene();
  scene.background = bgColor;
  scene.fog = new THREE.Fog(bgColor, 3200, 6200);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = options.envIntensity ?? 0.36;
  pmrem.dispose();

  // Пол — бесконечный серый фотофон.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(12000, 12000),
    new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.96, metalness: 0 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x8f959b, 0.16);
  scene.add(hemi);

  // Боковой свет слева: подчёркивает рельеф, тень уходит вправо.
  const key = new THREE.DirectionalLight(0xfff5ea, options.keyIntensity ?? 1.95);
  key.position.set(-960, 760, 210);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 9;
  key.shadow.blurSamples = 18;
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.8;
  scene.add(key);
  scene.add(key.target);

  const fill = new THREE.DirectionalLight(0xdfe7f2, 0.3);
  fill.position.set(650, 320, 620);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xffffff, 0.8);
  rim.position.set(420, 640, -720);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(options.fov ?? 27, width / height, 5, 14000);

  return {
    renderer,
    scene,
    camera,
    key,
    render() {
      renderer.render(scene, camera);
    },
  };
}

export interface FrameOptions {
  azimuth?: number;
  elevation?: number;
  padding?: number;
  targetOffset?: [number, number, number];
}

/** Ставит камеру так, чтобы объект целиком поместился в кадр. */
export function frameCamera(camera: THREE.PerspectiveCamera, box: THREE.Box3, options: FrameOptions = {}): void {
  const center = box.getCenter(new THREE.Vector3());
  if (options.targetOffset) center.add(new THREE.Vector3(...options.targetOffset));
  const size = box.getSize(new THREE.Vector3());
  const radius = 0.5 * Math.sqrt(size.x * size.x + size.y * size.y + size.z * size.z);
  const vFov = (camera.fov * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
  const dist = (radius / Math.sin(Math.min(vFov, hFov) / 2)) * (options.padding ?? 1.08);
  const az = options.azimuth ?? 0.32;
  const el = options.elevation ?? 0.22;
  camera.position.set(
    center.x + dist * Math.cos(el) * Math.sin(az),
    center.y + dist * Math.sin(el),
    center.z + dist * Math.cos(el) * Math.cos(az),
  );
  camera.lookAt(center);
  camera.updateProjectionMatrix();
}

export function focusShadows(studio: Studio, center: THREE.Vector3, radius: number): void {
  const cam = studio.key.shadow.camera;
  cam.left = -radius;
  cam.right = radius;
  cam.top = radius;
  cam.bottom = -radius;
  cam.near = 10;
  cam.far = 5200;
  cam.updateProjectionMatrix();
  studio.key.target.position.copy(center);
  studio.key.target.updateMatrixWorld();
}

export function computeBox(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root);
}
