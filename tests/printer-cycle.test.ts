import { describe, expect, it } from 'vitest';
import {
  CARRY_MS,
  CLOSE_MS,
  CYCLE_MS,
  FLY_MS,
  HOLD_MS,
  LID_MS,
  OPEN_MS,
  OUTRO_MS,
  PACK_MS,
  PARK_SPIN,
  PRINT_MS,
  SHOW_MS,
  computePrinterFrame,
  parkSpinAt,
} from '../src/modules/printer';

const SHOW_START = PRINT_MS + OPEN_MS + HOLD_MS + FLY_MS + CLOSE_MS;
const PACK_START = SHOW_START + SHOW_MS;
const LID_START = PACK_START + PACK_MS;
const CARRY_START = LID_START + LID_MS;

describe('анимация принтера: поворот модели на подиуме', () => {
  it('после съёма модель поворачивается в одну сторону, затем в другую и возвращается в исходную позу', () => {
    expect(parkSpinAt(0)).toBe(0);
    expect(parkSpinAt(0.34)).toBeCloseTo(PARK_SPIN, 9);
    expect(parkSpinAt(0.67)).toBeCloseTo(-PARK_SPIN, 9);
    expect(parkSpinAt(1)).toBe(0);

    // Первый участок — только в плюс, второй — только в минус, третий — обратно к нулю.
    let prev = 0;
    for (let i = 1; i <= 200; i++) {
      const v = parkSpinAt((0.34 * i) / 200);
      expect(v).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = v;
    }
    prev = PARK_SPIN;
    for (let i = 1; i <= 200; i++) {
      const v = parkSpinAt(0.34 + (0.33 * i) / 200);
      expect(v).toBeLessThanOrEqual(prev + 1e-12);
      prev = v;
    }
    prev = -PARK_SPIN;
    for (let i = 1; i <= 200; i++) {
      const v = parkSpinAt(0.67 + (0.33 * i) / 200);
      expect(v).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = v;
    }
    for (let i = 0; i <= 100; i++) {
      expect(Math.abs(parkSpinAt(i / 100))).toBeLessThanOrEqual(PARK_SPIN + 1e-12);
    }
    expect(parkSpinAt(-1)).toBe(0);
    expect(parkSpinAt(2)).toBe(0);
  });

  it('в кадрах автопроигрывания: сначала +PARK_SPIN, потом −PARK_SPIN, к упаковке — 0', () => {
    const plus = computePrinterFrame(SHOW_START + SHOW_MS * 0.34, 880).state;
    const minus = computePrinterFrame(SHOW_START + SHOW_MS * 0.67, 880).state;
    expect(plus.parkedVisible).toBe(true);
    expect(plus.parkedT).toBe(1);
    expect(plus.spin).toBeCloseTo(PARK_SPIN, 6);
    expect(plus.packRise).toBe(0);
    expect(plus.packLid).toBe(0);
    expect(minus.spin).toBeCloseTo(-PARK_SPIN, 6);
    expect(minus.packRise).toBe(0);
    expect(minus.packLid).toBe(0);

    // К концу показа модель уже вернулась в исходную позу.
    const beforePack = computePrinterFrame(PACK_START - 1, 880).state;
    expect(Math.abs(beforePack.spin)).toBeLessThan(0.01);
    expect(beforePack.packRise).toBe(0);

    // Упаковка начинается только после возврата, и во всех её фазах модель не вращается.
    const packStart = computePrinterFrame(PACK_START + 1, 880).state;
    expect(packStart.spin).toBe(0);
    expect(packStart.packRise).toBeGreaterThan(0);
    expect(packStart.packRise).toBeLessThan(0.05);
    expect(packStart.parkedVisible).toBe(true);

    const packMid = computePrinterFrame(PACK_START + PACK_MS * 0.5, 880).state;
    expect(packMid.spin).toBe(0);
    expect(packMid.packRise).toBeCloseTo(0.5, 6);
    expect(packMid.packLid).toBe(0);

    const lidMid = computePrinterFrame(LID_START + LID_MS * 0.5, 880).state;
    expect(lidMid.spin).toBe(0);
    expect(lidMid.packRise).toBe(1);
    expect(lidMid.packLid).toBeCloseTo(0.5, 6);
    expect(lidMid.packMove).toBe(0);

    const carryMid = computePrinterFrame(CARRY_START + CARRY_MS * 0.5, 880).state;
    expect(carryMid.spin).toBe(0);
    expect(carryMid.packRise).toBe(1);
    expect(carryMid.packLid).toBe(1);
    expect(carryMid.packMove).toBeCloseTo(0.5, 6);
    expect(carryMid.parkedVisible).toBe(false);
  });

  it('цикл замкнут: сумма этапов равна CYCLE_MS, новый цикл начинается с печати', () => {
    expect(CYCLE_MS).toBe(PRINT_MS + OPEN_MS + HOLD_MS + FLY_MS + CLOSE_MS + SHOW_MS + PACK_MS + LID_MS + CARRY_MS + OUTRO_MS);
    expect(CYCLE_MS).toBe(12295);
    const wrapped = computePrinterFrame(CYCLE_MS * 3 + 500, 880);
    const direct = computePrinterFrame(500, 880);
    expect(wrapped.state.progress).toBeCloseTo(direct.state.progress, 9);
    expect(wrapped.state.printVisible).toBe(true);
    expect(wrapped.layer).toBe(direct.layer);
  });
});
