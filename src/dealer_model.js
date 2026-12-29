import * as THREE from 'three';
import { loadTextureBytes } from './loader.js';

// Дилер за столом — не меш, а кадр: анимация приходит атласом, где шесть поз
// стоят строкой слева направо. Поэтому здесь нет ни скелета, ни морфинга: есть
// номер кадра, две пластины и перетекание между ними.
//
// Номер кадра — униформа материала, а не texture.offset. Атлас на то и общий у
// костей и у «21», что загружен один раз: писать в offset.x значило бы дергать
// один объект из двух столов сразу, и на время перехода между сценами персонажи
// показывали бы по очереди то вдох, то выдох друг друга.

const deg = THREE.MathUtils.degToRad;
const f = (n) => Number(n).toFixed(5);

// Атлас грузится один раз на все столы: вторая выгрузка того же вебпа удвоила бы
// и сеть, и текстуру в памяти телефона. Клипы на одном листе делят карту, но не тайминг.
const texCache = new Map();
const clipCache = new Map();

function loadTexture(url, { srgb, anisotropy }) {
  return loadTextureBytes(url).then((tex) => {
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = anisotropy;
    return tex;
  });
}

function cachedTexture(url, opts) {
  if (!texCache.has(url)) {
    texCache.set(url, loadTexture(url, opts).then((tex) => {
      tex.repeat.set(1, 1);
      return tex;
    }));
  }
  return texCache.get(url);
}

// def: { URL, FRAMES, CYCLE_MS, LOOP, VOLUME }
// Кэш по определению, а не по адресу: два клипа на одном листе (жест короче покоя)
// обязаны жить своей длительностью и своим зацикливанием. Сама текстура при этом
// грузится один раз — окно кадра живёт в униформе материала, а не в повторе карты.
function clipKey(def, relief) {
  return [def.URL, def.FRAMES | 0, def.CYCLE_MS || 1000, def.LOOP !== false,
    def.VOLUME || '', relief ? 1 : 0].join(':');
}

async function loadClip(def, anisotropy, relief) {
  if (!def || !def.URL) return null;
  const key = clipKey(def, relief);
  if (!clipCache.has(key)) {
    clipCache.set(key, (async () => {
      const map = await cachedTexture(def.URL, { srgb: true, anisotropy });
      const frames = Math.max(1, def.FRAMES | 0);
      // Купол берётся только там, где рельеф включён в целом: VOLUME.ENABLED: false
      // обязан оставить плоскими оба листа, а не вернуть объём на жесте. Своей карте
      // клипа доверяем полностью — общий на весь дилера купол ушёл вместе с позой
      // дыхания, чей силуэт больше ни с одним листом не совпадает.
      let volume = null;
      if (relief && def.VOLUME) {
        try {
          volume = await cachedTexture(def.VOLUME, { srgb: false, anisotropy });
        } catch (error) {
          // Клип доигрывает плоским, если карта не пришла: рельеф —
          // украшение, отсутствие атласа — поломка.
          console.warn('[gamba] карта объёма клипа не загружена', def.VOLUME, error);
        }
      }
      return {
        map,
        volume,
        frames,
        cycleMs: Math.max(1, def.CYCLE_MS || 1000),
        loop: def.LOOP !== false,
        // Ширина считается по шагу ячейки, а не по телу: атлас печатается с
        // прозрачными полями, и без них фигура стала бы уже, чем нарисована.
        aspect: (map.image.width / frames) / map.image.height,
      };
    })());
  }
  return clipCache.get(key);
}

// Палитра бликов живёт hex-строками, как цвета зала, и мешается в sRGB: в рабочем
// линейном пространстве фиолетовый с янтарным дают серую грязь ровно на середине шкалы.
const hexCache = new Map();

function hexTriple(hex) {
  let t = hexCache.get(hex);
  if (!t) {
    const raw = String(hex || '#ffffff').replace('#', '');
    const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
    const n = parseInt(full, 16);
    t = Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [255, 255, 255];
    hexCache.set(hex, t);
  }
  return t;
}

