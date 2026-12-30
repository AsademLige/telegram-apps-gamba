import * as THREE from 'three';
import { createSlotMachine } from './slot_model.js';
import { createDiceStage } from './dice_model.js';
import { createPrizeStage } from './prize_model.js';
import { createModelUi } from './model_ui.js';
import { createCardsStage } from './cards_model.js';
import { createBJStage } from './blackjack_model.js';
import { createChipsDecor } from './chips_decor.js';
import { createDealer } from './dealer_model.js';
import { createBarsDecor } from './bars_decor.js';
import { createChromaticAberration } from './chromatic.js';
import { createBgEq } from './bg_eq.js';
import {
  CAMERA_FOV, CAMERA_POSITION, CAMERA_RISE, FIT_CROP, FIT_CROP_X, FIT_CENTER_IGNORE,
  FIT_EXCLUDE_BELOW_Y, FIT_BOTTOM_CLEARANCE, FIT_SHIFT_X, FIT_NODES,
  MACHINE_FACE_FACTOR, MODEL_URL,
  SPIN_DURATION, REEL_STOP_STAGGER, ANIM_DEADLINE_FACTOR, HOTSPOTS_ENABLED, TAP_MOVE_LIMIT,
  SPIN_LOOP_ENABLED, SPIN_LOOP_TURN_S,
  REEL_INERTIA_ENABLED, REEL_OVERSHOOT_DEG, REEL_SETTLE_TIME, REEL_LAND_LEAD_S,
  LEVER_ENABLED, LEVER_PULL_DEG, LEVER_DIRECTION, LEVER_REST_DEG, LEVER_PIVOT,
  IDLE_SWAY_ENABLED, IDLE_SWAY_DEG, IDLE_SWAY_PERIOD_S,
  IDLE_SWAY_STOP_ON_SPIN, IDLE_SWAY_FADE_S,
  KEY_LIGHT_COLOR, KEY_LIGHT_INTENSITY, KEY_LIGHT_DIR,
  RIM_LIGHT_INTENSITY, RIM_LIGHT_COLOR, RIM_LIGHT_DIR,
  HEMI_SKY_COLOR, HEMI_GROUND_COLOR, HEMI_INTENSITY, ENV_INTENSITY,
  REEL_BACKDROP_ENABLED, REEL_BACKDROP, WINDOW_FRAME_TINT,
  MACHINE_SHADOW_ENABLED, SHADOW_MAP_SIZE, SHADOW_SOFTNESS, SHADOW_NORMAL_BIAS,
  GLASS_SHINE_ENABLED, GLASS_OPACITY, GLASS_ROUGHNESS, GLASS_CLEARCOAT, GLASS_CLEARCOAT_ROUGHNESS, GLASS_ENV_INTENSITY,
  GLASS_GLINT_ENABLED, GLASS_GLINT_OPACITY, GLASS_GLINT_ANGLE_DEG, GLASS_GLINT_DRIFT, GLASS_GLINT_INSET, GLASS_GLINT_BANDS,
  DICE_ENABLED, DICE_URL, DICE_ALT, DICE_TABLE_URL, DICE_TABLE_FIT, DICE_TABLE_ENV_INTENSITY, DICE_TABLE_BAG_DIM, DICE_TABLE_BAG_NODES, DICE_TABLE_FELT, DICE_FELT_SHADE, DICE_FIT_EXCLUDE_NODES, DICE_STAGE_POS, DICE_PIVOT, DICE_TURN_TIME,
  MODE_FADE_ENABLED, MODE_FADE_TIME, MODE_FADE_DARK, MODE_FADE_LAG,
  PRIME_DICE_ENABLED, PRIME_DICE_DT, MOBILE_QUALITY, BOOT_FADE_SNAP,
  DICE_FIT_CROP, DICE_FIT_BOTTOM_CLEARANCE, DICE_FIT_BOTTOM_CLEARANCE_CARDS, DICE_KEY_LIGHT_INTENSITY, DICE_KEY_LIGHT_DIR,
  DICE_SPOT_ENABLED, DICE_SPOT, DICE_HEMI_INTENSITY,
  DICE_FACE_CAMERA, DICE_STAGE_YAW_DEG, DICE_COIN_STREAM, DICE_TICKET_STREAM, DICE_REDROP,
  DICE_COIN_SOUND, DICE_COIN_SOUND_SCALE,
  DICE_FALL_SOUND, DICE_FALL_SOUND_PAIR,
  CARD_SOUND, CARD_SOUND_SECOND,
  BJ_ENABLED, BJ_STAGE_POS, BJ_STAGE_YAW_DEG, BJ_TABLE, BJ_SPOT_ENABLED, BJ_SPOT,
  BJ_KEY_LIGHT_INTENSITY, BJ_KEY_LIGHT_DIR, BJ_HEMI_INTENSITY, BJ_CARDS, BJ_CHIPS, BJ_PROPS, BJ_MARKERS,
  BJ_COIN_STREAM, BJ_COIN_SOUND, BJ_COIN_SOUND_SCALE, BJ_BET_SOUND,
  DEALER,
  BJ_FIT_SHIFT_X,
  BJ_FIT_CROP, BJ_FIT_BOTTOM_CLEARANCE, MODE_ORDER, STAGE_SWAY, SWIPE,
  DICE_CARDS, DICE_CARD_TILES, DICE_CHOICES, DICE_MODE, DICE_CHIPS,
  DICE_GRAVITY, DICE_RESTITUTION, DICE_FRICTION, DICE_ROLL_FRICTION, DICE_TOSS_HEIGHT, DICE_TOSS_UP, DICE_TOSS_SIDE,
  DICE_SPIN_SPEED, DICE_SECOND_DELAY, DICE_SETTLE_SPEED, DICE_SETTLE_SPIN, DICE_SETTLE_FRAMES,
  DICE_SETTLE_SNAP_TIME, DICE_PAIR_GAP, DICE_FACE_VALUE, DICE_TRAY, DICE_PHYSICS,
  RESULT_CAM_ENABLED, RESULT_FIT_NODES, RESULT_CROP, RESULT_CROP_X,
  RESULT_CAM_IN_TIME, RESULT_CAM_HOLD_MS, RESULT_CAM_HOLD_JACKPOT_MS, RESULT_CAM_OUT_TIME,
  DICE_RESULT_CAM_ENABLED, DICE_RESULT_CAM_IN_TIME, DICE_RESULT_CAM_HOLD_MS,
  DICE_RESULT_CAM_OUT_TIME, DICE_RESULT_CAM_TILT_DEG, DICE_RESULT_CAM_MARGIN,
  BJ_RESULT_CAM,
  CAM_SNAP_ENABLED, CAM_SNAP_POWER,
  COIN_STREAM, COIN_SOUND, COIN_SOUND_SYNC, ENERGY_STREAM, TICKET_STREAM, TRAY_TARGET_LOCAL, TRAY_DIR_LOCAL, TRAY_DIST,
  TRAY_CAM_IN_TIME, TRAY_CAM_HOLD_MS, TRAY_CAM_OUT_TIME,
  PRIZE_COLLECT_DIST, PRIZE_COLLECT_TIME_S, PRIZE_COLLECT_STAGGER_S, PRIZE_PHYSICS,
  FLASH_ENABLED, FLASH_LEVELS, FLASH_RISE_S, FLASH_FALL_S, FLASH_COLOR, FLASH_SIZE,
  SHAKE_ENABLED, SHAKE_AMPS, SHAKE_TIME, SHAKE_FREQ,
  MACHINE_HIT_ENABLED, MACHINE_HIT_NODES, MACHINE_HIT_COOLDOWN_MS, MACHINE_HIT_WORDS,
  MACHINE_HIT_WORD_MS, MACHINE_HIT_SOUND, MACHINE_HIT_SHAKE, MACHINE_HIT_SPIN, MACHINE_HIT_STREAK,
  BARS_DECOR,
  CHROMATIC,
} from './config.js';
import { unlockAudio, preloadSounds, playSound } from './sound.js';
import { DEBUG_MODE, IS_MOBILE } from './context.js';

// Мобильная ветка сразу при импорте: три решения ниже (потолок DPR, мультисэмпл
// поста, прогрев чужого зала) читаются только из неё, иначе константы разъедутся.
const MOBILE_BRANCH = MOBILE_QUALITY.ENABLED && IS_MOBILE;

export const sceneState = { sm: null, ui: null, ready: false, fit: null, fitDist: 0, mode: 'slot', dealers: { dice: null, bj: null } };

let renderer, scene, camera;
let onModelAction = null;

// Сетка плотная: габарит считается по прореженной выборке (полный перепход на каждый resize стоил десятков мс).
const FIT_MAX_POINTS = 60000;

function buildFit(objects, excludeBelowY = FIT_EXCLUDE_BELOW_Y, skipNames = null) {
  const dir = new THREE.Vector3(...CAMERA_POSITION).normalize();
  const xAxis = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
  const yAxis = new THREE.Vector3().crossVectors(dir, xAxis);
  const outside = excludeBelowY === null;

  const meshes = [];
  for (const node of objects) {
    if (!node) continue;
    const centered = !FIT_CENTER_IGNORE.includes(node.name);
    node.traverse((obj) => {
      const position = obj.geometry && obj.geometry.attributes.position;
      if (!position) return;
      if (skipNames && skipNames.includes(obj.name)) return;
      obj.updateWorldMatrix(true, false);
      meshes.push([obj, position, centered]);
    });
  }

  let total = 0;
  for (const [, position] of meshes) total += position.count;
  const stride = Math.max(1, Math.ceil(total / FIT_MAX_POINTS));
  const pts = new Float32Array(Math.ceil(total / stride) * 3);

  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  let n = 0;
  let seen = 0;
  let cLo = Infinity;
  let cHi = -Infinity;
  for (const [obj, position, centered] of meshes) {
    for (let i = 0; i < position.count; i += 1) {
      if ((seen++ % stride) !== 0) continue;
      v.fromBufferAttribute(position, i).applyMatrix4(obj.matrixWorld);
      if (!outside && v.y < excludeBelowY) continue;
      pts[n * 3] = v.x;
      pts[n * 3 + 1] = v.y;
      pts[n * 3 + 2] = v.z;
      box.expandByPoint(v);
      if (centered) {
        const px = v.dot(xAxis);
        if (px < cLo) cLo = px;
        if (px > cHi) cHi = px;
      }
      n += 1;
    }
  }
  if (!n || box.isEmpty()) return null;

  const center = box.getCenter(new THREE.Vector3());
  const x = new Float32Array(n);
  const y = new Float32Array(n);
  const d = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    v.set(pts[i * 3] - center.x, pts[i * 3 + 1] - center.y, pts[i * 3 + 2] - center.z);
    x[i] = v.dot(xAxis);
    y[i] = v.dot(yAxis);
    d[i] = v.dot(dir);
  }

  // Центр кадра — только корпус: узлы из FIT_CENTER_IGNORE в середину не входят, иначе рычаг утягивает кадр.
  const offsetX = Number.isFinite(cLo)
    ? (cLo + cHi) / 2 - center.dot(xAxis)
    : (() => {
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < n; i += 1) {
        if (x[i] < lo) lo = x[i];
        if (x[i] > hi) hi = x[i];
      }
      return (lo + hi) / 2;
    })();
  for (let i = 0; i < n; i += 1) x[i] -= offsetX;

  return {
    center, dir, xAxis, yAxis, offsetX, x, y, d, count: n, stride,
    radius: box.getBoundingSphere(new THREE.Sphere()).radius,
  };
}

