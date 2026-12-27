import { prefersReducedMotion, withBase } from '../utils';
import type { PrinterScene, PrinterState } from '../three/printer-scene';
import { ACCENT_PALETTE } from './accent';

/**
 * Тайминг автопроигрывания (непрерывный цикл без кнопок и ползунка):
 * печать → УФ-колпак открывается → модель отрывается и улетает на подиум →
 * колпак закрывается → пустая платформа опускается, модель на подиуме
 * поворачивается сначала в одну сторону, затем в другую, возвращается
 * в исходную позу → только после этого вокруг неё поднимается коробка →
 * крышка закрывается и заклеивается скотчем → коробка увозится вправо за
 * пределы сцены → новый цикл.
 * Упаковка (коробка, крышка, отъезд) ускорена в 2 раза относительно версии 0.5.
 */
export const PRINT_MS = 5800;
export const OPEN_MS = 780;
export const HOLD_MS = 140;
export const FLY_MS = 1250;
export const CLOSE_MS = 700;
export const SHOW_MS = 2100;
export const PACK_MS = 450;
export const LID_MS = 300;
export const CARRY_MS = 625;
export const OUTRO_MS = 150;
export const CYCLE_MS =
  PRINT_MS + OPEN_MS + HOLD_MS + FLY_MS + CLOSE_MS + SHOW_MS + PACK_MS + LID_MS + CARRY_MS + OUTRO_MS; // 12 295 мс
/** Амплитуда поворота модели на подиуме в каждую сторону, радианы. */
export const PARK_SPIN = 0.5;
/** Доли SHOW_MS: поворот в первую сторону → во вторую → возврат в исходную позу. */
const SPIN_FIRST = 0.34;
const SPIN_SECOND = 0.67;

const NO_PACK = { packRise: 0, packLid: 0, packMove: 0 };

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const easeInOutSine = (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));
const easeInOutCubic = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

/**
 * Поворот готовой модели на подиуме после съёма:
 * 0 → +PARK_SPIN (в одну сторону) → −PARK_SPIN (в другую) → 0 (исходная поза).
 */
export const parkSpinAt = (u: number): number => {
  const x = clamp01(u);
  if (x < SPIN_FIRST) return PARK_SPIN * easeInOutCubic(x / SPIN_FIRST);
  if (x < SPIN_SECOND) return PARK_SPIN * (1 - 2 * easeInOutCubic((x - SPIN_FIRST) / (SPIN_SECOND - SPIN_FIRST)));
  if (x < 1) return -PARK_SPIN * (1 - easeInOutCubic((x - SPIN_SECOND) / (1 - SPIN_SECOND)));
  return 0;
};

interface LoopFrame {
  state: PrinterState;
  layer: number;
}

