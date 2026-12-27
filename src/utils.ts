let toastTimer: number | undefined;

export function showToast(message: string): void {
  const el = document.querySelector<HTMLElement>('[data-toast]');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('is-visible'), 2800);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // переходим к запасному способу
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '0';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Русские формы множественного числа: plural(2, ['слой', 'слоя', 'слоёв']) → 'слоя'. */
export function plural(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last > 1 && last < 5) return forms[1];
  if (last === 1) return forms[0];
  return forms[2];
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Добавляет базовый путь сборки Vite (import.meta.env.BASE_URL) к корневой ссылке
 * на файл из public/. Нужно для GitHub Pages, где сайт живёт в подпапке /dem-print/.
 */
export function withBase(path: string): string {
  if (!path || /^(https?:|data:|blob:|#)/i.test(path)) return path;
  const base = import.meta.env.BASE_URL || '/';
  if (base === '/' || base === './') return path.startsWith('/') ? path : `/${path}`;
  if (path.startsWith(base)) return path;
  return `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}
