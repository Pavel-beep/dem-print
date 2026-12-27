import type { SiteConfig } from '../lib/config';
import {
  messengerLinks,
  telegramDisplay,
  viberIsBusiness,
  viberNumberDisplay,
  whatsappNumberDisplay,
} from '../lib/config';
import { iconArrow, messengerIcon, type MessengerId } from '../lib/icons';
import { copyText } from '../utils';

export interface MessengerOptions {
  /** Текст, который подставится в Telegram и WhatsApp. Для Viber он копируется в буфер. */
  text?: string;
  title?: string;
  intro?: string;
  note?: string;
}

export type OpenMessenger = (options?: MessengerOptions) => void;

function channelMeta(id: MessengerId, config: SiteConfig): string {
  if (id === 'telegram') return telegramDisplay(config) || 'Откроется чат с готовым текстом';
  if (id === 'whatsapp') return whatsappNumberDisplay(config);
  const number = viberNumberDisplay(config);
  return viberIsBusiness(config) ? `${number} · бизнес-аккаунт` : number;
}

function channelName(id: MessengerId): string {
  return id === 'telegram' ? 'Telegram' : id === 'whatsapp' ? 'WhatsApp' : 'Viber';
}

export function initMessenger(config: SiteConfig): OpenMessenger {
  const dialog = document.querySelector<HTMLDialogElement>('[data-messenger-dialog]');
  if (!dialog) return () => undefined;

  const list = dialog.querySelector<HTMLElement>('[data-messenger-list]')!;
  const titleEl = dialog.querySelector<HTMLElement>('#messenger-title')!;
  const introEl = dialog.querySelector<HTMLElement>('[data-messenger-text]')!;
  const noteEl = dialog.querySelector<HTMLElement>('[data-messenger-note]')!;
  const closeBtn = dialog.querySelector<HTMLButtonElement>('[data-dialog-close]');

  closeBtn?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  const open: OpenMessenger = (options = {}) => {
    const text = options.text ?? config.defaultMessage;
    const custom = Boolean(options.text);

    titleEl.textContent = options.title ?? 'Куда написать';
    introEl.textContent =
      options.intro ??
      'Выберите мессенджер. Сообщение откроется с готовым текстом — останется прикрепить файл или фото.';

    const links = messengerLinks(config, text);
    list.replaceChildren();
    let hasViber = false;

    if (links.length === 0) {
      const li = document.createElement('li');
      li.className = 'dialog__text';
      li.textContent = 'Каналы связи ещё не настроены. Загляните позже.';
      list.append(li);
    }

    for (const link of links) {
      const id = link.id;
      const isViber = id === 'viber';
      if (isViber) hasViber = true;

      const li = document.createElement('li');
      const a = document.createElement('a');
      a.className = 'messenger-link';
      a.href = link.href;
      a.dataset.messenger = id;
      if (!isViber) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }

      const icon = document.createElement('span');
      icon.innerHTML = messengerIcon(id, 28);
      icon.style.display = 'inline-flex';
      a.append(icon.firstElementChild!);

      const body = document.createElement('span');
      body.className = 'messenger-link__body';
      const name = document.createElement('span');
      name.className = 'messenger-link__name';
      name.textContent = channelName(id);
      const meta = document.createElement('span');
      meta.className = 'messenger-link__meta';
      meta.textContent = isViber ? `${channelMeta(id, config)} · текст скопируется при нажатии` : channelMeta(id, config);
      body.append(name, meta);

      const arrow = document.createElement('span');
      arrow.className = 'messenger-link__arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.innerHTML = iconArrow(18);

      a.append(body, arrow);
      a.addEventListener('click', () => {
        if (isViber) {
          void copyText(text).then((ok) => {
            if (ok) {
              noteEl.textContent = 'Текст сообщения скопирован. Вставьте его в чат Viber и прикрепите файл.';
            }
          });
        } else {
          window.setTimeout(() => {
            if (dialog.open) dialog.close();
          }, 350);
        }
      });
      li.append(a);
      list.append(li);
    }

    const baseNote =
      options.note ?? 'Файл или фото прикрепите в чате: ссылка на мессенджер не передаёт вложения.';
    noteEl.textContent = hasViber
      ? `${baseNote}${custom ? ' Текст расчёта для Viber скопируется при нажатии.' : ''}`
      : baseNote;

    if (!dialog.open) dialog.showModal();
  };

  document.querySelectorAll<HTMLElement>('[data-open-messenger]').forEach((button) => {
    button.addEventListener('click', () => open());
  });

  return open;
}
