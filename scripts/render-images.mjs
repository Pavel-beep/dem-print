import { chromium } from 'playwright-core';
import sharp from 'sharp';
import fs from 'node:fs';

// Процедурные 3D-модели (студия scripts/studio) для оставшихся визуализаций:
// реальные фото (case-photo-before/after и work-zhukov/margelov/desantnik) не затрагиваются.
// Запускать при работающем npm run dev (Vite отдаёт /scripts/studio/render.html).
// node scripts/render-images.mjs [work-handle case-item ...]
//
// Работы рендерятся 4:3 (2200×1650), затем кадр автоматически обрезается по
// объекту с тенью и заново центрируется на фоне студии — модель занимает
// ~80–82 % кадра и остаётся чёткой на карточках 2K/Retina (итог 2000×1500).
// Кейсы «до/после» рендерятся 7:5 (1960×1400 → 1680×1200) под окно сравнения.
const BASE = process.env.DEM_RENDER_BASE || 'http://127.0.0.1:5173';
const STUDIO = `${BASE.replace(/\/$/, '')}/scripts/studio/render.html`;

const WORK_IDS = ['handle', 'map', 'rose', 'housing', 'gyroid'];
const CASE_IDS = ['handle-before', 'handle-after'];

const workJobs = WORK_IDS.map((id) => ({
  name: `work-${id}`,
  scene: `work-${id}`,
  out: `public/images/work-${id}.webp`,
  raw: [2200, 1650],
  target: [2000, 1500],
  reframe: true,
}));
const caseJobs = CASE_IDS.map((id) => ({
  name: `case-${id.startsWith('handle') ? 'item' : 'photo'}-${id.endsWith('before') ? 'before' : 'after'}`,
  scene: `example-${id}`,
  out: `public/images/case-${id.startsWith('handle') ? 'item' : 'photo'}-${id.endsWith('before') ? 'before' : 'after'}.webp`,
  raw: [1960, 1400],
  target: [1680, 1200],
  reframe: false,
}));
const jobs = [...workJobs, ...caseJobs];
const only = process.argv.slice(2);
const selected = only.length ? jobs.filter((j) => only.some((o) => j.name.includes(o))) : jobs;

async function reframeWork(png, [targetW, targetH]) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const bg = [data[0], data[1], data[2]];
  let minX = info.width;
  let minY = info.height;
  let maxX = 0;
  let maxY = 0;
  const threshold = 12;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 3;
      const diff = Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]);
      if (diff > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return png;
  const pad = Math.round(info.width * 0.012);
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(info.width - 1, maxX + pad);
  maxY = Math.min(info.height - 1, maxY + pad);
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const fillW = 0.82;
  const fillH = 0.82;
  const scale = Math.min((targetW * fillW) / bw, (targetH * fillH) / bh);
  const rw = Math.round(bw * scale);
  const rh = Math.round(bh * scale);
  const resized = await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } })
    .extract({ left: minX, top: minY, width: bw, height: bh })
    .resize(rw, rh, { kernel: 'lanczos3' })
    .png()
    .toBuffer();
  const left = Math.round((targetW - rw) / 2);
  const top = Math.round((targetH - rh) / 2);
  return sharp({ create: { width: targetW, height: targetH, channels: 3, background: { r: bg[0], g: bg[1], b: bg[2] } } })
    .composite([{ input: resized, left, top }])
    .png()
    .toBuffer();
}

fs.mkdirSync('public/images', { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'],
});
let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('[console.error]', m.text());
  });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(STUDIO, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  page.setDefaultTimeout(120000);

  for (const job of selected) {
    const t0 = Date.now();
    try {
      const dataUrl = await page.evaluate(
        ({ scene, width, height }) => window.__render(scene, { width, height }),
        { scene: job.scene, width: job.raw[0], height: job.raw[1] },
      );
      const raw = Buffer.from(dataUrl.split(',')[1], 'base64');
      let image = raw;
      if (job.reframe) image = await reframeWork(raw, job.target);
      const info = await sharp(image)
        .resize(job.target[0], job.target[1], { fit: 'cover', kernel: 'lanczos3' })
        .sharpen({ sigma: 0.65, m1: 0.8, m2: 1.2 })
        .webp({ quality: 88, effort: 6, smartSubsample: true })
        .toFile(job.out);
      console.log('OK', job.name, `${job.target[0]}x${job.target[1]}`, `${Math.round(info.size / 1024)} KB`, `${((Date.now() - t0) / 1000).toFixed(1)}s`);
    } catch (error) {
      failed += 1;
      console.log('ERROR', job.name, String(error?.message || error).slice(0, 300));
    }
  }
  await page.close();
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
