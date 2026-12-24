import * as THREE from 'three';
import {
  HOTSPOTS_ENABLED, MODEL_HOTSPOTS, TAP_PRIORITY,
  OUTLINE_ENABLED, OUTLINE_NODES, OUTLINE_THICKNESS, OUTLINE_COLOR, OUTLINE_OPACITY,
  GLOW_THICKNESS, GLOW_COLOR, GLOW_OPACITY,
  PULSE_ENABLED, PULSE_PERIOD_S, PULSE_MIN, OUTLINE_IDLE_ONLY,
  REEL_HIGHLIGHT_ENABLED, REEL_HIGHLIGHT_COLOR,
  REEL_GLOW_IMAGE_PEAK, REEL_GLOW_IMAGE_TROUGH, REEL_GLOW_BODY_PEAK,
  REEL_HIGHLIGHT_PULSE_S, REEL_HIGHLIGHT_PULSE_MIN,
  REEL_HIGHLIGHT_HOLD_MS,
  SCREENS_ENABLED, BET_SCREEN, TICKER_SCREEN, SCREEN_BG, SCREEN_TEXT, SCREEN_FAMILY,
  SCREEN_GLOW, SCREEN_GLOW_BLUR, TICKER_LINES, TICKER_SEPARATOR, WIN_HOLD_MS,
  BET_WIN_CAPTION_ENABLED, BET_WIN_SHIMPER_S, BET_WIN_SHIMPER_W, BET_WIN_BREATHE,
  BET_WIN_SHIMPER_COLOR, BET_WIN_FRAME_MS,
  TICKER_FLASH_ENABLED, TICKER_FLASH_HOLD_MS, TICKER_FLASH_PULSE_S,
  TICKER_FLASH_MIN, TICKER_FLASH_PEAK, TICKER_FLASH_FRAME_MS,
  SCREEN_LIGHT_ENABLED, SCREEN_LIGHT_COLOR, SCREEN_LIGHT_INTENSITY,
  SCREEN_LIGHT_DISTANCE, SCREEN_LIGHT_OFFSET,
} from './config.js';

const EMPTY_STATS = { name: '', spins: 0, jackpots: 0, money_wins: 0, length_wins: 0, bets: [] };

function applyFont(ctx, size) {
  ctx.font = `bold ${size}px ${SCREEN_FAMILY}`;
}

// Раздувание по нормалям, не масштаб: у вытянутых узлов обводка вышла бы разной толщины.
function makeHullGeometry(geometry, thickness) {
  const pos = geometry.attributes.position;
  const nrm = geometry.attributes.normal;
  if (!pos || !nrm) return null;
  const g = geometry.clone();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    p.setXYZ(i,
      p.getX(i) + nrm.getX(i) * thickness,
      p.getY(i) + nrm.getY(i) * thickness,
      p.getZ(i) + nrm.getZ(i) * thickness);
  }
  p.needsUpdate = true;
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

// Список собирается до обхода: скорлупа, добавленная в живой traverse, обходилась бы рекурсивно.
function meshesOf(node) {
  if (node.isMesh) return [node];
  const list = [];
  node.traverse((o) => { if (o.isMesh) list.push(o); });
  return list;
}

// Сетка прорежена: полный обход на каждом узле стоил бы десятки мс на старте.
function aimTopCenter(node, band) {
  const v = new THREE.Vector3();
  const world = new THREE.Vector3();
  let top = -Infinity;
  const picked = [];
  for (const mesh of meshesOf(node)) {
    if (mesh.name.startsWith('hull:')) continue;
    mesh.updateWorldMatrix(true, false);
    const pos = mesh.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pos.count / 4000));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (v.y > top) top = v.y;
      picked.push(v.clone());
    }
  }
  if (!picked.length) return new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
  const near = picked.filter((p) => p.y > top - band);
  const c = new THREE.Vector3();
  for (const p of near) c.add(p);
  return c.divideScalar(near.length);
}

