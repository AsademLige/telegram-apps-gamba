// Все настраиваемые значения мини-аппа: модель, камеры, физика призов, свет, звук, тайминги.

// Контракт glb: узлы ReelIn_1..3, Lever, ReelGlass; кольцо 8 слотов шагом 45° под REST_AZ/RING_AZ в slot_model.js; барабаны и рычаг крутятся вокруг +X от запечённых поз; анимаций в GLB нет.
export const MODEL_URL = './assets/slot.glb';

// Значение — номер слота кольца; порядок задаёт соответствие символов сервера (0=BAR, 1=🍒, 2=🍋, 3=777) лицам барабана, каждое лицо на кольце дважды.
export const REEL_SYMBOL_MAP = [0, 2, 1, 3];

export const FALLBACK_BETS = [5, 10, 20, 50, 100];

export const CAMERA_FOV = 34;
export const CAMERA_AZIMUTH = [0.62, 0.82];
// Наклон выше ~18° поднимает дальний край столешницы над деком в левом зазоре кадра.
export const CAMERA_TILT_DEG = 26;
export const CAMERA_RISE = 0.1;
const camGround = Math.hypot(CAMERA_AZIMUTH[0], CAMERA_AZIMUTH[1]);
export const CAMERA_POSITION = [
  CAMERA_AZIMUTH[0],
  camGround * Math.tan((CAMERA_TILT_DEG * Math.PI) / 180),
  CAMERA_AZIMUTH[1],
];
export const FIT_CROP = 1.08;
export const FIT_CROP_X = 0.98;
// Рычаг торчит вбок и утягивает центр силуэта за корпус, из-за чего корпус прижимается к левому краю.
export const FIT_CENTER_IGNORE = ['Lever'];
export const RESULT_CAM_ENABLED = true;
export const RESULT_FIT_NODES = ['WindowFrame', 'ReelIn_1', 'ReelIn_2', 'ReelIn_3'];
export const RESULT_CROP = 1.35;
export const RESULT_CROP_X = 0.98;
// Короче HOLD_MS: камера должна доехать к моменту чтения комбинации, а не догонять её.
export const RESULT_CAM_IN_TIME = 0.3;
// Индекс массива — число совпавших барабанов (0 и 1 — проигрыш); привязка к совпадениям, а не к ставке.
export const RESULT_CAM_HOLD_MS = [450, 450, 1200, 2100];
export const RESULT_CAM_HOLD_JACKPOT_MS = 2600;
export const RESULT_CAM_OUT_TIME = 0.36;
export const CAM_SNAP_ENABLED = true;
export const CAM_SNAP_POWER = 4;
export const RESULT_CAM_EARLY = true;
// Локальные координаты автомата, фасад = +z. Узла лотка в модели нет, точка наводки снята по мешу корпуса.
export const TRAY_TARGET_LOCAL = [0, -0.256, 0.135];
export const TRAY_DIR_LOCAL = [0.05, 0.82, 0.57];
export const TRAY_DIST = 0.95;
export const TRAY_CAM_IN_TIME = 0.3;
export const TRAY_CAM_HOLD_MS = 1500;
export const TRAY_CAM_OUT_TIME = 0.4;

export const PRIZE_PHYSICS = {
  // Крупнее — и на 30 fps монета проваливается сквозь дно лотка вместо отскока.
  SUB_STEP: 1 / 120,
  // Вкладка может спать десятки секунд: за один кадр prize не должен догонять время.
  MAX_STEP: 0.05,
  GRAVITY: 6.2,
  RESTITUTION: 0.16,
  FRICTION: 0.6,
  SPIN_DAMP: 1.6,
  ROLL_DAMP: 2.8,
  SETTLE_SPEED: 0.07,
  SETTLE_TIME: 0.22,
};

export const COIN_STREAM = {
  ENABLED: true,
  NAME: 'монеты',
  // В glTF диск уже лежит в XZ, толщина вдоль +Y — разворот по X ставит монету на ребро.
  ROT_DEG: [0, 0, 0],
  URL: './assets/coins.glb',
  // Шесть монет одной модели: золото, серебро и медь в двух рисунках. По одному
  // InstancedMesh на узел, выбор в кучке случайный. Пустой список слил бы все шесть
  // в одну сетку — и из лотка сыпался бы один монетный блин.
  VARIANTS: [
    'CoinGoldOld', 'CoinGoldNew',
    'CoinSilverOld', 'CoinSilverNew',
    'CoinCopperOld', 'CoinCopperNew',
  ],
  PER_AWARD: 1,
  // Потолок по кадрам: на крупной ставке сотни экземпляров роняют fps, сумма уже названа на дисплее.
  MAX: 24,
  // Пропорция живая: автомат ~0.7 юнита, монета ~3 см от его высоты.
  SIZE: 0.032,
  // Снято лучом по мешу корпуса: прорезь выдачи на y≈-0.20, z≈0.14. Внутри корпуса монета проступает на зелёной панели.
  SPAWN_LOCAL: [-0.02, -0.195, 0.125],
  // Снято лучом по мешу корпуса: настоящее дно y≈-0.315, столешница под ним -0.317.
  FLOOR_Y: -0.315,
  // Шире ±0.145..0.185 — и монеты переваливают за боковину корпуса.
  PAN_X: [-0.15, 0.115],
  // Задняя граница = плоскость панели (z≈0.136, замер лучом); передняя за срезом морды.
  PAN_Z: [0.125, 0.235],
  STREAM_STEP_S: 0.07,
  TOSS_SIDE: 0.42,
  TOSS_FORWARD: 0.5,
  TOSS_DOWN: 0.15,
  SPIN_SPEED: 14,
  REST_DEG: [0, 0, 0],
  COLLECT_TARGET: 'balance',
  LIFE_S: 3.4,
};

export const ENERGY_STREAM = {
  ENABLED: true,
  NAME: 'банки',
  ROT_DEG: [0, 0, 0],
  URL: './assets/energy.glb',
  // Сервер даёт 2..6 энергии за джекпот и ставку за мажор.
  PER_AWARD: 1,
  // Выше 8 — просадка кадров.
  MAX: 8,
  // Подобрано по кадру: банка влезает в окно лотка и не заслоняет горловину.
  SIZE: 0.09,
  // На долю выше монетной: банка длинная, её центр должен выходить из прорези целиком.
  SPAWN_LOCAL: [-0.02, -0.185, 0.125],
  // Пол лотка — геометрия корпуса, не размер приза; сам приз поднимается на половину своей высоты (restY в prize_model).
  FLOOR_Y: -0.315,
  PAN_X: [-0.135, 0.105],
  PAN_Z: [0.12, 0.235],
  STREAM_STEP_S: 0.11,
  TOSS_SIDE: 0.38,
  TOSS_FORWARD: 0.42,
  TOSS_DOWN: 0.18,
  SPIN_SPEED: 7,
  REST_DEG: [0, 0, 90],
  COLLECT_TARGET: 'energy',
  LIFE_S: 3.4,
};

export const TICKET_STREAM = {
  ENABLED: true,
  NAME: 'билеты',
  URL: './assets/ticket.glb',
  // В glTF билет лежит плашмя в XY (толщина вдоль Z) и подписан вверх ногами: -90° по X ставят толщу вдоль +Y и лицо к игроку, иначе «+1 см» читается вверх ногами.
  ROT_DEG: [-90, 0, 0],
  // 1 билет = 1 выигранный сантиметр: поток обязан совпадать с цифрой в счёте длины.
  PER_AWARD: 1,
  // 25 покрывают все реальные выдачи сервера: мажор на ставке 50 даёт до 21 см; дальше в лотке слои вместо пачки.
  MAX: 25,
  // Автомат ~0.7 юнита ≈ 65 см, значит 0.068 — бумажка ~6 см. Больше — десять бумажек не влезают в один слой.
  SIZE: 0.068,
  // Снято лучом по мешу корпуса: красное окно выдачи x[-0.007, 0.079], y[-0.171, -0.122], фасад z≈0.15. Монетная горловина ниже и левее — билет стартовал бы внутри корпуса.
  SPAWN_LOCAL: [0.036, -0.15, 0.156],
  FLOOR_Y: COIN_STREAM.FLOOR_Y,
  PAN_X: [-0.165, 0.13],
  PAN_Z: [0.115, 0.25],
  // У бумажки половина толщины — сотые доли миллиметра: без своего шага второй слой лёг бы в плоскость первого (z-fighting вместо кучи). 0.004 ≈ 4 мм стопки.
  STACK_LIFT: 0.004,
  STREAM_STEP_S: 0.09,
  TOSS_SIDE: 0.26,
  TOSS_FORWARD: 0.55,
  TOSS_DOWN: 0.05,
  SPIN_SPEED: 5,
  REST_DEG: [0, 0, 0],
  COLLECT_TARGET: 'length',
  LIFE_S: 3.4,
};

export const PRIZE_COLLECT_ENABLED = true;
export const PRIZE_COLLECT_TIME_S = 0.42;
export const PRIZE_COLLECT_STAGGER_S = 0.045;
export const PRIZE_COLLECT_DIST = 0.3;
export const PRIZE_COLLECT_ARC = 0.05;
// Амплитуды держатся заметно меньше половины высоты окна, иначе символы смазываются.
export const SHAKE_ENABLED = true;
export const SHAKE_AMPS = [0, 0, 0.005, 0.013];
export const SHAKE_TIME = 0.4;
export const SHAKE_FREQ = 34;

// Индексы массивов FLASH_* — число совпавших барабанов, 0 и 1 не используются. Полотно вспышки — внутри канваса перед камерой: светит на автомат, а не лежит прямоугольником поверх.
export const FLASH_ENABLED = true;
// Пики подобраны по рендеру: на 0.62 кадр выбеливался целиком, и комбинация не читалась ровно в момент, когда на неё смотрят.
export const FLASH_LEVELS = [0, 0, 0.22, 0.42];
export const FLASH_RISE_S = [0, 0, 0.05, 0.06];
export const FLASH_FALL_S = [0, 0, 0.2, 0.34];
export const FLASH_COLOR = 0xfff3d0;
// С запасом по ширине: при любом соотношении сторон полотно должно покрыть экран целиком.
export const FLASH_SIZE = [3.2, 2.4];

// Хромическая аберрация — постпроход (src/chromatic.js): сцена пишется в цель рендера,
// на канву уходит полноэкранный квад с расхождением красного и синего каналов.
export const CHROMATIC = {
  ENABLED: true,
  // Профиль кубический от оптического центра, поэтому в середине кадр остаётся резким.
  // На углу кадра 780×1688 сила 0.012 даёт ~3.4 px расхождения, то есть по ±1.7 px каналу.
  STRENGTH: 0.012,
  CENTER: [0.5, 0.5],
  // MSAA цели: без него декор и корпус автомата теряют сглаживание, которое даёт antialias у рендерера.
  SAMPLES: 4,
};

export const REEL_HIGHLIGHT_ENABLED = true;
// Тот же тон, что у BET_WIN_SHIMPER_COLOR: выдача и цифра выигрыша горят одним цветом. Символы не перекрашиваются — их эмиссия привязана к их же картинке.
export const REEL_HIGHLIGHT_COLOR = 0xffd75e;
// Пики заданы относительно штатной эмиссии: в glTF символ уже светится на 0.7, поэтому 1.0 — его спокойное состояние. ACES-тонмаппинг съедает верхи: на 3.4 значок лишь чуть теплел.
export const REEL_GLOW_IMAGE_PEAK = 9.0;
// Вместе с REEL_HIGHLIGHT_PULSE_MIN (0.3 + 8.7 × 0.08) даёт в провале ровно штатную яркость символа, не гасит его ниже.
export const REEL_GLOW_IMAGE_TROUGH = 0.3;
// Корпус и подложка вспыхивают от нуля: своей эмиссии в glTF у них нет. Держатся ниже символа — полупрозрачные символы лежат поверх, на равных пиках колонка тонет в цветном пятне.
export const REEL_GLOW_BODY_PEAK = 0.45;
export const REEL_HIGHLIGHT_PULSE_S = 0.62;
export const REEL_HIGHLIGHT_PULSE_MIN = 0.08;
export const REEL_HIGHLIGHT_HOLD_MS = 2600;
// Обводка рычага уходила за край экрана (силуэт на 399 пикселях из 390), поэтому сдвиг выключен.
export const FIT_SHIFT_X = 0.0;
export const MACHINE_FACE_FACTOR = 1.0;
// Зона держит дек над баннером результата (26px + safe-area, ~70px) и вне системного жеста. Замер на 768×1024: при 0.06 дек вставал на 947…986 из 1024 — баннер ложился на кнопку спина.
export const FIT_BOTTOM_CLEARANCE = 0.11;
export const FIT_NODES = ['texture_pbr_v128', 'WindowFrame', 'ReelIn_1', 'ReelIn_2', 'ReelIn_3', 'Lever', 'Lamp'];
// Модель отсканирована со стола: нижняя граница экрана игры — панель кнопок (её низ на −0.044), всё ниже только раздувает габарит и уводит камеру вдаль. null = считать все вершины.
export const FIT_EXCLUDE_BELOW_Y = -0.05;

