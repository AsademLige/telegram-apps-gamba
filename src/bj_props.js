import * as THREE from 'three';
import { bakeVariants } from './prize_model.js';
import { buildShadow } from './chips_decor.js';

const deg = THREE.MathUtils.degToRad;

// Шум по семени, не Math.random: горстка, насыпанная заново на каждой перезагрузке
// страницы, читается как дерганье стола, а декор обязан быть одним и тем же кадром.
function seeded(seed) {
  let s = (Math.floor(seed) || 1) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Угол лежит в тёмной части стола вне пятна лампы, и без своей тонировки он ярче ткани под
// собой. Снимаем одним множителем и краску, и свечение: эмиссия, оставленная нетронутой,
// горела бы вспышкой на уже тёмном металле. Тот же приём, что у горсток костей.
// По Set, а не по списку: шесть монет горки запекаются из одного материала, и проход по
// массиву ударил бы множителем по одной краске шесть раз (0.4^6 — слиток вместо монеты).
function shadeMaterials(mats, factor) {
  if (!(factor > 0) || factor >= 1) return;
  for (const m of new Set(mats)) {
    if (m.color) m.color.multiplyScalar(factor);
    m.emissiveIntensity = (m.emissiveIntensity || 0) * factor;
  }
}

// Револьвер лежит профилем вверх: модель стоит на рукояти (X — вдоль ствола, Y — вверх
// профиля, Z — толщина), поэтому укладывание задаётся поворотом, а нормировка идёт по
// длиннейшей грани — так SPAN читается длиной оружия, а не диагональю вместе с рукоятью.
function buildRevolver(cfg, scene, anisotropy, shade) {
  const node = scene.getObjectByName(cfg.NODE);
  if (!node) throw new Error(`${cfg.URL}: не найден узел ${cfg.NODE}`);
  scene.updateWorldMatrix(true, true);
  const own = new THREE.Box3().setFromObject(node);
  const size = own.getSize(new THREE.Vector3());
  const center = own.getCenter(new THREE.Vector3());

  const root = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.scale.setScalar(cfg.SPAN / Math.max(size.x, size.y, size.z, 1e-6));
  tilt.rotation.set(...(cfg.ROT_DEG || [0, 0, 0]).map(deg));
  // Снос центра через обёртку: запись в position узла стёрла бы его сдвиг из редактора.
  node.position.sub(center);
  tilt.add(node);
  root.add(tilt);
  root.updateMatrixWorld(true);

  // Посадка снимается уже с повёрнутой сетки: до поворота нижняя точка — дно рукояти,
  // после — борт ствола, и без пересчёта оружие утонуло бы в сукне или висело над ним.
  const laid = new THREE.Box3().setFromObject(tilt);
  tilt.position.set(
    -(laid.min.x + laid.max.x) / 2,
    -(laid.min.y + cfg.SINK),
    -(laid.min.z + laid.max.z) / 2);

  const mats = [];
  node.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m || mats.includes(m)) continue;
      mats.push(m);
      if (m.map) m.map.anisotropy = anisotropy;
      if (cfg.GLOW > 0 && m.map) {
        m.emissive = new THREE.Color(cfg.GLOW_COLOR);
        m.emissiveMap = m.map;
        m.emissiveIntensity = cfg.GLOW;
      }
    }
  });
  shadeMaterials(mats, shade);

  root.position.set(cfg.POS[0], 0, cfg.POS[1]);
  root.rotation.y = deg(cfg.YAW_DEG || 0);
  return { root, mats, box: laid };
}

// Рубашки под оружием — те же карты, что колода: свой масштаб или своя рубашка читаются
// как чужой предмет на столе, а не как сданные в закрытую.
function buildCards(cfg, card, parent, shade) {
  const made = [];
  // Под тонировку снимается клон, а не сам backMat: рубашку носит и колода, и живые карты, и
  // множитель, записанный в общий материал, затемнил бы раздачу вместе с декором.
  let mat = card.backMat;
  if (mat && shade < 1) {
    mat = mat.clone();
    shadeMaterials([mat], shade);
  }
  for (let i = 0; i < cfg.COUNT; i += 1) {
    const root = card.proto.clone(true);
    root.position.sub(card.center);
    const decal = root.getObjectByName(card.nodes.TEXT);
    if (decal) decal.visible = false;
    const back = root.getObjectByName(card.nodes.BACK);
    if (back && mat) back.material = mat;
    const holder = card.wrap(root);
    holder.rotation.x = Math.PI;
    holder.rotation.y = deg(cfg.YAW_DEG[i % cfg.YAW_DEG.length]);
    const off = cfg.OFFSET[i % cfg.OFFSET.length];
    // LIFT поднимает рубашки над плоскостью ряда: шестое место дилера стоит в том же
    // слое, и без зазора карты легли бы встык по глубине — z-fighting вместо декора.
    holder.position.set(
      cfg.POS[0] + off[0],
      card.thickness * (0.5 + (cfg.LIFT || 0) + i * cfg.GAP),
      cfg.POS[1] + off[1]);
    parent.add(holder);
    made.push(holder);
  }
  return { holders: made, mat };
}

