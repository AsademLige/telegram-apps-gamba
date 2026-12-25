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
  for (const item of cfg.ITEMS) {
    const src = sources[item.METAL];
    if (!src) {
      console.error(`[gamba] слиток ${item.METAL} не загружен, предмет пропущен`);
      continue;
    }
    const mesh = new THREE.Mesh(src.geometry, src.material);
    // Декор не должен съедать тап по корпусу: луч автомата читает только его узлы.
    mesh.raycast = () => {};
    const wrap = new THREE.Group();
    wrap.add(mesh);
    const scale = item.LEN / Math.max(src.size.x, src.size.z);
    mesh.position.set(-src.min.x - src.size.x / 2, -src.min.y, -src.min.z - src.size.z / 2);
    wrap.scale.setScalar(scale);
    wrap.position.set(item.POS[0], item.POS[1] + (cfg.LIFT || 0), item.POS[2]);
    wrap.rotation.y = THREE.MathUtils.degToRad(item.YAW_DEG || 0);
    group.add(wrap);
    bars.push(wrap);
  }

  return {
    group,
    bars,
    dispose() {
      for (const src of Object.values(sources)) src.geometry.dispose();
      for (const mat of materials) mat.dispose();
      if (group.parent) group.parent.remove(group);
    },
  };
}
