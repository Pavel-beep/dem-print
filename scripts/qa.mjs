import { chromium } from 'playwright-core';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

// Функциональная проверка сайта: node scripts/qa.mjs [url]
const BASE = process.argv[2] || 'http://127.0.0.1:5173/';
// Сохранённые кадры фото из редактора (?frames=1) — проверки сверяются с файлом, а не с 1×/0.
const savedFrames = JSON.parse(fs.readFileSync(new URL('../src/case-frames.json', import.meta.url), 'utf8'));
const photoBeforeFrame = { scale: 1, x: 0, y: 0, ...(savedFrames.photo?.before ?? {}) };
const photoAfterFrame = { scale: 1, x: 0, y: 0, ...(savedFrames.photo?.after ?? {}) };
const frameVars = (f) => [String(f.scale), `${f.x}%`, `${f.y}%`];
const framePosText = (f) => `Сдвиг: X ${Number(f.x).toFixed(1)}% · Y ${Number(f.y).toFixed(1)}%`;
const frameScaleText = (f) => `${Number(f.scale).toFixed(2)}×`;
const OUT = 'C:/Users/pavel/AppData/Local/Temp/opencode/qa';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--hide-scrollbars', '--force-color-profile=srgb', '--enable-unsafe-swiftshader'],
});

let checks = 0;
const ok = (name, cond, extra = '') => {
  checks += 1;
  if (!cond) {
    console.error('FAIL', name, extra);
    process.exitCode = 1;
  } else {
    console.log('ok  ', name);
  }
};

async function newPage(opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 1440, height: 950 },
    deviceScaleFactor: opts.dsf || 1,
    locale: 'ru-RU',
    reducedMotion: opts.reducedMotion || 'no-preference',
    javaScriptEnabled: opts.js !== false,
    permissions: opts.permissions || ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  // По умолчанию большинство проверок идёт в светлой теме; opts.mode = 'default'
  // оставляет тему по умолчанию (тёмную), opts.mode = 'dark' — принудительно тёмную.
  if (opts.js !== false && opts.mode !== 'default') {
    const mode = opts.mode || 'light';
    await context.addInitScript((m) => {
      try {
        localStorage.setItem('demprint.mode', m);
      } catch {}
    }, mode);
  }
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('requestfailed', (r) => {
    // Плановые обрывы загрузки при переходах/перезагрузке — не ошибка сайта
    if ((r.failure()?.errorText || '') === 'net::ERR_ABORTED') return;
    errors.push('REQFAIL ' + r.url());
  });
  await page.goto(BASE, { waitUntil: opts.js === false ? 'load' : 'networkidle' });
  return { context, page, errors };
}

