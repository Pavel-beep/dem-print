import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

function blobTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

const RESINS: Record<string, { color: number; roughness: number; clearcoat: number; clearcoatRoughness: number; opacity: number; env: number; sheen: number }> = {
  standard: { color: 0x848d95, roughness: 0.4, clearcoat: 0.46, clearcoatRoughness: 0.3, opacity: 1, env: 0.9, sheen: 0.26 },
  abs: { color: 0xa6a094, roughness: 0.44, clearcoat: 0.32, clearcoatRoughness: 0.36, opacity: 1, env: 0.84, sheen: 0.2 },
  clear: { color: 0xcfe8e3, roughness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.1, opacity: 0.76, env: 1.2, sheen: 0.16 },
};

/**
 * Вращаемый 3D-просмотр модели в окне расчёта.
 * Модель показывается в габаритной рамке области печати; камера кадрирует
 * саму деталь, чтобы она занимала большую часть окна, а не терялась в объёме.
 */
export class MeshViewer {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 1, 8000);
  private readonly modelGroup = new THREE.Group();
  private readonly areaGroup = new THREE.Group();
  private readonly floorGroup = new THREE.Group();
  private readonly blob: THREE.Mesh;
  private readonly material: THREE.MeshPhysicalMaterial;
  private readonly resizeObserver: ResizeObserver;
  private readonly keyLight: THREE.DirectionalLight;
  private area: [number, number, number] = [143, 90, 175];
  private mesh: THREE.Mesh | null = null;
  private modelBox: THREE.Box3 | null = null;
  private modelScale = 1;
  private resinId = 'standard';

  private azimuth = 0.58;
  private elevation = 0.56;
  private target = new THREE.Vector3(0, 80, 0);
  private uprightY = false;
  private distance = 520;
  private dragging = false;
  private dragPointer = -1;
  private lastX = 0;
  private lastY = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = env.texture;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();

    this.scene.add(new THREE.HemisphereLight(0xf0f6ff, 0x171c20, 0.38));

    const key = new THREE.DirectionalLight(0xfff4e6, 1.85);
    key.position.set(210, 320, 250);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 60;
    key.shadow.camera.far = 1200;
    key.shadow.camera.left = -420;
    key.shadow.camera.right = 420;
    key.shadow.camera.top = 420;
    key.shadow.camera.bottom = -420;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.8;
    key.shadow.radius = 4;
    key.target.position.set(0, 60, 0);
    this.scene.add(key, key.target);
    this.keyLight = key;

    const fill = new THREE.DirectionalLight(0xb7d4ff, 0.55);
    fill.position.set(-280, 140, 110);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 0.85);
    rim.position.set(-90, 210, -300);
    this.scene.add(rim);
    const accent = new THREE.PointLight(0x4ee09e, 0.28, 560, 2);
    accent.position.set(-180, 50, 160);
    this.scene.add(accent);

    // Мягкая ловушка теней под деталью — даёт ощущение веса и объёма.
    const catcher = new THREE.Mesh(
      new THREE.PlaneGeometry(1600, 1600),
      new THREE.ShadowMaterial({ color: 0x05090c, opacity: 0.42, transparent: true }),
    );
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.y = 0.02;
    catcher.receiveShadow = true;
    this.scene.add(catcher);

    this.material = new THREE.MeshPhysicalMaterial({
      color: 0xaeb6bd,
      roughness: 0.34,
      metalness: 0,
      clearcoat: 0.55,
      clearcoatRoughness: 0.28,
      sheen: 0.32,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color(0xe4ebf0),
      side: THREE.DoubleSide,
      envMapIntensity: 1.15,
    });
    this.setResin('standard');

    this.modelGroup.rotation.x = -Math.PI / 2;
    this.scene.add(this.modelGroup);

    this.blob = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, opacity: 0.34, depthWrite: false }),
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.position.y = 0.15;
    this.blob.visible = false;
    this.scene.add(this.blob);

    this.scene.add(this.floorGroup);
    this.scene.add(this.areaGroup);
    this.buildArea();

    // Взаимодействие: вращение перетаскиванием и стрелками.
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('keydown', this.onKeyDown);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement ?? canvas);
    this.resize();
  }

  /** Меняет материал модели под выбранную смолу: серая, ABS-подобная или прозрачная. */
  setResin(id: string): void {
    this.resinId = id in RESINS ? id : 'standard';
    const style = RESINS[this.resinId];
    const m = this.material;
    m.color.setHex(style.color);
    m.roughness = style.roughness;
    m.clearcoat = style.clearcoat;
    m.clearcoatRoughness = style.clearcoatRoughness;
    m.envMapIntensity = style.env;
    m.sheen = style.sheen;
    m.transparent = style.opacity < 1;
    m.opacity = style.opacity;
    m.depthWrite = style.opacity >= 1;
    m.needsUpdate = true;
    if (this.mesh) this.mesh.castShadow = style.opacity >= 1;
    this.render();
  }

  setArea(area: [number, number, number]): void {
    this.area = area;
    this.buildArea();
    this.fit();
    this.render();
  }

  private buildArea(): void {
    this.areaGroup.clear();
    this.floorGroup.clear();
    const [ax, ay, az] = this.area; // X, Y (глубина), Z (высота)
    const w = Math.max(1, ax);
    const d = Math.max(1, ay);
    const h = Math.max(1, az);

    const boxGeo = new THREE.BoxGeometry(w, h, d);
    boxGeo.translate(0, h / 2, 0);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(boxGeo),
      new THREE.LineBasicMaterial({ color: 0xa9d9c2, transparent: true, opacity: 0.5 }),
    );
    edges.renderOrder = 2;
    this.areaGroup.add(edges);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ color: 0x12302a, transparent: true, opacity: 0.24, depthWrite: false }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.02;
    floor.renderOrder = 1;
    this.floorGroup.add(floor);

    const gridSize = Math.max(w, d) * 1.85;
    const grid = new THREE.GridHelper(gridSize, 24, 0x3d7f6d, 0x2b3f3b);
    const gridMat = grid.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.32;
    grid.position.y = 0.01;
    grid.renderOrder = 0;
    this.floorGroup.add(grid);

    // Акцентные маркеры в нижних углах области печати.
    const markerGeo = new THREE.SphereGeometry(Math.max(1.4, Math.max(w, d) * 0.007), 10, 8);
    const markerMat = new THREE.MeshBasicMaterial({ color: 0x4ee09e, transparent: true, opacity: 0.9 });
    for (const sx of [-1, 1]) {
      for (const sd of [-1, 1]) {
        const dot = new THREE.Mesh(markerGeo, markerMat);
        dot.position.set((sx * w) / 2, 0.6, (sd * d) / 2);
        dot.renderOrder = 3;
        this.areaGroup.add(dot);
      }
    }
    this.areaGroup.visible = !this.modelBox;
  }

  /** vertices — сваренные вершины в координатах STL (X, Y, Z), мм. */
  setMesh(vertices: Float32Array, indices: Uint32Array, scale = 1): void {
    this.clearMesh();
    const geo = new THREE.BufferGeometry();
    // Центрируем по X/Y и ставим на пол по Z (после поворота группы Z станет верхом).
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i];
      const y = vertices[i + 1];
      const z = vertices[i + 2];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const cz = (minZ + maxZ) / 2;
    const centered = new Float32Array(vertices.length);
    for (let i = 0; i < vertices.length; i += 3) {
      centered[i] = vertices[i] - cx;
      centered[i + 1] = vertices[i + 1] - cy;
      centered[i + 2] = vertices[i + 2] - cz;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(centered, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    // Плоские модели (Z — толщина) эффектнее стоят вертикально: показываем
    // сам рисунок детали, а не ребро. Объёмные с высокой Z оставляем как есть.
    this.uprightY = maxY - minY > (maxZ - minZ) * 1.2;
    this.modelGroup.rotation.x = this.uprightY ? 0 : -Math.PI / 2;

    const mesh = new THREE.Mesh(geo, this.material);
    mesh.castShadow = RESINS[this.resinId].opacity >= 1;
    mesh.receiveShadow = true;
    this.mesh = mesh;
    this.modelGroup.add(mesh);
    this.areaGroup.visible = true;
    this.modelBox = new THREE.Box3(
      new THREE.Vector3(minX, minY, minZ),
      new THREE.Vector3(maxX, maxY, maxZ),
    );
    this.modelScale = scale;
    this.applyScale();
    this.resetView();
  }

  setScale(scale: number): void {
    this.modelScale = scale;
    this.applyScale();
    this.fit();
    this.render();
  }

  /** Масштаб показа: маленькие детали слегка увеличиваем (до 92 мм и не более 1.75×), чтобы их было видно внутри области печати; реальные габариты остаются в панели. */
  private displayScale(): number {
    if (!this.modelBox) return this.modelScale;
    const size = this.modelBox.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) * this.modelScale;
    const boost = maxDim > 0 ? Math.min(1.75, Math.max(1, 92 / maxDim)) : 1;
    return this.modelScale * boost;
  }

  private applyScale(): void {
    const s = this.displayScale();
    this.modelGroup.scale.setScalar(s);
    // Высота детали: при обычной ориентации это Z исходника (после поворота),
    // при вертикальной — Y исходника.
    if (this.modelBox) {
      const h = this.uprightY
        ? (this.modelBox.max.y - this.modelBox.min.y) * s
        : (this.modelBox.max.z - this.modelBox.min.z) * s;
      this.modelGroup.position.y = h / 2;
    }
  }

  clearMesh(): void {
    if (this.mesh) {
      this.modelGroup.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
    this.modelBox = null;
    this.areaGroup.visible = true;
  }

  resetView(): void {
    this.azimuth = 0.58;
    this.elevation = 0.56;
    this.fit();
    this.render();
  }

  private fit(): void {
    const [ax, ay, az] = this.area;
    let radius = 0.5 * Math.hypot(ax, az, ay);
    let target = new THREE.Vector3(0, az / 2, 0);

    if (this.modelBox) {
      // Показываем модель внутри области печати: кадр охватывает границы
      // рабочего объёма (куб 330×185×300) и саму деталь, чуть плотнее, чем
      // при пустом просмотре, чтобы модель не терялась.
      const s = this.displayScale();
      const mx0 = (this.modelBox.min.x - (this.modelBox.min.x + this.modelBox.max.x) / 2) * s;
      const mx1 = (this.modelBox.max.x - (this.modelBox.min.x + this.modelBox.max.x) / 2) * s;
      const my0 = (this.modelBox.min.y - (this.modelBox.min.y + this.modelBox.max.y) / 2) * s;
      const my1 = (this.modelBox.max.y - (this.modelBox.min.y + this.modelBox.max.y) / 2) * s;
      const mz0 = (this.modelBox.min.z - (this.modelBox.min.z + this.modelBox.max.z) / 2) * s;
      const mz1 = (this.modelBox.max.z - (this.modelBox.min.z + this.modelBox.max.z) / 2) * s;
      const mh = (this.modelBox.max.z - this.modelBox.min.z) * s;
      // Мировые габариты детали: при вертикальной ориентации Y — высота,
      // при обычной Z исходника становится Y после поворота на -90°.
      const wx0 = mx0;
      const wx1 = mx1;
      const wy0 = this.uprightY ? my0 + mh / 2 : mz0 + mh / 2;
      const wy1 = this.uprightY ? my1 + mh / 2 : mz1 + mh / 2;
      const wz0 = this.uprightY ? mz0 : -my1;
      const wz1 = this.uprightY ? mz1 : -my0;
      const minX = Math.min(-ax / 2, wx0);
      const maxX = Math.max(ax / 2, wx1);
      const minY = Math.min(0, wy0);
      const maxY = Math.max(az, wy1);
      const minZ = Math.min(-ay / 2, wz0);
      const maxZ = Math.max(ay / 2, wz1);
      target = new THREE.Vector3((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
      radius = 0.5 * Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 1.08;

      const footprint = Math.max(mx1 - mx0, this.uprightY ? mz1 - mz0 : my1 - my0);
      this.blob.visible = true;
      this.blob.position.set((mx0 + mx1) / 2, 0.16, this.uprightY ? (mz0 + mz1) / 2 : -(my0 + my1) / 2);
      this.blob.scale.set(footprint * 1.65, footprint * 1.65, 1);
    } else {
      this.blob.visible = false;
    }

    this.target.copy(target);
    const vFov = (this.camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * this.camera.aspect);
    this.distance = (radius / Math.sin(Math.min(vFov, hFov) / 2)) * 0.93;
    // Тень ключевого света следует за моделью/центром сцены.
    this.keyLight.target.position.copy(target);
    this.keyLight.target.updateMatrixWorld();
  }

  private updateCamera(): void {
    const el = this.elevation;
    const az = this.azimuth;
    this.camera.position.set(
      this.target.x + this.distance * Math.cos(el) * Math.sin(az),
      this.target.y + this.distance * Math.sin(el),
      this.target.z + this.distance * Math.cos(el) * Math.cos(az),
    );
    this.camera.lookAt(this.target);
  }

  private render(): void {
    if (this.disposed) return;
    this.updateCamera();
    this.renderer.render(this.scene, this.camera);
  }

  private resize(): void {
    const host = this.canvas.parentElement;
    if (!host) return;
    const w = Math.max(1, Math.round(host.clientWidth));
    const h = Math.max(1, Math.round(host.clientHeight));
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fit();
    this.render();
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    this.dragging = true;
    this.dragPointer = event.pointerId;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.dragging || event.pointerId !== this.dragPointer) return;
    const dx = event.clientX - this.lastX;
    const dy = event.clientY - this.lastY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.azimuth -= dx * 0.0085;
    this.elevation = Math.min(1.35, Math.max(0.04, this.elevation + dy * 0.006));
    this.render();
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.dragPointer) return;
    this.dragging = false;
    this.dragPointer = -1;
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const step = 0.16;
    let handled = true;
    if (event.key === 'ArrowLeft') this.azimuth += step;
    else if (event.key === 'ArrowRight') this.azimuth -= step;
    else if (event.key === 'ArrowUp') this.elevation = Math.min(1.35, this.elevation + step * 0.7);
    else if (event.key === 'ArrowDown') this.elevation = Math.max(0.04, this.elevation - step * 0.7);
    else if (event.key === 'Home' || event.key === '0') {
      this.resetView();
      return;
    } else handled = false;
    if (handled) {
      event.preventDefault();
      this.render();
    }
  };

  dispose(): void {
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('keydown', this.onKeyDown);
    this.clearMesh();
    this.renderer.dispose();
  }
}