export const KEY_LIGHT_COLOR = 0xfff1d6;
export const KEY_LIGHT_INTENSITY = 1.75;
export const KEY_LIGHT_DIR = [0.22, 1.0, 0.9];
export const RIM_LIGHT_INTENSITY = 0;
export const RIM_LIGHT_COLOR = 0x9fc0ff;
export const RIM_LIGHT_DIR = [-0.6, 0.5, -0.9];
// Рассеивающий свет — главная причина светлого нутра: он ровняет внутренность с фасадом. Небо чуть теплее земли.
export const HEMI_SKY_COLOR = 0x8fa6c8;
export const HEMI_GROUND_COLOR = 0x0d0b08;
export const HEMI_INTENSITY = 0.08;
// Ниже 0.2 хром читается дешёвой пластмассой, выше — подсвечивает барабаны изнутри. Отражения стекла держатся на GLASS_ENV_INTENSITY, не на этой доле.
export const ENV_INTENSITY = 0.22;

// Стенку нельзя задвинуть за внутреннюю стенку корпуса — перестанет закрывать. Проверено кадром: на z −0.058 зелёный пол виден целиком, на z 0.02 исчезает, барабаны ещё не обрезаются.
export const REEL_BACKDROP_ENABLED = true;
export const REEL_BACKDROP = {
  center: [-0.025, 0.03, 0.02],
  size: [0.32, 0.19, 0.03],
  color: '#0a0c0b',
};
export const WINDOW_FRAME_TINT = '#2c2e31';

export const MACHINE_SHADOW_ENABLED = true;
export const SHADOW_MAP_SIZE = 1024;
export const SHADOW_SOFTNESS = 4;
// Против «прыщей» самозатенения на рваной сетке скана.
export const SHADOW_NORMAL_BIAS = 0.012;

// Стекло в модели при opacity 0.12 читалось дырой; свои GLASS_* и envMapIntensity возвращают ему блик и отражения комнаты, не поднимая ENV_INTENSITY всему металлу.
export const GLASS_SHINE_ENABLED = true;
export const GLASS_OPACITY = 0.13;
export const GLASS_ROUGHNESS = 0.04;
export const GLASS_CLEARCOAT = 1.0;
export const GLASS_CLEARCOAT_ROUGHNESS = 0.06;
export const GLASS_ENV_INTENSITY = 3.0;
// У стекла в GLB нет UV, поэтому полосы живут на своей плоскости по габариту стекла, а не в его текстуре.
export const GLASS_GLINT_ENABLED = true;
export const GLASS_GLINT_OPACITY = 0.4;
export const GLASS_GLINT_ANGLE_DEG = 26;
export const GLASS_GLINT_DRIFT = 0.012;
export const GLASS_GLINT_INSET = 0.97;
// Итог полосы = alpha × GLASS_GLINT_OPACITY: при силе узкой выше ~0.3 луч читается царапиной на стекле.
export const GLASS_GLINT_BANDS = [
  { at: 0.24, width: 0.2, alpha: 0.4 },
  { at: 0.66, width: 0.08, alpha: 0.75 },
  { at: 0.75, width: 0.03, alpha: 0.5 },
];

export const DICE_ENABLED = true;
export const DICE_URL = './assets/dice.glb';
// Вторая кость — другая версия той же модели: сетка, развёртка и расположение очков совпадают, поэтому DICE_FACE_VALUE справедлив для обеих.
export const DICE_ALT = { ENABLED: true, URL: './assets/dice_black.webp', INDEX: 1 };
export const DICE_STAGE_POS = [1.15, -0.14, 0.0];
export const DICE_PIVOT = [0.58, -0.02, 0.0];
export const DICE_TURN_TIME = 0.55;

