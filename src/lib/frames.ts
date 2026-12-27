/**
 * Кадрирование фото внутри окна «было / стало»: масштаб и сдвиг.
 * Значения хранятся в src/case-frames.json и правятся в редакторе (?frames=1).
 */
export interface PhotoFrame {
  /** Масштаб: 1 — фото точно заполняет окно, больше 1 — приближено. */
  scale: number;
  /** Сдвиг по горизонтали, % ширины окна. */
  x: number;
  /** Сдвиг по вертикали, % высоты окна. */
  y: number;
}

export type FrameCaseId = 'item' | 'photo' | 'idea';
export type FrameLayer = 'before' | 'after';
export type CaseFrameSet = Partial<Record<FrameLayer, PhotoFrame>>;
export type CaseFrames = Partial<Record<FrameCaseId, CaseFrameSet>>;

export const FRAME_MIN_SCALE = 1;
export const FRAME_MAX_SCALE = 3;
export const DEFAULT_FRAME: PhotoFrame = { scale: 1, x: 0, y: 0 };

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const round = (value: number, digits: number): number => {
  const k = 10 ** digits;
  const rounded = Math.round(value * k) / k;
  return rounded === 0 ? 0 : rounded;
};

/** Наибольший сдвиг в процентах при данном масштабе: фото не открывает пустых полей. */
export function framePanLimit(scale: number): number {
  return round(Math.max(0, (scale - 1) * 50), 2);
}

/** Приводит кадр к допустимым значениям: масштаб 1–3, сдвиг — в пределах перекрытия. */
export function normalizeFrame(frame?: Partial<PhotoFrame> | null): PhotoFrame {
  const rawScale = Number(frame?.scale);
  const scaleValue = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : FRAME_MIN_SCALE;
  const scale = round(clamp(scaleValue, FRAME_MIN_SCALE, FRAME_MAX_SCALE), 2);
  const limit = framePanLimit(scale);
  const offset = (value: unknown): number => {
    const n = Number(value);
    return round(clamp(Number.isFinite(n) ? n : 0, -limit, limit), 1);
  };
  return { scale, x: offset(frame?.x), y: offset(frame?.y) };
}

/** Сдвигает кадр на dx / dy процентов окна (с ограничением по краям). */
export function panFrame(frame: PhotoFrame | undefined, dx: number, dy: number): PhotoFrame {
  const base = normalizeFrame(frame);
  return normalizeFrame({ scale: base.scale, x: base.x + dx, y: base.y + dy });
}

/** Меняет масштаб кадра; при уменьшении сдвиг поджимается, чтобы не было пустых полей. */
export function zoomFrame(frame: PhotoFrame | undefined, nextScale: number): PhotoFrame {
  const base = normalizeFrame(frame);
  return normalizeFrame({ scale: nextScale, x: base.x, y: base.y });
}

/**
 * Общий сдвиг для нескольких кадров (режим «Вместе»): возвращает максимально
 * допустимые dx / dy, чтобы ни одно фото не открыло пустых полей.
 */
export function clampPanDelta(frames: readonly PhotoFrame[], dx: number, dy: number): { dx: number; dy: number } {
  const axis = (get: (frame: PhotoFrame) => number, delta: number): number => {
    let lo = -Infinity;
    let hi = Infinity;
    for (const frame of frames) {
      const limit = framePanLimit(frame.scale);
      const value = get(frame);
      lo = Math.max(lo, -limit - value);
      hi = Math.min(hi, limit - value);
    }
    if (!Number.isFinite(delta)) return 0;
    return lo <= hi ? round(clamp(delta, lo, hi), 1) : 0;
  };
  return { dx: axis((f) => f.x, dx), dy: axis((f) => f.y, dy) };
}

/**
 * Общий множитель масштаба для нескольких кадров (режим «Вместе»):
 * сохраняет соотношение размеров фото и не выпускает масштаб за 1–3.
 */
export function clampZoomFactor(frames: readonly PhotoFrame[], factor: number): number {
  if (!Number.isFinite(factor) || factor <= 0) return 1;
  let lo = 0;
  let hi = Infinity;
  for (const frame of frames) {
    const scale = normalizeFrame(frame).scale;
    lo = Math.max(lo, FRAME_MIN_SCALE / scale);
    hi = Math.min(hi, FRAME_MAX_SCALE / scale);
  }
  if (lo > hi) return 1;
  return clamp(factor, lo, hi);
}

/** CSS-переменные кадра для инлайн-стиля изображения. */
export function frameStyleVars(frame?: Partial<PhotoFrame> | null): string {
  const f = normalizeFrame(frame);
  return `--fx:${f.x}%;--fy:${f.y}%;--fs:${f.scale}`;
}

/** Проверяет и нормализует данные из src/case-frames.json (или из редактора). */
export function normalizeCaseFrames(raw: unknown): CaseFrames {
  const out: CaseFrames = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of ['item', 'photo', 'idea'] as FrameCaseId[]) {
    const entry = (raw as Record<string, unknown>)[id];
    if (!entry || typeof entry !== 'object') continue;
    const set: CaseFrameSet = {};
    for (const layer of ['before', 'after'] as FrameLayer[]) {
      const frame = (entry as Record<string, unknown>)[layer];
      if (frame && typeof frame === 'object') {
        const normalized = normalizeFrame(frame as Partial<PhotoFrame>);
        set[layer] = normalized;
      }
    }
    if (set.before || set.after) out[id] = set;
  }
  return out;
}
