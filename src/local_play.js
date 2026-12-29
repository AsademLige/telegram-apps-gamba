// Зеркало TrashLotoManager.play (features/gamba_house/domain/trash_loto_manager.py) для ?debug=1.
import { BJ_BETS, MACHINE_HIT_STREAK } from './config.js';

const randRange = (a, b) => a + Math.floor(Math.random() * (b - a));
const randChoice3 = () => 1 + Math.floor(Math.random() * 3);

export function localSpin(bet, money, haveLength = 0, haveEnergy = 0) {
  if (money < bet) return { error: "not_enough_money" };

  const value = 1 + Math.floor(Math.random() * 64);
  const v = value - 1;
  const reels = [v % 4, Math.floor(v / 4) % 4, Math.floor(v / 16)];
  const [left, middle, right] = reels;

  const isJackpot = v === 63;
  const isMajorWin = left === middle && middle === right;
  const isConsolation = left === right;
  const isMinorWin = left === middle || middle === right;

  let award = 0, length = 0, energy = 0;
  const multiplier = Math.floor(bet / 5) + 1;

  if (isJackpot) {
    award = randRange(4 * bet, 6 * bet);
    energy = randRange(3, 6);
    length = 10;
  } else if (isMajorWin) {
    const action = randChoice3();
    if (action === 1) length = randRange(multiplier, 2 * multiplier);
    else if (action === 2) award = randRange(2 * bet, 3 * bet);
    else energy = bet;
  } else if (isConsolation) {
    award = randRange(multiplier, 5 * multiplier);
  } else if (isMinorWin) {
    const action = randChoice3();
    if (action === 1) length = multiplier;
    else if (action === 2) award = randRange(bet + 1, 2 * bet);
    else energy = 2;
  }

  return {
    bet, reels,
    is_jackpot: isJackpot, is_major_win: isMajorWin, is_consolation: isConsolation,
    award, length, energy,
    // Как _user_view в API: плашки берут уже пересчитанные числа отсюда.
    user: { money: money + award - bet, length: haveLength + length, energy: haveEnergy + energy },
  };
}

// Зеркало DiceGameManager.play (features/gamba_house/domain/dice_manager.py).
// Офлайн час не считается: режим для просмотра броска, но подарок тратится честно — иначе рубашку карты не увидеть.
export const DICE_AWARDS = { minor: 15, major: 55 };
export const DICE_BET = 10;
// Множители как в домене: преимущество стола держится одинаковым на всех исходах.
export const DICE_BET_MULTIPLIERS = { minor: 2, major: 5 };
// Сантиметры поверх выигрыша — те же числа, что LENGTH_WIN_* в домене: шанс один на
// любое предсказание, а платит «ровно 7» втрое, потому что выигрывает втрое реже.
// Бросок идётся только на выигрыше, как в Python: на промахе шанс не расходуется.
export const DICE_LENGTH_WIN = { ENABLED: true, CHANCE: 30, minor: 1, major: 3 };

let localFreeAvailable = true;

export function localResetFreeThrow() {
  localFreeAvailable = true;
}

export function localDiceState() {
  return {
    bet: DICE_BET,
    free_available: localFreeAvailable,
    free_minutes: localFreeAvailable ? 0 : 60,
  };
}

