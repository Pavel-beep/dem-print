/**
 * Тема оформления сайта: тёмная (по умолчанию — контрастная, как в референсе)
 * и светлая. Переключатель «Светлая / Тёмная» живёт в левом нижнем углу,
 * выбор хранится в localStorage и применяется атрибутом data-mode на <html>.
 */

export type ColorMode = 'dark' | 'light';

export const MODES: ColorMode[] = ['dark', 'light'];
export const DEFAULT_MODE: ColorMode = 'dark';
export const MODE_STORAGE_KEY = 'demprint.mode';

export function normalizeMode(value: string | null | undefined): ColorMode {
  return value === 'light' || value === 'dark' ? value : DEFAULT_MODE;
}

export function readStoredMode(): ColorMode {
  try {
    return normalizeMode(window.localStorage?.getItem(MODE_STORAGE_KEY));
  } catch {
    return DEFAULT_MODE;
  }
}

export function getActiveMode(): ColorMode {
  return normalizeMode(document.documentElement.dataset.mode);
}

export function applyMode(mode: string, persist = true): ColorMode {
  const next = normalizeMode(mode);
  document.documentElement.dataset.mode = next;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = next === 'dark' ? '#050D0A' : '#EDE6D8';
  if (persist) {
    try {
      window.localStorage?.setItem(MODE_STORAGE_KEY, next);
    } catch {
      /* localStorage может быть недоступен */
    }
  }
  window.dispatchEvent(new CustomEvent<{ mode: ColorMode }>('modechange', { detail: { mode: next } }));
  return next;
}

export function initTheme(): ColorMode {
  return applyMode(readStoredMode(), false);
}

const SUN_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.4M12 19v2.4M4.2 4.2l1.7 1.7M18.1 18.1l1.7 1.7M2.6 12H5M19 12h2.4M4.2 19.8l1.7-1.7M18.1 5.9l1.7-1.7"/></svg>`;
const MOON_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20.2 14.6A8.4 8.4 0 0 1 9.4 3.8a8.4 8.4 0 1 0 10.8 10.8z"/></svg>`;

const BUTTONS_HTML = `
    <button type="button" class="mode-switch__btn" data-mode-set="light" aria-pressed="false" aria-label="Светлая тема" title="Светлая тема">${SUN_ICON}<span>Светлая</span></button>
    <button type="button" class="mode-switch__btn" data-mode-set="dark" aria-pressed="false" aria-label="Тёмная тема" title="Тёмная тема">${MOON_ICON}<span>Тёмная</span></button>`;

/**
 * Угловой переключатель темы «Светлая / Тёмная» (на широких экранах — слева
 * внизу, на телефоне — внутри «Меню»). На слайде контактов плашка скрыта.
 */
export function initThemeSwitcher(): void {
  if (document.querySelector('[data-mode-root]')) return;
  const root = document.createElement('div');
  root.className = 'mode-switch';
  root.dataset.modeRoot = '';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Тема оформления');
  root.innerHTML = BUTTONS_HTML;
  document.body.append(root);

  // На телефоне переключатель темы живёт в «Меню» (закреплённая плашка скрыта до 959 px).
  const menuInner = document.querySelector<HTMLElement>('.menu__inner');
  if (menuInner) {
    const wrap = document.createElement('div');
    wrap.className = 'menu__theme';
    wrap.innerHTML = `<span class="menu__theme-label">Тема</span><div class="menu__theme-switch" role="group" aria-label="Тема оформления">${BUTTONS_HTML}</div>`;
    const note = menuInner.querySelector('.menu__note');
    menuInner.insertBefore(wrap, note || null);
  }

  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mode-set]'));
  const sync = (mode: ColorMode) => {
    buttons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.modeSet === mode)));
  };
  sync(getActiveMode());
  buttons.forEach((btn) =>
    btn.addEventListener('click', () => {
      applyMode(btn.dataset.modeSet || DEFAULT_MODE, true);
    }),
  );
  window.addEventListener('modechange', (event) => {
    const mode = (event as CustomEvent<{ mode?: string }>).detail?.mode;
    if (mode) sync(normalizeMode(mode));
  });
}
