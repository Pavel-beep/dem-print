import { chromium } from 'playwright-core';
import sharp from 'sharp';
import fs from 'node:fs';

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--hide-scrollbars', '--force-color-profile=srgb', '--enable-unsafe-swiftshader'],
});

async function shot(width, height, dsf, out) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dsf, locale: 'ru-RU' });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.printer.is-live', { timeout: 30000 });
  // Своя GLB-модель (медальон с поддержками) подгружается после старта сцены — ждём её.
  await page.waitForSelector('[data-printer].has-custom-model', { timeout: 12000 }).catch(() => {});
  // Кадр для постера — середина печати (слой ~440 из 880) — ловим по data-layer.
  await page.waitForFunction(
    () => {
      const layer = Number(document.querySelector('[data-printer]')?.dataset.layer || '-1');
      return layer >= 430 && layer <= 455;
    },
    null,
    { timeout: 15000 },
  );
  // Постер для «бесшовного» героя: только WebGL-сцена с прозрачным фоном,
  // без подложки, рамки, фоновых пятен и зерна страницы.
  await page.addStyleTag({
    content: `
      html, body, main, section, .hero, .hero__grid, .container { background: transparent !important; }
      body::after, .hero::before, .hero::after, .header, .slide-nav, .mode-switch, .mobile-cta { display: none !important; }
      .printer, .printer__stage { background: transparent !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; }
      .hero .printer__stage::before { display: none !important; }
      .printer__poster { display: none !important; }
      .printer__canvas { opacity: 1 !important; }
    `,
  });
  await page.waitForTimeout(120);
  const buf = await page.locator('[data-printer-stage]').screenshot({ type: 'png', omitBackground: true });
  const info = await sharp(buf).webp({ quality: 86, effort: 6 }).toFile(out);
  console.log(out, `${info.width}x${info.height}`, `alpha=${await sharp(out).metadata().then((m) => m.hasAlpha)}`, `${Math.round(info.size / 1024)} KB`);
  await context.close();
}

await shot(1440, 950, 2, 'public/images/hero-poster.webp');
await shot(390, 844, 2, 'public/images/hero-poster-mobile.webp');
await browser.close();
