import * as THREE from 'three';

const VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAG = `
uniform sampler2D tFrame;
uniform vec2 uCenter;
uniform float uAspect;
uniform float uStrength;
varying vec2 vUv;

void main() {
  vec4 base = texture2D(tFrame, vUv);
  // Смещение считаем в квадратных единицах (x умножен на аспект), иначе на узком
  // экране расхождение ушло бы по вертикали сильнее, чем по горизонтали.
  vec2 q = (vUv - uCenter) * vec2(uAspect, 1.0);
  vec2 off = q * dot(q, q) * uStrength / vec2(uAspect, 1.0);
  gl_FragColor = vec4(
    texture2D(tFrame, vUv + off).r,
    base.g,
    texture2D(tFrame, vUv - off).b,
    base.a
  );
}`;

// Цель рендера обязана быть попиксельно равна тому, что уходило на канву раньше. В r166
// обычный render target глушит и тонмаппинг, и sRGB-энкодинг материалов
// (three.module.js:20584, 20617) — кадр посветлел бы, а эмиссия бликов легла бы иначе.
// Флаг XR — единственный рычаг в этой сборке: он возвращает и ACES, и конвертацию цвета.
// internalFormat закрепляется в RGBA8: с флагом XR мультисемпл-рендербуфер заводится как
// RGBA8, а текстура разрешения — как SRGB8_ALPHA8, и blit на разных форматах отваливается
// с GL_INVALID_OPERATION. Проверено пикселем: RGBA8 совпадает с канвой (240,151,33 против
// 248,202,101 при SRGB8 — там двойная конвертация).
export function createChromaticAberration({ renderer, cfg }) {
  let target = null;
  const size = new THREE.Vector2();

  const material = new THREE.ShaderMaterial({
    uniforms: {
      tFrame: { value: null },
      uCenter: { value: new THREE.Vector2(cfg.CENTER[0], cfg.CENTER[1]) },
      uAspect: { value: 1 },
      uStrength: { value: cfg.STRENGTH },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    depthTest: false,
    depthWrite: false,
  });

  const quadScene = new THREE.Scene();
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  // Квад лежит ровно в клипе сам, без матриц, а отсечение по сфере радиуса 1
  // съело бы его: ортографическая камера стоит в плоскости квада.
  quad.frustumCulled = false;
  quadScene.add(quad);

  // Цель пересоздаётся на любом изменении размера: resize у multisample-цели
  // оставляет рассинхрон буферов, а на старте канвас вообще нулевой.
  function ensureTarget() {
    renderer.getDrawingBufferSize(size);
    if (size.x === 0 || size.y === 0) return null;
    if (target && target.width === size.x && target.height === size.y) return target;
    if (target) target.dispose();
    target = new THREE.WebGLRenderTarget(size.x, size.y, {
      type: THREE.UnsignedByteType,
      internalFormat: 'RGBA8',
      samples: renderer.capabilities.isWebGL2 ? cfg.SAMPLES : 0,
    });
    target.isXRRenderTarget = true;
    target.texture.colorSpace = THREE.SRGBColorSpace;
    material.uniforms.tFrame.value = target.texture;
    material.uniforms.uAspect.value = size.x / size.y;
    return target;
  }

  return {
    material,
    get target() { return target; },
    render(scene, camera) {
      const frame = ensureTarget();
      if (!frame) {
        renderer.render(scene, camera);
        return;
      }
      renderer.setRenderTarget(frame);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(quadScene, quadCamera);
    },
    dispose() {
      if (target) target.dispose();
      quad.geometry.dispose();
      material.dispose();
    },
  };
}
