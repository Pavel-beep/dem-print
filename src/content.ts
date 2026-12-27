export type WorkCategory = 'miniatures' | 'details' | 'gifts' | 'prototypes';

export interface Work {
  id: string;
  title: string;
  category: WorkCategory;
  image: string;
  alt: string;
  /** Закреплена ли работа в верхнем ряду (крупная и соседняя с ней). */
  featured?: boolean;
  /** Сколько колонок из 12 занимает работа в верхнем ряду. */
  span: 4 | 5 | 6 | 7;
  aspect: string;
  heightLabel: string;
  heightMm: number;
  resin: string;
  layerMm: number;
  /** Тип покрытия готового изделия (для карточки и окна просмотра). */
  coating: string;
  /** Время печати изделия (для карточки и окна просмотра). */
  printTime: string;
  /** Что делали кроме печати. */
  post: string;
  description: string;
  price?: string;
  term?: string;
}

export const workCategories: { id: WorkCategory; label: string }[] = [
  { id: 'miniatures', label: 'Миниатюры' },
  { id: 'details', label: 'Детали' },
  { id: 'gifts', label: 'Подарки' },
  { id: 'prototypes', label: 'Прототипы' },
];

/*
 * Демонстрационные работы. Изображения — 3D-визуализации параметрических
 * моделей из scripts/studio/models (студия scripts/studio/renders), а не
 * фотографии напечатанных изделий. Перед публикацией замените на свои фото.
 */
export const works: Work[] = [
  {
    id: 'zhukov',
    title: 'Жуков бюст',
    category: 'gifts',
    image: '/images/work-zhukov.webp',
    alt: 'Серый напечатанный бюст Жукова в парадном мундире с наградами на подставке',
    span: 4,
    aspect: '4 / 3',
    heightLabel: 'Высота',
    heightMm: 110,
    resin: 'Стандартная серая',
    layerMm: 0.05,
    coating: 'Без покрытия',
    printTime: '9 ч 50 мин',
    post: 'Подготовил модель по фотографии, снял поддержки и промыл деталь после печати.',
    description: 'Погрудный бюст на подставке: мундир, награды и портретное сходство переданы в серой смоле.',
  },
  {
    id: 'margelov',
    title: 'Маргелов бюст',
    category: 'gifts',
    image: '/images/work-margelov.webp',
    alt: 'Серый напечатанный бюст Маргелова в военной форме с наградами на подставке',
    span: 4,
    aspect: '4 / 3',
    heightLabel: 'Высота',
    heightMm: 110,
    resin: 'Стандартная серая',
    layerMm: 0.05,
    coating: 'Без покрытия',
    printTime: '10 ч',
    post: 'Подготовил модель по фотографии, снял поддержки и промыл деталь после печати.',
    description: 'Погрудный бюст на подставке: китель, погоны и награды напечатаны одной деталью.',
  },
  {
    id: 'desantnik',
    title: 'Десантник бюст',
    category: 'gifts',
    image: '/images/work-desantnik.webp',
    alt: 'Серый напечатанный бюст десантника в берете и тельняшке на подставке',
    span: 4,
    aspect: '4 / 3',
    heightLabel: 'Высота',
    heightMm: 110,
    resin: 'Стандартная серая',
    layerMm: 0.05,
    coating: 'Без покрытия',
    printTime: '10 ч',
    post: 'Подготовил модель по фотографии, снял поддержки и промыл деталь после печати.',
    description: 'Шаржевый бюст десантника в берете и тельняшке на подставке.',
  },
  {
    id: 'handle',
    title: 'Ручка комода «Волна»',
    category: 'details',
    image: '/images/work-handle.webp',
    alt: 'Серая резная ручка комода с волнообразной скобой на сером фоне, рядом монета для масштаба',
    span: 4,
    aspect: '4 / 5',
    heightLabel: 'Длина',
    heightMm: 58,
    resin: 'Стандартная серая',
    layerMm: 0.05,
    coating: 'Без покрытия',
    printTime: '2 ч 40 мин',
    post: 'Отсканировал уцелевшую ручку, достроил скол и заменил крепёж, отшлифовал рельеф.',
    description: 'Пара к сохранившейся ручке: рисунок, выступ и посадочные размеры сняты сканированием.',
  },
  {
    id: 'map',
    title: 'Медальон «Карта»',
    category: 'gifts',
    image: '/images/work-map.webp',
    alt: 'Серый медальон в форме карты Беларуси со ступенчатым рельефом и колечком для цепочки, рядом монета',
    span: 4,
    aspect: '4 / 3',
    heightLabel: 'Высота',
    heightMm: 44,
    resin: 'Стандартная серая',
    layerMm: 0.05,
    coating: 'Без покрытия',
    printTime: '2 ч 50 мин',
    post: 'Смоделировал по фото, добавил ступенчатый рельеф и ушко для цепочки, отшлифовал кромку.',
    description: 'Контур Беларуси, рельеф и ушко для цепочки в одной детали. Точка отметки — Витебск.',
  },
  {
    id: 'rose',
    title: 'Роза «Виток»',
    category: 'gifts',
    image: '/images/work-rose.webp',
    alt: 'Серая роза с раскрытым бутоном, изогнутым стеблем и листьями, рядом монета для масштаба',
    span: 5,
    aspect: '4 / 3',
    heightLabel: 'Высота',
    heightMm: 46,
    resin: 'Стандартная серая',
    layerMm: 0.03,
    coating: 'Матовый лак',
    printTime: '5 ч 10 мин',
    post: 'Смоделировал лепестки параметрически, собрал бутон и стебель с листьями, снял поддержки и покрыл лаком.',
    description: 'Толщина края лепестка от 0,8 мм. Бутон, стебель и листья напечатаны одной деталью.',
    price: '75 BYN',
    term: '4 дня',
  },
  {
    id: 'housing',
    title: 'Корпус датчика',
    category: 'prototypes',
    image: '/images/work-housing.webp',
    alt: 'Светло-серый прототип корпуса датчика с экраном, кнопками, кабелем и крепёжными ушками, рядом монета',
    span: 7,
    aspect: '4 / 3',
    heightLabel: 'Высота',
    heightMm: 48,
    resin: 'ABS-подобная',
    layerMm: 0.05,
    coating: 'Без покрытия',
    printTime: '2 ч 15 мин',
    post: 'Смоделировал по чертежу заказчика, предусмотрел окно под дисплей и кабельный ввод, проверил посадку платы.',
    description: 'Первый прототип для проверки платы: кнопки, винты и посадка кабеля в одном корпусе.',
    term: '2 дня',
  },
  {
    id: 'gyroid',
    title: 'Решётка «Гироид»',
    category: 'prototypes',
    image: '/images/work-gyroid.webp',
    alt: 'Серая гироидная решётка на подставке со сложной пористой структурой, рядом монета для масштаба',
    span: 5,
    aspect: '4 / 3',
    heightLabel: 'Высота',
    heightMm: 40,
    resin: 'Стандартная серая',
    layerMm: 0.05,
    coating: 'Без покрытия',
    printTime: '3 ч 40 мин',
    post: 'Сгенерировал ячеистую структуру, снял поддержки и проверил жёсткость образца.',
    description: 'Показывает, как смола держит тонкие стенки и пустоты: внутри решётки нет поддержек.',
  },
];

