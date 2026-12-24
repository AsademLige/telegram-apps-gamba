import * as THREE from 'three';

// Печать по холсту: надписи карт рисуются здесь, потому что печатных плиток в атласе
// модели нет. Модуль общий у стола ставок и у стола «21» — бумага, зерно и золото
// должны быть одной выделки.

// Плитка атласа 2x2 — шаг 0.5 по U; вторая строка уходит в минус: развёртка печаталась сверху вниз.
export const ATLAS_COLS = 2;
export const TILE_U = 0.5;

export function tileOffset(tile) {
  return [(tile % ATLAS_COLS) * TILE_U, -Math.floor(tile / ATLAS_COLS) * TILE_U];
}

// Золото с тёмной обводкой: чистый жёлтый растворился бы на кремовой бумаге.
export function paintCoin(ctx, text, x, y, cfg, halo) {
  const half = cfg.CORNER_PX * 0.5;
  ctx.font = `bold ${cfg.CORNER_PX}px ${cfg.FONT}`;
  ctx.textBaseline = 'middle';
  if (halo) {
    // Ореол дублируется в слое надписи: свечение умножается на альфу пикселя, и по чистой бумаге маска света была бы невидима.
    ctx.save();
    ctx.shadowColor = cfg.COIN_GLOW_COLOR;
    ctx.shadowBlur = cfg.COIN_HALO_PX;
    ctx.globalAlpha = cfg.COIN_HALO_ALPHA;
    ctx.fillStyle = cfg.COIN_GLOW_COLOR;
    ctx.fillText(text, x, y);
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  const g = ctx.createLinearGradient(x, y - half, x, y + half);
  g.addColorStop(0, cfg.COIN_GOLD);
  g.addColorStop(1, cfg.COIN_GOLD_DEEP);
  ctx.lineJoin = 'round';
  ctx.lineWidth = cfg.COIN_EDGE_PX * 2;
  ctx.strokeStyle = cfg.COIN_EDGE;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = g;
  ctx.fillText(text, x, y);
}

// Зерно печати: маска побайтно в ImageData — миллион ячеек эллипсами подвесил бы раздачу.
// Капли бинарные: мягкая альфа дала бы грязь вместо печати. Шум seeded — иначе зерно прыгает при перерисовке.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Маска не зависит от текста — переиспользуется между картами и перерисовками.
const grainCache = new Map();

export function grainMask(size, cfg) {
  const g = cfg.GRAIN;
  if (!g || !g.ENABLED) return null;
  const cell = Math.max(1, Math.round(g.CELL));
  const key = `${size}|${cell}|${g.KEEP}|${g.SEED}`;
  const cached = grainCache.get(key);
  if (cached) return cached;
  const mask = document.createElement('canvas');
  mask.width = size;
  mask.height = size;
  const m = mask.getContext('2d');
  const rnd = mulberry32(g.SEED);
  const img = m.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const alpha = rnd() < g.KEEP ? 255 : 0;
      const h = Math.min(cell, size - y);
      const w = Math.min(cell, size - x);
      for (let dy = 0; dy < h; dy++) {
        let i = ((y + dy) * size + x) * 4;
        for (let dx = 0; dx < w; dx++, i += 4) {
          d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = alpha;
        }
      }
    }
  }
  m.putImageData(img, 0, 0);
  grainCache.set(key, mask);
  return mask;
}

export function applyGrain(ctx, mask) {
  if (!mask) return;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0);
  ctx.restore();
}

// Маска свечения: фон глухо чёрный — в эмиссию уходит яркость маски, прозрачный пиксель значил бы «бумага без краски».
// Знак пишется дважды: первая тень даёт только размытый край, вторая поднимает ядро ореола.
export function paintGlow(ctx, text, x, y, cfg) {
  ctx.save();
  ctx.font = `bold ${cfg.CORNER_PX}px ${cfg.FONT}`;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = cfg.COIN_HALO_PX;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y);
  ctx.fillText(text, x, y);
  ctx.restore();
}

