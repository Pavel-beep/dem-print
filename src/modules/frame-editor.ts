import initialFrames from '../case-frames.json';
import type { CaseFrameSet, CaseFrames, FrameCaseId, FrameLayer, PhotoFrame } from '../lib/frames.ts';
import {
  DEFAULT_FRAME,
  clampPanDelta,
  clampZoomFactor,
  normalizeCaseFrames,
  normalizeFrame,
  panFrame,
  zoomFrame,
} from '../lib/frames.ts';
import type { CompareControls } from './compare.ts';

const SAVED_CASE_IDS: FrameCaseId[] = ['item', 'photo'];
const LAYERS: FrameLayer[] = ['before', 'after'];
const CASE_LABELS: Record<FrameCaseId, string> = { item: 'Предмет', photo: 'Фото', idea: 'Идея' };
const SAVE_URL = '/__save-frames';

const TEMPLATE = `
<div class="frame-editor" data-fe-panel hidden>
  <div class="frame-editor__head">
    <strong class="frame-editor__title">Кадрирование фото</strong>
    <span class="frame-editor__case" data-fe-case></span>
    <button class="frame-editor__close" type="button" data-fe-close aria-label="Свернуть редактор" title="Свернуть">×</button>
  </div>
  <div class="frame-editor__body" data-fe-edit>
    <div class="frame-editor__row">
      <span class="frame-editor__label">Фото</span>
      <div class="frame-editor__seg" role="group" aria-label="Какое фото двигать">
        <button type="button" data-fe-layer="before" aria-pressed="true">Было</button>
        <button type="button" data-fe-layer="after" aria-pressed="false">Стало</button>
      </div>
      <label class="frame-editor__check"><input type="checkbox" data-fe-sync> Двигать вместе</label>
    </div>
    <div class="frame-editor__row">
      <span class="frame-editor__label">Масштаб</span>
      <button class="frame-editor__step" type="button" data-fe-zoom="-1" aria-label="Уменьшить">−</button>
      <input class="frame-editor__range" type="range" data-fe-scale min="1" max="3" step="0.01" value="1" aria-label="Масштаб фото">
      <button class="frame-editor__step" type="button" data-fe-zoom="1" aria-label="Увеличить">+</button>
      <output class="frame-editor__out" data-fe-scale-out>1.00×</output>
    </div>
    <div class="frame-editor__row">
      <span class="frame-editor__label">Граница</span>
      <input class="frame-editor__range" type="range" data-fe-split min="0" max="100" step="1" value="50" aria-label="Граница сравнения">
      <output class="frame-editor__out" data-fe-split-out>50%</output>
    </div>
    <p class="frame-editor__pos" data-fe-pos>Сдвиг: X 0.0% · Y 0.0%</p>
    <p class="frame-editor__hint">Тяните фото в окне, колесо мыши — масштаб, стрелки — сдвиг (Shift — крупнее). «Двигать вместе» переносит и приближает оба фото сразу.</p>
    <div class="frame-editor__actions">
      <button type="button" data-fe-reset>Сбросить</button>
      <button type="button" data-fe-copy>Скопировать JSON</button>
      <button type="button" data-fe-save class="is-primary">Сохранить на сайт</button>
    </div>
    <p class="frame-editor__status" data-fe-status role="status" aria-live="polite"></p>
  </div>
  <p class="frame-editor__off" data-fe-off hidden>В этой вкладке нет пары фото для кадрирования. Откройте «Предмет» или «Фото».</p>
</div>
<button class="frame-editor-pill" type="button" data-fe-pill hidden>Редактор фото</button>
`;

function isCaseId(value: string | undefined): value is FrameCaseId {
  return value === 'item' || value === 'photo' || value === 'idea';
}

/**
 * Редактор кадрирования фото «было / стало» (включается адресом ?frames=1).
 * Позволяет приближать и двигать каждое фото в окне, выравнивать пару друг под
 * друга и сохранять кадры в src/case-frames.json (на dev-сервере).
 */
