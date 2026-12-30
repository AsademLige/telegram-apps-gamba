import { DEBUG_MODE, startParamRaw } from './context.js';
import { apiRequest } from './api.js';
import { localSpin, localDice, localDiceState, localBJDeal, localBJHit, localBJStand, localBJView, localMachineHit } from './local_play.js';
import { sceneState, setModelActionHandler, setMode } from './scene.js';
import {
  REEL_SYMBOL_MAP, FALLBACK_BETS, RESULT_DELAY_MS, RESULT_BANNER_HIDE_MS,
  SPIN_API_TIMEOUT_MS, BET_LIMIT_HINT_MS, WIN_ON_SCREEN_ENABLED, RESULT_CAM_EARLY,
  BET_DEDUCT,
  SPIN_DURATION, REEL_STOP_STAGGER, REEL_SOUND, REEL_ROLL_SYNC, LEVER_SOUND_SYNC,
  COIN_STREAM, ENERGY_STREAM, TICKET_STREAM,
  DICE_ENABLED, DICE_CHOICES, DICE_CHOICE_LABELS, DICE_DEFAULT_CHOICE, DICE_CARDS,
  DICE_MODE,
  DICE_API_TIMEOUT_MS, DICE_BANNER_DELAY_MS, DICE_COOLDOWN_BANNER_MS,
  DICE_LOSE_TEXT, DICE_LOSE_KIND, DICE_LOSE_BANNER_HIDE_MS, DICE_LENGTH_BANNER_MS,
  BJ_ENABLED, BJ_BETS, BJ_BAR, BJ_TEXT, BJ_API_TIMEOUT_MS, BJ_RESULT_HOLD_MS,
  MACHINE_HIT_STREAK,
  MODE_ORDER,
  TICKER_WIN_TEXT, TICKER_LOSE_TEXT, LEVER_SOUND, BET_SOUND,
  BJ_CHIP_SOUND,
  SOUND_ENABLED, SOUND_UI,
} from './config.js';
import { playSound, isMuted, setMuted } from './sound.js';
import { maybeRunTutorial } from './onboarding.js';
// startMusic снимает кнопку с того же касания: игрок заглушил до первого жеста, трек
// не заводился, и после включения его больше никто не позовёт.
import { startMusic } from './music.js';

const G = {
  money: 0,
  length: 0,
  energy: 0,
  bets: FALLBACK_BETS,
  betIndex: 0,
  busy: false,
  bannerTimer: null,
  diceChoice: DICE_CARDS.ENABLED ? null : DICE_DEFAULT_CHOICE,
  diceMode: 'free',
  freeAvailable: true,
  freeMinutes: 0,
  diceBet: DICE_MODE.BET_FALLBACK,
  // Ряд ставок стола берётся с сервера; фишка — индекс в нём, а не сам номинал.
  bjBets: BJ_BETS,
  bjChip: 1,
  bjHand: null,
};

const cardIndex = () => (G.diceChoice ? DICE_CHOICES.indexOf(G.diceChoice) : -1);

const el = (id) => document.getElementById(id);
const bet = () => G.bets[G.betIndex] ?? G.bets[0] ?? 0;
const ui = () => sceneState.ui;

