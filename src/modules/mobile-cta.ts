export function initMobileCta(): void {
  const cta = document.querySelector<HTMLElement>('[data-mobile-cta]');
  const hero = document.querySelector<HTMLElement>('.hero');
  const contacts = document.querySelector<HTMLElement>('#contacts');
  const footer = document.querySelector<HTMLElement>('[data-footer]');
  if (!cta || !hero) return;

  let pastHero = false;
  let contactsVisible = false;
  let footerVisible = false;
  let ticking = false;

  const update = () => {
    ticking = false;
    const visible = pastHero && !contactsVisible && !footerVisible;
    cta.classList.toggle('is-visible', visible);
    cta.setAttribute('aria-hidden', String(!visible));
    for (const button of Array.from(cta.querySelectorAll<HTMLElement>('button, a'))) {
      if (visible) button.removeAttribute('tabindex');
      else button.tabIndex = -1;
    }
  };

  const requestUpdate = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };

  const onScroll = () => {
    pastHero = hero.getBoundingClientRect().bottom < 40;
    requestUpdate();
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  if ('IntersectionObserver' in window) {
    const watcher = (flag: 'contacts' | 'footer') =>
      new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (flag === 'contacts') contactsVisible = entry.isIntersecting;
          else footerVisible = entry.isIntersecting;
          requestUpdate();
        },
        // Порог > 0: соседний слайд, лишь касающийся края экрана (например, контакты
        // под FAQ), не считается видимым — иначе кнопка «Написать» пропадала на FAQ.
        { threshold: 0.03 },
      );
    if (contacts) watcher('contacts').observe(contacts);
    if (footer) watcher('footer').observe(footer);
  }

  onScroll();
  update();
}
