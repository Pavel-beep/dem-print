import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const b64 = (file, mime) => `data:${mime};base64,${fs.readFileSync(path.join(root, file)).toString('base64')}`;
const fontGeologica = b64('public/fonts/geologica-var.woff2', 'font/woff2');
const fontGolos = b64('public/fonts/golos-text-var.woff2', 'font/woff2');
const image = b64('public/images/work-ammonite.webp', 'image/webp');

const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
@font-face{font-family:'Geologica';src:url('${fontGeologica}') format('woff2');font-weight:100 900;font-display:block}
@font-face{font-family:'Golos Text';src:url('${fontGolos}') format('woff2');font-weight:400 900;font-display:block}
*{box-sizing:border-box}
html,body{margin:0;width:1200px;height:630px;background:#F2F0EA;overflow:hidden}
.card{position:relative;width:1200px;height:630px;display:grid;grid-template-columns:632px 568px;gap:0;padding:50px 44px 48px 60px;font-family:'Golos Text',sans-serif;color:#15191C;background:
  radial-gradient(58% 62% at 88% 4%,rgba(13,227,131,.26),transparent 65%),
  radial-gradient(rgba(21,25,28,.16) 1px,transparent 1.2px) 0 0/22px 22px,#F2F0EA}
.left{display:flex;flex-direction:column;justify-content:space-between;padding-right:26px}
.logo{display:flex;align-items:center;gap:11px;font-family:'Geologica';font-weight:700;font-variation-settings:'SHRP' 96;font-size:30px;letter-spacing:-0.03em}
.logo svg{display:block;flex:0 0 auto}
h1{margin:0;font-family:'Geologica';font-weight:700;font-variation-settings:'SHRP' 88;font-size:50px;line-height:1.04;letter-spacing:-0.03em}
h1 mark{background:#0DE383;color:#15191C;padding:0 .12em .06em;border-radius:.14em}
.bottom{display:flex;flex-direction:column;gap:14px}
.tags{display:flex;flex-wrap:wrap;gap:8px}
.tag{display:inline-flex;align-items:center;height:42px;padding:0 16px;border:1px solid rgba(21,25,28,.24);border-radius:999px;background:rgba(251,250,247,.7);font-weight:500;font-size:17px;white-space:nowrap}
.tag--amber{background:#0DE383;border-color:#0CB86B;color:#15191C;font-weight:600;box-shadow:0 8px 18px -10px rgba(13,227,131,.8)}
.right{position:relative;overflow:hidden;border:1px solid rgba(21,25,28,.13);border-radius:28px;background:#DEDDD7;box-shadow:0 34px 60px -34px rgba(16,19,22,.5)}
.right img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:52% 50%}
.credit{position:absolute;left:18px;bottom:16px;padding:8px 13px;border:1px solid rgba(21,25,28,.08);border-radius:999px;background:rgba(251,250,247,.9);font-size:14px;font-weight:500}
</style></head><body>
<div class="card">
  <div class="left">
    <div class="logo">
      <svg width="34" height="34" viewBox="0 0 28 28" aria-hidden="true"><path d="M14 3.2 23.8 8.6v10.8L14 24.8 4.2 19.4V8.6L14 3.2Z" fill="none" stroke="#15191C" stroke-width="1.7" stroke-linejoin="round"/><path d="M4.2 8.6 14 14.2l9.8-5.6M14 14.2v10.6" fill="none" stroke="#15191C" stroke-width="1.7" stroke-linejoin="round"/><path d="M14 3.2 23.8 8.6 14 14.2 4.2 8.6 14 3.2Z" fill="#0DE383"/></svg>
      DEM print
    </div>
    <div>
      <h1>3D-печать из <mark>смолы</mark>: миниатюры, фигурки и прочие мелкие детали</h1>
    </div>
    <div class="bottom">
      <div class="tags"><span class="tag tag--amber">Phrozen Sonic Mega 8K S</span><span class="tag">330 × 185 × 300 мм</span><span class="tag">0,05 мм</span></div>
    </div>
  </div>
  <div class="right">
    <img src="${image}" alt="">
    <span class="credit">Аммонит · слой 0,05 мм · 60 мм</span>
  </div>
</div>
</body></html>`;

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--hide-scrollbars', '--force-color-profile=srgb', '--allow-file-access-from-files'],
});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(400);
await page.screenshot({ path: 'public/images/og.jpg', type: 'jpeg', quality: 90 });
await browser.close();
console.log('og.jpg saved');
