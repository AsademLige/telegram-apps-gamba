import { BGM_ENABLED, BGM_FILES, BGM_VOLUME, BGM_AVOID_REPEAT, BGM_FADE_IN_S, BGM_FADE_STEP_MS, BGM_PRELOAD, BGM_FILE_VOLUMES } from './config.js';
import { unlockAudio, isMuted } from './sound.js';

// Отдельный слой от sound.js: треку на минуту буфер в памяти телефона ни к чему, здесь стримящий <audio>.
// Слушатель на документе: кнопки мини-аппа — DOM, а не только канвас, музыка обязана заводиться с любой.
// Запуск повторяется на каждом касании: WebView не отпускает play() до полного жеста, и первый вызов могут отклонить.
// «playing» хранится своей переменной: после отклонения элемент остаётся с ложным paused=false, повтор по нему не сработает.
// Первый трек берётся до жеста: закачка права не требует, а начатая в тапе подготовка к готовности метаданных касание уже не застанет.

let el = null;
let order = [];
let current = -1;
let started = false;
let playing = false;
// Трек должен лежать в элементе: запуск без src — NotSupportedError.
let armed = false;
// Путь как в BGM_FILES: el.src отдаёт абсолютный URL, по нему ключ поправок не найти.
let currentFile = '';
let fadeTimer = null;

function shuffle() {
  order = BGM_FILES.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
}

// Доигравший трек выносится из-под первого взятия новой очереди: иначе один и тот же трек дважды подряд.
function pick() {
  if (order.length === 0) {
    shuffle();
    if (BGM_AVOID_REPEAT && order.length > 1 && order[order.length - 1] === current) {
      [order[0], order[order.length - 1]] = [order[order.length - 1], order[0]];
    }
  }
  const next = order.pop();
  current = next;
  return next;
}

// Поправка на файл: треки записаны с разной громкостью, без неё один перекричит остальных.
function level(file) {
  return BGM_VOLUME * (BGM_FILE_VOLUMES[file] ?? 1);
}

// Таймер один на слой: отклонённый запуск повторяется на касании, ступеньки не должны наложиться.
function fade() {
  if (fadeTimer) clearInterval(fadeTimer);
  const steps = Math.max(1, Math.round((BGM_FADE_IN_S * 1000) / BGM_FADE_STEP_MS));
  const target = level(currentFile);
  let i = 0;
  fadeTimer = setInterval(() => {
    i += 1;
    el.volume = (target * i) / steps;
    if (i >= steps) {
      clearInterval(fadeTimer);
      fadeTimer = null;
    }
  }, BGM_FADE_STEP_MS);
}

function attempt() {
  const p = el.play();
  if (p && typeof p.then === 'function') {
    p.then(() => { playing = true; }, () => { playing = false; });
  } else {
    playing = !el.paused;
  }
}

// currentTime = 0 здесь нарочно нет: смена src сама сбрасывает позицию, а присвоение до метаданных некоторые движки роняют загрузку.
function take() {
  currentFile = BGM_FILES[pick()];
  el.src = currentFile;
  el.load();
  armed = true;
}

function play() {
  if (!armed) take();
  el.volume = 0;
  fade();
  attempt();
}

function ensure() {
  if (el || !BGM_ENABLED || BGM_FILES.length === 0) return;
  el = new Audio();
  el.preload = BGM_PRELOAD ? 'auto' : 'none';
  el.addEventListener('ended', () => {
    if (!started) return;
    armed = false;
    play();
  });
  // Спрятанную вкладку замораживают, музыка встаёт — возобновить при возврате.
  // Контекст будится тем же касанием: трек, пропущенный через него для эквалайзера,
  // молчит вместе со спящим контекстом, и el.play() сам по себе его не поднимет.
  document.addEventListener('visibilitychange', () => {
    if (started && document.visibilityState === 'visible' && el.paused) {
      unlockAudio();
      attempt();
    }
  });
  if (BGM_PRELOAD) take();
}

ensure();

// Наружу только сам элемент: спектр снимает src/bg_eq.js, ему не нужно ни управлять
// очередью треков, ни знать про поправки громкости.
export function bgElement() {
  return el;
}

// Capture-фаза: сработать раньше обработчиков кнопок и канваса, первое касание обязано завести музыку с любой поверхности.
document.addEventListener('pointerdown', () => {
  unlockAudio();
  if (!started) startMusic();
  else if (!playing || el.paused) play();
}, true);

// Под глушителем трек не заводится вовсе: стриминг минуты музыки в фоновом режиме стоит
// трафика, а слуху игрока он под кнопкой не нужен. Раскрутка контекста при этом остаётся —
// её делает слушатель выше, и снятие кнопки поднимает музыку с этого же касания.
export function startMusic() {
  if (started || isMuted()) return;
  ensure();
  if (!el) return;
  started = true;
  play();
}