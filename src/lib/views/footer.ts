import type { SiteConfig } from '../config.ts';
import { brandMark } from '../icons.ts';
import { esc } from './helpers.ts';

export function renderFooter(config: SiteConfig): string {
  const year = new Date().getFullYear();
  const person = (config.contacts.person || '').trim();
  const phone = config.contacts.phoneDisplay.trim();
  const extra = [phone, person ? `Контактное лицо — ${person}` : ''].filter(Boolean).join(' · ');
  return `
<footer class="footer" data-footer>
  <div class="container footer__inner">
    <div class="footer__brand">
      <a class="logo footer__logo" href="#top" aria-label="${esc(config.brand)} — наверх">${brandMark(24)}<span class="logo__word">${esc(config.brand)}</span></a>
      <p class="footer__meta">© <span data-year>${year}</span> ${esc(config.brand)}${config.city ? `, ${esc(config.city)}` : ''}${config.contacts.address?.street ? `, ${esc(config.contacts.address.street)}` : ''}${extra ? `. ${esc(extra)}` : ''}. ${config.printer.model ? `Печать: ${esc(config.printer.model)}. ` : ''}Цены на сайте не являются публичной офертой.</p>
    </div>
    <a class="footer__up" href="#top">Наверх</a>
  </div>
</footer>`;
}
