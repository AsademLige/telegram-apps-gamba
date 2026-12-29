import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Разрезание готовых горок на отдельные жетоны. Горки лежат в chips.glb: в файле нет
// одиночной фишки, есть четыре стопки по нескольку жетонов в каждой. Поток выигрыша и
// кластер ставки работают одними и теми же жетонами, поэтому helpers живут здесь, а не
// внутри стола.

// Компонента альбедо выше единицы осветляет жетон сверх текстуры; потолок держит
// тон в пределах, где умножение не превращает фишку в плоское пятно.
export const clampChannel = (v) => Math.max(0, Math.min(6, v));

// Средний цвет текстуры жетона в линейном пространстве: тон номинала подбирается
// под него, иначе умножение дало бы произведение цвета на краску фишки.
export function mapAverage(tex) {
  const img = tex?.source?.data;
  if (!img || !img.width) return null;
  const cv = document.createElement('canvas');
  cv.width = 16;
  cv.height = 16;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0, 16, 16);
  const d = cx.getImageData(0, 0, 16, 16).data;
  const acc = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 32) continue;
    acc[0] += d[i]; acc[1] += d[i + 1]; acc[2] += d[i + 2];
    n += 1;
  }
  if (!n) return null;
  return new THREE.Color().setRGB(acc[0] / (255 * n), acc[1] / (255 * n), acc[2] / (255 * n), THREE.SRGBColorSpace);
}

// Жетоны в горстке лежат друг над другом с зазором: горизонталь в таком зазоре не
// пересекает ни одной грани, поэтому разрез по ней не оставляет скола и не режет жетон
// пополам. Полоса — все треугольники, целиком лежащие между двумя соседними швами.
export function triangleSpans(pos) {
  const spans = [];
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const a = pos.getY(i);
    const b = pos.getY(i + 1);
    const c = pos.getY(i + 2);
    spans.push([Math.min(a, b, c), Math.max(a, b, c)]);
  }
  return spans;
}

// Шов ищется перебором в окне вокруг нужной высоты: берётся уровень с наименьшим числом
// пересекаемых граней, то есть реальный зазор между жетонами, а не расчётная высота.
export function seamAt(spans, target, window, step) {
  let best = target;
  let least = Infinity;
  for (let y = target - window; y <= target + window + 1e-9; y += step) {
    let cut = 0;
    for (const [lo, hi] of spans) if (hi > y + 1e-6 && lo < y - 1e-6) cut += 1;
    if (cut < least) {
      least = cut;
      best = y;
    }
  }
  return best;
}

export function bandGeometry(src, spans, y0, y1) {
  const take = [];
  for (let t = 0; t < spans.length; t += 1) {
    if (spans[t][0] >= y0 - 1e-6 && spans[t][1] <= y1 + 1e-6) take.push(t * 3, t * 3 + 1, t * 3 + 2);
  }
  const geo = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const attr = src.attributes[name];
    if (!attr) continue;
    const size = attr.itemSize;
    const out = new Float32Array(take.length * size);
    for (let i = 0; i < take.length; i += 1) {
      const from = take[i] * size;
      for (let k = 0; k < size; k += 1) out[i * size + k] = attr.array[from + k];
    }
    geo.setAttribute(name, new THREE.BufferAttribute(out, size));
  }
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

// Нижний край полосы — начало фаски под верхним жетоном, верхний — самая верхняя вершина
// горки. Срез по уровню вершин, а не по расчётной высоте, обязателен: гранящая его стенка
// целиком попадает в полосу, и вместо разрыва в корпусе остаётся ровный край под крышку.
function topChip(levels, radius, cfg) {
  const groups = [];
  for (const y of levels) {
    const last = groups[groups.length - 1];
    if (last && y - last.end <= cfg.GROUP_TOL) last.end = y;
    else groups.push({ start: y, end: y });
  }
  if (groups.length < 2) return null;
  const y1 = levels[levels.length - 1];
  const y0 = groups[groups.length - 2].start;
  const h = y1 - y0;
  if (h < cfg.MIN_CHIP || h > cfg.MAX_CHIP) return null;
  return { y0, y1, r0: radius.get(y0), r1: radius.get(y1) };
}

