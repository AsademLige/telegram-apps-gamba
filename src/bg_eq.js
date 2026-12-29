import * as THREE from 'three';
import { EQ_BG, EQ_SPILL, SOUND_UI } from './config.js';
import { bgElement } from './music.js';
import { tapMusic, isMuted } from './sound.js';

// Фоновый эквалайзер живёт в своём <canvas> ПОД прозрачным канвасом three.js
// (см. index.html): сцена его не рисует, поэтому он остаётся в кадре на всех трёх
// столах, не попадает ни в кадрирование, ни в луч тапа, и его свет не трогает HUD.
// Буфер нарочно крошечный и растянут на весь экран: билинейная фильтрация сама
// размазывает полосы, и это дешевле полноэкранного фильтра на каждом кадре.

const tripleCache = new Map();

// Цвета конфига лежат строками '#rrggbb', а градиенту canvas нужен цвет с альфой и
// смешанный по высоте полосы: держать шесть готовых 'rgba(...)' значило бы развести
// их вразнобой с палитрой.
function triple(hex) {
  let rgb = tripleCache.get(hex);
  if (!rgb) {
    const raw = String(hex || '#ffffff').replace('#', '');
    const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
    const n = parseInt(full, 16);
    rgb = Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [255, 255, 255];
    tripleCache.set(hex, rgb);
  }
  return rgb;
}

