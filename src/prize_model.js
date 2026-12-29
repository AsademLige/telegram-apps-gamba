import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  PRIZE_PHYSICS, PRIZE_COLLECT_ENABLED, PRIZE_COLLECT_TIME_S,
  PRIZE_COLLECT_STAGGER_S, PRIZE_COLLECT_ARC,
} from './config.js';
import { chipVariants } from './chip_slice.js';

const rand = (a, b) => a + Math.random() * (b - a);
const sizeOf = (geo) => geo.boundingBox.getSize(new THREE.Vector3());
const smooth01 = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

// Варианты — именованные узлы одной модели, приведённые к общему масштабу: поштучная
// нормировка сравняла бы медяк с золотом, и номиналы перестали бы различаться.
// Вынесено из потока наружу: горстка на столе обязана лежать тем же жетоном и в той
// же пропорции, что и выигрыш в лотке, а два независимых пересчёта разъехались бы по размеру.
export function bakeVariants({ source, variants, rotDeg = [0, 0, 0], size, name = 'модель' }) {
  source.updateWorldMatrix(true, true);
  const allParts = [];
  source.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes.position) allParts.push(o); });
  if (!allParts.length) throw new Error(`${name}: не найдено ни одной сетки приза`);

  const lists = variants && variants.length
    ? variants.map((node) => {
        const parts = [];
        node.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes.position) parts.push(o); });
        if (!parts.length) throw new Error(`${name}: узел варианта ${node.name} без сетки`);
        return parts;
      })
    : [allParts];

  const baked = lists.map((parts) => {
    const geos = parts.map((o) => {
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      return g;
    });
    // Склейка молчит при разном наборе атрибутов у частей — тогда берём крупную сетку.
    const merged = geos.length === 1 ? null : mergeGeometries(geos, true);
    const pick = merged ? 0 : geos.reduce((best, g, i) => (g.attributes.position.count > geos[best].attributes.position.count ? i : best), 0);
    const geo = merged || geos[pick];
    for (const g of geos) if (g !== geo) g.dispose();
    const material = merged ? parts.map((o) => (Array.isArray(o.material) ? o.material[0] : o.material))
      : [].concat(parts[pick].material)[0];
    if (rotDeg.some((v) => v !== 0)) {
      geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(...rotDeg.map((d) => THREE.MathUtils.degToRad(d)))));
    }
    geo.computeBoundingBox();
    return { geo, material, span: sizeOf(geo) };
  });

  const spanMax = Math.max(...baked.map((u) => Math.max(u.span.x, u.span.y, u.span.z)), 1e-6);
  const k = size / spanMax;
  for (const u of baked) {
    u.geo.applyMatrix4(new THREE.Matrix4().makeScale(k, k, k));
    u.geo.computeBoundingBox();
    const centre = u.geo.boundingBox.getCenter(new THREE.Vector3());
    u.geo.translate(-centre.x, -centre.y, -centre.z);
    u.geo.computeBoundingBox();
  }
  return baked;
}

// Поток призов: физика общая (PRIZE_PHYSICS), различаются габарит, горловина и подброс.
// Один InstancedMesh на вариант: это матрицы на кадр, а не объекты сцены.

// Файл распаковывается один раз на все лотки: фишки читают три стола, и второй проход
// декодера принёс бы восемь своих текстур в память телефона вместо тех же сеток.
// Кэшируется промис, а не сцена: параллельные запросы одного URL приходят до ответа.
const models = new Map();

function loadModel(url, dracoPath) {
  const hit = models.get(url);
  if (hit) return hit;
  const draco = new DRACOLoader();
  draco.setDecoderPath(dracoPath || new URL('../assets/draco/', import.meta.url).href);
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  const pending = loader.loadAsync(url).then((gltf) => {
    draco.dispose();
    return gltf;
  }).catch((error) => {
    draco.dispose();
    models.delete(url);
    throw error;
  });
  models.set(url, pending);
  return pending;
}

