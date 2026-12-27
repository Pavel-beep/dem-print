import { unzipSync } from 'fflate';

export type MeshFormat = 'stl' | 'obj' | '3mf';

export class MeshParseError extends Error {
  code: 'parse' | 'empty';
  constructor(code: 'parse' | 'empty', message = code) {
    super(message);
    this.code = code;
  }
}

interface RawMesh {
  format: MeshFormat;
  positions: Float32Array;
  notes: string[];
}

export interface MeshAnalysis {
  format: MeshFormat;
  triangles: number;
  bboxMin: [number, number, number];
  bboxMax: [number, number, number];
  size: [number, number, number];
  volumeMm3: number;
  watertight: boolean;
  boundaryEdges: number;
  nonManifoldEdges: number;
  /** Сваренные вершины (x, y, z), мм. */
  vertices: Float32Array;
  /** Индексы треугольников, по 3 на треугольник. */
  indices: Uint32Array;
  notes: string[];
}

/* ------------------------------------------------------------------ */
/* STL                                                                  */
/* ------------------------------------------------------------------ */

export function parseStl(buffer: ArrayBuffer): RawMesh {
  const view = new DataView(buffer);
  let triangles = -1;
  if (buffer.byteLength >= 84) {
    const n = view.getUint32(80, true);
    if (84 + n * 50 === buffer.byteLength) triangles = n;
  }
  if (triangles >= 0) {
    const positions = new Float32Array(triangles * 9);
    let offset = 84;
    for (let t = 0; t < triangles; t++) {
      offset += 12;
      for (let k = 0; k < 9; k++) {
        positions[t * 9 + k] = view.getFloat32(offset, true);
        offset += 4;
      }
      offset += 2;
    }
    if (positions.length === 0) throw new MeshParseError('empty');
    return { format: 'stl', positions, notes: [] };
  }

  const text = new TextDecoder().decode(buffer);
  if (!/vertex\s+/i.test(text)) throw new MeshParseError('parse');
  const re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g;
  const nums: number[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    nums.push(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  if (nums.length === 0) throw new MeshParseError('empty');
  if (nums.length % 9 !== 0) throw new MeshParseError('parse');
  return { format: 'stl', positions: new Float32Array(nums), notes: [] };
}

/* ------------------------------------------------------------------ */
/* OBJ                                                                  */
/* ------------------------------------------------------------------ */

export function parseObj(buffer: ArrayBuffer): RawMesh {
  const text = new TextDecoder().decode(buffer);
  const verts: number[] = [];
  const positions: number[] = [];
  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (/^v\s/.test(line)) {
      const p = line.split(/\s+/);
      const x = Number(p[1]);
      const y = Number(p[2]);
      const z = Number(p[3]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) throw new MeshParseError('parse');
      verts.push(x, y, z);
    } else if (/^f\s/.test(line)) {
      const tokens = line.split(/\s+/).slice(1);
      const ids: number[] = [];
      for (const token of tokens) {
        const first = token.split('/')[0];
        let i = parseInt(first, 10);
        if (!Number.isFinite(i)) throw new MeshParseError('parse');
        if (i < 0) i = verts.length / 3 + i;
        else i -= 1;
        if (i < 0 || i >= verts.length / 3) throw new MeshParseError('parse');
        ids.push(i);
      }
      for (let k = 1; k + 1 < ids.length; k++) {
        for (const idx of [ids[0], ids[k], ids[k + 1]]) {
          positions.push(verts[idx * 3], verts[idx * 3 + 1], verts[idx * 3 + 2]);
        }
      }
    }
  }
  if (positions.length === 0) throw new MeshParseError(verts.length === 0 ? 'empty' : 'parse');
  return { format: 'obj', positions: new Float32Array(positions), notes: [] };
}

/* ------------------------------------------------------------------ */
/* 3MF                                                                  */
/* ------------------------------------------------------------------ */

interface Object3mf {
  vertices: number[];
  triangles: number[];
  components: { id: string; transform: number[] | null }[];
}

const UNIT_SCALE: Record<string, number> = {
  micron: 0.001,
  millimeter: 1,
  centimeter: 10,
  inch: 25.4,
  foot: 304.8,
  meter: 1000,
};

function parseAttributes(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([\w:.-]+)\s*=\s*"([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) out[m[1]] = m[2];
  return out;
}

function parseTransform(value: string | undefined): number[] | null {
  if (!value) return null;
  const nums = value.trim().split(/\s+/).map(Number);
  if (nums.length !== 12 || nums.some((n) => !Number.isFinite(n))) return null;
  return nums;
}

/** Произведение аффинных матриц 4×3 (строка-вектор): сначала inner, затем outer. */
function multiplyTransforms(inner: number[], outer: number[]): number[] {
  const r = new Array<number>(12).fill(0);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      let sum = 0;
      for (let k = 0; k < 3; k++) sum += inner[row * 3 + k] * outer[k * 3 + col];
      r[row * 3 + col] = sum;
    }
  }
  for (let col = 0; col < 3; col++) {
    let sum = outer[9 + col];
    for (let k = 0; k < 3; k++) sum += inner[9 + k] * outer[k * 3 + col];
    r[9 + col] = sum;
  }
  return r;
}

