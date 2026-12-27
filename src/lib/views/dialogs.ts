import { iconClose } from '../icons.ts';

export function renderMobileCta(): string {
  return `
<div class="mobile-cta" data-mobile-cta>
  <div class="container mobile-cta__inner">
    <button class="btn btn--primary mobile-cta__btn" type="button" data-open-messenger>Написать</button>
  </div>
</div>`;
}

export function renderDialogs(): string {
  return `
<dialog class="dialog messenger-dialog" id="messenger-dialog" aria-labelledby="messenger-title" data-messenger-dialog>
  <div class="dialog__head">
    <h2 class="dialog__title" id="messenger-title">Куда написать</h2>
    <button class="icon-btn" type="button" data-dialog-close aria-label="Закрыть">${iconClose(22)}</button>
  </div>
  <p class="dialog__text" data-messenger-text>Выберите мессенджер. Сообщение откроется с готовым текстом — останется прикрепить файл или фото.</p>
  <ul class="messenger-list" data-messenger-list></ul>
  <p class="dialog__note" data-messenger-note>Файл или фото прикрепите в чате: ссылка на мессенджер не передаёт вложения.</p>
</dialog>

<div class="toast" data-toast role="status" aria-live="polite"></div>`;
}
