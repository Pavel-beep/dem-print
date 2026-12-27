import { noFileCases } from '../../content.ts';
import type { NoFileCase } from '../../content.ts';
import type { CaseFrameSet, CaseFrames } from '../frames.ts';
import { frameStyleVars } from '../frames.ts';
import { esc } from './helpers.ts';
import { caseTabIcon } from '../icons.ts';

function mobileImage(image: string): string {
  return image.replace(/\.webp$/, '-800.webp');
}

function renderCompare(item: NoFileCase, frames: CaseFrameSet = {}): string {
  const s = item.slider;
  const isText = Boolean(s.beforeText);
  const beforeLayer = isText
    ? `<div class="compare__layer compare__layer--text">
        <div class="compare__note">
          <p class="compare__note-text">${esc(s.beforeText ?? '')}</p>
        </div>
      </div>`
    : `<div class="compare__layer">
        <picture><source media="(max-width: 899px)" srcset="${esc(mobileImage(s.beforeImage ?? ''))}"><img src="${esc(s.beforeImage ?? '')}" alt="${esc(s.beforeAlt ?? '')}" width="1400" height="1000" loading="lazy" decoding="async" data-frame-layer="before" style="${frameStyleVars(frames.before)}"></picture>
      </div>`;
  const beforeBadge = isText ? 'Идея' : 'Было';
  const afterBadge = isText ? 'Готово' : 'Стало';

  return `
  <figure class="compare${isText ? ' compare--text' : ''}" data-compare>
    <div class="compare__stage" data-compare-stage style="--pos: 50%">
      <picture><source media="(max-width: 899px)" srcset="${esc(mobileImage(s.after))}"><img class="compare__img" src="${esc(s.after)}" alt="${esc(s.afterAlt)}" width="1400" height="1000" loading="lazy" decoding="async" data-frame-layer="after" style="${frameStyleVars(frames.after)}"></picture>
      ${beforeLayer}
      <span class="compare__badge compare__badge--before" aria-hidden="true">${beforeBadge}</span>
      <span class="compare__badge compare__badge--after" aria-hidden="true">${afterBadge}</span>
      <input class="compare__range" type="range" min="0" max="100" step="1" value="50" data-compare-range aria-label="Сравнить: ${isText ? 'идея и готовый результат' : 'было и стало'}. ${esc(item.tab)}">
      <span class="compare__handle" aria-hidden="true">
        <span class="compare__knob">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/></svg>
        </span>
      </span>
    </div>
  </figure>`;
}

export function renderCases(frames: CaseFrames = {}): string {
  const tabs = noFileCases
    .map(
      (c, i) => `
      <button class="tab${i === 0 ? ' is-active' : ''}" type="button" role="tab" id="case-tab-${c.id}"
        aria-controls="case-panel-${c.id}" aria-selected="${i === 0}" tabindex="${i === 0 ? '0' : '-1'}"
        data-case-tab="${c.id}"><span class="tab__icon" aria-hidden="true">${caseTabIcon(c.id, 18)}</span><span class="tab__label">${esc(c.tab)}</span></button>`,
    )
    .join('');

  const panels = noFileCases
    .map((c, i) => {
      return `
      <div class="case-panel${i === 0 ? ' is-active' : ''}" id="case-panel-${c.id}"
        role="tabpanel" aria-labelledby="case-tab-${c.id}" tabindex="0" data-case-panel="${c.id}"${i === 0 ? '' : ' hidden'}>
        <div class="case-panel__info">
          <dl class="case-specs">
            <div class="case-spec"><dt>Что прислать</dt><dd>${esc(c.send)}</dd></div>
            <div class="case-spec"><dt>Что получите</dt><dd>${esc(c.get)}</dd></div>
          </dl>
        </div>
        ${renderCompare(c, frames[c.id] ?? {})}
      </div>`;
    })
    .join('');

  return `
<section class="section cases" id="cases" aria-labelledby="cases-title">
  <div class="container">
    <div class="cases__head" data-reveal>
      <h2 class="h2" id="cases-title">Нет файла? Не проблема!</h2>
      <p class="cases__lead">Восстановим деталь по предмету, фото или эскизу: 3D-сканирование, моделирование и печать.</p>
    </div>
    <div class="cases__card" data-reveal>
      <div class="tabs" role="tablist" aria-label="Ситуации"><span class="tabs__thumb" aria-hidden="true"></span>${tabs}</div>
      <div class="cases__panels" data-cases>${panels}</div>
    </div>
  </div>
</section>`;
}
