import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { fmt } from '../lib/config';
import { createCatFigurine } from './models/cat';
import { ACCENT_PALETTE, type AccentPalette } from '../modules/accent';

export type PrinterState = {
  /** 0..1 — высота платформы и степень «напечатанности» печатной копии. */
  progress: number;
  /** Видна ли печатающаяся копия под платформой. */
  printVisible: boolean;
  /** Видна ли готовая модель (в полёте или на подиуме). */
  parkedVisible: boolean;
  /** 0 — модель только что на платформе, 1 — стоит на подиуме. */
  parkedT: number;
  /** Прозрачность готовой модели (плавное исчезновение перед новым циклом). */
  parkedOpacity: number;
  /** Дополнительный поворот готовой модели на подиуме, радианы. */
  spin: number;
  /** 0 — УФ-колпак закрыт, 1 — поднят (открыт) на петлях, как у реального принтера. */
  hoodOpen: number;
  /** 0..1 — яркость постоянного УФ-свечения во время печати. */
  uvOn: number;
  /** 0..1 — вокруг готовой модели поднимаются стенки коробки. */
  packRise: number;
  /** 0..1 — крышка коробки закрывается и заклеивается скотчем. */
  packLid: number;
  /** 0..1 — упакованная коробка уезжает вправо за пределы сцены. */
  packMove: number;
}

export interface PrinterSceneOptions {
  canvas: HTMLCanvasElement;
  totalLayers: number;
  layerHeightMm: number;
  modelHeightMm: number;
  reducedMotion: boolean;
  /** Необязательная GLB-модель (до 2 МБ) вместо демо-фигурки. */
  modelUrl?: string;
  /**
   * Доворот готовой модели вокруг Y при перелёте на подиум, радианы.
   * Для моделей, у которых рельеф смотрит в −Z (к зрителю при печати):
   * π — модель переворачивается «блинчиком» и встаёт лицом к камере.
   */
  modelYaw?: number;
  /** Акцентная палитра (по умолчанию — зелёная, как кожух принтера). */
  accent?: AccentPalette;
}

const UV = 0x6a3bff;

/* ---------- Размеры сцены (условные единицы, 1 ед. ≈ 3–4 см) ---------- */

const BASE_W = 8.7;
const BASE_D = 5.9;
const BASE_BOTTOM = 0.12;
const BASE_H = 1.22;
const BASE_TOP = BASE_BOTTOM + BASE_H; // 1.34
const HOOD_H = 8.86;
const HOOD_W = 8.52;
const HOOD_D = 5.72;

const VAT_Z = 0.42;
const VAT_W = 6.9;
const VAT_D = 3.9;
const VAT_BOTTOM = BASE_TOP + 0.06;
const VAT_H = 0.72;
const VAT_TOP = VAT_BOTTOM + VAT_H;
const RESIN_Y = 1.985;
const CLIP_Y = RESIN_Y - 0.005;

const PLATE_Z = 0.4;
const PLATE_W = 5.6;
const PLATE_D = 3.16;
const PLATE_H = 0.2;
/** Визуальная высота модели в сцене (60 мм по подписи). */
const MODEL_UNITS = 4.8;

const PED_X = 6.45;
const PED_Z = 1.1;
const PED_H = 0.34;
const PARK_ROT = 0.5;
/** Угол подъёма УФ-колпака на задних петлях, радианы. */
const HOOD_OPEN_ANGLE = 0.6;

/* ---------- Коробка для готового изделия (подогнана под медальон 3,1 × 3,4 × 0,7) ---------- */
const BOX_W = 3.45;
const BOX_D = 3.45;
const BOX_H = 3.85;
const BOX_WALL = 0.09;
/** Наибольшая диагональ готовой модели в плане (XZ): с любым поворотом вокруг Y входит в коробку. */
const PARKED_FIT = BOX_D - BOX_WALL * 2 - 0.08;

/**
 * Точки, которые камера обязана вписать в кадр: принтер с колпаком, подиум,
 * коробка и видимая часть контактных теней. Кадр не обрезает сцену по краям —
 * канвас прозрачный и растворяется в фоне страницы (бесшовный герой).
 */
function framingPoints(): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pts.push(new THREE.Vector3(4.42 * sx, 0.02, 3.0 * sz));
      pts.push(new THREE.Vector3(4.36 * sx, 10.42, 0.42 + 2.9 * sz));
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    pts.push(new THREE.Vector3(PED_X + Math.cos(a) * 1.68, 0, PED_Z + Math.sin(a) * 1.68));
    pts.push(new THREE.Vector3(PED_X + Math.cos(a) * 1.82, PED_H + 0.02, PED_Z + Math.sin(a) * 1.82));
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pts.push(new THREE.Vector3(PED_X + (BOX_W / 2 + 0.04) * sx, PED_H + BOX_H + 0.18, PED_Z + (BOX_D / 2 + 0.04) * sz));
    }
  }
  const soft = 0.6;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    pts.push(new THREE.Vector3(0.35 + Math.cos(a) * 7.25 * soft, 0.01, 0.3 + Math.sin(a) * 5.25 * soft));
    pts.push(new THREE.Vector3(PED_X + 0.15 + Math.cos(a) * 2.6 * soft, 0.012, PED_Z + 0.1 + Math.sin(a) * 2.6 * soft));
  }
  return pts;
}

function radialTexture(inner: string, outer: string, size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function plateGridTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 288, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 512, 288);
    g.addColorStop(0, '#3a4148');
    g.addColorStop(0.5, '#31383f');
    g.addColorStop(1, '#3d444b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 288);
    // Лазерная насечка-сетка отверстий, как на платформе Phrozen.
    for (let row = 0; row < 16; row++) {
      for (let col = 0; col < 30; col++) {
        const x = 18 + col * 16.4 + (row % 2 ? 8.2 : 0);
        const y = 18 + row * 16.4;
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(12, 15, 18, 0.72)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x - 0.6, y - 0.6, 1.0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(190, 200, 208, 0.22)';
        ctx.fill();
      }
    }
    // Рамка по краю.
    ctx.strokeStyle = 'rgba(200, 210, 218, 0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, 502, 278);
  });
}

function hoodLogoTexture(): THREE.CanvasTexture {
  return canvasTexture(640, 160, (ctx) => {
    ctx.clearRect(0, 0, 640, 160);
    ctx.fillStyle = 'rgba(248, 255, 251, 0.94)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 108px "Golos Text", "Segoe UI", Arial, sans-serif';
    ctx.fillText('phrozen', 320, 84);
  });
}

function badgeTexture(): THREE.CanvasTexture {
  return canvasTexture(280, 176, (ctx) => {
    ctx.clearRect(0, 0, 280, 176);
    ctx.fillStyle = 'rgba(244, 246, 248, 0.94)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '800 40px "Golos Text", "Segoe UI", Arial, sans-serif';
    ctx.fillText('SONIC', 12, 30);
    ctx.fillText('MEGA', 12, 74);
    ctx.strokeStyle = 'rgba(244, 246, 248, 0.94)';
    ctx.lineWidth = 4;
    const r = 8;
    const x = 10;
    const y = 104;
    const w = 128;
    const h = 56;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.stroke();
    ctx.font = '800 38px "Golos Text", "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('8K S', x + w / 2, y + h / 2 + 2);
  });
}