export function localDice(action, money, length = 0, mode = 'free') {
  const paid = mode === 'bet';
  if (paid && money < DICE_BET) return { error: 'not_enough_money' };

  const dice = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
  const sum = dice[0] + dice[1];

  const isMinorWin = (sum > 7 && action === 'bigger') || (sum < 7 && action === 'smaller');
  const isMajorWin = sum === 7 && action === 'equal';
  const award = isMinorWin
    ? (paid ? DICE_BET * DICE_BET_MULTIPLIERS.minor : DICE_AWARDS.minor)
    : isMajorWin
      ? (paid ? DICE_BET * DICE_BET_MULTIPLIERS.major : DICE_AWARDS.major)
      : 0;

  const cm = award > 0 && DICE_LENGTH_WIN.ENABLED && Math.floor(Math.random() * 100) < DICE_LENGTH_WIN.CHANCE
    ? (isMajorWin ? DICE_LENGTH_WIN.major : DICE_LENGTH_WIN.minor)
    : 0;

  // Час тратит только бесплатный бросок: last_dice_play на сервере пишет лишь он.
  if (!paid) localFreeAvailable = false;

  return {
    dice, sum, award, length: cm,
    bet: paid ? DICE_BET : 0,
    is_minor_win: isMinorWin, is_major_win: isMajorWin,
    user: { money: money + award - (paid ? DICE_BET : 0), length: length + cm },
    dice_state: localDiceState(),
  };
}

// Зеркало BlackJackManager (features/gamba_house/domain/blackjack_manager.py) для ?debug=1.
// Счёт и выплаты повторены один в один, тасовка своя: перемешивание в домене
// привязано к игровому провайдеру, офлайн его не воспроизводит.
const BJ_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const BJ_SUIT_LABELS = { s: '♠', h: '♥', d: '♦', c: '♣' };
// Дилер берёт карты, пока его сумма меньше 17; мягкая 17 уже стоит.
const BJ_DEALER_STANDS_ON = 17;
// Пятая карта игрока закрывает его ход.
const BJ_MAX_PLAYER_CARDS = 5;
const BJ_HAND_TTL_S = 300;

let bjHand = null;

const bjValue = (code) => {
  const rank = code.slice(0, -1);
  if (rank === 'A') return 11;
  return ['J', 'Q', 'K'].includes(rank) ? 10 : Number(rank);
};

const bjCard = (code) => {
  const rank = code.slice(0, -1);
  const suit = code.slice(-1);
  return { code, rank, suit, value: bjValue(code), label: rank, suit_label: BJ_SUIT_LABELS[suit] || suit };
};

// Лучший мягкий счёт: туз держится за 11, пока сумма не перелетит 21.
function bjTotal(codes) {
  let total = 0;
  let aces = 0;
  for (const code of codes) {
    total += bjValue(code);
    if (bjValue(code) === 11) aces += 1;
  }
  while (total > 21 && aces) { total -= 10; aces -= 1; }
  return total;
}

function bjFreshShoe(cut) {
  const shoe = [];
  for (const suit of Object.keys(BJ_SUIT_LABELS)) {
    for (const rank of BJ_RANKS) shoe.push(rank + suit);
  }
  for (let i = shoe.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shoe[i], shoe[j]] = [shoe[j], shoe[i]];
  }
  const c = ((cut % shoe.length) + shoe.length) % shoe.length;
  return shoe.slice(c).concat(shoe.slice(0, c));
}

const bjDraw = (hand) => (hand.shoe.length ? hand.shoe.shift() : null);

const bjReveal = (hand) => {
  if (hand.hole) { hand.dealer.push(hand.hole); hand.hole = ''; }
};

const bjExpired = (hand) => !!hand && (Date.now() - hand.dealtAt) / 1000 > BJ_HAND_TTL_S;

function bjView(hand, phase, result = null, award = 0) {
  const hidden = !!hand.hole;
  return {
    bet: hand.bet,
    player: hand.player.map(bjCard),
    dealer: hand.dealer.map(bjCard),
    hidden,
    totals: { player: bjTotal(hand.player), dealer: hidden ? null : bjTotal(hand.dealer) },
    phase,
    result,
    award: phase === 'player' ? 0 : award,
    is_blackjack: result === 'blackjack',
    limits: { max_hit: BJ_MAX_PLAYER_CARDS - 2, max_hand_s: BJ_HAND_TTL_S },
  };
}

// money — баланс после списания ставки: выдача ложится сверху, как в user_repo.add_money.
function bjSettle(hand, result, money) {
  const bet = hand.bet;
  const award = result === 'blackjack'
    ? bet + Math.floor(bet * 3 / 2)
    : result === 'win' ? bet * 2 : result === 'push' ? bet : 0;
  bjHand = null;
  return { ...bjView(hand, 'done', result, award), user: { money: money + award } };
}

