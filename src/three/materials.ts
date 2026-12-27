import * as THREE from 'three';

export type ResinKind = 'gray' | 'white' | 'dark' | 'clear';

export function resinMaterial(kind: ResinKind): THREE.MeshPhysicalMaterial {
  if (kind === 'clear') {
    return new THREE.MeshPhysicalMaterial({
      color: 0xf4fafd,
      roughness: 0.04,
      metalness: 0,
      transmission: 1,
      thickness: 10,
      ior: 1.5,
      attenuationColor: new THREE.Color(0xb9dcec),
      attenuationDistance: 190,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.5,
      specularIntensity: 1,
    });
  }
  if (kind === 'dark') {
    return new THREE.MeshPhysicalMaterial({
      color: 0x3a4046,
      roughness: 0.42,
      metalness: 0,
      clearcoat: 0.32,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.9,
      sheen: 0.3,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color(0x707880),
    });
  }
  if (kind === 'white') {
    return new THREE.MeshPhysicalMaterial({
      color: 0xe3e4e3,
      roughness: 0.48,
      metalness: 0,
      clearcoat: 0.28,
      clearcoatRoughness: 0.36,
      envMapIntensity: 0.85,
      sheen: 0.3,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color(0xffffff),
    });
  }
  return new THREE.MeshPhysicalMaterial({
    color: 0x9aa0a4,
    roughness: 0.48,
    metalness: 0,
    clearcoat: 0.3,
    clearcoatRoughness: 0.36,
    envMapIntensity: 0.9,
    sheen: 0.35,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xc6cacd),
  });
}

export function coinMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0xcfd2d5, metalness: 0.92, roughness: 0.34, envMapIntensity: 1.1 });
}

export function emissiveWarm(intensity = 2.4): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xfff0d2,
    emissive: 0xffb45e,
    emissiveIntensity: intensity,
    roughness: 0.5,
  });
}

/** Монета 23 мм для масштаба. Лежит на полу, центр в начале координат. */
export function createCoin(material?: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const mat = material ?? coinMaterial();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.5, 1.9, 72), mat);
  body.position.y = 0.95;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(10.4, 0.42, 12, 72), mat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.92;
  rim.castShadow = true;
  group.add(rim);

  const inner = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.22, 48), mat);
  inner.position.y = 1.96;
  group.add(inner);

  return group;
}
