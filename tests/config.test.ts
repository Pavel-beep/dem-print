import { describe, expect, it } from 'vitest';
import configJson from '../public/config.json';
import {
  areaLabel,
  interpolate,
  kufarUrl,
  layersRangeLabel,
  messengerLinks,
  telegramUrl,
  viberUrl,
  whatsappUrl,
  xyResolutionLabel,
  type SiteConfig,
} from '../src/lib/config';

const base = configJson as unknown as SiteConfig;
const clone = (patch: Partial<SiteConfig>): SiteConfig => ({ ...base, ...patch });

describe('ссылки мессенджеров', () => {
  it('Telegram: ник и текст подставляются', () => {
    const url = telegramUrl(base)!;
    expect(url).toBe(`https://t.me/def1ce?text=${encodeURIComponent(base.defaultMessage)}`);
    expect(telegramUrl(clone({ contacts: { ...base.contacts, telegram: '' } }))).toBeNull();
  });

  it('WhatsApp: только цифры, без плюса и пробелов', () => {
    const url = whatsappUrl(base)!;
    expect(url.startsWith('https://wa.me/375445822631?text=')).toBe(true);
    expect(url).not.toContain('+');
  });

  it('Viber: личный аккаунт — deep-link с %2B; бизнес — https-ссылка', () => {
    expect(viberUrl(base)).toBe('viber://chat?number=%2B375445822631');
    const business = clone({
      contacts: { ...base.contacts, viberBusiness: 'viber.me/375291112233' },
    });
    expect(viberUrl(business)).toBe('https://viber.me/375291112233');
  });

  it('Kufar: пустая ссылка не выводится, без схемы добавляется https', () => {
    expect(kufarUrl(base)).toBe('https://www.kufar.by/item/1098452904');
    expect(base.contacts.kufar.title).toBe('Мы на Kufar');
    const empty = clone({ contacts: { ...base.contacts, kufar: { url: '', title: '' } } });
    expect(kufarUrl(empty)).toBeNull();
    const noScheme = clone({ contacts: { ...base.contacts, kufar: { url: 'kufar.by/item/1', title: 'Объявление' } } });
    expect(kufarUrl(noScheme)).toBe('https://kufar.by/item/1');
  });

  it('Список для диалога: Telegram, WhatsApp, Viber; у Viber есть текст для копирования', () => {
    const links = messengerLinks(base, 'Текст расчёта');
    expect(links.map((l) => l.id)).toEqual(['telegram', 'whatsapp', 'viber']);
    expect(decodeURIComponent(links[0].href)).toContain('Текст расчёта');
    expect(links[2].copyText).toBe('Текст расчёта');
  });
});

describe('подстановки и подписи', () => {
  it('Подписи принтера Phrozen Sonic Mega 8K S берутся из конфига', () => {
    expect(areaLabel(base)).toBe('330 × 185 × 300 мм');
    expect(base.printer.model).toBe('Phrozen Sonic Mega 8K S');
    expect(base.printer.xyUm).toBe(50);
    expect(xyResolutionLabel(base)).toBe('0,05 мм');
    expect(layersRangeLabel(base)).toBe('0,03–0,10 мм');
  });

  it('Токены в текстах заменяются значениями конфига', () => {
    const text = interpolate('От {minOrder} {currency}. Обычно {days}. Город — {city}.', base);
    expect(text).toBe('От 30 BYN. Обычно 2–3 рабочих дня. Город — Витебск.');
  });

  it('FAQ не содержит незаполненных токенов', () => {
    for (const item of base.faq) {
      expect(interpolate(item.a, base)).not.toMatch(/\{\w+\}/);
    }
  });
});

describe('конфиг как источник данных', () => {
  it('цены и коэффициенты на месте', () => {
    expect(base.pricing.startFee).toBeGreaterThan(0);
    expect(base.pricing.minOrder).toBeGreaterThan(0);
    expect(base.pricing.supportCoef).toBeGreaterThan(0);
    expect(base.pricing.resinPricePerGram).toBe(0.2);
    expect(base.pricing.resinDensity).toBeGreaterThan(1);
    expect(base.pricing.rangeLow).toBeLessThan(1);
    expect(base.pricing.rangeHigh).toBeGreaterThan(1);
    expect(base.resins.every((r) => r.id.length > 0 && r.name.length > 0)).toBe(true);
  });

  it('модель для печати в герое — медальон без поддержек: 44 мм, 880 слоёв по 0,05 мм', () => {
    expect(base.printer.hero.modelUrl).toBe('/models/medallion.glb');
    expect(base.printer.hero.modelYawDeg).toBe(180);
    expect(base.printer.hero.heightMm).toBe(44);
    expect(base.printer.hero.layerMm).toBe(0.05);
    expect(base.printer.hero.layers).toBe(880);
    expect(base.printer.hero.heightMm / base.printer.hero.layerMm).toBe(base.printer.hero.layers);
  });

  it('реальные контакты мастерской: телефон, контактное лицо, demo выключен', () => {
    expect(base.demo).toBe(false);
    expect(base.contacts.telegram).toBe('def1ce');
    expect(base.contacts.whatsapp).toBe('375445822631');
    expect(base.contacts.viber).toBe('375445822631');
    expect(base.contacts.phoneDisplay).toBe('+375 (44) 582-26-31');
    expect(base.contacts.person).toBe('Павел');
  });

  it('адрес мастерской и параметры карты заданы в контактах', () => {
    const addr = base.contacts.address;
    expect(addr?.display).toBe('г. Витебск, ул. Будённого, 11');
    expect(addr?.street).toBe('ул. Будённого, 11');
    expect(addr?.postalCode).toBe('210024');
    expect(addr?.mapImage).toBe('/images/map-vitebsk.webp');
    expect(addr?.mapLink?.startsWith('https://www.openstreetmap.org/')).toBe(true);
  });
});
