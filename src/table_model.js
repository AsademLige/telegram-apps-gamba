import * as THREE from 'three';

// Стол общее тело для костей и «21»: масштаб, посадка по вершине диска, тонировка мешка,
// выступ сукна и невидимый якорь кадрирования. Расхождение в одной строке вернуло бы
// границу мешка в кадр на одном из столов.
// cfg: { scale, top, offset, envIntensity, bagDim, bagNodes, felt: {ENABLED, NODE, OVERHANG, SPREAD} }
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
  return table;
}