// Монеты кладутся кольцами: один круг читается россыпью, а горка — это второй ряд
// поверх первого, поэтому слои заданы списком, а не случайным разбросом.
function buildCoins(cfg, scene, variantNodes, anisotropy, shade) {
  const baked = bakeVariants({
    source: scene,
    variants: variantNodes,
    size: cfg.SIZE,
    name: cfg.URL,
  });
  const rnd = seeded(cfg.SEED);
  const meshes = baked.map((u) => {
    const mesh = new THREE.InstancedMesh(u.geo, u.material, cfg.LAYERS.length * cfg.LAYERS[0][1]);
    mesh.frustumCulled = false;
    mesh.count = 0;
    return mesh;
  });
  const mat = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  for (const u of baked) {
    if (cfg.GLOW > 0 && u.material && u.material.map) {
      u.material.emissive = new THREE.Color(cfg.GLOW_COLOR);
      u.material.emissiveMap = u.material.map;
      u.material.emissiveIntensity = cfg.GLOW;
    }
    if (u.material && u.material.map) u.material.map.anisotropy = anisotropy;
  }
  shadeMaterials(baked.map((u) => u.material).filter(Boolean), shade);

  let i = 0;
  for (let layer = 0; layer < cfg.LAYERS.length; layer += 1) {
    const [ring, n] = cfg.LAYERS[layer];
    for (let k = 0; k < n; k += 1, i += 1) {
      const mesh = meshes[i % meshes.length];
      const a = (k / n) * Math.PI * 2 + rnd() * 1.2;
      // Дальний ряд чуть рыхлее: идеальная окружность выглядит напечатанной, а не ссыпанной.
      const r = ring * (1 + (rnd() - 0.5) * (layer ? cfg.JITTER : cfg.JITTER * 2));
      const tilt = layer === 0 ? 0 : cfg.TILT_DEG;
      p.set(Math.cos(a) * r, cfg.Y0 + layer * cfg.STEP, Math.sin(a) * r);
      e.set(deg(rnd() * tilt), rnd() * Math.PI * 2, deg((rnd() - 0.5) * tilt));
      mat.compose(p, q.setFromEuler(e), one);
      mesh.setMatrixAt(mesh.count, mat);
      mesh.count += 1;
    }
  }
  const group = new THREE.Group();
  group.name = 'BJCoinHeap';
  group.position.set(cfg.POS[0], 0, cfg.POS[1]);
  group.rotation.y = deg(cfg.YAW_DEG || 0);
  for (const mesh of meshes) {
    if (!mesh.count) continue;
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
  return { group, baked };
}

// Угол стола: револьвер лёг на две закрытые карты, рядом горстка монет. Только украшение —
// в fitObjects не входит (кадр от декора не двигается), в тапы не попадает (тычки
// обрабатываются по своим спискам: фишки, карты добора) и стоит за краем рядов раздачи.
export function buildBJProps({ cfg, card, revolverScene, coinsScene, anisotropy }) {
  const group = new THREE.Group();
  group.name = 'BJProps';
  group.position.set(cfg.POS[0], 0, cfg.POS[1]);
  group.rotation.y = deg(cfg.YAW_DEG || 0);
  const shadows = [];
  const shade = cfg.SHADE && cfg.SHADE.ENABLED ? cfg.SHADE.FACTOR : 1;
  let rev = null;
  let heap = null;
  let decor = null;

  if (cfg.CARDS.ENABLED) decor = buildCards(cfg.CARDS, card, group, shade);

  if (cfg.REVOLVER.ENABLED && revolverScene) {
    rev = buildRevolver(cfg.REVOLVER, revolverScene, anisotropy, shade);
    group.add(rev.root);
    if (cfg.REVOLVER.SHADOW && cfg.REVOLVER.SHADOW.ENABLED) {
      // Высота пятна остаётся за SHADOW.Y: buildShadow прибавляет её сам, и переданная
      // в POS второй координатой она легла бы вдвое выше сукна.
      const sh = buildShadow({
        POS: [cfg.REVOLVER.POS[0], 0, cfg.REVOLVER.POS[1]],
        SHADOW: cfg.REVOLVER.SHADOW,
      });
      if (sh) {
        sh.name = 'BJRevolverShadow';
        // buildShadow кладёт пятно плашмя поворотом вокруг X; доворот вокруг Z после него
        // крутит уже само пятно в плоскости сукна, поэтому ось тени идёт вдоль ствола,
        // а не остаётся горизонтальной лужей, когда револьвер развёрнут по диагонали угла.
        sh.rotation.z = deg(cfg.REVOLVER.YAW_DEG || 0);
        group.add(sh);
        shadows.push(sh);
      }
    }
  }

  if (cfg.COINS.ENABLED && coinsScene) {
    const nodes = (cfg.COINS.VARIANTS || [])
      .map((n) => coinsScene.getObjectByName(n)).filter(Boolean);
    heap = buildCoins(cfg.COINS, coinsScene, nodes.length ? nodes : null, anisotropy, shade);
    group.add(heap.group);
  }

  return {
    group,
    dispose() {
      if (decor && decor.mat && decor.mat !== card.backMat) decor.mat.dispose();
      if (rev) {
        for (const m of rev.mats) {
          if (m.map) m.map.dispose();
          if (m.normalMap) m.normalMap.dispose();
          m.dispose();
        }
      }
      if (heap) {
        for (const u of heap.baked) {
          u.geo.dispose();
          if (u.material) u.material.dispose();
        }
      }
      for (const sh of shadows) {
        sh.geometry.dispose();
        if (sh.material.map) sh.material.map.dispose();
        sh.material.dispose();
      }
      if (group.parent) group.parent.remove(group);
    },
  };
}
