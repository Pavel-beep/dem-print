import fs from 'node:fs';
import { zipSync, strToU8 } from 'fflate';

// Тестовые файлы для проверки калькулятора: npm run fixtures
const dir = 'tests/fixtures';
fs.mkdirSync(dir, { recursive: true });

function cubeTris(size = 10, offset = [0, 0, 0]) {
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
  const faces = [
    [0, 2, 1],
    [0, 3, 2],
    [4, 5, 6],
    [4, 6, 7],
    [0, 1, 5],
    [0, 5, 4],
    [3, 7, 6],
    [3, 6, 2],
    [0, 4, 7],
    [0, 7, 3],
    [1, 2, 6],
    [1, 6, 5],
  ];
  return faces.map((f) => f.flatMap((i) => v[i]));
}

function stl(tris) {
  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.writeUInt32LE(tris.length, 80);
  let o = 84;
  for (const t of tris) {
    o += 12;
    for (const val of t) {
      buf.writeFloatLE(val, o);
      o += 4;
    }
    o += 2;
  }
  return buf;
}

// 1×1×1 мм — похоже на дюймы
fs.writeFileSync(`${dir}/inches.stl`, stl(cubeTris(1)));
// Куб без двух треугольников — разрывы сетки
const open = cubeTris(20);
open.splice(0, 2);
fs.writeFileSync(`${dir}/open.stl`, stl(open));
// 1200 мм — больше области печати и подозрение на микроны
fs.writeFileSync(`${dir}/big.stl`, stl(cubeTris(1200)));
// Не STL
fs.writeFileSync(`${dir}/bad.stl`, Buffer.from('это не модель, а текст'));
// OBJ-куб 20 мм
fs.writeFileSync(
  `${dir}/cube.obj`,
  'v -10 -10 -10\nv 10 -10 -10\nv 10 10 -10\nv -10 10 -10\nv -10 -10 10\nv 10 -10 10\nv 10 10 10\nv -10 10 10\nf 1 4 3 2\nf 5 6 7 8\nf 1 2 6 5\nf 4 8 7 3\nf 1 5 8 4\nf 2 3 7 6\n',
);
// 3MF: брусок 40×40×20 со сдвигом через build item transform
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>
<vertex x="-20" y="-20" z="-10"/><vertex x="20" y="-20" z="-10"/><vertex x="20" y="20" z="-10"/><vertex x="-20" y="20" z="-10"/>
<vertex x="-20" y="-20" z="10"/><vertex x="20" y="-20" z="10"/><vertex x="20" y="20" z="10"/><vertex x="-20" y="20" z="10"/>
</vertices><triangles><triangle v1="0" v2="2" v3="1"/><triangle v1="0" v2="3" v3="2"/><triangle v1="4" v2="5" v3="6"/><triangle v1="4" v2="6" v3="7"/><triangle v1="0" v2="1" v3="5"/><triangle v1="0" v2="5" v3="4"/><triangle v1="3" v2="7" v3="6"/><triangle v1="3" v2="6" v3="2"/><triangle v1="0" v2="4" v3="7"/><triangle v1="0" v2="7" v3="3"/><triangle v1="1" v2="2" v3="6"/><triangle v1="1" v2="6" v3="5"/></triangles></mesh></object></resources><build><item objectid="1" transform="1 0 0 0 1 0 0 0 1 10 0 0"/></build></model>`;
fs.writeFileSync(`${dir}/plate.3mf`, Buffer.from(zipSync({ '3D/3dmodel.model': strToU8(xml) })));
// 60 МБ — больше лимита 50 МБ
const huge = `${dir}/huge.stl`;
if (!fs.existsSync(huge) || fs.statSync(huge).size !== 60 * 1024 * 1024) {
  fs.writeFileSync(huge, Buffer.alloc(60 * 1024 * 1024, 1));
}
console.log('fixtures ready:', fs.readdirSync(dir).join(', '));
