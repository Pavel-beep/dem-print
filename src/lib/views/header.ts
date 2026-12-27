import type { SiteConfig } from '../config.ts';
import { brandMark } from '../icons.ts';
import { esc } from './helpers.ts';

export function renderHeader(config: SiteConfig): string {
  const blocks = config.blocks;
  const links: { href: string; label: string }[] = [];
  if (blocks.calculator) links.push({ href: '#calc', label: 'Расчёт' });
  if (blocks.works) links.push({ href: '#works', label: 'Работы' });
  if (blocks.cases) links.push({ href: '#cases', label: 'Моделирование' });

  const nav = links.map((l) => `<a class="header__link" href="${l.href}">${l.label}</a>`).join('');
  const mobileNav = links
    .map((l) => `<a class="menu__link" href="${l.href}" data-menu-link>${l.label}</a>`)
    .join('');

  return `
<header class="header" data-header>
  <div class="container header__inner">
    <a class="logo" href="#top" aria-label="${esc(config.brand)} — в начало страницы">${brandMark(30)}<span class="logo__word">${esc(config.brand)}</span></a>
    <nav class="header__nav" aria-label="Разделы страницы">${nav}<a class="btn btn--primary btn--sm header__cta" href="#contacts">Написать</a></nav>
    <div class="header__actions">
      <details class="menu" data-menu>
        <summary class="menu__toggle" aria-label="Открыть меню">
          <span class="menu__label">Меню</span>
          <span class="menu__icon" aria-hidden="true"><span></span><span></span></span>
        </summary>
        <div class="menu__panel">
          <nav class="container menu__inner" aria-label="Мобильное меню">
            ${mobileNav}
            <a class="menu__link menu__link--contacts" href="#contacts" data-menu-link>Контакты</a>
            <p class="menu__note">Отвечаем ${esc(config.order.responseTime)}.</p>
          </nav>
        </div>
      </details>
    </div>
  </div>
  <span class="scroll-progress" data-scroll-progress aria-hidden="true"></span>
</header>`;
}