export const MODE_FADE_ENABLED = true;
// Короче DICE_TURN_TIME: уходящая сцена должна погаснуть к середине хода, иначе в кадр попадает полусвет.
export const MODE_FADE_TIME = 0.26;
export const MODE_FADE_DARK = 0.0;
export const MODE_FADE_LAG = 0.22;
// Программа материала собирается лениво в первом кадре, число ламп входит в её ключ. Замер: первый кадр в костях 105 мс против 5 мс у соседних — обе позы света рендерятся под экраном загрузки.
export const PRIME_DICE_ENABLED = true;
export const PRIME_DICE_DT = 1 / 1000;
export const DICE_FIT_CROP = 0.96;
export const DICE_FIT_BOTTOM_CLEARANCE = 0.16;
// Мёртвая зона нужна, пока ставка живёт на панели предсказаний; когда её заменяют карты, поле возвращаем сцене — иначе камера отъезжает за колоду дальше края экрана.
export const DICE_FIT_BOTTOM_CLEARANCE_CARDS = 0.05;
export const DICE_FACE_CAMERA = true;
export const DICE_STAGE_YAW_DEG = 0;
// Снято рендером: каждую ось поочерёдно ставили вверх и считали точки верхней грани. Сходится с правилом реального кубика — противоположные грани в сумме 7.
export const DICE_FACE_VALUE = { 'x+': 2, 'x-': 5, 'y+': 6, 'y-': 1, 'z+': 3, 'z-': 4 };
// От поддона остались невидимые стенки: поле — квадрат, вписанный в площадку стола, иначе пара встаёт на склон ткани.
export const DICE_TRAY = {
  inner: [0.27, 0.27],
  // Дальняя стенка поля остаётся за дальними кончиками карт: 0.14 + 0.135 против 0.330 у веера, иначе кость ложится на карту.
  center: [0.0, 0.14],
};
export const DICE_TABLE_URL = './assets/pool_table.glb';
export const DICE_TABLE_FIT = {
  // Площадка диска в модели 0.24 юнита: на 1.6 её диаметр 0.30 укрывает пару костей.
  scale: 1.6,
  // Верх диска в собственных координатах модели: на эту высоту × масштаб стол опускается в плоскость пола, иначе кости стоят над столом или тонут в ткани.
  top: 0.525,
  offset: [0, 0, 0],
  // Ниже 0 начинается висящее под столом дно мешка: по его вершинам камера отъехала бы вдвое дальше, кости стали бы точками.
  fitCutY: 0,
};
export const DICE_TABLE_FELT = {
  ENABLED: true,
  NODE: 'RedDisc',
  // Замер кадра: нижняя строка попадает на плоскость площадки в z≈0.67, ближний край диска — 0.192, поэтому выступ 0.60 уводит границу за кадр.
  OVERHANG: 0.60,
  // 1 — круг остаётся кругом (полуоси 0.12×0.12). Поперёк запас есть: полуось разросшегося сукна 0.49 против полширины кадра 0.174, край уходит за кадр так же, как ближний.
  SPREAD: 1,
};
// Сукно вне кадрирования: весь его смысл в выходе за нижний край кадра, по его вершинам камера вернула бы границу в середину экрана.
export const DICE_FIT_EXCLUDE_NODES = ['RedDisc'];
// INTENSITY — в канделах (three r166, decay=2), яркость подбиралась рендером. Слои лампе не ограничитель: она светит всему, что видит камера.
export const DICE_SPOT_ENABLED = true;
export const DICE_SPOT = {
  COLOR: 0xffe6bd,
  INTENSITY: 2.6,
  POS: [0.0, 0.5, 0.12],
  TARGET: [0.0, 0.0, 0.14],
  // Пятно на полу = высота × tan(угла): 0.5 × tan(24°) ≈ 0.22 против радиуса площадки 0.19, край пятна ложится за диск. Мягкий край размазан на весь конус — угол и INTENSITY растут вместе с PENUMBRA.
  ANGLE_DEG: 24,
  PENUMBRA: 1,
  DECAY: 2,
  DISTANCE: 0,
};
export const DICE_KEY_LIGHT_INTENSITY = 0.3;
export const DICE_KEY_LIGHT_DIR = [0.2, 1.0, 0.85];
export const DICE_HEMI_INTENSITY = 0.015;
export const DICE_TABLE_ENV_INTENSITY = 0.12;
// Луч нельзя обрезать слоями — в three прожектор светит всему, что видит камера, и учитывает только слои камеры. Поэтому темноту по краям даёт затемнённое альбедо ткани.
export const DICE_TABLE_BAG_DIM = 0.25;
export const DICE_TABLE_BAG_NODES = ['BagInner', 'BagOuter'];
export const DICE_GRAVITY = 2.4;
export const DICE_RESTITUTION = 0.34;
export const DICE_FRICTION = 0.66;
export const DICE_ROLL_FRICTION = 4.5;
export const DICE_TOSS_HEIGHT = 0.16;
export const DICE_TOSS_UP = 0.42;
export const DICE_TOSS_SIDE = 0.16;
export const DICE_SPIN_SPEED = 16;
export const DICE_SECOND_DELAY = 0.12;
export const DICE_SETTLE_SPEED = 0.03;
export const DICE_SETTLE_SPIN = 1.6;
export const DICE_SETTLE_FRAMES = 10;
export const DICE_SETTLE_SNAP_TIME = 0.16;
// Запас между гранями костей при расталкивании пары, в долях половины кости: 0 — кости
// соприкасаются вплотную. Прежний смысл (минимальное расстояние между центрами) позволял
// углам входить друг в друга: кубы начинают пересекаться раньше, чем сойдутся центры.
export const DICE_PAIR_GAP = 0.05;
// Серверное значение не подменяется: начальные условия перебираются вхолостую, пока прогон не даст нужные грани, а живой показ повторяет найденный бросок шаг в шаг (тот же интегратор и подшаг).
export const DICE_PHYSICS = {
  ENABLED: true,
  // I = 0.6667·m·a² (куб, m=1). Тензор изотропен, поэтому импульс в точке касания считается без переноса инерции в мировые оси.
  INERTIA: 0.6667,
  // В долях половины кости: настройка не зависит от масштаба модели.
  CONTACT_EPS: 0.02,
  // Медленнее порога удар неупругий: иначе кость дрожит на месте бесконечными микроотскоками.
  BOUNCE_MIN_SPEED: 0.12,
  BOUNCE: 0.42,
  FRICTION: 0.72,
  // Войлок съедает вращение, которого нет у идеального тела: без этого кость крутилась бы на месте до дедлайна прогона.
  CONTACT_SPIN_DAMP: 4.2,
  AIR_SPIN_DAMP: 0.25,
  // Косинус отклонения нормали верхней грани от вертикали (0.9877 ≈ 9°): пока кость не легла плашмя, покой не наступил — на ребре бросок ещё не закончен.
  FLAT_DOT: 0.9877,
  // Держатся заметно строже DICE_SETTLE_*: иначе финал подбора обрывается на ещё качающейся кости.
  REST_SPEED: 0.012,
  REST_SPIN: 0.25,
  MAX_SETTLE_S: 2.2,
  DIE_TRIES: 60,
  // Кости разнесены по дорожкам, поэтому одиночный подбор почти всегда совпадает с парным: доля перепроверок ~0.03 по замеру.
  PAIR_TRIES: 4,
  // Отклик пары кубов (SAT-контакт): кость о кость звонче и неупругей, чем о войлок.
  PAIR_BOUNCE: 0.24,
  PAIR_BOUNCE_MIN: 0.10,
  PAIR_FRICTION: 0.55,
  // Проникновение меньше порога не правится: иначе кости дрожат, коснувшись друг друга гранью.
  PAIR_SLOP: 0.03,
  // Проникновение убирается целиком за подшаг: при 0.8 остаток в 0.11·half был виден как срезанный
  // угол на кадре быстрого сближения, а две итерации расталкивания его всё равно добирают.
  PAIR_CORRECTION: 1.0,
  LANES: [-0.052, 0.052],
  LANE_JITTER: 0.014,
};
// Поток живёт в локальных координатах лотка: его пол и стенки считаются от площадки стола, а не от лотка корпуса.
export const DICE_COIN_STREAM = {
  ENABLED: true,
  NAME: 'монеты костей',
  URL: COIN_STREAM.URL,
  VARIANTS: COIN_STREAM.VARIANTS,
  ROT_DEG: [0, 0, 0],
  PER_AWARD: 1,
  // Ставка 100 на «Ровно 7» платит 55 — потолок выше щедрейшего ответа сервера, иначе горсть молча обрезалась бы.
  MAX: 60,
  SIZE: COIN_STREAM.SIZE,
  // y=0 в группе лотка — верх диска площадки, на который садятся кости; на половину толщины монета поднимается сама.
  FLOOR_Y: 0,
  PAN_X: [-0.13, 0.13],
  PAN_Z: [-0.13, 0.13],
  BURST_SIDE: 0.45,
  BURST_UP: 1.3,
  BURST_SPIN: 9,
  HOLD_MS: 900,
  COLLECT_STAGGER_S: 0.02,
  COLLECT_TARGET: 'balance',
  LIFE_S: 6,
};
// Взрыв бьёт из самой кости, поэтому своей высоты падения у горсти нет: сверху падают новые
// кости, когда счёт уже докручен. Замер проекцией на позе костей: старт на HEIGHT 0.46 с
// разбросом даёт NDC y 1.44–1.51, то есть кость входит в кадр сверху, а не проступает на сукне.
// DOWN_SPEED даёт вход уже летящей костью. ENABLED=false — прежний мгновенный возврат пары.
export const DICE_REDROP = {
  ENABLED: true,
  HEIGHT: 0.46,
  HEIGHT_JITTER: 0.10,
  DOWN_SPEED: 1.05,
  SIDE_SPEED: 0.12,
  SPREAD: 0.02,
  // PHYSICAL=true — падение идёт тем же честным телом, что и бросок: кость цепляет сукно углом,
  // доворачивается моментом импульса и ложится той гранью, какой легла. Доводки нет — сервер для
  // новых костей грани не заказывал. false — материальная точка с прежней доводкой.
  PHYSICAL: true,
  // Страховка короче бросковой: зависшую в качании кость надо уложить, не дожидаясь 6 секунд.
  DEADLINE_S: 2.6,
  // Скорость вращения держится низкой нарочно: в покое кость остаётся, когда omega падает ниже
  // REST_SPIN, а на сукне она гаснет по CONTACT_SPIN_DAMP — на 9 кость «докручивалась» бы ещё
  // полсекунды после посадки, и хвост финала растягивался бы на пустом месте.
  SPIN: 6,
  SECOND_DELAY_S: 0.1,
};
// Ключи = DICE_ACTIONS в api/gamba.py; порядок обязан совпадать с порядком плиток DICE_CARD_TILES и с действиями сервера.
export const DICE_CHOICES = ['smaller', 'equal', 'bigger'];
export const DICE_CHOICE_LABELS = { smaller: 'Меньше 7', equal: 'Ровно 7', bigger: 'Больше 7' };
export const DICE_DEFAULT_CHOICE = 'smaller';
// Карты вместо панели ставок: три карты веером — это предсказания из DICE_CHOICES, колода их раздаёт и собирает обратно. Номера плиток — в DICE_CARD_TILES, менять вместе.
export const DICE_CARDS = {
  ENABLED: true,
  MODEL_URL: './assets/card.glb',
  // Декаль надписи лежит в атласе модели 2×2: четыре плитки, три заняты предсказаниями (DICE_CARD_TILES); пульс подсказки приходит на лицо.
  NODE_FACE: 'Card',
  NODE_TEXT: 'CardText',
  NODE_BACK: 'CardBack',
  // 0.086 ≈ вдвое против ребра кости (0.05): надпись читается, стол не покерный.
  WIDTH: 0.086,
  PULSE_COLOR: '#ffd98a',
  // Карты лежат за краем пятна прожектора, поэтому держат собственный свет; BASE не зависит от пульса подсказки.
  GLOW_BASE: 0.42,
  // Подогнано по кадру: на 0.60 по z ближний кончик остаётся в паре десятков пикселей от нижнего края, правый — у границы экрана. CARDS — толщина стопки, GAP — зазор в долях толщины.
  DECK: { POS: [0.065, 0, 0.6], YAW_DEG: -20, CARDS: 9, GAP: 1.7 },
  // Декор вне раздачи, сбора и тапов. POS держит карты за дальней стенкой поля (z < 0.005), куда кость не долетает; GLOW — своё свечение рубашки, иначе вне пятна прожектора это чёрные прямоугольники.
  DECOR: {
    ENABLED: true,
    POS: [[-0.165, -0.055], [-0.098, -0.108]],
    YAW_DEG: [26, -14],
    SIZE: 0.8,
    GLOW: 0.18,
    GLOW_COLOR: '#ffd98a',
  },
  // Дальний кончик внутренней карты ≈0.330 (0.225 + 0.19·cos30° − 0.059) держится за ближней стенкой поля 0.275, иначе кость ложится на карту; TILT 0.5 разводит кончики — при 1 карты трутся углами.
  FAN: { PIVOT: [0.0, 0, 0.225], RADIUS: 0.19, ARC_DEG: 30, TILT: 0.5, STACK_LIFT: 0.0007 },
  PULL: 0.036,
  PULL_LIFT: 0.004,
  PULL_FORWARD: true,
  // Период короче моргания курсора, быстрее — сливается с дрожью монет. Снято с кадра: 1.0 ведёт бумагу лица от 156 к 192 (пиксель 210 из 255), в белое не выбито, чернила на 41; при 2.0 рамка теряется.
  PULSE_PERIOD_S: 1.7,
  PULSE_AMPLITUDE: 1.0,
  GLOW_PICK: 0.275,
  PULSE_BOB: 0.0022,
  DEAL_TIME_S: 0.44,
  DEAL_STAGGER_S: 0.17,
  DEAL_ARC: 0.05,
  FLIP_TIME_S: 0.34,
  // Снято с записи: шорох до 0.10 с, удар на 0.103 с от начала файла. Сигнал уходит на «длина пути − SOUND_SNAP_S», поэтому щелчок совпадает с кадром, где карта легла.
  SOUND_SNAP_S: 0.10,
  COLLECT_TIME_S: 0.3,
  COLLECT_STAGGER_S: 0.09,
  REDEAL_HOLD_MS: 260,
  // Снято с живого кадра: 0.84 даёт рост света контура в 1.92 раза (62 к 120 по яркости); смешивание упирается в opacity 1, при 1.0 вершина вздоха стоит на упоре, а не дышит.
  DICE_HINT_ENABLED: true,
  DICE_HINT_SCALE: 1.06,
  DICE_HINT_COLOR: '#ffd166',
  DICE_HINT_PERIOD_S: 1.2,
  DICE_HINT_AMPLITUDE: 0.84,
  // 64 px — тот же запас по экрану, что у кнопок деки: кубик в кадре полпальца, лучом по сетке в него не попасть.
  DICE_TAP_PX: 64,
  // Без полосы колода и карты режима уходят за нижний край на широком viewport. NEAR — середина карт режима, полоса зеркальна и не двигает центр кадра; SIDE 0.14 перекрывает веер, колоду и карты режима.
  FIT_ZONE: { ENABLED: true, NEAR: 0.67, SIDE: 0.14, Y: 0.002 },
  // Карты режима выбирают, чем играется бросок, и между раундами остаются на столе. Надписи рисуются на холсте: в атласе только четыре плитки предсказаний, холст ложится на ту же декаль.
  MODE: {
    ENABLED: true,
    DEAL_ENABLED: true,
    // Подарок сдвинут влево ровно настолько, чтобы его краем не перебивало слово «Ставка»: при −0.074 читалось только «авка», левее карта выходила за край кадра.
    POS: [[-0.094, 0.68], [-0.027, 0.643]],
    YAW_DEG: [-16, 7],
    SCALE: 0.78,
    PULL: [0.055, 0.014],
    PULL_LIFT: [0.005, 0.0025],
    PULL_DIR: [[0.28, -0.96], [0.28, -0.96]],
    GLOW_PICK: 0.5,
    // Снято с кадра: при 0.1 бумага «Бесплатно» даёт (203,178,143) против (203,175,135) у печатного «Больше». Угол узкий: при 34° свет разливался по половине стола и убивал тёмные края.
    LAMP: {
      ENABLED: true,
      COLOR: 0xffe6bd,
      INTENSITY: 0.1,
      POS: [-0.06, 0.3, 0.66],
      TARGET: [-0.06, 0, 0.66],
      ANGLE_DEG: 22,
      PENUMBRA: 1,
      DECAY: 2,
      DISTANCE: 0,
    },
    FLIP_TIME_S: 0.4,
    CARDS: [
      { key: 'free', lines: ['Бесплатно', 'раз в час'] },
      { key: 'bet', lines: ['Ставка'], corner: true },
    ],
    // Плотность печатной плитки атласа (1024): на 512 зерно сухой кисти вдвое крупнее печатного и вместо крапа даёт выбитины в буквах.
    CANVAS: 1024,
    INK: '#1e1a15',
    // Снято с атласа: ядро штриха там — альфа 140-229, а не глухая заливка; 1.0 вернёт чернильно-чёрный.
    WORD_ALPHA: 0.8,
    // Гарнитура печатных плиток (тот же знак «Ɛ», та же кисть); Caveat и Arial — запас: гарнитура едет из сети, и без неё карта должна остаться подписанной.
    FONT: '"Marck Script", Caveat, Arial, "Helvetica Neue", sans-serif',
    UPPERCASE: false,
    // Печатный крап — единицы пикселей и почти бинарная альфа; мягкие капли среднего тона дают грязь вокруг букв.
    GRAIN: { ENABLED: true, CELL: 2, KEEP: 0.85, SEED: 20261223 },
    // Снято с атласа: краска печатных слов занимает 106-114 px при ширине 440-545 в плитке; «Ставка» даёт 437×107 — ровно печатная полоса.
    MAIN_PX: 138,
    SUB_PX: 88,
    // Печатный штрих в полтора раза толще, чем даёт гарнитура даже полужирным, и добирается обводкой в тех же чернила.
    WORD_WEIGHT_PX: 6,
    // Живое поле бумаги меньше плитки: декаль выступает за грани карты, наружу краска не читается.
    MAX_LINE_W: 0.70,
    // 236 px дают краску 124 px высотой — как у номиналов, вшитых в атлас.
    CORNER_PX: 236,
    // Карты режима лежат внахлёст, и дальний угол ставки попадает на лицо соседней карты — вторая цифра выглядела бы монетой, упавшей не туда.
    CORNER_NEAR_ONLY: true,
    // Снято с атласа: 224 px от бокового края и 160 от верхнего/нижнего из 1024. Доли по осям разные — плитка тянется за длиной карты, равная доля садила бы цифру в рамку.
    CORNER_INSET_X: 224 / 1024,
    CORNER_INSET_Y: 160 / 1024,
    // Якорь строки сидит на середине высоты знака: без правки половина цифры уходила за поле, и номинал вставал в другой дистанции от рамки, чем печатные соседки.
    CORNER_INK_EDGE: true,
    COIN_GOLD: '#f7d070',
    COIN_GOLD_DEEP: '#b06f14',
    COIN_EDGE: '#2f1c0c',
    COIN_EDGE_PX: 6,
    COIN_GLOW: 1.5,
    COIN_GLOW_COLOR: '#ffab2e',
    COIN_HALO_PX: 60,
    // Маска света не видна на пустых пикселях: альфа-смешивание умножает на прозрачность и краску, и эмиссию, поэтому под свечением нужен слой дымки.
    COIN_HALO_ALPHA: 0.32,
    // Снято с атласа: краска слов сидит на 0.46 высоты плитки; поправка своя — у Marck Script заглавные встают на 7 px выше середины эм-бокса, у строчного набора свои выносы.
    MAIN_Y: 0.479,
    SUB_Y: 0.579,
  },
};
// Горсток запечён из четырёх стопок: 184 КБ (Draco + WebP) против 10,7 МБ исходника. Декорация — без физики, без тапов и вне габарита, по которому считается камера.
export const DICE_CHIPS = {
  ENABLED: true,
  URL: './assets/chips.glb',
  // Габарит берётся по этому узлу, а не по всей сцене glb.
  NODE: 'ChipsPile',
  // За линией сукна кучка висит в пустоте кадра; по x держится снаружи поля броска (|x| ≤ 0.135), поэтому кость в неё не въедает.
  POS: [0.185, 0, -0.02],
  YAW_DEG: 20,
  // 0.075 — потолок: правый край кадра считается по габариту кучки, больше — упирается в него; меньше 0.075 кучка теряется в углу.
  SPAN: 0.075,
  SINK: 0.0015,
  GLOW: 0.25,
  GLOW_COLOR: '#ffd98a',
  // Тень нарисована пятном, а не положена лампой: прожектор стоит почти над серединой стола, его тень легла бы ровно под горстом, а отдельная лампа разбила бы темноту по краям.
  SHADOW: {
    ENABLED: true,
    SIZE: [0.115, 0.095],
    OFFSET: [0.02, -0.014],
    Y: 0.0006,
    OPACITY: 0.72,
    COLOR: '#0a0503',
    CORE: 0.45,
  },
};
// Режимов два: подарок раз в час с фиксированной наградой (DICE_AWARDS в local_play.js) и ставка монетами.
export const DICE_MODE = {
  ENABLED: true,
  // Номинал держит бэкенд (features/gamba_house/domain/dice_manager.py:DICE_BET) и присылает в поле dice.bet; здесь только подпись карты до ответа /gamba/state.
  BET_FALLBACK: 10,
  MINOR_MULTIPLIER: 2,
  MAJOR_MULTIPLIER: 5,
  AUTO_SWITCH_TO_BET: true,
};
// Значение — индекс плитки в атласе карты; порядок обязан совпадать с DICE_CHOICES.
export const DICE_CARD_TILES = { smaller: 0, equal: 1, bigger: 2 };
export const DICE_API_TIMEOUT_MS = 8000;
export const DICE_BANNER_DELAY_MS = 260;
export const DICE_COOLDOWN_BANNER_MS = 5000;

