import type { SiteConfig } from '../config.ts';
import { areaLabel, layersRangeLabel, printerModelLabel, telegramUrl, xyResolutionLabel } from '../config.ts';
import { esc } from './helpers.ts';

/**
 * Информационные схемы к характеристикам принтера в первом экране:
 * одна схема + значение + подпись на каждую характеристику.
 */
const layerScheme = `
  <svg class="hero-spec__svg" viewBox="0 0 200 80" aria-hidden="true" focusable="false">
    <rect x="50" y="8" width="100" height="7" rx="2.5" fill="var(--scheme-ink, #181b1e)"/>
    <line x1="100" y1="2" x2="100" y2="8" stroke="var(--scheme-ink, #181b1e)" stroke-width="3" stroke-linecap="round"/>
    <g fill="rgba(var(--scheme-rgb, 24, 27, 30), 0.07)" stroke="var(--scheme-line, #3a4146)" stroke-width="0.9">
      <rect x="78" y="20" width="44" height="5.5" rx="1.2"/>
      <rect x="75" y="27" width="50" height="5.5" rx="1.2"/>
      <rect x="69" y="41" width="62" height="5.5" rx="1.2"/>
      <rect x="72" y="48" width="56" height="5.5" rx="1.2"/>
      <rect x="77" y="55" width="46" height="5.5" rx="1.2"/>
    </g>
    <rect x="71" y="34" width="58" height="5.5" rx="1.2" fill="var(--amber)" stroke="var(--amber)" stroke-width="0.9"/>
    <path d="M139 34 H151 M139 39.5 H151 M151 34 V39.5" fill="none" stroke="var(--amber)" stroke-width="1.5" stroke-linecap="round"/>
    <line x1="151" y1="36.8" x2="164" y2="36.8" stroke="var(--amber)" stroke-width="1" stroke-dasharray="2 2"/>
    <g fill="none" stroke="var(--amber)" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M166 36.8 H181 M177 33.8 L181 36.8 L177 39.8"/>
    </g>
    <rect x="38" y="64" width="124" height="14" rx="5" fill="var(--scheme-vat, #f4f1ea)" stroke="var(--scheme-line, #3a4146)" stroke-width="1.1"/>
    <rect x="44" y="68" width="112" height="7" rx="2" fill="rgba(var(--amber-rgb), 0.24)"/>
    <line x1="44" y1="68" x2="156" y2="68" stroke="var(--amber)" stroke-width="1.4" opacity="0.75"/>
  </svg>`;

const areaScheme = `
  <svg class="hero-spec__svg" viewBox="0 0 200 80" aria-hidden="true" focusable="false">
    <path d="M48 56 L78 42 L146 42" fill="none" stroke="rgba(var(--scheme-rgb, 24, 27, 30), 0.28)" stroke-width="1" stroke-dasharray="2.5 2.5"/>
    <polygon points="48,20 116,20 146,6 78,6" fill="rgba(var(--amber-rgb), 0.13)"/>
    <polygon points="116,56 146,42 146,6 116,20" fill="rgba(var(--scheme-rgb, 24, 27, 30), 0.05)"/>
    <polygon points="48,56 116,56 116,20 48,20" fill="rgba(var(--amber-rgb), 0.06)"/>
    <g fill="none" stroke="var(--scheme-line, #3a4146)" stroke-width="1.3" stroke-linejoin="round">
      <rect x="48" y="20" width="68" height="36"/>
      <path d="M48 20 L78 6 L146 6 L116 20 M78 6 L78 42 M146 6 L146 42 L116 56 M78 42 L146 42"/>
    </g>
    <g fill="var(--amber)" opacity="0.88">
      <circle cx="85" cy="42" r="3.2"/>
      <path d="M79.5 55 Q79.5 46.5 85 46.5 Q90.5 46.5 90.5 55 Z"/>
    </g>
    <g fill="none" stroke="var(--amber)" stroke-width="1.2" stroke-linecap="round">
      <path d="M48 66 H116 M48 63 V69 M116 63 V69"/>
      <path d="M40 18 L70 4 M40 15 V21 M70 1 V7"/>
      <path d="M160 20 V56 M157 20 H163 M157 56 H163"/>
    </g>
    <g fill="var(--scheme-ink, #181b1e)" font-size="13" font-weight="700">
      <text x="82" y="77" text-anchor="middle">330</text>
      <text x="9" y="17" font-size="12" font-weight="600">185</text>
      <text x="167" y="41">300</text>
    </g>
  </svg>`;