// Поза возвращается, а не применяется: их две, переход их интерполирует, resize пересчитывает обе.
function computePose(fit, { crop, cropX = crop, clearance, shift = 0, rise = 0 }) {
  if (!fit) return null;

  const aspect = innerWidth / innerHeight;
  if (!Number.isFinite(aspect) || aspect <= 0) return null;

  const tanV = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV) / 2);
  const tanH = tanV * aspect;
  const lift = clearance * tanV;
  const forward = 1 - lift * fit.dir.y;
  const yUnit = fit.yAxis.y;
  const bottomBudget = 1 - 2 * clearance;

  let dist = fit.radius / Math.sin(THREE.MathUtils.degToRad(CAMERA_FOV) / 2);
  let shiftX = 0;
  let riseY = 0;
  for (let pass = 0; pass < 8; pass += 1) {
    // Горизонтальное переполнение считается от НЕ сдвинутого силуэта (shift − x): иначе рычаг лезет за правый край, а запас уходит в обрезку слева.
    shiftX = shift * tanH * dist;
    riseY = rise * tanV * dist;
    let overH = 0;
    let overV = 0;
    for (let i = 0; i < fit.count; i += 1) {
      const depth = forward * dist - fit.d[i];
      if (depth <= 1e-4) { overH = Infinity; overV = Infinity; break; }
      const y = (fit.y[i] + (lift * dist - riseY) * yUnit) / (tanV * depth);
      overH = Math.max(overH, Math.abs(shiftX - fit.x[i]) / (tanH * depth));
      overV = Math.max(overV, y, -y / bottomBudget);
    }
    // Кроп по вертикали сознательный (низ выходит за кадр), по горизонтали всё обязано влезать: иначе корпус режется краем экрана.
    const over = Math.max(overH / cropX, overV / crop);
    const settled = Math.abs(over - 1) < 5e-4;
    dist *= over;
    if (settled || !Number.isFinite(dist)) break;
  }
  if (!(dist > 0) || !Number.isFinite(dist)) return null;

  const target = fit.center.clone();
  target.y += riseY - lift * dist;
  target.addScaledVector(fit.xAxis, fit.offsetX - shiftX);
  return { pos: target.clone().addScaledVector(fit.dir, dist), target, dist };
}

// Лотка-узла в модели нет: точка наводки в локальных координатах автомата, поэтому поза едет вместе с группой.
function trayPose(group) {
  group.updateWorldMatrix(true, false);
  const target = new THREE.Vector3(...TRAY_TARGET_LOCAL);
  group.localToWorld(target);
  const dir = new THREE.Vector3(...TRAY_DIR_LOCAL).normalize().transformDirection(group.matrixWorld);
  return { pos: target.clone().addScaledVector(dir, TRAY_DIST), target, dist: TRAY_DIST };
}

function refreshPoses() {
  const sm = sceneState.sm;
  if (!sm) return;
  if (!sceneState.fit) sceneState.fit = buildFit(FIT_NODES.map((n) => sm.nodes[n]));
  if (!sceneState.resultFit) {
    sceneState.resultFit = buildFit(RESULT_FIT_NODES.map((n) => sm.nodes[n]), null);
  }
  if (sceneState.dm && !sceneState.diceFit) {
    // Ниже плоскости стола висит дно мешка: без среза камера отъехала бы вдвое; сукно исключено — оно растянуто за границу кадра.
    sceneState.diceFit = buildFit(sceneState.dm.fitObjects, sceneState.dm.cutWorldY(), DICE_FIT_EXCLUDE_NODES);
  }
  if (sceneState.bj && !sceneState.bjFit) {
    sceneState.bjFit = buildFit(sceneState.bj.fitObjects, sceneState.bj.cutWorldY(), DICE_FIT_EXCLUDE_NODES);
  }
  sceneState.poses = {
    slot: computePose(sceneState.fit, {
      crop: FIT_CROP, cropX: FIT_CROP_X, clearance: FIT_BOTTOM_CLEARANCE, shift: FIT_SHIFT_X, rise: CAMERA_RISE,
    }),
    dice: computePose(sceneState.diceFit, {
      crop: DICE_FIT_CROP, cropX: DICE_FIT_CROP,
      clearance: DICE_CARDS.ENABLED ? DICE_FIT_BOTTOM_CLEARANCE_CARDS : DICE_FIT_BOTTOM_CLEARANCE,
    }),
    // Зазор «21» держит фишки в кадре: они — выбор ставки, и обрезанная нижняя
    // фишка читалась бы как сломанный стол.
    bj: computePose(sceneState.bjFit, {
      crop: BJ_FIT_CROP, cropX: BJ_FIT_CROP, clearance: BJ_FIT_BOTTOM_CLEARANCE, shift: BJ_FIT_SHIFT_X,
    }),
    result: computePose(sceneState.resultFit, {
      crop: RESULT_CROP, cropX: RESULT_CROP_X, clearance: 0,
    }),
    tray: (COIN_STREAM.ENABLED || ENERGY_STREAM.ENABLED || TICKET_STREAM.ENABLED) ? trayPose(sm.group) : null,
  };
}

// Свет доезжает до цели сразу: полупогашенный автомат без перехода — неверное состояние.
// Тот же скачок нужен на старте: рампа оставила бы чужие залы видимыми на ~16 кадров,
// а за эти кадры их текстуры уже лежат в GPU и не освобождаются ничем, кроме dispose.
function snapStageFade() {
  const tgt = fadeTargets();
  if (!MODE_ORDER.some((key) => fade[key] !== tgt[key])) return;
  for (const key of MODE_ORDER) fade[key] = tgt[key];
  for (const key of SIDE_STAGES) {
    if (fade[key] <= 0 && stageGroups[key]) stageGroups[key].visible = false;
  }
  applyStageFade();
}

function fitCameraToModel() {
  refreshPoses();
  const pose = sceneState.poses && (sceneState.poses[sceneState.mode] || sceneState.poses.slot);
  if (!pose) return;
  // Переход отменяется: идущая интерполяция дралась бы с пересчётом кадра за позицию каждый кадр.
  if (turn.active) {
    turn.active = false;
    const cb = turn.onDone;
    turn.onDone = null;
    cb && cb();
  }
  cancelDolly();
  atReels = false;
  camera.position.copy(pose.pos);
  camera.lookAt(pose.target);
  camTarget.copy(pose.target);
  sceneState.fitDist = pose.dist;
  snapStageFade();
}
const turnPivot = new THREE.Vector3(...DICE_PIVOT);
const turn = { active: false, t0: 0, from: null, to: null, fromTarget: null, toTarget: null, onDone: null };
const turnSph = new THREE.Spherical();
const turnTarget = new THREE.Vector3();
// Текущая цель взгляда камеры: нужна доллиResult, тряске и пересчёту кадра.
const camTarget = new THREE.Vector3();
const dolly = {
  active: false, t0: 0, dur: 1,
  fromPos: new THREE.Vector3(), toPos: new THREE.Vector3(),
  fromTgt: new THREE.Vector3(), toTgt: new THREE.Vector3(),
  onDone: null,
};

function cancelDolly() {
  if (!dolly.active) return;
  dolly.active = false;
  const cb = dolly.onDone;
  dolly.onDone = null;
  cb && cb();
}

const camEase = (p) => {
  if (!CAM_SNAP_ENABLED) return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  return 1 - Math.pow(1 - p, CAM_SNAP_POWER);
};

function gotoPose(pose, seconds) {
  return new Promise((res) => {
    if (!pose || turn.active || !(seconds > 0)) { res(); return; }
    // Предыдущий заезд снимается здесь: без этого его awaiting-промис висел бы навсегда,
    // а новый долли уже стартовал бы с чужого конца.
    cancelDolly();
    dolly.fromPos.copy(camera.position);
    dolly.toPos.copy(pose.pos);
    dolly.fromTgt.copy(camTarget);
    dolly.toTgt.copy(pose.target);
    dolly.t0 = performance.now();
    dolly.dur = seconds * 1000;
    dolly.onDone = res;
    dolly.active = true;
  });
}

// Смещение прибавляется и снимается попарно: собственную позицию камеры пишут только долли и пересчёт кадра.
const shake = { active: false, t0: 0, amp: 0, lx: 0, ly: 0 };

sceneState.shakeScreen = (matches) => {
  if (!SHAKE_ENABLED) return;
  const amp = SHAKE_AMPS[Math.min(Math.max(matches, 0), SHAKE_AMPS.length - 1)] || 0;
  if (amp <= 0) return;
  shake.active = true;
  shake.t0 = performance.now();
  shake.amp = amp;
};

sceneState.updateShake = (nowMs) => {
  if (!shake.active) return;
  camera.position.x -= shake.lx;
  camera.position.y -= shake.ly;
  const p = (nowMs - shake.t0) / (SHAKE_TIME * 1000);
  if (p >= 1) {
    shake.active = false;
    shake.lx = 0;
    shake.ly = 0;
    return;
  }
  const env = 1 - p;
  const t = nowMs / 1000;
  shake.lx = shake.amp * env * Math.sin(t * SHAKE_FREQ);
  shake.ly = shake.amp * env * Math.sin(t * SHAKE_FREQ * 1.7 + 1.3);
  camera.position.x += shake.lx;
  camera.position.y += shake.ly;
};

const waitMs = (ms) => new Promise((res) => setTimeout(res, ms));

// --- Удар по корпусу --------------------------------------------------------
// Трясется корпус, а не камера: смещение камеры сбило бы кадрирование стола, а позицию группы автомата больше никто не пишет.
const hitShake = { active: false, t0: 0, lx: 0, ly: 0 };

sceneState.updateMachineShake = (nowMs) => {
  const g = sceneState.sm && sceneState.sm.group;
  if (!g) return;
  // Смещение прошлого кадра снимается до расчёта нового: иначе остаётся дрейф.
  g.position.x -= hitShake.lx;
  g.position.y -= hitShake.ly;
  if (!hitShake.active) return;
  const p = (nowMs - hitShake.t0) / (MACHINE_HIT_SHAKE.TIME_S * 1000);
  if (p >= 1) {
    hitShake.active = false;
    hitShake.lx = 0;
    hitShake.ly = 0;
    return;
  }
  const env = (1 - p) * (1 - p);
  const t = nowMs / 1000;
  hitShake.lx = MACHINE_HIT_SHAKE.AMP_X * env * Math.sin(t * MACHINE_HIT_SHAKE.FREQ);
  hitShake.ly = MACHINE_HIT_SHAKE.AMP_Y * env * Math.sin(t * MACHINE_HIT_SHAKE.FREQ * 1.6 + 1.1);
  g.position.x += hitShake.lx;
  g.position.y += hitShake.ly;
};

const hitRay = new THREE.Raycaster();
const hitNdc = new THREE.Vector2();
let lastMachineHit = -1e9;

