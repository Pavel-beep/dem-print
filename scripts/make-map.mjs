/**
 * Собирает локальную карту мастерской из тайлов OpenStreetMap (zoom 16):
 * публичный/images/map-vitebsk.webp — 1600×1000, точка мастерской точно в центре.
 * Запуск: npm run map  (нужен доступ в интернет к tile.openstreetmap.org).
 * Данные © участники OpenStreetMap, лицензия ODbL; атрибуция есть на самой карте.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const LAT = 55.18588;
const LON = 30.18725;
const ZOOM = 16;
const WIDTH = 1600;
const HEIGHT = 1000;
const TILE = 256;
const OUT = path.resolve('public/images/map-vitebsk.webp');

const n = 2 ** ZOOM;
const centerX = ((LON + 180) / 360) * n * TILE;
const latRad = (LAT * Math.PI) / 180;
const centerY =
  ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n * TILE;

const left = Math.round(centerX - WIDTH / 2);
const top = Math.round(centerY - HEIGHT / 2);
const tx0 = Math.floor(left / TILE);
const ty0 = Math.floor(top / TILE);
const tx1 = Math.floor((left + WIDTH - 1) / TILE);
const ty1 = Math.floor((top + HEIGHT - 1) / TILE);
const cols = tx1 - tx0 + 1;
const rows = ty1 - ty0 + 1;

async function fetchTile(x, y) {
  const url = `https://tile.openstreetmap.org/${ZOOM}/${x}/${y}.png`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'dem-print-site-map/1.0 (local build asset)' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (error) {
      if (attempt === 2) throw new Error(`Не удалось скачать тайл ${url}: ${error.message}`);
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
}

console.log(`Карта: zoom ${ZOOM}, тайлы ${cols}×${rows} (${tx0}..${tx1}, ${ty0}..${ty1})`);
const tiles = [];
const queue = [];
for (let ty = ty0; ty <= ty1; ty++) {
  for (let tx = tx0; tx <= tx1; tx++) queue.push({ tx, ty });
}
let cursor = 0;
const workers = Array.from({ length: 6 }, async () => {
  while (cursor < queue.length) {
    const { tx, ty } = queue[cursor++];
    const png = await fetchTile(tx, ty);
    tiles.push({ tx, ty, png });
  }
});
await Promise.all(workers);

const fullW = cols * TILE;
const fullH = rows * TILE;
const canvas = Buffer.alloc(fullW * fullH * 3, 236);
for (const { tx, ty, png } of tiles) {
  const raw = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const ox = (tx - tx0) * TILE;
  const oy = (ty - ty0) * TILE;
  for (let y = 0; y < raw.info.height; y++) {
    const src = y * raw.info.width * raw.info.channels;
    const dst = ((oy + y) * fullW + ox) * 3;
    canvas.set(raw.data.subarray(src, src + raw.info.width * raw.info.channels), dst);
  }
}

const cropLeft = left - tx0 * TILE;
const cropTop = top - ty0 * TILE;
await sharp(canvas, { raw: { width: fullW, height: fullH, channels: 3 } })
  .extract({ left: cropLeft, top: cropTop, width: WIDTH, height: HEIGHT })
  .webp({ quality: 82, effort: 5 })
  .toFile(OUT);

const stat = fs.statSync(OUT);
console.log(`Готово: ${OUT} (${WIDTH}×${HEIGHT}, ${(stat.size / 1024).toFixed(0)} КБ)`);
