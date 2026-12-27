/**
 * Полноэкранные слайды: каждый раздел занимает ровно один экран (100svh),
 * перелистывание — плавная прокрутка к следующему разделу (колесо, клавиатура,
 * свайп, якорные ссылки, точки справа). На ПК содержимое автоматически
 * масштабируется, чтобы поместиться в экран; на телефоне длинные разделы
 * прокручиваются внутри себя, оставаясь полноэкранными.
 */

const MOBILE_QUERY = '(max-width: 899px)';

export function initSlides(): void {
  const html = document.documentElement;
  const main = document.querySelector<HTMLElement>('main');
  if (!main) return;
  const sections = Array.from(main.querySelectorAll<HTMLElement>(':scope > section'));
  if (sections.length < 2) return;
  const footer = document.querySelector<HTMLElement>('[data-footer]');
  const contacts = sections[sections.length - 1];

  html.classList.add('slides-mode');
  if (footer && contacts && footer.parentElement !== contacts) contacts.appendChild(footer);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobileMq = window.matchMedia(MOBILE_QUERY);

  let activeIndex = 0;
  let locked = false;
  let animRaf = 0;
  let wheelAccum = 0;
  let lastWheelAt = 0;
  let cooldownUntil = 0;
  let fitRaf = 0;
  let resizeTimer = 0;

  const slideTop = (index: number): number => sections[index].offsetTop;

  /* ---------- Точки навигации справа ---------- */

  const labels = sections.map((section) => {
    const id = section.getAttribute('aria-labelledby');
    const title = id ? document.getElementById(id)?.textContent?.trim() : '';
    return title || section.id;
  });
  const nav = document.createElement('nav');
  nav.className = 'slide-nav';
  nav.setAttribute('aria-label', 'Экраны сайта');
  const dots = sections.map((_, index) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'slide-nav__dot';
    dot.setAttribute('aria-label', labels[index]);
    dot.addEventListener('click', () => goToSlide(index));
    nav.append(dot);
    return dot;
  });
  document.body.append(nav);

  const updateActive = (index: number) => {
    activeIndex = Math.min(sections.length - 1, Math.max(0, index));
    html.dataset.slide = String(activeIndex);
    dots.forEach((dot, i) => {
      dot.classList.toggle('is-active', i === activeIndex);
      if (i === activeIndex) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
  };

  /* ---------- Автоподгонка контента под высоту экрана (ПК) ---------- */

  const fitTarget = (section: HTMLElement): { el: HTMLElement; host: HTMLElement | null } | null => {
    if (section.id === 'contacts') {
      const grid = section.querySelector<HTMLElement>('.contacts__grid');
      const host = section.querySelector<HTMLElement>(':scope > .container');
      return grid && host ? { el: grid, host } : null;
    }
    const container = section.querySelector<HTMLElement>(':scope > .container');
    return container ? { el: container, host: null } : null;
  };

  const availableFor = (section: HTMLElement, target: { el: HTMLElement; host: HTMLElement | null }): number => {
    if (target.host) {
      const hcs = getComputedStyle(target.host);
      const hpad = (parseFloat(hcs.paddingTop) || 0) + (parseFloat(hcs.paddingBottom) || 0);
      return target.host.clientHeight - hpad;
    }
    const cs = getComputedStyle(section);
    const padTop = parseFloat(cs.paddingTop) || 0;
    const padBottom = parseFloat(cs.paddingBottom) || 0;
    return section.clientHeight - padTop - padBottom;
  };

  const setUpscaleVars = (scale: number) => {
    const headerScale = Math.max(1, scale);
    html.style.setProperty('--ui-scale', headerScale.toFixed(3));
    const up = headerScale > 1.005;
    html.classList.toggle('is-upscaled', up);
    if (up) {
      const headerBase = window.innerWidth >= 960 ? 76 : 68;
      html.style.setProperty('--header-h', `${(headerBase * headerScale).toFixed(1)}px`);
    } else {
      html.style.removeProperty('--header-h');
    }
    return headerScale;
  };

  /**
   * Один общий масштаб для всех слайдов:
   * — на больших экранах (2K/4K) контент увеличивается, как при масштабе браузера ~150 %;
   * — если содержимое не помещается по высоте, все слайды пропорционально уменьшаются.
   */
  const fitAll = () => {
    if (fitRaf) return;
    fitRaf = requestAnimationFrame(() => {
      fitRaf = 0;
      const targets = sections.map((section) => fitTarget(section));
      const heroIndex = sections.findIndex((section) => section.id === 'top');
      const calcIndex = sections.findIndex((section) => section.id === 'calc');
      const worksIndex = sections.findIndex((section) => section.id === 'works');
      const casesIndex = sections.findIndex((section) => section.id === 'cases');
      const faqIndex = sections.findIndex((section) => section.id === 'faq');
      const contactsIndex = sections.findIndex((section) => section.id === 'contacts');
      // Все контентные слайды держат ту же вертикальную полосу, что и первый
      // экран (герой): одинаковые большие отступы от шапки и до низа экрана.
      const bandIndexes = new Set([heroIndex, calcIndex, worksIndex, casesIndex, faqIndex].filter((index) => index >= 0));
      const hasBand = heroIndex >= 0 && Boolean(targets[heroIndex]);
      // Доля высоты, которую полоса контента занимает в свободной области слайда
      // (как у героя: сверху и снизу остаётся ~15–25 % воздуха).
      const BAND_FILL_MAX = 0.85;
      const clearBand = () => html.style.removeProperty('--slide-band-height');
      clearBand();
      targets.forEach((target) => {
        if (target) target.el.style.transform = '';
      });

      let scale = 1;
      if (!mobileMq.matches) {
        const widthScale = Math.min(2, Math.max(1, window.innerWidth / 1707));
        let baseScale = widthScale;
        let bandNatural = 0;
        let baseNaturals: number[] = [];
        for (let pass = 0; pass < 4; pass++) {
          clearBand();
          targets.forEach((target) => {
            if (target) target.el.style.transform = '';
          });
          const naturals = targets.map((target) => (target ? target.el.getBoundingClientRect().height : 0));
          baseNaturals = naturals;
          bandNatural = hasBand ? naturals[heroIndex] : 0;
          if (bandNatural > 0) html.style.setProperty('--slide-band-height', `${bandNatural.toFixed(2)}px`);
          let minRatio = widthScale;
          sections.forEach((section, index) => {
            const target = targets[index];
            if (!target) return;
            const natural = naturals[index];
            const available = availableFor(section, target);
            if (!natural || available <= 80) return;
            if (bandNatural > 0 && bandIndexes.has(index)) {
              minRatio = Math.min(minRatio, (available * BAND_FILL_MAX) / bandNatural);
              // Если содержимое слайда выше полосы (например, результат расчёта),
              // оно всё равно должно помещаться в экран.
              if (natural > bandNatural) minRatio = Math.min(minRatio, available / natural);
            } else {
              minRatio = Math.min(minRatio, available / natural);
            }
          });
          baseScale = Math.max(0.58, Math.min(widthScale, minRatio));
          setUpscaleVars(baseScale);
        }
        if (Math.abs(baseScale - 1) < 0.003) baseScale = 1;
        scale = baseScale;

        if (hasBand && bandNatural > 0) {
          // Уменьшаем верхний и нижний отступы на 20 % относительно базовой полосы:
          // считаем базовый зазор, целевой = 80 % от него, и подбираем масштаб так,
          // чтобы полоса контента занимала экран с новым зазором.
          const availBase = availableFor(sections[heroIndex], targets[heroIndex]!);
          const gapBase = Math.max(0, (availBase - bandNatural * baseScale) / 2);
          const targetGap = Math.max(0, gapBase * 0.8 - 2.6);
          const viewportH = window.innerHeight;
          const headerBase = window.innerWidth >= 960 ? 76 : 68;
          const fixedScale = (viewportH - headerBase - 26 - 2 * targetGap) / bandNatural;
          const upScale = (viewportH - 26 - 2 * targetGap) / (headerBase + bandNatural);
          let next = upScale > 1 ? upScale : fixedScale;
          // Не разгоняем масштаб сверх меры на очень больших экранах.
          next = Math.min(next, Math.max(widthScale, baseScale) * 1.12);

          // Слайд «Контакты»: сетка и подвал должны помещаться в экран.
          const contactsTarget = contactsIndex >= 0 ? targets[contactsIndex] : null;
          const contactsNatural = contactsIndex >= 0 ? baseNaturals[contactsIndex] : 0;
          if (contactsTarget && contactsNatural > 0) {
            const maxUp = (viewportH - 12) / (headerBase + contactsNatural + 198);
            const maxFixed = (viewportH - headerBase - 210) / contactsNatural;
            if (next > 1 && maxUp >= 1) next = Math.min(next, maxUp);
            else if (next <= 1) next = Math.min(next, Math.max(0.58, maxFixed));
          }

          // Ширина: увеличенный контейнер не должен вылезать за края экрана
          // (важно для компактных тем на 1024–1280 px, где запас по высоте большой).
          const heroEl = targets[heroIndex]?.el;
          if (heroEl) {
            const hs = getComputedStyle(heroEl);
            const contentWidth =
              heroEl.clientWidth - (parseFloat(hs.paddingLeft) || 0) - (parseFloat(hs.paddingRight) || 0);
            if (contentWidth > 0) {
              next = Math.min(next, Math.max(0.58, (window.innerWidth - 24) / contentWidth));
            }
          }

          next = Math.max(0.58, Math.min(2.4, next));
          scale = Math.abs(next - 1) < 0.003 ? 1 : next;
        }

        setUpscaleVars(scale);
        if (!hasBand) clearBand();
      } else {
        clearBand();
        setUpscaleVars(1);
      }

      targets.forEach((target) => {
        if (!target) return;
        target.el.style.transform = scale === 1 ? '' : `scale(${scale.toFixed(4)})`;
      });

      // Прокручиваемые на телефоне слайды должны быть доступны с клавиатуры.
      sections.forEach((section) => {
        const scrollable = getComputedStyle(section).overflowY === 'auto' && section.scrollHeight > section.clientHeight + 2;
        if (scrollable) section.setAttribute('tabindex', '0');
        else section.removeAttribute('tabindex');
      });
    });
  };

  /* ---------- Перелистывание ---------- */

  const finish = (index: number, updateHash = true) => {
    html.classList.remove('is-sliding');
    html.style.scrollSnapType = '';
    locked = false;
    animRaf = 0;
    updateActive(index);
    const id = sections[index].id;
    if (updateHash && id && window.history?.replaceState) window.history.replaceState(null, '', `#${id}`);
  };

  const jumpTo = (index: number, updateHash = true) => {
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = 0;
    }
    const idx = Math.min(sections.length - 1, Math.max(0, index));
    html.classList.add('is-sliding');
    html.style.scrollSnapType = 'none';
    window.scrollTo(0, slideTop(idx));
    finish(idx, updateHash);
  };

  const goToSlide = (index: number, instant = false) => {
    const idx = Math.min(sections.length - 1, Math.max(0, index));
    if (instant || reduced) {
      jumpTo(idx);
      return;
    }
    const startY = window.scrollY;
    const targetY = slideTop(idx);
    if (Math.abs(targetY - startY) < 2) {
      updateActive(idx);
      return;
    }
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = 0;
    }
    locked = true;
    html.classList.add('is-sliding');
    html.style.scrollSnapType = 'none';
    updateActive(idx);

    const distance = targetY - startY;
    const duration = Math.min(820, Math.max(480, 380 + Math.abs(distance) * 0.045));
    const started = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - started) / duration);
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      window.scrollTo(0, startY + distance * e);
      if (p < 1) {
        animRaf = requestAnimationFrame(step);
      } else {
        finish(idx);
        cooldownUntil = performance.now() + 160;
      }
    };
    animRaf = requestAnimationFrame(step);
  };

  const findScroller = (target: EventTarget | null, dir: number): HTMLElement | null => {
    let el = target instanceof Element ? (target as HTMLElement) : null;
    const slide = sections[activeIndex];
    while (el && el !== document.body && el !== document.documentElement) {
      const cs = getComputedStyle(el);
      if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1) {
        if (dir > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return el;
        if (dir < 0 && el.scrollTop > 1) return el;
      }
      if (el === slide) break;
      el = el.parentElement;
    }
    return null;
  };

  /* ---------- Колесо мыши / трекпад ---------- */

  const onWheel = (event: WheelEvent) => {
    // Модальный диалог (в top layer) может получать события мимо своего содержимого —
    // проверяем наличие открытого диалога целиком.
    if (document.querySelector('dialog[open]')) return;
    if (event.ctrlKey) return;
    const dir = Math.sign(event.deltaY);
    if (!dir) return;

    const scroller = findScroller(event.target, dir);
    if (scroller) {
      wheelAccum = 0;
      return;
    }

    event.preventDefault();
    if (locked || performance.now() < cooldownUntil) return;

    const now = performance.now();
    if (now - lastWheelAt > 180) wheelAccum = 0;
    lastWheelAt = now;
    wheelAccum += event.deltaY;
    if (Math.abs(wheelAccum) < 36) return;

    const target = activeIndex + Math.sign(wheelAccum);
    wheelAccum = 0;
    if (target < 0 || target >= sections.length) {
      cooldownUntil = now + 140;
      return;
    }
    goToSlide(target);
  };
  window.addEventListener('wheel', onWheel, { passive: false });

  /* ---------- Клавиатура ---------- */

  const keyboardScroller = (target: HTMLElement | null, dir: number): HTMLElement | null => {
    const inSlide = target instanceof Element ? target.closest<HTMLElement>('main > section') : null;
    return findScroller(inSlide || sections[activeIndex], dir);
  };

  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;

    const openDialog = document.querySelector('dialog[open]');
    if (openDialog) {
      // Не даём стрелкам и PageUp/PageDown прокручивать фон под модальным диалогом:
      // если внутри диалога прокручивать нечего, гасим нативное действие клавиши.
      let dir = 0;
      let edge = false;
      if (event.key === 'ArrowDown' || event.key === 'PageDown') dir = 1;
      else if (event.key === 'ArrowUp' || event.key === 'PageUp') dir = -1;
      else if (event.key === ' ' || event.key === 'Spacebar') {
        if (!target?.closest('button, a, summary')) dir = event.shiftKey ? -1 : 1;
      } else if (event.key === 'Home' || event.key === 'End') edge = true;
      if ((dir !== 0 || edge) && (dir === 0 || !findScroller(target, dir))) event.preventDefault();
      return;
    }

    let dir = 0;
    let edge = -1;
    if (event.key === 'ArrowDown' || event.key === 'PageDown') dir = 1;
    else if (event.key === 'ArrowUp' || event.key === 'PageUp') dir = -1;
    else if (event.key === ' ' || event.key === 'Spacebar') {
      if (target?.closest('button, a, summary')) return;
      dir = event.shiftKey ? -1 : 1;
    } else if (event.key === 'Home') edge = 0;
    else if (event.key === 'End') edge = sections.length - 1;
    else return;

    if (dir !== 0) {
      const scroller = keyboardScroller(target, dir);
      if (scroller) {
        event.preventDefault();
        scroller.scrollBy({ top: dir * scroller.clientHeight * 0.85, behavior: reduced ? 'auto' : 'smooth' });
        return;
      }
      const next = activeIndex + dir;
      if (next < 0 || next >= sections.length) return;
      event.preventDefault();
      goToSlide(next);
    } else if (edge >= 0) {
      event.preventDefault();
      goToSlide(edge);
    }
  });

  /* ---------- Свайпы на сенсорных экранах ---------- */

  let touchId: number | null = null;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchLastY = 0;
  let touchStartAt = 0;
  let touchDir = 0;
  let touchMode: 'none' | 'slide' | 'ignore' = 'none';

  const resetTouch = () => {
    touchId = null;
    touchDir = 0;
    touchMode = 'none';
  };

  window.addEventListener(
    'touchstart',
    (event) => {
      resetTouch();
      if (event.touches.length !== 1) {
        touchMode = 'ignore';
        return;
      }
      const t = event.touches[0];
      const target = event.target instanceof Element ? event.target : null;
      if (
        document.querySelector('dialog[open]') ||
        target?.closest('[data-mobile-cta], .header, .slide-nav, input, textarea, select, [contenteditable="true"]')
      ) {
        touchMode = 'ignore';
        return;
      }
      touchId = t.identifier;
      touchStartX = t.clientX;
      touchStartY = t.clientY;
      touchLastY = t.clientY;
      touchStartAt = performance.now();
    },
    { passive: true },
  );

  window.addEventListener(
    'touchmove',
    (event) => {
      if (touchMode === 'ignore' || touchId === null) return;
      const t = Array.from(event.touches).find((item) => item.identifier === touchId);
      if (!t) return;
      touchLastY = t.clientY;
      const dx = t.clientX - touchStartX;
      const dy = t.clientY - touchStartY;
      if (touchMode === 'none') {
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.1) {
          touchMode = 'ignore';
          return;
        }
        touchDir = dy < 0 ? 1 : -1;
        // Если внутри слайда есть что прокрутить в этом направлении — не мешаем нативному скроллу.
        if (findScroller(event.target, touchDir) || locked || performance.now() < cooldownUntil) {
          touchMode = 'ignore';
          return;
        }
        touchMode = 'slide';
      }
      if (touchMode === 'slide' && event.cancelable) event.preventDefault();
    },
    { passive: false },
  );

  window.addEventListener(
    'touchend',
    (event) => {
      if (touchMode !== 'slide' || touchId === null) {
        resetTouch();
        return;
      }
      const t = Array.from(event.changedTouches).find((item) => item.identifier === touchId);
      const endY = t ? t.clientY : touchLastY;
      const endX = t ? t.clientX : touchStartX;
      const dx = endX - touchStartX;
      const dy = endY - touchStartY;
      const dt = Math.max(1, performance.now() - touchStartAt);
      const dir = touchDir;
      resetTouch();
      const vertical = (dir === 1 && dy < 0) || (dir === -1 && dy > 0);
      const far = Math.abs(dy) >= 48;
      const flick = Math.abs(dy) >= 26 && Math.abs(dy) / dt >= 0.35;
      if (!vertical || Math.abs(dx) > Math.abs(dy) * 1.05 || (!far && !flick)) return;
      const next = activeIndex + dir;
      if (next < 0 || next >= sections.length) return;
      goToSlide(next);
    },
    { passive: true },
  );

  window.addEventListener('touchcancel', resetTouch, { passive: true });

  /* ---------- Якорные ссылки ---------- */

  document.addEventListener('click', (event) => {
    const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!anchor || anchor.closest('dialog')) return;
    const href = anchor.getAttribute('href') || '';
    if (!href.startsWith('#') || href === '#') return;
    const idx = sections.findIndex((section) => section.id === href.slice(1));
    if (idx < 0) return;
    event.preventDefault();
    goToSlide(idx);
  });

  /* ---------- Синхронизация активного раздела при нативном скролле ---------- */

  let scrollRaf = 0;
  window.addEventListener(
    'scroll',
    () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = 0;
        if (locked || html.classList.contains('is-sliding')) return;
        const probe = window.scrollY + window.innerHeight * 0.35;
        let idx = 0;
        for (let i = 0; i < sections.length; i++) {
          if (slideTop(i) <= probe) idx = i;
        }
        if (idx !== activeIndex) updateActive(idx);
      });
    },
    { passive: true },
  );

  /* ---------- Пересчёт при изменении размеров ---------- */

  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(() => fitAll());
    sections.forEach((section) => {
      ro.observe(section);
      const target = fitTarget(section);
      if (target) ro.observe(target.el);
    });
  }

  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      fitAll();
      requestAnimationFrame(() => {
        if (locked) return;
        html.classList.add('is-sliding');
        html.style.scrollSnapType = 'none';
        window.scrollTo(0, slideTop(activeIndex));
        finish(activeIndex);
      });
    }, 120);
  });

  // Смена варианта дизайна перестраивает разметку — пересчитываем масштаб слайдов.
  window.addEventListener('layoutchange', () => {
    fitAll();
    window.setTimeout(fitAll, 80);
    window.setTimeout(() => {
      if (!locked) window.scrollTo(0, slideTop(activeIndex));
    }, 40);
  });

  window.addEventListener('load', fitAll, { once: true });
  if (document.fonts?.ready) void document.fonts.ready.then(() => fitAll());
  window.setTimeout(fitAll, 350);
  window.setTimeout(fitAll, 900);

  /* ---------- Старт ---------- */

  fitAll();
  const hashId = decodeURIComponent(window.location.hash.slice(1));
  const fromHash = sections.findIndex((section) => section.id === hashId);
  if (fromHash > 0) jumpTo(fromHash, false);
  else {
    updateActive(0);
    html.style.scrollSnapType = 'none';
    window.scrollTo(0, 0);
    window.requestAnimationFrame(() => {
      html.style.scrollSnapType = '';
      html.classList.remove('is-sliding');
    });
  }
}
