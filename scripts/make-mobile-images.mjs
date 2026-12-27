import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

// Облегчённые версии фото для телефонов (подключаются через <picture> при ширине <= 899px).
// Запускать после замены основных изображений в public/images: npm run images:mobile
const imagesDir = path.resolve('public/images');

async function resize(src, dest, width, height, quality) {
  if (!fs.existsSync(src)) {
    console.warn('SKIP (нет файла):', path.basename(src));
    return;
  }
  await sharp(src).resize(width, height, { fit: 'cover', position: 'centre' }).webp({ quality, effort: 5 }).toFile(dest);
  const size = Math.round(fs.statSync(dest).size / 1024);
  const meta = await sharp(dest).metadata();
  console.log(`${path.basename(dest)} ${meta.width}x${meta.height} ${size} KB`);
}

for (const name of fs.readdirSync(imagesDir)) {
  if (!/^work-.+\.webp$/.test(name) || /-800\.webp$/.test(name)) continue;
  const id = name.replace(/^work-/, '').replace(/\.webp$/, '');
  await resize(path.join(imagesDir, name), path.join(imagesDir, `work-${id}-800.webp`), 800, 600, 78);
}

for (const id of ['case-item-before', 'case-item-after', 'case-photo-before', 'case-photo-after', 'case-idea-after']) {
  await resize(path.join(imagesDir, `${id}.webp`), path.join(imagesDir, `${id}-800.webp`), 840, 600, 78);
}

await resize(path.join(imagesDir, 'map-vitebsk.webp'), path.join(imagesDir, 'map-vitebsk-800.webp'), 800, 500, 76);
