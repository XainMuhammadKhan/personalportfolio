import { loadAssets, unpackBust } from './assets.js';

const markup = `
  <div class="portrait-fallback" aria-hidden="true">
    <span>[DEVELOPER]</span><img alt="" decoding="async">
  </div>
  <canvas class="portrait-canvas" role="img" aria-label="An interactive crimson point sculpture of Xain Khan in front of the word Developer"></canvas>
  <div class="portrait-loader" role="progressbar" aria-label="Loading portrait" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
    <span>0%</span>
  </div>
  <div class="portrait-actions">\n  <button type="button" class="portrait-toggle" aria-pressed="false" disabled>
    <span class="portrait-toggle-well" aria-hidden="true">
      <svg class="portrait-eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45">
        <path d="M2.1 12s3.6-6.1 9.9-6.1 9.9 6.1 9.9 6.1-3.6 6.1-9.9 6.1S2.1 12 2.1 12Z"/><circle cx="12" cy="12" r="2.6"/>
      </svg>
      <svg class="portrait-specks" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="7" cy="7" r="1.4"/><circle cx="12" cy="7" r="1.4"/><circle cx="17" cy="7" r="1.4"/>
        <circle cx="7" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="17" cy="12" r="1.4"/>
        <circle cx="7" cy="17" r="1.4"/><circle cx="12" cy="17" r="1.4"/><circle cx="17" cy="17" r="1.4"/>
      </svg>
    </span>
    <span class="portrait-toggle-label">Reveal</span>
  </button>
  <button type="button" class="portrait-toggle portrait-enter" disabled>
    <span class="portrait-toggle-well" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>
    </span>
    <span class="portrait-toggle-label">Go to the main show</span>
  </button>
  </div>`;

const clamp = n => Math.max(0, Math.min(1, n));
const ease = t => t * t * (3 - 2 * t);
const turnLimit = Math.PI / 6;

