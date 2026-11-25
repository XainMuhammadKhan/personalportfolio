import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, LinearFilter,
  Mesh, NearestFilter, NoBlending, OrthographicCamera, PlaneGeometry, Points, Scene,
  ShaderMaterial, Texture, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import {
  depthFragment, depthVertex, dotFragment, dotVertex, dustFragment, dustVertex,
  screenFragment, screenVertex,
} from './shaders.js';

function makeWordmark(renderer) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const title = '[DEVELOPER]';
  const typeface = '"Portrait Anton", Impact, sans-serif';
  ctx.font = '200px ' + typeface;
  const initial = ctx.measureText(title);
  const limit = Math.min(renderer.capabilities.maxTextureSize, 3072);
  const size = Math.floor((limit - 8) * 200 / initial.width);
  ctx.font = size + 'px ' + typeface;
  const m = ctx.measureText(title);
  canvas.width = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + 6;
  canvas.height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 6;
  ctx.font = size + 'px ' + typeface;
  ctx.fillStyle = '#fff';
  ctx.fillText(title, 3 + m.actualBoundingBoxLeft, 3 + m.actualBoundingBoxAscent);
  const texture = new CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  return texture;
}

function makeDust() {
  let seed = 11271;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from({ length: 92 * 3 }, random), 3));
  return geometry;
}

export function createScene(canvas, model, image) {
  const renderer = new WebGLRenderer({
    canvas, alpha: false, antialias: false, powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 8000);
  camera.position.z = 4000;
  const scene = new Scene();
  const depthScene = new Scene();
  const surface = new BufferGeometry();
  surface.setAttribute('position', new BufferAttribute(model.positions, 3));
  surface.setAttribute('normal', new BufferAttribute(model.normals, 3, true));
  surface.setAttribute('aStyle', new BufferAttribute(model.styles, 2, true));

  const depth = new WebGLRenderTarget(1, 1, {
    minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: true, stencilBuffer: false,
  });
  const photo = new Texture(image);
  photo.minFilter = LinearFilter;
  photo.generateMipmaps = false;
  photo.needsUpdate = true;
  const word = makeWordmark(renderer);
  const param = value => ({ value });
  const uniforms = {
    uImage: param(new Vector2(model.width, model.height)),
    uPivot: param(new Vector3(...model.pivot)),
    uTurn: param(new Vector2()), uView: param(new Vector2()),
    uViewport: param(new Vector2()), uRaster: param(new Vector2()),
    uCursor: param(new Vector2()), uWordExtent: param(new Vector2()),
    uPhoto: param(photo), uWord: param(word), uDepth: param(depth.texture),
    uReveal: param(0), uAssembly: param(0), uSweep: param(-2),
    uTime: param(0), uLamp: param(0), uRing: param(1),
    uMaskScale: param(1), uRasterScale: param(1), uWordCenter: param(0.40), uDpr: param(1),
  };
  function material(vertexShader, fragmentShader, settings) {
    return new ShaderMaterial({ uniforms, vertexShader, fragmentShader, toneMapped: false, ...settings });
  }
  const mask = new Points(surface, material(depthVertex, depthFragment, { blending: NoBlending }));
  const background = new Mesh(new PlaneGeometry(2, 2), material(screenVertex, screenFragment, {
    depthWrite: false, depthTest: false, blending: NoBlending,
  }));
  const glow = { transparent: true, blending: AdditiveBlending, depthWrite: false, depthTest: false };
  const dots = new Points(surface, material(dotVertex, dotFragment, glow));
  const dust = new Points(makeDust(), material(dustVertex, dustFragment, glow));
  for (const obj of [mask, dots, background, dust]) obj.frustumCulled = false;
  background.renderOrder = -2;
  dust.renderOrder = -1;
  depthScene.add(mask);
  scene.add(background, dust, dots);
  let maskDirty = true;
  let lastYaw = Infinity;
  let lastPitch = Infinity;

  function resize(width, height) {
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.8, 3000 / Math.max(width, height));
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    renderer.getDrawingBufferSize(uniforms.uRaster.value);
    const units = model.height / (height * 1.12);
    const viewWidth = width * units;
    const viewHeight = height * units;
    camera.left = -viewWidth / 2;
    camera.right = viewWidth / 2;
    camera.top = viewHeight / 2;
    camera.bottom = -viewHeight / 2;
    camera.updateProjectionMatrix();
    uniforms.uView.value.set(viewWidth, viewHeight);
    uniforms.uViewport.value.set(width, height);
    uniforms.uDpr.value = dpr;
    uniforms.uRasterScale.value = dpr / units;
    uniforms.uRing.value = Math.min(42, Math.max(27, Math.min(width,height) * 0.042)) * units;
    const maskRatio = Math.min(dpr, 1080 / width, 850 / height);
    depth.setSize(Math.max(1, Math.round(width * maskRatio)), Math.max(1, Math.round(height * maskRatio)));
    uniforms.uMaskScale.value = maskRatio / units;
    const compact = Math.max(0, Math.min(1, (1.1 - width / height) / 0.55));
    uniforms.uWordCenter.value = 0.421 - 0.23 * compact;
    const textWidth = 0.978;
    const typeHeight = textWidth * width * word.image.height / word.image.width / height;
    uniforms.uWordExtent.value.set(textWidth, Math.min(0.47, typeHeight * (1.11 + 0.47 * compact)));
    maskDirty = true;
  }

  function draw(frame) {
    uniforms.uTurn.value.set(frame.yaw, frame.pitch);
    uniforms.uCursor.value.set(
      frame.cursorX * uniforms.uView.value.x * 0.5,
      frame.cursorY * uniforms.uView.value.y * 0.5,
    );
    uniforms.uTime.value = frame.time;
    uniforms.uLamp.value = frame.lamp;
    uniforms.uAssembly.value = frame.assembly;
    uniforms.uReveal.value = frame.reveal;
    uniforms.uSweep.value = frame.sweep;
    if (maskDirty || Math.abs(frame.yaw - lastYaw) + Math.abs(frame.pitch - lastPitch) > 0.0005) {
      renderer.setRenderTarget(depth);
      renderer.render(depthScene, camera);
      renderer.setRenderTarget(null);
      maskDirty = false;
      lastYaw = frame.yaw;
      lastPitch = frame.pitch;
    }
    dots.visible = frame.reveal < 1;
    dust.visible = frame.reveal < 1;
    renderer.render(scene, camera);
  }

  function dispose() {
    for (const item of [mask, background, dust, dots]) item.material.dispose();
    surface.dispose();
    background.geometry.dispose();
    dust.geometry.dispose();
    depth.dispose();
    photo.dispose();
    word.dispose();
    renderer.dispose();
  }
  return { resize, draw, dispose };
}
