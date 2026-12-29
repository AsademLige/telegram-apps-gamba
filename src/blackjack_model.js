import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { buildTable } from './table_model.js';
import { buildBJProps } from './bj_props.js';
import { buildBJMarkers } from './bj_layout.js';
import { ensureLabelFont, paintLabel } from './card_label.js';
import { bandGeometry, clampChannel, mapAverage, seamAt, triangleSpans } from './chip_slice.js';

const easeOut = (p) => 1 - Math.pow(1 - p, 3);
const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

// Разброс углов: идеально совмещённая стопка читается пластиной, «из руки» — колодой.
const jitter = (k) => Math.sin(k * 12.9898) * 0.05;

// '#rrggbb' → 'rgba(r,g,b,a)': ступени градиента ореола обязаны гаснуть в прозрачность
// своего же цвета, а не в чёрный.
function rgba(hex, alpha) {
  const v = Number.parseInt(String(hex).slice(1), 16);
  if (!Number.isFinite(v)) return hex;
  return `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, ${alpha})`;
}

// Лица печатаются в одну плитку на весь стол: десять живых карт по холсту на
// каждую означали бы десять загрузок текстуры за раунд, атлас грузится один раз.
function bakeFaces(cfg) {
  const label = cfg.LABEL;
  const atlas = label.ATLAS;
  const cell = atlas.SIZE / atlas.GRID;
  const sheet = document.createElement('canvas');
  sheet.width = atlas.SIZE;
  sheet.height = atlas.SIZE;
  const ctx = sheet.getContext('2d');
  // Плитка пишется через переиспользуемый холст: destination-in внутри paintLabel
  // стёр бы уже запечённых соседей, если печатать сразу в атлас.
  const tmp = document.createElement('canvas');
  tmp.width = label.CANVAS;
  tmp.height = label.CANVAS;
  const t = tmp.getContext('2d');

  const tiles = new Map();
  const suits = Object.entries(cfg.SUITS);
  let k = 0;
  for (const rank of cfg.RANKS) {
    for (const [suit, glyph] of suits) {
      const col = k % atlas.GRID;
      const row = Math.floor(k / atlas.GRID);
      t.clearRect(0, 0, tmp.width, tmp.height);
      paintLabel(t, label.CANVAS, {
        lines: [rank, glyph],
        ink: cfg.RED_SUITS.includes(suit) ? cfg.INK_RED : label.INK,
      }, null, label);
      ctx.drawImage(tmp, col * cell, row * cell, cell, cell);
      tiles.set(rank + suit, { col, row });
      k += 1;
    }
  }
  return { canvas: sheet, tiles };
}