/* ================= 1. Десктоп: герой, симуляция ================= */
{
  const { context, page, errors } = await newPage();
  await page.waitForSelector('.printer.is-live', { timeout: 25000 });
  await page.waitForSelector('[data-printer].has-custom-model', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2700);
  const hero = await page.evaluate(() => {
    const layer = Number(document.querySelector('[data-printer]')?.dataset.layer ?? -1);
    return {
      layer,
      controlsGone:
        !document.querySelector('[data-printer-range]') &&
        !document.querySelector('[data-printer-play]') &&
        !document.querySelector('.range-wrap') &&
        !document.querySelector('.printer__play'),
      labelsGone: document.querySelectorAll('.printer__label').length === 0 && !document.querySelector('.printer__labels'),
      h1: document.querySelector('h1').textContent,
      lead: document.querySelector('.hero__lead').textContent,
      specs: [...document.querySelectorAll('.hero__spec-value')].map((e) => e.textContent.replace(/\u00a0/g, ' ')),
      schemes: (() => {
        const list = document.querySelector('.hero__specs');
        if (!list) return null;
        const cards = [...list.querySelectorAll('.hero__spec')];
        const actions = document.querySelector('.hero__actions').getBoundingClientRect();
        const specs = list.getBoundingClientRect();
        const schemes = cards.map((card) => card.querySelector('.hero__spec-scheme'));
        const svgs = [...list.querySelectorAll('.hero__spec-scheme svg')];
        return {
          count: cards.length,
          schemes: schemes.filter(Boolean).length,
          svgs: svgs.length,
          shown: schemes.every((s) => s && getComputedStyle(s).display !== 'none' && s.getBoundingClientRect().height > 20),
          hidden: schemes.every((s) => s && s.getAttribute('aria-hidden') === 'true') && svgs.every((svg) => svg.getAttribute('aria-hidden') === 'true'),
          fits: specs.top >= actions.bottom - 1 && specs.bottom <= window.innerHeight - 10,
          noOverflow: cards.every((c) => c.scrollWidth <= c.clientWidth + 1),
        };
      })(),
      note: document.querySelector('.hero__note'),
      modelUrl: document.querySelector('[data-printer]')?.dataset.model || '',
      modelYaw: document.querySelector('[data-printer]')?.dataset.modelYaw || '',
      customModel: Boolean(document.querySelector('[data-printer]')?.classList.contains('has-custom-model')),
      sections: [...document.querySelectorAll('main > section')].map((s) => s.id),
    };
  });
  ok('герой: новый H1 и подзаголовок', hero.h1 === '3D-печать из смолы: миниатюры, фигурки и прочие мелкие детали' && hero.lead === 'Превратим вашу 3D-модель, фото или идею в реальность.', hero.h1 + ' | ' + hero.lead);
  ok('герой: базовая GLB-модель медальона загружена', hero.modelUrl?.endsWith('/models/medallion.glb') && hero.modelYaw === '180' && hero.customModel, JSON.stringify({ modelUrl: hero.modelUrl, modelYaw: hero.modelYaw, customModel: hero.customModel }));
  ok('герой: параметры Phrozen Sonic Mega 8K S', hero.specs.join('|') === '0,03–0,10 мм|330 × 185 × 300 мм|0,05 мм', JSON.stringify(hero.specs));
  ok(
    'герой: у каждой характеристики одна карточка со схемой (3 шт., без наложения и переполнения)',
    Boolean(hero.schemes) && hero.schemes.count === 3 && hero.schemes.schemes === 3 && hero.schemes.svgs === 3 && hero.schemes.shown && hero.schemes.hidden && hero.schemes.fits && hero.schemes.noOverflow,
    JSON.stringify(hero.schemes),
  );
  ok('герой: текстовая сноска убрана', hero.note === null);
  ok('структура: расчёт до работ, «Как заказать» убран, без слоёв, материалов и ограничений', hero.sections.join() === 'top,calc,works,cases,faq,contacts', hero.sections.join());
  ok('герой: непрерывное автопроигрывание без ползунка и кнопок', hero.controlsGone && hero.layer > 150 && hero.layer < 1050, JSON.stringify({ layer: hero.layer, controlsGone: hero.controlsGone }));
  ok('герой: подписи «Ваша модель» и «УФ лампа» убраны', hero.labelsGone);
  const emeraldType = await page.evaluate(() => {
    const rect = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? [Math.round(r.left), Math.round(r.right)] : null; };
    const title = getComputedStyle(document.querySelector('.hero__title'));
    const lead = getComputedStyle(document.querySelector('.hero__lead'));
    const btns = [...document.querySelectorAll('.hero__actions .hero__btn')].map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; });
    return {
      titleFont: title.fontFamily,
      titleTransform: title.textTransform,
      leadFont: lead.fontFamily,
      bodyFont: getComputedStyle(document.body).fontFamily,
      navFont: getComputedStyle(document.querySelector('.header__link')).fontFamily,
      h2Transform: getComputedStyle(document.querySelector('.works .h2')).textTransform,
      actions: rect('.hero__actions'),
      specs: rect('.hero__specs'),
      btns,
    };
  });
  ok(
    'изумруд: шрифт как в «Неоне» — моноширинный текст, заглавные заголовки Geologica',
    emeraldType.titleFont.includes('Geologica') && emeraldType.titleTransform === 'uppercase' && emeraldType.h2Transform === 'uppercase' &&
      emeraldType.leadFont.includes('ui-monospace') && emeraldType.bodyFont.includes('ui-monospace') && emeraldType.navFont.includes('ui-monospace'),
    JSON.stringify(emeraldType),
  );
  ok(
    'изумруд: кнопки героя выровнены по ширине с карточками характеристик',
    Boolean(emeraldType.actions && emeraldType.specs) && emeraldType.actions[0] === emeraldType.specs[0] && emeraldType.actions[1] === emeraldType.specs[1] &&
      emeraldType.btns.length === 2 && Math.abs(emeraldType.btns[0][0] - emeraldType.actions[0]) <= 1 && Math.abs(emeraldType.btns[1][1] - emeraldType.actions[1]) <= 1 &&
      Math.abs((emeraldType.btns[0][1] - emeraldType.btns[0][0]) - (emeraldType.btns[1][1] - emeraldType.btns[1][0])) <= 2,
    JSON.stringify({ actions: emeraldType.actions, specs: emeraldType.specs, btns: emeraldType.btns }),
  );
  await page.screenshot({ path: `${OUT}/01-hero.png` });

  // Бесшовный герой: у сцены нет фона/рамки/скруглений, края канваса растворяются,
  // а сама сцена вписана в кадр — ни принтер, ни тени, ни подиум не обрезаны.
  const seamless = await page.evaluate(() => {
    const st = getComputedStyle(document.querySelector('.hero .printer__stage'));
    const pr = getComputedStyle(document.querySelector('.hero .printer'));
    const cv = getComputedStyle(document.querySelector('.printer__canvas'));
    const glow = getComputedStyle(document.querySelector('.hero .printer__stage'), '::before');
    return {
      stageBg: st.backgroundImage,
      stageBgColor: st.backgroundColor,
      stageOverflow: st.overflow,
      stageRadius: st.borderRadius,
      printerBg: pr.backgroundColor,
      printerBgImage: pr.backgroundImage,
      printerBorder: pr.borderTopWidth,
      printerShadow: pr.boxShadow,
      canvasMask: cv.maskImage || cv.webkitMaskImage || '',
      glowBg: glow.backgroundImage,
    };
  });
  ok(
    'изумруд: герой бесшовный — без окна и фона, мягкое свечение и растворяющиеся края сцены',
    seamless.stageBg === 'none' && seamless.stageBgColor === 'rgba(0, 0, 0, 0)' && seamless.stageOverflow === 'visible' && seamless.stageRadius === '0px' &&
      seamless.printerBg === 'rgba(0, 0, 0, 0)' && seamless.printerBgImage === 'none' && seamless.printerBorder === '0px' && seamless.printerShadow === 'none' &&
      seamless.canvasMask.includes('linear-gradient') && seamless.glowBg.includes('radial-gradient'),
    JSON.stringify(seamless),
  );
  {
    // Сырой канвас на прозрачном фоне (без масок и подложек): крайние строки и столбцы прозрачны.
    const iso = await page.addStyleTag({
      content: `
        html, body, main, section, .hero, .hero__grid, .container { background: transparent !important; }
        body::after, .hero::before, .hero::after, .header, .slide-nav, .mode-switch, .mobile-cta { display: none !important; }
        .printer, .printer__stage { background: transparent !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; }
        .hero .printer__stage::before { display: none !important; }
        .printer__poster { display: none !important; }
        .printer__canvas { opacity: 1 !important; -webkit-mask-image: none !important; mask-image: none !important; }
      `,
    });
    await page.waitForTimeout(220);
    const sb = await page.locator('[data-printer-stage]').boundingBox();
    const raw = await page.screenshot({
      type: 'png',
      omitBackground: true,
      clip: { x: Math.round(sb.x), y: Math.round(sb.y), width: Math.round(sb.width), height: Math.round(sb.height) },
    });
    await iso.evaluate((el) => el.remove());
    const { data, info } = await sharp(raw).raw().toBuffer({ resolveWithObject: true });
    const ch = info.channels;
    const { width: W, height: H } = info;
    const edgeMax = (idx) => {
      let m = 0;
      for (let i = 0; i < idx.length; i++) {
        const a = data[idx[i] * ch + (ch - 1)];
        if (a > m) m = a;
      }
      return m;
    };
    const top = edgeMax(Array.from({ length: W }, (_, i) => i));
    const bottom = edgeMax(Array.from({ length: W }, (_, i) => (H - 1) * W + i));
    const left = edgeMax(Array.from({ length: H }, (_, i) => i * W));
    const right = edgeMax(Array.from({ length: H }, (_, i) => i * W + W - 1));
    let inside = 0;
    for (let y = Math.floor(H * 0.3); y < Math.floor(H * 0.7); y += 2) {
      for (let x = Math.floor(W * 0.2); x < Math.floor(W * 0.6); x += 2) {
        if (data[(y * W + x) * ch + (ch - 1)] > 200) inside++;
      }
    }
    ok(
      'изумруд: сцена принтера не обрезана краями канваса (края прозрачные, внутри — принтер)',
      ch === 4 && inside > 2000 && top <= 2 && bottom <= 2 && left <= 24 && right <= 24,
      JSON.stringify({ W, H, ch, inside, top, bottom, left, right }),
    );
  }

  // Сцена без подписей: положение готовой модели проверяем по картинке сцены —
  // на правой части подиума появляется тёмная фигурка (доля тёмных пикселей растёт).
  const stageShot = page.locator('[data-printer-stage]');
  const darkShare = async (buf) => {
    const { data, info } = await sharp(buf).greyscale().raw().toBuffer({ resolveWithObject: true });
    const x0 = Math.floor(info.width * 0.68);
    const x1 = Math.floor(info.width * 0.9);
    const y0 = Math.floor(info.height * 0.48);
    const y1 = Math.floor(info.height * 0.9);
    let dark = 0;
    let total = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        total += 1;
        if (data[y * info.width + x] < 220) dark += 1;
      }
    }
    return dark / total;
  };
  // Доля заметно различающихся пикселей правой части сцены (подиум с моделью) между кадрами.
  const regionDiff = async (a, b) => {
    const A = await sharp(a).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const B = await sharp(b).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: W, height: H, channels: C } = A.info;
    const x0 = Math.floor(W * 0.64);
    const x1 = Math.floor(W * 0.95);
    const y0 = Math.floor(H * 0.4);
    const y1 = Math.floor(H * 0.94);
    let diff = 0;
    let total = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * W + x) * C;
        const d = Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]);
        if (d > 45) diff += 1;
        total += 1;
      }
    }
    return { diff, share: Number((diff / total).toFixed(4)) };
  };
  const printShare = await darkShare(await stageShot.screenshot({ type: 'png' }));

  // Печать доходит до 880 слоёв, затем колпак открывается, модель отрывается и улетает на подиум справа.
  await page.waitForFunction(() => Number(document.querySelector('[data-printer]')?.dataset.layer ?? -1) >= 880, null, { timeout: 9000 });
  const tMax = Date.now();
  const waitTo = async (ms) => {
    const left = ms - (Date.now() - tMax);
    if (left > 0) await page.waitForTimeout(left);
  };
  const fullLayer = Number(await page.evaluate(() => document.querySelector('[data-printer]')?.dataset.layer ?? -1));
  ok('герой: печать доходит до 880 слоёв (44 мм при слое 0,05 мм — высота медальона)', fullLayer >= 880, String(fullLayer));
  const openShare = await darkShare(await stageShot.screenshot({ type: 'png' }));
  await waitTo(2500);
  const parkedBuf = await stageShot.screenshot({ type: 'png' });
  const parkedShare = await darkShare(parkedBuf);
  ok('герой: модель ушла на подиум справа', parkedShare > openShare + 0.2 && printShare < 0.25 && openShare < 0.25, JSON.stringify({ printShare, openShare, parkedShare }));
  ok('герой: пока колпак открывается, модель ещё под платформой', Math.abs(openShare - printShare) < 0.03, JSON.stringify({ printShare, openShare }));
  await page.locator('[data-printer-stage]').screenshot({ path: `${OUT}/02-hero-parked.png` });

  // После съёма модель на подиуме качается: сначала в одну сторону, затем в другую, и только
  // вернувшись в исходную позу, упаковывается (пики поворота — 3650 и 4350 мс от конца печати).
  await waitTo(3650);
  const spinPlusBuf = await stageShot.screenshot({ type: 'png' });
  await page.locator('[data-printer-stage]').screenshot({ path: `${OUT}/02a-hero-spin-plus.png` });
  await waitTo(4350);
  const spinMinusBuf = await stageShot.screenshot({ type: 'png' });
  await page.locator('[data-printer-stage]').screenshot({ path: `${OUT}/02a-hero-spin-minus.png` });
  const swingPlus = await regionDiff(parkedBuf, spinPlusBuf);
  const swingMinus = await regionDiff(parkedBuf, spinMinusBuf);
  const swingBoth = await regionDiff(spinPlusBuf, spinMinusBuf);
  ok(
    'герой: модель на подиуме поворачивается сначала в одну сторону, затем в другую (обе позы отличаются от исходной и друг от друга)',
    swingPlus.diff > 3000 && swingMinus.diff > 3000 && swingBoth.diff > 5000,
    JSON.stringify({ swingPlus, swingMinus, swingBoth }),
  );

  // Модель не исчезает: вернувшись в исходную позу, она упаковывается — вокруг неё поднимается
  // коробка, закрывается крышка, коробка уезжает вправо (упаковка ускорена в 2 раза).
  await waitTo(5700);
  const boxedShare = await darkShare(await stageShot.screenshot({ type: 'png' }));
  await page.locator('[data-printer-stage]').screenshot({ path: `${OUT}/02b-hero-boxed.png` });
  await waitTo(6850);
  const goneShare = await darkShare(await stageShot.screenshot({ type: 'png' }));
  ok('герой: модель упаковывается в коробку', boxedShare > openShare + 0.2 && boxedShare > 0.2, JSON.stringify({ openShare, boxedShare }));
  ok('герой: коробка с моделью увозится со сцены', goneShare < 0.2 && boxedShare - goneShare > 0.4, JSON.stringify({ boxedShare, goneShare }));
  await page.waitForFunction(
    () => {
      const layer = Number(document.querySelector('[data-printer]')?.dataset.layer ?? -1);
      return layer > 0 && layer < 400;
    },
    null,
    { timeout: 6000 },
  );
  const restarted = await page.evaluate(() => ({ layer: Number(document.querySelector('[data-printer]')?.dataset.layer ?? -1) }));
  ok('герой: платформа опустилась и печать началась заново', restarted.layer > 0 && restarted.layer < 400, JSON.stringify(restarted));

  /* ---------- Наши работы: карточки-карусель ---------- */
  await page.locator('#works').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1050);
  await page.waitForFunction(() => [...document.querySelectorAll('#works .work img')].every((img) => img.complete && img.naturalWidth >= 1500), null, { timeout: 8000 }).catch(() => {});
  const worksHead = await page.evaluate(() => ({ title: document.querySelector('#works-title').textContent, lead: document.querySelector('.works__lead')?.textContent || '' }));
  ok('работы: заголовок «Наши работы» и описание услуг мастерской', worksHead.title === 'Наши работы' && worksHead.lead === 'Печатаем слоем от 0,03 мм: миниатюры, фигурки, прототипы и небольшие серии. Стандартная серая, чёрная, и черная резиноподобная смолы, грунтовка и покраска по запросу.', JSON.stringify(worksHead));

  const cardsInfo = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#works .work')];
    const zhukov = cards.find((c) => c.dataset.work === 'zhukov');
    const stage = document.querySelector('[data-carousel-viewport]')?.getBoundingClientRect();
    const activeEl = document.querySelector('#works .work[data-pos="0"]');
    const sideEl = document.querySelector('#works .work[data-pos="1"]');
    const sideLeftEl = document.querySelector('#works .work[data-pos="-1"]');
    const a = activeEl?.querySelector('.work__card')?.getBoundingClientRect();
    const b = sideEl?.querySelector('.work__card')?.getBoundingClientRect();
    const c = sideLeftEl?.querySelector('.work__card')?.getBoundingClientRect();
    const rightVisible = a && b && stage ? Math.max(0, Math.min(b.right, stage.right) - Math.max(b.left, a.right)) : 0;
    const leftVisible = a && c && stage ? Math.max(0, Math.min(c.right, a.left) - Math.max(c.left, stage.left)) : 0;
    const sideStyle = sideEl?.querySelector('.work__card') ? getComputedStyle(sideEl.querySelector('.work__card')) : null;
    const activeStyle = activeEl ? getComputedStyle(activeEl) : null;
    return {
      total: cards.length,
      title: zhukov?.querySelector('.work__title')?.textContent,
      labels: [...(zhukov?.querySelectorAll('.work__spec-label') ?? [])].map((e) => e.textContent),
      values: [...(zhukov?.querySelectorAll('.work__spec-value') ?? [])].map((e) => e.textContent),
      bodyText: zhukov?.querySelector('.work__body')?.textContent ?? '',
      bodyChildren: zhukov ? [...zhukov.querySelector('.work__body').children].map((e) => e.className) : [],
      busts: cards.slice(0, 3).map((c) => ({
        id: c.dataset.work,
        title: c.querySelector('.work__title')?.textContent,
        image: c.querySelector('img')?.getAttribute('src'),
        alt: c.querySelector('img')?.getAttribute('alt'),
        values: [...c.querySelectorAll('.work__spec-value')].map((e) => e.textContent).join('|'),
      })),
      carouselReady: document.querySelector('[data-carousel]')?.classList.contains('is-ready'),
      activeWidth: a ? Math.round(a.width) : 0,
      sideWidth: b ? Math.round(b.width) : 0,
      stageHeight: stage ? Math.round(stage.height) : 0,
      rightVisible: Math.round(rightVisible),
      leftVisible: Math.round(leftVisible),
      sideOpacity: sideStyle?.opacity ?? '',
      activeOpacity: activeStyle?.opacity ?? '',
      sideFilter: sideStyle?.filter ?? '',
      sideWrapFilter: sideEl ? getComputedStyle(sideEl).filter : '',
      naturalWidths: cards.map((card) => card.querySelector('img')?.naturalWidth ?? 0),
      filtersGone: !document.querySelector('.works__filters') && !document.querySelector('[data-work-filter]'),
      lightboxGone: !document.querySelector('[data-work-dialog]'),
      openButtons: document.querySelectorAll('.work__open, [data-work-open]').length,
      cardButtons: document.querySelectorAll('#works .work button, #works .work a').length,
    };
  });
  ok('работы: всего 8 карточек', cardsInfo.total === 8, String(cardsInfo.total));
  ok(
    'работы: в карточке только название, тип смолы, тип покрытия, слой и время печати',
    cardsInfo.carouselReady &&
      cardsInfo.title === 'Жуков бюст' &&
      cardsInfo.labels.join('|') === 'Тип смолы|Тип покрытия|Слой|Время печати' &&
      cardsInfo.values.join('|') === 'Стандартная серая|Без покрытия|0,05 мм|9 ч 50 мин' &&
      JSON.stringify(cardsInfo.bodyChildren) === JSON.stringify(['work__title', 'work__specs']) &&
      !/Миниатюры|60 мм|90 BYN|3 дня|Высота/.test(cardsInfo.bodyText),
    JSON.stringify(cardsInfo),
  );
  ok(
    'работы: первые три карточки заменены бюстами — Жуков, Маргелов, Десантник',
    JSON.stringify(cardsInfo.busts.map((b) => b.id)) === JSON.stringify(['zhukov', 'margelov', 'desantnik']) &&
      cardsInfo.busts.map((b) => b.title).join('|') === 'Жуков бюст|Маргелов бюст|Десантник бюст' &&
      ['/images/work-zhukov.webp', '/images/work-margelov.webp', '/images/work-desantnik.webp'].every((suffix, i) => cardsInfo.busts[i]?.image?.endsWith(suffix)) &&
      cardsInfo.busts[0].values === 'Стандартная серая|Без покрытия|0,05 мм|9 ч 50 мин' &&
      cardsInfo.busts[1].values === 'Стандартная серая|Без покрытия|0,05 мм|10 ч' &&
      cardsInfo.busts[2].values === 'Стандартная серая|Без покрытия|0,05 мм|10 ч' &&
      cardsInfo.busts.every((b) => b.alt && b.alt.length > 20),
    JSON.stringify(cardsInfo.busts),
  );
  ok('работы: категории и фильтры убраны', cardsInfo.filtersGone && cardsInfo.cardButtons === 0, JSON.stringify({ filters: !cardsInfo.filtersGone, buttons: cardsInfo.cardButtons }));
  ok('работы: увеличенного фото при нажатии больше нет', cardsInfo.lightboxGone && cardsInfo.openButtons === 0, JSON.stringify({ lightboxGone: cardsInfo.lightboxGone, openButtons: cardsInfo.openButtons }));
  ok(
    'работы: крупные карточки, соседи близко к главной и затемнены',
    cardsInfo.carouselReady &&
      cardsInfo.activeWidth >= 440 &&
      cardsInfo.sideWidth >= 380 &&
      cardsInfo.stageHeight >= 540 &&
      cardsInfo.rightVisible >= cardsInfo.sideWidth * 0.7 &&
      cardsInfo.rightVisible <= cardsInfo.sideWidth * 0.93 &&
      cardsInfo.leftVisible >= cardsInfo.sideWidth * 0.7 &&
      cardsInfo.leftVisible <= cardsInfo.sideWidth * 0.93 &&
      cardsInfo.sideOpacity === '1' &&
      cardsInfo.activeOpacity === '1' &&
      cardsInfo.sideWrapFilter === 'none' &&
      cardsInfo.sideFilter !== 'none',
    JSON.stringify({ aw: cardsInfo.activeWidth, sw: cardsInfo.sideWidth, sh: cardsInfo.stageHeight, rv: cardsInfo.rightVisible, lv: cardsInfo.leftVisible, op: cardsInfo.sideOpacity, flt: cardsInfo.sideFilter, wrapFlt: cardsInfo.sideWrapFilter }),
  );
  ok(
    'работы: исходники карточек высокого разрешения (чётче на 2K)',
    cardsInfo.carouselReady && cardsInfo.naturalWidths.length === 8 && cardsInfo.naturalWidths.every((w) => w >= 1500),
    JSON.stringify(cardsInfo.naturalWidths),
  );

  const carouselState = async () =>
    page.evaluate(() => ({
      count: document.querySelector('[data-carousel-count]')?.textContent,
      active: document.querySelector('#works .work[data-pos="0"]')?.dataset.work,
      positions: [...document.querySelectorAll('#works .work')].map((w) => `${w.dataset.work}:${w.dataset.pos ?? '-'}`).join(','),
      dots: document.querySelectorAll('.carousel__dot').length,
      shown: [...document.querySelectorAll('#works .work')].filter((w) => w.dataset.pos !== undefined).length,
    }));
  const w0 = await carouselState();
  ok(
    'работы: карусель показывает веер из 5 карточек, активна первая',
    w0.count === '1 / 8' && w0.active === 'zhukov' && w0.dots === 8 && w0.shown === 5 && w0.positions.includes('zhukov:0') && w0.positions.includes('margelov:1') && w0.positions.includes('gyroid:-1') && w0.positions.includes('housing:-2'),
    JSON.stringify(w0),
  );
  await page.waitForFunction(() => document.querySelector('[data-carousel-count]')?.textContent === '2 / 8', null, { timeout: 7000 });
  const w1 = await carouselState();
  ok('работы: карусель сама листается каждые 5 секунд', w1.active === 'margelov' && w1.positions.includes('margelov:0') && w1.positions.includes('zhukov:-1'), JSON.stringify(w1));

  await page.locator('[data-carousel-next]').click();
  await page.waitForTimeout(250);
  const wManual = await carouselState();
  ok('работы: стрелка вручную переключает карточку', wManual.count === '3 / 8' && wManual.active === 'desantnik', JSON.stringify(wManual));
  await page.waitForTimeout(2600);
  const wHeld = await carouselState();
  ok('работы: после ручного листания автопрокрутка ждёт (2,6 с < 5 с)', wHeld.count === '3 / 8' && wHeld.active === 'desantnik', JSON.stringify(wHeld));
  await page.waitForTimeout(3100);
  const wResumed = await carouselState();
  ok('работы: через 5 секунд карусель снова листается сама', wResumed.count === '4 / 8' && wResumed.active === 'handle', JSON.stringify(wResumed));

  await page.locator('.carousel__dot').nth(6).click();
  await page.waitForTimeout(1050);
  const wDot = await carouselState();
  ok('работы: точки переключают карточку вручную', wDot.count === '7 / 8' && wDot.active === 'housing', JSON.stringify(wDot));

  await page.locator('#works .work[data-pos="1"] .work__card').click();
  await page.waitForTimeout(300);
  const wSide = await carouselState();
  ok('работы: клик по боковой карточке выводит её в центр', wSide.count === '8 / 8' && wSide.active === 'gyroid' && !(await page.evaluate(() => Boolean(document.querySelector('[data-work-dialog]')))), JSON.stringify(wSide));
  await page.waitForTimeout(1050);
  await page.locator('#works .work[data-pos="0"] .work__card').click();
  await page.waitForTimeout(250);
  const wCenter = await carouselState();
  ok('работы: клик по центральной карточке ничего не открывает', wCenter.count === '8 / 8' && wCenter.active === 'gyroid', JSON.stringify(wCenter));

  await page.locator('#works').screenshot({ path: `${OUT}/04-works.png` });

  /* ---------- Нет файла? Не проблема! ---------- */
  await page.locator('#cases').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const casesHead = await page.evaluate(() => ({
    title: document.querySelector('#cases-title').textContent,
    lead: document.querySelector('.cases__lead')?.textContent || '',
    tabs: [...document.querySelectorAll('[data-case-tab]')].map((t) => t.textContent.trim()),
    tabIcons: document.querySelectorAll('[data-case-tab] .tab__icon svg').length,
    activeTab: document.querySelector('[data-case-tab][aria-selected="true"]')?.dataset.caseTab,
    visiblePanel: document.querySelector('[data-case-panel]:not([hidden])')?.dataset.casePanel,
    thumbIndex: document.querySelector('.cases .tabs')?.style.getPropertyValue('--tab-index'),
    thumbX: new DOMMatrix(getComputedStyle(document.querySelector('.cases .tabs__thumb')).transform).e,
    switchInfo: (() => {
      const track = document.querySelector('.cases .tabs');
      const thumb = track?.querySelector('.tabs__thumb');
      if (!track || !thumb) return null;
      const cs = getComputedStyle(track);
      return {
        cols: cs.gridTemplateColumns.split(' ').length,
        pad: cs.paddingTop,
        gap: cs.columnGap,
        thumb: true,
        transparentTabs: [...track.querySelectorAll('[data-case-tab]')].every((b) => getComputedStyle(b).backgroundColor === 'rgba(0, 0, 0, 0)'),
      };
    })(),
    specs: [...document.querySelectorAll('#cases .case-spec dt')].map((dt) => dt.textContent),
    limitsWord: [...document.querySelectorAll('#cases .case-spec dt')].some((dt) => dt.textContent.includes('Ограничения')),
    priceNodes: document.querySelectorAll('#cases .case-panel__price').length,
    casesText: document.querySelector('#cases').textContent,
    tipGone: !document.querySelector('#cases .case-panel__tip') && !document.querySelector('#cases').textContent.includes('Что помогает начать'),
    captionGone: !document.querySelector('#cases .compare__caption') && !document.querySelector('.compare__caption') && !document.querySelector('#cases').textContent.includes('Отсканировали уцелевшую ручку'),
  }));
  ok(
    'случаи: заголовок и переключатель из трёх сегментов с иконками — «Фото / Идея / Предмет», по умолчанию открыто «Фото»',
    casesHead.title === 'Нет файла? Не проблема!' && casesHead.lead === 'Восстановим деталь по предмету, фото или эскизу: 3D-сканирование, моделирование и печать.' && casesHead.tabs.join('|') === 'Фото|Идея|Предмет' && casesHead.tabIcons === 3 &&
      casesHead.activeTab === 'photo' && casesHead.visiblePanel === 'photo' && casesHead.thumbIndex === '0' && Math.abs(casesHead.thumbX) < 1 &&
      casesHead.switchInfo?.thumb === true && casesHead.switchInfo.cols === 3 && casesHead.switchInfo.pad === '5px' && casesHead.switchInfo.gap === '0px' && casesHead.switchInfo.transparentTabs,
    JSON.stringify(casesHead),
  );
  ok('случаи: «Ограничения» убраны из всех вкладок', casesHead.specs.length === 6 && !casesHead.limitsWord && casesHead.specs.filter((s) => s === 'Что прислать').length === 3, JSON.stringify(casesHead.specs));
  ok('случаи: цены за сканирование и моделирование убраны', casesHead.priceNodes === 0 && !casesHead.casesText.includes('BYN') && !casesHead.casesText.includes('Печать считаем отдельно'), JSON.stringify({ n: casesHead.priceNodes, hasByn: casesHead.casesText.includes('BYN') }));
  ok('случаи: подсказка «Что помогает начать» и подписи под слайдером убраны', casesHead.tipGone && casesHead.captionGone);

  // Автодвижение ползунка в видимой по умолчанию вкладке «Фото».
  await page.waitForTimeout(400);
  const auto1 = Number(await page.locator('#case-panel-photo [data-compare-range]').inputValue());
  await page.waitForTimeout(1300);
  const auto2 = Number(await page.locator('#case-panel-photo [data-compare-range]').inputValue());
  ok('случаи: ползунок сам плавно двигается', Math.abs(auto2 - auto1) >= 3, JSON.stringify({ auto1, auto2 }));

  await page.waitForTimeout(600);
  const photoTab = await page.evaluate(() => ({
    visible: [...document.querySelectorAll('[data-case-panel]')].filter((p) => !p.hidden).map((p) => p.dataset.casePanel),
    send: document.querySelector('#case-panel-photo .case-spec dd')?.textContent,
    captionGone: !document.querySelector('#case-panel-photo .compare__caption'),
    images: [...document.querySelectorAll('#case-panel-photo [data-frame-layer]')].map((i) => ({
      layer: i.dataset.frameLayer,
      src: i.getAttribute('src'),
      w: i.naturalWidth,
      h: i.naturalHeight,
      alt: i.alt,
      fs: i.style.getPropertyValue('--fs'),
      fx: i.style.getPropertyValue('--fx'),
      fy: i.style.getPropertyValue('--fy'),
    })),
    noEditor: !document.querySelector('[data-fe-panel], [data-frame-editor]'),
    thumbIndex: document.querySelector('.cases .tabs').style.getPropertyValue('--tab-index'),
    thumbX: new DOMMatrix(getComputedStyle(document.querySelector('.cases .tabs__thumb')).transform).e,
  }));
  ok(
    'случаи: вкладка «Фото» открыта по умолчанию — новые горизонтальные фото 1680×1200 с кадрированием, плашка на первом сегменте',
    photoTab.visible.join() === 'photo' && photoTab.send === '1-3 фото и желаемую высоту модели.' && photoTab.captionGone &&
      photoTab.noEditor && photoTab.images.length === 2 &&
      photoTab.images.every((i) => i.w === 1680 && i.h === 1200) &&
      photoTab.images.some((i) => i.layer === 'before' && i.src?.endsWith('/images/case-photo-before.webp') && i.alt.includes('Цветной портрет офицера') &&
        i.fs === String(photoBeforeFrame.scale) && i.fx === `${photoBeforeFrame.x}%` && i.fy === `${photoBeforeFrame.y}%`) &&
      photoTab.images.some((i) => i.layer === 'after' && i.src?.endsWith('/images/case-photo-after.webp') && i.alt.includes('Серый напечатанный бюст офицера') &&
        i.fs === String(photoAfterFrame.scale) && i.fx === `${photoAfterFrame.x}%` && i.fy === `${photoAfterFrame.y}%`) &&
      photoTab.thumbIndex === '0' && Math.abs(photoTab.thumbX) < 1,
    JSON.stringify(photoTab),
  );

  // Ручное управление: движение замирает и возобновляется только через 5 секунд.
  const photoRange = page.locator('#case-panel-photo [data-compare-range]');
  await photoRange.focus();
  await page.keyboard.press('Home');
  await page.waitForTimeout(200);
  const manualPos = await page.evaluate(() => document.querySelector('#case-panel-photo [data-compare-stage]').style.getPropertyValue('--pos'));
  ok('сравнение: стрелки двигают ползунок вручную', manualPos === '0.0%', manualPos);
  await page.waitForTimeout(2600);
  const heldValue = Number(await photoRange.inputValue());
  ok('сравнение: после ручного движения ползунок ждёт (2,6 с < 5 с)', heldValue === 0, String(heldValue));
  await page.waitForTimeout(3600);
  const resumedValue = Number(await photoRange.inputValue());
  ok('сравнение: через 5 секунд ползунок снова едет сам', resumedValue > 0, String(resumedValue));
  await page.keyboard.press('End');
  await page.waitForTimeout(200);
  const pos = await page.evaluate(() => document.querySelector('#case-panel-photo [data-compare-stage]').style.getPropertyValue('--pos'));
  ok('сравнение: End ставит ползунок в 100%', pos.startsWith('100'), pos);
  await page.locator('#cases').screenshot({ path: `${OUT}/05-case-photo.png` });

  // Вкладка «Идея»: текст заменяется новой фотографией статуэтки тем же слайдером.
  await page.locator('[data-case-tab="idea"]').click();
  await page.waitForTimeout(550);
  const idea = await page.evaluate(() => {
    const panel = document.querySelector('#case-panel-idea');
    const stage = panel.querySelector('[data-compare-stage]');
    const img = panel.querySelector('.compare__img');
    const note = panel.querySelector('.compare__note');
    return {
      visible: !panel.hidden,
      text: panel.querySelector('.compare__note-text')?.textContent,
      img: img?.getAttribute('src'),
      imgW: img?.naturalWidth ?? 0,
      imgH: img?.naturalHeight ?? 0,
      alt: img?.alt ?? '',
      badges: [...panel.querySelectorAll('.compare__badge')].map((b) => b.textContent),
      range: Boolean(panel.querySelector('[data-compare-range]')),
      thumbIndex: document.querySelector('.cases .tabs').style.getPropertyValue('--tab-index'),
      noteLeft: panel.querySelector('.compare__layer--text') && parseFloat(stage.style.getPropertyValue('--pos')) >= 0,
      noteFits: Boolean(note && note.scrollHeight <= note.clientHeight + 1 && note.scrollWidth <= note.clientWidth + 1),
      labelGone: !panel.querySelector('.compare__note-label') && !panel.textContent.includes('Сообщение в чате'),
    };
  });
  ok(
    'случаи: вкладка «Идея» — текст «Подарок на новый год 🎄, статуэтка символ нового 2027 года» и новая фотография статуэтки, без подписи «Сообщение в чате»',
    idea.visible && idea.text === 'Подарок на новый год 🎄, статуэтка символ нового 2027 года' &&
      idea.img?.endsWith('/images/case-idea-after.webp') && idea.imgW === 1680 && idea.imgH === 1200 &&
      idea.alt === 'Серая напечатанная статуэтка барана с розами и цифрами 2027 на подставке' &&
      idea.badges.join('|') === 'Идея|Готово' && idea.range && idea.thumbIndex === '1' && idea.noteFits && idea.labelGone,
    JSON.stringify(idea),
  );
  await page.locator('#cases').screenshot({ path: `${OUT}/05b-case-idea.png` });
  await page.locator('[data-case-tab="idea"]').focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(250);
  ok(
    'случаи: стрелки переключают вкладки — с «Идеи» на «Предмет», плашка переезжает на третий сегмент',
    (await page.locator('[data-case-tab="item"]').getAttribute('aria-selected')) === 'true' &&
      (await page.evaluate(() => document.querySelector('.cases .tabs').style.getPropertyValue('--tab-index'))) === '2',
    await page.evaluate(() => document.querySelector('.cases .tabs').style.getPropertyValue('--tab-index')),
  );

  /* ---------- Частые вопросы (включая «Как заказать?») ---------- */
  const contentChecks = await page.evaluate(() => {
    const q = (sel) => document.querySelector(sel)?.textContent.replace(/\u00a0/g, ' ') || '';
    const faqEls = [...document.querySelectorAll('.faq-item')];
    const faq = faqEls.map((d) => ({
      q: d.querySelector('.faq-item__q').textContent,
      a: d.querySelector('.faq-item__a').textContent.replace(/\u00a0/g, ' ').replace(/\uE901/g, '').trim(),
      open: d.hasAttribute('open'),
    }));
    const visibleText = document.body.innerText;
    return {
      orderGone: !document.querySelector('#order, .order, .steps, #order-title, .order__lead'),
      faq,
      hasMaterials: Boolean(document.querySelector('#materials')) || visibleText.includes('Из чего печатаем'),
      hasLimits: Boolean(document.querySelector('#limits')) || visibleText.includes('Когда смола не подойдёт'),
      hasLayers: visibleText.includes('Насколько заметны слои'),
      address: q('.contacts__meta dd'),
      meta: [...document.querySelectorAll('.contacts__meta dd')].map((d) => d.textContent.replace(/\u00a0/g, ' ').trim()),
      metaLabels: [...document.querySelectorAll('.contacts__meta dt')].map((d) => d.textContent.trim()),
      footer: q('.footer__meta'),
      title: document.title,
      contactsLead: q('.contacts__lead'),
      calcLead: q('.calc__lead'),
      dropzoneSub: Boolean(document.querySelector('.dropzone__sub')),
      bynIcons: document.querySelectorAll('.faq-item__a .byn-sign').length,
      bynText: [...document.querySelectorAll('.faq-item__a, .calc__price, .calc__price-note')].some((el) => el.textContent.includes('BYN')),
    };
  });
  const faqByQ = Object.fromEntries(contentChecks.faq.map((f) => [f.q, f.a]));
  ok(
    'заказ: раздел «Как заказать» убран, вопрос и ответ из заголовков шагов — в FAQ',
    contentChecks.orderGone && contentChecks.faq.length === 6 && contentChecks.faq[0].q === 'Как заказать?' &&
      faqByQ['Как заказать?'] === 'Присылаете файл или фото → называем цену и срок → печатаем и обрабатываем → отдаём или отправляем.',
    JSON.stringify({ gone: contentChecks.orderGone, count: contentChecks.faq.length, first: contentChecks.faq[0] }),
  );
  ok('FAQ: «Как заказать?» — первый вопрос и открыт по умолчанию', contentChecks.faq[0].q === 'Как заказать?' && contentChecks.faq[0].open && contentChecks.faq.filter((f) => f.open).length === 1, JSON.stringify(contentChecks.faq.map((f) => [f.q, f.open])));
  ok('FAQ: ответ про цену обновлён', faqByQ['Сколько стоит?'] === 'От 30. Точнее покажет расчёт по файлу: он учитывает объём используемой смолы.' && contentChecks.bynIcons >= 1, faqByQ['Сколько стоит?']);
  ok('FAQ: ответ про покраску обновлён', faqByQ['Покрасите?'] === 'Да, отдельно красим одноцветной акриловой эмалью, можем нанести только грунтовку для самостоятельной покраски.', faqByQ['Покрасите?']);
  ok('FAQ: ответ про солнце обновлён', faqByQ['Что с готовой деталью на солнце?'] === 'Со временем смола может пожелтеть и потерять в прочности. Если деталь будет постоянно стоять на подоконнике или в машине, лучше покрасить или покрыть лаком с УФ-фильтром.', faqByQ['Что с готовой деталью на солнце?']);
  ok('разделы «Из чего печатаем» и «Когда смола не подойдёт» убраны', !contentChecks.hasMaterials && !contentChecks.hasLimits && !contentChecks.hasLayers, JSON.stringify({ m: contentChecks.hasMaterials, l: contentChecks.hasLimits }));
  ok(
    'адрес мастерской: г. Витебск, ул. Будённого, 11 — в контактах, подвале и title',
    contentChecks.address === 'г. Витебск, ул. Будённого, 11' && contentChecks.meta[0] === 'г. Витебск, ул. Будённого, 11' &&
      contentChecks.footer.includes('Витебск') && contentChecks.footer.includes('ул. Будённого, 11') && contentChecks.title.includes('в Витебске'),
    JSON.stringify({ address: contentChecks.address, footer: contentChecks.footer, title: contentChecks.title }),
  );
  ok('контакты: часы ответа 9:00-18:00', contentChecks.meta.some((t) => t.includes('9:00-18:00')) && !contentChecks.meta.some((t) => t.includes('10:00') || t.includes('20:00')), JSON.stringify(contentChecks.meta));
  ok(
    'контакты: в плашке — «Работаем», часы и контактное лицо Павел, без «в течение рабочего дня»',
    contentChecks.metaLabels.join('|') === 'Адрес|Работаем|Контактное лицо' && contentChecks.meta[1] === 'Пн–Сб, 9:00-18:00' && contentChecks.meta[2] === 'Павел' && !contentChecks.meta.some((t) => t.includes('рабочего дня')),
    JSON.stringify({ labels: contentChecks.metaLabels, meta: contentChecks.meta }),
  );
  ok('контакты: деловое описание и отсутствие лишнего предложения про мессенджер', contentChecks.contactsLead === 'Пришлите файл, фото или описание задачи — оценим объём работы, стоимость и срок. Отвечаем в течение рабочего дня.' && !contentChecks.contactsLead.includes('Сообщение откроется'), contentChecks.contactsLead);
  ok(
    'калькулятор: новый текст-подводка, подпись про единицы убрана',
    contentChecks.calcLead === 'Загрузите файл — покажем габариты, объём и ориентировочную цену по смоле. Расчёт локальный, файл никуда не отправляется; стоимость уточним после проверки.' && !contentChecks.dropzoneSub,
    JSON.stringify({ lead: contentChecks.calcLead, sub: contentChecks.dropzoneSub }),
  );

  /* ---------- Контакты, ссылки, копирование ---------- */
  const links = await page.evaluate(() => ({
    tg: [...document.querySelectorAll('a')].filter((a) => a.href.includes('t.me/')).map((a) => a.href)[0],
    wa: [...document.querySelectorAll('a')].filter((a) => a.href.includes('wa.me/')).map((a) => a.href)[0],
    viber: [...document.querySelectorAll('a')].filter((a) => a.href.startsWith('viber://')).map((a) => a.getAttribute('href'))[0],
    hash: [...document.querySelectorAll('a')].filter((a) => a.getAttribute('href') === '#').length,
    kufar: [...document.querySelectorAll('.channel a')].map((a) => a.href).find((h) => h.includes('kufar.by')) || '',
    kufarLogo: Boolean(document.querySelector('.channel__icon--kufar svg')) && !document.querySelector('.channel__icon--kufar span'),
    channels: [...document.querySelectorAll('.channel')].map((c) => ({ name: c.querySelector('.channel__name')?.textContent.trim(), value: c.querySelector('.channel__value')?.textContent.trim() })),
    gridRight: (() => { const intro = document.querySelector('.contacts__intro'); const list = document.querySelector('.contacts .channels'); if (!intro || !list) return false; const a = intro.getBoundingClientRect(); const b = list.getBoundingClientRect(); return list.parentElement === intro.parentElement && b.left > a.right; })(),
    qrGone: !document.querySelector('.qr-card') && !document.querySelector('.qr svg') && !document.body.innerText.includes('Открыть на телефоне'),
    map: (() => {
      const img = document.querySelector('.contacts__map .map__image');
      const a = document.querySelector('.contacts__map-link');
      const w = document.querySelector('.contacts__map');
      const r = w?.getBoundingClientRect();
      const intro = document.querySelector('.contacts__intro')?.getBoundingClientRect();
      const meta = document.querySelector('.contacts__meta')?.getBoundingClientRect();
      const lastChannel = document.querySelector('.contacts .channel:last-child')?.getBoundingClientRect();
      const footer = document.querySelector('.footer')?.getBoundingClientRect();
      const root = document.querySelector('.contacts__map [data-map]');
      return {
        src: img?.getAttribute('src') || '',
        imgOk: Boolean(img && img.complete && img.naturalWidth === 1600 && img.naturalHeight === 1000),
        alt: img?.getAttribute('alt') || '',
        marker: Boolean(document.querySelector('.contacts__map .map__marker svg')),
        zoomBtns: document.querySelectorAll('.contacts__map button[data-map-zoom]').length,
        resetBtn: Boolean(document.querySelector('.contacts__map [data-map-reset]')),
        attrib: document.querySelector('.contacts__map .map__attrib')?.getAttribute('href') || '',
        iframes: document.querySelectorAll('#contacts iframe').length,
        mapRole: root?.getAttribute('role') || '',
        mapTab: root?.getAttribute('tabindex') || '',
        link: a?.getAttribute('href') || '',
        label: document.querySelector('.contacts__map-addr')?.textContent.trim() || '',
        insideIntro: Boolean(r && intro && r.top >= intro.top && r.bottom <= intro.bottom + 1),
        hintGone: !document.querySelector('.contacts__map-grab') && !(document.querySelector('.contacts')?.innerText || '').includes('тяните и масштабируйте'),
        belowMeta: Boolean(r && meta && r.top >= meta.bottom),
        gapMap: r && meta ? Math.round(r.top - meta.bottom) : 0,
        lastChannelBottom: lastChannel ? Math.round(lastChannel.bottom) : 0,
        mapBottom: r ? Math.round(r.bottom) : 0,
        footerHeight: footer ? Math.round(footer.height) : 0,
      };
    })(),
    jsonLd: (() => {
      try {
        const ld = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent);
        return { ...(ld.address || {}), telephone: ld.telephone || '', employee: ld.employee || null, sameAs: ld.sameAs || [] };
      } catch {
        return {};
      }
    })(),
    footerInfo: {
      text: document.querySelector('.footer__meta')?.textContent.replace(/\u00a0/g, ' ').trim() || '',
      demo: Boolean(document.querySelector('.footer__demo')) || (document.querySelector('.footer')?.textContent || '').includes('Демо-версия'),
    },
  }));
  ok('ссылки: Telegram с текстом', links.tg?.startsWith('https://t.me/def1ce?text=') && decodeURIComponent(links.tg).includes('Здравствуйте! Хочу напечатать модель'), links.tg);
  ok('ссылки: WhatsApp только цифры и текст', /^https:\/\/wa\.me\/375445822631\?text=/.test(links.wa || ''), links.wa);
  ok('ссылки: Viber deep-link с %2B', links.viber === 'viber://chat?number=%2B375445822631', String(links.viber));
  ok('ссылки: нет href="#"', links.hash === 0);
  ok('контакты: 4 канала, Kufar «Мы на Kufar»', links.channels.length === 4 && links.channels[3].name === 'Kufar' && links.channels[3].value === 'Мы на Kufar' && links.kufar === 'https://www.kufar.by/item/1098452904', JSON.stringify({ ch: links.channels, k: links.kufar }));
  ok('контакты: у Kufar фирменная иконка-логотип', links.kufarLogo);
  ok('контакты: QR «Открыть на телефоне» убран, список контактов справа от «Напишите нам»', links.qrGone && links.gridRight, JSON.stringify({ qr: links.qrGone, right: links.gridRight }));
  ok(
    'контакты: адрес дублируется в микроразметке LocalBusiness (улица, индекс, город)',
    links.jsonLd.streetAddress === 'ул. Будённого, 11' && links.jsonLd.postalCode === '210024' && links.jsonLd.addressLocality === 'Витебск' && links.jsonLd.addressCountry === 'BY' &&
      links.jsonLd.telephone === '+375445822631' && links.jsonLd.employee?.name === 'Павел' && links.jsonLd.sameAs.includes('https://t.me/def1ce'),
    JSON.stringify(links.jsonLd),
  );
  ok(
    'контакты: в пустом месте слева — интерактивная карта OpenStreetMap (локальный снимок) с меткой мастерской и ссылкой «Маршрут»',
    links.map.src?.endsWith('/images/map-vitebsk.webp') && links.map.alt.includes('ул. Будённого, 11') && links.map.marker &&
      links.map.zoomBtns === 2 && links.map.resetBtn && links.map.attrib === 'https://www.openstreetmap.org/copyright' && links.map.iframes === 0 &&
      links.map.mapRole === 'group' && links.map.mapTab === '0' && links.map.label === 'г. Витебск, ул. Будённого, 11' &&
      links.map.link.startsWith('https://www.openstreetmap.org/?mlat=55.18588') && links.map.insideIntro && links.map.belowMeta && links.map.hintGone,
    JSON.stringify(links.map),
  );
  ok(
    'контакты (компьютер): последняя карточка канала заканчивается на уровне низа карты, отступ от адреса до карты увеличен, подвал в 2 раза компактнее',
    Math.abs(links.map.lastChannelBottom - links.map.mapBottom) <= 1 && links.map.gapMap >= 24 && links.map.footerHeight >= 70 && links.map.footerHeight <= 120,
    JSON.stringify({ lastChannelBottom: links.map.lastChannelBottom, mapBottom: links.map.mapBottom, gapMap: links.map.gapMap, footerHeight: links.map.footerHeight }),
  );
  await page.locator('#contacts').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await page.locator('[data-copy-number]').click();
  await page.waitForTimeout(250);
  const copied = await page.evaluate(async () => ({
    label: document.querySelector('[data-copy-label]').textContent,
    clip: await navigator.clipboard.readText().catch(() => ''),
    status: document.querySelector('[data-copy-status]').textContent,
  }));
  ok('контакты: «Скопировать номер» копирует номер', copied.label === 'Номер скопирован' && copied.clip === '+375 (44) 582-26-31', JSON.stringify(copied));
  ok(
    'подвал: предупреждение «Демо-версия…» удалено, в подвале телефон и контактное лицо Павел',
    !links.footerInfo.demo && links.footerInfo.text.includes('+375 (44) 582-26-31') && links.footerInfo.text.includes('Контактное лицо — Павел'),
    JSON.stringify(links.footerInfo),
  );
  const mapStart = await page.evaluate(() => {
    const m = document.querySelector('[data-map]');
    return { z: Number(m.dataset.mapZoom), pan: m.dataset.mapPan };
  });
  await page.locator('[data-map-zoom="in"]').click();
  await page.waitForTimeout(160);
  const mapZoomed = await page.evaluate(() => {
    const m = document.querySelector('[data-map]');
    return { z: Number(m.dataset.mapZoom), pan: m.dataset.mapPan, maxed: m.classList.contains('is-at-max'), mins: m.classList.contains('is-at-min') };
  });
  const markerMatrix = () => page.evaluate(() => {
    const m = new DOMMatrix(getComputedStyle(document.querySelector('.map__marker')).transform);
    return { x: Math.round(m.e), y: Math.round(m.f) };
  });
  const markerBefore = await markerMatrix();
  const mapBox = await page.locator('.map__viewport').boundingBox();
  await page.mouse.move(mapBox.x + mapBox.width / 2, mapBox.y + mapBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(mapBox.x + mapBox.width / 2 - 46, mapBox.y + mapBox.height / 2 + 24, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(160);
  const mapDragged = await page.evaluate(() => document.querySelector('[data-map]').dataset.mapPan.split(',').map(Number));
  const markerAfter = await markerMatrix();
  const markerShift = { x: markerAfter.x - markerBefore.x, y: markerAfter.y - markerBefore.y };
  await page.locator('[data-map-reset]').click();
  await page.waitForTimeout(160);
  const mapReset = await page.evaluate(() => {
    const m = document.querySelector('[data-map]');
    return { z: Number(m.dataset.mapZoom), pan: m.dataset.mapPan, mins: m.classList.contains('is-at-min') };
  });
  ok(
    'контакты: карта интерактивная — масштаб кнопками, перетаскивание, сброс и метка двигаются вместе с картой',
    mapStart.z === 1 && mapStart.pan === '0,0' && mapZoomed.z > 1.2 && !mapZoomed.mins &&
      mapDragged[0] < -30 && mapDragged[1] > 15 && Math.abs(markerShift.x - mapDragged[0]) <= 1 && Math.abs(markerShift.y - mapDragged[1]) <= 1 && mapReset.z === 1 && mapReset.pan === '0,0' && mapReset.mins,
    JSON.stringify({ mapStart, mapZoomed, mapDragged, mapReset, markerShift }),
  );
  await page.locator('#contacts').screenshot({ path: `${OUT}/06-contacts.png` });

  /* ---------- Шапка: «Написать» в меню и переход к контактам ---------- */
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  const headerCta = await page.evaluate(() => {
    const nav = document.querySelector('.header__nav');
    const cta = document.querySelector('.header__cta');
    const links = [...(nav?.querySelectorAll('.header__link') ?? [])].map((a) => a.getAttribute('href'));
    return {
      tag: cta?.tagName,
      text: cta?.textContent.trim(),
      href: cta?.getAttribute('href'),
      insideNav: Boolean(cta && nav && nav.contains(cta)),
      afterLinks: Boolean(nav && cta && [...nav.children].indexOf(cta) === links.length),
      accent: Boolean(cta?.classList.contains('btn--primary')),
      noDialogTrigger: cta ? !cta.hasAttribute('data-open-messenger') : false,
      links: links.join(','),
    };
  });
  ok(
    'шапка: «Написать» рядом со ссылками, с акцентом и ведёт к контактам',
    headerCta.tag === 'A' && headerCta.text === 'Написать' && headerCta.href === '#contacts' && headerCta.insideNav && headerCta.afterLinks && headerCta.accent && headerCta.noDialogTrigger && headerCta.links === '#calc,#works,#cases',
    JSON.stringify(headerCta),
  );
  await page.locator('.header__cta').click();
  await page.waitForFunction(() => document.querySelector('#contacts').getBoundingClientRect().top < 300, null, { timeout: 4000 }).catch(() => {});
  await page.waitForTimeout(300);
  const headerJump = await page.evaluate(() => ({
    dialog: document.querySelector('[data-messenger-dialog]').open,
    contactsTop: Math.round(document.querySelector('#contacts').getBoundingClientRect().top),
    y: Math.round(window.scrollY),
  }));
  ok('шапка: клик «Написать» прокручивает к контактам без отдельного меню', !headerJump.dialog && headerJump.contactsTop >= -40 && headerJump.contactsTop < 320 && headerJump.y > 500, JSON.stringify(headerJump));

  /* ---------- Калькулятор: пример, отправка расчёта ---------- */
  await page.locator('#calc').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const emptyPreview = await page.evaluate(() => {
    const svg = document.querySelector('.calc__viewer-empty .calc-empty__svg');
    const svgStyle = svg ? getComputedStyle(svg) : null;
    const dz = getComputedStyle(document.querySelector('.dropzone'));
    return {
      exists: Boolean(svg),
      visible: Boolean(svg && svgStyle && svgStyle.display !== 'none' && svg.getBoundingClientRect().height > 120),
      labels: [...document.querySelectorAll('.calc-empty__svg text')].map((el) => ({ text: el.textContent.trim(), x: Number(el.getAttribute('x')), y: Number(el.getAttribute('y')), anchor: getComputedStyle(el).textAnchor, font: parseFloat(getComputedStyle(el).fontSize) })),
      title: document.querySelector('.calc__viewer-empty-title')?.textContent.trim(),
      subGone: !document.querySelector('.calc__viewer-empty-sub') && !document.querySelector('.calc__viewer-empty')?.textContent.includes('Область печати'),
      legacyHidden: getComputedStyle(document.querySelector('.calc__viewer-empty-legacy')).display === 'none',
      emptyVisible: !document.querySelector('[data-calc-viewer-empty]').hidden,
      barGone: !document.querySelector('.calc__bar') && !document.querySelector('.calc__bar-title') && !document.body.innerText.includes('Phrozen Sonic Mega 8K S · область печати'),
      dropzoneDashed: dz.borderTopStyle === 'dashed' && parseFloat(dz.borderTopWidth) >= 1 && dz.borderTopColor !== 'rgba(0, 0, 0, 0)',
      dropInset: (() => {
        const w = document.querySelector('.calc__window').getBoundingClientRect();
        const d = document.querySelector('.dropzone').getBoundingClientRect();
        const v = document.querySelector('.calc__viewer-wrap').getBoundingClientRect();
        return { left: Math.round(d.left - w.left), top: Math.round(d.top - w.top), bottom: Math.round(w.bottom - d.bottom), rightToDivider: Math.round(v.left - d.right), height: Math.round(d.height), winH: Math.round(w.height) };
      })(),
      viewerDivider: getComputedStyle(document.querySelector('.calc__viewer-wrap')).borderLeftWidth,
      viewerTopBorder: getComputedStyle(document.querySelector('.calc__viewer-wrap')).borderTopWidth,
    };
  });
  const lp = Object.fromEntries(emptyPreview.labels.map((l) => [l.text, l]));
  const wL = lp['330 мм'];
  const dL = lp['185 мм'];
  const hL = lp['300 мм'];
  ok(
    'калькулятор: пустой 3D-просмотр — изометрическая область печати, без строки «Область печати: …»',
    emptyPreview.exists && emptyPreview.visible && emptyPreview.emptyVisible && emptyPreview.legacyHidden && emptyPreview.subGone &&
      emptyPreview.title === 'Здесь появится ваша модель',
    JSON.stringify(emptyPreview),
  );
  ok(
    'калькулятор: размеры расставлены по своим рёбрам — 330 мм под передним левым, 185 мм под передним правым, 300 мм справа от вертикали',
    Boolean(wL && dL && hL) && wL.anchor === 'middle' && dL.anchor === 'middle' && hL.anchor === 'start' &&
      Math.abs(wL.x - 141.3) <= 4 && Math.abs(dL.x - 326.8) <= 4 && Math.abs(wL.y - 393.4) <= 4 && Math.abs(dL.y - 418.1) <= 4 &&
      Math.abs(hL.x - 378.3) <= 4 && Math.abs(hL.y - 262.2) <= 4 && wL.x < dL.x && wL.y > hL.y && hL.y < dL.y && hL.x > dL.x &&
      [wL, dL, hL].every((l) => l.font >= 18 && l.font <= 24),
    JSON.stringify(emptyPreview.labels),
  );
  ok(
    'калькулятор: штриховая рамка зоны загрузки идёт по внешним границам окна (отступ 10 px), вертикальный разделитель возвращён, лишних строк нет',
    emptyPreview.dropzoneDashed && emptyPreview.barGone &&
      emptyPreview.dropInset.left >= 11 && emptyPreview.dropInset.left <= 13 && emptyPreview.dropInset.top === emptyPreview.dropInset.left &&
      Math.abs(emptyPreview.dropInset.bottom - emptyPreview.dropInset.left) <= 1 && Math.abs(emptyPreview.dropInset.rightToDivider - emptyPreview.dropInset.left) <= 1 &&
      emptyPreview.dropInset.height > emptyPreview.dropInset.winH - 32 &&
      emptyPreview.viewerDivider === '1px' && emptyPreview.viewerTopBorder === '0px',
    JSON.stringify({ frame: emptyPreview.dropzoneDashed, barGone: emptyPreview.barGone, inset: emptyPreview.dropInset, div: emptyPreview.viewerDivider, top: emptyPreview.viewerTopBorder }),
  );
  await page.locator('[data-calc-sample]').click();
  await page.waitForSelector('[data-calc-result]:not([hidden])', { timeout: 20000 });
  await page.waitForTimeout(1200);
  const calc = await page.evaluate(() => ({
    dims: document.querySelector('[data-calc-dims]').textContent,
    volume: document.querySelector('[data-calc-volume]').textContent,
    fit: document.querySelector('[data-calc-fit]').textContent,
    price: document.querySelector('[data-calc-price]').textContent.replace(/\uE901/g, ''),
    priceIcons: document.querySelectorAll('[data-calc-price] .byn-sign').length,
    noteIcons: document.querySelectorAll('[data-calc-price-note] .byn-sign').length,
    note: document.querySelector('[data-calc-price-note]').textContent,
    viewerEmptyHidden: document.querySelector('[data-calc-viewer-empty]').hidden,
    hasModel: document.querySelector('[data-calc-viewer]').classList.contains('has-model'),
    msgs: document.querySelector('[data-calc-messages]').textContent,
  }));
  ok('калькулятор: пример STL (аммонит) посчитан, цена с разбросом и знаком рубля, без строки про смолу в примечании', calc.dims === '43,5 × 52,5 × 11,5' && calc.volume === '8 мл' && calc.fit === 'Помещается в область печати' && calc.price === '22–38' && calc.priceIcons === 1 && calc.note.includes('Точную цену назовём после проверки модели.') && calc.note.includes('Учтён минимальный заказ') && !calc.note.includes('Смола с поддержками') && !calc.note.includes('0,20') && calc.noteIcons === 1 && calc.viewerEmptyHidden && calc.hasModel && calc.msgs === '', JSON.stringify(calc));
  await page.locator('#calc').screenshot({ path: `${OUT}/08-calc-sample.png` });
  await page.selectOption('[data-calc-resin]', 'clear');
  await page.locator('[data-calc-qty]').fill('8');
  await page.locator('[data-calc-qty]').blur();
  await page.waitForTimeout(250);
  ok('калькулятор: количество и выбор смолы меняют расчёт', (await page.locator('[data-calc-price]').textContent()).replace(/\uE901/g, '') === '60–101', await page.locator('[data-calc-price]').textContent());
  const bynCheck = await page.evaluate(async () => {
    await document.fonts.ready;
    const zones = ['.calc__price-value', '.calc__price-note', '.faq__list', '.hero', '.footer', '.contacts', '#calc'].map((s) => document.querySelector(s)?.innerText || '');
    const icon = document.querySelector('.faq-item__a .nbrb-icon.byn-sign');
    const priceIcon = document.querySelector('.calc__price-value .nbrb-icon.byn-sign');
    return {
      text: zones.some((t) => /BYN/.test(t)),
      icons: document.querySelectorAll('.nbrb-icon.byn-sign').length,
      label: icon?.getAttribute('aria-label') || '',
      char: icon ? (icon.textContent.trim().codePointAt(0) || 0).toString(16) : '',
      family: icon ? getComputedStyle(icon).fontFamily : '',
      loaded: Array.from(document.fonts).some((f) => f.family.replace(/["']/g, '') === 'nbrb' && f.status === 'loaded'),
      faqWeight: icon ? getComputedStyle(icon).fontWeight : '',
      priceWeight: priceIcon ? getComputedStyle(priceIcon).fontWeight : '',
      priceSizeRatio: priceIcon ? +(parseFloat(getComputedStyle(priceIcon).fontSize) / parseFloat(getComputedStyle(priceIcon.parentElement).fontSize)).toFixed(3) : 0,
    };
  });
  ok(
    'знак рубля: все BYN заменены официальным знаком Нацбанка (шрифт nbrb.woff2, U+E901), высота как у цифр (×1,225), в жирной цене — жирный, в обычном тексте — обычный',
    !bynCheck.text && bynCheck.icons >= 2 && bynCheck.label === 'белорусский рубль' && bynCheck.char === 'e901' && bynCheck.family.includes('nbrb') && bynCheck.loaded &&
      bynCheck.faqWeight === '400' && bynCheck.priceWeight === '700' && Math.abs(bynCheck.priceSizeRatio - 1.225) <= 0.02,
    JSON.stringify(bynCheck),
  );
  await page.locator('[data-calc-send]').click();
  await page.waitForTimeout(300);
  const sendDlg = await page.evaluate(() => ({
    open: document.querySelector('[data-messenger-dialog]').open,
    title: document.querySelector('#messenger-title').textContent,
    tg: document.querySelector('.messenger-link[data-messenger="telegram"]')?.href || '',
    viber: document.querySelector('.messenger-link[data-messenger="viber"]')?.getAttribute('href') || '',
    items: [...document.querySelectorAll('.messenger-link')].map((a) => a.dataset.messenger),
  }));
  const tgText = decodeURIComponent(sendDlg.tg);
  ok('калькулятор: «Отправить расчёт» открывает диалог с 3 мессенджерами и текстом', sendDlg.open && sendDlg.title === 'Отправить расчёт' && sendDlg.items.join() === 'telegram,whatsapp,viber' && tgText.includes('Расчёт с сайта DEM print') && tgText.includes('ammonite-sample.stl') && tgText.includes('Примерная стоимость'), JSON.stringify(sendDlg).slice(0, 300));
  await page.screenshot({ path: `${OUT}/09-calc-send.png` });
  await page.evaluate(() => {
    document.querySelector('.messenger-link[data-messenger="viber"]')?.addEventListener('click', (e) => e.preventDefault(), { once: true });
  });
  await page.locator('.messenger-link[data-messenger="viber"]').click();
  await page.waitForTimeout(300);
  const viberNote = await page.locator('[data-messenger-note]').textContent();
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  ok('калькулятор: Viber копирует текст расчёта', viberNote.includes('скопирован') && clip.includes('Расчёт с сайта DEM print') && clip.includes('Прозрачная'), viberNote + ' | ' + clip.slice(0, 60));
  await page.locator('[data-messenger-dialog] [data-dialog-close]').click();
  await page.waitForTimeout(250);
  ok('диалог закрывается кнопкой', !(await page.evaluate(() => document.querySelector('[data-messenger-dialog]').open)));

  /* ---------- Ошибки калькулятора ---------- */
  await page.setInputFiles('#calc-file', 'tests/fixtures/bad.stl');
  await page.waitForSelector('[data-calc-error]:not([hidden])', { timeout: 8000 });
  ok('калькулятор: битый файл — понятная ошибка', (await page.locator('[data-calc-error]').textContent()).includes('Не получилось прочитать файл. Подойдут STL, OBJ, 3MF'));
  await page.setInputFiles('#calc-file', 'tests/fixtures/huge.stl');
  await page.waitForTimeout(400);
  const hugeErr = await page.locator('[data-calc-error]').textContent();
  ok('калькулятор: файл больше 50 МБ — ссылка в Telegram', hugeErr.includes('Файл больше 50 МБ. Пришлите его в Telegram.') && (await page.locator('[data-calc-error] a').count()) === 1, hugeErr);
  await page.setInputFiles('#calc-file', 'tests/fixtures/inches.stl');
  await page.waitForSelector('[data-calc-result]:not([hidden])', { timeout: 15000 });
  await page.waitForTimeout(500);
  ok('калькулятор: дюймы — вопрос про единицы', (await page.locator('[data-calc-messages]').textContent()).includes('Проверьте единицы, модель точно такого размера?'));
  await page.locator('.calc-msg__action').click();
  await page.waitForTimeout(400);
  ok('калькулятор: пересчёт дюймов ×25,4', (await page.locator('[data-calc-dims]').textContent()) === '25,4 × 25,4 × 25,4');
  await page.setInputFiles('#calc-file', 'tests/fixtures/open.stl');
  await page.waitForTimeout(1200);
  ok('калькулятор: разрывы — предупреждение', (await page.locator('[data-calc-messages]').textContent()).includes('В модели есть разрывы, объём приблизительный.'));
  await page.setInputFiles('#calc-file', 'tests/fixtures/big.stl');
  await page.waitForTimeout(1200);
  const big = await page.evaluate(() => ({ fit: document.querySelector('[data-calc-fit]').textContent, msgs: document.querySelector('[data-calc-messages]').textContent }));
  ok('калькулятор: слишком большая модель не помещается', big.fit.includes('Не помещается') && big.msgs.includes('Проверьте единицы'), JSON.stringify(big));

  /* ---------- Проверка страницы целиком ---------- */
  const info = await page.evaluate(async () => {
    const html = document.documentElement.innerHTML;
    return {
      placeholder: html.includes('[УТОЧНИТЬ') || /\[в городе\]/.test(html),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      images: [...document.images].map((img) => ({ src: img.getAttribute('src'), ok: img.complete && img.naturalWidth > 0 })),
      h1: document.querySelectorAll('h1').length,
      title: document.title,
      lang: document.documentElement.lang,
      desc: document.querySelector('meta[name="description"]')?.content || '',
      ld: Boolean(document.querySelector('script[type="application/ld+json"]')),
      favicon: Boolean(document.querySelector('link[rel="icon"]')),
    };
  });
  ok('страница: нет [УТОЧНИТЬ] и заглушек', !info.placeholder);
  ok('страница: нет горизонтального переполнения на 1440', info.overflow <= 0, String(info.overflow));
  ok('SEO: title, description, lang, JSON-LD, favicon', info.h1 === 1 && info.lang === 'ru' && info.title.includes('DEM print') && info.desc.length > 60 && info.ld && info.favicon, JSON.stringify({ title: info.title, desc: info.desc.length }));
  ok('все загруженные картинки на месте', info.images.every((i) => i.ok), JSON.stringify(info.images.filter((i) => !i.ok)));
  ok('нет ошибок в консоли', errors.length === 0, JSON.stringify(errors.slice(0, 5)));
  const layout = await page.evaluate(() => {
    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width) };
    };
    const headings = ['#calc-title', '#works-title', '#cases-title', '#faq-title', '#contacts-title'].map((sel) => ({
      sel,
      l: Math.round(document.querySelector(sel).getBoundingClientRect().left),
    }));
    const contentBox = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const l = Math.round(r.left + (parseFloat(cs.paddingLeft) || 0));
      const right = Math.round(r.right - (parseFloat(cs.paddingRight) || 0));
      return { l, r: right, w: right - l };
    };
    return {
      windows: { calc: box('.calc__window'), works: box('[data-carousel-viewport]'), cases: contentBox('#cases > .container') },
      headings,
      cols: { faq: box('.faq__list')?.w, channels: box('.channels')?.w },
      colsLeft: { faq: box('.faq__list')?.l, channels: box('.channels')?.l },
    };
  });
  const LW = layout.windows;
  ok(
    'интерфейс: окна одной ширины, заголовки и правые колонки выровнены',
    Boolean(LW.calc && LW.works && LW.cases) &&
      Math.abs(LW.calc.l - LW.works.l) <= 1 &&
      Math.abs(LW.works.l - LW.cases.l) <= 2 &&
      Math.abs(LW.calc.r - LW.works.r) <= 1 &&
      Math.abs(LW.works.r - LW.cases.r) <= 2 &&
      layout.headings.every((h) => h.l === layout.headings[0].l) &&
      layout.cols.faq === layout.cols.channels &&
      layout.colsLeft.faq === layout.colsLeft.channels,
    JSON.stringify(layout),
  );
  await page.screenshot({ path: `${OUT}/10-full.png`, fullPage: true });
  await context.close();
}

