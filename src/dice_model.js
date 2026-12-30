import * as THREE from 'three';
import { createDicePhysics, newDieState } from './dice_physics.js';
import { buildTable } from './table_model.js';
import { createGltfLoader, loadTextureBytes } from './loader.js';

export const TUNE = {
  DICE_GRAVITY: 2.4,
  DICE_RESTITUTION: 0.34,
  DICE_FRICTION: 0.66,
  DICE_ROLL_FRICTION: 4.5,
  DICE_TOSS_HEIGHT: 0.16,
  DICE_TOSS_UP: 0.42,
  DICE_TOSS_SIDE: 0.16,
  DICE_SPIN_SPEED: 16,
  DICE_SECOND_DELAY: 0.12,
  DICE_SETTLE_SPEED: 0.03,
  DICE_SETTLE_SPIN: 1.6,
  DICE_SETTLE_FRAMES: 10,
  DICE_SETTLE_SNAP_TIME: 0.16,
  DICE_PAIR_GAP: 0.05,
  DICE_PHYSICS: {
    ENABLED: true, INERTIA: 0.6667, CONTACT_EPS: 0.02, BOUNCE_MIN_SPEED: 0.12, BOUNCE: 0.42,
    FRICTION: 0.72, CONTACT_SPIN_DAMP: 4.2, AIR_SPIN_DAMP: 0.25, FLAT_DOT: 0.9877,
    REST_SPEED: 0.012, REST_SPIN: 0.25, MAX_SETTLE_S: 2.2, DIE_TRIES: 60, PAIR_TRIES: 4,
    PAIR_BOUNCE: 0.24, PAIR_BOUNCE_MIN: 0.10, PAIR_FRICTION: 0.55, PAIR_SLOP: 0.03, PAIR_CORRECTION: 1.0,
    LANES: [-0.052, 0.052], LANE_JITTER: 0.014,
  },
  DICE_REDROP: {
    ENABLED: true, HEIGHT: 0.46, HEIGHT_JITTER: 0.1, DOWN_SPEED: 1.05,
    SIDE_SPEED: 0.12, SPREAD: 0.02, SPIN: 6, SECOND_DELAY_S: 0.1, PHYSICAL: true, DEADLINE_S: 2.6,
  },
  // Тряска в руке: нажатие поднимает кости над сукном и мелкой дрожью мешает их,
  // пока живёт запрос к серверу. Две частоты на кость разнесены, иначе пара
  // дрожит как одна плитка. MIN_MS — полный срок жеста: меньше секунды кости в
  // руке читаются как сбой картинки, а не как задержка ответа, так что бросок
  // ждут, только если сервер ответил быстрее.
  DICE_STIR: {
    ENABLED: true, HOVER: 0.06, RISE_S: 0.12, BOB: 0.008,
    JITTER: 0.011, WOBBLE: 0.34, FREQ_BOB: 9, FREQ_SHAKE: 34, MIN_MS: 1000,
  },
  DICE_FACE_VALUE: { 'x+': 2, 'x-': 5, 'y+': 6, 'y-': 1, 'z+': 3, 'z-': 4 },
  DICE_ALT: { ENABLED: false, URL: '', INDEX: 1 },
  DICE_TRAY: { inner: [0.27, 0.27] },
  DICE_TABLE_FIT: { scale: 1.6, top: 0.525, offset: [0, 0, 0], fitCutY: 0 },
  DICE_TABLE_FELT: { ENABLED: true, NODE: 'RedDisc', OVERHANG: 0.60, SPREAD: 1 },
  DICE_FELT_SHADE: { ENABLED: true, FAR: 0.15, NEAR: 1.0, GAMMA: 1.5, FROM: 0, TO: 0.30 },
  DICE_TABLE_ENV_INTENSITY: 0.12,
  DICE_TABLE_BAG_DIM: 0.25,
  DICE_TABLE_BAG_NODES: ['BagInner', 'BagOuter'],
  // Подсветка силуэтов — часть карточного выбора ставки из DICE_CARDS, а не настройка броска.
  DICE_HINT_ENABLED: true,
  DICE_HINT_SCALE: 1.06,
  DICE_HINT_COLOR: '#ffd166',
  DICE_HINT_PERIOD_S: 1.2,
  DICE_HINT_AMPLITUDE: 0.84,

  MAX_STEP: 0.05,
  SUB_STEP: 1 / 120,
  // Страховка по часам: при вставшем цикле отрисовки кости ставятся на серверные грани мгновенно. Честная посадка укладывается в MAX_SETTLE_S с задержкой второй кости.
  TOSS_DEADLINE_S: 6,
};

