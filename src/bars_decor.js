import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// Слиток нормализуется по габариту, а не по узлу: в glb брусок лежит вдоль z, и любая
// правка модели меняет только LEN/YAW_DEG в конфиге, а не числа в коде.
function barSource(node, box) {
  const mesh = node.children.find((o) => o.isMesh) || (node.isMesh && node);
  return {
    geometry: mesh.geometry,
    material: [].concat(mesh.material)[0],
    min: box.min.clone(),
    size: box.getSize(new THREE.Vector3()),
  };
}

async function loadBar(url, nodeName) {
  const draco = new DRACOLoader();
  draco.setDecoderPath(new URL('../assets/draco/', import.meta.url).href);
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  const gltf = await loader.loadAsync(url);
  draco.dispose();
  const node = gltf.scene.getObjectByName(nodeName);
  if (!node) throw new Error(`${url}: не найден узел ${nodeName}`);
  gltf.scene.updateMatrixWorld(true);
  return barSource(node, new THREE.Box3().setFromObject(node));
}

// Блик — полоса, запечённая в canvas-текстуру, та же схема, что у блика стекла барабанов.
function makeGlintTexture(gl) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext('2d');
  const angle = THREE.MathUtils.degToRad(gl.ANGLE_DEG);
  for (const band of gl.BANDS) {
    ctx.save();
    ctx.translate(cv.width * band.AT, cv.height / 2);
    ctx.rotate(angle);
    const px = band.WIDTH * cv.width;
    const half = cv.height;
    const grad = ctx.createLinearGradient(-px / 2, 0, px / 2, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, `rgba(255,255,255,${band.ALPHA})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-px / 2, -half, px, half * 2);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export async function createBarsDecor({ cfg, renderer }) {
  const group = new THREE.Group();
  group.name = 'BarsDecor';
  // Затемнение гасит и альбедо, и эмиссию одним множителем: по отдельности металл
  // остался бы светиться изнутри и читался бы как второй источник света у автомата.
  const dim = cfg.DIM ?? 1;

  const sources = {};
  const materials = [];
  const anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 1;
  for (const [key, metal] of Object.entries(cfg.METALS)) {
    if (!metal.ENABLED) continue;
    const src = await loadBar(metal.URL, metal.NODE);
    const mat = src.material;
    if (!materials.includes(mat)) {
      materials.push(mat);
      if (mat.map) mat.map.anisotropy = anisotropy;
      if (mat.color) mat.color.multiplyScalar(dim);
      // За пятном света автомата металл складывается в чёрный силуэт, поэтому блеск
      // живёт в эмиссии собственной текстуры — тот же приём, что у фишек и карт.
      if (metal.GLOW > 0 && mat.map) {
        mat.emissive = new THREE.Color(metal.GLOW_COLOR);
        mat.emissiveMap = mat.map;
        mat.emissiveIntensity = metal.GLOW * dim;
      }
    }
    sources[key] = src;
  }

  const bars = [];
  // Тень по горке считается до клонирования материала: у бруска свой множитель, и общий
  // материал на два металла не дал бы разделить нижний брусок и корону.
  const occl = cfg.OCCL && cfg.OCCL.ENABLED ? cfg.OCCL : null;
  const shadeOf = (src, scale, posY) => {
    if (!occl) return 1;
    const top = posY + src.size.y * scale;
    const t = THREE.MathUtils.clamp((top - occl.FLOOR_Y) / occl.SPAN, 0, 1);
    return occl.MIN + (occl.MAX - occl.MIN) * Math.pow(t, occl.GAMMA);
  };
  const glint = cfg.GLINT && cfg.GLINT.ENABLED ? cfg.GLINT : null;
  const glintTex = glint ? makeGlintTexture(glint) : null;
  const glintGeos = {};
  const glintMats = [];
  for (const [index, item] of cfg.ITEMS.entries()) {
    const src = sources[item.METAL];
    if (!src) {
      console.error(`[gamba] слиток ${item.METAL} не загружен, предмет пропущен`);
      continue;
    }
    const scale = item.LEN / Math.max(src.size.x, src.size.z);
    const posY = item.POS[1] + (cfg.LIFT || 0);
    const shade = shadeOf(src, scale, posY);
    const mat = src.material.clone();
    materials.push(mat);
    // Тень гасит оба канала разом: эмиссия вне множителя оставила бы брусок светящимся
    // изнутри — тот же приём, что у DIM.
    if (shade !== 1) {
      if (mat.color) mat.color.multiplyScalar(shade);
      mat.emissiveIntensity *= shade;
    }
    const mesh = new THREE.Mesh(src.geometry, mat);
    // Декор не должен съедать тап по корпусу: луч автомата читает только его узлы.
    mesh.raycast = () => {};
    const wrap = new THREE.Group();
    wrap.add(mesh);
    mesh.position.set(-src.min.x - src.size.x / 2, -src.min.y, -src.min.z - src.size.z / 2);
    wrap.scale.setScalar(scale);
    wrap.position.set(item.POS[0], posY, item.POS[2]);
    wrap.rotation.y = THREE.MathUtils.degToRad(item.YAW_DEG || 0);
    if (glint) {
      // Золото сечения: брусок к брускy полоса не должна ложиться в одну фазу, иначе
      // горка читается одним объектом с одним отблеском.
      const jitter = ((index + 1) * 0.6180339887) % 1;
      if (!glintGeos[item.METAL]) {
        glintGeos[item.METAL] = new THREE.PlaneGeometry(src.size.x * glint.INSET, src.size.z * glint.INSET);
      }
      const plane = new THREE.Mesh(glintGeos[item.METAL], new THREE.MeshBasicMaterial({
        map: glintTex,
        color: new THREE.Color(glint.COLOR),
        transparent: true,
        opacity: (glint.OPACITY + glint.OPACITY_JITTER * jitter) * Math.pow(shade, glint.GLINT ?? 1),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }));
      plane.position.y = src.size.y * (1 + glint.LIFT);
      plane.rotation.x = -Math.PI / 2;
      plane.rotation.z = THREE.MathUtils.degToRad(glint.JITTER_DEG * (jitter * 2 - 1));
      plane.raycast = () => {};
      wrap.add(plane);
      glintMats.push(plane.material);
    }
    group.add(wrap);
    bars.push(wrap);
  }

  return {
    group,
    bars,
    dispose() {
      for (const src of Object.values(sources)) src.geometry.dispose();
      for (const mat of materials) mat.dispose();
      for (const geo of Object.values(glintGeos)) geo.dispose();
      for (const mat of glintMats) mat.dispose();
      if (glintTex) glintTex.dispose();
      if (group.parent) group.parent.remove(group);
    },
  };
}
