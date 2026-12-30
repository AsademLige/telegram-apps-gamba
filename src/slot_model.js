import * as THREE from 'three';
import { createGltfLoader } from './loader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// В GLB нет анимаций: вся моторика (рычаг, прокрутка, стаггер) считается здесь.
const RING = ['clover', 'lemon', 'cherry', 'joker', 'clover', 'lemon', 'cherry', 'joker'];
const RING_AZ = (slot) => (slot * 45 + 90) % 360;
const REST_AZ = [90, 135, 180];
const SYMBOL_TO_SERVER = { clover: 0, cherry: 1, lemon: 2, joker: 3 };

export const TUNE = {
  SPIN_TURNS: 3,               // полных оборотов до остановки
  SPIN_DURATION: 1.5,          // прокрутка одного барабана, с
  REEL_STOP_STAGGER: 0.45,     // задержка старта следующего барабана, с
  // Отложенный итог: спин срывается сразу и наматывает оборот за столько секунд,
  // пока не придёт цель (ответ сервера). false — барабаны ждут итог на месте,
  // как до отложенного режима.
  SPIN_LOOP_ENABLED: true,
  SPIN_LOOP_TURN_S: 0.35,      // секунд на оборот холостой прокрутки
  SPIN_EASE: (t) => 1 - Math.pow(1 - t, 4),
  // Перелёт итог не меняет: на пейлайне стоит ровно заказанный символ.
  REEL_INERTIA_ENABLED: true,
  REEL_OVERSHOOT_DEG: 10,      // перелёт за точку остановки, град (шаг кольца 45°)
  REEL_SETTLE_TIME: 0.24,      // возврат назад, с
  // На столько раньше кадра, где барабан встал, снимается сигнал остановки: вершина щелчка
  // стоит не в нуле банки, а внутри неё. Ноль — удар с опозданием на пару кадров.
  REEL_LAND_LEAD_S: 0.05,
  // Проворот в ответ на тап по корпусу; итог сервера не меняет.
  TAUNT: { ENABLED: true, TURNS: [1, 2], TIME_S: 0.8, JITTER_S: 0.5, STAGGER_S: 0.09 },
  // Резка треугольников давала рваный край — способ отключён, низ глушит FOCUS_DIM.
  FLOOR_TRIM_ENABLED: false,
  FLOOR_TRIM_Y: -0.316,
  // Полосы глушения задаются по мировой Y: от начала спада до полного множителя.
  FOCUS_DIM_ENABLED: true,
  FOCUS_DIM_TOP: 0.4,
  FOCUS_DIM_TOP_Y: [0.18, 0.34],
  FOCUS_DIM_BOTTOM: 0.3,
  FOCUS_DIM_BOTTOM_Y: [0.16, 0.32],
  // Лампочка снята с козырька: верх не должен спорить с барабанами за внимание.
  TOP_LAMP_ENABLED: false,
  // В GLB запечённое красное гнездо лампы: бокс глушения задан в мировых координатах.
  LAMP_STUB_DIM: 0.1,
  LAMP_STUB_BOX: [-0.17, 0.305, -0.12, 0.07, 0.4, 0.08],

  LEVER_ENABLED: true,
  LEVER_PULL_DEG: 90,          // ход рукояти ВНИЗ от позы покоя
  LEVER_DIRECTION: 1,          // 1 — вниз к фронту (к игроку), -1 — вниз к тылу
  LEVER_REST_DEG: null,        // null = взять запечённый в модели угол покоя
  LEVER_PIVOT: null,           // [x, y, z] — ось шарнира; null = крутить вокруг origin'а ноды
  LEVER_DOWN_TIME: 0.20,
  LEVER_HOLD_TIME: 0.14,
  LEVER_RETURN_TIME: 0.46,

  ENVIRONMENT: true,           // стекло и хром без RoomEnvironment слепнут
  ENV_INTENSITY: 0.55,
  ANISOTROPY: 8,

  MAX_STEP: 0.1,               // потолок шага симуляции, с
  ANIM_DEADLINE_FACTOR: 1.6,   // страховка по часам для каждой анимации
};