// Кадр считается по фактическому габариту пары: фиксированная дистанция то резала бы дальнюю кость, то оставляла пустой стол.
export const DICE_RESULT_CAM_ENABLED = true;
// Короче HOLD_MS: камера должна доехать к началу просмотра, а не догонять его.
export const DICE_RESULT_CAM_IN_TIME = 0.32;
export const DICE_RESULT_CAM_OUT_TIME = 0.36;
// Держать около двух секунд: короче — грани не успевают прочитаться, дольше — бросок превращается в стоп-кадр.
export const DICE_RESULT_CAM_HOLD_MS = 1500;
// 0 — строгий вид сверху: очкам есть где лечь, но кости читаются наклейками на сукне; 12 держит и верхнюю грань, и её бок.
export const DICE_RESULT_CAM_TILT_DEG = 12;
export const DICE_RESULT_CAM_MARGIN = 1.15;

export const DICE_LOSE_TEXT = 'Не угадал';
export const DICE_LOSE_KIND = 'lose-red';
// Короче RESULT_BANNER_HIDE_MS: слово короткое, а шесть секунд держали бы плашку над столом, когда исход уже читается по костям.
export const DICE_LOSE_BANNER_HIDE_MS = 2000;

// === Очки («21») ====================================================
// Третья сцена стоит слева от автомата — зеркально костям (DICE_STAGE_POS по +x).
// Правила держит сервер (features/gamba_house/domain/blackjack_manager.py), стол
// только показывает раздачу и спрашивает разрешение на добор.
export const BJ_ENABLED = true;
export const BJ_STAGE_POS = [-1.15, -0.14, 0.0];
// Доворот сверх правила «лицом к камере» (DICE_FACE_CAMERA), которое общее у обоих
// столов: развёрнутый на 180° стол уехал бы выступом сукна от игрока, и ближний
// край остался бы голой границей кадра.
export const BJ_STAGE_YAW_DEG = 0;
// Номиналы фишек. Совпадают с BJ_BETS в api/gamba.py — менять вместе.
export const BJ_BETS = [5, 10, 25, 50];
export const BJ_API_TIMEOUT_MS = 8000;

// Таблица кадрируется по тому же столу, что и кости: свой кроп и свой зазор снизу,
// потому что нижнюю полосу занимают фишки, а не плашка кнопок.
export const BJ_FIT_CROP = 0.96;
export const BJ_FIT_BOTTOM_CLEARANCE = 0.05;
// Сдвиг кадра «21» по горизонтали: минус тянет стол влево и открывает правый угол, где
// лежит декор. Выключен: это боковой наезд, а не поворот, и ближние фишки съезжают
// сильнее дальних — уже при -0.07 кучка «5» вставала на самый край кадра, а при -0.2
// уходила за него. Угол вписывается самим декором, а не камерой.
export const BJ_FIT_SHIFT_X = 0.0;
export const BJ_TABLE = {
  ENABLED: true,
  URL: DICE_TABLE_URL,
  scale: DICE_TABLE_FIT.scale,
  top: DICE_TABLE_FIT.top,
  offset: [0, 0, 0],
  fitCutY: DICE_TABLE_FIT.fitCutY,
  envIntensity: DICE_TABLE_ENV_INTENSITY,
  bagDim: DICE_TABLE_BAG_DIM,
  bagNodes: DICE_TABLE_BAG_NODES,
  felt: DICE_TABLE_FELT,
};
// Свет стола своя пара: левый стол лежит дальше от ключевой лампы автомата, и без
// своего прожектора он остался бы силуэтом.
export const BJ_SPOT_ENABLED = true;
export const BJ_SPOT = {
  COLOR: DICE_SPOT.COLOR,
  INTENSITY: DICE_SPOT.INTENSITY,
  POS: DICE_SPOT.POS,
  TARGET: DICE_SPOT.TARGET,
  ANGLE_DEG: DICE_SPOT.ANGLE_DEG,
  PENUMBRA: DICE_SPOT.PENUMBRA,
  DECAY: DICE_SPOT.DECAY,
  DISTANCE: DICE_SPOT.DISTANCE,
};
export const BJ_KEY_LIGHT_INTENSITY = DICE_KEY_LIGHT_INTENSITY;
export const BJ_KEY_LIGHT_DIR = DICE_KEY_LIGHT_DIR;
export const BJ_HEMI_INTENSITY = DICE_HEMI_INTENSITY;

export const BJ_CARDS = {
  ENABLED: true,
  MODEL_URL: DICE_CARDS.MODEL_URL,
  NODE_FACE: DICE_CARDS.NODE_FACE,
  NODE_TEXT: DICE_CARDS.NODE_TEXT,
  NODE_BACK: DICE_CARDS.NODE_BACK,
  // Чуть уже карт костей: на «21» в ряду до пяти штук, и при 0.086 крайние
  // полезли бы за край сукна.
  WIDTH: 0.064,
  // Стол вмещает по шесть мест в ряду: дилер добирает до 17 и теоретически
  // уходит за пять, а шестое место должно быть готово до раздачи, а не в момент,
  // когда карта уже летит.
  MAX_SLOTS: 6,
  ROWS: {
    // Ряды по центру сукна: у левого края раздача теснилась к бортику, а колода
    // подпирала её с правой стороны. x0 выбран так, чтобы рука из двух карт вместе
    // с нераскрытой картой добора вставала симметрично нулю стола.
    // Ряды стоят в световом круге, а не над ним: прожектор накрывает стол кругом
    // радиусом ≈0.22 вокруг (0, 0.14) — высота 0.5 × tan(24°). На прежних z ряд дилера
    // (−0.108) лежал в 0.248 от центра пятна, то есть за его краем, и карты тонули
    // в темноте. Теперь оба ряда внутри яркой сердцевины (0.11 и 0.07 от центра),
    // а разрыв 0.18 держит их двумя рядами, а не одной кучей, и оставляет коридор
    // под колоду между ними.
    x0: -0.055,
    PLAYER_Z: 0.21,
    DEALER_Z: 0.03,
    // Шаг ряда — доля ширины: при 1.0 карты стоят встык, при 0.62 образуют веер,
    // и шесть штук остаются на сукне.
    OVERLAP: 0.62,
    JITTER_DEG: 2.6,
    // Нераскрытая карта добора отделяется от руки: без зазора она читалась бы
    // четвёртой картой, а не предложением взять ещё. Шаг — в долях OVERLAP,
    // снос — в сторону игрока (+z).
    PENDING_GAP: 0.7,
    PENDING_Z: 0.014,
  },
  // Колода стоит в коридоре между рядами, а не в одном ряду с рукой: у шестого места
  // любой из рук та же полоса сукна, и в прежнем положении колода принимала шестёрку
  // сверху. Z — середина между PLAYER_Z и DEALER_Z, половинка колоды (0.032) плюс
  // половинка карты (0.045) оставляют по 0.012 зазора с каждой стороны.
  DECK: { POS: [0.176, 0.12], YAW_DEG: -14, CARDS: 7, GAP: 1.9 },
  // Ранги и масти — та же колода, что печатает blackjack_manager.py (RANKS,
  // SUITS, SUIT_LABELS): менять вместе, иначе код карты не сойдётся с плиткой.
  RANKS: ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'],
  SUITS: { s: '♠', h: '♥', d: '♦', c: '♣' },
  RED_SUITS: ['h', 'd'],
  INK: DICE_CARDS.MODE.INK,
  INK_RED: '#8e2b22',
  PULSE_COLOR: DICE_CARDS.PULSE_COLOR,
  GLOW_BASE: 0.4,
  GLOW_PICK: 0.3,
  // Подсказка «жми на нераскрытую карту»: пульс рубашки только у карты добора —
  // крытая карта дилера чужая рука, светиться ей не за чем.
  DRAW_HINT_ENABLED: true,
  DRAW_HINT_PERIOD_S: 1.7,
  DRAW_HINT_AMPLITUDE: 0.5,
  // Печать лица: ранг главной строкой, масть второй. Масть берётся из запасной
  // гарнитуры — в кисте атласа стрелок нет, и холст подставит системный символ.
  LABEL: {
    ENABLED: true,
    CANVAS: 1024,
    INK: DICE_CARDS.MODE.INK,
    WORD_ALPHA: DICE_CARDS.MODE.WORD_ALPHA,
    FONT: DICE_CARDS.MODE.FONT,
    UPPERCASE: true,
    GRAIN: DICE_CARDS.MODE.GRAIN,
    MAIN_PX: 300,
    SUB_PX: 190,
    MAIN_Y: 0.44,
    SUB_Y: 0.62,
    WORD_WEIGHT_PX: DICE_CARDS.MODE.WORD_WEIGHT_PX,
    MAX_LINE_W: 0.62,
    CORNER_PX: 0,
    CORNER_INSET_X: DICE_CARDS.MODE.CORNER_INSET_X,
    CORNER_INSET_Y: DICE_CARDS.MODE.CORNER_INSET_Y,
    CORNER_INK_EDGE: false,
    CORNER_NEAR_ONLY: true,
    COIN_GOLD: DICE_CARDS.MODE.COIN_GOLD,
    COIN_GOLD_DEEP: DICE_CARDS.MODE.COIN_GOLD_DEEP,
    COIN_EDGE: DICE_CARDS.MODE.COIN_EDGE,
    COIN_EDGE_PX: DICE_CARDS.MODE.COIN_EDGE_PX,
    COIN_GLOW: 0,
    COIN_GLOW_COLOR: DICE_CARDS.MODE.COIN_GLOW_COLOR,
    COIN_HALO_PX: DICE_CARDS.MODE.COIN_HALO_PX,
    COIN_HALO_ALPHA: DICE_CARDS.MODE.COIN_HALO_ALPHA,
    // Плитка атласа лиц: сетка 8×8 на холсте 2048 даёт по 256 px на карту, печать
    // идёт на холст CANVAS и уходит в плитцу вниз — вместо отдельной текстуры на
    // каждую карту стола. INSET отодвигает развёртку от краёв клетки: без него на
    // дальних mip-уровнях в плитку подтягивается краска соседней карты.
    ATLAS: { GRID: 8, SIZE: 2048, INSET: 2 },
  },
  DEAL_TIME_S: 0.4,
  DEAL_ARC: 0.05,
  DEAL_STAGGER_S: 0.14,
  FLIP_TIME_S: 0.34,
  COLLECT_TIME_S: 0.28,
  COLLECT_STAGGER_S: 0.07,
  SOUND_SNAP_S: DICE_CARDS.SOUND_SNAP_S,
  REDEAL_HOLD_MS: 240,
  // Тап по нераскрытой карте шире её сетки: рубашка на экране с ноготь, и промах
  // по ребру съедал бы добор.
  DRAW_TAP_PX: 56,
  // Сдвиг зоны к игроку: фишки уехали вниз по столу, и без смещения центр
  // отъехал бы назад, оставив ряд дилера в лишней пустоте. NEAR держит в кадре
  // плашку номинала перед горкой — она выступает за ряд фишек.
  FIT_ZONE: { ENABLED: true, NEAR: 0.39, SIDE: 0.2, Y: 0.002, CENTER_Z: 0.075 },
};

