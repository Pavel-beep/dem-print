export interface Resin {
  id: string;
  name: string;
  shortName: string;
}

export interface SiteConfig {
  demo: boolean;
  brand: string;
  city: string;
  /** Название города в предложном падеже: «в Витебске». */
  cityIn: string;
  siteUrl: string;
  defaultMessage: string;
  responseHours: string;
  contacts: {
    telegram: string;
    whatsapp: string;
    viber: string;
    viberBusiness: string;
    kufar: { url: string; title: string };
    phoneDisplay: string;
    /** Контактное лицо мастерской (необязательно). */
    person?: string;
    /** Адрес мастерской и параметры интерактивной карты (OpenStreetMap). */
    address?: {
      display: string;
      street?: string;
      postalCode?: string;
      /** Путь к локальной карте OpenStreetMap (тайлы вокруг мастерской) и ссылка «Маршрут». */
      mapImage?: string;
      mapLink?: string;
    };
  };
  printer: {
    /** Модель принтера — выводится в интерфейсе и SEO-описании. */
    model: string;
    /** Область печати [X, Y, Z] в мм: Phrozen Sonic Mega 8K S — 330 × 185 × 300. */
    area: [number, number, number];
    /** Разрешение по XY в микрометрах: 50 мкм = 0,05 мм (на сайте показывается в мм). */
    xyUm: number;
    /** Паспортный диапазон толщины слоя принтера, мм. */
    layerRangeMm: [number, number];
    layers: number[];
    hero: {
      heightMm: number;
      layerMm: number;
      layers: number;
      /** Необязательно: путь к вашей GLB-модели (до 2 МБ). Пусто — демо-фигурка. */
      modelUrl: string;
      /**
       * Необязательно: доворот готовой модели вокруг Y при перелёте на подиум,
       * градусы. 180 — для моделей с рельефом в −Z (к зрителю во время печати).
       */
      modelYawDeg?: number;
    };
  };
  pricing: {
    enabled: boolean;
    currency: string;
    startFee: number;
    minOrder: number;
    supportCoef: number;
    /** Цена смолы за 1 грамм, BYN. */
    resinPricePerGram: number;
    /** Плотность смолы, г/мл (объём в мл переводится в граммы). */
    resinDensity: number;
    rangeLow: number;
    rangeHigh: number;
  };
  resins: Resin[];
  order: {
    responseTime: string;
    days: string;
    pickup: string;
    delivery: string;
  };
  cases: {
    revisions: string;
  };
  faq: { q: string; a: string }[];
  calculator: {
    sampleUrl: string;
    sampleName: string;
    maxFileMb: number;
  };
  blocks: {
    calculator: boolean;
    works: boolean;
    cases: boolean;
  };
}

const nf = new Intl.NumberFormat('ru-RU');

/** Целое или дробное число в русской записи: 1 200, 24,0. */
export function fmt(value: number, digits = 0): string {
  if (digits === 0) return nf.format(Math.round(value));
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** Число без лишних нулей: 12,4 → «12,4», 12 → «12». */
export function fmtTrim(value: number, maxDigits = 1): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: maxDigits }).format(value);
}

export function areaLabel(config: SiteConfig): string {
  const [x, y, z] = config.printer.area;
  return `${nf.format(x)} × ${nf.format(y)} × ${nf.format(z)} мм`;
}

export function xyResolutionLabel(config: SiteConfig): string {
  return config.printer.xyUm > 0 ? `${fmt(config.printer.xyUm / 1000, 2)} мм` : '';
}

export function printerModelLabel(config: SiteConfig): string {
  return config.printer.model || 'Фотополимерный принтер';
}

export function layersRangeLabel(config: SiteConfig): string {
  const layers = [...config.printer.layers].sort((a, b) => a - b);
  const fmtLayer = (v: number) => fmt(v, 2);
  if (layers.length === 1) return `${fmtLayer(layers[0])} мм`;
  return `${fmtLayer(layers[0])}–${fmtLayer(layers[layers.length - 1])} мм`;
}

