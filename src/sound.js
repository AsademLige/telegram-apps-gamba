import { SOUND_ENABLED, SOUND_MASTER, SOUND_MAX_VOICES, SOUNDS } from './config.js';

// AudioContext создаётся по первому требованию и обязательно в жесте: WebView рождает его suspended и не отпускает до касания.

let ctx = null;
let dead = false;
let kicked = false;
const buffers = new Map();
const voices = [];

function ensureCtx() {
  if (dead) return null;
  if (ctx) return ctx;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) {
    dead = true;
    console.error('[gamba] звук выключен: браузер без AudioContext');
    return null;
  }
  try {
    ctx = new Ctor();
  } catch (error) {
    dead = true;
    console.error('[gamba] звук выключен: AudioContext не создан', error);
    return null;
  }
  return ctx;
}

// Одного resume() мало: сессия телефона спит без сигнала и глушит даже <audio> музыки; один пустой кадр её поднимает.
function kick(c) {
  const src = c.createBufferSource();
  src.buffer = c.createBuffer(1, 1, c.sampleRate);
  src.connect(c.destination);
  src.start(0);
}

export function unlockAudio() {
  if (!SOUND_ENABLED) return;
  const c = ensureCtx();
  if (!c) return;
  // Раскрутка только в running: старт в suspended будит вывод не везде; не вышло — следующее касание повторит.
  const run = () => {
    if (kicked) return;
    try {
      kick(c);
      kicked = true;
    } catch (error) {
      console.error('[gamba] аудиосессия не раскручена', error);
    }
  };
  if (c.state === 'suspended') {
    c.resume().then(run, (error) => console.error('[gamba] аудиоконтекст не отпустился', error));
  } else {
    run();
  }
}

function load(file) {
  const cached = buffers.get(file);
  if (cached) return cached;
  const c = ensureCtx();
  if (!c) return Promise.reject(new Error('нет AudioContext'));
  const p = fetch(file)
    .then((r) => {
      if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
      return r.arrayBuffer();
    })
    .then((raw) => new Promise((res, rej) => {
      // Старый Safari знает только колбэчную форму decodeAudioData.
      const done = (buf) => (buf ? res(buf) : rej(new Error(`${file}: не декодировался`)));
      const out = c.decodeAudioData(raw, done, rej);
      if (out && typeof out.then === 'function') out.then(done, rej);
    }));
  buffers.set(file, p);
  // Ошибка не должна запирать файл навсегда: следующая попытка качает заново.
  p.catch(() => buffers.delete(file));
  return p;
}

// Прогрев: сеть и декодирование проходят в тишине запуска, а не в кадре первого удара.
export function preloadSounds() {
  if (!SOUND_ENABLED) return;
  for (const [name, s] of Object.entries(SOUNDS)) {
    if (!s.ENABLED || !s.FILE) continue;
    load(s.FILE).catch((error) => console.error(`[gamba] звук ${name} не загружен`, error));
  }
}

// Потолок голосов: тычки приходят быстрее затухания, без потолка звук складывается в кашу.
// Отдаётся пара «источник + усилитель»: длинную запись гасят на конце анимации, а не на конце файла.
function playVoice(buf, gainValue, rate) {
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const gain = ctx.createGain();
  gain.gain.value = gainValue;
  src.connect(gain).connect(ctx.destination);
  while (voices.length >= SOUND_MAX_VOICES) {
    const old = voices.shift();
    try { old.stop(); } catch (error) { console.error('[gamba] голос не остановлен', error); }
  }
  voices.push(src);
  src.onended = () => {
    const i = voices.indexOf(src);
    if (i >= 0) voices.splice(i, 1);
  };
  src.start();
  return { src, gain };
}

// Гаснет по часам движка, не по таймеру: замолкает на плане даже при незакрытом промисе буфера.
function fadeVoice(voice, delayS, fadeS) {
  const now = ctx.currentTime;
  const at = now + Math.max(0, delayS);
  const level = voice.gain.gain.value;
  voice.gain.gain.cancelScheduledValues(now);
  voice.gain.gain.setValueAtTime(level, now);
  voice.gain.gain.setValueAtTime(level, at);
  voice.gain.gain.linearRampToValueAtTime(0, at + Math.max(0.01, fadeS));
  try { voice.src.stop(at + fadeS + 0.02); } catch (error) { console.error('[gamba] голос не погашен', error); }
}

export function playSound(name, { volume = 1, rate = 1 } = {}) {
  if (!SOUND_ENABLED) return null;
  const s = SOUNDS[name];
  if (!s || !s.ENABLED || !s.FILE) return null;
  const c = ensureCtx();
  if (!c) return null;
  if (c.state === 'suspended') {
    unlockAudio();
  }
  let voice = null;
  // Фейд, пришедший раньше голоса: буфер отдаётся промисом, а анимация уже идёт.
  let pending = null;
  const handle = {
    fadeOut(delayS, fadeS) {
      if (voice) fadeVoice(voice, delayS, fadeS);
      else pending = [delayS, fadeS];
    },
  };
  load(s.FILE).then((buf) => {
    voice = playVoice(buf, SOUND_MASTER * (s.VOLUME ?? 1) * volume, (s.RATE ?? 1) * rate);
    if (voice && pending) fadeVoice(voice, pending[0], pending[1]);
  }).catch((error) => console.error(`[gamba] звук ${name} не сыгран`, error));
  return handle;
}

// Фоновому эквалайзеру нужен спектр трека, а трек идёт стримящим <audio>: единственный
// способ его увидеть — завести элемент в этот же контекст. Плата: после
// createMediaElementSource элемент звучит ТОЛЬКО через граф, поэтому узел создаётся при
// уже работающем контексте и сразу доводится до выхода. Подключённый трек к молчащему
// контексту оглушил бы мини-игру, и выглядело бы это как поломка музыки.
let musicNode = null;

export function tapMusic(element, { fftSize = 1024, smoothing = 0.7 } = {}) {
  if (!SOUND_ENABLED || musicNode || !element) return null;
  const c = ensureCtx();
  if (!c || c.state !== 'running') return null;
  if (typeof c.createMediaElementSource !== 'function') {
    console.error('[gamba] эквалайзер выключен: браузер не подключает <audio> к графу');
    return null;
  }
  try {
    const src = c.createMediaElementSource(element);
    const analyser = c.createAnalyser();
    analyser.fftSize = fftSize;
    analyser.smoothingTimeConstant = smoothing;
    src.connect(analyser);
    analyser.connect(c.destination);
    musicNode = analyser;
    return analyser;
  } catch (error) {
    console.error('[gamba] музыка не подключена к анализатору', error);
    return null;
  }
}
