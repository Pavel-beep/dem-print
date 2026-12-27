/**
 * Официальный графический знак белорусского рубля Национального банка
 * (https://www.nbrb.by/coinsbanknotes/byn-ico/nbrb-font): иконочный шрифт
 * public/fonts/nbrb.woff2, глиф U+E901. В CSS — @font-face "nbrb" и класс
 * .nbrb-icon; знак наследует цвет и размер окружающего текста.
 */
export const BYN_GLYPH = '\uE901';

/** Знак рубля для вставки в HTML (например, сразу после суммы). */
export function bynHtml(): string {
  return `<i class="nbrb-icon byn-sign" role="img" aria-label="белорусский рубль">${BYN_GLYPH}</i>`;
}

/** Заменяет «BYN» в готовом экранированном HTML на официальный знак рубля. */
export function replaceByn(html: string): string {
  return html.replace(/\s?BYN\b/g, () => bynHtml());
}