// Важно первое пересечение: под пальцем должен оказаться корпус, а не просвечиваемая за ним монета.
function hitsMachineBody(clientX, clientY, sm) {
  const box = renderer.domElement.getBoundingClientRect();
  if (!box.width || !box.height) return false;
  hitNdc.set(
    ((clientX - box.left) / box.width) * 2 - 1,
    -(((clientY - box.top) / box.height) * 2 - 1));
  hitRay.setFromCamera(hitNdc, camera);
  // Автомат стоит на своём слое гашения, а луч по умолчанию читает нулевой.
  hitRay.layers.enableAll();
  const hits = hitRay.intersectObject(sm.group, true);
  if (!hits.length) return false;
  const nodes = new Set(MACHINE_HIT_NODES);
  for (let node = hits[0].object; node; node = node.parent) {
    if (nodes.has(node.name)) return true;
  }
  return false;
}

sceneState.hitMachine = (clientX, clientY) => {
  const sm = sceneState.sm;
  if (!MACHINE_HIT_ENABLED || !sm || !sm.group || !sm.group.visible) return false;
  const now = performance.now();
  if (now - lastMachineHit < MACHINE_HIT_COOLDOWN_MS) return false;
  if (!hitsMachineBody(clientX, clientY, sm)) return false;
  lastMachineHit = now;
  if (MACHINE_HIT_SHAKE.ENABLED) {
    hitShake.active = true;
    hitShake.t0 = now;
  }
  sm.tauntSpin();
  if (MACHINE_HIT_WORDS.length) {
    const word = MACHINE_HIT_WORDS[Math.floor(Math.random() * MACHINE_HIT_WORDS.length)];
    sceneState.ui?.showFlash(word, MACHINE_HIT_WORD_MS);
  }
  if (MACHINE_HIT_SOUND) playSound(MACHINE_HIT_SOUND);
  if (MACHINE_HIT_STREAK.ENABLED) onModelAction?.('machine:hit');
  return true;
};

// --- Вспышка экрана ---------------------------------------------------------
const flash = { t: -1, from: 0, level: 0, rise: 0.05, fall: 0.2, a: 0 };
let flashMesh = null;

function buildFlash() {
  if (!FLASH_ENABLED || flashMesh || !camera) return;
  const geo = new THREE.PlaneGeometry(FLASH_SIZE[0], FLASH_SIZE[1]);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(FLASH_COLOR),
    transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending,
    depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  });
  flashMesh = new THREE.Mesh(geo, mat);
  flashMesh.name = 'ScreenFlash';
  // 0.3: ближе — и при наклоне полотна часть кадра осталась бы непокрытой.
  flashMesh.position.set(0, 0, -0.3);
  flashMesh.renderOrder = 999;
  // Камера обязана числиться в сцене: тогда полотно живёт в её матрице.
  scene.add(camera);
  camera.add(flashMesh);
}

sceneState.flashScreen = (matches) => {
  if (!FLASH_ENABLED) return;
  const i = Math.min(Math.max(matches, 0), FLASH_LEVELS.length - 1);
  const peak = FLASH_LEVELS[i];
  if (!(peak > 0)) return;
  // Перезапуск от текущей яркости: третий барабан не должен гасить хвост второго.
  flash.from = flash.a;
  flash.level = Math.max(peak, flash.a);
  flash.rise = FLASH_RISE_S[i];
  flash.fall = FLASH_FALL_S[i];
  flash.t = 0;
};

const updateFlash = (dt) => {
  if (!flashMesh) return;
  if (flash.t < 0) {
    if (flash.a !== 0) flash.a = 0;
  } else {
    flash.t += dt;
    if (flash.t <= flash.rise) {
      flash.a = flash.from + (flash.level - flash.from) * (flash.t / Math.max(1e-4, flash.rise));
    } else {
      const p = (flash.t - flash.rise) / Math.max(1e-4, flash.fall);
      if (p >= 1) { flash.t = -1; flash.a = 0; } else flash.a = flash.level * (1 - p);
    }
  }
  if (flashMesh.material.opacity !== flash.a) flashMesh.material.opacity = flash.a;
  flashMesh.visible = flash.a > 0;
};

// --- Цель втягивания призов -------------------------------------------------
// Цель считается каждый кадр: очередь сходится в плашку, даже пока камера возвращается.
const rayV = new THREE.Vector3();

function collectTargetFor(nodeId, hostGroup) {
  return (out) => {
    const node = document.getElementById(nodeId);
    const group = hostGroup();
    if (!node || !group || node.offsetParent === null) return;
    const box = node.getBoundingClientRect();
    if (!box.width || !box.height) return;
    rayV.set(
      ((box.left + box.width / 2) / innerWidth) * 2 - 1,
      -(((box.top + box.height / 2) / innerHeight) * 2 - 1),
      0.5).unproject(camera);
    out.copy(camera.position).addScaledVector(rayV.sub(camera.position).normalize(), PRIZE_COLLECT_DIST);
    group.worldToLocal(out);
  };
}

const slotHost = () => sceneState.sm?.group;
const diceHost = () => sceneState.dm?.group;
const bjHost = () => sceneState.bj?.group;

const coinTarget = collectTargetFor(COIN_STREAM.COLLECT_TARGET, slotHost);
const energyTarget = collectTargetFor(ENERGY_STREAM.COLLECT_TARGET, slotHost);
const ticketTarget = collectTargetFor(TICKET_STREAM.COLLECT_TARGET, slotHost);
const diceCoinTarget = collectTargetFor(DICE_COIN_STREAM.COLLECT_TARGET, diceHost);
const diceTicketTarget = collectTargetFor(DICE_TICKET_STREAM.COLLECT_TARGET, diceHost);
const bjCoinTarget = collectTargetFor(BJ_COIN_STREAM.COLLECT_TARGET, bjHost);

// Порядок задаёт, что игрок увидит первым; id — плашка счёта, какую цифру крутить.
const prizeStreams = (prizes) => [
  prizes?.coins > 0 && sceneState.coinStage
    ? { stage: sceneState.coinStage, count: prizes.coins, id: COIN_STREAM.COLLECT_TARGET } : null,
  prizes?.energy > 0 && sceneState.energyStage
    ? { stage: sceneState.energyStage, count: prizes.energy, id: ENERGY_STREAM.COLLECT_TARGET } : null,
  prizes?.tickets > 0 && sceneState.ticketStage
    ? { stage: sceneState.ticketStage, count: prizes.tickets, id: TICKET_STREAM.COLLECT_TARGET } : null,
].filter(Boolean);

// Время всего потока: старт уступами, последний чип прилетает через сумму.
const collectSpanMs = (count, stagger = PRIZE_COLLECT_STAGGER_S) => Math.round(
  (Math.max(0, count - 1) * stagger + PRIZE_COLLECT_TIME_S) * 1000);

sceneState.hasPrizes = (prizes) => prizeStreams(prizes).length > 0;

// Подъезд начинается по ходу спина: presentResult не должен ехать повторно.
let atReels = false;

sceneState.goToReels = () => {
  const poses = sceneState.poses;
  if (!RESULT_CAM_ENABLED || sceneState.mode !== 'slot' || !poses || !poses.result) {
    return Promise.resolve();
  }
  if (atReels) return Promise.resolve();
  return gotoPose(poses.result, RESULT_CAM_IN_TIME).then(() => {
    atReels = sceneState.mode === 'slot';
  });
};

function resultHoldMs(level) {
  if (level.jackpot) return RESULT_CAM_HOLD_JACKPOT_MS;
  const i = Math.min(Math.max(level.matches | 0, 0), RESULT_CAM_HOLD_MS.length - 1);
  return RESULT_CAM_HOLD_MS[i];
}

// Порядок важен: призы стартуют до спуска на лоток и уходят в счёт на пути обратно в позу режима.
sceneState.presentResult = async (prizes = {}, level = {}) => {
  const poses = sceneState.poses;
  if (!RESULT_CAM_ENABLED || sceneState.mode !== 'slot' || !poses || !poses.result) return;
  // Ждём конца тряски: долли поверх неё утащил бы базу смещения, и кадр дёрнулся бы сам.
  while (shake.active) await waitMs(40);
  if (!atReels) await sceneState.goToReels();
  await waitMs(resultHoldMs(level));
  const streams = prizeStreams(prizes);
  if (streams.length && poses.tray) {
    // Поток стартует до спуска: игрок видит выдачу в разгаре, а не её конец.
    for (const s of streams) s.stage.spawn(s.count);
    // Звук ровно на старте потока; банка и билет безголосы — их записей в реестре нет.
    const coin = streams.find((s) => s.stage === sceneState.coinStage);
    if (COIN_SOUND && coin) {
      const voice = playSound(COIN_SOUND);
      // Затухание по концу сыпания, а не по длине файла: дождь над невидимым лотком читался бы как не выданный выигрыш.
      if (voice && COIN_SOUND_SYNC.ENABLED) {
        const n = Math.min(COIN_STREAM.MAX, Math.max(0, Math.round(coin.count)));
        const pour = (n - 1) * COIN_STREAM.STREAM_STEP_S + COIN_SOUND_SYNC.LAND_S;
        const swept = TRAY_CAM_IN_TIME + TRAY_CAM_HOLD_MS / 1000;
        voice.fadeOut(Math.min(pour, swept), COIN_SOUND_SYNC.FADE_S);
      }
    }
    await gotoPose(poses.tray, TRAY_CAM_IN_TIME);
    await waitMs(TRAY_CAM_HOLD_MS);
    // План полёта отдаётся здесь: счёт в шапке разгоняется со втягиванием, ему нужен и момент старта, и длина.
    sceneState.onCollect?.(streams.map((s) => ({ id: s.id, ms: collectSpanMs(s.count) })));
    for (const s of streams) s.stage.collect();
    await gotoPose(poses.slot, TRAY_CAM_OUT_TIME);
  } else {
    await gotoPose(poses.slot, RESULT_CAM_OUT_TIME);
  }
  atReels = false;
};

sceneState.clearPrizes = () => {
  sceneState.coinStage?.clear();
  sceneState.energyStage?.clear();
  sceneState.ticketStage?.clear();
  sceneState.diceCoinStage?.clear();
  sceneState.diceTicketStage?.clear();
  sceneState.bjCoinStage?.clear();
};

// Счёт трогать рано, пока хоть один приз в полёте; страховка по часам держит ожидание конечным.
sceneState.waitForPrizes = async (timeoutMs = 4000) => {
  const t0 = performance.now();
  while (performance.now() - t0 < timeoutMs) {
    if (!sceneState.coinStage?.isBusy() && !sceneState.energyStage?.isBusy()
      && !sceneState.ticketStage?.isBusy() && !sceneState.diceCoinStage?.isBusy()
      && !sceneState.diceTicketStage?.isBusy() && !sceneState.bjCoinStage?.isBusy()) return;
    await waitMs(50);
  }
};


// Новые кости приходят сами: падением с высоты, а не включением на пустом столе.
async function redropDice(dm) {
  if (!DICE_REDROP.ENABLED) {
    for (const die of dm.dice) die.visible = true;
    return;
  }
  try {
    await dm.dropIn();
  } catch (error) {
    // Сорванное падение не должно оставить стол пустым: пара возвращается на свои места.
    console.error('[gamba] новые кости не упали', error);
    for (const die of dm.dice) die.visible = true;
  }
}