function applyTransform(x: number, y: number, z: number, t: number[]): [number, number, number] {
  return [
    x * t[0] + y * t[3] + z * t[6] + t[9],
    x * t[1] + y * t[4] + z * t[7] + t[10],
    x * t[2] + y * t[5] + z * t[8] + t[11],
  ];
}

export function parse3mf(buffer: ArrayBuffer): RawMesh {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(buffer));
  } catch {
    throw new MeshParseError('parse');
  }
  const names = Object.keys(files);
  const modelName =
    names.find((n) => n.toLowerCase() === '3d/3dmodel.model') ??
    names.find((n) => n.toLowerCase().endsWith('.model'));
  if (!modelName) throw new MeshParseError('parse');
  let xml: string;
  try {
    xml = new TextDecoder('utf-8').decode(files[modelName]);
  } catch {
    throw new MeshParseError('parse');
  }

  const modelTag = xml.match(/<(?:[\w.-]+:)?model\b([^>]*)>/);
  if (!modelTag) throw new MeshParseError('parse');
  const unit = (parseAttributes(modelTag[1]).unit ?? 'millimeter').toLowerCase();
  const unitScale = UNIT_SCALE[unit] ?? 1;

  const objects = new Map<string, Object3mf>();
  const objectRe = /<(?:[\w.-]+:)?object\b([^>]*)>([\s\S]*?)<\/(?:[\w.-]+:)?object>/g;
  let om: RegExpExecArray | null;
  while ((om = objectRe.exec(xml))) {
    const attr = parseAttributes(om[1]);
    const id = attr.id;
    if (!id) continue;
    const body = om[2];
    const vertices: number[] = [];
    const triangles: number[] = [];
    const components: { id: string; transform: number[] | null }[] = [];

    const meshMatch = body.match(/<(?:[\w.-]+:)?mesh\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?mesh>/);
    if (meshMatch) {
      const vRe = /<(?:[\w.-]+:)?vertex\b([^>]*?)\/?>/g;
      let vm: RegExpExecArray | null;
      while ((vm = vRe.exec(meshMatch[1]))) {
        const va = parseAttributes(vm[1]);
        vertices.push(Number(va.x), Number(va.y), Number(va.z));
      }
      const tRe = /<(?:[\w.-]+:)?triangle\b([^>]*?)\/?>/g;
      let tm: RegExpExecArray | null;
      while ((tm = tRe.exec(meshMatch[1]))) {
        const ta = parseAttributes(tm[1]);
        triangles.push(parseInt(ta.v1, 10), parseInt(ta.v2, 10), parseInt(ta.v3, 10));
      }
    }

    const cRe = /<(?:[\w.-]+:)?component\b([^>]*?)\/?>/g;
    let cm: RegExpExecArray | null;
    while ((cm = cRe.exec(body))) {
      const ca = parseAttributes(cm[1]);
      if (ca.objectid) components.push({ id: ca.objectid, transform: parseTransform(ca.transform) });
    }

    objects.set(id, { vertices, triangles, components });
  }

  const out: number[] = [];
  const emit = (id: string, transform: number[] | null, depth: number) => {
    if (depth > 32) return;
    const obj = objects.get(id);
    if (!obj) return;
    if (obj.vertices.length && obj.triangles.length) {
      const v = obj.vertices;
      for (let t = 0; t + 2 < obj.triangles.length; t += 3) {
        for (let k = 0; k < 3; k++) {
          const vi = obj.triangles[t + k] * 3;
          if (vi < 0 || vi + 2 >= v.length) throw new MeshParseError('parse');
          let x = v[vi];
          let y = v[vi + 1];
          let z = v[vi + 2];
          if (transform) [x, y, z] = applyTransform(x, y, z, transform);
          out.push(x * unitScale, y * unitScale, z * unitScale);
        }
      }
    }
    for (const comp of obj.components) {
      const combined =
        transform && comp.transform
          ? multiplyTransforms(comp.transform, transform)
          : (comp.transform ?? transform);
      emit(comp.id, combined, depth + 1);
    }
  };

  const buildMatch = xml.match(/<(?:[\w.-]+:)?build\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?build>/);
  const items: { id: string; transform: number[] | null }[] = [];
  if (buildMatch) {
    const iRe = /<(?:[\w.-]+:)?item\b([^>]*?)\/?>/g;
    let im: RegExpExecArray | null;
    while ((im = iRe.exec(buildMatch[1]))) {
      const ia = parseAttributes(im[1]);
      if (ia.objectid) items.push({ id: ia.objectid, transform: parseTransform(ia.transform) });
    }
  }
  if (items.length > 0) {
    for (const item of items) emit(item.id, item.transform, 0);
  } else {
    for (const [id, obj] of objects) {
      if (obj.vertices.length) emit(id, null, 0);
    }
  }
  if (out.length === 0) throw new MeshParseError('empty');
  const unitNames: Record<string, string> = {
    micron: 'микроны',
    millimeter: 'миллиметры',
    centimeter: 'сантиметры',
    inch: 'дюймы',
    foot: 'футы',
    meter: 'метры',
  };
  const notes =
    unitScale !== 1
      ? [`Файл сохранён в единицах «${unitNames[unit] ?? unit}» — размеры пересчитаны в миллиметры.`]
      : [];
  return { format: '3mf', positions: new Float32Array(out), notes };
}