// Размер только уменьшается: гарнитура из сети, запасные начертания дают другую ширину. inkPad — обводка сверх метрики шрифта.
export function setFittedFont(ctx, text, px, weight, cfg, inkPad = 0) {
  const max = cfg.CANVAS * cfg.MAX_LINE_W;
  let size = px;
  for (; ;) {
    ctx.font = `${weight} ${size}px ${cfg.FONT}`;
    if (size <= 10 || ctx.measureText(text).width + inkPad <= max) return size;
    size = Math.round(size * 0.94);
  }
}

// Печать жирнее гарнитуры даже полужирным: штрих поднимается обводкой в тех же чернила. 0 — чистый глиф.
export function paintWord(ctx, text, x, y, cfg) {
  if (cfg.WORD_WEIGHT_PX > 0) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = cfg.WORD_WEIGHT_PX;
    ctx.strokeStyle = cfg.INK;
    ctx.strokeText(text, x, y);
  }
  ctx.fillText(text, x, y);
}

// Чернила полупрозрачны (печатный штрих — не заливка). Альфа снимается одним destination-out: globalAlpha на слой дал бы двойную краску на теле штриха.
export function fadeLayer(ctx, alpha, size) {
  if (!(alpha < 1)) return;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = `rgba(0, 0, 0, ${1 - alpha})`;
  ctx.fillRect(0, 0, size || ctx.canvas.width, size || ctx.canvas.height);
  ctx.restore();
}