export function computePrinterFrame(elapsed: number, total: number): LoopFrame {
  const t = ((elapsed % CYCLE_MS) + CYCLE_MS) % CYCLE_MS;
  if (t < PRINT_MS) {
    const progress = easeInOutSine(t / PRINT_MS);
    return {
      state: {
        progress,
        printVisible: true,
        parkedVisible: false,
        parkedT: 0,
        parkedOpacity: 1,
        spin: 0,
        hoodOpen: 0,
        // Ровное постоянное УФ-свечение на протяжении всей печати.
        uvOn: Math.min(1, t / 320),
        ...NO_PACK,
      },
      layer: Math.round(progress * total),
    };
  }

  let at = t - PRINT_MS;

  // 1. Колпак поднимается на задних петлях, печать уже завершена.
  if (at < OPEN_MS) {
    return {
      state: {
        progress: 1,
        printVisible: true,
        parkedVisible: false,
        parkedT: 0,
        parkedOpacity: 1,
        spin: 0,
        hoodOpen: easeInOutCubic(at / OPEN_MS),
        // Печать закончена — УФ-свечение плавно гаснет.
        uvOn: 1 - easeInOutSine(at / 380),
        ...NO_PACK,
      },
      layer: total,
    };
  }
  at -= OPEN_MS;

  // 2. Короткая пауза с открытым колпаком.
  if (at < HOLD_MS) {
    return {
      state: {
        progress: 1,
        printVisible: true,
        parkedVisible: false,
        parkedT: 0,
        parkedOpacity: 1,
        spin: 0,
        hoodOpen: 1,
        uvOn: 0,
        ...NO_PACK,
      },
      layer: total,
    };
  }
  at -= HOLD_MS;

  // 3. Только теперь модель отрывается от платформы и улетает на подиум.
  if (at < FLY_MS) {
    const u = at / FLY_MS;
    return {
      state: {
        progress: 1,
        printVisible: false,
        parkedVisible: true,
        parkedT: easeInOutCubic(u),
        parkedOpacity: 1,
        spin: 0,
        hoodOpen: 1,
        uvOn: 0,
        ...NO_PACK,
      },
      layer: total,
    };
  }
  at -= FLY_MS;

  // 4. Колпак закрывается обратно.
  if (at < CLOSE_MS) {
    const u = at / CLOSE_MS;
    return {
      state: {
        progress: 1,
        printVisible: false,
        parkedVisible: true,
        parkedT: 1,
        parkedOpacity: 1,
        spin: 0,
        hoodOpen: 1 - easeInOutCubic(u),
        uvOn: 0,
        ...NO_PACK,
      },
      layer: total,
    };
  }
  at -= CLOSE_MS;

  // 5. Пустая платформа опускается, готовая модель на подиуме качается:
  //    сначала в одну сторону, затем в другую и возвращается в исходную позу.
  if (at < SHOW_MS) {
    const u = clamp01(at / SHOW_MS);
    return {
      state: {
        progress: 1 - easeInOutCubic(u),
        printVisible: false,
        parkedVisible: true,
        parkedT: 1,
        parkedOpacity: 1,
        spin: parkSpinAt(u),
        hoodOpen: 0,
        uvOn: 0,
        ...NO_PACK,
      },
      layer: total,
    };
  }
  at -= SHOW_MS;

  // 6. Вокруг модели поднимаются стенки коробки (ускорено в 2 раза).
  if (at < PACK_MS) {
    const u = clamp01(at / PACK_MS);
    return {
      state: {
        progress: 0,
        printVisible: false,
        parkedVisible: true,
        parkedT: 1,
        parkedOpacity: 1,
        spin: 0,
        hoodOpen: 0,
        uvOn: 0,
        packRise: u,
        packLid: 0,
        packMove: 0,
      },
      layer: total,
    };
  }
  at -= PACK_MS;

  // 7. Крышка закрывается, коробка заклеивается скотчем (ускорено в 2 раза).
  if (at < LID_MS) {
    const u = clamp01(at / LID_MS);
    return {
      state: {
        progress: 0,
        printVisible: false,
        parkedVisible: true,
        parkedT: 1,
        parkedOpacity: 1,
        spin: 0,
        hoodOpen: 0,
        uvOn: 0,
        packRise: 1,
        packLid: u,
        packMove: 0,
      },
      layer: total,
    };
  }
  at -= LID_MS;

  // 8. Упакованная коробка уезжает вправо за пределы сцены (ускорено в 2 раза).
  if (at < CARRY_MS) {
    const u = clamp01(at / CARRY_MS);
    return {
      state: {
        progress: 0,
        printVisible: false,
        parkedVisible: false,
        parkedT: 1,
        parkedOpacity: 1,
        spin: 0,
        hoodOpen: 0,
        uvOn: 0,
        packRise: 1,
        packLid: 1,
        packMove: u,
      },
      layer: total,
    };
  }
  at -= CARRY_MS;

  // 9. Короткая пауза с пустой платформой перед новой печатью (коробка уже уехала).
  return {
    state: {
      progress: 0,
      printVisible: false,
      parkedVisible: false,
      parkedT: 1,
      parkedOpacity: 1,
      spin: 0,
      hoodOpen: 0,
      uvOn: 0,
      packRise: 1,
      packLid: 1,
      packMove: 1,
    },
    layer: total,
  };
}