/* ------------------------------------------------------------------ */
/* Анализ: сварка вершин, объём, разрывы                                */
/* ------------------------------------------------------------------ */

function analyzeRaw(raw: RawMesh): MeshAnalysis {
  const pos = raw.positions;
  const triangles = Math.floor(pos.length / 9);
  if (triangles === 0) throw new MeshParseError('empty');

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < triangles * 9; i += 3) {
    const x = pos[i];
    const y = pos[i + 1];
    const z = pos[i + 2];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) throw new MeshParseError('parse');
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  if (![minX, minY, minZ, maxX, maxY, maxZ].every(Number.isFinite)) throw new MeshParseError('parse');

  // Сварка вершин по сетке 1 микрон. Ключ (x, y) → Map по z без потери точности.
  const SCALE = 1000;
  const OFFSET = 1 << 20;
  const LIMIT = (1 << 20) - 1;
  const SPAN = 1 << 21;
  const buckets = new Map<number, Map<number, number>>();
  let fallback: Map<string, number> | null = null;
  const verts: number[] = [];
  const indices = new Uint32Array(triangles * 3);
  let vertexCount = 0;

  const weld = (x: number, y: number, z: number): number => {
    const qx = Math.round(x * SCALE);
    const qy = Math.round(y * SCALE);
    const qz = Math.round(z * SCALE);
    if (Math.abs(qx) <= LIMIT && Math.abs(qy) <= LIMIT && Math.abs(qz) <= LIMIT) {
      const xy = (qx + OFFSET) * SPAN + (qy + OFFSET);
      let bucket = buckets.get(xy);
      if (!bucket) {
        bucket = new Map();
        buckets.set(xy, bucket);
      }
      let idx = bucket.get(qz);
      if (idx === undefined) {
        idx = vertexCount++;
        bucket.set(qz, idx);
        verts.push(x, y, z);
      }
      return idx;
    }
    if (!fallback) fallback = new Map();
    const k = `${qx}|${qy}|${qz}`;
    let idx = fallback.get(k);
    if (idx === undefined) {
      idx = vertexCount++;
      fallback.set(k, idx);
      verts.push(x, y, z);
    }
    return idx;
  };

  for (let t = 0; t < triangles; t++) {
    const o = t * 9;
    indices[t * 3] = weld(pos[o], pos[o + 1], pos[o + 2]);
    indices[t * 3 + 1] = weld(pos[o + 3], pos[o + 4], pos[o + 5]);
    indices[t * 3 + 2] = weld(pos[o + 6], pos[o + 7], pos[o + 8]);
  }
  buckets.clear();

  // Рёбра: замкнутость и неманифолдные стыки.
  const edgeCounts = new Map<number, number>();
  const V = vertexCount;
  const addEdge = (a: number, b: number) => {
    if (a === b) return;
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;
    const key = lo * V + hi;
    edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
  };
  for (let t = 0; t < triangles; t++) {
    const a = indices[t * 3];
    const b = indices[t * 3 + 1];
    const c = indices[t * 3 + 2];
    // Вырожденные треугольники (две вершины совпали) не добавляют рёбер.
    if (a === b || b === c || c === a) continue;
    addEdge(a, b);
    addEdge(b, c);
    addEdge(c, a);
  }
  let boundaryEdges = 0;
  let nonManifoldEdges = 0;
  edgeCounts.forEach((count) => {
    if (count === 1) boundaryEdges += 1;
    else if (count > 2) nonManifoldEdges += 1;
  });
  edgeCounts.clear();

  // Объём: сумма знаковых объёмов тетраэдров относительно центра габаритов.
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;
  let volume6 = 0;
  for (let t = 0; t < triangles; t++) {
    const a = indices[t * 3] * 3;
    const b = indices[t * 3 + 1] * 3;
    const c = indices[t * 3 + 2] * 3;
    const ax = verts[a] - cx;
    const ay = verts[a + 1] - cy;
    const az = verts[a + 2] - cz;
    const bx = verts[b] - cx;
    const by = verts[b + 1] - cy;
    const bz = verts[b + 2] - cz;
    const dx = verts[c] - cx;
    const dy = verts[c + 1] - cy;
    const dz = verts[c + 2] - cz;
    volume6 += ax * (by * dz - bz * dy) + ay * (bz * dx - bx * dz) + az * (bx * dy - by * dx);
  }
  const volumeMm3 = Math.abs(volume6) / 6;
  const vertexArray = new Float32Array(verts);

  return {
    format: raw.format,
    triangles,
    bboxMin: [minX, minY, minZ],
    bboxMax: [maxX, maxY, maxZ],
    size: [maxX - minX, maxY - minY, maxZ - minZ],
    volumeMm3,
    watertight: boundaryEdges === 0 && nonManifoldEdges === 0,
    boundaryEdges,
    nonManifoldEdges,
    vertices: vertexArray,
    indices,
    notes: raw.notes,
  };
}

export function parseAndAnalyze(buffer: ArrayBuffer, format: MeshFormat): MeshAnalysis {
  let raw: RawMesh;
  if (format === 'stl') raw = parseStl(buffer);
  else if (format === 'obj') raw = parseObj(buffer);
  else raw = parse3mf(buffer);
  return analyzeRaw(raw);
}

/** Определяет формат по расширению; возвращает null для неподдерживаемых файлов. */
export function formatFromName(name: string): MeshFormat | null {
  const lower = name.toLowerCase();
  if (lower.endsWith('.stl')) return 'stl';
  if (lower.endsWith('.obj')) return 'obj';
  if (lower.endsWith('.3mf')) return '3mf';
  return null;
}