export async function createBJStage({ cardsCfg, chipsCfg, tableCfg, propsCfg, markersCfg, renderer, dracoPath }) {
  const draco = new DRACOLoader();
  draco.setDecoderPath(dracoPath || new URL('../assets/draco/', import.meta.url).href);
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  // Гарнитура ждётся рядом с моделями: холст печатает только загруженным начертанием.
  const glyphs = `${cardsCfg.RANKS.join('')} ${Object.values(cardsCfg.SUITS).join('')} ${chipsCfg.BETS.join('')}`;
  const fontReady = ensureLabelFont(cardsCfg.LABEL, glyphs);
  const propsOn = !!(propsCfg && propsCfg.ENABLED);
  // Игрушки угла грузятся в этом же заходе и со своим catch: декодер после Promise.all
  // гаснет, а отсутствующая модель декора не имеет права уносить с собой весь стол.
  const loaded = await Promise.all([
    loader.loadAsync(cardsCfg.MODEL_URL),
    tableCfg.ENABLED && tableCfg.URL ? loader.loadAsync(tableCfg.URL) : null,
    chipsCfg.ENABLED && chipsCfg.URL ? loader.loadAsync(chipsCfg.URL) : null,
    propsOn && propsCfg.REVOLVER.ENABLED && propsCfg.REVOLVER.URL
      ? loader.loadAsync(propsCfg.REVOLVER.URL).catch(() => null) : null,
    propsOn && propsCfg.COINS.ENABLED && propsCfg.COINS.URL
      ? loader.loadAsync(propsCfg.COINS.URL).catch(() => null) : null,
  ]);
  await fontReady;
  draco.dispose();
  const [gltf, tableGltf, chipsGltf, revolverGltf, coinsGltf] = loaded;

  const proto = gltf.scene;
  if (!proto.getObjectByName(cardsCfg.NODE_FACE)) throw new Error(`card.glb: нет узла лица ${cardsCfg.NODE_FACE}`);
  if (!proto.getObjectByName(cardsCfg.NODE_TEXT)) throw new Error(`card.glb: нет узла надписи ${cardsCfg.NODE_TEXT}`);

  proto.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(proto);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = cardsCfg.WIDTH / size.x;
  // Толщина снимается с модели: шаг колоды и посадка лица на сукно считаются от неё.
  const t = Math.max(size.z * scale, 0.0004);
  const anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 1;

  const faces = bakeFaces(cardsCfg);
  const atlasTex = new THREE.CanvasTexture(faces.canvas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = anisotropy;
  atlasTex.needsUpdate = true;

  // Клетка под развёртку декали [0, 0.5]: повтор вдвое больше клетки. Смещение по v
  // считается от нижней границы — у холста flipY, ряд 0 ложится в верх атласа.
  const grid = cardsCfg.LABEL.ATLAS.GRID;
  const cellU = 1 / grid;
  const inset = (cardsCfg.LABEL.ATLAS.INSET || 0) / cardsCfg.LABEL.ATLAS.SIZE;
  const tileTexes = new Map();
  for (const [code, tile] of faces.tiles) {
    // Клон держит тот же source: общий WebGLTexture на всю колоду, offset/repeat — uniform'ы.
    const tex = atlasTex.clone();
    tex.repeat.set(2 * (cellU - 2 * inset), 2 * (cellU - 2 * inset));
    tex.offset.set(tile.col * cellU + inset, (grid - 1 - tile.row) * cellU + inset);
    tileTexes.set(code, tex);
  }

  const group = new THREE.Group();
  group.name = 'BJStage';
  const fitObjects = [];

  const table = tableGltf ? buildTable({
    source: tableGltf.scene,
    name: 'BJTable',
    cfg: tableCfg,
    group,
    fitObjects,
  }) : null;

  const rows = cardsCfg.ROWS;
  const spacing = cardsCfg.WIDTH * rows.OVERLAP;
  const deckCfg = cardsCfg.DECK;
  const step = t * deckCfg.GAP;
  const deckPos = new THREE.Vector3(deckCfg.POS[0], t / 2 + deckCfg.CARDS * step, deckCfg.POS[1]);
  const deckYaw = THREE.MathUtils.degToRad(deckCfg.YAW_DEG);
  const MAX = cardsCfg.MAX_SLOTS;

  // База рубашки: колода носит её как есть, а каждая живая карта снимает свой клон —
  // пульс подсказки обязан лечь на одну карту добора, а не на все рубашки стола разом.
  const backProto = proto.getObjectByName(cardsCfg.NODE_BACK);
  let backMat = null;
  if (backProto) {
    backMat = backProto.material.clone();
    if (backMat.map) backMat.map.anisotropy = anisotropy;
    backMat.emissive = new THREE.Color(cardsCfg.PULSE_COLOR);
    backMat.emissiveMap = backMat.map || null;
    backMat.emissiveIntensity = 0;
    backProto.material = backMat;
  }

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  // Обёртка укладывает карту плашмя отдельно от анимируемого разворота, иначе
  // переворот крутил бы карту вокруг ребра.
  function wrapCard(root, scaleMul = 1) {
    const flat = new THREE.Group();
    flat.rotation.x = -Math.PI / 2;
    flat.scale.setScalar(scale * scaleMul);
    flat.add(root);
    const card = new THREE.Group();
    card.add(flat);
    return card;
  }

  const trackedMats = [];

  // Живая карта стола: рубашка общая с колодой, лицо и наклейка — свои.
  function makeCard(row, i) {
    const root = proto.clone(true);
    // Карта печаталась не вокруг нуля: без сноса центра переворот крутил бы её вокруг дальнего угла.
    root.position.sub(center);

    const face = root.getObjectByName(cardsCfg.NODE_FACE);
    const fm = face.material.clone();
    if (fm.map) fm.map.anisotropy = anisotropy;
    fm.emissive = new THREE.Color(cardsCfg.PULSE_COLOR);
    fm.emissiveMap = fm.map;
    fm.emissiveIntensity = 0;
    face.material = fm;
    trackedMats.push(fm);

    const decal = root.getObjectByName(cardsCfg.NODE_TEXT);
    const dm = decal.material.clone();
    dm.map = tileTexes.get(cardsCfg.RANKS[0] + Object.keys(cardsCfg.SUITS)[0]);
    // Бумага поверх лица глубину не пишет: иначе она отрезала бы собственный край
    // в момент переворота, когда dekаль идёт под рубашку.
    dm.transparent = true;
    dm.depthWrite = false;
    dm.side = THREE.FrontSide;
    decal.material = dm;
    decal.renderOrder = 1;
    trackedMats.push(dm);
    const back = root.getObjectByName(cardsCfg.NODE_BACK);
    let backCardMat = null;
    if (back && backMat) {
      backCardMat = backMat.clone();
      backCardMat.emissiveIntensity = 0;
      back.material = backCardMat;
      trackedMats.push(backCardMat);
    }

    const card = wrapCard(root);
    card.name = `BJ_${row}${i}`;
    card.visible = false;
    group.add(card);
    return {
      row, i, card, faceMat: fm, decalMat: dm, backMat: backCardMat,
      code: null,
      pos: deckPos.clone(),
      yaw: deckYaw,
      flip: 1,
      bob: 0,
      anim: null,
      // Сдвиг фазы по индексу: ряд дышит волной, а не всеми картами разом.
      phase: (row === 'dealer' ? 3 : 0) + i * 1.1,
    };
  }

  const slots = {
    player: Array.from({ length: MAX }, (_, i) => makeCard('player', i)),
    dealer: Array.from({ length: MAX }, (_, i) => makeCard('dealer', i)),
  };

  // Колода — точка раздачи и стопка рубашек: лица у неё нет, декаль выключен,
  // чтобы он не спорил с альфа-сортировкой под рубашкой.
  const deck = new THREE.Group();
  deck.name = 'BJDeck';
  deck.position.set(deckCfg.POS[0], 0, deckCfg.POS[1]);
  deck.rotation.y = deckYaw;
  for (let k = 0; k < deckCfg.CARDS; k += 1) {
    const root = proto.clone(true);
    root.position.sub(center);
    const decal = root.getObjectByName(cardsCfg.NODE_TEXT);
    if (decal) decal.visible = false;
    const back = root.getObjectByName(cardsCfg.NODE_BACK);
    if (back && backMat) back.material = backMat;
    const holder = wrapCard(root);
    holder.rotation.x = Math.PI;
    holder.rotation.y = jitter(k);
    holder.position.y = t / 2 + k * step;
    deck.add(holder);
  }
  group.add(deck);

  // Декор угла поднимается после колоды: рубашки берутся тем же материалом и тем же
  // способом укладки, что и стопка раздачи, — иначе «закрытые карты» были бы другой масти.
  let props = null;
  if (propsOn) {
    try {
      props = buildBJProps({
        cfg: propsCfg,
        card: {
          proto,
          center,
          thickness: t,
          backMat,
          nodes: { TEXT: cardsCfg.NODE_TEXT, BACK: cardsCfg.NODE_BACK },
          wrap: wrapCard,
        },
        revolverScene: revolverGltf && revolverGltf.scene,
        coinsScene: coinsGltf && coinsGltf.scene,
        anisotropy,
      });
      group.add(props.group);
    } catch (error) {
      console.error('[gamba] декор стола «21» не поднялся', error);
      props = null;
    }
  }

  const chipPiles = [];
  const badgeGeo = new THREE.PlaneGeometry(chipsCfg.LABEL.SIZE, chipsCfg.LABEL.SIZE);

  function chipBadgeMaterial(cfg, value) {
    const lc = cfg.LABEL;
    const canvas = document.createElement('canvas');
    canvas.width = lc.CANVAS;
    canvas.height = lc.CANVAS;
    const ctx = canvas.getContext('2d');
    const text = String(value);
    const half = lc.CANVAS / 2;
    // Мягкое пятно под цифрой: ореол тушуется к прозрачному собственным цветом, иначе
    // к краю холста легло бы серое кольцо от смешивания с чёрным.
    if (lc.HALO_ALPHA > 0 && lc.GLOW) {
      const grad = ctx.createRadialGradient(half, half, 0, half, half, lc.CANVAS * lc.HALO_RATIO);
      grad.addColorStop(0, rgba(lc.GLOW, lc.HALO_ALPHA));
      grad.addColorStop(1, rgba(lc.GLOW, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, lc.CANVAS, lc.CANVAS);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(lc.CANVAS * cfg.LABEL.TEXT_RATIO)}px ${lc.FONT}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = lc.EDGE_PX;
    // Обводка в несколько проходов с размытием: одна даёт кайму, а не свечение, и
    // цифра тонет в тоне сукна.
    if (lc.GLOW_PX > 0 && lc.GLOW) {
      ctx.shadowColor = lc.GLOW;
      ctx.shadowBlur = lc.GLOW_PX;
      ctx.strokeStyle = lc.EDGE;
      for (let k = 0; k < Math.max(1, lc.GLOW_PASSES || 1); k += 1) {
        ctx.strokeText(text, half, half);
      }
      ctx.shadowBlur = 0;
    }
    ctx.strokeStyle = lc.EDGE;
    ctx.strokeText(text, half, half);
    ctx.fillStyle = lc.INK;
    ctx.fillText(text, half, half);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    return new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: lc.ALPHA,
      // Без глубины цифра не вырезает себе дырку в рубашке фишки, а тонировка
      // не уводит номинал в темноту под прожектором.
      depthWrite: false,
      toneMapped: false,
    });
  }

  if (chipsGltf) {
    const pile = chipsGltf.scene.getObjectByName(chipsCfg.NODE);
    if (!pile) throw new Error(`${chipsCfg.URL}: не найден узел ${chipsCfg.NODE}`);
    // Высота горки в модельных единицах — по ней стопки и выстраиваются в ряд.
    const pileHeight = (o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y;

    chipsCfg.POS.forEach((pos, i) => {
      const piece = pile.clone(true);
      const stacks = [];
      piece.traverse((o) => { if (o.isMesh) stacks.push(o); });
      piece.updateMatrixWorld(true);
      // Одна горстка на номинал: в модели их четыре разной высоты, и под тонировкой
      // все сразу складывались в пёстрый набор. Ранг берётся по высоте, а не по
      // порядку узлов: файл порядка не обещает, а ставка обязана читаться ростом стопки.
      const ranked = stacks.slice().sort((a, b) => pileHeight(a) - pileHeight(b));
      const at = (chipsCfg.STACKS && chipsCfg.STACKS[i]) || 0;
      const keep = chipsCfg.ONE_PILE && ranked.length
        ? ranked[Math.min(Math.max(at | 0, 0), ranked.length - 1)]
        : null;
      // Лишние горки снимаются с графа, а не прячутся в visible: луч raycast не смотрит
      // на видимость, и невидимый сосед перехватывал тап у нужной стопки.
      if (keep) for (const s of stacks) if (s !== keep) s.removeFromParent();

      const box = new THREE.Box3().setFromObject(keep || piece);
      const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
      const mid = box.getCenter(new THREE.Vector3());
      const pileScale = chipsCfg.SPAN / Math.max(span, 1e-6);

      const tint = new THREE.Color(chipsCfg.TINT[i] || '#ffffff');
      // Тон — деление целевого цвета на средний цвет текстуры: умножение на
      // альбедо в линейном пространстве иначе дало бы смесь, а не номинал.
      const proto = [].concat((keep || piece).material)[0];
      const avg = mapAverage(proto && proto.map);
      if (avg) {
        tint.r = clampChannel(tint.r / Math.max(avg.r, 0.04));
        tint.g = clampChannel(tint.g / Math.max(avg.g, 0.04));
        tint.b = clampChannel(tint.b / Math.max(avg.b, 0.04));
      }
      tint.multiplyScalar(chipsCfg.BRIGHT || 1);
      const mats = [];
      const clones = new Map();
      piece.traverse((o) => {
        if (!o.isMesh) return;
        const list = [].concat(o.material).map((m) => {
          if (!m) return m;
          const cached = clones.get(m.uuid);
          if (cached) return cached;
          const c = m.clone();
          if (c.map) c.map.anisotropy = anisotropy;
          c.color.multiply(tint);
          if (chipsCfg.GLOW > 0 && c.map) {
            c.emissive = new THREE.Color(chipsCfg.GLOW_COLOR);
            c.emissiveMap = c.map;
            c.emissiveIntensity = chipsCfg.GLOW;
          }
          clones.set(m.uuid, c);
          mats.push(c);
          return c;
        });
        o.material = list.length > 1 ? list : list[0];
      });

      const scaled = new THREE.Group();
      scaled.scale.setScalar(pileScale);
      // Нормализация через обёртку: запись в position узла стёрла бы его сдвиг из редактора.
      const inner = new THREE.Group();
      inner.position.set(-mid.x, -box.min.y, -mid.z);
      inner.add(piece);
      scaled.add(inner);

      const outer = new THREE.Group();
      outer.name = `BJChip${i}`;
      outer.add(scaled);

      // Цифра ложится плашмя на сукно перед горсткой: на верхнем жетоне она
      // совпала бы с напечатанным на текстуре номером и читалась как его часть.
      const badge = new THREE.Mesh(badgeGeo, chipBadgeMaterial(chipsCfg, chipsCfg.BETS[i]));
      badge.name = `BJChipBadge${i}`;
      badge.rotation.x = -Math.PI / 2;
      badge.position.set(0, chipsCfg.LABEL.Y, chipsCfg.SPAN / 2 + chipsCfg.LABEL.GAP);
      badge.renderOrder = 2;
      outer.add(badge);

      outer.position.set(pos[0], -chipsCfg.SINK, pos[1]);
      outer.rotation.y = THREE.MathUtils.degToRad(chipsCfg.YAW_DEG[i]);
      outer.userData.chipIndex = i;
      group.add(outer);

      chipPiles.push({
        i,
        group: outer,
        // Сама горстка: нарезка ставки на маленькие стопки идёт в её кадре, а смещения
        // стопок задаются в юнитах стола и переводятся через матрицу этого узла.
        stackMesh: keep || null,
        cluster: null,
        mats,
        // Тон до затемнения: выбор кладется умножением, и без базы обратный ход
        // выбранной фишки собирал бы цвет из уже потемневшего соседом значения.
        baseColors: mats.map((m) => m.color.clone()),
        badgeBase: badge.material.color.clone(),
        lit: 1,
        badgeMat: badge.material,
        base: new THREE.Vector3(pos[0], -chipsCfg.SINK, pos[1]),
        // Выезд ставки — вдоль собственного разворота фишки: к игроку, а не вбок.
        dir: new THREE.Vector3(Math.sin(outer.rotation.y), 0, Math.cos(outer.rotation.y)),
        pos: new THREE.Vector3(pos[0], -chipsCfg.SINK, pos[1]),
        anim: null,
        // Горстка живёт в трёх состояниях: в стойке ('rack'), на ставке ('bet') и
        // сыгранная ('gone'). Из 'gone' она выходит только через releaseBet, поэтому
        // взрыв фишек не мешает столу дальше торговаться.
        state: 'rack',
        // Подъём над сукном на дуге переезда и множитель размера при схлопывании.
        bob: 0,
        scl: 1,
        badgeA: 1,
      });
    });
  }

  // Печатная разметка мест под карты — декор стола: в fitObjects она не попадает, иначе
  // невидимая рамка двигала бы камеру вместе с рядом.
  buildBJMarkers({
    cfg: markersCfg, group, rows, spacing, max: MAX, tableCfg, renderer,
    cardW: cardsCfg.WIDTH, cardL: size.y * scale,
  });

  // Зона кадрирования: ряды карт и фишки задают силуэт невидимым прямоугольником —
  // видимый декор (стол, сукно, колода) камеру двигать не должен.
  const zone = cardsCfg.FIT_ZONE;
  if (zone.ENABLED) {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(zone.SIDE * 2, zone.NEAR * 2));
    pad.name = 'BJFitZone';
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(0, zone.Y, zone.CENTER_Z || 0);
    pad.visible = false;
    group.add(pad);
    fitObjects.push(pad);
  }

  let pickedChip = -1;
  let phase = 'idle';
  let pendingCard = null;
  let onCue = null;
  let deadline = 0;
  let settledHooks = [];
  let cueVoices = {};

  // Точка ставки на сукне. BET_SPOT.ENABLED=false — прежний стол: фишки весь раунд
  // молчат в стойке, и ни placeBet, ни vanish ничего не делают.
  const betSpot = chipsCfg.BET_SPOT && chipsCfg.BET_SPOT.ENABLED ? chipsCfg.BET_SPOT : null;
  const betPos = betSpot
    ? new THREE.Vector3(betSpot.POS[0], -chipsCfg.SINK, betSpot.POS[1]) : null;
  let betPile = null;
  // Запрет возврата ставки: пока исход раунда не разыгран, горстка не своя. Ставится в тот
  // же кадр, где сервер сказал «done», и снимается, когда ставка ушла в выдачу, в провал или
  // домой.
  let betHeld = false;

  function rowPose(row, i, faceUp, pending = false) {
    // Нераскрытая карта добора отстоит от руки и выдвинута к игроку: встык она
    // читалась бы четвёртой картой, а не тем, что надо нажать.
    const x = rows.x0 + (i + (pending ? rows.PENDING_GAP : 0)) * spacing;
    const z = (row === 'dealer' ? rows.DEALER_Z : rows.PLAYER_Z) + (pending ? rows.PENDING_Z : 0);
    return {
      pos: new THREE.Vector3(x, t / 2 + i * 0.0004, z),
      yaw: THREE.MathUtils.degToRad(rows.JITTER_DEG) * jitter(i + (row === 'dealer' ? 7 : 1)),
      flip: faceUp ? 0 : 1,
    };
  }

  function moveTo(c, to, dur, { arc = 0, delay = 0, ease = easeOut, cue = '', hide = false } = {}) {
    c.anim = {
      t: -delay,
      dur: Math.max(1e-3, dur),
      from: { pos: c.pos.clone(), yaw: c.yaw, flip: c.flip },
      to,
      arc,
      ease,
      cue,
      hide,
      sounded: false,
    };
  }

  function setCode(c, code) {
    if (!code || c.code === code) return;
    c.code = code;
    const tex = tileTexes.get(code);
    if (tex) c.decalMat.map = tex;
  }

  function cardsBusy() {
    for (const list of Object.values(slots)) if (list.some((c) => c.anim)) return true;
    return false;
  }

  function isBusy() {
    return cardsBusy() || chipPiles.some((p) => p.anim);
  }

  function snapNow() {
    for (const list of Object.values(slots)) {
      for (const c of list) {
        if (!c.anim) continue;
        c.pos.copy(c.anim.to.pos);
        c.yaw = c.anim.to.yaw;
        c.flip = c.anim.to.flip;
        c.bob = 0;
        if (c.anim.hide) c.card.visible = false;
        c.anim = null;
      }
    }
    write();
  }

  // Очередь, а не один слот: вторая синхронизация, пришедшаяся на незакрытую первую,
  // сбрасывала её резолвер, и ждущий «стол лёг» навечно оставался занятым столом.
  function waitSettled(ms) {
    if (!isBusy()) return Promise.resolve();
    deadline = performance.now() + ms;
    return new Promise((res) => { settledHooks.push(res); });
  }

  // Состояние стола из ответа сервера: новые карты выходят из-под колоды,
  // исчезнувшие уходят обратно, снятие hidden переворачивает скрытую.
  // Ступенька задаётся порядком появления в этом вызове, а не индексом в ряду:
  // иначе добор третьей карты ждал бы своей очереди раздачи.
  // instant — вход в режим: стол догоняет состояние без раздачи, иначе игрок
  // увидел бы чужую партию, раздающуюся на глазах при каждом свайпе.
  function sync(state, { deal = false, instant = false } = {}) {
    const layout = [];
    (state.player || []).forEach((card, i) => layout.push({ row: 'player', i, code: card.code, faceUp: true }));
    (state.dealer || []).forEach((card, i) => layout.push({ row: 'dealer', i, code: card.code, faceUp: true }));
    // Крытая карта занимает отдельный слот: её код приходит только на вскрытии.
    if (state.hidden) layout.push({ row: 'dealer', i: (state.dealer || []).length, code: null, faceUp: false });
    // Добор — нераскрытая карта в следующем слоте ряда игрока: тап по ней и есть
    // запрос новой карты, а вскрывшись, она уезжает в руку и на её место встаёт
    // следующая рубашка.
    const drawAt = phase === 'player' && (state.player || []).length < MAX ? (state.player || []).length : -1;
    if (drawAt >= 0) layout.push({ row: 'player', i: drawAt, code: null, faceUp: false, pending: true });
    pendingCard = drawAt >= 0 ? slots.player[drawAt] : null;

    const jump = (c, to) => {
      c.anim = null;
      c.pos.copy(to.pos);
      c.yaw = to.yaw;
      c.flip = to.flip;
      c.bob = 0;
    };

    const seen = new Set();
    let order = 0;
    let maxDelay = 0;
    // Счётчик новых карт дилера: ряд кладётся в своём темпе (BJ_CARDS.DEALER_DELAY_S /
    // DEALER_STAGGER_S), и шаг берётся по числу карт, вышедших из-под колоды в этом
    // вызове, а не по индексу в ряду — вскрытие добирает карты поверх уже лежащих.
    let dealerNew = 0;
    for (const item of layout) {
      const c = slots[item.row][item.i];
      if (!c) continue;
      seen.add(c);
      const to = rowPose(item.row, item.i, item.faceUp, item.pending);
      if (!c.card.visible) {
        let delay = deal ? order * cardsCfg.DEAL_STAGGER_S : 0;
        if (item.row === 'dealer') {
          delay += cardsCfg.DEALER_DELAY_S + dealerNew * cardsCfg.DEALER_STAGGER_S;
          dealerNew += 1;
        }
        order += 1;
        maxDelay = Math.max(maxDelay, delay);
        c.card.visible = true;
        setCode(c, item.code);
        if (instant) { jump(c, to); continue; }
        c.pos.copy(deckPos);
        c.yaw = deckYaw;
        c.flip = 1;
        c.bob = 0;
        moveTo(c, to, cardsCfg.DEAL_TIME_S, { arc: cardsCfg.DEAL_ARC, delay, ease: easeInOut, cue: 'deal' });
      } else if (item.code && c.code !== item.code) {
        // Слот перешёл к другой карте без паузы: так стол догоняет сервер после
        // переподключения, где раздача прошла без нас.
        setCode(c, item.code);
        if (instant) { jump(c, to); continue; }
        moveTo(c, to, cardsCfg.FLIP_TIME_S, { ease: easeInOut, cue: 'flip' });
      } else if (Math.abs(c.flip - to.flip) > 0.01) {
        if (instant) { jump(c, to); continue; }
        moveTo(c, to, cardsCfg.FLIP_TIME_S, { ease: easeInOut, cue: 'flip' });
      } else if (instant) {
        jump(c, to);
      }
    }

    let back = 0;
    for (const list of Object.values(slots)) {
      for (const c of list) {
        if (seen.has(c) || !c.card.visible) continue;
        const to = {
          pos: deckPos.clone().add(new THREE.Vector3(0, (MAX - 1 - back) * step, 0)),
          yaw: deckYaw,
          flip: 1,
        };
        back += 1;
        if (instant) { c.card.visible = false; c.anim = null; continue; }
        moveTo(c, to, cardsCfg.COLLECT_TIME_S, { arc: 0.02, ease: easeInOut, cue: 'collect', hide: true });
      }
    }

    if (instant) {
      write();
      return Promise.resolve();
    }
    return waitSettled((cardsCfg.DEAL_TIME_S + maxDelay + 1) * 1000);
  }

  function collect({ instant = false } = {}) {
    let k = 0;
    pendingCard = null;
    for (const list of Object.values(slots)) {
      for (const c of list) {
        if (!c.card.visible) continue;
        const to = {
          pos: deckPos.clone().add(new THREE.Vector3(0, (MAX - 1 - k) * step, 0)),
          yaw: deckYaw,
          flip: 1,
        };
        k += 1;
        moveTo(c, to, cardsCfg.COLLECT_TIME_S, {
          arc: 0.02, delay: k * cardsCfg.COLLECT_STAGGER_S, ease: easeInOut, cue: 'collect', hide: true,
        });
      }
    }
    if (instant) {
      snapNow();
      return Promise.resolve();
    }
    return waitSettled((cardsCfg.COLLECT_TIME_S + cardsCfg.COLLECT_STAGGER_S * k + 1) * 1000);
  }

  function place(c) {
    euler.set(Math.PI * c.flip, c.yaw, 0);
    c.card.quaternion.setFromEuler(euler);
    c.card.position.set(c.pos.x, c.pos.y + c.bob, c.pos.z);
  }

  function write() {
    for (const list of Object.values(slots)) for (const c of list) place(c);
    for (const p of chipPiles) {
      p.group.position.set(p.pos.x, p.pos.y + p.bob, p.pos.z);
      // Схлопывание сыгранной ставки — масштаб группы, а не видимость: горстка должна
      // уйти через ноль на глазах, а не исчезнуть кадром раньше.
      p.group.scale.setScalar(p.scl);
    }
  }

  // Тонировка ставки. База гашения сцены (userData.__fade) перезаписывается вместе
  // с материалом: иначе на переходе между столами гашение вернуло бы фишкам полную
  // яркость, а модель погасила бы их снова в следующем кадре — видимая вспышка.
  function shadeChip(p) {
    for (let j = 0; j < p.mats.length; j += 1) {
      const m = p.mats[j];
      m.color.copy(p.baseColors[j]).multiplyScalar(p.lit);
      if (m.userData.__fade) m.userData.__fade.color.copy(p.baseColors[j]).multiplyScalar(p.lit);
    }
    p.badgeMat.color.copy(p.badgeBase).multiplyScalar(p.lit);
    if (p.badgeMat.userData.__fade) p.badgeMat.userData.__fade.color.copy(p.badgeBase).multiplyScalar(p.lit);
  }

  // Прозрачность плашки правится тем же приёмом, что и тон: база гашения сцены
  // обновляется вместе с материалом, иначе на смене режима цифра вспыхнула бы полной
  // яркостью на один кадр.
  function paintBadge(p) {
    const a = chipsCfg.LABEL.ALPHA * p.badgeA;
    p.badgeMat.opacity = a;
    if (p.badgeMat.userData.__fade) p.badgeMat.userData.__fade.opacity = a;
  }

  // Один шаг анимации карты: зазор delay держит карту на месте, но анимация уже
  // живая — иначе ожидание показалось бы завершённым.
  function advance(c, dt) {
    if (!c.anim) return false;
    c.anim.t += dt;
    if (c.anim.t < 0) return true;
    const a = c.anim;
    // Щелчок уходит на SOUND_SNAP_S раньше конца: ровно на столько он сидит внутри
    // записи, чтобы удар совпал с кадром посадки.
    if (a.cue && !a.sounded && a.t >= a.dur - (cardsCfg.SOUND_SNAP_S || 0)) {
      a.sounded = true;
      if (onCue) {
        const voice = cueVoices[a.cue] || 0;
        cueVoices[a.cue] = voice + 1;
        onCue(a.cue, voice);
      }
    }
    const p = Math.min(1, a.t / a.dur);
    const e = a.ease(p);
    c.pos.lerpVectors(a.from.pos, a.to.pos, e);
    c.yaw = a.from.yaw + (a.to.yaw - a.from.yaw) * e;
    c.flip = a.from.flip + (a.to.flip - a.from.flip) * e;
    c.bob = a.arc * Math.sin(Math.PI * p);
    if (p >= 1) {
      c.anim = null;
      c.bob = 0;
      if (a.hide) c.card.visible = false;
    }
    return true;
  }

  function advanceChip(p, dt) {
    if (!p.anim) return false;
    const a = p.anim;
    a.t += dt;
    const u = Math.min(1, a.t / Math.max(1e-3, a.dur));
    const e = a.ease(u);
    p.pos.lerpVectors(a.from, a.to, e);
    p.bob = a.arc * Math.sin(Math.PI * u);
    p.scl = a.fromScl + (a.toScl - a.fromScl) * e;
    if (u >= 1) {
      p.anim = null;
      p.bob = 0;
      p.scl = a.toScl;
      if (a.hide) p.group.visible = false;
    }
    return true;
  }

  // Поездка горстки: тот же узор, что у карт, только по трём осям сразу — положение,
  // дуга над сукном и размер. Плашка номинала гаснет своим темпом в update(), не внутри
  // анимации: иначе смена ставки на лету оставила бы цифру гореть наполовину.
  function moveChip(p, to, dur, { arc = 0, ease = easeOut, scl = null, hide = false } = {}) {
    p.anim = {
      t: 0,
      dur: Math.max(1e-3, dur),
      from: p.pos.clone(),
      to,
      arc,
      ease,
      fromScl: p.scl,
      toScl: scl === null ? p.scl : scl,
      hide,
    };
  }

  // Ставка на сукне — горстка маленьких стопок, а не одна башня: горстка режется на
  // SLICES полос и выкладывается REPEATS копиями, поэтому жетонов вдвое больше, а каждая
  // стопка вдвое ниже выбранной. Полосы переиспользуют геометрию и материал исходной
  // горстки, а не клонируют её: тон, свечение и гашение сцены остаются одними.
  function buildCluster(p) {
    if (p.cluster) return p.cluster;
    const cl = betSpot && betSpot.CLUSTER;
    const mesh = p.stackMesh;
    if (!cl || !cl.ENABLED || !mesh || !mesh.parent) return null;
    const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const pos = src.attributes.position;
    if (!pos) return null;
    // Горстка повёрнута своим YAW_DEG и уменьшена до SPAN, поэтому вектор стола и вектор
    // её родителя — разные кадры. Линейная часть полной матрицы родителя переводит смещения
    // и высоту стопок в юниты стола: иначе ряд разворачивался бы вместе с номиналом, и для
    // фишки «50» встал бы вдоль глубины стола, прямо на ряд дилера.
    group.updateMatrixWorld(true);
    mesh.parent.updateMatrixWorld(true);
    const toGroup = new THREE.Matrix4().multiplyMatrices(
      new THREE.Matrix4().copy(group.matrixWorld).invert(), mesh.parent.matrixWorld);
    const toPile = new THREE.Matrix3().setFromMatrix4(toGroup).invert();
    const per = new THREE.Vector3(0, 1, 0).applyMatrix3(new THREE.Matrix3().setFromMatrix4(toGroup)).length();
    const k = cl.SCALE > 0 ? cl.SCALE : 1;
    const spans = triangleSpans(pos);
    // Центр горстки не совпадает с началом координат её узла, а масштаб тянет геометрию
    // именно вокруг начала: без поправки уменьшенная стопка уезжала бы от точки ставки на
    // (1 - SCALE) этого смещения, и куча встала бы в стороне от места ставки.
    src.computeBoundingBox();
    const mid = src.boundingBox.getCenter(new THREE.Vector3());
    let lo = Infinity;
    let hi = -Infinity;
    for (const [a, b] of spans) {
      if (a < lo) lo = a;
      if (b > hi) hi = b;
    }
    const h = hi - lo;
    let slices = Math.max(1, cl.SLICES | 0);
    while (slices > 1 && h / slices < cl.MIN_SLICE) slices -= 1;
    const edges = [lo];
    for (let j = 1; j < slices; j += 1) {
      edges.push(seamAt(spans, lo + (h * j) / slices, cl.CUT_WINDOW, cl.CUT_STEP));
    }
    edges.push(hi);
    const bands = [];
    for (let j = 0; j + 1 < edges.length; j += 1) {
      bands.push({ geo: bandGeometry(src, spans, edges[j], edges[j + 1]), base: edges[j] });
    }
    const piles = bands.length * Math.max(1, cl.REPEATS | 0);
    const out = [];
    let tallest = 0;
    for (let j = 0; j < piles; j += 1) {
      const band = bands[j % bands.length];
      if (!band.geo.attributes.position) continue;
      const raw = cl.OFFS[j % cl.OFFS.length];
      const off = new THREE.Vector3(raw[0], 0, raw[1]).applyMatrix3(toPile);
      // Высота каждой стопки своя: множитель растягивает полосу по вертикали, и куча
      // выглядит ссыпанной в одну точку, а не расставленной по линейке.
      const tall = (cl.TALL && cl.TALL[j % cl.TALL.length]) || 1;
      tallest = Math.max(tallest, (band.geo.boundingBox ? band.geo.boundingBox.max.y - band.geo.boundingBox.min.y : 0) * tall);
      const piece = new THREE.Mesh(band.geo, mesh.material);
      piece.scale.set(k, k * tall, k);
      // Смещение задаётся в юнитах стола, а низ полосы встаёт на уровень дна горстки:
      // геометрия хранит абсолютные высоты, поэтому сдвиг считается с учётом SCALE и TALL.
      piece.position.set(
        mesh.position.x + off.x + (1 - k) * mid.x,
        mesh.position.y + lo - k * tall * band.base,
        mesh.position.z + off.z + (1 - k) * mid.z);
      piece.rotation.y = THREE.MathUtils.degToRad((cl.YAW_DEG && cl.YAW_DEG[j % cl.YAW_DEG.length]) || 0);
      // Слой наследуется от горстки: узлы, собранные после изоляции сцены, сами бы в
      // кадр стола не попали.
      piece.layers.mask = mesh.layers.mask;
      piece.visible = false;
      mesh.parent.add(piece);
      out.push(piece);
    }
    p.cluster = out;
    // Верх горстки нужен камере подъезда: без него ставка уходила бы за верхнюю грань кадра.
    p.clusterH = tallest * k * per;
    return out.length ? out : null;
  }

  // На столе горстка превращается в кучку стопок, в стойке снова становится одной башней:
  // исходная сетка остаётся единственной, пока ставка не лежит на сукне.
  function setCluster(p, on) {
    const meshes = on ? buildCluster(p) : p.cluster;
    if (!meshes || !p.stackMesh) return;
    for (const m of meshes) m.visible = on;
    p.stackMesh.visible = !on;
  }

  // Горстка встаёт на своё место в стойке — без анимации и без права на полпути.
  function homeChip(p) {
    p.state = 'rack';
    p.anim = null;
    p.pos.copy(p.base);
    p.bob = 0;
    p.scl = 1;
    p.group.visible = true;
    setCluster(p, false);
  }

  function placeBet({ instant = false } = {}) {
    if (!betPos) return false;
    const p = chipPiles[pickedChip];
    if (!p || p === betPile) return false;
    // Прежняя ставка ещё не успела вернуться (смена номинала, ошибка сервера): она
    // встаёт в стойку кадром раньше, и на столе остаётся одна горстка, а не две.
    if (betPile) homeChip(betPile);
    // Выбранная горстка обязана быть целой: та же ставка второй партией после провала
    // приходит туда, где её уже спрятала vanishBet.
    if (p.state !== 'rack') homeChip(p);
    betPile = p;
    p.state = 'bet';
    setCluster(p, true);
    if (instant) p.pos.copy(betPos);
    else {
      moveChip(p, betPos.clone(), betSpot.TIME_S, { arc: betSpot.ARC, ease: easeInOut });
      // Сигнал ставки уходит на старт поездки, а не на ответ сервера: иначе свист
      // опережал бы движение фишек. Доводка стола (instant) едет без звука.
      if (onCue) onCue('bet');
    }
    write();
    return true;
  }

  // Ставка под запретом возврата, пока раунд не разыгран: фаза стола гаснет раньше, чем
  // карты доедут до суда, и без запрета пауза баннера уводила бы горстку домой раньше
  // взрыва или провала.
  function holdBet() {
    if (!betPile || betHeld) return false;
    betHeld = true;
    return true;
  }

  // Снятие запрета. Если горстка всё ещё на сукне — ставку судили вне сцены, — она едет
  // в стойку обычным поездом.
  function freeBet({ instant = false } = {}) {
    if (!betHeld) return false;
    betHeld = false;
    return returnBet({ instant });
  }

  function returnBet({ instant = false } = {}) {
    const p = betPile;
    // Сыгранная ставка не возвращается: она уже в выдаче или в провале и ждёт releaseBet,
    // иначе фишки проступили бы в стойке посреди полёта горсти. Под запретом возврат молчит
    // именно потому, что судьбу горстки решает тот, кто запрет держит.
    if (!p || p.state === 'gone' || betHeld) return false;
    betPile = null;
    // Ничья возвращает ставку игроку: горстка едет домой тем же поездом, что пришла.
    if (p.state === 'bet' && !instant) {
      p.state = 'rack';
      moveChip(p, p.base.clone(), betSpot ? betSpot.RETURN_TIME_S : chipsCfg.PICK_TIME_S, {
        arc: betSpot ? betSpot.RETURN_ARC : 0, ease: easeInOut,
      });
    } else {
      homeChip(p);
    }
    write();
    return true;
  }

  // Сыгранная ставка: провал схлопывает горстку в точку на сукне, выигрыш — в той же
  // точке отдаёт её выдаче. Возврат в стойку отдельный (releaseBet), чтобы горстка не
  // проступила в кадре, где жетоны ещё летят.
  function vanishBet({ instant = false } = {}) {
    const p = betPile;
    if (!p) return false;
    p.state = 'gone';
    if (instant || !betSpot) {
      p.anim = null;
      p.bob = 0;
      p.scl = 0;
      p.group.visible = false;
      write();
      return true;
    }
    moveChip(p, p.pos.clone(), betSpot.VANISH_TIME_S, { scl: 0, hide: true, ease: easeOut });
    return true;
  }

  function releaseBet() {
    const p = betPile;
    if (!p || p.state !== 'gone') return false;
    betPile = null;
    homeChip(p);
    write();
    return true;
  }

  // Точка взрыва в локальных координатах стола: поток выигрыша живёт в этой же группе.
  // Выключенный BET_SPOT оставляет ставке стойку — жетоны бьют оттуда, где фишки и лежали.
  function betPosition() {
    if (betPile) return betPile.pos.clone();
    if (betPos) return betPos.clone();
    const p = chipPiles[pickedChip];
    return p ? p.pos.clone() : null;
  }

  // Верх ставки в мировых координатах: точка, вокруг которой подъезжающая камера держит
  // горстку в кадре. Пока ставки на сукне нет, точки нет и подъезд кадрируется по картам.
  function betTopPoint() {
    if (!betPile) return null;
    group.updateMatrixWorld(true);
    return group.localToWorld(new THREE.Vector3(
      betPile.pos.x, -chipsCfg.SINK + (betPile.clusterH || 0), betPile.pos.z));
  }

  function setSelectedChip(i) {
    if (i === pickedChip) return;
    pickedChip = i;
  }

  function setPhase(next, { instant = false } = {}) {
    // Ставка ложится на стол в том же кадре, где колода сходится в руку: игрок платит
    // до того, как увидит свои карты. Обратный ход в 'idle' закрывает раунд — ошибка,
    // разрыв или доигранная без нас партия, — и горстка возвращается в стойку сама.
    if (next !== 'idle' && phase === 'idle') placeBet({ instant });
    else if (next === 'idle' && phase !== 'idle') returnBet({ instant });
    phase = next;
  }

  function update(dt, nowMs, active = true) {
    let dirty = false;
    cueVoices = {};
    for (const list of Object.values(slots)) {
      for (const c of list) if (advance(c, dt)) dirty = true;
    }
    for (const p of chipPiles) if (advanceChip(p, dt)) dirty = true;

    const s = (2 * Math.PI / cardsCfg.DRAW_HINT_PERIOD_S) * (nowMs / 1000);
    const calm = active && !isBusy();
    // Подсказка живёт только между решениями: в полёте карт рубашка не должна
    // зваться туда, где тап уже ничего не сделает.
    const hint = calm && phase === 'player' && pendingCard && cardsCfg.DRAW_HINT_ENABLED
      ? cardsCfg.DRAW_HINT_AMPLITUDE * (0.5 + 0.5 * Math.sin(s)) : 0;

    for (const list of Object.values(slots)) {
      for (const c of list) {
        if (!c.faceMat) continue;
        // Лицо горит тёплым вне конуса прожектора; рубашка скрытой карты гаснет —
        // «ещё не открыта» не должна светиться из-под стола.
        const k = calm && phase === 'player' ? 0.5 + 0.5 * Math.sin(s + c.phase) : 0;
        const glow = !active
          ? 0
          : (c.flip < 0.5 ? cardsCfg.GLOW_BASE : 0) + cardsCfg.GLOW_PICK * k;
        if (c.faceMat.emissiveIntensity !== glow) { c.faceMat.emissiveIntensity = glow; dirty = true; }
        // Пульс рубашки — единственный на весь стол и только на карте добора: крытая
        // карта дилера — чужая рука, и подсвечивать её значит звать туда, где тап пустой.
        const beckon = c === pendingCard && c.flip > 0.5 ? hint : 0;
        if (c.backMat && c.backMat.emissiveIntensity !== beckon) {
          c.backMat.emissiveIntensity = beckon;
          dirty = true;
        }
      }
    }

    for (const p of chipPiles) {
      const chosen = p.i === pickedChip;
      const beckon = calm && phase === 'idle';
      const k = beckon ? 0.5 + 0.5 * Math.sin(s + p.i * 0.9) : 0;
      // Чужая ставка тонет, выбранная выходит за единичный тон: без контраста
      // четыре горстки одного достоинства читаются рядом, и свой номинал в них
      // приходится искать глазами.
      const want = chosen ? chipsCfg.PICK_BOOST : chipsCfg.UNPICK_DIM;
      if (p.lit !== want) {
        const step = Math.max(0, Math.min(1, dt / Math.max(1e-3, chipsCfg.LIT_FADE_S)));
        p.lit = p.lit > want ? Math.max(want, p.lit - step) : Math.min(want, p.lit + step);
        shadeChip(p);
        dirty = true;
      }
      const glow = !active
        ? 0
        : (chosen ? chipsCfg.PICK_GLOW : chipsCfg.UNPICK_GLOW + (beckon ? chipsCfg.UNPICK_PULSE * k : 0));
      for (const m of p.mats) {
        if (m.emissiveIntensity !== glow) m.emissiveIntensity = glow;
      }
      // Плашка номинала горит только в стойке: на столе лежит ставка, а не витрина, и
      // цифра под краем карты читалась бы обрезанной.
      const badgeWant = p.state === 'rack' ? 1 : 0;
      if (p.badgeA !== badgeWant) {
        const fadeS = (betSpot && betSpot.BADGE_FADE_S) || chipsCfg.LIT_FADE_S;
        const step = Math.max(0, Math.min(1, dt / Math.max(1e-3, fadeS)));
        p.badgeA = p.badgeA > badgeWant
          ? Math.max(badgeWant, p.badgeA - step)
          : Math.min(badgeWant, p.badgeA + step);
        paintBadge(p);
        dirty = true;
      }
      // В стойку горстку ведёт этот общий возврат; на ставке и в выдаче у неё своё
      // расписание, и «вернись на базу» сбросил бы её со стола посреди партии.
      if (p.state !== 'rack') continue;
      const to = p.base.clone();
      if (chosen) {
        // Фишка подаётся на стол (−z ряда), а не к игроку: кромка кадра за спиной дилера.
        to.addScaledVector(p.dir, -chipsCfg.PICK_PULL);
        to.y += chipsCfg.PICK_LIFT;
      }
      if (!p.anim && to.distanceToSquared(p.pos) > 1e-9) {
        moveChip(p, to, chipsCfg.PICK_TIME_S);
      }
    }

    // Кадр после снятия подсветки тоже обязан дойти до сцены: иначе карта осталась
    // бы приподнятой на полпути последнего вздоха.
    if (dirty) write();

    if (settledHooks.length && (!isBusy() || (deadline && nowMs >= deadline))) {
      if (deadline && isBusy()) snapNow();
      deadline = 0;
      const hooks = settledHooks;
      settledHooks = [];
      for (const res of hooks) res();
    }
  }

  // Габарит живой раздачи: по видимым картам, а не по слотам — иначе камера подъезда
  // ехала бы к пустому месту ряда.
  function cardsBox() {
    const box = new THREE.Box3();
    let any = false;
    group.updateMatrixWorld(true);
    for (const list of Object.values(slots)) {
      for (const c of list) {
        if (!c.card.visible) continue;
        box.expandByObject(c.card);
        any = true;
      }
    }
    return any ? box : null;
  }

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const at = new THREE.Vector3();
  // Карты и фишки уезжают на слой гашения со сценой: без enableAll луч нулевого
  // слоя не нашёл бы на столе ни одной сетки.
  ray.layers.enableAll();

  function toNdc(clientX, clientY, canvas) {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    ndc.set(((clientX - box.left) / box.width) * 2 - 1, -(((clientY - box.top) / box.height) * 2 - 1));
    return { box, x: ndc.x, y: ndc.y };
  }

  function pickChip(clientX, clientY, camera, canvas) {
    const p = toNdc(clientX, clientY, canvas);
    if (!p || !chipPiles.length) return -1;
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(chipPiles.map((pile) => pile.group), true);
    // От столкновения идём вверх по узлам: луч даёт пересечение, а метка номинала
    // сидит на группе фишки, а не на попавшей под луч сетке.
    for (let hit = hits[0]?.object; hit; hit = hit.parent) {
      if (hit.userData.chipIndex !== undefined) return hit.userData.chipIndex;
    }
    // Мимо сетки — экранная мишень вокруг горки: на телефоне промах на миллиметр
    // не должен читаться как «ставка не кликабельна».
    let best = -1;
    let bestPx = chipsCfg.TAP_PX;
    for (const pile of chipPiles) {
      pile.group.getWorldPosition(at).project(camera);
      const px = Math.hypot(at.x - p.x, at.y - p.y) * (p.box.height / 2);
      if (px <= bestPx) {
        bestPx = px;
        best = pile.i;
      }
    }
    return best;
  }

  // Добор — по нераскрытой карте ряда, а не по колоде: колода раздаёт, но решает игрок
  // над своей рукой. Мишень экранная, как у фишек: рубашка в кадре с ноготь.
  function pickDraw(clientX, clientY, camera, canvas) {
    const c = pendingCard;
    const p = toNdc(clientX, clientY, canvas);
    if (!p || !c || phase !== 'player' || isBusy()) return false;
    at.copy(c.card.position).applyMatrix4(group.matrixWorld).project(camera);
    if (Math.hypot(at.x - p.x, at.y - p.y) * (p.box.height / 2) <= cardsCfg.DRAW_TAP_PX) return true;
    ray.setFromCamera(ndc.set(p.x, p.y), camera);
    return ray.intersectObject(c.card, true).length > 0;
  }

  write();

  return {
    group,
    deck,
    props: props && props.group,
    fitObjects,
    sync,
    collect,
    setSelectedChip,
    setPhase,
    placeBet,
    returnBet,
    holdBet,
    freeBet,
    vanishBet,
    releaseBet,
    betPosition,
    betTopPoint,
    update,
    pickChip,
    pickDraw,
    cardsBox,
    isBusy,
    // «Раунд идёт» и для раздачи, и для вскрытой руки: маятник гаснет на первом же
    // слове игрока. Выезд фишки под партией не считается — иначе выбор ставки гасил бы
    // качку и возвращал её за полсекунды, и стол дергался на каждое касание.
    isActive: () => phase !== 'idle' || cardsBusy(),
    setOnCue(fn) { onCue = typeof fn === 'function' ? fn : null; },
    // Ниже плоскости стола кадр костей не считается: под площадкой висит дно мешка.
    cutWorldY: () => group.position.y + (tableCfg.fitCutY || 0),
    dispose() {
      proto.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const m of [].concat(o.material)) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      });
      for (const m of trackedMats) m.dispose();
      if (backMat) backMat.dispose();
      // Клетки — клоны одного холста: освобождается источник, а не пятьдесят ссылок.
      for (const tex of tileTexes.values()) tex.dispose();
      atlasTex.dispose();
      badgeGeo.dispose();
      if (props) props.dispose();
      for (const p of chipPiles) {
        for (const m of p.mats) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
        if (p.badgeMat.map) p.badgeMat.map.dispose();
        p.badgeMat.dispose();
      }
      if (table) {
        table.traverse((o) => {
          if (!o.isMesh) return;
          o.geometry.dispose();
          for (const m of [].concat(o.material)) m.dispose();
        });
      }
      if (group.parent) group.parent.remove(group);
    },
  };
}