export function initFrameEditor(compare: CompareControls): void {
  const params = new URLSearchParams(window.location.search);
  if (!params.has('frames') && window.location.hash !== '#frames') return;

  const frames: CaseFrames = normalizeCaseFrames(initialFrames);
  const root = document.documentElement;

  const host = document.createElement('div');
  host.className = 'frame-editor-host';
  host.innerHTML = TEMPLATE;
  document.body.append(host);

  const $ = <T extends Element>(selector: string): T => {
    const el = host.querySelector<T>(selector);
    if (!el) throw new Error(`frame-editor: не найден ${selector}`);
    return el;
  };
  const panel = $<HTMLElement>('[data-fe-panel]');
  const pill = $<HTMLButtonElement>('[data-fe-pill]');
  const closeBtn = $<HTMLButtonElement>('[data-fe-close]');
  const editBody = $<HTMLElement>('[data-fe-edit]');
  const offNote = $<HTMLElement>('[data-fe-off]');
  const caseLabel = $<HTMLElement>('[data-fe-case]');
  const layerButtons = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-fe-layer]'));
  const syncInput = $<HTMLInputElement>('[data-fe-sync]');
  const scaleInput = $<HTMLInputElement>('[data-fe-scale]');
  const scaleOut = $<HTMLOutputElement>('[data-fe-scale-out]');
  const splitInput = $<HTMLInputElement>('[data-fe-split]');
  const splitOut = $<HTMLOutputElement>('[data-fe-split-out]');
  const posOut = $<HTMLElement>('[data-fe-pos]');
  const resetBtn = $<HTMLButtonElement>('[data-fe-reset]');
  const copyBtn = $<HTMLButtonElement>('[data-fe-copy]');
  const saveBtn = $<HTMLButtonElement>('[data-fe-save]');
  const statusEl = $<HTMLElement>('[data-fe-status]');

  let open = false;
  let activeLayer: FrameLayer = 'before';
  let sync = false;
  let split = 50;
  let current: { id: FrameCaseId; panel: HTMLElement; stage: HTMLElement } | null = null;
  let refreshRaf = 0;

  const ensureSet = (id: FrameCaseId): CaseFrameSet => {
    let set = frames[id];
    if (!set) {
      set = {};
      frames[id] = set;
    }
    return set;
  };

  const getFrame = (id: FrameCaseId, layer: FrameLayer): PhotoFrame => normalizeFrame(ensureSet(id)[layer]);

  const targets = (): FrameLayer[] => (sync ? [...LAYERS] : [activeLayer]);

  function imageOf(panelEl: HTMLElement, layer: FrameLayer): HTMLImageElement | null {
    return panelEl.querySelector<HTMLImageElement>(`[data-frame-layer="${layer}"]`);
  }

  function applyFrameToDom(id: FrameCaseId, layer: FrameLayer): void {
    const panelEl = document.querySelector<HTMLElement>(`[data-case-panel="${id}"]`);
    const img = panelEl ? imageOf(panelEl, layer) : null;
    if (!img) return;
    const frame = getFrame(id, layer);
    img.style.setProperty('--fx', `${frame.x}%`);
    img.style.setProperty('--fy', `${frame.y}%`);
    img.style.setProperty('--fs', `${frame.scale}`);
  }

  function setFrame(id: FrameCaseId, layer: FrameLayer, frame: PhotoFrame): void {
    ensureSet(id)[layer] = normalizeFrame(frame);
    applyFrameToDom(id, layer);
  }

  function setStatus(text: string, kind: '' | 'ok' | 'error' = ''): void {
    statusEl.textContent = text;
    if (kind) statusEl.dataset.kind = kind;
    else delete statusEl.dataset.kind;
  }

  function clearStatus(): void {
    if (statusEl.textContent) setStatus('');
  }

  function updateReadouts(): void {
    layerButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.feLayer === activeLayer));
    });
    syncInput.checked = sync;
    splitInput.value = String(split);
    splitOut.textContent = `${split}%`;
    if (!current) return;
    const frame = getFrame(current.id, activeLayer);
    scaleInput.value = String(frame.scale);
    scaleOut.textContent = `${frame.scale.toFixed(2)}×`;
    posOut.textContent = `Сдвиг: X ${frame.x.toFixed(1)}% · Y ${frame.y.toFixed(1)}%`;
  }

  function applySplit(): void {
    if (!current) return;
    current.stage.style.setProperty('--pos', `${split}%`);
    const range = current.panel.querySelector<HTMLInputElement>('[data-compare-range]');
    if (range) range.value = String(split);
    splitInput.value = String(split);
    splitOut.textContent = `${split}%`;
  }

  function clearStages(): void {
    document.querySelectorAll<HTMLElement>('.compare__stage.is-framing').forEach((stage) => {
      stage.classList.remove('is-framing', 'is-dragging');
      stage.removeAttribute('tabindex');
      stage.removeAttribute('aria-label');
    });
  }

  function refresh(): void {
    if (!open) return;
    clearStages();
    const panelEl = document.querySelector<HTMLElement>('[data-case-panel]:not([hidden])');
    const id = panelEl?.dataset.casePanel;
    const stage = panelEl?.querySelector<HTMLElement>('[data-compare-stage]') ?? null;
    const hasPair = Boolean(panelEl && stage && imageOf(panelEl, 'before') && imageOf(panelEl, 'after'));
    if (!panelEl || !stage || !isCaseId(id) || !hasPair) {
      current = null;
      editBody.hidden = true;
      offNote.hidden = false;
      caseLabel.textContent = '';
      return;
    }
    current = { id, panel: panelEl, stage };
    for (const layer of LAYERS) {
      ensureSet(id)[layer] = getFrame(id, layer);
      applyFrameToDom(id, layer);
    }
    stage.classList.add('is-framing');
    stage.tabIndex = 0;
    stage.setAttribute('aria-label', 'Окно кадрирования: тяните фото мышью или пальцем, колесо мыши — масштаб');
    editBody.hidden = false;
    offNote.hidden = true;
    caseLabel.textContent = `Вкладка «${CASE_LABELS[id]}»`;
    applySplit();
    updateReadouts();
    clearStatus();
  }

  function scheduleRefresh(): void {
    if (refreshRaf) return;
    refreshRaf = requestAnimationFrame(() => {
      refreshRaf = 0;
      refresh();
    });
  }

  function zoomByFactor(factor: number): void {
    if (!current) return;
    const layers = targets();
    const base = layers.map((layer) => getFrame(current!.id, layer));
    const clamped = clampZoomFactor(base, factor);
    if (!Number.isFinite(clamped) || Math.abs(clamped - 1) < 0.0005) {
      updateReadouts();
      return;
    }
    for (const layer of layers) {
      const frame = getFrame(current.id, layer);
      setFrame(current.id, layer, zoomFrame(frame, frame.scale * clamped));
    }
    clearStatus();
    updateReadouts();
  }

  function setActiveScale(nextScale: number): void {
    if (!current || !Number.isFinite(nextScale) || nextScale <= 0) return;
    const activeFrame = getFrame(current.id, activeLayer);
    zoomByFactor(nextScale / activeFrame.scale);
  }

  function panFrom(
    layers: FrameLayer[],
    baseFrames: Partial<Record<FrameLayer, PhotoFrame>>,
    dx: number,
    dy: number,
  ): void {
    if (!current) return;
    const base = layers.map((layer) => normalizeFrame(baseFrames[layer]));
    const delta = clampPanDelta(base, dx, dy);
    if (Math.abs(delta.dx) < 0.0001 && Math.abs(delta.dy) < 0.0001) return;
    const id = current.id;
    layers.forEach((layer, index) => {
      setFrame(id, layer, panFrame(base[index], delta.dx, delta.dy));
    });
    clearStatus();
    updateReadouts();
  }

  function panTargets(dx: number, dy: number): void {
    if (!current) return;
    const layers = targets();
    const base: Partial<Record<FrameLayer, PhotoFrame>> = {};
    for (const layer of layers) base[layer] = getFrame(current.id, layer);
    panFrom(layers, base, dx, dy);
  }

  function resetTargets(): void {
    if (!current) return;
    for (const layer of targets()) setFrame(current.id, layer, { ...DEFAULT_FRAME });
    clearStatus();
    updateReadouts();
  }

  function serializeFrames(): CaseFrames {
    const out: CaseFrames = {};
    for (const id of SAVED_CASE_IDS) {
      const set: CaseFrameSet = {};
      for (const layer of LAYERS) set[layer] = getFrame(id, layer);
      out[id] = set;
    }
    return out;
  }

  async function copyJson(): Promise<void> {
    const text = JSON.stringify(serializeFrames(), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setStatus('JSON скопирован в буфер обмена.', 'ok');
    } catch {
      try {
        const area = document.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.append(area);
        area.select();
        const copied = document.execCommand('copy');
        area.remove();
        if (!copied) throw new Error('copy failed');
        setStatus('JSON скопирован в буфер обмена.', 'ok');
      } catch {
        setStatus('Не удалось скопировать JSON. Используйте «Сохранить на сайт» на dev-сервере.', 'error');
      }
    }
  }

  async function saveFrames(): Promise<void> {
    if (!current) return;
    setStatus('Сохраняю…');
    saveBtn.disabled = true;
    try {
      const response = await fetch(SAVE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(serializeFrames()),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean } | null;
      if (!response.ok || !data?.ok) throw new Error(`HTTP ${response.status}`);
      setStatus('Сохранено на сайт. Страница обновится автоматически.', 'ok');
    } catch {
      setStatus('Запись в файл работает на dev-сервере (npm run dev). Здесь сохраните через «Скопировать JSON».', 'error');
    } finally {
      saveBtn.disabled = false;
    }
  }

  function bindStage(stage: HTMLElement): void {
    let drag: {
      pointerId: number;
      startX: number;
      startY: number;
      layers: FrameLayer[];
      frames: Partial<Record<FrameLayer, PhotoFrame>>;
    } | null = null;

    stage.addEventListener('pointerdown', (event) => {
      if (!open || !current || current.stage !== stage) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      const layers = targets();
      const base: Partial<Record<FrameLayer, PhotoFrame>> = {};
      for (const layer of layers) base[layer] = getFrame(current.id, layer);
      drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, layers, frames: base };
      stage.setPointerCapture(event.pointerId);
      stage.classList.add('is-dragging');
      stage.focus({ preventScroll: true });
    });

    stage.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.pointerId || !open || !current || current.stage !== stage) return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      panFrom(
        drag.layers,
        drag.frames,
        ((event.clientX - drag.startX) / rect.width) * 100,
        ((event.clientY - drag.startY) / rect.height) * 100,
      );
    });

    const endDrag = (event: PointerEvent): void => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      drag = null;
      stage.classList.remove('is-dragging');
      if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    stage.addEventListener(
      'wheel',
      (event) => {
        if (!open || !current || current.stage !== stage) return;
        // Не даём колесу одновременно перелистнуть полноэкранный слайд (slides.ts слушает window).
        event.preventDefault();
        event.stopPropagation();
        zoomByFactor(Math.exp(-event.deltaY * 0.0015));
      },
      { passive: false },
    );

    // На сенсорных экранах перетаскивание фото не должно превращаться в свайп слайда.
    const stopTouch = (event: TouchEvent): void => {
      if (open && current?.stage === stage) event.stopPropagation();
    };
    stage.addEventListener('touchstart', stopTouch, { passive: true });
    stage.addEventListener('touchmove', stopTouch, { passive: true });

    stage.addEventListener('keydown', (event) => {
      if (!open || !current || current.stage !== stage) return;
      const step = event.shiftKey ? 2 : 0.5;
      let handled = true;
      if (event.key === 'ArrowLeft') panTargets(-step, 0);
      else if (event.key === 'ArrowRight') panTargets(step, 0);
      else if (event.key === 'ArrowUp') panTargets(0, -step);
      else if (event.key === 'ArrowDown') panTargets(0, step);
      else if (event.key === '+' || event.key === '=') zoomByFactor(1.06);
      else if (event.key === '-' || event.key === '_') zoomByFactor(1 / 1.06);
      else if (event.key === '0' || event.key === 'Home') resetTargets();
      else handled = false;
      if (handled) {
        event.preventDefault();
        event.stopPropagation();
      }
    });
  }

  function openEditor(): void {
    if (open) return;
    open = true;
    root.dataset.frameEditor = '1';
    compare.setPaused(true);
    panel.hidden = false;
    pill.hidden = true;
    refresh();
  }

  function closeEditor(): void {
    if (!open) return;
    open = false;
    dragCleanup();
    clearStages();
    delete root.dataset.frameEditor;
    compare.setPaused(false);
    panel.hidden = true;
    pill.hidden = false;
    current = null;
  }

  function dragCleanup(): void {
    document.querySelectorAll<HTMLElement>('.compare__stage.is-dragging').forEach((stage) => stage.classList.remove('is-dragging'));
  }

  layerButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const layer = button.dataset.feLayer;
      if (layer !== 'before' && layer !== 'after') return;
      activeLayer = layer;
      clearStatus();
      updateReadouts();
    });
  });

  syncInput.addEventListener('change', () => {
    sync = syncInput.checked;
    clearStatus();
    updateReadouts();
  });

  scaleInput.addEventListener('input', () => setActiveScale(Number(scaleInput.value)));

  host.querySelectorAll<HTMLButtonElement>('[data-fe-zoom]').forEach((button) => {
    button.addEventListener('click', () => {
      const direction = Number(button.dataset.feZoom);
      zoomByFactor(direction > 0 ? 1.05 : 1 / 1.05);
    });
  });

  splitInput.addEventListener('input', () => {
    split = Number(splitInput.value);
    applySplit();
  });

  resetBtn.addEventListener('click', resetTargets);
  copyBtn.addEventListener('click', () => void copyJson());
  saveBtn.addEventListener('click', () => void saveFrames());
  closeBtn.addEventListener('click', closeEditor);
  pill.addEventListener('click', openEditor);

  // Колесо и клавиши навигации над панелью не листают слайд под ней.
  host.addEventListener('wheel', (event) => event.stopPropagation(), { passive: true });
  host.addEventListener('keydown', (event) => {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) event.stopPropagation();
  });

  document.querySelectorAll<HTMLElement>('[data-compare-stage]').forEach(bindStage);

  const observer = new MutationObserver(() => {
    if (open) scheduleRefresh();
  });
  document.querySelectorAll<HTMLElement>('[data-case-panel]').forEach((panelEl) => {
    observer.observe(panelEl, { attributes: true, attributeFilter: ['hidden'] });
  });

  openEditor();
}
