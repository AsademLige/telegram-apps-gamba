import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// Тень — отдельный узел в масштабе лотка: в группе она уехала бы вместе с её множителем SPAN.
// Экспортируется: декор угла «21» садится на сукно тем же пятном, и второй реализации
// градиента здесь не место.
export function buildShadow(cfg) {
  const sh = cfg.SHADOW;
  if (!sh || !sh.ENABLED) return null;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const tint = new THREE.Color(sh.COLOR || '#000000');
  const core = Math.min(0.95, Math.max(0, sh.CORE === undefined ? 0.45 : sh.CORE));
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (let i = 0; i <= 16; i += 1) {
    const t = i / 16;
    // Квадратичный спад за ядром: линейный читается как нарисованное пятно, а не контакт.
    const a = t <= core ? 1 : Math.pow(1 - (t - core) / (1 - core), 2);
    grad.addColorStop(t, `rgba(${Math.round(tint.r * 255)},${Math.round(tint.g * 255)},${Math.round(tint.b * 255)},${a.toFixed(3)})`);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: sh.OPACITY === undefined ? 0.5 : sh.OPACITY,
    // Глубина не пишется: пятно не должно отрезать фишки, стоящие в нём.
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.name = 'DiceChipsShadow';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(
    cfg.POS[0] + (sh.OFFSET ? sh.OFFSET[0] : 0),
    cfg.POS[1] + (sh.Y === undefined ? 0.0005 : sh.Y),
    cfg.POS[2] + (sh.OFFSET ? sh.OFFSET[1] : 0),
  );
  mesh.scale.set(sh.SIZE[0], sh.SIZE[1], 1);
  return mesh;
}

// Нормализация через обёртку: запись в position узла pile стёрла бы его сдвиг из редактора.
export async function createChipsDecor({ cfg, renderer, modelUrl, dracoPath }) {
  const draco = new DRACOLoader();
  draco.setDecoderPath(dracoPath || new URL('../assets/draco/', import.meta.url).href);
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  const gltf = await loader.loadAsync(modelUrl);
  draco.dispose();

  const pile = gltf.scene.getObjectByName(cfg.NODE);
  if (!pile) throw new Error(`${modelUrl}: не найден узел ${cfg.NODE}`);

  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(pile);
  const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  const center = box.getCenter(new THREE.Vector3());

  const group = new THREE.Group();
  group.name = 'DiceChips';
  const inner = new THREE.Group();
  inner.add(pile);
  group.add(inner);
  // SINK задан в масштабе лотка, поэтому уходит в позицию группы, а не в обёртку.
  inner.position.set(-center.x, -box.min.y, -center.z);
  group.scale.setScalar(cfg.SPAN / Math.max(span, 1e-6));
  group.position.set(cfg.POS[0], cfg.POS[1] - cfg.SINK, cfg.POS[2]);
  group.rotation.y = THREE.MathUtils.degToRad(cfg.YAW_DEG || 0);

  const anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 1;
  const shade = cfg.SHADE && cfg.SHADE.ENABLED ? cfg.SHADE.FACTOR : 1;
  const materials = [];
  pile.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m || materials.includes(m)) continue;
      materials.push(m);
      if (m.map) m.map.anisotropy = anisotropy;
      if (cfg.GLOW > 0 && m.map) {
        m.emissive = new THREE.Color(cfg.GLOW_COLOR);
        m.emissiveMap = m.map;
        m.emissiveIntensity = cfg.GLOW;
      }
      // Горсток в глубине кадра обязан быть темнее стола: снимаем и краску, и свечение одним
      // множителем, иначе эмиссия осталась бы вспышкой на затемнённой пластмассе.
      if (shade < 1) {
        if (m.color) m.color.multiplyScalar(shade);
        m.emissiveIntensity = (m.emissiveIntensity || 0) * shade;
      }
    }
  });

  const shadow = buildShadow(cfg);

  return {
    group,
    // Тень вне группы: нужен тот же родитель, что у кучки, но без её масштаба и доворота.
    shadow,
    dispose() {
      pile.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const m of [].concat(o.material)) {
          if (m.map) m.map.dispose();
          if (m.normalMap) m.normalMap.dispose();
        }
      });
      for (const m of materials) m.dispose();
      if (shadow) {
        shadow.geometry.dispose();
        if (shadow.material.map) shadow.material.map.dispose();
        shadow.material.dispose();
      }
    },
  };
}
