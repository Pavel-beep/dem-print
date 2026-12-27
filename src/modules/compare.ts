import { prefersReducedMotion } from '../utils';

/** Медленное «дыхание» ползунка: 10–90 % за 7,8 с (останавливается в 10 % от края). */
const PERIOD_MS = 7800;
const CENTER = 50;
const AMP = 40;
/** После ручного движения ползунок снова начинает двигаться сам через 5 секунд. */
const RESUME_DELAY_MS = 5000;
/** Постоянная времени плавного подхвата после ручного вмешательства, с. */
const CATCHUP_TAU = 0.6;

interface CompareController {
  range: HTMLInputElement;
  stage: HTMLElement;
  panel: HTMLElement | null;
  phase: number;
  offset: number;
  offsetAt: number;
  needsCatchUp: boolean;
  manualUntil: number;
  userValue: number;
  lastShown: number;
}

export interface CompareControls {
  /** Пауза автодвижения (например, пока открыт редактор кадрирования фото). */
  setPaused: (paused: boolean) => void;
}

export function initCompares(): CompareControls {
  const compares = Array.from(document.querySelectorAll<HTMLElement>('[data-compare]'));
  if (compares.length === 0) return { setPaused: () => {} };
  const reduced = prefersReducedMotion();

  const controllers: CompareController[] = [];

  const paint = (c: CompareController, value: number): void => {
    const clamped = Math.min(100, Math.max(0, value));
    const shown = Math.round(clamped * 10) / 10;
    if (shown !== c.lastShown) {
      c.lastShown = shown;
      c.stage.style.setProperty('--pos', `${shown.toFixed(1)}%`);
      c.range.value = String(Math.round(clamped));
    }
  };

  for (const compare of compares) {
    const stage = compare.querySelector<HTMLElement>('[data-compare-stage]');
    const range = compare.querySelector<HTMLInputElement>('[data-compare-range]');
    if (!stage || !range) continue;

    const c: CompareController = {
      range,
      stage,
      panel: compare.closest<HTMLElement>('[data-case-panel]'),
      phase: 0,
      offset: 0,
      offsetAt: 0,
      needsCatchUp: false,
      manualUntil: 0,
      userValue: Number(range.value) || 50,
      lastShown: Number.NaN,
    };
    controllers.push(c);
    paint(c, Number(range.value) || 50);

    const takeManual = () => {
      const now = performance.now();
      c.userValue = Number(range.value) || 0;
      c.manualUntil = now + RESUME_DELAY_MS;
      c.needsCatchUp = true;
      c.offset = 0;
      c.lastShown = Number.NaN;
      paint(c, c.userValue);
    };

    range.addEventListener('input', takeManual);
    range.addEventListener('pointerdown', () => {
      // Пауза начинается уже при касании, чтобы автодвижение не мешало перетаскиванию.
      const now = performance.now();
      c.manualUntil = now + RESUME_DELAY_MS;
      c.needsCatchUp = true;
      c.offset = 0;
    });
  }

  if (reduced) return { setPaused: () => {} };

  const section = document.querySelector<HTMLElement>('#cases');
  let active = true;
  let paused = false;
  let raf = 0;
  let lastFrame = 0;

  const tick = (now: number) => {
    raf = 0;
    if (paused || !active || document.hidden) return;
    const dt = Math.min(64, Math.max(0, now - lastFrame));
    lastFrame = now;

    for (const c of controllers) {
      if (c.panel && c.panel.hidden) continue;
      if (now < c.manualUntil) continue;

      if (c.needsCatchUp) {
        const base = CENTER + AMP * Math.sin(c.phase);
        c.offset = c.userValue - base;
        c.offsetAt = now;
        c.needsCatchUp = false;
      }

      c.phase += (dt / 1000) * ((Math.PI * 2) / (PERIOD_MS / 1000));
      if (c.phase > Math.PI * 2) c.phase -= Math.PI * 2;
      const base = CENTER + AMP * Math.sin(c.phase);
      const elapsed = (now - c.offsetAt) / 1000;
      const value = base + (c.offset !== 0 ? c.offset * Math.exp(-elapsed / CATCHUP_TAU) : 0);
      paint(c, value);
    }

    raf = requestAnimationFrame(tick);
  };

  const start = () => {
    if (paused || raf || !active || document.hidden) return;
    lastFrame = performance.now();
    raf = requestAnimationFrame(tick);
  };

  const stop = () => {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  if (section && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        active = entries.some((entry) => entry.isIntersecting);
        if (active) start();
        else stop();
      },
      { rootMargin: '80px' },
    );
    io.observe(section);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });

  start();

  return {
    setPaused(next: boolean) {
      if (paused === next) return;
      paused = next;
      if (paused) stop();
      else start();
    },
  };
}
