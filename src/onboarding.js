import * as THREE from 'three';
import { sceneState } from './scene.js';
import { TUTORIAL } from './config.js';

// Тур показывается один раз на стол: затемнение кадра, светлая дырка поверх
// интерактивного элемента и пластинка-подсказка рядом.
//
// Дырка сделана тенью, а не canvas на весь экран: прозрачная пластинка с
// 9999px тени гасит всё вокруг себя, и на каждый кадр перерисовывается только её
// контур. Canvas-затемнение стоило бы полной растеризации кадра (1560×3376 при
// pixelRatio 2), пока камера дышит.

const box = new THREE.Box3();
const corner = new THREE.Vector3();

let host = null;
let hole = null;
let card = null;
let parts = null;
let tour = null;
let raf = 0;
let followAt = 0;
let shownRect = null;
let startTimer = 0;
let keyHandler = null;

// --- память -------------------------------------------------------------
// Приватный режим WebView бросает и на чтение, и на запись (тот же случай, что у
// глушителя в src/sound.js), поэтому список пройденных столов всегда живёт и в
// памяти страницы: без дубляжа ошибка localStorage повторяла бы тур при каждом
// свайпе между столами в рамках одного захода.
const seen = new Set(readStore());

function readStore() {
  if (!TUTORIAL.PERSIST) return [];
  try {
    return (window.localStorage.getItem(TUTORIAL.STORE_KEY) || '').split(',').filter(Boolean);
  } catch (error) {
    console.warn('[gamba] память обучения не читается', error);
    return [];
  }
}

function writeStore() {
  if (!TUTORIAL.PERSIST) return;
  try {
    window.localStorage.setItem(TUTORIAL.STORE_KEY, [...seen].join(','));
  } catch (error) {
    console.warn('[gamba] память обучения не пишется', error);
  }
}

// --- якоря --------------------------------------------------------------

function viewport() {
  return { w: window.innerWidth, h: window.innerHeight };
}

function domRect(sel) {
  const node = sel && document.querySelector(sel);
  if (!node) return null;
  const cs = getComputedStyle(node);
  if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return null;
  const r = node.getBoundingClientRect();
  if (r.width < TUTORIAL.MIN_TARGET_PX || r.height < TUTORIAL.MIN_TARGET_PX) return null;
  return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom };
}

// Проекция габарита узла в экранные пиксели — та же математика, что у
// model_ui.rects(): восемь углов ограничивающей коробки. Разница в том, что
// коробка берётся без запаса на палец (tapPx у мишеней деки доходит до 44 px),
// иначе дырка накрывала бы половину стола.
function nodeRect(obj) {
  const camera = sceneState.camera;
  const canvas = sceneState.renderer?.domElement;
  if (!obj || !camera || !canvas) return null;
  box.setFromObject(obj);
  if (box.isEmpty()) return null;
  const r = canvas.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < 8; i += 1) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y,
      i & 4 ? box.max.z : box.min.z).project(camera);
    // Угол за камерой даёт перевёрнутую проекцию: такой узел не подсвечиваем.
    if (corner.z > 1) return null;
    const px = r.left + (corner.x * 0.5 + 0.5) * r.width;
    const py = r.top + (1 - (corner.y * 0.5 + 0.5)) * r.height;
    if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
    x0 = Math.min(x0, px);
    y0 = Math.min(y0, py);
    x1 = Math.max(x1, px);
    y1 = Math.max(y1, py);
  }
  return { x0, y0, x1, y1 };
}

// Наружу идём до первого узла, подошедшего под признак, и не спускаемся глубже:
// модели печатают userData на всех детях, и обход собрал бы одну карту десятки раз.
// Признак — функция, а не имя ключа: колода и сброс тоже носят cardIndex (у них он -1),
// и одна проверка «ключ задан» растянула бы дырку на весь стол.
function markedNodes(root, accept) {
  const out = [];
  const walk = (node) => {
    if (node.userData && accept(node.userData)) {
      out.push(node);
      return;
    }
    for (const child of node.children) walk(child);
  };
  if (root) walk(root);
  return out;
}

const hasMode = (u) => u.cardMode !== undefined;
const isBetCard = (u) => typeof u.cardIndex === 'number' && u.cardIndex >= 0 && u.cardMode === undefined;
const isChip = (u) => u.chipIndex !== undefined;

function union(rects) {
  let acc = null;
  for (const r of rects) {
    if (!r) continue;
    acc = acc
      ? { x0: Math.min(acc.x0, r.x0), y0: Math.min(acc.y0, r.y0), x1: Math.max(acc.x1, r.x1), y1: Math.max(acc.y1, r.y1) }
      : { ...r };
  }
  return acc;
}