// Награда принадлежит столу, который игрок видит: дилер текущего режима разводит руки на
// GESTURE.HOLD_MS. Зовётся там, где выплата уже решена, а не там, где горсть долетела, —
// иначе жест стартовал бы с задержкой на всё время разлёта монет.
function celebrateDealer() {
  sceneState.dealers?.[sceneState.mode]?.celebrate?.();
}

// Проигрыш тот же стол, что и награда: насмешку показывает дилер текущего режима, и
// только когда она настроена (DEALER.LOSS.ENABLED). Момент — решение о провале, а не
// уход ставки в стойку: иначе смех стартовал бы с задержкой на всю анимацию фишек.
function mockDealer() {
  sceneState.dealers?.[sceneState.mode]?.mock?.();
}

// Приветствие принадлежит первому заходу за стол: игрок, который приходит сюда третий
// раз, танцующего дилера уже видел. Поэтому имена столов копятся в greeted — и только
// GREET.ON_EVERY_SWITCH: true возвращает встречу на каждый переход.
const greeted = new Set();

function greetDealer(mode) {
  const greet = DEALER.GREET;
  if (!greet || greet.ENABLED === false) return;
  if (greet.ON_EVERY_SWITCH !== true && greeted.has(mode)) return;
  greeted.add(mode);
  sceneState.dealers?.[mode]?.greet?.();
}

// Порядок финиша: кость взрывается призом → горсть уходит в счёт → на пустой стол сверху
// падают новые кости. Каждый шаг ждёт предыдущий, иначе следующий обрывает кадр на середине
// движения. Сантиметры зовут билеты и вытесняют фишки: на один исход один поток, иначе
// горсть за деньги спорит с той самой цифрой, ради которой бросок и ждали.
sceneState.showDiceWin = async (award, length = 0) => {
  const dm = sceneState.dm;
  const useTicket = DICE_TICKET_STREAM.ENABLED && length > 0 && !!sceneState.diceTicketStage;
  const cfg = useTicket ? DICE_TICKET_STREAM : DICE_COIN_STREAM;
  const stage = useTicket ? sceneState.diceTicketStage : sceneState.diceCoinStage;
  const units = useTicket ? length : award;
  // Нечего выдавать — бросок проигран, и дилер над ним насмехается. Решение живёт здесь, а
  // не в game.js: сюда приходит уже посчитанная выплата, и та же точка решает награду.
  if (!(units > 0)) {
    mockDealer();
    return false;
  }
  // Жест идёт от выплаты, а не от горсти: с выключенным потоком награда всё равно есть.
  celebrateDealer();
  if (!cfg.ENABLED || !stage || !dm) return false;
  const points = dm.dice.map((die) => die.position.clone());
  const count = Math.round(units * cfg.PER_AWARD);
  const n = stage.burst(count, points);
  if (!n) return false;
  // Звук остаётся монетным: билета в реестре нет, и в автомате бумажка тоже безголоса.
  if (!useTicket && DICE_COIN_SOUND) {
    const fill = Math.min(1, n / DICE_COIN_SOUND_SCALE.FULL_AT);
    playSound(DICE_COIN_SOUND, {
      volume: DICE_COIN_SOUND_SCALE.ENABLED
        ? DICE_COIN_SOUND_SCALE.MIN + (DICE_COIN_SOUND_SCALE.MAX - DICE_COIN_SOUND_SCALE.MIN) * fill
        : 1,
    });
  }
  // Кости гаснут в том же кадре, что и взрыв: целая пара на разлетевшейся кости выглядит багом отрисовки.
  for (const die of dm.dice) die.visible = false;
  try {
    // Куча должна улечься до втягивания: приз, сорванный на лету, рассыпает весь поток.
    await waitMs(cfg.HOLD_MS);
    sceneState.onCollect?.([{
      id: cfg.COLLECT_TARGET,
      ms: collectSpanMs(n, cfg.COLLECT_STAGGER_S),
    }]);
    stage.collect();
    await sceneState.waitForPrizes();
  } finally {
    // Стол освобождается в finally: при оборванной горсти кости не должны остаться скрытыми.
    await redropDice(dm);
  }
  return true;
};

// Ставка на сукне решает исход вместе с картами: в плюсе горстка бьёт фишками по тому
// же сценарию, что кость (взрыв → горка → втягивание в счёт), в провале схлопывается в
// точку, в ничьей уезжает обратно в стойку. Горстка гаснет в кадре взрыва: целая башня над
// разлетающимися жетонами читалась бы как вторая ставка, а не как сыгранная.
async function bjBetToCoins(bm, stage, award) {
  // Ставка обязана лежать на сукне: с выключенным BET_SPOT нечего ни гасить, ни взрывать —
  // жетоны ударили бы по стойке, а прежний стол фишек от ставки не знает.
  if (!bm.vanishBet()) return false;
  const from = bm.betPosition();
  if (!from) return false;
  const count = Math.round(award * BJ_COIN_STREAM.PER_AWARD);
  const n = stage.burst(count, [from]);
  if (!n) {
    bm.releaseBet();
    return false;
  }
  if (BJ_COIN_SOUND) {
    const fill = Math.min(1, n / BJ_COIN_SOUND_SCALE.FULL_AT);
    playSound(BJ_COIN_SOUND, {
      volume: BJ_COIN_SOUND_SCALE.ENABLED
        ? BJ_COIN_SOUND_SCALE.MIN + (BJ_COIN_SOUND_SCALE.MAX - BJ_COIN_SOUND_SCALE.MIN) * fill
        : 1,
    });
  }
  try {
    // Куча обязана улечься до втягивания: сорванный на лету приз рассыпает весь поток.
    await waitMs(BJ_COIN_STREAM.HOLD_MS);
    sceneState.onCollect?.([{
      id: BJ_COIN_STREAM.COLLECT_TARGET,
      ms: collectSpanMs(n, BJ_COIN_STREAM.COLLECT_STAGGER_S),
    }]);
    stage.collect();
    await sceneState.waitForPrizes();
  } finally {
    // Монеты дошли или оборвались — горстка в любом случае возвращается в стойку, иначе
    // следующего раунда игрок не сделает той же фишкой.
    bm.releaseBet();
  }
  return true;
}

sceneState.showBJWin = (award) => {
  const bm = sceneState.bj;
  const stage = sceneState.bjCoinStage;
  if (!(award > 0)) return Promise.resolve(false);
  // Жест привязан к выплате, а не к горсти: с выключенным BJ_COIN_STREAM награда всё
  // равно есть, и дилер обязан её отметить.
  celebrateDealer();
  if (!BJ_COIN_STREAM.ENABLED || !bm || !stage) return Promise.resolve(false);
  return bjBetToCoins(bm, stage, award);
};

// Провал: ставка просто уходит со стола, а домой встаёт без движения — игрок смотрит на
// карты и баннер, а возвращения горстки в стойку через весь кадр он не заметил бы.
sceneState.loseBJBet = async () => {
  const bm = sceneState.bj;
  // Насмешка идёт от проигранной раздачи, а не от горстки на сукне: с выключенным
  // BET_SPOT ставка не исчезает, но проигрыш от этого проигрышем быть не перестаёт.
  mockDealer();
  if (!bm || !bm.vanishBet()) return false;
  await waitMs(((BJ_CHIPS.BET_SPOT && BJ_CHIPS.BET_SPOT.VANISH_TIME_S) || 0) * 1000 + 40);
  bm.releaseBet();
  return true;
};

// Ничья: деньги равны, и фишки остаются игрока — они едут в стойку тем же поездом, что
// пришли. Ставка на столе при этом держится до конца фразы сервера, а не до баннера.
sceneState.returnBJBet = () => Promise.resolve(!!sceneState.bj?.returnBet());

// DICE_RESULT_CAM_TILT_DEG > 0: у вертикального взгляда up камеры совпадает с направлением,
// и кадр проворачивается скачком.
function diceTopPose() {
  const dm = sceneState.dm;
  if (!dm || !dm.dice.length) return null;
  const aspect = innerWidth / innerHeight;
  if (!Number.isFinite(aspect) || aspect <= 0) return null;

  const tilt = THREE.MathUtils.degToRad(DICE_RESULT_CAM_TILT_DEG);
  const back = new THREE.Vector3(0, Math.cos(tilt), Math.sin(tilt));
  const up = new THREE.Vector3(0, Math.sin(tilt), -Math.cos(tilt));
  const right = new THREE.Vector3(1, 0, 0);
  const q = dm.group.quaternion;
  back.applyQuaternion(q);
  up.applyQuaternion(q);
  right.applyQuaternion(q);

  const tanV = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV) / 2);
  const tanH = tanV * aspect;

  const centers = dm.dice.map((die) => die.getWorldPosition(new THREE.Vector3()));
  const target = centers[0].clone();
  for (let i = 1; i < centers.length; i += 1) target.add(centers[i]);
  target.multiplyScalar(1 / centers.length);

  // Углы повёрнутой сетки, а не описанная сфера: сфера завышает габарит вдвое и уводит камеру назад.
  const corners = [];
  for (const die of dm.dice) {
    die.updateWorldMatrix(true, false);
    const box = die.geometry.boundingBox;
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          corners.push(new THREE.Vector3(x, y, z).applyMatrix4(die.matrixWorld));
        }
      }
    }
  }

  let dist = 0;
  for (const c of corners) {
    const off = c.clone().sub(target);
    dist = Math.max(dist,
      Math.abs(off.dot(right)) / tanH + off.dot(back),
      Math.abs(off.dot(up)) / tanV + off.dot(back));
  }
  if (!(dist > 0) || !Number.isFinite(dist)) return null;
  return {
    pos: target.clone().addScaledVector(back, dist * DICE_RESULT_CAM_MARGIN),
    target,
    dist: dist * DICE_RESULT_CAM_MARGIN,
  };
}

sceneState.presentDiceResult = async () => {
  const poses = sceneState.poses;
  if (!DICE_RESULT_CAM_ENABLED || sceneState.mode !== 'dice' || !poses) return;
  const pose = diceTopPose();
  if (!pose) return;
  await gotoPose(pose, DICE_RESULT_CAM_IN_TIME);
  if (sceneState.mode !== 'dice') return;
  await waitMs(DICE_RESULT_CAM_HOLD_MS);
  if (sceneState.mode !== 'dice' || !poses.dice) return;
  await gotoPose(poses.dice, DICE_RESULT_CAM_OUT_TIME);
};