export function mountPortrait(root, options = {}) {
  root.classList.add('portrait-hero');
  root.dataset.phase = 'loading';
  root.innerHTML = markup;
  const canvas = root.querySelector('canvas');
  const button = root.querySelector('.portrait-toggle');
  const enter = root.querySelector('.portrait-enter');
  const landing = options.landing ?? null;
  const html = document.documentElement;
  if (landing) html.setAttribute('data-portrait-lock', '');
  const cells = document.createElement('canvas');
  const cellSize = 6;
  let mode = 'photo';
  let fromPhoto = false;
  const label = root.querySelector('.portrait-toggle-label');
  const loader = root.querySelector('.portrait-loader');
  const fallback = root.querySelector('.portrait-fallback img');
  const abort = new AbortController();
  const { signal } = abort;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const frame = { yaw: 0, pitch: 0, cursorX: 0, cursorY: 0, lamp: 0, time: 0, assembly: 0, reveal: 0, sweep: -2 };
  const pointer = { x: 0, y: 0, seen: false, inside: false };
  let phase = 'loading';
  let elapsed = 0;
  let fromYaw = 0;
  let fromPitch = 0;
  let scene, photoUrl, font;
  let frameId = 0;
  let previousTime = null;
  let visible = true;

  function setPhase(next) {
    phase = next;
    elapsed = 0;
    root.dataset.phase = next;
    loader.hidden = next !== 'loading';
    const action = next === 'photo' || next === 'dots';
    button.disabled = ['loading', 'assembling', 'scanning', 'fallback'].includes(next);
    button.setAttribute('aria-disabled', String(!action));
    enter.disabled = button.disabled || !landing;
    enter.setAttribute('aria-disabled', String(!action));
    if (action) {
      const photo = next === 'photo';
      button.setAttribute('aria-pressed', String(photo));
      label.textContent = photo ? 'Back to dots' : 'Reveal';
      canvas.setAttribute('aria-label', photo
        ? 'Black-and-white studio portrait of Xain Khan in sunglasses'
        : 'An interactive crimson point sculpture of Xain Khan in front of the word Developer');
    }
  }

  function schedule() {
    if (!frameId && scene && !signal.aborted && visible && !document.hidden && phase !== 'fallback') {
      frameId = requestAnimationFrame(tick);
    }
  }
  function pause() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    previousTime = null;
  }
  function tick(now) {
    frameId = 0;
    const dt = previousTime === null ? 0 : Math.max(0, (now - previousTime) / 1000);
    previousTime = now;
    elapsed += dt;
    frame.time += dt;
    if (phase === 'assembling') {
      frame.assembly = clamp(elapsed / 1.85);
      if (frame.assembly === 1) setPhase('scanning');
    } else if (phase === 'scanning') {
      const scan = clamp(elapsed / 1.2);
      frame.sweep = -0.1 + 1.2 * scan;
      if (scan === 1) {
        frame.sweep = -2;
        setPhase('dots');
      }
    } else if (phase === 'dots' && !motion.matches) {
      const follow = 1 - Math.exp(-dt * 5.6);
      const idleYaw = 0.046 * Math.sin(frame.time * 0.57);
      const idlePitch = 0.014 * Math.sin(frame.time * 0.42);
      const yaw = pointer.seen ? (pointer.inside ? pointer.x * turnLimit : 0) : idleYaw;
      const pitch = pointer.seen ? (pointer.inside ? -pointer.y * 0.080 : 0) : idlePitch;
      frame.yaw += (yaw - frame.yaw) * follow;
      frame.pitch += (pitch - frame.pitch) * follow;
      frame.cursorX += (pointer.x - frame.cursorX) * follow;
      frame.cursorY += (pointer.y - frame.cursorY) * follow;
      frame.lamp += (Number(pointer.inside) - frame.lamp) * follow;
    } else if (phase === 'centering') {
      const t = clamp(elapsed / 0.56);
      const weight = 1 - ease(t);
      frame.yaw = fromYaw * weight;
      frame.pitch = fromPitch * weight;
      frame.lamp *= Math.exp(-dt * 11);
      if (t === 1) { frame.lamp = 0; setPhase('revealing'); }
    } else if (phase === 'revealing' || phase === 'returning') {
      const t = clamp(elapsed / 3.6);
      frame.reveal = phase === 'revealing' ? t : 1 - t;
      if (mode === 'main' && phase === 'revealing') {
        // Starting from the finished photo, the photo stays put while the page opens over it.
        if (fromPhoto) frame.reveal = 1;
        paintLanding(t);
      }
      if (t === 1) {
        if (mode === 'main' && phase === 'revealing') enterMain();
        else setPhase(phase === 'revealing' ? 'photo' : 'dots');
      }
    }
    scene.draw(frame);
    if (phase === 'photo' || (phase === 'dots' && motion.matches)) previousTime = null;
    else schedule();
  }

  // The landing page opens through the same band and growing-circle grid as the photo.
  function paintLanding(reveal) {
    const height = Math.max(1, landing.clientHeight);
    if (cells.height !== height) { cells.width = cellSize; cells.height = height; }
    const ctx = cells.getContext('2d');
    ctx.clearRect(0, 0, cellSize, height);
    ctx.fillStyle = '#000';
    const band = -0.085 + 1.17 * reveal;
    const rows = Math.ceil(height / cellSize);
    let solid = -1;
    const flush = row => { if (solid >= 0) ctx.fillRect(0, solid * cellSize, cellSize, (row - solid) * cellSize); solid = -1; };
    for (let row = 0; row < rows; row++) {
      const x = clamp((band - (row + 0.5) * cellSize / height + 0.06) / 0.12);
      const progress = x * x * (3 - 2 * x);
      if (progress >= 0.999) { if (solid < 0) solid = row; continue; }
      flush(row);
      if (progress > 0.001) {
        ctx.beginPath();
        ctx.arc(cellSize / 2, (row + 0.5) * cellSize, progress * 0.82 * cellSize, 0, 6.2832);
        ctx.fill();
      }
    }
    flush(rows);
    const url = 'url(' + cells.toDataURL() + ')';
    landing.style.maskImage = landing.style.webkitMaskImage = url;
  }
  function prepareLanding() {
    window.scrollTo({ top: 0, behavior: 'instant' });
    html.setAttribute('data-portrait-lock', '');
    cells.width = cellSize;
    cells.height = 1;
    landing.classList.add('portrait-landing-layer');
    paintLanding(0);
  }
  function enterMain() {
    landing.classList.remove('portrait-landing-layer');
    landing.style.maskImage = landing.style.webkitMaskImage = '';
    root.parentElement?.setAttribute('data-portrait-main', '');
    html.removeAttribute('data-portrait-lock');
    html.removeAttribute('data-portrait-cover');
    setPhase('main');
    pause();
    window.scrollTo({ top: 0, behavior: 'instant' });
    landing.focus({ preventScroll: true });
  }
  const skip = root.parentElement?.querySelector('.portrait-skip');
  skip?.addEventListener('click', event => {
    if (!landing) return;
    event.preventDefault();
    mode = 'main';
    root.dataset.mode = mode;
    enterMain();
  }, { signal });
  enter.addEventListener('click', () => {
    if ((phase !== 'dots' && phase !== 'photo') || !landing) return;
    mode = 'main';
    fromPhoto = phase === 'photo';
    root.dataset.mode = mode;
    if (motion.matches) {
      prepareLanding();
      enterMain();
      return;
    }
    prepareLanding();
    pointer.inside = false;
    if (fromPhoto) {
      setPhase('revealing');
      schedule();
      return;
    }
    fromYaw = frame.yaw;
    fromPitch = frame.pitch;
    setPhase('centering');
    schedule();
  }, { signal });
  button.addEventListener('click', () => {
    if (phase !== 'dots' && phase !== 'photo') return;
    mode = 'photo';
    root.dataset.mode = mode;
    if (motion.matches) {
      frame.reveal = Number(phase === 'dots');
      setPhase(frame.reveal ? 'photo' : 'dots');
    } else if (phase === 'photo') {
      pointer.inside = false;
      setPhase('returning');
    } else {
      fromYaw = frame.yaw;
      fromPitch = frame.pitch;
      setPhase('centering');
    }
    schedule();
  }, { signal });
  function move(e) {
    if (phase !== 'dots' || motion.matches) return;
    const rect = root.getBoundingClientRect();
    pointer.x = clamp((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = 1 - clamp((e.clientY - rect.top) / rect.height) * 2;
    pointer.seen = true;
    pointer.inside = true;
  }
  root.addEventListener('pointermove', move, { signal, passive: true });
  root.addEventListener('pointerdown', move, { signal, passive: true });
  root.addEventListener('pointerleave', () => { pointer.inside = false; }, { signal });
  root.addEventListener('pointercancel', () => { pointer.inside = false; }, { signal });
  motion.addEventListener('change', () => {
    if (scene && motion.matches) {
      frame.assembly = 1;
      frame.sweep = -2;
      frame.yaw = frame.pitch = frame.lamp = 0;
      frame.reveal = Number(['photo', 'revealing', 'centering'].includes(phase));
      setPhase(frame.reveal ? 'photo' : 'dots');
    }
    schedule();
  }, { signal });
  const size = new ResizeObserver(() => {
    scene?.resize(root.clientWidth, root.clientHeight);
    schedule();
  });
  size.observe(root);
  const intersection = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible) schedule(); else pause();
  });
  intersection.observe(root);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause(); else schedule();
  }, { signal });

  function stillPortrait(error) {
    if (signal.aborted || phase === 'main') return;
    pause();
    if (error) console.warn('Showing the still portfolio portrait.', error);
    fallback.src = photoUrl ?? options.embedded?.photo ?? ((options.assetBase ?? '/hero/') + 'portrait.webp');
    fallback.alt = 'Black-and-white studio portrait of Xain Khan in sunglasses';
    fallback.parentElement.removeAttribute('aria-hidden');
    setPhase('fallback');
  }
  canvas.addEventListener('webglcontextlost', () => stillPortrait(), { signal });

  async function start() {
    const [assets, { createScene }] = await Promise.all([
      loadAssets(options, signal, percentage => {
        if (signal.aborted || loader.getAttribute('aria-valuenow') === String(percentage)) return;
        loader.setAttribute('aria-valuenow', String(percentage));
        loader.firstElementChild.textContent = percentage + '%';
      }),
      import('./scene.js'),
    ]);
    if (signal.aborted || phase === 'main') return;
    photoUrl = URL.createObjectURL(new Blob([assets.photo], { type: 'image/webp' }));
    const img = new Image();
    img.src = photoUrl;
    font = new FontFace('Portrait Anton', assets.font);
    await Promise.all([img.decode(), font.load()]);
    if (signal.aborted || phase === 'main') return;
    document.fonts.add(font);
    const model = unpackBust(assets.dots);
    if (model.width !== img.naturalWidth || model.height !== img.naturalHeight) {
      throw new Error('Portrait and surface use different image coordinates.');
    }
    scene = createScene(canvas, model, img);
    scene.resize(root.clientWidth, root.clientHeight);
    frame.assembly = motion.matches ? 1 : 0;
    setPhase(motion.matches ? 'dots' : 'assembling');
    schedule();
  }
  start().catch(stillPortrait);

  return () => {
    abort.abort();
    pause();
    size.disconnect();
    intersection.disconnect();
    scene?.dispose();
    if (font) document.fonts.delete(font);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    html.removeAttribute('data-portrait-lock');
    root.parentElement?.removeAttribute('data-portrait-main');
    if (landing) {
      landing.classList.remove('portrait-landing-layer');
      landing.style.maskImage = landing.style.webkitMaskImage = '';
    }
    root.replaceChildren();
  };
}