// Живая рука читается и очищается от протухшей — тот же _read_hand, что в домене.
function bjRead() {
  if (!bjHand) return 'no_hand';
  if (bjExpired(bjHand)) { bjHand = null; return 'hand_expired'; }
  return null;
}

export function localBJView() {
  bjRead();
  return {
    bets: BJ_BETS,
    limits: { max_hit: BJ_MAX_PLAYER_CARDS - 2, max_hand_s: BJ_HAND_TTL_S },
    bet: BJ_BETS[1],
    hand: bjHand ? bjView(bjHand, 'player') : null,
  };
}

export function localBJDeal(bet, money) {
  if (money < bet) return { error: 'not_enough_money' };
  // Протухшую руку домен снимает с Redis и раздаёт новую, а не держит занятый ключ.
  bjRead();
  if (bjHand) return { error: 'hand_open' };

  const hand = {
    bet, shoe: bjFreshShoe(Math.floor(Math.random() * 52)),
    player: [], dealer: [], hole: '', dealtAt: Date.now(),
  };
  // Чередование «игрок, дилер, игрок, дилер»: последняя карта уходит рубашкой вверх.
  hand.player.push(bjDraw(hand));
  hand.dealer.push(bjDraw(hand));
  hand.player.push(bjDraw(hand));
  hand.hole = bjDraw(hand);

  const after = money - bet;
  if (bjTotal(hand.player) === 21) {
    bjReveal(hand);
    return bjSettle(hand, 'blackjack', after);
  }
  bjHand = hand;
  return { ...bjView(hand, 'player'), user: { money: after } };
}

export function localBJHit(money) {
  const error = bjRead();
  if (error) return { error };

  const hand = bjHand;
  const card = bjDraw(hand);
  if (!card) { bjHand = null; return { error: 'no_hand' }; }
  hand.player.push(card);

  const total = bjTotal(hand.player);
  if (total > 21) return bjSettle(hand, 'bust', money);
  if (total === 21 || hand.player.length >= BJ_MAX_PLAYER_CARDS) return bjDealerPlay(hand, money);
  return { ...bjView(hand, 'player'), user: { money } };
}

export function localBJStand(money) {
  const error = bjRead();
  return error ? { error } : bjDealerPlay(bjHand, money);
}

function bjDealerPlay(hand, money) {
  bjReveal(hand);
  while (bjTotal(hand.dealer) < BJ_DEALER_STANDS_ON) {
    const card = bjDraw(hand);
    if (!card) break;
    hand.dealer.push(card);
  }
  const player = bjTotal(hand.player);
  const dealer = bjTotal(hand.dealer);
  const result = dealer > 21 ? 'win' : dealer === player ? 'push' : player > dealer ? 'win' : 'lose';
  return bjSettle(hand, result, money);
}


// Зеркало MachineHitManager.register: серия из тех же ударов и одна выдача на неё —
// как UNIQUE(user_id, code) у ачивки. Счётчик офлайн живёт до перезагрузки страницы.
let machineHits = 0;
let machineHitPaid = false;

export function localMachineHit(money) {
  machineHits += 1;
  if (machineHits < MACHINE_HIT_STREAK.TARGET) {
    return { streak: machineHits, target: MACHINE_HIT_STREAK.TARGET, codes: [], user: { money } };
  }
  machineHits = 0;
  if (machineHitPaid) {
    return { streak: MACHINE_HIT_STREAK.TARGET, target: MACHINE_HIT_STREAK.TARGET, codes: [], user: { money } };
  }
  machineHitPaid = true;
  return {
    streak: MACHINE_HIT_STREAK.TARGET,
    target: MACHINE_HIT_STREAK.TARGET,
    codes: ['machine_hit_streak'],
    user: { money: money + MACHINE_HIT_STREAK.REWARD },
  };
}