// Точка на палитре: i — отрезок, k — доля внутри него.
function rampTriple(stops, t) {
  const p = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(p));
  const k = p - i;
  const a = stops[i];
  const b = stops[i + 1];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function mixTriple(a, b, k) {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

// Плоскость с лёгким изгибом: край уходит от камеры, и ключевой свет кладёт по
// телу собственную растяжку — без неё персонаж оставался бы наклейкой, какой бы
// нормальный ни был у него рельеф.
function bentPlane(segments, bendDeg) {
  const geo = new THREE.PlaneGeometry(1, 1, Math.max(1, segments | 0), 1);
  if (!(bendDeg > 0)) return geo;
  const theta = deg(bendDeg);
  const r = 1 / theta;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const phi = pos.getX(i) / r;
    pos.setX(i, r * Math.sin(phi));
    pos.setZ(i, r * Math.cos(phi) - r);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// Кромка, затухание низа и номер кадра — правки готового шейдера, а не своя
// программа: стандартный материал уже считает лампы сцены, и именно поэтому
// дилер темнеет вместе со столом при смене режима.
// Числа запекаются в исходник по тому же правилу, что у тонировки сукна: ключ
// программы обязан меняться вместе с настройкой, иначе шейдер остался бы от прежней.
// state — живой объект пластины (clip/frame/alpha/t): окно атласа вычисляется в
// момент сборки программы, иначе смена клипа с другим числом кадров осталась бы
// развёрнута прежним шагом.
function dealerMaterial(cfg, state, volume, glow) {
  const fade = cfg.FADE || {};
  const rim = cfg.RIM || {};
  // Две униформы вместо texture.offset и material.opacity: атлас на оба стола один,
  // а прозрачность материала забирает гашение сцены (applyStageFade пишет в неё
  // каждый кадр перехода), и кроссфейд, пиши он туда же, с ним и дрался бы.
  state.frame = { value: 0 };
  state.alpha = { value: 1 };
  const mat = new THREE.MeshStandardMaterial({
    map: state.clip.map,
    normalMap: volume || null,
    normalScale: new THREE.Vector2(cfg.RELIEF || 1, cfg.RELIEF || 1),
    roughness: cfg.ROUGHNESS === undefined ? 0.78 : cfg.ROUGHNESS,
    metalness: 0,
    transparent: true,
    // Глубина не пишется: за спиной дилера нет ничего, что обязано быть отрезано
    // по её силуэту, а полупрозрачные края переписали бы буфер и съели бы сукно.
    depthWrite: false,
    envMapIntensity: cfg.ENV_INTENSITY === undefined ? 0.25 : cfg.ENV_INTENSITY,
  });
  // Подсветка по кромке не даёт силуэту утонуть в тёмной зале, но это не эмиссия:
  // эмиссия осветлила бы и лицо, а нужен только край.
  if (cfg.LIFT > 0) {
    mat.emissive = new THREE.Color(cfg.LIFT_COLOR || 0xffffff);
    mat.emissiveMap = state.clip.map;
    mat.emissiveIntensity = cfg.LIFT;
  }

  // Кадр — окно шириной в 1/FRAMES внутри атласа. Карта объёма идёт тем же окном:
  // она напечатана поkadrovым атласом того же шага, и купол, оставленный на месте,
  // светил бы былой позой там, где тело уже ушло (двойная кромка по краям рук).
  const uvPatch = (frames) => (frames > 1 ? [
    '#ifdef USE_MAP',
    `  vMapUv = vec2(vMapUv.x * ${f(1 / frames)} + dealerFrame, vMapUv.y);`,
    '#endif',
    '#ifdef USE_NORMALMAP',
    `  vNormalMapUv = vec2(vNormalMapUv.x * ${f(1 / frames)} + dealerFrame, vNormalMapUv.y);`,
    '#endif',
    '#ifdef USE_EMISSIVEMAP',
    `  vEmissiveMapUv = vec2(vEmissiveMapUv.x * ${f(1 / frames)} + dealerFrame, vEmissiveMapUv.y);`,
    '#endif',
  ].join('\n') : '');

  // Перетекание поз — умножение альфы, а не material.opacity: гашение сцены
  // множит свою долю поверх этой и не сбрасывало бы уже начатый жест.
  const ramp = ['diffuseColor.a *= dealerAlpha;'].concat(fade.ENABLED === false ? [] : [
    `float dealerK = smoothstep(${f(fade.FROM || 0)}, ${f(fade.TO || 0.22)}, vDealerUv.y);`,
    'diffuseColor.a *= dealerK;',
    `diffuseColor.rgb *= mix(${f(fade.AO === undefined ? 0.35 : fade.AO)}, 1.0, dealerK);`,
  ]).join('\n      ');

  // Кромка добавляется к сумме света, а не в альбедо: иначе она гасла бы вместе с
  // лампами при смене режима и дилер вспыхивал бы на тёмном зале.
  // Якорь — строка объявления totalDiffuse, а не соседний include: three объявляет
  // эту переменную ПОСЛЕ <aomap_fragment>, и вставка перед ним не компилируется.
  const lightDecl = 'vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;';
  // Направление — в координатах пластины, а не света: пластина развёрнута к камере,
  // поэтому экранный край и есть тот же край, что и у лампы залы.
  const dir = rim.DIR || [-0.75, 0.55];
  const soft = rim.SOFT === undefined ? 1.6 : rim.SOFT;
  const mask = rim.MASK === undefined ? 0.85 : rim.MASK;
  const sideWeight = mask <= 0 ? '' : [
    'vec2 dealerSide = vec2(vDealerUv.x * 2.0 - 1.0, vDealerUv.y * 2.0 - 1.0);',
    `float dealerDir = pow(saturate(dot(dealerSide, normalize(vec2(${f(dir[0])}, ${f(dir[1])})))`,
    `  * 0.5 + 0.5), ${f(soft)});`,
    `float dealerSideK = mix(1.0, dealerDir, ${f(mask)});`,
  ].join('\n      ');
  // Пиксельная кромка: контур ложится блоками по сетке листа, а не плавным
  // френелем, — иначе блик выбивается из зернистой краски спрайта. Блок считается
  // от шага ячейки в текстелях, поэтому остаётся тем же числом строк после переезда
  // на лист другого размера.
  // Клетка берётся из фактической карты И В МОМЕНТ КОМПИЛЯЦИИ: putClip перекладывает
  // map и поднимает needsUpdate, а числа, запечённые в замыкании материала, остались
  // бы от первого листа. Пластина, собранная на 416-пиксельном пальце, до конца жизни
  // кроила бы контур по чужой сетке — на 374-пиксельном листе «руки за спиной» блок
  // выходил на 11% шире ячейки, а на разведённых руках (668) вдвое мельче (замер
  // стенда: dealerB.x = 0.01442 = 6/416 на пластине с атласом 2244 = 6×374).
  const depth = Math.max(1, (rim.PIXEL_DEPTH === undefined ? 2 : rim.PIXEL_DEPTH) | 0);
  // Затухание внутреннего кольца: пиксель в двух блоках от края светится слабее
  // крайнего, иначе кромка стала бы плашкой в две клетки.
  const inner = rim.PIXEL_INNER === undefined ? 0.5 : rim.PIXEL_INNER;
  // Доля гладкого френеля под пиксельным контуром: 0 оставляет только блоки.
  const smoothK = rim.PIXEL_SMOOTH === undefined ? 0.35 : rim.PIXEL_SMOOTH;
  // Яркость самого контура относительно силы блика: на единицу он ложится белым
  // кантом по всему силуэту и съедает кисть (замер стенда на потолке GAIN_CAP),
  // ниже — остаётся подсветкой грани, какой её рисуют в пиксель-арте.
  const pxGain = rim.PIXEL_GAIN === undefined ? 0.55 : rim.PIXEL_GAIN;
  // Наклон купола в направлении лампы: пустой сосед снаружи сам по себе не говорит,
  // куда смотрит грань, и на растопыренных пальцах каждая клетка оказалась краевой —
  // кисть залило белым (замер стенда). 0 выключает привязку.
  const tilt = rim.PIXEL_TILT === undefined ? 1.2 : rim.PIXEL_TILT;
  // Ступени яркости контура: плавный спуск внутри кромки снова делает её аэрографом.
  // 1 оставляет контур одноцветным заливкой.
  const levels = Math.max(1, (rim.PIXEL_LEVELS === undefined ? 3 : rim.PIXEL_LEVELS) | 0);
  // Упорядоченный дизеринг между ступенями по той же сетке блоков: без него граница
  // ступени идёт ровной линией и читается обводкой, с ним — шахматным краем, каким
  // граница света рисуется в пиксель-арте. 0 выключает зерно.
  const dither = rim.PIXEL_DITHER === undefined ? 0.7 : rim.PIXEL_DITHER;
  const dl = Math.hypot(dir[0], dir[1]) || 1;
  const dnx = dir[0] / dl;
  const dny = dir[1] / dl;
  // Гладкая кромка — от наклона запечённого купола, а не от френеля: френель смотрит
  // в камеру, и под косым взглядом залы он светил отвёрнутые от луча площадки (низ
  // шляпы, грудь) вуалью на пол-тела, а гейт по наклону гасил её вместе с бликом.
  // xy нормали с куполом в середине тела около нуля и растёт к силуэту, направлен
  // наружу: dot с лучом оставляет кромку освещённому склону, одинаково с любой
  // камеры. Степень сжимает свечение к самому контуру.
  const slopePower = rim.SLOPE_POWER === undefined ? 1.6 : rim.SLOPE_POWER;
  // Шаг зонда — в текстелях по обеим осям. dealerB измеряется в uv ПЛАСТИНЫ, а зонд
  // идёт уже по uv атласа, где горизонт сжат во столько раз, сколько кадров в листе:
  // без поправки сосед слева ищется не в px, а в px×frames текстелях (замер стенда:
  // полоса глубиной 4 текстеля против 2 при изотропном шаге). На позе с длинным ровным
  // краем — руки за спиной — это размазывает контур в широкую полосу по телу.
  const probeIso = rim.PIXEL_PROBE_TEXEL !== false;
  // Лист, на котором пластина собралась: с PIXEL_CELL_LIVE: false сетка блоков и окно
  // атласа остаются запечёнными от него — прежний вид кромки, где на переставленном
  // листе блок кроился чужой ячейкой (374-пиксельная поза вела сетку от 416, т. е.
  // 5,4 текстеля вместо 6, а разведённые руки на 668 — вдвое мельче задуманного).
  const homeClip = state.clip;
  const liveCell = rim.PIXEL_CELL_LIVE !== false;
  // Всё, что зависит от листа, считается заново на каждой сборке программы: putClip
  // перекладывает map и поднимает needsUpdate, а числа из замыкания материала
  // остались бы от прежнего листа.
  const grid = (clip) => {
    if (!(rim.PIXEL > 0)) return null;
    const src = liveCell ? clip : homeClip;
    const img = src.map && src.map.image;
    if (!img) return null;
    const cell = { w: img.width / src.frames, h: img.height };
    return {
      cell,
      b: [rim.PIXEL / cell.w, rim.PIXEL / cell.h],
      // Окно кадра сжимает горизонт атласа: и шаг блока, и шаг зонда идут через 1/FRAMES.
      win: 1 / src.frames,
      probe: [rim.PIXEL / cell.w * (probeIso ? 1 / src.frames : 1) * dnx,
        rim.PIXEL / cell.h * dny],
    };
  };
  const pixelBlock = (g) => g ? [
    `vec2 dealerB = vec2(${f(g.b[0])}, ${f(g.b[1])});`,
    'vec2 dealerQ = (floor(vDealerUv / dealerB) + vec2(0.5)) * dealerB;',
    // Шаг блока пересчитывается в uv атласа: окно кадра сдвигает только горизонт.
    `vec2 dealerQuv = vec2(dealerQ.x * ${f(g.win)} + dealerFrame, dealerQ.y);`,
    'float dealerEdge = 0.0;',
  ].concat(Array.from({ length: depth }, (_, i) => {
    const r = i + 1;
    return `dealerEdge = max(dealerEdge, (1.0 - saturate(texture2D(map, dealerQuv`
      + ` + vec2(${f(g.probe[0] * r)}, ${f(g.probe[1] * r)})).a * 4.0))`
      + ` * ${f(i === 0 ? 1 : Math.pow(inner, i))});`;
  })).concat(tilt > 0 ? [
    // normal — уже с куполом и уже в координатах камеры: пластина стоит к ней лицом,
    // поэтому xy этого вектора и есть экранный наклон грани.
    `dealerEdge *= pow(saturate(dot(vec2(normal.x, normal.y), vec2(${f(dnx)}, ${f(dny)})) / 0.5)`,
    `  , ${f(tilt)});`,
  ] : []).concat(levels > 1 ? [
    'vec2 dealerCell = mod(floor(vDealerUv / dealerB), 4.0);',
    'float dealerBx = mod(dealerCell.x, 2.0) * 2.0 + floor(mod(dealerCell.x, 4.0) / 2.0);',
    'float dealerBy = mod(dealerCell.y, 2.0) * 2.0 + floor(mod(dealerCell.y, 4.0) / 2.0);',
    `dealerEdge = min(1.0, floor(dealerEdge * ${f(levels)} + (dealerBx * 4.0 + dealerBy) / 16.0`,
    `  * ${f(dither)}) / ${f(levels)});`,
  ] : []).join('\n      ') : '';
  const rimLines = (g) => rim.ENABLED === false ? '' : [
    'float dealerFres = pow(saturate(1.0 - dot(normalize(normal), normalize(vViewPosition))),',
    `  ${f(rim.POWER || 3)});`,
    'float dealerSlope = pow(saturate(dot(vec2(normal.x, normal.y),',
    `  vec2(${f(dnx)}, ${f(dny)}))), ${f(slopePower)});`,
    sideWeight,
    pixelBlock(g),
    // Цвет и сила кромки — униформы, а не числа в источнике: блик меняется каждый
    // кадр, и запечённое значение перебирало бы программу на каждом ударе баса.
    'vec3 dealerRim = dealerRimColor * dealerRimGain',
    g ? `  * (${f(smoothK)} * dealerFres${mask > 0 ? ' * dealerSideK' : ''} + ${f(pxGain)} * dealerEdge)`
      : '  * dealerSlope',
    fade.ENABLED === false ? '  * diffuseColor.a;' : '  * dealerK * diffuseColor.a;',
    'totalDiffuse += dealerRim;',
  ].filter(Boolean).join('\n      ');

  mat.onBeforeCompile = (shader) => {
    const g = grid(state.clip);
    shader.uniforms.dealerFrame = state.frame;
    shader.uniforms.dealerAlpha = state.alpha;
    shader.uniforms.dealerRimColor = glow.color;
    shader.uniforms.dealerRimGain = glow.gain;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform float dealerFrame;\nvarying vec2 vDealerUv;\nvoid main() {\n\tvDealerUv = uv;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n${uvPatch(state.clip.frames)}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>'
        // Номер кадра нужен и во фрагменте: пиксельная кромка сама ходит по карте
        // за соседними блоками, а окно атласа живёт в этой униформе.
        + (g ? '\nuniform float dealerFrame;' : '')
        + '\nuniform float dealerAlpha;\n'
        + 'uniform vec3 dealerRimColor;\nuniform float dealerRimGain;\nvarying vec2 vDealerUv;')
      .replace('#include <map_fragment>', `#include <map_fragment>\n      ${ramp}`)
      .replace(lightDecl, `${lightDecl}\n      ${rimLines(g)}`);
  };
  mat.customProgramCacheKey = () => ['dealer',
    state.clip.frames,
    fade.ENABLED === false ? 0 : 1, fade.FROM, fade.TO, fade.AO,
    rim.ENABLED === false ? 0 : 1, rim.POWER,
    rim.MASK, rim.SOFT, (rim.DIR || []).join(','), slopePower,
    // Пиксельная кромка печатается в исходнике: шаг блока зависит и от настройки, и
    // от ширины ячейки, а переставленный лист обязан собрать новую программу.
    rim.PIXEL, depth, inner, smoothK, pxGain, tilt, levels, dither, probeIso ? 1 : 0,
    liveCell ? 1 : 0,
    // Ключ идёт по фактической карте, а не по той, что была на сборке материала:
    // putClip перекладывает normalMap между клипами, и программа без USE_NORMALMAP
    // осталась бы висеть на пластине, у которой купол появился позже.
    (function () {
      const g = grid(state.clip);
      return g && [g.cell.w, g.cell.h].join('x');
    })(), cfg.RELIEF, cfg.LIFT, !!mat.normalMap].join(':');
  return mat;
}

// Блик — одна пара униформ на дилера, а не на пластину: во время перетекания обе
// пластины красит один и тот же трек, и писать им разные цвета значило бы развести
// переход по тону.
// Покой (RIM.COLOR / RIM.GAIN) живёт отдельной тройкой: в тишине блик обязан
// возвращаться ровно к нему, а не к последнему тону трека.
function glowState(cfg) {
  const rim = cfg.RIM || {};
  const rest = hexTriple(rim.COLOR || '#ffffff');
  return {
    color: { value: new THREE.Color().setRGB(rest[0] / 255, rest[1] / 255, rest[2] / 255, THREE.SRGBColorSpace) },
    rest,
    gain: { value: rim.GAIN === undefined ? 0.5 : rim.GAIN },
    // Тело: эмиссия — свойство материала, её красим напрямую, без униформы.
    lift: cfg.LIFT > 0 ? hexTriple(cfg.LIFT_COLOR || '#ffffff') : null,
  };
}

function plate(cfg, clip, glow) {
  // Старт с произвольной фазы: два стола, дыши они в такт, выглядят одним зеркалом.
  const state = { clip, t: Math.random() * clip.cycleMs };
  const mesh = new THREE.Mesh(bentPlane(cfg.SEGMENTS || 12, cfg.BEND_DEG || 0),
    dealerMaterial(cfg, state, clip.volume, glow));
  mesh.name = 'DealerPlate';
  // Тот же объект, что видит замыкание шейдера: запись клипа в userData меняет и
  // окно атласа при пересборке программы, а не только текстуру материала.
  mesh.userData = state;
  mesh.visible = false;
  mesh.frustumCulled = false;
  return mesh;
}

// Отдаёт true, когда клип-однократка дошёл до последнего кадра.
function advancePlate(mesh, dt) {
  const st = mesh.userData;
  const clip = st.clip;
  if (!clip || clip.frames < 2) return false;
  st.t += dt * 1000;
  const past = st.t >= clip.cycleMs;
  if (past) {
    if (clip.loop) st.t %= clip.cycleMs;
    else st.t = clip.cycleMs - 1;      // жест замирает на финальной позе, а не обнуляется
  }
  st.frame.value = Math.min(clip.frames - 1,
    Math.floor(st.t / clip.cycleMs * clip.frames)) / clip.frames;
  return past && !clip.loop;
}

// Поза задаёт, где дилер стоит у своего стола и каким клипом дышит: два стола
// обязаны расходиться хотя бы разворотом, иначе зал выглядел бы одной декорацией.
function applyPose(mesh, pose, height) {
  const pos = pose.POS || [0, 0, 0];
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(deg(pose.TILT_DEG || 0), deg(pose.YAW_DEG || 0), deg(pose.ROLL_DEG || 0));
  mesh.scale.set(height * (pose.ASPECT || mesh.userData.clip.aspect), height, 1);
}

export async function createDealer({ cfg, renderer, stage }) {
  if (!cfg || !cfg.ENABLED) return null;
  let pose = cfg.POSES && cfg.POSES[stage];
  if (!pose) return null;
  const anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 1;

  // Рельеф включён, пока он не выключен настройкой: каждый лист несёт свой купол, и
  // VOLUME.ENABLED: false снимает их со всех сразу.
  const relief = !cfg.VOLUME || cfg.VOLUME.ENABLED !== false;

  // Пул поз покоя. Без него (IDLE.ENABLED: false или один лист в списке) дилер стоит
  // на DEFAULT_CLIP, и перебор выключается полностью. Имя — idleCfg: `idle` уже занята
  // локальной переменной перетекания.
  const idleCfg = cfg.IDLE || {};
  const idlePool = (idleCfg.ENABLED !== false && Array.isArray(idleCfg.CLIPS))
    ? idleCfg.CLIPS.filter((name) => cfg.CLIPS && cfg.CLIPS[name]) : [];
  const pool = idlePool.length ? idlePool : [cfg.DEFAULT_CLIP];
  const rotateMs = pool.length > 1
    ? (idleCfg.ROTATE_MS === undefined ? 5000 : idleCfg.ROTATE_MS) : 0;
  const isIdle = (name) => pool.indexOf(name) >= 0;
  let lastIdle = null;
  // Тот же лист подряд менять бессмысленно: переход не виден, а пластина всё равно
  // перетекает. Поэтому из выбора исключена предыдущая поза.
  function pickIdle() {
    if (pool.length < 2) return pool[0];
    const rest = pool.filter((name) => name !== lastIdle);
    const list = rest.length ? rest : pool;
    lastIdle = list[Math.floor(Math.random() * list.length)];
    return lastIdle;
  }

  let clipName = pose.CLIP || pickIdle();
  const homePose = pose;   // поза стола: жест обязан вернуть персонажа на его место
  const clip = await loadClip(cfg.CLIPS[clipName], anisotropy, relief);
  if (!clip) throw new Error(`дилер: клип ${clipName} не загружен`);

  const glow = glowState(cfg);

  const group = new THREE.Group();
  group.name = `Dealer_${stage}`;
  const plates = [plate(cfg, clip, glow), plate(cfg, clip, glow)];
  group.add(...plates);
  for (const mesh of plates) applyPose(mesh, pose, cfg.HEIGHT);
  plates[0].visible = true;

  // Все листы кроме стартового выгружаются заранее и без ожидания: ни награда, ни
  // смена позы покоя не обязаны терять кадр на сеть, а кэш держит их на оба стола.
  const gesture = cfg.GESTURE;
  const loss = cfg.LOSS;
  const greetCfg = cfg.GREET;
  if (idleCfg.PRELOAD !== false) {
    for (const name of Object.keys(cfg.CLIPS || {})) {
      if (name === clipName) continue;
      void loadClip(cfg.CLIPS[name], anisotropy, relief)
        .catch((error) => console.warn('[gamba] лист дилера не предзагружен', name, error));
    }
  }

  let live = 0;
  let swap = null;   // { idle, from, t, ms }: пластина idle проступает поверх живущей

  const music = cfg.MUSIC || {};
  // Палитра — тона зала, но блик складывается в свет, а не ложится краской: тёмный стоп
  // при той же плотности почти не светит (замер кадра: золото и крем зажигают 17–22 тысячи
  // пикселей пластины, янтарно-коричневый и зелёный низ полосы — по одному). Поэтому каждому
  // стопу возвращается яркость самого светлого из них — тон различается, сила блика остаётся
  // заданной плотностью, а не тем, какой цвет очереди выпал. EQUALIZE: false — цвета
  // уходят как написаны, и тёмный стоп гасит блик до нуля.
  const rawStops = (music.PALETTE || []).map(hexTriple);
  const brightest = rawStops.reduce((m, t) => Math.max(m, Math.max(t[0], t[1], t[2])), 0);
  const stops = music.EQUALIZE === false ? rawStops : rawStops.map((t) => {
    const top = Math.max(t[0], t[1], t[2]);
    return top <= 0 ? t : t.map((v) => Math.min(255, v * brightest / top));
  });
  const restGain = glow.gain.value;
  const restColor = glow.rest;
  const liftBase = glow.lift;
  const lowBands = Math.max(1, music.KICK_BANDS || 3);
  const topBars = Math.max(1, music.TOP_BARS || 4);
  // Буфер «самых высоких полос»: перебор с вставкой по 24 полосы дешевле сортировки,
  // и бит живёт именно в них — среднее по всему залу слишком ровное для вспышки.
  const tops = new Float32Array(topBars);
  // Состояние блика: плотность кромки (она же доля цвета, пришедшего из трека),
  // медленная норма пика и тон палитры, до которого кромка сейчас доезжает.
  let shine = restGain;
  let mean = 0;
  let lowMean = 0;
  // Нижняя рейка верхних полос: провал схватывает сразу, после провала ползёт вверх.
  // Пики считаются от неё, а не от нормы: норма — середина гребня, и «на девятую выше
  // середины» пробивают только самые сильные удары, остальной ритм оставался невидим.
  let rail = 0;
  let hue = 0;
  let slot = 0;
  let sinceSwap = 0;

  // Полосы зала — уже нормализованный и сглаженный спектр (0..1 на полосу), поэтому
  // блик берёт их как есть: второй FFT на том же треке телефон оплачивает каждый кадр.
  // Блик живёт усреднёнными пиками полос, а не формой спектра: цвет, поехавший за
  // центром тяжести энергии, читался радужной кашей вместо бита.
  function driveGlow(eq, dt) {
    if (music.ENABLED === false) return;
    const step = Math.max(0.001, dt);
    sinceSwap += step * 1000;
    const bands = eq && eq.levels;
    // eq.live — трек отдаёт анализатору живые данные: без него полосы рисует дыхание
    // зала (idleWave), и следовать за ним под глушителем значило бы плясать в тишине.
    const sounding = Boolean(bands && bands.length > 1 && eq.live);
    let peak = 0;
    let kick = 0;
    if (sounding) {
      const n = bands.length;
      let low = 0;
      tops.fill(0);
      for (let i = 0; i < n; i += 1) {
        const w = Math.max(0, bands[i]);
        if (i < lowBands && w > low) low = w;
        // Вставка в верхние K: держим отсортированный по убыванию хвост из K чисел.
        if (w > tops[topBars - 1]) {
          let j = topBars - 1;
          while (j > 0 && tops[j - 1] < w) { tops[j] = tops[j - 1]; j -= 1; }
          tops[j] = w;
        }
      }
      let sum = 0;
      for (let i = 0; i < topBars; i += 1) sum += Math.min(1, tops[i]);
      const level = sum / topBars;
      // Первая вспышка не должна быть знаком того, что трек просто запустился: норма
      // стартует с самого пика, а не с нуля, и бит считается уже от неё.
      if (mean <= 0) mean = level;
      const km = 1 - Math.exp(-step / Math.max(0.05, music.MEAN_TAU_S || 0.9));
      mean += (level - mean) * km;
      const jump = Math.max(0, level - mean * (music.PEAK_OVER === undefined ? 1.12 : music.PEAK_OVER));
      peak = Math.min(1, (jump / Math.max(0.05, mean))
        / Math.max(0.05, music.PEAK_FULL === undefined ? 0.12 : music.PEAK_FULL));
      // Рейка идёт за верхом в тот же кадр вниз и ползёт вверх с PULSE_TAU_S: быстро
      // ползёт — гребень съедает сам себя, медленно — тишина после проигрыша продолжает
      // светить. Прыжок берётся доля от рейки, а не абсолютом: на тихом треке те же
      // сотые доли читаются вдвое сильнее. PULSE: 0 выключает детектор целиком.
      if (rail <= 0 || level < rail) rail = level;
      else rail += (level - rail) * (1 - Math.exp(-step / Math.max(0.05, music.PULSE_TAU_S || 0.4)));
      const over = (level - rail) / Math.max(0.12, rail) - (music.PULSE_MIN || 0);
      peak = Math.min(1, Math.max(peak, (music.PULSE || 0) * Math.min(1,
        Math.max(0, over) / Math.max(0.05, music.PULSE_FULL || 0.3))));
      // Бочка считается тем же способом, что и верх: от своей нормы, а не от абсолютной
      // громкости. Живой трек держит нижние полосы на 0.25–0.50 между ударами, и доля от
      // собственной высоты нижней полосы зажигала бы кромку непрерывно — ритм исчезал.
      if (lowMean <= 0) lowMean = low;
      lowMean += (low - lowMean) * km;
      const lowJump = Math.max(0, low - lowMean * (music.KICK_OVER === undefined ? 1.15 : music.KICK_OVER));
      kick = Math.min(1, (lowJump / Math.max(0.05, lowMean))
        / Math.max(0.05, music.KICK_FULL === undefined ? 0.18 : music.KICK_FULL));
      if (stops.length > 1 && jump > (music.SWAP_JUMP || 0.1)
        && sinceSwap >= (music.SWAP_MIN_MS || 850)) {
        sinceSwap = 0;
        slot = (slot + 1) % stops.length;
      }
    }
    // Тон едет к следующему, а не подмигивает им.
    const span = stops.length > 1 ? stops.length - 1 : 1;
    hue += (slot / span - hue) * (1 - Math.exp(-step / Math.max(0.02, music.HUE_TAU_S || 0.22)));

    // Вспышка быстрая, затухание медленное: на равных таво блик лишь дышал, и бит не
    // читался вовсе. Потолок держит кромку от отбеливания шляпы на плотном месте.
    const target = Math.min(music.GAIN_CAP === undefined ? 0.9 : music.GAIN_CAP,
      restGain + (music.GAIN_PEAK || 0.55) * peak + (music.KICK || 0) * kick);
    const tau = target > shine
      ? Math.max(0.01, music.ATTACK_TAU_S || 0.05)
      : Math.max(0.01, music.DECAY_TAU_S || 0.28);
    shine += (target - shine) * (1 - Math.exp(-step / tau));
    glow.gain.value = shine;

    if (stops.length < 2) return;
    // Цвет привязан к той же плотности, что и прозрачность кромки: чем слабее бит, тем
    // ближе блик к своему статичному тону — и в тишине он остаётся ровно RIM.COLOR.
    const k = Math.min(1, Math.max(0,
      (shine - restGain) / Math.max(0.05, music.GAIN_PEAK || 0.55)));
    const tint = rampTriple(stops, hue);
    const edge = mixTriple(restColor, tint, k);
    glow.color.value.setRGB(edge[0] / 255, edge[1] / 255, edge[2] / 255, THREE.SRGBColorSpace);
    // Корпус подкрашивается тем же тоном и слабо: блики должны оставаться на кромке.
    if (liftBase) {
      const body = mixTriple(liftBase, tint, k * Math.min(1, music.BODY_TINT || 0));
      for (const mesh of plates) {
        mesh.material.emissive.setRGB(body[0] / 255, body[1] / 255, body[2] / 255, THREE.SRGBColorSpace);
      }
    }
  }

  function putClip(mesh, next) {
    // Поза применяется всегда: две позы могут дышать одним атласом, и выход по совпадению
    // карты оставил бы персонажа на прежнем месте у стола.
    // И идёт она ПОСЛЕ записи клипа: ширина пластины берётся из шага ячейки нового листа,
    // прежнее значение сжало бы разведённые руки на треть (замер стенда: 0.375 вместо 0.601).
    const prev = mesh.userData.clip;
    if (prev === next) {
      // Второй вызов того же листа: покой продолжает свою фазу, а жест обязан
      // начаться заново — резервная пластина стоит на нём с прошлой награки, и без
      // сброса руки раскрылись бы с середины (замер: кадр 4 из 6 вместо нуля).
      if (!isIdle(clipName)) mesh.userData.t = 0;
    } else {
      mesh.userData.clip = next;
      mesh.userData.t = 0;
      mesh.material.map = next.map;
      // Эмиссия — тот же атлас: без синхронизации кромка светилась бы прежней позой,
      // пока тело уже перешло на новую.
      if (mesh.material.emissiveMap) mesh.material.emissiveMap = next.map;
      // Купол едет вместе с листом: карта объёма печатается по силуэту, и на разведённых
      // руках прежний купол дал бы валик по торсу вместо складок. Не совпадёт шаг ячеек —
      // съедет и рельеф, поэтому у клипа своя карта, а не купол покоя.
      mesh.material.normalMap = next.volume || null;
      mesh.material.needsUpdate = true;
    }
    applyPose(mesh, pose, cfg.HEIGHT);
  }

  // Перетекание — единственное, что мешает смене позы стать подмигиванием: пластины
  // перетекают, а не выпрыгивают из-за стола.
  function crossfadeTo(next) {
    const idle = swap ? swap.idle : 1 - live;
    const mesh = plates[idle];
    putClip(mesh, next);
    // Середина перехода: новая поза ложится в него без рестарта, иначе пластина
    // мигнула бы назад в нулевую прозрачность.
    if (swap) return;
    mesh.userData.alpha.value = 0;
    mesh.visible = true;
    swap = { idle, from: live, t: 0, ms: Math.max(1, cfg.CROSSFADE_MS || 320) };
  }

  // Новая анимация — строка в DEALER.CLIPS и вызов play('имя'). Функция, а не метод
  // объекта: setPose и автовозврат однократки зовут её из замыкания, где имени метода
  // не существует.
  function play(name) {
    const def = cfg.CLIPS[name];
    if (!def) return Promise.resolve();
    clipName = name;
    // Новый лист начинает свой отсчёт простоя: позе покоя надо прожить ROTATE_MS, а не
    // доедать остаток прежней.
    idleMs = 0;
    return loadClip(def, anisotropy, relief)
      .then((next) => { if (next) crossfadeTo(next); })
      .catch((error) => console.error(`[gamba] клип дилера ${name} не загружен`, error));
  }

  // Сколько кадров жест ещё держится и сколько времени стоит текущая поза покоя;
  // оба считаются накопленным dt в update.
  let holdMs = 0;
  let idleMs = 0;

  function goHome() {
    holdMs = 0;
    if (!isIdle(clipName)) {
      // Награда отпустилась — дилер возвращается к столу уже другой позой.
      pose = homePose;
      void play(pickIdle());
    }
  }

  // Общий ход обеих реакций стола: клип играется, пока держится HOLD_MS, и возвращается
  // к покою. Разнятся только блок настроек и лист.
  // Повторная реакция внутри того же жеста его только продлевает — перетекание
  // поверх незавершённого перехода вернуло бы пластину в нулевую прозрачность.
  function react(block) {
    if (!block || block.ENABLED === false) return false;
    const name = block.CLIP;
    if (!cfg.CLIPS[name]) return false;
    holdMs = Math.max(1, block.HOLD_MS || 2000);
    if (clipName !== name) void play(name);
    return true;
  }

  // Награда: дилер разводит руки на GESTURE.HOLD_MS и возвращается к своему столу.
  function celebrate() { return react(gesture); }

  // Проигрыш: дилер насмехается на LOSS.HOLD_MS. Смех отпускается тем же возвратом к
  // случайной позе покоя, что и жест награды, — стол не должен застрять с перстом.
  function mock() { return react(loss); }

  // Приветствие: первый заход за стол дилер танцует на GREET.HOLD_MS. Держится он той
  // же рукой, что и две реакции: поза не из пула, поэтому isIdle на время держания
  // выключает счётчик перебора, а goHome возвращает стола на случайный покой.
  function greet() { return react(greetCfg); }

  return {
    group,
    get clip() { return clipName; },

    play,

    celebrate,

    mock,

    greet,

    // Новая поза — строка в DEALER.POSES: место у стола, разворот и, если стол хочет
    // конкретный лист, клип к нему. Без CLIP стол берёт случайную позу покоя.
    setPose(poseName) {
      const next = cfg.POSES && cfg.POSES[poseName];
      if (!next || next === pose) return Promise.resolve();
      pose = next;
      // Стол сменился — недоигранный жест старого стола не должен дотягиваться до нового.
      holdMs = 0;
      // Тот же клип при новой позе всё равно обязан перетечь: двигается пластина,
      // а не только окно атласа.
      return play(next.CLIP || pickIdle());
    },

    update(dt, eq) {
      driveGlow(eq, dt);
      const ended = advancePlate(plates[live], dt);
      if (swap) {
        advancePlate(plates[swap.idle], dt);
        swap.t += dt * 1000;
        const k = Math.min(1, swap.t / swap.ms);
        plates[swap.idle].userData.alpha.value = k;
        plates[swap.from].userData.alpha.value = 1 - k;
        if (k >= 1) {
          plates[swap.from].visible = false;
          plates[swap.from].userData.alpha.value = 1;
          live = swap.idle;
          swap = null;
        }
      }
      // Жест-однократка обязан отпуститься сам: иначе «раздача» осталась бы позой,
      // из которой дилер уже не выходит. Домой возвращается и тело, а не только карта —
      // иначе жест оставил бы персонажа стоять там, где его позвали.
      if (ended) goHome();
      // Жест на зацикленном листе отпускается таймером, и считается он накопленным dt,
      // а не setTimeout: под фоном кадры идут рывками, и счёт по часам убежал бы вперёд
      // того, что игрок видит на экране.
      if (holdMs > 0) {
        holdMs -= dt * 1000;
        if (holdMs <= 0) goHome();
      }
      // Поза покоя меняется и сама: кто просто смотрит на стол, не обязан смотреть на
      // один и тот же кадр. Счётчик живёт только на покое и только на спокойной
      // пластине — перетекание поверх незакрытого вернуло бы пластину в нулевую
      // прозрачность, а жест на время держания вообще не считается простоем.
      if (rotateMs > 0 && !swap && isIdle(clipName)) {
        idleMs += dt * 1000;
        if (idleMs >= rotateMs) void play(pickIdle());
      }
    },

    dispose() {
      // Карты остаются в кэше: атлас и купол общие на оба стола, а два одинаковых
      // экспонента в памяти телефона — ровно то, от чего кэш спасает.
      for (const mesh of plates) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
