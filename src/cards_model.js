import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { applyLabel, ensureLabelFont, tileOffset } from './card_label.js';

const easeOut = (p) => 1 - Math.pow(1 - p, 3);
const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

// Разброс углов колоды: идеально совмещённая стопка читается пластиной, а «из руки» — колодой.
const jitter = (k) => Math.sin(k * 12.9898) * 0.05;

export async function createCardsStage({ cfg, renderer, modelUrl, dracoPath, tiles, bet = 0 }) {
  const draco = new DRACOLoader();
  draco.setDecoderPath(dracoPath || new URL('../assets/draco/', import.meta.url).href);
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  // Гарнитура грузится рядом с моделью: ждать её после glb значило бы добавить паузу к заходу за стол.
  const fontReady = ensureLabelFont(cfg.MODE);
  const gltf = await loader.loadAsync(modelUrl);
  await fontReady;
  draco.dispose();

  const proto = gltf.scene;
  if (!proto.getObjectByName(cfg.NODE_FACE)) throw new Error(`card.glb: нет узла лица ${cfg.NODE_FACE}`);
  if (!proto.getObjectByName(cfg.NODE_TEXT)) throw new Error(`card.glb: нет узла надписи ${cfg.NODE_TEXT}`);

  // Габарит мерится по модели целиком: ширина задаёт кадр, длина и толщина приходят из самой карты.
  proto.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(proto);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = cfg.WIDTH / size.x;
  const t = Math.max(size.z * scale, 0.0004);
  const anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 1;

  const group = new THREE.Group();
  group.name = 'DiceCards';

  // Материалы лица отдельные на карту: подсветка выбранной не должна трогать соседние.
  const faceMats = [];
  const backMats = [];
  const decalTexes = [];
  const decalMeshes = [];

  function buildCard(i, tile, { lit = true, label = null, value = null, mode = null, sizeMul = 1, glow = 0, shade = 1 } = {}) {
    const root = proto.clone(true);
    // Холсты этой карты: при смене номинала снимаются с GPU только они, не общая плитка атласа.
    let labelTexes = [];
    // Карта печаталась не вокруг нуля: без сноса центра переворот крутил бы её вокруг дальнего угла.
    root.position.sub(center);

    const decal = root.getObjectByName(cfg.NODE_TEXT);
    if (!lit) {
      // Колоде не нужен ни пульс, ни надпись: лицо остаётся общим материалом, декаль гаснет — под рубашкой она спорит с альфа-сортировкой.
      decal.visible = false;
      // Рубашка декора светит своим узором: вне пятна прожектора остались бы чёрные прямоугольники. Материал клонируется — рубашка колоды общая.
      const back = cfg.NODE_BACK ? root.getObjectByName(cfg.NODE_BACK) : null;
      if ((glow > 0 || shade < 1) && back) {
        const bm = back.material.clone();
        if (bm.map) bm.map.anisotropy = anisotropy;
        bm.emissive = new THREE.Color((cfg.DECOR && cfg.DECOR.GLOW_COLOR) || cfg.PULSE_COLOR);
        bm.emissiveMap = bm.map;
        bm.emissiveIntensity = glow;
        // Карты декора лежат вдали, где ни пятна прожектора, ни колоды: их рубашка обязана
        // уходить в тень вместе с горстком фишек. Снимается и краска, и свечение — иначе
        // узор рубашки остался бы светлым прямоугольником на затемнённой бумаге.
        if (shade < 1) {
          if (bm.color) bm.color.multiplyScalar(shade);
          bm.emissiveIntensity *= shade;
        }
        back.material = bm;
        backMats.push(bm);
      }
    } else {
      const face = root.getObjectByName(cfg.NODE_FACE);
      const fm = face.material.clone();
      if (fm.map) fm.map.anisotropy = anisotropy;
      fm.emissive = new THREE.Color(cfg.PULSE_COLOR);
      fm.emissiveMap = fm.map;
      fm.emissiveIntensity = 0;
      face.material = fm;
      faceMats.push(fm);

      const dm = decal.material.clone();
      // Карта режима несёт надпись холстом: печатного «Бесплатно» в атласе нет, перепечатывать модель ради двух карт не стали.
      if (label) {
        labelTexes = applyLabel(dm, label, value, cfg.MODE, anisotropy);
      } else {
        dm.map = decal.material.map.clone();
        dm.map.needsUpdate = true;
        dm.map.anisotropy = anisotropy;
        labelTexes = [dm.map];
      }
      for (const tex of labelTexes) decalTexes.push(tex);
      dm.transparent = true;
      dm.depthWrite = false;
      dm.side = THREE.FrontSide;
      decal.material = dm;
      decal.renderOrder = 1;
      // Развёртка декали уложена в нулевую плитку, поэтому вариант ставки — только смещение: повтор остаётся (1,1), иначе надпись уедет за свой квадрат.
      if (!label) {
        const [ox, oy] = tileOffset(tile);
        dm.map.offset.set(ox, oy);
      }
      if (label) decalMeshes.push(decal);
    }

    root.traverse((o) => {
      o.userData.cardIndex = i;
      if (mode) o.userData.cardMode = mode;
    });

    // В модели карта лежит в плоскости XY нормалью лица в +Z: обёртка держит укладку на стол отдельно от анимируемого разворота, иначе переворот крутил бы карту вокруг ребра.
    const flat = new THREE.Group();
    flat.rotation.x = -Math.PI / 2;
    flat.scale.setScalar(scale * (sizeMul || 1));
    flat.add(root);

    const card = new THREE.Group();
    card.add(flat);
    card.userData.labelTexes = labelTexes;
    return card;
  }

  const cards = tiles.map((tile, i) => {
    const card = buildCard(i, tile);
    card.name = `Card${i}`;
    group.add(card);
    return {
      i,
      card,
      pos: new THREE.Vector3(),
      yaw: 0,
      flip: 0,
      bob: 0,
      anim: null,
      // Сдвиг фазы по индексу: веер дышит волной, а не всеми картами разом.
      phase: i * 1.1,
    };
  });

  const deck = new THREE.Group();
  deck.name = 'DiceDeck';
  deck.position.set(cfg.DECK.POS[0], 0, cfg.DECK.POS[2]);
  deck.rotation.y = THREE.MathUtils.degToRad(cfg.DECK.YAW_DEG);
  const step = t * cfg.DECK.GAP;
  for (let k = 0; k < cfg.DECK.CARDS; k++) {
    const piece = buildCard(-1, 0, { lit: false });
    piece.rotation.x = Math.PI;
    piece.rotation.y = jitter(k);
    piece.position.y = t / 2 + k * step;
    deck.add(piece);
  }
  group.add(deck);

  // Карты режима участвуют в раздаче только на входе за стол: между раундами переключатель обязан оставаться на столе.
  const modeCfg = cfg.MODE;
  const modeScale = (modeCfg && modeCfg.SCALE) || 1;
  const modeCards = (modeCfg && modeCfg.ENABLED ? modeCfg.CARDS : []).map((def, i) => {
    const card = buildCard(-1, 0, { label: def, value: def.corner ? bet : null, mode: def.key, sizeMul: modeScale });
    card.name = `ModeCard_${def.key}`;
    group.add(card);
    return {
      key: def.key,
      def,
      i,
      card,
      pos: new THREE.Vector3(),
      yaw: 0,
      flip: 0,
      bob: 0,
      anim: null,
      // Стартовая поза = состояние «подарок доступен, режим не выбран»: без метки первый /gamba/state дёрнул бы карту на место.
      want: 'up:in',
      faceMat: faceMats[faceMats.length - 1],
      decal: decalMeshes[decalMeshes.length - 1],
      labelTexes: card.userData.labelTexes,
    };
  });

  // Лампа живёт внутри группы карт: доворот стола и гашение сцены забирают её вместе с картами, и под автоматом она не светит сквозь темноту.
  const lampCfg = modeCfg.LAMP;
  if (modeCards.length && lampCfg && lampCfg.ENABLED) {
    const lamp = new THREE.SpotLight(
      lampCfg.COLOR, lampCfg.INTENSITY, lampCfg.DISTANCE,
      THREE.MathUtils.degToRad(lampCfg.ANGLE_DEG), lampCfg.PENUMBRA, lampCfg.DECAY);
    lamp.position.set(lampCfg.POS[0], lampCfg.POS[1], lampCfg.POS[2]);
    // Мишень — отдельный узел в той же группе: без неё луч идёт в мировой ноль, а переключатель стоит у края стола.
    const aim = new THREE.Object3D();
    aim.position.set(lampCfg.TARGET[0], lampCfg.TARGET[1], lampCfg.TARGET[2]);
    group.add(aim);
    lamp.target = aim;
    group.add(lamp);
  }

  // Декор у дальнего края: раздача, сбор и тап их не затрагивают — рубашка той же модели, что на столе.
  const decorCfg = cfg.DECOR;
  if (decorCfg && decorCfg.ENABLED) {
    const decorShade = decorCfg.SHADE && decorCfg.SHADE.ENABLED ? decorCfg.SHADE.FACTOR : 1;
    decorCfg.POS.forEach((p, i) => {
      const piece = buildCard(-1, 0, { lit: false, sizeMul: decorCfg.SIZE, glow: decorCfg.GLOW, shade: decorShade });
      piece.name = `DecorCard_${i}`;
      piece.rotation.x = Math.PI;
      piece.rotation.y = THREE.MathUtils.degToRad(decorCfg.YAW_DEG[i]);
      piece.position.set(p[0], (t * decorCfg.SIZE) / 2, p[1]);
      group.add(piece);
    });
  }

  const pivot = new THREE.Vector3(...cfg.FAN.PIVOT);
  const deckPos = new THREE.Vector3(cfg.DECK.POS[0], t / 2 + cfg.DECK.CARDS * step, cfg.DECK.POS[2]);
  const deckYaw = THREE.MathUtils.degToRad(cfg.DECK.YAW_DEG);

  // Поза слота веера: карта стоит на дуге вокруг pivot и развёрнута вдоль неё — соседние не налезают углами.
  function slotPose(i, picked) {
    const n = cards.length;
    const mid = (n - 1) / 2;
    const ang = THREE.MathUtils.degToRad(cfg.FAN.ARC_DEG) * (i - mid) / Math.max(1, mid);
    const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang));
    // Выбор подаётся на стол (−z), а не к игроку: карта, уехавшая вдоль +z, тонула бы в нижнем крае кадра ровно в момент выбора.
    const pull = picked ? cfg.PULL * (cfg.PULL_FORWARD === false ? 1 : -1) : 0;
    const pos = pivot.clone().addScaledVector(dir, cfg.FAN.RADIUS + pull);
    pos.y = t / 2 + i * cfg.FAN.STACK_LIFT + (picked ? cfg.PULL_LIFT : 0);
    // Разворот — долей TILT дуги, а не самим углом: радиальная карта подставляла бы соседям дальний кончик, где дуга короче ширины, — кончики трутся.
    const yaw = ang * (cfg.FAN.TILT === undefined ? 1 : cfg.FAN.TILT);
    return { pos, yaw, flip: 0 };
  }

  // Поза карты режима: у своего угла стола, выбранный режим подаётся на стол и приподнимается — вниз тянуть нельзя, там край кадра.
  function modePose(c, picked) {
    const [x, z] = modeCfg.POS[c.i];
    const yaw = THREE.MathUtils.degToRad(modeCfg.YAW_DEG[c.i]);
    const pos = new THREE.Vector3(x, (t * modeScale) / 2 + c.i * 0.0004, z);
    if (picked) {
      // Направление выезда задано отдельно от поворота: вдоль своей оси подарок наезжал бы на надпись ставки.
      const [dx, dz] = modeCfg.PULL_DIR[c.i];
      const pull = modeCfg.PULL[c.i];
      pos.x += dx * pull;
      pos.z += dz * pull;
      pos.y += modeCfg.PULL_LIFT[c.i];
    }
    return { pos, yaw, flip: 0 };
  }

  function moveTo(c, to, dur, { arc = 0, delay = 0, ease = easeOut, cue = '' } = {}) {
    c.anim = {
      t: -delay,
      dur: Math.max(1e-3, dur),
      from: { pos: c.pos.clone(), yaw: c.yaw, flip: c.flip },
      to,
      arc,
      ease,
      cue,
      sounded: false,
    };
  }

  let picked = -1;
  let hint = false;
  let deadline = 0;

  // Карта принимает цель шага, не пролетев её: так колода забирает карты на входе за стол, где стола ещё не касались.
  function snapList(list) {
    for (const c of list) {
      if (!c.anim) continue;
      c.pos.copy(c.anim.to.pos);
      c.yaw = c.anim.to.yaw;
      c.flip = c.anim.to.flip;
      c.bob = 0;
      c.anim = null;
    }
  }

  function snapNow() {
    snapList(cards);
    write();
  }

  // Все анимации одного шага заканчиваются разом (ступенька задана задержкой), поэтому ожидание — это «ни одна карта ещё не доехала».
  function isBusy() {
    return cards.some((c) => c.anim);
  }

  let onSettled = null;
  let onCue = null;
  // Голос считается на кадр: две карты, легшие в один кадр, — первый и второй удар, а не две разные карты.
  let cueVoices = {};

  function waitSettled(ms) {
    if (!isBusy()) return Promise.resolve();
    deadline = performance.now() + ms;
    return new Promise((res) => { onSettled = res; });
  }

  // Раздача: карты по одной выходят из-под колоды, переворачиваясь в полёте. modeDeal поднимает и карты переключателя — на входе выкладываются оба стола.
  function deal({ keep = -1, modeDeal = false } = {}) {
    cards.forEach((c, i) => {
      c.pos.copy(deckPos);
      c.yaw = deckYaw;
      c.flip = 1;
      c.bob = 0;
      const to = slotPose(i, i === keep);
      moveTo(c, to, cfg.DEAL_TIME_S, {
        arc: cfg.DEAL_ARC,
        delay: i * cfg.DEAL_STAGGER_S,
        ease: easeInOut,
        cue: 'deal',
      });
    });
    const modeOn = modeDeal && modeCfg.DEAL_ENABLED && modeCards.length;
    if (modeOn) {
      modeCards.forEach((c, i) => {
        c.pos.copy(deckPos);
        c.yaw = deckYaw;
        c.flip = 1;
        c.bob = 0;
        const usable = c.key !== 'free' || modeFreeOk;
        const chosen = usable && c.key === modePick;
        const to = modePose(c, chosen);
        if (!usable) to.flip = 1;
        c.want = `${usable ? 'up' : 'down'}:${chosen ? 'out' : 'in'}`;
        moveTo(c, to, cfg.DEAL_TIME_S, {
          arc: cfg.DEAL_ARC,
          delay: (cards.length + i) * cfg.DEAL_STAGGER_S,
          ease: easeInOut,
          cue: 'deal',
        });
      });
    }
    picked = keep;
    hint = keep < 0;
    const n = cards.length + (modeOn ? modeCards.length : 0);
    return waitSettled((cfg.DEAL_TIME_S + cfg.DEAL_STAGGER_S * n + 1) * 1000);
  }

  // Пустая строка кью — движение без звука: этим выключается DICE_CARDS.PICK_SOUND.
  const pickCue = !cfg.PICK_SOUND || cfg.PICK_SOUND.ENABLED === false ? '' : (cfg.PICK_SOUND.CUE || 'flip');

  // Выбор: выбранная выезжает, прежняя возвращается в строй. Мгновенно по цели, плавно по
  // движению — иначе колода «дёргается». Оба движения звучат тем же переворотом, что и
  // выбор режима: без кью карта уезжала бы молча, и выбор читался бы только по свету.
  function select(i) {
    if (i === picked || i < 0 || i >= cards.length) return Promise.resolve();
    const prev = picked;
    picked = i;
    hint = false;
    if (prev >= 0 && cards[prev]) moveTo(cards[prev], slotPose(prev, false), cfg.FLIP_TIME_S, { ease: easeInOut, cue: pickCue });
    moveTo(cards[i], slotPose(i, true), cfg.FLIP_TIME_S, { arc: 0.008, ease: easeOut, cue: pickCue });
    return waitSettled(1500);
  }

  // Невыбранные ложатся рубашкой вверх; выбранная остаётся лицом — игрок видит, на что поставил.
  function flipUnselected() {
    cards.forEach((c, i) => {
      if (i === picked) return;
      moveTo(c, { ...slotPose(i, false), flip: 1 }, cfg.FLIP_TIME_S, { ease: easeInOut, cue: 'flip' });
    });
    return waitSettled(1500);
  }

  // Сбор в колоду. modeDeal укладывает и переключатель — это выход со стола; между раундами переключатель остаётся на столе. instant кладёт без полёта, когда стола уже не видно.
  function collect({ modeDeal = false, instant = false } = {}) {
    cards.forEach((c, i) => {
      const to = {
        pos: deckPos.clone().add(new THREE.Vector3(0, (cards.length - 1 - i) * step, 0)),
        yaw: deckYaw,
        flip: 1,
      };
      moveTo(c, to, cfg.COLLECT_TIME_S, { arc: 0.02, delay: i * cfg.COLLECT_STAGGER_S, ease: easeInOut });
    });
    const modeOn = modeDeal && modeCfg.DEAL_ENABLED && modeCards.length;
    if (modeOn) {
      modeCards.forEach((c, i) => {
        const to = {
          pos: deckPos.clone().add(new THREE.Vector3(0, (cards.length + modeCards.length - 1 - i) * step, 0)),
          yaw: deckYaw,
          flip: 1,
        };
        moveTo(c, to, cfg.COLLECT_TIME_S, { arc: 0.02, delay: (cards.length + i) * cfg.COLLECT_STAGGER_S, ease: easeInOut });
      });
    }
    picked = -1;
    const n = cards.length + (modeOn ? modeCards.length : 0);
    if (instant) {
      snapList(cards);
      if (modeOn) snapList(modeCards);
      write();
      return Promise.resolve();
    }
    return waitSettled((cfg.COLLECT_TIME_S + cfg.COLLECT_STAGGER_S * n + 1) * 1000);
  }

  // Состояние переключателя из игры. Израсходованная бесплатная карта уходит рубашкой вверх — тем же движением, что невыбранные ставки, поэтому «сыграно» читается без подписей, и выбор переезжает на ставку.
  let cornerValue = bet;
  let modePick = null;
  let modeFreeOk = true;

  function setModeState({ mode = null, freeAvailable = null, betValue = null } = {}) {
    if (!modeCards.length) return;
    if (betValue !== null && betValue !== cornerValue) {
      // Номинал держит бэкенд: при отличии от подписи надпись перерисовывается вместе с маской свечения, иначе старая цифра осталась бы светиться под новой.
      cornerValue = betValue;
      for (const c of modeCards) {
        if (!c.def.corner) continue;
        const stale = c.labelTexes;
        c.labelTexes = applyLabel(c.decal.material, c.def, cornerValue, modeCfg, anisotropy);
        for (const tex of c.labelTexes) decalTexes.push(tex);
        for (const tex of stale) tex.dispose();
      }
    }
    if (freeAvailable !== null) modeFreeOk = freeAvailable;
    if (mode) modePick = mode;
    for (const c of modeCards) {
      const usable = c.key !== 'free' || modeFreeOk;
      const chosen = usable && c.key === modePick;
      const want = `${usable ? 'up' : 'down'}:${chosen ? 'out' : 'in'}`;
      if (c.want === want) continue;
      c.want = want;
      const to = modePose(c, chosen);
      if (!usable) to.flip = 1;
      moveTo(c, to, modeCfg.FLIP_TIME_S, { ease: easeInOut, cue: 'flip' });
    }
  }

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  function place(c) {
    euler.set(Math.PI * c.flip, c.yaw, 0);
    c.card.quaternion.setFromEuler(euler);
    c.card.position.set(c.pos.x, c.pos.y + c.bob, c.pos.z);
  }

  function write() {
    for (const c of cards) place(c);
    for (const c of modeCards) place(c);
  }

  // До первого кадра карты лежат в колоде (ноль группы — дальний край стола): иначе на входе висели бы на сукне, а вход показывал бы слёт в колоду.
  collect({ modeDeal: true, instant: true });

  // Один шаг анимации — общий для веера и переключателя. Зазор delay держит карту на месте, но анимация уже живая: иначе ожидание показалось бы завершённым.
  function advance(c, dt) {
    if (!c.anim) return false;
    c.anim.t += dt;
    if (c.anim.t < 0) return true;
    // Щелчок уходит на SOUND_SNAP_S раньше конца — на ту величину, на какой он сидит внутри записи, чтобы удар совпал с кадром посадки. Проверка до обрыва: шаг, влезший в один кадр, тоже обязан быть услышан.
    const a = c.anim;
    if (a.cue && !a.sounded && a.t >= a.dur - (cfg.SOUND_SNAP_S || 0)) {
      a.sounded = true;
      if (onCue) {
        const voice = cueVoices[a.cue] || 0;
        cueVoices[a.cue] = voice + 1;
        onCue(a.cue, voice);
      }
    }
    const p = Math.min(1, c.anim.t / c.anim.dur);
    const e = c.anim.ease(p);
    c.pos.lerpVectors(c.anim.from.pos, c.anim.to.pos, e);
    c.yaw = c.anim.from.yaw + (c.anim.to.yaw - c.anim.from.yaw) * e;
    c.flip = c.anim.from.flip + (c.anim.to.flip - c.anim.from.flip) * e;
    c.bob = c.anim.arc * Math.sin(Math.PI * p);
    if (p >= 1) {
      c.anim = null;
      c.bob = 0;
    }
    return true;
  }

  // Активность из сцены: вне режима костей карта затемняется со сценой, но её собственное свечение глушим тут.
  function update(dt, nowMs, active = true) {
    let dirty = false;
    cueVoices = {};
    for (const c of cards) {
      if (advance(c, dt)) dirty = true;
    }
    for (const c of modeCards) {
      if (advance(c, dt)) dirty = true;
    }

    // Подсказка до выбора: пульс по часам сцены, а не по кадрам — на разном лаге он одинаков.
    const glow = active && hint && !isBusy();
    const s = (2 * Math.PI / cfg.PULSE_PERIOD_S) * (nowMs / 1000);
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      const k = glow ? 0.5 + 0.5 * Math.sin(s + c.phase) : 0;
      if (!c.anim) {
        const want = glow ? cfg.PULSE_BOB * k : 0;
        if (c.bob !== want) { c.bob = want; dirty = true; }
      }
      // Выбранная горит ровно: её подсветка — отметка ставки, не приглашение. Собственный свет держит лицо тёплым вне конуса прожектора; рубашка перевёрнутой карты гаснет — «сыграно» не должно светиться из-под стола.
      const base = c.flip < 0.5 ? cfg.GLOW_BASE : 0;
      const lit = !active
        ? 0
        : base + (i === picked ? cfg.GLOW_PICK : cfg.PULSE_AMPLITUDE * k);
      const m = faceMats[i];
      if (m.emissiveIntensity !== lit) { m.emissiveIntensity = lit; dirty = true; }
    }

    // Переключатель не дышит: он либо выбран, либо нет. Лёгшая рубашкой вверх гаснет — тёмная рубашка и без света говорит «сыграно».
    for (const c of modeCards) {
      const usable = c.key !== 'free' || modeFreeOk;
      // Выбранная горит ярче соседней: без разницы в свете выбор читался бы только по сдвигу.
      const lit = !active
        ? 0
        : (usable && c.flip < 0.5 ? cfg.GLOW_BASE : 0)
        + (usable && c.key === modePick ? modeCfg.GLOW_PICK : 0);
      if (c.faceMat.emissiveIntensity !== lit) { c.faceMat.emissiveIntensity = lit; dirty = true; }
      // Золото номинала держит тот же закон, что подсветка лица: вне режима костей и под рубашкой гаснет, иначе цифра светилась бы из-под стола.
      const dm = c.decal.material;
      const gold = active && c.def.corner && c.flip < 0.5 ? modeCfg.COIN_GLOW : 0;
      if (dm.emissiveIntensity !== gold) { dm.emissiveIntensity = gold; dirty = true; }
    }

    // Кадр после снятия подсветки тоже должен дойти до сцены: иначе карта осталась бы приподнятой на полпути последнего вздоха.
    if (dirty) write();

    if (onSettled && (!isBusy() || (deadline && nowMs >= deadline))) {
      if (deadline && isBusy()) snapNow();
      deadline = 0;
      const res = onSettled;
      onSettled = null;
      res();
    }
  }

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  // Карты уезжают на слой лотка со сценой костей: без enableAll луч слоя 0 не видит ни одной сетки.
  ray.layers.enableAll();

  // Тап идёт по всем сеткам карты (лицо, рубашка, декаль): промах по тонкой грани не съедает нажатие.
  function firstHit(clientX, clientY, camera, canvas, groups) {
    if (!camera || !canvas || isBusy()) return null;
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    ndc.set(((clientX - box.left) / box.width) * 2 - 1, -(((clientY - box.top) / box.height) * 2 - 1));
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(groups, true);
    return hits.length ? hits[0].object : null;
  }

  function pick(clientX, clientY, camera, canvas) {
    const hit = firstHit(clientX, clientY, camera, canvas, cards.map((c) => c.card));
    const i = hit?.userData.cardIndex;
    return i === undefined ? -1 : i;
  }

  // Карта режима ищется раньше ставки: она ближе к взгляду и наполовину за кадром — тап по её видимому краю не должен теряться в веере.
  function pickMode(clientX, clientY, camera, canvas) {
    const hit = firstHit(clientX, clientY, camera, canvas, modeCards.map((c) => c.card));
    return hit?.userData.cardMode || null;
  }

  return {
    group,
    deck,
    cards: cards.map((c) => c.card),
    deal,
    select,
    flipUnselected,
    collect,
    update,
    pick,
    pickMode,
    setModeState,
    setOnCue(fn) { onCue = typeof fn === 'function' ? fn : null; },
    isBusy,
    pickedIndex: () => picked,
    hasPick: () => picked >= 0,
    dispose() {
      // Сетка и исходные текстуры у клонов общие: освобождаются с шаблона один раз, иначе dispose первой карты забрал бы геометрию остальных.
      proto.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const m of [].concat(o.material)) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      });
      for (const m of faceMats) m.dispose();
      for (const m of backMats) m.dispose();
      for (const tex of decalTexes) tex.dispose();
    },
  };
}
