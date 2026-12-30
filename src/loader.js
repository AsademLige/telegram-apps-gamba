// Полоска загрузки как в «охоте», но цель её держат не вехи, а принятые байты.
// План скачиваний собран из config: какой файл грузится сколько раз и сколько весит.
// Знаменатель известен до первого запроса, поэтому полоска едет ровно, а не
// замирает на три вехи посреди минутной череды glb, webp и аудио.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { DEBUG_MODE } from './context.js';
import {
  BARS_DECOR, BJ_CARDS, BJ_CHIPS, BJ_COIN_STREAM, BJ_ENABLED, BJ_PROPS, BJ_TABLE,
  COIN_STREAM, DEALER, DICE_ALT, DICE_CARDS, DICE_CHIPS, DICE_COIN_STREAM, DICE_ENABLED,
  DICE_TABLE_URL, DICE_TICKET_STREAM, DICE_URL, ENERGY_STREAM, MODEL_URL,
  SOUNDS, SOUND_ENABLED, TICKET_STREAM,
} from './config.js';

// Байты занимают полосу 5–92 %: ниже — запуск модулей и /.env, выше — ответ
// /gamba/state. Оба — запросы без известного объёма, их двигают вехи из boot.js.
const BAND = { START: 5, END: 92 };
// Вес файла, которого нет в плане (повтор после ошибки, забытый путь): средний glb.
const UNKNOWN_BYTES = 200000;
// Сотка не показывается раньше этого срока от первого шага — тот же ритуал, что
// в охоте: на кэше полоска мелькнула бы и пропала, а игроку нужен кадр покоя.
const MIN_DURATION_MS = 1200;

// Побайтовые размеры из папки assets: только веса в знаменателе. Точный объём
// ответа берётся из Content-Length, когда браузер его сообщает.
const BYTES = {
  './assets/slot.glb': 4624980,
  './assets/pool_table.glb': 1694108,
  './assets/dice.glb': 478112,
  './assets/card.glb': 368312,
  './assets/chips.glb': 188356,
  './assets/ticket.glb': 143672,
  './assets/revolver.glb': 138956,
  './assets/energy.glb': 112308,
  './assets/coins.glb': 64828,
  './assets/dice_black.webp': 74372,
  './assets/gold_bar.glb': 9240,
  './assets/silver_bar.glb': 9532,
  './assets/dealer_finger_up.webp': 271084,
  './assets/dealer_finger_up_volume.webp': 208712,
  './assets/dealer_hands_open.webp': 282912,
  './assets/dealer_hands_open_volume.webp': 316604,
  './assets/dealer_hands_back.webp': 211812,
  './assets/dealer_hands_back_volume.webp': 159662,
  './assets/dealer_kick_dance.webp': 211844,
  './assets/dealer_kick_dance_volume.webp': 236618,
  './assets/dealer_mock_laugh.webp': 274578,
  './assets/dealer_mock_laugh_volume.webp': 269768,
  './assets/slot_start.m4a': 31853,
  './assets/reels_roll.m4a': 47436,
  './assets/win_coins.m4a': 37278,
  './assets/dice_coins.m4a': 16606,
  './assets/dice_fall.m4a': 9238,
  './assets/slot_hit.m4a': 7967,
  './assets/reels_set.m4a': 6955,
  './assets/card_deal.m4a': 7430,
  './assets/bet_button.mp3': 6895,
  './assets/choice_deal.mp3': 5227,
  './assets/make_deal.mp3': 6481,
};

const entries = [];
const queues = new Map();
const actives = new Map();
let totalWeight = 1;

function plan(url) {
  const e = { size: BYTES[url] || UNKNOWN_BYTES, loaded: 0, total: 0, frac: 0, settled: false };
  entries.push(e);
  let q = queues.get(url);
  if (!q) queues.set(url, q = []);
  q.push(e);
  totalWeight += e.size;
}