// Подъезд к раздаче растёт из взгляда общего кадра: своя ось up провернула бы сукно
// вокруг направления взгляда, поэтому наклон добавляется поворотом вокруг правой оси
// кадра — она остаётся той же, и горизонт стола не съезжает набок. Габарит берётся по
// описанному ящику карт, а не по сфере: карты лежат плашмя, и сфера завысила бы
// дистанцию вдвое.
function bjResultPose() {
  const bj = sceneState.bj;
  const poses = sceneState.poses;
  if (!bj || !poses || !poses.bj) return null;
  const box = bj.cardsBox();
  if (!box || box.isEmpty()) return null;
  if (BJ_RESULT_CAM.INCLUDE_DECK && bj.deck) {
    box.expandByPoint(bj.deck.getWorldPosition(new THREE.Vector3()));
  }
  // Горстка ставки лежит над рамкой дилера — за габаритом карт, и без неё подъезд резал бы
  // ставку по верхнему краю кадра именно там, где игрок ждёт деньги.
  if (BJ_RESULT_CAM.INCLUDE_BET && bj.betTopPoint) {
    const bet = bj.betTopPoint();
    if (bet) box.expandByPoint(bet);
  }
  const aspect = innerWidth / innerHeight;
  if (!Number.isFinite(aspect) || aspect <= 0) return null;

  const target = box.getCenter(new THREE.Vector3());
  const back = poses.bj.pos.clone().sub(poses.bj.target).normalize();
  const axis = Math.abs(back.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(axis, back).normalize();
  back.applyAxisAngle(right, -THREE.MathUtils.degToRad(BJ_RESULT_CAM.TILT_DEG));
  const up = new THREE.Vector3().crossVectors(back, right).normalize();

  const tanV = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV) / 2);
  const tanH = tanV * aspect;
  const size = box.getSize(new THREE.Vector3());

  let dist = 0;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const off = new THREE.Vector3(size.x * sx / 2, size.y * sy / 2, size.z * sz / 2);
        dist = Math.max(dist,
          Math.abs(off.dot(right)) / tanH + off.dot(back),
          Math.abs(off.dot(up)) / tanV + off.dot(back));
      }
    }
  }
  if (!(dist > 0) || !Number.isFinite(dist)) return null;
  return {
    pos: target.clone().addScaledVector(back, dist * BJ_RESULT_CAM.MARGIN),
    target,
    dist: dist * BJ_RESULT_CAM.MARGIN,
  };
}

// Камера едет к картам и остаётся там до конца ходки: игрок читает свою руку, а не
// общий кадр стола, поэтому обратный заезд — отдельный вызов, а не пауза в этом.
sceneState.goToBJCards = async () => {
  if (!BJ_RESULT_CAM.ENABLED || sceneState.mode !== 'bj') return;
  const pose = bjResultPose();
  if (!pose) return;
  await gotoPose(pose, BJ_RESULT_CAM.IN_TIME);
};

sceneState.leaveBJCards = async () => {
  const poses = sceneState.poses;
  if (!BJ_RESULT_CAM.ENABLED || !poses || !poses.bj) return;
  await gotoPose(poses.bj, BJ_RESULT_CAM.OUT_TIME);
};

const lerp = (a, b, t) => a + (b - a) * t;
const sphericalOf = (pose) => new THREE.Spherical().setFromVector3(pose.pos.clone().sub(turnPivot));

// --- Гашение сцен при смене режима -------------------------------------------
// Окружение в three глобальное: его яркость держит более светлая сцена, а envMapIntensity возвращает долю каждому материалу.
const LAYER_SLOT = 1;
const LAYER_DICE = 2;
const LAYER_BJ = 3;
// Слои и уровни перечисляются по MODE_ORDER: третья сцена обязана гаснуться по
// тому же закону, что две прежние, а не отдельной веткой.
const STAGE_LAYERS = { slot: LAYER_SLOT, dice: LAYER_DICE, bj: LAYER_BJ };
// Автомат — хозяин сцены: он не прячется даже на нуле уровня, иначе из кадра
// вместе со светом ушёл бы тёмный силуэт корпуса.
const SIDE_STAGES = MODE_ORDER.filter((key) => key !== 'slot');
const stageGroups = { slot: null, dice: null, bj: null };
const stageMats = { slot: null, dice: null, bj: null };
const stageLights = { slot: [], dice: [], bj: [] };
// model_ui сам пишет opacity обводки каждый кадр: гасить её через ui.setLevel, а не через material.opacity.
const uiDrivenMats = new Set();
const fadeCollected = { slot: false, dice: false, bj: false };
const fade = { slot: 1, dice: 1, bj: 1 };

function isolateStage(group, layer) {
  if (MODE_FADE_ENABLED) group.traverse((o) => o.layers.set(layer));
}

// Базы снимаются ровно раз до гашения: иначе базой станет уже погасшая лампа.
function collectStageFade(key) {
  if (fadeCollected[key]) return;
  const group = stageGroups[key];
  if (!group) return;
  uiDrivenMats.clear();
  if (sceneState.ui?.materials) for (const m of sceneState.ui.materials) uiDrivenMats.add(m);
  const mats = [];
  const lights = [];
  group.traverse((o) => {
    if (o.isLight) lights.push({ light: o, base: o.intensity });
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m || mats.includes(m)) continue;
      mats.push(m);
      m.userData.__fade = {
        color: m.color ? m.color.clone() : null,
        opacity: m.opacity,
        emissiveIntensity: m.emissiveIntensity,
        envMapIntensity: m.envMapIntensity,
      };
    }
  });
  stageMats[key] = mats;
  stageLights[key] = lights;
  fadeCollected[key] = true;
}

function applyStageFade() {
  const on = MODE_FADE_ENABLED;
  const envLv = on ? Math.max(...MODE_ORDER.map((key) => fade[key])) : 1;
  sceneState.scene.environmentIntensity = ENV_INTENSITY * envLv;
  for (const key of MODE_ORDER) {
    const lv = on ? fade[key] : 1;
    for (const e of stageLights[key]) e.light.intensity = e.base * lv;
    for (const m of (stageMats[key] || [])) {
      const b = m.userData.__fade;
      if (!b) continue;
      if (b.color) m.color.copy(b.color).multiplyScalar(lv);
      if (m.transparent && !uiDrivenMats.has(m)) m.opacity = b.opacity * lv;
      if (m.emissiveIntensity !== undefined) m.emissiveIntensity = b.emissiveIntensity * lv;
      if (b.envMapIntensity) m.envMapIntensity = b.envMapIntensity * (envLv > 0 ? lv / envLv : 1);
    }
  }
  sceneState.ui?.setLevel?.(on ? fade.slot : 1);
}

sceneState.fade = fade;
sceneState.applyStageFade = applyStageFade;
sceneState.updateStageFade = updateStageFade;

function fadeTargets() {
  const want = {};
  for (const key of MODE_ORDER) want[key] = key === sceneState.mode ? 1 : MODE_FADE_DARK;
  return want;
}

function updateStageFade(dt) {
  if (!MODE_FADE_ENABLED) {
    for (const key of SIDE_STAGES) if (stageGroups[key]) stageGroups[key].visible = sceneState.mode === key;
    return;
  }
  const want = fadeTargets();
  const step = dt / Math.max(0.01, MODE_FADE_TIME);
  let moved = false;
  for (const key of MODE_ORDER) {
    const v = fade[key];
    const d = want[key] - v;
    // Встречная сцена разгорается только после темноты уходящей (MODE_FADE_LAG): иначе в кадре горят оба зала.
    if (d > 0 && MODE_ORDER.some((other) => other !== key && fade[other] > MODE_FADE_LAG)) continue;
    if (Math.abs(d) <= Math.abs(step)) { fade[key] = want[key]; moved = moved || d !== 0; continue; }
    fade[key] = v + Math.sign(d) * step;
    moved = true;
  }
  // Снимаем только при реальном гашении: на лаге кости пропали бы до конца перехода, и кадр стал бы чёрным.
  if (moved) {
    for (const key of SIDE_STAGES) {
      if (fade[key] <= 0 && want[key] <= 0 && stageGroups[key]) stageGroups[key].visible = false;
    }
    applyStageFade();
  }
}

export function setMode(mode) {
  const poses = sceneState.poses;
  if (!poses || !poses[mode] || !poses[sceneState.mode]) return Promise.resolve();
  if (mode === sceneState.mode && !turn.active) return Promise.resolve();
  const to = poses[mode];
  const from = poses[sceneState.mode];
  sceneState.mode = mode;
  // Поза режима сменилась: подъезд к барабанам больше не сделан, а старые призы остались чужим кадром.
  atReels = false;
  sceneState.clearPrizes?.();
  if (stageGroups[mode]) stageGroups[mode].visible = true;
  cancelDolly();
  turn.active = true;
  turn.t0 = performance.now();
  turn.from = sphericalOf(from);
  turn.to = sphericalOf(to);
  turn.fromTarget = from.target.clone();
  turn.toTarget = to.target.clone();
  // Встреча игрока — уже на месте, а не в развороте: подъезд камеры идёт DICE_TURN_TIME,
  // и засечённое от касания вкладки приветствие отиграло бы четверть танца боком.
  return new Promise((res) => { turn.onDone = res; }).then(() => { greetDealer(mode); });
}

sceneState.updateTurn = (nowMs) => {
  if (turn.active) {
    // Прогресс зажат в [0, 1]: проснувшаяся вкладка даёт кадр раньше t0, а отрицательный p выводит камеру за сцену.
    const p = Math.min(1, Math.max(0, (nowMs - turn.t0) / (DICE_TURN_TIME * 1000)));
    const e = camEase(p);
    turnSph.set(
      lerp(turn.from.radius, turn.to.radius, e),
      lerp(turn.from.phi, turn.to.phi, e),
      lerp(turn.from.theta, turn.to.theta, e));
    camera.position.setFromSpherical(turnSph).add(turnPivot);
    turnTarget.lerpVectors(turn.fromTarget, turn.toTarget, e);
    camera.lookAt(turnTarget);
    camTarget.copy(turnTarget);
    if (p >= 1) {
      turn.active = false;
      // Лоток здесь не снимается: гашение уберёт группу на нуле уровня, иначе исчезновение случится на ходу.
      const cb = turn.onDone;
      turn.onDone = null;
      cb && cb();
    }
  }
  if (dolly.active) {
    const p = Math.min(1, Math.max(0, (nowMs - dolly.t0) / dolly.dur));
    const e = camEase(p);
    camera.position.lerpVectors(dolly.fromPos, dolly.toPos, e);
    camTarget.lerpVectors(dolly.fromTgt, dolly.toTgt, e);
    camera.lookAt(camTarget);
    if (p >= 1) {
      dolly.active = false;
      const cb = dolly.onDone;
      dolly.onDone = null;
      cb && cb();
    }
  }
};

export function setModelActionHandler(handler) { onModelAction = handler; }