const FACE_AXES = {
  'x+': [1, 0, 0], 'x-': [-1, 0, 0],
  'y+': [0, 1, 0], 'y-': [0, -1, 0],
  'z+': [0, 0, 1], 'z-': [0, 0, -1],
};

const rand = (a, b) => a + Math.random() * (b - a);

// Минимальный поворот нормали грани в +Y, поверх — рыскание yaw, чтобы пара костей не стояла близнецами.
function faceUpQuat(faceValue, yaw, map) {
  const key = Object.keys(map).find((k) => map[k] === faceValue);
  const n = new THREE.Vector3(...FACE_AXES[key]);
  const q = new THREE.Quaternion().setFromUnitVectors(n, new THREE.Vector3(0, 1, 0));
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(q);
}

export async function createDiceStage({ modelUrl, tableUrl, tune = {} }) {
  const cfg = { ...TUNE, ...tune };
  const faceValue = cfg.DICE_FACE_VALUE;
  const valueAxis = {};
  for (const [key, value] of Object.entries(faceValue)) valueAxis[value] = new THREE.Vector3(...FACE_AXES[key]);

  const loader = createGltfLoader();
  const gltf = await loader.loadAsync(modelUrl);
  const tableGltf = tableUrl ? await loader.loadAsync(tableUrl) : null;

  let proto = null;
  gltf.scene.traverse((o) => { if (o.isMesh && !proto) proto = o; });
  if (!proto) throw new Error('dice.glb: не найдена сетка кубика');
  proto.geometry.computeBoundingBox();
  const bb = proto.geometry.boundingBox;
  const half = (bb.max.x - bb.min.x) / 2;

  // Чёрная версия — то же тело, альбедо из другой текстуры. Флаги снимаются с исходной: glTF без flipY и в sRGB, иначе грани встанут вверх ногами или цвет уйдёт в линейный.
  const alt = cfg.DICE_ALT || {};
  let altMaterial = null;
  if (alt.ENABLED && alt.URL) {
    const tex = await loadTextureBytes(alt.URL);
    const base = proto.material.map;
    if (base) {
      tex.colorSpace = base.colorSpace;
      tex.flipY = base.flipY;
      tex.wrapS = base.wrapS;
      tex.wrapT = base.wrapT;
      tex.anisotropy = base.anisotropy;
    }
    altMaterial = proto.material.clone();
    altMaterial.map = tex;
  }

  const group = new THREE.Group();
  group.name = 'DiceStage';

  const tray = cfg.DICE_TRAY;
  const hx = tray.inner[0] / 2;
  const hz = tray.inner[1] / 2;
  // Начало поля броска: по нему же ставятся кости в покое и в бесфизичном броске, иначе пара легла бы в центр диска, а подбор — в сдвинутую половину.
  const cx = (tray.center && tray.center[0]) || 0;
  const cz = (tray.center && tray.center[1]) || 0;

  const fitObjects = [];

  // Стол — своя группа: масштаб и посадка по высоте считаются от верха диска, площадка обязана лечь ровно в плоскость пола, на которую садятся кости.
  let table = null;
  if (tableGltf) {
    const fit = cfg.DICE_TABLE_FIT;
    table = buildTable({
      source: tableGltf.scene,
      name: 'DiceTable',
      cfg: {
        scale: fit.scale, top: fit.top, offset: fit.offset,
        envIntensity: cfg.DICE_TABLE_ENV_INTENSITY,
        bagDim: cfg.DICE_TABLE_BAG_DIM, bagNodes: cfg.DICE_TABLE_BAG_NODES,
        felt: cfg.DICE_TABLE_FELT,
        feltShade: cfg.DICE_FELT_SHADE,
      },
      group, fitObjects,
    });
  }

  const dice = [0, 1].map((i) => {
    const mesh = new THREE.Mesh(proto.geometry, (altMaterial && i === alt.INDEX) ? altMaterial : proto.material);
    group.add(mesh);
    return mesh;
  });

  // Подсказка «брось сюда»: оболочка из той же сетки, рисует только задние грани — передняя половина закрыта кубиком и отсекается по глубине. Аддитивное смешивание делает контур свечением, а не обводкой.
  const hintMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(cfg.DICE_HINT_COLOR),
    transparent: true,
    opacity: 0,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shells = dice.map(() => {
    const shell = new THREE.Mesh(proto.geometry, hintMat);
    shell.scale.setScalar(cfg.DICE_HINT_SCALE);
    shell.visible = false;
    group.add(shell);
    return shell;
  });
  let hintOn = false;

  const state = dice.map(() => newDieState());

  // Поза покоя, из которой кость уходит в руку: stir пишет поверх неё смещениями,
  // а stopStir возвращает кость ровно туда, где её застал запрос.
  let stirring = false;
  let stirStart = 0;
  const stirBase = state.map(() => ({ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), phase: 0 }));
  const stirEuler = new THREE.Euler();
  const stirQuat = new THREE.Quaternion();

  // Подбор броска и живой показ идут одним шагом: показанное совпадает с посчитанным шаг в шаг.
  const phys = createDicePhysics({ half, tray, cfg, valueAxis });

  const write = () => {
    state.forEach((s, i) => {
      dice[i].position.copy(s.pos);
      dice[i].quaternion.copy(s.quat);
    });
  };

  function restPose() {
    stirring = false;
    const poses = [[5, -0.08, 0.05, 0.5], [2, 0.09, -0.05, -0.8]];
    state.forEach((s, i) => {
      const [value, x, z, yaw] = poses[i];
      s.pos.set(cx + x, half, cz + z);
      s.quat.copy(faceUpQuat(value, yaw, faceValue));
      s.vel.set(0, 0, 0);
      s.omega.set(0, 0, 0);
      s.snap = null;
      s.settled = true;
      s.settleFrames = 0;
      s.contact = false;
      dice[i].visible = true;
    });
    write();
  }
  restPose();

  let busy = false;
  let onFinish = null;
  let deadline = 0;
  // Кому сообщить о первом касании сукна: стук обязан прийтись на касание, а не на бросок.
  let onLand = null;

  // Тряска — кинематика, а не физика: кости летят по синусам вокруг позы покоя,
  // тело ни с чем не сталкивается и в подбор броска не входит. Физика начнётся
  // позже, с toss, от стартовых условий найденного броска — как будто тряски не было.
  function stir() {
    if (!cfg.DICE_STIR.ENABLED || busy || stirring) return;
    stirring = true;
    stirStart = performance.now();
    state.forEach((s, i) => {
      stirBase[i].pos.copy(s.pos);
      stirBase[i].quat.copy(s.quat);
      stirBase[i].phase = rand(0, Math.PI * 2);
    });
  }

  function stopStir() {
    if (!stirring) return;
    stirring = false;
    state.forEach((s, i) => {
      s.pos.copy(stirBase[i].pos);
      s.quat.copy(stirBase[i].quat);
    });
    write();
  }

  // Сколько ещё держать кости в руке, чтобы жест прочитался: бросок ждут,
  // только если сервер ответил быстрее MIN_MS.
  function stirHoldMs() {
    if (!stirring) return 0;
    return Math.max(0, cfg.DICE_STIR.MIN_MS - (performance.now() - stirStart));
  }

  function stirFrame(nowMs) {
    const k = cfg.DICE_STIR;
    const t = (nowMs - stirStart) / 1000;
    // Подъём с плавным выходом: тряска набирает силу по мере отрыва от сукна.
    const u = Math.min(1, t / k.RISE_S);
    const ramp = u * u * (3 - 2 * u);
    state.forEach((s, i) => {
      const base = stirBase[i];
      const f = 1 + i * 0.17;
      const p = base.phase;
      s.pos.set(
        base.pos.x + k.JITTER * ramp * Math.sin(t * k.FREQ_SHAKE * f + p),
        base.pos.y + k.HOVER * ramp + k.BOB * ramp * Math.sin(t * k.FREQ_BOB * f + p * 1.3),
        base.pos.z + k.JITTER * ramp * Math.sin(t * k.FREQ_SHAKE * 0.79 * f + p * 2.1));
      stirEuler.set(
        k.WOBBLE * ramp * Math.sin(t * k.FREQ_SHAKE * 0.63 * f + p),
        0,
        k.WOBBLE * ramp * Math.sin(t * k.FREQ_SHAKE * 0.47 * f + p * 1.7));
      s.quat.copy(base.quat).multiply(stirQuat.setFromEuler(stirEuler));
    });
    write();
  }

  const finish = () => {
    if (!busy) return;
    busy = false;
    deadline = 0;
    const cb = onFinish;
    onFinish = null;
    cb && cb();
  };

  // Мгновенная посадка по серверным граням — путь спасения, когда кадры не идут.
  function forceSettle() {
    state.forEach((s, i) => {
      const yaw = Math.atan2(s.quat.x, s.quat.w) * 2;
      if (!ordered) s.want = topValue(i);
      s.quat.copy(faceUpQuat(s.want, yaw, faceValue));
      s.pos.set(s.pos.x, half, s.pos.z);
      s.vel.set(0, 0, 0);
      s.omega.set(0, 0, 0);
      s.snap = null;
      s.settled = true;
      s.settleFrames = 0;
      s.contact = false;
      dice[i].visible = true;
    });
    write();
    finish();
  }

  // Посадка текущего броска: true — кости легли телом, false — доводкой. Флаг держится на весь полёт: подшаги способов не смешиваются, иначе живой прогон разойдётся с холостым подбором.
  let physical = false;
  // Страховка по часам доводит до серверной грани. Когда грань не заказывалась (новые кости),
  // берётся та, что смотрит вверх сейчас, — иначе доводка развернула бы кость на случайное значение.
  let ordered = true;
  let acc = 0;
  let landing = { physical: false, tries: 0, pairTries: 0, ms: 0 };

  function toss(values) {
    if (busy) return Promise.reject(new Error('toss(): кости ещё в воздухе'));
    // Бросок забирает кости из руки: тряска гаснет в тот же кадр, продолжение — полёт.
    stirring = false;
    busy = true;
    // Результат задаётся выбором броска: начальные условия перебираются вхолостую, пока честная физика сама не уложит кости на серверные грани; не хватило переборов (или физика выключена) — показ уходит на доводку.
    const t0 = performance.now();
    const found = cfg.DICE_PHYSICS.ENABLED ? phys.searchThrow(values) : null;
    landing = {
      physical: !!found,
      tries: found ? found.tries : 0,
      pairTries: found ? found.pairTries : 0,
      ms: performance.now() - t0,
    };
    physical = !!found;
    ordered = true;
    acc = 0;
    state.forEach((s, i) => {
      const seed = physical ? found.states[i] : null;
      s.want = values[i] ?? 1;
      s.delay = i * cfg.DICE_SECOND_DELAY;
      s.settled = false;
      s.settleFrames = 0;
      s.snap = null;
      s.contact = false;
      s.touched = false;
      if (seed) {
        s.pos.copy(seed.pos);
        s.quat.copy(seed.quat);
        s.vel.copy(seed.vel);
        s.omega.copy(seed.omega);
      } else {
        s.quat.setFromEuler(new THREE.Euler(rand(0, 3), rand(0, 3), rand(0, 3)));
        s.pos.set(cx + rand(-0.05, 0.05), cfg.DICE_TOSS_HEIGHT + i * 0.04, cz + rand(-0.04, 0.04));
        s.vel.set(rand(-1, 1) * cfg.DICE_TOSS_SIDE * 0.5, cfg.DICE_TOSS_UP * rand(0.85, 1.15), rand(-1, 1) * cfg.DICE_TOSS_SIDE * 0.5);
        const axis = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
        s.omega.copy(axis).multiplyScalar(cfg.DICE_SPIN_SPEED * rand(0.7, 1.3));
      }
      dice[i].visible = s.delay <= 0;
    });
    write();

    deadline = performance.now() + cfg.TOSS_DEADLINE_S * 1000;
    return new Promise((res) => { onFinish = () => res(values); });
  }

  // Новые кости приходят падением, а не включением: то же честное тело, тот же шаг и то же
  // касание сукна (стук ведётся по contact), только старт за верхней кромкой кадра и скорость
  // вниз. Подбор начальных условий и доводка не нужны: сервер для новых костей грани не
  // заказывал — кость ложится той стороной, какой коснулась войлока, и доворачивается моментом.
  function dropIn() {
    if (busy) return Promise.reject(new Error('dropIn(): кости ещё в воздухе'));
    const r = cfg.DICE_REDROP;
    stirring = false;
    busy = true;
    physical = r.PHYSICAL && cfg.DICE_PHYSICS.ENABLED;
    ordered = false;
    acc = 0;
    const lanes = cfg.DICE_PHYSICS.LANES;
    state.forEach((s, i) => {
      s.delay = i * r.SECOND_DELAY_S;
      s.settled = false;
      s.settleFrames = 0;
      s.snap = null;
      s.contact = false;
      s.touched = false;
      s.quat.setFromEuler(new THREE.Euler(rand(0, 3), rand(0, 3), rand(0, 3)));
      s.want = topValue(i);
      s.pos.set(
        cx + lanes[i] + rand(-r.SPREAD, r.SPREAD),
        half + r.HEIGHT + Math.random() * r.HEIGHT_JITTER,
        cz + rand(-r.SPREAD, r.SPREAD));
      s.vel.set(rand(-1, 1) * r.SIDE_SPEED, -r.DOWN_SPEED, rand(-1, 1) * r.SIDE_SPEED);
      const axis = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
      s.omega.copy(axis).multiplyScalar(r.SPIN * rand(0.7, 1.3));
      dice[i].visible = s.delay <= 0;
    });
    write();
    deadline = performance.now() + r.DEADLINE_S * 1000;
    // Верхняя грань читается после покоя: заказанного значения у падения нет.
    return new Promise((res) => { onFinish = () => res(state.map((s, i) => topValue(i))); });
  }

  const up = new THREE.Vector3();
  const dq = new THREE.Quaternion();

  // Запасной путь посадки для выключенной физики и неподобранного броска: пол ставит точку на сукно, доводка доворачивает до серверной грани.
  function stepDie(s, h, i) {
    if (s.delay > 0) {
      s.delay -= h;
      if (s.delay <= 0) dice[i].visible = true;
      return;
    }
    if (s.snap) {
      s.snap.t += h;
      const p = Math.min(1, s.snap.t / cfg.DICE_SETTLE_SNAP_TIME);
      const e = 1 - Math.pow(1 - p, 3);
      s.quat.slerpQuaternions(s.snap.from, s.snap.to, e);
      s.pos.y = half + (s.snap.dropY - half) * (1 - e);
      if (p >= 1) {
        s.quat.copy(s.snap.to);
        s.snap = null;
        s.settled = true;
        s.pos.y = half;
        s.vel.set(0, 0, 0);
        s.omega.set(0, 0, 0);
      }
      return;
    }

    s.vel.y -= cfg.DICE_GRAVITY * h;
    s.pos.addScaledVector(s.vel, h);

    dq.set(s.omega.x, s.omega.y, s.omega.z, 0).multiply(s.quat);
    s.quat.set(
      s.quat.x + 0.5 * h * dq.x,
      s.quat.y + 0.5 * h * dq.y,
      s.quat.z + 0.5 * h * dq.z,
      s.quat.w + 0.5 * h * dq.w).normalize();

    const onFloor = s.pos.y <= half + 1e-4;
    // Флаг касания общий с честной физикой: посадка слушается по нему, оба способа падения оставляют кость «лежащей» одинаково.
    s.contact = onFloor;
    if (s.pos.y < half && s.vel.y < 0) {
      s.pos.y = half;
      s.vel.y = -s.vel.y * cfg.DICE_RESTITUTION;
      s.vel.x *= cfg.DICE_FRICTION;
      s.vel.z *= cfg.DICE_FRICTION;
      s.omega.multiplyScalar(0.55);
      if (s.vel.y < 0.04) s.vel.y = 0;
    }

    const limX = hx - half;
    const limZ = hz - half;
    if (s.pos.x > limX) { s.pos.x = limX; s.vel.x = -Math.abs(s.vel.x) * 0.45; s.omega.multiplyScalar(0.7); }
    else if (s.pos.x < -limX) { s.pos.x = -limX; s.vel.x = Math.abs(s.vel.x) * 0.45; s.omega.multiplyScalar(0.7); }
    if (s.pos.z > limZ) { s.pos.z = limZ; s.vel.z = -Math.abs(s.vel.z) * 0.45; s.omega.multiplyScalar(0.7); }
    else if (s.pos.z < -limZ) { s.pos.z = -limZ; s.vel.z = Math.abs(s.vel.z) * 0.45; s.omega.multiplyScalar(0.7); }

    if (onFloor) {
      const roll = Math.max(0, 1 - cfg.DICE_ROLL_FRICTION * h);
      s.vel.x *= roll;
      s.vel.z *= roll;
    }

    s.omega.multiplyScalar(1 - (onFloor ? 1.4 : 0.25) * h);

    const calm = onFloor && s.vel.length() < cfg.DICE_SETTLE_SPEED && s.omega.length() < cfg.DICE_SETTLE_SPIN;
    s.settleFrames = calm ? s.settleFrames + 1 : 0;
    if (s.settleFrames >= cfg.DICE_SETTLE_FRAMES) {
      // Заказанная грань почти никогда не совпадает с покоем: доводка доворачивает минимальным
      // поворотом — читается как «кость улеглась», а не подмена. Без заказа (новые кости)
      // берётся та, что смотрит вверх, — доводка только ставит кость плашмя.
      const want = ordered ? s.want : topValue(i);
      up.copy(valueAxis[want]).applyQuaternion(s.quat);
      s.snap = {
        t: 0,
        from: s.quat.clone(),
        to: new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(0, 1, 0)).multiply(s.quat),
        dropY: s.pos.y,
      };
    }
  }

  // Синхронизация каждый кадр, а не по шагу физики: кость смещается и без него (доводка, посадка, отдых), а силуэт обязан держаться ровно на ней.
  function syncHint(nowMs) {
    const phase = (nowMs / 1000) * (2 * Math.PI / cfg.DICE_HINT_PERIOD_S);
    // В тряске подсказка гаснет: контур «брось сюда» спорил бы с костью, которую уже взяли в руку.
    const lit = (hintOn && cfg.DICE_HINT_ENABLED && !busy && !stirring)
      ? cfg.DICE_HINT_AMPLITUDE * (0.5 + 0.5 * Math.sin(phase))
      : 0;
    hintMat.opacity = lit;
    for (let i = 0; i < shells.length; i += 1) {
      // В полёте и под горстью монет подсказка гаснет: контур спорил бы с движением кости и с прятками сцены.
      const show = lit > 0 && dice[i].visible;
      shells[i].visible = show;
      if (!show) continue;
      shells[i].position.copy(dice[i].position);
      shells[i].quaternion.copy(dice[i].quaternion);
    }
  }

  function setHint(on) {
    hintOn = !!on && cfg.DICE_HINT_ENABLED;
  }

  function update(dt, nowMs = performance.now()) {
    advance(dt, nowMs);
    syncHint(nowMs);
  }

  function advance(dt, nowMs) {
    // Кадр тряски идёт до всякой физики: busy ещё нет, запрос в пути, — и всё
    // равно ни один полёт не начинается, пока stir не отдаст кости toss.
    if (stirring && !busy) {
      stirFrame(nowMs);
      return;
    }
    if (busy && deadline && nowMs >= deadline) {
      forceSettle();
      return;
    }
    // Кадр отдаётся целым подшагам, остаток переносится — живой показ не должен разойтись с холостым прогоном.
    acc += Math.min(cfg.MAX_STEP, dt);
    let active = false;
    while (acc >= cfg.SUB_STEP) {
      acc -= cfg.SUB_STEP;
      if (physical) {
        if (!state.every((s) => s.settled)) active = true;
        phys.stepPair(state, cfg.SUB_STEP);
      } else {
        state.forEach((s, i) => {
          if (s.settled) return;
          active = true;
          stepDie(s, cfg.SUB_STEP, i);
        });
        // Во время доводки кость ставит на место скрипт: расталкивать её нельзя, шаг собьёт позу.
        if (!state[0].snap && !state[1].snap) phys.collidePair(state[0], state[1]);
      }
    }
    // Касание ищем после всех подшагов кадра: сигнал уходит на кадре, когда игрок увидел кость на сукне, а не когда она легла внутри кадра.
    if (busy && onLand) {
      for (let i = 0; i < state.length; i += 1) {
        const s = state[i];
        if (s.touched || !s.contact) continue;
        s.touched = true;
        onLand(i);
      }
    }
    // После покоя видимость принадлежит сцене (горсть монет гасит кости): включать её каждый кадр значит вернуть кости на кадре, где игрок их спрятал.
    if (physical && busy) state.forEach((s, i) => { if (s.delay <= 0) dice[i].visible = true; });
    if (active) write();
    if (busy && state.every((s) => s.settled)) finish();
  }

  function topValue(i) {
    const q = state[i].quat;
    let best = 1;
    let bestDot = -2;
    for (const [value, axis] of Object.entries(valueAxis)) {
      const d = up.copy(axis).applyQuaternion(q).y;
      if (d > bestDot) { bestDot = d; best = Number(value); }
    }
    return best;
  }

  return {
    group, dice, fitObjects, toss, dropIn, update, restPose, topValue, setHint,
    stir, stopStir, stirHoldMs,
    setOnLand(fn) { onLand = typeof fn === 'function' ? fn : null; },
    isBusy: () => busy,
    isStirring: () => stirring,
    // Чем кончился последний бросок — для проверки подбора на живом стенде, в игре не используется.
    landing: () => ({ ...landing, faces: [topValue(0), topValue(1)] }),
    half,
    // Ниже плоскости кадр костей считать нельзя: под площадкой висит дно мешка, по его вершинам камера отъехала бы вдвое.
    cutWorldY: () => group.position.y + cfg.DICE_TABLE_FIT.fitCutY,
    dispose() {
      proto.geometry.dispose();
      hintMat.dispose();
      if (table) {
        table.traverse((o) => {
          if (!o.isMesh) return;
          o.geometry.dispose();
          for (const m of [].concat(o.material)) m.dispose();
        });
      }
      if (group.parent) group.parent.remove(group);
    },
  };
}
