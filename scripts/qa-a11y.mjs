import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

// Доступность сайта в двух темах (тёмная и светлая): desktop 1440, mobile 390 и диалог мессенджера.
const BASE = process.argv[2] || 'http://127.0.0.1:5173/';
const axeSource = fs.readFileSync(path.resolve('node_modules/axe-core/axe.min.js'), 'utf8');
const MODES = ['dark', 'light'];

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--hide-scrollbars', '--enable-unsafe-swiftshader'],
});

async function audit(page, label) {
  await page.evaluate(axeSource);
  const res = await page.evaluate(async () => {
    return await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
      rules: { 'color-contrast': { enabled: true }, region: { enabled: false } },
    });
  });
  console.log(`\n=== ${label}: violations ${res.violations.length}, incomplete ${res.incomplete.length}`);
  for (const v of res.violations) {
    console.log(`- [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length})`);
    for (const n of v.nodes.slice(0, 6)) {
      console.log('   ', n.target.join(' '), '|', (n.failureSummary || '').replace(/\s+/g, ' ').slice(0, 220));
    }
  }
  for (const v of res.incomplete.slice(0, 6)) {
    console.log(`  (incomplete) ${v.id}: ${v.nodes.length} nodes — ${v.nodes[0]?.target?.join(' ')}`);
  }
  return res.violations.length;
}

let total = 0;
for (const mode of MODES) {
  const label = mode === 'dark' ? 'тёмная тема' : 'светлая тема';
  for (const cfg of [
    { label: 'desktop 1440', width: 1440, height: 950 },
    { label: 'mobile 390', width: 390, height: 844, mobile: true },
  ]) {
    const context = await browser.newContext({
      viewport: { width: cfg.width, height: cfg.height },
      locale: 'ru-RU',
      isMobile: Boolean(cfg.mobile),
      hasTouch: Boolean(cfg.mobile),
    });
    const page = await context.newPage();
    await page.addInitScript((m) => {
      try {
        localStorage.setItem('demprint.mode', m);
      } catch {}
    }, mode);
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1400);
    total += await audit(page, `${label} · ${cfg.label}`);

    // Диалог мессенджера
    await page.evaluate(() => document.querySelector('[data-open-messenger]')?.click());
    await page.waitForTimeout(400);
    total += await audit(page, `${label} · ${cfg.label} + messenger dialog`);
    await page.keyboard.press('Escape');
    await context.close();
  }
}
await browser.close();
console.log('\nTOTAL violations:', total);
if (total > 0) process.exitCode = 1;
