import { kufarPath, telegramPath, viberPath, whatsappPath } from './icon-paths.ts';

export type MessengerId = 'telegram' | 'whatsapp' | 'viber';

const labels: Record<MessengerId, string> = {
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  viber: 'Viber',
};

export function messengerIcon(id: MessengerId, size = 22): string {
  const path = id === 'telegram' ? telegramPath : id === 'whatsapp' ? whatsappPath : viberPath;
  return (
    `<svg class="icon icon--${id}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">` +
    `<path fill="currentColor" d="${path}"/></svg>`
  );
}

export function messengerLabel(id: MessengerId): string {
  return labels[id];
}

export function kufarIcon(size = 26): string {
  return (
    `<svg class="icon icon--kufar" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true" focusable="false">` +
    `<path fill="currentColor" fill-rule="evenodd" clip-rule="evenodd" d="${kufarPath}"/></svg>`
  );
}

export function brandMark(size = 28): string {
  return (
    `<svg class="logo__mark" width="${size}" height="${size}" viewBox="0 0 28 28" aria-hidden="true" focusable="false">` +
    `<path d="M14 3.2 23.8 8.6v10.8L14 24.8 4.2 19.4V8.6L14 3.2Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>` +
    `<path d="M4.2 8.6 14 14.2l9.8-5.6M14 14.2v10.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>` +
    `<path d="M14 3.2 23.8 8.6 14 14.2 4.2 8.6 14 3.2Z" fill="var(--amber)"/>` +
    `</svg>`
  );
}

export function iconCopy(size = 18): string {
  return (
    `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">` +
    `<rect x="9" y="9" width="11" height="11" rx="1.5"/><path d="M5 15V5.5A1.5 1.5 0 0 1 6.5 4H15"/></svg>`
  );
}

export function iconArrow(size = 18): string {
  return (
    `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">` +
    `<path d="M5 12h14M13 6l6 6-6 6"/></svg>`
  );
}

export function iconClose(size = 20): string {
  return (
    `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false">` +
    `<path d="M6 6l12 12M18 6L6 18"/></svg>`
  );
}

export function iconUpload(size = 24): string {
  return (
    `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">` +
    `<path d="M12 16V4M7 9l5-5 5 5M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16"/></svg>`
  );
}

export function iconDownload(size = 18): string {
  return (
    `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">` +
    `<path d="M12 4v12M7 11l5 5 5-5M4 19h16"/></svg>`
  );
}

/** Простые иконки для вкладок «Нет файла? Не проблема!»: предмет, фото, идея. */
export function caseTabIcon(id: string, size = 18): string {
  const open =
    `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">`;
  if (id === 'photo') {
    return (
      open +
      `<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M4.2 16.8l5-4.4 3.7 3.2 2.7-2.2 4.2 3.6"/></svg>`
    );
  }
  if (id === 'idea') {
    return (
      open +
      `<path d="M9.4 18h5.2M10.2 21h3.6"/><path d="M8.4 14.8a6 6 0 1 1 7.2 0c-.9.7-1.4 1.4-1.4 2.2h-4.4c0-.8-.5-1.5-1.4-2.2z"/></svg>`
    );
  }
  return (
    open +
    `<path d="M12 3l8 4.4v9.2L12 21l-8-4.4V7.4L12 3z"/><path d="M4 7.4l8 4.4 8-4.4M12 11.8V21"/></svg>`
  );
}

export function iconExternal(size = 18): string {
  return (
    `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">` +
    `<path d="M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/></svg>`
  );
}

export function iconPin(size = 16): string {
  return (
    `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">` +
    `<path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.6"/></svg>`
  );
}
