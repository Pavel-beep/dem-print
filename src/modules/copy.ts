import { copyText, showToast } from '../utils';

export function initCopy(): void {
  const status = document.querySelector<HTMLElement>('[data-copy-status]');

  document.querySelectorAll<HTMLButtonElement>('[data-copy-number]').forEach((button) => {
    const label = button.querySelector<HTMLElement>('[data-copy-label]');
    const original = button.dataset.copyDefault ?? label?.textContent ?? 'Скопировать номер';
    let timer: number | undefined;

    button.addEventListener('click', async () => {
      const value = button.dataset.copyNumber ?? '';
      if (!value) return;
      const ok = await copyText(value);
      if (ok) {
        if (label) label.textContent = 'Номер скопирован';
        if (status) status.textContent = `Номер скопирован: ${value}`;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          if (label) label.textContent = original;
          if (status) status.textContent = '';
        }, 2400);
      } else {
        showToast(`Не получилось скопировать. Номер: ${value}`);
      }
    });
  });
}
