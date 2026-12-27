import type { SiteConfig } from '../config.ts';
import { areaLabel, kufarUrl, layersRangeLabel } from '../config.ts';
import type { CaseFrames } from '../frames.ts';
import { esc } from './helpers.ts';
import { renderHeader } from './header.ts';
import { renderHero } from './hero.ts';
import { renderWorks } from './works.ts';
import { renderCalculator } from './calculator.ts';
import { renderCases } from './cases.ts';
import { renderFaq } from './faq.ts';
import { renderContacts } from './contacts.ts';
import { renderFooter } from './footer.ts';
import { renderDialogs, renderMobileCta } from './dialogs.ts';

function place(config: SiteConfig, prefix = 'в'): string {
  if (config.city) return `${prefix} ${config.cityIn || config.city}`;
  return 'в Беларуси';
}

export function renderHead(config: SiteConfig): string {
  const brand = config.brand;
  const cityPhrase = place(config);
  const title = `${brand}: фотополимерная 3D-печать ${cityPhrase}`;
  const printerModel = config.printer.model;
  const description = `3D-печать из смолы ${cityPhrase}${printerModel ? ` на ${printerModel}` : ''}: миниатюры, фигурки и прочие мелкие детали. Пришлите 3D модель, фото или идею — посчитаем стоимость по файлу STL, OBJ или 3MF. Сканирование и моделирование, если файла нет.`;
  const url = config.siteUrl.replace(/\/$/, '') + '/';
  const ogImage = config.siteUrl.replace(/\/$/, '') + '/images/og.jpg';
  const phoneDigits = (config.contacts.whatsapp || config.contacts.viber || '').replace(/\D+/g, '');
  const sameAs = [config.contacts.telegram ? `https://t.me/${config.contacts.telegram.replace(/^@/, '')}` : ''];
  const kufar = kufarUrl(config);
  if (kufar) sameAs.push(kufar);

  const ld: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: brand,
    description,
    url,
    image: ogImage,
    priceRange: 'BYN',
    address: {
      '@type': 'PostalAddress',
      ...(config.contacts.address?.street ? { streetAddress: config.contacts.address.street } : {}),
      addressLocality: config.city || 'Беларусь',
      ...(config.contacts.address?.postalCode ? { postalCode: config.contacts.address.postalCode } : {}),
      addressCountry: 'BY',
    },
    areaServed: { '@type': 'Country', name: 'Беларусь' },
    knowsAbout: ['Фотополимерная 3D-печать', '3D-сканирование', '3D-моделирование'],
    makesOffer: [
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: '3D-печать из смолы' } },
      { '@type': 'Offer', itemOffered: { '@type': 'Service', name: '3D-сканирование и моделирование' } },
    ],
  };
  const person = (config.contacts.person || '').trim();
  if (phoneDigits) ld.telephone = '+' + phoneDigits;
  if (person) ld.employee = { '@type': 'Person', name: person, jobTitle: 'Контактное лицо' };
  if (sameAs.filter(Boolean).length) ld.sameAs = sameAs.filter(Boolean);

  return `
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="ru_RU">
<meta property="og:site_name" content="${esc(brand)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(`${brand} — 3D-печать из смолы ${cityPhrase}`)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(ogImage)}">
<script type="application/ld+json">${JSON.stringify(ld).replaceAll('<', '\\u003c')}</script>`.trim();
}

export function renderBody(config: SiteConfig, frames: CaseFrames = {}): string {
  const b = config.blocks;
  const sections: string[] = [];
  sections.push(renderHero(config));
  if (b.calculator) sections.push(renderCalculator(config));
  if (b.works) sections.push(renderWorks());
  if (b.cases) sections.push(renderCases(frames));
  sections.push(renderFaq(config));
  sections.push(renderContacts(config));

  const meta = `${config.brand} · ${layersRangeLabel(config)} · ${areaLabel(config)}`;

  return `
<a class="skip-link" href="#main">Перейти к содержанию</a>
${renderHeader(config)}
<main id="main" tabindex="-1">
${sections.join('\n')}
</main>
${renderFooter(config)}
${renderMobileCta()}
${renderDialogs()}
<span class="visually-hidden" data-site-meta>${esc(meta)}</span>`.trim();
}