// Очередь стартовых скачиваний — те же решения, что разворачивает initScene.
plan(MODEL_URL);
if (DICE_ENABLED) {
  plan(DICE_URL);
  plan(DICE_TABLE_URL);
  if (DICE_ALT.ENABLED) plan(DICE_ALT.URL);
  if (DICE_CARDS.ENABLED) plan(DICE_CARDS.MODEL_URL);
  if (DICE_CHIPS.ENABLED) plan(DICE_CHIPS.URL);
}
if (DEALER.ENABLED) {
  const relief = !DEALER.VOLUME || DEALER.VOLUME.ENABLED !== false;
  for (const clip of Object.values(DEALER.CLIPS || {})) {
    plan(clip.URL);
    if (relief && clip.VOLUME) plan(clip.VOLUME);
  }
}
// Потоки призов распаковывают файл один раз на все лотки (кэш prize_model),
// поэтому в план идёт каждое новое имя, а не каждый поток.
const prizeSeen = new Set();
for (const [stream, stageOn] of [
  [COIN_STREAM, true], [ENERGY_STREAM, true], [TICKET_STREAM, true],
  [DICE_COIN_STREAM, DICE_ENABLED], [DICE_TICKET_STREAM, DICE_ENABLED], [BJ_COIN_STREAM, BJ_ENABLED],
]) {
  if (!stageOn || !stream.ENABLED || prizeSeen.has(stream.URL)) continue;
  prizeSeen.add(stream.URL);
  plan(stream.URL);
}
if (BJ_ENABLED) {
  if (BJ_CARDS.ENABLED) plan(BJ_CARDS.MODEL_URL);
  if (BJ_TABLE.ENABLED) plan(BJ_TABLE.URL);
  if (BJ_CHIPS.ENABLED) plan(BJ_CHIPS.URL);
  if (BJ_PROPS.ENABLED) {
    if (BJ_PROPS.REVOLVER.ENABLED) plan(BJ_PROPS.REVOLVER.URL);
    if (BJ_PROPS.COINS.ENABLED) plan(BJ_PROPS.COINS.URL);
  }
}
if (BARS_DECOR.ENABLED) {
  for (const metal of Object.values(BARS_DECOR.METALS || {})) {
    if (metal.ENABLED) plan(metal.URL);
  }
}
if (SOUND_ENABLED) {
  const heard = new Set();
  for (const s of Object.values(SOUNDS)) {
    if (!s.ENABLED || !s.FILE || heard.has(s.FILE)) continue;
    heard.add(s.FILE);
    plan(s.FILE);
  }
}

function claim(url, total) {
  const hit = actives.get(url);
  if (hit) return hit;
  const q = queues.get(url);
  if (q && q.length) {
    const planned = q.shift();
    actives.set(url, planned);
    return planned;
  }
  const extra = { size: total || UNKNOWN_BYTES, loaded: 0, total: total || 0, frac: 0, settled: false };
  entries.push(extra);
  totalWeight += extra.size;
  actives.set(url, extra);
  return extra;
}

function recompute() {
  let acc = 0;
  for (const e of entries) acc += e.size * e.frac;
  const p = Math.min(1, acc / totalWeight);
  setLoadingProgress(BAND.START + (BAND.END - BAND.START) * p);
}

export function reportBytes(url, loaded, total) {
  const e = claim(url, total);
  e.loaded = Math.max(e.loaded, loaded || 0);
  if (total) e.total = Math.max(e.total, total);
  if (!e.settled) e.frac = Math.min(1, e.loaded / (e.total || e.size || 1));
  recompute();
}