export const BJ_CHIPS = {
  ENABLED: true,
  URL: DICE_CHIPS.URL,
  NODE: DICE_CHIPS.NODE,
  // Номиналы на жетонах — те же BJ_BETS, что у сервера: фишка без цифры ставкой
  // не считается, игрок выбирает глазами.
  BETS: BJ_BETS,
  // Одна горстка на номинал: модель даёт четыре сразу, и под тонировкой они
  // смешивались в пёстрый набор. Выключенное — возврат к полной модели фишки.
  ONE_PILE: true,
  // Горки растут вместе со ставкой: в модели четыре стопки разной высоты, и чем
  // крупнее номинал, тем больше в нём жетонов — ставка читается высотой горки, а не
  // только цветом. Индексы считаются по высоте от меньшей к большей, а не по порядку
  // узлов в файле; пустой список вернул бы одну и ту же горстку на все номиналы.
  STACKS: [0, 1, 2, 3],
  // Усиление тона: деление на альбедо уже выравнивает яркость номиналов, запас
  // нужен только чтобы фишки не ушли в тень под краем прожектора.
  BRIGHT: 1.15,
  // Одна загруженная горстка клонируется под каждый номинал: четыре отдельных
  // glb стоили бы памяти ради модели, у которой меняется только цвет.
  // Горки отодвинуты к игроку: на прежнем ряду пятая карта уходила верхом ровно
  // под вторую стопку, и её ранг не читался.
  POS: [[-0.15, 0.395], [-0.05, 0.42], [0.05, 0.42], [0.15, 0.395]],
  YAW_DEG: [14, 5, -5, -14],
  SPAN: 0.062,
  // Экранная мишень ставки в пикселях: горстка на телефоне с ноготь, и тап на
  // пару миллиметров мимо сукна не должен читаться как «ставка не кликабельна».
  TAP_PX: 62,
  SINK: 0.0015,
  GLOW: 0.18,
  GLOW_COLOR: DICE_CHIPS.GLOW_COLOR,
  // Цвета жетонов по номиналу — казино-раскладка в порядке роста ставки: красный,
  // синий, зелёный, золото. Подобраны по яркости: тон ложится умножением, и разный
  // свет дал бы четыре фишки разной заметности вместо четырёх одинаковых.
  TINT: ['#d1594b', '#5c86c9', '#57a86a', '#d9a941'],
  // Выбор подаётся не только движением: четыре одинаковые горстки держат глаз в
  // поиске, а затемнённые соседи сразу отдают выбранную. UNPICK_DIM — доля тона
  // чужой ставки, PICK_BOOST — перебор своей (цифра печатается basic-материалом без
  // тонмаппинга, поэтому выше единицы она действительно ярче). Оба в 1.0 — контраст
  // выключен, фишки горят как раньше. LIT_FADE_S — сколько секунд длится переход,
  // чтобы смена ставки не выглядела щелчком.
  UNPICK_DIM: 0.34,
  UNPICK_GLOW: 0.03,
  UNPICK_PULSE: 0.06,
  PICK_BOOST: 1.45,
  LIT_FADE_S: 0.22,
  PICK_PULL: 0.03,
  PICK_LIFT: 0.004,
  PICK_GLOW: 0.95,
  PICK_TIME_S: 0.24,
  LABEL: {
    // Плашка крупнее самого жетона: номинал — то, что игрок читает первым, и в
    // размер фишки он не умещался.
    SIZE: 0.078,
    // Плашка лежит на сукне перед горсткой: Y — зазор над столом (ниже она тонула
    // в самой ткани), GAP — вынос за край фишки к игроку, чтобы цифра не пряталась
    // под тенью и под соседней горкой.
    Y: 0.012,
    GAP: 0.026,
    CANVAS: 256,
    // Доля холста под цифру: две цифры ('50') вписываются в жетон без переноса.
    TEXT_RATIO: 0.42,
    FONT: DICE_CARDS.MODE.FONT,
    INK: '#f7d070',
    EDGE: '#2f1c0c',
    EDGE_PX: 14,
    GLOW: '#ffab2e',
    // Свечение печатается в сам холст: материал плашки — basic с toneMapped:false,
    // поэтому размытая обводка уходит в кадр ровно той яркостью, какой нарисована, и
    // не зависит от конуса прожектора. GLOW_PX — радиус размытия в пикселях холста,
    // GLOW_PASSES — сколько раз обвести глиф, пока ореол не станет сплошным.
    GLOW_PX: 22,
    GLOW_PASSES: 3,
    // Мягкое пятно под цифрой: альфа центра, к краю градиент гаснет до нуля.
    HALO_ALPHA: 0.5,
    HALO_RATIO: 0.44,
    ALPHA: 0.95,
  },
};

// Угол стола: револьвер лёг на две закрытые карты, рядом горстка монет. Только декор —
// кадр от него не двигается (в fitObjects не попадает), тап по нему не ставка, и он
// стоит правее ряда дилера и дальше от фишек. POS и YAW_DEG задают пивот всей группы,
// поэтому угол сдвигается одним числом, а не тремя.
export const BJ_PROPS = {
  ENABLED: true,
  // Угол у правой кромки, а не полоса вдоль дальней: снято проекцией устоявшегося
  // кадра — кромка идёт по экрану вниз вправо (v 665 на u 400, v 708 на u 776), и угол
  // между ней и колодой (колода на u 625..726, v 804..866) — это 100 строк при ширине 250.
  // В прежнем положении (z −0.053) пивот стоял ровно на линии кромки, поэтому дуло
  // переваливалось за стол в пустой фон. Z −0.002 оставляет весь угол на сукне.
  // X 0.145 — предел: при 0.15 дуло встаёт на u 777 из 780, рамка начинает резать ствол.
  POS: [0.145, -0.002],
  YAW_DEG: 0,
  REVOLVER: {
    ENABLED: true,
    URL: './assets/revolver.glb',
    NODE: 'Revolver',
    // Модель стоит на рукояти: X — вдоль ствола, Y — вверх профиля, Z — толщина. -90° по
    // X укладывают её на бок профилем вверх; +90° даёт ту же позу днищем к свету.
    ROT_DEG: [-90, 0, 0],
    POS: [0, 0],
    // Развёрнут на 180° против прежних −23°: дуло смотрит в правый край стола, рукоять
    // уходит в глубину сукна. Так угол читается целиком — толстая рукоять (её резала
    // рамка, когда дуло смотрело влево) остаётся в кадре, а к краю выходит тонкий ствол.
    // 155°, а не 180°: ось идёт по диагонали угла, и только в этом наклоне ствол
    // умещается между кромкой и колодой. При 145° дуло падает на колоду (u 625..726,
    // v 804..866), при 165° упирается в рамку (u 779 из 780).
    YAW_DEG: 155,
    // Длина вдоль ствола: при 0.125 рукоять вставала в самый край кадра, при 0.1 барабан
    // тонул под картами. Вдвое крупнее — как просил заказ: угол читается издалека, и
    // револьвер лёг через весь угол от рукояти до края кадра (u 445..769 при 780).
    SPAN: 0.24,
    // Утапливание в сукно: без него оружие стоит на идеальной касательной и кажется
    // приклеенным над тканью.
    SINK: 0.0006,
    // Угол лежит вне пятна настольной лампы, и без своей подсветки серебро тонуло в
    // чёрном: металл здесь читается только бликом.
    GLOW: 0.22,
    GLOW_COLOR: '#8fb4ff',
    SHADOW: {
      ENABLED: true,
      // Пятно разворачивается следом за YAW_DEG (см. bj_props.js): без этого тень лежит
      // поперёк ствола и читается как лужа под несущимся предметом.
      SIZE: [0.28, 0.12],
      OFFSET: [0.002, 0.004],
      Y: 0.0004,
      OPACITY: 0.45,
      CORE: 0.35,
      COLOR: '#1a0005',
    },
  },
  CARDS: {
    ENABLED: true,
    // Рубашки берутся у той же колоды: свой масштаб или своя рубашка читались бы чужой
    // мастью на столе. COUNT выше двух — стопка, а не «под револьвером».
    COUNT: 2,
    // Пивот карт на полшага ближе револьвера: рубашки лежат под стволом, и в тот же z
    // они встали бы в один слой с самим оружием, а не под него.
    POS: [0.008, 0.006],
    // Снос каждой карты от центра композиции и её доворот: веер, а не ровная пачка.
    // Веер уходит вправо, вслед за дулом: вторая рубашка на u 648..747, колода стоит
    // левее и ниже (u 625..726, v 804..866), и между ними остаётся зазор в 30 строк.
    // Снос крупнее — рубашка переваливается за дуло и упирается в рамку.
    OFFSET: [[0, 0], [0.05, -0.005]],
    YAW_DEG: [-14, 20],
    // Шаг слоя — в толщинах карты, как у колоды (DECK.GAP), иначе рубашки здесь и там
    // легли бы с разным зазором.
    GAP: 1.9,
    // Подъём над сукном — тоже в толщинах: ряды карт лежат в том же слое, и в редком
    // столкновении с шестым местом дилера декор должен лечь сверху, а не заморгать.
    LIFT: 0.6,
  },
  COINS: {
    ENABLED: true,
    URL: COIN_STREAM.URL,
    // Те же шесть монет, что сыплются из лотка: своя модель угла разъехалась бы с выигрышем.
    VARIANTS: COIN_STREAM.VARIANTS,
    // Горка под рукоятью, слева от ствола: развёрнутое дуло смотрит вправо, и монеты
    // у дула легли бы на колоду. Здесь кучка целиком в кадре (u 430..517) и не трогает
    // ни фишки, ни рубашки.
    POS: [-0.086, 0.02],
    YAW_DEG: 0,
    // Медяк мельче потокового: в горстке он читается монетой, а не пятном, и кучка
    // не спорит размером с рубашкой под револьвером.
    SIZE: 0.022,
    // Кольца горки: [радиус, сколько монет]. Один круг — россыпь, второй ряд поверх
    // даёт высоту, и куча выглядит горкой, а не блинами на ткани.
    LAYERS: [[0.017, 6], [0.008, 4], [0, 1]],
    // Подъём слоя ≈ толщина монеты при SIZE: меньше — слои сливаются в z-fighting,
    // больше — горка рассыпается в башню.
    STEP: 0.002,
    Y0: 0.0011,
    JITTER: 0.16,
    TILT_DEG: 7,
    SEED: 11,
    GLOW: 0.1,
    GLOW_COLOR: DICE_CHIPS.GLOW_COLOR,
  },
};