/* ================= 2. prefers-reduced-motion ================= */
{
  const { context, page } = await newPage({ reducedMotion: 'reduce' });
  await page.waitForSelector('.printer.is-live', { timeout: 25000 });
  await page.waitForTimeout(700);
  const readStatic = () =>
    page.evaluate(() => ({
      layer: Number(document.querySelector('[data-printer]')?.dataset.layer ?? -1),
      controlsGone: !document.querySelector('[data-printer-range]') && !document.querySelector('[data-printer-play]'),
    }));
  const st = await readStatic();
  await page.waitForTimeout(700);
  const st2 = await readStatic();
  ok(
    'reduced-motion: статичный кадр на 70%, без автодвижения и элементов управления',
    st.layer === 616 && st.layer === st2.layer && st.controlsGone,
    JSON.stringify({ st, st2 }),
  );
  await context.close();
}

/* ================= 2b. Анимация принтера после ухода с первого экрана ================= */
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'ru-RU' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('html.slides-mode', { timeout: 15000 });
  // Уходим со слайда героя сразу, пока сцена ещё не запущена (ленивый старт).
  await page.evaluate(() => window.scrollTo(0, document.querySelectorAll('main > section')[2].offsetTop));
  await page.waitForSelector('.printer.is-live', { timeout: 25000 });
  await page.waitForTimeout(2200);
  const away = await page.evaluate(() => Number(document.querySelector('[data-printer]')?.dataset.layer ?? -1));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  const back1 = await page.evaluate(() => Number(document.querySelector('[data-printer]')?.dataset.layer ?? -1));
  await page.waitForTimeout(1200);
  const back2 = await page.evaluate(() => Number(document.querySelector('[data-printer]')?.dataset.layer ?? -1));
  ok(
    'герой: после ухода на другой слайд и возврата анимация принтера продолжается',
    away >= 0 && back1 >= 0 && back2 > back1,
    JSON.stringify({ away, back1, back2 }),
  );
  ok('герой: возврат на первый слайд без ошибок в консоли', errors.length === 0, JSON.stringify(errors.slice(0, 4)));
  await context.close();
}