export function initPrinter(_config: unknown): void {
  const root = document.querySelector<HTMLElement>('[data-printer]');
  if (!root) return;
  const stage = root.querySelector<HTMLElement>('[data-printer-stage]');
  const canvas = root.querySelector<HTMLCanvasElement>('[data-printer-canvas]');
  if (!stage || !canvas) return;

  const total = Number(root.dataset.layers) || 880;
  const layerMm = Number(root.dataset.layerMm) || 0.05;
  const reduced = prefersReducedMotion();

  let scene: PrinterScene | null = null;
  let currentLayer = -1;
  let loopStart = 0;
  let holding = false;
  let holdAt = 0;
  let raf = 0;
  let inView = true;

  /* ---------- Текущий слой (только для служебных скриптов, без текста на странице) ---------- */

  const showLayer = (layer: number) => {
    if (layer === currentLayer) return;
    currentLayer = layer;
    root.dataset.layer = String(layer);
  };

  /* ---------- Статичный кадр (prefers-reduced-motion) ---------- */

  const applyManual = (layer: number) => {
    if (!scene) return;
    const clamped = Math.min(total, Math.max(0, Math.round(layer)));
    const progress = total > 0 ? clamped / total : 0;
    showLayer(clamped);
    scene.applyState({
      progress,
      printVisible: true,
      parkedVisible: false,
      parkedT: 0,
      parkedOpacity: 1,
      spin: 0,
      hoodOpen: 0,
      uvOn: 1,
      ...NO_PACK,
    });
  };

  const stopTick = () => {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  const tick = (now: number) => {
    raf = 0;
    if (holding || !scene) return;
    const frame = computePrinterFrame(now - loopStart, total);
    scene.applyState(frame.state);
    showLayer(frame.layer);
    raf = requestAnimationFrame(tick);
  };

  const startTick = () => {
    if (raf || holding || !scene || !inView || document.hidden || reduced) return;
    raf = requestAnimationFrame(tick);
  };

  const holdClock = () => {
    if (holding) return;
    holding = true;
    holdAt = performance.now();
    stopTick();
  };

  const releaseClock = () => {
    if (!holding) return;
    holding = false;
    loopStart += performance.now() - holdAt;
  };

  // Единая точка синхронизации: анимация идёт только когда сцена загружена,
  // слайд виден, вкладка активна и не включён reduced-motion. Пауза и
  // возобновление не зависят от порядка событий (уход со слайда, смена
  // вкладки, возврат назад) — раньше при уходе до загрузки сцены или при
  // переключении вкладки вне экрана цикл мог не запуститься снова.
  const syncPlayback = () => {
    if (reduced || !scene) return;
    if (inView && !document.hidden) {
      releaseClock();
      startTick();
    } else {
      holdClock();
      stopTick();
    }
  };

  document.addEventListener('visibilitychange', () => {
    syncPlayback();
  });

  if ('IntersectionObserver' in window) {
    const viewObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (visible === inView) return;
        inView = visible;
        syncPlayback();
      },
      { threshold: 0.04 },
    );
    viewObserver.observe(stage);
  }

  /* ---------- Запуск сцены ---------- */

  // На телефонах (и при экономии трафика) тяжёлую 3D-сцену не запускаем:
  // остаётся лёгкий постер, а Three.js, RoomEnvironment и GLB не скачиваются.
  // Для принудительного запуска на телефоне можно добавить ?3d=1 к адресу.
  const saveData = Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
  const lite = !new URLSearchParams(window.location.search).has('3d') &&
    (window.matchMedia('(max-width: 899px)').matches || saveData);
  if (lite) {
    root.dataset.render = 'poster';
    return;
  }

  const start = () => {
    if (!('WebGLRenderingContext' in window)) return;
    import('../three/printer-scene')
      .then(({ PrinterScene }) => {
        scene = new PrinterScene({
          canvas,
          totalLayers: total,
          layerHeightMm: layerMm,
          modelHeightMm: Number(root.dataset.heightMm) || 60,
          reducedMotion: reduced,
          modelUrl: withBase(root.dataset.model || ''),
          modelYaw: ((Number(root.dataset.modelYaw) || 0) * Math.PI) / 180,
          accent: ACCENT_PALETTE,
        });
        root.classList.add('is-live');

        if (reduced) {
          applyManual(Math.round(total * 0.7));
          return;
        }

        // Непрерывный цикл с первого кадра; если пользователь уже ушёл с
        // первого экрана или свернул вкладку — syncPlayback поставит паузу.
        holding = false;
        loopStart = performance.now();
        currentLayer = -1;
        const frame = computePrinterFrame(0, total);
        scene.applyState(frame.state);
        showLayer(frame.layer);
        syncPlayback();
      })
      .catch((error) => {
        console.warn('3D-симуляция недоступна, остаётся постер:', error);
      });
  };

  // Сначала постер и основной контент, затем 3D — после load, в простое.
  let started = false;
  let loaded = document.readyState === 'complete';
  let visible = false;

  const maybeStart = () => {
    if (started || !loaded || !visible) return;
    started = true;
    const idle = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void;
    };
    if (idle.requestIdleCallback) idle.requestIdleCallback(start, { timeout: 1200 });
    else window.setTimeout(start, 160);
  };

  if (!loaded) {
    window.addEventListener(
      'load',
      () => {
        loaded = true;
        maybeStart();
      },
      { once: true },
    );
  }

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io.disconnect();
          visible = true;
          maybeStart();
        }
      },
      { rootMargin: '200px' },
    );
    io.observe(root);
  } else {
    visible = true;
    maybeStart();
  }
}
