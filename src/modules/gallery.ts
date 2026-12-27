const AUTO_MS = 5000;
const SWIPE_PX = 42;

/**
 * «Наши работы»: большая карусель-веер с автолистанием каждые 5 секунд.
 * Ручное листание (стрелки, точки, свайп, клавиатура, клик по боковой карточке)
 * перезапускает таймер на 5 секунд. Увеличенного фото нет — карточки только листаются.
 */
export function initGallery(): void {
  const gallery = document.querySelector<HTMLElement>('[data-works-gallery]');
  if (!gallery) return;
  const carousel = gallery.querySelector<HTMLElement>('[data-carousel]');
  const viewport = gallery.querySelector<HTMLElement>('[data-carousel-viewport]');
  const items = Array.from(gallery.querySelectorAll<HTMLLIElement>('.work'));
  const prevBtn = gallery.querySelector<HTMLButtonElement>('[data-carousel-prev]');
  const nextBtn = gallery.querySelector<HTMLButtonElement>('[data-carousel-next]');
  const dotsEl = gallery.querySelector<HTMLElement>('[data-carousel-dots]');
  const countEl = gallery.querySelector<HTMLElement>('[data-carousel-count]');
  const progressEl = gallery.querySelector<HTMLElement>('[data-carousel-progress]');
  if (!carousel || !viewport || items.length === 0) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  carousel.classList.add('is-ready');
  carousel.classList.toggle('is-static', reduced);

  /* ---------- Отложенная загрузка фото работ ----------
     Карточки «Наших работ» находятся на третьем экране, поэтому не тянем их
     изображения при открытии первого экрана: подменяем на прозрачную заглушку
     и возвращаем src/srcset, когда галерея приближается к экрану. Без JS
     разметка остаётся с обычными <img>, поэтому фотографии видны сразу. */
  const lazyPictures = Array.from(gallery.querySelectorAll<HTMLPictureElement>('.work__media picture'))
    .map((picture) => {
      const img = picture.querySelector<HTMLImageElement>('img');
      const source = picture.querySelector<HTMLSourceElement>('source');
      const src = img?.getAttribute('src');
      if (!img || !src) return null;
      const entry = { img, source, src, sourceSrcset: source?.getAttribute('srcset') ?? null };
      img.setAttribute('src', 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 4 3%22%3E%3C/svg%3E');
      source?.removeAttribute('srcset');
      return entry;
    })
    .filter((entry): entry is { img: HTMLImageElement; source: HTMLSourceElement | null; src: string; sourceSrcset: string | null } => entry !== null);
  const loadWorksImages = () => {
    lazyPictures.forEach(({ img, source, src, sourceSrcset }) => {
      if (source && sourceSrcset) source.setAttribute('srcset', sourceSrcset);
      img.loading = 'eager';
      img.setAttribute('src', src);
    });
    lazyPictures.length = 0;
  };
  if (lazyPictures.length > 0) {
    if ('IntersectionObserver' in window) {
      const imgObserver = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          imgObserver.disconnect();
          loadWorksImages();
        },
        { rootMargin: '300px 0px' },
      );
      imgObserver.observe(gallery);
    } else {
      loadWorksImages();
    }
  }

  let active = 0;
  let dots: HTMLButtonElement[] = [];
  let autoTimer = 0;
  let progressRaf = 0;
  let inView = !('IntersectionObserver' in window);

  const setShift = () => {
    const width = viewport.clientWidth;
    if (width > 0) carousel.style.setProperty('--shift', `${(width / 2).toFixed(1)}px`);
  };
  setShift();

  const normalize = (index: number, length = items.length): number =>
    length > 0 ? ((index % length) + length) % length : 0;

  /* ---------- Раскладка карточек веером ---------- */

  const positionItems = () => {
    const n = items.length;
    if (n === 0) return;
    active = normalize(active, n);

    items.forEach((item, index) => {
      let rel = index - active;
      if (n > 2) {
        if (rel > n / 2) rel -= n;
        else if (rel < -n / 2) rel += n;
      } else if (n === 2 && rel === -1) {
        rel = 1;
      }
      if (Math.abs(rel) <= 2) {
        item.dataset.pos = String(rel);
        item.removeAttribute('aria-hidden');
      } else {
        item.removeAttribute('data-pos');
        item.setAttribute('aria-hidden', 'true');
      }
    });

    if (countEl) countEl.textContent = `${active + 1} / ${n}`;
    dots.forEach((dot, index) => {
      dot.classList.toggle('is-active', index === active);
      if (index === active) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
  };

  const renderDots = () => {
    if (!dotsEl) return;
    dotsEl.replaceChildren();
    dots = items.map((item, index) => {
      const title = item.querySelector('.work__title')?.textContent ?? '';
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'carousel__dot';
      dot.setAttribute('aria-label', `Показать работу: ${title}`);
      dot.addEventListener('click', () => manualGo(index));
      dotsEl.append(dot);
      return dot;
    });
  };

  /* ---------- Автолистание и ручное управление ---------- */

  const clearAuto = () => {
    if (autoTimer) {
      window.clearTimeout(autoTimer);
      autoTimer = 0;
    }
    if (progressRaf) {
      cancelAnimationFrame(progressRaf);
      progressRaf = 0;
    }
    if (progressEl) progressEl.style.transform = 'scaleX(0)';
  };

  const startAuto = () => {
    clearAuto();
    if (reduced || document.hidden || !inView || items.length < 2) return;
    const started = performance.now();
    autoTimer = window.setTimeout(() => {
      autoTimer = 0;
      if (progressRaf) {
        cancelAnimationFrame(progressRaf);
        progressRaf = 0;
      }
      active = normalize(active + 1);
      positionItems();
      startAuto();
    }, AUTO_MS);

    const tick = (now: number) => {
      if (!autoTimer) return;
      const ratio = Math.min(1, Math.max(0, (now - started) / AUTO_MS));
      if (progressEl) progressEl.style.transform = `scaleX(${ratio.toFixed(3)})`;
      progressRaf = requestAnimationFrame(tick);
    };
    progressRaf = requestAnimationFrame(tick);
  };

  const manualGo = (index: number) => {
    active = normalize(index);
    positionItems();
    startAuto();
  };

  /* ---------- События ---------- */

  let suppressClick = false;

  carousel.addEventListener('click', (event) => {
    if (suppressClick) {
      suppressClick = false;
      event.preventDefault();
      return;
    }
    if ((event.target as HTMLElement).closest('[data-carousel-prev], [data-carousel-next], .carousel__dot')) return;
    const card = (event.target as HTMLElement).closest<HTMLElement>('.work[data-pos]');
    if (!card) return;
    const pos = Number(card.dataset.pos);
    if (pos === 0) return;
    const index = items.indexOf(card as HTMLLIElement);
    if (index >= 0) manualGo(index);
  });

  prevBtn?.addEventListener('click', () => manualGo(active - 1));
  nextBtn?.addEventListener('click', () => manualGo(active + 1));

  carousel.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    manualGo(active + (event.key === 'ArrowRight' ? 1 : -1));
  });

  let pointerDown = false;
  let startX = 0;
  let startY = 0;
  viewport.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointerDown = true;
    startX = event.clientX;
    startY = event.clientY;
    suppressClick = false;
  });
  viewport.addEventListener('pointerup', (event) => {
    if (!pointerDown) return;
    pointerDown = false;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.2) {
      suppressClick = true;
      manualGo(active + (dx < 0 ? 1 : -1));
      window.setTimeout(() => {
        suppressClick = false;
      }, 120);
    }
  });
  viewport.addEventListener('pointercancel', () => {
    pointerDown = false;
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearAuto();
    else startAuto();
  });

  if ('ResizeObserver' in window) {
    new ResizeObserver(setShift).observe(viewport);
  }
  window.addEventListener('resize', setShift, { passive: true });

  if ('IntersectionObserver' in window) {
    const viewObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (visible === inView) return;
        inView = visible;
        if (inView) startAuto();
        else clearAuto();
      },
      { threshold: 0.15 },
    );
    viewObserver.observe(carousel);
  }

  renderDots();
  positionItems();
  startAuto();
}
