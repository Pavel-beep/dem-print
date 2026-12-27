import { works } from '../../content.ts';
import type { Work } from '../../content.ts';
import { iconArrow } from '../icons.ts';
import { esc } from './helpers.ts';

function layerLabel(layerMm: number): string {
  return `${String(layerMm).replace('.', ',')} мм`;
}

function mobileImage(image: string): string {
  return image.replace(/\.webp$/, '-800.webp');
}

function renderCard(w: Work): string {
  return `
      <li class="work" data-work="${esc(w.id)}" data-category="${w.category}">
        <div class="work__card">
          <div class="work__media">
            <picture><source media="(max-width: 899px)" srcset="${esc(mobileImage(w.image))}"><img src="${esc(w.image)}" alt="${esc(w.alt)}" loading="lazy" decoding="async" fetchpriority="low" width="1200" height="900" draggable="false"></picture>
          </div>
          <div class="work__body">
            <div class="work__title">${esc(w.title)}</div>
            <div class="work__specs">
              <span class="work__spec"><span class="work__spec-label">Тип смолы</span><span class="work__spec-value">${esc(w.resin)}</span></span>
              <span class="work__spec"><span class="work__spec-label">Тип покрытия</span><span class="work__spec-value">${esc(w.coating)}</span></span>
              <span class="work__spec"><span class="work__spec-label">Слой</span><span class="work__spec-value">${esc(layerLabel(w.layerMm))}</span></span>
              <span class="work__spec"><span class="work__spec-label">Время печати</span><span class="work__spec-value">${esc(w.printTime)}</span></span>
            </div>
          </div>
        </div>
      </li>`;
}

export function renderWorks(): string {
  const cards = works.map((w) => renderCard(w)).join('');

  return `
<section class="section works" id="works" aria-labelledby="works-title">
  <div class="container">
    <div class="works__head" data-reveal>
      <div class="works__heading">
        <h2 class="h2" id="works-title">Наши работы</h2>
        <p class="works__lead">Печатаем слоем от 0,03 мм: миниатюры, фигурки, прототипы и небольшие серии. Стандартная серая, чёрная, и черная резиноподобная смолы, грунтовка и покраска по запросу.</p>
      </div>
    </div>
    <div class="works__gallery" data-works-gallery data-reveal>
      <div class="carousel" data-carousel role="region" aria-roledescription="карусель" aria-label="Карусель работ">
        <div class="carousel__viewport" data-carousel-viewport>
          <ul class="carousel__track" data-carousel-track>${cards}</ul>
        </div>
        <button class="carousel__arrow carousel__arrow--prev" type="button" data-carousel-prev aria-label="Предыдущая работа">${iconArrow(22)}</button>
        <button class="carousel__arrow carousel__arrow--next" type="button" data-carousel-next aria-label="Следующая работа">${iconArrow(22)}</button>
        <div class="carousel__ui">
          <div class="carousel__dots" data-carousel-dots role="group" aria-label="Выбор работы"></div>
          <p class="carousel__count" data-carousel-count aria-live="off">1 / ${works.length}</p>
        </div>
        <div class="carousel__progress" aria-hidden="true"><span data-carousel-progress></span></div>
      </div>
    </div>
  </div>
</section>`;
}
