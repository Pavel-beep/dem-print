import { chromium } from 'playwright-core';
import fs from 'node:fs';

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const page = await browser.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push(e.message));
page.on('console', (m) => m.type() === 'error' && logs.push(m.text()));
await page.goto('http://127.0.0.1:5173/export.html', { waitUntil: 'load' });
await page.waitForFunction(() => window.__stlReady === true || Boolean(window.__stlError), { timeout: 60000 });
const err = await page.evaluate(() => window.__stlError || null);
if (err) {
  console.error('export error', err, logs);
  process.exit(1);
}
const { b64, info } = await page.evaluate(() => ({ b64: window.__stlBase64, info: window.__stlInfo }));
fs.mkdirSync('public/models', { recursive: true });
fs.writeFileSync('public/models/dragon-sample.stl', Buffer.from(b64, 'base64'));
console.log('saved public/models/dragon-sample.stl', info, logs);
await browser.close();