// Подъезд к раздаче: ряды карт мелкие, и свой счёт с общим кадром не читается. Камера
// держится на картах всю ходку и возвращается к столу только когда партия кончилась.
export const BJ_RESULT_CAM = {
  ENABLED: true,
  IN_TIME: 0.5,
  OUT_TIME: 0.62,
  // Запас вокруг габарита карт: 1.0 впритык, карты вписаны в кадр без полей. 0.90 —
  // подъезд плотнее прежнего: карта выросла на 17% (113 px → 132 px в высоту), а колода
  // ещё целиком остаётся в кадре (её правый край u 768 из 780). При 0.86 колоду уже
  // резало рамкой, и это тот предел, дальше которого подъезд идёт не в карты, а в кадр.
  MARGIN: 0.9,
  // Колода считается вместе с картами: впритык к рукам она попадала на край кадра и
  // обрезанная торчала из подъехавшего вида.
  INCLUDE_DECK: true,
  // Наклон подъезда к вертикали, в градусах от взгляда общего кадра. Общий кадр косой,
  // и если ехать по нему, за дальним краем сукна в кадре остаётся пустой фон: карты
  // крупнее, а место под них не освобождается. Плюс — камера уходит выше, ряды читаются
  // без foreshortening. 0 — ехать ровно по позе стола.
  TILT_DEG: 30,
};

// Хватит — единственная кнопка, которую стол не может отдать объекту: пас дилеру
// игрок должен иметь возможность отдать, не целясь в карту.
export const BJ_BAR = {
  ENABLED: true,
  DEAL_LABEL: 'Раздать',
  STAND_LABEL: 'Хватит',
};
// Исход держится на столе до сбора карт: раньше — игрок не успеет прочитать,
// позже — следующая раздача упрётся в занятое место.
export const BJ_RESULT_HOLD_MS = 1900;
export const BJ_TEXT = {  your: 'Вы',
  dealer: 'Дилер',
  blackjack: 'ОЧКИ! 21 с раздачи',
  win: 'Вы выиграли',
  push: 'Ничья — ставка вернулась',
  lose: 'Дилер забирает ставку',
  bust: 'Перебор',
  expired: 'Рука протухла — начните заново',
};

export const SOUND_ENABLED = true;
export const SOUND_MASTER = 0.9;
export const SOUND_MAX_VOICES = 4;
// VOLUME мерялась по файлу (пик, средняя энергия): суммарный пик ниже клиппинга с учётом SOUND_MASTER. cardDeal и cardFlip подняты на слух — BGM берёт уровни отсюда (предупреждение в music.js).
export const SOUNDS = {
  machineHit: { FILE: './assets/slot_hit.wav', VOLUME: 0.9, RATE: 1, ENABLED: true },
  // Пик записи на грани (0 dBFS): без запаса два голоса подряд складываются и срезаются на выходе.
  lever: { FILE: './assets/slot_start.wav', VOLUME: 0.85, RATE: 1, ENABLED: true },
  // Собрана под окно сыпания: первые 0.15 с тишина, дальше плотный дождь и затухание к 2.05 с. Верх срезан на 4 dB выше 9 кГц — иначе песок в 12 кГц на колонках телефона звучит скрежетом.
  coins: { FILE: './assets/win_coins.wav', VOLUME: 1.0, RATE: 1, ENABLED: true },
  // Собран из плотных мест общей записи: три слоя дают осыпь, экспонента гасит её к 0.6 с, звяки хвоста досыпаются до 0.78 с; выходной пик 0.67 — ниже рычага.
  diceCoins: { FILE: './assets/dice_coins.wav', VOLUME: 0.8, RATE: 1, ENABLED: true },
  // Записана одна кость, в ней весь перекат: удар, три-четыре подскока, шуршание по ткани. Первые 118 мс срезаны — там тишина, и с ней стук запаздывал бы за касанием.
  diceFall: { FILE: './assets/dice_fall.wav', VOLUME: 0.7, RATE: 1, ENABLED: true },
  // Запись тихая (пик исходника −16 dBFS) и поднята вручную; держится тише рычага и горсти, потому что карты щёлкают по нескольку раз за раунд.
  cardDeal: { FILE: './assets/card_deal.wav', VOLUME: 0.6, RATE: 1, ENABLED: true },
  cardFlip: { FILE: './assets/card_deal.wav', VOLUME: 0.52, RATE: 1.08, ENABLED: true },
  // Выбор ставки звучит по нескольку раз подряд, и на прежнем уровне перекрикивал
  // раздачу: оба сигнала сняты на 30 %.
  betUp: { FILE: './assets/bet_button.mp3', VOLUME: 0.63, RATE: 1, ENABLED: true },
  betDown: { FILE: './assets/bet_button.mp3', VOLUME: 0.55, RATE: 0.86, ENABLED: true },
};

// Момент удара задаёт не громкость, а DICE_CARDS.SOUND_SNAP_S, привязанный к длине пути карты.
export const LEVER_SOUND = 'lever';
export const COIN_SOUND = 'coins';
// Замер со стенда по матрицам инстансов: до дна 0.15 с, последняя из 24 ложится на 1.77 с, гаснет к 1.80 с, на трёх замолкает на 0.40 с. Конец звука = (число−1) × STREAM_STEP_S + LAND_S.
export const COIN_SOUND_SYNC = { ENABLED: true, LAND_S: 0.25, FADE_S: 0.18 };
export const DICE_COIN_SOUND = 'diceCoins';
// Громкость растёт с числом монет: множитель поверх VOLUME, MIN держит малый выигрыш слышимым, FULL_AT — сколько кредитов считается полной горстью (щедрейшая выдача 55 далеко за ним).
export const DICE_COIN_SOUND_SCALE = { ENABLED: true, MIN: 0.72, MAX: 1.0, FULL_AT: 30 };
export const DICE_FALL_SOUND = 'diceFall';
// Вторая кость падает той же записью почти в тот же кадр и звучала бы как один удвоенный стук; сдвиг тона и уровня делает их двумя костями.
export const DICE_FALL_SOUND_PAIR = { ENABLED: true, VOLUME: 0.85, RATE: 0.94 };

export const CARD_SOUND = { ENABLED: true, DEAL: 'cardDeal', FLIP: 'cardFlip' };
// Переворот ложит обе карты в один кадр, и второй удар того же шага без сдвига звучал бы как первый, усиленный вдвое.
export const CARD_SOUND_SECOND = { ENABLED: true, VOLUME: 0.9, RATE: 1.06 };

export const BET_SOUND = { ENABLED: true, UP: 'betUp', DOWN: 'betDown' };

// Отдельный слой (src/music.js), не реестр SOUNDS: трек на полторы минуты в буфер — это мегабайты памяти телефона. Один трек, следующий после окончания берётся случайно.
export const BGM_ENABLED = true;
export const BGM_FILES = ['./assets/bg1.mp3', './assets/bg2.mp3', './assets/bg3.mp3', './assets/bg4.mp3'];
export const BGM_VOLUME = 0.35;
// Индивидуальные поправки к BGM_VOLUME. Замер RMS: bg3 и bg4 на −9.7 и −8.5 dB против −27…−28 dB у bg1/bg2 — приглушить до уровня bg1, иначе одна колонка перекричивает остальные.
export const BGM_FILE_VOLUMES = {};
export const BGM_AVOID_REPEAT = true;
// Отпускание проигрывания привязано к жесту и кончается с ним: трек, начавший грузиться в момент тапа, остаётся на паузе. Отключать нельзя — музыка молчит до второго касания.
export const BGM_PRELOAD = true;
export const BGM_FADE_IN_S = 1.6;
export const BGM_FADE_STEP_MS = 80;

// Фоновый эквалайзер (src/bg_eq.js) — свой canvas ПОД прозрачным WebGL-канвасом, а
// не объект сцены: три стола разнесены камерой на ~1.2 юнита, и любая мировая
// деталь за автоматами уезжает из кадра на «21» и на костях. Здесь же слой
// полон экраном в любом режиме и не касается интерфейса.
// Дальность делают три вещи: крошечный внутренний буфер (его растягивает
// билинейная фильтрация — бесплатный блюр), мягкость внутри самого буфера и
// CSS-фильтр поверх.
export const EQ_BG = {
  ENABLED: true,
  // 150 px буфера на ~390 px экрана — полоса в ~6 px: светлое пятно, а не гребёнка.
  RES_W: 150,
  BARS: 24,
  // Доля шага, занятая полосой: именно щели между ними читаются как эквалайзер,
  // слитый же гребень — как стена.
  FILL: 0.62,
  SOFT_PX: 2.2, // блюр внутри буфера: он стоит копейки, в отличие от полноэкранного
  BLUR_PX: 3, // фильтр по слою: держит мягкость даже там, где ctx.filter не поддержан
  OPACITY: 0.8,
  FPS: 30, // чаще нет смысла: на 60 Гц слой платит полноэкранным фильтром вдвое дороже
  // 'screen' — слой умеет только добавлять свет в обои и никогда их не чернит. С
  // обычным смешиванием тёмно-зелёное основание полосы ложилось поверх и без того
  // тёмного фона (замер кадра: средняя яркость слоя 0.14, глаз не читал ничего), а при
  // просвечивании остаётся ровно то, что задано цветом и альфой. 'normal' — слой
  // снова станет краской поверх обоев.
  BLEND: 'screen',
  // Полоса рисуется от линии низа собственным градиентом, поэтому цвет вершины задан
  // высотой самой полосы, а не её номером: тишина остаётся тёмно-зелёным низом, а
  // янтарь и золото дотягивают только громкий трек.
  COLOR_BASE: '#1a5344',
  COLOR_MID: '#b9873f',
  COLOR_TOP: '#ffd166',
  // Плотность луча по высоте полосы: у линии низа, в теле и на вершине. Плоская
  // полоса (три одинаковых числа) читается крашеной плашкой, а свет держит та часть,
  // что у пола; слишком крутое падение (0.9/0.5/0.14) съедало верх — оставалась
  // узкая щель у линии вместо большого эквалайзера.
  A_FOOT: 0.85,
  A_BODY: 0.7,
  A_TIP: 0.45,
  TIP_COLOR: '#fff1c9',
  TIP_ALPHA: 0.85,
  TIP_PX: 3,
  // Линия низа поднята в середину кадра: на 78% полосы поднимались только над
  // затемнением #frame-shade (его подъём начинается с 70% высоты), и свет держался у
  // пояса автомата. Здесь потолок полос оставлен такой, чтобы самая длинная не
  // переваливала за верх кадра.
  BASE_Y: 0.56, // линия низа полос, доля высоты экрана
  MAX_H: 0.5, // потолок самой длинной полосы, доля высоты экрана
  // Посадка слоя держится на автомате, а на костях и 21 столешница перекрывает полосы:
  // слой лежит ПОД канвасом сцены, и всё нарисованное его гасит. Замер кадров (доля
  // непрозрачных пикселей по строке): на костях стол закрывает кадр целиком с 0.375
  // высоты, на 21 — с 0.421. Линии низа поставлены на пару процентов выше этих границ,
  // а потолок полос опущен так, чтобы самая длинная не переваливала за верх кадра.
  // Пустой объект (или false) — все сцены сидят по BASE_Y/MAX_H.
  ANCHOR_BY_MODE: { dice: { BASE_Y: 0.36, MAX_H: 0.33 }, bj: { BASE_Y: 0.4, MAX_H: 0.36 } },
  // Переезд между сценами идёт по камере, и мгновенный скачок линии читался бы
  // прыжком света: за TAU_S слой доезжает до новой посадки вместе со столом.
  ANCHOR_TAU_S: 0.35,
  MIRROR: 0.14, // отражение ниже линии: 0 выключает его совсем
  MIRROR_SQUASH: 0.42,
  GLOW: 0.6, // световая дорожка у линии низа, разгорается от баса
  GLOW_H: 0.3,
  GLOW_COLOR: '#ffb855',
  // Спектр берётся из AnalyserNode логарифмическими полосами: линейная разбивка
  // складывает весь удар в первые две полосы, а остальные остаются мёртвыми.
  // Верх — 2.6 кГц, а не 11: замер всех четырёх треков через анализатор даёт обрыв
  // содержания на 2–2.5 кГц (byte-спектр bg1: 2067 Гц = 7 из 255, выше — нули), и
  // старшие полосы стояли бы мёртвыми на дне весь трек.
  FREQ_MIN: 45,
  FREQ_MAX: 2600,
  FFT_SIZE: 1024,
  SMOOTH: 0.7, // штатное сглаживание анализатора: меньше — полосы прыгают на каждом кадре
  // Свой ход поверх SMOOTH: взлёт за пару кадров, падение за десяток. Без него на
  // 30 кадрах/с эквалайзер превращается в кашу вместо ритма.
  ATTACK: 0.6,
  DECAY: 0.13,
  // Уровень полосы меряется от её собственной средней (EMA за TAU_S), а не от
  // верхушки: getByteFrequencyData сжат по децибелам, и от максимума полоса стоит
  // 0.81–0.89 даже в паузах — измерено, 20 полос из 24 висели под потолком стеной.
  // LO и HI сняты с того же замера по bg3: p20 = 0.84, медиана 1.12, p80 = 1.54,
  // p95 = 2.74. HI 2.0 вместо 1.9: потолок должен доставаться плотному моменту (p95),
  // а не половине трека.
  // MIN_AVG держит совсем мёртвую полосу: без неё делить пришлось бы на ноль, и
  // первая помеха раздувала бы её в потолок.
  NORM: { ENABLED: true, TAU_S: 1.2, MIN_AVG: 0.06, LO: 0.7, HI: 2 },
  // 1.35, а не 1: при единичном усилении медиана полосы давала 0.37 высоты, и свет
  // оставался узкой полосой у линии низа — эквалайзера в кадре было не видно
  // (замер композита: luma левого края 16 против 52 здесь).
  GAIN: 1.35,
  FLOOR: 0.05, // остаток в тишине: нулевые полосы сливаются с обоями и слой кажется выключенным
  // До первого касания трек молчит (WebView не отпускает play() вне жеста), поэтому
  // слой дышит сам по себе — иначе он выглядел бы сломанным, а не тихим.
  IDLE: true,
  IDLE_AMP: 0.2,
  IDLE_PERIOD_S: 3.4,
  // Тишина при играющем треке — значит анализатор до данных не доходит; через
  // столько секунд слой возвращается к дыханию и пишет в консоль причину.
  BLIND_S: 4,
};