export interface CaseSlider {
  /** Картинка «до» (для «Есть предмет» и «Есть только фото»). */
  beforeImage?: string;
  beforeAlt?: string;
  /** Текст «до» (для «Есть только идея»): он и заменяется картинкой при движении ползунка. */
  beforeText?: string;
  after: string;
  afterAlt: string;
}

export interface NoFileCase {
  id: 'item' | 'photo' | 'idea';
  tab: string;
  send: string;
  get: string;
  slider: CaseSlider;
}

export const noFileCases: NoFileCase[] = [
  {
    id: 'photo',
    tab: 'Фото',
    send: '1-3 фото и желаемую высоту модели.',
    get: 'Модель, согласование и печать.',
    slider: {
      beforeImage: '/images/case-photo-before.webp',
      beforeAlt: 'Цветной портрет офицера в парадном мундире с наградами на тёмном фоне',
      after: '/images/case-photo-after.webp',
      afterAlt: 'Серый напечатанный бюст офицера в парадном мундире с наградами на подставке',
    },
  },
  {
    id: 'idea',
    tab: 'Идея',
    send: 'Эскиз, описание и назначение детали.',
    get: 'Модель с нуля, согласование и печать.',
    slider: {
      beforeText: 'Подарок на новый год 🎄, статуэтка символ нового 2027 года',
      after: '/images/case-idea-after.webp',
      afterAlt: 'Серая напечатанная статуэтка барана с розами и цифрами 2027 на подставке',
    },
  },
  {
    id: 'item',
    tab: 'Предмет',
    send: 'Сам предмет или деталь, которую нужно восстановить.',
    get: 'Скан, доработку модели и печать.',
    slider: {
      beforeImage: '/images/case-item-before.webp',
      beforeAlt: 'Старая деревянная ручка комода с отломанным краем на тёплом фоне',
      after: '/images/case-item-after.webp',
      afterAlt: 'Серая напечатанная ручка комода с восстановленным рельефом, рядом монета',
    },
  },
];
