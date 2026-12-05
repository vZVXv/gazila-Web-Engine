// Локальный реестр папки mods/ (работает и на file://, и на HTTP-сервере)
window.GAZILA_MOD_REGISTRY = [
  {
    id: 'bugfixes',
    name: 'Багфиксы оригинала (9 исправлений)',
    version: '1.0',
    author: 'Gazila Web Patch',
    description: 'Исправляет 9 багов оригинального JAR: рекорды соперников, перенос кириллицы, звук в паузе, следы крови, физику коллизий, дрожание пешеходов, лимит скорости и стрелки справки.',
    basePath: 'mods/bugfixes/',
    source: 'mods/bugfixes',
    enabled: true,
    script: 'mod.js'
  },
  {
    id: 'optimization',
    name: 'Оптимизация рендера и 60–120 FPS',
    version: '1.1',
    author: 'Gazila Web Patch',
    description: 'Запекает карту района в 1 слой, кэширует шрифты и повороты авто, ускоряет физику c.class без BigInt/GC и стабилизирует камеру для 30/60/120 FPS (поддерживает 16:9).',
    basePath: 'mods/optimization/',
    source: 'mods/optimization',
    enabled: true,
    script: 'mod.js'
  },
  {
    id: 'pc-controls',
    name: 'Нормальное ПК-управление машиной',
    version: '1.0',
    author: 'Gazila Web Patch',
    description: 'Исправляет инверсию руля при сдаче назад (влево = машина едет задом влево), заменяет 2-кратный мобильный газ/реверс на плавные педали W/S (удержание) и ускоряет отклик руля A/D.',
    basePath: 'mods/pc-controls/',
    source: 'mods/pc-controls',
    enabled: true,
    script: 'mod.js'
  },
  {
    id: 'widescreen-16-9',
    name: 'Широкий экран 16:9 (426×240)',
    version: '1.0',
    author: 'Gazila Web Patch',
    description: 'Расширяет игровой обзор до нативного 16:9 (426×240) без растягивания картинки, центрирует приборную панель и адаптирует стрелку, баннеры и камеру.',
    basePath: 'mods/widescreen-16-9/',
    source: 'mods/widescreen-16-9',
    enabled: true,
    script: 'mod.js'
  },
  {
    id: 'zvx-ui',
    name: 'ZVX UI (ПК-меню, выбор районов, гараж и помощь)',
    version: '1.2',
    author: 'ZVX',
    description: 'Полный ПК-интерфейс с нуля: рекомендация Автошколы, вкладка «Помощь» с иконками бонусов, диалоги подтверждения покупок/замены/продажи деталей и ставок, выбор районов, гараж и рейтинг.',
    basePath: 'mods/zvx-ui/',
    source: 'mods/zvx-ui',
    enabled: true,
    script: 'mod.js'
  },
  {
    id: 'debug-telemetry',
    name: 'Дебаг-инспектор рендера (F8)',
    version: '1.0',
    author: 'Gazila Web SDK',
    description: 'Собирает телеметрию текстур, клипов, OOB-спрайтов, ошибок drawImage и даёт переключатели 6 частей оптимизации на лету (кнопка 🛠 Дебаг / F8).',
    basePath: 'mods/debug-telemetry/',
    source: 'mods/debug-telemetry',
    enabled: false,
    script: 'mod.js'
  },
  {
    id: 'turbo-gazel',
    name: 'Турбо-Газель',
    version: '1.0',
    author: 'Gazila Web SDK',
    description: 'Увеличивает разгон, максимальную скорость и запас времени на 50%, добавляет индикатор TURBO.',
    basePath: 'mods/turbo-gazel/',
    source: 'mods/turbo-gazel',
    enabled: false,
    script: 'mod.js'
  },
  {
    id: 'rich-start',
    name: 'Стартовый капитал +50 000',
    version: '1.0',
    author: 'Gazila Web SDK',
    description: 'Выдаёт 50 000 в начале сессии для теста тюнинга и открытия районов, меняет строку загрузки.',
    basePath: 'mods/rich-start/',
    source: 'mods/rich-start',
    enabled: false,
    strings: { '52': 'ЗАГРУЗКА (MOD)...' },
    script: 'mod.js'
  }
];
