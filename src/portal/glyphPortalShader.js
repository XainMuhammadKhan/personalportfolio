import * as THREE from 'three';

/**
 * Generates the 4-tile monospace glyph atlas: ['0', '1', 'block', '0']
 * Mirrors atlas(px=48) from the Glyph Eyes pipeline, at 64px for crisp WebGL sampling.
 */
export function createGlyphAtlasTexture(tileSize = 64) {
  const tiles = ['0', '1', 'block', '0'];
  const canvas = document.createElement('canvas');
  canvas.width = tileSize * tiles.length;
  canvas.height = tileSize;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(tileSize * 0.86)}px "JetBrains Mono", "Consolas", "DejaVu Sans Mono", "Courier New", monospace`;

  tiles.forEach((glyph, idx) => {
    const ox = idx * tileSize;
    if (glyph === 'block') {
      const pad = tileSize * 0.15;
      ctx.fillRect(ox + pad, pad, tileSize - pad * 2, tileSize - pad * 2);
    } else {
      ctx.fillText(glyph, ox + tileSize * 0.5, tileSize * 0.53);
    }
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export const PORTAL_TIMING = {
  D0: 3.65,   // Dive start (seconds)
  D1: 5.35,   // Dive peak x48 (seconds)
  DUR: 5.65,  // Total animation duration before hand-off
};

export const glyphPortalVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const glyphPortalFragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D uAtlas;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uD0;
  uniform float uD1;
  uniform float uDur;

  varying vec2 vUv;

  const float PI  = 3.14159265359;
  const float TAU = 6.28318530718;

  // --- Sharp electric crimson/obsidian palette (zero milky pink/white washout) ---
  const vec3 PORTAL_COL = vec3(1.00, 0.03, 0.11);   // #ff081c laser crimson
  const vec3 FIELD_COL  = vec3(0.78, 0.02, 0.09);   // deep blood-crimson outer binary field
  const vec3 HOT_COL    = vec3(1.00, 0.16, 0.22);   // sharp incandescent crimson glints
  const vec3 OBSIDIAN   = vec3(0.026, 0.002, 0.005); // pure deep crimson-obsidian shadow lift

  float ease(float x) {
    x = clamp(x, 0.0, 1.0);
    return x * x * (3.0 - 2.0 * x);
  }

  float sstep(float a, float b, float x) {
    float t = clamp((x - a) / (b - a), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }

  // NaN-safe Gaussian (avoids pow(negative, 2.0) undefined behavior on ANGLE/D3D11)
  float gauss(float d, float w) {
    float q = d / w;
    return exp(-(q * q));
  }

  // Per-cell hash matching h2(i, j, s) from the glyph pipeline
  float h2(float i, float j, float s) {
    return fract(sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453123);
  }

  // Smooth procedural value noise + FBM for swirling plasma filaments
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = h2(i.x,       i.y,       1.3);
    float b = h2(i.x + 1.0, i.y,       1.3);
    float c = h2(i.x,       i.y + 1.0, 1.3);
    float d = h2(i.x + 1.0, i.y + 1.0, 1.3);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float acc = 0.0;
    float amp = 0.55;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      acc += amp * vnoise(p);
      p = rot * p * 2.04 + vec2(3.1, 1.7);
      amp *= 0.5;
    }
    return acc;
  }

  // Sample 4-tile glyph atlas: 0='0', 1='1', 2='block', 3='0'
  float sampleAtlas(vec2 uvCell, float gid) {
    if (uvCell.x < 0.0 || uvCell.x > 1.0 || uvCell.y < 0.0 || uvCell.y > 1.0) {
      return 0.0;
    }
    float tx = (gid + clamp(uvCell.x, 0.02, 0.98)) * 0.25;
    float ty = clamp(uvCell.y, 0.02, 0.98);
    return texture2D(uAtlas, vec2(tx, ty)).r;
  }

  // Camera: gentle push-in, then exponential x48 dive into the portal singularity
  vec3 cameraState(float t) {
    float Z = 1.0 + 0.14 * ease(t / uD0);
    float k = clamp((t - uD0) / (uD1 - uD0), 0.0, 1.0);
    if (k > 0.0) {
      Z *= exp(log(48.0) * pow(k, 2.2));
    }
    // Subtle breathing drift + pointer parallax, damped to exact center during dive
    float settle = 1.0 - ease(k * 2.8);
    float cx = (uPointer.x * 0.12 + 0.025 * sin(t * 1.4)) * settle;
    float cy = (uPointer.y * 0.09 + 0.020 * cos(t * 1.1)) * settle;
    return vec3(Z, cx, cy);
  }

  // Procedural hidden portal model evaluated ONCE per cell at its centre (cx, cy)
  // Returns vec2(luminance, isPortalCoreGlow)
  vec2 evalPortalModel(vec2 cp, float t, float RP, float RI, float diveK) {
    float r = length(cp);
    float a = atan(cp.y, cp.x);

    // Portal energy surge building up before and during dive
    float surge = 1.0 + 0.45 * ease((t - (uD0 - 0.65)) / 0.9) + 0.55 * diveK;

    if (r < RP) {
      // Event horizon singularity void — stays pure black until deep dive reveals warp core
      float coreSpark = smoothstep(0.28, 0.95, diveK) * gauss(r, max(RP * 0.45, 0.01)) * 0.95;
      float innerRim = gauss(RP - r, 0.022) * 0.35;
      return vec2(coreSpark + innerRim, 1.0);
    }

    if (r < RI + 0.015) {
      // --- Inside the swirling binary accretion vortex ---
      float rr = clamp((r - RP) / (RI - RP), 0.0, 1.0);

      // Logarithmic spiral arms swirling into the event horizon
      float logR = log(max(r, 0.04));
      float sp1 = 0.5 + 0.5 * sin(a * 5.0 - logR * 7.2 - t * 2.9);
      float sp2 = 0.5 + 0.5 * sin(a * 9.0 - logR * 11.5 - t * 4.4 + 1.4);
      float sp3 = 0.5 + 0.5 * cos(a * 3.0 + logR * 4.5 - t * 1.9);

      // FBM plasma turbulence sampled in rotating polar frame
      float rotA = a - t * (0.45 + 0.85 * (1.0 - rr));
      vec2 warpPos = vec2(cos(rotA), sin(rotA)) * (1.8 + rr * 2.6) + vec2(t * 0.35, -t * 0.25);
      float plasma = fbm(warpPos * 1.45);

      // Fine radial energy fibres (echoing the iris fibres from the glyph technique)
      float fibres = pow(max(0.5 + 0.5 * sin(a * 28.0 - logR * 14.0 - t * 3.6 + plasma * 4.0), 0.0001), 1.8);

      // Blazing photon ring right around the black singularity
      float photonRing = gauss(rr - 0.065, 0.085) * (1.32 + 0.28 * sp2);
      // Secondary harmonic resonance ring mid-vortex
      float midRing = gauss(rr - 0.48, 0.14) * (0.48 + 0.55 * sp1 * plasma);
      // Crisp outer containment ring with rotating glints
      float outerRim = gauss(rr - 0.91, 0.09) * (0.58 + 0.45 * sp3);

      // Incandescent specular flares orbiting the event horizon
      float glintAng = a - (2.15 + sin(t * 0.9) * 0.35);
      float glint = gauss(sin(glintAng * 0.5), 0.22) * gauss(rr - 0.14, 0.13) * 0.85;
      float glint2 = gauss(sin((a + 0.85 - cos(t * 0.8) * 0.3) * 0.5), 0.18) * gauss(rr - 0.20, 0.11) * 0.55;

      float spiralBody = (0.28 + 0.62 * sp1 + 0.32 * sp2) * (0.45 + 0.85 * plasma) * (0.68 + 0.52 * fibres);
      float radialFalloff = 1.0 - 0.32 * smoothstep(0.55, 1.0, rr);

      float lum = (spiralBody * radialFalloff * 0.72 + photonRing + midRing + outerRim + glint + glint2) * surge;
      return vec2(clamp(lum, 0.16, 1.65), 1.0);
    }

    // --- Outer warped spacetime binary field ---
    float dOut = r - RI;
    float halo = gauss(dOut, 0.68) * 0.88;
    float shock = 0.5 + 0.5 * sin(r * 10.5 - t * 3.1 + sin(a * 4.0) * 0.45);
    float rays = pow(max(0.5 + 0.5 * sin(a * 12.0 - t * 1.1 + fbm(cp * 1.6) * 3.2), 0.0001), 2.4);
    float fieldNoise = fbm(cp * 1.35 + vec2(t * 0.12, -t * 0.08));

    float outerLum = (0.14 + halo * (0.52 + 0.48 * shock) + halo * rays * 0.55) * (0.62 + 0.65 * fieldNoise);
    // Faint distant grid pulse so the full viewport feels alive with binary glyphs
    outerLum += 0.10 * fieldNoise * (0.6 + 0.4 * shock);
    outerLum *= (1.0 + 0.3 * surge * halo);

    return vec2(clamp(outerLum, 0.04, 1.38), 0.0);
  }

  // Falling 0/1 binary rain columns along the far left & right edges (side_code)
  float sideCode(float t, vec2 sc, float HW, float kVis, float isPortrait) {
    float cs = isPortrait > 0.5 ? 0.068 : 0.056;
    float colIdx = floor((sc.x + HW) / cs);
    float u = (sc.x + HW) / cs;
    float v = (sc.y + 10.0 + t * 0.32 * (1.0 + mod(colIdx, 3.0))) / cs;
    float iu = floor(u);
    float iv = floor(v);
    float fu = fract(u);
    float fv = fract(v);

    float gid = step(0.5, h2(iu, iv, 3.0));
    vec2 gUv = vec2((fu - 0.5) / 0.8 + 0.5, (fv - 0.5) / 0.8 + 0.5);
    float m = sampleAtlas(gUv, gid);
    float band = isPortrait > 0.5 ? 0.32 : 0.78;
    float edge = pow(max(clamp((abs(sc.x) - (HW - band)) / band, 0.0, 1.0), 0.0001), 1.5);
    float on = step(0.36, h2(iu, iv, 9.0)) * (0.35 + 0.65 * h2(iu, 7.0, 1.0));
    return m * edge * on * kVis * (isPortrait > 0.5 ? 0.65 : 1.0);
  }

  void main() {
    float t = uTime;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    float isPortrait = aspect < 1.0 ? 1.0 : 0.0;
    // Frame the circular portal boldly and dead-center on both wide desktop and narrow mobile screens
    float HW = aspect >= 1.0 ? 2.35 : 1.38;

    // Screen coordinates strictly centered at (0, 0) in physical drawing buffer pixels
    vec2 frag = (gl_FragCoord.xy - 0.5 * uResolution) / (0.5 * uResolution.x) * HW;
    vec3 cam = cameraState(t);
    float Z = cam.x;
    vec2 world = frag / Z + cam.yz;

    float diveK = clamp((t - uD0) / (uD1 - uD0), 0.0, 1.0);

    // Breathing portal radii
    float RP = 0.25 + 0.012 * sin(t * 2.4) + 0.02 * ease(diveK);
    float RI = 1.02 + 0.018 * sin(t * 1.9 + 0.6);

    float ri = length(world);
    float ai = atan(world.y, world.x);

    // Gravitational bulge warping the outer square binary grid around the portal
    float bul = exp(-(world.x * world.x + world.y * world.y) / 1.45);
    vec2 warped = vec2(
      world.x * (1.0 + 0.14 * bul) + 0.008 * sin(world.y * 4.2 + t * 1.0),
      world.y * (1.0 + 0.14 * bul) + 0.008 * cos(world.x * 4.2 - t * 0.85)
    );

    // Slightly larger glyph cells on portrait mobile so 0s and 1s stay crisp and readable
    float CELL = isPortrait > 0.5 ? 0.068 : 0.048;
    vec2 cu = warped / CELL;
    vec2 iu = floor(cu);
    vec2 fu = fract(cu);

    // Polar concentric rings inside the portal vortex
    float NR = isPortrait > 0.5 ? 12.0 : 16.0;
    float prRaw = (ri - RP) / (RI - RP) * NR;
    bool inPortal = (ri < RI + 0.015) && (ri >= RP);
    bool inVoid = (ri < RP);

    float ipr = floor(max(prRaw, 0.0));
    float fpr = fract(max(prRaw, 0.0));
    float ringR = RP + (ipr + 0.5) / NR * (RI - RP);
    float ringStep = isPortrait > 0.5 ? 0.046 : 0.032;
    float nsRing = max(floor(TAU * ringR / ringStep + 0.5), 14.0);

    // Keplerian differential rotation: inner rings spin faster into the singularity
    float normRing = clamp(ipr / NR, 0.0, 1.0);
    float ringSpin = t * (0.38 + 1.42 * pow(max(1.0 - normRing, 0.0001), 1.45)) * (1.0 + 0.8 * diveK);
    float pa = fract((ai + ringSpin) / TAU + 0.5) * nsRing;
    float ipa = floor(pa);
    float fpa = fract(pa);

    // Unified cell index (U, V) & cell-local UV (FU, FV)
    vec2 cellID = inPortal ? vec2(ipa + 1000.0, ipr + 1000.0) : iu;
    vec2 cellUV = inPortal ? vec2(fpa, fpr) : fu;

    // Reconstruct cell centre in world space so every pixel in a cell shares exact shading
    vec2 cellCenter;
    if (inPortal) {
      float ringA = ((ipa + 0.5) / nsRing - 0.5) * TAU - ringSpin;
      cellCenter = vec2(cos(ringA), sin(ringA)) * ringR;
    } else {
      vec2 approxCenter = (iu + 0.5) * CELL;
      float cBul = exp(-dot(approxCenter, approxCenter) / 1.45);
      cellCenter = approxCenter / (1.0 + 0.14 * cBul);
    }

    vec2 modelOut = evalPortalModel(cellCenter, t, RP, RI, diveK);
    float Lp = modelOut.x;
    float isPortalFlag = modelOut.y;

    // Singularity centre stays deep obsidian void (except faint warp core deep in dive)
    if (inVoid) {
      float coreWarp = smoothstep(0.35, 1.0, diveK) * gauss(ri, max(RP * 0.42, 0.01));
      Lp = coreWarp * 0.95;
      isPortalFlag = 1.0;
    }

    // Temporal flicker: digits toggle 0 <-> 1 ~2.3 times per second per cell
    float flickStep = floor(t * 2.3 + h2(cellID.x, cellID.y, 5.0) * 7.0) * 0.13;
    float hs = h2(cellID.x, cellID.y, 1.0 + flickStep);
    float gid = (Lp > 1.24) ? 2.0 : step(0.5, hs);

    // Halftone scaling: bright cell -> big digit; dark cell -> tiny digit
    float kSz = clamp(Lp * 1.04, 0.0, 1.0);
    float bigPx = Z * CELL * (0.5 * uResolution.x) / HW;
    if (bigPx > 18.0) {
      kSz = clamp(0.30 + 0.72 * Lp, 0.0, 1.0);
    }
    if (inPortal) {
      kSz = clamp(0.34 + 0.72 * Lp, 0.0, 1.0);
    }

    float scaleDen = max(kSz * 0.92, 0.05);
    vec2 glyphUv = vec2(
      (cellUV.x - 0.5) / scaleDen + 0.5,
      (cellUV.y - 0.5) / scaleDen + 0.5
    );
    float glyph = sampleAtlas(glyphUv, gid);

    // Thin cybernetic wireframe mesh lines along cell borders
    float lw = clamp(1.25 / max(bigPx, 1.0), 0.02, 0.28);
    float mesh = max(
      clamp(1.0 - min(cellUV.x, 1.0 - cellUV.x) / lw, 0.0, 1.0),
      clamp(1.0 - min(cellUV.y, 1.0 - cellUV.y) / lw, 0.0, 1.0)
    );
    float MESH_A = 0.11;
    float inten = glyph * Lp + mesh * clamp(Lp, 0.0, 1.0) * MESH_A;

    // Color ramp: deep crimson outer field -> laser crimson vortex -> sharp incandescent red peaks
    vec3 colr = mix(
      FIELD_COL,
      PORTAL_COL * 1.28 + HOT_COL * clamp(Lp - 1.15, 0.0, 1.0) * 0.72,
      isPortalFlag
    );
    colr += HOT_COL * clamp(Lp - 1.32, 0.0, 1.0) * 0.45;

    vec3 img = inten * colr;

    // Soft radial vignette falloff away from portal (adapted for tall portrait mobile too)
    float vigX = isPortrait > 0.5 ? 1.55 : 2.65;
    float vigY = isPortrait > 0.5 ? 2.45 : 1.75;
    float vig = 0.42 + 0.58 * exp(-((world.x / vigX) * (world.x / vigX) + (world.y / vigY) * (world.y / vigY)) * 0.72);
    img *= vig;

    // Awakening reveal mask: cells switch on radially outward from portal core
    float rev = clamp((t * 1.85 - length(world) * 0.78 - h2(cellID.x, cellID.y, 2.0) * 0.48) / 0.38, 0.0, 1.0);
    img *= rev;

    // Columns of falling 0/1 binary rain at left/right screen edges
    float sideVis = (1.0 - ease((t - uD0) / 0.9)) * min(t / 1.35, 1.0);
    float sc = sideCode(t, frag, HW, sideVis, isPortrait);
    img += sc * PORTAL_COL * 0.85;

    // Crimson warp tunnel bloom right as we pierce the singularity
    float pierce = ease((t - (uD1 - 0.55)) / 0.55);
    float tunnelGlow = gauss(length(frag), 0.35 + pierce * 1.8) * pierce * 0.85;
    img += tunnelGlow * mix(PORTAL_COL, HOT_COL, 0.28 * pierce);

    // Filmic soft tone curve preserving pure red saturation
    img = clamp(img, 0.0001, 4.0);
    img = 1.0 - exp(-pow(img, vec3(1.18)) * 2.85);

    // Lift shadows to crimson-obsidian matching portfolio #070708
    float maxC = max(img.r, max(img.g, img.b));
    img = img + OBSIDIAN * (1.0 - maxC) * 0.85;

    // Subtle animated film grain
    float grain = (h2(gl_FragCoord.x, gl_FragCoord.y, fract(t * 17.3)) - 0.5) * 0.022;
    img = clamp(img + grain, 0.0, 1.0);

    // Smooth fade to obsidian hand-off into the 3D portfolio world
    float fadeOut = 1.0 - ease((t - (uDur - 0.42)) / 0.42);
    img *= fadeOut;

    gl_FragColor = vec4(img, 1.0);
  }
`;