const qX = (deg) =>
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(deg));

function sampleKeys(keys, t) {
  const { vals, times, ease } = keys;
  let i = 1;
  while (i < times.length - 1 && t > times[i]) i++;
  const a = times[i - 1], b = times[i];
  const curve = Array.isArray(ease) ? ease[Math.min(i - 1, ease.length - 1)] : ease;
  return vals[i - 1] + (vals[i] - vals[i - 1]) * curve((t - a) / (b - a));
}

const smooth01 = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

// Ровный ход холостой прокрутки: без разгона и торможения, иначе барабан дышит
// на месте и пауза в ответ сервера читается как подтормаживание страницы.
const linear01 = (t) => t;

// Выбор texel'ей карты по UV: бокс глушит только красное гнездо, не пачкая крышу.
function makeMapSampler(map) {
  const img = map && map.image;
  if (!img || !img.width || !img.height) return null;
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  let data = null;
  try { data = ctx.getImageData(0, 0, c.width, c.height).data; } catch (e) { return null; }
  return (u, w) => {
    const x = Math.min(c.width - 1, Math.max(0, Math.round(u * (c.width - 1))));
    // У текстур из GLB flipY = false: v=0 — первая строка картинки.
    const y = Math.min(c.height - 1, Math.max(0, Math.round((map.flipY ? 1 - w : w) * (c.height - 1))));
    const i = (y * c.width + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
}

const isRedTexel = (c) => c && c[0] > 80 && c[0] > c[1] * 1.5 && c[0] > c[2] * 1.5;

function applyFocusDim(group, cfg) {
  const v = new THREE.Vector3();
  const [t0, t1] = cfg.FOCUS_DIM_TOP_Y;
  const [b0, b1] = cfg.FOCUS_DIM_BOTTOM_Y;
  const sb = cfg.LAMP_STUB_BOX;
  group.traverse((o) => {
    if (!o.isMesh || o.name.startsWith('hull:') || !o.material || o.material.isMeshBasicMaterial) return;
    const geo = o.geometry;
    const pos = geo.attributes.position;
    if (!pos || geo.attributes.color) return;
    o.updateWorldMatrix(true, false);
    const uv = geo.attributes.uv;
    const sampler = sb && uv ? makeMapSampler(o.material.map) : null;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(o.matrixWorld);
      const top = cfg.FOCUS_DIM_TOP + (1 - cfg.FOCUS_DIM_TOP) * smooth01((t1 - v.y) / (t1 - t0));
      const bot = cfg.FOCUS_DIM_BOTTOM + (1 - cfg.FOCUS_DIM_BOTTOM) * smooth01((v.y + b1) / (b1 - b0));
      let f = Math.min(top, bot);
      if (sampler && v.x > sb[0] && v.y > sb[1] && v.z > sb[2] && v.x < sb[3] && v.y < sb[4] && v.z < sb[5]
        && isRedTexel(sampler(uv.getX(i), uv.getY(i)))) f *= cfg.LAMP_STUB_DIM;
      col[i * 3] = f; col[i * 3 + 1] = f; col[i * 3 + 2] = f;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    o.material.vertexColors = true;
    o.material.needsUpdate = true;
  });
}

function trimBakedFloor(nodes, yCut) {  const body = nodes.texture_pbr_v128;
  const geo = body && body.geometry;
  if (!geo || !geo.index) return;
  const pos = geo.attributes.position;
  const old = geo.index;
  const keep = [];
  for (let i = 0; i < old.count; i += 3) {
    let maxY = -Infinity;
    for (let k = 0; k < 3; k += 1) maxY = Math.max(maxY, pos.getY(old.getX(i + k)));
    if (maxY >= yCut) keep.push(old.getX(i), old.getX(i + 1), old.getX(i + 2));
  }
  if (keep.length === old.count) return;
  geo.setIndex(keep);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

export async function createSlotMachine({ renderer, scene, modelUrl, tune = {} }) {
  const cfg = { ...TUNE, ...tune };

  const loader = createGltfLoader();
  const gltf = await loader.loadAsync(modelUrl);

  const group = gltf.scene;
  const nodes = {};
  group.traverse((o) => { if (o.name) nodes[o.name] = o; });

  if (!cfg.TOP_LAMP_ENABLED) {
    for (const name of ['Lamp', 'LampBasePlate']) {
      const node = nodes[name];
      if (node && node.parent) node.parent.remove(node);
    }
  }

  const reels = [nodes.ReelIn_1, nodes.ReelIn_2, nodes.ReelIn_3];
  if (reels.some((r) => !r)) throw new Error('slot.glb: не найдены узлы ReelIn_1..ReelIn_3');
  const lever = nodes.Lever;

  if (cfg.ANISOTROPY && renderer) {
    const max = Math.min(cfg.ANISOTROPY, renderer.capabilities.getMaxAnisotropy());
    group.traverse((o) => {
      if (!o.isMesh) return;
      for (const t of [o.material.map, o.material.normalMap, o.material.metalnessMap, o.material.roughnessMap]) {
        if (t) { t.anisotropy = max; t.needsUpdate = true; }
      }
    });
  }

  // Стекло пейлайна: без depthWrite тайлы барабанов исчезают за ним (манифест).
  const glass = nodes.ReelGlass;
  if (glass) {
    glass.traverse((o) => {
      if (!o.isMesh) return;
      o.material.depthWrite = false;
      o.renderOrder = 10;
    });
  }

  if (cfg.FLOOR_TRIM_ENABLED) trimBakedFloor(nodes, cfg.FLOOR_TRIM_Y);
  if (cfg.FOCUS_DIM_ENABLED) applyFocusDim(group, cfg);

  let envTex = null;
  if (cfg.ENVIRONMENT && renderer) {
    // Куб PMREM — half-float цель: при дефиците видеопамяти на телефоне её аллокация
    // падает первой. Без отражений стекло и хром тускнеют, но игра живёт; то же
    // исключение наружу убило бы запуск целиком.
    const pmrem = new THREE.PMREMGenerator(renderer);
    try {
      envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = cfg.ENV_INTENSITY;
    } catch (error) {
      console.error('[gamba] окружение не поднялось, металл и стекло идут без отражений', error);
      envTex = null;
    }
    pmrem.dispose();
  }

  // Базовые повороты барабанов запечены в модели: угол до-умножается слева.
  const baseQuats = reels.map((r) => r.quaternion.clone());
  const angles = reels.map(() => 0);
  // leverDeg — смещение от запечённой в модели позы покоя рычага, а не абсолютный rotation.x.
  const leverRestRad = THREE.MathUtils.degToRad(
    cfg.LEVER_REST_DEG ?? (lever ? THREE.MathUtils.radToDeg(lever.rotation.x) : 0));
  // Страховка на случай GLB с якорем ноды вне оси шарнира: нод доворачивается позицией.
  const leverPivot = cfg.LEVER_PIVOT ? new THREE.Vector3(...cfg.LEVER_PIVOT) : null;
  const leverOff = leverPivot && lever ? lever.position.clone().sub(leverPivot) : null;
  let leverDeg = 0;
  const anims = [];
  let busy = false;
  // Хук кадра, где барабан встал: озвучка принадлежит игре, моторика — модели, поэтому момент
  // только сообщается наружу. Живёт столько же, сколько спин, и снимается вместе с ним.
  let onLand = null;

  const apply = () => {
    reels.forEach((r, i) => r.quaternion.copy(qX(angles[i]).multiply(baseQuats[i])));
    if (!lever) return;
    // Знак хода замерен по сборке: рост rotation.x роняет рукоять к фронту автомата.
    lever.rotation.x = leverRestRad + cfg.LEVER_DIRECTION * THREE.MathUtils.degToRad(leverDeg);
    if (!leverOff) return;
    const d = lever.rotation.x - leverRestRad;
    const c = Math.cos(d), s = Math.sin(d);
    lever.position.set(
      leverPivot.x + leverOff.x,
      leverPivot.y + leverOff.y * c - leverOff.z * s,
      leverPivot.z + leverOff.y * s + leverOff.z * c);
  };
  apply();

  function update(dt) {
    dt = Math.min(cfg.MAX_STEP, dt);
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i];
      a.t += dt;
      // Отрицательный t — задержка старта; до нуля угол не пишется, иначе виден подскок.
      if (a.t < 0) continue;
      const p = Math.min(1, a.t / a.dur);
      if (a.keys) a.set(sampleKeys(a.keys, a.t)); else a.set(a.from + (a.to - a.from) * a.ease(p));
      // Останов считается по ходу стрелки, а не по концу анимации: с инерцией барабан
      // проходит точку стоянки и ещё четверть секунды возвращается, и удар поздней
      // версии звучал бы поверх уже лежащего символа.
      if (a.land !== undefined && !a.sounded && a.t >= a.land) {
        a.sounded = true;
        if (onLand) onLand(a.idx);
      }
      if (p >= 1) { anims.splice(i, 1); a.onDone && a.onDone(); }
    }
    apply();
  }

  function pullLever() {
    if (!lever || !cfg.LEVER_ENABLED) return Promise.resolve();
    const P = cfg.LEVER_PULL_DEG;
    const total = cfg.LEVER_DOWN_TIME + cfg.LEVER_HOLD_TIME + cfg.LEVER_RETURN_TIME;
    const anim = {
      t: 0, dur: total,
      keys: {
        vals: [leverDeg, P, P, 0],
        times: [0, cfg.LEVER_DOWN_TIME, cfg.LEVER_DOWN_TIME + cfg.LEVER_HOLD_TIME, total],
        ease: cfg.SPIN_EASE,
      },
      set: (d) => { leverDeg = d; },
    };
    return finished(anim, total * cfg.ANIM_DEADLINE_FACTOR, () => { leverDeg = 0; });
  }

  // Анимация идёт по кадрам; при вставшем цикле отрисовки дедлайн по часам отпускает обещание.
  function finished(anim, seconds, settle) {
    return new Promise((res) => {
      let done = false;
      const finish = (snap) => {
        if (done) return;
        done = true;
        const i = anims.indexOf(anim);
        if (i >= 0) anims.splice(i, 1);
        if (snap) snap();
        res();
      };
      anim.onDone = () => finish();
      anims.push(anim);
      setTimeout(() => finish(settle), seconds * 1000);
    });
  }

  // Замер по живому GLB: знак поворота вокруг +X обратен формуле из манифеста.
  const stopAngle = (i, slot) => ((RING_AZ(slot) - REST_AZ[i]) % 360 + 360) % 360;

  // Траектория вынесена из runReel: обе ветки проверяются без цикла отрисовки.
  const reelAnimSpec = (from, slot, i, duration) => {
    const base = stopAngle(i, slot);
    const to = base + 360 * (Math.max(0, Math.ceil((from - base) / 360)) + cfg.SPIN_TURNS);
    const tail = cfg.REEL_INERTIA_ENABLED ? cfg.REEL_OVERSHOOT_DEG : 0;
    if (tail <= 0) return { to, dur: duration, keys: null };
    return {
      to, dur: duration + cfg.REEL_SETTLE_TIME,
      keys: {
        vals: [from, to + tail, to],
        times: [0, duration, duration + cfg.REEL_SETTLE_TIME],
        // Перелёт идёт кривой прокрутки, обратный ход мягкий, без качания.
        ease: [cfg.SPIN_EASE, smooth01],
      },
    };
  };

  // Углы барабанов до серии тычков; null — проворота нет.
  let tauntRest = null;
  // Спин и расстановка снимают проворот: иначе он допишет угол поверх итогового барабана.
  const dropTaunts = () => {
    for (let i = anims.length - 1; i >= 0; i--) if (anims[i].taunt) anims.splice(i, 1);
  };

  // slots — список колец ИЛИ промис со списком: с промисом барабаны срываются сразу
  // и наматывают холостой оборот, пока не придёт цель, — запрос перестаёт быть виден
  // как зависание между ручкой и кручением. null вместо списка (связь сорвалась) —
  // остановка на случайных символах: пустого итога показать нельзя.
  function spin(slots, { duration = cfg.SPIN_DURATION, stagger = cfg.REEL_STOP_STAGGER, onReelStop = null, onReelLand = null, onSpinStart = null, onStopStart = null, onLeverEnd = null, onLeverPull = null } = {}) {
    if (busy) return Promise.reject(new Error('spin(): барабаны уже крутятся'));
    busy = true;
    dropTaunts();
    tauntRest = null;
    onLand = onReelLand;
    const normalize = (list) => list.map((v) => ((Math.round(v) % 8) + 8) % 8);
    const wantP = slots && typeof slots.then === 'function' ? slots : Promise.resolve(normalize(slots || []));

    // Холостой оборот — цепочка равных анимаций на барабан; снятие с очереди между
    // оборотами и есть точка, где живой барабан переходит к расстановке. Снимают
    // барабаны поодиночке: общее рубило на всех вешало второй и третий на 0.45 и
    // 0.9 с стаггера на том угле, где их застал итог, — залипание перед докруткой.
    let looping = false;
    const loops = new Array(reels.length).fill(null);
    const loopReel = (i) => {
      if (!looping) return;
      const from = angles[i];
      const anim = {
        t: 0, reel: true, dur: cfg.SPIN_LOOP_TURN_S,
        from, to: from + 360, ease: linear01,
        set: (d) => { angles[i] = d; },
      };
      loops[i] = anim;
      finished(anim, anim.dur * cfg.ANIM_DEADLINE_FACTOR)
        // Метка cut обязательна: у снятого барабана wall-clock дедлайн живёт ещё пол-оборота
        // и на своём сроке возобновляет цепочку — остановленный барабан снова разгонялся.
        .then(() => { if (anim.cut) return; loops[i] = null; loopReel(i); });
    };
    const cutLoop = (i) => {
      if (!loops[i]) return;
      loops[i].cut = true;
      const j = anims.indexOf(loops[i]);
      if (j >= 0) anims.splice(j, 1);
      loops[i] = null;
    };
    const stopLoops = () => {
      looping = false;
      for (let i = 0; i < loops.length; i++) cutLoop(i);
    };

    // Снятие со холостого хода — в кадр старта расстановки своего барабана: до него
    // барабан крутится, а не висит на случайном угле до своей очереди.
    const runReel = (i, slot) => {
      cutLoop(i);
      const spec = reelAnimSpec(angles[i], slot, i, duration);
      const anim = {
        t: 0, reel: true, dur: spec.dur, keys: spec.keys, idx: i,
        land: Math.max(0, duration - cfg.REEL_LAND_LEAD_S),
        set: (d) => { angles[i] = d; },
      };
      if (!spec.keys) { anim.from = angles[i]; anim.to = spec.to; anim.ease = cfg.SPIN_EASE; }
      const settle = () => { angles[i] = ((spec.to % 360) + 360) % 360; };
      return finished(anim, spec.dur * cfg.ANIM_DEADLINE_FACTOR, settle)
        .then(() => { if (onReelStop) onReelStop(i); });
    };

    return (async () => {
      if (cfg.LEVER_ENABLED) {
        // Хук привязан к движению ручки, а не к касанию: опережающий звук звучал бы с опозданием.
        if (onLeverPull) onLeverPull();
        await pullLever();
      }
      // Ручка отпущена — камера едет к окну, не дожидаясь трёх барабанов.
      if (onLeverEnd) onLeverEnd();
      // Первый оборот — тот же кадр, где раньше срывался барабан 0: отсюда считаются
      // и списание ставки, и старт гула.
      if (onSpinStart) onSpinStart();
      if (cfg.SPIN_LOOP_ENABLED) {
        looping = true;
        reels.forEach((_, i) => loopReel(i));
      }
      const raw = await wantP;
      const want = raw && raw.length ? normalize(raw) : reels.map(() => Math.floor(Math.random() * 8));
      // Холостой ход здесь не выключается: барабан, отмотавший оборот до своей очереди,
      // встал бы на чужом символе и докрутился только через стаггер — то самое залипание.
      // Снимает каждый свой оборот в кадре своего runReel, а страховка — в stopLoops ниже.
      // Расстановка началась: окно гула считается отсюда, а не от срыва, — между
      // ними теперь живёт время ответа сервера.
      if (onStopStart) onStopStart();
      await Promise.all(reels.map((_, i) =>
        new Promise((res) => setTimeout(() => res(runReel(i, want[i])), i * stagger * 1000))));
      stopLoops();
      onLand = null;
      busy = false;
      return want;
    })();
  }

  // Ровный оборот ставит кольцо на своё место: символ и итог сервера не меняются.
  // Занятость не выставляется: настоящая крутка важнее и должна быть доступна в тот же кадр.
  function tauntSpin() {
    const t = cfg.TAUNT;
    if (!t || !t.ENABLED || busy) return false;
    // Отсчёт от точки покоя, снятой на первом тычке: ход посреди чужого оставил бы
    // барабан на угле, где символа нет.
    const rest = tauntRest || angles.slice();
    tauntRest = rest;
    dropTaunts();
    reels.forEach((_, i) => {
      const turns = t.TURNS[0] + Math.floor(Math.random() * (t.TURNS[1] - t.TURNS[0] + 1));
      const from = angles[i];
      // Запас по пройденному пути держит ход только вперёд, без откатов назад.
      const to = rest[i] + 360 * (turns + Math.max(0, Math.ceil((from - rest[i]) / 360)));
      const dur = Math.max(0.1, t.TIME_S + t.JITTER_S * (Math.random() * 2 - 1));
      anims.push({
        t: -i * t.STAGGER_S,
        taunt: true,
        dur,
        from,
        to,
        ease: cfg.SPIN_EASE,
        set: (d) => { angles[i] = d; },
        // Угол возвращается к снятому: эквивалентен по модулю оборота, но точнее на малых числах.
        onDone: () => { angles[i] = rest[i]; },
      });
    });
    return true;
  }

  function setSymbols(slots) {
    // Флаг reel помечает барабанные анимации обеих форм — ключевой и линейной.
    for (let i = anims.length - 1; i >= 0; i--) if (anims[i].reel) anims.splice(i, 1);
    dropTaunts();
    tauntRest = null;
    slots.forEach((v, i) => {
      if (i >= reels.length) return;
      angles[i] = stopAngle(i, ((Math.round(v) % 8) + 8) % 8);
    });
    busy = false;
    apply();
  }

  const slotAtPayline = (i) => {
    const az = ((REST_AZ[i] + Math.round(angles[i]) - 90) % 360 + 360) % 360;
    return Math.round(az / 45) % 8;
  };

  // Лица барабанов находятся по имени узла ReelSymbol_<слот>_* без сканирования сцены.
  const facesByReel = reels.map((r) => {
    const bySlot = new Array(RING.length).fill(null);
    for (const child of r.children) {
      const m = /^ReelSymbol_(\d+)_/.exec(child.name || '');
      if (m) bySlot[Number(m[1])] = child;
    }
    return bySlot;
  });

  const getSymbols = () => reels.map((_, i) => slotAtPayline(i));
  const getServerSymbols = () => getSymbols().map((s) => SYMBOL_TO_SERVER[RING[s]]);
  const paylineFaces = () => getSymbols().map((slot, i) => facesByReel[i][slot] || null);

  return {
    group, nodes, reels, lever, tune: cfg,
    spin, setSymbols, tauntSpin, getSymbols, getServerSymbols, pullLever, update, reelAnimSpec,
    paylineFaces,
    isSpinning: () => busy,
    setNodeVisible(name, on) { if (nodes[name]) nodes[name].visible = on; },
    dispose() {
      // Окружение принадлежит сцене: столы ставят своё, снимать чужое нельзя.
      if (envTex) {
        if (scene.environment === envTex) scene.environment = null;
        envTex.dispose();
      }
      group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      if (group.parent) group.parent.remove(group);
    },
  };
}
