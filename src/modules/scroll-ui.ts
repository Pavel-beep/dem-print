/**
 * Отзывчивость интерфейса при прокрутке:
 * тонкая полоса прогресса в шапке, активный раздел в меню и мягкое появление блоков.
 */
export function initScrollUi(): void {
  const header = document.querySelector<HTMLElement>('[data-header]');
  const progress = document.querySelector<HTMLElement>('[data-scroll-progress]');
  const navLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.header__link'));
  const navTargets = navLinks
    .map((link) => {
      const id = (link.getAttribute('href') || '').replace(/^#/, '');
      return { link, el: id ? document.getElementById(id) : null };
    })
    .filter((t): t is { link: HTMLAnchorElement; el: HTMLElement } => Boolean(t.el));

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const revealEls = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
  const revealOn = !reduced && revealEls.length > 0;
  if (revealOn) document.documentElement.classList.add('reveal-ready');

  let ticking = false;

  const update = () => {
    ticking = false;
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    const doc = document.documentElement;
    const max = Math.max(1, doc.scrollHeight - window.innerHeight);

    header?.classList.toggle('is-scrolled', y > 10);
    if (progress) {
      const ratio = Math.min(1, Math.max(0, y / max));
      progress.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    if (navTargets.length) {
      const probe = y + Math.min(window.innerHeight * 0.36, 360) + 90;
      let current: HTMLElement | null = null;
      for (const t of navTargets) {
        const top = t.el.getBoundingClientRect().top + y;
        if (top <= probe) current = t.el;
      }
      for (const t of navTargets) {
        const on = t.el === current;
        t.link.classList.toggle('is-active', on);
        if (on) t.link.setAttribute('aria-current', 'location');
        else t.link.removeAttribute('aria-current');
      }
    }

    if (revealOn) {
      const h = window.innerHeight;
      for (const el of revealEls) {
        if (el.classList.contains('is-in')) continue;
        const r = el.getBoundingClientRect();
        if (r.top < h * 0.92 || r.bottom <= 0) el.classList.add('is-in');
      }
    }
  };

  const request = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  };

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request, { passive: true });
  window.addEventListener('load', request, { once: true });
  update();
}