const xyScheme = `
  <svg class="hero-spec__svg" viewBox="0 0 200 80" aria-hidden="true" focusable="false">
    <rect x="24" y="12" width="64" height="48" rx="3" fill="rgba(var(--scheme-rgb, 24, 27, 30), 0.03)" stroke="rgba(var(--scheme-rgb, 24, 27, 30), 0.32)" stroke-width="1"/>
    <g fill="none" stroke="rgba(var(--scheme-rgb, 24, 27, 30), 0.16)" stroke-width="0.8">
      <path d="M32 14 V58 M40 14 V58 M48 14 V58 M56 14 V58 M64 14 V58 M72 14 V58 M80 14 V58"/>
      <path d="M26 20 H86 M26 28 H86 M26 36 H86 M26 44 H86 M26 52 H86"/>
    </g>
    <rect x="48" y="28" width="8" height="8" fill="var(--amber)" opacity="0.9"/>
    <circle cx="52" cy="32" r="1.7" fill="var(--scheme-vat, #fbfaf7)"/>
    <path d="M56 28 H96 M56 36 H96 M96 28 V36" fill="none" stroke="var(--amber)" stroke-width="1.1" stroke-linecap="round" stroke-dasharray="2 2"/>
    <line x1="99" y1="32" x2="102" y2="32" stroke="var(--amber)" stroke-width="1.3"/>
    <text x="105" y="31" font-size="14" font-weight="700" fill="var(--scheme-ink, #181b1e)">0,05 мм</text>
    <g fill="none" stroke="var(--scheme-line, #3a4146)" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">
      <path d="M26 69 H42 M38 65 L42 69 L38 73 M26 69 V57 M22 61 L26 57 L30 61"/>
    </g>
    <g fill="var(--scheme-muted, #5a6167)" font-size="9.5" font-weight="600">
      <text x="45" y="72.5">X</text>
      <text x="18.5" y="56">Y</text>
    </g>
  </svg>`;

export function renderHero(config: SiteConfig): string {
  const hero = config.printer.hero;
  const tg = telegramUrl(config);
  const calcOn = config.blocks.calculator;
  const xy = xyResolutionLabel(config);
  const printerModel = printerModelLabel(config);

  const primary = calcOn
    ? `<a class="btn btn--primary hero__btn" href="#calc">Посчитать модель</a>`
    : `<button class="btn btn--primary hero__btn" type="button" data-open-messenger>Посчитать модель</button>`;

  const telegram = tg
    ? `<a class="btn btn--ghost hero__btn" href="${esc(tg)}" target="_blank" rel="noopener noreferrer">Написать в Telegram</a>`
    : `<button class="btn btn--ghost hero__btn" type="button" data-open-messenger>Написать в Telegram</button>`;

  const specs = [
    { key: 'layer', scheme: layerScheme, value: layersRangeLabel(config), label: 'высота слоя' },
    { key: 'area', scheme: areaScheme, value: areaLabel(config), label: 'область печати' },
    ...(xy ? [{ key: 'xy', scheme: xyScheme, value: xy, label: 'точность по XY' }] : []),
  ]
    .map(
      (s) => `
      <li class="hero__spec hero__spec--${s.key}">
        <span class="hero__spec-scheme" aria-hidden="true">${s.scheme}</span>
        <span class="hero__spec-value">${esc(s.value)}</span>
        <span class="hero__spec-label">${esc(s.label)}</span>
      </li>`,
    )
    .join('');

  return `
<section class="hero" id="top" aria-labelledby="hero-title">
  <div class="container hero__grid">
    <h1 class="hero__title" id="hero-title">3D-печать из <span class="hero__mark">смолы</span>: миниатюры, фигурки и прочие мелкие детали</h1>
    <p class="hero__lead">Превратим вашу 3D-модель, фото или идею в реальность.</p>

    <div class="printer" data-printer
      data-layers="${hero.layers}"
      data-layer-mm="${hero.layerMm}"
      data-height-mm="${hero.heightMm}"
      data-model="${esc(hero.modelUrl || '')}"
      data-model-yaw="${hero.modelYawDeg || 0}">
      <div class="printer__stage" data-printer-stage>
        <picture class="printer__poster" data-printer-poster>
          <source media="(max-width: 767px)" srcset="/images/hero-poster-mobile.webp" width="700" height="880">
          <img src="/images/hero-poster.webp" width="1520" height="1424" alt="Симуляция печати: ${esc(printerModel)}, модель выходит из смолы под платформой" fetchpriority="high" decoding="async">
        </picture>
        <canvas class="printer__canvas" data-printer-canvas aria-hidden="true"></canvas>
      </div>
    </div>

    <div class="hero__actions">
      ${primary}
      ${telegram}
    </div>

    <ul class="hero__specs" aria-label="Параметры печати">${specs}
    </ul>
  </div>
</section>`;
}