/* ================= 3. Мобильный 390 и 360 ================= */
{
  const { context, page, errors } = await newPage({ viewport: { width: 390, height: 844 }, dsf: 2 });
  await page.waitForSelector('html.slides-mode', { timeout: 15000 });
  await page.waitForTimeout(1200);
  await page.locator('#top').screenshot({ path: `${OUT}/11-mobile-hero.png` }).catch(() => {});
  const m = await page.evaluate(() => {
    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width) };
    };
    const res = performance.getEntriesByType('resource').map((r) => r.name);
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      stageH: Math.round(document.querySelector('[data-printer-stage]').getBoundingClientRect().height),
      vh: window.innerHeight,
      labelsGone: document.querySelectorAll('.printer__label').length === 0,
      controlsGone: !document.querySelector('[data-printer-range]') && !document.querySelector('[data-printer-play]'),
      ctaHiddenAtStart: !document.querySelector('[data-mobile-cta]').classList.contains('is-visible'),
      tabsFit: (() => { const t = document.querySelector('.tabs'); return t.scrollWidth <= t.clientWidth + 1; })(),
      windows: { calc: box('.calc__window'), works: box('[data-carousel-viewport]'), cases: box('.cases .tabs') },
      headings: [...document.querySelectorAll('#calc-title, #works-title, #cases-title, #faq-title, #contacts-title')].map((h) => Math.round(h.getBoundingClientRect().left)),
      live: Boolean(document.querySelector('[data-printer]')?.classList.contains('is-live')),
      renderMode: document.querySelector('[data-printer]')?.dataset.render ?? '',
      posterSrc: document.querySelector('.printer__poster img')?.currentSrc.split('/').pop() ?? '',
      heavy3d: res.some((n) => /printer-scene|RoomEnvironment|GLTFLoader|medallion\.glb/.test(n)),
      worksLoadedEarly: [...document.querySelectorAll('#works .work img')].some((img) => img.currentSrc.includes('/images/work-') && !img.currentSrc.includes('-800.webp') && !img.currentSrc.startsWith('data:')),
      resCount: res.length,
    };
  });
  ok('мобильный: нет горизонтального переполнения', m.overflow <= 0, String(m.overflow));
  ok(
    'мобильный: вместо тяжёлой 3D-сцены — лёгкий постер; Three.js, RoomEnvironment и GLB не скачиваются',
    !m.live && m.renderMode === 'poster' && m.posterSrc === 'hero-poster-mobile.webp' && !m.heavy3d && !m.worksLoadedEarly,
    JSON.stringify({ live: m.live, render: m.renderMode, poster: m.posterSrc, heavy3d: m.heavy3d, worksLoadedEarly: m.worksLoadedEarly }),
  );
  ok('мобильный: крупная сцена (~44 % экрана), подписей нет', m.stageH >= 300 && m.stageH <= 420 && m.stageH > m.vh * 0.4 && m.stageH < m.vh * 0.48 && m.labelsGone, JSON.stringify(m));
  ok('мобильный: вкладки «Если файла нет» помещаются', m.tabsFit);
  ok('мобильный: CTA скрыта в начале', m.ctaHiddenAtStart);
  const MW = m.windows;
  ok(
    'мобильный: окна одной ширины и заголовки на одной линии',
    m.controlsGone &&
      Boolean(MW.calc && MW.works && MW.cases) &&
      MW.calc.l === MW.works.l &&
      MW.works.l === MW.cases.l &&
      MW.calc.w === MW.works.w &&
      MW.works.w === MW.cases.w &&
      m.headings.every((l) => l === m.headings[0]),
    JSON.stringify({ windows: MW, headings: m.headings }),
  );

  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 1700); });
  await page.waitForTimeout(500);
  const ctaMid = await page.evaluate(() => ({
    cta: document.querySelector('[data-mobile-cta]').classList.contains('is-visible'),
    heroBottom: document.querySelector('.hero').getBoundingClientRect().bottom,
  }));
  ok('мобильный: CTA появляется после первого экрана', ctaMid.cta, JSON.stringify(ctaMid));
  await page.locator('[data-mobile-cta] .btn').click();
  await page.waitForTimeout(300);
  ok('мобильный: CTA открывает выбор мессенджера', await page.evaluate(() => document.querySelector('[data-messenger-dialog]').open));
  await page.screenshot({ path: `${OUT}/12-mobile-sheet.png` });
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const el = document.querySelector('#contacts'); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY); });
  await page.waitForTimeout(500);
  const ctaContacts = await page.evaluate(() => document.querySelector('[data-mobile-cta]').classList.contains('is-visible'));
  ok('мобильный: CTA скрывается в блоке контактов', !ctaContacts);

  // Мобильное меню
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await page.locator('.menu__toggle').click();
  await page.waitForTimeout(250);
  const menu = await page.evaluate(() => ({
    open: document.querySelector('[data-menu]').open,
    links: [...document.querySelectorAll('.menu__link')].map((a) => a.getAttribute('href')),
  }));
  ok('мобильный: меню открывается, якорные ссылки на месте', menu.open && menu.links.join() === '#calc,#works,#cases,#contacts', JSON.stringify(menu));
  await page.screenshot({ path: `${OUT}/13-mobile-menu.png` });
  await page.locator('.menu__link[href="#calc"]').click();
  await page.waitForTimeout(500);
  ok('мобильный: меню закрывается по ссылке', !(await page.evaluate(() => document.querySelector('[data-menu]').open)));
  ok('мобильный: нет ошибок в консоли', errors.length === 0, JSON.stringify(errors.slice(0, 5)));
  await context.close();
}

