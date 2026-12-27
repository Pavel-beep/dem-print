import type { SiteConfig } from '../config.ts';
import { iconUpload } from '../icons.ts';
import { esc } from './helpers.ts';

/**
 * Изометрическая схема области печати для пустого 3D-просмотра: объёмная
 * коробка с размерными подписями (Ш × Г × В) и акцентом на переднем ребре.
 */
function volumePreviewSvg(area: [number, number, number]): string {
  const [W, D, H] = area;
  const k = 0.68;
  const c = Math.cos(Math.PI / 6);
  const s = 0.5;
  // Центр основания: схема с подписями (слева «330 мм», справа «300 мм») стоит ровно по центру кадра.
  const ox = 170;
  const oy = 245;
  const r1 = (v: number): number => Math.round(v * 10) / 10;
  const p = (x: number, y: number, z: number): [number, number] => [
    r1(ox + (x - y) * c * k),
    r1(oy + ((x + y) * s - z) * k),
  ];
  const b000 = p(0, 0, 0);
  const b100 = p(W, 0, 0);
  const b010 = p(0, D, 0);
  const b110 = p(W, D, 0);
  const t000 = p(0, 0, H);
  const t100 = p(W, 0, H);
  const t010 = p(0, D, H);
  const t110 = p(W, D, H);
  const pt = (v: [number, number]): string => `${v[0]},${v[1]}`;
  const poly = (...v: [number, number][]): string => v.map(pt).join(' ');
  const text = (v: [number, number]): string => `${v[0]} ${v[1]}`;
  // Точка на ребре a→b на расстоянии len от a (для аккуратных уголков по рёбрам).
  const along = (a: [number, number], b: [number, number], len: number): [number, number] => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const d = Math.hypot(dx, dy) || 1;
    return [r1(a[0] + (dx / d) * len), r1(a[1] + (dy / d) * len)];
  };
  // Середина ребра, смещённая наружу от объёма по нормали к ребру.
  const label = (a: [number, number], b: [number, number], dist: number): [number, number] => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const d = Math.hypot(dx, dy) || 1;
    // Нормаль, направленная вниз (наружу от коробки) — знак по положительной y-составляющей.
    let nx = dy / d;
    let ny = -dx / d;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    return [r1((a[0] + b[0]) / 2 + nx * dist), r1((a[1] + b[1]) / 2 + ny * dist)];
  };
  const wAt = label(b010, b110, 34);
  const dAt = label(b110, b100, 34);
  const hX = r1(b100[0] + 14);
  const hY = r1((b100[1] + t100[1]) / 2 + 7);
  const glowCx = r1((b000[0] + b100[0] + b010[0] + b110[0]) / 4);
  const glowCy = r1((b000[1] + b100[1] + b010[1] + b110[1]) / 4 + 30);
  // Зелёные уголки ровно по рёбрам: передний нижний узел (330 × 185) и дальний верхний.
  const b110w = along(b110, b010, 18);
  const b110d = along(b110, b100, 18);
  const t000l = along(t000, t010, 16);
  const t000r = along(t000, t100, 16);
  const wLabel = `${W} мм`;
  const dLabel = `${D} мм`;
  const hLabel = `${H} мм`;
  return `
  <svg class="calc-empty__svg" viewBox="0 0 460 470" role="presentation" focusable="false" aria-hidden="true">
    <defs>
      <linearGradient id="calc-empty-top" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#0de383" stop-opacity="0.2"/>
        <stop offset="0.55" stop-color="#a9f5d3" stop-opacity="0.07"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0.03"/>
      </linearGradient>
      <linearGradient id="calc-empty-left" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.07"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0.02"/>
      </linearGradient>
      <linearGradient id="calc-empty-right" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#0de383" stop-opacity="0.11"/>
        <stop offset="1" stop-color="#0de383" stop-opacity="0.025"/>
      </linearGradient>
      <radialGradient id="calc-empty-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#0de383" stop-opacity="0.26"/>
        <stop offset="1" stop-color="#0de383" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="${glowCx}" cy="${glowCy}" rx="184" ry="62" fill="url(#calc-empty-glow)"/>
    <polygon points="${poly(t000, t100, t110, t010)}" fill="url(#calc-empty-top)"/>
    <polygon points="${poly(b010, b110, t110, t010)}" fill="url(#calc-empty-left)"/>
    <polygon points="${poly(b100, b110, t110, t100)}" fill="url(#calc-empty-right)"/>
    <g fill="none" stroke="#dff8ec" stroke-opacity="0.82" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">
      <polygon points="${poly(t000, t100, t110, t010)}"/>
      <path d="M${text(t010)} L${text(b010)} L${text(b110)} L${text(b100)} L${text(t100)}"/>
      <path d="M${text(t110)} L${text(b110)}"/>
    </g>
    <g fill="none" stroke="#dff8ec" stroke-opacity="0.32" stroke-width="1.3" stroke-dasharray="4 6" stroke-linecap="round">
      <path d="M${text(b000)} L${text(b100)} M${text(b000)} L${text(b010)} M${text(b000)} L${text(t000)}"/>
    </g>
    <g fill="none" stroke="#0de383" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M${text(b110w)} L${text(b110)} L${text(b110d)}"/>
      <path d="M${text(t000l)} L${text(t000)} L${text(t000r)}"/>
    </g>
    <circle cx="${b110[0]}" cy="${b110[1]}" r="3.2" fill="#0de383"/>
    <circle cx="${t000[0]}" cy="${t000[1]}" r="2.6" fill="#0de383"/>
    <g class="calc-empty__labels" fill="#f2fff9" font-size="16" font-weight="700" letter-spacing="0.02em" text-anchor="middle">
      <text x="${wAt[0]}" y="${wAt[1]}">${wLabel}</text>
      <text x="${dAt[0]}" y="${dAt[1]}">${dLabel}</text>
    </g>
    <text class="calc-empty__labels" x="${hX}" y="${hY}" fill="#f2fff9" font-size="16" font-weight="700" letter-spacing="0.02em" text-anchor="start">${hLabel}</text>
  </svg>`;
}