// Диск-крышка: веер из центра в окружность, УВом попадающий в круг лица на атласе.
// Порядок обхода меняется вместе с направлением нормали: она пишется вручную, и без
// смены порядка front-side материал отсёк бы нижнюю крышку как заднюю.
function capGeometry(cx, cz, r, y, dir, face, seg) {
  const pos = [];
  const nor = [];
  const uv = [];
  const put = (x, z, u, v) => {
    pos.push(x, y, z);
    nor.push(0, dir, 0);
    uv.push(u, v);
  };
  for (let i = 0; i < seg; i += 1) {
    const a = (i / seg) * Math.PI * 2;
    const b = ((i + 1) / seg) * Math.PI * 2;
    const [a0, a1] = dir > 0 ? [b, a] : [a, b];
    put(cx, cz, face[0], face[1]);
    put(cx + Math.cos(a0) * r, cz + Math.sin(a0) * r, face[0] + Math.cos(a0) * face[2], face[1] + Math.sin(a0) * face[2]);
    put(cx + Math.cos(a1) * r, cz + Math.sin(a1) * r, face[0] + Math.cos(a1) * face[2], face[1] + Math.sin(a1) * face[2]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

// Одна фишка: полоса корпуса плюс две крышки, собранные в одну сетку — InstancedMesh
// держит один материал на вариант, и три части должны прийти одним геометри-объектом.
function oneChip(mesh, cfg) {
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const pos = src.attributes.position;
  if (!pos || !src.attributes.uv || !src.attributes.normal) {
    if (src !== mesh.geometry) src.dispose();
    return null;
  }
  src.computeBoundingBox();
  // Ось горстки — центр её вершин, а не начало координат узла: узлы файла смещены, и от
  // начала координат «радиус» жетона вышел бы 0.13 при диаметре 0.05.
  const cx = (src.boundingBox.min.x + src.boundingBox.max.x) / 2;
  const cz = (src.boundingBox.min.z + src.boundingBox.max.z) / 2;
  const radius = new Map();
  for (let i = 0; i < pos.count; i += 1) {
    const y = Math.round(pos.getY(i) * 1e5) / 1e5;
    const r = Math.hypot(pos.getX(i) - cx, pos.getZ(i) - cz);
    const known = radius.get(y);
    if (known === undefined || r > known) radius.set(y, r);
  }
  const levels = [...radius.keys()].sort((a, b) => a - b);
  const chip = topChip(levels, radius, cfg);
  let geo = null;
  if (chip) {
    const parts = [bandGeometry(src, triangleSpans(pos), chip.y0, chip.y1)];
    if (cfg.CAP > 0) {
      parts.push(capGeometry(cx, cz, chip.r0 * cfg.CAP, chip.y0, -1, cfg.FACE_BOTTOM, cfg.CAP_SEG));
      parts.push(capGeometry(cx, cz, chip.r1 * cfg.CAP, chip.y1, 1, cfg.FACE_TOP, cfg.CAP_SEG));
    }
    geo = mergeGeometries(parts, false);
    for (const p of parts) if (p !== geo) p.dispose();
    if (geo) {
      // Растяжка вокруг нижнего края: иначе жетон уехал бы вверх на половину своей высоты.
      geo.translate(0, -chip.y0, 0);
      if (cfg.TALL > 0 && cfg.TALL !== 1) geo.scale(1, cfg.TALL, 1);
      geo.computeBoundingBox();
    }
  }
  if (src !== mesh.geometry) src.dispose();
  return geo;
}

// По одной фишке из каждой горки: сетка берётся полосой с крышками, материал — клоном
// с тонировкой номинала. Клон обязателен: краска и свечение пишутся в материал, а его носит
// вся горка стола, и тон, записанный в исходник, перекрасил бы фишки ставки.
export function chipVariants(scene, cfg, name = 'chips.glb') {
  const pile = scene.getObjectByName(cfg.NODE);
  if (!pile) throw new Error(`${name}: не найден узел ${cfg.NODE}`);
  scene.updateWorldMatrix(true, true);
  const stacks = [];
  pile.traverse((o) => {
    if (o.isMesh && o.geometry && o.geometry.attributes.position) stacks.push(o);
  });
  if (!stacks.length) throw new Error(`${name}: в узле ${cfg.NODE} нет ни одной сетки`);
  // Порядок номиналов — по высоте горки, как в стойке: тон привязан к ставке, а файл
  // порядка узлов не обещает.
  const height = (o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y;
  const ranked = stacks.slice().sort((a, b) => height(a) - height(b));
  const out = [];
  for (const mesh of ranked) {
    if (cfg.COUNT > 0 && out.length >= cfg.COUNT) break;
    const geo = oneChip(mesh, cfg);
    if (!geo) continue;
    const proto = [].concat(mesh.material)[0];
    const material = proto ? proto.clone() : new THREE.MeshStandardMaterial({ color: 0xffffff });
    const tint = new THREE.Color((cfg.TINT && cfg.TINT[out.length]) || '#ffffff');
    const avg = mapAverage(material.map);
    if (avg) {
      tint.r = clampChannel(tint.r / Math.max(avg.r, 0.04));
      tint.g = clampChannel(tint.g / Math.max(avg.g, 0.04));
      tint.b = clampChannel(tint.b / Math.max(avg.b, 0.04));
    }
    material.color.multiply(tint.multiplyScalar(cfg.BRIGHT > 0 ? cfg.BRIGHT : 1));
    if (cfg.GLOW > 0 && material.map) {
      material.emissive = new THREE.Color(cfg.GLOW_COLOR);
      material.emissiveMap = material.map;
      material.emissiveIntensity = cfg.GLOW;
    }
    const holder = new THREE.Mesh(geo, material);
    holder.name = `Chip${out.length}`;
    holder.updateMatrixWorld(true);
    out.push(holder);
  }
  if (!out.length) throw new Error(`${name}: ни одного жетона из горок вырезать не удалось`);
  return out;
}