function chatIdFromStart() {
  const parsed = Number.parseInt(String(startParamRaw || ""), 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

const COUNTERS = [['balance', 'money'], ['length', 'length'], ['energy', 'energy']];

function stopAccrual(node) {
  if (node.__accrue) cancelAnimationFrame(node.__accrue);
  node.__accrue = 0;
  node.__accrueTo = null;
  node.classList.remove('accrue');
}

export function renderCounters() {
  for (const [id, key] of COUNTERS) {
    const node = el(id);
    if (!node) continue;
    const text = String(G[key] ?? '—');
    // Бег к тому же числу не гасим: он сам встанет на цель последним кадром.
    if (node.__accrue && String(node.__accrueTo) === text) continue;
    stopAccrual(node);
    node.textContent = text;
  }
}

// Цифра растёт во время полёта очереди призов, в ногу с втягиванием.
// flash=false — бег без вспышки: набухание и крем стоят за наградой, списание ставки
// не должно выглядеть как то же самое событие в обратную сторону.
function accrueCounter(id, from, to, ms, flash = true) {
  const node = el(id);
  if (!node) return;
  stopAccrual(node);
  // Без перечитки layout класс не переставляет ключевой кадр — вспышка не повторится.
  void node.offsetWidth;
  if (to - from === 0 || ms <= 0) { node.textContent = String(to); return; }
  if (flash) {
    node.style.setProperty('--accrue-ms', `${Math.round(ms)}ms`);
    node.classList.add('accrue');
  }
  const span = to - from;
  const t0 = performance.now();
  node.__accrueTo = to;
  const step = (now) => {
    const u = Math.min(1, (now - t0) / ms);
    node.textContent = String(Math.round(from + span * u));
    if (u < 1) { node.__accrue = requestAnimationFrame(step); return; }
    stopAccrual(node);
    node.textContent = String(to);
  };
  node.__accrue = requestAnimationFrame(step);
}

// Срок, за который догоняют плашки без своего потока.
const ACCRUE_MS = 320;

function accrueAll(before, ms = ACCRUE_MS) {
  for (const [id, key] of COUNTERS) {
    if (before[key] !== G[key]) accrueCounter(id, before[key], G[key], ms);
  }
}

export function syncBet() {
  const screen = ui();
  if (!screen) return;
  screen.setBet(bet());
  screen.setStats({ bets: G.bets });
}

function applyUser(user) {
  if (!user) return;
  if (user.money !== undefined) G.money = user.money;
  if (user.length !== undefined) G.length = user.length;
  if (user.energy !== undefined) G.energy = user.energy;
}

const counterSnapshot = () => ({ money: G.money, length: G.length, energy: G.energy });

let accrualBase = null;

// Хук сцены: зовёт в миг старта втягивания лотка, plan — поток на каждую плашку.
sceneState.onCollect = (plan) => {
  const before = accrualBase;
  accrualBase = null;
  if (!before) return;
  const span = plan.reduce((ms, s) => Math.max(ms, s.ms), ACCRUE_MS);
  for (const [id, key] of COUNTERS) {
    if (before[key] === G[key]) continue;
    const stream = plan.find((s) => s.id === id);
    accrueCounter(id, before[key], G[key], stream ? stream.ms : span);
  }
};

function accrueFromBase() {
  if (!accrualBase) return;
  const base = accrualBase;
  accrualBase = null;
  accrueAll(base);
}

function applyStats(user) {
  if (!user) return;
  ui()?.setStats({
    name: user.user_custom_title || user.user_name || '',
    spins: user.trash_loto_spins ?? 0,
    jackpots: user.trash_loto_jackpots ?? 0,
    money_wins: user.trash_loto_money_wins ?? 0,
    length_wins: user.trash_loto_length_wins ?? 0,
  });
}

function showBanner(html, kind = 'info', hideMs = RESULT_BANNER_HIDE_MS) {
  const banner = el('result-banner');
  banner.innerHTML = html;
  banner.className = `show ${kind}`;
  clearTimeout(G.bannerTimer);
  if (hideMs > 0) {
    G.bannerTimer = setTimeout(() => { banner.className = ''; }, hideMs);
  }
}

function prizeLines(payload) {
  const lines = [];
  if (payload.award) lines.push(`+${payload.award}💰`);
  if (payload.length) lines.push(`+${payload.length}см`);
  if (payload.energy) lines.push(`+${payload.energy}⚡️`);
  return lines;
}

function prizeCounts(payload) {
  const count = (stream, value) => (stream.ENABLED
    ? Math.min(stream.MAX, Math.max(0, Math.round((value || 0) * stream.PER_AWARD)))
    : 0);
  return {
    coins: count(COIN_STREAM, payload.award),
    energy: count(ENERGY_STREAM, payload.energy),
    tickets: count(TICKET_STREAM, payload.length),
  };
}

// Правила совпадения зеркалят серверные (TrashLotoManager.play): менять только синхронно.
function matchedReels(reels, upTo) {
  if (upTo >= 2 && reels[0] === reels[1] && reels[1] === reels[2]) return [0, 1, 2];
  if (upTo >= 2 && reels[0] === reels[2]) return [0, 2];
  if (upTo >= 1 && reels[0] === reels[1]) return [0, 1];
  if (upTo >= 2 && reels[1] === reels[2]) return [1, 2];
  return [];
}

function matchMoment(reels) {
  const group = matchedReels(reels, reels.length - 1);
  return { group, last: group.length ? Math.max(...group) : -1 };
}

function showResult(payload) {
  if (!prizeLines(payload).length) {
    ui()?.showFlash(TICKER_LOSE_TEXT);
    return;
  }
  if (DEBUG_MODE || !window.Telegram?.WebApp) return;
  window.Telegram.WebApp.HapticFeedback?.notificationOccurred?.(
    payload.is_jackpot || payload.is_major_win ? 'success' : 'warning');
}

function stepBet(delta) {
  if (G.busy) return;
  const next = Math.min(G.bets.length - 1, Math.max(0, G.betIndex + delta));
  if (next === G.betIndex) {
    // На краю ряда кнопка молчит — без подсказки это читается как сломанная.
    showBanner(delta > 0 ? 'Это максимальная ставка' : 'Это минимальная ставка', 'lose', BET_LIMIT_HINT_MS);
    return;
  }
  G.betIndex = next;
  syncBet();
  if (BET_SOUND.ENABLED) playSound(delta > 0 ? BET_SOUND.UP : BET_SOUND.DOWN);
  if (!DEBUG_MODE && window.Telegram?.WebApp) window.Telegram.WebApp.HapticFeedback?.selectionChanged?.();
}

async function requestSpin() {
  if (DEBUG_MODE) {
    return localSpin(bet(), G.money, G.length, G.energy);
  }

  const body = { bet: bet() };
  const chatId = chatIdFromStart();
  if (chatId !== null) body.chat_id = chatId;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SPIN_API_TIMEOUT_MS);
  try {
    return await apiRequest('/gamba/spin', {
      method: 'POST',
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function spin() {
  if (G.busy || !sceneState.ready) return;
  G.busy = true;
  ui()?.setBusy(true);

  // Ставка известна до запроса и не меняется пока спин занят: её и списываем с плашки.
  const staked = bet();
  // Снимок строго до applyUser: иначе цифрам не от чего начинать бег.
  // База уже урезана на ставку: приз на кружке стартует от списанного числа,
  // иначе наградная вспышка вернула бы стейк на плашку на пару кадров.
  const before = counterSnapshot();
  accrualBase = BET_DEDUCT.ENABLED ? { ...before, money: before.money - staked } : before;

  // Барабаны срываются на ручке, итог догоняет: sm.spin ждёт цель от этого промиса,
  // а не наоборот. null — запрос сорвался, барабаны лягут на случайные символы.
  // applyUser намеренно после спина: счёт с призом, показанный до остановки
  // барабанов, выдал бы итог раньше пейлайна.
  let payload = null;
  let match = null;
  let failure = null;
  const want = requestSpin().then((p) => {
    if (p.error === 'not_enough_money') {
      failure = { message: 'Не хватает денег на ставку' };
      return null;
    }
    payload = p;
    match = matchMoment(p.reels);
    return p.reels.map((i) => REEL_SYMBOL_MAP[i]);
  }, (error) => {
    console.error('[gamba] спин не удался', error);
    failure = {
      message: error?.detail?.code === 'not_enough_money'
        ? 'Не хватает денег на ставку'
        : (error.message || 'Ошибка соединения'),
    };
    return null;
  });

  let leverVoice = null;
  let roll = null;
  try {
    await sceneState.sm.spin(want, {
      onLeverEnd: RESULT_CAM_EARLY ? () => sceneState.goToReels() : null,
      // Звук на касании рукояти: раньше — опередил бы движение.
      onLeverPull: LEVER_SOUND ? () => { leverVoice = playSound(LEVER_SOUND); } : null,
      onSpinStart: () => {
        // Списывание в тот же кадр, где срываются барабаны: игрок платит за то, что уже
        // увидел. Вспышка награды здесь не к месту — вниз цифра идёт без неё.
        if (BET_DEDUCT.ENABLED) {
          accrueCounter('balance', before.money, before.money - staked, BET_DEDUCT.RUN_MS, false);
        }
        // Хвост рычага — тот же скрежет, что и прокрутка: поверх гула он читался бы как
        // один громкий шум, и барабаны терялись. Гаснет на том же кадре, где срывается первый.
        if (leverVoice && LEVER_SOUND_SYNC.ENABLED) {
          leverVoice.fadeOut(LEVER_SOUND_SYNC.LEAD_S, LEVER_SOUND_SYNC.FADE_S);
        }
        if (!REEL_SOUND.ENABLED || !REEL_SOUND.ROLL) return;
        roll = playSound(REEL_SOUND.ROLL);
      },
      // Гул обрывается вместе с последним барабаном, а не с концом файла: окно собрано
      // из тех же констант, что крутят стрелки, но считается от старта расстановки —
      // между срывом и расстановкой теперь живёт время ответа сервера.
      onStopStart: () => {
        if (!roll || !REEL_ROLL_SYNC.ENABLED) return;
        const land = (sceneState.sm.reels.length - 1) * REEL_STOP_STAGGER
          + SPIN_DURATION + REEL_ROLL_SYNC.TAIL_S;
        roll.fadeOut(Math.max(0, land - REEL_ROLL_SYNC.FADE_S), REEL_ROLL_SYNC.FADE_S);
      },
      // Кадр, где барабан встал: удар снимается на REEL_LAND_LEAD_S раньше, чтобы его
      // вершина (внутри банки она не в нуле) пришлась ровно на останов.
      onReelLand: (i) => {
        if (!REEL_SOUND.ENABLED || !REEL_SOUND.SET) return;
        playSound(REEL_SOUND.SET, {
          volume: REEL_SOUND.LAND_VOLUME[i] ?? 1,
          rate: REEL_SOUND.LAND_RATE[i] ?? 1,
        });
      },
      onReelStop: (i) => {
        // У сорванного спина итога нет: случайные символы нечем подсветить.
        if (!match || i !== match.last) return;
        sceneState.shakeScreen(match.group.length);
        sceneState.flashScreen(match.group.length);
        ui()?.setReelHighlight(match.group);
        if (WIN_ON_SCREEN_ENABLED) ui()?.showWin(prizeLines(payload).join(' '));
        ui()?.showFlash(TICKER_WIN_TEXT);
      },
    });

    if (failure) {
      showBanner(failure.message, 'error');
      return;
    }

    applyUser(payload.user);
    applyStats(payload.user);

    await sceneState.presentResult(prizeCounts(payload), {
      matches: match.group.length,
      jackpot: !!(payload.is_jackpot || payload.is_major_win),
    });
    await sceneState.waitForPrizes();
    accrueFromBase();
    await new Promise((r) => setTimeout(r, RESULT_DELAY_MS));
    showResult(payload);
  } catch (error) {
    console.error('[gamba] спин не удался', error);
    showBanner(error?.message || 'Ошибка соединения', 'error');
  } finally {
    // Плашки обязаны соответствовать счёту даже при сорванной анимации.
    renderCounters();
    G.busy = false;
    ui()?.setBusy(false);
  }
}

// === Кости ==========================================================
// Правила как у бота (DiceGameManager); результат приходит с сервера до броска.

const chips = () => document.querySelectorAll('#dice-choices .choice');

function syncModeCards() {
  sceneState.cards?.setModeState({
    mode: G.diceMode,
    freeAvailable: G.freeAvailable,
    betValue: G.diceBet,
  });
}

// Доступность подарка определяет только сервер (last_dice_play), приходит в каждом ответе.
function applyDiceState(state) {
  if (!state) return;
  if (typeof state.bet === 'number') G.diceBet = state.bet;
  if (typeof state.free_minutes === 'number') G.freeMinutes = state.free_minutes;
  if (typeof state.free_available === 'boolean') G.freeAvailable = state.free_available;
  // Иначе игрок жмёт кость на уже сыгранной карте и получает отказ.
  if (!G.freeAvailable && G.diceMode === 'free' && DICE_MODE.AUTO_SWITCH_TO_BET) G.diceMode = 'bet';
  syncModeCards();
}

function chooseDiceMode(mode) {
  if (G.busy || !DICE_MODE.ENABLED || mode === G.diceMode) return;
  if (mode === 'free' && !G.freeAvailable) {
    showBanner(`Бесплатный бросок через ${G.freeMinutes} мин.`, 'error', DICE_COOLDOWN_BANNER_MS);
    return;
  }
  G.diceMode = mode;
  syncModeCards();
  if (!DEBUG_MODE && window.Telegram?.WebApp) window.Telegram.WebApp.HapticFeedback?.selectionChanged?.();
}

function setDiceBusy(busy) {
  const btn = el('dice-throw');
  if (btn) btn.disabled = busy;
  for (const chip of chips()) chip.disabled = busy;
}

function chooseDice(action) {
  if (G.busy || action === G.diceChoice) return;
  G.diceChoice = action;
  if (DICE_CARDS.ENABLED) {
    sceneState.cards?.select(DICE_CHOICES.indexOf(action));
    sceneState.dm?.setHint(true);
  }
  for (const chip of chips()) chip.classList.toggle('active', chip.dataset.action === action);
  if (!DEBUG_MODE && window.Telegram?.WebApp) window.Telegram.WebApp.HapticFeedback?.selectionChanged?.();
}

function showDiceResult(payload) {
  if (payload.award) {
    // Выигрыш без плашки: стол и шапка уже показывают исход. Сантиметры — исключение:
    // слово называет их в тот же кадр, где из-под кости идут билеты, иначе бумажки
    // читаются как ещё одна монетная горсть, а не как +см на плашке.
    if (payload.length) showBanner(`+${payload.length}см`, 'info', DICE_LENGTH_BANNER_MS);
    ui()?.showFlash(TICKER_WIN_TEXT);
    if (!DEBUG_MODE && window.Telegram?.WebApp) window.Telegram.WebApp.HapticFeedback?.notificationOccurred?.('success');
    return;
  }
  showBanner(DICE_LOSE_TEXT, DICE_LOSE_KIND, DICE_LOSE_BANNER_HIDE_MS);
  ui()?.showFlash(TICKER_LOSE_TEXT);
}

async function requestDice(action) {
  if (DEBUG_MODE) return localDice(action, G.money, G.length, G.diceMode);

  const body = { action, mode: G.diceMode };
  const chatId = chatIdFromStart();
  if (chatId !== null) body.chat_id = chatId;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DICE_API_TIMEOUT_MS);
  try {
    return await apiRequest('/gamba/dice', {
      method: 'POST',
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

// Пауза разделяет сбор и раздачу: иначе «новый круг» жестом не отличается от возврата.
async function redealCards() {
  const cards = sceneState.cards;
  if (!cards) return;
  await cards.collect();
  await new Promise((r) => setTimeout(r, DICE_CARDS.REDEAL_HOLD_MS));
  await cards.deal({ keep: cardIndex() });
  if (cardIndex() >= 0) sceneState.dm?.setHint(true);
}

// Сбор пропущен: колода приняла карты на выходе со стола.
async function dealOnEntry() {
  const cards = sceneState.cards;
  if (!cards) return;
  await cards.deal({ keep: cardIndex(), modeDeal: true });
  if (cardIndex() >= 0) sceneState.dm?.setHint(true);
}

async function throwDice() {
  const dm = sceneState.dm;
  if (G.busy || !dm || sceneState.mode !== 'dice' || dm.isBusy()) return;
  if (DICE_CARDS.ENABLED && !G.diceChoice) return;
  G.busy = true;
  setDiceBusy(true);

  try {
    // Кости уходят в руку до ответа: подсказка гаснет, кость парит и трясётся,
    // а бросок стартует уже по готовым граням — сетевая пауза закрыта жестом.
    dm.setHint(false);
    dm.stir();
    const payload = await requestDice(G.diceChoice);
    // Как и в автомате: офлайн-стол отвечает тем же полем error, что и 409 от API.
    if (payload.error === 'not_enough_money') {
      showBanner('Не хватает монет на ставку', 'error');
      return;
    }
    // Снимок до applyUser, как в слоте: награда тронется с разлётом горсти, а ставка —
    // с кадром запуска, потому что за бросок игрок платит до того, как увидит грани.
    const before = counterSnapshot();
    const staked = BET_DEDUCT.ENABLED ? (payload.bet || 0) : 0;
    accrualBase = { ...before, money: before.money - staked };
    applyUser(payload.user);
    applyDiceState(payload.dice_state);
    // Если сервер ответил быстрее, чем жест читается, кость держат в руке остаток
    // MIN_MS: списание и запуск обязаны случиться в один кадр, а не на полувзмахе.
    const hold = dm.stirHoldMs();
    if (hold > 0) await new Promise((r) => setTimeout(r, hold));
    // Переворот невыбранного не ждут: он короче броска и заканчивается под него.
    if (DICE_CARDS.ENABLED) sceneState.cards?.flipUnselected();
    // Списывание в тот же кадр, где кости срываются со стола: вниз цифра идёт без вспышки.
    if (staked) accrueCounter('balance', before.money, before.money - staked, BET_DEDUCT.RUN_MS, false);
    await dm.toss(payload.dice);
    // Подъезд камеры не блокирует подпись: баннер нужен сразу, грань — когда доедет.
    const topCam = sceneState.presentDiceResult();
    await new Promise((r) => setTimeout(r, DICE_BANNER_DELAY_MS));
    showDiceResult(payload);
    // Порядок фиксирован: сначала баннер с суммой, затем разлёт монет.
    await topCam;
    await sceneState.showDiceWin(payload.award, payload.length);
    accrueFromBase();
    if (DICE_CARDS.ENABLED) await redealCards();
  } catch (error) {
    console.error('[gamba] бросок не удался', error);
    const code = error?.detail?.code;
    let message = error.message || 'Ошибка соединения';
    if (code === 'cooldown') {
      // Подарок мог кончиться в чат-версии: карта гаснет по факту отказа, не по догадке.
      applyDiceState({ free_available: false, free_minutes: error.detail.minutes });
      message = `Бесплатный бросок через ${error.detail.minutes} мин.`;
    } else if (code === 'not_enough_money') {
      message = 'Не хватает монет на ставку';
    }
    showBanner(message, 'error', code === 'cooldown' ? DICE_COOLDOWN_BANNER_MS : RESULT_BANNER_HIDE_MS);
  } finally {
    // Отказ (кулдаун, офлайн, ставка не прошла) — кость возвращается на сукно;
    // после успешного броска тряска уже погашена самим toss и вызов ничего не делает.
    dm.stopStir();
    G.busy = false;
    setDiceBusy(false);
  }
}

// === Стол «21» =====================================================
// Правила держит сервер (BlackJackManager); стол только показывает раздачу и
// спрашивает разрешение на добор, поэтому каждое действие — ответ сервера целиком.

const bjPhase = () => (G.bjHand ? G.bjHand.phase : 'idle');
const bjBet = () => G.bjBets[G.bjChip] ?? G.bjBets[0] ?? BJ_BETS[0];

// Только те поля, что рисуют стол: сервер их и присылает, лишнее в руку не тащим.
function bjTableView(payload) {
  if (!payload) return null;
  return {
    bet: payload.bet, player: payload.player, dealer: payload.dealer,
    hidden: payload.hidden, totals: payload.totals,
    phase: payload.phase, result: payload.result, award: payload.award,
  };
}

function syncBJTotals() {
  const node = el('bj-totals');
  if (!node) return;
  const totals = G.bjHand?.totals;
  if (!totals) { node.textContent = ''; return; }
  const dealer = totals.dealer === null || totals.dealer === undefined ? '—' : totals.dealer;
  const over = totals.player > 21 ? ' class="over"' : '';
  node.innerHTML = `${BJ_TEXT.your} <b${over}>${totals.player}</b> · ${BJ_TEXT.dealer} <b>${dealer}</b>`;
}

function syncBJButton() {
  const btn = el('bj-action');
  // Одна кнопка на два действия: пас дилеру нужен ровно там, где идёт своя ходка.
  if (btn) btn.textContent = bjPhase() === 'player' ? BJ_BAR.STAND_LABEL : BJ_BAR.DEAL_LABEL;
}

function setBJBusy(busy) {
  const btn = el('bj-action');
  if (btn) btn.disabled = busy;
}

function syncBJ({ deal = false, instant = false } = {}) {
  const bm = sceneState.bj;
  let settled = Promise.resolve();
  if (bm) {
    bm.setSelectedChip(G.bjChip);
    // instant доходит до ставки: после перезагрузки горстка встаёт на стол без поезда,
    // потому что раунд игрок уже видел и пересказывать его нечем.
    bm.setPhase(bjPhase(), { instant });
    settled = bm.sync(bjTableView(G.bjHand) || { player: [], dealer: [], hidden: false }, { deal, instant });
  }
  syncBJTotals();
  syncBJButton();
  return settled;
}

function chooseBJChip(i) {
  if (G.busy || i < 0 || i >= G.bjBets.length) return;
  // Во время партии ставка заморожена: сервер списал её на раздаче, и вторая
  // фишка изменила бы уже сыгранную руку.
  if (bjPhase() !== 'idle') return;
  if (i === G.bjChip) return;
  const prev = G.bjChip;
  G.bjChip = i;
  syncBJ();
  const chip = BJ_CHIP_SOUND;
  const own = chip.ENABLED ? playSound(chip.SOUND) : null;
  // Клик ставок ложится поверх новой записи только когда её сняли (REPLACE_BET_SOUND)
  // или она не заиграла: playSound отдаёт null при глушённом звуке страницы.
  if (BET_SOUND.ENABLED && (!own || !chip.REPLACE_BET_SOUND)) {
    playSound(i > prev ? BET_SOUND.UP : BET_SOUND.DOWN);
  }
  if (!DEBUG_MODE && window.Telegram?.WebApp) window.Telegram.WebApp.HapticFeedback?.selectionChanged?.();
}

async function requestBJ(kind) {
  if (DEBUG_MODE) {
    if (kind === 'deal') return localBJDeal(bjBet(), G.money);
    if (kind === 'hit') return localBJHit(G.money);
    return localBJStand(G.money);
  }

  const body = {};
  if (kind === 'deal') body.bet = bjBet();
  const chatId = chatIdFromStart();
  if (chatId !== null) body.chat_id = chatId;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BJ_API_TIMEOUT_MS);
  try {
    return await apiRequest(`/gamba/bj/${kind}`, {
      method: 'POST',
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function bjResultText(payload) {
  if (payload.result === 'blackjack') return BJ_TEXT.blackjack;
  if (payload.result === 'push') return BJ_TEXT.push;
  if (payload.result === 'bust') return BJ_TEXT.bust;
  return payload.award ? BJ_TEXT.win : BJ_TEXT.lose;
}

// Итог держится на столе, пока не стечёт пауза: собрать карты раньше — значит
// спрятать то, ради чего партия и игралась.
async function bjFinish(payload) {
  const lines = [bjResultText(payload)];
  if (payload.award) lines.push(`+${payload.award}💰`);
  showBanner(lines.join(' '), payload.award ? 'info' : 'lose-red', BJ_RESULT_HOLD_MS);
  if (payload.award) {
    ui()?.showFlash(TICKER_WIN_TEXT);
    if (!DEBUG_MODE && window.Telegram?.WebApp) window.Telegram.WebApp.HapticFeedback?.notificationOccurred?.('success');
  } else {
    ui()?.showFlash(TICKER_LOSE_TEXT);
  }
  await new Promise((r) => setTimeout(r, BJ_RESULT_HOLD_MS));
  G.bjHand = null;
  syncBJ();
}

// Судьба ставки решается по легшей раздаче: горстка взрывается, когда карты лязгнули,
// а не над летящей рубашкой, — взрыв раньше руки читался бы наградой за то, чего ещё
// не видно. Ничья деньги не меняет по смыслу (ставка возвращается), поэтому фишки
// едут домой, а не в монеты.
// Запрет возврата ставится кадром, где исход уже известен: пауза баннера и смена фазы
// на 'idle' иначе уводили бы горстку в стойку раньше взрыва или провала.
async function bjSettleBet(payload, settled) {
  const bm = sceneState.bj;
  if (!bm || !bm.holdBet()) return null;
  try {
    await settled;
    // Ничья снимает запрет сама: её поезд домой идёт тем же returnBet, что запрет и блокирует.
    if (payload.result === 'push') {
      bm.freeBet();
      return await sceneState.returnBJBet?.();
    }
    if (payload.award > 0) return await sceneState.showBJWin?.(payload.award);
    return await sceneState.loseBJBet?.();
  } finally {
    bm.freeBet();
  }
}

async function bjMove(kind) {
  if (G.busy || sceneState.mode !== 'bj') return;
  // Добор и пас живут только внутри открытой руки: без неё кнопка раздаёт заново.
  if (kind !== 'deal' && bjPhase() !== 'player') return;
  if (kind === 'deal' && G.money < bjBet()) {
    showBanner('Не хватает монет на ставку', 'error');
    return;
  }
  G.busy = true;
  setBJBusy(true);

  try {
    const payload = await requestBJ(kind);
    if (payload.error === 'not_enough_money') {
      showBanner('Не хватает монет на ставку', 'error');
      return;
    }
    // Снимок до applyUser, как в слоте: цифры тронутся с разлётом карт.
    accrualBase = counterSnapshot();
    applyUser(payload.user);
    G.bjHand = bjTableView(payload);
    const settled = syncBJ({ deal: kind === 'deal' });
    if (payload.phase === 'done') {
      // Ставка уходит в монеты, в провал или домой, не дожидаясь баннера: поток живёт
      // своим темпом, а пауза итога держит стол, а не блокирует горсть.
      const outcome = bjSettleBet(payload, settled);
      await bjFinish(payload);
      sceneState.leaveBJCards?.();
      await outcome;
    } else {
      // Камера подъезжает к легшим картам и держится на них до конца ходки: в полёте
      // габарит считался бы по карте, ещё не сошедшей с колоды, а после добора рука
      // выросла и без пересезда её край ушёл бы за экран. Едет сама, без await: стол
      // живёт, пока камера возвращается, иначе добор молчал бы пару секунд.
      await settled;
      sceneState.goToBJCards?.();
    }
  } catch (error) {
    console.error('[gamba] ход «21» не удался', error);
    const code = error?.detail?.code;
    if (code === 'no_hand' || code === 'hand_expired' || code === 'hand_open') {
      // Стол разошёлся с сервером: рука кончилась или её уже держит другая партия.
      G.bjHand = null;
      syncBJ({ instant: true });
      showBanner(code === 'hand_expired' ? BJ_TEXT.expired : 'Партия уже начата', 'error');
    } else if (code === 'not_enough_money') {
      showBanner('Не хватает монет на ставку', 'error');
    } else if (code === 'disabled') {
      showBanner('Стол временно закрыт', 'error');
    } else {
      showBanner(error.message || 'Ошибка соединения', 'error');
    }
  } finally {
    renderCounters();
    G.busy = false;
    setBJBusy(false);
  }
}

function applyBJState(bj) {
  if (!bj) return;
  if (Array.isArray(bj.bets) && bj.bets.length) {
    // Номиналы напечатаны на фишках: ряд сервера без совпадения подписью врал бы.
    if (bj.bets.join() !== BJ_BETS.join()) {
      console.error('[gamba] ставки «21» разошлись с сервером', bj.bets, BJ_BETS);
    }
    G.bjBets = bj.bets;
    if (G.bjChip >= G.bjBets.length) G.bjChip = 0;
  }
  if (typeof bj.bet === 'number') {
    const i = G.bjBets.indexOf(bj.bet);
    if (i >= 0 && bjPhase() === 'idle') G.bjChip = i;
  }
  if (bj.hand) G.bjHand = bj.hand;
  syncBJ({ instant: true });
  // Ходка пережита перезагрузкой: возвращаемся на неё, а не на общий план стола.
  if (bjPhase() === 'player') sceneState.goToBJCards?.();
}

// Удар по корпусу ничего не стоит и не двигает игру, поэтому ответ ждём без блокировки
// стола: запрос не мешает ни спику, ни следующему тапу.
let machineHitAt = 0;
let machineHitPending = false;

function requestMachineHit() {
  const body = {};
  const chatId = chatIdFromStart();
  if (chatId !== null) body.chat_id = chatId;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MACHINE_HIT_STREAK.TIMEOUT_MS);
  return apiRequest('/gamba/hit', {
    method: 'POST',
    body: JSON.stringify(body),
    signal: controller.signal,
  }).finally(() => clearTimeout(timer));
}

async function machineHit() {
  if (!MACHINE_HIT_STREAK.ENABLED || machineHitPending) return;
  // Кулдаун корпуса отсекает тапы на сцене, но автоповтор пальца короче запроса:
  // потолок сводит череду одинаковых POST к одному.
  const now = Date.now();
  if (now - machineHitAt < MACHINE_HIT_STREAK.REPORT_MIN_MS) return;
  machineHitAt = now;
  machineHitPending = true;

  try {
    const before = counterSnapshot();
    const payload = DEBUG_MODE ? localMachineHit(before.money) : await requestMachineHit();
    if (!payload?.codes?.length) return;
    applyUser(payload.user);
    // Выдача берётся из фактической разницы баланса: цифра на экране не разъедется
    // с наградой, если её переназначат на сервере.
    const gained = G.money - before.money;
    accrueAll(before);
    showBanner(`${MACHINE_HIT_STREAK.BANNER}${gained > 0 ? ` +${gained}💰` : ''}`, 'info', MACHINE_HIT_STREAK.BANNER_MS);
    ui()?.showFlash(TICKER_WIN_TEXT);
    if (!DEBUG_MODE && window.Telegram?.WebApp) window.Telegram.WebApp.HapticFeedback?.notificationOccurred?.('success');
  } catch (error) {
    // Удар — шутка, а не операция: ради него игрока ошибкой не тревожат.
    console.warn('[gamba] удар по автомату не докладён', error);
  } finally {
    machineHitPending = false;
  }
}

// Свайп по сцене: палец влево ведёт по MODE_ORDER вперёд, то есть к столу справа.
function stepMode(delta) {
  const at = MODE_ORDER.indexOf(sceneState.mode);
  if (at < 0) return;
  const next = MODE_ORDER[Math.min(MODE_ORDER.length - 1, Math.max(0, at + delta))];
  if (next !== sceneState.mode) switchMode(next);
}

async function switchMode(mode) {  if (G.busy || sceneState.mode === mode) return;
  for (const seg of document.querySelectorAll('#tab-bar .seg')) {
    seg.classList.toggle('active', seg.dataset.mode === mode);
  }
  document.body.classList.toggle('mode-dice', mode === 'dice');
  document.body.classList.toggle('mode-bj', mode === 'bj');
  // Баннер прошлой сцены не должен висеть над новой.
  clearTimeout(G.bannerTimer);
  el('result-banner').className = '';
  await setMode(mode);
  // Карты убираются после ухода камеры: на глазах игрока исчезание не читается.
  if (mode !== 'dice' && DICE_CARDS.ENABLED) sceneState.cards?.collect({ modeDeal: true, instant: true });
  // Состояние переключателя догоняется здесь: карты появляются позже ответа /gamba/state.
  if (mode === 'dice') syncModeCards();
  if (mode === 'dice' && DICE_CARDS.ENABLED) await dealOnEntry();
  // Стол «21» догоняется без раздачи: игрок пришёл смотреть руку, а не её рождение.
  if (mode === 'bj') {
    syncBJ({ instant: true });
    // Живая рука встречается в своём кадре: общий план стола прятал бы счёт, ради
    // которого сюда и вернулись.
    if (bjPhase() === 'player') sceneState.goToBJCards?.();
  }
  // Обучение стола зовётся в самом конце: к этому моменту камера доехала в позу
  // стола, а карты костей розданы — якоря дырки измеряются уже по видимому кадру.
  maybeRunTutorial(mode);
}

function bindDice() {
  if (!DICE_ENABLED) {
    el('tab-bar')?.remove();
    el('dice-bar')?.remove();
    document.body.classList.add('no-dice');
    return;
  }
  // Роль нижней панели берут карты и тап по костям.
  if (DICE_CARDS.ENABLED) {
    el('dice-bar')?.remove();
  } else {
    el('dice-choices').replaceChildren(...DICE_CHOICES.map((action) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `choice${action === G.diceChoice ? ' active' : ''}`;
      chip.dataset.action = action;
      chip.textContent = DICE_CHOICE_LABELS[action];
      chip.addEventListener('click', () => chooseDice(action));
      return chip;
    }));
    el('dice-throw').addEventListener('click', () => throwDice());
  }
  for (const seg of document.querySelectorAll('#tab-bar .seg')) {
    seg.addEventListener('click', () => switchMode(seg.dataset.mode));
  }
}

// Кнопка одна и она же меняет смысл: раздача до партии, пас дилеру внутри неё.
function bindBJ() {
  const bar = el('bj-bar');
  if (!BJ_ENABLED || !BJ_BAR.ENABLED) { bar?.remove(); return; }
  el('bj-action')?.addEventListener('click', () => bjMove(bjPhase() === 'player' ? 'stand' : 'deal'));
}

function paintSoundToggle(btn) {
  const muted = isMuted();
  btn.classList.toggle('muted', muted);
  btn.setAttribute('aria-pressed', String(muted));
  btn.setAttribute('aria-label', muted ? SOUND_UI.LABEL_OFF : SOUND_UI.LABEL_ON);
}

// Заглушение — не остановка: голоса и трек продолжают считаться, молчит только шина.
// Зато снятие кнопки возвращает музыку на том же месте, а не с начала трека.
function bindSound() {
  const btn = el('sound-toggle');
  const silent = !SOUND_ENABLED || !SOUND_UI.ENABLED
    || !(window.AudioContext || window.webkitAudioContext);
  if (!btn) return;
  if (silent) { btn.remove(); return; }
  // Пластина встаёт первой в ряду шапки: звук относится ко всему залу, а не к одному
  // столу, и левый край — то же место, что у глобальных контролей в остальном HUD.
  // Своим .seg она не помечена: переключатель ищет сегменты по этому классу и на
  // чужой плашке сбросил бы класс режима с тела страницы.
  el('hud')?.prepend(btn);
  paintSoundToggle(btn);
  btn.addEventListener('click', () => {
    if (!setMuted(!isMuted())) startMusic();
    paintSoundToggle(btn);
  });
}

export async function loadState() {
  if (DEBUG_MODE) {
    G.money = 500;
    G.length = 128;
    G.energy = 7;
    applyDiceState(localDiceState());
    applyBJState(localBJView());
    syncBet();
    return;
  }
  const payload = await apiRequest('/gamba/state');
  applyUser(payload.user);
  if (Array.isArray(payload.bets) && payload.bets.length) G.bets = payload.bets;
  if (!G.bets.includes(bet())) G.betIndex = 0;
  applyStats(payload.user);
  applyDiceState(payload.dice);
  applyBJState(payload.bj);
  syncBet();
}

// Диспетчер тапов по модели: те же строки действий приходят от кликов и свайпов сцены.
function modelAction(action) {
  if (action === 'spin') spin();
  else if (action === 'bet_up') stepBet(1);
  else if (action === 'bet_down') stepBet(-1);
  else if (action === 'dice:throw') throwDice();
  else if (action.startsWith('mode:')) chooseDiceMode(action.slice(5));
  else if (action.startsWith('card:')) chooseDice(action.slice(5));
  else if (action.startsWith('bj:chip:')) chooseBJChip(Number.parseInt(action.slice(8), 10));
  else if (action === 'bj:hit') bjMove('hit');
  else if (action === 'machine:hit') machineHit();
  else if (action === 'swipe:next') stepMode(1);
  else if (action === 'swipe:prev') stepMode(-1);
}

export function bindGame() {
  setModelActionHandler(modelAction);
  bindDice();
  bindBJ();
  bindSound();
  renderCounters();
}

// ?debug=1: стенд получает тот же диспетчер, что и модель, — жесты карт и костей
// можно воспроизводить из консоли без реальных тапов (см. window.__gambaLoading).
if (DEBUG_MODE) window.__gambaTap = modelAction;
