import type { SiteConfig } from '../lib/config';
import { fmt, fmtTrim, telegramUrl } from '../lib/config';
import { bynHtml } from '../lib/currency';
import type { MeshAnalysis, MeshFormat } from '../lib/mesh-parse';
import type { MeshViewer } from '../three/mesh-viewer';
import type { OpenMessenger } from './messenger';
import { withBase } from '../utils';

interface LoadedModel {
  name: string;
  sizeBytes: number;
  format: MeshFormat;
  analysis: MeshAnalysis;
  scale: number;
  resinId: string;
  qty: number;
}

interface WorkerResult {
  id: number;
  ok: boolean;
  code?: string;
  result?: MeshAnalysis;
}

const formats: Record<string, string> = {
  stl: 'STL',
  obj: 'OBJ',
  '3mf': '3MF',
};

function sizeLabel(value: number, digits: number): string {
  return fmtTrim(value, digits);
}

function mlText(value: number): string {
  return `${fmtTrim(value, value < 1 ? 3 : value < 10 ? 2 : 1)} мл`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${fmtTrim(bytes / 1024, 1)} КБ`;
  return `${fmtTrim(bytes / (1024 * 1024), 2)} МБ`;
}

export function initCalculator(config: SiteConfig, openMessenger: OpenMessenger): void {
  const root = document.querySelector<HTMLElement>('[data-calc]');
  if (!root) return;

  const $ = <T extends HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;

  const drop = $<HTMLElement>('[data-calc-drop]');
  const input = $<HTMLInputElement>('[data-calc-input]');
  const openBtn = $<HTMLButtonElement>('[data-calc-choose]');
  const sampleBtn = $<HTMLButtonElement>('[data-calc-sample]');
  const loading = $<HTMLElement>('[data-calc-loading]');
  const loadingSub = $<HTMLElement>('[data-calc-loading-sub]');
  const resultEl = $<HTMLElement>('[data-calc-result]');
  const errorEl = $<HTMLElement>('[data-calc-error]');
  const fileInput = input;

  const filenameEl = $<HTMLElement>('[data-calc-filename]');
  const filesizeEl = $<HTMLElement>('[data-calc-filesize]');
  const messagesEl = $<HTMLElement>('[data-calc-messages]');
  const dimsEl = $<HTMLElement>('[data-calc-dims]');
  const volumeEl = $<HTMLElement>('[data-calc-volume]');
  const fitEl = $<HTMLElement>('[data-calc-fit]');
  const resinSelect = $<HTMLSelectElement>('[data-calc-resin]');
  const qtyInput = $<HTMLInputElement>('[data-calc-qty]');
  const priceWrap = $<HTMLElement>('[data-calc-price-wrap]');
  const priceEl = $<HTMLElement>('[data-calc-price]');
  const priceNoteEl = $<HTMLElement>('[data-calc-price-note]');
  const sendBtn = $<HTMLButtonElement>('[data-calc-send]');
  const replaceBtn = $<HTMLButtonElement>('[data-calc-replace]');

  const viewerHost = $<HTMLElement>('[data-calc-viewer]');
  const canvas = $<HTMLCanvasElement>('[data-calc-canvas]');
  const viewerEmpty = $<HTMLElement>('[data-calc-viewer-empty]');
  const viewerHint = $<HTMLElement>('[data-calc-viewer-hint]');
  const viewerReset = $<HTMLButtonElement>('[data-calc-reset]');

  const maxBytes = config.calculator.maxFileMb * 1024 * 1024;
  let model: LoadedModel | null = null;
  let busy = false;
  let viewer: MeshViewer | null = null;
  let viewerLoading: Promise<MeshViewer | null> | null = null;
  let worker: Worker | null = null;
  let requestSeq = 0;
  const pending = new Map<number, { resolve: (r: MeshAnalysis) => void; reject: (e: Error) => void }>();

  // ---------- Воркер ----------
  const ensureWorker = (): Worker => {
    if (worker) return worker;
    worker = new Worker(new URL('../workers/mesh.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<WorkerResult>) => {
      const data = event.data;
      const entry = pending.get(data.id);
      if (!entry) return;
      pending.delete(data.id);
      if (data.ok && data.result) entry.resolve(data.result);
      else entry.reject(new Error(data.code ?? 'parse'));
    };
    worker.onerror = () => {
      for (const entry of pending.values()) entry.reject(new Error('parse'));
      pending.clear();
    };
    return worker;
  };

  const parseInWorker = (buffer: ArrayBuffer, name: string): Promise<MeshAnalysis> => {
    return new Promise((resolve, reject) => {
      const id = ++requestSeq;
      pending.set(id, { resolve, reject });
      ensureWorker().postMessage({ id, name, buffer }, [buffer]);
    });
  };

  // ---------- Состояния ----------
  const setState = (state: 'idle' | 'loading' | 'result' | 'error') => {
    drop.hidden = state !== 'idle';
    loading.hidden = state !== 'loading';
    resultEl.hidden = state !== 'result';
    errorEl.hidden = state !== 'error';
  };

  const showError = (text: string, withTelegram = false) => {
    errorEl.replaceChildren();
    const p = document.createElement('p');
    p.textContent = text;
    errorEl.append(p);
    if (withTelegram) {
      const tg = telegramUrl(config, 'Здравствуйте! Хочу напечатать модель. Файл больше 50 МБ — пришлю его в чате.');
      if (tg) {
        const a = document.createElement('a');
        a.href = tg;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = 'Открыть Telegram';
        errorEl.append(a);
      }
    }
    setState('error');
  };

  // ---------- 3D-просмотр ----------
  const ensureViewer = (): Promise<MeshViewer | null> => {
    if (viewer) return Promise.resolve(viewer);
    if (viewerLoading) return viewerLoading;
    viewerLoading = import('../three/mesh-viewer')
      .then(({ MeshViewer }) => {
        try {
          viewer = new MeshViewer(canvas);
          viewer.setArea(config.printer.area);
          if (model) applyModelToViewer(model);
          return viewer;
        } catch (error) {
          console.warn('3D-просмотр недоступен:', error);
          return null;
        }
      })
      .catch((error) => {
        console.warn('3D-просмотр недоступен:', error);
        return null;
      });
    return viewerLoading;
  };

  const applyModelToViewer = (current: LoadedModel) => {
    if (!viewer) return;
    viewer.setResin(current.resinId);
    viewer.setMesh(current.analysis.vertices, current.analysis.indices, current.scale);
    viewerHost.classList.add('has-model');
    viewerEmpty.hidden = true;
    viewerHint.hidden = false;
    viewerReset.hidden = false;
  };

  // ---------- Расчёт ----------
  const scaledSize = (current: LoadedModel): [number, number, number] => {
    const s = current.scale;
    return [current.analysis.size[0] * s, current.analysis.size[1] * s, current.analysis.size[2] * s];
  };

  const fitsArea = (size: [number, number, number]): boolean => {
    const a = [...config.printer.area].sort((x, y) => y - x);
    const m = [...size].sort((x, y) => y - x);
    return m.every((v, i) => v <= a[i] + 0.005);
  };

  interface PriceInfo {
    low: number;
    high: number;
    resinMl: number;
    resinG: number;
    minApplied: boolean;
    resin: (typeof config.resins)[number];
  }

  const priceFor = (current: LoadedModel): PriceInfo | null => {
    const pricing = config.pricing;
    if (!pricing.enabled || !(pricing.resinPricePerGram > 0)) return null;
    const resin = config.resins.find((r) => r.id === current.resinId);
    if (!resin) return null;
    const s = current.scale;
    const volumeMl = (current.analysis.volumeMm3 * s * s * s) / 1000;
    // Смола считается по объёму, но тарифицируется по массе: 1 г ≈ 0,20 BYN.
    const resinMl = volumeMl * (1 + pricing.supportCoef);
    const density = pricing.resinDensity > 0 ? pricing.resinDensity : 1;
    const resinG = resinMl * density;
    const materialCost = resinG * pricing.resinPricePerGram;
    const unitPrice = pricing.startFee + materialCost;
    const rawTotal = unitPrice * current.qty;
    const total = Math.max(pricing.minOrder, rawTotal);
    const low = Math.floor(total * pricing.rangeLow);
    const high = Math.ceil(total * pricing.rangeHigh);
    return { low, high, resinMl, resinG, minApplied: rawTotal < pricing.minOrder, resin };
  };

  const updatePrice = () => {
    if (!model) return;
    const info = priceFor(model);
    if (!info) {
      priceWrap.hidden = true;
      return;
    }
    priceWrap.hidden = false;
    // Знак рубля — графический (SVG), поэтому суммы собираем как HTML.
    const cur = bynHtml();
    priceEl.innerHTML = `${fmt(info.low)}–${fmt(info.high)}${cur}`;
    const parts = [`Точную цену назовём после проверки модели.`];
    if (info.minApplied) parts.push(`Учтён минимальный заказ — ${fmt(config.pricing.minOrder)} ${cur}.`);
    priceNoteEl.innerHTML = parts.join(' ');
  };

  const addMessage = (type: 'warn' | 'info', text: string, action?: { label: string; run: () => void }) => {
    const box = document.createElement('div');
    box.className = `calc-msg${type === 'info' ? ' calc-msg--info' : ''}`;
    const p = document.createElement('p');
    p.textContent = text;
    box.append(p);
    if (action) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'calc-msg__action';
      btn.textContent = action.label;
      btn.addEventListener('click', action.run);
      box.append(document.createElement('br'), btn);
    }
    messagesEl.append(box);
  };

  const renderMessages = () => {
    if (!model) return;
    messagesEl.replaceChildren();
    const a = model.analysis;
    for (const note of a.notes) addMessage('info', note);
    const [sx, sy, sz] = scaledSize(model);
    const maxDim = Math.max(sx, sy, sz);
    if (maxDim < 5 || maxDim > 1000) {
      let action: { label: string; run: () => void } | undefined;
      if (model.scale === 1) {
        if (maxDim < 5) {
          action = {
            label: 'Это дюймы: пересчитать ×25,4',
            run: () => {
              if (!model) return;
              model.scale = 25.4;
              viewer?.setScale(model.scale);
              renderResult();
            },
          };
        } else {
          action = {
            label: 'Это микроны: пересчитать ÷1000',
            run: () => {
              if (!model) return;
              model.scale = 0.001;
              viewer?.setScale(model.scale);
              renderResult();
            },
          };
        }
      } else {
        action = {
          label: 'Вернуть исходные единицы',
          run: () => {
            if (!model) return;
            model.scale = 1;
            viewer?.setScale(1);
            renderResult();
          },
        };
      }
      addMessage('warn', 'Проверьте единицы, модель точно такого размера?', action);
    }
    if (!a.watertight) addMessage('warn', 'В модели есть разрывы, объём приблизительный.');
  };

  const renderResult = () => {
    if (!model) return;
    const a = model.analysis;
    const [sx, sy, sz] = scaledSize(model);
    filenameEl.textContent = model.name;
    filesizeEl.textContent = `${formats[model.format] ?? model.format.toUpperCase()} · ${formatBytes(model.sizeBytes)}`;
    const dimsDigits = Math.max(sx, sy, sz) < 10 ? 2 : 1;
    dimsEl.textContent = `${sizeLabel(sx, dimsDigits)} × ${sizeLabel(sy, dimsDigits)} × ${sizeLabel(sz, dimsDigits)}`;
    const volumeMl = (a.volumeMm3 * model.scale ** 3) / 1000;
    volumeEl.textContent = mlText(volumeMl);
    renderMessages();

    const area = config.printer.area;
    const hasArea = area.every((v) => v > 0);
    if (hasArea) {
      const ok = fitsArea([sx, sy, sz]);
      fitEl.hidden = false;
      fitEl.classList.toggle('is-ok', ok);
      fitEl.classList.toggle('is-bad', !ok);
      fitEl.textContent = ok
        ? 'Помещается в область печати'
        : 'Не помещается в область печати — можно разделить на части и склеить';
    } else {
      fitEl.hidden = true;
    }

    resinSelect.value = model.resinId;
    qtyInput.value = String(model.qty);
    resinSelect.disabled = config.resins.length <= 1;
    updatePrice();
  };

  const applyModelToViewerSafe = (current: LoadedModel) => {
    void ensureViewer().then((v) => {
      if (!v || model !== current) return;
      applyModelToViewer(current);
    });
  };

  // ---------- Загрузка файла ----------
  const handleFile = async (file: File) => {
    if (busy) return;
    if (file.size > maxBytes) {
      showError(`Файл больше ${fmt(config.calculator.maxFileMb)} МБ. Пришлите его в Telegram.`, true);
      return;
    }
    if (!/\.(stl|obj|3mf)$/i.test(file.name)) {
      showError('Не получилось прочитать файл. Подойдут STL, OBJ, 3MF');
      return;
    }
    busy = true;
    errorEl.hidden = true;
    setState('loading');
    loadingSub.textContent = `${file.name} · ${formatBytes(file.size)} · файл никуда не отправляется`;
    try {
      const buffer = await file.arrayBuffer();
      const analysis = await parseInWorker(buffer, file.name);
      model = {
        name: file.name,
        sizeBytes: file.size,
        format: analysis.format,
        analysis,
        scale: 1,
        resinId: model?.resinId ?? config.resins[0]?.id ?? '',
        qty: 1,
      };
      setState('result');
      renderResult();
      applyModelToViewerSafe(model);
    } catch (error) {
      console.warn('Не удалось обработать файл:', error);
      showError('Не получилось прочитать файл. Подойдут STL, OBJ, 3MF');
    } finally {
      busy = false;
    }
  };

  openBtn.addEventListener('click', () => fileInput.click());
  replaceBtn.addEventListener('click', () => fileInput.click());
  drop.addEventListener('click', (event) => {
    if (event.target === drop) fileInput.click();
  });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (file) void handleFile(file);
  });

  sampleBtn.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    setState('loading');
    loadingSub.textContent = 'Загружаю пример…';
    try {
      const response = await fetch(withBase(config.calculator.sampleUrl));
      if (!response.ok) throw new Error('sample');
      const blob = await response.blob();
      const sample = new File([blob], config.calculator.sampleName, { type: 'model/stl' });
      busy = false;
      await handleFile(sample);
    } catch (error) {
      busy = false;
      console.warn('Не удалось загрузить пример:', error);
      showError('Не получилось прочитать файл. Подойдут STL, OBJ, 3MF');
    }
  });

  // Drag & drop на всё окно расчёта.
  let dragDepth = 0;
  root.addEventListener('dragenter', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    dragDepth += 1;
    drop.classList.add('is-dragover');
  });
  root.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  root.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) drop.classList.remove('is-dragover');
  });
  root.addEventListener('drop', (event) => {
    if (!event.dataTransfer?.files?.length) return;
    event.preventDefault();
    dragDepth = 0;
    drop.classList.remove('is-dragover');
    void handleFile(event.dataTransfer.files[0]);
  });

  // ---------- Поля результата ----------
  resinSelect.addEventListener('change', () => {
    if (!model) return;
    model.resinId = resinSelect.value;
    viewer?.setResin(model.resinId);
    updatePrice();
  });

  const setQty = (value: number) => {
    if (!model) return;
    const qty = Math.min(999, Math.max(1, Math.round(Number.isFinite(value) ? value : 1)));
    model.qty = qty;
    qtyInput.value = String(qty);
    updatePrice();
  };
  qtyInput.addEventListener('change', () => setQty(Number(qtyInput.value)));
  qtyInput.addEventListener('blur', () => setQty(Number(qtyInput.value)));
  root.querySelectorAll<HTMLButtonElement>('[data-qty]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!model) return;
      setQty(model.qty + Number(btn.dataset.qty));
    });
  });

  viewerReset.addEventListener('click', () => viewer?.resetView());

  const buildSummary = (current: LoadedModel): string => {
    const [sx, sy, sz] = scaledSize(current);
    const digits = Math.max(sx, sy, sz) < 10 ? 2 : 1;
    const volumeMl = (current.analysis.volumeMm3 * current.scale ** 3) / 1000;
    const lines = [
      'Здравствуйте! Хочу напечатать модель. Файл или фото прикреплю.',
      '',
      `Расчёт с сайта ${config.brand}:`,
      `Файл: ${current.name}`,
      `Размеры: ${sizeLabel(sx, digits)} × ${sizeLabel(sy, digits)} × ${sizeLabel(sz, digits)} мм`,
      `Объём: ${mlText(volumeMl)}`,
    ];
    const resin = config.resins.find((r) => r.id === current.resinId);
    if (resin) lines.push(`Смола: ${resin.name}`);
    lines.push(`Количество: ${current.qty}`);
    const info = priceFor(current);
    if (info) {
      lines.push(`Примерная стоимость: ${fmt(info.low)}–${fmt(info.high)} ${config.pricing.currency}`);
    }
    return lines.join('\n');
  };

  sendBtn.addEventListener('click', () => {
    if (!model) return;
    openMessenger({
      text: buildSummary(model),
      title: 'Отправить расчёт',
      intro:
        'Выберите мессенджер. Текст расчёта подставится в Telegram и WhatsApp, а для Viber скопируется при нажатии.',
      note: 'Прикрепите файл в чате: ссылка на мессенджер не передаёт вложения.',
    });
  });

  setState('idle');
}
