import * as THREE from 'three';

// Печатная разметка мест под карты на столе «21»: две рамки, собранные на одном холсте.
// Размер берётся из фактических рядов (rows.x0, шаг, ширина и длина карты из модели), поэтому
// разметка не разъезжается с рукой, если ROWS.OVERLAP или WIDTH меняются.
// cfg: BJ_MARKERS; cardW/cardL — след карты на сукне в юнитах стола.
export function buildBJMarkers({ cfg, group, rows, spacing, cardW, cardL, max, tableCfg, renderer }) {
  if (!cfg || !cfg.ENABLED) return null;

  const halfW = cardW / 2;
  const halfL = cardL / 2;
  const pad = cfg.PAD;
  // Размечается не весь ряд, а cfg.SLOTS мест: дальше стоит колода.
  const places = Math.max(1, Math.min(cfg.SLOTS || max, max));
  // Края рамки — на запасе от граней крайних карт ряда: встык карты закрыли бы линию, и ряд
  // выглядел бы лежащим поверх разметки, а не внутри неё.
  const xLeft = rows.x0 - halfW - pad;
  const xRight = rows.x0 + (places - 1) * spacing + halfW + pad;
  let zBack = rows.DEALER_Z - halfL - pad;
  let zFront = rows.PLAYER_Z + halfL + pad;
  // Карта добора выдвинута к игроку на PENDING_Z: без запаса её край встал бы на линию
  // ряда. По горизонтали ряд симметричен дилерскому — за правый край добор выходит только при
  // полностью забитом ряду, и рамка под это не растёт, чтобы два места не отличались шириной.
  if (cfg.INCLUDE_PENDING) {
    const drawZ = rows.PLAYER_Z + rows.PENDING_Z + halfL + pad;
    if (drawZ > zFront) zFront = drawZ;
  }
  const w = xRight - xLeft;
  const h = zFront - zBack;
  if (!(w > 0 && h > 0)) return null;

  // Текселей на юнит: холст покрывает весь блок рядов, и сторона 1024 держится за большей.
  const px = cfg.RESOLUTION / Math.max(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(w * px));
  canvas.height = Math.max(2, Math.round(h * px));
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, cfg.LINE * px);
  const r = Math.min(cfg.CORNER * px, canvas.width / 2, canvas.height / 2);
  // Оси холста совпадают с осями стола: вниз идут ближайшие к игроку ряды, то есть дилер вверху,
  // сторона игрока внизу; горизонталь рядов общая, поэтому рамки различаются только высотой.
  const left = (rows.x0 - halfW - xLeft) * px;
  const right = (rows.x0 + (places - 1) * spacing + halfW - xLeft) * px;
  const box = (z) => [left, (z - halfL - zBack) * px, right - left, 2 * halfL * px];
  strokeBox(ctx, ...box(rows.DEALER_Z), r);
  strokeBox(ctx, ...box(rows.PLAYER_Z), r);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 1;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    color: new THREE.Color(cfg.COLOR),
    transparent: true,
    opacity: cfg.ALPHA,
    roughness: cfg.ROUGHNESS,
    metalness: 0,
    // Глубину не пишет: плоскость — декаль, и её поля с альфой 0 не должны становиться
    // отдельным слоем над сукном.
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: cfg.DEPTH_BIAS_FACTOR,
    polygonOffsetUnits: cfg.DEPTH_BIAS_UNITS,
  });
  // Окружение стола приглушено до 0.12 (DICE_TABLE_ENV_INTENSITY), а у материала по умолчанию
  // единица: со своим env разметка ловила бы отражённый свет в восемь раз сильнее ткани.
  if (tableCfg) mat.envMapIntensity = tableCfg.envIntensity;

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.name = 'BJMarkers';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((xLeft + xRight) / 2, cfg.Y, (zBack + zFront) / 2);
  group.add(mesh);
  return mesh;
}

function strokeBox(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
  ctx.stroke();
}