export function renderCalculator(config: SiteConfig): string {
  const maxMb = config.calculator.maxFileMb;
  const resinOptions = config.resins
    .map((r) => `<option value="${esc(r.id)}">${esc(r.shortName)}</option>`)
    .join('');

  return `
<section class="section section--main calc on-dark" id="calc" aria-labelledby="calc-title">
  <div class="container">
    <div class="calc__head" data-reveal>
      <h2 class="h2" id="calc-title">Посчитайте свою модель</h2>
      <p class="calc__lead">Загрузите файл — покажем габариты, объём и ориентировочную цену по смоле. Расчёт локальный, файл никуда не отправляется; стоимость уточним после проверки.</p>
    </div>

    <div class="calc__window" data-calc data-reveal>
      <div class="calc__body">
        <div class="calc__panel">
          <input class="visually-hidden" type="file" id="calc-file" accept=".stl,.obj,.3mf" data-calc-input tabindex="-1" aria-label="Выбрать файл модели: STL, OBJ или 3MF">
          <div class="dropzone" data-calc-drop>
            <span class="dropzone__icon" aria-hidden="true">${iconUpload(28)}</span>
            <p class="dropzone__title">Перетащите STL, OBJ или 3MF, до ${maxMb} МБ</p>
            <div class="dropzone__actions">
              <button class="btn btn--primary" type="button" data-calc-choose>Выбрать файл</button>
              <button class="btn btn--text-on-dark" type="button" data-calc-sample>Попробовать на примере</button>
            </div>
          </div>

          <div class="calc__loading" data-calc-loading hidden>
            <p class="calc__loading-title">Читаю модель…</p>
            <p class="calc__loading-sub" data-calc-loading-sub>Файл никуда не отправляется</p>
          </div>

          <div class="calc__result" data-calc-result hidden>
            <div class="calc__file">
              <div class="calc__file-info">
                <p class="calc__filename" data-calc-filename></p>
                <p class="calc__filesize" data-calc-filesize></p>
              </div>
              <button class="btn btn--ghost-sm-on-dark" type="button" data-calc-replace>Заменить файл</button>
            </div>

            <div class="calc__messages" data-calc-messages></div>

            <dl class="calc__stats">
              <div class="calc__stat">
                <dt>Размеры, мм</dt>
                <dd data-calc-dims>—</dd>
              </div>
              <div class="calc__stat">
                <dt>Объём</dt>
                <dd data-calc-volume>—</dd>
              </div>
            </dl>

            <p class="calc__fit" data-calc-fit></p>

            <div class="calc__options">
              <div class="field">
                <label class="field__label" for="calc-resin">Смола</label>
                <div class="select-wrap">
                  <select class="select" id="calc-resin" data-calc-resin>${resinOptions}</select>
                </div>
              </div>
              <div class="field field--qty">
                <span class="field__label" id="calc-qty-label">Количество</span>
                <div class="qty" role="group" aria-labelledby="calc-qty-label">
                  <button class="qty__btn" type="button" data-qty="-1" aria-label="Уменьшить количество">−</button>
                  <input class="qty__input" type="number" inputmode="numeric" min="1" max="999" step="1" value="1" data-calc-qty aria-labelledby="calc-qty-label">
                  <button class="qty__btn" type="button" data-qty="1" aria-label="Увеличить количество">+</button>
                </div>
              </div>
            </div>

            <div class="calc__price" data-calc-price-wrap>
              <p class="calc__price-label">Примерная стоимость</p>
              <p class="calc__price-value" data-calc-price aria-live="polite">—</p>
              <p class="calc__price-note" data-calc-price-note></p>
            </div>

            <div class="calc__send">
              <button class="btn btn--primary calc__send-btn" type="button" data-calc-send>Отправить расчёт</button>
              <p class="calc__send-note">Прикрепите файл в чате — ссылка на мессенджер не передаёт вложения.</p>
            </div>
          </div>

          <div class="calc__error" data-calc-error role="alert" hidden></div>
        </div>

        <div class="calc__viewer-wrap">
          <div class="calc__viewer" data-calc-viewer>
            <canvas class="calc__canvas" data-calc-canvas tabindex="0" role="img" aria-label="3D-просмотр модели. Вращайте перетаскиванием или стрелками клавиатуры."></canvas>
            <div class="calc__viewer-empty" data-calc-viewer-empty>
              <div class="calc__viewer-empty-art">${volumePreviewSvg(config.printer.area)}</div>
              <div class="calc__viewer-empty-title">Здесь появится ваша модель</div>
              <p class="calc__viewer-empty-legacy">Здесь появится ваша модель.<br>Её можно будет вращать.</p>
            </div>
            <p class="calc__viewer-hint" data-calc-viewer-hint hidden>Вращайте перетаскиванием или стрелками</p>
            <button class="calc__viewer-reset" type="button" data-calc-reset hidden>Сбросить вид</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>`;
}