export function createModelUi(sm, { onAction } = {}) {
  const disposables = [];
  const hotspots = [];
  let outlineMat = null;
  let glowMat = null;

  if (HOTSPOTS_ENABLED) {
    for (const name of TAP_PRIORITY) {
      const cfg = MODEL_HOTSPOTS.find((h) => h.node === name);
      const node = cfg && sm.nodes[name];
      if (!node) continue;
      const center = cfg.aimTop
        ? aimTopCenter(node, cfg.aimTop)
        : new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
      hotspots.push({
        action: cfg.action,
        node,
        tapPx: cfg.tapPx,
        center,
      });
    }
  }

  if (OUTLINE_ENABLED) {
    outlineMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(OUTLINE_COLOR), side: THREE.BackSide,
      transparent: true, opacity: OUTLINE_OPACITY, depthWrite: false,
    });
    glowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(GLOW_COLOR), side: THREE.BackSide,
      transparent: true, opacity: GLOW_OPACITY, depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposables.push(outlineMat, glowMat);

    for (const name of OUTLINE_NODES) {
      const node = sm.nodes[name];
      if (!node) continue;
      for (const mesh of meshesOf(node)) {
        for (const [thickness, material] of [[OUTLINE_THICKNESS, outlineMat], [GLOW_THICKNESS, glowMat]]) {
          const g = makeHullGeometry(mesh.geometry, thickness);
          if (!g) continue;
          const hull = new THREE.Mesh(g, material);
          hull.name = `hull:${name}`;
          hull.renderOrder = 4;
          mesh.add(hull);
          disposables.push(g);
        }
      }
    }
  }

  // --- экраны ---

  function makeScreen(cfg) {
    const node = sm.nodes[cfg.node];
    if (!node) return null;
    const mesh = meshesOf(node)[0];
    if (!mesh || !mesh.material) return null;

    const canvas = document.createElement('canvas');
    canvas.width = cfg.width;
    canvas.height = cfg.height;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = cfg.flipY !== false;
    texture.anisotropy = 4;

    const old = mesh.material.emissiveMap;
    mesh.material.emissiveMap = texture;
    mesh.material.needsUpdate = true;
    if (old && old !== texture) old.dispose();
    disposables.push(texture);

    // Emissive светит только в камеру: лампа проливает цвет экрана на корпус.
    if (SCREEN_LIGHT_ENABLED) {
      const lamp = new THREE.PointLight(
        new THREE.Color(SCREEN_LIGHT_COLOR),
        SCREEN_LIGHT_INTENSITY, SCREEN_LIGHT_DISTANCE, 2);
      lamp.position.set(0, 0, SCREEN_LIGHT_OFFSET);
      mesh.add(lamp);
    }

    return { cfg, canvas, ctx: canvas.getContext('2d'), texture, dirty: true, period: cfg.width };
  }

  const betScreen = SCREENS_ENABLED ? makeScreen(BET_SCREEN) : null;
  const tickerScreen = SCREENS_ENABLED ? makeScreen(TICKER_SCREEN) : null;

  let stats = { ...EMPTY_STATS };
  let betValue = '—';
  let winText = null;
  let winUntil = 0;
  let offset = 0;
  let lastFrame = 0;
  let lastCaption = 0;
  let flashText = null;
  let flashUntil = 0;
  let lastFlash = 0;
  let busy = false;

  function paintBackground(s) {
    const { ctx, cfg } = s;
    ctx.shadowBlur = 0;
    ctx.fillStyle = SCREEN_BG;
    ctx.fillRect(0, 0, cfg.width, cfg.height);
  }

  function fitSize(s, text, base) {
    const { ctx, cfg } = s;
    let size = base;
    applyFont(ctx, size);
    while (size > 16 && ctx.measureText(text).width > cfg.width * 0.88) {
      size = Math.floor(size * 0.92);
      applyFont(ctx, size);
    }
    return size;
  }

  function paintText(s, text, size, fill) {
    const { ctx, cfg } = s;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = SCREEN_GLOW;
    ctx.shadowBlur = SCREEN_GLOW_BLUR;
    ctx.fillStyle = fill;
    // Два прохода: свечение от тени ложится на сам глиф и гаснет в ноль.
    ctx.fillText(text, cfg.width / 2, cfg.height / 2 + size * 0.04);
    ctx.fillText(text, cfg.width / 2, cfg.height / 2 + size * 0.04);
    s.texture.needsUpdate = true;
  }

  function drawCentered(s, text) {
    if (!s) return;
    paintBackground(s);
    paintText(s, text, fitSize(s, text, s.cfg.size), SCREEN_TEXT);
  }

  // Градиент берётся по реальной ширине текста: иначе блик ползёт по пустоте.
  function drawCaption(s, text, now) {
    if (!s) return;
    paintBackground(s);
    const { ctx, cfg } = s;
    const u = (now % (BET_WIN_SHIMPER_S * 1000)) / (BET_WIN_SHIMPER_S * 1000);
    const size = Math.round(fitSize(s, text, cfg.size) * (1 + BET_WIN_BREATHE * Math.sin(u * 2 * Math.PI)));
    applyFont(ctx, size);
    const w = Math.max(1, ctx.measureText(text).width);
    const band = BET_WIN_SHIMPER_W;
    const head = u * (1 + 2 * band) - band;
    const grad = ctx.createLinearGradient((cfg.width - w) / 2, 0, (cfg.width + w) / 2, 0);
    const stop = (p, color) => grad.addColorStop(Math.min(1, Math.max(0, p)), color);
    stop(0, SCREEN_TEXT);
    stop(head - band / 2, SCREEN_TEXT);
    stop(head, BET_WIN_SHIMPER_COLOR);
    stop(head + band / 2, SCREEN_TEXT);
    stop(1, SCREEN_TEXT);
    paintText(s, text, size, grad);
  }

  const flashBase = new THREE.Color(SCREEN_TEXT);
  const flashPeak = new THREE.Color(TICKER_FLASH_PEAK);
  const flashMix = new THREE.Color();

  function drawFlash(s, text, now) {
    if (!s) return;
    paintBackground(s);
    const { ctx, cfg } = s;
    const size = fitSize(s, text, cfg.size);
    applyFont(ctx, size);
    const u = (now % (TICKER_FLASH_PULSE_S * 1000)) / (TICKER_FLASH_PULSE_S * 1000);
    const k = TICKER_FLASH_MIN + (1 - TICKER_FLASH_MIN) * (0.5 + 0.5 * Math.sin(u * 2 * Math.PI));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = SCREEN_GLOW;
    ctx.shadowBlur = SCREEN_GLOW_BLUR * k;
    ctx.fillStyle = `#${flashMix.copy(flashBase).lerp(flashPeak, k).getHexString()}`;
    // Два прохода, как у paintText: свечение от тени ложится на сам глиф.
    ctx.fillText(text, cfg.width / 2, cfg.height / 2 + size * 0.04);
    ctx.fillText(text, cfg.width / 2, cfg.height / 2 + size * 0.04);
    s.texture.needsUpdate = true;
  }

  function tickerText() {
    const lines = TICKER_LINES.map((line) => line
      .replace(/\{name\}/g, stats.name || 'ИГРОК')
      .replace(/\{spins\}/g, stats.spins)
      .replace(/\{jackpots\}/g, stats.jackpots)
      .replace(/\{money_wins\}/g, stats.money_wins)
      .replace(/\{length_wins\}/g, stats.length_wins)
      .replace(/\{bets\}/g, (stats.bets || []).join(' / ')));
    return lines.join(TICKER_SEPARATOR) + TICKER_SEPARATOR;
  }

  function drawTicker() {
    const s = tickerScreen;
    if (!s) return;
    paintBackground(s);
    const { ctx, cfg } = s;
    const text = tickerText();
    applyFont(ctx, cfg.size);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = SCREEN_GLOW;
    ctx.shadowBlur = SCREEN_GLOW_BLUR;
    ctx.fillStyle = SCREEN_TEXT;
    s.period = ctx.measureText(text).width + cfg.gap;
    let x = -offset;
    while (x < cfg.width) {
      ctx.fillText(text, x, cfg.height / 2);
      x += s.period;
    }
    s.texture.needsUpdate = true;
  }

  if (betScreen) drawCentered(betScreen, betValue);
  if (tickerScreen) drawTicker();

  // --- публичный слой ---

  function setBet(value) {
    betValue = String(value);
    // Не стирать доигрывающий приз ставкой.
    if (betScreen && !winText) drawCentered(betScreen, betValue);
  }

  function setStats(next) {
    stats = { ...stats, ...next };
    if (tickerScreen) drawTicker();
  }

  function showWin(text, holdMs = WIN_HOLD_MS) {
    if (!BET_WIN_CAPTION_ENABLED || !betScreen || !text) return;
    winText = text;
    winUntil = performance.now() + holdMs;
    lastCaption = performance.now();
    drawCaption(betScreen, text, lastCaption);
  }

  function clearWin() {
    if (!winText) return;
    winText = null;
    offset = 0;
    if (betScreen) drawCentered(betScreen, betValue);
  }

  function showFlash(text, holdMs = TICKER_FLASH_HOLD_MS) {
    if (!TICKER_FLASH_ENABLED || !tickerScreen || !text) return;
    flashText = text;
    flashUntil = performance.now() + holdMs;
    lastFlash = performance.now();
    drawFlash(tickerScreen, text, lastFlash);
  }

  function setBusy(on) {
    busy = on;
    // Старая подсветка спорит с новой прокруткой.
    if (on) hideHighlight();
  }

  // level пишется из scene.js: запись в material.opacity перетиралась бы пульсом.
  let level = 1;

  // --- свечение совпавших барабанов ---
  // Материалы клонируются: Sym_* и DrumWhite общие на всю модель — запись в
  // оригинал зажёг бы все копии сразу.
  const hl = { clones: new Map(), cache: new Map(), shown: [], t0: 0 };

  function glowMatFor(mesh) {
    const base = mesh.material;
    if (!base || !base.isMeshStandardMaterial) return null;
    let entry = hl.clones.get(mesh.uuid);
    if (entry) return entry;
    const glow = base.clone();
    // У символа эмиссия привязана к картинке; корпусу и подложке нужен цвет-тинт.
    const tinted = !glow.emissiveMap;
    if (tinted) glow.emissive = new THREE.Color(REEL_HIGHLIGHT_COLOR);
    entry = { mesh, base, glow, tinted };
    hl.clones.set(mesh.uuid, entry);
    disposables.push(glow);
    return entry;
  }

  // Лицо и барабан под ним горят вместе.
  function litFor(face) {
    let list = hl.cache.get(face.name);
    if (list) return list;
    list = [];
    for (const mesh of [...meshesOf(face), face.parent]) {
      const entry = mesh && glowMatFor(mesh);
      if (entry) list.push(entry);
    }
    hl.cache.set(face.name, list);
    return list;
  }

  function hideHighlight() {
    for (const e of hl.shown) e.mesh.material = e.base;
    hl.shown = [];
  }

  function setReelHighlight(reels) {
    if (!REEL_HIGHLIGHT_ENABLED || !sm.paylineFaces) return;
    hideHighlight();
    if (!reels || !reels.length) { hl.t0 = 0; return; }
    const faces = sm.paylineFaces();
    for (const i of reels) {
      const face = faces[i];
      if (!face) continue;
      for (const e of litFor(face)) {
        e.mesh.material = e.glow;
        hl.shown.push(e);
      }
    }
    if (!hl.shown.length) return;
    hl.t0 = performance.now();
    // Первый кадр сразу: иначе разгорание начнётся с задержкой в кадр.
    updateHighlight(hl.t0);
  }

  function updateHighlight(now) {
    if (!hl.shown.length) return;
    if (REEL_HIGHLIGHT_HOLD_MS > 0 && now - hl.t0 > REEL_HIGHLIGHT_HOLD_MS) { hideHighlight(); return; }
    const phase = now / 1000 * (2 * Math.PI / REEL_HIGHLIGHT_PULSE_S);
    const k = REEL_HIGHLIGHT_PULSE_MIN + (1 - REEL_HIGHLIGHT_PULSE_MIN) * (0.5 + 0.5 * Math.sin(phase));
    // level умножается: клон не входит в сбор затухания scene.js.
    for (const e of hl.shown) {
      e.glow.emissiveIntensity = (e.tinted
        ? REEL_GLOW_BODY_PEAK * k
        : REEL_GLOW_IMAGE_TROUGH + (REEL_GLOW_IMAGE_PEAK - REEL_GLOW_IMAGE_TROUGH) * k) * level;
    }
  }

  function update(dt) {
    const now = performance.now();
    updateHighlight(now);
    if (outlineMat && glowMat) {
      let k = 1;
      if (PULSE_ENABLED) {
        const phase = now / 1000 * (2 * Math.PI / PULSE_PERIOD_S);
        k = PULSE_MIN + (1 - PULSE_MIN) * (0.5 + 0.5 * Math.sin(phase));
      }
      if (busy && OUTLINE_IDLE_ONLY) k = 0;
      outlineMat.opacity = OUTLINE_OPACITY * k * level;
      glowMat.opacity = GLOW_OPACITY * k * level;
    }
    if (winText && now > winUntil) clearWin();
    // Шаг кадров как у строки: canvas каждый кадр дорог на телефоне.
    if (winText && betScreen && now - lastCaption >= BET_WIN_FRAME_MS) {
      lastCaption = now;
      drawCaption(betScreen, winText, now);
    }
    if (!tickerScreen) return;
    if (flashText) {
      if (now > flashUntil) {
        flashText = null;
        drawTicker();
      } else if (now - lastFlash >= TICKER_FLASH_FRAME_MS) {
        lastFlash = now;
        drawFlash(tickerScreen, flashText, now);
      }
      // Строка стоит во время пульса: прокрутка размывала бы ритм.
      return;
    }
    const cfg = tickerScreen.cfg;
    if (now - lastFrame < cfg.frame_ms) return;
    const elapsed = Math.min(0.25, (now - lastFrame) / 1000);
    lastFrame = now;
    offset = (offset + cfg.speed * elapsed) % Math.max(1, tickerScreen.period);
    drawTicker();
  }

  // Луч неточен на мелких кнопках деки — второй проход берёт экранную мишень.
  const raycaster = new THREE.Raycaster();
  const v3 = new THREE.Vector3();

  function tap(clientX, clientY, camera) {
    if (!hotspots.length) return null;
    v3.set(clientX / innerWidth * 2 - 1, -(clientY / innerHeight * 2 - 1), 0.5);

    raycaster.setFromCamera({ x: v3.x, y: v3.y }, camera);
    const byName = new Map(hotspots.map((h) => [h.node.name, h]));
    for (const hit of raycaster.intersectObject(sm.group, true)) {
      let node = hit.object;
      while (node) {
        const spot = byName.get(node.name);
        if (spot) { onAction?.(spot.action); return spot.action; }
        node = node.parent;
      }
    }

    let best = null;
    for (const spot of hotspots) {
      if (!spot.tapPx) continue;
      v3.copy(spot.center).project(camera);
      const px = (v3.x * 0.5 + 0.5) * innerWidth;
      const py = (1 - (v3.y * 0.5 + 0.5)) * innerHeight;
      const d = Math.hypot(clientX - px, clientY - py);
      if (d <= spot.tapPx && (!best || d < best.d)) best = { d, spot };
    }
    if (best) { onAction?.(best.spot.action); return best.spot.action; }
    return null;
  }

  // Служебный: мишени в пикселях для подбора tapPx.
  function rects(camera) {
    return hotspots.map((spot) => {
      const box = new THREE.Box3().setFromObject(spot.node);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < 8; i += 1) {
        v3.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y,
          i & 4 ? box.max.z : box.min.z).project(camera);
        const px = (v3.x * 0.5 + 0.5) * innerWidth;
        const py = (1 - (v3.y * 0.5 + 0.5)) * innerHeight;
        x0 = Math.min(x0, px); y0 = Math.min(y0, py);
        x1 = Math.max(x1, px); y1 = Math.max(y1, py);
      }
      const pad = spot.tapPx;
      return {
        action: spot.action, node: spot.node.name,
        x0: Math.round(x0 - pad), y0: Math.round(y0 - pad),
        x1: Math.round(x1 + pad), y1: Math.round(y1 + pad),
      };
    });
  }

  function dispose() {
    // Порядок важен: иначе барабаны останутся висеть на освобождённых клонах.
    hideHighlight();
    for (const d of disposables) d.dispose?.();
  }

  return { update, tap, rects, setBet, setStats, showWin, showFlash, clearWin, setBusy, dispose,
    setReelHighlight,
    setLevel(v) { level = v; },
    get materials() { return [outlineMat, glowMat].filter(Boolean); },
    get hotspots() { return hotspots; } };
}