function rgba(hex, a) {
  const [r, g, b] = triple(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

// Смешение в sRGB, не в линейном: глаз читает цвет пикселя, а не свет, и в линейном
// переходе зелёный с янтарным дали бы грязно-серое болото посередине.
function mix(from, to, t) {
  const a = triple(from);
  const b = triple(to);
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function rgbaCss(c, a) {
  return `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

// Логарифмические полосы по частоте: линейная разбивка складывает весь удар в первые
// две полосы, остальные остаются мёртвыми. Границы известны только вместе с
// семпл-рейтом контекста, поэтому считаются после подключения анализатора.
function bandEdges(sampleRate, bins, bars) {
  const nyquist = Math.max(1, sampleRate / 2);
  const ratio = Math.max(1.01, EQ_BG.FREQ_MAX / Math.max(1, EQ_BG.FREQ_MIN));
  const edge = (i) => Math.round((EQ_BG.FREQ_MIN * Math.pow(ratio, i / bars) / nyquist) * bins);
  const out = [];
  let cursor = Math.max(0, Math.min(bins - 1, edge(0)));
  for (let i = 0; i < bars; i += 1) {
    // Минимум один бин на полосу: иначе верхняя часть спектра досталась бы пустым
    // отрезкам, и полоса молчала бы навсегда.
    const to = Math.max(cursor + 1, Math.min(bins, edge(i + 1)));
    out.push([cursor, to]);
    cursor = Math.min(bins - 1, to);
  }
  return out;
}

export function createBgEq(scene) {
  if (!EQ_BG.ENABLED) return null;
  const el = document.getElementById('bg-eq');
  const ctx = el && el.getContext ? el.getContext('2d') : null;
  if (!ctx) return null;

  const bars = Math.max(4, Math.round(EQ_BG.BARS));
  const levels = new Float32Array(bars);
  // Средняя каждой полосы, от которой считается её уровень: стартует с MIN_AVG, чтобы
  // первые кадры не разгонялись из шума.
  const avg = new Float32Array(bars).fill(EQ_BG.NORM.MIN_AVG);
  const geo = new Float32Array(bars * 2);
  let data = null;
  let bands = null;
  let analyser = null;
  // Контекст встаёт не с первого касания, поэтому стучимся в него редко.
  let nextTry = 0;
  let silentS = 0;
  let warned = false;
  let bass = 0;
  // Полосы дышат сами, когда трека нет, а соседу (бликам дилера) нужна не гребёнка, а
  // правда: live — признак того, что уровни сейчас идут из спектра, а не из волны.
  let live = false;
  let last = -1;
  let w = 0;
  let h = 0;
  let lamp = null;

  if (EQ_SPILL.ENABLED && scene) {
    // Рассеянный свет без направления: направленный с тыла читался бы вторым
    // источником и спорил с затемнёнными обоями.
    lamp = new THREE.AmbientLight(new THREE.Color(EQ_SPILL.COLOR), EQ_SPILL.BASE);
    lamp.name = 'BgEqSpill';
    scene.add(lamp);
  }

  function fit() {
    // Пиксель буфера квадратный: иначе мягкость растягивается вдоль одной оси, и
    // «далеко» превращается в мыло по горизонтали.
    w = Math.max(40, Math.round(EQ_BG.RES_W));
    const aspect = innerHeight / Math.max(1, innerWidth);
    h = Math.max(24, Math.round(w * (Number.isFinite(aspect) && aspect > 0 ? aspect : 1)));
    el.width = w;
    el.height = h;
  }
  fit();
  addEventListener('resize', fit);

  // Прозрачность, смешивание и фильтр заданы конфигом, а не стилями: иначе одно и то
  // же число живёт в двух местах и правка на глаз попадает не туда.
  el.style.opacity = String(EQ_BG.OPACITY);
  if (EQ_BG.BLEND) el.style.mixBlendMode = EQ_BG.BLEND;
  if (EQ_BG.BLUR_PX > 0) el.style.filter = `blur(${EQ_BG.BLUR_PX}px)`;

  // Одна форма на обе тишины — до первого жеста и под глушителем; различаются только
  // размах и длина волны.
  function wave(i, t, amp, periodS) {
    const p = bars > 1 ? i / (bars - 1) : 0.5;
    const phase = (t / Math.max(0.2, periodS)) * Math.PI * 2 - (p - 0.5) * 2.4;
    // Вторая гармоника держит форму не монотонной: без неё хвост полос упирался бы в
    // FLOOR ровной лестницей, и это читалось бы застывшим кадром, а не дыханием.
    const shape = Math.sin(phase) * 0.7 + Math.sin(phase * 2.3 + 1.1) * 0.3;
    const front = 0.35 + 0.65 * Math.sin(p * Math.PI);
    return amp * Math.pow(Math.max(0, shape), 1.5) * front;
  }

  // До жеста трек молчит (WebView не отпускает play()), и без дыхания слой выглядел бы
  // сломанным. Тот же ход выручает, если анализатор так и не дождался данных.
  function idleWave(i, t) {
    return EQ_BG.IDLE ? wave(i, t, EQ_BG.IDLE_AMP, EQ_BG.IDLE_PERIOD_S) : 0;
  }

  function readLevels(step, now) {
    if (!analyser && now >= nextTry) {
      nextTry = now + 500;
      const media = bgElement();
      if (media) {
        analyser = tapMusic(media, { fftSize: EQ_BG.FFT_SIZE, smoothing: EQ_BG.SMOOTH });
        if (analyser) {
          data = new Uint8Array(analyser.frequencyBinCount);
          bands = bandEdges(analyser.context.sampleRate, analyser.frequencyBinCount, bars);
        }
      }
    }

    // Слой дышит сам и до подключения анализатора, и когда трек стоит: пауза до
    // первого жеста — не поломка, а тишина, и пустая гребёнка выглядела бы мёртвой.
    const media = bgElement();
    const playing = Boolean(media && !media.paused && !media.ended);
    let blind = !analyser || !bands || !playing;
    if (!blind) {
      analyser.getByteFrequencyData(data);
      let lively = false;
      for (let i = 0; i < data.length; i += 1) {
        if (data[i] > 8) { lively = true; break; }
      }
      if (!lively) {
        silentS += step;
        if (silentS > EQ_BG.BLIND_S) {
          blind = true;
          if (!warned) {
            warned = true;
            console.warn('[gamba] эквалайзер слеп: трек играет, спектр пуст — слой дышит сам');
          }
        }
      } else {
        silentS = 0;
      }
    }

    const t = now / 1000;
    // Под глушителем зал не слышит трека: и свои колебания, и спектр молчат. Раньше
    // полосы падали на пол, и слой выглядел выключенной кнопкой; теперь он дышит своей
    // волной, но live остаётся ложным — блики дилера обязаны реагировать на настоящий
    // звук, а не на нарисованную тишину.
    const hushed = SOUND_UI.EQ_FOLLOWS_MUTE && isMuted();
    live = playing && !blind && !hushed;
    const hushWave = hushed && EQ_BG.MUTE_WAVE;
    for (let i = 0; i < bars; i += 1) {
      let target;
      if (hushWave) {
        target = wave(i, t, EQ_BG.IDLE_AMP * EQ_BG.MUTE_AMP, EQ_BG.MUTE_PERIOD_S);
      } else if (hushed) {
        target = 0;
      } else if (blind) {
        target = idleWave(i, t);
      } else {
        const [from, to] = bands[i];
        let m = 0;
        for (let b = from; b < to; b += 1) if (data[b] > m) m = data[b];
        target = m / 255;
        if (EQ_BG.NORM.ENABLED) {
          // Средняя полосы живёт по времени, а не по кадрам: при смене трека она
          // переезжает на новый уровень за TAU_S, и зал не проседает вдвое на тихом.
          const k = 1 - Math.exp(-step / Math.max(0.05, EQ_BG.NORM.TAU_S));
          avg[i] += (target - avg[i]) * k;
          const span = Math.max(0.05, EQ_BG.NORM.HI - EQ_BG.NORM.LO);
          target = (target / Math.max(EQ_BG.NORM.MIN_AVG, avg[i]) - EQ_BG.NORM.LO) / span;
        }
      }
      target = Math.max(EQ_BG.FLOOR, Math.min(1, target * EQ_BG.GAIN));
      const k = target > levels[i] ? EQ_BG.ATTACK : EQ_BG.DECAY;
      // Коэффициенты заданы на кадр 60 Гц, шаг пересчитываем по фактическому времени: на
      // 30 кадрах/с полосы иначе падали бы вдвое медленнее.
      const a = 1 - Math.pow(1 - k, Math.max(0.001, step) * 60);
      levels[i] += (target - levels[i]) * a;
    }
    const low = Math.min(3, bars);
    let sum = 0;
    for (let i = 0; i < low; i += 1) sum += levels[i];
    bass = sum / low;
  }

  // Полоса — луч, а не доска: плотная у линии низа и гаснущая к вершине. Общий на весь
  // слой градиент давал плоские крашеные плашки (замер кадра: колонны читались
  // ставнями, а не светом), а свет держит та часть, что у пола.
  function fillBars(bw, base, span) {
    for (let i = 0; i < bars; i += 1) {
      const bh = geo[i * 2 + 1];
      const f = Math.min(1, bh / span);
      // Цвет вершины задан высотой самой полосы, а не её номером: тишина остаётся
      // тёмно-зелёным низом, золото дотягивает только громкий трек.
      const tip = f < 0.45
        ? mix(EQ_BG.COLOR_BASE, EQ_BG.COLOR_MID, f / 0.45)
        : mix(EQ_BG.COLOR_MID, EQ_BG.COLOR_TOP, (f - 0.45) / 0.55);
      const grad = ctx.createLinearGradient(0, base, 0, base - bh);
      grad.addColorStop(0, rgbaCss(triple(EQ_BG.COLOR_BASE), EQ_BG.A_FOOT));
      grad.addColorStop(0.7, rgbaCss(tip, EQ_BG.A_BODY));
      grad.addColorStop(1, rgbaCss(tip, EQ_BG.A_TIP));
      ctx.fillStyle = grad;
      ctx.fillRect(geo[i * 2], base - bh, bw, bh);
    }
  }

  // Посадка слоя по сцене: на столах столешница перекрывает полосы, и линия низа
  // уезжает вверх. Едет, а не прыгает — смена режима идёт по камере, и скачок
  // читался бы подскоком света посреди перелёта.
  let anchorY = EQ_BG.BASE_Y;
  let anchorH = EQ_BG.MAX_H;

  function setAnchor(mode, step) {
    const by = (EQ_BG.ANCHOR_BY_MODE && EQ_BG.ANCHOR_BY_MODE[mode]) || {};
    const y = Number.isFinite(by.BASE_Y) ? by.BASE_Y : EQ_BG.BASE_Y;
    const hmax = Number.isFinite(by.MAX_H) ? by.MAX_H : EQ_BG.MAX_H;
    const k = 1 - Math.exp(-step / Math.max(0.05, EQ_BG.ANCHOR_TAU_S));
    anchorY += (y - anchorY) * k;
    anchorH += (hmax - anchorH) * k;
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    const base = Math.round(h * anchorY);
    const span = Math.max(8, Math.round(h * anchorH));
    const stepX = w / bars;
    const bw = Math.max(1, Math.round(stepX * EQ_BG.FILL));
    // Мягкость внутри буфера: 2 px буфера — это ~5 px экрана после растяжки, и стоит
    // это дороже ровно столько, сколько крошечный буфер.
    ctx.filter = EQ_BG.SOFT_PX > 0 ? `blur(${EQ_BG.SOFT_PX}px)` : 'none';

    // Дорожка света у линии низа разгорается от баса: зал даёт свет даже тогда, когда
    // сами полосы ещё в нижнем тёмном регистре.
    if (EQ_BG.GLOW > 0) {
      const gh = Math.max(2, Math.round(span * EQ_BG.GLOW_H));
      const glow = ctx.createLinearGradient(0, base - gh, 0, base + gh * 0.7);
      const level = EQ_BG.GLOW * (0.25 + 0.75 * Math.min(1, bass));
      glow.addColorStop(0, rgba(EQ_BG.GLOW_COLOR, 0));
      glow.addColorStop(0.62, rgba(EQ_BG.GLOW_COLOR, level));
      glow.addColorStop(1, rgba(EQ_BG.GLOW_COLOR, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, base - gh, w, gh * 1.7);
    }

    // Геометрия считается один раз: отражение и вершины рисуют те же полосы, а не
    // пересчитанные.
    for (let i = 0; i < bars; i += 1) {
      const bh = Math.max(1, Math.round(span * levels[i]));
      geo[i * 2] = Math.round(i * stepX + (stepX - bw) / 2);
      geo[i * 2 + 1] = bh;
    }
    fillBars(bw, base, span);

    if (EQ_BG.MIRROR > 0) {
      ctx.save();
      ctx.globalAlpha = EQ_BG.MIRROR;
      // Отражение переворачивается вместе с лучом: плотная у пола часть остаётся у
      // самой линии, как отсвет на нём, и гаснет вниз.
      ctx.translate(0, base);
      ctx.scale(1, -Math.max(0.05, EQ_BG.MIRROR_SQUASH));
      ctx.translate(0, -base);
      fillBars(bw, base, span);
      ctx.restore();
    }
    // Вершины — единственное, что сквозь мягкость читается как уровень: без них слой
    // выглядит подсветкой стены, а не эквалайзером.
    if (EQ_BG.TIP_ALPHA > 0) {
      ctx.fillStyle = rgba(EQ_BG.TIP_COLOR, EQ_BG.TIP_ALPHA);
      for (let i = 0; i < bars; i += 1) {
        const bh = geo[i * 2 + 1];
        ctx.fillRect(geo[i * 2], base - bh, bw, Math.min(bh, Math.max(1, EQ_BG.TIP_PX)));
      }
    }
    ctx.filter = 'none';
  }

  function spill(step) {
    if (!lamp) return;
    const target = EQ_SPILL.BASE + EQ_SPILL.PEAK * Math.min(1, bass);
    const a = 1 - Math.pow(1 - Math.min(0.95, EQ_SPILL.SMOOTH), Math.max(0.001, step) * 60);
    lamp.intensity += (target - lamp.intensity) * a;
  }

  return {
    // Кадры реже, чем у сцены: полноэкранный фильтр на телефоне стоит дороже самих
    // полос, а глазу хватает 30 Гц, чтобы прочитать ритм.
    update(dt, now, mode) {
      if (last < 0) { last = now; return; }
      const elapsed = now - last;
      if (elapsed < 1000 / Math.max(1, EQ_BG.FPS)) return;
      last = now;
      const step = Math.min(0.5, elapsed / 1000);
      setAnchor(mode, step);
      readLevels(step, now);
      draw();
      spill(step);
    },
    // Наружу для проверки кадров вручную: по полосам видно, доходят ли данные, не
    // свернув слой в дыхание.
    levels,
    get anchor() { return [anchorY, anchorH]; },
    get bass() { return bass; },
    get live() { return live; },
    get analyser() { return analyser; },
  };
}
