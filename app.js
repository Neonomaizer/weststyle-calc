(function () {
  const APP_VERSION = 'v3.26';
  const MASK_SYNC_API_URL = 'https://script.google.com/macros/s/AKfycbwuCbKPObNaKyzEmzPY5w_2oFoERgglhu6-hVW_H1MCdOLUxPtltAqrp4ixYnZ6eBZW/exec';
  const GLASS_MASKS_STORAGE_KEY = 'weststyle_glass_masks_v1';
  const FILM_RECIPES_STORAGE_KEY = 'weststyle_film_recipes_v1';
  let GLASS_MASKS = {};
  let FILM_RECIPES = {};

  const APP_CHANGELOG = [
    {
      ver: 'v3.26',
      date: '08.12.2026',
      items: [
        'Чистый основной интерфейс: технические индикаторы (галочки масок на кнопках моделей, бейдж «Маска стекла готова», кнопка «Подогнать маску», строка отладки плёнки/стекла под фото, кнопка тестовой папки фото и тех. пометки [● фото]/[✦ перенос]/[✧ авто-плёнка]) скрыты в обычном режиме и автоматически включаются в режиме разработчика под PIN-кодом.',
        'Кнопки «История изменений» (переименовано с «Ченжлог») и «Помощь разрабу» перенесены из верхнего угла в аккуратный нижний блок в самом низу сайта под кнопкой «Печать ценника».',
        'В окне настроек под PIN-кодом добавлен переключатель режима разработчика и кнопка быстрого выхода в обычный режим.'
      ]
    },
    {
      ver: 'v3.25',
      date: '07.12.2026',
      items: [
        'Подключено новое изображение SE 1 FL.png для двери Sensation — SE 1 FL (автопоиск по стандартным папкам images/SENSATION/, images/, photos/Sensation/ и корню сайта с автоматическим подключением в предпросмотр, Студию переноса плёнок и Редактор масок).'
      ]
    },
    {
      ver: 'v3.24',
      date: '07.12.2026',
      items: [
        'Поддержка кириллической метки «ФЛ» наравне с «FL» при индексации photos_index.json и поиске фото (SENSATION 3 ФЛ / 4 ФЛ, SE 3 ФЛ / 4 ФЛ и т.д.).',
        'Исправлено наследование HD-маски в getGlassMaskForModel: FL-модель (например SE 4FL) больше не подхватывает маску от обычной модели SE 4 с другой геометрией стекла — наследование срабатывает только если маска базовой модели действительно была нарисована на FL-фото (как у Monte 11 FL и LVT1 FL).'
      ]
    },
    {
      ver: 'v3.23',
      date: '07.12.2026',
      items: [
        'Исправлено строгое разделение обычных и рифлёных (FL) моделей: Monte 9 / Monte 9 FL, Monte 11 / Monte 11 FL, LVT1 / LVT1 FL, LVT3 (обычная и FL), SE 4 / SE 4FL, Venezia 4 / Venezia 4FL.',
        'При загрузке photos_index.json фото с меткой FL из папки images/ (MONTE 9 FL, MONTE 11 FL, LEVITATE 1 FL, LEVITATE 3 FL и др.) теперь автоматически привязываются именно к FL-моделям в высоком качестве (вместо мелкой превьюшки из прайса) и больше не подмешиваются в обычные гладкие модели.',
        'Для FL-моделей, у которых маска стекла раньше была нарисована на мелкой превьюшке (< 300 px), автоматически подхватывается HD-маска с реального FL-фото; также в редакторе масок и при переносе плёнок отсекаются несовпадающие FL/не-FL болванки.'
      ]
    },
    {
      ver: 'v3.22',
      date: '07.12.2026',
      items: [
        'Исправлен баг совпадения плёнок (Серый vs Дуб серый, пустой colorNorm) и парсинг имени файла в registerPhotoEntry: Sensation (SE 2 / 4 / 8 / 14 / 16) и Monserrat теперь точно различают одноименные плёнки и подтягивают реальные заводские фото (Цветущий миндаль, Серый ст.0/ст.1, Океанская волна Бронза/Графит, Горный камень и др.).',
        'Улучшен детектор границ белых дверей (LIGHT_THR 248 -> 252) — белые наличники (Белая вуаль, CV Белый, RAL 9003) больше не подрезаются при расчёте bbox, благодаря чему маски и доноры стёкол между photos/ и images/ ложатся точнее.',
        'Откалиброван оттенок Бронза триплекс сатинат по реальным фото Sensation 2 и выпущен единый проверенный билд без дублей.'
      ]
    },
    {
      ver: 'v3.21',
      date: '07.12.2026',
      items: [
        'Исправлено объединение пула фото (images/ + photos/) для всех коллекций с сокращёнными кодами (Sensation SE 2/4/8/14/16, Monserrat MNS2/4, Harmony HR, Chicago Ch, Palladium PL, Cezanne CZ, Zest Z/ZE, Element E7, Neo Relish NR, English Style En): раньше поиск останавливался на первом совпадении из photos/ и не подтягивал заводские фото стёкол и выкрасов из images/.',
        'Sensation SE 2: добавлена точная ромбовидная гравировка ст.1 (сетка 3×5 ромбов по заводским пропорциям SENSATION 2) на всех цветах стёкол без наезда чужой ручки + исправлен рендер тройной рамки Monserrat (MNS2 / MNS4) ст.1.'
      ]
    },
    {
      ver: 'v3.20',
      date: '07.12.2026',
      items: [
        'Monserrat (MNS2 / MNS4): исправлено распознавание рисунка ст.0 (гладкое) vs ст.1 (тройная гравированная рамка) — фото MONSERRAT 2 из images/ больше не путаются со ст.0, а на ст.1 корректно подтягивается и/или прорисовывается фирменная тройная рамка во всех цветах.',
        'Разделены и оформлены декоративные стёкла Etereo Glass (осветлённый триплекс с воздушной шёлково-перламутровой вуалью) и Dragon Glass (осветлённый триплекс с объёмной кристально-чешуйчатой фактурой) — теперь все 4 крайние позиции (ст.0 / ст.1 × Etereo / Dragon) визуально различаются и не перебивают друг друга в кэше.',
        'Добавлена авто-подгрузка реальных текстур образцов из images/glass/etereo.(webp|jpg|png) и images/glass/dragon.(webp|jpg|png), если захочется заменить процедурную текстуру на фото живого образца.'
      ]
    },
    {
      ver: 'v3.19',
      date: '07.12.2026',
      items: [
        'В блоке «1. Исполнение / Остекление» добавлен выбор конкретного стекла внутри ценовой группы (Lacobel Белое / Черное / Аляска / Коричневый / Молочный / Шамуа, Matelac Аляска сатин / Черное сатин, Зеркало 4 мм, Графитовое зеркало, Зеркало сатин графит, Зеркало сатин бронза) с цветными образцами.',
        'Палитра стёкол откалибрована по реальным физическим образцам WestStyle (отдельные чистые цвета для Белое vs Аляска, Коричневый vs Шамуа vs Молочный, Matelac сатин vs Lacobel глянец).',
        'Убраны искусственные блики ламп, засветы и размытие при рендере стёкол — остекление на превью двери отображается чисто, ровно и чётко (без бейджей, бликов и отпечатков), а выбранное стекло автоматически подставляется в расчёт и ценник.'
      ]
    },
    {
      ver: 'v3.18',
      date: '07.12.2026',
      items: [
        'Исправлено расхождение переноса плёнок между Студией и главным окном калькулятора: масштаб текстуры привязан к базовой высоте превью (680 px) — все 62+ сохранённых рецепта теперь выглядят в основном каталоге и при экспорте .webp 1-в-1 как в Студии.',
        'Monte 10 Рифленое объединено в вариант остекления модели Monte 10 (использует реальные фото и маску Monte 10 вместо Monte 1) + добавлен визуальный рендер вертикальных рёбер рифлёного стекла.',
        'IN40 Макиато: убрано некорректное фото с фальш-фрамугой (подставляется нормальное полотно IN40 без фрамуги в цвете Макиато); также сохранённые индивидуальные рецепты переноса плёнок теперь имеют приоритет поверх дефектных заводских фото.'
      ]
    },
    {
      ver: 'v3.17',
      date: '07.12.2026',
      items: [
        'Редактор масок и Студия переноса плёнок: снят жёсткий порог 1% ширины/высоты для инструмента «Прямоугольник» — теперь корректно выделяются и сохраняются узкие вертикальные и горизонтальные стеклянные вставки (от 1.5 px), а также тонкие молдинги в исключениях.',
        'Рендер стёкол: убраны ограничения минимального размера 8–10 px при вырезке и отрисовке узких стёкол, а внутренняя тень рамки автоматически отключается на сверхтонких полосах, чтобы не затемнять стекло.'
      ]
    },
    {
      ver: 'v3.16',
      date: '07.12.2026',
      items: [
        'В «Помощь разрабу» добавлена «Студия переноса плёнок» с двумя превью: слева — целевая дверь и список разрешённых плёнок без фото, справа — двери-доноры с реальным фото выбранной плёнки и перетаскиваемой рамкой образца.',
        'Движок переноса плёнок с сохранением фрезеровки и теней: бесшовное наложение текстуры донора, выбор направления волокон (вертикаль / горизонталь / рама-царги), ползунки масштаба, сдвига, рельефа, яркости, контраста, насыщенности и оттенка.',
        'Автоматическая защита стёкол по glass_masks.json + ручное обведение исключений (ручка, петли, молдинги) прямо на левом превью и кнопка «До / После».',
        'Гибридное сохранение (Вариант C): живой рендер в основном каталоге по рецептам (film_recipes.json + синк с облаком) для конкретной двери или как глобальный образец плёнки для всех моделей + кнопка «⬇ Скачать готовое .webp».'
      ]
    },
    {
      ver: 'v3.15',
      date: '07.12.2026',
      items: [
        'Приоритет реальных заводских стёкол: если в папке модели уже есть реальное фото с нужным стеклом и рисунком — показывается оригинал без наложения маски (исправлено ложное срабатывание слова «белый»/«сияние» из названия плёнки).',
        'Донор реального стекла + сохранение фрезеровки: при выборе любой плёнки реальное стекло (включая рисунки ст. 1 / ст. 2 / ст. 3 / ст. 4 / ст. 5) вырезается из эталонного заводского фото модели; если нужного цвета стекла (Графит/Бронза/Чёрный) нет для этого рисунка — стекло тонируется в заводские оттенки с полным сохранением линий фрезеровки.',
        'Улучшен детектор границ двери (не срезает белые наличники и отсекает тёмные края рендера) и добавлена быстрая кнопка «⚙ Подогнать маску» для 5-секундной калибровки сдвига/масштаба между рендерами images/ и photos/ с сохранением в базу.'
      ]
    },
    {
      ver: 'v3.14',
      date: '06.12.2026',
      items: [
        'Запущен живой рендер вариантов остекления на <canvas> по маскам из glass_masks.json прямо поверх выбранной плёнки (Сатинат Белый/Бронза/Графит, Чёрный и Белоснежный триплекс, Зеркало/Сияние/Графитовое и Бронзовое зеркало, Прозрачное, Фацет, Lacobel).',
        'Добавлена привязка координат масок к контуру двери (doorBbox) — маски корректно накладываются между фото из images/ и photos/ с разными полями.',
        'Улучшено слияние glass_masks.json с localStorage: исправленные маски из репозитория не перетираются старыми локальными копиями.'
      ]
    },
    {
      ver: 'v3.13',
      date: '06.12.2026',
      items: [
        'Редактор масок: при переключении на новую дверь тип слоя автоматически сбрасывается на «+ Стекло (наруж.)», чтобы исключить случайное рисование в режиме выреза.',
        'Исправлена отправка масок в Google Apps Script (mode: no-cors, устранена блокировка CORS).'
      ]
    },
    {
      ver: 'v3.12',
      date: '05.12.2026',
      items: [
        'Редактор масок: линии выделения, точки узлов, усики Безье и заливка стали заметно тоньше и полупрозрачнее, чтобы чётко видеть стык стекла и МДФ.'
      ]
    },
    {
      ver: 'v3.11',
      date: '05.12.2026',
      items: [
        'Редактор масок: добавлен выбор типа слоя — «+ Стекло (наружный)» и «− Вырез / полотно (внутренний)» (логическое вычитание, как Exclude/Subtract в Photoshop).',
        'Добавлен список слоёв маски: любой уже нарисованный контур можно в 1 клик переключить между стеклом и вырезом или удалить отдельно.'
      ]
    },
    {
      ver: 'v3.10',
      date: '05.12.2026',
      items: [
        'Лупа в редакторе масок: убрана мешающая сетка, оставлен чистый тонкий прицел в центре.',
        'Добавлено отдельное приближение самого полотна (100%–400% кнопками −/100%/+ и колёсиком мыши) независимо от лупы.',
        'Добавлена прямая линия при зажатом Shift (привязка 0° / 45° / 90° для Пера и квадрат для Прямоугольника).'
      ]
    },
    {
      ver: 'v3.9',
      date: '05.12.2026',
      items: [
        'Редактор масок: добавлено радиусное скругление углов (как в Photoshop) для прямоугольников и полигонов, а также кривые Безье («Перо» — клик и потянуть для плавных арок).',
        'Редактор масок: добавлена круглая лупа-зум при наведении на фото с пиксельной сеткой, прицелом и координатами X/Y (масштаб меняется колёсиком мыши 2×–8×).',
        'Подключена онлайн-синхронизация масок с Google Drive (glass_masks.json).'
      ]
    },
    {
      ver: 'v3.8',
      date: '05.12.2026',
      items: [
        'Добавлена кнопка «Помощь разрабу» с мемом, инструкцией и встроенным редактором масок стёкол (прямоугольник и полигон/арка).',
        'Добавлено сохранение масок в общий файл glass_masks.json (поддержка онлайн-синхронизации через Google Apps Script + локальное сохранение и экспорт JSON).',
        'Добавлена индикация «✓ Маска стекла есть» на карточке двери и на кнопках моделей.'
      ]
    },
    {
      ver: 'v3.7',
      date: '05.12.2026',
      items: [
        'Раздельный фокус предпросмотра (стекло ↔ плёнка): при выборе варианта остекления показывается именно нужное стекло (даже если его нет в текущей плёнке), а при выборе плёнки — именно выбранная плёнка.',
        'Добавлена кнопка версии сайта в левом верхнем углу и окно с полной историей изменений (Changelog).'
      ]
    },
    {
      ver: 'v3.6',
      date: '05.12.2026',
      items: [
        'Исправлено распознавание кириллических номеров стёкол (ст. 1, ст. 2, ст. 3, Стекло 2 и т.д.) и штрафы за конфликтующие типы остекления.',
        'В раздел «Эмаль / RAL» добавлены выкрасы RAL и NCS из папки images/ с автоматической наценкой +70% для индивидуальных цветов.'
      ]
    },
    {
      ver: 'v3.5',
      date: '05.12.2026',
      items: [
        'Объединён индекс фотографий photos_index.json из обеих папок (images/ и photos/) с удалением дубликатов.',
        'Добавлена автоматическая обрезка чёрных и белых полей фото прямо в браузере по контуру наличников и убраны белые рамки в предпросмотре и Lightbox.'
      ]
    },
    {
      ver: 'v3.4',
      date: '04.12.2026',
      items: [
        'Подключены HD-фото для фабрики Дверь Line с умным перебором путей, метками [● фото] и счётчиком доступных HD-фото по плёнкам.',
        'Исправлен точный подбор фото для Industrial (INM 3, INFLAIN 1–7, IN MIAVI M) и двустороннее сопоставление кодов моделей (Enigma и др.) без смешивания серий.'
      ]
    },
    {
      ver: 'v3.3',
      date: '03.12.2026',
      items: [
        'Объединены модели с суффиксами остекления (Фацет, Etereo Glass, Dragon Glass и т.д.) в варианты исполнения внутри базовой модели.',
        'Добавлена поддержка динамического предпросмотра фото по плёнке, стеклу и кромке, а также локальный тест папки фото.'
      ]
    },
    {
      ver: 'v3.2',
      date: '02.12.2026',
      items: [
        'Добавлена фабрика Дверь Line (DoorLine): переключение фабрик, серии 400/500, мультивыбор фурнитуры с кодами (/1, /6, /33 и др.), выбор сторон кромки (2/3/4) и логотип на ценнике.',
        'Добавлены расчёт рекомендуемого проёма и кнопка «РЕВЕРС» (обратное открывание) с автоподбором толщины 58 мм и реверсивного короба.'
      ]
    },
    {
      ver: 'v3.1',
      date: '01.12.2026',
      items: [
        'Добавлены скрытые короба Invisible Box / EVO / Secret 42 Reverse, погонаж RE и автоподбор короба, наличников и доборов по высоте полотна.',
        'Добавлена вторая сторона обычного наличника для компланарного короба.'
      ]
    },
    {
      ver: 'v3.0',
      date: '28.11.2026',
      items: [
        'Добавлены печать ценников (формат 95×140 мм), копирование готового расчёта в буфер обмена и увеличенный предпросмотр (Lightbox).',
        'Добавлены опции «Умный порог» (SEAL PROFESSIONAL), «Фальш-фрамуга», покрытие «Грунт» и защищённая PIN-кодом настройка наценки и заводских цен.'
      ]
    },
    {
      ver: 'v1.0 – v2.0',
      date: '11.2026',
      items: [
        'Запуск базового калькулятора заказных дверей WestStyle: коллекции, модели, покрытия (Тип 1/2/3, Эмаль/RAL), расчёт нестандартных размеров, толщины, кромки и комплекта погонажа.'
      ]
    }
  ];
  const SMART_THRESHOLD_RULES = {
    'cezanne': { allowed: false, note: 'Не применимо по прайсу' },
    'palladium': { allowed: false, note: 'Не применимо по прайсу' },
    'chicago': { allowed: false, note: 'Не применимо по прайсу' },
    'prime': { allowed: true, note: '' },
    'chicagoeml': { allowed: false, note: 'Не применимо по прайсу' },
    'chicagoe': { allowed: false, note: 'Не применимо по прайсу' },
    'relish': { allowed: false, note: 'Не применимо по прайсу' },
    'element': { allowed: false, note: 'Не применимо по прайсу' },
    'rolf': { allowed: false, note: 'Не применимо по прайсу' },
    'eliss': { allowed: true, note: '' },
    'sensation': { allowed: false, note: 'Не применимо по прайсу' },
    'englishstyle': { allowed: false, note: 'Не применимо по прайсу' },
    'vanguard': { allowed: false, note: 'Не применимо по прайсу' },
    'fenton': { allowed: false, note: 'Не применимо по прайсу' },
    'zest': { allowed: false, note: 'Не применимо по прайсу' },
    'harmony': { allowed: false, note: 'Не применимо по прайсу' },
    'zestemlayer': { allowed: false, note: 'Не применимо по прайсу' },
    'industrial': { allowed: true, note: 'Кроме InS4, InFlain 1,2,6' },
    'перегородки': { allowed: false, note: 'Не применимо по прайсу' },
    'kbelvedere': { allowed: false, note: 'Не применимо по прайсу' },
    'bruges': { allowed: true, note: '' },
    'moderno': { allowed: true, note: '' },
    'monserrat': { allowed: false, note: 'Не применимо по прайсу' },
    'monte': { allowed: true, note: '' },
    'demiss': { allowed: true, note: '' },
    'neorelish': { allowed: false, note: 'Не применимо по прайсу' },
    'levitate': { allowed: false, note: 'Не применимо по прайсу' },
    'raimond': { allowed: false, note: 'Не применимо по прайсу' },
    'дверисabsкромкой': { allowed: true, note: '' },
    'enika': { allowed: true, note: '' },
    'molis': { allowed: true, note: '' },
    'novva': { allowed: true, note: '' },
    'amare': { allowed: true, note: '' },
    'enigma': { allowed: true, note: '' },
    'venezia': { allowed: true, note: '' },
    'inferrable doors': { allowed: true, note: '' },
    'inferrable': { allowed: true, note: '' },
    'arcana': { allowed: true, note: '' },
    'oberon': { allowed: false, note: 'Не применимо по прайсу' },
    'outline': { allowed: true, note: '' }
  };

  const SMART_THRESHOLD_MODELS = [
    { id: 'seal_600', name: 'SEAL PROFESSIONAL 600 (550–600 мм)', price: 2550 },
    { id: 'seal_700', name: 'SEAL PROFESSIONAL 700 (610–700 мм)', price: 2550 },
    { id: 'seal_800', name: 'SEAL PROFESSIONAL 800 (710–800 мм)', price: 2550 },
    { id: 'seal_900', name: 'SEAL PROFESSIONAL 900 (810–900 мм)', price: 2550 },
    { id: 'seal_1000', name: 'SEAL PROFESSIONAL 1000 (910–1000 мм)', price: 2550 }
  ];

  const FRAMUGA_PATTERN_COLLECTIONS = new Set([
    'industrial', 'arcana', 'moderno', 'prime', 'venezia', 'monte', 'eliss', 'novva', 'demiss', 'amare', 'enigma'
  ]);

  const WESTSTYLE_HIDDEN_BOXES = [{"id": "ws_hid_891_std", "category": "box", "name": "Короб \"Invisible Box\" Хром матовый до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 8743, "type2": 8743, "type3": 8743, "enamel": 8743, "enamel_alt": 8743, "enamel_ton": 8743, "grunt": 8743}}, {"id": "ws_hid_891_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Хром матовый до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 8743, "type2": 8743, "type3": 8743, "enamel": 8743, "enamel_alt": 8743, "enamel_ton": 8743, "grunt": 8743}}, {"id": "ws_hid_892_std", "category": "box", "name": "Короб \"Invisible Box\" Хром матовый до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9442, "type2": 9442, "type3": 9442, "enamel": 9442, "enamel_alt": 9442, "enamel_ton": 9442, "grunt": 9442}}, {"id": "ws_hid_892_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Хром матовый до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9442, "type2": 9442, "type3": 9442, "enamel": 9442, "enamel_alt": 9442, "enamel_ton": 9442, "grunt": 9442}}, {"id": "ws_hid_893_std", "category": "box", "name": "Короб \"Invisible Box\" Хром матовый до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10666, "type2": 10666, "type3": 10666, "enamel": 10666, "enamel_alt": 10666, "enamel_ton": 10666, "grunt": 10666}}, {"id": "ws_hid_893_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Хром матовый до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10666, "type2": 10666, "type3": 10666, "enamel": 10666, "enamel_alt": 10666, "enamel_ton": 10666, "grunt": 10666}}, {"id": "ws_hid_894_std", "category": "box", "name": "Короб \"Invisible Box\" Хром матовый до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11480, "type2": 11480, "type3": 11480, "enamel": 11480, "enamel_alt": 11480, "enamel_ton": 11480, "grunt": 11480}}, {"id": "ws_hid_894_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Хром матовый до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11480, "type2": 11480, "type3": 11480, "enamel": 11480, "enamel_alt": 11480, "enamel_ton": 11480, "grunt": 11480}}, {"id": "ws_hid_895_std", "category": "box", "name": "Короб \"Invisible Box\" Хром матовый до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12292, "type2": 12292, "type3": 12292, "enamel": 12292, "enamel_alt": 12292, "enamel_ton": 12292, "grunt": 12292}}, {"id": "ws_hid_895_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Хром матовый до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12292, "type2": 12292, "type3": 12292, "enamel": 12292, "enamel_alt": 12292, "enamel_ton": 12292, "grunt": 12292}}, {"id": "ws_hid_896_std", "category": "box", "name": "Короб \"Invisible Box\" Черный до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 8993, "type2": 8993, "type3": 8993, "enamel": 8993, "enamel_alt": 8993, "enamel_ton": 8993, "grunt": 8993}}, {"id": "ws_hid_896_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Черный до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 8993, "type2": 8993, "type3": 8993, "enamel": 8993, "enamel_alt": 8993, "enamel_ton": 8993, "grunt": 8993}}, {"id": "ws_hid_897_std", "category": "box", "name": "Короб \"Invisible Box\" Черный до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9692, "type2": 9692, "type3": 9692, "enamel": 9692, "enamel_alt": 9692, "enamel_ton": 9692, "grunt": 9692}}, {"id": "ws_hid_897_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Черный до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9692, "type2": 9692, "type3": 9692, "enamel": 9692, "enamel_alt": 9692, "enamel_ton": 9692, "grunt": 9692}}, {"id": "ws_hid_898_std", "category": "box", "name": "Короб \"Invisible Box\" Черный до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10916, "type2": 10916, "type3": 10916, "enamel": 10916, "enamel_alt": 10916, "enamel_ton": 10916, "grunt": 10916}}, {"id": "ws_hid_898_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Черный до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10916, "type2": 10916, "type3": 10916, "enamel": 10916, "enamel_alt": 10916, "enamel_ton": 10916, "grunt": 10916}}, {"id": "ws_hid_899_std", "category": "box", "name": "Короб \"Invisible Box\" Черный до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11731, "type2": 11731, "type3": 11731, "enamel": 11731, "enamel_alt": 11731, "enamel_ton": 11731, "grunt": 11731}}, {"id": "ws_hid_899_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Черный до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11731, "type2": 11731, "type3": 11731, "enamel": 11731, "enamel_alt": 11731, "enamel_ton": 11731, "grunt": 11731}}, {"id": "ws_hid_900_std", "category": "box", "name": "Короб \"Invisible Box\" Черный до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12542, "type2": 12542, "type3": 12542, "enamel": 12542, "enamel_alt": 12542, "enamel_ton": 12542, "grunt": 12542}}, {"id": "ws_hid_900_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Черный до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12542, "type2": 12542, "type3": 12542, "enamel": 12542, "enamel_alt": 12542, "enamel_ton": 12542, "grunt": 12542}}, {"id": "ws_hid_901_std", "category": "box", "name": "Короб \"Invisible Box\" Шампань до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9482, "type2": 9482, "type3": 9482, "enamel": 9482, "enamel_alt": 9482, "enamel_ton": 9482, "grunt": 9482}}, {"id": "ws_hid_901_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Шампань до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9482, "type2": 9482, "type3": 9482, "enamel": 9482, "enamel_alt": 9482, "enamel_ton": 9482, "grunt": 9482}}, {"id": "ws_hid_902_std", "category": "box", "name": "Короб \"Invisible Box\" Шампань до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10181, "type2": 10181, "type3": 10181, "enamel": 10181, "enamel_alt": 10181, "enamel_ton": 10181, "grunt": 10181}}, {"id": "ws_hid_902_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Шампань до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10181, "type2": 10181, "type3": 10181, "enamel": 10181, "enamel_alt": 10181, "enamel_ton": 10181, "grunt": 10181}}, {"id": "ws_hid_903_std", "category": "box", "name": "Короб \"Invisible Box\" Шампань до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11404, "type2": 11404, "type3": 11404, "enamel": 11404, "enamel_alt": 11404, "enamel_ton": 11404, "grunt": 11404}}, {"id": "ws_hid_903_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Шампань до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11404, "type2": 11404, "type3": 11404, "enamel": 11404, "enamel_alt": 11404, "enamel_ton": 11404, "grunt": 11404}}, {"id": "ws_hid_904_std", "category": "box", "name": "Короб \"Invisible Box\" Шампань до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12219, "type2": 12219, "type3": 12219, "enamel": 12219, "enamel_alt": 12219, "enamel_ton": 12219, "grunt": 12219}}, {"id": "ws_hid_904_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Шампань до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12219, "type2": 12219, "type3": 12219, "enamel": 12219, "enamel_alt": 12219, "enamel_ton": 12219, "grunt": 12219}}, {"id": "ws_hid_905_std", "category": "box", "name": "Короб \"Invisible Box\" Шампань до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 13030, "type2": 13030, "type3": 13030, "enamel": 13030, "enamel_alt": 13030, "enamel_ton": 13030, "grunt": 13030}}, {"id": "ws_hid_905_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Шампань до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 13030, "type2": 13030, "type3": 13030, "enamel": 13030, "enamel_alt": 13030, "enamel_ton": 13030, "grunt": 13030}}, {"id": "ws_hid_906_std", "category": "box", "name": "Короб \"Invisible Box\" Покраска по RAL и NCS до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11016, "type2": 11016, "type3": 11016, "enamel": 11016, "enamel_alt": 11016, "enamel_ton": 11016, "grunt": 11016}}, {"id": "ws_hid_906_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Покраска по RAL и NCS до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11016, "type2": 11016, "type3": 11016, "enamel": 11016, "enamel_alt": 11016, "enamel_ton": 11016, "grunt": 11016}}, {"id": "ws_hid_907_std", "category": "box", "name": "Короб \"Invisible Box\" Покраска по RAL и NCS до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11714, "type2": 11714, "type3": 11714, "enamel": 11714, "enamel_alt": 11714, "enamel_ton": 11714, "grunt": 11714}}, {"id": "ws_hid_907_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Покраска по RAL и NCS до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11714, "type2": 11714, "type3": 11714, "enamel": 11714, "enamel_alt": 11714, "enamel_ton": 11714, "grunt": 11714}}, {"id": "ws_hid_908_std", "category": "box", "name": "Короб \"Invisible Box\" Покраска по RAL и NCS до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12938, "type2": 12938, "type3": 12938, "enamel": 12938, "enamel_alt": 12938, "enamel_ton": 12938, "grunt": 12938}}, {"id": "ws_hid_908_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Покраска по RAL и NCS до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12938, "type2": 12938, "type3": 12938, "enamel": 12938, "enamel_alt": 12938, "enamel_ton": 12938, "grunt": 12938}}, {"id": "ws_hid_909_std", "category": "box", "name": "Короб \"Invisible Box\" Покраска по RAL и NCS до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 13753, "type2": 13753, "type3": 13753, "enamel": 13753, "enamel_alt": 13753, "enamel_ton": 13753, "grunt": 13753}}, {"id": "ws_hid_909_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Покраска по RAL и NCS до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 13753, "type2": 13753, "type3": 13753, "enamel": 13753, "enamel_alt": 13753, "enamel_ton": 13753, "grunt": 13753}}, {"id": "ws_hid_910_std", "category": "box", "name": "Короб \"Invisible Box\" Покраска по RAL и NCS до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 14564, "type2": 14564, "type3": 14564, "enamel": 14564, "enamel_alt": 14564, "enamel_ton": 14564, "grunt": 14564}}, {"id": "ws_hid_910_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Покраска по RAL и NCS до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 14564, "type2": 14564, "type3": 14564, "enamel": 14564, "enamel_alt": 14564, "enamel_ton": 14564, "grunt": 14564}}, {"id": "ws_hid_911_std", "category": "box", "name": "Короб \"Invisible Box\" Матовое золото до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9482, "type2": 9482, "type3": 9482, "enamel": 9482, "enamel_alt": 9482, "enamel_ton": 9482, "grunt": 9482}}, {"id": "ws_hid_911_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Матовое золото до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9482, "type2": 9482, "type3": 9482, "enamel": 9482, "enamel_alt": 9482, "enamel_ton": 9482, "grunt": 9482}}, {"id": "ws_hid_912_std", "category": "box", "name": "Короб \"Invisible Box\" Матовое золото до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10181, "type2": 10181, "type3": 10181, "enamel": 10181, "enamel_alt": 10181, "enamel_ton": 10181, "grunt": 10181}}, {"id": "ws_hid_912_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Матовое золото до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10181, "type2": 10181, "type3": 10181, "enamel": 10181, "enamel_alt": 10181, "enamel_ton": 10181, "grunt": 10181}}, {"id": "ws_hid_913_std", "category": "box", "name": "Короб \"Invisible Box\" Матовое золото до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11404, "type2": 11404, "type3": 11404, "enamel": 11404, "enamel_alt": 11404, "enamel_ton": 11404, "grunt": 11404}}, {"id": "ws_hid_913_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Матовое золото до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11404, "type2": 11404, "type3": 11404, "enamel": 11404, "enamel_alt": 11404, "enamel_ton": 11404, "grunt": 11404}}, {"id": "ws_hid_914_std", "category": "box", "name": "Короб \"Invisible Box\" Матовое золото до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12219, "type2": 12219, "type3": 12219, "enamel": 12219, "enamel_alt": 12219, "enamel_ton": 12219, "grunt": 12219}}, {"id": "ws_hid_914_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Матовое золото до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12219, "type2": 12219, "type3": 12219, "enamel": 12219, "enamel_alt": 12219, "enamel_ton": 12219, "grunt": 12219}}, {"id": "ws_hid_915_std", "category": "box", "name": "Короб \"Invisible Box\" Матовое золото до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 13030, "type2": 13030, "type3": 13030, "enamel": 13030, "enamel_alt": 13030, "enamel_ton": 13030, "grunt": 13030}}, {"id": "ws_hid_915_rev", "category": "box", "name": "Короб \"Invisible Box Reverse\" Матовое золото до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 13030, "type2": 13030, "type3": 13030, "enamel": 13030, "enamel_alt": 13030, "enamel_ton": 13030, "grunt": 13030}}, {"id": "ws_hid_916_std", "category": "box", "name": "Короб \"Invisible EVO\" Хром матовый до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 8743, "type2": 8743, "type3": 8743, "enamel": 8743, "enamel_alt": 8743, "enamel_ton": 8743, "grunt": 8743}}, {"id": "ws_hid_916_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Хром матовый до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 8743, "type2": 8743, "type3": 8743, "enamel": 8743, "enamel_alt": 8743, "enamel_ton": 8743, "grunt": 8743}}, {"id": "ws_hid_917_std", "category": "box", "name": "Короб \"Invisible EVO\" Хром матовый до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9442, "type2": 9442, "type3": 9442, "enamel": 9442, "enamel_alt": 9442, "enamel_ton": 9442, "grunt": 9442}}, {"id": "ws_hid_917_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Хром матовый до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9442, "type2": 9442, "type3": 9442, "enamel": 9442, "enamel_alt": 9442, "enamel_ton": 9442, "grunt": 9442}}, {"id": "ws_hid_918_std", "category": "box", "name": "Короб \"Invisible EVO\" Хром матовый до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10666, "type2": 10666, "type3": 10666, "enamel": 10666, "enamel_alt": 10666, "enamel_ton": 10666, "grunt": 10666}}, {"id": "ws_hid_918_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Хром матовый до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10666, "type2": 10666, "type3": 10666, "enamel": 10666, "enamel_alt": 10666, "enamel_ton": 10666, "grunt": 10666}}, {"id": "ws_hid_919_std", "category": "box", "name": "Короб \"Invisible EVO\" Хром матовый до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11480, "type2": 11480, "type3": 11480, "enamel": 11480, "enamel_alt": 11480, "enamel_ton": 11480, "grunt": 11480}}, {"id": "ws_hid_919_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Хром матовый до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11480, "type2": 11480, "type3": 11480, "enamel": 11480, "enamel_alt": 11480, "enamel_ton": 11480, "grunt": 11480}}, {"id": "ws_hid_920_std", "category": "box", "name": "Короб \"Invisible EVO\" Хром матовый до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12292, "type2": 12292, "type3": 12292, "enamel": 12292, "enamel_alt": 12292, "enamel_ton": 12292, "grunt": 12292}}, {"id": "ws_hid_920_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Хром матовый до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12292, "type2": 12292, "type3": 12292, "enamel": 12292, "enamel_alt": 12292, "enamel_ton": 12292, "grunt": 12292}}, {"id": "ws_hid_921_std", "category": "box", "name": "Короб \"Invisible EVO\" Черный до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 8993, "type2": 8993, "type3": 8993, "enamel": 8993, "enamel_alt": 8993, "enamel_ton": 8993, "grunt": 8993}}, {"id": "ws_hid_921_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Черный до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 8993, "type2": 8993, "type3": 8993, "enamel": 8993, "enamel_alt": 8993, "enamel_ton": 8993, "grunt": 8993}}, {"id": "ws_hid_922_std", "category": "box", "name": "Короб \"Invisible EVO\" Черный до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9692, "type2": 9692, "type3": 9692, "enamel": 9692, "enamel_alt": 9692, "enamel_ton": 9692, "grunt": 9692}}, {"id": "ws_hid_922_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Черный до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9692, "type2": 9692, "type3": 9692, "enamel": 9692, "enamel_alt": 9692, "enamel_ton": 9692, "grunt": 9692}}, {"id": "ws_hid_923_std", "category": "box", "name": "Короб \"Invisible EVO\" Черный до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10917, "type2": 10917, "type3": 10917, "enamel": 10917, "enamel_alt": 10917, "enamel_ton": 10917, "grunt": 10917}}, {"id": "ws_hid_923_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Черный до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10917, "type2": 10917, "type3": 10917, "enamel": 10917, "enamel_alt": 10917, "enamel_ton": 10917, "grunt": 10917}}, {"id": "ws_hid_924_std", "category": "box", "name": "Короб \"Invisible EVO\" Черный до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11732, "type2": 11732, "type3": 11732, "enamel": 11732, "enamel_alt": 11732, "enamel_ton": 11732, "grunt": 11732}}, {"id": "ws_hid_924_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Черный до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11732, "type2": 11732, "type3": 11732, "enamel": 11732, "enamel_alt": 11732, "enamel_ton": 11732, "grunt": 11732}}, {"id": "ws_hid_925_std", "category": "box", "name": "Короб \"Invisible EVO\" Черный до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12543, "type2": 12543, "type3": 12543, "enamel": 12543, "enamel_alt": 12543, "enamel_ton": 12543, "grunt": 12543}}, {"id": "ws_hid_925_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Черный до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12543, "type2": 12543, "type3": 12543, "enamel": 12543, "enamel_alt": 12543, "enamel_ton": 12543, "grunt": 12543}}, {"id": "ws_hid_926_std", "category": "box", "name": "Короб \"Invisible EVO\" Покраска по RAL и NCS до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11016, "type2": 11016, "type3": 11016, "enamel": 11016, "enamel_alt": 11016, "enamel_ton": 11016, "grunt": 11016}}, {"id": "ws_hid_926_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Покраска по RAL и NCS до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11016, "type2": 11016, "type3": 11016, "enamel": 11016, "enamel_alt": 11016, "enamel_ton": 11016, "grunt": 11016}}, {"id": "ws_hid_927_std", "category": "box", "name": "Короб \"Invisible EVO\" Покраска по RAL и NCS до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11714, "type2": 11714, "type3": 11714, "enamel": 11714, "enamel_alt": 11714, "enamel_ton": 11714, "grunt": 11714}}, {"id": "ws_hid_927_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Покраска по RAL и NCS до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11714, "type2": 11714, "type3": 11714, "enamel": 11714, "enamel_alt": 11714, "enamel_ton": 11714, "grunt": 11714}}, {"id": "ws_hid_928_std", "category": "box", "name": "Короб \"Invisible EVO\" Покраска по RAL и NCS до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12938, "type2": 12938, "type3": 12938, "enamel": 12938, "enamel_alt": 12938, "enamel_ton": 12938, "grunt": 12938}}, {"id": "ws_hid_928_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Покраска по RAL и NCS до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12938, "type2": 12938, "type3": 12938, "enamel": 12938, "enamel_alt": 12938, "enamel_ton": 12938, "grunt": 12938}}, {"id": "ws_hid_929_std", "category": "box", "name": "Короб \"Invisible EVO\" Покраска по RAL и NCS до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 13753, "type2": 13753, "type3": 13753, "enamel": 13753, "enamel_alt": 13753, "enamel_ton": 13753, "grunt": 13753}}, {"id": "ws_hid_929_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Покраска по RAL и NCS до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 13753, "type2": 13753, "type3": 13753, "enamel": 13753, "enamel_alt": 13753, "enamel_ton": 13753, "grunt": 13753}}, {"id": "ws_hid_930_std", "category": "box", "name": "Короб \"Invisible EVO\" Покраска по RAL и NCS до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 14564, "type2": 14564, "type3": 14564, "enamel": 14564, "enamel_alt": 14564, "enamel_ton": 14564, "grunt": 14564}}, {"id": "ws_hid_930_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Покраска по RAL и NCS до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 14564, "type2": 14564, "type3": 14564, "enamel": 14564, "enamel_alt": 14564, "enamel_ton": 14564, "grunt": 14564}}, {"id": "ws_hid_931_std", "category": "box", "name": "Короб \"Invisible EVO\" Шампань до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9482, "type2": 9482, "type3": 9482, "enamel": 9482, "enamel_alt": 9482, "enamel_ton": 9482, "grunt": 9482}}, {"id": "ws_hid_931_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Шампань до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9482, "type2": 9482, "type3": 9482, "enamel": 9482, "enamel_alt": 9482, "enamel_ton": 9482, "grunt": 9482}}, {"id": "ws_hid_932_std", "category": "box", "name": "Короб \"Invisible EVO\" Шампань до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10181, "type2": 10181, "type3": 10181, "enamel": 10181, "enamel_alt": 10181, "enamel_ton": 10181, "grunt": 10181}}, {"id": "ws_hid_932_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Шампань до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10181, "type2": 10181, "type3": 10181, "enamel": 10181, "enamel_alt": 10181, "enamel_ton": 10181, "grunt": 10181}}, {"id": "ws_hid_933_std", "category": "box", "name": "Короб \"Invisible EVO\" Шампань до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11404, "type2": 11404, "type3": 11404, "enamel": 11404, "enamel_alt": 11404, "enamel_ton": 11404, "grunt": 11404}}, {"id": "ws_hid_933_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Шампань до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11404, "type2": 11404, "type3": 11404, "enamel": 11404, "enamel_alt": 11404, "enamel_ton": 11404, "grunt": 11404}}, {"id": "ws_hid_934_std", "category": "box", "name": "Короб \"Invisible EVO\" Шампань до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12219, "type2": 12219, "type3": 12219, "enamel": 12219, "enamel_alt": 12219, "enamel_ton": 12219, "grunt": 12219}}, {"id": "ws_hid_934_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Шампань до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12219, "type2": 12219, "type3": 12219, "enamel": 12219, "enamel_alt": 12219, "enamel_ton": 12219, "grunt": 12219}}, {"id": "ws_hid_935_std", "category": "box", "name": "Короб \"Invisible EVO\" Шампань до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 13030, "type2": 13030, "type3": 13030, "enamel": 13030, "enamel_alt": 13030, "enamel_ton": 13030, "grunt": 13030}}, {"id": "ws_hid_935_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Шампань до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 13030, "type2": 13030, "type3": 13030, "enamel": 13030, "enamel_alt": 13030, "enamel_ton": 13030, "grunt": 13030}}, {"id": "ws_hid_936_std", "category": "box", "name": "Короб \"Invisible EVO\" Матовое золото до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9482, "type2": 9482, "type3": 9482, "enamel": 9482, "enamel_alt": 9482, "enamel_ton": 9482, "grunt": 9482}}, {"id": "ws_hid_936_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Матовое золото до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 9482, "type2": 9482, "type3": 9482, "enamel": 9482, "enamel_alt": 9482, "enamel_ton": 9482, "grunt": 9482}}, {"id": "ws_hid_937_std", "category": "box", "name": "Короб \"Invisible EVO\" Матовое золото до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10181, "type2": 10181, "type3": 10181, "enamel": 10181, "enamel_alt": 10181, "enamel_ton": 10181, "grunt": 10181}}, {"id": "ws_hid_937_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Матовое золото до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10181, "type2": 10181, "type3": 10181, "enamel": 10181, "enamel_alt": 10181, "enamel_ton": 10181, "grunt": 10181}}, {"id": "ws_hid_938_std", "category": "box", "name": "Короб \"Invisible EVO\" Матовое золото до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11404, "type2": 11404, "type3": 11404, "enamel": 11404, "enamel_alt": 11404, "enamel_ton": 11404, "grunt": 11404}}, {"id": "ws_hid_938_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Матовое золото до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 11404, "type2": 11404, "type3": 11404, "enamel": 11404, "enamel_alt": 11404, "enamel_ton": 11404, "grunt": 11404}}, {"id": "ws_hid_939_std", "category": "box", "name": "Короб \"Invisible EVO\" Матовое золото до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12219, "type2": 12219, "type3": 12219, "enamel": 12219, "enamel_alt": 12219, "enamel_ton": 12219, "grunt": 12219}}, {"id": "ws_hid_939_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Матовое золото до 2750 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12219, "type2": 12219, "type3": 12219, "enamel": 12219, "enamel_alt": 12219, "enamel_ton": 12219, "grunt": 12219}}, {"id": "ws_hid_940_std", "category": "box", "name": "Короб \"Invisible EVO\" Матовое золото до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 13030, "type2": 13030, "type3": 13030, "enamel": 13030, "enamel_alt": 13030, "enamel_ton": 13030, "grunt": 13030}}, {"id": "ws_hid_940_rev", "category": "box", "name": "Короб \"Invisible EVO Reverse\" Матовое золото до 3000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 13030, "type2": 13030, "type3": 13030, "enamel": 13030, "enamel_alt": 13030, "enamel_ton": 13030, "grunt": 13030}}, {"id": "ws_sec42_1039", "category": "box", "name": "Короб \"Secret 42 Reverse\" Шампань до 2000 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10072, "type2": 10072, "type3": 10072, "enamel": 10072, "enamel_alt": 10072, "enamel_ton": 10072, "grunt": 10072}}, {"id": "ws_sec42_1040", "category": "box", "name": "Короб \"Secret 42 Reverse\" Шампань до 2350 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 10806, "type2": 10806, "type3": 10806, "enamel": 10806, "enamel_alt": 10806, "enamel_ton": 10806, "grunt": 10806}}, {"id": "ws_sec42_1041", "category": "box", "name": "Короб \"Secret 42 Reverse\" Шампань до 2500 (комплект 2,5 шт., врезка+45°)", "prices": {"type1": 12091, "type2": 12091, "type3": 12091, "enamel": 12091, "enamel_alt": 12091, "enamel_ton": 12091, "grunt": 12091}}];

  const FALLBACK_DB = {
    meta: {
      price_title: 'Прайс WestStyle (с 01.10.2026)',
      default_markup_pct: 60,
      pin_code: '2304'
    },
    coatings: [
      { id: 'c1', type: 'Тип 1', price_key: 'type1', series: 'Вудекс', color: 'Дуб эссе', rules: {} },
      { id: 'c9', type: 'Эмаль', price_key: 'enamel', series: 'RAL', color: 'Белый (RAL 9003)', rules: {} },
      { id: 'c_grunt_1', type: 'Грунт', price_key: 'grunt', series: 'Грунт под эмаль', color: 'Грунт под покраску / эмаль', rules: {} }
    ],
    collections: [
      {
        name: 'Industrial',
        default_thickness: 42,
        has_default_edge: true,
        std_sizes: { widths: [400, 500, 600, 700, 800, 900], heights: [1800, 1850, 1900, 1950, 2000], thicknesses: [42] },
        width_rules: [{ kind: 'exact_900', fixed_rub: 285 }, { kind: 'range', min: 410, max: 950, pct: 10 }],
        height_rules: [{ min: 2010, max: 2100, pct: 10 }, { min: 2110, max: 2200, pct: 20 }, { min: 2210, max: 2300, pct: 25 }, { min: 2310, max: 2400, pct: 30 }, { min: 2410, max: 2500, pct: 40 }],
        edge_surcharges: { black: 285, champagne: 565, gold: 565, ral: 1690 },
        thick_surcharges: { '42': 3675, '58': 6750, '58_nb': 7875, kp_58: 1125 },
        molding_surcharge: 285,
        ral_single_pct: 70,
        ral_bulk_pct: 30,
        two_tone_enamel_pct: 20,
        models: [
          {
            id: 'Industrial_in40',
            collection: 'Industrial',
            code: 'IN40',
            full_title: 'Industrial — IN40 (Инфинити 40)',
            search_text: 'industrial in40 инфинити 40',
            image: 'images/image138.png',
            notes: ['Молдинг 6 мм (Т-образный), расстояние между молдингами 60 мм. Базовая толщина 42 мм.'],
            variants: [{ label: 'Базовое исполнение', full_name: 'IN40', prices: { type1: 12180, type2: 12600, type3: 14045, enamel: 17240, grunt: 10350 } }]
          }
        ]
      }
    ],
    pogonazh: [
      { id: 'pog_std_tel_70_2150', category: 'casing', name: 'Наличник телескопический 10*70*2150 мм (стандарт)', prices: { type1: 360, type2: 475, type3: 570, enamel: 980, enamel_alt: 1080, enamel_ton: 930 } },
      { id: 'b1', category: 'box', name: 'Комплект короб Телескоп NS 2100 (2,5 шт. с врезкой)', prices: { type1: 2125, type2: 2250, type3: 2695, enamel: 3395, grunt: 2125 } },
      { id: 'e1', category: 'extension', name: 'Добор телескопический 10*90*2070 мм', prices: { type1: 295, type2: 335, type3: 405, enamel: 1095, enamel_alt: 1205, enamel_ton: 1040, grunt: 295 } }
    ],
    hardware: []
  };

  let DB = FALLBACK_DB;
  const DATABASES = {
    weststyle: FALLBACK_DB,
    doorline: null
  };
  let currentTagLogo = 'none';

  const state = {
    factory: 'weststyle',
    collectionIdx: 0,
    modelId: null,
    variantIdx: 0,
    glassSubIdx: 0,
    previewFocus: 'film',
    coatingType: 'type1',
    coatingId: null,
    doorlineFilmName: '',
    moldingColor: '',
    ralMode: 'standard',
    twoToneEnamel: false,
    calcMode: 'leaf',
    hardwareId: '',
    doorlineSelectedHwIds: [],
    doorlineEdgeSides: '2',
    framugaId: '',
    smartThreshold: false,
    smartModelId: 'seal_800',
    smartCutOnly: false,
    reverseMode: false,
    markupPct: 60,
    showFactoryPrice: false,
    devMode: false,
    unlocked: false
  };

  function isDevModeActive() {
    return Boolean(state.unlocked && state.devMode);
  }

  function syncDevModeUi() {
    const devOn = isDevModeActive();
    document.body?.classList.toggle('dev-mode-on', devOn);
    if (!devOn) ACTIVE_FIT_CTX.open = false;
    refreshMainMaskBadges();
    syncFitCalibrationPanel();
    renderColorsForType();
    updateDoorPreviewImage();
  }

  const fmtRub = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU') + ' ₽';

  function normKey(s) {
    return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]/g, '');
  }

  function stripHandlesText(str) {
    return String(str || '')
      .replace(/\s*с ручками:[^\(]*(\([^\)]*\))?/gi, '')
      .replace(/[,;]?\s*ручк[а-яё\s-]*/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  let PHOTO_INDEX = [];
  const PHOTO_INDEX_MAP = new Map();

  let DOORLINE_PHOTO_INDEX = [];
  const DOORLINE_PHOTO_INDEX_MAP = new Map();

  function loadDoorlinePhotoIndexEntries(list) {
    DOORLINE_PHOTO_INDEX = [];
    DOORLINE_PHOTO_INDEX_MAP.clear();
    (Array.isArray(list) ? list : []).forEach(entry => {
      if (!entry || !entry.path) return;
      const colNorm = normToken(entry.collection || '');
      const modRaw = entry.model || '';
      const modCompact = compactModelCode(modRaw);
      const modNoPrefix = modCompact.replace(/^(дг|до|ду)/, '');
      const colorNorm = normToken(entry.color || '');
      const fullMeta = `${entry.folder || ''} ${entry.file || ''} ${entry.variant || ''} ${entry.color || ''}`;
      const rec = {
        path: entry.path,
        collection: colNorm,
        modelCompact: modCompact,
        modelNoPrefix: modNoPrefix,
        isGlazed: /^до/.test(modCompact) || /стекл|сатин|зеркал|лакобел|триплекс|фацет/.test(normToken(fullMeta)),
        isBlind: /^дг/.test(modCompact),
        colorNorm,
        glazingTags: parseGlazingTokens(fullMeta),
        rawMeta: normToken(fullMeta)
      };
      DOORLINE_PHOTO_INDEX.push(rec);
      [modCompact, modNoPrefix].filter(Boolean).forEach(k => {
        if (!DOORLINE_PHOTO_INDEX_MAP.has(k)) DOORLINE_PHOTO_INDEX_MAP.set(k, []);
        const arr = DOORLINE_PHOTO_INDEX_MAP.get(k);
        if (!arr.includes(rec)) arr.push(rec);
      });
    });
  }

  function getDoorlinePhotoPoolForModel(col, model) {
    if (!model || !DOORLINE_PHOTO_INDEX.length) return [];
    const mCompact = compactModelCode(model.code || '');
    const mNoPrefix = mCompact.replace(/^(дг|до|ду)/, '');
    const wantGlazed = /^до/.test(mCompact);
    const wantBlind = /^дг/.test(mCompact);

    let pool = DOORLINE_PHOTO_INDEX_MAP.get(mCompact) || [];
    if (!pool.length && mNoPrefix) {
      pool = DOORLINE_PHOTO_INDEX_MAP.get(mNoPrefix) || [];
    }
    if (!pool.length && mNoPrefix) {
      pool = DOORLINE_PHOTO_INDEX.filter(r => r.modelNoPrefix === mNoPrefix || r.modelCompact === mCompact);
    }
    if (!pool.length) return [];

    // Если есть и ДГ и ДО в одном пуле, фильтруем по типу полотна
    if (wantGlazed) {
      const glazedOnly = pool.filter(r => r.isGlazed || /^до/.test(r.modelCompact));
      if (glazedOnly.length) return glazedOnly;
    } else if (wantBlind) {
      const blindOnly = pool.filter(r => r.isBlind || (!r.isGlazed && !/^до/.test(r.modelCompact)));
      if (blindOnly.length) return blindOnly;
    }
    return pool;
  }

  function cleanDlFilmToken(s) {
    return normToken(s)
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\b(пвх|пэт|экошпон|эмаль|глянец|софт|эво)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function hasDoorlinePhotoForFilm(col, model, filmName) {
    const pool = getDoorlinePhotoPoolForModel(col, model);
    if (!pool.length || !filmName) return false;
    const cTarget = normToken(filmName);
    const cClean = cleanDlFilmToken(filmName);
    if (!cTarget) return false;
    return pool.some(rec => {
      if (rec.colorNorm === cTarget || rec.colorNorm.includes(cTarget) || cTarget.includes(rec.colorNorm) || rec.rawMeta.includes(cTarget)) {
        return true;
      }
      if (cClean && cClean.length >= 3) {
        const rClean = cleanDlFilmToken(rec.colorNorm);
        if (rClean && (rClean === cClean || rClean.includes(cClean) || cClean.includes(rClean))) return true;
      }
      return false;
    });
  }

  function resolveDoorlineDynamicPreview(col, model) {
    const fallbackSrc = resolveModelImage(col, model);
    const pool = getDoorlinePhotoPoolForModel(col, model);
    if (!pool.length) {
      return { src: fallbackSrc, matched: false, details: '' };
    }
    const filmTarget = normToken(state.doorlineFilmName || '');
    const variantObj = getSelectedVariantObj(model);
    const wantGlazing = parseGlazingTokens(variantObj?.full_name || '');

    let best = pool[0];
    let bestScore = -1;
    for (const rec of pool) {
      let score = 1;
      if (filmTarget) {
        const fClean = cleanDlFilmToken(filmTarget);
        const rClean = cleanDlFilmToken(rec.colorNorm);
        if (rec.colorNorm === filmTarget) score += 120;
        else if (rec.colorNorm.includes(filmTarget) || filmTarget.includes(rec.colorNorm) || rec.rawMeta.includes(filmTarget)) score += 95;
        else if (fClean && fClean.length >= 3 && rClean && (rClean === fClean || rClean.includes(fClean) || fClean.includes(rClean))) score += 95;
      }
      if (wantGlazing.length > 0) {
        for (const tag of wantGlazing) {
          if (rec.glazingTags.includes(tag)) score += 25;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        best = rec;
      }
    }

    const matched = bestScore >= 95;
    const details = matched
      ? `плёнка: ${state.doorlineFilmName}`
      : 'базовое HD-фото модели';
    return {
      src: best.path || fallbackSrc,
      matched,
      details
    };
  }

  // Точная привязка фото к моделям и вариантам остекления (папка images/variants/)
  const VARIANT_IMAGE_RULES = [
    // Harmony (HR1 - HR6F)
    { model: /^(hr1|hr1f)$/i, variant: /.*/, src: 'images/harmony/HR1.png' },
    { model: /^hr2$/i, variant: /ст\.?\s*2/i, src: 'images/harmony/HR2_st2.png' },
    { model: /^hr2$/i, variant: /ст\.?\s*1/i, src: 'images/harmony/HR2_st1.png' },
    { model: /^hr2$/i, variant: /ст\.?\s*0/i, src: 'images/harmony/HR2_st0.png' },
    { model: /^(hr3|hr3f)$/i, variant: /.*/, src: 'images/harmony/HR3.png' },
    { model: /^(hr4|hr4f)$/i, variant: /ст\.?\s*2/i, src: 'images/harmony/HR4_st2.png' },
    { model: /^(hr4|hr4f)$/i, variant: /ст\.?\s*1/i, src: 'images/harmony/HR4_st1.png' },
    { model: /^(hr4|hr4f)$/i, variant: /ст\.?\s*0/i, src: 'images/harmony/HR4_st0.png' },
    { model: /^(hr5|hr5f)$/i, variant: /.*/, src: 'images/harmony/HR5.png' },
    { model: /^(hr6|hr6f)$/i, variant: /ст\.?\s*2/i, src: 'images/harmony/HR6_st2.png' },
    { model: /^(hr6|hr6f)$/i, variant: /ст\.?\s*1/i, src: 'images/harmony/HR6_st1.png' },
    { model: /^(hr6|hr6f)$/i, variant: /ст\.?\s*0/i, src: 'images/harmony/HR6_st0.png' }
  ];

  function resolveVariantCustomImage(model, variant) {
    if (!model) return '';
    const mCode = String(model.code || '').trim();
    const vName = String(variant?.full_name || '').trim();
    for (const rule of VARIANT_IMAGE_RULES) {
      if (rule.model.test(mCode) && rule.variant.test(vName)) {
        return rule.src;
      }
    }
    return '';
  }

  function fixCommonTypos(val) {
    return String(val ?? '')
      .replace(/ё/g, 'е')
      .replace(/indastrial|indusrial/gi, 'industrial')
      .replace(/tuch/gi, 'touch')
      .replace(/coverfleks|koverfleks/gi, 'coverflex')
      .replace(/emleir|emleier/gi, 'emlayer')
      .replace(/vudeks|woodex/gi, 'вудекс')
      .replace(/venecia|veneciya/gi, 'venezia')
      .replace(/ekzotika/gi, 'экзотика')
      .trim();
  }

  function normToken(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/\.(jpe?g|png|webp)$/i, '')
      .replace(/межкомнатная[\s_-]*дверь[\s_-]*/gi, '')
      .replace(/дверь[\s_-]*/gi, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeHomoglyphs(s) {
    const map = { 'а': 'a', 'в': 'b', 'е': 'e', 'к': 'k', 'м': 'm', 'н': 'h', 'о': 'o', 'р': 'p', 'с': 'c', 'т': 't', 'у': 'y', 'х': 'x' };
    return String(s || '').replace(/[авекмнорстух]/g, ch => map[ch] || ch);
  }

  function compactModelCode(s) {
    return normalizeHomoglyphs(normToken(s)).replace(/[^a-zа-я0-9]/g, '');
  }

  function parseGlazingTokens(text) {
    const low = normToken(text);
    const tags = [];
    if (/глух|(?:^|[^a-zа-я0-9])дг(?:$|[^a-zа-я0-9])|без\s*стекл/.test(low)) tags.push('blind');
    if (/кризет/.test(low)) tags.push('glass_krizet');
    if (/без\s*рисунк/.test(low)) tags.push('glass_no_pattern');
    if (/с\s*рисунк|рисунок|уф|гравировк/.test(low)) tags.push('glass_pattern');
    if (/фацет/.test(low)) tags.push('glass_facet');
    if (/etereo|этерео/.test(low)) tags.push('glass_etereo');
    if (/dragon|драгон/.test(low)) tags.push('glass_dragon');
    if (/триплекс/.test(low)) tags.push('glass_triplex');
    if (/сатинат|матов/.test(low)) tags.push('glass_satin');
    if (/черн|графит|темн/.test(low)) tags.push('glass_black');
    if (/бел/.test(low)) tags.push('glass_white');
    if (/бронз/.test(low)) tags.push('glass_bronze');
    if (/зеркал/.test(low)) tags.push('glass_mirror');
    const stM = low.match(/(?:^|[^a-zа-я0-9])(?:ст\.?|стекл[оа]?)\s*(?:№\s*)?(\d+)/);
    if (stM) tags.push('glass_st_' + stM[1]);
    const moltM = low.match(/\bmolt\s*(\d+)/);
    if (moltM) tags.push('molt_' + moltM[1]);
    if (/стекл|(?:^|[^a-zа-я0-9])(?:ст|до)(?:$|[^a-zа-я0-9])/.test(low) && tags.length === 0) tags.push('glass_any');
    return tags;
  }

  function isSubsequence(shortStr, fullStr) {
    if (!shortStr || !fullStr) return false;
    let i = 0;
    for (let j = 0; j < fullStr.length && i < shortStr.length; j++) {
      if (shortStr[i] === fullStr[j]) i++;
    }
    return i === shortStr.length;
  }

  function hasFlMarker(text) {
    return /(?:\d\s*(?:fl|фл)|(?:^|[^a-zа-я0-9])(?:fl|фл))(?:$|[^a-zа-я0-9])/i.test(String(text || ''));
  }

  function doesModelOrVariantWantFl(model) {
    if (!model) return false;
    if (hasFlMarker(model.code || '')) return true;
    // Для моделей, объединяющих обычные и FL-варианты (например LVT3), смотрим на выбранный вариант
    if (model.id && model.id === state.modelId) {
      const v = getSelectedVariantObj(model);
      if (v && hasFlMarker(v.full_name || '')) return true;
    }
    return false;
  }

  function getPhotoPoolForModel(col, model) {
    if (!model || !PHOTO_INDEX.length) return [];
    const wantFl = doesModelOrVariantWantFl(model);
    let mCompact = compactModelCode(fixCommonTypos(model.code || ''));
    const colCompact = compactModelCode(fixCommonTypos(col?.name || ''));
    if (!mCompact) return [];
    if (wantFl && !mCompact.endsWith('fl')) mCompact += 'fl';
    else if (!wantFl && mCompact.endsWith('fl')) mCompact = mCompact.slice(0, -2);

    // 1. Точные кандидаты ключа модели (без смешивания INM 3, INFLAIN3, IN 13 и т.д.)
    const exactKeys = new Set([mCompact]);
    const strippedGlassSuffix = String(model.code || '').replace(/\s+(?:etereo\s*glass|dragon\s*glass|фацет(?:\s+сатинат|\s+зеркальный)?|рифл[её]н[а-я]*|рефл[её]н[а-я]*|стекло\b.*|зеркало\b.*)$/i, '').trim();
    if (strippedGlassSuffix && strippedGlassSuffix !== String(model.code || '').trim()) {
      const baseC = compactModelCode(fixCommonTypos(strippedGlassSuffix));
      if (baseC) {
        exactKeys.add(baseC);
        if (colCompact && !baseC.startsWith(colCompact)) exactKeys.add(colCompact + baseC);
      }
    }
    if (colCompact) {
      if (!mCompact.startsWith(colCompact)) {
        exactKeys.add(colCompact + mCompact);
      } else {
        const stripped = mCompact.slice(colCompact.length);
        if (stripped) exactKeys.add(stripped);
      }
    }

    // Особый случай Industrial: "IN MIAVI M" -> "INDUSTRIAL Miavi M", "INM 3" -> "INDUSTRIAL M 3", "INFLAIN1" -> "INDUSTRIAL Flain 1" / "FLAIN 1" / "IFL 1"
    if (colCompact === 'industrial' && /^in(?!s\d)[a-zа-я]/i.test(mCompact)) {
      const noIn = mCompact.slice(2);
      if (noIn) {
        exactKeys.add(noIn);
        exactKeys.add(colCompact + noIn);
      }
      const flainMatch = mCompact.match(/^inflain(\d+[a-zа-я0-9]*)$/i);
      if (flainMatch) {
        const num = flainMatch[1];
        exactKeys.add('flain' + num);
        exactKeys.add('industrialflain' + num);
        exactKeys.add('ifl' + num);
        exactKeys.add('industrialifl' + num);
      }
    }

    // Сокращённые коды прайса (SE 8 -> sensation8, HR 2 -> harmony2, PL 3F -> palladium3f, E 7 -> element7)
    const partsMatch = mCompact.match(/^([a-zа-я]+)(\d+[a-zа-я0-9]*)$/i);
    if (colCompact && partsMatch) {
      const mPrefix = partsMatch[1];
      const mNum = partsMatch[2];
      // Только если префикс является сокращением самой коллекции (например se -> sensation, hr -> harmony),
      // но НЕ подсерией вроде inm / inflain / ins
      if (mPrefix.length <= 3 && isSubsequence(mPrefix, colCompact) && !['inm', 'ins'].includes(mPrefix)) {
        exactKeys.add(colCompact + mNum);
      }
    }

    // Объединяем все совпадения из PHOTO_INDEX_MAP по всем синонимам кода модели
    // (например SE 2 из photos/ + SENSATION 2 из images/, MNS2 + MONSERRAT 2 и т.д.)
    const mergedPool = [];
    const seenPaths = new Set();
    const addIfMatchCol = (r, enforceCol) => {
      if (!r || !r.path || seenPaths.has(r.path)) return;
      if (Boolean(r.isFl) !== wantFl) return;
      if (enforceCol) {
        const rCol = compactModelCode(r.collection || '');
        const colOk = !colCompact || !rCol || rCol === colCompact || rCol.includes(colCompact) || colCompact.includes(rCol);
        if (!colOk) return;
      }
      seenPaths.add(r.path);
      mergedPool.push(r);
    };

    for (const k of exactKeys) {
      const hit = PHOTO_INDEX_MAP.get(k);
      if (hit && hit.length) hit.forEach(r => addIfMatchCol(r, true));
    }

    // Дополняем точным совпадением modelCompact с отсечением префикса коллекции у записи
    PHOTO_INDEX.forEach(r => {
      if (seenPaths.has(r.path)) return;
      if (Boolean(r.isFl) !== wantFl) return;
      const rCol = compactModelCode(r.collection || '');
      const colOk = !colCompact || !rCol || rCol === colCompact || rCol.includes(colCompact) || colCompact.includes(rCol);
      if (!colOk) return;
      if (exactKeys.has(r.modelCompact)) {
        seenPaths.add(r.path);
        mergedPool.push(r);
      } else if (colCompact && r.modelCompact.startsWith(colCompact)) {
        const rNoCol = r.modelCompact.slice(colCompact.length);
        if (exactKeys.has(rNoCol)) {
          seenPaths.add(r.path);
          mergedPool.push(r);
        }
      }
    });

    if (mergedPool.length) return mergedPool;

    // Fallback: если коллекция в папке названа иначе, берём точные ключи без фильтра по коллекции
    for (const k of exactKeys) {
      const hit = PHOTO_INDEX_MAP.get(k);
      if (hit && hit.length) hit.forEach(r => addIfMatchCol(r, false));
    }
    if (mergedPool.length) return mergedPool;

    // 2. Двустороннее сопоставление внутри той же коллекции (например: Enigma 1 <-> EN 1 / EG 1 / E 1)
    if (colCompact && partsMatch) {
      const mPrefix = partsMatch[1];
      const mNum = partsMatch[2];
      const mIsColPrefix = (mPrefix === colCompact) || (mPrefix.length <= 3 && isSubsequence(mPrefix, colCompact) && !['inm', 'ins'].includes(mPrefix));
      if (mIsColPrefix) {
        const byColAndNum = PHOTO_INDEX.filter(r => {
          if (Boolean(r.isFl) !== wantFl) return false;
          const rCol = compactModelCode(r.collection || '');
          const sameCol = rCol && (rCol === colCompact || rCol.includes(colCompact) || colCompact.includes(rCol));
          if (!sameCol) return false;
          const rMod = r.modelCompact.startsWith(colCompact) ? (r.modelCompact.slice(colCompact.length) || r.modelCompact) : r.modelCompact;
          if (rMod === mNum) return true;
          const rm = rMod.match(/^([a-zа-я]+)(\d+[a-zа-я0-9]*)$/i);
          if (!rm) return false;
          const rPref = rm[1], rNum = rm[2];
          if (rNum !== mNum) return false;
          return (rPref === colCompact) || (rPref.length <= 3 && isSubsequence(rPref, colCompact) && !['inm', 'ins'].includes(rPref));
        });
        if (byColAndNum.length) return byColAndNum;
      }
    }

    return [];
  }

  function parseEdgeTokens(text) {
    const low = normToken(text);
    const tags = [];
    if (/(?:^|[^a-zа-я0-9])мч(?:$|[^a-zа-я0-9])|черн.*кромк|кромк.*черн|black/.test(low)) tags.push('black');
    if (/шампан|champagne/.test(low)) tags.push('champagne');
    if (/золот|gold/.test(low)) tags.push('gold');
    if (/(?:^|[^a-zа-я0-9])мат(?:$|[^a-zа-я0-9])|хром|серебр|алюмин|base/.test(low)) tags.push('base');
    if (/ral|рал|в\s*цвет/.test(low)) tags.push('ral');
    return tags;
  }

  function parsePhotoGlazingMeta(fileAndVariantText) {
    // Очищаем явные цвета плёнок/выкрасов, чтобы слова «белый», «сияние», «графит» в названии плёнки не путались со стеклом
    const rawLow = normToken(fileAndVariantText);
    const cleaned = rawLow
      .replace(/ral\s*(?:тон\s*)?(?:белый|бел[а-я]*|\d{4})/gi, ' ')
      .replace(/ncs\s*s?\s*\d{4}[\s-]*[a-z]\d{2}[a-z]?/gi, ' ')
      .replace(/агатов[а-я]*\s+сияние/gi, ' ')
      .replace(/бел(?:ая|ое|ый)\s+(?:вуаль|ночь|дерево|глянец|матовый|софт)/gi, ' ')
      .replace(/(?:^|\s)cv\s+белый/gi, ' ')
      .replace(/бетон\s+(?:графит|лайт|темный|белый)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    let pattern = null;
    const stMatch = cleaned.match(/(?:^|[^a-zа-я0-9])(?:ст\.?|стекл[оа]?)\s*(?:№\s*)?(\d+)/);
    if (stMatch) {
      pattern = 'st_' + stMatch[1];
    } else if (/без\s*рисунк/.test(cleaned)) {
      pattern = 'st_0';
    } else if (/(?:^|[^a-zа-я0-9])уф(?:$|[^a-zа-я0-9])/.test(cleaned)) {
      pattern = 'uf';
    } else if (/фацет/.test(cleaned)) {
      pattern = 'facet';
    } else {
      const mMatch = cleaned.match(/molto?\s*(\d+)/);
      if (mMatch) pattern = 'molt_' + mMatch[1];
    }

    let colorKind = null;
    const hasFacet = /фацет/.test(cleaned);
    if (/графитов[а-я]*\s*зеркал|зеркал[а-я]*\s*(?:сатин\s*)?графит/.test(cleaned)) {
      colorKind = 'mirror_graphite';
    } else if (/бронзов[а-я]*\s*зеркал|зеркал[а-я]*\s*(?:сатин\s*)?бронз/.test(cleaned)) {
      colorKind = 'mirror_bronze';
    } else if (/зеркал|сияние/.test(cleaned)) {
      colorKind = 'mirror_silver';
    } else if (/графит[а-я]*\s*триплекс/.test(cleaned) && !/сатин/.test(cleaned)) {
      colorKind = 'graphite_gloss';
    } else if (/графит[а-я]*\s*(?:сатин|триплекс|стекл|матов)|(?:сатин[а-я]*|стекл[а-я]*)\s*графит/.test(cleaned)) {
      colorKind = 'graphite_satin';
    } else if (/бронз[а-я]*\s*(?:сатин|триплекс|стекл|матов)|(?:сатин[а-я]*|стекл[а-я]*)\s*бронз/.test(cleaned)) {
      colorKind = 'bronze_satin';
    } else if (/ч[её]рн[а-я]*\s*(?:триплекс|стекл|лакобел|lacobel|сатин)|(?:триплекс|стекл[а-я]*|lacobel)\s*ч[её]рн/.test(cleaned)) {
      colorKind = 'black_gloss';
    } else if (/белоснеж[а-я]*\s*(?:триплекс|стекл)|lacobel\s*(?:бел|аляск|молоч)/.test(cleaned)) {
      colorKind = 'milky_white';
    } else if (/бел(?:ое|ый|ая)\s*(?:сатин|триплекс|стекл|матов)|(?:сатин[а-я]*|триплекс)\s*бел/.test(cleaned)) {
      colorKind = 'white_satin';
    } else if (/прозрач|etereo|этерео|dragon|драгон/.test(cleaned)) {
      colorKind = 'clear_glass';
    }

    // Заводские фото MONSERRAT 2 / 4 из папки images/ (сатинат/триплекс/сияние без пометки «без рисунка») имеют тройную гравировку ст.1
    if (!pattern && colorKind && /(?:monserrat|mns)\s*[24]\b/.test(cleaned)) {
      pattern = 'st_1';
    }

    return { colorKind, pattern, facet: hasFacet };
  }

  function registerPhotoEntry(entry) {
    if (!entry || !entry.path) return;
    const colNorm = normToken(entry.collection || '');
    const modRaw = entry.model || '';
    const pathBase = String(entry.path || '').split('/').pop() || '';
    const flSource = `${modRaw} ${entry.folder || ''} ${entry.file || ''} ${pathBase} ${entry.color || ''}`;
    const isFl = hasFlMarker(flSource);

    let modCompact = compactModelCode(modRaw).replace(/фл$/i, 'fl');
    if (isFl && modCompact && !modCompact.endsWith('fl')) {
      modCompact += 'fl';
    }

    let colorNorm = normToken(entry.color || '');
    if (isFl && colorNorm) {
      colorNorm = colorNorm.replace(/(?:^|\s)(?:fl|фл)(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').trim();
    }

    const fullMeta = `${entry.folder || ''} ${entry.file || ''} ${pathBase} ${entry.variant || ''} ${entry.edge || ''} ${entry.color || ''}`;
    const glazingTags = entry.glazingTags || parseGlazingTokens(fullMeta);
    const edgeTags = entry.edgeTags || parseEdgeTokens(fullMeta);
    const photoGlass = parsePhotoGlazingMeta(`${entry.file || ''} ${pathBase} ${entry.variant || ''}`);

    const rec = {
      path: entry.path,
      collection: colNorm,
      modelCompact: modCompact,
      isFl,
      colorNorm,
      glazingTags,
      edgeTags,
      photoGlass,
      rawMeta: normToken(fullMeta)
    };
    PHOTO_INDEX.push(rec);
    if (modCompact) {
      if (!PHOTO_INDEX_MAP.has(modCompact)) PHOTO_INDEX_MAP.set(modCompact, []);
      PHOTO_INDEX_MAP.get(modCompact).push(rec);
    }
  }

  function loadPhotoIndexEntries(list) {
    PHOTO_INDEX = [];
    PHOTO_INDEX_MAP.clear();
    (Array.isArray(list) ? list : []).forEach(registerPhotoEntry);
  }

  const CUSTOM_MANUAL_PHOTOS = [
    {
      collection: 'Sensation',
      model: 'SE 1FL',
      file: 'SE 1 FL.png',
      candidates: [
        'images/SENSATION/SE 1 FL.png',
        'images/Sensation/SE 1 FL.png',
        'images/SE 1 FL.png',
        'photos/Sensation/SE_1FL/SE 1 FL.png',
        'photos/Sensation/SE_1_FL/SE 1 FL.png',
        'photos/Sensation/SE 1 FL.png',
        'SE 1 FL.png'
      ]
    }
  ];

  function probeSingleImagePath(imgPath) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (asset) => {
        if (settled) return;
        settled = true;
        resolve(asset);
      };
      const timer = setTimeout(() => done(null), 2500);
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => {
        clearTimeout(timer);
        if ((im.naturalWidth || 0) > 0) {
          const bb = detectDoorBoundsFromImage(im);
          DOOR_BOUNDS_CACHE.set(imgPath, bb);
          const asset = { img: im, bbox: bb };
          LOADED_IMG_CACHE.set(imgPath, asset);
          done(asset);
        } else {
          done(null);
        }
      };
      im.onerror = () => {
        clearTimeout(timer);
        done(null);
      };
      im.src = encodeURI(imgPath);
    });
  }

  async function probeAndRegisterCustomManualPhotos() {
    for (const item of CUSTOM_MANUAL_PHOTOS) {
      const fLow = String(item.file || '').toLowerCase();
      const alreadyIndexed = PHOTO_INDEX.some(r => {
        const pLow = String(r.path || '').toLowerCase();
        return pLow === fLow || pLow.endsWith('/' + fLow);
      });
      if (alreadyIndexed) continue;

      for (const cand of (item.candidates || [])) {
        const asset = await probeSingleImagePath(cand);
        if (asset) {
          registerPhotoEntry({
            path: cand,
            collection: item.collection,
            model: item.model,
            file: item.file,
            color: ''
          });
          break;
        }
      }
    }
  }

  function indexLocalFolderFiles(fileList) {
    const files = Array.from(fileList || []).filter(f => f.type && f.type.startsWith('image/'));
    files.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    const entries = [];
    for (const file of files) {
      const rel = (file.webkitRelativePath || file.name).replace(/\\/g, '/');
      const parts = rel.split('/').filter(Boolean);
      const fileName = parts[parts.length - 1] || file.name;
      const baseName = fileName.replace(/\.(jpe?g|png|webp)$/i, '').trim();
      const folderModel = parts.length >= 2 ? parts[parts.length - 2] : '';
      const folderCol = parts.length >= 3 ? parts[parts.length - 3] : '';

      // Извлекаем базовый код модели из папки вида "Межкомнатная_дверь_INDASTRIAL_IN40" -> "IN40"
      const cleanFolder = normToken(fixCommonTypos(folderModel));
      const modelCodeGuess = cleanFolder
        .replace(/\b(industrial|moderno|arcana|venezia|мат|мч|мехико|hk|50mm|38mm|42mm|58mm)\b/gi, '')
        .replace(/стекло.*/gi, '')
        .trim() || cleanFolder || baseName;

      let colorGuess = baseName;
      const mNorm = normToken(modelCodeGuess);
      const bNorm = normToken(baseName);
      if (mNorm && bNorm.startsWith(mNorm)) {
        colorGuess = bNorm.slice(mNorm.length).trim();
      }

      entries.push({
        path: URL.createObjectURL(file),
        collection: folderCol,
        model: modelCodeGuess,
        folder: folderModel,
        file: fileName,
        color: colorGuess
      });
    }
    loadPhotoIndexEntries(entries);
  }

  const DYNAMIC_PHOTO_COATINGS = new Map();

  function extractRalNcsCoatingsForModel(col, model) {
    const pool = getPhotoPoolForModel(col, model);
    if (!pool.length) return [];
    const found = new Map();
    for (const rec of pool) {
      const srcText = `${rec.colorNorm || ''} ${rec.rawMeta || ''}`;
      const m = srcText.match(/\b(ral\s*\d{4}|ncs\s*s?\s*\d{4}[\s-]*[a-z]\d{2}[a-z]?)\b/i);
      if (!m) continue;
      let label = m[1].toUpperCase().replace(/\s+/g, ' ').trim();
      // Форматируем NCS аккуратно: "NCS S 6010 B10G" -> "NCS S 6010-B10G"
      label = label.replace(/^(NCS\s+S?\s*\d{4})\s+([A-Z]\d{2}[A-Z]?)$/i, '$1-$2');
      const key = normKey(label);
      if (!found.has(key)) {
        const isBaseRal = /\b(9003|7038|9010)\b/.test(label);
        const obj = {
          id: 'c_photo_enamel_' + key,
          type: 'Эмаль',
          price_key: 'enamel',
          series: isBaseRal ? 'Базовая эмаль' : 'Индивидуальная эмаль (+70%)',
          color: label,
          isIndividualRal: !isBaseRal,
          isPhotoEnamel: true,
          rules: {}
        };
        found.set(key, obj);
        DYNAMIC_PHOTO_COATINGS.set(obj.id, obj);
      }
    }
    return Array.from(found.values());
  }

  function getSelectedCoatingObj() {
    return (DB.coatings || []).find(c => c.id === state.coatingId) || DYNAMIC_PHOTO_COATINGS.get(state.coatingId) || null;
  }

  function getSelectedVariantObj(model) {
    if (!model || !Array.isArray(model.variants)) return null;
    return model.variants[state.variantIdx] || model.variants[0] || null;
  }

  function extractGlassSubOptions(fullName) {
    const raw = String(fullName || '').trim();
    const low = raw.toLowerCase().replace(/ё/g, 'е');
    if (!low) return [];
    // Не разбиваем двухсторонний триплекс ("Зеркало/Зеркало", "Черное + Зеркало")
    if (low.includes('триплекс') || low.includes('зеркало/зеркало')) return [];

    const hasGrav = /гравировк/.test(low);
    const hasUf = /уф[\s-]*печат/.test(low);
    const suffix = hasGrav ? ' (гравировка)' : (hasUf ? ' (УФ-печать)' : '');

    const found = [];
    const addIf = (re, key, label, kind) => {
      const m = low.match(re);
      if (m && !found.some(x => x.key === key)) {
        found.push({ pos: m.index || 0, key, label: label + suffix, kind });
      }
    };

    const isLacobel = low.includes('lacobel') || low.includes('лакобел');
    const isMatelac = low.includes('matelac') || low.includes('мателак');

    if (isMatelac) {
      let hasSpecific = false;
      if (/аляск|бел/.test(low)) {
        addIf(/аляск|бел/, 'matelac_alaska', 'Matelac Аляска сатин', 'matelac_alaska');
        hasSpecific = true;
      }
      if (/черн/.test(low)) {
        addIf(/черн/, 'matelac_black', 'Matelac Черное сатин', 'matelac_black');
        hasSpecific = true;
      }
      if (!hasSpecific) {
        return [
          { key: 'matelac_alaska', label: 'Matelac Аляска сатин' + suffix, kind: 'matelac_alaska' },
          { key: 'matelac_black', label: 'Matelac Черное сатин' + suffix, kind: 'matelac_black' }
        ];
      }
    }

    if (isLacobel) {
      addIf(/бел(?:ое|ый|ая)/, 'lacobel_white', 'Lacobel Белое', 'lacobel_white');
      addIf(/черн(?:ое|ый|ая)/, 'lacobel_black', 'Lacobel Черное', 'lacobel_black');
      addIf(/аляск[а-я]*/, 'lacobel_alaska', 'Lacobel Аляска', 'lacobel_alaska');
      addIf(/коричнев[а-я]*/, 'lacobel_brown', 'Lacobel Коричневый', 'lacobel_brown');
      addIf(/молочн[а-я]*/, 'lacobel_milk', 'Lacobel Молочный', 'lacobel_milk');
      addIf(/шамуа/, 'lacobel_chamois', 'Lacobel Шамуа', 'lacobel_chamois');
    }

    addIf(/графитов[а-я]*\s+зеркал[а-я]*/, 'mirror_graphite', 'Графитовое зеркало', 'mirror_graphite');
    addIf(/зеркал[а-я]*\s+сатин\s+графит/, 'mirror_satin_graphite', 'Зеркало сатин графит', 'mirror_satin_graphite');
    addIf(/зеркал[а-я]*\s+сатин\s+бронз[а-я]*/, 'mirror_satin_bronze', 'Зеркало сатин бронза', 'mirror_satin_bronze');

    const cleanedMirrors = low
      .replace(/графитов[а-я]*\s+зеркал[а-я]*/g, ' ')
      .replace(/зеркал[а-я]*\s+сатин\s+(?:графит|бронз[а-я]*)/g, ' ');
    const plainMirrorM = cleanedMirrors.match(/(?:^|[^а-яa-z])зеркал[оа](?:$|[^а-яa-z])/);
    if (plainMirrorM && !found.some(x => x.key === 'mirror_silver')) {
      found.push({ pos: plainMirrorM.index || 0, key: 'mirror_silver', label: 'Зеркало 4 мм' + suffix, kind: 'mirror_silver' });
    }

    if (isLacobel && found.length === 0) {
      return [
        { key: 'lacobel_white', label: 'Lacobel Белое' + suffix, kind: 'lacobel_white' },
        { key: 'lacobel_black', label: 'Lacobel Черное' + suffix, kind: 'lacobel_black' },
        { key: 'lacobel_alaska', label: 'Lacobel Аляска' + suffix, kind: 'lacobel_alaska' }
      ];
    }

    found.sort((a, b) => a.pos - b.pos);
    return found.length > 1 ? found : [];
  }

  function getSelectedGlassSubOption(model) {
    const v = getSelectedVariantObj(model);
    if (!v) return null;
    const subs = extractGlassSubOptions(v.full_name || '');
    if (!subs.length) return null;
    const idx = Math.max(0, Math.min(subs.length - 1, Number(state.glassSubIdx) || 0));
    return subs[idx] || subs[0];
  }

  function getEffectiveVariantName(model) {
    const v = getSelectedVariantObj(model);
    if (!v) return '';
    const sub = getSelectedGlassSubOption(model);
    if (sub) {
      const code = String(model?.code || '').trim();
      return code ? `${code} — ${sub.label}` : sub.label;
    }
    return v.full_name || '';
  }

  function isPhotoFramuga(rec) {
    if (!rec) return false;
    const txt = `${rec.path || ''} ${rec.rawMeta || ''}`.toLowerCase();
    return /(?:фальш[\s_-]*)?фрамуг|framuga/.test(txt);
  }

  function isExcludedDoorPhoto(col, model, rec, allowFramuga = false) {
    if (!rec) return false;
    if (!allowFramuga && isPhotoFramuga(rec)) return true;
    // IN40 в цвете Макиато имеет ошибочное превью с фальш-фрамугой — исключаем его при обычном просмотре
    const mComp = compactModelCode(model?.code || '');
    if (!allowFramuga && mComp === 'in40') {
      const txt = `${rec.colorNorm || ''} ${rec.rawMeta || ''} ${rec.path || ''}`.toLowerCase();
      if ((txt.includes('макиато') || txt.includes('macchiato')) && !/clean|normal|noframuga|без[\s_-]*фрамуг/.test(txt)) {
        return true;
      }
    }
    return false;
  }

  function hasPhotoForColor(col, model, coatingObj) {
    const pool = getPhotoPoolForModel(col, model);
    if (!pool.length || !coatingObj) return false;
    const cName = normToken(fixCommonTypos(coatingObj.color || '')).replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+$/g, '').trim();
    if (!cName) return false;
    const wantFramuga = Boolean(document.getElementById('framugaChk')?.checked);
    return pool.some(rec => {
      if (isExcludedDoorPhoto(col, model, rec, wantFramuga)) return false;
      if (rec.colorNorm === cName) return true;
      if (rec.colorNorm && rec.colorNorm.length >= 3 && (rec.colorNorm.includes(cName) || cName.includes(rec.colorNorm))) return true;
      return rec.rawMeta.includes(cName);
    });
  }

  function parseGlassMaterialStyle(variantName) {
    const raw = String(variantName || '');
    const low = normToken(raw);
    if (!low) return null;

    // ДГЗ — глухая с зеркалом (рендерим зеркало); обычная "Глухая" — без стекла
    const isDgz = /(?:^|[^a-zа-я0-9])дгз(?:$|[^a-zа-я0-9])/.test(low);
    if (/глух|без\s*стекл/.test(low) && !isDgz && !/зеркал/.test(low)) return null;

    const hasFacet = /фацет/.test(low);
    const hasFluted = /рифл[её]н|рефл[её]н|флут|fluted|мору|moru/.test(low);
    const hasMirror = isDgz || /зеркал|сияние/.test(low);
    const hasBronze = /бронз/.test(low);
    const hasGraphite = /графит/.test(low);
    const hasBlack = /черн|чёрн/.test(low);
    const hasAlaska = /аляск/.test(low);
    const hasMilk = /молочн/.test(low);
    const hasChamois = /шамуа/.test(low);
    const hasBrown = /коричнев/.test(low);
    const hasSnowWhite = /белоснеж/.test(low);
    const hasWhite = /бел/.test(low);
    const hasEtereo = /etereo|этерео/.test(low);
    const hasDragon = /dragon|драгон/.test(low);
    const hasClear = /прозрач/.test(low);
    const hasMatelac = /matelac|мателак/.test(low);
    const hasSatin = /сатин|матов/.test(low);
    const hasTriplex = /триплекс/.test(low);
    const hasLacobel = /lacobel|лакобел/.test(low);

    let kind = null;
    let label = '';

    if (hasMatelac) {
      if (hasBlack && !hasAlaska && !hasWhite) {
        kind = 'matelac_black';
        label = 'Matelac Черное сатин';
      } else {
        kind = 'matelac_alaska';
        label = 'Matelac Аляска сатин';
      }
    } else if (hasMirror) {
      if (hasGraphite && !hasBlack) {
        kind = hasSatin ? 'mirror_satin_graphite' : 'mirror_graphite';
        label = hasSatin ? 'Зеркало сатин графит' : 'Графитовое зеркало';
      } else if (hasBronze) {
        kind = hasSatin ? 'mirror_satin_bronze' : 'mirror_bronze';
        label = hasSatin ? 'Зеркало сатин бронза' : 'Бронзовое зеркало';
      } else if (hasBlack && !hasWhite && !hasAlaska) {
        kind = 'black_gloss';
        label = 'Чёрное / зеркало';
      } else {
        kind = 'mirror_silver';
        label = hasFacet ? 'Фацет зеркальный' : (isDgz ? 'Зеркало (ДГЗ)' : 'Зеркало 4 мм');
      }
    } else if (hasLacobel) {
      if (hasBrown) {
        kind = 'lacobel_brown';
        label = 'Lacobel Коричневый';
      } else if (hasChamois) {
        kind = 'lacobel_chamois';
        label = 'Lacobel Шамуа';
      } else if (hasMilk) {
        kind = 'lacobel_milk';
        label = 'Lacobel Молочный';
      } else if (hasBlack) {
        kind = 'lacobel_black';
        label = 'Lacobel Черное';
      } else if (hasAlaska) {
        kind = 'lacobel_alaska';
        label = 'Lacobel Аляска';
      } else {
        kind = 'lacobel_white';
        label = 'Lacobel Белое';
      }
    } else if (hasChamois) {
      kind = 'lacobel_chamois';
      label = 'Lacobel Шамуа';
    } else if (hasBrown) {
      kind = 'lacobel_brown';
      label = 'Lacobel Коричневый';
    } else if (hasMilk) {
      kind = 'lacobel_milk';
      label = 'Lacobel Молочный';
    } else if (hasAlaska) {
      kind = hasSatin ? 'matelac_alaska' : 'lacobel_alaska';
      label = hasSatin ? 'Matelac Аляска сатин' : 'Lacobel Аляска';
    } else if (hasBlack && !hasWhite) {
      kind = hasSatin ? 'matelac_black' : 'black_gloss';
      label = hasSatin ? 'Черное сатин' : (hasTriplex ? 'Чёрный триплекс' : 'Чёрное стекло');
    } else if (hasGraphite) {
      kind = (hasTriplex && !hasSatin) ? 'graphite_gloss' : 'graphite_satin';
      label = kind === 'graphite_gloss' ? 'Графитовый триплекс' : 'Графит сатинат';
    } else if (hasBronze) {
      kind = 'bronze_satin';
      label = 'Бронза сатинат';
    } else if (hasSnowWhite) {
      kind = 'milky_white';
      label = 'Белоснежное';
    } else if (hasEtereo) {
      kind = 'etereo_glass';
      label = 'Etereo Glass';
    } else if (hasDragon) {
      kind = 'dragon_glass';
      label = 'Dragon Glass';
    } else if (hasClear) {
      kind = 'clear_glass';
      label = hasFacet ? 'Фацет прозрачный' : 'Прозрачное';
    } else if (hasWhite || hasSatin) {
      kind = 'white_satin';
      label = hasFacet ? 'Фацет сатинат белый' : 'Белое сатинат';
    } else if (hasFluted) {
      kind = 'clear_glass';
      label = 'Рифлёное стекло';
    } else {
      return null;
    }

    if (hasFluted && !/рифл/i.test(label)) {
      label += ' (рифлёное)';
    }

    return {
      kind,
      facet: hasFacet,
      fluted: hasFluted,
      label,
      cacheKey: `${kind}${hasFacet ? '_facet' : ''}${hasFluted ? '_fluted' : ''}`
    };
  }

  function parseVariantGlassPattern(variantName) {
    const low = normToken(variantName);
    const stM = low.match(/(?:^|[^a-zа-я0-9])(?:ст\.?|стекл[оа]?)\s*(?:№\s*)?(\d+)/);
    if (stM) return 'st_' + stM[1];
    if (/без\s*рисунк/.test(low)) return 'st_0';
    if (/(?:^|[^a-zа-я0-9])уф(?:$|[^a-zа-я0-9])/.test(low)) return 'uf';
    if (/фацет/.test(low)) return 'facet';
    const moltM = low.match(/molto?\s*(\d+)/);
    if (moltM) return 'molt_' + moltM[1];
    return null;
  }

  function formatPatternShort(pat) {
    if (!pat) return '';
    if (pat === 'st_0') return 'ст. 0';
    if (pat.startsWith('st_')) return 'ст. ' + pat.slice(3);
    if (pat === 'uf') return 'УФ';
    if (pat === 'facet') return 'фацет';
    if (pat.startsWith('molt_')) return 'Molto ' + pat.slice(5);
    return pat;
  }

  function photoMatchesGlassColor(rec, glassStyle) {
    if (!rec || !glassStyle) return false;
    const pg = rec.photoGlass || parsePhotoGlazingMeta(rec.rawMeta || '');
    if (glassStyle.facet && !pg.facet) return false;
    if (glassStyle.fluted && !/рифл[её]н|рефл[её]н|флут|fluted|мору|moru/i.test(rec.rawMeta || '')) return false;
    if (!pg.colorKind) return false;
    if (pg.colorKind === glassStyle.kind) return true;
    if (glassStyle.kind === 'milky_white' && pg.colorKind === 'white_satin') return false;
    if (glassStyle.kind === 'graphite_gloss' && pg.colorKind === 'graphite_satin') return false;
    return false;
  }

  function photoMatchesGlassPattern(rec, wantPattern) {
    if (!wantPattern) return true;
    const pg = rec?.photoGlass || parsePhotoGlazingMeta(rec?.rawMeta || '');
    if (wantPattern === 'st_0') {
      return pg.pattern === 'st_0' || (!pg.pattern && Boolean(pg.colorKind));
    }
    return pg.pattern === wantPattern;
  }

  const CLEAN_SOLID_GLASS_KINDS = new Set([
    'lacobel_white', 'lacobel_alaska', 'lacobel_black', 'lacobel_brown', 'lacobel_milk', 'lacobel_chamois',
    'matelac_alaska', 'matelac_black', 'mirror_silver', 'mirror_graphite', 'mirror_satin_graphite', 'mirror_satin_bronze',
    'etereo_glass', 'dragon_glass'
  ]);

  function hasCleanGeometricEngraving(modelCode, wantPattern) {
    if (wantPattern !== 'st_1') return false;
    const mc = String(modelCode || '').toLowerCase().trim();
    return /^(?:mns|monserrat)\s*[24]\b/.test(mc) || /^(?:se|sensation)\s*2\b/.test(mc);
  }

  function findBestGlassDonor(pool, glassStyle, wantPattern, maskRec, modelCode = '') {
    if (!Array.isArray(pool) || !pool.length || !glassStyle) return null;
    // Etereo Glass и Dragon Glass имеют собственную особую текстуру (не берём обычный сатинат-донор, чтобы не потерять фактуру)
    if (glassStyle.kind === 'etereo_glass' || glassStyle.kind === 'dragon_glass') {
      return null;
    }
    // Для Monserrat 2/4 и Sensation 2 (ст.0 и ст.1) рендерим чистую векторную гравировку без риска переноса ручки со старого фото
    const mcLow = String(modelCode || '').toLowerCase().trim();
    const isCleanGeoModel = /^(?:mns|monserrat)\s*[24]\b/.test(mcLow) || /^(?:se|sensation)\s*2\b/.test(mcLow);
    if (isCleanGeoModel && (!wantPattern || wantPattern === 'st_0' || wantPattern === 'st_1')) {
      return null;
    }
    // Для чистых стёкол Lacobel / Matelac / Зеркал без гравировки рендерим идеально чисто без бликов, размытия и отпечатков
    if (CLEAN_SOLID_GLASS_KINDS.has(glassStyle.kind) && (!wantPattern || wantPattern === 'st_0')) {
      return null;
    }
    const maskIsImages = String(maskRec?.imagePath || '').startsWith('images/');
    let bestDonor = null;
    let bestScore = -1;
    let bestMode = null;

    for (const rec of pool) {
      const pg = rec.photoGlass || parsePhotoGlazingMeta(rec.rawMeta || '');
      if (!pg.colorKind && !pg.pattern) continue;

      const colorOk = photoMatchesGlassColor(rec, glassStyle);
      const patOk = photoMatchesGlassPattern(rec, wantPattern);
      const sameSrcFolder = (rec.path.startsWith('images/') === maskIsImages);
      const isWhiteBase = (pg.colorKind === 'white_satin' || pg.colorKind === 'milky_white');

      // 1. Идеальный донор: совпадает и рисунок (ст.0/1/2/3...), и цвет стекла -> вырезаем 1-в-1 без перекраски!
      if (patOk && colorOk) {
        let sc = 1000 + (sameSrcFolder ? 50 : 0);
        if (wantPattern === 'st_0' && pg.pattern === 'st_0') sc += 30;
        if (sc > bestScore) {
          bestScore = sc;
          bestDonor = rec;
          bestMode = 'direct';
        }
        continue;
      }

      // 2. Донор рисунка (фрезеровки ст.1/2/3...): рисунок совпадает, но цвет другой (например Белое ст.2 -> перекрашиваем в Графит/Бронзу сохраняя фрезеровку!)
      if (wantPattern && wantPattern !== 'st_0' && patOk) {
        let sc = 700 + (isWhiteBase ? 80 : 20) + (sameSrcFolder ? 50 : 0);
        if (sc > bestScore) {
          bestScore = sc;
          bestDonor = rec;
          bestMode = 'recolor';
        }
        continue;
      }

      // 3. Для ст.0 или без рисунка: если нет точного цвета, но есть реальное Белое Сатинат без рисунка -> тонируем его фактуру
      if ((!wantPattern || wantPattern === 'st_0') && patOk && isWhiteBase) {
        let sc = 400 + (pg.pattern === 'st_0' ? 40 : 0) + (sameSrcFolder ? 30 : 0);
        if (sc > bestScore) {
          bestScore = sc;
          bestDonor = rec;
          bestMode = 'recolor';
        }
      }
    }

    if (!bestDonor || !bestMode) return null;
    return {
      rec: bestDonor,
      path: bestDonor.path,
      mode: bestMode // 'direct' | 'recolor'
    };
  }

  function resolveDynamicDoorPreview(col, model) {
    if (state.factory === 'doorline') {
      return resolveDoorlineDynamicPreview(col, model);
    }
    const variantObj = getSelectedVariantObj(model);
    const selectedSubGlass = getSelectedGlassSubOption(model);
    const variantName = selectedSubGlass ? getEffectiveVariantName(model) : (variantObj?.full_name || '');
    const maskRec = getGlassMaskForModel(model);
    const glassStyle = parseGlassMaterialStyle(variantName);
    const wantPattern = parseVariantGlassPattern(variantName);
    const canRenderMask = Boolean(maskRec && Array.isArray(maskRec.shapes) && maskRec.shapes.length > 0 && glassStyle);

    const customVarSrc = resolveVariantCustomImage(model, variantObj);
    const fallbackSrc = customVarSrc || resolveModelImage(col, model);
    const pool = getPhotoPoolForModel(col, model);
    if (!pool.length) {
      const coatingObjEmpty = getSelectedCoatingObj();
      let emptyRecipe = null;
      let emptyScope = '';
      if (coatingObjEmpty?.color) {
        const er = getFilmRecipeForModelAndColor(model, coatingObjEmpty.color);
        if (er && er.donorPath) { emptyRecipe = er; emptyScope = 'model'; }
        else {
          const sw = getGlobalFilmSwatchForColor(coatingObjEmpty.color);
          if (sw && sw.donorPath) { emptyRecipe = sw; emptyScope = 'swatch'; }
        }
      }
      const partsEmpty = [];
      if (emptyRecipe) partsEmpty.push(`плёнка: ${coatingObjEmpty?.color || ''} (${emptyScope === 'model' ? 'перенос' : 'авто-образец'})`);
      if (canRenderMask) partsEmpty.push(`стекло: ${glassStyle.label} (маска)`);
      return {
        src: (emptyRecipe && emptyScope === 'model' && emptyRecipe.targetPath) || fallbackSrc,
        matched: Boolean(customVarSrc || canRenderMask || emptyRecipe),
        details: partsEmpty.length ? partsEmpty.join(' • ') : (customVarSrc ? variantName : ''),
        applyGlassMask: canRenderMask && !customVarSrc,
        applyFilmRecipe: Boolean(emptyRecipe),
        filmRecipe: emptyRecipe,
        filmRecipeScope: emptyScope,
        maskRec,
        glassStyle,
        wantPattern,
        donor: null,
        model
      };
    }

    const coatingObj = getSelectedCoatingObj();
    const colorTarget = normToken(fixCommonTypos(coatingObj?.color || '')).replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+$/g, '').trim();
    const seriesTarget = normToken(fixCommonTypos(coatingObj?.series || ''));

    const wantGlazing = parseGlazingTokens(variantName);
    const edgeMode = document.getElementById('edgeSelect')?.value || 'base';
    const wantEdge = edgeMode && edgeMode !== 'none' ? [edgeMode] : [];
    const wantFramuga = Boolean(document.getElementById('framugaChk')?.checked);

    const activePool = pool.filter(rec => !isExcludedDoorPhoto(col, model, rec, wantFramuga));
    const searchPool = activePool.length ? activePool : pool;

    const maskIsImages = String(maskRec?.imagePath || '').startsWith('images/');
    const specificGlassTags = wantGlazing.filter(t => t !== 'glass_any');
    const wantSt = wantGlazing.find(t => t.startsWith('glass_st_'));
    const focusGlazing = !canRenderMask && state.previewFocus === 'glazing' && wantGlazing.length > 0;

    let best = searchPool[0];
    let bestScore = -1e9;
    let bestColorMatched = false;
    let bestGlazingMatched = false;

    const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const colorWordRe = colorTarget ? new RegExp(`(?:^|[^a-zа-я0-9])${escapeRe(colorTarget)}(?:$|[^a-zа-я0-9])`, 'i') : null;
    for (const rec of searchPool) {
      const rc = rec.colorNorm || '';
      const exactColorHit = Boolean(colorTarget && (rc === colorTarget || (rc && rc.length >= 3 && colorWordRe && colorWordRe.test(rc) && rc.split(' ').length === colorTarget.split(' ').length)));
      const partialColorHit = Boolean(!exactColorHit && colorTarget && (
        (rc && rc.length >= 3 && (rc.includes(colorTarget) || colorTarget.includes(rc))) ||
        (colorWordRe && colorWordRe.test(rec.rawMeta || ''))
      ));
      const colorHit = exactColorHit || partialColorHit;
      const seriesHit = Boolean(!colorHit && seriesTarget && rec.rawMeta.includes(seriesTarget));

      const exactColorGlass = photoMatchesGlassColor(rec, glassStyle);
      const exactPatGlass = photoMatchesGlassPattern(rec, wantPattern);
      const pg = rec.photoGlass || {};
      const patConflict = Boolean(wantPattern && pg.pattern && pg.pattern !== wantPattern);

      let gMatches = 0;
      let gConflicts = 0;
      if (wantGlazing.length > 0) {
        for (const tag of wantGlazing) {
          if (rec.glazingTags.includes(tag) || (tag === 'glass_any' && rec.glazingTags.some(t => t.startsWith('glass_')))) {
            gMatches++;
          }
        }
        if (specificGlassTags.length > 0) {
          for (const rTag of rec.glazingTags) {
            if (rTag.startsWith('glass_') && rTag !== 'glass_any' && !wantGlazing.includes(rTag)) {
              gConflicts++;
            }
          }
        }
      }

      const glazingHit = Boolean(exactColorGlass && exactPatGlass);
      let score = 1;

      if (focusGlazing) {
        if (exactColorGlass && exactPatGlass) score += 500;
        else if (exactPatGlass && wantPattern) score += 260;
        else if (exactColorGlass) score += 200;
        if (patConflict) score -= 220;
        if (gMatches > 0) score += gMatches * 40;
        score -= gConflicts * 40;
        if (colorHit) score += 60;
        else if (seriesHit) score += 15;
      } else {
        // Приоритет — выбранная плёнка (точное совпадение выше частичного, чтобы «Серый» не путался с «Дуб серый»)
        if (exactColorHit) score += 720;
        else if (partialColorHit) score += 520;
        else if (seriesHit) score += 80;

        if (exactColorGlass && exactPatGlass) score += 180;
        else {
          if (exactColorGlass) score += 70;
          if (exactPatGlass && wantPattern) score += 90;
          if (patConflict) score -= 60;
        }
        // Если плёнка есть в обеих папках (images/ и photos/) — при равных прочих предпочитаем родную папку маски (0 px сдвиг)
        if (canRenderMask && (rec.path.startsWith('images/') === maskIsImages)) {
          score += 45;
        }
      }

      if (wantEdge.length > 0 && wantEdge.some(tag => rec.edgeTags.includes(tag))) {
        score += 25;
      }

      if (score > bestScore) {
        bestScore = score;
        best = rec;
        bestColorMatched = colorHit;
        bestGlazingMatched = glazingHit;
      }
    }

    // 1. Индивидуальный рецепт модели имеет высший приоритет (позволяет перекрыть дефектное фото через «Перенос плёнок»).
    // 2. Глобальный образец (swatch) применяется, если реального фото этой плёнки нет.
    // 3. Если фото было исключено (например IN40 Макиато с фальш-фрамугой), автоматически переносим плёнку с чистого донора на нормальное полотно.
    let filmRecipe = null;
    let filmRecipeScope = '';
    if (coatingObj?.color) {
      const exactRecipe = getFilmRecipeForModelAndColor(model, coatingObj.color);
      if (exactRecipe && exactRecipe.donorPath) {
        filmRecipe = exactRecipe;
        filmRecipeScope = 'model';
      } else if (!bestColorMatched) {
        const swatchRecipe = getGlobalFilmSwatchForColor(coatingObj.color);
        if (swatchRecipe && swatchRecipe.donorPath) {
          filmRecipe = swatchRecipe;
          filmRecipeScope = 'swatch';
        } else if (!wantFramuga && compactModelCode(model?.code || '') === 'in40' && /макиато|macchiato/i.test(colorTarget)) {
          const macDonors = getDonorPhotosForFilm(coatingObj.color);
          const cleanDonor = macDonors.find(d => !isExcludedDoorPhoto(col, model, d, false)) || macDonors[0];
          if (cleanDonor && cleanDonor.path) {
            filmRecipe = {
              ...getDefaultFilmRecipe('', cleanDonor.path),
              sampleBox: { x: 0.72, y: 0.36, w: 0.14, h: 0.44 },
              filmName: coatingObj.color,
              updatedAt: 'auto_in40_macchiato_v1'
            };
            filmRecipeScope = 'swatch';
          }
        }
      }
    }

    let chosenSrc = best.path || fallbackSrc;
    let chosenRec = best;
    const wantFlModel = doesModelOrVariantWantFl(model);
    if (filmRecipe) {
      const targetPathOk = Boolean(
        filmRecipeScope === 'model' &&
        filmRecipe.targetPath &&
        hasFlMarker(filmRecipe.targetPath) === wantFlModel &&
        !/^images\/image\d+\.png$/i.test(filmRecipe.targetPath)
      );
      if (targetPathOk) {
        chosenSrc = filmRecipe.targetPath;
        const foundRec = pool.find(r => r.path === filmRecipe.targetPath);
        if (foundRec) chosenRec = foundRec;
      } else {
        const bestBlank = getBestBlankCandidatesForModel(col, model)[0];
        if (bestBlank) {
          chosenSrc = bestBlank.path;
          chosenRec = bestBlank;
        }
      }
    }

    const applyFilmRecipe = Boolean(filmRecipe);
    // Если пользователь выбрал конкретное стекло внутри группы (Lacobel/Matelac/Зеркало) и маска есть — всегда рендерим чистое стекло по маске
    const exactPhotoGlass = Boolean(!applyFilmRecipe && !selectedSubGlass && glassStyle && photoMatchesGlassColor(chosenRec, glassStyle) && photoMatchesGlassPattern(chosenRec, wantPattern));
    const applyGlassMask = canRenderMask && !exactPhotoGlass;
    const donor = applyGlassMask ? findBestGlassDonor(pool, glassStyle, wantPattern, maskRec, model?.code || '') : null;

    const infoParts = [];
    const patShort = formatPatternShort(wantPattern);
    if (applyFilmRecipe) {
      infoParts.push(`плёнка: ${coatingObj?.color || filmRecipe.filmName || ''} (${filmRecipeScope === 'model' ? 'перенос' : 'авто-образец'})`);
      if (applyGlassMask) {
        if (donor && donor.mode === 'direct') infoParts.push(`стекло: ${glassStyle.label}${patShort ? ' ' + patShort : ''} (реальное)`);
        else if (donor && donor.mode === 'recolor') infoParts.push(`стекло: ${glassStyle.label}${patShort ? ' ' + patShort : ''} (фрезеровка)`);
        else infoParts.push(`стекло: ${glassStyle.label}${patShort ? ' ' + patShort : ''} (маска)`);
      }
    } else if (applyGlassMask) {
      if (bestColorMatched && coatingObj?.color) infoParts.push(`плёнка: ${coatingObj.color}`);
      else infoParts.push('базовое фото модели');
      if (donor && donor.mode === 'direct') {
        infoParts.push(`стекло: ${glassStyle.label}${patShort ? ' ' + patShort : ''} (реальное фото стекла)`);
      } else if (donor && donor.mode === 'recolor') {
        infoParts.push(`стекло: ${glassStyle.label}${patShort ? ' ' + patShort : ''} (фрезеровка + тонировка)`);
      } else {
        infoParts.push(`стекло: ${glassStyle.label}${patShort ? ' ' + patShort : ''} (маска)`);
      }
    } else if (exactPhotoGlass) {
      if (bestColorMatched && coatingObj?.color) infoParts.push(`плёнка: ${coatingObj.color}`);
      else infoParts.push('базовое фото модели');
      infoParts.push(`остекление: ${variantName} (реальное фото)`);
    } else if (focusGlazing) {
      if (bestGlazingMatched) {
        infoParts.push(`стекло: ${variantName}`);
        if (bestColorMatched && coatingObj?.color) infoParts.push(`плёнка: ${coatingObj.color}`);
        else infoParts.push('показан образец стекла');
      } else {
        if (bestColorMatched && coatingObj?.color) infoParts.push(`плёнка: ${coatingObj.color}`);
        else infoParts.push('базовое фото модели');
        if (variantName) infoParts.push(`остекление: ${variantName}`);
      }
    } else {
      if (bestColorMatched && coatingObj?.color) infoParts.push(`плёнка: ${coatingObj.color}`);
      else infoParts.push('базовое фото модели');
      if (variantName && modelHasGlazing(model) && bestGlazingMatched) {
        infoParts.push(`остекление: ${variantName}`);
      }
    }
    if (wantEdge.length > 0) {
      const edgeLbl = document.getElementById('edgeSelect')?.selectedOptions?.[0]?.textContent || edgeMode;
      infoParts.push(`кромка: ${edgeLbl}`);
    }

    return {
      src: chosenSrc,
      matched: (applyFilmRecipe || applyGlassMask || exactPhotoGlass) ? true : (focusGlazing ? (bestGlazingMatched || bestColorMatched) : bestColorMatched),
      details: infoParts.join(' • '),
      applyGlassMask,
      applyFilmRecipe,
      filmRecipe,
      filmRecipeScope,
      maskRec,
      glassStyle,
      wantPattern,
      donor,
      model
    };
  }

  function ensurePreviewStyles() {
    if (document.getElementById('previewEnhancementStyle')) return;
    const st = document.createElement('style');
    st.id = 'previewEnhancementStyle';
    st.textContent = `
      .hero-card-with-badge {
        position: relative !important;
      }
      body.dev-mode-on .hero-card-with-badge {
        padding-bottom: 42px !important;
      }
      body:not(.dev-mode-on) #previewMatchBadge,
      body:not(.dev-mode-on) #btnToggleMaskFit,
      body:not(.dev-mode-on) #maskFitCalibPanel,
      body:not(.dev-mode-on) #modelMaskStatusBadge,
      body:not(.dev-mode-on) #testPhotosLoaderWrap {
        display: none !important;
      }
      .hero-layout-fixed {
        display: flex !important;
        align-items: center !important;
        gap: 24px !important;
      }
      .hero-img-box {
        flex: 0 0 auto !important;
        width: auto !important;
        min-width: 160px !important;
        max-width: 260px !important;
        height: 380px !important;
        padding: 0 !important;
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        overflow: hidden !important;
        box-sizing: border-box !important;
      }
      .hero-layout-fixed > :not(.hero-img-box):not(#previewMatchBadge) {
        flex: 1 1 auto !important;
        min-width: 0 !important;
      }
      #modelImg {
        width: auto !important;
        height: 100% !important;
        max-width: 100% !important;
        max-height: 100% !important;
        object-fit: contain !important;
        object-position: center center !important;
        border-radius: 6px !important;
        transform: none !important;
        transition: transform 0.2s ease;
      }
      .hero-img-box:hover #modelImg {
        transform: scale(1.03) !important;
      }
      #previewMatchBadge {
        position: absolute;
        right: 14px;
        bottom: 12px;
        max-width: calc(100% - 28px);
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 11px;
        line-height: 1.3;
        font-weight: 500;
        background: rgba(15, 23, 42, 0.78);
        border: 1px solid rgba(148, 163, 184, 0.22);
        color: #94a3b8;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        pointer-events: none;
        z-index: 2;
      }
      #previewMatchBadge.matched {
        color: #34d399;
        background: rgba(16, 185, 129, 0.12);
        border-color: rgba(52, 211, 153, 0.32);
      }
      #previewMatchBadge:empty {
        display: none;
      }
      .glass-sub-wrap {
        margin-top: 10px;
      }
      .glass-sub-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 6px;
      }
      .glass-sub-chip {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 6px 10px;
        border-radius: 8px;
        border: 1px solid #30363d;
        background: #0d1117;
        color: #c9d1d9;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .glass-sub-chip:hover {
        border-color: #3b82f6;
        color: #ffffff;
      }
      .glass-sub-chip.active {
        background: rgba(37, 99, 235, 0.22);
        border-color: #3b82f6;
        color: #ffffff;
        box-shadow: 0 0 0 1px rgba(59, 130, 246, 0.35);
      }
      .glass-sub-swatch {
        width: 18px;
        height: 18px;
        border-radius: 4px;
        border: 1px solid rgba(255, 255, 255, 0.25);
        flex-shrink: 0;
        box-sizing: border-box;
      }
      .factory-switcher {
        display: flex;
        gap: 8px;
        margin: 10px 0 12px;
      }
      .factory-btn {
        flex: 1 1 0;
        padding: 10px 14px;
        border-radius: 10px;
        border: 1px solid #30363d;
        background: #161b22;
        color: #c9d1d9;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .factory-btn.active {
        background: #2563eb;
        border-color: #3b82f6;
        color: #ffffff;
        box-shadow: 0 2px 10px rgba(37, 99, 235, 0.35);
      }
      .factory-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .reverse-toggle-wrap {
        margin-top: 10px;
        margin-bottom: 6px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .reverse-toggle-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        width: 100%;
        padding: 10px 14px;
        border-radius: 10px;
        border: 1px solid #30363d;
        background: #161b22;
        color: #c9d1d9;
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.3px;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .reverse-toggle-btn:hover {
        border-color: #3b82f6;
        color: #ffffff;
      }
      .reverse-toggle-btn.active {
        background: #2563eb;
        border-color: #3b82f6;
        color: #ffffff;
        box-shadow: 0 2px 10px rgba(37, 99, 235, 0.35);
      }
      .reverse-hint {
        font-size: 11.5px;
        color: #93c5fd;
        line-height: 1.3;
      }
      .opening-hint-box {
        margin-top: 8px;
        padding: 8px 11px;
        border-radius: 8px;
        background: rgba(16, 185, 129, 0.08);
        border: 1px solid rgba(52, 211, 153, 0.28);
        color: #6ee7b7;
        font-size: 12px;
        line-height: 1.35;
      }
      .dl-multi-hw-wrap {
        margin-top: 10px;
        padding: 10px;
        border-radius: 10px;
        border: 1px solid #30363d;
        background: rgba(22, 27, 34, 0.65);
      }
      .dl-hw-group-title {
        font-size: 11.5px;
        font-weight: 700;
        color: #93c5fd;
        text-transform: uppercase;
        letter-spacing: 0.4px;
        margin: 8px 0 6px;
      }
      .dl-hw-group-title:first-child {
        margin-top: 0;
      }
      .dl-hw-list {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
        gap: 6px;
      }
      .dl-hw-item {
        display: flex;
        align-items: flex-start;
        gap: 7px;
        padding: 6px 8px;
        border-radius: 8px;
        border: 1px solid #30363d;
        background: #0d1117;
        color: #c9d1d9;
        font-size: 12px;
        line-height: 1.25;
        cursor: pointer;
        transition: border-color 0.15s ease, background 0.15s ease;
      }
      .dl-hw-item:hover {
        border-color: #3b82f6;
      }
      .dl-hw-item.checked {
        border-color: #3b82f6;
        background: rgba(37, 99, 235, 0.15);
        color: #ffffff;
      }
      .dl-hw-item input {
        margin-top: 2px;
        flex-shrink: 0;
      }
      .dl-hw-code-badge {
        display: inline-block;
        padding: 1px 5px;
        border-radius: 4px;
        background: rgba(59, 130, 246, 0.2);
        color: #93c5fd;
        font-size: 10.5px;
        font-weight: 700;
        margin-right: 4px;
      }
      .dl-edge-sides-wrap {
        margin-top: 8px;
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .dl-edge-sides-btns {
        display: flex;
        gap: 6px;
      }
      .dl-side-btn {
        flex: 1 1 0;
        padding: 7px 10px;
        border-radius: 8px;
        border: 1px solid #30363d;
        background: #0d1117;
        color: #c9d1d9;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .dl-side-btn:hover {
        border-color: #3b82f6;
        color: #ffffff;
      }
      .dl-side-btn.active {
        background: #2563eb;
        border-color: #3b82f6;
        color: #ffffff;
      }
      #siteFooterActions {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 10px;
        margin: 14px auto 26px;
        padding: 6px 0;
        width: 100%;
      }
      #appVersionBadge {
        position: static;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 999px;
        border: 1px solid rgba(148, 163, 184, 0.26);
        background: rgba(15, 23, 42, 0.85);
        color: #cbd5e1;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.2px;
        cursor: pointer;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
        transition: all 0.15s ease;
      }
      #appVersionBadge:hover {
        border-color: #3b82f6;
        color: #ffffff;
        background: rgba(30, 41, 59, 0.96);
      }
      #appVersionBadge .ver-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #34d399;
        display: inline-block;
      }
      .changelog-modal {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.82);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 16px;
        z-index: 1300;
      }
      .changelog-modal.open {
        display: flex;
      }
      .changelog-box {
        background: #161b22;
        border: 1px solid #30363d;
        border-radius: 14px;
        max-width: 620px;
        width: 100%;
        max-height: 85vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-shadow: 0 18px 50px rgba(0, 0, 0, 0.6);
      }
      .changelog-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 14px 18px;
        border-bottom: 1px solid #30363d;
        background: #0d1117;
      }
      .changelog-body {
        padding: 14px 18px 18px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .cl-release {
        padding: 12px 14px;
        border-radius: 10px;
        border: 1px solid #262c36;
        background: rgba(13, 17, 23, 0.72);
      }
      .cl-release-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 8px;
      }
      .cl-ver-pill {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(37, 99, 235, 0.22);
        border: 1px solid rgba(59, 130, 246, 0.4);
        color: #93c5fd;
        font-size: 12px;
        font-weight: 700;
      }
      .cl-date {
        font-size: 11.5px;
        color: #8b949e;
      }
      .cl-list {
        margin: 0;
        padding-left: 18px;
        color: #c9d1d9;
        font-size: 13px;
        line-height: 1.45;
      }
      .cl-list li {
        margin-bottom: 4px;
      }
      #devHelpBtn {
        position: static;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 12px 5px 7px;
        border-radius: 999px;
        border: 1px solid rgba(251, 191, 36, 0.42);
        background: rgba(30, 27, 18, 0.88);
        color: #fde68a;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
        transition: all 0.15s ease;
      }
      #devHelpBtn:hover {
        border-color: #fbbf24;
        background: rgba(66, 52, 18, 0.96);
        color: #ffffff;
        transform: translateY(-1px);
      }
      #devHelpBtn .meme-thumb {
        width: 20px;
        height: 20px;
        border-radius: 50%;
        overflow: hidden;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: #fef3c7;
      }
      .model-chip.has-mask {
        border-color: rgba(52, 211, 153, 0.55) !important;
      }
      .model-chip .mask-check {
        color: #34d399;
        font-weight: 900;
        margin-left: 3px;
        font-size: 11px;
      }
      #modelMaskStatusBadge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        margin-top: 6px;
        padding: 3px 9px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        background: rgba(16, 185, 129, 0.14);
        border: 1px solid rgba(52, 211, 153, 0.4);
        color: #34d399;
      }
      #modelMaskStatusBadge.hidden { display: none !important; }
      .mask-modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.86);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 14px;
        z-index: 1350;
        overflow-y: auto;
      }
      .mask-modal-backdrop.open { display: flex; }
      .mask-intro-card {
        background: #161b22;
        border: 1px solid #30363d;
        border-radius: 16px;
        max-width: 520px;
        width: 100%;
        overflow: hidden;
        box-shadow: 0 20px 60px rgba(0,0,0,0.65);
      }
      .mask-intro-hero {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 16px 18px;
        background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%);
        border-bottom: 1px solid #30363d;
      }
      .mask-intro-body {
        padding: 16px 18px;
        color: #c9d1d9;
        font-size: 13.5px;
        line-height: 1.5;
      }
      .mask-intro-body ol {
        margin: 8px 0 14px;
        padding-left: 20px;
      }
      .mask-intro-body li { margin-bottom: 6px; }
      .mask-intro-actions {
        display: flex;
        gap: 10px;
        padding: 12px 18px 16px;
        border-top: 1px solid #262c36;
        background: #0d1117;
      }
      .mask-btn-agree {
        flex: 1;
        padding: 10px 14px;
        border-radius: 10px;
        border: 1px solid #34d399;
        background: #059669;
        color: #fff;
        font-size: 13.5px;
        font-weight: 700;
        cursor: pointer;
      }
      .mask-btn-agree:hover { background: #10b981; }
      .mask-btn-cancel {
        padding: 10px 16px;
        border-radius: 10px;
        border: 1px solid #30363d;
        background: #1f2630;
        color: #c9d1d9;
        font-size: 13.5px;
        font-weight: 600;
        cursor: pointer;
      }
      .mask-editor-card {
        background: #0d1117;
        border: 1px solid #30363d;
        border-radius: 16px;
        max-width: 980px;
        width: 100%;
        max-height: 94vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-shadow: 0 22px 60px rgba(0,0,0,0.75);
      }
      .mask-ed-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 12px 16px;
        background: #161b22;
        border-bottom: 1px solid #30363d;
      }
      .mask-ed-main {
        display: flex;
        flex: 1 1 auto;
        min-height: 0;
        overflow: hidden;
      }
      .mask-ed-canvas-wrap {
        flex: 1 1 auto;
        min-height: 360px;
        max-height: 78vh;
        background: #090d12;
        display: flex;
        padding: 16px;
        overflow: auto;
        position: relative;
      }
      #maskEditorCanvas {
        margin: auto;
        display: block;
        flex-shrink: 0;
        cursor: crosshair;
        touch-action: none;
        border-radius: 6px;
        box-shadow: 0 8px 30px rgba(0,0,0,0.6);
        background: #111827;
      }
      .mask-ed-side {
        width: 295px;
        flex-shrink: 0;
        border-left: 1px solid #30363d;
        background: #161b22;
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        overflow-y: auto;
      }
      .mask-tool-row {
        display: flex;
        gap: 6px;
      }
      .mask-tool-btn {
        flex: 1;
        padding: 8px 10px;
        border-radius: 8px;
        border: 1px solid #30363d;
        background: #0d1117;
        color: #c9d1d9;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      .mask-tool-btn.active {
        background: #2563eb;
        border-color: #3b82f6;
        color: #fff;
      }
      .mask-status-pill {
        padding: 8px 10px;
        border-radius: 8px;
        font-size: 12px;
        font-weight: 600;
        background: rgba(148, 163, 184, 0.12);
        border: 1px solid rgba(148, 163, 184, 0.25);
        color: #cbd5e1;
      }
      .mask-status-pill.done {
        background: rgba(16, 185, 129, 0.14);
        border-color: rgba(52, 211, 153, 0.4);
        color: #34d399;
      }
      .mask-ed-hint {
        font-size: 11.5px;
        color: #8b949e;
        line-height: 1.4;
      }
      #maskLoupeWrap {
        position: fixed;
        z-index: 1450;
        pointer-events: none;
        display: none;
        flex-direction: column;
        align-items: center;
        gap: 6px;
      }
      #maskLoupeWrap.visible { display: flex; }
      #maskLoupeCanvas {
        width: 148px;
        height: 148px;
        border-radius: 50%;
        border: 2px solid #e2e8f0;
        box-shadow: 0 8px 28px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(15, 23, 42, 0.9);
        background: #0f172a;
      }
      #maskLoupeCoords {
        padding: 3px 8px;
        border-radius: 6px;
        background: rgba(15, 23, 42, 0.92);
        border: 1px solid #334155;
        color: #f8fafc;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11px;
        font-weight: 700;
        white-space: nowrap;
        box-shadow: 0 4px 12px rgba(0,0,0,0.45);
      }
      .mask-slider-box {
        padding: 8px 10px;
        border-radius: 8px;
        border: 1px solid #30363d;
        background: #0d1117;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .mask-slider-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 12px;
        color: #cbd5e1;
        font-weight: 600;
      }
      .mask-tool-btn.active-glass {
        background: #059669;
        border-color: #34d399;
        color: #fff;
      }
      .mask-tool-btn.active-cutout {
        background: #c2410c;
        border-color: #fb923c;
        color: #fff;
      }
      .mask-layers-list {
        display: flex;
        flex-direction: column;
        gap: 5px;
        max-height: 130px;
        overflow-y: auto;
      }
      .mask-layer-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 5px 7px;
        border-radius: 7px;
        border: 1px solid #262c36;
        background: #0d1117;
        font-size: 11.5px;
        color: #e2e8f0;
      }
      .mask-layer-tag {
        padding: 2px 6px;
        border-radius: 5px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        border: 1px solid transparent;
      }
      .mask-layer-tag.glass {
        background: rgba(16, 185, 129, 0.16);
        border-color: rgba(52, 211, 153, 0.4);
        color: #34d399;
      }
      .mask-layer-tag.cutout {
        background: rgba(249, 115, 22, 0.16);
        border-color: rgba(251, 146, 60, 0.45);
        color: #fb923c;
      }
      .mask-layer-del {
        background: transparent;
        border: none;
        color: #94a3b8;
        cursor: pointer;
        font-size: 12px;
        padding: 2px 4px;
      }
      .mask-layer-del:hover { color: #f87171; }
      .mask-slider-box input[type="range"] {
        width: 100%;
        accent-color: #3b82f6;
        cursor: pointer;
      }
      .dev-mode-tabs {
        display: inline-flex;
        gap: 6px;
        background: #0d1117;
        padding: 3px;
        border-radius: 10px;
        border: 1px solid #30363d;
      }
      .dev-mode-tab {
        padding: 5px 11px;
        border-radius: 7px;
        border: 1px solid transparent;
        background: transparent;
        color: #94a3b8;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .dev-mode-tab:hover { color: #e2e8f0; }
      .dev-mode-tab.active {
        background: #2563eb;
        border-color: #3b82f6;
        color: #ffffff;
      }
      .film-studio-card {
        background: #0d1117;
        border: 1px solid #30363d;
        border-radius: 16px;
        max-width: 1240px;
        width: 100%;
        max-height: 95vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-shadow: 0 22px 60px rgba(0,0,0,0.78);
      }
      .film-studio-body {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 295px;
        flex: 1 1 auto;
        min-height: 0;
        overflow: hidden;
      }
      .film-pane {
        display: flex;
        flex-direction: column;
        min-height: 0;
        border-right: 1px solid #262c36;
        background: #090d12;
        padding: 12px;
        gap: 8px;
        overflow: hidden;
      }
      .film-pane-head {
        display: flex;
        flex-direction: column;
        gap: 6px;
        flex-shrink: 0;
      }
      .film-pane-title {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12.5px;
        font-weight: 800;
        color: #e2e8f0;
      }
      .film-canvas-stage {
        flex: 1 1 auto;
        min-height: 260px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #05080c;
        border: 1px solid #1f2937;
        border-radius: 10px;
        overflow: hidden;
        padding: 10px;
        position: relative;
      }
      .film-canvas-stage canvas {
        max-width: 100%;
        max-height: 100%;
        width: auto;
        height: auto;
        object-fit: contain;
        border-radius: 6px;
        touch-action: none;
        display: block;
      }
      .film-pane-toolbar {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
        flex-shrink: 0;
      }
      .film-swatch-row {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 6px 8px;
        border-radius: 8px;
        border: 1px solid #262c36;
        background: #0d1117;
      }
      #filmSwatchPreview {
        width: 46px;
        height: 46px;
        border-radius: 6px;
        border: 1px solid #475569;
        background: #111827;
        flex-shrink: 0;
      }
      .film-studio-side {
        background: #161b22;
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 9px;
        overflow-y: auto;
      }
      .film-btn-secondary {
        width: 100%;
        padding: 8px 10px;
        border-radius: 8px;
        border: 1px solid #3b82f6;
        background: rgba(37, 99, 235, 0.18);
        color: #bfdbfe;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      .film-btn-secondary:hover {
        background: rgba(37, 99, 235, 0.32);
        color: #ffffff;
      }
      @media (max-width: 1020px) {
        .film-studio-body {
          grid-template-columns: 1fr 1fr;
          overflow-y: auto;
        }
        .film-studio-side {
          grid-column: 1 / -1;
          border-top: 1px solid #30363d;
        }
      }
      @media (max-width: 780px) {
        .mask-ed-main { flex-direction: column; overflow-y: auto; }
        .mask-ed-side { width: 100%; border-left: none; border-top: 1px solid #30363d; }
        .film-studio-body { grid-template-columns: 1fr; overflow-y: auto; }
        .film-pane { border-right: none; border-bottom: 1px solid #262c36; min-height: 420px; }
      }
      @media print {
        #siteFooterActions, #appVersionBadge, #changelogModal, #devHelpBtn, #maskIntroModal, #maskEditorModal, #filmStudioModal { display: none !important; }
      }
      @media (max-width: 640px) {
        .hero-layout-fixed {
          flex-direction: column !important;
          align-items: stretch !important;
          gap: 14px !important;
        }
        .hero-img-box {
          flex: 0 0 auto !important;
          width: 100% !important;
          min-width: 0 !important;
          height: 360px !important;
        }
        .hero-card-with-badge {
          padding-bottom: 16px !important;
        }
        #previewMatchBadge {
          position: static;
          display: inline-block;
          margin-top: 10px;
          max-width: 100%;
          white-space: normal;
        }
      }
    `;
    document.head.appendChild(st);
  }

  const TRIMMED_IMG_CACHE = new Map();
  const DOOR_BOUNDS_CACHE = new Map();
  const LOADED_IMG_CACHE = new Map();
  const RENDERED_PREVIEW_CACHE = new Map();
  let PREVIEW_RENDER_SEQ = 0;

  const ACTIVE_FIT_CTX = {
    open: false,
    maskKey: '',
    camKey: '',
    maskRec: null
  };

  function getCameraFitKey(imgPath, nw, nh) {
    const src = String(imgPath || '').startsWith('photos/') ? 'photos' : 'images';
    return `${src}_${nw || 0}x${nh || 0}`;
  }

  function detectDoorBoundsFromImage(imgEl) {
    const nw = imgEl?.naturalWidth || 0;
    const nh = imgEl?.naturalHeight || 0;
    const full = { sx: 0, sy: 0, cw: nw, ch: nh, nw, nh, rx: 0, ry: 0, rw: 1, rh: 1, trimmed: false };
    if (nw < 40 || nh < 40) return full;

    try {
      const maxProbe = 360;
      const scale = Math.min(1, maxProbe / Math.max(nw, nh));
      const pw = Math.max(1, Math.round(nw * scale));
      const ph = Math.max(1, Math.round(nh * scale));

      const probe = document.createElement('canvas');
      probe.width = pw;
      probe.height = ph;
      const pctx = probe.getContext('2d', { willReadFrequently: true });
      pctx.fillStyle = '#ffffff';
      pctx.fillRect(0, 0, pw, ph);
      pctx.drawImage(imgEl, 0, 0, pw, ph);
      const data = pctx.getImageData(0, 0, pw, ph).data;

      const DARK_THR = 32;
      const LIGHT_THR = 252;

      const rowIsBorder = (y) => {
        let dark = 0, light = 0;
        const rowOff = y * pw * 4;
        for (let x = 0; x < pw; x++) {
          const i = rowOff + x * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (r <= DARK_THR && g <= DARK_THR && b <= DARK_THR) dark++;
          else if (r >= LIGHT_THR && g >= LIGHT_THR && b >= LIGHT_THR) light++;
        }
        return (dark / pw > 0.82) || (light / pw > 0.96);
      };

      const colIsBorder = (x) => {
        let dark = 0, light = 0;
        for (let y = 0; y < ph; y++) {
          const i = (y * pw + x) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (r <= DARK_THR && g <= DARK_THR && b <= DARK_THR) dark++;
          else if (r >= LIGHT_THR && g >= LIGHT_THR && b >= LIGHT_THR) light++;
        }
        return (dark / ph > 0.82) || (light / ph > 0.96);
      };

      let top = 0;
      while (top < Math.floor(ph / 3) && rowIsBorder(top)) top++;
      let bottom = ph - 1;
      while (bottom > Math.floor((ph * 2) / 3) && rowIsBorder(bottom)) bottom--;
      let left = 0;
      while (left < Math.floor(pw / 3) && colIsBorder(left)) left++;
      let right = pw - 1;
      while (right > Math.floor((pw * 2) / 3) && colIsBorder(right)) right--;

      const contentW = right - left + 1;
      const contentH = bottom - top + 1;
      if (contentW < pw * 0.30 || contentH < ph * 0.45) return full;
      if (top < 1 && left < 1 && (ph - 1 - bottom) < 1 && (pw - 1 - right) < 1) return full;

      const sx = Math.max(0, Math.floor(left / scale));
      const sy = Math.max(0, Math.floor(top / scale));
      const ex = Math.min(nw, Math.ceil((right + 1) / scale));
      const ey = Math.min(nh, Math.ceil((bottom + 1) / scale));
      const cw = Math.max(1, ex - sx);
      const ch = Math.max(1, ey - sy);
      return {
        sx, sy, cw, ch, nw, nh,
        rx: sx / nw,
        ry: sy / nh,
        rw: cw / nw,
        rh: ch / nh,
        trimmed: true
      };
    } catch (_) {
      return full;
    }
  }

  function loadImageAsset(imgPath) {
    return new Promise((resolve) => {
      if (!imgPath) { resolve(null); return; }
      const cached = LOADED_IMG_CACHE.get(imgPath);
      if (cached) { resolve(cached); return; }
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => {
        const bb = detectDoorBoundsFromImage(im);
        DOOR_BOUNDS_CACHE.set(imgPath, bb);
        const asset = { img: im, bbox: bb };
        LOADED_IMG_CACHE.set(imgPath, asset);
        resolve(asset);
      };
      im.onerror = () => resolve(null);
      im.src = encodeURI(imgPath);
    });
  }

  function loadImageForBounds(imgPath) {
    return loadImageAsset(imgPath).then(a => a ? a.bbox : null);
  }

  function getShapePolyPointsNormalized(sh, refW, refH) {
    if (Array.isArray(sh.points) && sh.points.length >= 3) return sh.points;
    return buildRoundedPolygonPoints(sh, refW || 600, refH || 1200);
  }

  // Заводские калиброванные оттенки стёкол WestStyle (сняты с физических образцов без бликов, размытия, бейджей и отпечатков)
  const FACTORY_GLASS_RGB = {
    lacobel_white:         { rgb: [210, 218, 213], finish: 'lacobel', contrast: 1.04 },
    lacobel_alaska:        { rgb: [236, 240, 244], finish: 'lacobel', contrast: 1.04 },
    lacobel_black:         { rgb: [22,  23,  27],  finish: 'lacobel', contrast: 1.25 },
    lacobel_brown:         { rgb: [82,  62,  58],  finish: 'lacobel', contrast: 1.18 },
    lacobel_milk:          { rgb: [214, 198, 166], finish: 'lacobel', contrast: 1.08 },
    lacobel_chamois:       { rgb: [150, 130, 117], finish: 'lacobel', contrast: 1.12 },
    matelac_alaska:        { rgb: [220, 224, 226], finish: 'matelac', contrast: 1.04 },
    matelac_black:         { rgb: [56,  54,  59],  finish: 'matelac', contrast: 1.18 },
    mirror_silver:         { rgb: [206, 214, 222], finish: 'mirror',  contrast: 1.15 },
    mirror_graphite:       { rgb: [68,  72,  82],  finish: 'mirror',  contrast: 1.22 },
    mirror_bronze:         { rgb: [168, 136, 112], finish: 'mirror',  contrast: 1.20 },
    mirror_satin_graphite: { rgb: [172, 178, 182], finish: 'satin_mirror', contrast: 1.12 },
    mirror_satin_bronze:   { rgb: [176, 146, 122], finish: 'satin_mirror', contrast: 1.12 },
    white_satin:           { rgb: [220, 220, 219], finish: 'satin',   contrast: 1.05 },
    milky_white:           { rgb: [236, 240, 244], finish: 'lacobel', contrast: 1.06 },
    graphite_satin:        { rgb: [155, 155, 159], finish: 'satin',   contrast: 1.24 },
    graphite_gloss:        { rgb: [92,  98,  108], finish: 'lacobel', contrast: 1.26 },
    bronze_satin:          { rgb: [208, 172, 138], finish: 'satin',   contrast: 1.20 },
    black_gloss:           { rgb: [24,  26,  30],  finish: 'lacobel', contrast: 1.30 },
    brown_lacobel:         { rgb: [82,  62,  58],  finish: 'lacobel', contrast: 1.18 },
    etereo_glass:          { rgb: [216, 224, 230], finish: 'etereo',  contrast: 1.14 },
    dragon_glass:          { rgb: [204, 214, 222], finish: 'dragon',  contrast: 1.20 },
    clear_glass:           { rgb: [192, 206, 212], finish: 'satin',   contrast: 1.16 }
  };

  // Опциональные фото-текстуры образцов стёкол (если положить в папку images/glass/ — подхватятся автоматически)
  const CUSTOM_GLASS_SWATCH_CACHE = new Map();
  const CUSTOM_GLASS_SWATCH_PATHS = {
    etereo_glass: ['images/glass/etereo.webp', 'images/glass/etereo.jpg', 'images/glass/etereo.png'],
    dragon_glass: ['images/glass/dragon.webp', 'images/glass/dragon.jpg', 'images/glass/dragon.png']
  };

  async function tryLoadCustomGlassSwatch(kind) {
    const paths = CUSTOM_GLASS_SWATCH_PATHS[kind];
    if (!paths || !paths.length) return null;
    if (CUSTOM_GLASS_SWATCH_CACHE.has(kind)) return CUSTOM_GLASS_SWATCH_CACHE.get(kind);
    for (const p of paths) {
      const asset = await loadImageAsset(p);
      if (asset && asset.img && asset.img.naturalWidth >= 16) {
        CUSTOM_GLASS_SWATCH_CACHE.set(kind, asset);
        return asset;
      }
    }
    CUSTOM_GLASS_SWATCH_CACHE.set(kind, null);
    return null;
  }

  function paintEtereoGlassTexture(gctx, gx, gy, gw, gh) {
    // Etereo Glass (Осветлённый триплекс 8 мм): светло-серебристая база с мягкой воздушной шёлково-перламутровой вуалью
    const baseGrad = gctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
    baseGrad.addColorStop(0.0, '#dde4ea');
    baseGrad.addColorStop(0.35, '#eef3f7');
    baseGrad.addColorStop(0.68, '#cfd8e0');
    baseGrad.addColorStop(1.0, '#e3e9ef');
    gctx.fillStyle = baseGrad;
    gctx.fillRect(gx, gy, gw, gh);

    // Воздушные многослойные шёлковые волны (без шума и без резких пятен)
    gctx.save();
    gctx.beginPath();
    gctx.rect(gx, gy, gw, gh);
    gctx.clip();

    const waveCount = 11;
    for (let i = 0; i < waveCount; i++) {
      const t = i / (waveCount - 1);
      const yBase = gy + gh * (0.05 + t * 0.90);
      const amp = Math.max(8, gw * (0.08 + (i % 3) * 0.035));
      const bandH = Math.max(14, gh * 0.085);
      const gWave = gctx.createLinearGradient(gx, yBase - bandH, gx, yBase + bandH);
      const isLight = (i % 2 === 0);
      gWave.addColorStop(0, 'rgba(255, 255, 255, 0)');
      gWave.addColorStop(0.5, isLight ? 'rgba(255, 255, 255, 0.38)' : 'rgba(130, 146, 162, 0.16)');
      gWave.addColorStop(1, 'rgba(255, 255, 255, 0)');

      gctx.beginPath();
      const steps = 20;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const x = gx + u * gw;
        const y = yBase + Math.sin(u * Math.PI * 1.6 + i * 1.15) * amp + Math.cos(u * Math.PI * 2.4 - i * 0.7) * (amp * 0.35);
        if (s === 0) gctx.moveTo(x, y - bandH * 0.5);
        else gctx.lineTo(x, y - bandH * 0.5);
      }
      for (let s = steps; s >= 0; s--) {
        const u = s / steps;
        const x = gx + u * gw;
        const y = yBase + Math.sin(u * Math.PI * 1.6 + i * 1.15) * amp + Math.cos(u * Math.PI * 2.4 - i * 0.7) * (amp * 0.35);
        gctx.lineTo(x, y + bandH * 0.5);
      }
      gctx.closePath();
      gctx.fillStyle = gWave;
      gctx.fill();
    }

    // Тончайшие шелковистые волокна перламутрового отлива
    gctx.lineWidth = Math.max(0.8, gw / 260);
    for (let i = 0; i < 18; i++) {
      const y0 = gy + (i / 17) * gh;
      gctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.30)' : 'rgba(120, 136, 152, 0.13)';
      gctx.beginPath();
      for (let s = 0; s <= 18; s++) {
        const u = s / 18;
        const x = gx + u * gw;
        const y = y0 + Math.sin(u * Math.PI * 2.1 + i * 0.8) * (gw * 0.055);
        if (s === 0) gctx.moveTo(x, y);
        else gctx.lineTo(x, y);
      }
      gctx.stroke();
    }
    gctx.restore();
  }

  function paintDragonGlassTexture(gctx, gx, gy, gw, gh) {
    // Dragon Glass (Осветлённый триплекс 8 мм): объёмная рельефная чешуйчато-кристаллическая (фасетная) текстура
    const baseGrad = gctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
    baseGrad.addColorStop(0.0, '#ccd7e0');
    baseGrad.addColorStop(0.5, '#dfe7ee');
    baseGrad.addColorStop(1.0, '#becad4');
    gctx.fillStyle = baseGrad;
    gctx.fillRect(gx, gy, gw, gh);

    gctx.save();
    gctx.beginPath();
    gctx.rect(gx, gy, gw, gh);
    gctx.clip();

    const cellW = Math.max(10, Math.round(gw / 11));
    const cellH = Math.max(12, Math.round(cellW * 1.28));
    const cols = Math.ceil(gw / cellW) + 2;
    const rows = Math.ceil(gh / (cellH * 0.65)) + 2;

    for (let row = -1; row < rows; row++) {
      const cy = gy + row * cellH * 0.65;
      const xShift = (row % 2 === 0) ? 0 : cellW * 0.5;
      for (let col = -1; col < cols; col++) {
        const cx = gx + col * cellW + xShift;
        // Кристаллическая фасетная чешуйка (ромб/щиток с 2 гранями светотени)
        const top = [cx, cy - cellH * 0.52];
        const right = [cx + cellW * 0.5, cy];
        const bottom = [cx, cy + cellH * 0.52];
        const left = [cx - cellW * 0.5, cy];

        // Верхняя освещённая грань
        gctx.beginPath();
        gctx.moveTo(top[0], top[1]);
        gctx.lineTo(right[0], right[1]);
        gctx.lineTo(cx, cy);
        gctx.lineTo(left[0], left[1]);
        gctx.closePath();
        const lightShift = ((row * 7 + col * 13) % 5) * 0.025;
        gctx.fillStyle = `rgba(255, 255, 255, ${(0.22 + lightShift).toFixed(3)})`;
        gctx.fill();

        // Нижняя затенённая грань
        gctx.beginPath();
        gctx.moveTo(left[0], left[1]);
        gctx.lineTo(cx, cy);
        gctx.lineTo(right[0], right[1]);
        gctx.lineTo(bottom[0], bottom[1]);
        gctx.closePath();
        gctx.fillStyle = `rgba(74, 90, 108, ${(0.11 + lightShift * 0.8).toFixed(3)})`;
        gctx.fill();

        // Тонкая серебристая грань кристалла
        gctx.beginPath();
        gctx.moveTo(top[0], top[1]);
        gctx.lineTo(right[0], right[1]);
        gctx.lineTo(bottom[0], bottom[1]);
        gctx.lineTo(left[0], left[1]);
        gctx.closePath();
        gctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
        gctx.lineWidth = Math.max(0.7, cellW / 24);
        gctx.stroke();
      }
    }
    gctx.restore();
  }

  function drawMonserratTripleFrameEngraving(gctx, gx, gy, gw, gh, glassKind) {
    // Фирменная тройная прямоугольная гравировка Monserrat ст.1 (измерена по реальным фото MONSERRAT 2: отступ 2.6%, шаг 2.0%)
    if (gw < 24 || gh < 40) return;
    const isDark = ['black_gloss', 'lacobel_black', 'matelac_black', 'graphite_gloss', 'mirror_graphite', 'lacobel_brown'].includes(glassKind);
    const inset0 = Math.max(3, Math.round(gw * 0.026));
    const step = Math.max(2.5, Math.round(gw * 0.020));
    const lw = Math.max(1.0, Math.min(2.4, gw / 145));

    gctx.save();
    gctx.lineJoin = 'miter';
    for (let i = 0; i < 3; i++) {
      const pad = inset0 + i * step;
      const rx = gx + pad;
      const ry = gy + pad;
      const rw = gw - pad * 2;
      const rh = gh - pad * 2;
      if (rw < 8 || rh < 8) break;

      // Основная линия гравировки (на светлом стекле — чёткая графитово-серебристая бороздка; на тёмном — матово-серебристая)
      gctx.strokeStyle = isDark ? 'rgba(226, 232, 240, 0.52)' : 'rgba(72, 80, 90, 0.44)';
      gctx.lineWidth = lw;
      gctx.strokeRect(rx, ry, rw, rh);

      // Тонкая светлая кромка грани гравировки (эффект V-образной фрезеровки по стеклу)
      gctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(255, 255, 255, 0.58)';
      gctx.lineWidth = Math.max(0.6, lw * 0.55);
      gctx.strokeRect(rx + lw * 0.65, ry + lw * 0.65, rw - lw * 1.3, rh - lw * 1.3);
    }
    gctx.restore();
  }

  function drawSensation2DiamondEngraving(gctx, gx, gy, gw, gh, glassKind) {
    // Фирменная ромбовидная гравировка Sensation 2 (SE 2 ст.1): точная сетка 3×5 ромбов по заводским фото
    if (gw < 24 || gh < 40) return;
    const isDark = ['black_gloss', 'lacobel_black', 'matelac_black', 'graphite_gloss', 'mirror_graphite', 'lacobel_brown'].includes(glassKind);
    const cellW = gw / 3;
    const cellH = gh / 5;
    const lw = Math.max(1.0, Math.min(2.2, gw / 170));

    const drawGridLines = (dx, dy, strokeStyle, lineWidth) => {
      gctx.strokeStyle = strokeStyle;
      gctx.lineWidth = lineWidth;
      gctx.beginPath();
      // Диагонали вниз-вправо (проходят через x = (k + 0.5)*cellW на y = 0)
      for (let k = -6; k <= 4; k++) {
        const x0 = gx + (k + 0.5) * cellW + dx;
        const y0 = gy + dy;
        const x1 = x0 + 6 * cellW;
        const y1 = y0 + 6 * cellH;
        gctx.moveTo(x0, y0);
        gctx.lineTo(x1, y1);
      }
      // Диагонали вниз-влево (зеркальные)
      for (let k = -1; k <= 9; k++) {
        const x0 = gx + (k + 0.5) * cellW + dx;
        const y0 = gy + dy;
        const x1 = x0 - 6 * cellW;
        const y1 = y0 + 6 * cellH;
        gctx.moveTo(x0, y0);
        gctx.lineTo(x1, y1);
      }
      gctx.stroke();
    };

    gctx.save();
    gctx.beginPath();
    gctx.rect(gx, gy, gw, gh);
    gctx.clip();
    drawGridLines(0, 0, isDark ? 'rgba(226, 232, 240, 0.48)' : 'rgba(62, 68, 76, 0.42)', lw);
    drawGridLines(lw * 0.7, lw * 0.35, isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.52)', Math.max(0.6, lw * 0.55));
    gctx.restore();
  }

  function getGlassSwatchCss(kind) {
    const spec = FACTORY_GLASS_RGB[kind] || FACTORY_GLASS_RGB.white_satin;
    const [r, g, b] = spec.rgb;
    const c = (f) => `rgb(${Math.max(0, Math.min(255, Math.round(r * f)))}, ${Math.max(0, Math.min(255, Math.round(g * f)))}, ${Math.max(0, Math.min(255, Math.round(b * f)))})`;
    if (spec.finish === 'mirror') {
      return `linear-gradient(135deg, ${c(0.90)} 0%, ${c(1.08)} 48%, ${c(0.92)} 100%)`;
    }
    if (spec.finish === 'satin_mirror') {
      return `linear-gradient(135deg, ${c(0.95)} 0%, ${c(1.04)} 50%, ${c(0.96)} 100%)`;
    }
    return c(1);
  }

  // Тонировка реального стекла-донора с сохранением линий фрезеровки/гравировки (без бликов и пятен)
  function recolorDonorGlassPatch(donorPatchCanvas, style) {
    const pw = donorPatchCanvas.width;
    const ph = donorPatchCanvas.height;
    const spec = FACTORY_GLASS_RGB[style.kind] || FACTORY_GLASS_RGB.graphite_satin;
    const pctx = donorPatchCanvas.getContext('2d', { willReadFrequently: true });
    const imgData = pctx.getImageData(0, 0, pw, ph);
    const d = imgData.data;

    const hist = new Uint32Array(256);
    let total = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 20) continue;
      const lum = Math.min(255, Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]));
      hist[lum]++;
      total++;
    }
    let med = 218;
    if (total > 0) {
      const half = total * 0.55;
      let acc = 0;
      for (let v = 0; v < 256; v++) {
        acc += hist[v];
        if (acc >= half) { med = Math.max(80, v); break; }
      }
    }

    const [tr, tg, tb] = spec.rgb;
    const contrast = spec.contrast || 1.18;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const rel = lum / med;
      const enh = Math.max(0.16, Math.min(1.16, 1 + (rel - 1) * contrast));
      d[i]     = Math.max(0, Math.min(255, Math.round(tr * enh)));
      d[i + 1] = Math.max(0, Math.min(255, Math.round(tg * enh)));
      d[i + 2] = Math.max(0, Math.min(255, Math.round(tb * enh)));
    }
    pctx.putImageData(imgData, 0, 0);
    return donorPatchCanvas;
  }

  // Чистый, чёткий рендер остекления: без бликов ламп, без размытия, без бейджей и отпечатков
  function paintGlassMaterialOnCanvas(gctx, cw, ch, gx, gy, gw, gh, style, baseDoorCanvas, customSwatchAsset = null, wantPattern = null) {
    const k = style.kind;
    const spec = FACTORY_GLASS_RGB[k] || FACTORY_GLASS_RGB.white_satin;
    const [r, g, b] = spec.rgb;
    const shade = (f) => `rgb(${Math.max(0, Math.min(255, Math.round(r * f)))}, ${Math.max(0, Math.min(255, Math.round(g * f)))}, ${Math.max(0, Math.min(255, Math.round(b * f)))})`;

    gctx.save();
    if (customSwatchAsset && customSwatchAsset.img) {
      // Бесшовное заполнение из реального фото-образца стекла (images/glass/etereo.* / dragon.*)
      const tile = buildSeamlessMirrorTile(customSwatchAsset.img, customSwatchAsset.bbox, { x: 0.04, y: 0.04, w: 0.92, h: 0.92 });
      const pat = gctx.createPattern(tile, 'repeat');
      if (pat) {
        const sc = Math.max(0.45, Math.min(1.6, gw / Math.max(120, tile.width * 0.7)));
        gctx.save();
        gctx.translate(gx, gy);
        gctx.scale(sc, sc);
        gctx.fillStyle = pat;
        gctx.fillRect(0, 0, gw / sc + 4, gh / sc + 4);
        gctx.restore();
      }
    } else if (spec.finish === 'etereo') {
      paintEtereoGlassTexture(gctx, gx, gy, gw, gh);
    } else if (spec.finish === 'dragon') {
      paintDragonGlassTexture(gctx, gx, gy, gw, gh);
    } else if (spec.finish === 'matelac') {
      // Бархатистый ровный матовый Matelac — абсолютно без бликов и глянца
      const grad = gctx.createLinearGradient(gx, gy, gx, gy + gh);
      grad.addColorStop(0, shade(1.015));
      grad.addColorStop(1, shade(0.985));
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, cw, ch);
    } else if (spec.finish === 'lacobel') {
      // Чистое однородное крашеное стекло Lacobel — без бликов ламп и пятен
      const grad = gctx.createLinearGradient(gx, gy, gx, gy + gh);
      grad.addColorStop(0, shade(1.025));
      grad.addColorStop(0.5, shade(1.00));
      grad.addColorStop(1, shade(0.97));
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, cw, ch);
    } else if (spec.finish === 'satin_mirror') {
      // Матовое сатинированное зеркало (графит / бронза) — ровный деликатный металлический тон
      const grad = gctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
      grad.addColorStop(0, shade(0.95));
      grad.addColorStop(0.5, shade(1.04));
      grad.addColorStop(1, shade(0.96));
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, cw, ch);
    } else if (spec.finish === 'mirror') {
      // Чистое зеркало (серебро / графит / бронза) — мягкий ровный градиент без засветов и отпечатков
      const grad = gctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
      grad.addColorStop(0, shade(0.90));
      grad.addColorStop(0.32, shade(1.07));
      grad.addColorStop(0.58, shade(0.93));
      grad.addColorStop(0.82, shade(1.02));
      grad.addColorStop(1, shade(0.91));
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, cw, ch);
    } else {
      // Сатинат / полупрозрачное (на ст.0 не просвечиваем старую гравировку с базового фото)
      const grad = gctx.createLinearGradient(gx, gy, gx, gy + gh);
      grad.addColorStop(0, shade(0.98));
      grad.addColorStop(0.5, shade(1.02));
      grad.addColorStop(1, shade(0.96));
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, cw, ch);
      if (baseDoorCanvas && wantPattern !== 'st_0' && (k === 'bronze_satin' || k === 'graphite_satin' || k === 'clear_glass')) {
        gctx.globalCompositeOperation = 'multiply';
        gctx.globalAlpha = 0.14;
        gctx.drawImage(baseDoorCanvas, 0, 0);
        gctx.globalCompositeOperation = 'source-over';
        gctx.globalAlpha = 1;
      }
    }
    gctx.restore();
  }

  function applyFitCalibrationToPoint(pt, cx, cy, cal) {
    if (!cal) return pt;
    const dx = Number(cal.dx) || 0;
    const dy = Number(cal.dy) || 0;
    const sx = Number(cal.sx) || 1;
    const sy = Number(cal.sy) || 1;
    return [
      cx + (pt[0] - cx) * sx + dx,
      cy + (pt[1] - cy) * sy + dy
    ];
  }

  function ensureFitCalibrationUi(heroCard) {
    if (!heroCard) return;
    if (!document.getElementById('btnToggleMaskFit')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'btnToggleMaskFit';
      btn.className = 'hidden';
      btn.style.cssText = 'position:absolute;left:14px;bottom:11px;z-index:3;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(30,41,59,0.92);border:1px solid rgba(59,130,246,0.45);color:#93c5fd;cursor:pointer;';
      btn.textContent = '⚙ Подогнать маску';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        ACTIVE_FIT_CTX.open = !ACTIVE_FIT_CTX.open;
        syncFitCalibrationPanel();
      });
      heroCard.appendChild(btn);
    }

    if (!document.getElementById('maskFitCalibPanel')) {
      const panel = document.createElement('div');
      panel.id = 'maskFitCalibPanel';
      panel.className = 'hidden';
      panel.style.cssText = 'margin-top:10px;padding:10px 12px;border-radius:10px;border:1px solid #30363d;background:#0d1117;color:#c9d1d9;font-size:12px;';
      panel.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <strong style="color:#93c5fd;">Подгонка маски под этот рендер (<span id="maskFitCamLbl"></span>)</strong>
          <button type="button" id="btnCloseMaskFit" style="background:transparent;border:none;color:#94a3b8;cursor:pointer;font-size:14px;">✕</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
          <label>↔ Сдвиг X: <strong id="fitValDx">0%</strong><input type="range" id="fitSliderDx" min="-8" max="8" step="0.2" value="0" style="width:100%;" /></label>
          <label>↕ Сдвиг Y: <strong id="fitValDy">0%</strong><input type="range" id="fitSliderDy" min="-8" max="8" step="0.2" value="0" style="width:100%;" /></label>
          <label>⇔ Ширина: <strong id="fitValSx">100%</strong><input type="range" id="fitSliderSx" min="85" max="115" step="0.5" value="100" style="width:100%;" /></label>
          <label>⇕ Высота: <strong id="fitValSy">100%</strong><input type="range" id="fitSliderSy" min="85" max="115" step="0.5" value="100" style="width:100%;" /></label>
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;align-items:center;flex-wrap:wrap;">
          <button type="button" id="btnSaveMaskFit" style="padding:6px 12px;border-radius:8px;border:1px solid #34d399;background:#059669;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">💾 Сохранить подгонку</button>
          <button type="button" id="btnResetMaskFit" style="padding:6px 10px;border-radius:8px;border:1px solid #30363d;background:#1f2630;color:#c9d1d9;font-size:12px;cursor:pointer;">↺ Сбросить</button>
          <span id="fitSaveMsg" style="font-size:11.5px;color:#34d399;"></span>
        </div>
      `;
      heroCard.parentNode?.insertBefore(panel, heroCard.nextSibling);

      const onSlide = () => {
        const rec = ACTIVE_FIT_CTX.maskRec;
        const camKey = ACTIVE_FIT_CTX.camKey;
        if (!rec || !camKey) return;
        const dx = Number(document.getElementById('fitSliderDx')?.value) || 0;
        const dy = Number(document.getElementById('fitSliderDy')?.value) || 0;
        const sx = Number(document.getElementById('fitSliderSx')?.value) || 100;
        const sy = Number(document.getElementById('fitSliderSy')?.value) || 100;
        document.getElementById('fitValDx').textContent = `${dx > 0 ? '+' : ''}${dx}%`;
        document.getElementById('fitValDy').textContent = `${dy > 0 ? '+' : ''}${dy}%`;
        document.getElementById('fitValSx').textContent = `${sx}%`;
        document.getElementById('fitValSy').textContent = `${sy}%`;

        rec.fitCalibration = rec.fitCalibration || {};
        rec.fitCalibration[camKey] = { dx: dx / 100, dy: dy / 100, sx: sx / 100, sy: sy / 100 };
        rec.updatedAt = new Date().toISOString();
        RENDERED_PREVIEW_CACHE.clear();
        updateDoorPreviewImage();
      };

      ['fitSliderDx', 'fitSliderDy', 'fitSliderSx', 'fitSliderSy'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', onSlide);
      });

      document.getElementById('btnCloseMaskFit')?.addEventListener('click', () => {
        ACTIVE_FIT_CTX.open = false;
        syncFitCalibrationPanel();
      });

      document.getElementById('btnResetMaskFit')?.addEventListener('click', () => {
        const rec = ACTIVE_FIT_CTX.maskRec;
        const camKey = ACTIVE_FIT_CTX.camKey;
        if (rec && rec.fitCalibration && camKey) {
          delete rec.fitCalibration[camKey];
          rec.updatedAt = new Date().toISOString();
        }
        RENDERED_PREVIEW_CACHE.clear();
        syncFitCalibrationPanel();
        updateDoorPreviewImage();
      });

      document.getElementById('btnSaveMaskFit')?.addEventListener('click', async () => {
        const rec = ACTIVE_FIT_CTX.maskRec;
        const key = ACTIVE_FIT_CTX.maskKey;
        if (!rec || !key) return;
        GLASS_MASKS[key] = rec;
        saveGlassMasksLocal();
        const msg = document.getElementById('fitSaveMsg');
        if (msg) msg.textContent = 'Сохраняю...';
        await pushMaskToCloud(key, rec);
        if (msg) msg.textContent = '✓ Сохранено для всех плёнок этого рендера!';
      });
    }
  }

  function syncFitCalibrationPanel() {
    const btn = document.getElementById('btnToggleMaskFit');
    const panel = document.getElementById('maskFitCalibPanel');
    const hasCtx = Boolean(isDevModeActive() && ACTIVE_FIT_CTX.maskRec && ACTIVE_FIT_CTX.camKey);
    if (btn) btn.classList.toggle('hidden', !hasCtx);
    if (!panel) return;
    if (!hasCtx || !ACTIVE_FIT_CTX.open) {
      panel.classList.add('hidden');
      return;
    }
    panel.classList.remove('hidden');
    const camLbl = document.getElementById('maskFitCamLbl');
    if (camLbl) camLbl.textContent = ACTIVE_FIT_CTX.camKey;
    const cal = ACTIVE_FIT_CTX.maskRec?.fitCalibration?.[ACTIVE_FIT_CTX.camKey] || { dx: 0, dy: 0, sx: 1, sy: 1 };
    const dxPct = Math.round((cal.dx || 0) * 1000) / 10;
    const dyPct = Math.round((cal.dy || 0) * 1000) / 10;
    const sxPct = Math.round((cal.sx || 1) * 1000) / 10;
    const syPct = Math.round((cal.sy || 1) * 1000) / 10;
    document.getElementById('fitSliderDx').value = String(dxPct);
    document.getElementById('fitSliderDy').value = String(dyPct);
    document.getElementById('fitSliderSx').value = String(sxPct);
    document.getElementById('fitSliderSy').value = String(syPct);
    document.getElementById('fitValDx').textContent = `${dxPct > 0 ? '+' : ''}${dxPct}%`;
    document.getElementById('fitValDy').textContent = `${dyPct > 0 ? '+' : ''}${dyPct}%`;
    document.getElementById('fitValSx').textContent = `${sxPct}%`;
    document.getElementById('fitValSy').textContent = `${syPct}%`;
    const msg = document.getElementById('fitSaveMsg');
    if (msg) msg.textContent = '';
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return [h, s, l];
  }

  function hslToRgb(h, s, l) {
    h = ((h % 1) + 1) % 1;
    s = Math.max(0, Math.min(1, s));
    l = Math.max(0, Math.min(1, l));
    if (s === 0) {
      const v = Math.round(l * 255);
      return [v, v, v];
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue2rgb = (t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return [
      Math.round(hue2rgb(h + 1 / 3) * 255),
      Math.round(hue2rgb(h) * 255),
      Math.round(hue2rgb(h - 1 / 3) * 255)
    ];
  }

  function buildSeamlessMirrorTile(donorImg, donorBbox, sampleBox) {
    const sb = sampleBox || { x: 0.08, y: 0.22, w: 0.14, h: 0.56 };
    const sx = Math.max(0, Math.round(donorBbox.sx + sb.x * donorBbox.cw));
    const sy = Math.max(0, Math.round(donorBbox.sy + sb.y * donorBbox.ch));
    const sw = Math.max(12, Math.min(donorBbox.nw - sx, Math.round(sb.w * donorBbox.cw)));
    const sh = Math.max(12, Math.min(donorBbox.nh - sy, Math.round(sb.h * donorBbox.ch)));

    // Ограничиваем размер базового тайла до 320px для высокой скорости в браузере
    const maxTile = 320;
    const sc = Math.min(1, maxTile / Math.max(sw, sh));
    const tw = Math.max(12, Math.round(sw * sc));
    const th = Math.max(12, Math.round(sh * sc));

    const tile = document.createElement('canvas');
    tile.width = tw * 2;
    tile.height = th * 2;
    const tctx = tile.getContext('2d');
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';

    // Top-left (normal)
    tctx.drawImage(donorImg, sx, sy, sw, sh, 0, 0, tw, th);
    // Top-right (flip X)
    tctx.save();
    tctx.translate(tw * 2, 0);
    tctx.scale(-1, 1);
    tctx.drawImage(donorImg, sx, sy, sw, sh, 0, 0, tw, th);
    tctx.restore();
    // Bottom-left (flip Y)
    tctx.save();
    tctx.translate(0, th * 2);
    tctx.scale(1, -1);
    tctx.drawImage(donorImg, sx, sy, sw, sh, 0, 0, tw, th);
    tctx.restore();
    // Bottom-right (flip XY)
    tctx.save();
    tctx.translate(tw * 2, th * 2);
    tctx.scale(-1, -1);
    tctx.drawImage(donorImg, sx, sy, sw, sh, 0, 0, tw, th);
    tctx.restore();

    return tile;
  }

  function buildMappedGlassPolysForTarget(maskRec, origSrc, targetBbox, refBbox, cal) {
    if (!maskRec || !Array.isArray(maskRec.shapes) || !maskRec.shapes.length) return null;
    const { sx, sy, cw, ch, nw, nh } = targetBbox;
    const samePath = normToken(origSrc) === normToken(maskRec.imagePath || '');
    const origIsPhotos = String(origSrc || '').startsWith('photos/');
    const maskIsPhotos = String(maskRec.imagePath || '').startsWith('photos/');
    const sameCameraSet = samePath || (
      origIsPhotos === maskIsPhotos &&
      nw === (maskRec.imageWidth || 0) &&
      nh === (maskRec.imageHeight || 0)
    );

    const shapes = maskRec.shapes;
    let addShapes = shapes.filter(s => s.op !== 'subtract');
    let subShapes = shapes.filter(s => s.op === 'subtract');
    if (addShapes.length === 0 && subShapes.length > 0) {
      addShapes = [subShapes[subShapes.length - 1]];
      subShapes = subShapes.slice(0, -1);
    }
    if (!addShapes.length) return null;

    const mapPt = (pt) => {
      if (sameCameraSet) return [pt[0] * nw - sx, pt[1] * nh - sy];
      const rb = refBbox || targetBbox;
      return [((pt[0] - rb.rx) / (rb.rw || 1)) * cw, ((pt[1] - rb.ry) / (rb.rh || 1)) * ch];
    };

    let tMinX = cw, tMinY = ch, tMaxX = 0, tMaxY = 0;
    const rawAdds = [];
    for (const sh of addShapes) {
      const pts = getShapePolyPointsNormalized(sh, maskRec.imageWidth, maskRec.imageHeight);
      if (pts.length < 3) continue;
      const mPts = pts.map(mapPt);
      rawAdds.push(mPts);
      for (const p of mPts) {
        if (p[0] < tMinX) tMinX = p[0];
        if (p[1] < tMinY) tMinY = p[1];
        if (p[0] > tMaxX) tMaxX = p[0];
        if (p[1] > tMaxY) tMaxY = p[1];
      }
    }
    if (!rawAdds.length) return null;

    const cx = (tMinX + tMaxX) / 2;
    const cy = (tMinY + tMaxY) / 2;
    const pxCal = cal ? { dx: (cal.dx || 0) * cw, dy: (cal.dy || 0) * ch, sx: cal.sx || 1, sy: cal.sy || 1 } : null;

    const mappedAdds = rawAdds.map(mPts => pxCal ? mPts.map(p => applyFitCalibrationToPoint(p, cx, cy, pxCal)) : mPts);
    const mappedSubs = [];
    for (const sh of subShapes) {
      const pts = getShapePolyPointsNormalized(sh, maskRec.imageWidth, maskRec.imageHeight);
      if (pts.length < 3) continue;
      const mPts = pts.map(mapPt);
      mappedSubs.push(pxCal ? mPts.map(p => applyFitCalibrationToPoint(p, cx, cy, pxCal)) : mPts);
    }
    return { mappedAdds, mappedSubs };
  }

  function applyFilmTransferOnCanvas(targetCanvas, targetBbox, donorAsset, recipe, glassExclPolys) {
    if (!targetCanvas || !donorAsset?.img || !recipe) return;
    const cw = targetCanvas.width;
    const ch = targetCanvas.height;
    if (cw < 20 || ch < 20) return;

    // 1. Строим бесшовный зеркальный тайл из рамки образца на двери-доноре
    const tile = buildSeamlessMirrorTile(donorAsset.img, donorAsset.bbox, recipe.sampleBox);

    // 2. Заполняем слой текстуры плёнки в размер целевой двери с учётом масштаба, сдвига и направления волокон
    const texCanvas = document.createElement('canvas');
    texCanvas.width = cw;
    texCanvas.height = ch;
    const tctx = texCanvas.getContext('2d', { willReadFrequently: true });

    const scale = Math.max(0.35, Math.min(3.0, Number(recipe.scale) || 1));
    // Привязываем масштаб тайла к эталонной высоте превью Студии (680 px),
    // чтобы результат в Студии, в основном каталоге и при экспорте .webp был 1-в-1 идентичен на любом разрешении
    const studioRefH = Math.max(200, Math.min(680, targetBbox?.ch || ch));
    const effScale = scale * (ch / studioRefH);
    const offX = ((Number(recipe.offsetX) || 0) / 100) * cw;
    const offY = ((Number(recipe.offsetY) || 0) / 100) * ch;
    const tileMode = recipe.tileMode || 'vertical';

    const fillWithPattern = (ctx, x, y, w, h, rotated) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      const pat = ctx.createPattern(tile, 'repeat');
      if (pat) {
        ctx.translate(offX, offY);
        if (rotated) {
          ctx.translate(cw / 2, ch / 2);
          ctx.rotate(Math.PI / 2);
          ctx.translate(-ch / 2, -cw / 2);
        }
        ctx.scale(effScale, effScale);
        ctx.fillStyle = pat;
        const pad = Math.max(cw, ch) * 3 / effScale;
        ctx.fillRect(-pad, -pad, pad * 2, pad * 2);
      }
      ctx.restore();
    };

    if (tileMode === 'horizontal') {
      fillWithPattern(tctx, 0, 0, cw, ch, true);
    } else {
      fillWithPattern(tctx, 0, 0, cw, ch, false);
      if (tileMode === 'frame_split') {
        // Горизонтальное направление волокон для верхних и нижних поперечин (царг)
        const stileW = Math.round(cw * 0.17);
        const topRailH = Math.round(ch * 0.16);
        const botRailY = Math.round(ch * 0.84);
        fillWithPattern(tctx, stileW, 0, cw - stileW * 2, topRailH, true);
        fillWithPattern(tctx, stileW, botRailY, cw - stileW * 2, ch - botRailY, true);
      }
    }

    // 3. Строим маску исключений (белое = красим плёнкой, прозрачное = оставляем оригинал: стекло, ручка, молдинг)
    const keepMaskCanvas = document.createElement('canvas');
    keepMaskCanvas.width = cw;
    keepMaskCanvas.height = ch;
    const kctx = keepMaskCanvas.getContext('2d', { willReadFrequently: true });
    kctx.fillStyle = '#ffffff';
    kctx.fillRect(0, 0, cw, ch);

    const tracePts = (c, pts) => {
      c.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) c.moveTo(pts[i][0], pts[i][1]);
        else c.lineTo(pts[i][0], pts[i][1]);
      }
      c.closePath();
    };

    // Авто-исключение стекла по glass_masks.json (add минус subtract)
    if (recipe.autoExcludeGlass !== false && glassExclPolys && glassExclPolys.mappedAdds?.length) {
      const gMask = document.createElement('canvas');
      gMask.width = cw;
      gMask.height = ch;
      const gmctx = gMask.getContext('2d');
      gmctx.fillStyle = '#ffffff';
      glassExclPolys.mappedAdds.forEach(pts => { tracePts(gmctx, pts); gmctx.fill(); });
      if (glassExclPolys.mappedSubs?.length) {
        gmctx.globalCompositeOperation = 'destination-out';
        gmctx.fillStyle = '#000000';
        glassExclPolys.mappedSubs.forEach(pts => { tracePts(gmctx, pts); gmctx.fill(); });
      }
      kctx.globalCompositeOperation = 'destination-out';
      kctx.drawImage(gMask, 0, 0);
      kctx.globalCompositeOperation = 'source-over';
    }

    // Ручные исключения (ручка, петли, металлические молдинги и др.)
    const exclRects = Array.isArray(recipe.excludeRects) ? recipe.excludeRects : [];
    if (exclRects.length > 0) {
      kctx.globalCompositeOperation = 'destination-out';
      kctx.fillStyle = '#000000';
      for (const r of exclRects) {
        if (!r || r.w <= 0 || r.h <= 0) continue;
        kctx.fillRect(r.x * cw, r.y * ch, r.w * cw, r.h * ch);
      }
      kctx.globalCompositeOperation = 'source-over';
    }

    // 4. Пиксельный композитинг: переносим текстуру плёнки + цветокоррекцию + карту теней/фрезеровки целевой двери
    const octx = targetCanvas.getContext('2d', { willReadFrequently: true });
    const dstImg = octx.getImageData(0, 0, cw, ch);
    const texImg = tctx.getImageData(0, 0, cw, ch);
    const mskImg = kctx.getImageData(0, 0, cw, ch);
    const dst = dstImg.data;
    const tex = texImg.data;
    const msk = mskImg.data;

    // Измеряем опорную яркость ровной поверхности целевой двери (75-й перцентиль в зоне плёнки)
    const hist = new Uint32Array(256);
    let sampleCnt = 0;
    for (let i = 0; i < dst.length; i += 4) {
      if (msk[i + 3] < 128) continue;
      const lum = Math.min(255, Math.round(0.299 * dst[i] + 0.587 * dst[i + 1] + 0.114 * dst[i + 2]));
      if (lum > 250 || lum < 25) continue; // пропускаем чистый белый фон/чёрную рамку
      hist[lum]++;
      sampleCnt++;
    }
    let refLum = 222;
    if (sampleCnt > 100) {
      const targetRank = sampleCnt * 0.76;
      let acc = 0;
      for (let v = 0; v < 256; v++) {
        acc += hist[v];
        if (acc >= targetRank) { refLum = Math.max(95, v); break; }
      }
    }

    const brightDelta = (Number(recipe.brightness) || 0) * 2.2;
    const contrastFactor = 1 + (Number(recipe.contrast) || 0) / 100;
    const satDelta = (Number(recipe.saturation) || 0) / 100;
    const hueShift = (Number(recipe.hue) || 0) / 360;
    const relief = Math.max(0.2, Math.min(2.2, Number(recipe.reliefStrength) || 1));
    const needHsl = Math.abs(satDelta) > 0.005 || Math.abs(hueShift) > 0.001;

    for (let i = 0; i < dst.length; i += 4) {
      const alphaMask = msk[i + 3];
      if (alphaMask === 0) continue;

      const tr = dst[i], tg = dst[i + 1], tb = dst[i + 2];
      // Не закрашиваем чисто-белый фон снаружи двери (если остались 1-2px уголки)
      if (tr >= 251 && tg >= 251 && tb >= 251) continue;

      const tLum = 0.299 * tr + 0.587 * tg + 0.114 * tb;
      const sh = tLum / refLum;
      const shade = Math.max(0.18, Math.min(1.24, 1 + (sh - 1) * relief));
      // Лёгкий блик на гранях багета/фрезеровки (чтобы рельеф был виден даже на тёмных плёнках)
      const specLift = sh > 1.015 ? Math.min(48, (sh - 1.015) * relief * 95) : 0;

      let dr = tex[i], dg = tex[i + 1], db = tex[i + 2];

      if (needHsl) {
        const [h, s, l] = rgbToHsl(dr, dg, db);
        const [nr, ng, nb] = hslToRgb(h + hueShift, s * (1 + satDelta), l);
        dr = nr; dg = ng; db = nb;
      }

      if (contrastFactor !== 1 || brightDelta !== 0) {
        dr = (dr - 128) * contrastFactor + 128 + brightDelta;
        dg = (dg - 128) * contrastFactor + 128 + brightDelta;
        db = (db - 128) * contrastFactor + 128 + brightDelta;
      }

      const nr = Math.max(0, Math.min(255, Math.round(dr * shade + specLift)));
      const ng = Math.max(0, Math.min(255, Math.round(dg * shade + specLift)));
      const nb = Math.max(0, Math.min(255, Math.round(db * shade + specLift)));

      if (alphaMask === 255) {
        dst[i] = nr;
        dst[i + 1] = ng;
        dst[i + 2] = nb;
      } else {
        const a = alphaMask / 255;
        dst[i] = Math.round(tr * (1 - a) + nr * a);
        dst[i + 1] = Math.round(tg * (1 - a) + ng * a);
        dst[i + 2] = Math.round(tb * (1 - a) + nb * a);
      }
    }

    octx.putImageData(dstImg, 0, 0);
  }

  async function renderDoorPreviewWithOptionalGlass(imgEl, origSrc, previewInfo, renderSeq) {
    if (!imgEl || !origSrc || origSrc.startsWith('data:')) return;
    try {
      const nw = imgEl.naturalWidth || 0;
      const nh = imgEl.naturalHeight || 0;
      if (nw < 40 || nh < 40) return;

      const targetBbox = DOOR_BOUNDS_CACHE.get(origSrc) || detectDoorBoundsFromImage(imgEl);
      DOOR_BOUNDS_CACHE.set(origSrc, targetBbox);

      const { sx, sy, cw, ch } = targetBbox;
      const wantGlass = Boolean(previewInfo?.applyGlassMask && previewInfo?.maskRec && previewInfo?.glassStyle);
      const wantFilm = Boolean(previewInfo?.applyFilmRecipe && previewInfo?.filmRecipe?.donorPath);
      const camKey = getCameraFitKey(origSrc, nw, nh);
      const donorKey = wantGlass && previewInfo.donor ? `${previewInfo.donor.mode}:${previewInfo.donor.path}` : 'synth';
      const patKey = wantGlass ? (previewInfo.wantPattern || 'nopat') : 'nopat';
      const styleKey = wantGlass ? `${previewInfo.glassStyle.cacheKey}||${patKey}||${donorKey}` : 'raw';
      const filmKey = wantFilm ? `${previewInfo.filmRecipe.updatedAt || 'f1'}@${previewInfo.filmRecipe.donorPath}` : 'nofilm';
      const cal = (wantGlass || wantFilm) ? previewInfo.maskRec?.fitCalibration?.[camKey] : null;
      const calKey = cal ? `${cal.dx},${cal.dy},${cal.sx},${cal.sy}` : '0';
      const maskStamp = (wantGlass || wantFilm) ? (previewInfo.maskRec?.updatedAt || 'm1') : '';
      const cacheKey = `${origSrc}||${maskStamp}||${filmKey}||${styleKey}||${calKey}`;

      if (wantGlass && previewInfo.model) {
        ACTIVE_FIT_CTX.maskKey = getMaskKey(state.factory, previewInfo.model.id);
        ACTIVE_FIT_CTX.camKey = camKey;
        ACTIVE_FIT_CTX.maskRec = previewInfo.maskRec;
        syncFitCalibrationPanel();
      } else {
        ACTIVE_FIT_CTX.maskRec = null;
        ACTIVE_FIT_CTX.camKey = '';
        ACTIVE_FIT_CTX.open = false;
        syncFitCalibrationPanel();
      }

      if (RENDERED_PREVIEW_CACHE.has(cacheKey)) {
        const cachedUrl = RENDERED_PREVIEW_CACHE.get(cacheKey);
        if (renderSeq === PREVIEW_RENDER_SEQ && cachedUrl && imgEl.getAttribute('src') !== cachedUrl) {
          imgEl.dataset.origSrc = origSrc;
          imgEl.src = cachedUrl;
        }
        return;
      }

      // 1. Рисуем обрезанную целевую дверь на базовый canvas (cw × ch)
      const out = document.createElement('canvas');
      out.width = cw;
      out.height = ch;
      const octx = out.getContext('2d');
      octx.drawImage(imgEl, sx, sy, cw, ch, 0, 0, cw, ch);

      // 1.5. Если задан рецепт переноса плёнки — накладываем плёнку донора с сохранением рельефа и защитой стекла/ручек
      if (wantFilm) {
        const filmDonorAsset = await loadImageAsset(previewInfo.filmRecipe.donorPath);
        if (renderSeq !== PREVIEW_RENDER_SEQ) return;
        let glassExcl = null;
        if (previewInfo.maskRec && previewInfo.filmRecipe.autoExcludeGlass !== false) {
          let mRefBbox = targetBbox;
          const mSame = normToken(origSrc) === normToken(previewInfo.maskRec.imagePath || '') || (
            origSrc.startsWith('photos/') === String(previewInfo.maskRec.imagePath || '').startsWith('photos/') &&
            nw === (previewInfo.maskRec.imageWidth || 0) &&
            nh === (previewInfo.maskRec.imageHeight || 0)
          );
          if (!mSame && previewInfo.maskRec.imagePath) {
            const lr = await loadImageForBounds(previewInfo.maskRec.imagePath);
            if (renderSeq !== PREVIEW_RENDER_SEQ) return;
            if (lr) mRefBbox = lr;
          }
          glassExcl = buildMappedGlassPolysForTarget(previewInfo.maskRec, origSrc, targetBbox, mRefBbox, cal);
        }
        if (filmDonorAsset) {
          applyFilmTransferOnCanvas(out, targetBbox, filmDonorAsset, previewInfo.filmRecipe, glassExcl);
        }
      }

      if (!wantGlass) {
        if (wantFilm || targetBbox.trimmed) {
          const outUrl = out.toDataURL('image/jpeg', 0.92);
          if (!wantFilm) TRIMMED_IMG_CACHE.set(origSrc, outUrl);
          RENDERED_PREVIEW_CACHE.set(cacheKey, outUrl);
          if (renderSeq === PREVIEW_RENDER_SEQ) {
            imgEl.dataset.origSrc = origSrc;
            imgEl.src = outUrl;
          }
        } else {
          TRIMMED_IMG_CACHE.set(origSrc, '');
        }
        return;
      }

      // 2. Определяем эталонный bbox маски + при наличии загружаем реальное фото-донор стекла
      const maskRec = previewInfo.maskRec;
      const samePath = normToken(origSrc) === normToken(maskRec.imagePath || '');
      const origIsPhotos = origSrc.startsWith('photos/');
      const maskIsPhotos = String(maskRec.imagePath || '').startsWith('photos/');
      const sameCameraSet = samePath || (
        origIsPhotos === maskIsPhotos &&
        nw === (maskRec.imageWidth || 0) &&
        nh === (maskRec.imageHeight || 0)
      );

      let refBbox = targetBbox;
      if (!sameCameraSet && maskRec.imagePath) {
        const loadedRef = await loadImageForBounds(maskRec.imagePath);
        if (renderSeq !== PREVIEW_RENDER_SEQ) return;
        if (loadedRef) refBbox = loadedRef;
      }

      let donorAsset = null;
      if (previewInfo.donor && previewInfo.donor.path) {
        donorAsset = await loadImageAsset(previewInfo.donor.path);
        if (renderSeq !== PREVIEW_RENDER_SEQ) return;
      }

      // 3. Собираем слои маски: add (+) минус subtract (−)
      const shapes = Array.isArray(maskRec.shapes) ? maskRec.shapes : [];
      let addShapes = shapes.filter(s => s.op !== 'subtract');
      let subShapes = shapes.filter(s => s.op === 'subtract');
      if (addShapes.length === 0 && subShapes.length > 0) {
        addShapes = [subShapes[subShapes.length - 1]];
        subShapes = subShapes.slice(0, -1);
      }
      if (addShapes.length === 0) return;

      const mapRawToTarget = (pt) => {
        if (sameCameraSet) {
          return [pt[0] * nw - sx, pt[1] * nh - sy];
        }
        const ux = (pt[0] - refBbox.rx) / (refBbox.rw || 1);
        const uy = (pt[1] - refBbox.ry) / (refBbox.rh || 1);
        return [ux * cw, uy * ch];
      };

      const rawAdds = [];
      let tMinX = cw, tMinY = ch, tMaxX = 0, tMaxY = 0;
      for (const sh of addShapes) {
        const pts = getShapePolyPointsNormalized(sh, maskRec.imageWidth, maskRec.imageHeight);
        if (pts.length < 3) continue;
        const mPts = pts.map(mapRawToTarget);
        rawAdds.push({ normPts: pts, targetPts: mPts });
        for (const p of mPts) {
          if (p[0] < tMinX) tMinX = p[0];
          if (p[1] < tMinY) tMinY = p[1];
          if (p[0] > tMaxX) tMaxX = p[0];
          if (p[1] > tMaxY) tMaxY = p[1];
        }
      }
      if (!rawAdds.length) return;

      // Применяем сохранённую калибровку сдвига/масштаба (если настроена для этого рендера)
      const cx = (tMinX + tMaxX) / 2;
      const cy = (tMinY + tMaxY) / 2;
      const pxCal = cal ? { dx: (cal.dx || 0) * cw, dy: (cal.dy || 0) * ch, sx: cal.sx || 1, sy: cal.sy || 1 } : null;

      let minX = cw, minY = ch, maxX = 0, maxY = 0;
      const mappedAdds = rawAdds.map(item => {
        const pts = pxCal ? item.targetPts.map(p => applyFitCalibrationToPoint(p, cx, cy, pxCal)) : item.targetPts;
        for (const p of pts) {
          if (p[0] < minX) minX = p[0];
          if (p[1] < minY) minY = p[1];
          if (p[0] > maxX) maxX = p[0];
          if (p[1] > maxY) maxY = p[1];
        }
        return pts;
      });

      const mappedSubs = [];
      for (const sh of subShapes) {
        const pts = getShapePolyPointsNormalized(sh, maskRec.imageWidth, maskRec.imageHeight);
        if (pts.length < 3) continue;
        const mPts = pts.map(mapRawToTarget);
        mappedSubs.push(pxCal ? mPts.map(p => applyFitCalibrationToPoint(p, cx, cy, pxCal)) : mPts);
      }

      const tracePts = (c, pts) => {
        c.beginPath();
        for (let i = 0; i < pts.length; i++) {
          if (i === 0) c.moveTo(pts[i][0], pts[i][1]);
          else c.lineTo(pts[i][0], pts[i][1]);
        }
        c.closePath();
      };

      // Альфа-маска
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = cw;
      maskCanvas.height = ch;
      const mctx = maskCanvas.getContext('2d');
      mctx.fillStyle = '#ffffff';
      mappedAdds.forEach(pts => { tracePts(mctx, pts); mctx.fill(); });
      if (mappedSubs.length > 0) {
        mctx.globalCompositeOperation = 'destination-out';
        mctx.fillStyle = '#000000';
        mappedSubs.forEach(pts => { tracePts(mctx, pts); mctx.fill(); });
      }

      // Слой стекла: либо вырезаем РЕАЛЬНОЕ стекло из фото-донора (с тонировкой если нужно), либо процедурный fallback
      const glassCanvas = document.createElement('canvas');
      glassCanvas.width = cw;
      glassCanvas.height = ch;
      const gctx = glassCanvas.getContext('2d');

      const gx = Math.max(0, minX);
      const gy = Math.max(0, minY);
      const gw = Math.max(2, maxX - minX);
      const gh = Math.max(2, maxY - minY);

      let paintedFromDonor = false;
      if (donorAsset && donorAsset.img && donorAsset.bbox) {
        const dImg = donorAsset.img;
        const dBbox = donorAsset.bbox;
        const dPath = previewInfo.donor.path;
        const donorSameCam = (dPath.startsWith('photos/') === maskIsPhotos) &&
          dBbox.nw === (maskRec.imageWidth || 0) &&
          dBbox.nh === (maskRec.imageHeight || 0);

        let dMinX = dBbox.nw, dMinY = dBbox.nh, dMaxX = 0, dMaxY = 0;
        for (const item of rawAdds) {
          for (const pt of item.normPts) {
            let px, py;
            if (donorSameCam) {
              px = pt[0] * dBbox.nw;
              py = pt[1] * dBbox.nh;
            } else {
              const ux = (pt[0] - refBbox.rx) / (refBbox.rw || 1);
              const uy = (pt[1] - refBbox.ry) / (refBbox.rh || 1);
              px = dBbox.sx + ux * dBbox.cw;
              py = dBbox.sy + uy * dBbox.ch;
            }
            if (px < dMinX) dMinX = px;
            if (py < dMinY) dMinY = py;
            if (px > dMaxX) dMaxX = px;
            if (py > dMaxY) dMaxY = py;
          }
        }
        const dW = Math.round(dMaxX - dMinX);
        const dH = Math.round(dMaxY - dMinY);
        if (dW >= 2 && dH >= 2) {
          const patch = document.createElement('canvas');
          patch.width = Math.max(1, Math.round(gw));
          patch.height = Math.max(1, Math.round(gh));
          const pctx = patch.getContext('2d');
          pctx.imageSmoothingEnabled = true;
          pctx.imageSmoothingQuality = 'high';
          pctx.drawImage(
            dImg,
            Math.max(0, dMinX), Math.max(0, dMinY),
            Math.min(dBbox.nw - Math.max(0, dMinX), dW),
            Math.min(dBbox.nh - Math.max(0, dMinY), dH),
            0, 0, patch.width, patch.height
          );

          if (previewInfo.donor.mode === 'recolor') {
            recolorDonorGlassPatch(patch, previewInfo.glassStyle);
          }

          gctx.drawImage(patch, gx, gy, gw, gh);
          paintedFromDonor = true;
        }
      }

      if (!paintedFromDonor) {
        const customSwatch = await tryLoadCustomGlassSwatch(previewInfo.glassStyle.kind);
        if (renderSeq !== PREVIEW_RENDER_SEQ) return;
        paintGlassMaterialOnCanvas(gctx, cw, ch, gx, gy, gw, gh, previewInfo.glassStyle, out, customSwatch, previewInfo.wantPattern);
        // Фирменные геометрические гравировки ст.1 (Monserrat 2/4 — тройная рамка; Sensation 2 — ромбы 3×5)
        const mCodeLow = String(previewInfo.model?.code || '').toLowerCase().trim();
        if (previewInfo.wantPattern === 'st_1') {
          if (/^(?:mns|monserrat)\s*[24]\b/.test(mCodeLow)) {
            drawMonserratTripleFrameEngraving(gctx, gx, gy, gw, gh, previewInfo.glassStyle.kind);
          } else if (/^(?:se|sensation)\s*2\b/.test(mCodeLow)) {
            drawSensation2DiamondEngraving(gctx, gx, gy, gw, gh, previewInfo.glassStyle.kind);
          }
        }
      }

      // Лёгкая внутренняя тень по стыку со штапиком (для процедурного и перекрашенного стекла; на узких полосах < 8px не затемняем)
      const minGlassDim = Math.min(gw, gh);
      if ((!paintedFromDonor || previewInfo.donor?.mode === 'recolor') && minGlassDim >= 8) {
        const shadowW = Math.max(1, Math.min(Math.round(cw / 200), Math.floor(minGlassDim / 6)));
        gctx.save();
        gctx.strokeStyle = 'rgba(15, 20, 30, 0.20)';
        gctx.lineWidth = shadowW * 2;
        gctx.lineJoin = 'round';
        mappedAdds.forEach(pts => { tracePts(gctx, pts); gctx.stroke(); });
        mappedSubs.forEach(pts => { tracePts(gctx, pts); gctx.stroke(); });
        gctx.restore();
      }

      // Рифлёное стекло (вертикальные преломляющие рёбра Флутс/Мору)
      if (previewInfo.glassStyle.fluted) {
        const ribW = Math.max(4, Math.round(cw / 42));
        gctx.save();
        for (let rx = gx; rx < gx + gw; rx += ribW) {
          const ribGrad = gctx.createLinearGradient(rx, 0, rx + ribW, 0);
          ribGrad.addColorStop(0.0, 'rgba(15, 23, 42, 0.24)');
          ribGrad.addColorStop(0.22, 'rgba(255, 255, 255, 0.34)');
          ribGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.05)');
          ribGrad.addColorStop(0.85, 'rgba(15, 23, 42, 0.16)');
          ribGrad.addColorStop(1.0, 'rgba(15, 23, 42, 0.24)');
          gctx.fillStyle = ribGrad;
          gctx.fillRect(rx, gy, ribW, gh);
        }
        gctx.restore();
      }

      // Фацет (если выбран вариант с фацетом и донор сам не был фацетом)
      if (previewInfo.glassStyle.facet && !(paintedFromDonor && previewInfo.donor?.rec?.photoGlass?.facet)) {
        const bevelW = Math.max(3, Math.round(cw / 65));
        gctx.save();
        gctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
        gctx.lineWidth = bevelW * 2;
        mappedAdds.forEach(pts => { tracePts(gctx, pts); gctx.stroke(); });
        gctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
        gctx.lineWidth = Math.max(1.5, bevelW * 0.45);
        mappedAdds.forEach(pts => { tracePts(gctx, pts); gctx.stroke(); });
        gctx.restore();
      }

      // Обрезаем слой стекла строго по альфа-маске (вырезы под ручки и филёнки остаются нетронутыми!)
      gctx.globalCompositeOperation = 'destination-in';
      gctx.drawImage(maskCanvas, 0, 0);

      // Накладываем готовое стекло на дверь
      octx.drawImage(glassCanvas, 0, 0);

      const renderedUrl = out.toDataURL('image/jpeg', 0.92);
      RENDERED_PREVIEW_CACHE.set(cacheKey, renderedUrl);
      if (renderSeq === PREVIEW_RENDER_SEQ) {
        imgEl.dataset.origSrc = origSrc;
        imgEl.src = renderedUrl;
      }
    } catch (_) {
      // Если открыто локально через file:// (CORS), оставляем оригинал
    }
  }

  function updateDoorPreviewImage() {
    ensurePreviewStyles();
    const col = getCurrentCollection();
    const model = getCurrentModel();
    const imgEl = document.getElementById('modelImg');
    if (!imgEl || !model) return;

    imgEl.style.filter = 'none';
    imgEl.style.cursor = 'zoom-in';

    const renderSeq = ++PREVIEW_RENDER_SEQ;
    const preview = resolveDynamicDoorPreview(col, model);
    const targetSrc = preview.src || resolveModelImage(col, model);

    const imgBox = imgEl.closest('.hero-img-box') || imgEl.parentNode;
    if (imgBox) {
      imgBox.classList.toggle('doorline-preview', state.factory === 'doorline');
    }
    const layoutRow = imgBox?.parentNode;
    if (layoutRow) {
      layoutRow.classList.add('hero-layout-fixed');
    }
    const heroCard = imgBox?.closest('.card, .hero-card, section') || layoutRow;
    if (heroCard) {
      heroCard.classList.add('hero-card-with-badge');
      ensureFitCalibrationUi(heroCard);
    }

    if (targetSrc) {
      const candidates = [targetSrc];
      if (state.factory === 'doorline' && targetSrc.startsWith('images/doorline/')) {
        const tail = targetSrc.slice('images/doorline/'.length);
        candidates.push('doorline_hd_images/' + tail);
        candidates.push('images/doorline_hd_images/' + tail);
        candidates.push('images/' + tail);
      }
      const fallbackSrc = resolveModelImage(col, model);
      if (fallbackSrc && !candidates.includes(fallbackSrc)) candidates.push(fallbackSrc);
      const colFallback = resolveModelImage(col, null);
      if (colFallback && !candidates.includes(colFallback)) candidates.push(colFallback);

      let candIdx = 0;
      const tryNextCandidate = () => {
        if (candIdx >= candidates.length) {
          imgEl.style.display = 'none';
          return;
        }
        const rawPath = candidates[candIdx++];
        const isFallback = (rawPath === fallbackSrc || rawPath === colFallback) && rawPath !== targetSrc;
        imgEl.dataset.origSrc = rawPath;

        const wantGlass = Boolean(preview.applyGlassMask && preview.maskRec && preview.glassStyle);
        const wantFilm = Boolean(preview.applyFilmRecipe && preview.filmRecipe?.donorPath);
        const cachedBbox = DOOR_BOUNDS_CACHE.get(rawPath);
        if (cachedBbox && (wantGlass || wantFilm)) {
          const camKey = getCameraFitKey(rawPath, cachedBbox.nw, cachedBbox.nh);
          const donorKey = wantGlass && preview.donor ? `${preview.donor.mode}:${preview.donor.path}` : 'synth';
          const patKey = wantGlass ? (preview.wantPattern || 'nopat') : 'nopat';
          const styleKey = wantGlass ? `${preview.glassStyle.cacheKey}||${patKey}||${donorKey}` : 'raw';
          const filmKey = wantFilm ? `${preview.filmRecipe.updatedAt || 'f1'}@${preview.filmRecipe.donorPath}` : 'nofilm';
          const cal = preview.maskRec?.fitCalibration?.[camKey];
          const calKey = cal ? `${cal.dx},${cal.dy},${cal.sx},${cal.sy}` : '0';
          const maskStamp = preview.maskRec?.updatedAt || 'm1';
          const cacheKey = `${rawPath}||${maskStamp}||${filmKey}||${styleKey}||${calKey}`;
          const cachedRendered = RENDERED_PREVIEW_CACHE.get(cacheKey);
          if (cachedRendered) {
            if (wantGlass) {
              ACTIVE_FIT_CTX.maskKey = getMaskKey(state.factory, model.id);
              ACTIVE_FIT_CTX.camKey = camKey;
              ACTIVE_FIT_CTX.maskRec = preview.maskRec;
            } else {
              ACTIVE_FIT_CTX.maskRec = null;
              ACTIVE_FIT_CTX.camKey = '';
              ACTIVE_FIT_CTX.open = false;
            }
            syncFitCalibrationPanel();
            imgEl.onload = null;
            imgEl.src = cachedRendered;
            imgEl.style.display = 'block';
            return;
          }
        }

        if (!wantGlass && !wantFilm) {
          ACTIVE_FIT_CTX.maskRec = null;
          ACTIVE_FIT_CTX.camKey = '';
          ACTIVE_FIT_CTX.open = false;
          syncFitCalibrationPanel();
          const cachedTrim = TRIMMED_IMG_CACHE.get(rawPath);
          if (cachedTrim) {
            imgEl.onload = null;
            imgEl.src = cachedTrim;
            imgEl.style.display = 'block';
            return;
          }
        }

        imgEl.crossOrigin = 'anonymous';
        imgEl.onload = () => {
          const curOrig = imgEl.dataset.origSrc || '';
          if (curOrig && !imgEl.src.startsWith('data:')) {
            renderDoorPreviewWithOptionalGlass(imgEl, curOrig, preview, renderSeq);
          }
        };
        imgEl.onerror = () => {
          tryNextCandidate();
        };
        imgEl.src = encodeURI(rawPath);
        imgEl.style.display = 'block';

        if (isFallback && state.factory === 'doorline' && DOORLINE_PHOTO_INDEX.length > 0) {
          const bEl = document.getElementById('previewMatchBadge');
          if (bEl) {
            bEl.textContent = 'HD-фото не загрузилось (проверь папку images/doorline/)';
            bEl.classList.remove('matched');
          }
        }
      };

      tryNextCandidate();
    } else {
      imgEl.style.display = 'none';
    }

    let badgeEl = document.getElementById('previewMatchBadge');
    if (!badgeEl && heroCard) {
      badgeEl = document.createElement('div');
      badgeEl.id = 'previewMatchBadge';
      heroCard.appendChild(badgeEl);
    } else if (badgeEl && heroCard && badgeEl.parentNode !== heroCard) {
      heroCard.appendChild(badgeEl);
    }

    if (badgeEl) {
      if (!isDevModeActive()) {
        badgeEl.textContent = '';
        badgeEl.classList.remove('matched');
      } else if (state.factory === 'doorline') {
        if (DOORLINE_PHOTO_INDEX.length > 0 && preview.details) {
          badgeEl.textContent = preview.details;
          badgeEl.classList.toggle('matched', Boolean(preview.matched));
        } else {
          badgeEl.textContent = '';
          badgeEl.classList.remove('matched');
        }
      } else if (PHOTO_INDEX.length > 0 || preview.applyGlassMask) {
        badgeEl.textContent = preview.details || 'нет фото для модели в папке';
        badgeEl.classList.toggle('matched', Boolean(preview.matched));
      } else {
        badgeEl.textContent = '';
        badgeEl.classList.remove('matched');
      }
    }
  }

  function resolveModelImage(col, model) {
    if (model && model.image) return model.image;
    const allColImgs = (col?.models || []).map(m => m.image).filter(Boolean);
    return allColImgs[0] || 'images/image120.png';
  }

  function ensurePrintTagModalAndStyles() {
    if (!document.getElementById('printTagStyle')) {
      const st = document.createElement('style');
      st.id = 'printTagStyle';
      st.textContent = `
        .price-tag-modal {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.85);
          display: none;
          align-items: center;
          justify-content: center;
          padding: 16px;
          z-index: 1200;
          overflow-y: auto;
        }
        .price-tag-modal.open { display: flex; }
        .price-tag-sheet-wrap {
          background: #161b22;
          border: 1px solid #30363d;
          border-radius: 14px;
          padding: 16px;
          max-width: 540px;
          width: 100%;
          max-height: 92vh;
          overflow-y: auto;
        }
        .price-tag-toolbar {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 12px;
        }
        .price-tag-cards {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .price-tag-card {
          width: 95mm;
          height: 140mm;
          box-sizing: border-box;
          margin: 0 auto;
          background: #ffffff;
          color: #000000;
          border: 1px solid #222222;
          border-radius: 0px;
          padding: 4.5mm 5mm 3.5mm;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          overflow: hidden;
          font-family: Arial, "Helvetica Neue", Helvetica, sans-serif;
        }
        .pt-logo-slot {
          height: 12mm;
          min-height: 12mm;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 2mm;
          flex-shrink: 0;
        }
        .pt-logo-slot svg, .pt-logo-slot img {
          max-height: 10mm !important;
          max-width: 82mm !important;
          width: auto !important;
          height: auto !important;
        }
        .pt-body {
          flex: 1 1 auto;
          display: flex;
          flex-direction: column;
          justify-content: space-evenly;
          min-height: 0;
        }
        .pt-row {
          display: flex;
          justify-content: flex-start;
          align-items: center;
          gap: 3mm;
          margin-bottom: 1.5mm;
          font-size: 11px;
          line-height: 1.15;
        }
        .pt-lbl {
          color: #111111;
          font-size: 10.5px;
          font-weight: 400;
          line-height: 1.12;
          flex: 0 0 24mm;
          text-align: left;
        }
        .pt-val {
          font-weight: 700;
          color: #000000;
          text-align: left;
          flex: 1;
          min-width: 0;
          word-break: break-word;
        }
        .pt-model-val {
          font-size: 19px;
          font-weight: 700;
          line-height: 1.06;
          text-decoration: underline;
        }
        .pt-model-val span {
          font-size: 14px !important;
          line-height: 1.08;
        }
        .pt-sub-val {
          font-size: 14px;
          font-weight: 700;
          line-height: 1.12;
          text-decoration: underline;
        }
        .pt-leaf-price {
          font-size: 32px;
          font-weight: 700;
          line-height: 1.02;
          color: #c80000;
          border-bottom: 3px solid #c80000;
          padding-bottom: 1px;
          display: inline-block;
        }
        .pt-total-price {
          font-size: 29px;
          font-weight: 700;
          line-height: 1.02;
          color: #000000;
          border-bottom: 3px solid #000000;
          padding-bottom: 1px;
          display: inline-block;
        }
        .pt-country {
          margin-top: 2mm;
          text-align: center;
          font-size: 10px;
          font-weight: 400;
          color: #222222;
          flex-shrink: 0;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 6mm;
          }
          body > *:not(#printTagModal) { display: none !important; }
          #printTagModal {
            position: static !important;
            display: block !important;
            background: #ffffff !important;
            padding: 0 !important;
            overflow: visible !important;
          }
          .price-tag-sheet-wrap {
            background: #ffffff !important;
            border: none !important;
            padding: 0 !important;
            max-width: none !important;
            max-height: none !important;
            overflow: visible !important;
          }
          .price-tag-toolbar { display: none !important; }
          .price-tag-cards {
            display: flex !important;
            flex-direction: row !important;
            flex-wrap: wrap !important;
            gap: 4mm !important;
            justify-content: flex-start !important;
          }
          .price-tag-card {
            width: 95mm !important;
            height: 140mm !important;
            margin: 0 !important;
            border: 1px solid #111827 !important;
            border-radius: 0 !important;
            page-break-inside: avoid;
            break-inside: avoid;
          }
        }
      `;
      document.head.appendChild(st);
    }

    if (!document.getElementById('printTagModal')) {
      const modal = document.createElement('div');
      modal.id = 'printTagModal';
      modal.className = 'price-tag-modal';
      modal.innerHTML = `
        <div class="price-tag-sheet-wrap">
          <div class="price-tag-toolbar">
            <strong style="color:#e6edf3;font-size:15px;">Макет ценника</strong>
            <div style="display:flex;gap:8px;">
              <button type="button" id="btnDoPrintTag" class="btn-primary" style="width:auto;padding:8px 14px;font-size:13px;">Печать</button>
              <button type="button" id="btnClosePrintTag" class="btn-close" style="background:#1f2630;border:1px solid #30363d;border-radius:8px;padding:6px 10px;color:#e6edf3;">✕</button>
            </div>
          </div>
          <div class="price-tag-cards" id="priceTagCardsContainer"></div>
        </div>
      `;
      document.body.appendChild(modal);

      modal.addEventListener('click', (e) => {
        if (e.target === modal || e.target.id === 'btnClosePrintTag') {
          modal.classList.remove('open');
        }
      });

      document.getElementById('btnDoPrintTag')?.addEventListener('click', () => {
        window.print();
      });
    }
  }

  const DOORLINE_HW_CODES = {
    'dl_hw_5': '/1',
    'dl_hw_6': '/2',
    'dl_hw_7': '/3',
    'dl_hw_8': '/3',
    'dl_hw_9': '/33',
    'dl_hw_10': '/14',
    'dl_hw_11': '/21',
    'dl_hw_12': '/25',
    'dl_hw_13': '/18',
    'dl_hw_14': '/500',
    'dl_hw_16': '/5',
    'dl_hw_18': '/9',
    'dl_hw_19': '/6(3)/9',
    'dl_hw_20': '/6/9',
    'dl_hw_21': '/22',
    'dl_hw_22': '/6(3)/22',
    'dl_hw_23': '/6/22',
    'dl_hw_24': '/6(3)',
    'dl_hw_25': '/6',
    'dl_hw_26': '/8',
    'dl_hw_27': '/6(3)/8',
    'dl_hw_28': '/6/8',
    'dl_hw_29': '/24',
    'dl_hw_30': '/6(3)/24',
    'dl_hw_31': '/6/24',
    'dl_hw_41': '/34',
    'dl_hw_42': '/13',
    'dl_hw_43': '/23',
    'dl_hw_44': '/10',
    'dl_hw_45': '/19',
    'dl_hw_46': '/35',
    'dl_hw_47': '/28',
    'dl_hw_48': '/28',
    'dl_hw_49': '/27',
    'dl_hw_50': '/27',
    'dl_hw_51': '/23',
    'dl_hw_52': '/38',
    'dl_hw_53': '/37',
    'dl_hw_55': '/36',
    'dl_hw_56': '/31',
    'dl_hw_57': '/31',
    'dl_hw_58': '/30',
    'dl_hw_59': '/30',
    'dl_hw_62': '/7',
    'dl_hw_66': '/ФАЦ',
    'dl_hw_67': '/Ш',
    'dl_hw_68': '/47мм',
    'dl_hw_69': '/Ш 47мм',
    'dl_hw_70': '/П'
  };

  const DOORLINE_EDGE_CODES = {
    'abs_white': '/6/32',
    'abs_chrome': '/6',
    'abs_black': '/6/8',
    'abs_beige': '/6/40',
    'alu_chrome_2': '',
    'alu_chrome_3': '/6(3)',
    'alu_chrome_4': '/6',
    'alu_black_2': '/8',
    'alu_black_3': '/6(3)/8',
    'alu_black_4': '/6/8',
    'alu_bronze_2': '/9',
    'alu_bronze_3': '/6(3)/9',
    'alu_bronze_4': '/6/9',
    'alu_gold_2': '/22',
    'alu_gold_3': '/6(3)/22',
    'alu_gold_4': '/6/22',
    'alu_champagne_2': '/24',
    'alu_champagne_3': '/6(3)/24',
    'alu_champagne_4': '/6/24'
  };

  function getDoorlineSeriesCode(colName) {
    const low = String(colName || '').toLowerCase();
    if (low.includes('400') || low.includes('авс')) return '/400';
    if (low.includes('500') || low.includes('модерн')) return '/500';
    return '';
  }

  function formatOpeningCode(w, h) {
    const nw = Number(w) || 800;
    const nh = Number(h) || 2000;
    if (nh % 100 === 0 && nw % 100 === 0) {
      return `${Math.round(nh / 100) + 1}-${Math.round(nw / 100) + 1}`;
    }
    return `${nh}×${nw}`;
  }

  function normalizeDoorPrefix(name, hasGlass) {
    let s = String(name || '').trim();
    if (/^(ДГ|ДО|ДУ)[\s-]/i.test(s)) {
      return s.replace(/^(ДГ|ДО|ДУ)-+/i, '$1 ').replace(/\s+/g, ' ').trim();
    }
    const low = s.toLowerCase();
    const isGlazed = Boolean(hasGlass) || /ст\.|стекл|зеркал|lacobel|matelac|триплекс|фацет|сатинат|витраж/.test(low);
    return `${isGlazed ? 'ДО' : 'ДГ'} ${s}`.replace(/\s+/g, ' ').trim();
  }

  function getTagCoatingTypeLabel(selectedCoating) {
    if (state.factory === 'doorline') {
      const fn = String(state.doorlineFilmName || selectedCoating?.color || '').toLowerCase();
      if (fn.includes('грунт')) return 'Грунт';
      if (fn.includes('пэт')) return 'ПЭТ';
      return 'ПВХ';
    }
    if (state.coatingType === 'grunt') return 'Грунт';
    if (state.coatingType === 'enamel') return 'Эмаль';
    const raw = `${selectedCoating?.series || ''} ${selectedCoating?.color || ''}`.toLowerCase();
    if (raw.includes('emlayer') || raw.includes('емлеер') || raw.includes('эмлеер')) return 'EMLAYER';
    if (raw.includes('coverflex') || raw.includes('коверфлекс')) return 'КОВЕРФЛЕКС';
    if (raw.includes('soft') || raw.includes('софт') || raw.includes('тач') || raw.includes('touch')) return 'СОФТ ТАЧ';
    return (selectedCoating?.series || 'ПВХ').toUpperCase();
  }

  function isReverseSupported(col, model) {
    if (!col) return false;
    const colName = String(col.name || '').toLowerCase();
    if (state.factory === 'doorline') {
      return colName.includes('скрыт');
    }
    const key = normKey(col.name || '');
    const rule = SMART_THRESHOLD_RULES[key] || SMART_THRESHOLD_RULES[colName];
    if (rule && rule.allowed) return true;
    if (colName.includes('inferrable') || colName.includes('industrial')) return true;
    const ts = col.thick_surcharges || {};
    if ((Number(ts['58']) || 0) > 0) return true;
    return false;
  }

  function ensureReverseButtonUi() {
    const tSel = document.getElementById('thicknessSelect');
    if (!tSel) return null;
    let wrap = document.getElementById('reverseToggleWrap');
    if (wrap) return wrap;

    const sizeCard = tSel.closest('.card, section') || tSel.parentElement?.parentElement;
    if (!sizeCard) return null;

    wrap = document.createElement('div');
    wrap.id = 'reverseToggleWrap';
    wrap.className = 'reverse-toggle-wrap hidden';
    wrap.innerHTML = `
      <button type="button" id="btnReverseToggle" class="reverse-toggle-btn">
        ⇄ РЕВЕРС (обратное открывание)
      </button>
      <div id="reverseToggleHint" class="reverse-hint hidden"></div>
    `;

    const sizeHint = document.getElementById('sizeRuleHint');
    if (sizeHint && sizeHint.parentNode === sizeCard) {
      sizeCard.insertBefore(wrap, sizeHint);
    } else {
      sizeCard.appendChild(wrap);
    }

    document.getElementById('btnReverseToggle')?.addEventListener('click', () => {
      toggleReverseMode();
    });
    return wrap;
  }

  function syncReverseButtonUi() {
    const wrap = ensureReverseButtonUi();
    if (!wrap) return;
    const col = getCurrentCollection();
    const model = getCurrentModel();
    const supported = isReverseSupported(col, model);

    if (!supported) {
      state.reverseMode = false;
    state.doorlineSelectedHwIds = [];
      wrap.classList.add('hidden');
      return;
    }

    if (state.factory === 'doorline') {
      const mTxt = ((model?.code || '') + ' ' + (model?.full_title || '')).toLowerCase();
      state.reverseMode = mTxt.includes('от себя');
    }

    wrap.classList.remove('hidden');
    const btn = document.getElementById('btnReverseToggle');
    const hint = document.getElementById('reverseToggleHint');
    if (btn) {
      btn.classList.toggle('active', Boolean(state.reverseMode));
      btn.textContent = state.reverseMode
        ? '✓ РЕВЕРС включён (обратное открывание)'
        : '⇄ РЕВЕРС (обратное открывание)';
    }
    if (hint) {
      if (state.reverseMode) {
        if (state.factory === 'doorline') {
          hint.textContent = 'Выбрано открывание «ОТ СЕБЯ»: полотно 40 мм, алюминиевый короб и петли скрытого монтажа.';
        } else {
          const isHidden = (col?.name || '').toLowerCase().includes('inferrable') || (model?.code || '').toLowerCase() === 'in9';
          hint.textContent = isHidden
            ? 'Для реверса автоматически подобраны: толщина полотна 58 мм и скрытый короб.'
            : 'Для реверса автоматически подобраны: толщина полотна 58 мм (с четвертью) и Компланарный короб Reverse.';
        }
        hint.classList.remove('hidden');
      } else {
        hint.textContent = '';
        hint.classList.add('hidden');
      }
    }
  }

  function toggleReverseMode() {
    const col = getCurrentCollection();
    const model = getCurrentModel();
    if (!isReverseSupported(col, model)) return;

    if (state.factory === 'doorline') {
      const wantReverse = !state.reverseMode;
      const curCode = (model?.code || '').toLowerCase();
      let colorKey = 'хром';
      if (curCode.includes('черн') || curCode.includes('чёрн')) colorKey = 'черн';
      else if (curCode.includes('золот')) colorKey = 'золот';

      const targetDir = wantReverse ? 'от себя' : 'на себя';
      const targetModel = (col.models || []).find(m => {
        const mc = (m.code || '').toLowerCase();
        return mc.includes(colorKey) && mc.includes(targetDir);
      });
      if (targetModel) {
        state.reverseMode = wantReverse;
        selectCollection(state.collectionIdx, targetModel.id);
        return;
      }
    }

    state.reverseMode = !state.reverseMode;
    const tSel = document.getElementById('thicknessSelect');
    if (state.factory === 'weststyle' && tSel) {
      if (state.reverseMode) {
        if (Array.from(tSel.options).some(o => o.value === '58')) tSel.value = '58';
        else if (Array.from(tSel.options).some(o => o.value === '42')) tSel.value = '42';
      } else {
        if (tSel.value === '58' || tSel.value === '58_nb') tSel.value = 'base';
      }
    }

    syncReverseButtonUi();
    refreshPogonazhSelects();
    syncThicknessForFactoryAndBox(true);
    syncEdgeFieldVisibility(col);
    recalculate();
  }

  let DEFAULT_WESTSTYLE_THICK_HTML = null;

  function syncThicknessForFactoryAndBox(resetToDefault = false) {
    const tSel = document.getElementById('thicknessSelect');
    if (!tSel) return;
    if (DEFAULT_WESTSTYLE_THICK_HTML === null) {
      DEFAULT_WESTSTYLE_THICK_HTML = tSel.innerHTML;
    }

    const col = getCurrentCollection();
    const model = getCurrentModel();
    const boxText = (document.getElementById('boxSelect')?.selectedOptions?.[0]?.textContent || '').toLowerCase();
    const isCoplanar = boxText.includes('компланар');
    const isReverse = boxText.includes('реверс') || boxText.includes('обратн');
    const prevVal = tSel.value;

    if (state.factory === 'doorline') {
      const baseThick = col?.default_thickness || 38;
      tSel.innerHTML = `
        <option value="base">По умолчанию (${baseThick} мм — база)</option>
        <option value="dl_47">47 мм (увеличение толщины полотна до 47 мм, +4 750 ₽)</option>
      `;
      if (!resetToDefault && prevVal === 'dl_47') tSel.value = 'dl_47';
      else tSel.value = 'base';
      return;
    }

    const colLow = (col?.name || '').toLowerCase();
    const mCodeLow = (model?.code || '').toLowerCase();
    const isHiddenOrInd = colLow === 'industrial' || colLow.includes('inferrable') || mCodeLow === 'in9' || mCodeLow.startsWith('ifl');
    const baseThick = Number(col?.default_thickness) || (isHiddenOrInd ? 42 : 38);
    const ts = col?.thick_surcharges || {};
    const stdThicks = Array.isArray(col?.std_sizes?.thicknesses) ? col.std_sizes.thicknesses.map(Number) : [];

    const allow42 = (baseThick !== 42) && ((Number(ts['42']) > 0) || stdThicks.includes(42) || isReverseSupported(col, model));
    const allow58 = (Number(ts['58']) > 0) || isReverseSupported(col, model);
    const allow58Nb = (Number(ts['58_nb']) > 0) || allow58;

    const opts = [
      `<option value="base">По умолчанию (${baseThick} мм — база)</option>`
    ];
    if (allow42) {
      const add42 = Number(ts['42']) || 3675;
      opts.push(`<option value="42">42 мм (+${fmtRub(add42)})</option>`);
    }
    if (allow58) {
      const add58 = Number(ts['58']) || 6750;
      opts.push(`<option value="58">58 мм (+${fmtRub(add58)})</option>`);
    }
    if (allow58Nb) {
      const add58Nb = Number(ts['58_nb']) || 7875;
      opts.push(`<option value="58_nb">58 мм + Noise Block (+${fmtRub(add58Nb)})</option>`);
    }
    tSel.innerHTML = opts.join('');

    const hasOpt = (v) => Array.from(tSel.options).some(o => o.value === v);

    if (state.reverseMode || isReverse) {
      if (!resetToDefault && (prevVal === '58' || prevVal === '58_nb') && hasOpt(prevVal)) {
        tSel.value = prevVal;
      } else if (hasOpt('58')) {
        tSel.value = '58';
      } else if (hasOpt('42')) {
        tSel.value = '42';
      } else {
        tSel.value = 'base';
      }
      return;
    }

    if (resetToDefault) {
      tSel.value = 'base';
      return;
    }

    if (isCoplanar && baseThick < 42 && hasOpt('42')) {
      if (prevVal === 'base' || !hasOpt(prevVal)) tSel.value = '42';
      else tSel.value = prevVal;
    } else if (!isCoplanar && (prevVal === '42' || prevVal === '58' || prevVal === '58_nb')) {
      tSel.value = 'base';
    } else if (hasOpt(prevVal)) {
      tSel.value = prevVal;
    } else {
      tSel.value = 'base';
    }
  }

  function renderAndOpenPrintTags() {
    ensurePrintTagModalAndStyles();
    const q = window.__LAST_TAG_DATA;
    if (!q) return;

    const container = document.getElementById('priceTagCardsContainer');
    if (!container) return;

    const count = Math.max(1, Number(q.setsQty) || 1);
    const singleCardHtml = `
      <div class="price-tag-card">
        <div class="pt-logo-slot">${q.factory === 'doorline' ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 18" style="height:24px;width:auto;display:block;" fill="none" aria-label="Дверная Линия"><g clip-path="url(#clip0_797_117)"><path fill-rule="evenodd" clip-rule="evenodd" d="M0.00585938 17.9118H1.6831V15.7959H11.9054V17.9118H13.5827V14.1208H11.9054V3.29437H3.36034L2.21276 13.2392C2.14214 13.7682 1.87731 14.0503 1.40062 14.1208H0.00585938V17.9118ZM10.2282 14.1208H3.69577C3.74874 13.9445 3.78405 13.7505 3.8017 13.5389L4.77274 4.8813H10.2282V14.1208ZM15.5307 3.3649V15.7959H22.222C25.0468 15.7959 25.9296 14.3324 25.9296 13.0276C25.9296 12.2165 25.5941 11.3525 24.6761 10.8059C25.6118 9.95951 25.9296 8.76049 25.9296 7.61437C25.9296 5.58661 24.9409 3.3649 21.3039 3.3649H15.5307ZM21.4275 10.2769H17.2079V4.95183H21.4275C23.6874 4.95183 24.2524 6.32718 24.2524 7.61437C24.2524 8.90155 23.6874 10.2769 21.4275 10.2769ZM22.3632 14.1208H17.2079V11.8638H22.3632C23.5815 11.8638 24.2524 12.2341 24.2524 13.0276C24.2524 13.8211 23.5815 14.1208 22.3632 14.1208ZM38.3858 3.3649H28.3927V15.7959H38.4564V14.209H30.07V11.758H38.1916V10.1711H30.07V4.95183H38.3858V3.3649ZM40.9274 15.7959H42.6046V12.7102H46.065C50.0727 12.7102 51.238 10.2593 51.238 8.03755C51.238 5.81583 50.0727 3.3649 46.065 3.3649H40.9274V15.7959ZM42.6046 4.95183H46.2063C48.6956 4.95183 49.5254 6.75036 49.4725 8.03755C49.4195 9.32473 48.6956 11.1233 46.2063 11.1233H42.6046V4.95183ZM61.4857 12.7102V15.7959H63.163V3.3649H61.4857V11.1233H54.7767V3.3649H53.0995V15.7959H54.7767V12.7102H61.4857ZM69.8451 3.3649L64.7604 15.7959H66.5259L66.6002 15.6122H66.5752L70.8051 4.95918L70.8753 5.12879L70.9044 5.05763L73.7469 12.0225H73.7314L74.3824 13.5935V13.5918L74.4314 13.7118L75.2189 15.6122H75.2078L75.2829 15.7959H77.0484L71.9637 3.3649H69.8451ZM78.0161 15.7959H80.0818L82.8536 12.6926C83.0655 12.7102 83.2773 12.7102 83.5069 12.7102H86.9673V15.7959H88.6445V3.3649H83.5069C79.4991 3.3649 78.3339 5.81583 78.3339 8.03755C78.3339 9.73028 79.0048 11.5641 81.1058 12.3399L78.0161 15.7959ZM83.3656 4.95183H86.9673V11.1233H83.3656C80.8762 11.1233 80.1524 9.32473 80.0994 8.03755C80.0464 6.75036 80.8762 4.95183 83.3656 4.95183ZM94.9886 15.7959H96.5599C97.5839 15.7959 98.555 15.1259 98.7139 13.6095L99.6849 4.95183H105.14V15.7959H106.818V3.3649H98.2725L97.1249 13.2039C97.0366 13.8211 96.7012 14.1032 96.0656 14.1032H94.9886V15.7959ZM118.533 15.7959H120.21V3.3649H117.738L111.064 13.9798L111.135 3.3649H109.458V15.7959H111.929L118.603 5.18106L118.533 15.7959ZM131.589 12.7102V15.7959H133.266V3.3649H131.589V11.1233H124.88V3.3649H123.203V15.7959H124.88V12.7102H131.589ZM144.998 15.7959H146.675V3.3649H144.204L137.53 13.9798L137.6 3.3649H135.923V15.7959H138.395L145.069 5.18106L144.998 15.7959ZM149.051 15.7959H151.116L153.888 12.6926C154.1 12.7102 154.312 12.7102 154.541 12.7102H158.002V15.7959H159.679V3.3649H154.541C150.534 3.3649 149.368 5.81583 149.368 8.03755C149.368 9.73028 150.039 11.5641 152.14 12.3399L149.051 15.7959ZM154.4 4.95183H158.002V11.1233H154.4C151.911 11.1233 151.187 9.32473 151.134 8.03755C151.081 6.75036 151.911 4.95183 154.4 4.95183Z" fill="#111111"></path><path d="M66.2069 0.551025H75.4023" stroke="#111111" stroke-width="3"></path></g><defs><clipPath id="clip0_797_117"><rect width="160" height="18" fill="white"></rect></clipPath></defs></svg>` : ''}</div>
        <div class="pt-body">
          <div class="pt-row">
            <span class="pt-lbl">Модель:</span>
            <span class="pt-val pt-model-val">${q.modelName}</span>
          </div>
          <div class="pt-row">
            <span class="pt-lbl">Цвет:</span>
            <span class="pt-val pt-sub-val">${q.colorName}</span>
          </div>
          <div class="pt-row">
            <span class="pt-lbl">Покрытие:</span>
            <span class="pt-val pt-sub-val">${q.coatingDesc}</span>
          </div>
          <div class="pt-row">
            <span class="pt-lbl">Цена дверного<br/>полотна:</span>
            <span class="pt-val"><span class="pt-leaf-price">${q.leafPriceStr}</span></span>
          </div>
          <div class="pt-row">
            <span class="pt-lbl">Коробка:</span>
            <span class="pt-val pt-sub-val">${q.boxPriceStr}</span>
          </div>
          <div class="pt-row">
            <span class="pt-lbl">Наличник:</span>
            <span class="pt-val pt-sub-val">${q.casingPriceStr}</span>
          </div>
          <div class="pt-row" style="margin-top:1mm;">
            <span class="pt-lbl">стоимость<br/>комплекта*:<br/>без фурнитуры</span>
            <span class="pt-val"><span class="pt-total-price">${q.setPriceStr}</span></span>
          </div>
        </div>
        <div class="pt-country">Страна производитель: Россия</div>
      </div>
    `;

    container.innerHTML = Array.from({ length: count }, () => singleCardHtml).join('');
    document.getElementById('printTagModal')?.classList.add('open');
  }

  function ensureLightboxModal() {
    if (document.getElementById('lightboxModal')) return;
    const modal = document.createElement('div');
    modal.id = 'lightboxModal';
    modal.className = 'lightbox-backdrop hidden';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.92);display:none;flex-direction:column;align-items:center;justify-content:center;padding:16px;z-index:999;';
    modal.innerHTML = `
      <button type="button" id="btnCloseLightbox" aria-label="Закрыть" style="position:fixed;top:14px;right:14px;width:40px;height:40px;border-radius:999px;border:1px solid rgba(255,255,255,0.25);background:rgba(22,27,34,0.9);color:#fff;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;">✕</button>
      <img id="lightboxImg" src="" alt="Предпросмотр двери" style="width:auto;height:86vh;max-width:94vw;max-height:86vh;object-fit:contain;border-radius:6px;background:transparent;padding:0;box-shadow:0 12px 40px rgba(0,0,0,0.75);" />
      <div id="lightboxCaption" style="margin-top:10px;color:#e6edf3;font-size:14px;font-weight:600;text-align:center;"></div>
    `;
    document.body.appendChild(modal);

    const closeFn = () => {
      modal.classList.add('hidden');
      modal.style.display = 'none';
    };

    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.id === 'btnCloseLightbox') closeFn();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeFn();
    });
  }

  function openLightbox() {
    const imgEl = document.getElementById('modelImg');
    if (!imgEl || !imgEl.getAttribute('src') || imgEl.style.display === 'none') return;
    ensureLightboxModal();
    const modal = document.getElementById('lightboxModal');
    const lbImg = document.getElementById('lightboxImg');
    const lbCap = document.getElementById('lightboxCaption');
    if (lbImg) {
      lbImg.src = imgEl.getAttribute('src');
      lbImg.style.filter = 'none';
    }
    if (lbCap) lbCap.textContent = document.getElementById('modelTitle')?.textContent || '';
    if (modal) {
      modal.classList.remove('hidden');
      modal.style.display = 'flex';
    }
  }

  function ensureGruntCatalogEntries() {
    if (!DB) return;
    DB.coatings = DB.coatings || [];
    if (!DB.coatings.some(c => c.price_key === 'grunt' || normKey(c.color).includes('грунт'))) {
      DB.coatings.push({
        id: 'c_grunt_auto',
        type: 'Грунт',
        price_key: 'grunt',
        series: 'Под покраску / эмаль',
        color: 'Грунт под эмаль',
        rules: {}
      });
    }

    (DB.collections || []).forEach(col => {
      (col.models || []).forEach(m => {
        const codeNorm = normKey(m.code);
        const isIn9 = codeNorm === 'in9' || codeNorm === 'iflin9' || codeNorm === 'iflin9nb';
        (m.variants || []).forEach(v => {
          v.prices = v.prices || {};
          if (typeof v.prices.grunt !== 'number') {
            if (isIn9) v.prices.grunt = 8945;
            else if (typeof v.prices.enamel === 'number') v.prices.grunt = Math.round(v.prices.enamel * 0.85);
            else if (typeof v.prices.type3 === 'number') v.prices.grunt = Math.round(v.prices.type3 * 0.9);
          }
        });
      });
    });
  }

  function getAvailableFramugaItems(col, model) {
    const cName = col?.name || '';
    const cKey = cName.toLowerCase();
    const mCode = model?.code || '';
    const boxName = (document.getElementById('boxSelect')?.selectedOptions?.[0]?.textContent || '').toLowerCase();
    const isCoplanarBox = boxName.includes('компланарн');

    const list = [
      {
        id: 'ff_smooth_std',
        kind: 'standard',
        name: 'Фальш-фрамуга Гладкая (универсальная, до 750×900 мм)',
        prices: { type1: 4120, type2: 4620, type3: 5290, enamel: 6250, grunt: 4120 }
      },
      {
        id: 'ff_smooth_m2',
        kind: 'standard_m2',
        name: 'Фальш-фрамуга Гладкая нестандарт (за м²)',
        prices: { type1: 6800, type2: 7550, type3: 8600, enamel: 10200, grunt: 6800 }
      }
    ];

    if (FRAMUGA_PATTERN_COLLECTIONS.has(cKey) && mCode) {
      list.push({
        id: 'ff_model_pattern',
        kind: 'model_pattern',
        name: `Фальш-фрамуга в дизайне модели ${mCode} (с продолжением рисунка/молдинга)`,
        prices: { type1: 5290, type2: 5890, type3: 6750, enamel: 7990, grunt: 5290 }
      });
    }

    if (isCoplanarBox) {
      list.push({
        id: 'ff_coplanar',
        kind: 'coplanar',
        name: 'Компланарная фальш-фрамуга (только под компланарный короб)',
        prices: { type1: 5050, type2: 5620, type3: 6420, enamel: 7590, grunt: 5050 }
      });
    }

    return list;
  }

  function checkFramugaCoatingAvailability(framugaItem) {
    if (!framugaItem || state.coatingType === 'grunt') return { allowed: true, reason: '' };
    const coatingObj = (DB?.coatings || []).find(c => c.id === state.coatingId);
    if (!coatingObj || !coatingObj.rules) return { allowed: true, reason: '' };
    const ruleKey = framugaItem.kind === 'coplanar' ? 'Компланарная Фальш Фрамуга' : 'Фальш Фрамуга';
    const rule = coatingObj.rules[ruleKey];
    if (rule && rule.available === false) {
      return { allowed: false, reason: `Покрытие «${coatingObj.color}» не применяется для «${ruleKey}»` };
    }
    return { allowed: true, reason: '' };
  }

  function resolveFramugaUnitPrice(item) {
    if (!item) return 0;
    const pr = item.prices || {};
    let base = 0;
    if (state.coatingType === 'grunt') base = pr.grunt ?? pr.enamel ?? pr.type3 ?? pr.type2 ?? pr.type1 ?? 0;
    else if (state.coatingType === 'enamel') base = pr.enamel ?? pr.type3 ?? pr.type2 ?? pr.type1 ?? 0;
    else if (state.coatingType === 'type1') base = pr.type1 ?? pr.type2 ?? pr.type3 ?? pr.enamel ?? 0;
    else if (state.coatingType === 'type2') base = pr.type2 ?? pr.type1 ?? pr.type3 ?? pr.enamel ?? 0;
    else if (state.coatingType === 'type3') base = pr.type3 ?? pr.type2 ?? pr.type1 ?? pr.enamel ?? 0;
    else base = pr.type1 ?? 0;

    if (item.kind === 'standard_m2') {
      const w = (Number(document.getElementById('widthInput')?.value) || 800) / 1000;
      const fh = (Number(document.getElementById('framugaHeightInput')?.value) || 400) / 1000;
      return Math.round(base * Math.max(0.25, w * fh));
    }
    return base;
  }

  function populateFramugaSelect() {
    const sel = document.getElementById('framugaSelect');
    if (!sel) return;
    const col = getCurrentCollection();
    const model = getCurrentModel();
    const items = getAvailableFramugaItems(col, model);
    const prev = sel.value || state.framugaId;
    sel.innerHTML = '';
    items.forEach(fm => {
      const opt = document.createElement('option');
      opt.value = fm.id;
      opt.textContent = fm.name;
      sel.appendChild(opt);
    });
    if (prev && items.some(x => x.id === prev)) sel.value = prev;
    else if (items[0]) sel.value = items[0].id;
    state.framugaId = sel.value;
  }

  function applyCustomBranding() {
    const titleText = 'Калькулятор заказных позиций по прайсам WestStyle и DoorLine';
    document.title = titleText;
    const brandTitle = document.getElementById('brandTitle') || document.querySelector('.brand-title');
    if (brandTitle) brandTitle.textContent = titleText;
  }

  function ensureFactorySwitcher() {
    ensurePreviewStyles();
    applyCustomBranding();
    if (document.getElementById('factorySwitcher')) return;

    const sw = document.createElement('div');
    sw.id = 'factorySwitcher';
    sw.className = 'factory-switcher';
    sw.innerHTML = `
      <button type="button" class="factory-btn active" data-factory="weststyle">WestStyle</button>
      <button type="button" class="factory-btn" data-factory="doorline">Дверь Line</button>
    `;

    const searchWrap = document.querySelector('.search-wrap');
    const colBar = document.getElementById('collectionsBar');
    if (searchWrap && searchWrap.parentNode) {
      searchWrap.parentNode.insertBefore(sw, searchWrap);
    } else if (colBar && colBar.parentNode) {
      colBar.parentNode.insertBefore(sw, colBar);
    }

    sw.querySelectorAll('.factory-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        switchFactory(btn.dataset.factory);
      });
    });
  }

  function syncFactorySpecificOptions() {
    const isDoorLine = state.factory === 'doorline';

    const stBox = document.getElementById('smartThresholdBox');
    if (stBox) stBox.classList.toggle('hidden', isDoorLine);
    const stChk = document.getElementById('smartThresholdChk');
    if (isDoorLine && stChk && stChk.checked) {
      stChk.checked = false;
      state.smartThreshold = false;
    }

    const fBox = document.getElementById('framugaBox');
    if (fBox) fBox.classList.toggle('hidden', isDoorLine);
    const fChk = document.getElementById('framugaChk');
    if (isDoorLine && fChk && fChk.checked) {
      fChk.checked = false;
    }

    const kpChk = document.getElementById('kp58Chk');
    const kpWrap = kpChk?.closest('label, .check-row, .field-row');
    if (kpWrap) kpWrap.classList.toggle('hidden', isDoorLine);
    if (isDoorLine && kpChk && kpChk.checked) kpChk.checked = false;

    const mChk = document.getElementById('moldingChk');
    const mWrap = mChk?.closest('label, .check-row, .field-row');
    if (mWrap) mWrap.classList.toggle('hidden', isDoorLine);
    if (isDoorLine && mChk && mChk.checked) mChk.checked = false;

    if (kpWrap && mWrap && kpWrap.parentElement && kpWrap.parentElement === mWrap.parentElement) {
      const parent = kpWrap.parentElement;
      if (parent.children.length === 2) {
        parent.classList.toggle('hidden', isDoorLine);
      }
    }
  }

  function switchFactory(factoryKey) {
    const targetDb = DATABASES[factoryKey];
    if (!targetDb) return;
    state.factory = factoryKey;
    DB = targetDb;
    ensureGruntCatalogEntries();

    document.querySelectorAll('#factorySwitcher .factory-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.factory === factoryKey);
    });

    const metaEl = document.getElementById('priceMeta');
    if (metaEl) {
      metaEl.textContent = DB.meta?.price_title || (factoryKey === 'doorline' ? 'Прайс Дверная Линия / DoorLine (с 01.11.2026)' : 'Прайс WestStyle');
    }

    state.collectionIdx = 0;
    state.modelId = null;
    state.variantIdx = 0;
    state.glassSubIdx = 0;
    state.coatingId = null;
    state.reverseMode = false;

    if (factoryKey === 'weststyle') {
      const indIdx = DB.collections.findIndex(c => c.name.toLowerCase() === 'industrial');
      if (indIdx >= 0) {
        state.collectionIdx = indIdx;
        const in40 = DB.collections[indIdx].models.find(m => m.code.toUpperCase() === 'IN40');
        if (in40) state.modelId = in40.id;
      }
    }

    const typeTabsEl = document.getElementById('typeTabs');
    if (typeTabsEl) {
      typeTabsEl.classList.toggle('hidden', factoryKey === 'doorline');
    }

    populatePogonazhAndHardware();
    renderCollectionsBar();
    if (factoryKey === 'weststyle') {
      setCoatingType('type1');
    }
    selectCollection(state.collectionIdx, state.modelId);
    updateBoxQtyVisibility();
    syncFactorySpecificOptions();
    syncSmartThresholdState();
    recalculate();
  }

  const MEME_CAT_SVG = `<svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect width="64" height="64" rx="12" fill="#fde68a"/>
    <ellipse cx="30" cy="36" rx="18" ry="17" fill="#d9c3a3" stroke="#5c4a32" stroke-width="2"/>
    <polygon points="15,24 13,10 25,18" fill="#d9c3a3" stroke="#5c4a32" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="45,24 47,10 35,18" fill="#d9c3a3" stroke="#5c4a32" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="23" cy="33" r="4.5" fill="#1e293b"/>
    <circle cx="37" cy="33" r="4.5" fill="#1e293b"/>
    <circle cx="21.5" cy="31.5" r="1.6" fill="#fff"/>
    <circle cx="35.5" cy="31.5" r="1.6" fill="#fff"/>
    <path d="M21 38 Q22 43 24 38" fill="#60a5fa"/>
    <path d="M36 38 Q37 43 39 38" fill="#60a5fa"/>
    <polygon points="28,39 32,39 30,42" fill="#f472b6"/>
    <path d="M26 44 Q30 41 34 44" stroke="#5c4a32" stroke-width="2" fill="none" stroke-linecap="round"/>
    <g transform="translate(42,35)">
      <rect x="4" y="10" width="13" height="12" rx="3" fill="#f5d0a9" stroke="#5c4a32" stroke-width="2"/>
      <path d="M7 10 V3 Q7 0 10 0 Q13 0 13 3 V10" fill="#f5d0a9" stroke="#5c4a32" stroke-width="2"/>
    </g>
  </svg>`;

  function getMaskKey(factoryKey, modelId) {
    return `${factoryKey || state.factory}::${modelId}`;
  }

  function hasGlassMask(model) {
    if (!model) return false;
    return Boolean(GLASS_MASKS[getMaskKey(state.factory, model.id)] || GLASS_MASKS[model.id]);
  }

  function getGlassMaskForModel(model) {
    if (!model) return null;
    const own = GLASS_MASKS[getMaskKey(state.factory, model.id)] || GLASS_MASKS[model.id] || null;
    // Если для FL-модели маска была нарисована на мелкой превьюшке (< 300px), а у базовой модели есть HD-маска — используем HD-маску
    if (hasFlMarker(model.code || '') && (!own || (Number(own.imageWidth) || 0) < 300)) {
      const baseId = String(model.id || '').replace(/[\s_-]*fl$/i, '');
      if (baseId && baseId !== model.id) {
        const sib = GLASS_MASKS[getMaskKey(state.factory, baseId)] || GLASS_MASKS[baseId] || null;
        if (sib && (Number(sib.imageWidth) || 0) >= 300 && hasFlMarker(sib.imagePath || '') && Array.isArray(sib.shapes) && sib.shapes.length > 0) {
          return sib;
        }
      }
    }
    return own;
  }

  function saveGlassMasksLocal() {
    try {
      localStorage.setItem(GLASS_MASKS_STORAGE_KEY, JSON.stringify(GLASS_MASKS));
    } catch (_) {}
  }

  function maskHasValidAddShape(rec) {
    return Boolean(rec && Array.isArray(rec.shapes) && rec.shapes.some(s => s && s.op !== 'subtract'));
  }

  function cleanFilmKey(name) {
    return normKey(fixCommonTypos(String(name || '')).replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+/g, ''));
  }

  function getFilmRecipeKey(factoryKey, modelId, filmName) {
    return `film::${factoryKey || state.factory}::${modelId}::${cleanFilmKey(filmName)}`;
  }

  function getFilmSwatchKey(factoryKey, filmName) {
    return `swatch::${factoryKey || state.factory}::${cleanFilmKey(filmName)}`;
  }

  function getFilmRecipeForModelAndColor(model, filmName) {
    if (!model || !filmName) return null;
    const k = getFilmRecipeKey(state.factory, model.id, filmName);
    const rec = FILM_RECIPES[k];
    return (rec && !rec.deleted && rec.donorPath) ? rec : null;
  }

  function getGlobalFilmSwatchForColor(filmName) {
    if (!filmName) return null;
    const k = getFilmSwatchKey(state.factory, filmName);
    const rec = FILM_RECIPES[k];
    return (rec && !rec.deleted && rec.donorPath) ? rec : null;
  }

  function saveFilmRecipesLocal() {
    try {
      localStorage.setItem(FILM_RECIPES_STORAGE_KEY, JSON.stringify(FILM_RECIPES));
    } catch (_) {}
  }

  function downloadFilmRecipesFile() {
    const cleanOut = {};
    for (const [k, v] of Object.entries(FILM_RECIPES)) {
      if (v && !v.deleted) cleanOut[k] = v;
    }
    const jsonStr = JSON.stringify(cleanOut, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'film_recipes.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function mergeFilmRecipesSmart(target, incoming, preferIncomingOnTie = false) {
    if (!incoming || typeof incoming !== 'object') return;
    for (const [k, rec] of Object.entries(incoming)) {
      if (!k.startsWith('film::') && !k.startsWith('swatch::')) continue;
      if (!rec || typeof rec !== 'object') continue;
      const cur = target[k];
      if (!cur) {
        target[k] = rec;
        continue;
      }
      const curT = Date.parse(cur.updatedAt || '') || 0;
      const incT = Date.parse(rec.updatedAt || '') || 0;
      if (incT > curT || (preferIncomingOnTie && incT === curT)) {
        target[k] = rec;
      }
    }
  }

  function mergeMaskMapsSmart(target, incoming, preferIncomingOnTie = false) {
    if (!incoming || typeof incoming !== 'object') return;
    for (const [k, rec] of Object.entries(incoming)) {
      if (k.startsWith('film::') || k.startsWith('swatch::')) continue;
      if (!rec || !Array.isArray(rec.shapes) || rec.shapes.length === 0) continue;
      const cur = target[k];
      if (!cur) {
        target[k] = rec;
        continue;
      }
      const curValid = maskHasValidAddShape(cur);
      const incValid = maskHasValidAddShape(rec);
      if (!curValid && incValid) {
        target[k] = rec;
        continue;
      }
      if (curValid && !incValid) continue;
      const curT = Date.parse(cur.updatedAt || '') || 0;
      const incT = Date.parse(rec.updatedAt || '') || 0;
      if (incT > curT || (preferIncomingOnTie && incT === curT)) {
        target[k] = rec;
      }
    }
  }

  async function loadAllGlassMasks() {
    const mergedMasks = {};
    const mergedFilms = {};

    // 1. Файл glass_masks.json из репозитория сайта
    try {
      const res = await fetch('glass_masks.json?v=' + Date.now());
      if (res.ok) {
        const repoMasks = await res.json();
        mergeMaskMapsSmart(mergedMasks, repoMasks, true);
        mergeFilmRecipesSmart(mergedFilms, repoMasks, true);
      }
    } catch (_) {}

    // 1.5. Файл film_recipes.json из репозитория сайта (если загружен)
    try {
      const fRes = await fetch('film_recipes.json?v=' + Date.now());
      if (fRes.ok) {
        const repoFilms = await fRes.json();
        mergeFilmRecipesSmart(mergedFilms, repoFilms, true);
      }
    } catch (_) {}

    // 2. Локально сохранённые в браузере
    try {
      const raw = localStorage.getItem(GLASS_MASKS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        mergeMaskMapsSmart(mergedMasks, parsed, false);
        mergeFilmRecipesSmart(mergedFilms, parsed, false);
      }
    } catch (_) {}
    try {
      const rawF = localStorage.getItem(FILM_RECIPES_STORAGE_KEY);
      if (rawF) {
        const parsedF = JSON.parse(rawF);
        mergeFilmRecipesSmart(mergedFilms, parsedF, false);
      }
    } catch (_) {}

    // 3. Онлайн-база (Google Apps Script хранит и маски, и рецепты плёнок по префиксу ключа)
    if (MASK_SYNC_API_URL) {
      try {
        const apiRes = await fetch(MASK_SYNC_API_URL + (MASK_SYNC_API_URL.includes('?') ? '&' : '?') + 'v=' + Date.now());
        if (apiRes.ok) {
          const cloudAll = await apiRes.json();
          mergeMaskMapsSmart(mergedMasks, cloudAll, false);
          mergeFilmRecipesSmart(mergedFilms, cloudAll, false);
        }
      } catch (_) {}
    }

    GLASS_MASKS = mergedMasks;
    FILM_RECIPES = mergedFilms;
  }

  async function pushMaskToCloud(maskKey, maskRecord) {
    if (!MASK_SYNC_API_URL) return { synced: false, reason: 'local_only' };
    try {
      await fetch(MASK_SYNC_API_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ key: maskKey, mask: maskRecord })
      });
      return { synced: true };
    } catch (err) {
      return { synced: false, reason: 'network' };
    }
  }

  function downloadGlassMasksFile() {
    const jsonStr = JSON.stringify(GLASS_MASKS, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'glass_masks.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function getAllGlazedModelsInCurrentFactory() {
    const list = [];
    (DB.collections || []).forEach((col, cIdx) => {
      (col.models || []).forEach(m => {
        if (modelHasGlazing(m)) {
          list.push({ cIdx, col, model: m });
        }
      });
    });
    return list;
  }

  function refreshMainMaskBadges() {
    const devOn = isDevModeActive();
    const col = getCurrentCollection();
    const model = getCurrentModel();
    const chips = document.querySelectorAll('#modelChips .model-chip');
    if (col && chips.length) {
      chips.forEach((btn, idx) => {
        const m = col.models[idx];
        if (!m) return;
        const done = devOn && hasGlassMask(m);
        btn.classList.toggle('has-mask', done);
        btn.innerHTML = done ? `${m.code}<span class="mask-check" title="Маска стекла уже есть">✓</span>` : m.code;
      });
    }
    const badge = document.getElementById('modelMaskStatusBadge');
    if (badge && model) {
      const done = devOn && hasGlassMask(model);
      badge.classList.toggle('hidden', !done);
      if (done) badge.textContent = '✓ Маска стекла готова';
    }
  }

  // Интерактивный редактор масок стёкол (Прямоугольник, Перо/Безье, Радиусное скругление, Лупа)
  const maskEd = {
    items: [],
    idx: 0,
    tool: 'poly', // 'rect' | 'poly'
    layerMode: 'add', // 'add' (стекло / наружный) | 'subtract' (вырез / внутренний слой полотна)
    shapes: [],
    draftRect: null,
    draftNodes: [], // [{x, y, cxOut?, cyOut?, cxIn?, cyIn?}]
    isDrawing: false,
    draggingBezier: false,
    hoverPt: null,
    rawHoverPt: null,
    shiftDown: false,
    cornerRadiusPx: 0,
    canvasZoom: 1,
    baseDisplayW: 360,
    baseDisplayH: 640,
    loupeEnabled: true,
    loupeZoom: 4,
    imgObj: null,
    imgPath: '',
    imgW: 0,
    imgH: 0
  };

  function applyCanvasZoom(newZoom) {
    maskEd.canvasZoom = Math.max(1, Math.min(4, Number(newZoom) || 1));
    const canvas = document.getElementById('maskEditorCanvas');
    if (canvas) {
      canvas.style.width = Math.round(maskEd.baseDisplayW * maskEd.canvasZoom) + 'px';
      canvas.style.height = Math.round(maskEd.baseDisplayH * maskEd.canvasZoom) + 'px';
    }
    const lbl = document.getElementById('maskCanvasZoomVal');
    if (lbl) lbl.textContent = Math.round(maskEd.canvasZoom * 100) + '%';
    redrawMaskCanvas();
  }

  function snapPointWithShift(canvas, pt, anchor) {
    if (!anchor || !canvas) return pt;
    const W = canvas.width || 1;
    const H = canvas.height || 1;
    const dx = (pt.x - anchor.x) * W;
    const dy = (pt.y - anchor.y) * H;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return pt;
    // Привязка к углам кратным 45° (0° горизонталь, 90° вертикаль, 45° диагональ)
    const angle = Math.atan2(dy, dx);
    const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    const sx = anchor.x + (Math.cos(snappedAngle) * dist) / W;
    const sy = anchor.y + (Math.sin(snappedAngle) * dist) / H;
    return {
      x: Number(Math.max(0, Math.min(1, sx)).toFixed(4)),
      y: Number(Math.max(0, Math.min(1, sy)).toFixed(4))
    };
  }

  function getCanvasNormPoint(canvas, clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - r.left) / (r.width || 1)));
    const y = Math.max(0, Math.min(1, (clientY - r.top) / (r.height || 1)));
    return { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) };
  }

  function evalCubicBezier(p0, p1, p2, p3, t) {
    const u = 1 - t;
    const tt = t * t, uu = u * u;
    const uuu = uu * u, ttt = tt * t;
    return [
      uuu * p0[0] + 3 * uu * t * p1[0] + 3 * u * tt * p2[0] + ttt * p3[0],
      uuu * p0[1] + 3 * uu * t * p1[1] + 3 * u * tt * p2[1] + ttt * p3[1]
    ];
  }

  // Преобразует фигуру (прямоугольник с радиусом или полигон/Безье с радиусом скругления) в плотный массив нормализованных точек [x, y]
  function buildRoundedPolygonPoints(sh, W, H) {
    const w = W || 600;
    const h = H || 1200;
    const rPx = Math.max(0, Number(sh.cornerRadiusPx) || 0);

    if (sh.type === 'rect') {
      const x = sh.x * w, y = sh.y * h, rw = sh.w * w, rh = sh.h * h;
      const r = Math.min(rPx, rw / 2, rh / 2);
      if (r < 0.5) {
        return [
          [sh.x, sh.y],
          [sh.x + sh.w, sh.y],
          [sh.x + sh.w, sh.y + sh.h],
          [sh.x, sh.y + sh.h]
        ];
      }
      const pts = [];
      const steps = 10;
      const corners = [
        { cx: x + rw - r, cy: y + r, a0: -Math.PI / 2, a1: 0 },
        { cx: x + rw - r, cy: y + rh - r, a0: 0, a1: Math.PI / 2 },
        { cx: x + r, cy: y + rh - r, a0: Math.PI / 2, a1: Math.PI },
        { cx: x + r, cy: y + r, a0: Math.PI, a1: Math.PI * 1.5 }
      ];
      for (const c of corners) {
        for (let i = 0; i <= steps; i++) {
          const ang = c.a0 + (c.a1 - c.a0) * (i / steps);
          pts.push([Number(((c.cx + Math.cos(ang) * r) / w).toFixed(4)), Number(((c.cy + Math.sin(ang) * r) / h).toFixed(4))]);
        }
      }
      return pts;
    }

    // Если есть Bezier nodes
    if (Array.isArray(sh.nodes) && sh.nodes.length >= 2) {
      const nodes = sh.nodes;
      const closed = sh.closed !== false && nodes.length >= 3;
      const hasAnyBezier = nodes.some(n => n.cxIn != null || n.cxOut != null);

      if (hasAnyBezier) {
        const pts = [];
        const segCount = closed ? nodes.length : nodes.length - 1;
        for (let i = 0; i < segCount; i++) {
          const a = nodes[i];
          const b = nodes[(i + 1) % nodes.length];
          const p0 = [a.x, a.y];
          const p3 = [b.x, b.y];
          const hasCurve = (a.cxOut != null || b.cxIn != null);
          if (!hasCurve) {
            pts.push([Number(a.x.toFixed(4)), Number(a.y.toFixed(4))]);
          } else {
            const p1 = a.cxOut != null ? [a.cxOut, a.cyOut] : p0;
            const p2 = b.cxIn != null ? [b.cxIn, b.cyIn] : p3;
            const steps = 18;
            for (let s = 0; s < steps; s++) {
              const p = evalCubicBezier(p0, p1, p2, p3, s / steps);
              pts.push([Number(p[0].toFixed(4)), Number(p[1].toFixed(4))]);
            }
          }
        }
        if (!closed) {
          const last = nodes[nodes.length - 1];
          pts.push([Number(last.x.toFixed(4)), Number(last.y.toFixed(4))]);
        }
        return pts;
      }

      // Если без Безье — применяем радиусное скругление углов (как Live Corners в Photoshop)
      const rawPts = nodes.map(n => [n.x * w, n.y * h]);
      if (rPx < 0.5 || rawPts.length < 3) {
        return rawPts.map(p => [Number((p[0] / w).toFixed(4)), Number((p[1] / h).toFixed(4))]);
      }
      const out = [];
      const n = rawPts.length;
      for (let i = 0; i < n; i++) {
        if (!closed && (i === 0 || i === n - 1)) {
          out.push([Number((rawPts[i][0] / w).toFixed(4)), Number((rawPts[i][1] / h).toFixed(4))]);
          continue;
        }
        const prev = rawPts[(i - 1 + n) % n];
        const curr = rawPts[i];
        const next = rawPts[(i + 1) % n];
        const v1x = prev[0] - curr[0], v1y = prev[1] - curr[1];
        const v2x = next[0] - curr[0], v2y = next[1] - curr[1];
        const len1 = Math.hypot(v1x, v1y);
        const len2 = Math.hypot(v2x, v2y);
        if (len1 < 1 || len2 < 1) {
          out.push([Number((curr[0] / w).toFixed(4)), Number((curr[1] / h).toFixed(4))]);
          continue;
        }
        const d = Math.min(rPx, len1 * 0.45, len2 * 0.45);
        const pStart = [curr[0] + (v1x / len1) * d, curr[1] + (v1y / len1) * d];
        const pEnd = [curr[0] + (v2x / len2) * d, curr[1] + (v2y / len2) * d];
        const steps = 10;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const u = 1 - t;
          const px = u * u * pStart[0] + 2 * u * t * curr[0] + t * t * pEnd[0];
          const py = u * u * pStart[1] + 2 * u * t * curr[1] + t * t * pEnd[1];
          out.push([Number((px / w).toFixed(4)), Number((py / h).toFixed(4))]);
        }
      }
      return out;
    }

    // Старый формат {type:'poly', points:[[x,y], ...]}
    if (Array.isArray(sh.points) && sh.points.length >= 2) {
      if (rPx < 0.5 || sh.points.length < 3) return sh.points;
      return buildRoundedPolygonPoints({
        type: 'poly',
        nodes: sh.points.map(p => ({ x: p[0], y: p[1] })),
        cornerRadiusPx: rPx,
        closed: true
      }, w, h);
    }
    return [];
  }

  function redrawMaskCanvas() {
    const canvas = document.getElementById('maskEditorCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (maskEd.imgObj && maskEd.imgObj.complete && maskEd.imgObj.naturalWidth > 0) {
      ctx.drawImage(maskEd.imgObj, 0, 0, canvas.width, canvas.height);
    } else {
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px sans-serif';
      ctx.fillText('Загрузка фото двери...', 20, 40);
      return;
    }

    const W = canvas.width;
    const H = canvas.height;
    const zoomScale = Math.max(1, maskEd.canvasZoom || 1);
    const lw = Math.max(0.75, 1.25 / Math.sqrt(zoomScale));

    const tracePath = (tCtx, pts, closed) => {
      tCtx.beginPath();
      pts.forEach((pt, i) => {
        if (i === 0) tCtx.moveTo(pt[0] * W, pt[1] * H);
        else tCtx.lineTo(pt[0] * W, pt[1] * H);
      });
      if (closed && pts.length >= 3) tCtx.closePath();
    };

    const drawDraftPts = (pts, closed, opMode) => {
      if (!pts || pts.length < 2) return;
      const isSub = opMode === 'subtract';
      ctx.save();
      ctx.fillStyle = isSub ? 'rgba(249, 115, 22, 0.14)' : 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = isSub ? 'rgba(251, 146, 60, 0.58)' : 'rgba(56, 189, 248, 0.58)';
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (isSub) ctx.setLineDash([4, 3]);
      tracePath(ctx, pts, closed);
      if (closed && pts.length >= 3) ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    // 1. Готовые фигуры: сначала собираем композитную маску (Стекло + минус Вырез −) на offscreen-слое
    if (maskEd.shapes.length > 0) {
      const glassList = [];
      const cutoutList = [];
      maskEd.shapes.forEach(sh => {
        const pts = buildRoundedPolygonPoints(sh, W, H);
        if (pts.length < 2) return;
        if (sh.op === 'subtract') cutoutList.push(pts);
        else glassList.push(pts);
      });

      if (glassList.length > 0) {
        const off = document.createElement('canvas');
        off.width = W;
        off.height = H;
        const octx = off.getContext('2d');
        octx.fillStyle = 'rgba(16, 185, 129, 0.22)';
        glassList.forEach(pts => {
          tracePath(octx, pts, true);
          octx.fill();
        });
        if (cutoutList.length > 0) {
          octx.globalCompositeOperation = 'destination-out';
          octx.fillStyle = '#000000';
          cutoutList.forEach(pts => {
            tracePath(octx, pts, true);
            octx.fill();
          });
        }
        ctx.drawImage(off, 0, 0);
      }

      // Тонкие полупрозрачные обводки слоёв, чтобы чётко видеть стык стекла и МДФ
      glassList.forEach(pts => {
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.52)';
        ctx.lineWidth = lw;
        ctx.lineJoin = 'round';
        tracePath(ctx, pts, true);
        ctx.stroke();
        ctx.restore();
      });
      cutoutList.forEach(pts => {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.58)';
        ctx.lineWidth = lw;
        ctx.lineJoin = 'round';
        ctx.setLineDash([4, 3]);
        tracePath(ctx, pts, true);
        if (glassList.length === 0) {
          ctx.fillStyle = 'rgba(249, 115, 22, 0.14)';
          ctx.fill();
        }
        ctx.stroke();
        ctx.restore();
      });
    }

    // 2. Черновик прямоугольника
    if (maskEd.draftRect) {
      const pts = buildRoundedPolygonPoints(maskEd.draftRect, W, H);
      drawDraftPts(pts, true, maskEd.draftRect.op || maskEd.layerMode);
    }

    // 3. Черновик Пера / Полигона
    if (maskEd.draftNodes.length > 0) {
      const draftShape = {
        type: 'poly',
        nodes: maskEd.draftNodes,
        cornerRadiusPx: maskEd.cornerRadiusPx,
        closed: false
      };
      const pts = buildRoundedPolygonPoints(draftShape, W, H);
      drawDraftPts(pts, false, maskEd.layerMode);

      // Превью сегмента к текущему положению курсора
      if (maskEd.hoverPt && !maskEd.draggingBezier) {
        const last = maskEd.draftNodes[maskEd.draftNodes.length - 1];
        ctx.save();
        ctx.strokeStyle = maskEd.layerMode === 'subtract' ? 'rgba(251, 146, 60, 0.45)' : 'rgba(56, 189, 248, 0.45)';
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = Math.max(0.7, lw * 0.85);
        ctx.beginPath();
        ctx.moveTo(last.x * W, last.y * H);
        if (last.cxOut != null) {
          ctx.quadraticCurveTo(last.cxOut * W, last.cyOut * H, maskEd.hoverPt.x * W, maskEd.hoverPt.y * H);
        } else {
          ctx.lineTo(maskEd.hoverPt.x * W, maskEd.hoverPt.y * H);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Аккуратные тонкие узлы и «усики» Безье
      const nodeR = Math.max(2.0, 2.8 / Math.sqrt(zoomScale));
      const firstR = Math.max(3.0, 4.2 / Math.sqrt(zoomScale));
      const handleR = Math.max(1.8, 2.4 / Math.sqrt(zoomScale));
      maskEd.draftNodes.forEach((n, i) => {
        ctx.save();
        if (n.cxIn != null) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
          ctx.lineWidth = Math.max(0.7, lw * 0.8);
          ctx.beginPath();
          ctx.moveTo(n.x * W, n.y * H);
          ctx.lineTo(n.cxIn * W, n.cyIn * H);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(n.cxIn * W, n.cyIn * H, handleR, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(251, 191, 36, 0.65)';
          ctx.fill();
        }
        if (n.cxOut != null) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
          ctx.lineWidth = Math.max(0.7, lw * 0.8);
          ctx.beginPath();
          ctx.moveTo(n.x * W, n.y * H);
          ctx.lineTo(n.cxOut * W, n.cyOut * H);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(n.cxOut * W, n.cyOut * H, handleR, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(251, 191, 36, 0.65)';
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(n.x * W, n.y * H, i === 0 ? firstR : nodeR, 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? 'rgba(251, 191, 36, 0.72)' : 'rgba(52, 211, 153, 0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
      });
    }
  }

  function updateMaskLoupe(clientX, clientY) {
    const wrap = document.getElementById('maskLoupeWrap');
    const lCanvas = document.getElementById('maskLoupeCanvas');
    const coordsEl = document.getElementById('maskLoupeCoords');
    const srcCanvas = document.getElementById('maskEditorCanvas');
    if (!wrap || !lCanvas || !srcCanvas || !maskEd.loupeEnabled) {
      if (wrap) wrap.classList.remove('visible');
      return;
    }

    const r = srcCanvas.getBoundingClientRect();
    if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) {
      wrap.classList.remove('visible');
      return;
    }

    const normX = (clientX - r.left) / (r.width || 1);
    const normY = (clientY - r.top) / (r.height || 1);
    const cx = normX * srcCanvas.width;
    const cy = normY * srcCanvas.height;

    // Позиционируем лупу рядом с курсором, не вылезая за экран
    const size = 148;
    const offset = 26;
    let left = clientX + offset;
    let top = clientY + offset;
    if (left + size + 16 > window.innerWidth) left = clientX - size - offset;
    if (top + size + 42 > window.innerHeight) top = clientY - size - offset - 20;
    left = Math.max(8, left);
    top = Math.max(8, top);

    wrap.style.left = left + 'px';
    wrap.style.top = top + 'px';
    wrap.classList.add('visible');

    const zoom = maskEd.loupeZoom || 4;
    const lctx = lCanvas.getContext('2d');
    const lw = lCanvas.width;
    const lh = lCanvas.height;
    const srcSpanW = lw / zoom;
    const srcSpanH = lh / zoom;

    lctx.clearRect(0, 0, lw, lh);
    lctx.fillStyle = '#0f172a';
    lctx.fillRect(0, 0, lw, lh);
    lctx.imageSmoothingEnabled = true;
    lctx.imageSmoothingQuality = 'high';
    lctx.drawImage(
      srcCanvas,
      cx - srcSpanW / 2,
      cy - srcSpanH / 2,
      srcSpanW,
      srcSpanH,
      0,
      0,
      lw,
      lh
    );

    // Чистый тонкий прицел в центре (без решётки)
    const half = lw / 2;
    const arm = 12;
    const gap = 3;
    lctx.save();
    lctx.lineCap = 'round';
    // Тёмная обводка для контраста на светлых дверях
    lctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    lctx.lineWidth = 3;
    lctx.beginPath();
    lctx.moveTo(half - arm, half); lctx.lineTo(half - gap, half);
    lctx.moveTo(half + gap, half); lctx.lineTo(half + arm, half);
    lctx.moveTo(half, half - arm); lctx.lineTo(half, half - gap);
    lctx.moveTo(half, half + gap); lctx.lineTo(half, half + arm);
    lctx.stroke();
    // Светлая линия прицела
    lctx.strokeStyle = '#38bdf8';
    lctx.lineWidth = 1.25;
    lctx.beginPath();
    lctx.moveTo(half - arm, half); lctx.lineTo(half - gap, half);
    lctx.moveTo(half + gap, half); lctx.lineTo(half + arm, half);
    lctx.moveTo(half, half - arm); lctx.lineTo(half, half - gap);
    lctx.moveTo(half, half + gap); lctx.lineTo(half, half + arm);
    lctx.stroke();
    lctx.restore();

    if (coordsEl) {
      const px = Math.round(normX * (maskEd.imgW || srcCanvas.width));
      const py = Math.round(normY * (maskEd.imgH || srcCanvas.height));
      coordsEl.textContent = `X: ${px}  Y: ${py}  (${zoom}×)`;
    }
  }

  function hideMaskLoupe() {
    document.getElementById('maskLoupeWrap')?.classList.remove('visible');
  }

  function updateMaskEditorUiMeta() {
    const cur = maskEd.items[maskEd.idx];
    const sel = document.getElementById('maskEdModelSelect');
    const prog = document.getElementById('maskEdProgress');
    const stPill = document.getElementById('maskEdStatusPill');
    const closePolyBtn = document.getElementById('btnMaskClosePoly');

    const total = maskEd.items.length;
    const doneCount = maskEd.items.filter(it => hasGlassMask(it.model)).length;
    if (prog) prog.textContent = `Размечено: ${doneCount} из ${total}`;

    if (sel && sel.options.length === total) {
      maskEd.items.forEach((it, i) => {
        const done = hasGlassMask(it.model);
        sel.options[i].textContent = `${done ? '✓ ' : ''}${it.col.name} — ${it.model.code}`;
      });
      sel.value = String(maskEd.idx);
    }

    if (stPill && cur) {
      const existing = getGlassMaskForModel(cur.model);
      if (existing) {
        stPill.className = 'mask-status-pill done';
        stPill.textContent = `✓ Маска уже есть (${(existing.shapes || []).length} обл.) — можно обновить`;
      } else {
        stPill.className = 'mask-status-pill';
        stPill.textContent = `Маски ещё нет • выделено областей: ${maskEd.shapes.length}`;
      }
    }

    if (closePolyBtn) {
      closePolyBtn.classList.toggle('hidden', maskEd.tool !== 'poly' || maskEd.draftNodes.length < 3);
    }

    const layersList = document.getElementById('maskLayersList');
    const layersWrap = document.getElementById('maskLayersWrap');
    if (layersList && layersWrap) {
      layersWrap.classList.toggle('hidden', maskEd.shapes.length === 0);
      layersList.innerHTML = '';
      maskEd.shapes.forEach((sh, i) => {
        const isSub = sh.op === 'subtract';
        const row = document.createElement('div');
        row.className = 'mask-layer-row';
        row.innerHTML = `
          <span>#${i + 1} ${sh.type === 'rect' ? 'Прямоуг.' : 'Контур'}</span>
          <div style="display:flex;align-items:center;gap:4px;">
            <button type="button" class="mask-layer-tag ${isSub ? 'cutout' : 'glass'}" title="Нажми, чтобы переключить слой (наружный / внутренний)">
              ${isSub ? '− Вырез (внутр.)' : '+ Стекло (наруж.)'}
            </button>
            <button type="button" class="mask-layer-del" title="Удалить слой">✕</button>
          </div>
        `;
        row.querySelector('.mask-layer-tag')?.addEventListener('click', () => {
          sh.op = sh.op === 'subtract' ? 'add' : 'subtract';
          sh.role = sh.op === 'subtract' ? 'inner_cutout' : 'outer_glass';
          updateMaskEditorUiMeta();
          redrawMaskCanvas();
        });
        row.querySelector('.mask-layer-del')?.addEventListener('click', () => {
          maskEd.shapes.splice(i, 1);
          updateMaskEditorUiMeta();
          redrawMaskCanvas();
        });
        layersList.appendChild(row);
      });
    }
  }

  function loadDoorIntoMaskEditor(idx) {
    if (!maskEd.items.length) return;
    maskEd.idx = Math.max(0, Math.min(maskEd.items.length - 1, idx));
    const cur = maskEd.items[maskEd.idx];
    maskEd.draftRect = null;
    maskEd.draftNodes = [];
    maskEd.isDrawing = false;
    maskEd.draggingBezier = false;
    maskEd.hoverPt = null;
    maskEd.layerMode = 'add';
    document.getElementById('btnLayerAdd')?.classList.add('active-glass');
    document.getElementById('btnLayerSub')?.classList.remove('active-cutout');
    hideMaskLoupe();

    const existing = getGlassMaskForModel(cur.model);
    maskEd.shapes = existing && Array.isArray(existing.shapes)
      ? JSON.parse(JSON.stringify(existing.shapes))
      : [];

    const pool = state.factory === 'doorline'
      ? getDoorlinePhotoPoolForModel(cur.col, cur.model)
      : getPhotoPoolForModel(cur.col, cur.model);
    const wantFlEd = hasFlMarker(cur.model?.code || '');
    const existingImgOk = Boolean(
      existing &&
      existing.imagePath &&
      (Number(existing.imageWidth) || 0) >= 300 &&
      !/^images\/image\d+\.png$/i.test(existing.imagePath) &&
      hasFlMarker(existing.imagePath) === wantFlEd
    );
    const glazedRec = pool.find(r => r.glazingTags && r.glazingTags.some(t => t.startsWith('glass_')));
    const chosenPath = (existingImgOk && existing.imagePath) || (glazedRec && glazedRec.path) || (pool[0] && pool[0].path) || resolveModelImage(cur.col, cur.model);
    maskEd.imgPath = chosenPath || '';

    const canvas = document.getElementById('maskEditorCanvas');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    maskEd.imgObj = img;
    img.onload = () => {
      maskEd.imgW = img.naturalWidth || 600;
      maskEd.imgH = img.naturalHeight || 1200;
      const maxDim = 1200;
      const sc = Math.min(1, maxDim / Math.max(maskEd.imgW, maskEd.imgH));
      if (canvas) {
        canvas.width = Math.max(200, Math.round(maskEd.imgW * sc));
        canvas.height = Math.max(200, Math.round(maskEd.imgH * sc));
        const wrap = canvas.parentElement;
        const maxH = Math.max(320, Math.min(window.innerHeight * 0.68, (wrap?.clientHeight || 620) - 32));
        const maxW = Math.max(220, (wrap?.clientWidth || 540) - 32);
        const fitSc = Math.min(maxW / canvas.width, maxH / canvas.height, 1);
        maskEd.baseDisplayW = Math.round(canvas.width * fitSc);
        maskEd.baseDisplayH = Math.round(canvas.height * fitSc);
        applyCanvasZoom(1);
      }
      redrawMaskCanvas();
    };
    img.onerror = () => {
      const fb = resolveModelImage(cur.col, cur.model);
      if (fb && img.getAttribute('src') !== encodeURI(fb)) {
        maskEd.imgPath = fb;
        img.src = encodeURI(fb);
      }
    };
    img.src = encodeURI(maskEd.imgPath);

    updateMaskEditorUiMeta();
    redrawMaskCanvas();
  }

  function openMaskEditorModal() {
    ensureDevHelpAndMaskEditorUi();
    maskEd.items = getAllGlazedModelsInCurrentFactory();
    const sel = document.getElementById('maskEdModelSelect');
    if (sel) {
      sel.innerHTML = '';
      maskEd.items.forEach((it, i) => {
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = `${hasGlassMask(it.model) ? '✓ ' : ''}${it.col.name} — ${it.model.code}`;
        sel.appendChild(opt);
      });
    }
    if (!maskEd.items.length) {
      alert('В текущей фабрике не найдено моделей с остеклением.');
      return;
    }

    const curModel = getCurrentModel();
    let startIdx = maskEd.items.findIndex(it => curModel && it.model.id === curModel.id);
    if (startIdx < 0) {
      startIdx = maskEd.items.findIndex(it => !hasGlassMask(it.model));
      if (startIdx < 0) startIdx = 0;
    }

    document.getElementById('maskIntroModal')?.classList.remove('open');
    document.getElementById('maskEditorModal')?.classList.add('open');
    loadDoorIntoMaskEditor(startIdx);
  }

  function ensureDevHelpAndMaskEditorUi() {
    ensurePreviewStyles();

    const footerBar = ensureFooterActionBar();
    if (!document.getElementById('devHelpBtn')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'devHelpBtn';
      btn.title = 'Помочь с разметкой стёкол на дверях';
      btn.innerHTML = `<span class="meme-thumb">${MEME_CAT_SVG}</span><span>Помощь разрабу</span>`;
      btn.addEventListener('click', () => {
        document.getElementById('maskIntroModal')?.classList.add('open');
      });
      (footerBar || document.body).appendChild(btn);
    }

    const titleEl = document.getElementById('modelTitle');
    if (titleEl && !document.getElementById('modelMaskStatusBadge')) {
      const b = document.createElement('div');
      b.id = 'modelMaskStatusBadge';
      b.className = 'hidden';
      titleEl.parentNode.insertBefore(b, titleEl.nextSibling);
    }

    // Плавающая круглая лупа
    if (!document.getElementById('maskLoupeWrap')) {
      const lw = document.createElement('div');
      lw.id = 'maskLoupeWrap';
      lw.innerHTML = `
        <canvas id="maskLoupeCanvas" width="148" height="148"></canvas>
        <div id="maskLoupeCoords">X: 0  Y: 0</div>
      `;
      document.body.appendChild(lw);
    }

    // Модалка 1: Выбор инструмента «Помощь разрабу» (Маски стёкол / Перенос плёнок)
    if (!document.getElementById('maskIntroModal')) {
      const intro = document.createElement('div');
      intro.id = 'maskIntroModal';
      intro.className = 'mask-modal-backdrop';
      intro.innerHTML = `
        <div class="mask-intro-card">
          <div class="mask-intro-hero">
            <div style="width:68px;height:68px;flex-shrink:0;border-radius:14px;overflow:hidden;box-shadow:0 4px 14px rgba(0,0,0,0.4);">
              ${MEME_CAT_SVG}
            </div>
            <div>
              <div style="font-size:16px;font-weight:800;color:#f8fafc;">Помощь разрабу: студия каталога</div>
              <div style="font-size:12px;color:#fbbf24;margin-top:3px;">«It ain't much, but it's honest work» — выбери, чем поможем сегодня: разметкой стёкол или переносом недостающих плёнок!</div>
            </div>
          </div>
          <div class="mask-intro-body">
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div style="padding:10px 12px;border-radius:10px;border:1px solid #262c36;background:#0d1117;">
                <strong style="color:#34d399;">🪟 1. Маски остекления</strong>
                <div style="font-size:12.5px;color:#94a3b8;margin-top:4px;">Выделяй стёкла (Прямоугольник / Перо Безье + вырезы), чтобы на дверях работали все виды остекления и рисунков в любых плёнках.</div>
              </div>
              <div style="padding:10px 12px;border-radius:10px;border:1px solid #262c36;background:#0d1117;">
                <strong style="color:#93c5fd;">🎨 2. Перенос плёнок (два превью)</strong>
                <div style="font-size:12.5px;color:#94a3b8;margin-top:4px;">Слева — дверь и разрешённые плёнки без фото, справа — двери-доноры с реальным фото этой плёнки. Переноси текстуру с сохранением фрезеровки, правив яркость/рельеф/исключения ручек, и сохраняй в базу или в .webp!</div>
              </div>
            </div>
          </div>
          <div class="mask-intro-actions" style="flex-wrap:wrap;">
            <button type="button" id="btnMaskIntroAgree" class="mask-btn-agree">🪟 Маски стёкол</button>
            <button type="button" id="btnFilmIntroOpen" class="mask-btn-agree" style="background:#2563eb;border-color:#60a5fa;">🎨 Перенос плёнок</button>
            <button type="button" id="btnMaskIntroCancel" class="mask-btn-cancel">Отмена</button>
          </div>
        </div>
      `;
      document.body.appendChild(intro);

      intro.addEventListener('click', (e) => {
        if (e.target === intro || e.target.id === 'btnMaskIntroCancel') {
          intro.classList.remove('open');
        }
      });
      document.getElementById('btnMaskIntroAgree')?.addEventListener('click', () => {
        openMaskEditorModal();
      });
      document.getElementById('btnFilmIntroOpen')?.addEventListener('click', () => {
        openFilmStudioModal();
      });
    }

    // Модалка 2: Интерактивный редактор масок
    if (!document.getElementById('maskEditorModal')) {
      const ed = document.createElement('div');
      ed.id = 'maskEditorModal';
      ed.className = 'mask-modal-backdrop';
      ed.innerHTML = `
        <div class="mask-editor-card">
          <div class="mask-ed-head">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <div class="dev-mode-tabs">
                <button type="button" class="dev-mode-tab active">🪟 Маски стёкол</button>
                <button type="button" class="dev-mode-tab" id="btnSwitchToFilmStudio">🎨 Перенос плёнок</button>
              </div>
              <span id="maskEdProgress" style="padding:3px 9px;border-radius:999px;background:rgba(59,130,246,0.2);color:#93c5fd;font-size:12px;font-weight:700;"></span>
            </div>
            <button type="button" id="btnCloseMaskEd" style="background:#1f2630;border:1px solid #30363d;border-radius:8px;padding:5px 11px;color:#e6edf3;cursor:pointer;font-size:14px;">✕ Закрыть</button>
          </div>
          <div class="mask-ed-main">
            <div class="mask-ed-canvas-wrap">
              <canvas id="maskEditorCanvas" width="420" height="760"></canvas>
            </div>
            <div class="mask-ed-side">
              <div>
                <label class="field-label" style="margin-bottom:4px;display:block;">Дверь со стеклом</label>
                <select id="maskEdModelSelect" class="select-control"></select>
              </div>

              <div id="maskEdStatusPill" class="mask-status-pill"></div>

              <div>
                <label class="field-label" style="margin-bottom:5px;display:block;">Инструмент выделения</label>
                <div class="mask-tool-row">
                  <button type="button" id="btnToolRect" class="mask-tool-btn">▭ Прямоугольник</button>
                  <button type="button" id="btnToolPoly" class="mask-tool-btn active">✒ Перо / Полигон</button>
                </div>
              </div>

              <div>
                <label class="field-label" style="margin-bottom:5px;display:block;">Тип слоя наложения</label>
                <div class="mask-tool-row">
                  <button type="button" id="btnLayerAdd" class="mask-tool-btn active-glass">+ Стекло (наруж.)</button>
                  <button type="button" id="btnLayerSub" class="mask-tool-btn">− Вырез (внутр.)</button>
                </div>
              </div>

              <div id="maskLayersWrap" class="hidden">
                <label class="field-label" style="margin-bottom:4px;display:block;">Слои (клик меняет наруж./внутр.)</label>
                <div id="maskLayersList" class="mask-layers-list"></div>
              </div>

              <div class="mask-slider-box">
                <div class="mask-slider-head">
                  <span>Радиус скругления углов</span>
                  <span id="maskRadiusVal" style="color:#93c5fd;">0 px</span>
                </div>
                <input type="range" id="maskRadiusSlider" min="0" max="80" step="1" value="0" />
              </div>

              <div class="mask-slider-box">
                <div class="mask-slider-head">
                  <span>🔎 Приближение полотна</span>
                  <span id="maskCanvasZoomVal" style="color:#93c5fd;">100%</span>
                </div>
                <div class="mask-tool-row">
                  <button type="button" id="btnCanvasZoomOut" class="mask-tool-btn">−</button>
                  <button type="button" id="btnCanvasZoomReset" class="mask-tool-btn">100%</button>
                  <button type="button" id="btnCanvasZoomIn" class="mask-tool-btn">+</button>
                </div>
              </div>

              <div class="mask-slider-box">
                <div class="mask-slider-head">
                  <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                    <input type="checkbox" id="maskLoupeChk" checked />
                    <span>🔍 Лупа при наведении</span>
                  </label>
                  <span id="maskZoomVal" style="color:#93c5fd;">4×</span>
                </div>
                <div class="mask-tool-row">
                  <button type="button" class="mask-tool-btn" data-lzoom="2">2×</button>
                  <button type="button" class="mask-tool-btn active" data-lzoom="4">4×</button>
                  <button type="button" class="mask-tool-btn" data-lzoom="6">6×</button>
                </div>
              </div>

              <button type="button" id="btnMaskClosePoly" class="mask-tool-btn hidden" style="border-color:#fbbf24;color:#fde68a;">✓ Замкнуть контур</button>

              <div class="mask-tool-row">
                <button type="button" id="btnMaskUndo" class="mask-tool-btn">↩ Отменить</button>
                <button type="button" id="btnMaskClear" class="mask-tool-btn" style="color:#fca5a5;">🗑 Очистить</button>
              </div>

              <div class="mask-ed-hint" id="maskEdToolHint">
                Перо: клик — угол; <strong>клик + потянуть</strong> — дуга/арка; <strong>Shift</strong> — строго прямая линия (0°/45°/90°). Колёсико мыши приближает полотно.
              </div>

              <button type="button" id="btnMaskSave" class="mask-btn-agree" style="width:100%;">💾 Сохранить маску</button>
              <div id="maskSaveFeedback" style="font-size:12px;color:#34d399;min-height:16px;"></div>

              <div class="mask-tool-row">
                <button type="button" id="btnMaskPrev" class="mask-tool-btn">← Пред.</button>
                <button type="button" id="btnMaskNextUnmasked" class="mask-tool-btn" style="border-color:#3b82f6;color:#93c5fd;">След. без маски →</button>
              </div>

              <button type="button" id="btnMaskDownloadJson" class="mask-tool-btn" style="margin-top:auto;border-color:#475569;color:#e2e8f0;">
                ⬇ Скачать glass_masks.json
              </button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(ed);

      document.getElementById('btnSwitchToFilmStudio')?.addEventListener('click', () => {
        ed.classList.remove('open');
        hideMaskLoupe();
        openFilmStudioModal();
      });

      document.getElementById('btnCloseMaskEd')?.addEventListener('click', () => {
        ed.classList.remove('open');
        hideMaskLoupe();
        refreshMainMaskBadges();
        updateDoorPreviewImage();
      });

      document.getElementById('maskEdModelSelect')?.addEventListener('change', (e) => {
        loadDoorIntoMaskEditor(Number(e.target.value) || 0);
      });

      const setTool = (t) => {
        maskEd.tool = t;
        maskEd.draftRect = null;
        maskEd.draftNodes = [];
        maskEd.isDrawing = false;
        maskEd.draggingBezier = false;
        document.getElementById('btnToolRect')?.classList.toggle('active', t === 'rect');
        document.getElementById('btnToolPoly')?.classList.toggle('active', t === 'poly');
        const hint = document.getElementById('maskEdToolHint');
        if (hint) {
          hint.innerHTML = t === 'rect'
            ? 'Зажми и потяни по стеклу (<strong>Shift</strong> — ровный квадрат). Ползунок «Радиус скругления» закругляет углы.'
            : 'Перо: клик — угол; <strong>клик + потянуть</strong> — дуга/арка; <strong>Shift</strong> — строго прямая линия (0°/45°/90°). Колёсико мыши приближает полотно.';
        }
        updateMaskEditorUiMeta();
        redrawMaskCanvas();
      };

      document.getElementById('btnToolRect')?.addEventListener('click', () => setTool('rect'));
      document.getElementById('btnToolPoly')?.addEventListener('click', () => setTool('poly'));

      const setLayerMode = (mode) => {
        maskEd.layerMode = mode === 'subtract' ? 'subtract' : 'add';
        document.getElementById('btnLayerAdd')?.classList.toggle('active-glass', maskEd.layerMode === 'add');
        document.getElementById('btnLayerSub')?.classList.toggle('active-cutout', maskEd.layerMode === 'subtract');
        redrawMaskCanvas();
      };
      document.getElementById('btnLayerAdd')?.addEventListener('click', () => setLayerMode('add'));
      document.getElementById('btnLayerSub')?.addEventListener('click', () => setLayerMode('subtract'));

      // Ползунок радиуса скругления углов
      const radSlider = document.getElementById('maskRadiusSlider');
      const radVal = document.getElementById('maskRadiusVal');
      radSlider?.addEventListener('input', (e) => {
        const val = Number(e.target.value) || 0;
        maskEd.cornerRadiusPx = val;
        if (radVal) radVal.textContent = `${val} px`;
        if (maskEd.draftRect) maskEd.draftRect.cornerRadiusPx = val;
        else if (maskEd.draftNodes.length === 0 && maskEd.shapes.length > 0) {
          // Вживую обновляем скругление на последней нарисованной фигуре
          maskEd.shapes[maskEd.shapes.length - 1].cornerRadiusPx = val;
        }
        redrawMaskCanvas();
      });

      // Приближение полотна (отдельно от лупы)
      document.getElementById('btnCanvasZoomOut')?.addEventListener('click', () => applyCanvasZoom(maskEd.canvasZoom - 0.25));
      document.getElementById('btnCanvasZoomReset')?.addEventListener('click', () => applyCanvasZoom(1));
      document.getElementById('btnCanvasZoomIn')?.addEventListener('click', () => applyCanvasZoom(maskEd.canvasZoom + 0.25));

      // Управление лупой
      document.getElementById('maskLoupeChk')?.addEventListener('change', (e) => {
        maskEd.loupeEnabled = Boolean(e.target.checked);
        if (!maskEd.loupeEnabled) hideMaskLoupe();
      });

      ed.querySelectorAll('[data-lzoom]').forEach(btn => {
        btn.addEventListener('click', () => {
          maskEd.loupeZoom = Number(btn.dataset.lzoom) || 4;
          ed.querySelectorAll('[data-lzoom]').forEach(b => b.classList.toggle('active', b === btn));
          const zv = document.getElementById('maskZoomVal');
          if (zv) zv.textContent = `${maskEd.loupeZoom}×`;
        });
      });

      const finishPoly = () => {
        if (maskEd.draftNodes.length >= 3) {
          const canvas = document.getElementById('maskEditorCanvas');
          const shape = {
            type: 'poly',
            op: maskEd.layerMode,
            role: maskEd.layerMode === 'subtract' ? 'inner_cutout' : 'outer_glass',
            nodes: JSON.parse(JSON.stringify(maskEd.draftNodes)),
            cornerRadiusPx: maskEd.cornerRadiusPx,
            closed: true
          };
          shape.points = buildRoundedPolygonPoints(shape, canvas?.width || maskEd.imgW, canvas?.height || maskEd.imgH);
          maskEd.shapes.push(shape);
          maskEd.draftNodes = [];
          maskEd.draggingBezier = false;
          updateMaskEditorUiMeta();
          redrawMaskCanvas();
        }
      };

      document.getElementById('btnMaskClosePoly')?.addEventListener('click', finishPoly);

      document.getElementById('btnMaskUndo')?.addEventListener('click', () => {
        if (maskEd.draftNodes.length > 0) maskEd.draftNodes.pop();
        else if (maskEd.shapes.length > 0) maskEd.shapes.pop();
        updateMaskEditorUiMeta();
        redrawMaskCanvas();
      });

      document.getElementById('btnMaskClear')?.addEventListener('click', () => {
        maskEd.shapes = [];
        maskEd.draftRect = null;
        maskEd.draftNodes = [];
        maskEd.draggingBezier = false;
        updateMaskEditorUiMeta();
        redrawMaskCanvas();
      });

      document.getElementById('btnMaskPrev')?.addEventListener('click', () => {
        if (maskEd.idx > 0) loadDoorIntoMaskEditor(maskEd.idx - 1);
      });

      document.getElementById('btnMaskNextUnmasked')?.addEventListener('click', () => {
        const n = maskEd.items.length;
        for (let step = 1; step <= n; step++) {
          const cand = (maskEd.idx + step) % n;
          if (!hasGlassMask(maskEd.items[cand].model)) {
            loadDoorIntoMaskEditor(cand);
            return;
          }
        }
        loadDoorIntoMaskEditor((maskEd.idx + 1) % n);
      });

      document.getElementById('btnMaskDownloadJson')?.addEventListener('click', downloadGlassMasksFile);

      document.getElementById('btnMaskSave')?.addEventListener('click', async () => {
        const cur = maskEd.items[maskEd.idx];
        const fb = document.getElementById('maskSaveFeedback');
        if (!cur) return;
        if (maskEd.draftNodes.length >= 3) finishPoly();
        if (!maskEd.shapes.length) {
          if (fb) {
            fb.style.color = '#fbbf24';
            fb.textContent = 'Сначала выдели хотя бы одно стекло на двери.';
          }
          return;
        }

        const canvas = document.getElementById('maskEditorCanvas');
        const cW = canvas?.width || maskEd.imgW || 600;
        const cH = canvas?.height || maskEd.imgH || 1200;

        // Убеждаемся, что у каждой фигуры записаны готовые сглаженные points для Python-скрипта
        const normalizedShapes = maskEd.shapes.map(sh => {
          const copy = JSON.parse(JSON.stringify(sh));
          copy.op = copy.op === 'subtract' ? 'subtract' : 'add';
          copy.role = copy.op === 'subtract' ? 'inner_cutout' : 'outer_glass';
          copy.points = buildRoundedPolygonPoints(copy, cW, cH);
          return copy;
        });

        const key = getMaskKey(state.factory, cur.model.id);
        const record = {
          factory: state.factory,
          collection: cur.col.name,
          modelId: cur.model.id,
          modelCode: cur.model.code,
          imagePath: maskEd.imgPath,
          imageWidth: maskEd.imgW,
          imageHeight: maskEd.imgH,
          availableVariants: (cur.model.variants || []).map(v => v.full_name),
          shapes: normalizedShapes,
          updatedAt: new Date().toISOString()
        };

        GLASS_MASKS[key] = record;
        RENDERED_PREVIEW_CACHE.clear();
        saveGlassMasksLocal();
        updateMaskEditorUiMeta();
        refreshMainMaskBadges();
        updateDoorPreviewImage();

        if (fb) {
          fb.style.color = '#93c5fd';
          fb.textContent = MASK_SYNC_API_URL ? 'Отправляю маску на сервер...' : 'Сохранено! (можно скачать glass_masks.json)';
        }

        if (MASK_SYNC_API_URL) {
          const syncRes = await pushMaskToCloud(key, record);
          if (fb) {
            if (syncRes.synced) {
              fb.style.color = '#34d399';
              fb.textContent = '✓ Маска сохранена на сайте для всех!';
            } else {
              fb.style.color = '#fbbf24';
              fb.textContent = 'Сохранено локально (сервер недоступен — можно скачать JSON).';
            }
          }
        }
      });

      // События рисования, зума полотна, Shift-привязки и лупы на canvas
      const canvas = document.getElementById('maskEditorCanvas');
      if (canvas) {
        let startPt = null;

        document.addEventListener('keydown', (e) => {
          if (e.key === 'Shift' && !maskEd.shiftDown) {
            maskEd.shiftDown = true;
            if (ed.classList.contains('open') && maskEd.rawHoverPt && maskEd.tool === 'poly' && maskEd.draftNodes.length > 0) {
              maskEd.hoverPt = snapPointWithShift(canvas, maskEd.rawHoverPt, maskEd.draftNodes[maskEd.draftNodes.length - 1]);
              redrawMaskCanvas();
            }
          }
        });

        document.addEventListener('keyup', (e) => {
          if (e.key === 'Shift' && maskEd.shiftDown) {
            maskEd.shiftDown = false;
            if (ed.classList.contains('open') && maskEd.rawHoverPt) {
              maskEd.hoverPt = maskEd.rawHoverPt;
              redrawMaskCanvas();
            }
          }
        });

        // Колёсико мыши приближает/отдаляет само полотно (отдельно от лупы)
        canvas.addEventListener('wheel', (e) => {
          e.preventDefault();
          const wrap = canvas.parentElement;
          const prevZoom = maskEd.canvasZoom || 1;
          const step = e.deltaY < 0 ? 0.25 : -0.25;
          const nextZoom = Math.max(1, Math.min(4, Math.round((prevZoom + step) * 100) / 100));
          if (nextZoom === prevZoom) return;

          const rect = canvas.getBoundingClientRect();
          const relX = (e.clientX - rect.left) / (rect.width || 1);
          const relY = (e.clientY - rect.top) / (rect.height || 1);

          applyCanvasZoom(nextZoom);

          if (wrap) {
            const newRect = canvas.getBoundingClientRect();
            const wrapRect = wrap.getBoundingClientRect();
            const targetScrollLeft = (canvas.offsetLeft + relX * newRect.width) - (e.clientX - wrapRect.left);
            const targetScrollTop = (canvas.offsetTop + relY * newRect.height) - (e.clientY - wrapRect.top);
            wrap.scrollLeft = Math.max(0, targetScrollLeft);
            wrap.scrollTop = Math.max(0, targetScrollTop);
          }
          updateMaskLoupe(e.clientX, e.clientY);
        }, { passive: false });

        canvas.addEventListener('pointerleave', () => {
          maskEd.hoverPt = null;
          maskEd.rawHoverPt = null;
          hideMaskLoupe();
          redrawMaskCanvas();
        });

        canvas.addEventListener('pointerdown', (e) => {
          const rawPt = getCanvasNormPoint(canvas, e.clientX, e.clientY);
          const useShift = Boolean(e.shiftKey || maskEd.shiftDown);
          const pt = (maskEd.tool === 'poly' && useShift && maskEd.draftNodes.length > 0)
            ? snapPointWithShift(canvas, rawPt, maskEd.draftNodes[maskEd.draftNodes.length - 1])
            : rawPt;
          maskEd.rawHoverPt = rawPt;
          maskEd.hoverPt = pt;

          if (maskEd.tool === 'rect') {
            maskEd.isDrawing = true;
            startPt = rawPt;
            maskEd.draftRect = { type: 'rect', op: maskEd.layerMode, role: maskEd.layerMode === 'subtract' ? 'inner_cutout' : 'outer_glass', x: rawPt.x, y: rawPt.y, w: 0, h: 0, cornerRadiusPx: maskEd.cornerRadiusPx };
            canvas.setPointerCapture?.(e.pointerId);
            redrawMaskCanvas();
            updateMaskLoupe(e.clientX, e.clientY);
          } else {
            // Если кликнули рядом с первой жёлтой точкой и точек >= 3 — замыкаем контур
            if (maskEd.draftNodes.length >= 3) {
              const first = maskEd.draftNodes[0];
              const dx = (rawPt.x - first.x) * canvas.width;
              const dy = (rawPt.y - first.y) * canvas.height;
              if (Math.hypot(dx, dy) <= 14) {
                finishPoly();
                updateMaskLoupe(e.clientX, e.clientY);
                return;
              }
            }
            maskEd.draftNodes.push({ x: pt.x, y: pt.y });
            maskEd.draggingBezier = true;
            canvas.setPointerCapture?.(e.pointerId);
            updateMaskEditorUiMeta();
            redrawMaskCanvas();
            updateMaskLoupe(e.clientX, e.clientY);
          }
        });

        canvas.addEventListener('pointermove', (e) => {
          const rawPt = getCanvasNormPoint(canvas, e.clientX, e.clientY);
          const useShift = Boolean(e.shiftKey || maskEd.shiftDown);
          maskEd.rawHoverPt = rawPt;

          if (maskEd.tool === 'poly' && !maskEd.draggingBezier && useShift && maskEd.draftNodes.length > 0) {
            maskEd.hoverPt = snapPointWithShift(canvas, rawPt, maskEd.draftNodes[maskEd.draftNodes.length - 1]);
          } else {
            maskEd.hoverPt = rawPt;
          }

          if (maskEd.tool === 'rect' && maskEd.isDrawing && startPt) {
            let ex = rawPt.x;
            let ey = rawPt.y;
            if (useShift) {
              const dxPx = (ex - startPt.x) * canvas.width;
              const dyPx = (ey - startPt.y) * canvas.height;
              const side = Math.max(Math.abs(dxPx), Math.abs(dyPx));
              ex = Math.max(0, Math.min(1, startPt.x + (Math.sign(dxPx || 1) * side) / canvas.width));
              ey = Math.max(0, Math.min(1, startPt.y + (Math.sign(dyPx || 1) * side) / canvas.height));
            }
            maskEd.draftRect = {
              type: 'rect',
              op: maskEd.layerMode,
              role: maskEd.layerMode === 'subtract' ? 'inner_cutout' : 'outer_glass',
              x: Number(Math.min(startPt.x, ex).toFixed(4)),
              y: Number(Math.min(startPt.y, ey).toFixed(4)),
              w: Number(Math.abs(ex - startPt.x).toFixed(4)),
              h: Number(Math.abs(ey - startPt.y).toFixed(4)),
              cornerRadiusPx: maskEd.cornerRadiusPx
            };
          } else if (maskEd.tool === 'poly' && maskEd.draggingBezier && maskEd.draftNodes.length > 0) {
            // Тянем «усики» кривой Безье как в Photoshop Pen Tool (с Shift — строго под 0°/45°/90°)
            const node = maskEd.draftNodes[maskEd.draftNodes.length - 1];
            const handlePt = useShift ? snapPointWithShift(canvas, rawPt, node) : rawPt;
            const distPx = Math.hypot((handlePt.x - node.x) * canvas.width, (handlePt.y - node.y) * canvas.height);
            if (distPx > 5) {
              node.cxOut = handlePt.x;
              node.cyOut = handlePt.y;
              node.cxIn = Number((node.x - (handlePt.x - node.x)).toFixed(4));
              node.cyIn = Number((node.y - (handlePt.y - node.y)).toFixed(4));
            }
          }

          redrawMaskCanvas();
          updateMaskLoupe(e.clientX, e.clientY);
        });

        canvas.addEventListener('pointerup', (e) => {
          if (maskEd.tool === 'rect' && maskEd.isDrawing) {
            maskEd.isDrawing = false;
            if (maskEd.draftRect) {
              const wPx = maskEd.draftRect.w * (canvas.width || 1);
              const hPx = maskEd.draftRect.h * (canvas.height || 1);
              if (wPx >= 1.5 && hPx >= 1.5 && Math.max(wPx, hPx) >= 4) {
                maskEd.draftRect.points = buildRoundedPolygonPoints(maskEd.draftRect, canvas.width, canvas.height);
                maskEd.shapes.push(maskEd.draftRect);
              }
            }
            maskEd.draftRect = null;
            startPt = null;
            updateMaskEditorUiMeta();
            redrawMaskCanvas();
          } else if (maskEd.tool === 'poly' && maskEd.draggingBezier) {
            maskEd.draggingBezier = false;
            redrawMaskCanvas();
          }
          updateMaskLoupe(e.clientX, e.clientY);
        });

        canvas.addEventListener('dblclick', () => {
          if (maskEd.tool === 'poly') finishPoly();
        });
      }
    }
  }


  // =========================================================================
  // СТУДИЯ ПЕРЕНОСА ПЛЁНОК (внутри «Помощь разрабу», Вариант C: рецепты + .webp)
  // =========================================================================
  function getBestBlankCandidatesForModel(col, model) {
    const rawPool = state.factory === 'doorline'
      ? getDoorlinePhotoPoolForModel(col, model)
      : getPhotoPoolForModel(col, model);
    const cleanPool = rawPool.filter(rec => !isExcludedDoorPhoto(col, model, rec, false));
    const pool = cleanPool.length ? cleanPool : rawPool;
    if (!pool.length) {
      const fb = resolveModelImage(col, model);
      return fb ? [{ path: fb, colorNorm: 'базовое фото', rawMeta: fb }] : [];
    }
    const maskRec = getGlassMaskForModel(model);
    const maskIsImages = String(maskRec?.imagePath || '').startsWith('images/');

    const scoreBlank = (rec) => {
      const txt = `${rec.colorNorm || ''} ${rec.rawMeta || ''}`.toLowerCase();
      let sc = 0;
      if (/ral\s*9003|ral\s*тон\s*бел|белая\s*вуаль|cv\s*белый|бел(?:ый|ое|ая)\s*(?:мат|софт|глян|эмал)?|ncs\s*s\s*0502/.test(txt)) sc += 120;
      else if (/светл|бел|крем|слонов|шампань|миндал|агат|сер(?:ый|ая)|лайт|молоч/.test(txt)) sc += 75;
      else if (/дуб|ясен|беж|капучин|орех/.test(txt)) sc += 30;
      else if (/черн|чёрн|антрацит|венге|графит|темн/.test(txt)) sc -= 40;
      if (maskRec && (rec.path.startsWith('images/') === maskIsImages)) sc += 35;
      if (rec.path.startsWith('images/')) sc += 10;
      return sc;
    };

    return [...pool].sort((a, b) => scoreBlank(b) - scoreBlank(a));
  }

  function getAllowedCoatingsForStudio(col, model, showAll = false) {
    if (!col || !model) return [];
    if (state.factory === 'doorline') {
      const films = Array.isArray(model.films) ? model.films : [];
      return films
        .filter(f => showAll || !hasDoorlinePhotoForFilm(col, model, f.name))
        .map((f, idx) => ({
          id: `dl_film_${idx}`,
          series: f.tier || 'ПВХ',
          color: f.name,
          hasRealPhoto: hasDoorlinePhotoForFilm(col, model, f.name)
        }));
    }

    const out = [];
    const seen = new Set();
    (DB.coatings || []).forEach(c => {
      if (!c || !c.color || c.price_key === 'grunt') return;
      const check = isCoatingAllowedForModel(c, col, model);
      if (!check.allowed) return;
      const cKey = cleanFilmKey(c.color);
      if (!cKey || seen.has(cKey)) return;
      seen.add(cKey);
      const hasReal = hasPhotoForColor(col, model, c);
      if (!showAll && hasReal) return;
      out.push({
        id: c.id,
        series: c.series || c.type || '',
        color: c.color,
        hasRealPhoto: hasReal
      });
    });
    return out;
  }

  function getDonorPhotosForFilm(filmName) {
    const cTarget = normToken(fixCommonTypos(filmName || '')).replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+/g, '').trim();
    if (!cTarget) return [];
    const index = state.factory === 'doorline' ? DOORLINE_PHOTO_INDEX : PHOTO_INDEX;
    const cClean = state.factory === 'doorline' ? cleanDlFilmToken(filmName) : '';

    const matches = [];
    const seenModelSrc = new Set();
    for (const rec of index) {
      let hit = false;
      if (rec.colorNorm === cTarget || rec.colorNorm.includes(cTarget) || cTarget.includes(rec.colorNorm) || rec.rawMeta.includes(cTarget)) {
        hit = true;
      } else if (cClean && cClean.length >= 3) {
        const rClean = cleanDlFilmToken(rec.colorNorm);
        if (rClean && (rClean === cClean || rClean.includes(cClean) || cClean.includes(rClean))) hit = true;
      }
      if (!hit) continue;

      const srcTag = rec.path.startsWith('photos/') ? 'photos' : 'images';
      const dedupKey = `${rec.collection}::${rec.modelCompact}::${srcTag}`;
      if (seenModelSrc.has(dedupKey)) continue;
      seenModelSrc.add(dedupKey);

      // Приоритет гладким/глухим дверям — на них больше ровной чистой площади плёнки
      let sc = 0;
      const gTags = rec.glazingTags || [];
      const hasGlass = gTags.some(t => t.startsWith('glass_')) || rec.isGlazed;
      if (!hasGlass || gTags.includes('blind') || rec.isBlind) sc += 100;
      if (/^in(?:1|9)|^f0|^re\d|^enika1|^demiss1|^брюгге1/.test(rec.modelCompact || '')) sc += 40;
      if (rec.path.startsWith('images/')) sc += 15;

      matches.push({ rec, score: sc });
    }

    matches.sort((a, b) => b.score - a.score);
    return matches.map(m => m.rec);
  }

  const filmSt = {
    allModels: [],
    modelIdx: 0,
    showAllFilms: false,
    filmList: [],
    filmIdx: 0,
    blankList: [],
    blankIdx: 0,
    donorList: [],
    donorIdx: 0,
    targetAsset: null,
    donorAsset: null,
    targetGlassExcl: null,
    compareBefore: false,
    drawExclMode: false,
    dragMode: null, // 'sample_move' | 'sample_draw' | 'excl_draw'
    dragStart: null,
    dragOriginBox: null,
    draftExclRect: null,
    renderTimer: null,
    recipe: {
      targetPath: '',
      donorPath: '',
      sampleBox: { x: 0.08, y: 0.22, w: 0.14, h: 0.56 },
      tileMode: 'vertical',
      scale: 1.0,
      offsetX: 0,
      offsetY: 0,
      brightness: 0,
      contrast: 0,
      saturation: 0,
      hue: 0,
      reliefStrength: 1.0,
      autoExcludeGlass: true,
      excludeRects: []
    }
  };

  function getDefaultFilmRecipe(targetPath, donorPath) {
    return {
      targetPath: targetPath || '',
      donorPath: donorPath || '',
      sampleBox: { x: 0.08, y: 0.22, w: 0.14, h: 0.56 },
      tileMode: 'vertical',
      scale: 1.0,
      offsetX: 0,
      offsetY: 0,
      brightness: 0,
      contrast: 0,
      saturation: 0,
      hue: 0,
      reliefStrength: 1.0,
      autoExcludeGlass: true,
      excludeRects: []
    };
  }

  function syncFilmSlidersFromRecipe() {
    const r = filmSt.recipe;
    const setVal = (id, val, lblId, fmt) => {
      const el = document.getElementById(id);
      if (el) el.value = String(val);
      const lb = document.getElementById(lblId);
      if (lb) lb.textContent = fmt(val);
    };
    setVal('fsScale', Math.round((r.scale || 1) * 100), 'fsScaleVal', v => `${v}%`);
    setVal('fsOffX', Math.round(r.offsetX || 0), 'fsOffXVal', v => `${v}%`);
    setVal('fsOffY', Math.round(r.offsetY || 0), 'fsOffYVal', v => `${v}%`);
    setVal('fsRelief', Math.round((r.reliefStrength || 1) * 100), 'fsReliefVal', v => `${v}%`);
    setVal('fsBright', Math.round(r.brightness || 0), 'fsBrightVal', v => `${v > 0 ? '+' : ''}${v}`);
    setVal('fsContrast', Math.round(r.contrast || 0), 'fsContrastVal', v => `${v > 0 ? '+' : ''}${v}`);
    setVal('fsSat', Math.round(r.saturation || 0), 'fsSatVal', v => `${v > 0 ? '+' : ''}${v}`);
    setVal('fsHue', Math.round(r.hue || 0), 'fsHueVal', v => `${v > 0 ? '+' : ''}${v}°`);

    const gChk = document.getElementById('fsAutoExclGlass');
    if (gChk) gChk.checked = r.autoExcludeGlass !== false;

    document.querySelectorAll('#filmStudioModal [data-tilemode]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tilemode === (r.tileMode || 'vertical'));
    });

    const exCnt = document.getElementById('fsExclCount');
    if (exCnt) exCnt.textContent = String((r.excludeRects || []).length);
  }

  function updateFilmStudioProgress() {
    const prog = document.getElementById('filmStudioProgress');
    if (!prog) return;
    const keys = Object.keys(FILM_RECIPES).filter(k => FILM_RECIPES[k] && !FILM_RECIPES[k].deleted);
    const modCnt = keys.filter(k => k.startsWith('film::')).length;
    const swCnt = keys.filter(k => k.startsWith('swatch::')).length;
    prog.textContent = `Рецептов: ${modCnt} • Образцов: ${swCnt}`;
  }

  function redrawFilmDonorCanvas() {
    const canvas = document.getElementById('filmDonorCanvas');
    const swCanvas = document.getElementById('filmSwatchPreview');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    if (!filmSt.donorAsset || !filmSt.donorAsset.img) {
      canvas.width = 320;
      canvas.height = 560;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px sans-serif';
      ctx.fillText('Нет дверей-доноров для этой плёнки', 28, 280);
      if (swCanvas) {
        const sctx = swCanvas.getContext('2d');
        sctx.clearRect(0, 0, swCanvas.width, swCanvas.height);
      }
      return;
    }

    const { img, bbox } = filmSt.donorAsset;
    const maxH = 620;
    const sc = Math.min(1, maxH / Math.max(1, bbox.ch));
    const dw = Math.max(120, Math.round(bbox.cw * sc));
    const dh = Math.max(200, Math.round(bbox.ch * sc));
    if (canvas.width !== dw || canvas.height !== dh) {
      canvas.width = dw;
      canvas.height = dh;
    }
    ctx.clearRect(0, 0, dw, dh);
    ctx.drawImage(img, bbox.sx, bbox.sy, bbox.cw, bbox.ch, 0, 0, dw, dh);

    // Рисуем перетаскиваемую рамку образца плёнки
    const sb = filmSt.recipe.sampleBox || { x: 0.08, y: 0.22, w: 0.14, h: 0.56 };
    const rx = sb.x * dw;
    const ry = sb.y * dh;
    const rw = sb.w * dw;
    const rh = sb.h * dh;

    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx, ry, rw, rh);

    // Маркеры углов
    ctx.fillStyle = '#f8fafc';
    const hs = 6;
    [[rx, ry], [rx + rw, ry], [rx, ry + rh], [rx + rw, ry + rh]].forEach(([hx, hy]) => {
      ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
      ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
    });
    ctx.restore();

    // Превью бесшовного образца
    if (swCanvas) {
      const tile = buildSeamlessMirrorTile(img, bbox, sb);
      const sctx = swCanvas.getContext('2d');
      sctx.clearRect(0, 0, swCanvas.width, swCanvas.height);
      sctx.drawImage(tile, 0, 0, swCanvas.width, swCanvas.height);
    }
  }

  function redrawFilmTargetCanvas() {
    const canvas = document.getElementById('filmTargetCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    if (!filmSt.targetAsset || !filmSt.targetAsset.img) {
      canvas.width = 320;
      canvas.height = 560;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px sans-serif';
      ctx.fillText('Загрузка целевой двери...', 50, 280);
      return;
    }

    const { img, bbox } = filmSt.targetAsset;
    const maxH = 680;
    const sc = Math.min(1, maxH / Math.max(1, bbox.ch));
    const dw = Math.max(120, Math.round(bbox.cw * sc));
    const dh = Math.max(200, Math.round(bbox.ch * sc));
    if (canvas.width !== dw || canvas.height !== dh) {
      canvas.width = dw;
      canvas.height = dh;
    }

    ctx.clearRect(0, 0, dw, dh);
    ctx.drawImage(img, bbox.sx, bbox.sy, bbox.cw, bbox.ch, 0, 0, dw, dh);

    // Масштабируем glassExcl в координаты превью-канваса (dw × dh)
    let scaledGlassExcl = null;
    if (filmSt.targetGlassExcl) {
      const kX = dw / Math.max(1, bbox.cw);
      const kY = dh / Math.max(1, bbox.ch);
      scaledGlassExcl = {
        mappedAdds: (filmSt.targetGlassExcl.mappedAdds || []).map(pts => pts.map(p => [p[0] * kX, p[1] * kY])),
        mappedSubs: (filmSt.targetGlassExcl.mappedSubs || []).map(pts => pts.map(p => [p[0] * kX, p[1] * kY]))
      };
    }

    if (!filmSt.compareBefore && filmSt.donorAsset && filmSt.donorAsset.img) {
      applyFilmTransferOnCanvas(canvas, bbox, filmSt.donorAsset, filmSt.recipe, scaledGlassExcl);
    }

    // Отрисовка рамок ручных исключений (если включён режим редактирования исключений или рисуем сейчас)
    const rects = filmSt.recipe.excludeRects || [];
    if (filmSt.drawExclMode || filmSt.draftExclRect) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.9)';
      ctx.fillStyle = 'rgba(251, 146, 60, 0.14)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 3]);
      rects.forEach(r => {
        ctx.fillRect(r.x * dw, r.y * dh, r.w * dw, r.h * dh);
        ctx.strokeRect(r.x * dw, r.y * dh, r.w * dw, r.h * dh);
      });
      if (filmSt.draftExclRect) {
        const d = filmSt.draftExclRect;
        ctx.strokeStyle = '#fbbf24';
        ctx.fillRect(d.x * dw, d.y * dh, d.w * dw, d.h * dh);
        ctx.strokeRect(d.x * dw, d.y * dh, d.w * dw, d.h * dh);
      }
      ctx.restore();
    }
  }

  function scheduleFilmStudioRender() {
    clearTimeout(filmSt.renderTimer);
    filmSt.renderTimer = setTimeout(() => {
      redrawFilmDonorCanvas();
      redrawFilmTargetCanvas();
    }, 16);
  }

  async function loadFilmStudioDonor(idx) {
    const donorSel = document.getElementById('fsDonorSelect');
    if (!filmSt.donorList.length) {
      filmSt.donorAsset = null;
      filmSt.recipe.donorPath = '';
      redrawFilmDonorCanvas();
      redrawFilmTargetCanvas();
      return;
    }
    filmSt.donorIdx = Math.max(0, Math.min(filmSt.donorList.length - 1, idx));
    if (donorSel) donorSel.value = String(filmSt.donorIdx);
    const chosen = filmSt.donorList[filmSt.donorIdx];
    filmSt.recipe.donorPath = chosen.path;
    filmSt.donorAsset = await loadImageAsset(chosen.path);
    redrawFilmDonorCanvas();
    redrawFilmTargetCanvas();
  }

  async function loadFilmStudioBlank(idx) {
    const blankSel = document.getElementById('fsBlankSelect');
    if (!filmSt.blankList.length) {
      filmSt.targetAsset = null;
      filmSt.recipe.targetPath = '';
      redrawFilmTargetCanvas();
      return;
    }
    filmSt.blankIdx = Math.max(0, Math.min(filmSt.blankList.length - 1, idx));
    if (blankSel) blankSel.value = String(filmSt.blankIdx);
    const chosen = filmSt.blankList[filmSt.blankIdx];
    filmSt.recipe.targetPath = chosen.path;
    filmSt.targetAsset = await loadImageAsset(chosen.path);

    // Подготавливаем карту исключения стекла для выбранной целевой болванки
    const curItem = filmSt.allModels[filmSt.modelIdx];
    const maskRec = curItem ? getGlassMaskForModel(curItem.model) : null;
    filmSt.targetGlassExcl = null;
    if (maskRec && filmSt.targetAsset) {
      const tb = filmSt.targetAsset.bbox;
      let refBbox = tb;
      const sameCam = normToken(chosen.path) === normToken(maskRec.imagePath || '') || (
        chosen.path.startsWith('photos/') === String(maskRec.imagePath || '').startsWith('photos/') &&
        tb.nw === (maskRec.imageWidth || 0) &&
        tb.nh === (maskRec.imageHeight || 0)
      );
      if (!sameCam && maskRec.imagePath) {
        const lr = await loadImageForBounds(maskRec.imagePath);
        if (lr) refBbox = lr;
      }
      const camKey = getCameraFitKey(chosen.path, tb.nw, tb.nh);
      const cal = maskRec.fitCalibration?.[camKey] || null;
      filmSt.targetGlassExcl = buildMappedGlassPolysForTarget(maskRec, chosen.path, tb, refBbox, cal);
    }
    redrawFilmTargetCanvas();
  }

  async function loadFilmStudioFilm(idx) {
    const curItem = filmSt.allModels[filmSt.modelIdx];
    const filmSel = document.getElementById('fsFilmSelect');
    const donorSel = document.getElementById('fsDonorSelect');
    const donorCountEl = document.getElementById('fsDonorCount');
    const fb = document.getElementById('fsFeedback');
    if (fb) fb.textContent = '';

    if (!curItem || !filmSt.filmList.length) {
      filmSt.donorList = [];
      if (donorSel) donorSel.innerHTML = '<option>Нет недостающих плёнок</option>';
      if (donorCountEl) donorCountEl.textContent = '0';
      await loadFilmStudioDonor(0);
      return;
    }

    filmSt.filmIdx = Math.max(0, Math.min(filmSt.filmList.length - 1, idx));
    if (filmSel) filmSel.value = String(filmSt.filmIdx);
    const chosenFilm = filmSt.filmList[filmSt.filmIdx];

    // Заполняем список дверей-доноров с этой плёнкой
    filmSt.donorList = getDonorPhotosForFilm(chosenFilm.color);
    if (donorCountEl) donorCountEl.textContent = String(filmSt.donorList.length);
    if (donorSel) {
      donorSel.innerHTML = '';
      if (!filmSt.donorList.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'Нет дверей с реальным фото этой плёнки';
        donorSel.appendChild(opt);
      } else {
        filmSt.donorList.forEach((d, i) => {
          const opt = document.createElement('option');
          opt.value = String(i);
          const srcLbl = d.path.startsWith('photos/') ? 'photos' : 'images';
          opt.textContent = `${d.collection || 'Каталог'} — ${d.modelCompact.toUpperCase()} (${d.colorNorm || 'фото'}) [${srcLbl}]`;
          donorSel.appendChild(opt);
        });
      }
    }

    // Подхватываем существующий рецепт (для двери или глобальный образец) либо чистые настройки
    const savedModelRec = getFilmRecipeForModelAndColor(curItem.model, chosenFilm.color);
    const savedSwatch = getGlobalFilmSwatchForColor(chosenFilm.color);
    const baseRec = savedModelRec || savedSwatch;

    const defaultBlank = filmSt.blankList[0]?.path || '';
    const defaultDonor = filmSt.donorList[0]?.path || '';

    if (baseRec) {
      filmSt.recipe = {
        ...getDefaultFilmRecipe(defaultBlank, defaultDonor),
        ...JSON.parse(JSON.stringify(baseRec))
      };
      if (!savedModelRec) {
        filmSt.recipe.targetPath = defaultBlank;
        filmSt.recipe.excludeRects = [];
      }
    } else {
      filmSt.recipe = getDefaultFilmRecipe(defaultBlank, defaultDonor);
    }

    // Подбираем индексы болванки и донора под загруженный рецепт
    let bIdx = filmSt.blankList.findIndex(b => b.path === filmSt.recipe.targetPath);
    if (bIdx < 0) bIdx = 0;
    let dIdx = filmSt.donorList.findIndex(d => d.path === filmSt.recipe.donorPath);
    if (dIdx < 0) dIdx = 0;

    syncFilmSlidersFromRecipe();
    await loadFilmStudioBlank(bIdx);
    await loadFilmStudioDonor(dIdx);
  }

  async function loadFilmStudioModel(idx) {
    if (!filmSt.allModels.length) return;
    filmSt.modelIdx = Math.max(0, Math.min(filmSt.allModels.length - 1, idx));
    const curItem = filmSt.allModels[filmSt.modelIdx];
    const modSel = document.getElementById('fsModelSelect');
    const filmSel = document.getElementById('fsFilmSelect');
    const blankSel = document.getElementById('fsBlankSelect');
    const missCountEl = document.getElementById('fsMissingCount');

    if (modSel) modSel.value = String(filmSt.modelIdx);

    // 1. Болванки целевой двери (самые светлые сверху)
    filmSt.blankList = getBestBlankCandidatesForModel(curItem.col, curItem.model);
    if (blankSel) {
      blankSel.innerHTML = '';
      filmSt.blankList.forEach((b, i) => {
        const opt = document.createElement('option');
        opt.value = String(i);
        const srcLbl = b.path.startsWith('photos/') ? 'photos' : 'images';
        opt.textContent = `${b.colorNorm || 'базовое фото'} [${srcLbl}]`;
        blankSel.appendChild(opt);
      });
    }

    // 2. Плёнки без фото (разрешённые для этой двери)
    filmSt.filmList = getAllowedCoatingsForStudio(curItem.col, curItem.model, filmSt.showAllFilms);
    if (missCountEl) missCountEl.textContent = String(filmSt.filmList.length);
    if (filmSel) {
      filmSel.innerHTML = '';
      if (!filmSt.filmList.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'Все разрешённые плёнки уже имеют фото!';
        filmSel.appendChild(opt);
      } else {
        filmSt.filmList.forEach((f, i) => {
          const opt = document.createElement('option');
          opt.value = String(i);
          const mark = getFilmRecipeForModelAndColor(curItem.model, f.color)
            ? ' [✦ сохранено]'
            : (getGlobalFilmSwatchForColor(f.color) ? ' [✧ авто-образец]' : (f.hasRealPhoto ? ' [● фото]' : ''));
          opt.textContent = `${f.series ? '[' + f.series + '] ' : ''}${f.color}${mark}`;
          filmSel.appendChild(opt);
        });
      }
    }

    // Если текущая выбранная в калькуляторе плёнка есть в списке — откроем сразу её
    const activeCoating = getSelectedCoatingObj();
    let startFilmIdx = 0;
    if (activeCoating?.color) {
      const fHit = filmSt.filmList.findIndex(f => cleanFilmKey(f.color) === cleanFilmKey(activeCoating.color));
      if (fHit >= 0) startFilmIdx = fHit;
    }
    await loadFilmStudioFilm(startFilmIdx);
  }

  function exportFilmStudioWebp() {
    if (!filmSt.targetAsset?.img || !filmSt.donorAsset?.img) return;
    const curItem = filmSt.allModels[filmSt.modelIdx];
    const curFilm = filmSt.filmList[filmSt.filmIdx];
    const { img, bbox } = filmSt.targetAsset;

    // Рендерим в полном разрешении целевой двери!
    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = bbox.cw;
    fullCanvas.height = bbox.ch;
    const fctx = fullCanvas.getContext('2d');
    fctx.drawImage(img, bbox.sx, bbox.sy, bbox.cw, bbox.ch, 0, 0, bbox.cw, bbox.ch);
    applyFilmTransferOnCanvas(fullCanvas, bbox, filmSt.donorAsset, filmSt.recipe, filmSt.targetGlassExcl);

    const safeMod = String(curItem?.model?.code || 'door').replace(/[^a-zA-Zа-яА-Я0-9_-]+/g, '_');
    const safeFilm = String(curFilm?.color || 'film').replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+/g, '').replace(/[^a-zA-Zа-яА-Я0-9_-]+/g, '_');
    const fileName = `${safeMod}__${safeFilm}__v0__base.webp`;

    const triggerDownload = (blob, name) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    fullCanvas.toBlob((blob) => {
      if (blob) triggerDownload(blob, fileName);
      else fullCanvas.toBlob((pngBlob) => pngBlob && triggerDownload(pngBlob, fileName.replace('.webp', '.png')), 'image/png');
    }, 'image/webp', 0.92);
  }

  function ensureFilmStudioModalUi() {
    if (document.getElementById('filmStudioModal')) return;
    const modal = document.createElement('div');
    modal.id = 'filmStudioModal';
    modal.className = 'mask-modal-backdrop';
    modal.innerHTML = `
      <div class="film-studio-card">
        <div class="mask-ed-head">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <div class="dev-mode-tabs">
              <button type="button" class="dev-mode-tab" id="btnSwitchToMaskEditor">🪟 Маски стёкол</button>
              <button type="button" class="dev-mode-tab active">🎨 Перенос плёнок</button>
            </div>
            <span id="filmStudioProgress" style="padding:3px 9px;border-radius:999px;background:rgba(59,130,246,0.2);color:#93c5fd;font-size:12px;font-weight:700;"></span>
          </div>
          <button type="button" id="btnCloseFilmStudio" style="background:#1f2630;border:1px solid #30363d;border-radius:8px;padding:5px 11px;color:#e6edf3;cursor:pointer;font-size:14px;">✕ Закрыть</button>
        </div>

        <div class="film-studio-body">
          <!-- ЛЕВОЕ ПРЕВЬЮ: Целевая дверь + недостающие плёнки -->
          <div class="film-pane">
            <div class="film-pane-head">
              <div class="film-pane-title">
                <span>1. Целевая дверь (результат)</span>
                <span style="font-size:11px;color:#93c5fd;">Без фото: <strong id="fsMissingCount">0</strong></span>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                <select id="fsModelSelect" class="select-control" title="Целевая модель двери"></select>
                <select id="fsBlankSelect" class="select-control" title="Фото-болванка (лучше светлая)"></select>
              </div>
              <div style="display:flex;gap:6px;align-items:center;">
                <select id="fsFilmSelect" class="select-control" style="flex:1;" title="Разрешённые плёнки без фото"></select>
                <label style="display:flex;align-items:center;gap:4px;font-size:11px;color:#94a3b8;white-space:nowrap;cursor:pointer;" title="Показать также плёнки, у которых уже есть фото">
                  <input type="checkbox" id="fsShowAllFilmsChk" /> Все
                </label>
              </div>
            </div>
            <div class="film-canvas-stage">
              <canvas id="filmTargetCanvas" width="320" height="580"></canvas>
            </div>
            <div class="film-pane-toolbar">
              <button type="button" id="btnFsCompare" class="mask-tool-btn" style="flex:0 0 auto;">👁 До / После</button>
              <button type="button" id="btnFsDrawExcl" class="mask-tool-btn" style="flex:1;">🚫 Исключить зону (<span id="fsExclCount">0</span>)</button>
              <button type="button" id="btnFsUndoExcl" class="mask-tool-btn" style="flex:0 0 auto;" title="Удалить последнее исключение">↩</button>
            </div>
          </div>

          <!-- ПРАВОЕ ПРЕВЬЮ: Дверь-донор с выбранной плёнкой -->
          <div class="film-pane">
            <div class="film-pane-head">
              <div class="film-pane-title">
                <span>2. Дверь-донор (источник плёнки)</span>
                <span style="font-size:11px;color:#34d399;">Доноров: <strong id="fsDonorCount">0</strong></span>
              </div>
              <select id="fsDonorSelect" class="select-control" title="Двери с реальным фото выбранной плёнки"></select>
              <div class="film-swatch-row">
                <canvas id="filmSwatchPreview" width="46" height="46"></canvas>
                <div style="font-size:11.5px;color:#94a3b8;line-height:1.35;">
                  <strong style="color:#e2e8f0;">Образец текстуры (бесшовный)</strong><br/>
                  Двигай синюю рамку на фото ниже или нарисуй новую на чистом участке плёнки.
                </div>
              </div>
            </div>
            <div class="film-canvas-stage">
              <canvas id="filmDonorCanvas" width="320" height="580" style="cursor:crosshair;"></canvas>
            </div>
            <div class="film-pane-toolbar">
              <button type="button" id="btnFsResetSample" class="mask-tool-btn">↺ Авто-рамка (стоевая)</button>
              <button type="button" id="btnFsNextDonor" class="mask-tool-btn">Следующий донор →</button>
            </div>
          </div>

          <!-- ПАНЕЛЬ НАСТРОЕК И СОХРАНЕНИЯ -->
          <div class="film-studio-side">
            <div>
              <label class="field-label" style="margin-bottom:4px;display:block;">Направление волокон</label>
              <div class="mask-tool-row">
                <button type="button" class="mask-tool-btn active" data-tilemode="vertical">↕ Верт.</button>
                <button type="button" class="mask-tool-btn" data-tilemode="horizontal">↔ Гориз.</button>
                <button type="button" class="mask-tool-btn" data-tilemode="frame_split">⊞ Царги</button>
              </div>
            </div>

            <label style="display:flex;align-items:center;gap:7px;font-size:12px;color:#cbd5e1;cursor:pointer;">
              <input type="checkbox" id="fsAutoExclGlass" checked />
              <span>Не закрашивать стекло (по маске)</span>
            </label>

            <div class="mask-slider-box">
              <div class="mask-slider-head"><span>Масштаб текстуры</span><span id="fsScaleVal" style="color:#93c5fd;">100%</span></div>
              <input type="range" id="fsScale" min="40" max="220" step="2" value="100" />
              <div class="mask-slider-head"><span>Сдвиг X</span><span id="fsOffXVal" style="color:#93c5fd;">0%</span></div>
              <input type="range" id="fsOffX" min="-100" max="100" step="2" value="0" />
              <div class="mask-slider-head"><span>Сдвиг Y</span><span id="fsOffYVal" style="color:#93c5fd;">0%</span></div>
              <input type="range" id="fsOffY" min="-100" max="100" step="2" value="0" />
            </div>

            <div class="mask-slider-box">
              <div class="mask-slider-head"><span>Глубина фрезеровки/теней</span><span id="fsReliefVal" style="color:#93c5fd;">100%</span></div>
              <input type="range" id="fsRelief" min="30" max="180" step="5" value="100" />
              <div class="mask-slider-head"><span>Яркость</span><span id="fsBrightVal" style="color:#93c5fd;">0</span></div>
              <input type="range" id="fsBright" min="-40" max="40" step="1" value="0" />
              <div class="mask-slider-head"><span>Контраст</span><span id="fsContrastVal" style="color:#93c5fd;">0</span></div>
              <input type="range" id="fsContrast" min="-40" max="40" step="1" value="0" />
              <div class="mask-slider-head"><span>Насыщенность</span><span id="fsSatVal" style="color:#93c5fd;">0</span></div>
              <input type="range" id="fsSat" min="-60" max="60" step="2" value="0" />
              <div class="mask-slider-head"><span>Оттенок (Hue)</span><span id="fsHueVal" style="color:#93c5fd;">0°</span></div>
              <input type="range" id="fsHue" min="-30" max="30" step="1" value="0" />
            </div>

            <button type="button" id="btnFsSaveModel" class="mask-btn-agree" style="width:100%;">💾 Сохранить для этой двери</button>
            <button type="button" id="btnFsSaveSwatch" class="film-btn-secondary">🌐 Сохранить образец для всех дверей</button>
            <div id="fsFeedback" style="font-size:11.5px;color:#34d399;min-height:15px;"></div>

            <div class="mask-tool-row">
              <button type="button" id="btnFsResetSliders" class="mask-tool-btn">↺ Сбросить</button>
              <button type="button" id="btnFsDeleteRecipe" class="mask-tool-btn" style="color:#fca5a5;">🗑 Удалить</button>
            </div>

            <div class="mask-tool-row" style="margin-top:auto;">
              <button type="button" id="btnFsExportWebp" class="mask-tool-btn" style="border-color:#34d399;color:#6ee7b7;">⬇ .webp</button>
              <button type="button" id="btnFsDownloadJson" class="mask-tool-btn" style="border-color:#475569;color:#e2e8f0;">⬇ JSON</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    // Переключение между Масками стёкол и Студией переноса плёнок
    document.getElementById('btnSwitchToMaskEditor')?.addEventListener('click', () => {
      modal.classList.remove('open');
      openMaskEditorModal();
    });
    document.getElementById('btnCloseFilmStudio')?.addEventListener('click', () => {
      modal.classList.remove('open');
      renderColorsForType();
      updateDoorPreviewImage();
    });

    // Селекторы
    document.getElementById('fsModelSelect')?.addEventListener('change', (e) => loadFilmStudioModel(Number(e.target.value) || 0));
    document.getElementById('fsBlankSelect')?.addEventListener('change', (e) => loadFilmStudioBlank(Number(e.target.value) || 0));
    document.getElementById('fsFilmSelect')?.addEventListener('change', (e) => loadFilmStudioFilm(Number(e.target.value) || 0));
    document.getElementById('fsDonorSelect')?.addEventListener('change', (e) => loadFilmStudioDonor(Number(e.target.value) || 0));
    document.getElementById('fsShowAllFilmsChk')?.addEventListener('change', (e) => {
      filmSt.showAllFilms = Boolean(e.target.checked);
      loadFilmStudioModel(filmSt.modelIdx);
    });

    document.getElementById('btnFsNextDonor')?.addEventListener('click', () => {
      if (filmSt.donorList.length > 1) {
        loadFilmStudioDonor((filmSt.donorIdx + 1) % filmSt.donorList.length);
      }
    });
    document.getElementById('btnFsResetSample')?.addEventListener('click', () => {
      filmSt.recipe.sampleBox = { x: 0.08, y: 0.22, w: 0.14, h: 0.56 };
      scheduleFilmStudioRender();
    });

    // До / После
    const cmpBtn = document.getElementById('btnFsCompare');
    cmpBtn?.addEventListener('click', () => {
      filmSt.compareBefore = !filmSt.compareBefore;
      cmpBtn.classList.toggle('active', filmSt.compareBefore);
      cmpBtn.textContent = filmSt.compareBefore ? '👁 Оригинал (До)' : '👁 До / После';
      redrawFilmTargetCanvas();
    });

    // Режим обведения исключений (ручки/молдинги)
    const exclBtn = document.getElementById('btnFsDrawExcl');
    exclBtn?.addEventListener('click', () => {
      filmSt.drawExclMode = !filmSt.drawExclMode;
      exclBtn.classList.toggle('active-cutout', filmSt.drawExclMode);
      const tc = document.getElementById('filmTargetCanvas');
      if (tc) tc.style.cursor = filmSt.drawExclMode ? 'crosshair' : 'default';
      redrawFilmTargetCanvas();
    });
    document.getElementById('btnFsUndoExcl')?.addEventListener('click', () => {
      if (Array.isArray(filmSt.recipe.excludeRects) && filmSt.recipe.excludeRects.length > 0) {
        filmSt.recipe.excludeRects.pop();
        syncFilmSlidersFromRecipe();
        redrawFilmTargetCanvas();
      }
    });

    // Направление волокон
    modal.querySelectorAll('[data-tilemode]').forEach(btn => {
      btn.addEventListener('click', () => {
        filmSt.recipe.tileMode = btn.dataset.tilemode;
        syncFilmSlidersFromRecipe();
        scheduleFilmStudioRender();
      });
    });

    document.getElementById('fsAutoExclGlass')?.addEventListener('change', (e) => {
      filmSt.recipe.autoExcludeGlass = Boolean(e.target.checked);
      scheduleFilmStudioRender();
    });

    // Ползунки
    const bindSlider = (id, key, scaleDiv, lblId, fmt) => {
      document.getElementById(id)?.addEventListener('input', (e) => {
        const raw = Number(e.target.value) || 0;
        filmSt.recipe[key] = scaleDiv ? raw / scaleDiv : raw;
        const lb = document.getElementById(lblId);
        if (lb) lb.textContent = fmt(raw);
        scheduleFilmStudioRender();
      });
    };
    bindSlider('fsScale', 'scale', 100, 'fsScaleVal', v => `${v}%`);
    bindSlider('fsOffX', 'offsetX', 0, 'fsOffXVal', v => `${v}%`);
    bindSlider('fsOffY', 'offsetY', 0, 'fsOffYVal', v => `${v}%`);
    bindSlider('fsRelief', 'reliefStrength', 100, 'fsReliefVal', v => `${v}%`);
    bindSlider('fsBright', 'brightness', 0, 'fsBrightVal', v => `${v > 0 ? '+' : ''}${v}`);
    bindSlider('fsContrast', 'contrast', 0, 'fsContrastVal', v => `${v > 0 ? '+' : ''}${v}`);
    bindSlider('fsSat', 'saturation', 0, 'fsSatVal', v => `${v > 0 ? '+' : ''}${v}`);
    bindSlider('fsHue', 'hue', 0, 'fsHueVal', v => `${v > 0 ? '+' : ''}${v}°`);

    // Сохранение рецепта (для конкретной двери или как глобальный образец плёнки)
    const saveFilmRec = async (asGlobalSwatch) => {
      const curItem = filmSt.allModels[filmSt.modelIdx];
      const curFilm = filmSt.filmList[filmSt.filmIdx];
      const fb = document.getElementById('fsFeedback');
      if (!curItem || !curFilm || !filmSt.recipe.donorPath) {
        if (fb) { fb.style.color = '#fbbf24'; fb.textContent = 'Сначала выбери плёнку и дверь-донор.'; }
        return;
      }

      const key = asGlobalSwatch
        ? getFilmSwatchKey(state.factory, curFilm.color)
        : getFilmRecipeKey(state.factory, curItem.model.id, curFilm.color);

      const recToSave = {
        ...JSON.parse(JSON.stringify(filmSt.recipe)),
        factory: state.factory,
        scope: asGlobalSwatch ? 'swatch' : 'model',
        modelId: asGlobalSwatch ? '' : curItem.model.id,
        modelCode: asGlobalSwatch ? '' : curItem.model.code,
        filmName: curFilm.color,
        deleted: false,
        updatedAt: new Date().toISOString()
      };
      if (asGlobalSwatch) {
        recToSave.targetPath = '';
        recToSave.excludeRects = [];
      }

      FILM_RECIPES[key] = recToSave;
      RENDERED_PREVIEW_CACHE.clear();
      saveFilmRecipesLocal();
      updateFilmStudioProgress();

      // Обновляем метку в селекте плёнок
      const fSel = document.getElementById('fsFilmSelect');
      if (fSel && fSel.options[filmSt.filmIdx]) {
        const f = curFilm;
        const mark = getFilmRecipeForModelAndColor(curItem.model, f.color) ? ' [✦ сохранено]' : ' [✧ авто-образец]';
        fSel.options[filmSt.filmIdx].textContent = `${f.series ? '[' + f.series + '] ' : ''}${f.color}${mark}`;
      }

      if (fb) { fb.style.color = '#93c5fd'; fb.textContent = 'Сохраняю в базу...'; }
      await pushMaskToCloud(key, recToSave);
      if (fb) {
        fb.style.color = '#34d399';
        fb.textContent = asGlobalSwatch
          ? '✓ Образец плёнки сохранён для всех моделей без фото!'
          : '✓ Рецепт сохранён для этой двери!';
      }
      renderColorsForType();
      updateDoorPreviewImage();
    };

    document.getElementById('btnFsSaveModel')?.addEventListener('click', () => saveFilmRec(false));
    document.getElementById('btnFsSaveSwatch')?.addEventListener('click', () => saveFilmRec(true));
    document.getElementById('btnFsExportWebp')?.addEventListener('click', exportFilmStudioWebp);
    document.getElementById('btnFsDownloadJson')?.addEventListener('click', downloadFilmRecipesFile);

    document.getElementById('btnFsResetSliders')?.addEventListener('click', () => {
      filmSt.recipe = getDefaultFilmRecipe(filmSt.recipe.targetPath, filmSt.recipe.donorPath);
      syncFilmSlidersFromRecipe();
      scheduleFilmStudioRender();
    });

    document.getElementById('btnFsDeleteRecipe')?.addEventListener('click', async () => {
      const curItem = filmSt.allModels[filmSt.modelIdx];
      const curFilm = filmSt.filmList[filmSt.filmIdx];
      if (!curItem || !curFilm) return;
      const kMod = getFilmRecipeKey(state.factory, curItem.model.id, curFilm.color);
      const delObj = { deleted: true, updatedAt: new Date().toISOString() };
      FILM_RECIPES[kMod] = delObj;
      saveFilmRecipesLocal();
      RENDERED_PREVIEW_CACHE.clear();
      await pushMaskToCloud(kMod, delObj);
      updateFilmStudioProgress();
      const fb = document.getElementById('fsFeedback');
      if (fb) { fb.style.color = '#fca5a5'; fb.textContent = 'Рецепт для этой двери удалён.'; }
      await loadFilmStudioModel(filmSt.modelIdx);
      renderColorsForType();
      updateDoorPreviewImage();
    });

    // Интерактивная рамка образца на ПРАВОМ превью (донор)
    const dCanvas = document.getElementById('filmDonorCanvas');
    if (dCanvas) {
      dCanvas.addEventListener('pointerdown', (e) => {
        if (!filmSt.donorAsset) return;
        const pt = getCanvasNormPoint(dCanvas, e.clientX, e.clientY);
        const sb = filmSt.recipe.sampleBox || { x: 0.08, y: 0.22, w: 0.14, h: 0.56 };
        const inside = pt.x >= sb.x && pt.x <= sb.x + sb.w && pt.y >= sb.y && pt.y <= sb.y + sb.h;
        filmSt.dragStart = pt;
        filmSt.dragOriginBox = { ...sb };
        filmSt.dragMode = inside ? 'sample_move' : 'sample_draw';
        dCanvas.setPointerCapture?.(e.pointerId);
      });
      dCanvas.addEventListener('pointermove', (e) => {
        if (!filmSt.dragMode || !filmSt.dragStart) return;
        const pt = getCanvasNormPoint(dCanvas, e.clientX, e.clientY);
        if (filmSt.dragMode === 'sample_move') {
          const ob = filmSt.dragOriginBox;
          const nx = Math.max(0, Math.min(1 - ob.w, ob.x + (pt.x - filmSt.dragStart.x)));
          const ny = Math.max(0, Math.min(1 - ob.h, ob.y + (pt.y - filmSt.dragStart.y)));
          filmSt.recipe.sampleBox = { x: Number(nx.toFixed(4)), y: Number(ny.toFixed(4)), w: ob.w, h: ob.h };
          scheduleFilmStudioRender();
        } else if (filmSt.dragMode === 'sample_draw') {
          const x0 = Math.min(filmSt.dragStart.x, pt.x);
          const y0 = Math.min(filmSt.dragStart.y, pt.y);
          const w = Math.max(0.03, Math.abs(pt.x - filmSt.dragStart.x));
          const h = Math.max(0.03, Math.abs(pt.y - filmSt.dragStart.y));
          filmSt.recipe.sampleBox = { x: Number(x0.toFixed(4)), y: Number(y0.toFixed(4)), w: Number(Math.min(1 - x0, w).toFixed(4)), h: Number(Math.min(1 - y0, h).toFixed(4)) };
          scheduleFilmStudioRender();
        }
      });
      dCanvas.addEventListener('pointerup', () => {
        if (filmSt.dragMode === 'sample_move' || filmSt.dragMode === 'sample_draw') {
          filmSt.dragMode = null;
          filmSt.dragStart = null;
          scheduleFilmStudioRender();
        }
      });
    }

    // Интерактивное выделение исключений (ручка/молдинг) на ЛЕВОМ превью (целевая дверь)
    const tCanvas = document.getElementById('filmTargetCanvas');
    if (tCanvas) {
      tCanvas.addEventListener('pointerdown', (e) => {
        if (!filmSt.drawExclMode || !filmSt.targetAsset) return;
        const pt = getCanvasNormPoint(tCanvas, e.clientX, e.clientY);
        filmSt.dragStart = pt;
        filmSt.dragMode = 'excl_draw';
        filmSt.draftExclRect = { x: pt.x, y: pt.y, w: 0, h: 0 };
        tCanvas.setPointerCapture?.(e.pointerId);
      });
      tCanvas.addEventListener('pointermove', (e) => {
        if (filmSt.dragMode !== 'excl_draw' || !filmSt.dragStart) return;
        const pt = getCanvasNormPoint(tCanvas, e.clientX, e.clientY);
        filmSt.draftExclRect = {
          x: Number(Math.min(filmSt.dragStart.x, pt.x).toFixed(4)),
          y: Number(Math.min(filmSt.dragStart.y, pt.y).toFixed(4)),
          w: Number(Math.abs(pt.x - filmSt.dragStart.x).toFixed(4)),
          h: Number(Math.abs(pt.y - filmSt.dragStart.y).toFixed(4))
        };
        redrawFilmTargetCanvas();
      });
      tCanvas.addEventListener('pointerup', () => {
        if (filmSt.dragMode === 'excl_draw') {
          if (filmSt.draftExclRect) {
            const wPx = filmSt.draftExclRect.w * (tCanvas.width || 1);
            const hPx = filmSt.draftExclRect.h * (tCanvas.height || 1);
            if (wPx >= 1.5 && hPx >= 1.5 && Math.max(wPx, hPx) >= 4) {
              filmSt.recipe.excludeRects = filmSt.recipe.excludeRects || [];
              filmSt.recipe.excludeRects.push(filmSt.draftExclRect);
            }
          }
          filmSt.draftExclRect = null;
          filmSt.dragMode = null;
          filmSt.dragStart = null;
          syncFilmSlidersFromRecipe();
          redrawFilmTargetCanvas();
        }
      });
    }
  }

  async function openFilmStudioModal() {
    ensureDevHelpAndMaskEditorUi();
    ensureFilmStudioModalUi();

    filmSt.allModels = [];
    (DB.collections || []).forEach((col, cIdx) => {
      (col.models || []).forEach(m => {
        filmSt.allModels.push({ cIdx, col, model: m });
      });
    });

    const modSel = document.getElementById('fsModelSelect');
    if (modSel) {
      modSel.innerHTML = '';
      filmSt.allModels.forEach((it, i) => {
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = `${it.col.name} — ${it.model.code}`;
        modSel.appendChild(opt);
      });
    }

    const curModel = getCurrentModel();
    let startIdx = filmSt.allModels.findIndex(it => curModel && it.model.id === curModel.id);
    if (startIdx < 0) startIdx = 0;

    filmSt.compareBefore = false;
    const cmpBtn = document.getElementById('btnFsCompare');
    if (cmpBtn) { cmpBtn.classList.remove('active'); cmpBtn.textContent = '👁 До / После'; }

    document.getElementById('maskIntroModal')?.classList.remove('open');
    document.getElementById('maskEditorModal')?.classList.remove('open');
    document.getElementById('filmStudioModal')?.classList.add('open');

    updateFilmStudioProgress();
    await loadFilmStudioModel(startIdx);
  }

  function ensureFooterActionBar() {
    let footer = document.getElementById('siteFooterActions');
    if (!footer) {
      footer = document.createElement('div');
      footer.id = 'siteFooterActions';
    }
    const summaryCard = document.getElementById('summaryCard') || document.querySelector('.summary-card');
    if (summaryCard && summaryCard.parentNode) {
      if (footer.parentNode !== summaryCard.parentNode || summaryCard.nextSibling !== footer) {
        summaryCard.parentNode.insertBefore(footer, summaryCard.nextSibling);
      }
    } else if (!footer.parentNode) {
      document.body.appendChild(footer);
    }
    return footer;
  }

  function ensureVersionAndChangelogUi() {
    ensurePreviewStyles();
    const footerBar = ensureFooterActionBar();
    if (!document.getElementById('appVersionBadge')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'appVersionBadge';
      btn.title = 'Открыть историю изменений';
      btn.innerHTML = `<span class="ver-dot"></span><span>${APP_VERSION}</span><span style="opacity:.78;font-weight:600;">История изменений</span>`;
      btn.addEventListener('click', () => {
        document.getElementById('changelogModal')?.classList.add('open');
      });
      (footerBar || document.body).appendChild(btn);
    }

    if (!document.getElementById('changelogModal')) {
      const modal = document.createElement('div');
      modal.id = 'changelogModal';
      modal.className = 'changelog-modal';
      const releasesHtml = APP_CHANGELOG.map(rel => `
        <div class="cl-release">
          <div class="cl-release-head">
            <span class="cl-ver-pill">${rel.ver}</span>
            <span class="cl-date">${rel.date}</span>
          </div>
          <ul class="cl-list">
            ${rel.items.map(it => `<li>${it}</li>`).join('')}
          </ul>
        </div>
      `).join('');

      modal.innerHTML = `
        <div class="changelog-box">
          <div class="changelog-head">
            <div>
              <strong style="color:#f0f6fc;font-size:15px;">История изменений</strong>
              <span style="margin-left:8px;color:#34d399;font-size:12px;font-weight:700;">Текущая: ${APP_VERSION}</span>
            </div>
            <button type="button" id="btnCloseChangelog" style="background:#1f2630;border:1px solid #30363d;border-radius:8px;padding:5px 10px;color:#e6edf3;cursor:pointer;font-size:14px;">✕</button>
          </div>
          <div class="changelog-body">${releasesHtml}</div>
        </div>
      `;
      document.body.appendChild(modal);

      modal.addEventListener('click', (e) => {
        if (e.target === modal || e.target.id === 'btnCloseChangelog') {
          modal.classList.remove('open');
        }
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal.classList.contains('open')) {
          modal.classList.remove('open');
        }
      });
    }
  }

  function ensureControlsAndContainers() {
    ensureVersionAndChangelogUi();
    ensureDevHelpAndMaskEditorUi();
    ensureFactorySwitcher();
    ensureLightboxModal();
    ensurePrintTagModalAndStyles();

    const typeTabs = document.getElementById('typeTabs');
    if (typeTabs && !typeTabs.querySelector('[data-type="grunt"]')) {
      const btnGrunt = document.createElement('button');
      btnGrunt.type = 'button';
      btnGrunt.className = 'type-tab';
      btnGrunt.dataset.type = 'grunt';
      btnGrunt.textContent = 'Грунт';
      typeTabs.appendChild(btnGrunt);
    }

    if (!document.getElementById('searchResults')) {
      const searchWrap = document.querySelector('.search-wrap');
      if (searchWrap && searchWrap.parentNode) {
        const resBox = document.createElement('div');
        resBox.id = 'searchResults';
        resBox.className = 'search-results hidden';
        searchWrap.parentNode.insertBefore(resBox, searchWrap.nextSibling);
      }
    }

    if (!document.getElementById('sizeLimitWarning')) {
      const sizeHint = document.getElementById('sizeRuleHint');
      const warn = document.createElement('div');
      warn.id = 'sizeLimitWarning';
      warn.className = 'restriction-note warn hidden';
      warn.style.marginTop = '8px';
      if (sizeHint && sizeHint.parentNode) sizeHint.parentNode.insertBefore(warn, sizeHint);
    }

    if (!document.getElementById('openingSizeHint')) {
      const sizeHint = document.getElementById('sizeRuleHint');
      const openBox = document.createElement('div');
      openBox.id = 'openingSizeHint';
      openBox.className = 'opening-hint-box';
      if (sizeHint && sizeHint.parentNode) {
        sizeHint.parentNode.insertBefore(openBox, sizeHint.nextSibling);
      }
    }

    const calcModeCard = document.getElementById('calcModeCard');
    if (calcModeCard) {
      if (!document.getElementById('pogonazhWarning')) {
        const pogPanel = document.getElementById('pogonazhPanel');
        const warn = document.createElement('div');
        warn.id = 'pogonazhWarning';
        warn.className = 'restriction-note warn hidden';
        warn.style.marginBottom = '10px';
        if (pogPanel) pogPanel.appendChild(warn);
        else calcModeCard.appendChild(warn);
      }

      if (!document.getElementById('smartThresholdBox')) {
        const stBox = document.createElement('div');
        stBox.id = 'smartThresholdBox';
        stBox.className = 'sub-box';
        stBox.style.marginTop = '10px';
        stBox.innerHTML = `
          <label class="check-row" style="margin-bottom:6px;">
            <input type="checkbox" id="smartThresholdChk" />
            <span><strong>Умный порог</strong> (по прайсу «Умный порог РОЗ», 2 550 ₽)</span>
          </label>
          <div id="smartThresholdOptions" class="hidden">
            <div class="field-row" style="margin-bottom:6px;">
              <label class="field-label">Модель умного порога по ширине полотна</label>
              <select id="smartThresholdModelSelect" class="select-control"></select>
            </div>
            <label class="check-row" style="margin-bottom:4px;">
              <input type="checkbox" id="smartCutOnlyChk" />
              <span>Только врезка под умный порог без механизма (+245 ₽)</span>
            </label>
          </div>
          <div id="smartThresholdNote" class="hint-line"></div>
        `;
        calcModeCard.appendChild(stBox);
      }

      if (!document.getElementById('hardwareSelect')) {
        const wrap = document.createElement('div');
        wrap.className = 'field-row';
        wrap.id = 'hardwareFieldWrap';
        wrap.style.marginTop = '10px';
        wrap.innerHTML = `
          <label class="field-label">Врезка и фурнитура</label>
          <select id="hardwareSelect" class="select-control"></select>
        `;
        calcModeCard.appendChild(wrap);
      }

      if (!document.getElementById('doorlineMultiHwWrap')) {
        const dlWrap = document.createElement('div');
        dlWrap.id = 'doorlineMultiHwWrap';
        dlWrap.className = 'dl-multi-hw-wrap hidden';
        dlWrap.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
            <label class="field-label" style="margin:0;">Доп. опции и фурнитура (можно выбрать несколько)</label>
            <button type="button" id="btnClearDlHw" style="background:transparent;border:1px solid #30363d;border-radius:6px;color:#94a3b8;font-size:11px;padding:3px 8px;cursor:pointer;">Сбросить</button>
          </div>
          <div id="doorlineMultiHwGroups"></div>
        `;
        const hwWrap = document.getElementById('hardwareFieldWrap');
        if (hwWrap && hwWrap.parentNode) hwWrap.parentNode.insertBefore(dlWrap, hwWrap.nextSibling);
        else calcModeCard.appendChild(dlWrap);

        document.getElementById('btnClearDlHw')?.addEventListener('click', () => {
          state.doorlineSelectedHwIds = [];
          renderDoorlineMultiHardware();
          recalculate();
        });
      }

      if (!document.getElementById('framugaBox')) {
        const fBox = document.createElement('div');
        fBox.id = 'framugaBox';
        fBox.className = 'sub-box';
        fBox.style.marginTop = '10px';
        fBox.innerHTML = `
          <label class="check-row" style="margin-bottom:6px;">
            <input type="checkbox" id="framugaChk" />
            <span><strong>Фальш-фрамуга / фрамуга</strong> (добавить в расчёт)</span>
          </label>
          <div id="framugaOptions" class="hidden">
            <div class="field-row" style="margin-bottom:6px;">
              <label class="field-label">Вариант исполнения фрамуги</label>
              <select id="framugaSelect" class="select-control"></select>
            </div>
            <div class="grid-2">
              <div class="field-row" id="framugaHeightWrap" class="hidden" style="margin-bottom:6px;">
                <label class="field-label">Высота фрамуги, мм</label>
                <input type="number" id="framugaHeightInput" class="input-control" step="10" min="200" max="1200" value="400" />
              </div>
              <div class="field-row" style="margin-bottom:6px;">
                <label class="field-label">Кол-во, шт.</label>
                <input type="number" id="framugaQty" class="input-control" step="1" min="1" max="20" value="1" />
              </div>
            </div>
            <div id="framugaWarning" class="restriction-note warn hidden" style="margin-top:4px;"></div>
          </div>
        `;
        calcModeCard.appendChild(fBox);
        populateFramugaSelect();
      }
    }

    const summaryCard = document.getElementById('summaryCard') || document.querySelector('.summary-card');
    if (summaryCard) {
      const oldBreakdown = document.getElementById('breakdownList');
      if (oldBreakdown && !document.getElementById('retailBreakdownList')) oldBreakdown.id = 'retailBreakdownList';

      const oldFactoryBox = document.getElementById('factoryPriceBox');
      if (oldFactoryBox) oldFactoryBox.remove();

      if (!document.getElementById('factorySection')) {
        const fSec = document.createElement('div');
        fSec.id = 'factorySection';
        fSec.className = 'factory-box hidden';
        fSec.style.marginBottom = '12px';
        fSec.innerHTML = `
          <div class="factory-title">Цены завода (без наценки)</div>
          <div class="breakdown-list" id="factoryBreakdownList" style="margin-top:6px;margin-bottom:6px;"></div>
          <div class="breakdown-row" style="font-weight:700;">
            <span>Итого с завода (за 1 позицию):</span>
            <span id="factoryUnitTotal">0 ₽</span>
          </div>
        `;
        const rList = document.getElementById('retailBreakdownList');
        if (rList && rList.parentNode) rList.parentNode.insertBefore(fSec, rList);
        else summaryCard.appendChild(fSec);
      }

      if (!document.getElementById('btnPrintPriceTag')) {
        const btnCopy = document.getElementById('btnCopyQuote');
        const btnPrint = document.createElement('button');
        btnPrint.type = 'button';
        btnPrint.id = 'btnPrintPriceTag';
        btnPrint.className = 'btn-primary';
        btnPrint.style.marginTop = '8px';
        btnPrint.style.background = '#1f2630';
        btnPrint.style.border = '1px solid #30363d';
        btnPrint.textContent = 'Печать ценника';
        if (btnCopy && btnCopy.parentNode) btnCopy.parentNode.insertBefore(btnPrint, btnCopy.nextSibling);
        else summaryCard.appendChild(btnPrint);
      }
    }
    ensureFooterActionBar();
  }

  function populateSmartThresholdSelect() {
    const sel = document.getElementById('smartThresholdModelSelect');
    if (!sel) return;
    sel.innerHTML = '';
    SMART_THRESHOLD_MODELS.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `${m.name} — ${fmtRub(m.price)}`;
      sel.appendChild(opt);
    });
    sel.value = state.smartModelId || 'seal_800';
  }

  function getSmartThresholdApplicability(col, model) {
    const cName = col?.name || '';
    const rule = SMART_THRESHOLD_RULES[normKey(cName)] || SMART_THRESHOLD_RULES[cName.toLowerCase()];
    if (!rule) return { allowed: true, reason: 'Применимость уточняется по прайсу' };
    if (!rule.allowed) return { allowed: false, reason: `Умный порог не устанавливается на коллекцию ${cName}` };
    if (rule.note) {
      const excList = rule.note.toLowerCase().replace(/^кроме\s*/i, '');
      const codeNorm = (model?.code || '').toLowerCase().replace(/\s+/g, '');
      const codeSpace = (model?.code || '').toLowerCase();
      const tokens = excList.split(/[,;\/]+/).map(t => t.replace(/\s+/g, '').trim()).filter(Boolean);
      if (tokens.includes(codeNorm) || (codeSpace.length > 2 && excList.includes(codeSpace))) {
        return { allowed: false, reason: `Умный порог недоступен для модели ${model.code} (${rule.note})` };
      }
      return { allowed: true, reason: `Доступно для ${cName} (${rule.note})` };
    }
    return { allowed: true, reason: `Умный порог доступен для коллекции ${cName}` };
  }

  function syncSmartThresholdState() {
    const col = getCurrentCollection();
    const model = getCurrentModel();
    const chk = document.getElementById('smartThresholdChk');
    const opts = document.getElementById('smartThresholdOptions');
    const noteEl = document.getElementById('smartThresholdNote');
    if (!chk || !noteEl) return;

    const appInfo = getSmartThresholdApplicability(col, model);
    chk.disabled = !appInfo.allowed;
    if (!appInfo.allowed && chk.checked) {
      chk.checked = false;
      state.smartThreshold = false;
    }
    if (opts) opts.classList.toggle('hidden', !chk.checked || !appInfo.allowed);
    noteEl.textContent = appInfo.reason;
    noteEl.style.color = appInfo.allowed ? '' : '#fbbf24';
  }

  function highlightActiveTab(btn, active) {
    if (!btn) return;
    btn.classList.toggle('active', active);
    btn.style.background = active ? '#3b82f6' : '';
    btn.style.color = active ? '#ffffff' : '';
    btn.style.borderColor = active ? '#3b82f6' : '';
  }

  function setCoatingType(newType) {
    if (!newType) return;
    state.coatingType = newType;
    state.previewFocus = 'film';
    document.querySelectorAll('#typeTabs .type-tab, .type-tab[data-type]').forEach(b => {
      highlightActiveTab(b, b.dataset.type === newType);
    });
    renderColorsForType();
    updateDoorPreviewImage();
    recalculate();
  }

  function setCalcMode(newMode) {
    state.calcMode = newMode === 'set' ? 'set' : 'leaf';
    const isSet = state.calcMode === 'set';
    highlightActiveTab(document.getElementById('btnModeLeaf'), !isSet);
    highlightActiveTab(document.getElementById('btnModeSet'), isSet);
    const pogPanel = document.getElementById('pogonazhPanel');
    if (pogPanel) pogPanel.classList.toggle('hidden', !isSet);
    updateBoxQtyVisibility();
    recalculate();
  }

  function normalizePogonazhCatalog() {
    if (!DB || !Array.isArray(DB.pogonazh)) return;
    const hasStd70 = DB.pogonazh.some(p => /наличник.*70\*2150/i.test(p.name) && /телескоп/i.test(p.name));
    if (state.factory === 'weststyle' && !hasStd70) {
      DB.pogonazh.unshift({
        id: 'pog_std_tel_70_2150',
        category: 'casing',
        name: 'Наличник телескопический 10*70*2150 мм (стандарт)',
        prices: { type1: 360, type2: 475, type3: 570, enamel: 980, enamel_alt: 1080, enamel_ton: 930 }
      });
    }
    if (state.factory === 'weststyle') {
      // Exact RE pogonazh prices from WestStyle price list (per 1 stick; boxQty defaults to 2.5)
      if (!DB.pogonazh.some(p => p.id === 'box_re70_2070')) {
        DB.pogonazh.push(
          {
            id: 'box_re70_2070',
            category: 'box',
            name: 'Коробка мдф телескоп RE (70*31*2070 мм)',
            prices: { type1: 540, type2: 648, type3: 810, enamel: null, grunt: 540 }
          },
          {
            id: 'box_re100_2070',
            category: 'box',
            name: 'Коробка мдф телескоп RE (100*31*2070 мм)',
            prices: { type1: 721, type2: 865, type3: 1082, enamel: null, grunt: 721 }
          },
          {
            id: 'cas_re70_2150',
            category: 'casing',
            name: 'Наличник мдф телескоп RE (70*8*25*2150 мм)',
            prices: { type1: 282, type2: 338, type3: 423, enamel: null, grunt: 282 }
          },
          {
            id: 'cas_re100_2150',
            category: 'casing',
            name: 'Наличник мдф телескоп RE (100*8*25*2150 мм)',
            prices: { type1: 673, type2: 808, type3: 1009, enamel: null, grunt: 673 }
          },
          {
            id: 'ext_re90_2070',
            category: 'extension',
            name: 'Добор мдф телескоп RE (90*10*2070 мм)',
            prices: { type1: 297, type2: 357, type3: 446, enamel: null, grunt: 297 }
          },
          {
            id: 'ext_re130_2070',
            category: 'extension',
            name: 'Добор мдф телескоп RE (130*10*2070 мм)',
            prices: { type1: 330, type2: 396, type3: 495, enamel: null, grunt: 330 }
          },
          {
            id: 'ext_re170_2070',
            category: 'extension',
            name: 'Добор мдф телескоп RE (170*10*2070 мм)',
            prices: { type1: 389, type2: 467, type3: 583, enamel: null, grunt: 389 }
          }
        );
      }

      // Replace generic stub Invisible Box / EVO entries with exact priced hidden boxes from WestStyle price list
      if (!DB.pogonazh.some(p => p.id === 'ws_hid_891_std')) {
        DB.pogonazh = DB.pogonazh.filter(p => {
          const low = String(p.name || '').toLowerCase().trim();
          return low !== 'короб invisible box' && low !== 'короб invisible evo';
        });
        WESTSTYLE_HIDDEN_BOXES.forEach(hb => DB.pogonazh.push({ ...hb }));
      }
    }

    const cleaned = [];
    const seenNames = new Set();

    DB.pogonazh.forEach(item => {
      const nm = String(item.name || '').trim();
      const low = nm.toLowerCase();
      if (
        low.startsWith('опция ') ||
        low.startsWith('при заказе ') ||
        low === 'ширина наличника' ||
        low === 'изделия' ||
        low.startsWith('введите ') ||
        low.startsWith('от 1 ') ||
        low.startsWith('цена прайса') ||
        low.includes('замковый')
      ) return;

      const validPrices = Object.values(item.prices || {}).filter(v => typeof v === 'number' && v >= 100);
      if (validPrices.length === 0) return;

      let cat = item.category;
      if (low.includes('наличник')) cat = 'casing';
      else if (low.includes('короб')) cat = 'box';
      else if (low.includes('добор')) cat = 'extension';

      const normKeyName = low.replace(/\s*\([^\)]*\)/g, '').replace(/\s*мм$/g, '').trim();
      if (seenNames.has(cat + ':' + normKeyName)) return;
      seenNames.add(cat + ':' + normKeyName);
      cleaned.push({ ...item, category: cat });
    });

    cleaned.sort((a, b) => {
      if (a.category === 'casing' && b.category === 'casing') {
        const rank = (x) => {
          const s = x.name.toLowerCase();
          if (s.includes('10*70*2150')) return 1;
          if (s.includes('10*80*2200')) return 2;
          if (s.includes('плоский 8*70*2150')) return 3;
          if (s.includes('телескоп')) return 4;
          return 5;
        };
        return rank(a) - rank(b);
      }
      if (a.category === 'box' && b.category === 'box') {
        const rankB = (x) => {
          const s = x.name.toLowerCase();
          if (s.includes('телескоп ns 2100 (комплект 2,5')) return 1;
          if (s.includes('телескопический ns 36*75*2100')) return 2;
          if (s.includes('телескоп')) return 3;
          return 4;
        };
        return rankB(a) - rankB(b);
      }
      return 0;
    });

    DB.pogonazh = cleaned;
  }

  function isPogonazhAllowedForCurrentColor(item) {
    if (state.factory !== 'doorline') return true;
    if (!item || !Array.isArray(item.allowed_colors) || item.allowed_colors.length === 0) return true;
    const filmNorm = String(state.doorlineFilmName || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
    if (!filmNorm) return true;
    return item.allowed_colors.some(c => String(c).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim() === filmNorm);
  }

  function isBoxCompatibleWithModelAndHeight(boxItem, col, model, h) {
    if (!boxItem || state.factory !== 'weststyle') return true;
    const name = String(boxItem.name || '').toLowerCase();
    const colName = String(col?.name || '').toLowerCase();
    const mCode = String(model?.code || '').toLowerCase().trim();
    const mTitle = (mCode + ' ' + String(model?.full_title || '')).toLowerCase();

    const isHiddenModel = colName.includes('inferrable') || mCode === 'in9' || mCode.startsWith('ifl') || mTitle.includes('скрыт');
    const isIndustrial = colName === 'industrial' || (mCode.startsWith('in') && !isHiddenModel);
    const isReverseModel = Boolean(state.reverseMode) || mTitle.includes('реверс') || mTitle.includes('reverse');
    const supportsHidden = isHiddenModel || isIndustrial || isReverseSupported(col, model);

    const isInvisibleBox = name.includes('invisible') || name.includes('secret 42');
    const isSecret42 = name.includes('secret 42');
    const isBoxIn = /короб\s*in\b|коробка\s*in\b/.test(name);
    const isCoplanarInd = name.includes('компланарн') && name.includes('industrial');
    const isReverseBox = name.includes('reverse') || name.includes('реверс');
    const isBoxRE = /короб.*\bre\b/.test(name);

    const matchesHiddenHeight = () => {
      const m = name.match(/до\s*(2000|2350|2500|2750|3000)/);
      if (!m) return true;
      const needTier = h <= 2000 ? 2000 : (h <= 2350 ? 2350 : (h <= 2500 ? 2500 : (h <= 2750 ? 2750 : 3000)));
      return Number(m[1]) === needTier;
    };

    const matchesHeight = () => {
      if (isInvisibleBox) return matchesHiddenHeight();
      if (isBoxRE) return h <= 2070;
      const heightMatches = name.match(/\b(2100|2400|2750|3000)\b/g);
      if (!heightMatches || heightMatches.length === 0) return true;
      const needH = h > 2750 ? '3000' : (h > 2400 ? '2750' : (h > 2100 ? '2400' : '2100'));
      const dims = name.match(/(\d+)\s*[*x×]\s*(\d+)\s*[*x×*]*\s*(\d*)/);
      const itemH = dims ? dims[3] : heightMatches[heightMatches.length - 1];
      if (itemH && ['2100', '2400', '2750', '3000'].includes(itemH) && itemH !== needH) {
        return false;
      }
      return true;
    };

    if (isHiddenModel) {
      if (isReverseModel) {
        return (isInvisibleBox && isReverseBox && !isSecret42) && matchesHeight();
      }
      return ((isInvisibleBox && !isReverseBox) || isBoxIn) && matchesHeight();
    }
    if (isReverseModel) {
      if (!isReverseBox) return false;
      if (isSecret42 && !isIndustrial) return false;
      if (isInvisibleBox && !supportsHidden) return false;
      return matchesHeight();
    }
    if (isIndustrial) {
      return (isCoplanarInd || isBoxIn || isBoxRE || (isInvisibleBox && !isReverseBox)) && matchesHeight();
    }

    // Other collections: allow Telescop NS, RE 70/100, Coplanar 38, and Hidden boxes if collection supports hidden mounting
    if (isBoxIn || isCoplanarInd || isReverseBox) {
      return false;
    }
    if (isInvisibleBox) {
      return supportsHidden && !isSecret42 && matchesHeight();
    }
    return matchesHeight();
  }

  function isCasingCompatibleWithHeight(casItem, h) {
    if (!casItem) return true;
    const name = String(casItem.name || '').toLowerCase();
    const lenMatches = name.match(/\b(2070|2150|2185|2200|2400|2500|2750|2800|3000)\b/g);
    if (!lenMatches || lenMatches.length === 0) return true;
    const itemLen = Math.max(...lenMatches.map(Number));
    if (h <= 2000) return itemLen >= 2070 && itemLen <= 2200;
    if (h <= 2300) return itemLen >= 2400 && itemLen <= 2500;
    if (h <= 2600) return itemLen >= 2750 && itemLen <= 2800;
    return itemLen >= 3000;
  }

  function isExtensionCompatibleWithHeight(extItem, h) {
    if (!extItem) return true;
    const name = String(extItem.name || '').toLowerCase();
    if (name.includes('кв.м') || name.includes('м²')) return true;
    const lenMatches = name.match(/\b(2070|2100|2150|2200|2400|2500|2750|2800|3000)\b/g);
    if (!lenMatches || lenMatches.length === 0) return true;
    const itemLen = Math.max(...lenMatches.map(Number));
    if (h <= 2000) return itemLen >= 2070 && itemLen <= 2200;
    if (h <= 2300) return itemLen >= 2400 && itemLen <= 2500;
    if (h <= 2700) return itemLen >= 2750 && itemLen <= 2800;
    return itemLen >= 3000;
  }

  function ensureCoplanarSecondCasingUi() {
    const casSel = document.getElementById('casingSelect');
    if (!casSel) return null;
    let wrap = document.getElementById('coplanarSecondCasingBox');
    if (wrap) return wrap;

    const firstRow = casSel.closest('.field-row, .grid-2, div') || casSel.parentElement;
    wrap = document.createElement('div');
    wrap.id = 'coplanarSecondCasingBox';
    wrap.className = 'hidden';
    wrap.style.cssText = 'margin-top:10px;padding:10px;border-radius:10px;border:1px dashed #3b82f6;background:rgba(59,130,246,0.06);';
    wrap.innerHTML = `
      <div class="field-label" style="margin-bottom:6px;color:#93c5fd;">Вторая сторона компланарного короба (обычный наличник)</div>
      <div class="grid-2">
        <div class="field-row">
          <label class="field-label">Наличник (обычный)</label>
          <select id="coplanarStdCasingSelect" class="select-control"></select>
        </div>
        <div class="field-row">
          <label class="field-label">Кол-во наличников, шт.</label>
          <input type="number" id="coplanarStdCasingQty" class="input-control" step="0.5" min="0" max="20" value="5" />
        </div>
      </div>
    `;
    if (firstRow && firstRow.parentNode) {
      firstRow.parentNode.insertBefore(wrap, firstRow.nextSibling);
    } else if (casSel.parentNode) {
      casSel.parentNode.appendChild(wrap);
    }

    document.getElementById('coplanarStdCasingSelect')?.addEventListener('change', recalculate);
    document.getElementById('coplanarStdCasingQty')?.addEventListener('input', recalculate);
    document.getElementById('coplanarStdCasingQty')?.addEventListener('change', recalculate);
    return wrap;
  }

  function populateCasingsForSelectedBox() {
    const boxSel = document.getElementById('boxSelect');
    const casSel = document.getElementById('casingSelect');
    if (!casSel) return;

    const h = Number(document.getElementById('heightInput')?.value) || 2000;
    const selectedBoxText = (boxSel?.selectedOptions?.[0]?.textContent || '').toLowerCase();
    const isCoplanarBox = selectedBoxText.includes('компланарн');
    const prevCasId = casSel.value;

    let allCasings = (DB.pogonazh || []).filter(item => {
      if (item.category !== 'casing') return false;
      if (!isPogonazhAllowedForCurrentColor(item)) return false;
      if (!isCasingCompatibleWithHeight(item, h)) return false;
      return true;
    });
    if (allCasings.length === 0) {
      allCasings = (DB.pogonazh || []).filter(item => item.category === 'casing' && isPogonazhAllowedForCurrentColor(item));
    }

    const coplanarCasings = allCasings.filter(c => c.name.toLowerCase().includes('компланарн'));
    const standardCasings = allCasings.filter(c => !c.name.toLowerCase().includes('компланарн'));

    const primaryList = isCoplanarBox && coplanarCasings.length > 0 ? coplanarCasings : (standardCasings.length > 0 ? standardCasings : allCasings);
    casSel.innerHTML = '';
    primaryList.forEach(item => {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = item.name;
      casSel.appendChild(opt);
    });

    if (prevCasId && primaryList.some(c => c.id === prevCasId)) casSel.value = prevCasId;
    else if (primaryList[0]) casSel.value = primaryList[0].id;

    const secWrap = ensureCoplanarSecondCasingUi();
    const secSel = document.getElementById('coplanarStdCasingSelect');
    if (secWrap && secSel) {
      const showSecond = isCoplanarBox && standardCasings.length > 0;
      secWrap.classList.toggle('hidden', !showSecond);
      if (showSecond) {
        const prevSec = secSel.value;
        secSel.innerHTML = '';
        standardCasings.forEach(item => {
          const opt = document.createElement('option');
          opt.value = item.id;
          opt.textContent = item.name;
          secSel.appendChild(opt);
        });
        if (prevSec && standardCasings.some(c => c.id === prevSec)) secSel.value = prevSec;
        else if (standardCasings[0]) secSel.value = standardCasings[0].id;
      }
    }
  }

  function refreshPogonazhSelects() {
    const boxSel = document.getElementById('boxSelect');
    const casSel = document.getElementById('casingSelect');
    const extSel = document.getElementById('extSelect');
    if (!boxSel || !casSel || !extSel) return;

    const col = getCurrentCollection();
    const model = getCurrentModel();
    const h = Number(document.getElementById('heightInput')?.value) || 2000;

    const prevBoxId = boxSel.value;
    const prevExtId = extSel.value;

    boxSel.innerHTML = '';
    extSel.innerHTML = '';

    const boxes = [];
    const exts = [];
    const allAllowedBoxes = (DB.pogonazh || []).filter(item => item.category === 'box' && isPogonazhAllowedForCurrentColor(item));
    let filteredBoxes = allAllowedBoxes.filter(item => isBoxCompatibleWithModelAndHeight(item, col, model, h));
    if (filteredBoxes.length === 0) filteredBoxes = allAllowedBoxes;

    const allAllowedExts = (DB.pogonazh || []).filter(item => item.category === 'extension' && isPogonazhAllowedForCurrentColor(item));
    let filteredExts = allAllowedExts.filter(item => isExtensionCompatibleWithHeight(item, h));
    if (filteredExts.length === 0) filteredExts = allAllowedExts;

    filteredBoxes.forEach(item => {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = item.name;
      boxSel.appendChild(opt);
      boxes.push(item);
    });

    filteredExts.forEach(item => {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = item.name;
      extSel.appendChild(opt);
      exts.push(item);
    });

    if (prevBoxId && boxes.some(b => b.id === prevBoxId)) boxSel.value = prevBoxId;
    else if (boxes[0]) boxSel.value = boxes[0].id;

    if (prevExtId && exts.some(e => e.id === prevExtId)) extSel.value = prevExtId;
    else if (exts[0]) extSel.value = exts[0].id;

    autoSelectMatchingBox();
    populateCasingsForSelectedBox();
    updateBoxQtyVisibility();
  }

  function autoSelectMatchingBox() {
    const boxSel = document.getElementById('boxSelect');
    if (!boxSel || boxSel.options.length === 0) return;

    const col = getCurrentCollection();
    const model = getCurrentModel();
    const colName = (col?.name || '').toLowerCase();
    const mCode = (model?.code || '').toLowerCase().trim();
    const mTitle = (mCode + ' ' + (model?.full_title || '')).toLowerCase();
    const h = Number(document.getElementById('heightInput')?.value) || 2000;
    const opts = Array.from(boxSel.options);

    if (state.factory === 'doorline') {
      let targetBoxId = '';
      if (colName.includes('скрыт')) {
        if (mTitle.includes('золот')) targetBoxId = 'dl_sk_box_21';
        else if (mTitle.includes('черн') || mTitle.includes('чёрн')) targetBoxId = 'dl_sk_box_20';
        else targetBoxId = 'dl_sk_box_19';
      } else {
        targetBoxId = h > 2000 ? 'dl_pog_pvh_16' : 'dl_pog_pvh_15';
      }
      if (targetBoxId && opts.some(o => o.value === targetBoxId)) {
        boxSel.value = targetBoxId;
      }
      return;
    }

    const heightTag = h > 2750 ? '3000' : (h > 2400 ? '2750' : (h > 2100 ? '2400' : '2100'));
    const pickOpt = (preds) => {
      for (const pred of preds) {
        const hit = opts.find(o => pred(o.textContent.toLowerCase()));
        if (hit) return hit.value;
      }
      return '';
    };

    let targetId = '';
    if (colName.includes('inferrable') || mCode === 'in9' || mCode.startsWith('ifl') || mTitle.includes('скрыт')) {
      targetId = pickOpt([
        s => s.includes('комплект') && s.includes('короб in') && s.includes(heightTag),
        s => s.includes('комплект') && s.includes('короб in'),
        s => s.includes('invisible')
      ]);
    } else if (state.reverseMode || mTitle.includes('реверс') || mTitle.includes('reverse')) {
      targetId = pickOpt([
        s => (s.includes('reverse') || s.includes('реверс')) && s.includes(heightTag),
        s => s.includes('reverse') || s.includes('реверс'),
        s => s.includes('компланарн')
      ]);
    } else if (colName === 'industrial' || (mCode.startsWith('in') && !mCode.startsWith('ifl'))) {
      targetId = pickOpt([
        s => s.includes('компланарн') && s.includes('industrial'),
        s => s.includes('комплект') && s.includes('компланарн') && s.includes(heightTag),
        s => s.includes('компланарн')
      ]);
    } else if (mTitle.includes('реверс') || mTitle.includes('reverse')) {
      targetId = pickOpt([
        s => s.includes('reverse') || s.includes('реверс'),
        s => s.includes('компланарн')
      ]);
    } else if (colName === 'relish' || colName === 'neorelish' || mCode.startsWith('re')) {
      targetId = pickOpt([
        s => s.includes('комплект') && /\bre\b/.test(s) && s.includes(heightTag),
        s => s.includes('комплект') && /\bre\b/.test(s),
        s => /\bre\b/.test(s)
      ]);
    } else {
      targetId = pickOpt([
        s => s.includes('комплект') && s.includes('телескоп ns') && s.includes(heightTag),
        s => s.includes('комплект') && s.includes('телескоп ns'),
        s => s.includes('телескоп ns') && s.includes(heightTag)
      ]);
    }

    if (targetId) {
      boxSel.value = targetId;
    }
  }

  function renderDoorlineMultiHardware() {
    const dlWrap = document.getElementById('doorlineMultiHwWrap');
    const hwWrap = document.getElementById('hardwareFieldWrap');
    const groupsEl = document.getElementById('doorlineMultiHwGroups');
    const isDl = state.factory === 'doorline';

    if (hwWrap) hwWrap.classList.toggle('hidden', isDl);
    if (dlWrap) dlWrap.classList.toggle('hidden', !isDl);
    if (!isDl || !groupsEl) return;

    const selectedSet = new Set(state.doorlineSelectedHwIds || []);
    const allHw = (DB.hardware || []).filter(hw => {
      // Exclude edge items already handled by edgeSelect
      const low = String(hw.label || '').toLowerCase();
      return !low.startsWith('кромка ');
    });

    const groups = [
      { title: 'Замок, завертка, ключ, ригель', items: [] },
      { title: 'Скрытые петли (врезка + петля)', items: [] },
      { title: 'Доп. услуги (автопорог, шумоизоляция, усиление)', items: [] }
    ];

    allHw.forEach(hw => {
      const low = String(hw.label || '').toLowerCase();
      if (low.includes('петл')) groups[1].items.push(hw);
      else if (low.includes('замок') || low.includes('замка') || low.includes('завертк') || low.includes('ключ') || low.includes('ригел') || low.includes('защелк')) groups[0].items.push(hw);
      else groups[2].items.push(hw);
    });

    groupsEl.innerHTML = '';
    groups.forEach(g => {
      if (!g.items.length) return;
      const titleEl = document.createElement('div');
      titleEl.className = 'dl-hw-group-title';
      titleEl.textContent = g.title;
      groupsEl.appendChild(titleEl);

      const listEl = document.createElement('div');
      listEl.className = 'dl-hw-list';

      g.items.forEach(hw => {
        const isChk = selectedSet.has(hw.id);
        const codeTag = DOORLINE_HW_CODES[hw.id] || '';
        const lbl = document.createElement('label');
        lbl.className = 'dl-hw-item' + (isChk ? ' checked' : '');
        lbl.innerHTML = `
          <input type="checkbox" value="${hw.id}" ${isChk ? 'checked' : ''} />
          <span>${codeTag ? `<span class="dl-hw-code-badge">${codeTag}</span>` : ''}${stripHandlesText(hw.label)} <strong style="color:#6ee7b7;">+${fmtRub(hw.price)}</strong></span>
        `;
        const inp = lbl.querySelector('input');
        inp.addEventListener('change', () => {
          if (inp.checked) {
            if (!state.doorlineSelectedHwIds.includes(hw.id)) state.doorlineSelectedHwIds.push(hw.id);
          } else {
            state.doorlineSelectedHwIds = state.doorlineSelectedHwIds.filter(id => id !== hw.id);
          }
          lbl.classList.toggle('checked', inp.checked);
          recalculate();
        });
        listEl.appendChild(lbl);
      });

      groupsEl.appendChild(listEl);
    });
  }

  function updateOpeningSizeHint(effW, effH) {
    const el = document.getElementById('openingSizeHint');
    if (!el) return;

    const col = getCurrentCollection();
    const colLow = String(col?.name || '').toLowerCase();
    const boxText = (document.getElementById('boxSelect')?.selectedOptions?.[0]?.textContent || '').toLowerCase();

    const isHidden = colLow.includes('скрыт') || colLow.includes('inferrable') || boxText.includes('invisible') || boxText.includes('secret') || boxText.includes('алюминиев');
    const isCoplanarOrRev = state.reverseMode || boxText.includes('компланар') || boxText.includes('reverse') || boxText.includes('реверс');

    let wMin, wMax, hMin, hMax, kindLabel;
    if (isHidden) {
      wMin = effW + 90; wMax = effW + 100;
      hMin = effH + 55; hMax = effH + 65;
      kindLabel = 'скрытый короб';
    } else if (isCoplanarOrRev) {
      wMin = effW + 90; wMax = effW + 110;
      hMin = effH + 70; hMax = effH + 90;
      kindLabel = state.reverseMode ? 'компланарный короб / реверс' : 'компланарный короб';
    } else {
      wMin = effW + 80; wMax = effW + 100;
      hMin = effH + 60; hMax = effH + 80;
      kindLabel = 'телескопический короб';
    }

    el.innerHTML = `<strong>Рекомендуемый проём (${kindLabel}):</strong> ширина <strong>${wMin}–${wMax} мм</strong> × высота <strong>${hMin}–${hMax} мм</strong> от чистового пола`;
  }

  function populatePogonazhAndHardware() {
    normalizePogonazhCatalog();
    refreshPogonazhSelects();

    const hwSel = document.getElementById('hardwareSelect');
    if (hwSel) {
      hwSel.innerHTML = '<option value="">— Без врезки и фурнитуры —</option>';
      (DB.hardware || []).forEach(hw => {
        const opt = document.createElement('option');
        opt.value = hw.id;
        opt.textContent = `${stripHandlesText(hw.label)} (+${fmtRub(hw.price)})`;
        hwSel.appendChild(opt);
      });
    }
    renderDoorlineMultiHardware();
  }

  function isBoxKit(item) {
    return Boolean(item && item.name && item.name.toLowerCase().includes('комплект'));
  }

  function updateBoxQtyVisibility() {
    const boxSel = document.getElementById('boxSelect');
    const qtyWrap = document.getElementById('boxQtyWrap');
    const qtyInput = document.getElementById('boxQty');
    if (!boxSel || !qtyWrap || !qtyInput) return;

    const item = (DB.pogonazh || []).find(p => p.id === boxSel.value);
    if (isBoxKit(item)) {
      qtyWrap.classList.add('hidden');
      qtyInput.value = '1';
    } else {
      qtyWrap.classList.remove('hidden');
      if (!qtyInput.value || Number(qtyInput.value) <= 0) qtyInput.value = '2.5';
    }
  }

  function modelHasGlazing(model) {
    if (!model || !Array.isArray(model.variants)) return false;
    if (model.variants.length > 1) return true;
    const txt = (model.variants[0]?.full_name || '').toLowerCase();
    return ['ст.', 'ст ', 'ст№', 'стекл', 'сатинат', 'зеркал', 'lacobel', 'matelac', 'триплекс', 'фацет', 'сияние', 'кризет', 'витраж', 'прозрачн', 'бронз', 'графит', 'уф'].some(k => txt.includes(k));
  }

  function renderCollectionsBar() {
    const bar = document.getElementById('collectionsBar');
    if (!bar) return;
    bar.innerHTML = '';
    DB.collections.forEach((col, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'col-pill' + (idx === state.collectionIdx ? ' active' : '');
      btn.textContent = col.name;
      btn.addEventListener('click', () => selectCollection(idx, null));
      bar.appendChild(btn);
    });
  }

  function selectCollection(colIdx, preferredModelId = null) {
    state.collectionIdx = colIdx;
    const col = DB.collections[colIdx] || DB.collections[0];
    renderCollectionsBar();

    const chips = document.getElementById('modelChips');
    if (chips) chips.innerHTML = '';

    const targetModel = (preferredModelId && col.models.find(m => m.id === preferredModelId)) || col.models[0];
    state.modelId = targetModel ? targetModel.id : null;
    state.variantIdx = 0;
    state.glassSubIdx = 0;

    if (chips) {
      col.models.forEach(m => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'model-chip' + (m.id === state.modelId ? ' active' : '');
        btn.textContent = m.code;
        btn.addEventListener('click', () => {
          state.modelId = m.id;
          state.variantIdx = 0;
          state.glassSubIdx = 0;
          selectCollection(colIdx, m.id);
        });
        chips.appendChild(btn);
      });
    }

    syncReverseButtonUi();
    refreshPogonazhSelects();
    syncThicknessForFactoryAndBox();
    syncEdgeFieldVisibility(col);
    renderModelDetails();
    syncSmartThresholdState();
    recalculate();
  }

  let DEFAULT_WESTSTYLE_EDGE_HTML = null;

  const DOORLINE_ABS_COLORS = [
    { key: 'abs_white', label: 'АБС Белая', colorCode: '32', prices: { '2': 0, '4': 0 } },
    { key: 'abs_chrome', label: 'АБС Хром', colorCode: '', prices: { '2': 0, '4': 0 } },
    { key: 'abs_black', label: 'АБС Чёрная', colorCode: '8', prices: { '2': 0, '4': 0 } },
    { key: 'abs_beige', label: 'АБС Бежевая / Капучино', colorCode: '40', prices: { '2': 0, '4': 0 } },
    { key: 'abs_emerald', label: 'АБС Изумруд', colorCode: '', prices: { '2': 0, '4': 0 } },
    { key: 'abs_sage', label: 'АБС Шалфей', colorCode: '', prices: { '2': 0, '4': 0 } }
  ];

  const DOORLINE_ALU_COLORS = [
    { key: 'alu_chrome', label: 'Алюминий Хром', colorCode: '', prices: { '2': 0, '3': 500, '4': 750 } },
    { key: 'alu_black', label: 'Алюминий Чёрная', colorCode: '8', prices: { '2': 500, '3': 750, '4': 1000 } },
    { key: 'alu_bronze', label: 'Алюминий Бронза', colorCode: '9', prices: { '2': 750, '3': 1250, '4': 1750 } },
    { key: 'alu_gold', label: 'Алюминий Золото', colorCode: '22', prices: { '2': 750, '3': 1250, '4': 1750 } },
    { key: 'alu_champagne', label: 'Алюминий Шампань', colorCode: '24', prices: { '2': 750, '3': 1250, '4': 1750 } }
  ];

  function getDoorlineEdgeMeta(edgeKey) {
    const abs = DOORLINE_ABS_COLORS.find(x => x.key === edgeKey);
    if (abs) return { kind: 'abs', ...abs };
    const alu = DOORLINE_ALU_COLORS.find(x => x.key === edgeKey);
    if (alu) return { kind: 'alu', ...alu };
    return null;
  }

  function getDoorlineEdgePriceAndCode(edgeKey, sides) {
    const meta = getDoorlineEdgeMeta(edgeKey);
    if (!meta) return { price: 0, codes: [], seriesAdd: '', label: 'без кромки' };

    const effSides = (meta.kind === 'abs' && sides === '3') ? '4' : (sides || '2');
    const price = Number(meta.prices?.[effSides]) || 0;
    const codes = [];
    if (effSides === '3') codes.push('6(3)');
    else if (effSides === '4') codes.push('6');
    if (meta.colorCode) codes.push(meta.colorCode);

    const seriesAdd = meta.kind === 'abs' ? '400' : '500';
    const sidesTxt = effSides === '4' ? '4 стороны' : (effSides === '3' ? '3 стороны' : '2 стороны');
    return {
      price,
      codes,
      seriesAdd,
      effSides,
      label: `${meta.label}, ${sidesTxt}${price > 0 ? ' (+' + fmtRub(price) + ')' : ''}`
    };
  }

  function ensureDoorlineEdgeSidesUi() {
    const edgeWrap = document.getElementById('edgeFieldWrap');
    if (!edgeWrap) return null;
    let sidesWrap = document.getElementById('dlEdgeSidesWrap');
    if (sidesWrap) return sidesWrap;

    sidesWrap = document.createElement('div');
    sidesWrap.id = 'dlEdgeSidesWrap';
    sidesWrap.className = 'dl-edge-sides-wrap hidden';
    sidesWrap.innerHTML = `
      <label class="field-label" style="margin:0;">Стороны кромки</label>
      <div class="dl-edge-sides-btns">
        <button type="button" class="dl-side-btn" data-sides="2">2 стороны</button>
        <button type="button" class="dl-side-btn" data-sides="3">3 стороны</button>
        <button type="button" class="dl-side-btn" data-sides="4">4 стороны</button>
      </div>
    `;
    edgeWrap.appendChild(sidesWrap);

    sidesWrap.querySelectorAll('.dl-side-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.doorlineEdgeSides = btn.dataset.sides;
        updateDoorlineEdgeSidesUi();
        recalculate();
      });
    });
    return sidesWrap;
  }

  function updateDoorlineEdgeSidesUi() {
    const sidesWrap = ensureDoorlineEdgeSidesUi();
    if (!sidesWrap) return;
    if (state.factory !== 'doorline') {
      sidesWrap.classList.add('hidden');
      return;
    }
    const edgeSel = document.getElementById('edgeSelect');
    const meta = getDoorlineEdgeMeta(edgeSel?.value);
    if (!meta) {
      sidesWrap.classList.add('hidden');
      return;
    }

    sidesWrap.classList.remove('hidden');
    if (meta.kind === 'abs' && state.doorlineEdgeSides === '3') {
      state.doorlineEdgeSides = '4';
    }

    sidesWrap.querySelectorAll('.dl-side-btn').forEach(btn => {
      const s = btn.dataset.sides;
      const isHidden = (meta.kind === 'abs' && s === '3');
      btn.classList.toggle('hidden', isHidden);
      btn.classList.toggle('active', s === state.doorlineEdgeSides);
      const pr = Number(meta.prices?.[s]) || 0;
      const baseLbl = s === '2' ? '2 стороны' : (s === '3' ? '3 стороны' : '4 стороны');
      btn.textContent = pr > 0 ? `${baseLbl} (+${fmtRub(pr)})` : baseLbl;
    });
  }

  function populateCustomEdgeSelect(edgeSel, modeKey, items) {
    if (edgeSel.dataset.edgeModeKey === modeKey) return;
    const prev = edgeSel.value;
    edgeSel.innerHTML = '';
    items.forEach(item => {
      const opt = document.createElement('option');
      opt.value = item.value;
      opt.textContent = item.label;
      edgeSel.appendChild(opt);
    });
    edgeSel.dataset.edgeModeKey = modeKey;
    if (prev && items.some(i => i.value === prev)) edgeSel.value = prev;
    else if (items[0]) edgeSel.value = items[0].value;
  }

  function syncEdgeFieldVisibility(col) {
    const edgeWrap = document.getElementById('edgeFieldWrap');
    const edgeSel = document.getElementById('edgeSelect');
    if (!edgeWrap || !edgeSel) return;

    if (DEFAULT_WESTSTYLE_EDGE_HTML === null) {
      DEFAULT_WESTSTYLE_EDGE_HTML = edgeSel.innerHTML;
    }

    if (state.factory === 'doorline') {
      const colName = (col?.name || '').toLowerCase();
      edgeWrap.classList.remove('hidden');
      if (colName.includes('авс') || colName.includes('abs') || colName.includes('400')) {
        const items = DOORLINE_ABS_COLORS.map(c => ({ value: c.key, label: c.label }));
        populateCustomEdgeSelect(edgeSel, 'dl_abs_v2', items);
      } else if (colName.includes('модерн') || colName.includes('500') || colName.includes('скрыт')) {
        const items = DOORLINE_ALU_COLORS.map(c => ({ value: c.key, label: c.label }));
        populateCustomEdgeSelect(edgeSel, 'dl_alu_v2', items);
      } else {
        const items = [
          { value: 'none', label: 'Без кромки (стандарт, 0 ₽)' },
          ...DOORLINE_ABS_COLORS.map(c => ({ value: c.key, label: `${c.label} (серия 400)` })),
          ...DOORLINE_ALU_COLORS.map(c => ({ value: c.key, label: `${c.label} (серия 500)` }))
        ];
        populateCustomEdgeSelect(edgeSel, 'dl_all_v2', items);
      }
      state.edgeMode = edgeSel.value;
      updateDoorlineEdgeSidesUi();
      return;
    }

    const sidesWrap = document.getElementById('dlEdgeSidesWrap');
    if (sidesWrap) sidesWrap.classList.add('hidden');

    if (edgeSel.dataset.edgeModeKey && edgeSel.dataset.edgeModeKey !== 'weststyle') {
      edgeSel.innerHTML = DEFAULT_WESTSTYLE_EDGE_HTML;
      edgeSel.dataset.edgeModeKey = 'weststyle';
      edgeSel.value = 'base';
    }

    const tMode = document.getElementById('thicknessSelect')?.value || 'base';
    const hasEdge = (col?.has_default_edge !== false) || (tMode !== 'base');

    edgeWrap.classList.toggle('hidden', !hasEdge);
    if (!hasEdge) {
      state.edgeMode = 'none';
      edgeSel.value = 'none';
    } else if (state.edgeMode === 'none' || !edgeSel.value) {
      state.edgeMode = 'base';
      edgeSel.value = 'base';
    }
  }

  function getCurrentCollection() {
    return DB.collections[state.collectionIdx] || DB.collections[0];
  }

  function getCurrentModel() {
    const col = getCurrentCollection();
    return col.models.find(m => m.id === state.modelId) || col.models[0];
  }

  function expandModelRanges(text) {
    let s = String(text || '').toLowerCase().replace(/ё/g, 'е');
    s = s.replace(/([a-zа-я]+\s*)(\d+)\s*[-–]\s*(\d+)/gi, (full, prefix, startStr, endStr) => {
      const p = prefix.replace(/\s+/g, '');
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);
      if (isNaN(start) || isNaN(end) || end < start || end - start > 100) return full;
      const list = [];
      for (let i = start; i <= end; i++) list.push(p + i);
      return list.join(', ');
    });
    return s;
  }

  function isCoatingAllowedForModel(coating, col, model) {
    const rule = coating.rules?.[col.name];
    if (!rule) return { allowed: true, reason: 'Доступно по прайсу' };
    if (!rule.available) return { allowed: false, reason: 'Не изготавливается для ' + col.name };
    const note = (rule.note || '').trim();
    if (!note) return { allowed: true, reason: 'Доступно для ' + col.name };

    const codeNorm = model.code.toLowerCase().replace(/\s+/g, '');
    const codeSpace = model.code.toLowerCase();

    const onlyMatch = note.match(/только\s+([^\)]+)/i);
    if (onlyMatch) {
      const expanded = expandModelRanges(onlyMatch[1]);
      const tokens = expanded.split(/[,;\/]+/).map(t => t.replace(/\s+/g, '').trim()).filter(Boolean);
      if (!tokens.includes(codeNorm) && !expanded.includes(codeSpace)) {
        return { allowed: false, reason: 'Только для: ' + onlyMatch[1] };
      }
    }

    const exceptMatch = note.match(/кроме\s+([^\)]+)/i);
    if (exceptMatch) {
      const expanded = expandModelRanges(exceptMatch[1]);
      const tokens = expanded.split(/[,;\/]+/).map(t => t.replace(/\s+/g, '').trim()).filter(Boolean);
      if (tokens.includes(codeNorm) || (codeSpace.length > 2 && expanded.includes(codeSpace))) {
        return { allowed: false, reason: 'Ограничение: ' + note };
      }
    }

    return { allowed: true, reason: 'Доступно (' + note + ')' };
  }

  function renderGlassSubOptionsUi(model) {
    const varCard = document.getElementById('variantCard');
    const varSel = document.getElementById('variantSelect');
    if (!varCard) return;

    let wrap = document.getElementById('glassSubOptionWrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'glassSubOptionWrap';
      wrap.className = 'glass-sub-wrap hidden';
      wrap.innerHTML = `
        <label class="field-label" style="margin-bottom:2px;display:block;">Конкретное стекло в группе</label>
        <div id="glassSubOptionGrid" class="glass-sub-grid"></div>
      `;
      if (varSel && varSel.parentNode) {
        varSel.parentNode.insertBefore(wrap, varSel.nextSibling);
      } else {
        varCard.appendChild(wrap);
      }
    }

    const grid = document.getElementById('glassSubOptionGrid');
    const vObj = getSelectedVariantObj(model);
    const subs = (state.factory === 'weststyle' && vObj) ? extractGlassSubOptions(vObj.full_name || '') : [];

    if (!subs.length) {
      wrap.classList.add('hidden');
      if (grid) grid.innerHTML = '';
      return;
    }

    if (state.glassSubIdx < 0 || state.glassSubIdx >= subs.length) {
      state.glassSubIdx = 0;
    }

    wrap.classList.remove('hidden');
    if (!grid) return;
    grid.innerHTML = '';
    subs.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'glass-sub-chip' + (idx === state.glassSubIdx ? ' active' : '');
      const swCss = getGlassSwatchCss(opt.kind);
      btn.innerHTML = `<span class="glass-sub-swatch" style="background:${swCss};"></span><span>${opt.label}</span>`;
      btn.addEventListener('click', () => {
        state.glassSubIdx = idx;
        state.previewFocus = 'glazing';
        grid.querySelectorAll('.glass-sub-chip').forEach((el, i) => el.classList.toggle('active', i === idx));
        updateDoorPreviewImage();
        recalculate();
      });
      grid.appendChild(btn);
    });
  }

  function renderModelDetails() {
    const col = getCurrentCollection();
    const model = getCurrentModel();
    if (!model) return;

    const colEl = document.getElementById('modelCollection');
    const titleEl = document.getElementById('modelTitle');
    if (colEl) colEl.textContent = col.name;
    if (titleEl) titleEl.textContent = model.full_title;

    updateDoorPreviewImage();

    const notesBox = document.getElementById('modelNotes');
    if (notesBox) {
      notesBox.innerHTML = '';
      const compactNotes = (model.notes || []).slice(0, 2).map(n => {
        const clean = String(n).replace(/^Внимание!\s*/i, '').trim();
        return clean.length > 110 ? clean.slice(0, 107).trim() + '…' : clean;
      });
      compactNotes.forEach(n => {
        const div = document.createElement('div');
        div.textContent = '• ' + n;
        notesBox.appendChild(div);
      });
    }

    const hasGlazing = modelHasGlazing(model);
    const hasMoldings = Array.isArray(model.moldings) && model.moldings.length > 0;
    const varCard = document.getElementById('variantCard');
    if (varCard) varCard.classList.toggle('hidden', !hasGlazing && !hasMoldings);

    const varSel = document.getElementById('variantSelect');
    if (varSel) {
      varSel.innerHTML = '';
      model.variants.forEach((v, idx) => {
        const opt = document.createElement('option');
        opt.value = idx;
        opt.textContent = v.full_name;
        varSel.appendChild(opt);
      });
      varSel.value = String(state.variantIdx);
      varSel.classList.toggle('hidden', !hasGlazing && hasMoldings);
    }

    renderGlassSubOptionsUi(model);

    if (varCard) {
      let mWrap = document.getElementById('moldingColorWrap');
      if (!mWrap) {
        mWrap = document.createElement('div');
        mWrap.id = 'moldingColorWrap';
        mWrap.className = 'field-row hidden';
        mWrap.style.marginTop = '10px';
        mWrap.innerHTML = `
          <label class="field-label">Цвет молдинга</label>
          <select id="moldingColorSelect" class="select-control"></select>
        `;
        varCard.appendChild(mWrap);
        document.getElementById('moldingColorSelect')?.addEventListener('change', (e) => {
          state.moldingColor = e.target.value;
          recalculate();
        });
      }
      const mSel = document.getElementById('moldingColorSelect');
      if (hasMoldings && mSel) {
        mSel.innerHTML = '';
        model.moldings.forEach(mc => {
          const opt = document.createElement('option');
          opt.value = mc;
          opt.textContent = mc;
          mSel.appendChild(opt);
        });
        if (state.moldingColor && model.moldings.includes(state.moldingColor)) {
          mSel.value = state.moldingColor;
        } else {
          mSel.value = model.moldings[0];
          state.moldingColor = model.moldings[0];
        }
        mWrap.classList.remove('hidden');
      } else {
        state.moldingColor = '';
        mWrap.classList.add('hidden');
      }
    }

    renderColorsForType();
    refreshMainMaskBadges();
  }

  function renderColorsForType() {
    const col = getCurrentCollection();
    const model = getCurrentModel();
    const colorSel = document.getElementById('colorSelect');
    const ralBox = document.getElementById('ralOptionsBox');
    const typeTabsEl = document.getElementById('typeTabs');
    if (!colorSel) return;

    if (typeTabsEl) {
      typeTabsEl.classList.toggle('hidden', state.factory === 'doorline');
    }

    if (state.factory === 'doorline' && model && Array.isArray(model.films) && model.films.length > 0) {
      if (ralBox) ralBox.classList.add('hidden');
      const testWrap = document.getElementById('testPhotosLoaderWrap');
      if (testWrap) testWrap.style.display = 'none';

      const tiersUsed = new Set(model.films.map(f => f.tier));
      const tierLabels = { type1: 'Цена 1', type2: 'Цена 2', type3: 'Цена 3', grunt: 'Грунт' };

      colorSel.innerHTML = '';
      model.films.forEach((f, idx) => {
        const opt = document.createElement('option');
        opt.value = `dl_film_${idx}`;
        opt.dataset.tier = f.tier;
        opt.dataset.filmName = f.name;
        const prefix = tiersUsed.size > 1 ? `[${tierLabels[f.tier] || f.tier}] ` : '';
        const photoMark = (isDevModeActive() && DOORLINE_PHOTO_INDEX.length > 0 && hasDoorlinePhotoForFilm(col, model, f.name)) ? ' [● фото]' : '';
        opt.textContent = prefix + f.name + photoMark;
        colorSel.appendChild(opt);
      });

      let selectedIdx = 0;
      if (state.doorlineFilmName) {
        const found = model.films.findIndex(f => f.name.toLowerCase() === state.doorlineFilmName.toLowerCase());
        if (found >= 0) selectedIdx = found;
      }
      const chosen = model.films[selectedIdx] || model.films[0];
      colorSel.value = `dl_film_${selectedIdx}`;
      state.coatingId = `dl_film_${selectedIdx}`;
      state.coatingType = chosen.tier || 'type1';
      state.doorlineFilmName = chosen.name;

      refreshPogonazhSelects();
      updateCoatingRestrictionMessage();
      return;
    }

    const testWrap = document.getElementById('testPhotosLoaderWrap');
    if (testWrap) testWrap.style.display = isDevModeActive() ? 'flex' : 'none';
    if (ralBox) ralBox.classList.toggle('hidden', state.coatingType !== 'enamel');
    if (colorSel.parentNode && !document.getElementById('testPhotosLoaderWrap')) {
      const wrap = document.createElement('div');
      wrap.id = 'testPhotosLoaderWrap';
      wrap.style.cssText = 'margin-top:8px;display:' + (isDevModeActive() ? 'flex' : 'none') + ';gap:8px;align-items:center;flex-wrap:wrap;';
      wrap.innerHTML = `
        <label style="cursor:pointer;padding:6px 10px;border-radius:8px;border:1px solid #30363d;background:#1f2630;color:#e6edf3;font-size:12px;font-weight:600;">
          📂 Подключить папку фото (тест)
          <input type="file" id="testPhotosDirInput" webkitdirectory multiple accept="image/*" style="display:none;" />
        </label>
        <span id="testPhotosCountHint" style="font-size:11px;color:#94a3b8;"></span>
      `;
      colorSel.parentNode.appendChild(wrap);
      document.getElementById('testPhotosDirInput')?.addEventListener('change', (ev) => {
        indexLocalFolderFiles(ev.target.files);
        const hint = document.getElementById('testPhotosCountHint');
        if (hint) hint.textContent = `Загружено фото: ${PHOTO_INDEX.length}`;
        renderColorsForType();
        updateDoorPreviewImage();
      });
    }

    const isEnamelCoating = (c) => {
      if (!c) return false;
      if (c.price_key === 'enamel') return true;
      const t = String(c.type || '').toLowerCase();
      const s = String(c.series || '').toLowerCase();
      const cn = String(c.color || '').toLowerCase();
      return t.includes('эмаль') || s.includes('эмаль') || s === 'ral' || s.includes('ral') || cn.includes('эмаль') || /\bral\b/i.test(cn);
    };

    let filtered = (DB.coatings || []).filter(c => {
      if (state.coatingType === 'grunt') return c.price_key === 'grunt' || normKey(c.color).includes('грунт');
      if (state.coatingType === 'enamel') return isEnamelCoating(c);
      return c.price_key === state.coatingType && !isEnamelCoating(c) && c.price_key !== 'grunt';
    });

    if (!filtered.length && state.coatingType === 'grunt') {
      filtered = [{ id: 'c_grunt_fallback', type: 'Грунт', price_key: 'grunt', series: 'Под покраску', color: 'Грунт под эмаль', rules: {} }];
    }
    if (!filtered.length && state.coatingType === 'enamel') {
      filtered = [
        { id: 'c_enamel_9003', type: 'Эмаль', price_key: 'enamel', series: 'RAL', color: 'Белый (RAL 9003)', rules: {} },
        { id: 'c_enamel_7038', type: 'Эмаль', price_key: 'enamel', series: 'RAL', color: 'Агат (RAL 7038)', rules: {} },
        { id: 'c_enamel_9010', type: 'Эмаль', price_key: 'enamel', series: 'RAL', color: 'Белый тёплый (RAL 9010)', rules: {} },
        { id: 'c_enamel_alt', type: 'Эмаль', price_key: 'enamel', series: 'RAL', color: 'Цветная эмаль (7044/7006/7035/7047/9001/7016/5008/9005 и др.)', rules: {} },
        { id: 'c_enamel_ton', type: 'Эмаль', price_key: 'enamel', series: 'RAL', color: 'RAL Тон', rules: {} }
      ];
    }
    if (state.coatingType === 'enamel') {
      const photoEnamels = extractRalNcsCoatingsForModel(col, model);
      if (photoEnamels.length) {
        const existingColors = new Set(filtered.map(c => normKey(c.color)));
        const extras = photoEnamels.filter(pe => !existingColors.has(normKey(pe.color)));
        filtered = [...extras, ...filtered];
      }
    }

    colorSel.innerHTML = '';
    let firstAllowedId = null;

    filtered.forEach(c => {
      const check = state.coatingType === 'grunt'
        ? { allowed: true, reason: 'Полотно с грунтованием под эмаль / покраску' }
        : isCoatingAllowedForModel(c, col, model);
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.disabled = !check.allowed;
      let photoMark = '';
      if (isDevModeActive()) {
        if (PHOTO_INDEX.length > 0 && hasPhotoForColor(col, model, c)) {
          photoMark = ' [● фото]';
        } else if (getFilmRecipeForModelAndColor(model, c.color)) {
          photoMark = ' [✦ перенос]';
        } else if (getGlobalFilmSwatchForColor(c.color)) {
          photoMark = ' [✧ авто-плёнка]';
        }
      }
      opt.textContent = (c.series ? `[${c.series}] ` : '') + c.color + photoMark + (check.allowed ? '' : ' (недоступно)');
      colorSel.appendChild(opt);
      if (check.allowed && !firstAllowedId) firstAllowedId = c.id;
    });

    if (state.coatingId && filtered.some(c => c.id === state.coatingId && !colorSel.querySelector(`option[value="${c.id}"]`)?.disabled)) {
      colorSel.value = state.coatingId;
    } else if (firstAllowedId) {
      colorSel.value = firstAllowedId;
      state.coatingId = firstAllowedId;
    } else if (filtered[0]) {
      colorSel.value = filtered[0].id;
      state.coatingId = filtered[0].id;
    }

    updateCoatingRestrictionMessage();
  }

  function updateCoatingRestrictionMessage() {
    const col = getCurrentCollection();
    const model = getCurrentModel();
    const box = document.getElementById('coatingRestrictionBox');
    if (!box) return;

    if (state.factory === 'doorline') {
      const films = Array.isArray(model?.films) ? model.films : [];
      const cnt = films.length;
      const withPhoto = DOORLINE_PHOTO_INDEX.length > 0
        ? films.filter(f => hasDoorlinePhotoForFilm(col, model, f.name)).length
        : 0;
      const photoTxt = (isDevModeActive() && withPhoto > 0) ? ` • с HD-фото: ${withPhoto}` : '';
      box.textContent = `Доступно пленок для модели ${model?.code || ''}: ${cnt}${photoTxt}`;
      box.className = 'restriction-note';
      return;
    }

    if (state.coatingType === 'grunt') {
      box.textContent = 'Исполнение «Грунт» — полотно с грунтованием под покраску / эмаль (в т.ч. для скрытых коробов и IN9)';
      box.className = 'restriction-note';
      return;
    }

    const coating = getSelectedCoatingObj();
    if (!coating) { box.textContent = ''; return; }
    const check = isCoatingAllowedForModel(coating, col, model);
    box.textContent = check.reason;
    box.className = 'restriction-note' + (check.allowed ? '' : ' warn');
  }

  function getBaseLeafPrice(variant) {
    const p = variant?.prices || {};
    if (state.coatingType === 'grunt') return p.grunt ?? p.enamel ?? p.type3 ?? p.type2 ?? p.type1 ?? 0;
    if (state.coatingType === 'enamel') return p.enamel ?? p.type3 ?? p.type2 ?? p.type1 ?? 0;
    if (state.coatingType === 'type1') return p.type1 ?? p.type2 ?? p.type3 ?? p.enamel ?? 0;
    if (state.coatingType === 'type2') return p.type2 ?? p.type1 ?? p.type3 ?? p.enamel ?? 0;
    if (state.coatingType === 'type3') return p.type3 ?? p.type2 ?? p.type1 ?? p.enamel ?? 0;
    return p.type1 ?? p.type2 ?? p.enamel ?? 0;
  }

  function getCollectionSizeBounds(col, model) {
    if (col?.size_limits) {
      return {
        minW: Number(col.size_limits.min_w) || 400,
        maxW: Number(col.size_limits.max_w) || 950,
        minH: Number(col.size_limits.min_h) || 1800,
        maxH: Number(col.size_limits.max_h) || 2500
      };
    }

    const wNums = [];
    (col?.std_sizes?.widths || [400, 500, 600, 700, 800, 900]).forEach(x => wNums.push(Number(x)));
    (col?.width_rules || []).forEach(r => {
      if (typeof r.min === 'number') wNums.push(r.min);
      if (typeof r.max === 'number') wNums.push(r.max);
    });

    const hNums = [];
    (col?.std_sizes?.heights || [1800, 1850, 1900, 1950, 2000]).forEach(x => hNums.push(Number(x)));
    (col?.height_rules || []).forEach(r => {
      if (typeof r.min === 'number') hNums.push(r.min);
      if (typeof r.max === 'number') hNums.push(r.max);
    });

    let maxH = hNums.length ? Math.max(...hNums) : 2500;
    if (normKey(model?.code || '') === 'in9' && state.coatingType === 'grunt') maxH = Math.min(maxH, 2300);

    return {
      minW: wNums.length ? Math.min(...wNums) : 400,
      maxW: wNums.length ? Math.max(...wNums) : 950,
      minH: hNums.length ? Math.min(...hNums) : 1800,
      maxH
    };
  }

  function calcSizeSurcharge(col, baseLeaf, w, h, bounds) {
    const stdW = col.std_sizes?.widths || [400, 500, 600, 700, 800, 900];
    const stdH = col.std_sizes?.heights || [1800, 1850, 1900, 1950, 2000];
    const effW = Math.min(Math.max(w, bounds.minW), bounds.maxW);
    const effH = Math.min(Math.max(h, bounds.minH), bounds.maxH);

    let wSurcharge = 0, wDesc = 'стандарт';
    if (!stdW.includes(effW)) {
      let matchedPct = 0;
      for (const r of (col.width_rules || [])) {
        if (r.kind === 'range' && effW >= r.min && effW <= r.max) matchedPct = Math.max(matchedPct, r.pct);
      }
      if (matchedPct === 0) matchedPct = 10;
      wSurcharge = baseLeaf * (matchedPct / 100);
      wDesc = `нестандарт ${effW} мм (+${matchedPct}%)`;
    } else if (effW === 900) {
      const r900 = (col.width_rules || []).find(r => r.kind === 'exact_900');
      wSurcharge = r900 ? r900.fixed_rub : 285;
      wDesc = `ширина 900 мм (+${fmtRub(wSurcharge)})`;
    }

    let hPct = 0, hDesc = 'стандарт';
    if (!stdH.includes(effH)) {
      for (const r of (col.height_rules || [])) {
        if (effH >= r.min && effH <= r.max) hPct = Math.max(hPct, r.pct);
      }
      if (hPct === 0 && effH > 2000) hPct = 10;
      hDesc = `нестандарт ${effH} мм (+${hPct}%)`;
    }

    const hSurcharge = baseLeaf * (hPct / 100);
    if (wSurcharge >= hSurcharge && wSurcharge > 0) return { amount: wSurcharge, label: `Размер (${wDesc}, макс. из Ш/В)`, effW, effH };
    if (hSurcharge > wSurcharge && hSurcharge > 0) return { amount: hSurcharge, label: `Размер (${hDesc}, макс. из Ш/В)`, effW, effH };
    return { amount: 0, label: `Размер ${effW}×${effH} мм (стандарт)`, effW, effH };
  }

  function resolvePogonazhUnitPrice(item) {
    if (!item) return { price: 0, available: false };
    const pr = item.prices || {};
    const coatingObj = getSelectedCoatingObj();
    const cNameLower = (coatingObj?.color || '').toLowerCase();

    if (state.coatingType === 'grunt') {
      if (typeof pr.grunt === 'number') return { price: pr.grunt, available: true };
      const gFallback = pr.enamel ?? pr.type1 ?? pr.type2 ?? pr.type3;
      return typeof gFallback === 'number' ? { price: gFallback, available: true } : { price: 0, available: false };
    }

    if (state.coatingType === 'enamel') {
      const rMode = document.getElementById('ralModeSelect')?.value || 'standard';
      const isRalTon = cNameLower.includes('тон') || cNameLower.includes('ral тон');
      const isBaseEnamel = cNameLower.includes('9003') || cNameLower.includes('7038') || cNameLower.includes('9010') || rMode === 'standard';
      if (isRalTon && pr.enamel_ton !== undefined) {
        if (pr.enamel_ton === null) return { price: 0, available: false };
        return { price: Number(pr.enamel_ton) || 0, available: true };
      }
      if (!isBaseEnamel && pr.enamel_alt !== undefined && pr.enamel_alt !== null) {
        return { price: Number(pr.enamel_alt) || 0, available: true };
      }
      if (pr.enamel !== undefined) {
        if (pr.enamel === null) return { price: 0, available: false };
        return { price: Number(pr.enamel) || 0, available: true };
      }
    }

    const val = pr[state.coatingType];
    if (val === null) return { price: 0, available: false };
    if (typeof val === 'number') return { price: val, available: true };
    const fallback = pr.type1 ?? pr.type2 ?? pr.type3 ?? pr.enamel;
    return typeof fallback === 'number' ? { price: fallback, available: true } : { price: 0, available: false };
  }

  function calcExtensionWidthSurcharge(extItem, baseUnitPrice) {
    if (!extItem || !baseUnitPrice) return { amount: 0, note: '' };
    const dims = (extItem.name || '').match(/(\d+)\s*[*x×]\s*(\d+)\s*[*x×]\s*(\d+)/i);
    if (!dims) return { amount: 0, note: '' };
    const w = parseInt(dims[2], 10);
    if (w === 70 || w === 80 || (w >= 100 && w <= 120) || (w >= 140 && w <= 160)) {
      return { amount: baseUnitPrice * 0.4, note: `нестандарт ширина ${w} мм (+40%)` };
    }
    return { amount: 0, note: '' };
  }

  function recalculate() {
    ensureControlsAndContainers();
    syncFactorySpecificOptions();
    syncSmartThresholdState();

    const col = getCurrentCollection();
    const model = getCurrentModel();
    if (!model) return;
    const variant = model.variants[state.variantIdx] || model.variants[0];

    syncEdgeFieldVisibility(col);

    const baseLeaf = getBaseLeafPrice(variant);
    let leafExtra = 0;
    const effectiveVariantName = getEffectiveVariantName(model) || variant.full_name;
    const leafSubLines = [{ name: `База полотна (${effectiveVariantName})`, val: baseLeaf }];
    const twoToneChk = document.getElementById('twoToneEnamelChk')?.checked || false;

    if (state.coatingType === 'enamel') {
      const rMode = document.getElementById('ralModeSelect')?.value || 'standard';
      if (rMode === 'ral_single') {
        const add = baseLeaf * ((col.ral_single_pct || 70) / 100);
        leafExtra += add;
        leafSubLines.push({ name: `RAL/NCS < 3 шт. (+${col.ral_single_pct || 70}%)`, val: add });
      } else if (rMode === 'ral_bulk') {
        const add = baseLeaf * ((col.ral_bulk_pct || 30) / 100);
        leafExtra += add;
        leafSubLines.push({ name: `RAL/NCS от 3 шт. (+${col.ral_bulk_pct || 30}%)`, val: add });
      }
      if (twoToneChk) {
        const add = baseLeaf * ((col.two_tone_enamel_pct || 20) / 100);
        leafExtra += add;
        leafSubLines.push({ name: 'Двухцветная покраска эмалью (+20%)', val: add });
      }
    }

    const w = Number(document.getElementById('widthInput')?.value) || 800;
    const h = Number(document.getElementById('heightInput')?.value) || 2000;
    const bounds = getCollectionSizeBounds(col, model);
    const sizeWarnings = [];
    if (w > bounds.maxW) sizeWarnings.push(`Ширина ${w} мм не изготавливается для ${col.name} (макс. по прайсу ${bounds.maxW} мм)`);
    else if (w < bounds.minW) sizeWarnings.push(`Ширина ${w} мм меньше минимальной по прайсу (${bounds.minW} мм)`);
    if (h > bounds.maxH) sizeWarnings.push(`Высота ${h} мм отсутствует в прайсе для ${col.name} (макс. по прайсу ${bounds.maxH} мм)`);
    else if (h < bounds.minH) sizeWarnings.push(`Высота ${h} мм меньше минимальной по прайсу (${bounds.minH} мм)`);

    const sizeWarnEl = document.getElementById('sizeLimitWarning');
    if (sizeWarnEl) {
      if (sizeWarnings.length > 0) {
        sizeWarnEl.textContent = sizeWarnings.join(' • ');
        sizeWarnEl.classList.remove('hidden');
      } else {
        sizeWarnEl.textContent = '';
        sizeWarnEl.classList.add('hidden');
      }
    }

    const sizeRes = calcSizeSurcharge(col, baseLeaf, w, h, bounds);
    leafExtra += sizeRes.amount;
    if (sizeRes.amount > 0) leafSubLines.push({ name: sizeRes.label, val: sizeRes.amount });

    const sizeHint = document.getElementById('sizeRuleHint');
    if (sizeHint) {
      sizeHint.textContent = `Допустимые размеры по прайсу для ${col.name}: ширина ${bounds.minW}–${bounds.maxW} мм, высота ${bounds.minH}–${bounds.maxH} мм. Наценки за Ш/В не суммируются.`;
    }
    updateOpeningSizeHint(sizeRes.effW, sizeRes.effH);

    const tSel = document.getElementById('thicknessSelect');
    const tMode = tSel?.value || 'base';
    const thicknessText = tMode === 'base' ? `по умолчанию (${col.default_thickness || 38} мм)` : (tSel?.selectedOptions?.[0]?.textContent || tMode);

    let thickAdd = 0;
    if (tMode === '42' && col.default_thickness !== 42) {
      thickAdd = col.thick_surcharges?.['42'] ?? 3675;
      leafSubLines.push({ name: 'Толщина полотна 42 мм', val: thickAdd });
    } else if (tMode === '58') {
      thickAdd = col.thick_surcharges?.['58'] ?? 6750;
      leafSubLines.push({ name: 'Толщина полотна 58 мм', val: thickAdd });
    } else if (tMode === '58_nb') {
      thickAdd = col.thick_surcharges?.['58_nb'] ?? 7875;
      leafSubLines.push({ name: 'Толщина 58 мм + Noise Block', val: thickAdd });
    } else if (tMode === 'dl_47') {
      thickAdd = 4750;
      leafSubLines.push({ name: 'Полотно 47 мм (увеличение толщины)', val: thickAdd });
    }
    leafExtra += thickAdd;

    if (state.factory !== 'doorline' && document.getElementById('kp58Chk')?.checked) {
      const kp = col.thick_surcharges?.['kp_58'] ?? 1125;
      leafExtra += kp;
      leafSubLines.push({ name: 'Опция «КП» (кромка 4 стороны)', val: kp });
    }

    const hasEdge = !document.getElementById('edgeFieldWrap')?.classList.contains('hidden');
    const edgeSel = document.getElementById('edgeSelect');
    const eMode = edgeSel?.value || (hasEdge ? 'base' : 'none');
    let edgeText = 'нет (кромка не предусмотрена)';
    let dlEdgeInfo = null;
    if (hasEdge) {
      const selOpt = edgeSel?.selectedOptions?.[0];
      if (state.factory === 'doorline') {
        dlEdgeInfo = getDoorlineEdgePriceAndCode(eMode, state.doorlineEdgeSides);
        edgeText = dlEdgeInfo.label;
        if (dlEdgeInfo.price > 0) {
          leafExtra += dlEdgeInfo.price;
          leafSubLines.push({ name: `Кромка (${dlEdgeInfo.label})`, val: dlEdgeInfo.price });
        }
      } else {
        edgeText = eMode === 'none' ? 'без кромки' : (selOpt?.textContent || eMode);
        if (eMode !== 'none' && eMode !== 'base') {
          const eMap = col.edge_surcharges || {};
          const eAdd = eMap[eMode] ?? (eMode === 'black' ? 285 : (eMode === 'ral' ? 1690 : 565));
          leafExtra += eAdd;
          leafSubLines.push({ name: `Цвет кромки (${eMode})`, val: eAdd });
        }
      }
    }

    if (state.factory !== 'doorline' && document.getElementById('moldingChk')?.checked) {
      const mAdd = col.molding_surcharge ?? 285;
      leafExtra += mAdd;
      leafSubLines.push({ name: 'Молдинг спеццвет', val: mAdd });
    }

    const stChk = document.getElementById('smartThresholdChk');
    const stApp = getSmartThresholdApplicability(col, model);
    const smartActive = state.factory !== 'doorline' && Boolean(stChk?.checked && stApp.allowed);
    let factorySmart = 0, smartLabel = '';
    if (smartActive) {
      if (document.getElementById('smartCutOnlyChk')?.checked) {
        factorySmart = 245;
        smartLabel = 'Врезка под умный порог (без механизма)';
      } else {
        const stModelId = document.getElementById('smartThresholdModelSelect')?.value || 'seal_800';
        const stModel = SMART_THRESHOLD_MODELS.find(m => m.id === stModelId) || SMART_THRESHOLD_MODELS[2];
        factorySmart = stModel.price;
        smartLabel = `Умный порог (${stModel.name})`;
      }
    }

    let selectedHwItems = [];
    if (state.factory === 'doorline') {
      const idSet = new Set(state.doorlineSelectedHwIds || []);
      selectedHwItems = (DB.hardware || []).filter(item => idSet.has(item.id));
    } else {
      const hwSel = document.getElementById('hardwareSelect');
      const hwSingle = (DB.hardware || []).find(item => item.id === hwSel?.value);
      if (hwSingle) selectedHwItems = [hwSingle];
    }
    const hwItem = selectedHwItems[0] || null;
    const factoryHw = selectedHwItems.reduce((sum, it) => sum + (Number(it.price) || 0), 0);
    const hwCleanName = selectedHwItems.map(it => stripHandlesText(it.label)).join(' + ');

    populateFramugaSelect();
    const framugaActive = state.factory !== 'doorline' && Boolean(document.getElementById('framugaChk')?.checked);
    const framugaOpts = document.getElementById('framugaOptions');
    if (framugaOpts) framugaOpts.classList.toggle('hidden', !framugaActive);

    let factoryFramuga = 0, framugaLabel = '';
    const fWarnEl = document.getElementById('framugaWarning');
    if (framugaActive) {
      const fSel = document.getElementById('framugaSelect');
      const availItems = getAvailableFramugaItems(col, model);
      const fItem = availItems.find(item => item.id === fSel?.value) || availItems[0];
      const hWrap = document.getElementById('framugaHeightWrap');
      if (hWrap) hWrap.classList.toggle('hidden', fItem?.kind !== 'standard_m2');

      const coatCheck = checkFramugaCoatingAvailability(fItem);
      if (fWarnEl) {
        if (!coatCheck.allowed) {
          fWarnEl.textContent = coatCheck.reason;
          fWarnEl.classList.remove('hidden');
        } else {
          fWarnEl.textContent = '';
          fWarnEl.classList.add('hidden');
        }
      }

      if (coatCheck.allowed && fItem) {
        const fQty = Math.max(1, Number(document.getElementById('framugaQty')?.value) || 1);
        factoryFramuga = resolveFramugaUnitPrice(fItem) * fQty;
        const fhVal = Number(document.getElementById('framugaHeightInput')?.value) || 400;
        framugaLabel = fItem.kind === 'standard_m2' ? `${fItem.name} (${w}×${fhVal} мм, ${fQty} шт.)` : `${fItem.name} (${fQty} шт.)`;
      }
    } else if (fWarnEl) {
      fWarnEl.classList.add('hidden');
    }

    const factoryLeaf = baseLeaf + leafExtra + factorySmart;
    const pct = Number(state.markupPct) || 0;
    const multiplier = 1 + (pct / 100);
    const isSet = state.calcMode === 'set';

    let factoryBox = 0, boxLabel = '';
    let factoryCasings = 0, casingsLabel = '';
    let factoryExt = 0, extLabel = '';
    const pogWarnings = [];

    if (isSet) {
      const boxItem = (DB.pogonazh || []).find(p => p.id === document.getElementById('boxSelect')?.value);
      const boxRes = resolvePogonazhUnitPrice(boxItem);
      if (!boxRes.available) {
        pogWarnings.push(`Коробка «${boxItem?.name || ''}» недоступна в выбранном покрытии/цвете`);
      } else {
        const boxMult = isBoxKit(boxItem) ? 1 : Math.max(0, Number(document.getElementById('boxQty')?.value) || 0);
        let bSum = boxRes.price * boxMult;
        let bNote = '';
        if (state.coatingType === 'enamel' && twoToneChk && bSum > 0) {
          bSum *= 1.2;
          bNote = ', двухцветная +20%';
        }
        factoryBox = bSum;
        boxLabel = isBoxKit(boxItem) ? `Коробка (комплект${bNote})` : `Коробка (${boxMult} шт.${bNote})`;
      }

      const casItem = (DB.pogonazh || []).find(p => p.id === document.getElementById('casingSelect')?.value);
      const casRes = resolvePogonazhUnitPrice(casItem);
      const casQty = Math.max(0, Number(document.getElementById('casingQty')?.value) || 0);
      if (casItem && !casRes.available) {
        pogWarnings.push(`Наличник «${casItem?.name || ''}» недоступен в выбранном покрытии/цвете`);
      } else if (casItem) {
        factoryCasings += casRes.price * casQty;
        casingsLabel = `Наличники (${casQty} шт.)`;
      }

      const secBoxEl = document.getElementById('coplanarSecondCasingBox');
      if (secBoxEl && !secBoxEl.classList.contains('hidden')) {
        const secItem = (DB.pogonazh || []).find(p => p.id === document.getElementById('coplanarStdCasingSelect')?.value);
        const secRes = resolvePogonazhUnitPrice(secItem);
        const secQty = Math.max(0, Number(document.getElementById('coplanarStdCasingQty')?.value) || 0);
        if (secItem && !secRes.available) {
          pogWarnings.push(`Обычный наличник «${secItem?.name || ''}» недоступен в выбранном покрытии/цвете`);
        } else if (secItem && secQty > 0) {
          factoryCasings += secRes.price * secQty;
          casingsLabel = casingsLabel
            ? `${casingsLabel} + обычные наличники (${secQty} шт.)`
            : `Обычные наличники (${secQty} шт.)`;
        }
      }

      const extItem = (DB.pogonazh || []).find(p => p.id === document.getElementById('extSelect')?.value);
      const extRes = resolvePogonazhUnitPrice(extItem);
      if (!extRes.available) {
        pogWarnings.push(`Добор «${extItem?.name || ''}» недоступен в выбранном покрытии/цвете`);
      } else {
        const extQty = Math.max(0, Number(document.getElementById('extQty')?.value) || 0);
        const wExtra = calcExtensionWidthSurcharge(extItem, extRes.price);
        factoryExt = (extRes.price + wExtra.amount) * extQty;
        extLabel = `Доборы (${extQty} шт.${wExtra.note ? ', ' + wExtra.note : ''})`;
      }
    }

    const warnEl = document.getElementById('pogonazhWarning');
    if (warnEl) {
      if (isSet && pogWarnings.length > 0) {
        warnEl.textContent = pogWarnings.join(' • ');
        warnEl.classList.remove('hidden');
      } else {
        warnEl.textContent = '';
        warnEl.classList.add('hidden');
      }
    }

    const factoryUnit = factoryLeaf + factoryFramuga + factoryHw + factoryBox + factoryCasings + factoryExt;
    const retailLeaf = factoryLeaf * multiplier;
    const retailHw = factoryHw * multiplier;
    const retailBox = factoryBox * multiplier;
    const retailCasings = factoryCasings * multiplier;
    const retailExt = factoryExt * multiplier;
    const retailUnit = factoryUnit * multiplier;

    const setsQty = Math.max(1, Number(document.getElementById('setsQty')?.value) || 1);
    const retailOrder = retailUnit * setsQty;

    const showFactory = Boolean(state.unlocked && state.showFactoryPrice);
    const factorySec = document.getElementById('factorySection');
    if (factorySec) {
      factorySec.classList.toggle('hidden', !showFactory);
      if (showFactory) {
        const fListEl = document.getElementById('factoryBreakdownList');
        if (fListEl) {
          fListEl.innerHTML = '';
          leafSubLines.forEach(item => {
            fListEl.innerHTML += `<div class="breakdown-row"><span>${item.name}</span><span>${fmtRub(item.val)}</span></div>`;
          });
          if (factorySmart > 0) fListEl.innerHTML += `<div class="breakdown-row"><span>${smartLabel} (завод):</span><span>${fmtRub(factorySmart)}</span></div>`;
          if (factoryFramuga > 0) fListEl.innerHTML += `<div class="breakdown-row"><span>Фрамуга: ${framugaLabel} (завод):</span><span>${fmtRub(factoryFramuga)}</span></div>`;
          if (factoryHw > 0) fListEl.innerHTML += `<div class="breakdown-row"><span>Врезка и фурнитура (${hwCleanName}) (завод):</span><span>${fmtRub(factoryHw)}</span></div>`;
          if (isSet) {
            if (factoryBox > 0) fListEl.innerHTML += `<div class="breakdown-row"><span>${boxLabel} (завод):</span><span>${fmtRub(factoryBox)}</span></div>`;
            if (factoryCasings > 0) fListEl.innerHTML += `<div class="breakdown-row"><span>${casingsLabel} (завод):</span><span>${fmtRub(factoryCasings)}</span></div>`;
            if (factoryExt > 0) fListEl.innerHTML += `<div class="breakdown-row"><span>${extLabel} (завод):</span><span>${fmtRub(factoryExt)}</span></div>`;
          }
        }
        const fTotalEl = document.getElementById('factoryUnitTotal');
        if (fTotalEl) fTotalEl.textContent = fmtRub(factoryUnit);
      }
    }

    const rListEl = document.getElementById('retailBreakdownList');
    if (rListEl) {
      rListEl.innerHTML = '';
      const suffix = showFactory ? ` (+${pct}%)` : '';
      rListEl.innerHTML += `<div class="breakdown-row"><span>Полотно (${variant.full_name})${suffix}</span><span>${fmtRub(retailLeaf)}</span></div>`;
      if (factorySmart > 0) rListEl.innerHTML += `<div class="breakdown-row"><span>${smartLabel}${suffix}</span><span>${fmtRub(factorySmart * multiplier)}</span></div>`;
      if (factoryFramuga > 0) rListEl.innerHTML += `<div class="breakdown-row"><span>Фрамуга: ${framugaLabel}${suffix}</span><span>${fmtRub(factoryFramuga * multiplier)}</span></div>`;
      if (factoryHw > 0) rListEl.innerHTML += `<div class="breakdown-row"><span>Врезка и фурнитура (${hwCleanName})${suffix}</span><span>${fmtRub(retailHw)}</span></div>`;
      if (isSet) {
        if (factoryBox > 0) rListEl.innerHTML += `<div class="breakdown-row"><span>${boxLabel}${suffix}</span><span>${fmtRub(retailBox)}</span></div>`;
        if (factoryCasings > 0) rListEl.innerHTML += `<div class="breakdown-row"><span>${casingsLabel}${suffix}</span><span>${fmtRub(retailCasings)}</span></div>`;
        if (factoryExt > 0) rListEl.innerHTML += `<div class="breakdown-row"><span>${extLabel}${suffix}</span><span>${fmtRub(retailExt)}</span></div>`;
      }
    }

    const rLeafEl = document.getElementById('retailLeafPrice');
    const rSetEl = document.getElementById('retailSetPrice');
    const qtyLblEl = document.getElementById('orderQtyLabel');
    const rOrderEl = document.getElementById('retailOrderPrice');
    if (rLeafEl) rLeafEl.textContent = fmtRub(retailLeaf);
    if (rSetEl) rSetEl.textContent = fmtRub(retailUnit);
    if (qtyLblEl) qtyLblEl.textContent = setsQty;
    if (rOrderEl) rOrderEl.textContent = fmtRub(retailOrder);

    const selectedCoating = getSelectedCoatingObj();
    const coatingLabel = state.factory === 'doorline'
      ? (state.doorlineFilmName || selectedCoating?.color || 'Пленка')
      : (state.coatingType === 'grunt'
        ? `Грунт — ${selectedCoating?.color || 'Грунт под эмаль'}`
        : (selectedCoating ? `${selectedCoating.type} — ${(selectedCoating.series ? selectedCoating.series + ' ' : '')}${selectedCoating.color}` : state.coatingType));

    let enamelExtraText = '';
    if (state.coatingType === 'enamel') {
      const rMode = document.getElementById('ralModeSelect')?.value || 'standard';
      const parts = [];
      if (rMode === 'ral_single') parts.push('RAL/NCS < 3 шт.');
      else if (rMode === 'ral_bulk') parts.push('RAL/NCS от 3 шт.');
      if (twoToneChk) parts.push('двухцветная');
      if (parts.length) enamelExtraText = ` (${parts.join(', ')})`;
    }

    const openingCode = formatOpeningCode(sizeRes.effW, sizeRes.effH);
    const tagCoatingType = getTagCoatingTypeLabel(selectedCoating);
    let tagModelName = `${variant.full_name} (${col.name})${state.reverseMode ? ' [РЕВЕРС]' : ''}`;
    let tagColorName = `${coatingLabel}${enamelExtraText}`;
    let formattedDoorName = '';

    let dlBase500LockIncluded = false;
    if (state.factory === 'doorline') {
      const cleanModelCode = normalizeDoorPrefix(model.code, false);
      const rawCodes = [];
      const colSerCode = getDoorlineSeriesCode(col.name).replace(/^\//, '');
      const effSerCode = colSerCode || (dlEdgeInfo && dlEdgeInfo.seriesAdd ? dlEdgeInfo.seriesAdd : '');
      const is500Series = colSerCode === '500';

      const hasSeriesNumInCode = (effSerCode === '400' && /\b4\d\d\b/.test(cleanModelCode)) ||
        (effSerCode === '500' && /\b5\d\d\b/.test(cleanModelCode));
      if (effSerCode && !hasSeriesNumInCode) rawCodes.push(effSerCode);

      if (dlEdgeInfo && Array.isArray(dlEdgeInfo.codes)) {
        dlEdgeInfo.codes.forEach(p => rawCodes.push(p));
      }
      if (tMode === 'dl_47') rawCodes.push('47мм');
      selectedHwItems.forEach(it => {
        const c = DOORLINE_HW_CODES[it.id] || '';
        if (c) c.split('/').filter(Boolean).forEach(p => rawCodes.push(p));
      });
      if (state.moldingColor) {
        const mLow = state.moldingColor.toLowerCase();
        if (mLow.includes('хром')) rawCodes.push('молдинг хром');
        else if (mLow.includes('черн') || mLow.includes('чёрн')) rawCodes.push('молдинг черн.');
        else if (mLow.includes('золот')) rawCodes.push('молдинг золото');
      }

      const uniqueCodeTokens = [...new Set(rawCodes.filter(Boolean))];
      const codesStr = uniqueCodeTokens.join('/');

      // Для 500 серии в базу уже входят: алюминиевая кромка хром с 2-х сторон и магнитный замок хром
      const baseNotes500 = [];
      if (is500Series) {
        const isBaseEdge500 = (eMode === 'alu_chrome') && (!dlEdgeInfo || dlEdgeInfo.effSides === '2');
        const customLockIds = new Set(['dl_hw_9', 'dl_hw_10', 'dl_hw_11', 'dl_hw_12', 'dl_hw_13', 'dl_hw_14', 'dl_hw_16']);
        const hasCustomLock = selectedHwItems.some(it => customLockIds.has(it.id));
        if (isBaseEdge500) baseNotes500.push('(хром2х)');
        if (!hasCustomLock) {
          baseNotes500.push('(з.хром)');
          dlBase500LockIncluded = true;
        }
      }

      const fullSpecStr = [codesStr, ...baseNotes500].filter(Boolean).join(' ');
      const tagSpecStr = [
        uniqueCodeTokens.length ? '/' + codesStr : '',
        ...baseNotes500
      ].filter(Boolean).join(' ');

      formattedDoorName = [cleanModelCode, openingCode, fullSpecStr, coatingLabel]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      tagModelName = tagSpecStr
        ? `${cleanModelCode}<br/><span style="font-size:18px;">${tagSpecStr}</span>`
        : cleanModelCode;

      const cleanEdgeLabel = (hasEdge && eMode !== 'none')
        ? edgeText.replace(/\s*\([^\)]*\)/g, '').trim()
        : '';
      tagColorName = cleanEdgeLabel
        ? `${coatingLabel} / кромка ${cleanEdgeLabel}`
        : coatingLabel;
    } else {
      const wsColorShort = selectedCoating?.color || coatingLabel;
      const wsCleanModel = normalizeDoorPrefix(effectiveVariantName, modelHasGlazing(model));
      formattedDoorName = [
        wsCleanModel,
        `${sizeRes.effW}×${sizeRes.effH}`,
        state.reverseMode ? 'РЕВЕРС' : '',
        `${wsColorShort}${enamelExtraText}`
      ].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    }

    const sizeQuoteLine = state.factory === 'doorline'
      ? `Размер полотна: ${sizeRes.effW}×${sizeRes.effH} мм (проём ${openingCode})`
      : `Размер полотна: ${sizeRes.effW}×${sizeRes.effH} мм`;

    const quoteLines = [
      formattedDoorName,
      sizeQuoteLine,
      `Толщина: ${thicknessText}`,
      ...(state.reverseMode ? ['Открывание: РЕВЕРС (обратное)'] : []),
      `Кромка: ${edgeText}`,
      ...(dlBase500LockIncluded ? ['Замок: магнитный хром (входит в базу 500 серии)'] : []),
      ...(state.moldingColor ? [`Молдинг: ${state.moldingColor}`] : []),
      `Полотно: ${fmtRub(retailLeaf)}`
    ];
    if (sizeWarnings.length > 0) quoteLines.push(`Примечание по размеру: ${sizeWarnings.join('; ')}`);
    if (factorySmart > 0) quoteLines.push(`${smartLabel}: ${fmtRub(factorySmart * multiplier)}`);
    if (factoryFramuga > 0) quoteLines.push(`Фрамуга (${framugaLabel}): ${fmtRub(factoryFramuga * multiplier)}`);
    if (factoryHw > 0) quoteLines.push(`Врезка и фурнитура (${hwCleanName}): ${fmtRub(retailHw)}`);
    if (isSet) {
      if (factoryBox > 0) quoteLines.push(`${boxLabel}: ${fmtRub(retailBox)}`);
      if (factoryCasings > 0) quoteLines.push(`${casingsLabel}: ${fmtRub(retailCasings)}`);
      if (factoryExt > 0) quoteLines.push(`${extLabel}: ${fmtRub(retailExt)}`);
    }
    quoteLines.push(`Итого за 1 шт.: ${fmtRub(retailUnit)}`);
    if (setsQty > 1) quoteLines.push(`Итого за заказ (${setsQty} шт.): ${fmtRub(retailOrder)}`);
    window.__LAST_QUOTE_TEXT = quoteLines.join('\n');

    window.__LAST_TAG_DATA = {
      factory: state.factory,
      modelName: tagModelName,
      colorName: tagColorName,
      coatingDesc: tagCoatingType,
      leafPriceStr: fmtRub(retailLeaf),
      boxPriceStr: isSet && retailBox > 0 ? `${fmtRub(retailBox)} / комплект` : '—',
      casingPriceStr: isSet && retailCasings > 0 ? `${fmtRub(retailCasings)} / комплект` : '—',
      setPriceStr: fmtRub(retailUnit),
      setsQty
    };
  }

  function runSearch(q) {
    ensureControlsAndContainers();
    const box = document.getElementById('searchResults');
    if (!box) return;
    const query = String(q || '').trim().toLowerCase();
    if (!query) { box.classList.add('hidden'); box.innerHTML = ''; return; }

    const matches = [];
    (DB.collections || []).forEach((col, cIdx) => {
      (col.models || []).forEach(m => {
        const varMatch = (m.variants || []).some(v => (v.full_name || '').toLowerCase().includes(query));
        const st = (m.search_text || `${col.name} ${m.code}`).toLowerCase();
        if (st.includes(query) || varMatch || (m.code || '').toLowerCase().includes(query) || (col.name || '').toLowerCase().includes(query)) {
          matches.push({ cIdx, colName: col.name, model: m });
        }
      });
    });

    box.innerHTML = '';
    if (!matches.length) {
      box.innerHTML = '<div class="search-item"><span>Ничего не найдено</span></div>';
      box.classList.remove('hidden');
      return;
    }

    matches.slice(0, 25).forEach(item => {
      const div = document.createElement('div');
      div.className = 'search-item';
      div.innerHTML = `<div><strong>${item.model.code}</strong> <span class="search-item-col">(${item.colName})</span></div><span class="search-item-col">Открыть →</span>`;
      div.addEventListener('click', () => {
        box.classList.add('hidden');
        selectCollection(item.cIdx, item.model.id);
      });
      box.appendChild(div);
    });
    box.classList.remove('hidden');
  }

  function ensureDevModeSettingsControl() {
    const settingsStep = document.getElementById('settingsStep');
    if (!settingsStep || document.getElementById('devModeChkWrap')) return;
    const fChk = document.getElementById('showFactoryChk');
    const anchor = fChk?.closest('label, .check-row, div') || settingsStep.firstElementChild;

    const wrap = document.createElement('label');
    wrap.id = 'devModeChkWrap';
    wrap.className = 'check-row';
    wrap.style.cssText = 'display:flex;align-items:center;gap:8px;margin-top:8px;cursor:pointer;';
    wrap.innerHTML = `<input type="checkbox" id="devModeChk" ${state.devMode ? 'checked' : ''} /><span>Режим разработчика (маски, подгонка, тех. статусы фото)</span>`;

    if (anchor && anchor.parentNode === settingsStep) {
      settingsStep.insertBefore(wrap, anchor.nextSibling);
    } else {
      settingsStep.appendChild(wrap);
    }

    const lockBtn = document.createElement('button');
    lockBtn.type = 'button';
    lockBtn.id = 'btnLockDevMode';
    lockBtn.style.cssText = 'width:100%;margin-top:8px;padding:8px 12px;border-radius:8px;border:1px solid #30363d;background:#1f2630;color:#fca5a5;font-size:12.5px;font-weight:700;cursor:pointer;';
    lockBtn.textContent = '🔒 Выйти в обычный режим (закрыть PIN)';
    lockBtn.addEventListener('click', () => {
      state.unlocked = false;
      state.devMode = false;
      state.showFactoryPrice = false;
      syncDevModeUi();
      recalculate();
      document.getElementById('pinModal')?.classList.add('hidden');
    });
    settingsStep.appendChild(lockBtn);
  }

  function openPinModal() {
    const modal = document.getElementById('pinModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    document.getElementById('pinError')?.classList.add('hidden');
    const pinInput = document.getElementById('pinInput');
    if (pinInput) pinInput.value = '';
    ensureDevModeSettingsControl();
    if (state.unlocked) {
      document.getElementById('pinStep')?.classList.add('hidden');
      document.getElementById('settingsStep')?.classList.remove('hidden');
      const mInp = document.getElementById('markupInput');
      const fChk = document.getElementById('showFactoryChk');
      const dChk = document.getElementById('devModeChk');
      if (mInp) mInp.value = state.markupPct;
      if (fChk) fChk.checked = state.showFactoryPrice;
      if (dChk) dChk.checked = state.devMode;
    } else {
      document.getElementById('pinStep')?.classList.remove('hidden');
      document.getElementById('settingsStep')?.classList.add('hidden');
    }
  }

  function bindEvents() {
    const sInput = document.getElementById('searchInput');
    if (sInput) {
      sInput.addEventListener('input', e => runSearch(e.target.value));
      sInput.addEventListener('focus', e => { if (e.target.value.trim()) runSearch(e.target.value); });
    }

    document.getElementById('btnClearSearch')?.addEventListener('click', () => {
      if (sInput) sInput.value = '';
      runSearch('');
    });

    document.querySelectorAll('#typeTabs .type-tab, .type-tab[data-type]').forEach(btn => {
      btn.addEventListener('click', () => setCoatingType(btn.dataset.type));
    });

    document.getElementById('btnModeLeaf')?.addEventListener('click', () => setCalcMode('leaf'));
    document.getElementById('btnModeSet')?.addEventListener('click', () => setCalcMode('set'));

    document.getElementById('smartThresholdChk')?.addEventListener('change', e => {
      state.smartThreshold = Boolean(e.target.checked);
      syncSmartThresholdState();
      recalculate();
    });

    document.getElementById('framugaChk')?.addEventListener('change', () => {
      populateFramugaSelect();
      updateDoorPreviewImage();
      recalculate();
    });

    document.addEventListener('click', (e) => {
      if (e.target.closest('#btnPrintPriceTag')) { renderAndOpenPrintTags(); return; }
      if (e.target.closest('#modelImg') || e.target.closest('.hero-img-box')) { openLightbox(); return; }
      const searchBox = document.getElementById('searchResults');
      if (searchBox && !searchBox.classList.contains('hidden') && !e.target.closest('.search-wrap') && !e.target.closest('#searchResults')) {
        searchBox.classList.add('hidden');
      }
      const typeBtn = e.target.closest('[data-type]');
      if (typeBtn && typeBtn.dataset.type) { setCoatingType(typeBtn.dataset.type); return; }
      if (e.target.closest('#btnModeLeaf')) { setCalcMode('leaf'); return; }
      if (e.target.closest('#btnModeSet')) { setCalcMode('set'); }
    });

    document.getElementById('variantSelect')?.addEventListener('change', e => {
      state.variantIdx = Number(e.target.value) || 0;
      state.glassSubIdx = 0;
      state.previewFocus = 'glazing';
      const curM = getCurrentModel();
      renderGlassSubOptionsUi(curM);
      if (curM && Array.isArray(curM.variants) && curM.variants.some(v => hasFlMarker(v.full_name)) && curM.variants.some(v => !hasFlMarker(v.full_name))) {
        renderColorsForType();
      }
      updateDoorPreviewImage();
      recalculate();
    });

    document.getElementById('colorSelect')?.addEventListener('change', e => {
      state.coatingId = e.target.value;
      state.previewFocus = 'film';
      if (state.factory === 'doorline') {
        const opt = e.target.selectedOptions?.[0];
        if (opt?.dataset?.tier) state.coatingType = opt.dataset.tier;
        if (opt?.dataset?.filmName) state.doorlineFilmName = opt.dataset.filmName;
        refreshPogonazhSelects();
      } else if (state.coatingType === 'enamel') {
        const cObj = getSelectedCoatingObj();
        const rSel = document.getElementById('ralModeSelect');
        if (cObj && cObj.isPhotoEnamel && rSel) {
          rSel.value = cObj.isIndividualRal ? 'ral_single' : 'standard';
        }
      }
      updateCoatingRestrictionMessage();
      updateDoorPreviewImage();
      recalculate();
    });

    document.getElementById('boxSelect')?.addEventListener('change', () => {
      const bTxt = (document.getElementById('boxSelect')?.selectedOptions?.[0]?.textContent || '').toLowerCase();
      const cQtyEl = document.getElementById('casingQty');
      if (cQtyEl) {
        if (bTxt.includes('invisible') || bTxt.includes('secret') || bTxt.includes('алюминиев')) {
          cQtyEl.value = '0';
        } else if (Number(cQtyEl.value) === 0) {
          cQtyEl.value = '5';
        }
      }
      syncThicknessForFactoryAndBox();
      populateCasingsForSelectedBox();
      updateBoxQtyVisibility();
      recalculate();
    });

    document.getElementById('thicknessSelect')?.addEventListener('change', () => {
      syncEdgeFieldVisibility(getCurrentCollection());
      updateDoorPreviewImage();
      recalculate();
    });

    document.getElementById('edgeSelect')?.addEventListener('change', () => {
      updateDoorlineEdgeSidesUi();
      updateDoorPreviewImage();
    });

    document.getElementById('heightInput')?.addEventListener('change', () => {
      refreshPogonazhSelects();
      recalculate();
    });

    ['ralModeSelect', 'twoToneEnamelChk', 'widthInput', 'heightInput',
     'edgeSelect', 'kp58Chk', 'moldingChk', 'hardwareSelect',
     'smartThresholdModelSelect', 'smartCutOnlyChk', 'framugaSelect', 'framugaHeightInput', 'framugaQty', 'boxQty',
     'casingSelect', 'casingQty', 'extSelect', 'extQty', 'setsQty'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', recalculate);
      el.addEventListener('change', recalculate);
    });

    const brandTitle = document.getElementById('brandTitle') || document.querySelector('.brand-title');
    if (brandTitle) {
      brandTitle.addEventListener('dblclick', openPinModal);
      let tapCount = 0, tapTimer = null;
      brandTitle.addEventListener('touchend', () => {
        tapCount++;
        clearTimeout(tapTimer);
        if (tapCount >= 3) { tapCount = 0; openPinModal(); }
        else tapTimer = setTimeout(() => { tapCount = 0; }, 600);
      });
    }

    document.getElementById('btnCloseModal')?.addEventListener('click', () => document.getElementById('pinModal')?.classList.add('hidden'));

    document.getElementById('btnUnlockPin')?.addEventListener('click', () => {
      const val = document.getElementById('pinInput')?.value.trim();
      if (val === String(DB?.meta?.pin_code || '2304')) {
        state.unlocked = true;
        state.showFactoryPrice = true;
        state.devMode = true;
        ensureDevModeSettingsControl();
        syncDevModeUi();
        recalculate();
        document.getElementById('pinStep')?.classList.add('hidden');
        document.getElementById('settingsStep')?.classList.remove('hidden');
        const mInp = document.getElementById('markupInput');
        const fChk = document.getElementById('showFactoryChk');
        const dChk = document.getElementById('devModeChk');
        if (mInp) mInp.value = state.markupPct;
        if (fChk) fChk.checked = state.showFactoryPrice;
        if (dChk) dChk.checked = state.devMode;
      } else {
        document.getElementById('pinError')?.classList.remove('hidden');
      }
    });

    document.getElementById('btnSaveSettings')?.addEventListener('click', () => {
      const newPct = Number(document.getElementById('markupInput')?.value);
      if (!Number.isNaN(newPct) && newPct >= 0) state.markupPct = newPct;
      state.showFactoryPrice = Boolean(document.getElementById('showFactoryChk')?.checked);
      const dChk = document.getElementById('devModeChk');
      if (dChk) state.devMode = Boolean(dChk.checked);
      syncDevModeUi();
      recalculate();
      document.getElementById('pinModal')?.classList.add('hidden');
    });

    document.getElementById('btnCopyQuote')?.addEventListener('click', async () => {
      if (!window.__LAST_QUOTE_TEXT) return;
      try {
        await navigator.clipboard.writeText(window.__LAST_QUOTE_TEXT);
        const fb = document.getElementById('copyFeedback');
        if (fb) {
          fb.classList.remove('hidden');
          setTimeout(() => fb.classList.add('hidden'), 2500);
        }
      } catch (_) {}
    });
  }

  function mergeGlassVariantModels(db) {
    if (!db || !Array.isArray(db.collections)) return;
    // Суффиксы видов стёкол и зеркал, которые должны быть вариантами остекления внутри базовой модели
    const glassSuffixRe = /\s+(?:etereo\s*glass|dragon\s*glass|фацет(?:\s+сатинат|\s+зеркальный)?|рифл[её]н[а-я]*|рефл[её]н[а-я]*|стекло\b.*|зеркало\b.*)$/i;

    db.collections.forEach(col => {
      if (!Array.isArray(col.models) || col.models.length < 2) return;
      const byBaseCode = new Map();
      const mergedList = [];

      // Сначала регистрируем базовые модели (без суффикса стекла/зеркала)
      col.models.forEach(m => {
        const rawCode = String(m.code || '').trim();
        const baseCode = rawCode.replace(glassSuffixRe, '').trim();
        const key = baseCode.toLowerCase().replace(/\s+/g, ' ');
        if (rawCode === baseCode && !byBaseCode.has(key)) {
          const clone = {
            ...m,
            variants: Array.isArray(m.variants) ? [...m.variants] : [],
            notes: Array.isArray(m.notes) ? [...m.notes] : []
          };
          byBaseCode.set(key, clone);
          mergedList.push(clone);
        }
      });

      // Теперь объединяем модели с суффиксами стёкол/зеркал в их базовую модель
      col.models.forEach(m => {
        const rawCode = String(m.code || '').trim();
        const baseCode = rawCode.replace(glassSuffixRe, '').trim();
        const key = baseCode.toLowerCase().replace(/\s+/g, ' ');

        if (rawCode === baseCode) return; // уже добавлена выше

        let target = byBaseCode.get(key);
        if (!target) {
          // Если базовой модели без суффикса нет, создаём её на основе первой найденной
          target = {
            ...m,
            code: baseCode,
            full_title: `${col.name} — ${baseCode}`,
            variants: [],
            notes: Array.isArray(m.notes) ? [...m.notes] : []
          };
          byBaseCode.set(key, target);
          mergedList.push(target);
        }

        const extraVariants = Array.isArray(m.variants) ? m.variants : [];
        extraVariants.forEach(v => {
          const vName = String(v.full_name || '').trim();
          const labelWithCode = vName.toLowerCase().includes(rawCode.toLowerCase())
            ? vName
            : `${rawCode}${vName ? ' — ' + vName : ''}`;
          const exists = target.variants.some(tv => String(tv.full_name || '').trim().toLowerCase() === labelWithCode.toLowerCase());
          if (!exists) {
            target.variants.push({ ...v, full_name: labelWithCode });
          }
        });

        // Обновляем search_text, чтобы поиск по "Фацет" / "Etereo Glass" всё равно находил эту модель
        const addSearch = `${rawCode} ${m.search_text || ''}`.toLowerCase();
        target.search_text = `${target.search_text || ''} ${addSearch}`.trim();
      });

      col.models = mergedList;
    });
  }

  async function boot() {
    ensureControlsAndContainers();
    ensureGruntCatalogEntries();
    populateSmartThresholdSelect();
    populateFramugaSelect();
    bindEvents();
    setCoatingType('type1');
    setCalcMode('leaf');

    try {
      const idxRes = await fetch('photos_index.json?v=' + Date.now());
      if (idxRes.ok) {
        const idxData = await idxRes.json();
        loadPhotoIndexEntries(idxData);
      }
    } catch (_) {}

    try {
      const dlIdxRes = await fetch('photos_index_doorline.json?v=' + Date.now());
      if (dlIdxRes.ok) {
        const dlIdxData = await dlIdxRes.json();
        loadDoorlinePhotoIndexEntries(dlIdxData);
      }
    } catch (_) {}

    try {
      const res = await fetch('data.json?v=' + Date.now());
      if (res.ok) {
        const loaded = await res.json();
        if (loaded && Array.isArray(loaded.collections) && loaded.collections.length > 0) {
          mergeGlassVariantModels(loaded);
          DATABASES.weststyle = loaded;
        }
      }
    } catch (_) {}

    try {
      const resDl = await fetch('data_doorline.json?v=' + Date.now());
      if (resDl.ok) {
        const loadedDl = await resDl.json();
        if (loadedDl && Array.isArray(loadedDl.collections) && loadedDl.collections.length > 0) {
          DATABASES.doorline = loadedDl;
        }
      }
    } catch (_) {}

    state.markupPct = 60;
    const mInp = document.getElementById('markupInput');
    if (mInp) mInp.value = 60;

    await Promise.all([
      loadAllGlassMasks(),
      probeAndRegisterCustomManualPhotos()
    ]);
    switchFactory('weststyle');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
