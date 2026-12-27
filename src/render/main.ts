import * as THREE from 'three';
import { addContactShadow, computeBox, createStudio, focusShadows, frameCamera, type Studio } from '../three/studio';
import { createCoin, resinMaterial } from '../three/materials';
import { createDragon } from '../three/models/dragon';
import {
  createAmphora,
  createGear,
  createHousing,
  createImpeller,
  createKnight,
  createLeafHandle,
  createLighthouse,
  createOwl,
  createSpiralVase,
} from '../three/models/objects';
import { createRamFigurine } from '../three/models/ram';

declare global {
  interface Window {
    __renderReady?: boolean;
    __renderError?: string;
  }
}

const params = new URLSearchParams(location.search);
const width = Number(params.get('w') || 1200);
const height = Number(params.get('h') || 900);
const sceneName = params.get('scene') || 'dragon';

function scaleToHeight(obj: THREE.Object3D, target: number): void {
  const box = computeBox(obj);
  const h = box.getSize(new THREE.Vector3()).y || 1;
  const s = target / h;
  obj.scale.multiplyScalar(s);
  obj.updateMatrixWorld(true);
}

function placeOnFloor(obj: THREE.Object3D, x: number, z: number): void {
  obj.updateMatrixWorld(true);
  const box = computeBox(obj);
  obj.position.x += x - (box.min.x + box.max.x) / 2;
  obj.position.z += z - (box.min.z + box.max.z) / 2;
  obj.position.y -= box.min.y;
  obj.updateMatrixWorld(true);
}

async function build(scene: string, studio: Studio): Promise<void> {
  const root = new THREE.Group();
  studio.scene.add(root);

  const addCoin = (x: number, z: number, y = 0) => {
    const coin = createCoin();
    coin.position.set(x, y, z);
    root.add(coin);
    addContactShadow(studio.scene, x, z, 44, 44, 0.5);
  };

  let box: THREE.Box3 | null = null;
  let frame: { azimuth?: number; elevation?: number; padding?: number; targetOffset?: [number, number, number] } = {
    azimuth: 0.36,
    elevation: 0.2,
    padding: 1.06,
  };
  let shadowScale = 1.15;

  switch (scene) {
    case 'dragon': {
      const dragon = createDragon('gray');
      scaleToHeight(dragon, 74);
      placeOnFloor(dragon, 0, 0);
      root.add(dragon);
      addCoin(31, 23);
      frame = { azimuth: 0.36, elevation: 0.2, padding: 1.02 };
      break;
    }
    case 'knight': {
      const knight = createKnight();
      scaleToHeight(knight, 76);
      placeOnFloor(knight, 0, 0);
      root.add(knight);
      addCoin(25, 18);
      frame = { azimuth: 0.36, elevation: 0.16, padding: 1.0 };
      break;
    }
    case 'gear': {
      const gear = createGear();
      scaleToHeight(gear, 46);
      placeOnFloor(gear, 0, 0);
      root.add(gear);
      addCoin(32, 16);
      frame = { azimuth: 0.45, elevation: 0.18, padding: 1.02 };
      break;
    }
    case 'handle': {
      const handle = createLeafHandle();
      const holder = new THREE.Group();
      holder.add(handle);
      holder.rotation.y = -0.42;
      root.add(holder);
      addCoin(38, 34);
      frame = { azimuth: 0.28, elevation: 0.72, padding: 1.0 };
      break;
    }
    case 'lighthouse': {
      root.add(createLighthouse());
      addCoin(30, 22);
      frame = { azimuth: 0.3, elevation: 0.14, padding: 1.04 };
      break;
    }
    case 'vase': {
      root.add(createSpiralVase());
      addCoin(40, 26);
      frame = { azimuth: 0.26, elevation: 0.22, padding: 1.04 };
      break;
    }
    case 'housing': {
      const housing = createHousing();
      root.add(housing);
      addCoin(43, 21);
      frame = { azimuth: 0.44, elevation: 0.2, padding: 0.8 };
      break;
    }
    case 'impeller': {
      root.add(createImpeller());
      addCoin(42, 16);
      frame = { azimuth: 0.3, elevation: 0.64, padding: 0.84 };
      break;
    }
    case 'case-item-before':
    case 'case-item-after': {
      const before = scene.endsWith('before');
      const mat = before
        ? new THREE.MeshPhysicalMaterial({ color: 0xa9644a, roughness: 0.58, clearcoat: 0.18, clearcoatRoughness: 0.5 })
        : resinMaterial('gray');
      root.add(createAmphora({ broken: before, material: mat }));
      box = new THREE.Box3(new THREE.Vector3(-38, 0, -22), new THREE.Vector3(38, 66, 22));
      frame = { azimuth: 0.2, elevation: 0.15, padding: 1.04 };
      break;
    }
    case 'case-photo-before':
    case 'case-photo-after': {
      const before = scene.endsWith('before');
      if (before) {
        studio.scene.background = new THREE.Color(0xcbbba7);
        studio.scene.fog = new THREE.Fog(0xcbbba7, 2600, 5600);
        studio.renderer.toneMappingExposure = 0.9;
      }
      root.add(createOwl(before ? 'ceramic' : 'print'));
      if (!before) addCoin(31, 18);
      box = new THREE.Box3(new THREE.Vector3(-34, 0, -26), new THREE.Vector3(34, 96, 26));
      frame = { azimuth: 0.22, elevation: 0.12, padding: 1.05 };
      break;
    }
    case 'case-idea-after': {
      const ram = createRamFigurine(resinMaterial('gray'));
      scaleToHeight(ram.group, 90);
      placeOnFloor(ram.group, 0, 0);
      root.add(ram.group);
      // Монета и композиция со сдвигом: правая половина кадра показывает фигурку,
      // когда ползунок «идея → картинка» открывает правую часть.
      addCoin(-41, 27);
      frame = { azimuth: 0.36, elevation: 0.17, padding: 1.0, targetOffset: [-22, -2, 0] };
      break;
    }
    default:
      root.add(createDragon('gray'));
  }

  if (!box) box = computeBox(root);
  frameCamera(studio.camera, box, frame);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  focusShadows(studio, center, Math.max(size.x, size.y, size.z) * shadowScale);
  if (!scene.startsWith('case-')) {
    addContactShadow(studio.scene, center.x, center.z, size.x * 2.1, Math.max(size.z, 60) * 2.2, 0.48);
  }

  studio.render();
  studio.render();
}

async function run(): Promise<void> {
  const warm = sceneName === 'case-photo-before';
  const studio = createStudio({
    width,
    height,
    bg: warm ? 0xcbbba7 : 0xe5e6e8,
    floor: warm ? 0x9c7b58 : 0xe9eaec,
  });
  if (warm) {
    // Тёплый «домашний» кадр для истории «есть только фото».
    studio.key.color.set(0xfff2dd);
  }
  document.body.appendChild(studio.renderer.domElement);
  await build(sceneName, studio);
  window.__renderReady = true;
}

run().catch((error) => {
  window.__renderError = String((error as Error)?.stack || error);
});