export async function createPrizeStage({ modelUrl, stream, rotDeg = [0, 0, 0], dracoPath }) {
  const cfg = stream;
  const phy = PRIZE_PHYSICS;
  const gltf = await loadModel(modelUrl, dracoPath);
  const chips = !!(cfg.CHIP && cfg.CHIP.ENABLED);
  const baked = bakeVariants({
    source: gltf.scene,
    // Варианты выигрыша — или по одной фишке из каждой горки стола, или именованные узлы
    // своей модели. Фишки дают номинал тем же жетоном, что лежит в ставке.
    variants: chips
      ? chipVariants(gltf.scene, cfg.CHIP, modelUrl)
      : (cfg.VARIANTS && cfg.VARIANTS.length
        ? cfg.VARIANTS.map((n) => gltf.scene.getObjectByName(n)).filter(Boolean)
        : null),
    rotDeg,
    size: cfg.SIZE,
    name: modelUrl,
  });
  if (!chips && cfg.VARIANTS && cfg.VARIANTS.length && baked.length !== cfg.VARIANTS.length) {
    throw new Error(`${modelUrl}: не найдены узлы вариантов ${cfg.VARIANTS.join(', ')}`);
  }

  // Поза покоя (REST_DEG) задаёт высоту покоя и радиус: лёжа банка занимает место длиной, а не высотой.
  const qRest = new THREE.Quaternion().setFromEuler(new THREE.Euler(
    ...(cfg.REST_DEG || [0, 0, 0]).map((d) => THREE.MathUtils.degToRad(d))));
  const restMat = new THREE.Matrix4().makeRotationFromQuaternion(qRest);
  let halfHigh = 0;
  let radius = 0;
  for (const u of baked) {
    const rest = u.geo.boundingBox.clone().applyMatrix4(restMat).getSize(new THREE.Vector3());
    // Пол и расталкивание считаются по самой толстой монете: у тонкой зазор в сотую
    // миллиметра не виден, а общая высота покоя держит физику одной простой.
    halfHigh = Math.max(halfHigh, rest.y / 2);
    radius = Math.max(radius, Math.max(rest.x, rest.z) / 2);
    // Половинные габариты в собственной системе варианта: из них считается и фактическая
    // опора в любой позе, и радиус качения (максимум поперёк продольной оси).
    const b = u.geo.boundingBox;
    u.half = [(b.max.x - b.min.x) / 2, (b.max.y - b.min.y) / 2, (b.max.z - b.min.z) / 2];
    u.rollR = Math.max(u.half[0], u.half[2]);
  }

  const group = new THREE.Group();
  group.name = `PrizeStage:${cfg.NAME}`;
  const meshes = baked.map((u) => {
    const mesh = new THREE.InstancedMesh(u.geo, u.material, cfg.MAX);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    // Призы сыплются за бокс инстансов; пересчитывать его каждый кадр дороже, чем дорисовать лишнее.
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  });

  const state = Array.from({ length: cfg.MAX }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    w: new THREE.Vector3(),
    variant: 0,
    scale: 1,
    delay: 0,
    age: 0,
    alive: false,
    half: [0, 0, 0],
    rollR: 0,
    rest: false,
    fly: null,
  }));

  const mat = new THREE.Matrix4();
  const scl = new THREE.Vector3(1, 1, 1);
  // live — экземпляры, пишет которые InstancedMesh; alive — ещё видимые в кадре.
  let live = 0;
  let alive = 0;
  let getting = false;

  // Разброс по вариантам случайный: в кучке должны лежать разные номиналы, а не один металл.
  const pickVariant = () => Math.floor(Math.random() * meshes.length) % meshes.length;

  function clear() {
    for (const st of state) { st.alive = false; st.fly = null; st.rest = false; }
    live = 0;
    alive = 0;
    getting = false;
    for (const mesh of meshes) mesh.count = 0;
  }

  // Габарит варианта берётся целиком из запечённой сетки: приз может быть и не цилиндр,
  // и радиус качения тогда равен самой широкой поперечной стороне.
  function shape(st) {
    const u = baked[st.variant] || baked[0];
    st.half = u.half;
    st.rollR = u.rollR;
    st.rest = false;
  }

  function spawn(count) {
    const n = Math.min(cfg.MAX, Math.max(0, Math.round(count)));
    // Новый выигрыш начинается с пустого лотка: старые призы заслоняют поток.
    clear();
    if (!n) return;
    const [sx, sy, sz] = cfg.SPAWN_LOCAL;
    for (let i = 0; i < n; i += 1) {
      const st = state[i];
      st.alive = true;
      st.delay = i * cfg.STREAM_STEP_S;
      st.age = 0;
      st.fly = null;
      st.scale = 1;
      st.variant = pickVariant();
      shape(st);
      // В горловине приз расходится влево-вправо, а не сыплется колонной по центру.
      const side = (i % 2 ? 1 : -1) * (0.55 + Math.random() * 0.45);
      st.p.set(sx + rand(-0.015, 0.015), sy + rand(-0.006, 0.006), sz + rand(-0.01, 0.01));
      st.v.set(side * cfg.TOSS_SIDE, -cfg.TOSS_DOWN * rand(0.75, 1.3), cfg.TOSS_FORWARD * rand(0.7, 1.15));
      st.q.setFromEuler(new THREE.Euler(rand(-0.3, 0.3), rand(0, 3.2), side * rand(0.6, 1.6)));
      // Ось задаёт поток, а не приз: монета крутится вдоль горловины, банка — вокруг
      // своей продольной оси, и этот задел уже является качением.
      const [ax, ay, az] = cfg.SPIN_AXIS || [0, 0, Math.sign(side) || 1];
      st.w.set(ax, ay, az).multiplyScalar(cfg.SPIN_SPEED * rand(0.7, 1.25));
    }
    live = n;
    alive = n;
    write();
  }

  // Взрыв из точки кости, а не из горловины: луч верхней полусферы даёт круг, а не конус.
  function burst(count, origins) {
    const n = Math.min(cfg.MAX, Math.max(0, Math.round(count)));
    const pts = (Array.isArray(origins) ? origins : [origins]).filter((v) => v && v.isVector3);
    clear();
    if (!n || !pts.length) return 0;
    for (let i = 0; i < n; i += 1) {
      const st = state[i];
      st.alive = true;
      st.delay = 0;
      st.age = 0;
      st.fly = null;
      st.scale = 1;
      st.variant = pickVariant();
      shape(st);
      const a = Math.random() * Math.PI * 2;
      // Корень из доли: без него направления липнут к оси, и разлёт сужается в воронку.
      const side = Math.sqrt(Math.random());
      const from = pts[i % pts.length];
      st.p.set(from.x + rand(-radius, radius), from.y + rand(0, radius), from.z + rand(-radius, radius));
      st.v.set(
        Math.cos(a) * cfg.BURST_SIDE * (0.45 + 0.55 * side),
        cfg.BURST_UP * rand(0.6, 1.15),
        Math.sin(a) * cfg.BURST_SIDE * (0.45 + 0.55 * side));
      st.q.setFromEuler(new THREE.Euler(rand(0, 3.2), rand(0, 3.2), rand(0, 3.2)));
      // Ось вращения любая: кувырок читается как удар, а не как качение выката.
      st.w.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize()
        .multiplyScalar(cfg.BURST_SPIN * rand(0.6, 1.3));
    }
    live = n;
    alive = n;
    write();
    return n;
  }

  // Втягивание в счёт: старты с шагом, очередь сходится в чип заметно, а не одним комом.
  function collect() {
    if (!live) return;
    if (!PRIZE_COLLECT_ENABLED) { clear(); return; }
    getting = true;
    // Поток со своим шагом (кости) уходит плотнее общего интервала.
    const stagger = cfg.COLLECT_STAGGER_S ?? PRIZE_COLLECT_STAGGER_S;
    let order = 0;
    for (const st of state) {
      if (!st.alive) continue;
      st.fly = { t: -order * stagger, from: st.p.clone(), to: st.p.clone(), q0: st.q.clone() };
      order += 1;
    }
  }

  // Инстансы раскладываются по вариантам: пустой поток не трогает свой буфер, count=0 ничего
  // не рисует, а догрузка матриц стоила бы полосы памяти на каждый металл в кучке.
  function write() {
    for (let k = 0; k < meshes.length; k += 1) {
      const mesh = meshes[k];
      let n = 0;
      for (let i = 0; i < live; i += 1) {
        const st = state[i];
        if (!st.alive || st.delay > 0 || st.variant !== k) continue;
        scl.setScalar(st.scale);
        mat.compose(st.p, st.q, scl);
        mesh.setMatrixAt(n, mat);
        n += 1;
      }
      if (n || mesh.count) mesh.instanceMatrix.needsUpdate = true;
      mesh.count = n;
    }
  }

  const dq = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  const lever = new THREE.Vector3();

  // Столбец Y матрицы поворота — куда смотрит продольная ось приза в мире, строка Y —
  // какая доля каждого габарита ушла в высоту. Берутся прямо из кватерниона: пересобирать
  // матрицу или бокс на каждый подшаг дороже, чем шесть умножений.
  function localAxisY(q, out) {
    return out.set(
      2 * (q.x * q.y - q.w * q.z),
      1 - 2 * (q.x * q.x + q.z * q.z),
      2 * (q.y * q.z + q.w * q.x));
  }

  function supportHalf(q, half) {
    return Math.abs(2 * (q.x * q.y + q.w * q.z)) * half[0]
      + Math.abs(1 - 2 * (q.x * q.x + q.z * q.z)) * half[1]
      + Math.abs(2 * (q.y * q.z - q.w * q.x)) * half[2];
  }

  // Контакт с полом. Прежняя ветка покоя выключала физику и слерпом докручивала приз
  // в REST_DEG за SETTLE_TIME — это был не конец падения, а проигрывание кривой. Теперь
  // пол держит приз по фактической опоре, а в позу покоя его приводит момент силы
  // тяжести вокруг точки касания: он гаснет вместе с углом и даёт раскачку, а не монотонный доворот.
  function contact(st, h) {
    localAxisY(st.q, axis);
    if (cfg.AXIS_TARGET === 'side') {
      // Банка ложится на бок: цель — горизонтальная проекция её продольной оси.
      lever.set(axis.x, 0, axis.z);
      // Баланс на торце неустойчив и направления опоры не задаёт: банка валится куда попало.
      if (lever.lengthSq() < 1e-6) lever.set(1, 0, 0);
      lever.normalize();
    } else {
      // Монета и билет ложатся плашмя — толщиной вдоль вертикали, перевёрнутых не отличить.
      lever.set(0, axis.y >= 0 ? 1 : -1, 0);
    }
    const tx = axis.y * lever.z - axis.z * lever.y;
    const ty = axis.z * lever.x - axis.x * lever.z;
    const tz = axis.x * lever.y - axis.y * lever.x;
    st.w.x += tx * phy.RIGHT_STIFF * h;
    st.w.y += ty * phy.RIGHT_STIFF * h;
    st.w.z += tz * phy.RIGHT_STIFF * h;
    // Тормоз доворота гасит наклон, а не вращение вокруг своей оси: иначе он же съедал
    // и качение (у лежащей банки продольная ось горизонтальна, и общий множитель
    // снимал с неё ту же долю, что и с кувырка) — банка останавливалась, не сделав
    // и полуоборота. Осевая составляющая возвращается после гашения.
    const damp = Math.max(0, 1 - phy.RIGHT_DAMP * h);
    const spinAxial = cfg.ROLLING ? st.w.x * axis.x + st.w.y * axis.y + st.w.z * axis.z : 0;
    st.w.multiplyScalar(damp);
    if (cfg.ROLLING) {
      const kept = spinAxial - (st.w.x * axis.x + st.w.y * axis.y + st.w.z * axis.z);
      st.w.x += kept * axis.x;
      st.w.y += kept * axis.y;
      st.w.z += kept * axis.z;
    }

    // Доля «лежит на боку»: длина горизонтальной проекции продольной оси. У монеты или
    // билета, стоящих на ребре, она тоже единица, но качение включено только у цилиндра.
    const lying = Math.hypot(axis.x, axis.z);
    if (cfg.ROLLING && lying > 0.05) {
      // Качение цилиндра даёт только та часть вращения, что вокруг его продольной оси:
      // перпендикулярная составляющая — это доворот, он в поступательное не переходит.
      // Без этого разделения банка, падающая на бок, гасилась самим же запретом
      // проскальзывания и ложилась секунду вместо трети.
      // Направление выката: ось × вертикаль.
      const rx = -axis.z / lying;
      const rz = axis.x / lying;
      const r = Math.max(1e-4, st.rollR);
      const wl = st.w.x * axis.x + st.w.y * axis.y + st.w.z * axis.z;
      const sx = st.v.x - r * wl * rx;
      const sz = st.v.z - r * wl * rz;
      const a = 0.5 * (1 - Math.exp(-phy.ROLL_GRIP * lying * h));
      st.v.x -= a * sx;
      st.v.z -= a * sz;
      const dwl = (a * (sx * rx + sz * rz)) / r;
      st.w.x += dwl * axis.x;
      st.w.y += dwl * axis.y;
      st.w.z += dwl * axis.z;
    }
    // Волчок вокруг вертикали — не качение: у цилиндра на плашке такая составляющая
    // есть всегда и гасить её надо отдельно, иначе банка крутится на месте вечно.
    st.w.y *= Math.max(0, 1 - phy.TWIST_DAMP * h);
    // Трение скольжения и сопротивление качения — разные силы. Пока приз едет по сукну,
    // его тормозит ROLL_DAMP; но у катящегося тела проскальзывание уже снято сцеплением
    // ROLL_GRIP, и тот же ROLL_DAMP гасил скорость, которой качение быть не должно:
    // банка останавливалась, не сделав и полуоборота.
    const drag = cfg.ROLLING ? phy.ROLL_RESIST : phy.ROLL_DAMP;
    const roll = Math.max(0, 1 - drag * h);
    st.v.x *= roll;
    st.v.z *= roll;
  }

  function stepOne(st, h) {
    if (st.delay > 0) {
      st.delay -= h;
      return;
    }
    st.age += h;

    st.v.y -= phy.GRAVITY * h;
    dq.set(st.w.x, st.w.y, st.w.z, 0).multiply(st.q);
    st.q.set(
      st.q.x + 0.5 * h * dq.x,
      st.q.y + 0.5 * h * dq.y,
      st.q.z + 0.5 * h * dq.z,
      st.q.w + 0.5 * h * dq.w).normalize();
    const spinK = Math.max(0, 1 - phy.SPIN_DAMP * h);
    st.p.addScaledVector(st.v, h);

    // Опора считается по позе, а не берётся константой: монета на ребре стоит вчетверо
    // выше, чем плашмя, и общий restY утапливал её в сукно на время доворота.
    const floor = cfg.FLOOR_Y + supportHalf(st.q, st.half);
    if (st.p.y < floor) {
      st.p.y = floor;
      if (st.v.y < 0) {
        const hit = -st.v.y;
        // Опора и удар — разные события. Гравитация за подшаг даёт 0.05, и прежний
        // ответ срабатывал на КАЖДОМ подшаге покоя: трение и гашение вращения
        // вычитали их вдвое чаще, чем пружина доворота успевала набрать, и приз
        // замирал в той позе, в какой коснулся пола.
        if (hit > phy.IMPACT_SPEED) {
          st.v.y = hit * phy.RESTITUTION;
          st.v.x *= phy.FRICTION;
          st.v.z *= phy.FRICTION;
          st.w.multiplyScalar(phy.BOUNCE_SPIN);
          if (st.v.y < phy.SLEEP_RISE) st.v.y = 0;
        } else {
          st.v.y = 0;
        }
      }
    }
    const onFloor = st.p.y <= floor + 1e-4;
    // Воздушный тормоз вращения работает только в воздухе. На опоре вращение уже гасится
    // своим: наклон доворачивает пружина с RIGHT_DAMP, волчок — TWIST_DAMP, а качение
    // тормозится сопротивлением ROLL_RESIST через скорость. Поверх них общий SPIN_DAMP
    // гасил банку вдвое сильнее, чем положено, и выкат умирал за десятую секунды.
    if (!onFloor) st.w.multiplyScalar(spinK);

    const [xLo, xHi] = cfg.PAN_X;
    const [zLo, zHi] = cfg.PAN_Z;
    if (st.p.x < xLo) { st.p.x = xLo; st.v.x = Math.abs(st.v.x) * 0.4; }
    else if (st.p.x > xHi) { st.p.x = xHi; st.v.x = -Math.abs(st.v.x) * 0.4; }
    if (st.p.z < zLo) { st.p.z = zLo; st.v.z = Math.abs(st.v.z) * 0.4; }
    else if (st.p.z > zHi) { st.p.z = zHi; st.v.z = -Math.abs(st.v.z) * 0.4; }

    if (onFloor) contact(st, h);

    st.rest = onFloor
      && st.v.lengthSq() < phy.SLEEP_SPEED * phy.SLEEP_SPEED
      && st.w.lengthSq() < phy.SLEEP_SPIN * phy.SLEEP_SPIN;
  }

  // Расталкивание плюс надстройка слоя: без вертикали всё ляжет в один слой, и крупный выигрыш выглядел бы мелким.
  function collide(a, b) {
    if (a.delay > 0 || b.delay > 0) return;
    const dx = b.p.x - a.p.x;
    const dz = b.p.z - a.p.z;
    if (Math.abs(b.p.y - a.p.y) > Math.max(radius, halfHigh) * 2.5) return;
    const min = radius * 1.35;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min || d2 < 1e-9) return;
    const d = Math.sqrt(d2);
    const nx = dx / d;
    const nz = dz / d;
    const push = (min - d) / 2;
    a.p.x -= nx * push;
    a.p.z -= nz * push;
    b.p.x += nx * push;
    b.p.z += nz * push;
    const up = a.p.y >= b.p.y ? a : b;
    const down = a.p.y >= b.p.y ? b : a;
    // Второй слой только над легшим: вертикальный толчок в воздухе поднимал выдачу столбом над лотком.
    if (!down.rest) return;
    // Свой шаг нужен плоским призам: у билета половина толщины — сотые, слой лёг бы в плоскость нижнего.
    const shelf = down.p.y + (cfg.STACK_LIFT || halfHigh * 2.05);
    if (up.p.y < shelf) {
      up.p.y = shelf;
      if (up.v.y < 0) up.v.y = 0;
    }
  }

  // Полёт к счёту: дуга с подскоком, размер гаснет, ориентация сворачивается в позу покоя — приз читаем в последней точке.
  function flyOne(st, dt, getTarget) {
    st.fly.t += dt;
    if (st.fly.t < 0) return false;
    const u = Math.min(1, st.fly.t / PRIZE_COLLECT_TIME_S);
    const e = smooth01(u);
    if (getTarget) getTarget(st.fly.to);
    st.p.lerpVectors(st.fly.from, st.fly.to, e * e);
    st.p.y += PRIZE_COLLECT_ARC * Math.sin(Math.PI * u) * (1 - e);
    st.q.slerpQuaternions(st.fly.q0, qRest, e);
    st.scale = 1 - u * u;
    return u >= 1;
  }

  function update(dt, getTarget) {
    if (!live) return;
    let left = Math.min(phy.MAX_STEP, dt);
    let moving = false;
    while (left > 1e-6) {
      const h = Math.min(phy.SUB_STEP, left);
      left -= h;
      for (let i = 0; i < live; i += 1) {
        const a = state[i];
        if (!a.alive || a.fly) continue;
        if (a.delay <= 0 && (a.v.lengthSq() > 1e-6 || a.w.lengthSq() > 1e-4)) moving = true;
        stepOne(a, h);
      }
      for (let i = 0; i < live; i += 1) {
        for (let j = i + 1; j < live; j += 1) {
          if (state[i].alive && state[j].alive && !state[i].fly && !state[j].fly) collide(state[i], state[j]);
        }
      }
    }

    if (getting) {
      let stillFlying = 0;
      for (let i = 0; i < live; i += 1) {
        const st = state[i];
        if (!st.alive) continue;
        if (!st.fly || flyOne(st, dt, getTarget)) { st.alive = false; st.fly = null; continue; }
        stillFlying += 1;
      }
      alive = stillFlying;
      if (!stillFlying) clear();
    } else if (!moving && state.every((st) => !st.alive || st.age > cfg.LIFE_S)) {
      // Страховка: всё улеглось, а до втягивания не дошло — лоток чистим, призы не висят до следующего спина.
      clear();
    }
    write();
  }

  return {
    group, meshes, spawn, burst, clear, update, collect,
    isBusy: () => alive > 0,
    count: () => alive,
    halfHeight: halfHigh,
    dispose() {
      for (const u of baked) u.geo.dispose();
      if (group.parent) group.parent.remove(group);
    },
  };
}