/* ================= 4. Без JavaScript ================= */
{
  const { context, page } = await newPage({ js: false });
  await page.waitForTimeout(500);
  const nojs = await page.evaluate(() => {
    const visible = (sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
    return {
      h1: document.querySelector('h1')?.textContent,
      contacts: document.querySelectorAll('.channel').length,
      tgVisible: visible('.channel a[href*="t.me"]'),
      waVisible: visible('.channel a[href*="wa.me"]'),
      viberVisible: visible('.channel a[href^="viber://"]'),
      kufarVisible: visible('.channel a[href*="kufar.by"]'),
      sections: [...document.querySelectorAll('main > section')].map((s) => ({ id: s.id, h: Math.round(s.getBoundingClientRect().height) })),
      posterLoaded: document.querySelector('.printer__poster img')?.complete && document.querySelector('.printer__poster img')?.naturalWidth > 0,
      faqOpen: document.querySelectorAll('.faq-item[open]').length,
    };
  });
  ok('без JS: заголовок, 4 контакта и ссылки видны', nojs.h1.includes('3D-печать из смолы') && nojs.contacts === 4 && nojs.tgVisible && nojs.waVisible && nojs.viberVisible && nojs.kufarVisible, JSON.stringify({ c: nojs.contacts, t: nojs.tgVisible, w: nojs.waVisible, v: nojs.viberVisible, k: nojs.kufarVisible }));
  ok('без JS: постер загружен, все 6 секций на месте', nojs.posterLoaded && nojs.sections.length === 6 && nojs.sections.every((s) => s.h > 100), JSON.stringify(nojs.sections));
  const nojsPoster = await page.evaluate(() => ({
    controlsGone:
      !document.querySelector('[data-printer-range]') &&
      !document.querySelector('[data-printer-play]') &&
      !document.querySelector('.printer__controls') &&
      !document.querySelector('[data-printer-status]'),
    labels: [...document.querySelectorAll('.printer__label')].length,
  }));
  ok('без JS: статичный постер, подписей и элементов управления нет', nojsPoster.controlsGone && nojsPoster.labels === 0, JSON.stringify(nojsPoster));
  await page.screenshot({ path: `${OUT}/14-nojs.png` });
  await context.close();
}

/* ================= 5. Без WebGL: остаётся постер ================= */
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'ru-RU' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (String(type).includes('webgl')) return null;
      return original.call(this, type, ...args);
    };
  });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  const fallback = await page.evaluate(() => ({
    live: document.querySelector('[data-printer]').classList.contains('is-live'),
    posterVisible: getComputedStyle(document.querySelector('[data-printer-poster]')).visibility !== 'hidden',
    posterLoaded: document.querySelector('.printer__poster img').naturalWidth > 0,
    controlsGone: !document.querySelector('[data-printer-range]') && !document.querySelector('[data-printer-play]'),
  }));
  ok('без WebGL: постер остаётся, сцена не запускается', !fallback.live && fallback.posterVisible && fallback.posterLoaded && fallback.controlsGone, JSON.stringify(fallback));
  await context.close();
}

/* ================= 6. Полноэкранные слайды ================= */
{
  const { context, page, errors } = await newPage();
  await page.waitForTimeout(1200);
  const full = await page.evaluate(() => {
    const html = document.documentElement;
    const ih = window.innerHeight;
    const sections = [...document.querySelectorAll('main > section')];
    return {
      mode: html.classList.contains('slides-mode'),
      ih,
      sections: sections.map((s, i) => ({ id: s.id, top: Math.round(s.getBoundingClientRect().top + window.scrollY), h: Math.round(s.getBoundingClientRect().height), expectedTop: i * ih })),
      footerInContacts: document.querySelector('.footer')?.parentElement?.id === 'contacts',
      dots: document.querySelectorAll('.slide-nav__dot').length,
      navDisplay: getComputedStyle(document.querySelector('.slide-nav')).display,
      overflow: html.scrollWidth - window.innerWidth,
    };
  });
  ok(
    'слайды: 6 разделов во весь экран, футер в контактах, точки навигации',
    full.mode && full.sections.length === 6 && full.sections.every((s) => s.h === full.ih && s.top === s.expectedTop) && full.footerInContacts && full.dots === 6 && full.navDisplay === 'flex' && full.overflow <= 0,
    JSON.stringify(full),
  );
  await page.locator('.slide-nav__dot').nth(2).click();
  await page.waitForTimeout(1250);
  const afterDot = await page.evaluate(() => ({ slide: document.documentElement.dataset.slide, y: Math.round(window.scrollY), ih: window.innerHeight, current: document.querySelectorAll('.slide-nav__dot[aria-current="true"]').length }));
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(1250);
  const afterKey = await page.evaluate(() => ({ slide: document.documentElement.dataset.slide, y: Math.round(window.scrollY), ih: window.innerHeight }));
  await page.locator('.slide-nav__dot').nth(4).click();
  await page.waitForTimeout(1250);
  const faqLayout = await page.evaluate(() => {
    const sec = document.getElementById('faq');
    const sr = sec.getBoundingClientRect();
    const cont = sec.querySelector(':scope > .container').getBoundingClientRect();
    const list = sec.querySelector('.faq__list').getBoundingClientRect();
    const head = sec.querySelector('.faq__head').getBoundingClientRect();
    const items = [...sec.querySelectorAll('.faq-item')];
    return {
      items: items.length,
      bandTop: Math.round(cont.top - sr.top),
      bandBottom: Math.round(cont.bottom - sr.top),
      headTop: Math.round(head.top - sr.top),
      listTop: Math.round(list.top - sr.top),
      listBottom: Math.round(list.bottom - sr.top),
      gap: Math.round(items[1].getBoundingClientRect().top - items[0].getBoundingClientRect().bottom),
    };
  });
  ok(
    'слайды: FAQ — обычные промежутки между вопросами и свой больший отступ снизу',
    faqLayout.items === 6 && Math.abs(faqLayout.headTop - faqLayout.bandTop) <= 2 && Math.abs(faqLayout.listTop - faqLayout.bandTop) <= 2 &&
      faqLayout.gap >= 6 && faqLayout.gap <= 14 && faqLayout.bandBottom - faqLayout.listBottom >= 70,
    JSON.stringify(faqLayout),
  );
  await page.keyboard.press('Home');
  await page.waitForTimeout(1250);
  const afterHome = await page.evaluate(() => ({ slide: document.documentElement.dataset.slide, y: Math.round(window.scrollY) }));
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(1250);
  const afterWheel = await page.evaluate(() => {
    const sec = document.querySelector('#calc');
    const head = sec.querySelector('.calc__head').getBoundingClientRect();
    const win = sec.querySelector('.calc__window').getBoundingClientRect();
    const bandOf = (id) => {
      const s = document.getElementById(id);
      const sr = s.getBoundingClientRect();
      const cont = s.querySelector(':scope > .container');
      const cr = cont.getBoundingClientRect();
      return { top: Math.round(cr.top - sr.top), bottom: Math.round(cr.bottom - sr.top) };
    };
    return {
      slide: document.documentElement.dataset.slide,
      y: Math.round(window.scrollY),
      ih: window.innerHeight,
      calcHeadTop: Math.round(head.top),
      calcWinTop: Math.round(win.top),
      calcWinBottom: Math.round(win.bottom),
      calcWinHeight: Math.round(win.height),
      heroBand: bandOf('top'),
      calcBand: bandOf('calc'),
      worksBand: bandOf('works'),
      casesBand: bandOf('cases'),
      faqBand: bandOf('faq'),
    };
  });
  await page.locator('.header__cta').click();
  await page.waitForTimeout(1250);
  const afterCta = await page.evaluate(() => ({ slide: document.documentElement.dataset.slide, y: Math.round(window.scrollY), ih: window.innerHeight, dialog: document.querySelector('[data-messenger-dialog]').open }));
  ok(
    'слайды: точка, клавиатура, колесо и «Написать» точно перелистывают',
    afterDot.slide === '2' && afterDot.y === afterDot.ih * 2 && afterDot.current === 1 &&
      afterKey.slide === '3' && afterKey.y === afterKey.ih * 3 &&
      afterHome.slide === '0' && afterHome.y === 0 &&
      afterWheel.slide === '1' && afterWheel.y === afterWheel.ih &&
      afterCta.slide === '5' && afterCta.y === afterCta.ih * 5 && !afterCta.dialog,
    JSON.stringify({ afterDot, afterKey, afterHome, afterWheel, afterCta }),
  );
  const bandEqual = (a, b) => Math.abs(a.top - b.top) <= 1 && Math.abs(a.bottom - b.bottom) <= 1;
  ok(
    'слайды: все контентные слайды — в полосе первого экрана, отступы сверху и снизу как у героя',
    bandEqual(afterWheel.calcBand, afterWheel.heroBand) && bandEqual(afterWheel.worksBand, afterWheel.heroBand) &&
      bandEqual(afterWheel.casesBand, afterWheel.heroBand) && bandEqual(afterWheel.faqBand, afterWheel.heroBand) &&
      Math.abs(afterWheel.calcWinBottom - afterWheel.calcBand.bottom) <= 1 && afterWheel.calcWinTop > afterWheel.calcBand.top + 40 &&
      afterWheel.heroBand.top >= 80 && afterWheel.heroBand.bottom <= afterWheel.ih - 10 && afterWheel.calcWinHeight >= afterWheel.ih * 0.5,
    JSON.stringify({ heroBand: afterWheel.heroBand, calcBand: afterWheel.calcBand, worksBand: afterWheel.worksBand, casesBand: afterWheel.casesBand, faqBand: afterWheel.faqBand, win: [afterWheel.calcWinTop, afterWheel.calcWinBottom, afterWheel.calcWinHeight], ih: afterWheel.ih }),
  );
  ok('слайды: нет ошибок в консоли', errors.length === 0, JSON.stringify(errors.slice(0, 5)));
  await context.close();
}
{
  const { context, page, errors } = await newPage({ viewport: { width: 2560, height: 1440 } });
  await page.waitForTimeout(1600);
  const k2 = await page.evaluate(() => {
    const html = document.documentElement;
    const vh = window.innerHeight;
    const headerH = Math.round(document.querySelector('.header').getBoundingClientRect().height);
    const sections = [...document.querySelectorAll('main > section')];
    const footerBottom = Math.round(document.querySelector('.footer').getBoundingClientRect().bottom - sections[sections.length - 1].getBoundingClientRect().top);
    const rows = sections.map((s) => {
      const sr = s.getBoundingClientRect();
      const target = s.id === 'contacts' ? s.querySelector('.contacts__grid') : s.querySelector(':scope > .container');
      const r = target.getBoundingClientRect();
      return { id: s.id, tf: target.style.transform, top: Math.round(r.top - sr.top), bottom: Math.round(r.bottom - sr.top) };
    });
    return {
      up: html.classList.contains('is-upscaled'),
      uiScale: Number(getComputedStyle(html).getPropertyValue('--ui-scale')),
      headerH,
      footerBottom,
      sections: rows,
      overflow: html.scrollWidth - window.innerWidth,
      dots: document.querySelectorAll('.slide-nav__dot').length,
      navDisplay: getComputedStyle(document.querySelector('.slide-nav')).display,
    };
  });
  ok(
    'слайды: на 2K контент увеличен как при ~160 % и не обрезается',
    k2.up && k2.uiScale >= 1.55 && k2.uiScale <= 1.66 && k2.headerH >= 105 && k2.dots === 6 && k2.navDisplay === 'flex' && k2.footerBottom === 1440 && k2.overflow <= 0 &&
      k2.sections.every((s) => s.tf.includes('scale(') && s.top >= k2.headerH - 2 && s.bottom <= 1440 + 1),
    JSON.stringify(k2),
  );
  await page.locator('.slide-nav__dot').nth(1).click();
  await page.waitForTimeout(1000);
  await page.locator('[data-calc-sample]').click();
  await page.waitForSelector('[data-calc-result]:not([hidden])', { timeout: 20000 });
  await page.waitForTimeout(900);
  await page.locator('[data-calc-send]').click();
  await page.waitForTimeout(450);
  const dlgBefore = await page.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    const r = d?.getBoundingClientRect();
    const cases = document.getElementById('cases');
    const csr = cases.getBoundingClientRect();
    const ccr = cases.querySelector(':scope > .container').getBoundingClientRect();
    const win = document.querySelector('.calc__window').getBoundingClientRect();
    return {
      open: Boolean(d), w: r ? Math.round(r.width) : 0, cx: r ? Math.round(r.left + r.width / 2) : 0, cy: r ? Math.round(r.top + r.height / 2) : 0,
      calcWinBottom: Math.round(win.bottom), calcWinTop: Math.round(win.top),
      casesBand: { top: Math.round(ccr.top - csr.top), bottom: Math.round(ccr.bottom - csr.top) },
    };
  });
  await page.mouse.move(100, 100);
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(250);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('PageDown');
  await page.keyboard.press('End');
  await page.waitForTimeout(700);
  const dlgDuring = await page.evaluate(() => ({ slide: document.documentElement.dataset.slide, y: Math.round(window.scrollY), open: Boolean(document.querySelector('dialog[open]')) }));
  await page.locator('[data-messenger-dialog] [data-dialog-close]').click();
  await page.waitForTimeout(350);
  const dlgAfter = await page.evaluate(() => ({ slide: document.documentElement.dataset.slide, y: Math.round(window.scrollY), open: Boolean(document.querySelector('dialog[open]')) }));
  ok(
    'слайды: на 2K диалог масштабирован, по центру и блокирует перелистывание фона',
    dlgBefore.open && dlgBefore.w > 650 && Math.abs(dlgBefore.calcWinBottom - dlgBefore.casesBand.bottom) <= 1 && dlgBefore.calcWinTop > dlgBefore.casesBand.top + 100 && dlgBefore.casesBand.bottom <= 1439 && Math.abs(dlgBefore.cx - 1280) <= 2 && Math.abs(dlgBefore.cy - 720) <= 2 &&
      dlgDuring.open && dlgDuring.slide === '1' && dlgDuring.y === 1440 &&
      !dlgAfter.open && dlgAfter.slide === '1' && dlgAfter.y === 1440,
    JSON.stringify({ dlgBefore, dlgDuring, dlgAfter }),
  );
  ok('слайды: 2K без ошибок в консоли', errors.length === 0, JSON.stringify(errors.slice(0, 5)));
  await context.close();
}
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const m = await page.evaluate(() => {
    const sections = [...document.querySelectorAll('main > section')];
    return {
      mode: document.documentElement.classList.contains('slides-mode'),
      ih: window.innerHeight,
      sections: sections.map((s) => ({ id: s.id, h: Math.round(s.getBoundingClientRect().height), sh: s.scrollHeight, overflow: getComputedStyle(s).overflowY })),
      navDisplay: getComputedStyle(document.querySelector('.slide-nav')).display,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  const cdp = await context.newCDPSession(page);
  const swipe = async (x, y0, y1) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0, id: 1 }] });
    for (let i = 1; i <= 10; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * i) / 10, id: 1 }] });
      await page.waitForTimeout(14);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(1150);
  };
  await swipe(200, 640, 280);
  const inner = await page.evaluate(() => ({ slide: document.documentElement.dataset.slide, y: Math.round(window.scrollY), heroScroll: Math.round(document.querySelector('#top').scrollTop) }));
  await swipe(200, 640, 280);
  const next = await page.evaluate(() => ({ slide: document.documentElement.dataset.slide, y: Math.round(window.scrollY), ih: window.innerHeight }));
  ok(
    'слайды: на телефоне каждый раздел целиком в экране (без внутренней прокрутки), свайп сразу переходит к следующему',
    m.mode && m.ih === 844 && m.sections.length === 6 && m.sections.every((s) => s.h === 844 && s.sh <= 845 && s.overflow === 'hidden') && m.navDisplay === 'none' && m.overflow <= 0 &&
      inner.slide === '1' && inner.y === m.ih && inner.heroScroll === 0 &&
      next.slide === '2' && next.y === next.ih * 2,
    JSON.stringify({ m, inner, next }),
  );
  ok('слайды: мобильный режим без ошибок в консоли', errors.length === 0, JSON.stringify(errors.slice(0, 5)));
  await context.close();
}


