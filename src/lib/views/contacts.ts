import type { SiteConfig } from '../config.ts';
import { esc, externalAttrs } from './helpers.ts';
import {
  kufarUrl,
  telegramDisplay,
  telegramUrl,
  viberIsBusiness,
  viberNumberDisplay,
  viberUrl,
  whatsappNumberDisplay,
  whatsappUrl,
} from '../config.ts';
import { iconCopy, iconExternal, iconPin, kufarIcon, messengerIcon } from '../icons.ts';

export function renderContacts(config: SiteConfig): string {
  const c = config.contacts;
  const rows: string[] = [];

  const tg = telegramUrl(config);
  if (tg) {
    rows.push(`
      <li class="channel">
        <div class="channel__who">
          <span class="channel__icon channel__icon--telegram" aria-hidden="true">${messengerIcon('telegram', 26)}</span>
          <span class="channel__name">Telegram</span>
        </div>
        <p class="channel__value">${esc(telegramDisplay(config))}</p>
        <div class="channel__actions">
          <a class="btn btn--primary" href="${esc(tg)}" target="_blank" rel="noopener noreferrer">Открыть чат</a>
        </div>
      </li>`);
  }

  const wa = whatsappUrl(config);
  if (wa) {
    rows.push(`
      <li class="channel">
        <div class="channel__who">
          <span class="channel__icon channel__icon--whatsapp" aria-hidden="true">${messengerIcon('whatsapp', 26)}</span>
          <span class="channel__name">WhatsApp</span>
        </div>
        <p class="channel__value">${esc(whatsappNumberDisplay(config))}</p>
        <div class="channel__actions">
          <a class="btn btn--ghost" href="${esc(wa)}" target="_blank" rel="noopener noreferrer">Написать</a>
        </div>
      </li>`);
  }

  const vb = viberUrl(config);
  if (vb) {
    const num = viberNumberDisplay(config);
    const external = externalAttrs(vb);
    rows.push(`
      <li class="channel">
        <div class="channel__who">
          <span class="channel__icon channel__icon--viber" aria-hidden="true">${messengerIcon('viber', 26)}</span>
          <span class="channel__name">Viber${viberIsBusiness(config) ? ' <span class="channel__tag">бизнес-аккаунт</span>' : ''}</span>
        </div>
        <p class="channel__value">${esc(num)}</p>
        <div class="channel__actions">
          <a class="btn btn--ghost" href="${esc(vb)}"${external}>Открыть чат</a>
          <button class="btn btn--quiet" type="button" data-copy-number="${esc(num)}" data-copy-default="Скопировать номер">
            ${iconCopy(18)}<span data-copy-label>Скопировать номер</span>
          </button>
        </div>
      </li>`);
  }

  const kufar = kufarUrl(config);
  if (kufar) {
    const title = c.kufar.title.trim() || 'Мы на Kufar';
    rows.push(`
      <li class="channel">
        <div class="channel__who">
          <span class="channel__icon channel__icon--kufar" aria-hidden="true">${kufarIcon(26)}</span>
          <span class="channel__name">Kufar</span>
        </div>
        <p class="channel__value">${esc(title)}</p>
        <div class="channel__actions">
          <a class="btn btn--ghost" href="${esc(kufar)}" target="_blank" rel="noopener noreferrer">Открыть объявление ${iconExternal(16)}</a>
        </div>
      </li>`);
  }

  const city = config.city || 'Беларусь';
  const addr = c.address;
  const addressLine = addr?.display || (config.city ? `г. ${config.city}` : '');
  const person = (c.person || '').trim();
  const metaRows: string[] = [];
  if (addressLine) metaRows.push(`<div><dt>Адрес</dt><dd>${esc(addressLine)}</dd></div>`);
  metaRows.push(`<div><dt>Работаем</dt><dd>${esc(config.responseHours)}</dd></div>`);
  if (person) metaRows.push(`<div class="contacts__meta-person"><dt>Контактное лицо</dt><dd>${esc(person)}</dd></div>`);
  const map = addr?.mapImage
    ? `
        <div class="contacts__map">
          <div class="contacts__map-canvas">
            <div
              class="map"
              data-map
              tabindex="0"
              role="group"
              aria-label="Карта: ${esc(addressLine || city)}. Стрелки — сдвинуть карту, плюс и минус — изменить масштаб."
            >
              <div class="map__viewport" data-map-viewport>
                <picture><source media="(max-width: 899px)" srcset="/images/map-vitebsk-800.webp"><img
                  class="map__image"
                  data-map-image
                  src="${esc(addr.mapImage)}"
                  width="1600"
                  height="1000"
                  alt="Карта OpenStreetMap: ${esc(addressLine || city)}"
                  loading="lazy"
                  decoding="async"
                  draggable="false"
                ></picture>
              </div>
              <span class="map__marker" data-map-marker aria-hidden="true">
                <svg viewBox="0 0 24 24" width="34" height="34" focusable="false"><path fill="currentColor" d="M12 22s7-6.1 7-11.5A7 7 0 0 0 5 10.5C5 15.9 12 22 12 22z"/><circle cx="12" cy="10.5" r="2.6" fill="#fff"/></svg>
              </span>
              <div class="map__controls">
                <button class="map__btn" type="button" data-map-zoom="in" aria-label="Приблизить карту">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>
                </button>
                <button class="map__btn" type="button" data-map-zoom="out" aria-label="Отдалить карту">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M5 12h14"/></svg>
                </button>
                <button class="map__btn map__btn--reset" type="button" data-map-reset aria-label="Сбросить положение карты">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7.5"/></svg>
                </button>
              </div>
              <a class="map__attrib" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© Авторы OpenStreetMap</a>
            </div>
          </div>
          <div class="contacts__map-bar">
            <span class="contacts__map-pin" aria-hidden="true">${iconPin(16)}</span>
            <span class="contacts__map-addr">${esc(addressLine)}</span>
            ${addr.mapLink ? `<a class="contacts__map-link" href="${esc(addr.mapLink)}" target="_blank" rel="noopener noreferrer">Маршрут ${iconExternal(14)}</a>` : ''}
          </div>
        </div>`
    : '';

  return `
<section class="section section--main contacts" id="contacts" aria-labelledby="contacts-title">
  <div class="container">
    <div class="contacts__grid">
      <div class="contacts__intro" data-reveal>
        <h2 class="h2 contacts__title" id="contacts-title">Напишите нам</h2>
        <p class="contacts__lead">Пришлите файл, фото или описание задачи — оценим объём работы, стоимость и срок. Отвечаем ${esc(config.order.responseTime)}.</p>
        <dl class="contacts__meta">
          ${metaRows.join('\n          ')}
        </dl>${map}
      </div>
      <ul class="channels" data-reveal>${rows.join('')}</ul>
    </div>
    <p class="visually-hidden" role="status" data-copy-status></p>
  </div>
</section>`;
}