// Тело читается по чанкам: байтовый прогресс виден только собственному reader'у —
// ни fetch-обещание, ни <img> его не отдают. Возвращает ArrayBuffer целиком.
export async function streamBytes(url, res) {
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !res.body.getReader) {
    const raw = await res.arrayBuffer();
    reportBytes(url, raw.byteLength, raw.byteLength || total);
    settleAsset(url);
    return raw;
  }
  const reader = res.body.getReader();
  const parts = [];
  let loaded = 0;
  for (;;) {
    const step = await reader.read();
    if (step.done) break;
    parts.push(step.value);
    loaded += step.value.byteLength;
    reportBytes(url, loaded, total);
  }
  settleAsset(url);
  const buf = new Uint8Array(loaded);
  let offset = 0;
  for (const part of parts) {
    buf.set(part, offset);
    offset += part.byteLength;
  }
  return buf.buffer;
}

// Текстура со счётом байт: ImageLoader из three сидит на <img> и прогресса не знает вовсе.
export async function loadTextureBytes(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const raw = await streamBytes(url, res);
    const blobUrl = URL.createObjectURL(new Blob([raw]));
    try {
      const image = await new Promise((resolve, reject) => {
        const img = document.createElement('img');
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`${url}: не декодировался`));
        img.src = blobUrl;
      });
      const tex = new THREE.Texture(image);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  } catch (error) {
    settleAsset(url);
    throw error;
  }
}

// Файл закрыт (успех или ошибка): доля дожимается до единицы, иначе сорванная
// загрузка оставила бы её вес навсегда висеть в знаменателе и резать потолок.
export function settleAsset(url) {
  let e = actives.get(url);
  if (!e) {
    const q = queues.get(url);
    e = q && q.length ? q.shift() : null;
  }
  if (!e || e.settled) return;
  e.settled = true;
  e.frac = 1;
  actives.delete(url);
  recompute();
}

const loaderState = { current: 0, target: 0, raf: 0, startTime: 0 };
const trace = [];

// Столы делят файлы: «21» берёт те же glb, что и кости (стол, карты, горстка).
// THREE.Cache.enabled заклеил бы память сырыми байтами всех моделей до конца
// сессии, поэтому держим в кэше только плановые дубли — файлы с двумя и более
// скачиваниями. Переопределять window.fetch нельзя: FileLoader three передаёт
// ему Request, у которого url уже абсолютный и не сходится с ключами плана,
// а снятая с тела копия испортится, если loader отпустит поток до конца.
// Дубли обходят сеть внутри патча GLTFLoader: байты один раз проходят
// streamBytes, повторные загрузки получают тот же ArrayBuffer в parse.
const cacheable = new Set();
queues.forEach((q, url) => { if (q.length >= 2) cacheable.add(url); });
const bytesCache = new Map();

function sharedBytes(url) {
  const hit = bytesCache.get(url);
  // cached=false: качаем сейчас — streamBytes сам доведёт первую долю до конца.
  // cached=true: байты уже в памяти — свою долю доводит вызвавший после parse.
  if (hit) return { bytes: hit, cached: true };
  const first = fetch(url).then((res) => {
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return streamBytes(url, res);
  }).catch((error) => {
    // Сорванная загрузка не должна отравлять кэш: следующий пройдёт в сеть заново.
    bytesCache.delete(url);
    throw error;
  });
  bytesCache.set(url, first);
  return { bytes: first, cached: false };
}
let settled100 = false;
let resolveDone = null;
const doneP = new Promise((res) => { resolveDone = res; });

export function setLoadingProgress(value) {
  const t = Math.max(0, Math.min(100, value));
  // Монотонность: байты не берут назад, а вехи только подталкивают полосу вверх.
  if (t <= loaderState.target) return;
  loaderState.target = t;
  // ?debug=1: след всех подъёмов цели — видно, что полоска шла по байтам, а не прыжками вех.
  if (DEBUG_MODE) trace.push([Math.round(performance.now()), +t.toFixed(1)]);
  if (!loaderState.startTime) loaderState.startTime = performance.now();
  if (!loaderState.raf) loaderState.raf = requestAnimationFrame(animate);
}