/* ================= 7. Фирменный акцент #0DE383 и переключатель темы ================= */
{
  const { context, page, errors } = await newPage({ mode: 'default' });
  await page.waitForTimeout(900);
  const initial = await page.evaluate(() => {
    const root = document.documentElement;
    const cs = getComputedStyle(root);
    const btn = document.querySelector('.hero__actions .btn--primary');
    const mark = document.querySelector('.hero__mark');
    const sw = document.querySelector('[data-mode-root]');
    const r = sw?.getBoundingClientRect();
    return {
      amber: cs.getPropertyValue('--amber').trim(),
      hover: cs.getPropertyValue('--amber-hover').trim(),
      bright: cs.getPropertyValue('--amber-bright').trim(),
      ink: cs.getPropertyValue('--amber-ink').trim(),
      rgb: cs.getPropertyValue('--amber-rgb').trim(),
      accentAttr: root.dataset.accent,
      btnBg: btn ? getComputedStyle(btn).backgroundImage : '',
      markBg: mark ? getComputedStyle(mark).backgroundColor : '',
      markBgImage: mark ? getComputedStyle(mark).backgroundImage : '',
      colorInputs: document.querySelectorAll('input[type="color"], [data-accent-input]').length,
      oldUi: document.querySelectorAll('[data-accent-toggle], [data-accent-panel], [data-accent-preset], [data-accent-reset], [data-accent-value]').length,
      storedAccent: (() => { try { return localStorage.getItem('demprint.accent'); } catch { return 'ERR'; } })(),
      mode: root.dataset.mode,
      themeAttr: root.dataset.theme,
      storedMode: (() => { try { return localStorage.getItem('demprint.mode'); } catch { return 'ERR'; } })(),
      debugMenu: Boolean(document.querySelector('[data-design-root], [data-design-toggle], [data-design-panel], [data-theme-preset]')),
      extraThemeCss: [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute('href') || '').filter((h) => /themes\.css|theme-(editorial|aurora|brutal|neon)/.test(h)),
      switcher: Boolean(sw && r && r.left >= 0 && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth),
      buttons: [...document.querySelectorAll('[data-mode-root] [data-mode-set]')].map((b) => ({ mode: b.dataset.modeSet, pressed: b.getAttribute('aria-pressed'), label: b.getAttribute('aria-label'), text: b.textContent.trim() })),
      menuButtons: document.querySelectorAll('.menu__theme [data-mode-set]').length,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      bodyBgImage: getComputedStyle(document.body).backgroundImage,
      titleColor: getComputedStyle(document.querySelector('.hero__title')).color,
      metaColor: document.querySelector('meta[name="theme-color"]')?.content,
      slideNavBg: getComputedStyle(document.querySelector('.slide-nav')).backgroundColor,
    };
  });
  ok(
    'акцент: фирменный зелёный #0DE383, палитра зафиксирована, выбора цвета больше нет',
    initial.amber.toLowerCase() === '#0de383' && initial.hover.toLowerCase() === '#0cb86b' && initial.bright.toLowerCase() === '#50f7ac' && initial.ink.toLowerCase() === '#0c7848' &&
      initial.rgb === '13, 227, 131' && initial.accentAttr === '0de383' &&
      initial.btnBg.includes('rgb(80, 247, 172)') && initial.btnBg.includes('rgb(13, 227, 131)') &&
      (initial.markBg === 'rgb(13, 227, 131)' || (initial.markBgImage.includes('rgb(80, 247, 172)') && initial.markBgImage.includes('rgb(13, 227, 131)'))) &&
      initial.colorInputs === 0 && initial.oldUi === 0 && initial.storedAccent === null,
    JSON.stringify(initial),
  );
  ok(
    'тема: дебаг-меню «Дизайн» и лишние темы удалены, осталась одна тема с переключателем светлая/тёмная в углу',
    initial.themeAttr === 'emerald' && !initial.debugMenu && initial.extraThemeCss.length === 0 && initial.switcher && initial.menuButtons === 2 &&
      initial.buttons.length === 2 && initial.buttons.map((b) => b.mode).join() === 'light,dark' && initial.buttons.every((b) => b.label && b.text),
    JSON.stringify(initial),
  );
  ok(
    'тема: по умолчанию тёмная контрастная — тёмный фон, светлый заголовок, узор из окружностей',
    initial.mode === 'dark' && initial.storedMode === null && initial.buttons[1].pressed === 'true' &&
      initial.bodyBg === 'rgb(5, 13, 10)' && initial.bodyBgImage.includes('/images/rings.svg') && initial.titleColor === 'rgb(244, 251, 247)' &&
      initial.metaColor === '#050D0A',
    JSON.stringify(initial),
  );
  await page.locator('[data-mode-root] [data-mode-set="light"]').click();
  await page.waitForTimeout(450);
  const light = await page.evaluate(() => ({
    mode: document.documentElement.dataset.mode,
    stored: localStorage.getItem('demprint.mode'),
    pressed: document.querySelector('[data-mode-set][aria-pressed="true"]')?.dataset.modeSet,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    bodyBgImage: getComputedStyle(document.body).backgroundImage,
    titleColor: getComputedStyle(document.querySelector('.hero__title')).color,
    metaColor: document.querySelector('meta[name="theme-color"]')?.content,
  }));
  ok(
    'тема: переключатель переводит сайт в светлую тему и запоминает выбор',
    light.mode === 'light' && light.stored === 'light' && light.pressed === 'light' && light.bodyBg === 'rgb(237, 230, 216)' &&
      light.bodyBgImage.includes('/images/rings-light.svg') && light.titleColor === 'rgb(21, 25, 28)' && light.metaColor === '#EDE6D8',
    JSON.stringify(light),
  );
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const persisted = await page.evaluate(() => ({
    mode: document.documentElement.dataset.mode,
    pressed: document.querySelector('[data-mode-set][aria-pressed="true"]')?.dataset.modeSet,
    bodyBg: getComputedStyle(document.body).backgroundColor,
  }));
  ok(
    'тема: выбранная светлая тема сохраняется после перезагрузки',
    persisted.mode === 'light' && persisted.pressed === 'light' && persisted.bodyBg === 'rgb(237, 230, 216)',
    JSON.stringify(persisted),
  );
  await page.locator('[data-mode-root] [data-mode-set="dark"]').click();
  await page.waitForTimeout(450);
  const back = await page.evaluate(() => ({
    mode: document.documentElement.dataset.mode,
    stored: localStorage.getItem('demprint.mode'),
    pressed: document.querySelector('[data-mode-set][aria-pressed="true"]')?.dataset.modeSet,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    bodyBgImage: getComputedStyle(document.body).backgroundImage,
  }));
  ok(
    'тема: возврат в тёмную тему возвращает контрастный фон с окружностями',
    back.mode === 'dark' && back.stored === 'dark' && back.pressed === 'dark' && back.bodyBg === 'rgb(5, 13, 10)' && back.bodyBgImage.includes('/images/rings.svg'),
    JSON.stringify(back),
  );
  ok('акцент и переключатель темы: нет ошибок в консоли', errors.length === 0, JSON.stringify(errors.slice(0, 5)));
  await context.close();
}


