import { describe, expect, it } from 'vitest';
import { ACCENT_PALETTE, DEFAULT_ACCENT, buildPalette } from '../src/modules/accent';
import { DEFAULT_MODE, MODES, MODE_STORAGE_KEY, normalizeMode } from '../src/modules/theme';

describe('фирменный акцент #0DE383', () => {
  it('базовый цвет и производные палитры', () => {
    expect(DEFAULT_ACCENT).toBe('#0de383');
    expect(ACCENT_PALETTE.base).toBe('#0de383');
    expect(ACCENT_PALETTE.hover).toBe('#0cb86b');
    expect(ACCENT_PALETTE.bright).toBe('#50f7ac');
    expect(ACCENT_PALETTE.ink).toBe('#0c7848');
    expect(ACCENT_PALETTE.rgb).toBe('13, 227, 131');
    expect(ACCENT_PALETTE.brightRgb).toBe('80, 247, 172');
    expect(ACCENT_PALETTE.inkRgb).toBe('12, 120, 72');
  });

  it('палитра 3D-сцены: кожух, ободок, плёнка и скотч в зелёной гамме', () => {
    expect(ACCENT_PALETTE.hood).toBe('#1ef896');
    expect(ACCENT_PALETTE.hoodTint).toBe('#d8fbeb');
    expect(ACCENT_PALETTE.frame).toBe('#0bb86a');
    expect(ACCENT_PALETTE.pane).toBe('#4aeaa2');
    expect(ACCENT_PALETTE.tape).toBe('#2eea96');
  });

  it('buildPalette без аргумента возвращает фирменную палитру', () => {
    expect(buildPalette(null)).toEqual(ACCENT_PALETTE);
    expect(buildPalette('#0DE383')).toEqual(ACCENT_PALETTE);
  });
});

describe('тема оформления', () => {
  it('по умолчанию тёмная контрастная, переключается на светлую', () => {
    expect(DEFAULT_MODE).toBe('dark');
    expect(MODES).toEqual(['dark', 'light']);
    expect(MODE_STORAGE_KEY).toBe('demprint.mode');
    expect(normalizeMode('light')).toBe('light');
    expect(normalizeMode('dark')).toBe('dark');
    expect(normalizeMode('unknown')).toBe('dark');
    expect(normalizeMode(null)).toBe('dark');
  });
});
