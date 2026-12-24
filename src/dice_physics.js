import * as THREE from 'three';

// У куба тензор инерции изотропен: вращательный ответ dω = (r × J) / I без переноса в мировые оси.
// Модуль не знает про сцену: холостой прогон и живой показ идут одним состоянием и одним шагом,
// совпадая шаг в шаг, — докручивать результат после покоя не нужно.

const SIGNS = [-1, 1];

export function newDieState() {
  return {
    pos: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
    vel: new THREE.Vector3(),
    omega: new THREE.Vector3(),
    delay: 0,
    settleFrames: 0,
    settled: true,
    contact: false,
    snap: null,
    want: 1,
  };
}

export function createDicePhysics({ half, tray, cfg, valueAxis }) {
  const P = cfg.DICE_PHYSICS;
  // М = 1, знаменатели эффективной массы записаны без него.
  const I = Math.max(1e-9, P.INERTIA * half * half);
  const hx = tray.inner[0] / 2 - half;
  const hz = tray.inner[1] / 2 - half;
  // Поле броска сдвинуто к игроку: стенки считаются от его центра, иначе кость ляжет не под светом.
  const cx = (tray.center && tray.center[0]) || 0;
  const cz = (tray.center && tray.center[1]) || 0;
  const eps = P.CONTACT_EPS * half;
  // Пороги покоя свои: DICE_SETTLE_* считают покой материальной точки, куб проходил бы «легшим» на ходу.
  const restV2 = P.REST_SPEED * P.REST_SPEED;
  const restW2 = P.REST_SPIN * P.REST_SPIN;

  const local = [];
  for (const sx of SIGNS) for (const sy of SIGNS) for (const sz of SIGNS) {
    local.push(new THREE.Vector3(sx * half, sy * half, sz * half));
  }

  // Векторы переиспользуются: холостой прогон идёт десятками, аллокации в шаге множат стоимость подбора.
  const pts = local.map(() => new THREE.Vector3());
  const r = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const rv = new THREE.Vector3();
  const dq = new THREE.Quaternion();
  const up = new THREE.Vector3();
  const axes = Object.entries(valueAxis).map(([value, axis]) => [Number(value), axis]);

  function spin(q, omega, h) {
    dq.set(omega.x, omega.y, omega.z, 0).multiply(q);
    q.set(
      q.x + 0.5 * h * dq.x,
      q.y + 0.5 * h * dq.y,
      q.z + 0.5 * h * dq.z,
      q.w + 0.5 * h * dq.w).normalize();
  }

  // 0 — ни одна грань не смотрит плашмя: кость на ребре/углу или ещё качается.
  function flatTop(q) {
    let best = 0;
    let bestY = -2;
    for (const [value, axis] of axes) {
      const y = up.copy(axis).applyQuaternion(q).y;
      if (y > bestY) { bestY = y; best = value; }
    }
    return bestY >= P.FLAT_DOT ? best : 0;
  }

  // Нормальный импульс гасит сближение и заодно закручивает: удар ребром разворачивает сильнее удара плашмя.
  function respond(s, p) {
    r.subVectors(p, s.pos);
    vc.crossVectors(s.omega, r).add(s.vel);
    if (vc.y >= 0) return 0;
    const rx = -r.z;
    const rz = r.x;
    const denom = 1 + (rx * rx + rz * rz) / I;
    const e = -vc.y > P.BOUNCE_MIN_SPEED ? P.BOUNCE : 0;
    const j = -(1 + e) * vc.y / denom;
    s.vel.y += j;
    s.omega.x += j * rx / I;
    s.omega.z += j * rz / I;
    return j;
  }

  // Сухое трение в пределе mu·N: сверх него кость наклеивается на сукно.
  function friction(s, p, jt) {
    r.subVectors(p, s.pos);
    vc.crossVectors(s.omega, r).add(s.vel);
    const t2 = vc.x * vc.x + vc.z * vc.z;
    if (t2 < 1e-12) return;
    const t = Math.sqrt(t2);
    const tx = vc.x / t;
    const tz = vc.z / t;
    rv.set(r.y * tz, r.z * tx - r.x * tz, -r.y * tx);
    const denom = 1 + rv.lengthSq() / I;
    const j = Math.min(t / denom, P.FRICTION * jt);
    s.vel.x -= j * tx;
    s.vel.z -= j * tz;
    s.omega.addScaledVector(rv, -j / I);
  }

  function contact(s, h) {
    let minY = Infinity;
    for (let k = 0; k < 8; k++) {
      const p = pts[k].copy(local[k]).applyQuaternion(s.quat).add(s.pos);
      if (p.y < minY) minY = p.y;
    }
    if (minY >= 0) {
      s.contact = false;
      return false;
    }

    // Куб весь поднимаем из пола: сдвиг вертикальный, вершины достаточно снести на ту же величину.
    s.pos.y -= minY;
    for (let k = 0; k < 8; k++) pts[k].y -= minY;

    let count = 0;
    let jn = 0;
    for (let k = 0; k < 8; k++) {
      if (pts[k].y > eps) continue;
      count++;
      jn += respond(s, pts[k]);
    }
    if (!count) return false;

    // Нормой трения служит импульс удержания кости (отдача + гравитация за шаг), делённый между точками опоры.
    const budget = (jn + cfg.DICE_GRAVITY * h) / count;
    for (let k = 0; k < 8; k++) {
      if (pts[k].y > eps) continue;
      friction(s, pts[k], budget);
    }
    // Войлок ест вращение: без потерь кость крутилась бы на месте до дедлайна.
    s.omega.multiplyScalar(Math.max(0, 1 - P.CONTACT_SPIN_DAMP * h));
    s.contact = true;
    return true;
  }

  function stepDie(s, h) {
    if (s.delay > 0) {
      s.delay -= h;
      return;
    }

    s.vel.y -= cfg.DICE_GRAVITY * h;
    s.pos.addScaledVector(s.vel, h);
    spin(s.quat, s.omega, h);
    s.omega.multiplyScalar(Math.max(0, 1 - P.AIR_SPIN_DAMP * h));

    const touching = contact(s, h);

    const limX = hx;
    const limZ = hz;
    if (s.pos.x > cx + limX) { s.pos.x = cx + limX; s.vel.x = -Math.abs(s.vel.x) * 0.45; s.omega.multiplyScalar(0.7); }
    else if (s.pos.x < cx - limX) { s.pos.x = cx - limX; s.vel.x = Math.abs(s.vel.x) * 0.45; s.omega.multiplyScalar(0.7); }
    if (s.pos.z > cz + limZ) { s.pos.z = cz + limZ; s.vel.z = -Math.abs(s.vel.z) * 0.45; s.omega.multiplyScalar(0.7); }
    else if (s.pos.z < cz - limZ) { s.pos.z = cz - limZ; s.vel.z = Math.abs(s.vel.z) * 0.45; s.omega.multiplyScalar(0.7); }

    const calm = touching && s.vel.lengthSq() < restV2 && s.omega.lengthSq() < restW2;
    s.settleFrames = calm ? s.settleFrames + 1 : 0;
    // Покой принимается только лежащим плашмя: кость на ребре ещё доваливается, холостой прогон её отвергает.
    if (s.settleFrames >= cfg.DICE_SETTLE_FRAMES && flatTop(s.quat)) s.settled = true;
  }

  // three.js коллизий не даёт: в r166 есть только Box3/Sphere (неповёрнутые ящики) да Raycaster —
  // проверки пересечения без отклика, а кость в полёте повёрнута, и её осевой ящик завышает
  // габарит вдвое. Поэтому пара разбирается separating axis theorem: у двух кубов 15 кандидатов
  // в разделяющие оси (по 3 нормали граней и 9 направлений пар рёбер). Не нашлась ни одна —
  // кубы пересекаются, а ось с наименьшим наложением даёт и глубину, и направление расталкивания.
  const axA = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const axB = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const rot = new THREE.Matrix4();
  const dAB = new THREE.Vector3();
  const satL = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const pt = new THREE.Vector3();
  const rA = new THREE.Vector3();
  const rB = new THREE.Vector3();
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const rel = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const imp = new THREE.Vector3();
  const cr = new THREE.Vector3();
  const corner = new THREE.Vector3();
  const inLocal = new THREE.Vector3();
  // Широкая фаза: вписанная сфера куба — half·√3, дальше центры не достают друг до друга.
  const REACH2 = (half * (2 * Math.sqrt(3) + cfg.DICE_PAIR_GAP)) ** 2;
  let cpCount = 0;

  // Столбцы матрицы поворота — собственные оси куба; куб симметричен, поэтому extents одинаковы.
  function axesOf(q, out) {
    rot.makeRotationFromQuaternion(q);
    const e = rot.elements;
    out[0].set(e[0], e[1], e[2]);
    out[1].set(e[4], e[5], e[6]);
    out[2].set(e[8], e[9], e[10]);
  }

  // Глубина проникновения вдоль нормали из A в B; 0 — кубы не задевают друг друга.
  // Нормаль уходит в out (по умолчанию — в общий nrm), чтобы её мог прочитать стенд проверки.
  function satDepth(a, b, out = nrm) {
    axesOf(a.quat, axA);
    axesOf(b.quat, axB);
    dAB.subVectors(b.pos, a.pos);
    let best = Infinity;
    for (let k = 0; k < 15; k++) {
      if (k < 3) satL.copy(axA[k]);
      else if (k < 6) satL.copy(axB[k - 3]);
      else satL.crossVectors(axA[Math.floor((k - 6) / 3)], axB[(k - 6) % 3]);
      // Рёбра параллельны: отдельной оси нет, её уже покрыли нормали граней.
      if (satL.lengthSq() < 1e-10) continue;
      satL.normalize();
      const rAp = half * (Math.abs(axA[0].dot(satL)) + Math.abs(axA[1].dot(satL)) + Math.abs(axA[2].dot(satL)));
      const rBp = half * (Math.abs(axB[0].dot(satL)) + Math.abs(axB[1].dot(satL)) + Math.abs(axB[2].dot(satL)));
      if (Math.abs(dAB.dot(satL)) >= rAp + rBp) return 0;
      const ov = rAp + rBp - Math.abs(dAB.dot(satL));
      if (ov < best) { best = ov; out.copy(satL); }
    }
    if (best === Infinity) return 0;
    if (out.dot(dAB) < 0) out.negate();
    return best;
  }

  // Вершины, угодившие внутрь соседа, и есть площадка контакта; их среднее даёт плечо,
  // которым кость реально повёрнута вокруг грани, а не вокруг произвольной точки.
  function addInside(src, dst, ax) {
    for (let k = 0; k < 8; k++) {
      corner.copy(local[k]).applyQuaternion(src.quat).add(src.pos);
      inLocal.subVectors(corner, dst.pos);
      if (Math.abs(inLocal.dot(ax[0])) <= half
        && Math.abs(inLocal.dot(ax[1])) <= half
        && Math.abs(inLocal.dot(ax[2])) <= half) {
        pt.add(corner);
        cpCount += 1;
      }
    }
  }

  // Пара не проходит сквозь друга: сначала убираем проникновение, потом гасим сближение
  // импульсом с вращением — удар ребром разворачивает сильнее удара плашмя.
  function collidePair(a, b) {
    if (a.delay > 0 || b.delay > 0) return;
    if (a.pos.distanceToSquared(b.pos) > REACH2) return;
    const ov = satDepth(a, b);
    if (ov <= 0) return;
    // Кость в покое для пары статична: шаг физики её пропускает, и смещение, выданное ей тут,
    // никто не интегрировал бы — лёгшая кость съехала бы с места молча.
    const wa = a.settled ? 0 : 1;
    const wb = b.settled ? 0 : 1;
    if (!wa && !wb) return;

    const wSum = wa + wb;
    // Проникновение убираем в два приёма: за один подшаг кость успевает сблизиться на половину
    // своей опоры, а правка первой же итерации упирается в сукно и оставляет остаток.
    let depth = ov;
    for (let pass = 0; pass < 2 && depth > 0; pass++) {
      const corr = Math.max(0, depth + cfg.DICE_PAIR_GAP * half - P.PAIR_SLOP * half) * P.PAIR_CORRECTION;
      a.pos.addScaledVector(nrm, -corr * (wa / wSum));
      b.pos.addScaledVector(nrm, corr * (wb / wSum));
      // Расталкивание не имеет права топить кость: сукно поднимет её только на следующем шаге, и
      // один кадр она просидит в столе. Опора куба — половина суммы модулей вертикальных компонент
      // его осей; оси уже посчитаны в satDepth.
      if (wa) a.pos.y = Math.max(a.pos.y, half * (Math.abs(axA[0].y) + Math.abs(axA[1].y) + Math.abs(axA[2].y)));
      if (wb) b.pos.y = Math.max(b.pos.y, half * (Math.abs(axB[0].y) + Math.abs(axB[1].y) + Math.abs(axB[2].y)));
      depth = pass === 0 ? satDepth(a, b) : 0;
    }

    cpCount = 0;
    pt.set(0, 0, 0);
    addInside(a, b, axB);
    addInside(b, a, axA);
    if (cpCount) pt.multiplyScalar(1 / cpCount);
    else pt.addVectors(a.pos, b.pos).multiplyScalar(0.5);

    rA.subVectors(pt, a.pos);
    rB.subVectors(pt, b.pos);
    vA.crossVectors(a.omega, rA).add(a.vel);
    vB.crossVectors(b.omega, rB).add(b.vel);
    rel.subVectors(vB, vA);
    const vn = rel.dot(nrm);
    if (vn >= 0) return;

    // Тензор инерции куба изотропен, поэтому |r×n|² входит в знаменатель без переноса осей.
    const kN = wa + wb + (cr.copy(rA).cross(nrm).lengthSq() * wa + cr.copy(rB).cross(nrm).lengthSq() * wb) / I;
    const e = -vn > P.PAIR_BOUNCE_MIN ? P.PAIR_BOUNCE : 0;
    const jn = -(1 + e) * vn / kN;
    applyImpulse(a, b, imp.copy(nrm).multiplyScalar(jn), wa, wb);

    // Касательная в пределе μ·N: без неё кости разъезжаются, скользя гранью по грани.
    vA.crossVectors(a.omega, rA).add(a.vel);
    vB.crossVectors(b.omega, rB).add(b.vel);
    rel.subVectors(vB, vA);
    tan.copy(rel).addScaledVector(nrm, -rel.dot(nrm));
    const slip = tan.length();
    if (slip < 1e-9) return;
    tan.multiplyScalar(1 / slip);
    const kT = wa + wb + (cr.copy(rA).cross(tan).lengthSq() * wa + cr.copy(rB).cross(tan).lengthSq() * wb) / I;
    const limit = P.PAIR_FRICTION * jn;
    const jt = Math.max(-limit, Math.min(limit, -slip / kT));
    applyImpulse(a, b, imp.copy(tan).multiplyScalar(jt), wa, wb);
  }

  // Обратная масса и момент у лёгшей кости нулевые: импульс уходит только в движущуюся.
  function applyImpulse(a, b, J, wa, wb) {
    a.vel.addScaledVector(J, -wa);
    b.vel.addScaledVector(J, wb);
    a.omega.addScaledVector(cr.crossVectors(rA, J), -wa / I);
    b.omega.addScaledVector(cr.crossVectors(rB, J), wb / I);
  }

  // Порядок подшага общий с живым показом: холостой прогон обязан совпасть с ним шаг в шаг.
  function stepPair(states, h) {
    for (const s of states) {
      if (!s.settled) stepDie(s, h);
    }
    collidePair(states[0], states[1]);
  }

  function cloneDie(s) {
    const n = newDieState();
    n.pos.copy(s.pos);
    n.quat.copy(s.quat);
    n.vel.copy(s.vel);
    n.omega.copy(s.omega);
    n.delay = s.delay;
    n.want = s.want;
    // Покой и счётчик не переносим: по умолчанию кость «лежащая», прогон оборвался бы на первом шаге.
    n.settled = false;
    n.settleFrames = 0;
    return n;
  }

  const euler = new THREE.Euler();
  const axis = new THREE.Vector3();

  // Дорожки разнесены: в холостом прогоне кости не толкают друг друга, подбор грани независим.
  function rollDie(i, rnd) {
    const rand = (a, b) => a + rnd() * (b - a);
    const s = newDieState();
    s.quat.setFromEuler(euler.set(rand(0, 3.1), rand(0, 3.1), rand(0, 3.1)));
    s.pos.set(
      cx + P.LANES[i] + rand(-P.LANE_JITTER, P.LANE_JITTER),
      cfg.DICE_TOSS_HEIGHT + i * 0.04,
      cz + rand(-0.03, 0.03));
    s.vel.set(
      rand(-1, 1) * cfg.DICE_TOSS_SIDE * 0.5,
      cfg.DICE_TOSS_UP * rand(0.85, 1.15),
      rand(-1, 1) * cfg.DICE_TOSS_SIDE * 0.5);
    s.omega.copy(axis.set(rand(-1, 1), rand(-1, 1), rand(-1, 1))).normalize()
      .multiplyScalar(cfg.DICE_SPIN_SPEED * rand(0.7, 1.3));
    return s;
  }

  function runAlone(seed, budget, want) {
    const s = cloneDie(seed);
    for (let n = 1; n <= budget; n++) {
      stepDie(s, cfg.SUB_STEP);
      if (s.settled) return flatTop(s.quat) === want;
    }
    return false;
  }

  function runTogether(seeds, budget, values) {
    const pair = seeds.map(cloneDie);
    pair.forEach((s, i) => { s.delay = i * cfg.DICE_SECOND_DELAY; });
    for (let n = 1; n <= budget; n++) {
      stepPair(pair, cfg.SUB_STEP);
      if (pair.every((s) => s.settled)) break;
    }
    return pair.every((s, i) => s.settled && flatTop(s.quat) === values[i]);
  }

  // Подбор броска под серверный результат честным прогоном. null — стартов не хватило: показ уходит на прежнюю доводку.
  function searchThrow(values, rnd = Math.random) {
    const budget = Math.max(1, Math.round(P.MAX_SETTLE_S / cfg.SUB_STEP));
    const seeds = [];
    let tries = 0;
    for (let i = 0; i < 2; i++) {
      let found = null;
      for (let t = 0; t < P.DIE_TRIES && !found; t++) {
        tries++;
        const seed = rollDie(i, rnd);
        if (runAlone(seed, budget, values[i])) found = seed;
      }
      if (!found) return null;
      seeds.push(found);
    }
    // В паре кости могут зацепить друг друга: набор прогоняется целиком, не сошлось — вторую подбирают заново.
    for (let t = 0; t <= P.PAIR_TRIES; t++) {
      if (runTogether(seeds, budget, values)) return { states: seeds, tries, pairTries: t };
      let found = null;
      for (let u = 0; u < P.DIE_TRIES && !found; u++) {
        tries++;
        const seed = rollDie(1, rnd);
        if (runAlone(seed, budget, values[1])) found = seed;
      }
      if (!found) return null;
      seeds[1] = found;
    }
    return null;
  }

  return { stepDie, stepPair, collidePair, satDepth, flatTop, spin, rollDie, cloneDie, searchThrow };
}