// Эквалайзер не только светит в кадр, но и чуть разжигает сам зал в такт басу.
// Лампа без направления: направленный свет с тыла читался бы вторым источником и
// спорил с затемнёнными обоями (см. body в styles/style.css). PEAK сравним с
// HEMI_INTENSITY 0.08 — зал дышит, а не мигает.
export const EQ_SPILL = {
  ENABLED: true,
  COLOR: '#ffb648',
  BASE: 0,
  PEAK: 0.045,
  SMOOTH: 0.1, // сильнее, чем у полос: лампа не обязана подпрыгивать на каждом ударе
};
// Тап мимо кнопок отвечает вздрагиванием корпуса, проворотом барабанов и словом на табло, не трогая ставку и результат: ни запроса на сервер, ни списания монет.
export const MACHINE_HIT_ENABLED = true;
export const MACHINE_HIT_NODES = ['texture_pbr_v128', 'WindowFrame', 'ReelGlass'];
export const MACHINE_HIT_COOLDOWN_MS = 900;
export const MACHINE_HIT_WORDS = ['АЙ', 'МОШЕННИК', 'НЕНОРМАЛЬНЫЙ'];
export const MACHINE_HIT_WORD_MS = 1400;
export const MACHINE_HIT_SOUND = 'machineHit';
// Величины в единицах модели: по замеру проекции ~1000 px на юнит, AMP_X 0.007 ≈ 7 px на телефоне. Трясет ноду корпуса, а не камеру: чужое смещение сбивает кадрирование стола.
export const MACHINE_HIT_SHAKE = { ENABLED: true, AMP_X: 0.007, AMP_Y: 0.005, TIME_S: 0.26, FREQ: 62 };
// TURNS — целое число оборотов: кольцо возвращается на то же место, символ на пейлайне остаётся серверный, итог не портится.
export const MACHINE_HIT_SPIN = { ENABLED: true, TURNS: [1, 2], TIME_S: 0.8, JITTER_S: 0.5, STAGGER_S: 0.09 };
// Серия ударов считается на сервере, фронт только докладывает каждый удар: счётчик
// в Redis переживает перезагрузку страницы, а выдача привязана к единственной ачивке.
// TARGET обязан совпасть с HIT_STREAK_TARGET в machine_hit_manager.py.
export const MACHINE_HIT_STREAK = {
  ENABLED: true,
  TARGET: 5,
  // Нужна офлайн-зеркалу: живая выдача читается из разницы баланса, а не отсюда.
  REWARD: 10,
  // Удар уже отсекается кулдауном корпуса, но автоповтор пальца короче запроса:
  // потолок не даёт тапам превратиться в череду одинаковых POST.
  REPORT_MIN_MS: 700,
  TIMEOUT_MS: 6000,
  // Монеты дописываются к надписи фактической выдачей, поэтому цифра в строке не
  // разъедется с наградой, если её переназначат на сервере.
  BANNER: '🃏 <b>МОШЕННИК</b>',
  BANNER_MS: 3000,
};

// Слитки на столешнице по краям корпуса. Стол — меш корпуса texture_pbr_v128: верхняя
// грань на y=-0.3166, квадрат ±0.36; на |x|=0.36 начинается фаска (там грань на -0.320,
// и брусок на неё ложится под углом). Корпус занимает x∈[-0.218,0.17], рычаг — до
// x=0.322 начиная с z=-0.153. Снято лучом вниз по полосам: стол доходит до z≈-0.35, а
// передний край уходит за нижнюю кромку кадра (проекция z=0.363 — y≈2750 при канве 1850),
// поэтому в кадре видна только задняя половина столешницы: полосы по бокам корпуса лежат
// на x≈±0.30 и тянутся по z от -0.30 до -0.08. POS — низ
// бруска, а не центр: стек ставится прибавлением толщины нижнего (gold LEN×0.197,
// silver LEN×0.281 — снято с габарита glb).
export const BARS_DECOR = {
  ENABLED: true,
  // За пятном света корпуса металл лёг бы чёрным силуэтом, поэтому блеск из эмиссии
  // собственной текстуры — тот же приём, что у фишек лотка и карт режима.
  METALS: {
    // Блеск у каждого металла свой: тёплая эмиссия на серебре даёт грязно-жёлтый
    // брусок вместо серого, поэтому она привязана к материалу, а не к декору целиком.
    gold: { ENABLED: true, URL: './assets/gold_bar.glb', NODE: 'GoldBar', GLOW: 0.34, GLOW_COLOR: '#ffd9a0' },
    silver: { ENABLED: true, URL: './assets/silver_bar.glb', NODE: 'SilverBar', GLOW: 0.2, GLOW_COLOR: '#dfe8ff' },
  },
  // Подъём на полмиллиметра: низ бруска иначе лежит строго в плоскости столешницы, и
  // совпавшие глубины дают мерцание на её границе.
  LIFT: 0.0006,
  // Затемнение декора: множитель гасит и альбедо, и эмиссию разом — по отдельности металл
  // остался бы светиться изнутри и читался бы как второй источник света у автомата.
  // 1 = выключено. Снято четырьмя рендерами при одном кадре: 0.45 — золото ещё читается
  // золотом; на 0.30 серебро только отделяется от столешницы, на 0.20 сливается с ней.
  DIM: 0.45,
  // Тень автомата по горке. Картой теней слитки не затемняются: ключевая лампа даёт в них
  // −1.1 яркости, тогда как собственная эмиссия −40.6 и отражение комнаты −26.4, а тень в
  // three ложится только на прямые лампы, не на окружение. Поэтому тень — множитель по обоим
  // светящим каналам, снятый с высоты бруска над столешницей: нижние зажаты между столом,
  // корпусом и соседями, корона стоит в открытом свете.
  OCCL: {
    ENABLED: true,
    // Нормировка: верх бруска на уровне стола даёт ноль, на подъёме SPAN — единицу.
    FLOOR_Y: -0.33,
    SPAN: 0.095,
    // Выпуклость градиента: 1 — линейно по высоте, больше — ярка только корона.
    GAMMA: 1.6,
    // Множители у столешницы и на короне; 1 и 1 = тень выключена. Снято рендерами при одном
    // кадре: на 0.45 горка идёт с p50 100 на 75 при столешнице под ней на 34, и нижний брусок
    // от короны отличается p10/p90 0.35 против 0.42 без тени. На 0.60 горка ещё читается
    // плоской (p50 85, те же 0.37), на 0.30 нижние бруски уже тонут в столе (p50 65, p10 39).
    MIN: 0.45,
    MAX: 1,
    // Насколько блик следует за тенью: 1 — полоса гаснет вместе с металлом, 0 — остаётся
    // своей яркости.
    GLINT: 0.7,
  },
  // Блеск — аддитивная полоса над верхней гранью каждого бруска, тот же приём, что у блика
  // стекла барабанов. Ни эмиссией, ни отражением комнаты он не заменяется: текстура слитка
  // почти белая (медиана 227 из 255), поэтому усиление эмиссии поднимает весь брусок, а не
  // грань (медиана горки со 101 растёт до 144), и env-отражение делает то же самое (при
  // 0.4 — до 115). Полоса же держит медиану на 101 и поднимает только хвост распределения:
  // p90 со 137 до 143, пикселей ярче 200 на левой горке — с 33 до 1122. Числа сняты до OCCL:
  // с тенью вся горка стартует с 75, полоса по-прежнему не трогает медиану.
  GLINT: {
    ENABLED: true,
    COLOR: '#fff4dc',
    // Блик на брусках не должен совпадать по фазе и яркости, иначе горка читается одним
    // объектом: разброс задан золотым сечением по индексу, а не случаем, чтобы кадр
    // повторялся от загрузки к загрузке.
    OPACITY: 0.5,
    OPACITY_JITTER: 0.16,
    JITTER_DEG: 9,
    // Доля верхней грани. Не вся грань: брусок наклонён кверху, и плоскость по габариту
    // выступаёт за силуэт — на 0.82 за край бруска в тёмный фон выходило 26 пикселей
    // блика, на 0.70 ноль, а ярче 200 остаётся 5106 пикселей против 3110 на 0.66.
    INSET: 0.70,
    // Доля высоты бруска над гранью: плоскость в одной глубине с гранью мерцает о неё,
    // как низ бруска мерцал о столешницу до LIFT.
    LIFT: 0.06,
    ANGLE_DEG: 20,
    BANDS: [
      { AT: 0.30, WIDTH: 0.15, ALPHA: 1 },
      { AT: 0.62, WIDTH: 0.055, ALPHA: 0.55 },
    ],
  },
  // В glb брусок лежит вдоль z, поэтому YAW_DEG 90 ставит его длинной стороной вдоль
  // края стола. В пределах стека разворот не больше 8°, а центры смещены на пару
  // миллиметров: иначе вместо аккуратной горки получается веер, где каждый брусок читается
  // как отдельная плитка. Ширина бруска 0.40-0.46 LEN, поэтому лежащие рядом разнесены
  // по z на сумму полуширин с зазором в пару миллиметров.
  ITEMS: [
    // Левый край: стек в четыре бруска (корона золотая, иначе горка читается серой), брусок
    // сзади, брусок впереди и один выкатившийся наискось. Полоса сдвинута к зрителю, а задний
    // брусок без второй подушки: корона на z=-0.290 поднималась выше линии заднего края стола
    // (проекция края на x=-0.30 — v 1455, у короны — v 1447) и на прозрачном фоне читалась
    // висящей в воздухе. Передний конец выкатившегося на z=-0.085: дальше режет нижняя кромка
    // кадра. Оба предела сняты попиксельной разницей видов с декором и без него.
    { METAL: 'gold', LEN: 0.104, POS: [-0.298, -0.3166, -0.212], YAW_DEG: 90 },
    { METAL: 'silver', LEN: 0.098, POS: [-0.299, -0.2961, -0.210], YAW_DEG: 95 },
    { METAL: 'gold', LEN: 0.096, POS: [-0.297, -0.2686, -0.213], YAW_DEG: 88 },
    { METAL: 'gold', LEN: 0.086, POS: [-0.298, -0.2497, -0.211], YAW_DEG: 93 },
    { METAL: 'silver', LEN: 0.090, POS: [-0.300, -0.3166, -0.268], YAW_DEG: 90 },
    { METAL: 'gold', LEN: 0.090, POS: [-0.299, -0.3166, -0.190], YAW_DEG: 86 },
    { METAL: 'gold', LEN: 0.082, POS: [-0.288, -0.3166, -0.124], YAW_DEG: 55 },
    // Правый край: зеркально, нижний брусок серебряный. Вперёд дальше z=-0.12 не идти:
    // с z=-0.153 полоса уходит под рычаг.
    { METAL: 'silver', LEN: 0.098, POS: [0.298, -0.3166, -0.236], YAW_DEG: 90 },
    { METAL: 'gold', LEN: 0.094, POS: [0.299, -0.2891, -0.234], YAW_DEG: 95 },
    { METAL: 'silver', LEN: 0.086, POS: [0.297, -0.2706, -0.237], YAW_DEG: 87 },
    { METAL: 'gold', LEN: 0.084, POS: [0.298, -0.2464, -0.235], YAW_DEG: 93 },
    { METAL: 'silver', LEN: 0.090, POS: [0.300, -0.3166, -0.292], YAW_DEG: 90 },
    { METAL: 'gold', LEN: 0.090, POS: [0.299, -0.3166, -0.186], YAW_DEG: 84 },
    { METAL: 'gold', LEN: 0.082, POS: [0.300, -0.3166, -0.120], YAW_DEG: 55 },
  ],
};