/* ================= 8. Две темы (светлая и тёмная): структура, контраст, телефон ================= */
{
  const openMode = async (mode, viewport = { width: 1440, height: 950 }, mobile = false) => {
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 1,
      locale: 'ru-RU',
      isMobile: mobile,
      hasTouch: mobile,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
    await page.addInitScript((m) => {
      try {
        localStorage.setItem('demprint.mode', m);
      } catch {}
    }, mode);
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    return { context, page, errors };
  };
  const fp = async (page) =>
    page.evaluate(() => {
      const g = (s) => document.querySelector(s);
      const cs = (s) => getComputedStyle(g(s));
      const parse = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
      const lum = (c) => {
        const a = c.map((v) => {
          v /= 255;
          return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
      };
      const ratio = (fg, bg) => {
        const l1 = lum(parse(fg));
        const l2 = lum(parse(bg));
        return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 10) / 10;
      };
      const btns = [...document.querySelectorAll('.hero__actions .hero__btn')].map((e) => e.getBoundingClientRect());
      const actions = g('.hero__actions').getBoundingClientRect();
      const specs = g('.hero__specs').getBoundingClientRect();
      const sw = g('[data-mode-root]')?.getBoundingClientRect();
      return {
        mode: document.documentElement.dataset.mode,
        stored: (() => { try { return localStorage.getItem('demprint.mode'); } catch { return null; } })(),
        pressed: g('[data-mode-set][aria-pressed="true"]')?.dataset.modeSet,
        overflowX: document.documentElement.scrollWidth - innerWidth,
        sections: document.querySelectorAll('main > section').length,
        heroKids: [...document.querySelector('.hero__grid').children].map((e) => String(e.className || e.tagName).split(' ')[0]),
        extras: document.querySelectorAll('.neon-hero__copy,.neon-kicker,.editorial-cover,.editorial-rubric,.aurora-hero__intro,.aurora-pill,.brutal-hero__copy,.brutal-kicker,.brutal-marquee').length,
        bodyBg: cs('body').backgroundColor,
        bodyImg: cs('body').backgroundImage,
        titleColor: cs('.hero__title').color,
        leadColor: cs('.hero__lead').color,
        specCardBg: getComputedStyle(g('.hero__specs .hero__spec') || g('.hero__specs')).backgroundColor,
        calcBg: cs('.calc').backgroundColor,
        calcTitleColor: cs('.calc__head .h2').color,
        worksTitleColor: cs('.works .h2').color,
        faqBg: cs('.faq-item').backgroundColor,
        contactsBg: cs('.contacts').backgroundColor,
        slideBg: cs('.slide-nav').backgroundColor,
        bodyImgSize: cs('body').backgroundSize,
        bodyImgPos: cs('body').backgroundPosition,
        calcRingsSize: getComputedStyle(g('.calc'), '::after').backgroundSize,
        contactsRingsSize: getComputedStyle(g('.contacts'), '::after').backgroundSize,
        carouselReady: Boolean(document.querySelector('.carousel.is-ready')),
        carouselBg: cs('.carousel__viewport').backgroundImage,
        carouselBgColor: cs('.carousel__viewport').backgroundColor,
        carouselShadow: cs('.carousel__viewport').boxShadow,
        carouselRadius: cs('.carousel__viewport').borderTopLeftRadius,
        carouselMask: cs('.carousel__viewport').maskImage || cs('.carousel__viewport').webkitMaskImage || '',
        carouselBefore: getComputedStyle(g('.carousel__viewport'), '::before').content,
        sideWorkFilter: getComputedStyle(g('#works .work[data-pos="1"] .work__card') || document.body).filter,
        casesContBg: cs('.cases > .container').backgroundImage,
        casesContBorder: cs('.cases > .container').borderTopWidth,
        casesContRadius: cs('.cases > .container').borderTopLeftRadius,
        casesCardBg: cs('.cases__card').backgroundImage,
        casesCardBgColor: cs('.cases__card').backgroundColor,
        casesCardBorder: cs('.cases__card').borderTopWidth,
        casesCardShadow: cs('.cases__card').boxShadow,
        casesCardRadius: parseFloat(cs('.cases__card').borderTopLeftRadius),
        casesStageBorder: cs('.compare__stage').borderTopWidth,
        casesStageRadius: cs('.compare__stage').borderTopLeftRadius,
        casesStageShadow: cs('.compare__stage').boxShadow,
        casesStageAfter: getComputedStyle(g('.compare__stage'), '::after').content,
        casesImgMask: cs('.compare__stage .compare__img').maskImage || cs('.compare__stage .compare__img').webkitMaskImage || '',
        casesBlur: (() => {
          const a = getComputedStyle(g('.compare__stage'), '::after');
          return a.backdropFilter || a.webkitBackdropFilter || '';
        })(),
        casesStageShare: (() => {
          const st = g('.case-panel:not([hidden]) .compare__stage')?.getBoundingClientRect();
          const cont = g('#cases > .container')?.getBoundingClientRect();
          return st && cont && cont.width ? Math.round((st.width / cont.width) * 100) : 0;
        })(),
        heroContrast: ratio(cs('.hero__title').color, cs('body').backgroundColor),
        calcContrast: ratio(cs('.calc__head .h2').color, cs('.calc').backgroundColor),
        specGap: Math.round(specs.top - actions.bottom),
        btnGap: btns.length === 2 ? Math.round(btns[1].left - btns[0].right) : 0,
        switcher: Boolean(sw && sw.left >= 0 && sw.top >= 0 && sw.right <= innerWidth && sw.bottom <= innerHeight),
        watermarks: document.querySelectorAll('.calc__bar-title, .calc__viewer-empty-sub').length,
        primaryColor: getComputedStyle(g('.hero__actions .btn--primary')).color,
        primaryContrast: ratio(cs('.hero__actions .btn--primary').color, 'rgb(13, 227, 131)'),
        primaryShadow: cs('.hero__actions .btn--primary').boxShadow,
        headerCtaColor: cs('.header__cta').color,
        calcSendColor: cs('.calc__send-btn').color,
        calcSendShadow: cs('.calc__send-btn').boxShadow,
      };
    });

  const L = await openMode('light');
  const lfp = await fp(L.page);
  const D = await openMode('dark');
  const dfp = await fp(D.page);

  ok(
    'тема «светлая»: тёплая бумага, тёмный заголовок, светлые карточки, контраст героя ≥ 12',
    lfp.mode === 'light' && lfp.stored === 'light' && lfp.pressed === 'light' && lfp.overflowX <= 0 && lfp.sections === 6 &&
      lfp.bodyBg === 'rgb(237, 230, 216)' && lfp.bodyImg.includes('/images/rings-light.svg') && lfp.titleColor === 'rgb(21, 25, 28)' && lfp.heroContrast >= 12 &&
      lfp.slideBg.includes('247, 242, 232'),
    JSON.stringify(lfp),
  );
  ok(
    'тема «тёмная» (по умолчанию): контрастный зелёно-чёрный фон с окружностями, светлый текст, контраст героя ≥ 12',
    dfp.mode === 'dark' && dfp.stored === 'dark' && dfp.pressed === 'dark' && dfp.overflowX <= 0 && dfp.sections === 6 &&
      dfp.bodyBg === 'rgb(5, 13, 10)' && dfp.bodyImg.includes('/images/rings.svg') && dfp.titleColor === 'rgb(244, 251, 247)' && dfp.heroContrast >= 12 &&
      dfp.leadColor !== lfp.leadColor && dfp.faqBg !== lfp.faqBg && dfp.slideBg !== lfp.slideBg,
    JSON.stringify(dfp),
  );
  ok(
    'темы: в тёмной теме шапка, карточки характеристик и калькулятор читаются (контрасты и тёмные секции)',
    dfp.calcBg === 'rgb(4, 16, 11)' && dfp.calcContrast >= 12 && dfp.specCardBg !== lfp.specCardBg && dfp.calcTitleColor === 'rgb(251, 250, 247)' &&
      dfp.worksTitleColor === 'rgb(238, 246, 241)' && lfp.worksTitleColor === 'rgb(21, 25, 28)',
    JSON.stringify({ d: { calcBg: dfp.calcBg, calcContrast: dfp.calcContrast, spec: dfp.specCardBg, w: dfp.worksTitleColor }, l: { spec: lfp.specCardBg, w: lfp.worksTitleColor } }),
  );
  ok(
    'герой: карточки характеристик идут сразу под кнопками, зазор равен зазору между кнопками (в обеих темах)',
    lfp.heroKids.join() === 'hero__title,hero__lead,printer,hero__actions,hero__specs' && lfp.extras === 0 && dfp.heroKids.join() === lfp.heroKids.join() && dfp.extras === 0 &&
      Math.abs(lfp.specGap - lfp.btnGap) <= 1 && Math.abs(dfp.specGap - dfp.btnGap) <= 1 && lfp.specGap >= 8 && lfp.specGap <= 14 && lfp.switcher && dfp.switcher,
    JSON.stringify({ lg: lfp.specGap, lb: lfp.btnGap, dg: dfp.specGap, db: dfp.btnGap, sw: [lfp.switcher, dfp.switcher] }),
  );
  ok(
    'тёмная тема: кнопки с зелёной заливкой с тёмным текстом (контраст ≥ 7) и мягким свечением без «засветов»',
    dfp.primaryContrast >= 7 && dfp.primaryColor === 'rgb(4, 20, 13)' && dfp.headerCtaColor === 'rgb(4, 20, 13)' && dfp.calcSendColor === 'rgb(4, 20, 13)' &&
      lfp.primaryColor === 'rgb(21, 25, 28)' && lfp.primaryContrast >= 7 &&
      !/rgba\(13, 227, 131, 0\.[6-9]/.test(dfp.primaryShadow) && !/rgba\(13, 227, 131, 0\.[6-9]/.test(dfp.calcSendShadow) &&
      /rgba\(13, 227, 131, 0\.[1-5]/.test(dfp.primaryShadow),
    JSON.stringify({ pc: dfp.primaryColor, pcr: dfp.primaryContrast, hc: dfp.headerCtaColor, sc: dfp.calcSendColor, ps: dfp.primaryShadow, ss: dfp.calcSendShadow, lp: lfp.primaryColor }),
  );
  ok(
    'работы: окно карусели убрано — прозрачный фон без тени, карточки растворяются маской у левого и правого краёв (обе темы)',
    lfp.carouselReady && dfp.carouselReady && lfp.carouselBg === 'none' && dfp.carouselBg === 'none' &&
      lfp.carouselBgColor === 'rgba(0, 0, 0, 0)' && dfp.carouselBgColor === 'rgba(0, 0, 0, 0)' &&
      lfp.carouselShadow === 'none' && dfp.carouselShadow === 'none' && lfp.carouselRadius === '0px' && dfp.carouselRadius === '0px' &&
      lfp.carouselBefore === 'none' && dfp.carouselBefore === 'none' &&
      lfp.carouselMask.includes('linear-gradient') && dfp.carouselMask.includes('linear-gradient') &&
      lfp.carouselMask.includes('rgba(0, 0, 0, 0) 0%') && dfp.carouselMask.includes('rgba(0, 0, 0, 0) 0%') &&
      lfp.sideWorkFilter.includes('brightness(0.82)') && dfp.sideWorkFilter.includes('brightness(0.55)'),
    JSON.stringify({ l: [lfp.carouselBg, lfp.carouselBgColor, lfp.carouselShadow, lfp.carouselRadius, lfp.carouselBefore, lfp.carouselMask], d: [dfp.carouselBg, dfp.carouselBgColor, dfp.carouselShadow, dfp.carouselRadius, dfp.carouselBefore, dfp.carouselMask], lf: lfp.sideWorkFilter, df: dfp.sideWorkFilter }),
  );
  const casesNoWindow = (f) =>
    f.casesContBg === 'none' && f.casesContBorder === '0px' && f.casesContRadius === '0px' &&
    f.casesCardBg === 'none' && f.casesCardBgColor === 'rgba(0, 0, 0, 0)' && f.casesCardBorder === '0px' && f.casesCardShadow === 'none' && f.casesCardRadius === 0 &&
    parseFloat(f.casesStageBorder) >= 1 && parseFloat(f.casesStageRadius) >= 16 && f.casesStageShadow !== 'none' &&
    f.casesImgMask === 'none' && f.casesBlur === 'none' && f.casesStageAfter === 'none' && f.casesStageShare >= 62;
  ok(
    'кейсы: окно убрано у раздела; слайдер расширен (≈2/3 ширины) с прежней рамкой, скруглением и тенью, без маски и размытия (обе темы)',
    casesNoWindow(lfp) && casesNoWindow(dfp),
    JSON.stringify({
      l: { card: [lfp.casesCardBg, lfp.casesCardBgColor, lfp.casesCardBorder, lfp.casesCardShadow, lfp.casesCardRadius], stage: [lfp.casesStageBorder, lfp.casesStageRadius, lfp.casesStageShadow !== 'none', lfp.casesImgMask, lfp.casesBlur, lfp.casesStageAfter, lfp.casesStageShare] },
      d: { card: [dfp.casesCardBg, dfp.casesCardBgColor, dfp.casesCardBorder, dfp.casesCardShadow, dfp.casesCardRadius], stage: [dfp.casesStageBorder, dfp.casesStageRadius, dfp.casesStageShadow !== 'none', dfp.casesImgMask, dfp.casesBlur, dfp.casesStageAfter, dfp.casesStageShare] },
    }),
  );
  ok(
    'фон с окружностями покрывает весь экран на любой ширине (cover: страница, калькулятор и контакты — в обеих темах)',
    lfp.bodyImgSize === 'cover' && dfp.bodyImgSize === 'cover' && lfp.bodyImgPos.startsWith('100% 0') && dfp.bodyImgPos.startsWith('100% 0') &&
      lfp.calcRingsSize === 'cover' && dfp.calcRingsSize === 'cover' && lfp.contactsRingsSize === 'cover' && dfp.contactsRingsSize === 'cover',
    JSON.stringify({ l: [lfp.bodyImgSize, lfp.bodyImgPos, lfp.calcRingsSize, lfp.contactsRingsSize], d: [dfp.bodyImgSize, dfp.bodyImgPos, dfp.calcRingsSize, dfp.contactsRingsSize] }),
  );
  ok('темы: обе загружаются без ошибок в консоли', L.errors.length === 0 && D.errors.length === 0, JSON.stringify({ l: L.errors.slice(0, 3), d: D.errors.slice(0, 3) }));
  await L.context.close();
  await D.context.close();

  // Телефон: обе темы без переполнения, герой ниже шапки, переключатель в экране, контакты и карта в порядке.
  const mobile = {};
  for (const mode of ['light', 'dark']) {
    const { context, page, errors } = await openMode(mode, { width: 390, height: 844 }, true);
    const info = await page.evaluate(() => {
      const header = document.querySelector('.header').getBoundingClientRect();
      const title = document.querySelector('.hero__title').getBoundingClientRect();
      const fixedSwitch = getComputedStyle(document.querySelector('[data-mode-root]')).display;
      const menuThemeBtns = document.querySelectorAll('.menu__theme [data-mode-set]').length;
      const sections = [...document.querySelectorAll('main > section')];
      const values = [...document.querySelectorAll('.channel__value')].map((v) => {
        const r = v.getBoundingClientRect();
        return { h: Math.round(r.height), w: Math.round(r.width) };
      });
      const map = document.querySelector('.contacts__map')?.getBoundingClientRect();
      return {
        overflowX: document.documentElement.scrollWidth - innerWidth,
        sections: sections.map((s) => Math.round(s.getBoundingClientRect().height)),
        titleBelowHeader: title.top >= header.bottom - 1,
        toggleInMenu: fixedSwitch === 'none' && menuThemeBtns === 2,
        valueMaxH: Math.max(...values.map((v) => v.h)),
        valueMinW: Math.min(...values.map((v) => v.w)),
        mapWidth: map ? Math.round(map.width) : 0,
        mapInside: Boolean(map && map.left >= 0 && map.right <= innerWidth),
      };
    });
    info.errs = errors.length;
    mobile[mode] = info;
    await context.close();
  }
  ok(
    'телефон: обе темы без горизонтального переполнения, герой ниже шапки, переключатель темы — в «Меню» (не поверх контента)',
    Object.values(mobile).every((m) => m.overflowX <= 0 && m.sections.length === 6 && m.sections.every((h) => h === 844) && m.titleBelowHeader && m.toggleInMenu && m.errs === 0),
    JSON.stringify(mobile),
  );
  ok(
    'телефон: подписи каналов в контактах не сжимаются в столбик по буквам, карта помещается в экран',
    Object.values(mobile).every((m) => m.valueMaxH <= 46 && m.valueMinW >= 80 && m.mapWidth > 280 && m.mapInside),
    JSON.stringify(mobile),
  );
}


/* ================= 9. Мобильная вёрстка: каждый слайд целиком в экране ================= */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('demprint.mode', 'dark');
    } catch {}
  });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('html.slides-mode', { timeout: 15000 });
  await page.waitForTimeout(1600);
  const slides = [];
  for (let i = 0; i < 6; i++) {
    await page.evaluate((idx) => {
      const s = document.querySelectorAll('main > section')[idx];
      window.scrollTo(0, s.offsetTop);
      s.scrollTop = 0;
    }, i);
    await page.waitForTimeout(450);
    slides.push(
      await page.evaluate((idx) => {
        const s = document.querySelectorAll('main > section')[idx];
        const c = s.querySelector(':scope > .container');
        const footer = document.querySelector('.footer');
        const contentBottom = Math.round(Math.max(c.getBoundingClientRect().bottom, s.id === 'contacts' ? footer.getBoundingClientRect().bottom : 0));
        const cta = document.querySelector('[data-mobile-cta]');
        const ctaVisible = cta.classList.contains('is-visible');
        const ctaTop = ctaVisible ? Math.round(cta.getBoundingClientRect().top) : null;
        return { id: s.id, sh: s.scrollHeight, ch: s.clientHeight, overflow: getComputedStyle(s).overflowY, contentBottom, ctaVisible, ctaTop };
      }, i),
    );
  }
  ok(
    'мобильная вёрстка 390×844: все 6 слайдов целиком в экране — без внутренней прокрутки и переполнения',
    slides.length === 6 && slides.every((s) => s.ch === 844 && s.sh <= 845 && s.overflow === 'hidden' && s.contentBottom <= 844),
    JSON.stringify(slides),
  );
  ok(
    'мобильная вёрстка: контент не заходит под нижнюю кнопку «Написать» (где она видна)',
    slides.every((s) => !s.ctaVisible || s.contentBottom <= s.ctaTop + 1),
    JSON.stringify(slides.map((s) => ({ id: s.id, bottom: s.contentBottom, cta: s.ctaVisible ? s.ctaTop : null }))),
  );
  await page.evaluate(() => {
    const s = document.querySelector('#calc');
    window.scrollTo(0, s.offsetTop);
  });
  await page.waitForTimeout(300);
  await page.locator('[data-calc-sample]').click();
  await page.waitForSelector('[data-calc-result]:not([hidden])', { timeout: 30000 });
  await page.waitForTimeout(1200);
  const res = await page.evaluate(() => {
    const s = document.querySelector('#calc');
    const c = s.querySelector(':scope > .container');
    const cta = document.querySelector('[data-mobile-cta]');
    return {
      sh: s.scrollHeight,
      ch: s.clientHeight,
      overflow: getComputedStyle(s).overflowY,
      bottom: Math.round(c.getBoundingClientRect().bottom),
      ctaTop: cta.classList.contains('is-visible') ? Math.round(cta.getBoundingClientRect().top) : 844,
    };
  });
  ok('мобильная вёрстка: результат расчёта с моделью тоже целиком в экране (390×844)', res.ch === 844 && res.sh <= 845 && res.overflow === 'hidden' && res.bottom <= res.ctaTop + 1, JSON.stringify(res));

  // Контакты на телефоне: сначала каналы (контакты), затем карта и адрес с часами; подвал прижат к низу.
  await page.evaluate(() => {
    const s = document.querySelector('#contacts');
    window.scrollTo(0, s.offsetTop);
  });
  await page.waitForTimeout(500);
  const mobileFinal = await page.evaluate(() => {
    const r = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { t: Math.round(b.top), b: Math.round(b.bottom) };
    };
    return {
      title: r('#contacts .contacts__title'),
      lead: r('#contacts .contacts__lead'),
      channels: r('#contacts .channels'),
      map: r('#contacts .contacts__map'),
      meta: r('#contacts .contacts__meta'),
      footer: r('#contacts .footer'),
      footerInner: r('#contacts .footer__inner'),
      metaLabels: [...document.querySelectorAll('#contacts .contacts__meta dt')].map((d) => d.textContent.trim()),
      valuesFit: [...document.querySelectorAll('#contacts .channel__value')].every((v) => v.scrollWidth <= v.clientWidth + 1),
      mapImg: Boolean(document.querySelector('#contacts .map__image')),
      ih: window.innerHeight,
    };
  });
  ok(
    'телефон (контакты): сначала каналы, затем карта и адрес с часами; подвал прижат к низу экрана',
    mobileFinal.title.b < mobileFinal.lead.t && mobileFinal.lead.b < mobileFinal.channels.t && mobileFinal.channels.b < mobileFinal.map.t &&
      mobileFinal.map.b < mobileFinal.meta.t && mobileFinal.meta.b < mobileFinal.footer.t + 1 && Math.abs(mobileFinal.footer.b - mobileFinal.ih) <= 1 &&
      mobileFinal.footerInner.b <= mobileFinal.ih + 1 && mobileFinal.metaLabels.join('|') === 'Адрес|Работаем|Контактное лицо' && mobileFinal.valuesFit && mobileFinal.mapImg,
    JSON.stringify(mobileFinal),
  );
  ok(
    'телефон: на FAQ видна нижняя кнопка «Написать», на слайде контактов она скрыта',
    slides.find((s) => s.id === 'faq')?.ctaVisible === true && slides.find((s) => s.id === 'contacts')?.ctaVisible === false,
    JSON.stringify(slides.map((s) => ({ id: s.id, cta: s.ctaVisible }))),
  );

  // Переключатель темы в «Меню»
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(350);
  const before = await page.evaluate(() => ({
    fixed: getComputedStyle(document.querySelector('[data-mode-root]')).display,
    menuBtns: document.querySelectorAll('.menu__theme [data-mode-set]').length,
  }));
  await page.locator('.menu__toggle').click();
  await page.waitForTimeout(350);
  const openInfo = await page.evaluate(() => {
    const t = document.querySelector('.menu__theme');
    const r = t?.getBoundingClientRect();
    return { open: document.querySelector('[data-menu]').open, visible: Boolean(t && r && r.height > 20 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth), pressed: t?.querySelector('[data-mode-set][aria-pressed="true"]')?.dataset.modeSet };
  });
  await page.locator('.menu__theme [data-mode-set="light"]').click();
  await page.waitForTimeout(450);
  const afterLight = await page.evaluate(() => ({
    mode: document.documentElement.dataset.mode,
    stored: localStorage.getItem('demprint.mode'),
    bodyBg: getComputedStyle(document.body).backgroundColor,
    pressed: [...document.querySelectorAll('[data-mode-set][aria-pressed="true"]')].map((b) => b.dataset.modeSet),
  }));
  await page.locator('.menu__theme [data-mode-set="dark"]').click();
  await page.waitForTimeout(400);
  const afterDark = await page.evaluate(() => ({ mode: document.documentElement.dataset.mode, stored: localStorage.getItem('demprint.mode'), bodyBg: getComputedStyle(document.body).backgroundColor }));
  ok(
    'телефон: переключатель темы перенесён в «Меню» — «Светлая/Тёмная» переключает тему и синхронизируется',
    before.fixed === 'none' && before.menuBtns === 2 && openInfo.open && openInfo.visible && openInfo.pressed === 'dark' &&
      afterLight.mode === 'light' && afterLight.stored === 'light' && afterLight.bodyBg === 'rgb(237, 230, 216)' && afterLight.pressed.length >= 2 && afterLight.pressed.every((x) => x === 'light') &&
      afterDark.mode === 'dark' && afterDark.stored === 'dark' && afterDark.bodyBg === 'rgb(5, 13, 10)',
    JSON.stringify({ before, openInfo, afterLight, afterDark }),
  );
  ok('мобильная вёрстка: без ошибок в консоли', errors.length === 0, JSON.stringify(errors.slice(0, 4)));
  await ctx.close();
}
{
  // Компактный телефон 360×800: все слайды и контакты тоже целиком в экране.
  const ctx360 = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, locale: 'ru-RU' });
  const page360 = await ctx360.newPage();
  const errors360 = [];
  page360.on('pageerror', (e) => errors360.push(e.message));
  page360.on('console', (m) => {
    if (m.type() === 'error') errors360.push(m.text());
  });
  await page360.addInitScript(() => {
    try {
      localStorage.setItem('demprint.mode', 'dark');
    } catch {}
  });
  await page360.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page360.waitForSelector('html.slides-mode', { timeout: 15000 });
  await page360.waitForTimeout(1500);
  const sizes360 = [];
  for (let i = 0; i < 6; i++) {
    await page360.evaluate((idx) => {
      const s = document.querySelectorAll('main > section')[idx];
      window.scrollTo(0, s.offsetTop);
      s.scrollTop = 0;
    }, i);
    await page360.waitForTimeout(350);
    sizes360.push(await page360.evaluate((idx) => {
      const s = document.querySelectorAll('main > section')[idx];
      const c = s.querySelector(':scope > .container');
      const footer = s.querySelector('.footer');
      const cta = document.querySelector('[data-mobile-cta]');
      const ctaVisible = cta.classList.contains('is-visible');
      return {
        id: s.id,
        sh: s.scrollHeight,
        ch: s.clientHeight,
        overflow: getComputedStyle(s).overflowY,
        bottom: Math.round(Math.max(c.getBoundingClientRect().bottom, footer ? footer.getBoundingClientRect().bottom : 0)),
        footerTop: footer ? Math.round(footer.getBoundingClientRect().top) : null,
        metaBottom: s.id === 'contacts' ? Math.round(s.querySelector('.contacts__meta')?.getBoundingClientRect().bottom ?? 0) : null,
        ctaTop: ctaVisible ? Math.round(cta.getBoundingClientRect().top) : null,
        footerBottom: footer ? Math.round(footer.getBoundingClientRect().bottom) : null,
      };
    }, i));
  }
  const c360 = sizes360.find((x) => x.id === 'contacts');
  ok(
    'мобильная вёрстка 360×800: все 6 слайдов и контакты (адрес не под подвалом) целиком в экране',
    sizes360.length === 6 && sizes360.every((x) => x.ch === 800 && x.sh <= 801 && x.overflow === 'hidden' && x.bottom <= 801 && (!x.ctaTop || x.bottom <= x.ctaTop)) &&
      c360 && c360.footerTop >= c360.metaBottom && c360.footerBottom === 800 && errors360.length === 0,
    JSON.stringify({ sizes360: sizes360.map(({ id, sh, ch, bottom, ctaTop, footerTop, metaBottom }) => ({ id, sh, ch, bottom, ctaTop, footerTop, metaBottom })), errors360: errors360.slice(0, 3) }),
  );
  await ctx360.close();
}
{
  // Реальные экраны Samsung S24 / Chrome: видны адресная строка и нижняя панель,
  // поэтому полезная высота ~640–660 px (и ~600 px у компактных моделей).
  const audits = {};
  for (const [w, h] of [[360, 640], [384, 660], [360, 600]]) {
    const key = `${w}x${h}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, locale: 'ru-RU' });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errs.push(m.text());
    });
    await page.addInitScript(() => {
      try {
        localStorage.setItem('demprint.mode', 'dark');
      } catch {}
    });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('html.slides-mode', { timeout: 15000 });
    await page.waitForTimeout(900);
    const slides = [];
    for (let i = 0; i < 6; i++) {
      await page.evaluate((idx) => {
        const s = document.querySelectorAll('main > section')[idx];
        window.scrollTo(0, s.offsetTop);
        s.scrollTop = 0;
      }, i);
      await page.waitForTimeout(400);
      if (i === 2) {
        await page
          .waitForFunction(() => [...document.querySelectorAll('#works .work img')].every((im) => im.complete && im.naturalWidth >= 800), null, { timeout: 8000 })
          .catch(() => {});
      }
      slides.push(
        await page.evaluate((idx) => {
          const s = document.querySelectorAll('main > section')[idx];
          const c = s.querySelector(':scope > .container');
          const cb = c.getBoundingClientRect();
          const headerB = Math.round(document.querySelector('.header').getBoundingClientRect().bottom);
          const cta = document.querySelector('[data-mobile-cta]');
          const ctaTop = cta.classList.contains('is-visible') ? Math.round(cta.getBoundingClientRect().top) : null;
          const limit = ctaTop ?? innerHeight;
          const out = {
            id: s.id,
            ch: s.clientHeight,
            sh: s.scrollHeight,
            overflow: getComputedStyle(s).overflowY,
            top: Math.round(cb.top),
            bottom: Math.round(cb.bottom),
            headerB,
            ctaTop,
            fits: cb.top >= headerB - 1 && cb.bottom <= limit + 1 && s.scrollHeight <= s.clientHeight + 1,
          };
          if (s.id === 'works') {
            const vp = s.querySelector('.carousel__viewport').getBoundingClientRect();
            const card = s.querySelector('.work[data-pos="0"] .work__card').getBoundingClientRect();
            const imgs = [...s.querySelectorAll('.work img')];
            out.cardFits = card.top >= vp.top - 1 && card.bottom <= vp.bottom + 1;
            out.images = imgs.map((im) => ({ ok: im.complete && im.naturalWidth === 800, src: im.currentSrc.split('/').pop(), w: im.naturalWidth }));
          }
          if (s.id === 'contacts') {
            const meta = s.querySelector('.contacts__meta').getBoundingClientRect();
            const footer = s.querySelector('.footer').getBoundingClientRect();
            const map = s.querySelector('.contacts__map-canvas').getBoundingClientRect();
            out.metaOk = meta.bottom <= footer.top + 1;
            out.footerBottom = Math.round(footer.bottom);
            out.mapH = Math.round(map.height);
          }
          return out;
        }, i),
      );
    }
    await page.evaluate(() => {
      const s = document.querySelector('#cases');
      window.scrollTo(0, s.offsetTop);
    });
    await page.waitForTimeout(350);
    let tabsFit = true;
    let photoMobile = false;
    for (const tab of ['idea', 'item', 'photo']) {
      await page.locator(`[data-case-tab="${tab}"]`).click();
      await page.waitForTimeout(320);
      if (tab === 'photo') {
        await page
          .waitForFunction(() => [...document.querySelectorAll('#case-panel-photo img')].every((im) => im.complete && im.naturalWidth === 840), null, { timeout: 6000 })
          .catch(() => {});
        photoMobile = await page.evaluate(() => {
          const imgs = [...document.querySelectorAll('#case-panel-photo img')];
          return imgs.length === 2 && imgs.every((im) => im.complete && im.naturalWidth === 840 && im.currentSrc.includes('-800.webp'));
        });
      }
      const fit = await page.evaluate(() => {
        const s = document.querySelector('#cases');
        const c = s.querySelector(':scope > .container').getBoundingClientRect();
        const cta = document.querySelector('[data-mobile-cta]');
        const ctaTop = cta.classList.contains('is-visible') ? cta.getBoundingClientRect().top : innerHeight;
        const headerB = document.querySelector('.header').getBoundingClientRect().bottom;
        return c.bottom <= ctaTop + 1 && s.scrollHeight <= s.clientHeight + 1 && c.top >= headerB - 1;
      });
      tabsFit = tabsFit && fit;
    }
    await page.evaluate(() => {
      const s = document.querySelector('#calc');
      window.scrollTo(0, s.offsetTop);
    });
    await page.waitForTimeout(300);
    await page.locator('[data-calc-sample]').click();
    await page.waitForSelector('[data-calc-result]:not([hidden])', { timeout: 30000 });
    await page.waitForTimeout(900);
    const calcResult = await page.evaluate(() => {
      const s = document.querySelector('#calc');
      const win = s.querySelector('.calc__window').getBoundingClientRect();
      const panel = s.querySelector('.calc__panel').getBoundingClientRect();
      const c = s.querySelector(':scope > .container').getBoundingClientRect();
      const cta = document.querySelector('[data-mobile-cta]');
      const ctaTop = cta.classList.contains('is-visible') ? cta.getBoundingClientRect().top : innerHeight;
      return {
        sh: s.scrollHeight,
        ch: s.clientHeight,
        panelFits: panel.bottom <= win.bottom + 1,
        bottom: Math.round(c.bottom),
        ctaTop: Math.round(ctaTop),
        fits: c.bottom <= ctaTop + 1 && s.scrollHeight <= s.clientHeight + 1,
      };
    });
    const works = slides.find((x) => x.id === 'works');
    const contacts = slides.find((x) => x.id === 'contacts');
    audits[key] = {
      w,
      h,
      slides: slides.map((s) => ({ id: s.id, fits: s.fits, cardFits: s.cardFits, metaOk: s.metaOk, mapH: s.mapH, footerBottom: s.footerBottom })),
      allSlides: slides.every((s) => s.ch === h && s.fits && s.overflow === 'hidden'),
      tabsFit,
      photoMobile,
      calcResult,
      worksMobileImages: Boolean(works?.images?.length === 8 && works.images.every((im) => im.ok && im.src.includes('-800.webp'))),
      contactsOk: Boolean(contacts?.metaOk && contacts.mapH >= (h <= 620 ? 80 : 100) && contacts.footerBottom === h),
      errs: errs.length,
    };
    await ctx.close();
  }
  ok(
    'мобильная вёрстка 360×640 (Samsung S24, Chrome) и 384×660: все 6 слайдов, карточка «Наших работ», вкладки, результат расчёта и контакты целиком в экране; фото — облегчённые 800 px',
    ['360x640', '384x660'].every((k) => {
      const a = audits[k];
      return Boolean(
        a &&
          a.errs === 0 &&
          a.allSlides &&
          a.tabsFit &&
          a.photoMobile &&
          a.calcResult.fits &&
          a.calcResult.panelFits &&
          a.worksMobileImages &&
          a.contactsOk,
      );
    }),
    JSON.stringify(audits),
  );
  ok(
    'мобильная вёрстка 360×600 (самый короткий экран Chrome): все 6 слайдов, вкладки и результат расчёта тоже помещаются',
    (() => {
      const a = audits['360x600'];
      return Boolean(
        a &&
          a.errs === 0 &&
          a.allSlides &&
          a.tabsFit &&
          a.photoMobile &&
          a.calcResult.fits &&
          a.calcResult.panelFits &&
          a.worksMobileImages &&
          a.contactsOk,
      );
    })(),
    JSON.stringify(audits['360x600']),
  );
}


/* ================= 10. Слайд «Нет файла? Не проблема!» — финальный баннер ================= */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'ru-RU' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text());
  });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('demprint.mode', 'light');
    } catch {}
  });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('html.slides-mode', { timeout: 15000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const s = document.querySelector('#cases');
    window.scrollTo(0, s.offsetTop);
  });
  await page.waitForTimeout(600);

  const d = await page.evaluate(() => {
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const s = document.querySelector('#cases');
    const st = s.getBoundingClientRect();
    const stage = rect('.case-panel:not([hidden]) .compare__stage');
    const info = rect('.case-panel:not([hidden]) .case-panel__info');
    const specs = rect('.case-panel:not([hidden]) .case-specs');
    const cards = [...document.querySelectorAll('.case-panel:not([hidden]) .case-spec')].map((el) => {
      const b = el.getBoundingClientRect();
      return {
        t: Math.round(b.top),
        b: Math.round(b.bottom),
        h: Math.round(b.height),
        dd: parseFloat(getComputedStyle(el.querySelector('dd')).fontSize),
        dt: parseFloat(getComputedStyle(el.querySelector('dt')).fontSize),
        num: getComputedStyle(el, '::before').content,
      };
    });
    return {
      switcherGone: !document.querySelector('.cases-variants, [data-cases-variant-btn]') && document.documentElement.getAttribute('data-cases-variant') === null,
      captionGone: !document.querySelector('.compare__caption') && !s.textContent.includes('Отсканировали уцелевшую ручку') && !s.textContent.includes('Восстановили форму по фотографиям') && !s.textContent.includes('Из описания в одно предложение'),
      head: rect('.cases__head'),
      tabs: rect('.cases .tabs'),
      stage,
      info,
      specs,
      cards,
      sh: s.scrollHeight,
      section: { t: Math.round(st.top), b: Math.round(st.bottom), h: Math.round(st.height) },
      overflowX: document.documentElement.scrollWidth - innerWidth,
      tabsFit: (() => {
        const t = document.querySelector('.cases .tabs');
        return t.scrollWidth <= t.clientWidth + 1 && [...t.querySelectorAll('.tab')].every((b) => b.scrollWidth <= b.clientWidth + 1);
      })(),
      icons: document.querySelectorAll('[data-case-tab] .tab__icon svg').length,
    };
  });
  ok(
    'слайд «Нет файла?»: постоянный баннер — окно «было / стало» одной высоты с колонкой «01 / 02», крупный текст карточек, подписей и переключателя вариантов нет',
    d.switcherGone && d.captionGone && d.icons === 3 && d.tabsFit &&
      d.tabs.l >= d.head.r - 1 && d.tabs.t < d.head.b &&
      Math.abs(d.stage.t - d.info.t) <= 1 && Math.abs(d.stage.b - d.info.b) <= 1 && Math.abs(d.stage.h - d.specs.h) <= 1 &&
      d.cards.length === 2 && Math.abs(d.cards[0].t - d.stage.t) <= 1 && Math.abs(d.cards[1].b - d.stage.b) <= 1 && Math.abs(d.cards[0].h - d.cards[1].h) <= 1 &&
      d.cards.every((c) => c.dd >= 16 && c.dt >= 10.5 && c.num !== 'none') &&
      d.sh === 950 && d.overflowX <= 0 && d.section.t === 0 && d.section.b === 950 && errs.length === 0,
    JSON.stringify({ d, errs: errs.slice(0, 3) }),
  );
  await ctx.close();

  const mob = {};
  for (const [w, h, tag] of [[390, 844, '390'], [360, 800, '360']]) {
    const mctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, locale: 'ru-RU' });
    const mp = await mctx.newPage();
    await mp.addInitScript(() => {
      try {
        localStorage.setItem('demprint.mode', 'dark');
      } catch {}
    });
    await mp.goto(BASE, { waitUntil: 'domcontentloaded' });
    await mp.waitForSelector('html.slides-mode', { timeout: 15000 });
    await mp.waitForTimeout(900);
    await mp.evaluate(() => {
      const s = document.querySelector('#cases');
      window.scrollTo(0, s.offsetTop);
    });
    await mp.waitForTimeout(500);
    if (tag === '390') await mp.screenshot({ path: `${OUT}/12-case-banner.png` }).catch(() => {});
    mob[tag] = await mp.evaluate(() => {
      const s = document.querySelector('#cases');
      const st = s.getBoundingClientRect();
      const cta = document.querySelector('[data-mobile-cta]');
      const rect = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), h: Math.round(b.height) };
      };
      const head = rect('.cases__head');
      const tabs = rect('.cases .tabs');
      const stage = rect('.case-panel:not([hidden]) .compare__stage');
      const info = rect('.case-panel:not([hidden]) .case-panel__info');
      const cards = [...document.querySelectorAll('.case-panel:not([hidden]) .case-spec')].map((el) => {
        const b = el.getBoundingClientRect();
        return {
          l: Math.round(b.left),
          r: Math.round(b.right),
          t: Math.round(b.top),
          b: Math.round(b.bottom),
          dd: parseFloat(getComputedStyle(el.querySelector('dd')).fontSize),
          dt: parseFloat(getComputedStyle(el.querySelector('dt')).fontSize),
        };
      });
      const contentBottom = Math.max(head.b, tabs.b, stage.b, info.b);
      const tabsEl = document.querySelector('.cases .tabs');
      return {
        vh: innerHeight,
        sh: s.scrollHeight,
        ch: s.clientHeight,
        overflowX: document.documentElement.scrollWidth - innerWidth,
        sectionTop: Math.round(st.top),
        sectionBottom: Math.round(st.bottom),
        ctaTop: cta.classList.contains('is-visible') ? Math.round(cta.getBoundingClientRect().top) : null,
        head,
        tabs,
        stage,
        info,
        cards,
        contentBottom,
        captionGone: !document.querySelector('.compare__caption'),
        switcherGone: !document.querySelector('.cases-variants, [data-cases-variant-btn]'),
        tabsFit: tabsEl.scrollWidth <= tabsEl.clientWidth + 1 && [...tabsEl.querySelectorAll('.tab')].every((b) => b.scrollWidth <= b.clientWidth + 1),
      };
    });
    await mctx.close();
  }
  ok(
    'слайд «Нет файла?» на телефонах 390×844 и 360×800: баннер целиком в экране — заголовок, переключатель, окно «было / стало» и две карточки с более крупным текстом, без подписей',
    Object.values(mob).every((m) => m.ch === m.vh && m.sh <= m.vh + 1 && m.overflowX <= 0 && m.sectionTop === 0 && m.sectionBottom === m.vh) &&
      Object.values(mob).every((m) => m.ctaTop !== null && m.contentBottom <= m.ctaTop - 1 && m.captionGone && m.switcherGone && m.tabsFit) &&
      Object.values(mob).every((m) => m.head.b < m.tabs.t && m.tabs.b < m.stage.t && m.stage.b < m.info.t && m.stage.t - m.tabs.b <= 14 && m.info.t - m.stage.b <= 14) &&
      Object.values(mob).every((m) => m.cards.length === 2 && Math.abs(m.cards[0].t - m.cards[1].t) <= 1 && Math.abs(m.cards[0].l - m.cards[1].l) > 40 &&
        m.cards.every((c) => c.l >= 0 && c.r <= m.vh + 50 && c.dd >= 13 && c.dt >= 10)) &&
      Object.values(mob).every((m) => m.cards.every((c) => c.r <= (m.vh === 844 ? 390 : 360) && c.l >= 0)),
    JSON.stringify(mob),
  );
}

/* ================= Редактор кадрирования фото (?frames=1) ================= */
{
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 950 },
    locale: 'ru-RU',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text());
  });
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  const editorUrl = new URL(BASE);
  editorUrl.searchParams.set('frames', '1');
  await page.goto(editorUrl.href, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('html.slides-mode', { timeout: 15000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const s = document.querySelector('#cases');
    window.scrollTo(0, s.offsetTop);
  });
  await page.waitForTimeout(450);
  await page.locator('[data-case-tab="photo"]').click();
  await page.waitForTimeout(450);

  const readEditor = () =>
    page.evaluate(() => ({
      panelOpen: !document.querySelector('[data-fe-panel]')?.hidden,
      caseLabel: document.querySelector('[data-fe-case]')?.textContent,
      framing: [...document.querySelectorAll('.compare__stage.is-framing')].length,
      layer: [...document.querySelectorAll('[data-fe-layer]')].find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.feLayer,
      pos: document.querySelector('[data-fe-pos]')?.textContent ?? '',
      scaleOut: document.querySelector('[data-fe-scale-out]')?.textContent ?? '',
      vars: Object.fromEntries(
        [...document.querySelectorAll('#case-panel-photo [data-frame-layer]')].map((i) => [
          i.dataset.frameLayer,
          [i.style.getPropertyValue('--fs'), i.style.getPropertyValue('--fx'), i.style.getPropertyValue('--fy')],
        ]),
      ),
      stagePos: document.querySelector('#case-panel-photo [data-compare-stage]')?.style.getPropertyValue('--pos'),
      split: document.querySelector('[data-fe-split]')?.value,
    }));

  const expectedBefore = frameVars(photoBeforeFrame);
  const expectedAfter = frameVars(photoAfterFrame);
  const e0 = await readEditor();
  ok(
    'редактор кадра: открывается по ?frames=1, панель и окно «Фото» готовы к правке (кадры из case-frames.json)',
    e0.panelOpen && e0.caseLabel === 'Вкладка «Фото»' && e0.framing === 1 && e0.layer === 'before' &&
      e0.pos === framePosText(photoBeforeFrame) && e0.scaleOut === frameScaleText(photoBeforeFrame) &&
      e0.vars.before.join() === expectedBefore.join() && e0.vars.after.join() === expectedAfter.join() &&
      e0.stagePos === '50%' && errs.length === 0,
    JSON.stringify({ e0, expectedBefore, expectedAfter, errs: errs.slice(0, 3) }),
  );
  await page.waitForTimeout(900);
  const paused = await readEditor();
  ok(
    'редактор кадра: автоползунок остановлен, граница сравнения на 50%',
    paused.stagePos === '50%' && paused.split === '50' &&
      paused.vars.before.join() === expectedBefore.join() && paused.vars.after.join() === expectedAfter.join(),
    JSON.stringify({ stagePos: paused.stagePos, split: paused.split, vars: paused.vars }),
  );

  // Для проверки движений начинаем с чистого кадра «Было» (после сохранённого пользователем).
  await page.locator('[data-fe-reset]').click();
  await page.waitForTimeout(100);
  const stage = page.locator('#case-panel-photo [data-compare-stage]');
  const box = await stage.boundingBox();
  const cx = box.x + box.width * 0.3;
  const cy = box.y + box.height * 0.5;
  await page.mouse.move(cx, cy);
  await page.waitForTimeout(60);
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(180);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.waitForTimeout(80);
  await page.mouse.move(cx + 45, cy - 18, { steps: 5 });
  await page.waitForTimeout(80);
  await page.mouse.up();
  await page.waitForTimeout(120);
  const e1 = await readEditor();
  ok(
    'редактор кадра: колесо мыши приближает фото, перетаскивание двигает его в окне',
    parseFloat(e1.vars.before[0]) > 1.2 &&
      Math.abs(parseFloat(e1.vars.before[1])) > 1 &&
      Math.abs(parseFloat(e1.vars.before[2])) > 0.5 &&
      e1.vars.after.join() === expectedAfter.join() && e1.pos.includes('Сдвиг') && e1.scaleOut.endsWith('×'),
    JSON.stringify({ vars: e1.vars, pos: e1.pos, out: e1.scaleOut }),
  );

  await page.locator('[data-fe-layer="after"]').click();
  await page.locator('[data-fe-sync]').check();
  await page.waitForTimeout(100);
  await page.locator('[data-fe-reset]').click();
  await page.waitForTimeout(100);
  await page.locator('[data-fe-zoom="1"]').click();
  await page.waitForTimeout(120);
  const beforeSync = await readEditor();
  await page.mouse.move(cx, cy);
  await page.waitForTimeout(60);
  await page.mouse.down();
  await page.waitForTimeout(80);
  await page.mouse.move(cx + 12, cy - 6, { steps: 4 });
  await page.waitForTimeout(80);
  await page.mouse.up();
  await page.waitForTimeout(120);
  const e2 = await readEditor();
  ok(
    'редактор кадра: «Двигать вместе» сдвигает оба фото, сохраняя их взаимное положение',
    e2.layer === 'after' && parseFloat(e2.vars.after[0]) > 1 && parseFloat(e2.vars.before[0]) > 1 &&
      e2.vars.after[1] !== beforeSync.vars.after[1] && e2.vars.before[1] !== beforeSync.vars.before[1] &&
      e2.vars.after[2] !== beforeSync.vars.after[2] && e2.vars.before[2] !== beforeSync.vars.before[2],
    JSON.stringify({ before: beforeSync.vars, after: e2.vars }),
  );

  await page.locator('[data-fe-copy]').click();
  await page.waitForTimeout(180);
  const copiedRaw = await page.evaluate(() => navigator.clipboard.readText());
  let copied = null;
  try {
    copied = JSON.parse(copiedRaw);
  } catch {
    copied = null;
  }
  ok(
    'редактор кадра: «Скопировать JSON» отдаёт актуальные кадры пары «Фото»',
    Boolean(copied?.photo?.before && copied?.photo?.after) &&
      copied.photo.before.scale === parseFloat(e2.vars.before[0]) &&
      copied.photo.after.scale === parseFloat(e2.vars.after[0]) &&
      Math.abs(copied.photo.before.x - parseFloat(e2.vars.before[1])) < 0.05 &&
      Math.abs(copied.photo.after.x - parseFloat(e2.vars.after[1])) < 0.05 &&
      copied.item?.before?.scale === (savedFrames.item?.before?.scale ?? 1),
    copiedRaw.slice(0, 300),
  );

  await page.locator('[data-fe-reset]').click();
  await page.waitForTimeout(100);
  const e3 = await readEditor();
  ok(
    'редактор кадра: «Сбросить» возвращает кадр к исходному (масштаб 1, сдвиг 0)',
    e3.vars.after.join() === '1,0%,0%' && e3.vars.before.join() === '1,0%,0%' && e3.pos === 'Сдвиг: X 0.0% · Y 0.0%',
    JSON.stringify({ vars: e3.vars, pos: e3.pos }),
  );
  await page.screenshot({ path: `${OUT}/15-frame-editor.png` });

  await page.locator('[data-fe-close]').click();
  await page.waitForTimeout(120);
  const collapsed = await page.evaluate(() => ({
    panelHidden: document.querySelector('[data-fe-panel]').hidden,
    pillHidden: document.querySelector('[data-fe-pill]').hidden,
    attr: document.documentElement.dataset.frameEditor ?? null,
    framing: document.querySelectorAll('.compare__stage.is-framing').length,
  }));
  await page.locator('[data-fe-pill]').click();
  await page.waitForTimeout(120);
  const reopened = await page.evaluate(() => ({
    panelHidden: document.querySelector('[data-fe-panel]').hidden,
    attr: document.documentElement.dataset.frameEditor ?? null,
    framing: document.querySelectorAll('.compare__stage.is-framing').length,
  }));
  ok(
    'редактор кадра: сворачивается в кнопку и открывается снова, ошибок в консоли нет',
    collapsed.panelHidden && !collapsed.pillHidden && collapsed.attr === null && collapsed.framing === 0 &&
      !reopened.panelHidden && reopened.attr === '1' && reopened.framing === 1 && errs.length === 0,
    JSON.stringify({ collapsed, reopened, errs: errs.slice(0, 3) }),
  );
  await ctx.close();
}

await browser.close();
console.log(`\nПроверок: ${checks}${process.exitCode ? ' — есть ошибки' : ' — всё прошло'}`);

