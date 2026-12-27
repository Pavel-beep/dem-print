import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import {
  MeshParseError,
  formatFromName,
  parse3mf,
  parseAndAnalyze,
  parseObj,
} from '../src/lib/mesh-parse';

function cubeTriangles(size = 10, offset = [0, 0, 0]): number[][] {
  const h = size / 2;
  const [ox, oy, oz] = offset;
  const v = [
    [-h, -h, -h],
    [h, -h, -h],
    [h, h, -h],
    [-h, h, -h],
    [-h, -h, h],
    [h, -h, h],
    [h, h, h],
    [-h, h, h],
  ].map(([x, y, z]) => [x + ox, y + oy, z + oz]);
  // Индексы обхода: каждая грань против часовой стрелки снаружи.
  const faces = [
    [0, 2, 1],
    [0, 3, 2], // -z
    [4, 5, 6],
    [4, 6, 7], // +z
    [0, 1, 5],
    [0, 5, 4], // -y
    [3, 7, 6],
    [3, 6, 2], // +y
    [0, 4, 7],
    [0, 7, 3], // -x
    [1, 2, 6],
    [1, 6, 5], // +x
  ];
  return faces.map((f) => f.flatMap((i) => v[i]));
}

function binaryStl(triangles: number[][]): ArrayBuffer {
  const buffer = new ArrayBuffer(84 + triangles.length * 50);
  const dv = new DataView(buffer);
  dv.setUint32(80, triangles.length, true);
  let o = 84;
  for (const tri of triangles) {
    o += 12;
    for (const value of tri) {
      dv.setFloat32(o, value, true);
      o += 4;
    }
    o += 2;
  }
  return buffer;
}