export function interpolate(template: string, config: SiteConfig, extra: Record<string, string> = {}): string {
  const vars: Record<string, string> = {
    brand: config.brand,
    city: config.city,
    minOrder: fmt(config.pricing.minOrder),
    currency: config.pricing.currency,
    area: areaLabel(config),
    responseTime: config.order.responseTime,
    days: config.order.days,
    pickup: config.order.pickup,
    delivery: config.order.delivery,
    revisions: config.cases.revisions,
    phone: config.contacts.phoneDisplay,
    ...extra,
  };
  return template.replace(/\{(\w+)\}/g, (m, key: string) => (key in vars ? vars[key] : m));
}

function digitsOnly(value: string): string {
  return value.replace(/\D+/g, '');
}

function normalizeUrl(url: string): string {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

export function telegramUrl(config: SiteConfig, text?: string): string | null {
  const user = config.contacts.telegram.trim().replace(/^@/, '');
  if (!user) return null;
  const msg = text ?? config.defaultMessage;
  return `https://t.me/${encodeURIComponent(user)}?text=${encodeURIComponent(msg)}`;
}

export function whatsappUrl(config: SiteConfig, text?: string): string | null {
  const phone = digitsOnly(config.contacts.whatsapp);
  if (!phone) return null;
  const msg = text ?? config.defaultMessage;
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

export function viberUrl(config: SiteConfig): string | null {
  const business = config.contacts.viberBusiness.trim();
  if (business) return normalizeUrl(business);
  const phone = digitsOnly(config.contacts.viber);
  if (!phone) return null;
  return `viber://chat?number=${encodeURIComponent('+' + phone)}`;
}

export function viberIsBusiness(config: SiteConfig): boolean {
  return Boolean(config.contacts.viberBusiness.trim());
}

export function viberNumberDisplay(config: SiteConfig): string {
  return phoneDisplayFor(config, config.contacts.viber);
}

export function whatsappNumberDisplay(config: SiteConfig): string {
  return phoneDisplayFor(config, config.contacts.whatsapp);
}

function phoneDisplayFor(config: SiteConfig, raw: string): string {
  const phone = digitsOnly(raw);
  if (!phone) return '';
  const shown = config.contacts.phoneDisplay.trim();
  if (shown && digitsOnly(shown) === phone) return shown;
  return '+' + phone;
}

export function hasViber(config: SiteConfig): boolean {
  return Boolean(config.contacts.viberBusiness.trim() || digitsOnly(config.contacts.viber));
}

export function hasKufar(config: SiteConfig): boolean {
  return Boolean(config.contacts.kufar.url.trim());
}

export function kufarUrl(config: SiteConfig): string | null {
  const url = config.contacts.kufar.url.trim();
  return url ? normalizeUrl(url) : null;
}

export function telegramDisplay(config: SiteConfig): string {
  const user = config.contacts.telegram.trim().replace(/^@/, '');
  return user ? `@${user}` : '';
}

export function whatsappDisplay(config: SiteConfig): string {
  const phone = digitsOnly(config.contacts.whatsapp);
  return phone ? '+' + phone : '';
}

/** Ссылка на мессенджер с подготовленным текстом. Для Viber текст не подставляется — его копируют. */
export interface MessengerLink {
  id: 'telegram' | 'whatsapp' | 'viber';
  label: string;
  href: string;
  copyText?: string;
}

export function messengerLinks(config: SiteConfig, text?: string): MessengerLink[] {
  const links: MessengerLink[] = [];
  const tg = telegramUrl(config, text);
  if (tg) links.push({ id: 'telegram', label: 'Telegram', href: tg });
  const wa = whatsappUrl(config, text);
  if (wa) links.push({ id: 'whatsapp', label: 'WhatsApp', href: wa });
  const vb = viberUrl(config);
  if (vb) {
    links.push({
      id: 'viber',
      label: viberIsBusiness(config) ? 'Viber' : 'Viber',
      href: vb,
      copyText: text ?? config.defaultMessage,
    });
  }
  return links;
}
