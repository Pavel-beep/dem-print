/**
 * Интерактивная карта мастерской: локальный снимок тайлов OpenStreetMap
 * (public/images/map-vitebsk.webp) с меткой в центре. Без сторонних iframe:
 * карта работает офлайн, в тёмной секции контактов и в любой эмуляции экрана.
 * Перетаскивание мышью/пальцем, кнопки «+ / − / сброс», клавиши со стрелками,
 * «+ / −», «0» и Home. Данные © участники OpenStreetMap (ODbL).
 */

const MIN_ZOOM = 1;
const MAX_ZOOM = 2.4;
const ZOOM_STEP = 0.35;
const IMAGE_ASPECT = 1600 / 1000;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export function initMap(): void {
  const root = document.querySelector<HTMLElement>('[data-map]');
  if (!root) return;
  const viewport = root.querySelector<HTMLElement>('[data-map-viewport]');
  const image = root.querySelector<HTMLImageElement>('[data-map-image]');
  const marker = root.querySelector<HTMLElement>('[data-map-marker]');
  const zoomIn = root.querySelector<HTMLButtonElement>('[data-map-zoom="in"]');
  const zoomOut = root.querySelector<HTMLButtonElement>('[data-map-zoom="out"]');
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-map-reset]');
  if (!viewport || !image) return;

  let width = 0;
  let height = 0;
  let baseW = 0;
  let baseH = 0;
  let zoom = 1;
  let panX = 0;
  let panY = 0;

  const bounds = () => ({
    x: Math.max(0, (baseW * zoom - width) / 2),
    y: Math.max(0, (baseH * zoom - height) / 2),
  });

  const clampPan = () => {
    const b = bounds();
    panX = clamp(panX, -b.x, b.x);
    panY = clamp(panY, -b.y, b.y);
  };

  const apply = () => {
    image.style.width = `${baseW}px`;
    image.style.height = `${baseH}px`;
    image.style.transform = `translate(-50%, -50%) translate(${panX}px, ${panY}px) scale(${zoom})`;
    if (marker) {
      marker.style.transform = `translate(calc(-50% + ${panX}px), calc(-100% + ${panY}px))`;
    }
    root.classList.toggle('is-zoomed', zoom > MIN_ZOOM + 0.01);
    root.classList.toggle('is-at-min', zoom <= MIN_ZOOM + 0.001);
    root.classList.toggle('is-at-max', zoom >= MAX_ZOOM - 0.001);
    if (zoomIn) zoomIn.disabled = zoom >= MAX_ZOOM - 0.001;
    if (zoomOut) zoomOut.disabled = zoom <= MIN_ZOOM + 0.001;
    root.dataset.mapZoom = zoom.toFixed(2);
    root.dataset.mapPan = `${Math.round(panX)},${Math.round(panY)}`;
  };

  const measure = () => {
    const w = viewport.clientWidth;
    const h = viewport.clientHeight;
    if (!w || !h) return;
    const changed = w !== width || h !== height;
    width = w;
    height = h;
    // Снимок всегда закрывает окно карты целиком (cover) с запасом по краям.
    baseW = Math.max(width, height * IMAGE_ASPECT);
    baseH = baseW / IMAGE_ASPECT;
    if (changed) clampPan();
    apply();
  };

  /** Масштаб с сохранением точки под курсором/центром окна (в координатах окна). */
  const setZoom = (next: number, anchorX = width / 2, anchorY = height / 2) => {
    const z = clamp(next, MIN_ZOOM, MAX_ZOOM);
    if (Math.abs(z - zoom) < 0.0001) return;
    const dx = anchorX - width / 2;
    const dy = anchorY - height / 2;
    const ratio = z / zoom;
    panX = dx - (dx - panX) * ratio;
    panY = dy - (dy - panY) * ratio;
    zoom = z;
    clampPan();
    apply();
  };

  const resetMap = () => {
    zoom = 1;
    panX = 0;
    panY = 0;
    clampPan();
    apply();
  };

  /* ---------- Кнопки и клавиатура ---------- */
  zoomIn?.addEventListener('click', () => setZoom(zoom + ZOOM_STEP));
  zoomOut?.addEventListener('click', () => setZoom(zoom - ZOOM_STEP));
  resetBtn?.addEventListener('click', resetMap);

  root.addEventListener('keydown', (event) => {
    const step = 36;
    let handled = true;
    switch (event.key) {
      case '+':
      case '=':
        setZoom(zoom + ZOOM_STEP);
        break;
      case '-':
      case '_':
        setZoom(zoom - ZOOM_STEP);
        break;
      case '0':
      case 'Home':
        resetMap();
        break;
      case 'ArrowLeft':
        panX += step;
        clampPan();
        apply();
        break;
      case 'ArrowRight':
        panX -= step;
        clampPan();
        apply();
        break;
      case 'ArrowUp':
        panY += step;
        clampPan();
        apply();
        break;
      case 'ArrowDown':
        panY -= step;
        clampPan();
        apply();
        break;
      default:
        handled = false;
    }
    if (handled) event.preventDefault();
  });

  /* ---------- Перетаскивание ---------- */
  let dragging = false;
  let pointerId = -1;
  let startX = 0;
  let startY = 0;
  let startPanX = 0;
  let startPanY = 0;

  viewport.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragging = true;
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    startPanX = panX;
    startPanY = panY;
    root.classList.add('is-dragging');
    try {
      viewport.setPointerCapture(event.pointerId);
    } catch {
      // синтетические события без активного указателя
    }
  });

  viewport.addEventListener('pointermove', (event) => {
    if (!dragging || event.pointerId !== pointerId) return;
    panX = startPanX + (event.clientX - startX);
    panY = startPanY + (event.clientY - startY);
    clampPan();
    apply();
  });

  const endDrag = (event: PointerEvent) => {
    if (!dragging || event.pointerId !== pointerId) return;
    dragging = false;
    pointerId = -1;
    root.classList.remove('is-dragging');
    try {
      viewport.releasePointerCapture(event.pointerId);
    } catch {
      // указатель уже отпущен
    }
  };
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);

  /* ---------- Двойной клик и Ctrl+колесо ---------- */
  viewport.addEventListener('dblclick', (event) => {
    const rect = viewport.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (zoom > 1.5) resetMap();
    else setZoom(1.9, x, y);
  });

  viewport.addEventListener(
    'wheel',
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const delta = event.deltaY < 0 ? 0.25 : -0.25;
      setZoom(zoom + delta, event.clientX - rect.left, event.clientY - rect.top);
    },
    { passive: false },
  );

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(measure);
    ro.observe(viewport);
  } else {
    window.addEventListener('resize', measure);
  }
  measure();
}