function animate(timestamp) {
  const elapsed = timestamp - loaderState.startTime;
  let effective = loaderState.target;
  if (effective === 100 && elapsed < MIN_DURATION_MS) effective = (elapsed / MIN_DURATION_MS) * 100;
  const diff = effective - loaderState.current;
  loaderState.current = diff > 0.1 ? loaderState.current + diff * 0.15 : effective;
  visuals(loaderState.current);
  if (loaderState.current >= 99.9 && loaderState.target === 100 && elapsed >= MIN_DURATION_MS) {
    loaderState.current = 100;
    visuals(100);
    loaderState.raf = 0;
    if (!settled100) {
      settled100 = true;
      resolveDone();
    }
    return;
  }
  loaderState.raf = requestAnimationFrame(animate);
}

function visuals(value) {
  const p = Math.max(0, Math.min(100, value));
  const fill = document.querySelector('.loading-progress-fill');
  if (fill) fill.style.width = `${p}%`;
  const text = document.querySelector('.loading-progress-text');
  // --p гонит границу градиента: буквы «ЗАГРУЗКА» меняют цвет ровно на краю заливки.
  if (text) text.style.setProperty('--p', `${p}%`);
}

// Ставит цель на 100 и возвращает промис, который доживает до конца догоняющей
// анимации: прятать экран загрузки надо, когда полоска доехала, а не когда данные.
export function finishLoading() {
  setLoadingProgress(100);
  return doneP;
}

// GLTFLoader принимает onProgress третьим аргументом, и loadAsync его пробрасывает:
// одного места на прототипе хватает на все модели. Текстуры идут мимо него — для них
// есть loadTextureBytes, потому что ImageLoader качает тегом <img> без прогресса.
// Дубли плана не попадают даже в FileLoader: parse самодостаточного glb нужен только
// путь к папке модели — тот же extractUrlBase, что считает и оригинальный load.
{
  const original = GLTFLoader.prototype.load;
  GLTFLoader.prototype.load = function (url, onLoad, onProgress, onError) {
    if (cacheable.has(url)) {
      const fail = (error) => {
        settleAsset(url);
        if (onError) onError(error);
        else console.error(error);
      };
      const share = sharedBytes(url);
      share.bytes.then((buf) => {
        // Первая доля уже закрыта streamBytes; для повторной доли сеть молчала — закрываем здесь.
        if (share.cached) settleAsset(url);
        this.parse(buf, url.slice(0, url.lastIndexOf('/') + 1), (result) => {
          if (onLoad) onLoad(result);
        }, fail);
      }, fail);
      return;
    }
    return original.call(this, url,
      (result) => {
        settleAsset(url);
        if (onLoad) return onLoad(result);
      },
      (event) => {
        if (event) reportBytes(url, event.loaded, event.lengthComputable ? event.total : 0);
        if (onProgress) onProgress(event);
      },
      (error) => {
        settleAsset(url);
        if (onError) return onError(error);
      });
  };
}

// Каждый glb сжат draco, и семь модулей заводили под это свой DRACOLoader.
// Three кэширует скачанную библиотеку только внутри одного экземпляра, поэтому
// каждый стол тянул 58-килобайтную обёртку заново; общий декодер платит один раз
// за сессию. Пул воркеров после этого живёт до выгрузки страницы.
// Путь от адреса страницы, не от файла модуля: собранный бандлом скрипт лежит
// не в src/, а ассеты всегда рядом с index.html.
const DRACO_PATH = new URL('assets/draco/', document.baseURI).href;
let sharedDraco = null;
export function createGltfLoader() {
  if (!sharedDraco) sharedDraco = new DRACOLoader();
  sharedDraco.setDecoderPath(DRACO_PATH);
  const loader = new GLTFLoader();
  loader.setDRACOLoader(sharedDraco);
  return loader;
}

// ?debug=1: наружу — внутренности полоски, чтобы смотреть план и байты из консоли телефона.
if (DEBUG_MODE) {
  window.__gambaLoading = { state: loaderState, entries: entries, trace: trace, set: setLoadingProgress, finish: finishLoading };
}