function packageLabelTexture(accent: string): THREE.CanvasTexture {
  return canvasTexture(256, 160, (ctx) => {
    ctx.fillStyle = '#f6f3ea';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = accent;
    ctx.fillRect(18, 18, 26, 26);
    ctx.fillStyle = '#2a2e32';
    ctx.fillRect(56, 19, 124, 10);
    ctx.fillRect(56, 37, 82, 8);
    ctx.fillStyle = '#8a9197';
    ctx.fillRect(18, 64, 220, 3);
    ctx.fillStyle = '#1b1f22';
    let x = 18;
    for (const [i, w] of [4, 2, 7, 3, 2, 5, 2, 8, 3, 2, 6, 3, 4, 2, 7].entries()) {
      ctx.fillRect(x, 86, w, 46);
      x += w + (i % 2 ? 4 : 3);
    }
    ctx.fillStyle = '#6a7178';
    ctx.fillRect(18, 144, 96, 5);
  });
}

export class PrinterScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(23, 1, 0.1, 260);
  private readonly opts: PrinterSceneOptions;
  private readonly clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -CLIP_Y);

  private readonly zStage = new THREE.Group();
  private readonly printPivot = new THREE.Group();
  private readonly parkedWrap = new THREE.Group();
  private readonly parkedInner = new THREE.Group();
  private readonly hood = new THREE.Group();
  private readonly boxGroup = new THREE.Group();
  private readonly boxRiseParts: THREE.Mesh[] = [];
  private readonly lidLeft = new THREE.Group();
  private readonly lidRight = new THREE.Group();
  private readonly tapeTop: THREE.Mesh;
  private readonly tapeFront: THREE.Mesh;
  private readonly boxLabel: THREE.Mesh;
  private readonly printHolder = new THREE.Group();
  private readonly parkedHolder = new THREE.Group();
  private readonly printMat: THREE.MeshPhysicalMaterial;
  private readonly parkedMat: THREE.MeshPhysicalMaterial;

  private readonly uvLight: THREE.PointLight;
  private readonly uvSurfaceGlow: THREE.Mesh;
  private readonly uvGlowFront: THREE.Mesh;
  private readonly uvLampMat: THREE.MeshBasicMaterial;
  private readonly screenCanvas: HTMLCanvasElement;
  private readonly screenCtx: CanvasRenderingContext2D;
  private readonly screenTex: THREE.CanvasTexture;
  private readonly resizeObserver: ResizeObserver;

  /** Высота загруженной модели в единицах сцены (по умолчанию MODEL_UNITS). */
  private modelUnits = MODEL_UNITS;
  private readonly modelYaw: number;

  private state: PrinterState = {
    progress: 0,
    printVisible: true,
    parkedVisible: false,
    parkedT: 0,
    parkedOpacity: 1,
    spin: 0,
    hoodOpen: 0,
    uvOn: 0,
    packRise: 0,
    packLid: 0,
    packMove: 0,
  };
  private width = 1;
  private height = 1;
  private disposed = false;
  private lastScreenKey = '';

  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly accentFrame: THREE.MeshPhysicalMaterial;
  private readonly hoodMat: THREE.MeshPhysicalMaterial;
  private readonly frontPaneMat: THREE.MeshPhysicalMaterial;
  private readonly tapeMat: THREE.MeshStandardMaterial;
  private readonly boxLabelMat: THREE.MeshBasicMaterial;
  private accentHex: string;
  private accentBrightHex: string;

  constructor(options: PrinterSceneOptions) {
    this.opts = options;
    this.modelYaw = options.modelYaw ?? 0;
    const accent = options.accent ?? ACCENT_PALETTE;
    this.accentHex = accent.base;
    this.accentBrightHex = accent.bright;
    const canvas = options.canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    this.renderer.localClippingEnabled = true;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = env.texture;
    this.scene.environmentIntensity = 0.62;
    pmrem.dispose();

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8d949b, 0.6));

    const key = new THREE.DirectionalLight(0xfff5ea, 2.3);
    key.position.set(-7, 13, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 7;
    key.shadow.blurSamples = 16;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.035;
    key.shadow.camera.left = -10;
    key.shadow.camera.right = 10;
    key.shadow.camera.top = 13;
    key.shadow.camera.bottom = -4;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 42;
    key.target.position.set(1.2, 4.4, 0);
    this.scene.add(key);
    this.scene.add(key.target);

    const fill = new THREE.DirectionalLight(0xdfe9f5, 0.8);
    fill.position.set(9, 5, 8);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffffff, 1.15);
    rim.position.set(3, 8, -9);
    this.scene.add(rim);

    /* ---------- Материалы ---------- */

    this.printMat = new THREE.MeshPhysicalMaterial({
      color: 0x7d868d,
      roughness: 0.31,
      metalness: 0,
      clearcoat: 0.52,
      clearcoatRoughness: 0.22,
      sheen: 0.24,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0xb3bac0),
      envMapIntensity: 0.72,
      clippingPlanes: [this.clipPlane],
      clipShadows: true,
    });

    this.parkedMat = new THREE.MeshPhysicalMaterial({
      color: 0x7d868d,
      roughness: 0.31,
      metalness: 0,
      clearcoat: 0.52,
      clearcoatRoughness: 0.22,
      sheen: 0.24,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0xb3bac0),
      envMapIntensity: 0.72,
      transparent: true,
      opacity: 1,
    });

    const darkBody = new THREE.MeshPhysicalMaterial({
      color: 0x252a2f,
      roughness: 0.48,
      metalness: 0.32,
      clearcoat: 0.28,
      clearcoatRoughness: 0.46,
      envMapIntensity: 0.95,
    });
    const darkTop = new THREE.MeshPhysicalMaterial({
      color: 0x2d3339,
      roughness: 0.42,
      metalness: 0.4,
      clearcoat: 0.3,
      clearcoatRoughness: 0.4,
      envMapIntensity: 1.0,
    });
    const darkTrim = new THREE.MeshStandardMaterial({
      color: 0x14181b,
      roughness: 0.46,
      metalness: 0.55,
      envMapIntensity: 0.9,
    });
    const anodized = new THREE.MeshStandardMaterial({
      color: 0x1d2226,
      roughness: 0.36,
      metalness: 0.78,
      envMapIntensity: 1.0,
    });
    const columnFace = new THREE.MeshStandardMaterial({
      color: 0x2b3137,
      roughness: 0.4,
      metalness: 0.7,
      envMapIntensity: 1.0,
    });
    const steel = new THREE.MeshStandardMaterial({
      color: 0xd2d7db,
      roughness: 0.2,
      metalness: 1.0,
      envMapIntensity: 1.25,
    });
    const screwMat = new THREE.MeshStandardMaterial({
      color: 0x9aa2a9,
      roughness: 0.32,
      metalness: 0.95,
      envMapIntensity: 1.1,
    });
    const amberMat = new THREE.MeshStandardMaterial({
      color: accent.base,
      roughness: 0.38,
      metalness: 0.15,
      emissive: accent.base,
      emissiveIntensity: 0.18,
    });
    this.accentMat = amberMat;
    const amberFrame = new THREE.MeshPhysicalMaterial({
      color: accent.frame,
      roughness: 0.42,
      metalness: 0.18,
      clearcoat: 0.5,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.85,
    });
    this.accentFrame = amberFrame;
    const hoodMat = new THREE.MeshPhysicalMaterial({
      color: accent.hoodTint,
      roughness: 0.07,
      metalness: 0,
      transmission: 1,
      thickness: 1.15,
      ior: 1.46,
      attenuationColor: new THREE.Color(accent.hood),
      attenuationDistance: 1.9,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 0.75,
      specularIntensity: 0.9,
      depthWrite: false,
    });
    this.hoodMat = hoodMat;
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xeef4f8,
      roughness: 0.05,
      metalness: 0,
      transparent: true,
      opacity: 0.2,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      side: THREE.DoubleSide,
      depthWrite: false,
      envMapIntensity: 1.2,
    });
    const resinLiquid = new THREE.MeshPhysicalMaterial({
      color: 0x8e989f,
      roughness: 0.12,
      metalness: 0,
      transparent: true,
      opacity: 0.46,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      depthWrite: false,
      envMapIntensity: 1.1,
    });
    const resinSurface = new THREE.MeshPhysicalMaterial({
      color: 0xb0b8be,
      roughness: 0.05,
      metalness: 0.05,
      transparent: true,
      opacity: 0.82,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.35,
    });
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0xcdd0d4,
      roughness: 0.82,
      metalness: 0,
      envMapIntensity: 0.6,
    });

    const addMesh = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x = 0,
      y = 0,
      z = 0,
      shadows: 'both' | 'cast' | 'none' = 'both',
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = shadows !== 'none';
      mesh.receiveShadow = shadows === 'both';
      parent.add(mesh);
      return mesh;
    };

    /* ---------- Контактные тени на «полу» ---------- */

    const shadowTex = radialTexture('rgba(24,28,32,0.52)', 'rgba(24,28,32,0)');
    const machineShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(14.5, 10.5),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.62 }),
    );
    machineShadow.rotation.x = -Math.PI / 2;
    machineShadow.position.set(0.35, 0.01, 0.3);
    machineShadow.renderOrder = -2;
    this.scene.add(machineShadow);

    const pedShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 5.2),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.5 }),
    );
    pedShadow.rotation.x = -Math.PI / 2;
    pedShadow.position.set(PED_X + 0.15, 0.012, PED_Z + 0.1);
    pedShadow.renderOrder = -2;
    this.scene.add(pedShadow);

    /* ---------- Корпус: база, экран, шильдик, порт ---------- */

    const base = addMesh(
      this.scene,
      new RoundedBoxGeometry(BASE_W, BASE_H, BASE_D, 5, 0.24),
      darkBody,
      0,
      BASE_BOTTOM + BASE_H / 2,
      0,
    );
    base.name = 'base';

    addMesh(
      this.scene,
      new RoundedBoxGeometry(BASE_W - 0.16, 0.07, BASE_D - 0.16, 3, 0.2),
      darkTop,
      0,
      BASE_TOP + 0.005,
      0,
      'cast',
    );
    addMesh(
      this.scene,
      new RoundedBoxGeometry(BASE_W - 0.14, 0.12, BASE_D - 0.14, 3, 0.1),
      darkTrim,
      0,
      BASE_BOTTOM + 0.1,
      0,
      'cast',
    );

    for (const [fx, fz] of [
      [-3.72, 2.28],
      [3.72, 2.28],
      [-3.72, -2.28],
      [3.72, -2.28],
    ] as [number, number][]) {
      addMesh(this.scene, new THREE.CylinderGeometry(0.3, 0.34, 0.16, 24), darkTrim, fx, 0.08, fz, 'cast');
    }

    const FRONT_Z = BASE_D / 2; // 2.95

    // Экран 3.5" с интерфейсом печати.
    addMesh(this.scene, new RoundedBoxGeometry(2.95, 0.86, 0.06, 2, 0.05), darkTrim, -0.35, 0.84, FRONT_Z + 0.012, 'none');
    this.screenCanvas = document.createElement('canvas');
    this.screenCanvas.width = 640;
    this.screenCanvas.height = 168;
    this.screenCtx = this.screenCanvas.getContext('2d')!;
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    this.screenTex.anisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.74, 0.72),
      new THREE.MeshBasicMaterial({ map: this.screenTex, toneMapped: false }),
    );
    screen.position.set(-0.35, 0.84, FRONT_Z + 0.046);
    this.scene.add(screen);

    // USB-порт и кнопка питания.
    addMesh(this.scene, new RoundedBoxGeometry(0.34, 0.15, 0.05, 2, 0.02), darkTrim, -2.85, 0.9, FRONT_Z + 0.008, 'none');
    addMesh(this.scene, new THREE.BoxGeometry(0.23, 0.055, 0.03), screwMat, -2.85, 0.9, FRONT_Z + 0.034, 'none');
    const pwr = addMesh(this.scene, new THREE.CylinderGeometry(0.115, 0.115, 0.05, 28), screwMat, -3.5, 0.88, FRONT_Z + 0.02, 'none');
    pwr.rotation.x = Math.PI / 2;
    addMesh(this.scene, new THREE.SphereGeometry(0.04, 16, 12), amberMat, -3.5, 0.88, FRONT_Z + 0.052, 'none');

    // Шильдик Sonic Mega 8K S.
    const badge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.58),
      new THREE.MeshBasicMaterial({ map: badgeTexture(), transparent: true, toneMapped: false, depthWrite: false }),
    );
    badge.position.set(3.22, 0.86, FRONT_Z + 0.014);
    this.scene.add(badge);

    /* ---------- Колонна Z с рельсами и винтом ---------- */

    const COL_Z = -2.28;
    addMesh(this.scene, new RoundedBoxGeometry(1.52, 8.5, 0.74, 4, 0.12), anodized, 0, BASE_TOP + 4.25, COL_Z, 'both');
    addMesh(this.scene, new RoundedBoxGeometry(1.14, 8.1, 0.08, 3, 0.04), columnFace, 0, BASE_TOP + 4.22, COL_Z + 0.4, 'both');
    addMesh(this.scene, new RoundedBoxGeometry(2.0, 0.46, 1.05, 3, 0.08), darkTrim, 0, BASE_TOP + 0.24, COL_Z + 0.03, 'both');
    addMesh(this.scene, new RoundedBoxGeometry(1.82, 0.62, 1.08, 4, 0.14), darkTop, 0, 9.78, COL_Z + 0.08, 'both');
    addMesh(this.scene, new THREE.CylinderGeometry(0.2, 0.2, 0.1, 28), screwMat, 0.52, 10.11, COL_Z + 0.08, 'none');

    // Два полированных рельса.
    for (const side of [-1, 1]) {
      addMesh(this.scene, new THREE.CylinderGeometry(0.085, 0.085, 8.25, 20), steel, side * 0.45, 5.42, COL_Z + 0.44, 'cast');
      addMesh(this.scene, new THREE.CylinderGeometry(0.14, 0.14, 0.16, 20), darkTrim, side * 0.45, 1.45, COL_Z + 0.44, 'cast');
    }
    // Шарико-винтовая передача: стержень и витки резьбы.
    addMesh(this.scene, new THREE.CylinderGeometry(0.07, 0.07, 8.2, 16), steel, 0, 5.42, COL_Z + 0.47, 'cast');
    {
      const pts: THREE.Vector3[] = [];
      const turns = 46;
      const pitch = 0.178;
      const y0 = 1.42;
      for (let i = 0; i <= turns * 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const y = y0 + (i / (turns * 14)) * turns * pitch;
        pts.push(new THREE.Vector3(Math.cos(a) * 0.108, y, COL_Z + 0.47 + Math.sin(a) * 0.108));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      addMesh(this.scene, new THREE.TubeGeometry(curve, turns * 14, 0.032, 6, false), steel, 0, 0, 0, 'cast');
    }

    /* ---------- Ванна, смола, УФ-лампа ---------- */

    addMesh(this.scene, new RoundedBoxGeometry(7.06, 0.1, 4.06, 3, 0.04), anodized, 0, BASE_TOP + 0.05, VAT_Z, 'both');

    // Стеклянные стенки ванны.
    const wallY = VAT_BOTTOM + VAT_H / 2;
    for (const z of [VAT_Z + VAT_D / 2 - 0.03, VAT_Z - VAT_D / 2 + 0.03]) {
      const wall = addMesh(this.scene, new THREE.BoxGeometry(VAT_W, VAT_H, 0.06), glassMat, 0, wallY, z, 'none');
      wall.renderOrder = 4;
    }
    for (const x of [VAT_W / 2 - 0.03, -VAT_W / 2 + 0.03]) {
      const wall = addMesh(this.scene, new THREE.BoxGeometry(0.06, VAT_H, VAT_D), glassMat, x, wallY, VAT_Z, 'none');
      wall.renderOrder = 4;
    }

    // Смола и её блестящая поверхность.
    const liquid = addMesh(this.scene, new THREE.BoxGeometry(VAT_W - 0.16, 0.56, VAT_D - 0.16), resinLiquid, 0, 1.7, VAT_Z, 'none');
    liquid.renderOrder = 2;
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(VAT_W - 0.2, VAT_D - 0.2), resinSurface);
    surface.rotation.x = -Math.PI / 2;
    surface.position.set(0, RESIN_Y, VAT_Z);
    surface.renderOrder = 3;
    this.scene.add(surface);

    // Рамка ванны и винты-барашки.
    for (const z of [VAT_Z + VAT_D / 2 + 0.02, VAT_Z - VAT_D / 2 - 0.02]) {
      addMesh(this.scene, new RoundedBoxGeometry(VAT_W + 0.18, 0.1, 0.15, 2, 0.035), anodized, 0, VAT_TOP + 0.02, z, 'both');
    }
    for (const x of [VAT_W / 2 + 0.02, -VAT_W / 2 - 0.02]) {
      addMesh(this.scene, new RoundedBoxGeometry(0.15, 0.1, VAT_D + 0.04, 2, 0.035), anodized, x, VAT_TOP + 0.02, VAT_Z, 'both');
    }
    for (const [sx, sz] of [
      [-3.12, 1.68],
      [3.12, 1.68],
      [-3.12, -0.84],
      [3.12, -0.84],
    ] as [number, number][]) {
      const zz = VAT_Z + sz;
      addMesh(this.scene, new RoundedBoxGeometry(0.24, 0.13, 0.24, 2, 0.04), darkTrim, sx, VAT_TOP + 0.04, zz, 'cast');
      addMesh(this.scene, new THREE.CylinderGeometry(0.145, 0.145, 0.2, 28), screwMat, sx, VAT_TOP + 0.2, zz, 'cast');
      addMesh(this.scene, new THREE.BoxGeometry(0.3, 0.045, 0.055), darkTrim, sx, VAT_TOP + 0.305, zz, 'none');
    }
    // Ручка ванны спереди.
    addMesh(this.scene, new RoundedBoxGeometry(1.25, 0.1, 0.28, 2, 0.04), anodized, 0, VAT_TOP + 0.06, VAT_Z + VAT_D / 2 + 0.12, 'cast');

    // УФ-лампа: панель на крышке базы перед ванной, видна спереди и сверху.
    addMesh(this.scene, new RoundedBoxGeometry(6.0, 0.17, 0.3, 3, 0.05), darkTrim, 0, BASE_TOP + 0.085, 2.64, 'none');
    this.uvLampMat = new THREE.MeshBasicMaterial({ color: 0x1c1530, toneMapped: false });
    addMesh(this.scene, new THREE.BoxGeometry(5.55, 0.075, 0.035), this.uvLampMat, 0, BASE_TOP + 0.095, 2.795, 'none');

    // Постоянное УФ-свечение: поверхность смолы, передняя подсветка и точечный свет.
    const glowTex = radialTexture('rgba(150,118,255,0.95)', 'rgba(106,59,255,0)');
    const uvMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.uvSurfaceGlow = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 4.4), uvMat);
    this.uvSurfaceGlow.rotation.x = -Math.PI / 2;
    this.uvSurfaceGlow.position.set(0, RESIN_Y + 0.012, VAT_Z);
    this.uvSurfaceGlow.renderOrder = 6;
    this.scene.add(this.uvSurfaceGlow);

    const frontGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 3.2),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    frontGlow.position.set(0, BASE_TOP + 0.24, 2.81);
    frontGlow.renderOrder = 6;
    this.uvGlowFront = frontGlow;
    this.scene.add(frontGlow);

    this.uvLight = new THREE.PointLight(UV, 0, 9, 2);
    this.uvLight.position.set(0, 1.65, 0.9);
    this.scene.add(this.uvLight);

    /* ---------- Платформа на Z-каретке ---------- */

    this.scene.add(this.zStage);

    // Платформа.
    addMesh(this.zStage, new RoundedBoxGeometry(PLATE_W, PLATE_H, PLATE_D, 3, 0.055), anodized, 0, PLATE_H / 2, PLATE_Z, 'both');
    const gridTop = new THREE.Mesh(
      new THREE.PlaneGeometry(PLATE_W - 0.14, PLATE_D - 0.14),
      new THREE.MeshStandardMaterial({ map: plateGridTexture(), roughness: 0.5, metalness: 0.72, envMapIntensity: 0.95 }),
    );
    gridTop.rotation.x = -Math.PI / 2;
    gridTop.position.set(0, PLATE_H + 0.004, PLATE_Z);
    gridTop.receiveShadow = true;
    this.zStage.add(gridTop);
    // Передний бортик платформы.
    addMesh(this.zStage, new RoundedBoxGeometry(1.9, 0.12, 0.16, 2, 0.05), darkTrim, 0, 0.14, PLATE_Z + PLATE_D / 2 + 0.02, 'cast');
    // Прижимные винты платформы.
    for (const side of [-1, 1]) {
      addMesh(this.zStage, new RoundedBoxGeometry(0.42, 0.2, 0.5, 2, 0.06), darkTrim, side * 0.62, 0.3, PLATE_Z - 1.28, 'cast');
      addMesh(this.zStage, new THREE.CylinderGeometry(0.15, 0.15, 0.2, 24), screwMat, side * 0.62, 0.47, PLATE_Z - 1.28, 'cast');
      addMesh(this.zStage, new THREE.BoxGeometry(0.28, 0.05, 0.06), darkTrim, side * 0.62, 0.58, PLATE_Z - 1.28, 'none');
    }

    // Балка-держатель от каретки к платформе.
    addMesh(this.zStage, new RoundedBoxGeometry(1.05, 0.26, 2.3, 4, 0.09), anodized, 0, 0.62, -0.62, 'both');
    addMesh(this.zStage, new RoundedBoxGeometry(1.3, 0.2, 0.5, 3, 0.07), columnFace, 0, 0.3, PLATE_Z - 1.38, 'cast');
    addMesh(this.zStage, new RoundedBoxGeometry(0.78, 0.06, 1.45, 2, 0.03), darkTop, 0, 0.765, -0.72, 'cast');

    // Каретка на колонне.
    addMesh(this.zStage, new RoundedBoxGeometry(2.16, 1.12, 0.74, 4, 0.13), darkTop, 0, 0.62, -1.7, 'both');
    addMesh(this.zStage, new RoundedBoxGeometry(0.5, 0.9, 0.2, 3, 0.06), darkTrim, 0.45 * 0 + 0.45, 0.62, -1.26, 'cast');
    addMesh(this.zStage, new RoundedBoxGeometry(0.5, 0.9, 0.2, 3, 0.06), darkTrim, -0.45, 0.62, -1.26, 'cast');
    for (const sx of [-0.82, 0.82]) {
      for (const sy of [0.32, 0.92]) {
        const bolt = addMesh(this.zStage, new THREE.CylinderGeometry(0.055, 0.055, 0.08, 16), screwMat, sx, sy, -1.3, 'none');
        bolt.rotation.x = Math.PI / 2;
      }
    }
    // Шток поршня/винта над кареткой (декоративный кожух).
    addMesh(this.zStage, new THREE.CylinderGeometry(0.22, 0.22, 0.34, 28), anodized, 0, 1.32, -1.68, 'cast');

    // Печатающаяся копия: вверх ногами под платформой, отсекается по уровню смолы.
    this.printPivot.position.set(0, -0.015, PLATE_Z);
    this.printPivot.rotation.x = Math.PI;
    this.printPivot.add(this.printHolder);
    this.zStage.add(this.printPivot);

    /* ---------- Готовая модель на подиуме ---------- */

    this.parkedWrap.add(this.parkedInner);
    this.parkedInner.add(this.parkedHolder);
    this.parkedWrap.visible = false;
    this.scene.add(this.parkedWrap);

    const pedGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(1.42, 0),
        new THREE.Vector2(1.62, 0.06),
        new THREE.Vector2(1.66, 0.27),
        new THREE.Vector2(1.58, 0.34),
        new THREE.Vector2(0, 0.34),
      ],
      72,
    );
    addMesh(this.scene, pedGeo, pedestalMat, PED_X, 0, PED_Z, 'cast');
    const pedRing = addMesh(this.scene, new THREE.TorusGeometry(1.585, 0.028, 10, 72), darkTrim, PED_X, PED_H - 0.045, PED_Z, 'none');
    pedRing.rotation.x = Math.PI / 2;

    /* ---------- Упаковка готовой модели: коробка, крышка, скотч ---------- */

    const cardMat = new THREE.MeshStandardMaterial({
      color: 0xb17c48,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.55,
    });
    const cardInnerMat = new THREE.MeshStandardMaterial({
      color: 0x966638,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.45,
    });
    const foamMat = new THREE.MeshStandardMaterial({
      color: 0x2b3035,
      roughness: 0.95,
      metalness: 0,
      envMapIntensity: 0.3,
    });
    const tapeMat = new THREE.MeshStandardMaterial({
      color: accent.tape,
      roughness: 0.38,
      metalness: 0.05,
      emissive: accent.base,
      emissiveIntensity: 0.18,
      envMapIntensity: 0.6,
    });
    this.tapeMat = tapeMat;

    this.scene.add(this.boxGroup);
    this.boxGroup.position.set(PED_X, PED_H, PED_Z);
    this.boxGroup.visible = false;

    const boxPart = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rise = true): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.boxGroup.add(mesh);
      if (rise) this.boxRiseParts.push(mesh);
      return mesh;
    };

    // Дно коробки.
    const bottomGeo = new THREE.BoxGeometry(BOX_W, 0.11, BOX_D);
    bottomGeo.translate(0, 0.055, 0);
    boxPart(bottomGeo, cardInnerMat);

    // Тёмный ложемент внутри.
    const foamGeo = new THREE.BoxGeometry(BOX_W - 0.26, 0.62, BOX_D - 0.26);
    foamGeo.translate(0, 0.1 + 0.31, 0);
    boxPart(foamGeo, foamMat);

    // Стенки коробки (растут вверх из основания).
    const frontGeo = new THREE.BoxGeometry(BOX_W, BOX_H, BOX_WALL);
    frontGeo.translate(0, BOX_H / 2, 0);
    boxPart(frontGeo, cardMat, 0, 0, BOX_D / 2 - BOX_WALL / 2);
    boxPart(frontGeo, cardMat, 0, 0, -BOX_D / 2 + BOX_WALL / 2);
    const sideGeo = new THREE.BoxGeometry(BOX_WALL, BOX_H, BOX_D - BOX_WALL * 2 + 0.002);
    sideGeo.translate(0, BOX_H / 2, 0);
    boxPart(sideGeo, cardMat, -BOX_W / 2 + BOX_WALL / 2, 0, 0);
    boxPart(sideGeo, cardMat, BOX_W / 2 - BOX_WALL / 2, 0, 0);

    // Крышка из двух створок на петлях у верхних рёбер.
    const lidGeoL = new THREE.BoxGeometry(BOX_W / 2 - 0.01, 0.07, BOX_D);
    lidGeoL.translate(BOX_W / 4, 0.035, 0);
    const lidGeoR = new THREE.BoxGeometry(BOX_W / 2 - 0.01, 0.07, BOX_D);
    lidGeoR.translate(-BOX_W / 4, 0.035, 0);
    const lidL = new THREE.Mesh(lidGeoL, cardMat);
    lidL.castShadow = true;
    lidL.receiveShadow = true;
    const lidR = new THREE.Mesh(lidGeoR, cardMat);
    lidR.castShadow = true;
    lidR.receiveShadow = true;
    this.lidLeft.position.set(-BOX_W / 2 + 0.005, BOX_H, 0);
    this.lidRight.position.set(BOX_W / 2 - 0.005, BOX_H, 0);
    this.lidLeft.add(lidL);
    this.lidRight.add(lidR);
    this.lidLeft.visible = false;
    this.lidRight.visible = false;
    this.boxGroup.add(this.lidLeft, this.lidRight);

    // Скотч: полоса по крышке и спуск по передней стенке.
    this.tapeTop = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.026, BOX_D + 0.03), tapeMat);
    this.tapeTop.position.set(0, BOX_H + 0.092, 0);
    this.tapeTop.visible = false;
    this.boxGroup.add(this.tapeTop);
    const tapeFrontGeo = new THREE.BoxGeometry(0.48, 0.98, 0.024);
    tapeFrontGeo.translate(0, -0.49, 0);
    this.tapeFront = new THREE.Mesh(tapeFrontGeo, tapeMat);
    this.tapeFront.position.set(0, BOX_H + 0.04, BOX_D / 2 + 0.014);
    this.tapeFront.visible = false;
    this.boxGroup.add(this.tapeFront);

    // Наклейка на передней стенке.
    this.boxLabelMat = new THREE.MeshBasicMaterial({ map: packageLabelTexture(this.accentHex), toneMapped: false });
    this.boxLabel = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.62), this.boxLabelMat);
    this.boxLabel.position.set(-0.62, 1.62, BOX_D / 2 + 0.006);
    this.boxLabel.visible = false;
    this.boxGroup.add(this.boxLabel);

    // Демо-фигурка «Кот-хранитель» — только если не задана своя GLB-модель.
    if (this.opts.modelUrl) {
      void this.loadCustomModel(this.opts.modelUrl);
    } else {
      this.buildDemoModel();
    }

    /* ---------- Прозрачный УФ-колпак на петлях ---------- */

    // Колпак: задняя стенка, бока и верх — насыщенный янтарный акрил (вид изнутри),
    // передняя стенка — прозрачное окно, чтобы модель и ванна были видны в своих цветах.
    // Весь колпак висит на петлях у заднего нижнего края и поднимается вверх-назад,
    // как крышка реального Sonic Mega 8K S.
    const HOOD_PIVOT_Y = BASE_TOP;
    const HOOD_PIVOT_Z = -HOOD_D / 2 + 0.06;
    this.hood.position.set(0, HOOD_PIVOT_Y, HOOD_PIVOT_Z);
    this.scene.add(this.hood);
    const lz = (worldZ: number) => worldZ - HOOD_PIVOT_Z;
    const ly = (worldY: number) => worldY - HOOD_PIVOT_Y;

    hoodMat.side = THREE.BackSide;
    hoodMat.thickness = 0.95;
    hoodMat.attenuationDistance = 2.1;
    const hoodShell = addMesh(
      this.hood,
      new RoundedBoxGeometry(HOOD_W, HOOD_H, HOOD_D, 6, 0.34),
      hoodMat,
      0,
      HOOD_H / 2,
      lz(0),
      'none',
    );
    hoodShell.renderOrder = 10;
    const frontPaneMat = new THREE.MeshPhysicalMaterial({
      color: accent.pane,
      roughness: 0.05,
      metalness: 0,
      transparent: true,
      opacity: 0.1,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.1,
      depthWrite: false,
    });
    this.frontPaneMat = frontPaneMat;
    const frontPane = new THREE.Mesh(new THREE.PlaneGeometry(HOOD_W - 0.62, HOOD_H - 0.42), frontPaneMat);
    frontPane.position.set(0, HOOD_H / 2, lz(HOOD_D / 2 + 0.003));
    frontPane.renderOrder = 10;
    this.hood.add(frontPane);

    // Неподвижный ободок-основание, к которому прилегает колпак.
    const hoodRim = addMesh(
      this.scene,
      new RoundedBoxGeometry(HOOD_W + 0.04, 0.12, HOOD_D + 0.04, 2, 0.055),
      amberFrame,
      0,
      BASE_TOP + 0.06,
      0,
      'none',
    );
    hoodRim.renderOrder = 9;

    // Логотип на колпаке.
    const logo = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 0.54),
      new THREE.MeshBasicMaterial({ map: hoodLogoTexture(), transparent: true, toneMapped: false, depthWrite: false }),
    );
    logo.position.set(0, ly(9.05), lz(HOOD_D / 2 + 0.006));
    logo.renderOrder = 11;
    this.hood.add(logo);

    // Выемка-ручка в нижней части колпака.
    const grip = addMesh(
      this.hood,
      new RoundedBoxGeometry(2.3, 0.17, 0.12, 3, 0.06),
      amberFrame,
      0,
      ly(BASE_TOP + 0.26),
      lz(HOOD_D / 2 - 0.015),
      'none',
    );
    grip.renderOrder = 11;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(options.canvas.parentElement ?? options.canvas);
    this.resize();

    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!this.disposed) this.lastScreenKey = '';
        if (!this.disposed) this.render();
      });
    }
  }

  /* ---------- Модель ---------- */

  private buildDemoModel(): void {
    // Печатная копия.
    const printCat = createCatFigurine(this.printMat);
    const fitScale = (MODEL_UNITS - 0.03) / printCat.height;
    this.printHolder.clear();
    this.printHolder.add(printCat.group);
    this.printHolder.scale.setScalar(fitScale);
    // Готовая копия.
    const parkedCat = createCatFigurine(this.parkedMat);
    this.parkedHolder.clear();
    this.parkedHolder.add(parkedCat.group);
    this.parkedHolder.scale.setScalar(fitScale);
  }

  private async loadCustomModel(url: string): Promise<void> {
    try {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const gltf = await new GLTFLoader().loadAsync(url);
      if (this.disposed) return;

      // Печатная копия — с поддержками; готовая (parked) — чистая деталь без них:
      // в коробку едет напечатанное изделие.
      const clone = (material: THREE.Material, removeSupports: boolean): THREE.Group => {
        const src = gltf.scene.clone(true);
        if (removeSupports) {
          const drop: THREE.Object3D[] = [];
          src.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh && /support/i.test(obj.name)) drop.push(obj);
          });
          for (const obj of drop) obj.removeFromParent();
        }
        src.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.isMesh) {
            m.material = material;
            m.castShadow = true;
            m.receiveShadow = true;
          }
        });
        return src;
      };

      const printSrc = clone(this.printMat, false);
      const parkedSrc = clone(this.parkedMat, true);
      const fullBox = new THREE.Box3().setFromObject(printSrc);
      const fullSize = fullBox.getSize(new THREE.Vector3());
      const center = fullBox.getCenter(new THREE.Vector3());
      const parkedBox = new THREE.Box3().setFromObject(parkedSrc);
      const parkedSize = parkedBox.getSize(new THREE.Vector3());
      if (!(fullSize.y > 0)) return;

      // Масштаб: по высоте — как у демо-модели (MODEL_UNITS), но готовое изделие
      // при любом повороте вокруг Y (примерка, упаковка) должно входить в коробку.
      const diagonal = Math.hypot(parkedSize.x, parkedSize.z);
      const scale = Math.min(MODEL_UNITS / fullSize.y, diagonal > 0 ? PARKED_FIT / diagonal : Infinity);
      const height = fullSize.y * scale;

      const mount = (src: THREE.Group): THREE.Group => {
        const inner = new THREE.Group();
        inner.add(src);
        inner.position.copy(center).multiplyScalar(-1);
        const wrap = new THREE.Group();
        wrap.add(inner);
        wrap.scale.setScalar(scale);
        wrap.position.y = height / 2; // низ детали на y = 0
        const outer = new THREE.Group();
        outer.add(wrap);
        return outer;
      };

      this.modelUnits = height;
      this.printHolder.clear();
      this.printHolder.add(mount(printSrc));
      this.printHolder.scale.setScalar(1);
      this.parkedHolder.clear();
      this.parkedHolder.add(mount(parkedSrc));
      this.parkedHolder.scale.setScalar(1);
      this.applyState(this.state);
      (this.opts.canvas.closest<HTMLElement>('[data-printer]') ?? this.opts.canvas.parentElement)?.classList.add('has-custom-model');
    } catch (error) {
      console.warn('Не удалось загрузить GLB для первого экрана, остаётся демо-фигурка:', error);
    }
  }

  /* ---------- Экран принтера ---------- */

  private drawScreen(progress: number, printVisible: boolean): void {
    const ctx = this.screenCtx;
    const W = this.screenCanvas.width;
    const H = this.screenCanvas.height;
    const layer = Math.round(Math.min(1, Math.max(0, progress)) * this.opts.totalLayers);
    const barProgress = layer / this.opts.totalLayers;
    const heightMm = layer * this.opts.layerHeightMm;
    const status = !printVisible && progress >= 0.999 ? 'Готово' : !printVisible ? 'Снятие' : 'Печать';
    const key = `${layer}|${status}|${this.accentHex}|${this.accentBrightHex}`;
    if (key === this.lastScreenKey) return;
    this.lastScreenKey = key;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0b1016';
    ctx.fillRect(0, 0, W, H);

    // Верхняя строка: бренд и статус.
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8b9bae';
    ctx.font = '700 24px "Golos Text", "Segoe UI", Arial, sans-serif';
    ctx.fillText('DEM print', 26, 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = this.accentBrightHex;
    ctx.font = '700 25px "Golos Text", "Segoe UI", Arial, sans-serif';
    ctx.fillText(status, W - 26, 28);

    // Слой и высота — крупно, чтобы читалось на экране принтера.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f7f9fb';
    ctx.font = '700 44px "Golos Text", "Segoe UI", Arial, sans-serif';
    ctx.fillText(`Слой ${fmt(layer)} из ${fmt(this.opts.totalLayers)}`, 26, 86);
    ctx.textAlign = 'right';
    ctx.fillStyle = this.accentBrightHex;
    ctx.font = '700 38px "Golos Text", "Segoe UI", Arial, sans-serif';
    ctx.fillText(`${fmt(heightMm, 1)} мм`, W - 26, 88);

    // Полоса прогресса.
    const barX = 26;
    const barY = 128;
    const barW = W - 52;
    const barH = 20;
    const r = 10;
    const rr = (x: number, y: number, w: number, h: number, rad: number) => {
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    };
    ctx.fillStyle = '#1f2a36';
    rr(barX, barY, barW, barH, r);
    ctx.fill();
    const fillW = Math.max(0, Math.min(1, barProgress)) * barW;
    if (fillW > 2) {
      ctx.fillStyle = this.accentHex;
      rr(barX, barY, Math.max(barH, fillW), barH, r);
      ctx.fill();
    }
    // Деления каждые 10%.
    ctx.fillStyle = 'rgba(11, 16, 22, 0.55)';
    for (let i = 1; i < 10; i++) {
      ctx.fillRect(barX + (barW * i) / 10 - 1, barY, 2, barH);
    }

    this.screenTex.needsUpdate = true;
  }

  /* ---------- Кадр и состояние ---------- */

  /** Меняет акцентные цвета сцены (кожух, ободок, скотч, экран) без перезапуска. */
  setAccent(palette: AccentPalette): void {
    this.accentHex = palette.base;
    this.accentBrightHex = palette.bright;
    this.accentMat.color.set(palette.base);
    this.accentMat.emissive.set(palette.base);
    this.accentFrame.color.set(palette.frame);
    this.hoodMat.color.set(palette.hoodTint);
    this.hoodMat.attenuationColor.set(palette.hood);
    this.frontPaneMat.color.set(palette.pane);
    this.tapeMat.color.set(palette.tape);
    this.tapeMat.emissive.set(palette.base);
    const oldMap = this.boxLabelMat.map;
    this.boxLabelMat.map = packageLabelTexture(this.accentHex);
    this.boxLabelMat.needsUpdate = true;
    oldMap?.dispose();
    this.lastScreenKey = '';
    this.drawScreen(this.state.progress, this.state.printVisible);
    this.render();
  }

  applyState(state: PrinterState, renderNow = true): void {
    this.state = state;
    const p = Math.min(1, Math.max(0, state.progress));
    const plateBottomY = CLIP_Y + p * this.modelUnits;

    // Колпак на петлях: 0 — закрыт, 1 — поднят.
    const ho = Math.min(1, Math.max(0, state.hoodOpen));
    const hoodEase = ho <= 0 ? 0 : ho >= 1 ? 1 : ho * ho * (3 - 2 * ho);
    this.hood.rotation.x = -HOOD_OPEN_ANGLE * hoodEase;

    // Платформа, каретка и печатающаяся модель.
    this.zStage.position.y = plateBottomY;
    this.zStage.visible = true;
    this.printPivot.visible = state.printVisible;

    // Готовая модель: из позы под платформой (t = 0) на подиум (t = 1).
    if (state.parkedVisible) {
      this.parkedWrap.visible = true;
      const t = Math.min(1, Math.max(0, state.parkedT));
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const from = new THREE.Vector3(0, CLIP_Y + this.modelUnits, PLATE_Z);
      const to = new THREE.Vector3(PED_X, PED_H, PED_Z);
      const pos = new THREE.Vector3().lerpVectors(from, to, ease);
      // Дуга полёта и лёгкий «вдох» масштаба.
      pos.y += Math.sin(Math.PI * ease) * 0.85;
      pos.x += Math.sin(Math.PI * ease) * 0.25;
      this.parkedWrap.position.copy(pos);
      // Доворот modelYaw накапливается вместе с переворотом: модель с рельефом
      // в −Z при печати смотрит к зрителю и встаёт на подиум лицом к камере.
      this.parkedWrap.rotation.y = (PARK_ROT + this.modelYaw) * ease + state.spin;
      const bump = 1 + Math.sin(Math.PI * ease) * 0.045;
      this.parkedWrap.scale.setScalar(bump);
      this.parkedInner.rotation.x = Math.PI * (1 - ease);
      // Лёгкая посадка: небольшое «приседание» в конце полёта.
      const settle = t > 0.86 ? Math.sin(((t - 0.86) / 0.14) * Math.PI) * 0.035 : 0;
      this.parkedInner.position.y = -settle;
      this.parkedMat.opacity = Math.min(1, Math.max(0, state.parkedOpacity));
      this.parkedWrap.visible = state.parkedOpacity > 0.01;
    } else {
      this.parkedWrap.visible = false;
    }

    // Упаковка: стенки коробки поднимаются вокруг модели, крышка закрывается,
    // коробка со скотчем и наклейкой уезжает вправо за пределы сцены.
    const packRise = Math.min(1, Math.max(0, state.packRise));
    const packLid = Math.min(1, Math.max(0, state.packLid));
    const packMove = Math.min(1, Math.max(0, state.packMove));
    const boxVisible =
      (packRise > 0.001 || packLid > 0.001 || packMove > 0.001) && packMove < 0.999;
    this.boxGroup.visible = boxVisible;
    if (boxVisible) {
      const riseEase = packRise >= 1 ? 1 : 1 - Math.pow(1 - packRise, 3);
      for (const part of this.boxRiseParts) part.scale.y = Math.max(0.0001, riseEase);

      const lidEase = packLid <= 0 ? 0 : packLid >= 1 ? 1 : packLid * packLid * (3 - 2 * packLid);
      const lidsVisible = packRise >= 0.985;
      this.lidLeft.visible = lidsVisible;
      this.lidRight.visible = lidsVisible;
      const openAngle = Math.PI * 0.56;
      this.lidLeft.rotation.z = openAngle * (1 - lidEase);
      this.lidRight.rotation.z = -openAngle * (1 - lidEase);

      const sealRaw = Math.min(1, Math.max(0, (packLid - 0.42) / 0.58));
      const seal = sealRaw * sealRaw * (3 - 2 * sealRaw);
      this.tapeTop.visible = lidsVisible && seal > 0.01;
      this.tapeTop.scale.z = Math.max(0.001, seal);
      this.tapeFront.visible = lidsVisible && seal > 0.03;
      this.tapeFront.scale.y = Math.max(0.001, seal);

      const labelRaw = Math.min(1, Math.max(0, (riseEase - 0.78) / 0.22));
      this.boxLabel.visible = labelRaw > 0.02 && packMove < 0.999;
      this.boxLabel.scale.y = Math.max(0.001, labelRaw);

      const moveEase =
        packMove <= 0 ? 0 : packMove >= 1 ? 1 : packMove < 0.5 ? 4 * packMove ** 3 : 1 - Math.pow(-2 * packMove + 2, 3) / 2;
      const lift = Math.sin(Math.PI * moveEase) * 0.5;
      this.boxGroup.position.set(PED_X + moveEase * 10.5, PED_H + lift + moveEase * 0.18, PED_Z);
      this.boxGroup.rotation.z = Math.sin(moveEase * Math.PI * 3) * 0.05 * (1 - moveEase);
      this.boxGroup.rotation.y = Math.sin(moveEase * Math.PI * 2) * 0.08 * (1 - moveEase);
    }

    this.setUv(state.uvOn);
    this.drawScreen(p, state.printVisible);

    if (renderNow) this.render();
  }

  /** Постоянное свечение УФ-лампы: 0 — выключено, 1 — ровный свет без вспышек. */
  private setUv(level: number): void {
    const f = Math.min(1, Math.max(0, Number.isFinite(level) ? level : 0));
    (this.uvSurfaceGlow.material as THREE.MeshBasicMaterial).opacity = f * 0.8;
    this.uvSurfaceGlow.visible = f > 0.01;
    const frontMat = this.uvGlowFront.material as THREE.MeshBasicMaterial;
    frontMat.opacity = f * 0.85;
    this.uvGlowFront.visible = f > 0.01;
    this.uvLampMat.color.setRGB(0.11 + f * 0.5, 0.085 + f * 0.35, 0.19 + f * 0.85);
    this.uvLight.intensity = f * 28;
  }

  private render(): void {
    if (this.disposed) return;
    this.renderer.render(this.scene, this.camera);
  }

  resize(): void {
    const host = this.opts.canvas.parentElement;
    if (!host) return;
    const w = Math.max(1, Math.round(host.clientWidth));
    const h = Math.max(1, Math.round(host.clientHeight));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    const dpr = Math.min(2.5, Math.max(window.devicePixelRatio || 1, 2));
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.fitCamera();
    this.applyState(this.state);
  }

  /**
   * Вписывает сцену (принтер, подиум, коробку, мягкие тени) в кадр с полями —
   * ни один край канваса не обрезает объекты, поэтому герой бесшовный.
   */
  private fitCamera(): void {
    const cam = this.camera;
    const aspect = this.width / this.height;
    const az = 0.31;
    const el = 0.11;
    const dir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    const pts = framingPoints();
    const target = new THREE.Vector3(1.9, 5.0, -0.3);
    let dist = 38;
    // Поля в долях NDC (1.0 = половина кадра): 6% слева/справа, 4.5% сверху, 5.5% снизу.
    const padX = 0.06;
    const padTop = 0.045;
    const padBottom = 0.055;
    const wantY = (padTop - padBottom) / 2;
    const halfTan = Math.tan((cam.fov * Math.PI) / 360);
    const v = new THREE.Vector3();
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    cam.aspect = aspect;
    for (let pass = 0; pass < 10; pass++) {
      cam.updateProjectionMatrix();
      cam.position.copy(target).addScaledVector(dir, dist);
      cam.lookAt(target);
      cam.updateMatrixWorld(true);
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of pts) {
        v.copy(p).project(cam);
        if (v.x < minX) minX = v.x;
        if (v.x > maxX) maxX = v.x;
        if (v.y < minY) minY = v.y;
        if (v.y > maxY) maxY = v.y;
      }
      const k = Math.max((maxX - minX) / (2 - 2 * padX), (maxY - minY) / (2 - padTop - padBottom));
      const halfH = halfTan * dist;
      const halfW = halfH * aspect;
      right.setFromMatrixColumn(cam.matrixWorld, 0);
      up.setFromMatrixColumn(cam.matrixWorld, 1);
      target.addScaledVector(right, ((minX + maxX) / 2) * halfW);
      target.addScaledVector(up, ((minY + maxY) / 2 - wantY) * halfH);
      dist *= k;
    }
    cam.position.copy(target).addScaledVector(dir, dist);
    cam.lookAt(target);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
  }

  dispose(): void {
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.screenTex.dispose();
    this.renderer.dispose();
  }
}

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')));
  } catch {
    return false;
  }
}