// Луч плюс экранная мишень вокруг центра проекции: кнопка на деке — 18 px. aimTop ставит мишень рычага на шарик: осевой box палки вдвое шире стержня, её центр — в пустоте, тап туда пропадает.
export const HOTSPOTS_ENABLED = true;
export const MODEL_HOTSPOTS = [
  { node: 'ButtonLeft', action: 'bet_down', tapPx: 26 },
  { node: 'ButtonMid', action: 'bet_up', tapPx: 26 },
  { node: 'ButtonWide', action: 'spin', tapPx: 26 },
  { node: 'Lever', action: 'spin', tapPx: 44, aimTop: 0.012 },
];
export const TAP_MOVE_LIMIT = 14;
// Ближайшая к нажатию мишень выигрывает, но перекрывающиеся читаются сверху вниз, поэтому рычаг первый.
export const TAP_PRIORITY = ['Lever', 'ButtonWide', 'ButtonMid', 'ButtonLeft'];

// Клон геометрии, раздутый вдоль нормалей и отрисованный задними гранями (BackSide), даёт кант; толстый аддитивный клон — свечение. Обе скорлупы — дети узла, двигаются вместе с ним.
export const OUTLINE_ENABLED = true;
export const OUTLINE_NODES = ['ButtonLeft', 'ButtonMid', 'ButtonWide', 'Lever'];
// 1 юнит ≈ 1100 px при автомате ~0.4 юнита на три четверти экрана: 0.0016 ≈ 1.8 px канта, 0.0045 ≈ 5 px свечения. Выше 0.005 радиус рукояти ~0.008 — скорлупа съедает стержень.
export const OUTLINE_THICKNESS = 0.0016;
export const OUTLINE_COLOR = '#ffd75e';
export const OUTLINE_OPACITY = 0.95;
export const GLOW_THICKNESS = 0.0045;
export const GLOW_COLOR = '#ffa62e';
export const GLOW_OPACITY = 0.5;
export const PULSE_ENABLED = true;
export const PULSE_PERIOD_S = 1.7;
export const PULSE_MIN = 0.3;
export const OUTLINE_IDLE_ONLY = true;

// Эмиссивные экраны: те же узлы, что в GLB, только цифры нарисованы на canvas. BetDisplay («BET» на деке) остаётся как есть — это подпись, а не показания.
export const SCREENS_ENABLED = true;
// Размер и гарнитура заданы числами: строка вида 'bold 118px …' ломает подбор кегля — parseInt от 'bold' это NaN, и canvas молча возвращается к своим 10px.
export const SCREEN_FAMILY = 'ui-monospace, "SF Mono", Menlo, monospace';
// V=0 у экранов приходится на верх панели (конвенция glTF, так же грузит GLTFLoader): без flipY=false canvas переворачивается вверх ногами; u растёт вправо.
export const BET_SCREEN = {
  node: 'DisplayLeft',
  width: 512, height: 192,
  size: 118,
  flipY: false,
};
export const TICKER_SCREEN = {
  node: 'DisplayRight',
  width: 512, height: 192,
  size: 84,
  flipY: false,
  // 512×192 каждый кадр на 60 Гц — лишняя загрузка телефона ради текста. 210 px/с: полный цикл укладывается в полминуты, иначе строка не досматривается ни разу. 90 px — отступ между повторами.
  frame_ms: 45,
  speed: 210,
  gap: 90,
};
export const SCREEN_BG = '#080b10';
// В canvas пишется тон темнее нужного: материал домножает его на emissiveIntensity=2.
export const SCREEN_TEXT = '#c25f10';
export const SCREEN_GLOW = '#ff7a12';
export const SCREEN_GLOW_BLUR = 26;
// Emissive-экран сам светит только в камеру и читается наклейкой, поэтому перед панелью точечная лампа; INTENSITY в канделах, DISTANCE больше — и пятно ползёт на соседние детали.
export const SCREEN_LIGHT_ENABLED = true;
export const SCREEN_LIGHT_COLOR = '#ff7a12';
export const SCREEN_LIGHT_INTENSITY = 0.15;
export const SCREEN_LIGHT_DISTANCE = 0.22;
export const SCREEN_LIGHT_OFFSET = 0.05;

// Строка читается на 512 px: каждые ~50 px добавляют секунду к циклу. Плейсхолдеры {name}, {spins}, {jackpots}, {money_wins}, {length_wins}, {bets} подставляются из /gamba/state.
export const TICKER_LINES = [
  'TRASH LOTO',
  '{name}: {spins} спинов · {jackpots} джекпотов',
  'выиграно {money_wins}💰 {length_wins}см',
  'ставки {bets}',
  '3 в ряд — приз, крайние — утешение',
  'джекпот ×4–×6 + энергия',
];
export const TICKER_SEPARATOR = '  ✦  ';
export const WIN_HOLD_MS = 6000;

// На выигрыше левое табло уступает ставку: по строке приза пробегает блик, кегль дышит.
export const BET_WIN_CAPTION_ENABLED = true;
export const BET_WIN_SHIMPER_S = 1.15;
export const BET_WIN_SHIMPER_W = 0.34;
export const BET_WIN_BREATHE = 0.08;
// Блик светлее базы, шаг 45 мс — как у бегущей строки: материал экрана домножает canvas на emissiveIntensity=2, и в пике пробега строка должна оставаться читаемой, а не выбеливаться в пятно.
export const BET_WIN_SHIMPER_COLOR = '#ffd75e';
export const BET_WIN_FRAME_MS = 45;

// На выигрыш и проигрыш правый дисплей уступает бегущую строку одному пульсирующему слову: исход читается с одного взгляда, даже когда автомат вне кадра.
export const TICKER_FLASH_ENABLED = true;
export const TICKER_WIN_TEXT = 'ВЫИГРЫШ';
export const TICKER_LOSE_TEXT = 'ДОДЕП';
export const TICKER_FLASH_HOLD_MS = 3000;
// В провале слово не гаснет совсем, иначе мигание читается поломкой табло; 3000 мс держат слово, затем строка продолжается с того же места.
export const TICKER_FLASH_PULSE_S = 0.8;
export const TICKER_FLASH_MIN = 0.3;
export const TICKER_FLASH_PEAK = '#ffd75e';
export const TICKER_FLASH_FRAME_MS = 45;

// LEVER_REST_DEG=null берёт угол покоя из модели. LEVER_PIVOT — страховка при несовпадении якоря ноды с осью шарнира; в текущем slot.glb origin Lever уже на оси втулки (0.18, -0.12695, -0.02105), выключена.
export const LEVER_ENABLED = true;
// LEVER_PULL_DEG = 90 − наклон покоя: рывок кончается горизонтально к игроку и не цепляет корпус; LEVER_REST_DEG=105 — это наклон запечённых вертикальных 90° на 15° к фасаду.
export const LEVER_PULL_DEG = 75;
export const LEVER_DIRECTION = 1;
export const LEVER_REST_DEG = 105;
export const LEVER_PIVOT = null;

// Амплитуда нарочно меньше градуса: это дыхание кадра, а не вращающийся корпус.
export const IDLE_SWAY_ENABLED = true;
export const IDLE_SWAY_DEG = 0.8;
export const IDLE_SWAY_PERIOD_S = 9;
export const IDLE_SWAY_STOP_ON_SPIN = true;
// Мгновенный возврат подбрасывал корпус на ту же долю градуса за один кадр — это и выглядело дёрганьем в момент остановки барабанов.
export const IDLE_SWAY_FADE_S = 0.5;

// Тот же маятник для столов: кости и «21» дышат, пока раунд не начался, и замирают
// на своём угле во время броска/раздачи. Амплитуда меньше градусной — столы крупнее
// автомата в кадре, и их доворот читался бы как движение камеры.
export const STAGE_SWAY = {
  ENABLED: true,
  DEG: 0.5,
  PERIOD_S: 11,
  // Оба стола дышат в противофазе: в синхроне столы выглядели бы одним объектом,
  // качающимся через весь кадр.
  PHASE_DEG: 180,
  FADE_S: 0.6,
  STOP_ON_ROUND: true,
};

// Порядок сцен для свайпа: палец влево ведёт по списку вперёд. Автомат в центре,
// кости справа, «21» слева — как расположение столов на плане.
export const MODE_ORDER = ['bj', 'slot', 'dice'];
// Порог свайпа больше TAP_MOVE_LIMIT вдвое: тап остаётся тапом, а горизонтальный
// жест не считывается на половинке ширины пальца.
export const SWIPE = {
  ENABLED: true,
  MIN_PX: 64,
  // Наклонный жест ближе к вертикали — это прокрутка страницы, а не переход.
  MIN_RATIO: 1.6,
};

// Переопределяют TUNE в slot_model.js.
export const SPIN_DURATION = 1.5;
export const REEL_STOP_STAGGER = 0.45;
// Страховка по часам: при вставшем цикле отрисовки (вкладка спрятана, страница заморожена) спин разрешается через dur × фактор и доводит барабаны до серверного итога; 1.6 — живой спин не успевает упереться.
export const ANIM_DEADLINE_FACTOR = 1.6;

// Перелёт и возврат не меняют итоговый угол: на пейлайне стоит ровно серверный символ, меняется только вид.
export const REEL_INERTIA_ENABLED = true;
// Шаг кольца 45°, поэтому 10° — намёк на следующий символ, а не его показ.
export const REEL_OVERSHOOT_DEG = 10;
export const REEL_SETTLE_TIME = 0.24;

export const RESULT_DELAY_MS = 350;
export const RESULT_BANNER_HIDE_MS = 6000;
// Короткий отклик на нажатие, а не итог игры.
export const BET_LIMIT_HINT_MS = 1100;
// WIN_ON_SCREEN_ENABLED=false оставляет только строку статистики, а приз читается по потоку в лотке.
export const WIN_ON_SCREEN_ENABLED = true;

export const SPIN_API_TIMEOUT_MS = 8000;
