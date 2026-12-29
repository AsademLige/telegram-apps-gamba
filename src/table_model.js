import * as THREE from 'three';

// Стол общее тело для костей и «21»: масштаб, посадка по вершине диска, тонировка мешка,
// выступ сукна и невидимый якорь кадрирования. Расхождение в одной строке вернуло бы
// границу мешка в кадр на одном из столов.
// cfg: { scale, top, offset, envIntensity, bagDim, bagNodes, felt: {ENABLED, NODE, OVERHANG, SPREAD}, feltShade }
// feltShade не входит в felt: выступ и нода общие у двух столов (BJ_TABLE.felt =
// DICE_TABLE_FELT), а отсечка затемнения привязана к содержимому кадра — у костей она
// кончается перед центром пятна лампы (TO 0.30), на «21» перед дальней линией разметки (TO 0.18).
export function buildTable({ source, name, cfg, group, fitObjects }) {
  const table = source;
  table.name = name;
  table.scale.setScalar(cfg.scale);
  table.position.set(cfg.offset[0], cfg.offset[1] - cfg.top * cfg.scale, cfg.offset[2]);
  // Без своей доли отражённого окружения ткани светятся ровно по всей площади, и край стола остаётся видимой границей.
  const dim = new Set(cfg.bagNodes || []);
  table.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      m.envMapIntensity = cfg.envIntensity;
      // Мешок уходит в темноту цветом: луч прожектора в three не режется слоями объектов, тьма по краям достаётся только альбедо.
      if (dim.has(o.name) && m.color) m.color.multiplyScalar(cfg.bagDim);
    }
  });
  group.add(table);
  fitObjects.push(table);

  // Якорь кадрирования — невидимый круг ширины диска на плоскости пола: сукно в кадре заменяет им прежний контур, иначе растянутое сукно вернуло бы границу стола в кадр. Якорь нужен и при выключенном выступе.
  const node = table.getObjectByName(cfg.felt.NODE);
  if (!node) return table;
  node.geometry.computeBoundingBox();
  const r = node.geometry.boundingBox.max.z;
  const anchor = new THREE.Mesh(new THREE.CircleGeometry(r * cfg.scale, 48));
  anchor.name = `${name}FitAnchor`;
  anchor.rotation.x = -Math.PI / 2;
  anchor.visible = false;
  group.add(anchor);
  fitObjects.push(anchor);

  // Рост на k и сдвиг на (k−1)·r: дальняя граница возвращается на −r, ближняя уходит за край кадра.
  const felt = cfg.felt;
  if (felt.ENABLED && felt.OVERHANG > 0) {
    // Выступ задан в юнитах лотка, а нода живёт в масштабе модели.
    const k = 1 + felt.OVERHANG / cfg.scale / (2 * r);
    node.scale.set(1 + (felt.SPREAD || 1) * (k - 1), 1, k);
    node.position.z += (k - 1) * r;
  }
  applyFeltShade(node, cfg.feltShade);
  return table;
}

// Затемнение по дальнему краю — в шейдере сукна, а не вершинным цветом: диск триангуирован
// веером от центра, и треугольник тянется от обода (z=−0.113) до середины поля (z=+0.069).
// Вершинный множитель линейно размазался бы по всему пятну прожектора — замер дал просадку
// пятна со 126 до 113 вместо того, чтобы тронуть только дугу. Интерполируется сама глубина,
// она в пределах треугольника точна, поэтому край считается на пиксель.
function applyFeltShade(node, shade) {
  if (!shade || !shade.ENABLED || !node.isMesh) return;
  const geo = node.geometry;
  geo.computeBoundingBox();
  const z0 = geo.boundingBox.min.z;
  const span = Math.max(1e-6, geo.boundingBox.max.z - geo.boundingBox.min.z);
  const from = shade.FROM === undefined ? 0 : shade.FROM;
  const to = Math.max(from + 0.01, shade.TO === undefined ? 1 : shade.TO);
  // Числа запекаются в исходник: прокидывать униформы незачем, настройка постоянна на загрузку,
  // и формат с фиксированной точкой обязателен — «1» вместо «1.0» читается GLSL как int и рвёт mix.
  const f = (n) => Number(n).toFixed(5);
  const expr = [
    'float feltT = clamp((vFeltZ - ' + f(z0) + ') / ' + f(span) + ', 0.0, 1.0);',
    'float feltK = clamp((feltT - ' + f(from) + ') / ' + f(to - from) + ', 0.0, 1.0);',
    'diffuseColor.rgb *= mix(' + f(shade.FAR) + ', ' + f(shade.NEAR) + ', pow(feltK, ' + f(Math.max(0.01, shade.GAMMA || 1)) + '));',
  ].join('\n      ');
  for (const m of [].concat(node.material)) {
    if (!m) continue;
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'varying float vFeltZ;\nvoid main() {\n\tvFeltZ = position.z;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFeltZ;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n      ' + expr);
    };
    // Ключ обязан меняться вместе с настройкой: иначе программа останется собранной от прежних чисел.
    m.customProgramCacheKey = () => `feltShade:${[shade.FAR, shade.NEAR, shade.GAMMA, from, to, z0, span].join(',')}`;
    m.needsUpdate = true;
  }
}
