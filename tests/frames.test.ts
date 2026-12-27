import { describe, expect, it } from 'vitest';
import framesJson from '../src/case-frames.json';
import {
  DEFAULT_FRAME,
  clampPanDelta,
  clampZoomFactor,
  framePanLimit,
  frameStyleVars,
  normalizeCaseFrames,
  normalizeFrame,
  panFrame,
  zoomFrame,
} from '../src/lib/frames';

describe('кадрирование фото: масштаб и сдвиг', () => {
  it('по умолчанию фото вписано в окно без сдвига', () => {
    expect(normalizeFrame()).toEqual(DEFAULT_FRAME);
    expect(normalizeFrame(null)).toEqual(DEFAULT_FRAME);
    expect(normalizeFrame({ scale: 1, x: 12, y: -8 })).toEqual({ scale: 1, x: 0, y: 0 });
    expect(framePanLimit(1)).toBe(0);
  });

  it('масштаб ограничен 1–3, сдвиг не выходит за перекрытие', () => {
    expect(normalizeFrame({ scale: 0.4, x: 0, y: 0 }).scale).toBe(1);
    expect(normalizeFrame({ scale: 5, x: 0, y: 0 }).scale).toBe(3);
    expect(normalizeFrame({ scale: 2, x: 999, y: -999 })).toEqual({ scale: 2, x: 50, y: -50 });
    expect(normalizeFrame({ scale: 1.5, x: 40, y: 40 })).toEqual({ scale: 1.5, x: 25, y: 25 });
    expect(normalizeFrame({ scale: Number.NaN, x: Number.NaN, y: undefined })).toEqual(DEFAULT_FRAME);
  });

  it('panFrame двигает кадр и упирается в край окна', () => {
    expect(panFrame({ scale: 2, x: 0, y: 0 }, 10, -5)).toEqual({ scale: 2, x: 10, y: -5 });
    expect(panFrame({ scale: 2, x: 45, y: 0 }, 20, 0)).toEqual({ scale: 2, x: 50, y: 0 });
    expect(panFrame({ scale: 2, x: 0, y: 48 }, 0, 10)).toEqual({ scale: 2, x: 0, y: 50 });
    expect(panFrame({ scale: 1, x: 0, y: 0 }, 10, 10)).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it('zoomFrame меняет масштаб, а при уменьшении поджимает сдвиг', () => {
    expect(zoomFrame({ scale: 2, x: 40, y: -30 }, 2.5)).toEqual({ scale: 2.5, x: 40, y: -30 });
    expect(zoomFrame({ scale: 2, x: 50, y: 50 }, 1.5)).toEqual({ scale: 1.5, x: 25, y: 25 });
    expect(zoomFrame({ scale: 2, x: 30, y: 0 }, 0.5)).toEqual({ scale: 1, x: 0, y: 0 });
    expect(zoomFrame({ scale: 2, x: 0, y: 0 }, 10)).toEqual({ scale: 3, x: 0, y: 0 });
  });

  it('общий сдвиг «Вместе» сохраняет взаимное положение пары', () => {
    const pair = [
      { scale: 1.4, x: 5, y: -2 },
      { scale: 2.2, x: -10, y: 4 },
    ];
    const delta = clampPanDelta(pair, 100, -100);
    expect(delta).toEqual({ dx: 15, dy: -18 });
    expect(clampPanDelta(pair, 3, -1)).toEqual({ dx: 3, dy: -1 });
    // Если одно фото не приближено (масштаб 1), сдвигать вместе нечего.
    expect(clampPanDelta([{ scale: 1, x: 0, y: 0 }, { scale: 2, x: 0, y: 0 }], 10, 10)).toEqual({ dx: 0, dy: 0 });
  });

  it('общий масштаб «Вместе» сохраняет соотношение размеров и границы 1–3', () => {
    const pair = [
      { scale: 1.2, x: 0, y: 0 },
      { scale: 1.5, x: 0, y: 0 },
    ];
    expect(clampZoomFactor(pair, 2)).toBe(2);
    expect(clampZoomFactor(pair, 0.1)).toBeCloseTo(1 / 1.2, 5);
    expect(clampZoomFactor(pair, 10)).toBeCloseTo(2, 5);
    expect(clampZoomFactor([{ scale: 1, x: 0, y: 0 }], 0.5)).toBe(1);
    expect(clampZoomFactor(pair, Number.NaN)).toBe(1);
  });

  it('frameStyleVars отдаёт CSS-переменные, а normalizeCaseFrames чистит JSON', () => {
    expect(frameStyleVars({ scale: 1.25, x: -3.5, y: 4 })).toBe('--fx:-3.5%;--fy:4%;--fs:1.25');
    expect(frameStyleVars()).toBe('--fx:0%;--fy:0%;--fs:1');
    const parsed = normalizeCaseFrames({
      photo: { before: { scale: 1.3, x: 4, y: -2 }, after: { scale: 99, x: -80, y: 80 } },
      item: { before: 'bad', after: { scale: 2, x: 10, y: 10 } },
      unknown: { before: { scale: 2, x: 0, y: 0 } },
    });
    expect(parsed).toEqual({
      photo: { before: { scale: 1.3, x: 4, y: -2 }, after: { scale: 3, x: -80, y: 80 } },
      item: { after: { scale: 2, x: 10, y: 10 } },
    });
    expect(normalizeCaseFrames('nope')).toEqual({});
    const fileFrames = normalizeCaseFrames(framesJson);
    expect(fileFrames.photo?.before?.scale).toBeGreaterThanOrEqual(1);
    expect(fileFrames.photo?.after?.scale).toBeGreaterThanOrEqual(1);
    expect(fileFrames.item?.before?.scale).toBeGreaterThanOrEqual(1);
  });
});