function resolveAnchor(spec) {
  const at = spec.indexOf(':');
  if (at < 0) return null;
  const kind = spec.slice(0, at);
  const name = spec.slice(at + 1);
  if (kind === 'dom') return domRect(name);
  if (kind === 'slot') return nodeRect(sceneState.sm?.nodes?.[name]);
  if (kind === 'dice') {
    if (name === 'die') {
      const dice = sceneState.dm?.dice;
      return dice && dice.length ? union(dice.filter((d) => d.visible).map((d) => nodeRect(d))) : null;
    }
    const cards = sceneState.cards;
    if (!cards?.group) return null;
    const nodes = markedNodes(cards.group, name === 'mode' ? hasMode : isBetCard);
    return nodes.length ? union(nodes.map((n) => nodeRect(n))) : null;
  }
  if (kind === 'bj') {
    const bm = sceneState.bj;
    if (!bm?.group || name !== 'chips') return null;
    const piles = markedNodes(bm.group, isChip);
    return piles.length ? union(piles.map((p) => nodeRect(p))) : null;
  }
  console.warn('[gamba] якорь обучения не понятен', spec);
  return null;
}

function stepRect(step) {
  const rects = (step.on || []).map(resolveAnchor);
  const all = union(rects);
  if (!all) return null;
  const pad = step.pad ?? TUTORIAL.HOLE_PAD_PX;
  return { x0: all.x0 - pad, y0: all.y0 - pad, x1: all.x1 + pad, y1: all.y1 + pad };
}

// --- раскладка ----------------------------------------------------------

function setHole(rect) {
  const v = viewport();
  // Дырка закрывается в экран: у карт режима мишень уходит за нижний край, и
  // рамка, нарисованная снаружи, просто пропала бы — игрок увидел бы недоделанный
  // контур вместо подсветки.
  const x0 = Math.max(0, Math.min(v.w - 12, rect.x0));
  const y0 = Math.max(0, Math.min(v.h - 12, rect.y0));
  const x1 = Math.min(v.w, Math.max(x0 + 12, rect.x1));
  const y1 = Math.min(v.h, Math.max(y0 + 12, rect.y1));
  hole.style.left = `${Math.round(x0)}px`;
  hole.style.top = `${Math.round(y0)}px`;
  hole.style.width = `${Math.round(x1 - x0)}px`;
  hole.style.height = `${Math.round(y1 - y0)}px`;
  return { x0, y0, x1, y1 };
}

