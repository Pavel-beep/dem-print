import type { SiteConfig } from '../config.ts';
import { interpolate, telegramUrl } from '../config.ts';
import { replaceByn } from '../currency.ts';
import { esc } from './helpers.ts';

export function renderFaq(config: SiteConfig): string {
  const items = config.faq
    .map(
      (f, i) => `
      <details class="faq-item" name="faq"${i === 0 ? ' open' : ''}>
        <summary class="faq-item__summary">
          <span class="faq-item__q">${esc(f.q)}</span>
          <span class="faq-item__icon" aria-hidden="true"></span>
        </summary>
        <div class="faq-item__a"><p>${replaceByn(esc(interpolate(f.a, config)))}</p></div>
      </details>`,
    )
    .join('');

  const tg = telegramUrl(config, 'Здравствуйте! Хочу напечатать модель. Файл или фото прикреплю');
  const askLink = tg
    ? `Не нашли свой вопрос? <a class="link" href="${esc(tg)}" target="_blank" rel="noopener noreferrer">Напишите в Telegram</a> — отвечаем ${esc(config.order.responseTime)}.`
    : `Не нашли свой вопрос? Он есть в разделе <a class="link" href="#contacts">«Напишите нам»</a>.`;

  return `
<section class="section faq" id="faq" aria-labelledby="faq-title">
  <div class="container faq__grid">
    <div class="faq__head" data-reveal>
      <h2 class="h2" id="faq-title">Частые вопросы</h2>
      <p class="faq__lead">${askLink}</p>
    </div>
    <div class="faq__list" data-reveal>${items}</div>
  </div>
</section>`;
}