function asciiStl(triangles: number[][]): ArrayBuffer {
  let text = 'solid test\n';
  for (const t of triangles) {
    text += 'facet normal 0 0 0\nouter loop\n';
    for (let k = 0; k < 3; k++) text += `vertex ${t[k * 3]} ${t[k * 3 + 1]} ${t[k * 3 + 2]}\n`;
    text += 'endloop\nendfacet\n';
  }
  text += 'endsolid test\n';
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function cubeObj(): ArrayBuffer {
  const v = [
    [-5, -5, -5],
    [5, -5, -5],
    [5, 5, -5],
    [-5, 5, -5],
    [-5, -5, 5],
    [5, -5, 5],
    [5, 5, 5],
    [-5, 5, 5],
  ];
  let text = '# cube\n';
  for (const p of v) text += `v ${p[0]} ${p[1]} ${p[2]}\n`;
  // Грани квадратами и с отрицательными индексами.
  text += 'f 1 4 3 2\nf 5 6 7 8\nf 1 2 6 5\nf 4 8 7 3\nf 1 5 8 4\nf -7 -6 -2 -3\n';
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function pack3mf(xml: string): ArrayBuffer {
  const zipped = zipSync({
    '3D/3dmodel.model': strToU8(xml),
    '[Content_Types].xml': strToU8('<Types/>'),
  });
  return zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer;
}

function cube3mfXml(unit: string, transform?: { mesh?: string; build?: string; components?: string }): string {
  const mesh = transform?.mesh ?? '';
  const build = transform?.build ?? '';
  const comps = transform?.components;
  const compXml = comps
    ? `<object id="9" type="model"><components>${comps}</components></object>`
    : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<model unit="${unit}" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <resources>
    <object id="1" type="model">
      <mesh>
        <vertices>
          <vertex x="-5" y="-5" z="-5"/><vertex x="5" y="-5" z="-5"/><vertex x="5" y="5" z="-5"/><vertex x="-5" y="5" z="-5"/>
          <vertex x="-5" y="-5" z="5"/><vertex x="5" y="-5" z="5"/><vertex x="5" y="5" z="5"/><vertex x="-5" y="5" z="5"/>
        </vertices>
        <triangles>
          <triangle v1="0" v2="2" v3="1"/><triangle v1="0" v2="3" v3="2"/>
          <triangle v1="4" v2="5" v3="6"/><triangle v1="4" v2="6" v3="7"/>
          <triangle v1="0" v2="1" v3="5"/><triangle v1="0" v2="5" v3="4"/>
          <triangle v1="3" v2="7" v3="6"/><triangle v1="3" v2="6" v3="2"/>
          <triangle v1="0" v2="4" v3="7"/><triangle v1="0" v2="7" v3="3"/>
          <triangle v1="1" v2="2" v3="6"/><triangle v1="1" v2="6" v3="5"/>
        </triangles>
      </mesh>
    </object>
    ${compXml}
  </resources>
  <build><item objectid="1"${mesh}${build}/></build>
</model>`;
}

describe('разбор STL', () => {
  it('бинарный куб 10 мм: объём, габариты, замкнутость', () => {
    const r = parseAndAnalyze(binaryStl(cubeTriangles(10)), 'stl');
    expect(r.triangles).toBe(12);
    expect(r.size[0]).toBeCloseTo(10, 5);
    expect(r.size[1]).toBeCloseTo(10, 5);
    expect(r.size[2]).toBeCloseTo(10, 5);
    expect(r.volumeMm3).toBeCloseTo(1000, 3);
    expect(r.watertight).toBe(true);
    expect(r.boundaryEdges).toBe(0);
    expect(r.nonManifoldEdges).toBe(0);
  });

  it('ASCII STL тоже читается', () => {
    const r = parseAndAnalyze(asciiStl(cubeTriangles(10)), 'stl');
    expect(r.triangles).toBe(12);
    expect(r.volumeMm3).toBeCloseTo(1000, 3);
    expect(r.watertight).toBe(true);
  });

  it('куб в дюймах (1×1×1) остаётся 1 мм до пересчёта', () => {
    const r = parseAndAnalyze(binaryStl(cubeTriangles(1)), 'stl');
    expect(r.size[0]).toBeCloseTo(1, 5);
    expect(Math.max(...r.size)).toBeLessThan(5);
  });

  it('слишком большая модель (2000 мм)', () => {
    const r = parseAndAnalyze(binaryStl(cubeTriangles(2000)), 'stl');
    expect(r.size[0]).toBeCloseTo(2000, 2);
    expect(Math.max(...r.size)).toBeGreaterThan(1000);
  });

  it('незамкнутая сетка: дыра из одного треугольника', () => {
    const tris = cubeTriangles(10);
    tris.splice(0, 1);
    const r = parseAndAnalyze(binaryStl(tris), 'stl');
    expect(r.watertight).toBe(false);
    expect(r.boundaryEdges).toBe(3);
    expect(r.volumeMm3).toBeGreaterThan(0);
  });

  it('незамкнутая сетка: неманифолдное ребро', () => {
    const tris = cubeTriangles(10);
    // Дублируем один треугольник — его рёбра встречаются 4 раза.
    tris.push([...tris[0]]);
    const r = parseAndAnalyze(binaryStl(tris), 'stl');
    expect(r.watertight).toBe(false);
    expect(r.nonManifoldEdges).toBeGreaterThan(0);
  });

  it('мусорный файл даёт ошибку разбора, пустой — ошибку «пусто»', () => {
    const junk = new TextEncoder().encode('not a model at all').buffer as ArrayBuffer;
    expect(() => parseAndAnalyze(junk, 'stl')).toThrow(MeshParseError);
    const empty = new ArrayBuffer(84);
    new DataView(empty).setUint32(80, 0, true);
    try {
      parseAndAnalyze(empty, 'stl');
      throw new Error('ожидалась ошибка');
    } catch (error) {
      expect(error).toBeInstanceOf(MeshParseError);
      expect((error as MeshParseError).code).toBe('empty');
    }
  });

  it('пример с сайта: аммонит, замкнутый, объём положительный', () => {
    const file = path.resolve(process.cwd(), 'public/models/ammonite-sample.stl');
    if (!fs.existsSync(file)) return;
    const buf = fs.readFileSync(file);
    const r = parseAndAnalyze(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, 'stl');
    expect(r.size[0]).toBeCloseTo(43.5, 0);
    expect(r.size[1]).toBeCloseTo(52.5, 0);
    expect(r.size[2]).toBeCloseTo(11.5, 0);
    expect(r.watertight).toBe(true);
    expect(r.boundaryEdges).toBe(0);
    expect(r.volumeMm3).toBeGreaterThan(7000);
    expect(r.volumeMm3).toBeLessThan(9000);
  });
});

describe('разбор OBJ', () => {
  it('куб из квадов с отрицательными индексами', () => {
    const r = parseAndAnalyze(cubeObj(), 'obj');
    expect(r.triangles).toBe(12);
    expect(r.volumeMm3).toBeCloseTo(1000, 3);
    expect(r.watertight).toBe(true);
  });

  it('текст без граней — ошибка', () => {
    const buf = new TextEncoder().encode('v 0 0 0\nv 1 0 0\n').buffer as ArrayBuffer;
    expect(() => parseObj(buf)).toThrow(MeshParseError);
  });
});

describe('разбор 3MF', () => {
  it('куб 10 мм в миллиметрах', () => {
    const r = parseAndAnalyze(pack3mf(cube3mfXml('millimeter')), '3mf');
    expect(r.triangles).toBe(12);
    expect(r.size[0]).toBeCloseTo(10, 4);
    expect(r.volumeMm3).toBeCloseTo(1000, 2);
    expect(r.watertight).toBe(true);
  });

  it('смещение через build item transform', () => {
    const r = parseAndAnalyze(pack3mf(cube3mfXml('millimeter', { build: ' transform="1 0 0 0 1 0 0 0 1 5 0 0"' })), '3mf');
    expect(r.bboxMin[0]).toBeCloseTo(0, 4);
    expect(r.bboxMax[0]).toBeCloseTo(10, 4);
    expect(r.volumeMm3).toBeCloseTo(1000, 2);
  });

  it('единицы: сантиметры переводятся в миллиметры', () => {
    const r = parseAndAnalyze(pack3mf(cube3mfXml('centimeter')), '3mf');
    expect(r.size[0]).toBeCloseTo(100, 3);
    expect(r.notes.length).toBe(1);
    expect(r.notes[0]).toContain('сантиметр');
  });

  it('компоненты: вложенный масштаб ×2 и поворот', () => {
    const xml = cube3mfXml('millimeter', {
      components: '<component objectid="1" transform="2 0 0 0 2 0 0 0 2 0 0 0"/>',
    }).replace('<build><item objectid="1"/></build>', '<build><item objectid="9"/></build>');
    const r = parseAndAnalyze(pack3mf(xml), '3mf');
    expect(r.size[0]).toBeCloseTo(20, 3);
    expect(r.volumeMm3).toBeCloseTo(8000, 1);
  });

  it('битый архив — ошибка разбора', () => {
    const junk = new Uint8Array([1, 2, 3, 4, 5]).buffer;
    expect(() => parse3mf(junk)).toThrow(MeshParseError);
  });
});

describe('определение формата', () => {
  it('по расширению', () => {
    expect(formatFromName('Dragon.STL')).toBe('stl');
    expect(formatFromName('part.obj')).toBe('obj');
    expect(formatFromName('model.3mf')).toBe('3mf');
    expect(formatFromName('photo.png')).toBeNull();
  });
});
