/**
 * Фирменный акцент DEM print. Системы выбора акцентного цвета больше нет:
 * базовый цвет зафиксирован (#0DE383), а палитра для CSS и 3D-сцены
 * вычисляется из него один раз.
 */

export const DEFAULT_ACCENT = '#0de383';

export interface AccentPalette {
  /** Основной цвет акцента. */
  base: string;
  hover: string;
  bright: string;
  ink: string;
  soft: string;
  /** RGB-строки для rgba(var(--amber-rgb), alpha). */
  rgb: string;
  brightRgb: string;
  inkRgb: string;
  /** Цвета 3D-сцены (кожух, ободок, плёнка, скотч). */
  hood: string;
  hoodTint: string;
  frame: string;
  pane: string;
  tape: string;
}

const clamp = (value: number, min = 0, max = 1): number => Math.min(max, Math.max(min, value));

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
}

function rgbToHex(r: number, g: number, b: number): string {
  const part = (v: number) =>
    Math.round(clamp(v, 0, 255))
      .toString(16)
      .padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s);
  const ln = clamp(l);
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const hp = hn / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = ln - c / 2;
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function mixHex(a: string, b: string, amount: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex(ar + (br - ar) * amount, ag + (bg - ag) * amount, ab + (bb - ab) * amount);
}

const rgbString = (hex: string): string => hexToRgb(hex).join(', ');

export function buildPalette(input: string | null | undefined): AccentPalette {
  const base = input && /^#[0-9a-fA-F]{6}$/.test(input) ? input.toLowerCase() : DEFAULT_ACCENT;
  const [r, g, b] = hexToRgb(base);
  const [h, s, l] = rgbToHsl(r, g, b);
  const hover = hslToHex(h, clamp(s * 0.98), clamp(l - 0.085));
  const bright = hslToHex(h, clamp(s + 0.02), clamp(l + 0.17));
  const ink = hslToHex(h, clamp(s * 0.92), clamp(Math.min(l * 0.55, 0.26)));
  const hood = hslToHex(h, clamp(s + 0.05), clamp(l + 0.075));
  const hoodTint = mixHex(base, '#ffffff', 0.84);
  const frame = hslToHex(h, clamp(s), clamp(l - 0.09));
  const pane = mixHex(base, '#ffffff', 0.25);
  const tape = hslToHex(h, clamp(s * 0.92), clamp(l + 0.08));
  return {
    base,
    hover,
    bright,
    ink,
    soft: `rgba(${rgbString(base)}, 0.12)`,
    rgb: rgbString(base),
    brightRgb: rgbString(bright),
    inkRgb: rgbString(ink),
    hood,
    hoodTint,
    frame,
    pane,
    tape,
  };
}

/** Единственная палитра сайта: #0DE383 и производные. */
export const ACCENT_PALETTE: AccentPalette = buildPalette(DEFAULT_ACCENT);

/** Выставляет фирменные CSS-переменные на <html>. */
export function initAccent(): AccentPalette {
  const palette = ACCENT_PALETTE;
  const root = document.documentElement;
  root.style.setProperty('--amber', palette.base);
  root.style.setProperty('--amber-hover', palette.hover);
  root.style.setProperty('--amber-bright', palette.bright);
  root.style.setProperty('--amber-ink', palette.ink);
  root.style.setProperty('--amber-soft', palette.soft);
  root.style.setProperty('--amber-rgb', palette.rgb);
  root.style.setProperty('--amber-bright-rgb', palette.brightRgb);
  root.style.setProperty('--amber-ink-rgb', palette.inkRgb);
  root.dataset.accent = palette.base.slice(1);
  return palette;
}