// Блик — отдельная плоскость перед стеклом: у стекла в GLB нет UV, а текстура двоила бы полосы о заднюю грань.
function applyGlassShine(sm) {
  const glass = sm.nodes.ReelGlass;
  if (!glass) return;
  let pane = null;
  glass.traverse((o) => { if (o.isMesh) pane = o; });
  if (!pane) return;

  if (GLASS_SHINE_ENABLED) {
    for (const m of [].concat(pane.material)) {
      m.opacity = GLASS_OPACITY;
      m.roughness = GLASS_ROUGHNESS;
      m.clearcoat = GLASS_CLEARCOAT;
      m.clearcoatRoughness = GLASS_CLEARCOAT_ROUGHNESS;
      m.envMapIntensity = GLASS_ENV_INTENSITY;
      m.needsUpdate = true;
    }
  }
  if (!GLASS_GLINT_ENABLED) return;

  pane.geometry.computeBoundingBox();
  const bb = pane.geometry.boundingBox;
  const w = (bb.max.x - bb.min.x) * GLASS_GLINT_INSET;
  const h = (bb.max.z - bb.min.z) * GLASS_GLINT_INSET;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const angle = THREE.MathUtils.degToRad(GLASS_GLINT_ANGLE_DEG);
  for (const band of GLASS_GLINT_BANDS) {
    ctx.save();
    ctx.translate(canvas.width * band.at, canvas.height / 2);
    ctx.rotate(angle);
    const px = band.width * canvas.width;
    const half = canvas.height * 1.5;
    const grad = ctx.createLinearGradient(-px / 2, 0, px / 2, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, `rgba(255,255,255,${band.alpha})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-px / 2, -half, px, half * 2);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;

  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: GLASS_GLINT_OPACITY,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
  plane.name = 'ReelGlassGlint';
  plane.position.set((bb.min.x + bb.max.x) / 2, bb.max.y + 0.0015, (bb.min.z + bb.max.z) / 2);
  plane.rotation.x = -Math.PI / 2;   // нормаль плоскости +z смотрит в локальную +y стекла
  plane.renderOrder = pane.renderOrder + 1;
  glass.add(plane);

  sceneState.updateGlass = (dt) => {
    if (GLASS_GLINT_DRIFT) tex.offset.x = (tex.offset.x + dt * GLASS_GLINT_DRIFT) % 1;
  };
}

function setupShadows(sm, key) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  key.castShadow = true;
  key.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  key.shadow.radius = SHADOW_SOFTNESS;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = SHADOW_NORMAL_BIAS;
  const cam = key.shadow.camera;
  cam.near = 0.2;
  cam.far = 3;
  cam.left = -0.8;
  cam.right = 0.8;
  cam.top = 0.8;
  cam.bottom = -0.8;

  sm.group.traverse((o) => {
    if (!o.isMesh) return;
    const mats = [].concat(o.material);
    if (mats.some((m) => m && m.transparent)) return;
    o.castShadow = true;
    o.receiveShadow = true;
  });
}

// Замер: первый кадр в костях шёл 337 мс против 5 мс соседних — программы материалов собираются лениво, на первом видимом кадре.
// Прогреваются оба расклада света: renderer.compile собирает лампы по видимости, а со снятым лотком их меньше.
// Кадр берётся из габарита лотка, а не из позы режима: на фоновой вкладке с нулевым размером окна она пустая.
// ?debug=1: на телефоне консоли нет, поэтому счётчики выводятся на экран. gl.getError
// читается после кадра и очищается самим чтением — это единственный способ увидеть
// молчаливый OUT_OF_MEMORY, который три.js не проверяет ни в одном месте.
function memProbe() {
  const gl = renderer.getContext();
  const info = renderer.info;
  return {
    textures: info.memory.textures,
    geometries: info.memory.geometries,
    programs: (info.programs || []).length,
    calls: info.render.calls,
    lost: gl.isContextLost(),
    err: gl.getError(),
    maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    maxRb: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
    dpr: renderer.getPixelRatio(),
    size: `${renderer.domElement.width}x${renderer.domElement.height}`,
    env: scene.environment ? Number(scene.environmentIntensity.toFixed(2)) : null,
    stages: MODE_ORDER.map((key) => {
      const g = stageGroups[key];
      return `${key}${g && g.visible ? '·' : '×'}${fade[key].toFixed(2)}`;
    }).join(' '),
  };
}

function mountMemProbe() {
  window.__gambaMem = memProbe;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:8px;top:70px;z-index:99;font:11px/1.45 ui-monospace,SFMono-Regular,monospace;'
    + 'color:#ffd75e;background:rgba(0,0,0,.62);padding:6px 8px;white-space:pre;border-radius:4px';
  document.body.appendChild(box);
  // Тап по плашке перезагружает в GPU карты корпуса: чёрный участок ожил — значит
  // аллокация не удала под давлением памяти; остался — карта битая или материал слепой.
  box.addEventListener('click', () => {
    const mat = sceneState.sm && sceneState.sm.nodes.Lever && sceneState.sm.nodes.Lever.material;
    if (!mat) return;
    for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap]) {
      if (t) t.needsUpdate = true;
    }
    box.dataset.retried = String(Date.now());
  });
  setInterval(() => {
    const p = memProbe();
    box.textContent = `tex ${p.textures} geo ${p.geometries} prog ${p.programs} draw ${p.calls}\n`
      + `dpr ${p.dpr} кадр ${p.size} maxTex ${p.maxTex} maxRb ${p.maxRb}\n`
      + `env ${p.env === null ? 'НЕТ' : p.env} залы ${p.stages}\n`
      + `lost ${p.lost ? 'ДА' : 'нет'} glError ${p.err}`
      + (p.err === 1285 ? ' ← НЕ ХВАТИЛО ПАМЯТИ' : p.err ? ' ← ОТКАЗ ДРАЙВЕРА' : '');
  }, 1000);
}

function primeDiceStage() {
  const dm = sceneState.dm;
  const fit = sceneState.diceFit;
  if (!dm || !fit) return;
  const saved = {
    pos: camera.position.clone(),
    target: camTarget.clone(),
    visible: dm.group.visible,
    slot: fade.slot,
    dice: fade.dice,
  };
  // Нужен именно рендер, а не только compile: текстуры и вершины грузятся на GPU при отрисовке.
  const target = fit.center.clone();
  const dir = new THREE.Vector3(...CAMERA_POSITION).normalize();
  const dist = fit.radius / Math.sin(THREE.MathUtils.degToRad(CAMERA_FOV) / 2);
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.lookAt(target);
  camTarget.copy(target);
  try {
    for (const lit of [true, false]) {
      dm.group.visible = lit;
      fade.slot = lit ? MODE_FADE_DARK : 1;
      fade.dice = lit ? 1 : MODE_FADE_DARK;
      applyStageFade();
      renderer.compile(scene, camera);
      sceneState.tick(PRIME_DICE_DT, performance.now());
    }
  } finally {
    dm.group.visible = saved.visible;
    fade.slot = saved.slot;
    fade.dice = saved.dice;
    applyStageFade();
    camera.position.copy(saved.pos);
    camera.lookAt(saved.target);
    camTarget.copy(saved.target);
  }
}

export async function initScene() {
  const wrap = document.getElementById('scene-wrap');

  // Мультисэмпл канвы нужен только когда сцена пишется прямо в неё: под постпроходом
  // геометрия уходит в собственную цель, и на канве остаётся полноэкранный квад.
  renderer = new THREE.WebGLRenderer({ antialias: !CHROMATIC.ENABLED, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE_BRANCH ? MOBILE_QUALITY.PIXEL_RATIO : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  wrap.appendChild(renderer.domElement);
  // renderer наружу для проверки кадров вручную: в скрытой вкладке цикл отрисовки стоит.
  sceneState.renderer = renderer;

  // Кадр либо идёт через постпроход, либо рисуется прямо на канву — как до него.
  // Отказ (не создалась цель рендера, кончилась видеопамять) не должен ронять сцену.
  let renderFrame = () => renderer.render(scene, camera);
  if (CHROMATIC.ENABLED) {
    try {
      sceneState.chromatic = createChromaticAberration({
        renderer,
        cfg: MOBILE_BRANCH ? { ...CHROMATIC, SAMPLES: MOBILE_QUALITY.CHROMATIC_SAMPLES } : CHROMATIC,
      });
      renderFrame = () => sceneState.chromatic.render(scene, camera);
    } catch (error) {
      console.error('[gamba] хромическая аберрация не поднялась, кадр идёт без неё', error);
    }
  }

  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(CAMERA_FOV, innerWidth / innerHeight, 0.05, 20);
  // Камера видит все слои: гашение разводит по слоям свет, а не видимость объектов.
  camera.layers.enableAll();
  camera.position.set(...CAMERA_POSITION);
  camera.lookAt(0, 0, 0);
  sceneState.camera = camera;
  sceneState.scene = scene;

  const sm = await createSlotMachine({
    renderer, scene,
    modelUrl: MODEL_URL,
    tune: {
      SPIN_DURATION, REEL_STOP_STAGGER, ANIM_DEADLINE_FACTOR,
      SPIN_LOOP_ENABLED, SPIN_LOOP_TURN_S,
      REEL_INERTIA_ENABLED, REEL_OVERSHOOT_DEG, REEL_SETTLE_TIME, REEL_LAND_LEAD_S,
      LEVER_ENABLED, LEVER_PULL_DEG, LEVER_DIRECTION, LEVER_REST_DEG, LEVER_PIVOT,
      TAUNT: MACHINE_HIT_SPIN,
      ENV_INTENSITY,
    },
  });
  scene.add(sm.group);
  stageGroups.slot = sm.group;
  sceneState.sm = sm;
  sceneState.ready = true;

  // Свет живёт в группе автомата: его локальная +z — фасад, поэтому направления верны при любом развороте корпуса.
  const key = new THREE.DirectionalLight(KEY_LIGHT_COLOR, KEY_LIGHT_INTENSITY);
  key.position.set(...KEY_LIGHT_DIR);
  sm.group.add(key);

  if (RIM_LIGHT_INTENSITY > 0) {
    const rim = new THREE.DirectionalLight(RIM_LIGHT_COLOR, RIM_LIGHT_INTENSITY);
    rim.position.set(...RIM_LIGHT_DIR);
    sm.group.add(rim);
  }

  const machineHemi = new THREE.HemisphereLight(HEMI_SKY_COLOR, HEMI_GROUND_COLOR, HEMI_INTENSITY);
  sm.group.add(machineHemi);

  if (REEL_BACKDROP_ENABLED) {
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(...REEL_BACKDROP.size),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(REEL_BACKDROP.color), toneMapped: false }));
    wall.name = 'ReelBackdrop';
    wall.position.set(...REEL_BACKDROP.center);
    sm.group.add(wall);
  }

  // Меняется только материал рамы: фасад сидит в запечённой текстуре корпуса и остаётся нетронутым.
  const frame = sm.nodes.WindowFrame;
  if (frame && WINDOW_FRAME_TINT) {
    frame.traverse((obj) => {
      if (!obj.isMesh) return;
      for (const m of [].concat(obj.material)) m.color.set(WINDOW_FRAME_TINT);
    });
  }

  applyGlassShine(sm);

  if (MACHINE_SHADOW_ENABLED) setupShadows(sm, key);

  const azimuth = Math.atan2(CAMERA_POSITION[0], CAMERA_POSITION[2]);
  const baseYaw = azimuth * MACHINE_FACE_FACTOR;
  const swayRad = THREE.MathUtils.degToRad(IDLE_SWAY_DEG);

  // Базы доворота боковых столов: маятник прибавляется к ним, а не заменяет их.
  const sideBaseYaw = { dice: 0, bj: 0 };
  // В противофазе столы качаются затем, чтобы два стола не выглядели одним предметом
  // на время свайпа, когда оба в кадре.
  const sideSwayPhaseDeg = { dice: 0, bj: STAGE_SWAY.PHASE_DEG };
  const sideSwayW = { dice: 1, bj: 1 };

  // На спину маятник гаснет плавно (IDLE_SWAY_FADE_S): мгновенная остановка на середине фазы оставляет в кадре видимый наклон.
  const sway = { w: 1 };

  sceneState.applyIdleSway = (nowMs, dt) => {
    if (!IDLE_SWAY_ENABLED) {
      sm.group.rotation.y = baseYaw;
    } else {
      const want = IDLE_SWAY_STOP_ON_SPIN && sm.isSpinning() ? 0 : 1;
      if (sway.w !== want) {
        const step = Math.max(0, Math.min(1, dt / Math.max(1e-3, IDLE_SWAY_FADE_S)));
        sway.w = want > sway.w ? Math.min(1, sway.w + step) : Math.max(0, sway.w - step);
      }
      const phase = nowMs / 1000 * (2 * Math.PI / IDLE_SWAY_PERIOD_S);
      sm.group.rotation.y = baseYaw + swayRad * sway.w * Math.sin(phase);
    }

    if (!STAGE_SWAY.ENABLED) {
      for (const key of ['dice', 'bj']) {
        if (stageGroups[key]) stageGroups[key].rotation.y = sideBaseYaw[key];
      }
      return;
    }
    const busy = { dice: !!sceneState.dm?.isBusy(), bj: !!sceneState.bj?.isActive() };
    for (const key of ['dice', 'bj']) {
      const group = stageGroups[key];
      if (!group) continue;
      const want = STAGE_SWAY.STOP_ON_ROUND && busy[key] ? 0 : 1;
      if (sideSwayW[key] !== want) {
        const step = Math.max(0, Math.min(1, dt / Math.max(1e-3, STAGE_SWAY.FADE_S)));
        sideSwayW[key] = want > sideSwayW[key]
          ? Math.min(1, sideSwayW[key] + step)
          : Math.max(0, sideSwayW[key] - step);
      }
      const phase = nowMs / 1000 * (2 * Math.PI / STAGE_SWAY.PERIOD_S)
        + THREE.MathUtils.degToRad(sideSwayPhaseDeg[key]);
      group.rotation.y = sideBaseYaw[key]
        + THREE.MathUtils.degToRad(STAGE_SWAY.DEG) * sideSwayW[key] * Math.sin(phase);
    }
  };

  sm.group.rotation.y = baseYaw;
  sm.group.updateMatrixWorld(true);

  // Лоток обязан попасть в сцену до первого кадрирования: иначе поза «кости» считается по пустоте.
  if (DICE_ENABLED) {
    const dm = await createDiceStage({
      modelUrl: DICE_URL,
      tableUrl: DICE_TABLE_URL,
      tune: {
        DICE_GRAVITY, DICE_RESTITUTION, DICE_FRICTION, DICE_ROLL_FRICTION,
        DICE_TOSS_HEIGHT, DICE_TOSS_UP, DICE_TOSS_SIDE, DICE_SPIN_SPEED, DICE_SECOND_DELAY,
        DICE_SETTLE_SPEED, DICE_SETTLE_SPIN, DICE_SETTLE_FRAMES, DICE_SETTLE_SNAP_TIME, DICE_PAIR_GAP,
        DICE_PHYSICS, DICE_REDROP,
        DICE_FACE_VALUE, DICE_TRAY, DICE_ALT, DICE_TABLE_FIT, DICE_TABLE_ENV_INTENSITY,
        DICE_TABLE_BAG_DIM, DICE_TABLE_BAG_NODES, DICE_TABLE_FELT, DICE_FELT_SHADE,
        DICE_HINT_ENABLED: DICE_CARDS.DICE_HINT_ENABLED,
        DICE_HINT_SCALE: DICE_CARDS.DICE_HINT_SCALE,
        DICE_HINT_COLOR: DICE_CARDS.DICE_HINT_COLOR,
        DICE_HINT_PERIOD_S: DICE_CARDS.DICE_HINT_PERIOD_S,
        DICE_HINT_AMPLITUDE: DICE_CARDS.DICE_HINT_AMPLITUDE,
      },
    });
    dm.group.position.set(...DICE_STAGE_POS);
    sideBaseYaw.dice = DICE_FACE_CAMERA
      ? Math.atan2(CAMERA_POSITION[0], CAMERA_POSITION[2])
      : THREE.MathUtils.degToRad(DICE_STAGE_YAW_DEG);
    dm.group.rotation.y = sideBaseYaw.dice;
    // Слабым досветом оставлен направленный ключ: иначе бока костей складываются в чёрный силуэт.
    if (DICE_SPOT_ENABLED) {
      const spot = new THREE.SpotLight(
        DICE_SPOT.COLOR, DICE_SPOT.INTENSITY, DICE_SPOT.DISTANCE,
        THREE.MathUtils.degToRad(DICE_SPOT.ANGLE_DEG), DICE_SPOT.PENUMBRA, DICE_SPOT.DECAY);
      spot.position.set(...DICE_SPOT.POS);
      // Без узла-мишени лампа светит в мировой ноль, а лоток стоит в стороне от него.
      spot.target.position.set(...DICE_SPOT.TARGET);
      dm.group.add(spot.target);
      dm.group.add(spot);
    }
    if (DICE_KEY_LIGHT_INTENSITY > 0) {
      const diceKey = new THREE.DirectionalLight(KEY_LIGHT_COLOR, DICE_KEY_LIGHT_INTENSITY);
      diceKey.position.set(...DICE_KEY_LIGHT_DIR);
      dm.group.add(diceKey);
    }
    dm.group.add(new THREE.HemisphereLight(HEMI_SKY_COLOR, HEMI_GROUND_COLOR, DICE_HEMI_INTENSITY));
    // Карты навешиваются до раздачи слоёв и снятия баз: иначе они остались бы на общем свете и не гасли бы со столом.
    if (DICE_CARDS.ENABLED) {
      sceneState.cards = await createCardsStage({
        cfg: DICE_CARDS,
        renderer,
        modelUrl: DICE_CARDS.MODEL_URL,
        tiles: DICE_CHOICES.map((action) => DICE_CARD_TILES[action]),
        // До ответа /gamba/state карта не должна быть безымянной.
        bet: DICE_MODE.BET_FALLBACK,
      });
      dm.group.add(sceneState.cards.group);
      const zone = DICE_CARDS.FIT_ZONE;
      if (zone.ENABLED) {
        // Полоса зеркальна центру площадки: иначе её край смещает центр кадра к игроку, и стол уезжает вверх.
        const cz = DICE_TRAY.center[1];
        const half = zone.NEAR - cz;
        const pad = new THREE.Mesh(new THREE.PlaneGeometry(zone.SIDE * 2, half * 2));
        pad.name = 'DiceCardsFitZone';
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(0, zone.Y, cz);
        pad.visible = false;
        dm.group.add(pad);
        dm.fitObjects.push(pad);
      }
      // Щелчок — обратный вызов в конце пути карты: не разойдётся с веером при правке длительностей; вторая карта звучит тише, чтобы не сложиться в один удар.
      if (CARD_SOUND.ENABLED) {
        sceneState.cards.setOnCue((cue, voice) => {
          // Щёлкает только видимое: состояние стола догоняется на экране автомата, где его нет в кадре.
          if (sceneState.mode !== 'dice') return;
          const name = cue === 'flip' ? CARD_SOUND.FLIP : CARD_SOUND.DEAL;
          if (!name) return;
          const second = CARD_SOUND_SECOND;
          playSound(name, voice > 0 && second.ENABLED
            ? { volume: second.VOLUME, rate: second.RATE }
            : {});
        });
      }
    }
    // Фишки до разложения по слоям и баз: гаснутся вместе со сценой; в fitObjects не попадают намеренно — декор не должен двигать камеру.
    if (DICE_CHIPS.ENABLED) {
      try {
        sceneState.chips = await createChipsDecor({
          cfg: DICE_CHIPS,
          renderer,
          modelUrl: DICE_CHIPS.URL,
        });
        dm.group.add(sceneState.chips.group);
        // Тень вешается на группу лотка, а не фишек: у группы свой масштаб SPAN и доворот.
        if (sceneState.chips.shadow) dm.group.add(sceneState.chips.shadow);
      } catch (error) {
        console.error('[gamba] фишки не загрузились', error);
      }
    }
    // Дилер встаёт до раздачи слоёв и снятия баз: он часть стола, а не надстройка —
    // гаснится его светом и уходит на его слой. В fitObjects его нет намеренно:
    // персонаж не должен двигать камеру, иначе обод стола уехал бы под костями.
    if (DEALER.ENABLED) {
      try {
        const dealer = await createDealer({ cfg: DEALER, renderer, stage: 'dice' });
        if (dealer) {
          dm.group.add(dealer.group);
          sceneState.dealers.dice = dealer;
        }
      } catch (error) {
        console.error('[gamba] дилер костей не загружен', error);
      }
    }
    scene.add(dm.group);
    isolateStage(dm.group, LAYER_DICE);
    stageGroups.dice = dm.group;
    dm.group.updateMatrixWorld(true);
    // Лоток виден только в режиме костей: в слоте он лёг бы светлым «столом» под автомат.
    dm.group.visible = sceneState.mode === 'dice';
    sceneState.dm = dm;
    if (DICE_FALL_SOUND) {
      dm.setOnLand((i) => {
        const pair = DICE_FALL_SOUND_PAIR;
        playSound(DICE_FALL_SOUND, i > 0 && pair.ENABLED
          ? { volume: pair.VOLUME, rate: pair.RATE }
          : {});
      });
    }
    collectStageFade('dice');
    // Поток навешивается после снятия баз: гаснёт светом своей сцены и не лезет в кадр костей (вне fitObjects).
    if (DICE_COIN_STREAM.ENABLED) {
      try {
        const stage = await createPrizeStage({
          modelUrl: DICE_COIN_STREAM.URL,
          stream: DICE_COIN_STREAM,
          rotDeg: DICE_COIN_STREAM.ROT_DEG,
        });
        dm.group.add(stage.group);
        isolateStage(stage.group, LAYER_DICE);
        sceneState.diceCoinStage = stage;
      } catch (error) {
        console.error(`[gamba] ${DICE_COIN_STREAM.NAME} не загрузились`, error);
      }
    }
    // Второй поток той же площадки: билет живёт рядом с фишкой и берёт кадр на себя,
    // только когда в броске выпала длина.
    if (DICE_TICKET_STREAM.ENABLED) {
      try {
        const stage = await createPrizeStage({
          modelUrl: DICE_TICKET_STREAM.URL,
          stream: DICE_TICKET_STREAM,
          rotDeg: DICE_TICKET_STREAM.ROT_DEG,
        });
        dm.group.add(stage.group);
        isolateStage(stage.group, LAYER_DICE);
        sceneState.diceTicketStage = stage;
      } catch (error) {
        console.error('[gamba] билеты костей не загрузились', error);
      }
    }
  }

  // Третий стол поднимается по той же схеме, что кости: своя пара ламп, своё гашение,
  // своё кадрирование. Карты и фишки живут внутри модели и гаснутся вместе со столом.
  if (BJ_ENABLED) {
    try {
      const bm = await createBJStage({
        cardsCfg: BJ_CARDS, chipsCfg: BJ_CHIPS, tableCfg: BJ_TABLE, propsCfg: BJ_PROPS, renderer,
        markersCfg: BJ_MARKERS,
      });
      bm.group.position.set(...BJ_STAGE_POS);
      // Стол смотрит на камеру тем же правилом, что и кости: поза кадрируется вдоль
      // того же взгляда, а BJ_STAGE_YAW_DEG остаётся довеском сверх него.
      sideBaseYaw.bj = (DICE_FACE_CAMERA ? azimuth : 0) + THREE.MathUtils.degToRad(BJ_STAGE_YAW_DEG);
      bm.group.rotation.y = sideBaseYaw.bj;
      if (BJ_SPOT_ENABLED) {
        const spot = new THREE.SpotLight(
          BJ_SPOT.COLOR, BJ_SPOT.INTENSITY, BJ_SPOT.DISTANCE,
          THREE.MathUtils.degToRad(BJ_SPOT.ANGLE_DEG), BJ_SPOT.PENUMBRA, BJ_SPOT.DECAY);
        spot.position.set(...BJ_SPOT.POS);
        spot.target.position.set(...BJ_SPOT.TARGET);
        bm.group.add(spot.target);
        bm.group.add(spot);
      }
      if (BJ_KEY_LIGHT_INTENSITY > 0) {
        const bjKey = new THREE.DirectionalLight(KEY_LIGHT_COLOR, BJ_KEY_LIGHT_INTENSITY);
        bjKey.position.set(...BJ_KEY_LIGHT_DIR);
        bm.group.add(bjKey);
      }
      bm.group.add(new THREE.HemisphereLight(HEMI_SKY_COLOR, HEMI_GROUND_COLOR, BJ_HEMI_INTENSITY));
      // Тот же порядок, что на костях: дилер до слоёв и баз, чтобы гаснуться светом
      // своего стола, и мимо fitObjects, чтобы не двигать камеру.
      if (DEALER.ENABLED) {
        try {
          const dealer = await createDealer({ cfg: DEALER, renderer, stage: 'bj' });
          if (dealer) {
            bm.group.add(dealer.group);
            sceneState.dealers.bj = dealer;
          }
        } catch (error) {
          console.error('[gamba] дилер «21» не загружен', error);
        }
      }
      scene.add(bm.group);
      isolateStage(bm.group, LAYER_BJ);
      stageGroups.bj = bm.group;
      bm.group.updateMatrixWorld(true);
      // Стол виден только в своём режиме: под автоматом он лёг бы тёмным диском в кадр.
      bm.group.visible = sceneState.mode === 'bj';
      sceneState.bj = bm;
      if (CARD_SOUND.ENABLED || BJ_BET_SOUND.ENABLED) {
        bm.setOnCue((cue, voice) => {
          // Щёлкает только видимое: состояние стола догоняется на чужом кадре.
          if (sceneState.mode !== 'bj') return;
          if (cue === 'bet') {
            if (BJ_BET_SOUND.ENABLED) playSound(BJ_BET_SOUND.SOUND);
            return;
          }
          if (!CARD_SOUND.ENABLED) return;
          const name = cue === 'flip' ? CARD_SOUND.FLIP : CARD_SOUND.DEAL;
          if (!name) return;
          const second = CARD_SOUND_SECOND;
          playSound(name, voice > 0 && second.ENABLED ? { volume: second.VOLUME, rate: second.RATE } : {});
        });
      }
      collectStageFade('bj');
      // Монеты выигрыша сыплются из фишек и живут в группе стола: свой слой гашения,
      // тот же прожектор, никакой принадлежности к лотку автомата.
      if (BJ_COIN_STREAM.ENABLED) {
        try {
          const stage = await createPrizeStage({
            modelUrl: BJ_COIN_STREAM.URL,
            stream: BJ_COIN_STREAM,
            rotDeg: BJ_COIN_STREAM.ROT_DEG,
          });
          bm.group.add(stage.group);
          isolateStage(stage.group, LAYER_BJ);
          sceneState.bjCoinStage = stage;
        } catch (error) {
          console.error(`[gamba] ${BJ_COIN_STREAM.NAME} не загрузились`, error);
        }
      }
    } catch (error) {
      console.error('[gamba] стол «21» не поднялся', error);
    }
  }

  fitCameraToModel();

  // Обводка строится после кадрирования: скорлупы надеты на геометрии, уже вошедшие в силуэт.
  sceneState.ui = createModelUi(sm, { onAction: (action) => onModelAction?.(action) });
  // Слитки встают до разметки слоёв и снятия баз: иначе не гаслись бы вместе с автоматом
  // и остались бы гореть под столом костей.
  if (BARS_DECOR.ENABLED) {
    try {
      sceneState.bars = await createBarsDecor({ cfg: BARS_DECOR, renderer });
      sm.group.add(sceneState.bars.group);
    } catch (error) {
      console.error('[gamba] слитки не загрузились', error);
    }
  }
  // Слот размечается и снимает базы после обводки и ламп дисплеев: они навешаны позже самой модели.
  isolateStage(sm.group, LAYER_SLOT);
  collectStageFade('slot');
  applyStageFade();

  // Призы внутри группы автомата: физика и точка наводки лотка живут в той же локальной системе.
  for (const [key, stream] of [['coinStage', COIN_STREAM], ['energyStage', ENERGY_STREAM], ['ticketStage', TICKET_STREAM]]) {
    if (!stream.ENABLED) continue;
    try {
      const stage = await createPrizeStage({ modelUrl: stream.URL, stream, rotDeg: stream.ROT_DEG });
      sm.group.add(stage.group);
      isolateStage(stage.group, LAYER_SLOT);
      sceneState[key] = stage;
    } catch (error) {
      console.error(`[gamba] ${stream.NAME} не загрузились`, error);
    }
  }

  buildFlash();
  // Лампа разгорания живёт в корне сцены, а не в группе стола: гашение режима её не
  // трогает, и это правильно — свет зала не должен гаснуть вместе с чужим столом.
  const bgEq = createBgEq(scene);
  sceneState.bgEq = bgEq;

  preloadSounds();
  if (HOTSPOTS_ENABLED) bindModelTap(renderer.domElement);

  sceneState.tick = (dt, now) => {
    bgEq?.update(dt, now, sceneState.mode);
    sm.update(dt);
    sceneState.coinStage?.update(dt, coinTarget);
    sceneState.energyStage?.update(dt, energyTarget);
    sceneState.ticketStage?.update(dt, ticketTarget);
    sceneState.diceCoinStage?.update(dt, diceCoinTarget);
    sceneState.diceTicketStage?.update(dt, diceTicketTarget);
    sceneState.bjCoinStage?.update(dt, bjCoinTarget);
    updateFlash(dt);
    sceneState.applyIdleSway(now, dt);
    sceneState.updateGlass?.(dt);
    sceneState.updateTurn?.(now);
    updateStageFade(dt);
    sceneState.updateShake?.(now);
    sceneState.updateMachineShake?.(now);
    sceneState.dm?.update(dt, now);
    // Пульс гасится вне режима костей: иначе выбранная карта горела бы под автоматом.
    sceneState.cards?.update(dt, now, sceneState.mode === 'dice');
    sceneState.bj?.update(dt, now, sceneState.mode === 'bj');
    // Дилер дышит на обоих столах: пластина чужого стола не рисуется слоем, а фаза
    // должна догонять, чтобы на переходе персонаж не начинал вдох заново. Полосы зала
    // отдаются ему же: блик красит тот же трек, что и эквалайзер, а не свой FFT.
    for (const key of SIDE_STAGES) sceneState.dealers?.[key]?.update(dt, sceneState.bgEq);
    sceneState.ui.update(dt);
    renderFrame();
  };

  const clock = new THREE.Clock();
  if (BOOT_FADE_SNAP) snapStageFade();
  if (DEBUG_MODE) mountMemProbe();
  // Прогрев до запуска цикла отрисовки: свои кадры он рисует вручную.
  // На телефоне он платит видеопамятью всего второго зала, и это дороже hitch-а
  // при первом переключении.
  if (PRIME_DICE_ENABLED && (!MOBILE_BRANCH || MOBILE_QUALITY.PRIME_OTHER_STAGES)) {
    try {
      primeDiceStage();
    } catch (error) {
      console.error('[gamba] прогрев кадра костей не удался', error);
    }
  }
  renderer.setAnimationLoop(() => sceneState.tick(clock.getDelta(), performance.now()));

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    fitCameraToModel();
  });

  return sm;
}

function bindModelTap(canvas) {
  let downPos = null;
  const ray = new THREE.Raycaster();
  // Кости на своём слое гашения: без enableAll луч по ним не попал бы никогда.
  ray.layers.enableAll();
  const ndc = new THREE.Vector2();
  const at = new THREE.Vector3();

  // Экранная мишень вокруг проекции центра: кубик в кадре меньше пальца, без запаса тап уходит в сукно.
  function hitDice(clientX, clientY) {
    const dm = sceneState.dm;
    if (!dm || dm.isBusy()) return false;
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return false;
    const px = ((clientX - box.left) / box.width) * 2 - 1;
    const py = -(((clientY - box.top) / box.height) * 2 - 1);
    for (const die of dm.dice) {
      if (!die.visible) continue;
      at.copy(die.position).applyMatrix4(dm.group.matrixWorld).project(camera);
      if (Math.hypot(at.x - px, at.y - py) * (box.height / 2) <= DICE_CARDS.DICE_TAP_PX) return true;
      ray.setFromCamera(ndc.set(px, py), camera);
      if (ray.intersectObject(die, false).length) return true;
    }
    return false;
  }

  canvas.addEventListener('pointerdown', (e) => {
    downPos = [e.clientX, e.clientY];
    // Самое раннее касание экрана: аудиоконтекст отпускается только из жеста; музыка заводится отдельно в src/music.js.
    unlockAudio();
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!downPos) return;
    const dx = e.clientX - downPos[0];
    const dy = e.clientY - downPos[1];
    const moved = Math.hypot(dx, dy);
    downPos = null;
    if (moved > TAP_MOVE_LIMIT) {
      // Горизонтальный жест ведёт по столы: в шапке сегменты мелкие, и дотянуться
      // до них большим пальцем не выходит, а свайп по сцене — жест той же ширины.
      if (SWIPE.ENABLED && Math.abs(dx) >= SWIPE.MIN_PX
        && Math.abs(dx) >= Math.abs(dy) * SWIPE.MIN_RATIO) {
        onModelAction?.(dx < 0 ? 'swipe:next' : 'swipe:prev');
      }
      return;
    }
    // Порядок: карта режима → веер ставок → кости; плашки внизу экрана на случай выключенных карт.
    if (sceneState.mode === 'dice') {
      const cards = sceneState.cards;
      if (cards) {
        const mode = cards.pickMode(e.clientX, e.clientY, camera, canvas);
        if (mode) { onModelAction?.(`mode:${mode}`); return; }
        const i = cards.pick(e.clientX, e.clientY, camera, canvas);
        if (i >= 0) { onModelAction?.(`card:${DICE_CHOICES[i]}`); return; }
      }
      if (hitDice(e.clientX, e.clientY)) onModelAction?.('dice:throw');
      return;
    }
    // Фишки ставки и нераскрытая карта добора — те же интерактивные объекты, что кости и карты.
    // Карта идёт первой: её экранная мишень шире рубашки, и фишка рядом съела бы добор.
    if (sceneState.mode === 'bj') {
      const bm = sceneState.bj;
      if (bm) {
        if (bm.pickDraw(e.clientX, e.clientY, camera, canvas)) onModelAction?.('bj:hit');
        else {
          const i = bm.pickChip(e.clientX, e.clientY, camera, canvas);
          if (i >= 0) onModelAction?.(`bj:chip:${i}`);
        }
      }
      return;
    }
    if (sceneState.ui?.tap(e.clientX, e.clientY, camera)) return;
    sceneState.hitMachine(e.clientX, e.clientY);
  });
}