// Пластинка становится под дыркой, а если до нижнего края не влезает — над ней;
// в самом крайнем случае (стол занят почти всем кадром) прижимается к низу, но
// дырку не закрывает: подсвеченный элемент обязан оставаться видимым.
function placeCard(rect) {
  const v = viewport();
  const cw = card.offsetWidth;
  const ch = card.offsetHeight;
  const below = rect.y1 + TUTORIAL.GAP_PX;
  const above = rect.y0 - TUTORIAL.GAP_PX - ch;
  let top;
  if (below + ch <= v.h - TUTORIAL.EDGE_MARGIN_PX) top = below;
  else if (above >= TUTORIAL.EDGE_MARGIN_PX) top = above;
  else top = Math.max(TUTORIAL.EDGE_MARGIN_PX, v.h - TUTORIAL.EDGE_MARGIN_PX - ch);
  const left = Math.min(Math.max(TUTORIAL.EDGE_MARGIN_PX, (rect.x0 + rect.x1) / 2 - cw / 2),
    Math.max(TUTORIAL.EDGE_MARGIN_PX, v.w - TUTORIAL.EDGE_MARGIN_PX - cw));
  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(top)}px`;
}

function paintCard(step, index) {
  parts.title.textContent = step.title || '';
  parts.body.textContent = step.body || '';
  parts.dots.replaceChildren(...tour.steps.map((_, i) => {
    const dot = document.createElement('i');
    dot.className = `tut-dot${i === index ? ' on' : ''}`;
    return dot;
  }));
  parts.next.textContent = index === tour.steps.length - 1 ? TUTORIAL.BTN_LAST : TUTORIAL.BTN_NEXT;
}

// Шаг, у которого не нашлось ни одного якоря, не показывается: так из тура сами
// выпадают пункты про то, чего на экране ещё нет — панель ставок при включённых
// картах, фишки до ответа сервера.
function openStep() {
  while (tour.index < tour.steps.length) {
    const step = tour.steps[tour.index];
    const rect = stepRect(step);
    if (rect) {
      shownRect = setHole(rect);
      paintCard(step, tour.index);
      placeCard(shownRect);
      followAt = performance.now();
      return true;
    }
    console.info('[gamba] шаг обучения пропущен: якорей нет', step.title);
    tour.index += 1;
  }
  return false;
}

function advance() {
  if (!tour) return;
  tour.index += 1;
  if (!openStep()) close();
}

function follow(now) {
  const every = TUTORIAL.FOLLOW_MS;
  if (!every) return;
  if (now - followAt < every) return;
  followAt = now;
  const rect = stepRect(tour.steps[tour.index]);
  if (!rect) return;
  // Порог задан на сторону, а складываются все четыре края дырки.
  const moved = Math.abs(rect.x0 - shownRect.x0) + Math.abs(rect.y0 - shownRect.y0)
    + Math.abs(rect.x1 - shownRect.x1) + Math.abs(rect.y1 - shownRect.y1);
  if (moved < TUTORIAL.FOLLOW_MIN_MOVE_PX * 4) return;
  shownRect = setHole(rect);
  placeCard(shownRect);
}

function loop() {
  if (!tour) return;
  follow(performance.now());
  raf = window.requestAnimationFrame(loop);
}

// --- слой ---------------------------------------------------------------

function build() {
  host = document.createElement('div');
  host.id = 'tutorial';
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-modal', 'true');
  host.setAttribute('aria-label', 'Обучение');
  host.style.setProperty('--tut-dim', TUTORIAL.DIM);
  host.style.setProperty('--tut-ring', TUTORIAL.RING_COLOR);
  host.style.setProperty('--tut-ring-w', `${TUTORIAL.RING_WIDTH_PX}px`);
  host.style.setProperty('--tut-move', `${TUTORIAL.MOVE_MS}ms`);
  host.style.setProperty('--tut-card-w', `${TUTORIAL.CARD_MAX_W_PX}px`);

  hole = document.createElement('div');
  hole.id = 'tutorial-hole';
  hole.setAttribute('aria-hidden', 'true');

  card = document.createElement('div');
  card.id = 'tutorial-card';
  const title = document.createElement('div');
  title.className = 'tut-title';
  const body = document.createElement('div');
  body.className = 'tut-body';
  const foot = document.createElement('div');
  foot.className = 'tut-foot';
  const dots = document.createElement('span');
  dots.className = 'tut-dots';
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'tut-btn ghost';
  skip.textContent = TUTORIAL.BTN_SKIP;
  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'tut-btn';
  foot.append(dots, skip, next);
  card.append(title, body, foot);
  host.append(hole, card);
  document.body.append(host);

  parts = { title, body, dots, next, skip };

  skip.addEventListener('click', close);
  next.addEventListener('click', advance);
  if (TUTORIAL.TAP_DIM_ADVANCES) {
    host.addEventListener('click', (e) => {
      if (e.target === host) advance();
    });
  }
  return host;
}

function close() {
  if (!tour) return;
  seen.add(tour.mode);
  writeStore();
  tour = null;
  shownRect = null;
  if (raf) window.cancelAnimationFrame(raf);
  raf = 0;
  window.removeEventListener('resize', onResize);
  if (keyHandler) {
    document.removeEventListener('keydown', keyHandler);
    keyHandler = null;
  }
  host?.classList.add('hidden');
}

function onResize() {
  if (!tour) return;
  const rect = stepRect(tour.steps[tour.index]);
  if (!rect) return;
  shownRect = setHole(rect);
  placeCard(shownRect);
}

function start(mode) {
  startTimer = 0;
  if (tour || !sceneState.ready) return;
  const cfg = TUTORIAL.SCREENS[mode];
  if (!cfg || cfg.ENABLED === false || !cfg.STEPS.length) return;
  if (document.hidden) return;
  if (!host) host = build();
  tour = { mode, steps: cfg.STEPS, index: 0 };
  host.classList.remove('hidden');
  if (!openStep()) {
    close();
    return;
  }
  keyHandler = (e) => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', keyHandler);
  window.addEventListener('resize', onResize);
  raf = window.requestAnimationFrame(loop);
}

// Точка входа: boot зовёт её для стола, на котором страница открылась,
// switchMode — для стола, куда игрок пришёл впервые.
export function maybeRunTutorial(mode) {
  if (!TUTORIAL.ENABLED || tour || startTimer) return;
  if (!mode || seen.has(mode)) return;
  if (!sceneState.ready) return;
  startTimer = window.setTimeout(() => start(mode), TUTORIAL.START_DELAY_MS);
}

// Наружу для отладки: ?tutorial=1 показывает тур заново, не чистя localStorage.
export function resetTutorial() {
  seen.clear();
  try {
    window.localStorage.removeItem(TUTORIAL.STORE_KEY);
  } catch (error) {
    console.warn('[gamba] память обучения не очищена', error);
  }
}