// Печать в готовый контекст: тот же код кормит и отдельную наклейку, и плитцу
// общего атласа лиц, где холст один на всю колоду.
// Возвращает якоря номинала — по ним строится слой свечения.
export function paintLabel(ctx, size, def, value, cfg) {
  const ink = def.ink || cfg.INK;
  const paint = def.ink ? { ...cfg, INK: def.ink } : cfg;
  const mask = grainMask(size, cfg);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Печатные слова набраны заглавными; строчная наклейка читалась бы из другого приложения.
  const show = (s) => (cfg.UPPERCASE ? s.toUpperCase() : s);
  const lines = def.lines || [];
  const sub = lines[1] || '';
  setFittedFont(ctx, show(lines[0] || ''), cfg.MAIN_PX, 'bold', paint, cfg.WORD_WEIGHT_PX);
  paintWord(ctx, show(lines[0] || ''), size / 2, size * cfg.MAIN_Y, paint);
  if (sub) {
    setFittedFont(ctx, show(sub), cfg.SUB_PX, '', paint, cfg.WORD_WEIGHT_PX);
    paintWord(ctx, show(sub), size / 2, size * cfg.SUB_Y, paint);
  }
  fadeLayer(ctx, cfg.WORD_ALPHA, size);
  const coin = def.corner ? String(value ?? '') : '';
  const lit = !!coin && cfg.COIN_GLOW > 0;
  const insetX = size * cfg.CORNER_INSET_X;
  const insetY = size * cfg.CORNER_INSET_Y;
  let anchors = [];
  if (coin) {
    // Мерка — тем же начертанием, базовой линией и выравниванием, чем цифра пишется ниже: у 'center' и 'right' точка привязки разная.
    ctx.font = `bold ${cfg.CORNER_PX}px ${cfg.FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    // Метрики едут из сети: без fit координата стала бы NaN, и номинал исчез бы с карты.
    const fit = (v) => (Number.isFinite(v) ? v : 0);
    const raw = cfg.CORNER_INK_EDGE ? ctx.measureText(coin) : {};
    const right = fit(raw.actualBoundingBoxRight);
    const left = fit(raw.actualBoundingBoxLeft);
    const ascent = fit(raw.actualBoundingBoxAscent);
    const descent = fit(raw.actualBoundingBoxDescent);
    // Ближний угол: края краски на поле от краёв плитки, обводка COIN_EDGE_PX выступает за глиф. Дальний угол под соседней картой — вторая цифра выглядела бы чужой монетой.
    const edge = cfg.CORNER_INK_EDGE ? cfg.COIN_EDGE_PX : 0;
    anchors = [[size - insetX - right - edge, size - insetY - descent - edge]];
    if (!cfg.CORNER_NEAR_ONLY) anchors.push([insetX + left + edge, insetY + ascent + edge]);
  }
  for (const [x, y] of anchors) {
    paintCoin(ctx, coin, x, y, cfg, lit);
  }
  applyGrain(ctx, mask);
  return anchors;
}

// Надпись на холсте: печатных плиток «Бесплатно»/«Ставка» в модели нет. Мерки MAIN_Y/CORNER_INSET_* сняты с краски атласа.
// Возвращает пару слоёв: печать + отдельная маска свечения, чтобы светила только цифра, а не слово.
export function drawLabel(def, value, cfg) {
  const size = cfg.CANVAS;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const anchors = paintLabel(ctx, size, def, value, cfg);
  const map = new THREE.CanvasTexture(canvas);
  const lit = def.corner && cfg.COIN_GLOW > 0 && anchors.length;
  if (!lit) return { map, glow: null };

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = size;
  glowCanvas.height = size;
  const g = glowCanvas.getContext('2d');
  g.textAlign = 'right';
  for (const [x, y] of anchors) paintGlow(g, String(value ?? ''), x, y, cfg);
  // Свет сочится сквозь те же дырки, что и краска. Чёрный подкладывается после: иначе destination-in бил бы по фону, а не по знаку.
  applyGrain(g, grainMask(size, cfg));
  fadeLayer(g, 1, size);
  g.globalCompositeOperation = 'destination-over';
  g.fillStyle = '#000000';
  g.fillRect(0, 0, size, size);
  return { map, glow: new THREE.CanvasTexture(glowCanvas) };
}

// Четырёхугольник декали развёрнут в четверть атласа (uv в [0, 0.5]), поэтому холст ложится повтором 2× при нулевом смещении.
// Верх холста на дальнем краю — это flipY по умолчанию; у печатной плитки разворот здесь ни при чём.
export function fitLabelTexture(tex, anisotropy) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(2, 2);
  tex.offset.set(0, 0);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Перекрашивается декаль целиком за один проход: отдельно перерисовать только map при смене номинала нельзя — старая маска светилась бы поверх новой.
// Возвращает созданные текстуры, чтобы вызвавший выложил их в реестр на освобождение.
export function applyLabel(mat, def, value, cfg, anisotropy) {
  const layers = drawLabel(def, value, cfg);
  const created = [fitLabelTexture(layers.map, anisotropy)];
  mat.map = created[0];
  if (layers.glow) {
    mat.emissive = new THREE.Color(cfg.COIN_GLOW_COLOR);
    mat.emissiveIntensity = cfg.COIN_GLOW;
    created.push(fitLabelTexture(layers.glow, anisotropy));
    mat.emissiveMap = created[1];
  } else {
    mat.emissive = new THREE.Color(0x000000);
    mat.emissiveIntensity = 0;
    mat.emissiveMap = null;
  }
  mat.needsUpdate = true;
  return created;
}

// Холст печатает только загруженным шрифтом: надпись до готовности оставила бы на карте запасную гарнитуру навсегда.
export async function ensureLabelFont(cfg, glyphs = 'Бесплатно раз в час ставка 0123456789') {
  if (!cfg.ENABLED || !document.fonts?.load) return;
  const jobs = [
    document.fonts.load(`bold ${cfg.MAIN_PX}px ${cfg.FONT}`, glyphs),
    document.fonts.load(`${cfg.SUB_PX}px ${cfg.FONT}`, glyphs),
  ];
  // Стол «21» печатается без номинала в углу: загружать нулевое начертание не для чего.
  if (cfg.CORNER_PX > 0) jobs.push(document.fonts.load(`bold ${cfg.CORNER_PX}px ${cfg.FONT}`, glyphs));
  await Promise.all(jobs);
}
