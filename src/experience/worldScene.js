import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// Deterministic PRNG so the 3D architecture is consistent every load
function createRng(seed = 2027) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Creates a procedural glowing circuit texture for architectural monolith walls
 */
function createCircuitTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#090204';
  ctx.fillRect(0, 0, size, size);

  const rng = createRng(9012);
  // Subtle grid lines
  ctx.strokeStyle = 'rgba(255, 8, 32, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Sharp laser-crimson horizontal/vertical circuit traces
  for (let i = 0; i < 42; i++) {
    const x = Math.floor(rng() * 16) * 16;
    const y = Math.floor(rng() * 16) * 16;
    const w = (1 + Math.floor(rng() * 5)) * 16;
    const bright = rng() > 0.55;
    ctx.fillStyle = bright ? 'rgba(255, 10, 32, 0.95)' : 'rgba(205, 0, 22, 0.45)';
    if (rng() > 0.45) {
      ctx.fillRect(x, y, w, bright ? 3 : 2);
    } else {
      ctx.fillRect(x, y, bright ? 3 : 2, w);
    }
    if (bright) {
      ctx.fillStyle = 'rgba(255, 22, 45, 1.0)';
      ctx.fillRect(x - 1, y - 1, 4, 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.5);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a soft circular radial glow texture for floating embers/particles
 */
function createParticleTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 16, 40, 1)');
  grad.addColorStop(0.32, 'rgba(255, 8, 28, 0.92)');
  grad.addColorStop(0.68, 'rgba(170, 0, 20, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function mountPortfolio3DWorld(canvas, options = {}) {
  const {
    getScrollProgress = () => 0,
    getHoveredProject = () => -1,
    onTelemetry = () => {},
  } = options;

  const rng = createRng(202704);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = window.innerWidth < 768;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobile,
    alpha: false,
    powerPreference: 'high-performance',
  });
  const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.35 : 1.75);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  // Keep pure HDR laser-crimson saturated (never washed to milky pink by ACES)
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x040001);
  scene.fog = new THREE.FogExp2(0x0c0003, 0.02);

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.2, 260);
  camera.position.set(0, 1.2, 16);

  // Unified crisp crimson bloom across BOTH desktop and mobile (tight halo, zero overblown glow)
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.38,
    0.26,
    0.28
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  // --- Lighting (controlled deep crimson for crisp obsidian contrast) ---
  const ambient = new THREE.AmbientLight(0x160004, 0.9);
  scene.add(ambient);

  const heroKeyLight = new THREE.PointLight(0xff001a, 34, 52, 1.7);
  heroKeyLight.position.set(0, 3.5, 4);
  scene.add(heroKeyLight);

  const aboutLight = new THREE.PointLight(0xff001a, 34, 48, 1.6);
  aboutLight.position.set(-4, 4, -36);
  scene.add(aboutLight);

  const skillsLight = new THREE.PointLight(0xff001a, 36, 52, 1.6);
  skillsLight.position.set(0, 3, -72);
  scene.add(skillsLight);

  const projectsLight = new THREE.PointLight(0xff001a, 38, 56, 1.6);
  projectsLight.position.set(0, 5, -132);
  scene.add(projectsLight);

  const spireLight = new THREE.PointLight(0xff001e, 42, 60, 1.55);
  spireLight.position.set(4.5, 6, -158);
  scene.add(spireLight);

  const dirLight = new THREE.DirectionalLight(0xe6001c, 0.65);
  dirLight.position.set(12, 24, 18);
  scene.add(dirLight);

  const circuitTex = createCircuitTexture();
  const particleTex = createParticleTexture();

  // Shared materials — razor-sharp pure crimson with restrained glow (identical desktop & mobile)
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x070102,
    roughness: 0.22,
    metalness: 0.88,
    emissive: 0x140003,
    emissiveIntensity: 0.45,
  });

  const circuitWallMat = new THREE.MeshStandardMaterial({
    color: 0x070102,
    roughness: 0.24,
    metalness: 0.88,
    emissive: new THREE.Color(1.35, 0.0, 0.02),
    emissiveMap: circuitTex,
    emissiveIntensity: 1.0,
  });

  const crimsonGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.42, 0.0, 0.025),
    transparent: true,
    opacity: 0.94,
    toneMapped: false,
  });

  const roseHotMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.75, 0.01, 0.03),
    transparent: true,
    opacity: 0.96,
    toneMapped: false,
  });

  const wireCrimsonMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.12, 0.0, 0.02),
    wireframe: true,
    transparent: true,
    opacity: 0.44,
    toneMapped: false,
  });

  // =========================================================================
  // 1. CONTINUOUS PERSPECTIVE GROUND FLOOR GRID (spans z = +24 to z = -220)
  // =========================================================================
  const floorGroup = new THREE.Group();
  const gridSegments = 5;
  for (let i = 0; i < gridSegments; i++) {
    const grid = new THREE.GridHelper(64, 32, 0xd80019, 0x2c0006);
    grid.position.set(0, -7.2, 8 - i * 54);
    grid.material.transparent = true;
    grid.material.opacity = 0.36;
    floorGroup.add(grid);
  }

  // Crisp crimson highway guide rails along the entire flight path
  const railGeo = new THREE.BoxGeometry(0.07, 0.04, 240);
  const railMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.25, 0.0, 0.02),
    transparent: true,
    opacity: 0.52,
    toneMapped: false,
  });
  for (const rx of [-5.8, 5.8]) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(rx, -7.12, -96);
    floorGroup.add(rail);
  }
  scene.add(floorGroup);

  // =========================================================================
  // 2. STAGE 0 — HERO ORBITAL CUBE-RING CORE (at z = 0, matching video 00:00)
  // =========================================================================
  const heroCoreGroup = new THREE.Group();
  heroCoreGroup.position.set(0, 1.35, 0);

  // Sharp inner crimson core + crisp wireframe geometry
  const innerCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.35, 2),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.28, 0.0, 0.02),
      wireframe: true,
      transparent: true,
      opacity: 0.56,
      toneMapped: false,
    })
  );
  heroCoreGroup.add(innerCore);

  const nucleus = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.72, 0),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.85, 0.01, 0.03),
      toneMapped: false,
    })
  );
  heroCoreGroup.add(nucleus);

  // Precision tilted orbital rings around the hero core
  const heroRings = [];
  const ringConfigs = [
    { r: 4.5, tube: 0.02, rx: 0.42, ry: 0.2, op: 0.72 },
    { r: 5.5, tube: 0.014, rx: -0.68, ry: 0.5, op: 0.42 },
    { r: 3.4, tube: 0.016, rx: 1.15, ry: -0.3, op: 0.54 },
  ];
  ringConfigs.forEach((cfg) => {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.r, cfg.tube, 8, 96),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.35, 0.0, 0.022),
        transparent: true,
        opacity: cfg.op,
        toneMapped: false,
      })
    );
    mesh.rotation.set(cfg.rx, cfg.ry, 0);
    heroCoreGroup.add(mesh);
    heroRings.push(mesh);
  });

  // Two-tier instanced shards: glossy obsidian cubes + crisp crimson cubes with selective glow accents
  const SHARD_COUNT = isMobile ? 160 : 220;
  const DARK_SHARD_COUNT = Math.floor(SHARD_COUNT * 0.45);
  const GLOW_SHARD_COUNT = SHARD_COUNT - DARK_SHARD_COUNT;
  const shardGeo = new THREE.BoxGeometry(1, 1, 1);

  const darkShardMat = new THREE.MeshStandardMaterial({
    color: 0x120003,
    roughness: 0.18,
    metalness: 0.88,
    emissive: 0x1c0004,
    emissiveIntensity: 0.4,
  });
  const glowShardMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });

  const darkShards = new THREE.InstancedMesh(shardGeo, darkShardMat, DARK_SHARD_COUNT);
  const heroShards = new THREE.InstancedMesh(shardGeo, glowShardMat, GLOW_SHARD_COUNT);
  const darkShardData = [];
  const shardData = [];
  const tempColor = new THREE.Color();

  for (let i = 0; i < SHARD_COUNT; i++) {
    const angle = (i / SHARD_COUNT) * Math.PI * 2 + rng() * 0.4;
    const radius = 2.6 + Math.pow(rng(), 0.72) * 3.1;
    const zSpread = (rng() - 0.5) * 2.1;
    const scale = 0.14 + Math.pow(rng(), 2.2) * 0.58;
    const speed = (0.14 + rng() * 0.28) * (rng() > 0.2 ? 1 : -0.6);
    const tumble = new THREE.Vector3(rng() * 1.4, rng() * 1.4, rng() * 1.4);
    const phase = rng() * Math.PI * 2;

    if (i < DARK_SHARD_COUNT) {
      darkShardData.push({ angle, radius, zSpread, scale, speed, tumble, phase });
    } else {
      const gi = i - DARK_SHARD_COUNT;
      shardData.push({ angle, radius, zSpread, scale, speed, tumble, phase });
      // Most shards are crisp solid deep-red; only ~22% push above bloom threshold for sharp edge-glow
      const hot = rng() > 0.78;
      if (hot) {
        tempColor.setRGB(1.55 + rng() * 0.3, 0.0, 0.025);
      } else {
        tempColor.setRGB(0.68 + rng() * 0.42, 0.0, 0.015);
      }
      heroShards.setColorAt(gi, tempColor);
    }
  }
  heroShards.instanceColor.needsUpdate = true;
  heroCoreGroup.add(darkShards);
  heroCoreGroup.add(heroShards);
  scene.add(heroCoreGroup);

  // =========================================================================
  // 3. CYBER CITY MONOLITH CORRIDORS (matching video 00:01–00:05)
  // =========================================================================
  const TOWER_COUNT = isMobile ? 140 : 220;
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  const towerInstanced = new THREE.InstancedMesh(towerGeo, circuitWallMat, TOWER_COUNT);
  const capInstanced = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.12, 1),
    crimsonGlowMat,
    TOWER_COUNT
  );

  const dummy = new THREE.Object3D();
  for (let i = 0; i < TOWER_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const zPos = -8 - (i / TOWER_COUNT) * 186 + (rng() - 0.5) * 4;
    // Leave wide cinematic clearings at the main centerpiece zones
    const nearAbout = Math.abs(zPos - -38) < 9;
    const nearSkills = Math.abs(zPos - -74) < 10;
    const nearProjects = Math.abs(zPos - -134) < 11;
    const nearSpire = Math.abs(zPos - -162) < 10;
    const extraOffset = (nearAbout || nearSkills || nearProjects || nearSpire) ? 6.5 : 0;

    const xPos = side * (6.8 + extraOffset + Math.pow(rng(), 0.9) * 18.5);
    const width = 1.2 + rng() * 3.1;
    const depth = 1.2 + rng() * 3.4;
    const height = 4.2 + Math.pow(rng(), 1.3) * 18.5;
    const yPos = -7.2 + height * 0.5;

    dummy.position.set(xPos, yPos, zPos);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(width, height, depth);
    dummy.updateMatrix();
    towerInstanced.setMatrixAt(i, dummy.matrix);

    // Glowing crimson cap strip on top of each monolith
    dummy.position.set(xPos, -7.2 + height + 0.08, zPos);
    dummy.scale.set(width * 0.96, 1, depth * 0.96);
    dummy.updateMatrix();
    capInstanced.setMatrixAt(i, dummy.matrix);
  }
  scene.add(towerInstanced);
  scene.add(capInstanced);

  // =========================================================================
  // 4. HIGH-SPEED CRIMSON LIGHT BEAMS / DATA STREAKS (matching video 00:04-05)
  // =========================================================================
  const BEAM_COUNT = 44;
  const beamGeo = new THREE.BoxGeometry(1, 0.048, 0.048);
  const beamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.75, 0.0, 0.03),
    transparent: true,
    opacity: 0.9,
    toneMapped: false,
  });
  const beamsMesh = new THREE.InstancedMesh(beamGeo, beamMat, BEAM_COUNT);
  const beamData = [];
  for (let i = 0; i < BEAM_COUNT; i++) {
    const horizontal = i % 3 !== 0;
    beamData.push({
      horizontal,
      x: (rng() - 0.5) * 28,
      y: -4.5 + rng() * 12,
      z: -6 - rng() * 182,
      len: 4 + rng() * 14,
      speed: (horizontal ? 14 : 26) + rng() * 18,
      dir: rng() > 0.5 ? 1 : -1,
    });
  }
  scene.add(beamsMesh);

  // =========================================================================
  // 5. STAGE 1 — ABOUT HOLOGRAPHIC CIRCUIT MONOLITH (at (-4.6, 0.2, -38))
  // =========================================================================
  const aboutGroup = new THREE.Group();
  aboutGroup.position.set(-4.6, 0.2, -38);

  const monolithCore = new THREE.Mesh(new THREE.BoxGeometry(2.8, 7.6, 2.8), circuitWallMat);
  aboutGroup.add(monolithCore);

  const monolithFrame = new THREE.Mesh(
    new THREE.BoxGeometry(3.35, 8.1, 3.35),
    wireCrimsonMat
  );
  aboutGroup.add(monolithFrame);

  const aboutSlabs = [];
  for (let i = 0; i < 6; i++) {
    const slab = new THREE.Mesh(
      new THREE.TorusGeometry(2.6 + (i % 2) * 0.5, 0.032, 6, 4),
      crimsonGlowMat
    );
    slab.rotation.x = Math.PI / 2;
    slab.position.y = -3.0 + i * 1.2;
    aboutGroup.add(slab);
    aboutSlabs.push(slab);
  }
  scene.add(aboutGroup);

  // =========================================================================
  // 6. STAGE 2 — SKILLS TWIN TECH CORES (at z = -74, matching video 00:06)
  // =========================================================================
  const skillsGroup = new THREE.Group();
  skillsGroup.position.set(0, 0.4, -74);

  const leftCore = new THREE.Group();
  leftCore.position.set(-4.4, 0.2, 0);
  const leftIco = new THREE.Mesh(new THREE.IcosahedronGeometry(1.55, 1), wireCrimsonMat);
  const leftInner = new THREE.Mesh(new THREE.IcosahedronGeometry(0.92, 0), obsidianMat);
  const leftRingA = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.035, 10, 64), crimsonGlowMat);
  const leftRingB = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.02, 8, 64), roseHotMat);
  leftRingB.rotation.x = Math.PI / 2.6;
  leftCore.add(leftIco, leftInner, leftRingA, leftRingB);

  const rightCore = new THREE.Group();
  rightCore.position.set(4.4, 0.2, 0);
  const rightOct = new THREE.Mesh(new THREE.OctahedronGeometry(1.65, 1), wireCrimsonMat);
  const rightInner = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), obsidianMat);
  const rightRingA = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.035, 10, 64), crimsonGlowMat);
  const rightRingB = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.02, 8, 64), roseHotMat);
  rightRingB.rotation.y = Math.PI / 2.4;
  rightCore.add(rightOct, rightInner, rightRingA, rightRingB);

  // Energy bridge linking the twin cores
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.6, 0.2, 0),
    new THREE.Vector3(-0.9, 0.9, 0.4),
    new THREE.Vector3(0.9, -0.5, -0.4),
    new THREE.Vector3(2.6, 0.2, 0),
  ]);
  const bridgeMesh = new THREE.Mesh(
    new THREE.TubeGeometry(bridgeCurve, 32, 0.035, 8, false),
    crimsonGlowMat
  );

  skillsGroup.add(leftCore, rightCore, bridgeMesh);
  scene.add(skillsGroup);

  // =========================================================================
  // 7. STAGE 3 — EXPERIENCE ASCENDING MILESTONE BEACONS (z = -96 to -114)
  // =========================================================================
  const expGroup = new THREE.Group();
  const milestonePositions = [
    new THREE.Vector3(-3.8, -1.6, -96),
    new THREE.Vector3(3.6, 0.4, -105),
    new THREE.Vector3(-3.2, 2.2, -114),
  ];
  const milestoneMeshes = [];
  milestonePositions.forEach((pos, idx) => {
    const node = new THREE.Group();
    node.position.copy(pos);
    const prism = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.95, 2.4 + idx * 0.45, 6),
      circuitWallMat
    );
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.5, 0.03, 8, 48),
      crimsonGlowMat
    );
    halo.rotation.x = Math.PI / 2;
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), roseHotMat);
    cap.position.y = 1.8 + idx * 0.22;
    node.add(prism, halo, cap);
    expGroup.add(node);
    milestoneMeshes.push(node);
  });

  const expRibbon = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(milestonePositions), 40, 0.04, 8, false),
    crimsonGlowMat
  );
  expGroup.add(expRibbon);
  scene.add(expGroup);

  // =========================================================================
  // 8. STAGE 4 — PROJECTS 3D SPATIAL CONSTELLATION (z = -134, matching 00:08)
  // =========================================================================
  const projectsGroup = new THREE.Group();
  projectsGroup.position.set(0, 0.8, -134);

  const projectNodeConfigs = [
    { pos: [-5.2, 2.1, 1.4], color: 0xff0a24 },
    { pos: [-1.8, 3.0, -1.2], color: 0xe6001f },
    { pos: [2.2, 2.4, 0.8], color: 0xff142c },
    { pos: [5.4, 1.2, -1.0], color: 0xd9001b },
    { pos: [-3.4, -1.6, -0.8], color: 0xff0820 },
    { pos: [3.2, -1.5, 1.2], color: 0xff1830 },
  ];

  const projectNodes = [];
  const linePositions = [];

  projectNodeConfigs.forEach((cfg, idx) => {
    const holder = new THREE.Group();
    holder.position.set(...cfg.pos);

    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0x160003,
      emissive: new THREE.Color(1.3, 0.0, 0.02),
      emissiveIntensity: 1.0,
      roughness: 0.2,
      metalness: 0.65,
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), nodeMat);
    const orbit = new THREE.Mesh(
      new THREE.TorusGeometry(1.22, 0.022, 8, 40),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.35, 0.0, 0.022),
        transparent: true,
        opacity: 0.75,
        toneMapped: false,
      })
    );
    holder.add(core, orbit);
    projectsGroup.add(holder);
    projectNodes.push({ holder, core, orbit, nodeMat, baseY: cfg.pos[1], phase: idx * 1.1 });

    // Connect adjacent nodes in a glowing neural constellation
    const nextCfg = projectNodeConfigs[(idx + 1) % projectNodeConfigs.length];
    linePositions.push(...cfg.pos, ...nextCfg.pos);
    if (idx < 3) {
      const oppCfg = projectNodeConfigs[idx + 3];
      linePositions.push(...cfg.pos, ...oppCfg.pos);
    }
  });

  const constellationGeo = new THREE.BufferGeometry();
  constellationGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  const constellationLines = new THREE.LineSegments(
    constellationGeo,
    new THREE.LineBasicMaterial({
      color: new THREE.Color(1.15, 0.0, 0.02),
      transparent: true,
      opacity: 0.36,
      toneMapped: false,
    })
  );
  projectsGroup.add(constellationLines);
  scene.add(projectsGroup);

  // =========================================================================
  // 9. STAGE 5 — CREDENTIALS ASCENSION SPIRE (z = -162, matching video 00:10)
  // =========================================================================
  const spireGroup = new THREE.Group();
  spireGroup.position.set(4.8, -0.5, -162);

  const spireBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.92, 12.5, 16),
    new THREE.MeshStandardMaterial({
      color: 0x160a0d,
      roughness: 0.22,
      metalness: 0.9,
      emissive: 0x45000b,
      emissiveIntensity: 0.7,
    })
  );
  spireGroup.add(spireBody);

  const spireCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 1.9, 16),
    roseHotMat
  );
  spireCone.position.y = 7.15;
  spireGroup.add(spireCone);

  const spireStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.66, 0.45, 16),
    crimsonGlowMat
  );
  spireStripe.position.y = 2.4;
  spireGroup.add(spireStripe);

  const spireRings = [];
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(
      new THREE.TorusGeometry(1.75 + i * 0.55, 0.025, 8, 64),
      crimsonGlowMat
    );
    r.rotation.x = Math.PI / 2;
    r.position.y = -4.2 + i * 2.8;
    spireGroup.add(r);
    spireRings.push(r);
  }
  scene.add(spireGroup);

  // =========================================================================
  // 10. STAGE 6 — CONTACT HORIZON COMPASS RING (at z = -194)
  // =========================================================================
  const finaleRing = new THREE.Mesh(
    new THREE.TorusGeometry(9.5, 0.035, 12, 120),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.3, 0.0, 0.02),
      transparent: true,
      opacity: 0.48,
      toneMapped: false,
    })
  );
  finaleRing.position.set(0, -1.5, -198);
  finaleRing.rotation.x = Math.PI / 2.35;
  scene.add(finaleRing);

  // =========================================================================
  // 11. GLOBAL LUMINOUS CRIMSON EMBER PARTICLES (spans full 220-unit world)
  // =========================================================================
  const PARTICLE_COUNT = isMobile ? 750 : 1400;
  const pPositions = new Float32Array(PARTICLE_COUNT * 3);
  const pColors = new Float32Array(PARTICLE_COUNT * 3);
  const cTmp = new THREE.Color();
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    pPositions[i * 3] = (rng() - 0.5) * 44;
    pPositions[i * 3 + 1] = -6.5 + rng() * 20;
    pPositions[i * 3 + 2] = 22 - rng() * 230;

    if (rng() > 0.82) {
      cTmp.setRGB(1.55, 0.0, 0.025);
    } else {
      cTmp.setRGB(0.85 + rng() * 0.55, 0.0, 0.015);
    }
    pColors[i * 3] = cTmp.r;
    pColors[i * 3 + 1] = cTmp.g;
    pColors[i * 3 + 2] = cTmp.b;
  }
  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
  particleGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
  const particleMat = new THREE.PointsMaterial({
    size: 0.32,
    map: particleTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  // =========================================================================
  // 12. CAMERA FLIGHT SPLINE & LOOK-AT SPLINE (0 -> 1 scroll progress)
  // =========================================================================
  const cameraPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 1.1, 15.2),     // 0.00 Hero — Orbital Cube-Ring Core
    new THREE.Vector3(0.4, -0.6, -10.0),   // 0.12 City corridor dive
    new THREE.Vector3(2.4, 0.8, -26.0),    // 0.22 About — framing Monolith on left
    new THREE.Vector3(-2.6, 1.2, -52.0),   // 0.34 Canyon weave
    new THREE.Vector3(0.0, 1.0, -61.0),    // 0.44 Skills — Twin Tech Cores
    new THREE.Vector3(1.8, 1.6, -86.0),    // 0.58 Experience — Milestone Beacons
    new THREE.Vector3(-1.4, 1.8, -118.0),  // 0.72 Projects — Spatial Constellation
    new THREE.Vector3(-1.8, 1.2, -148.0),  // 0.86 Credentials — Ascension Spire on right
    new THREE.Vector3(0.0, 3.2, -176.0),   // 1.00 Contact — Horizon Command Deck
  ]);

  const lookAtPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.75, 0.0),     // Hero core framed in upper aperture
    new THREE.Vector3(0.0, -0.4, -24.0),   // Down the cyber avenue
    new THREE.Vector3(-2.8, 0.2, -38.0),   // About monolith
    new THREE.Vector3(0.4, 0.6, -68.0),    // Through canyon to twin cores
    new THREE.Vector3(0.0, 0.4, -74.0),    // Skills twin cores
    new THREE.Vector3(0.0, 0.6, -105.0),   // Experience corridor
    new THREE.Vector3(0.0, 0.8, -134.0),   // Projects constellation
    new THREE.Vector3(2.6, 0.6, -162.0),   // Credentials spire
    new THREE.Vector3(0.0, -1.2, -198.0),  // Horizon deck
  ]);

  // Pointer parallax state
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onPointerMove = (e) => {
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = -((e.clientY / window.innerHeight) * 2 - 1);
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  const onResize = () => {
    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);
    const aspect = w / h;
    const portrait = aspect < 1.0;
    const nextDpr = Math.min(window.devicePixelRatio || 1, w < 768 ? 1.35 : 1.75);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(nextDpr);
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloomPass.setSize(w, h);

    // Pull wide side landmarks inward on portrait mobile so every 3D centerpiece fits the screen
    const xSpread = portrait ? Math.max(0.32, aspect * 0.72) : 1.0;
    heroCoreGroup.scale.setScalar(portrait ? Math.max(0.56, aspect * 1.04) : 1.0);
    heroCoreGroup.position.set(0, portrait ? 2.65 : 1.35, 0);
    aboutGroup.position.x = -4.6 * xSpread;
    leftCore.position.x = -4.4 * (portrait ? 0.56 : 1.0);
    rightCore.position.x = 4.4 * (portrait ? 0.56 : 1.0);
    projectsGroup.scale.set(portrait ? 0.54 : 1.0, portrait ? 0.72 : 1.0, 1.0);
    spireGroup.position.x = 4.8 * xSpread;
  };
  onResize();
  window.addEventListener('resize', onResize);
  window.visualViewport?.addEventListener('resize', onResize);

  // Portal arrival burst state (smoothly rockets forward when portal hands off)
  let arrivalBurst = 1.0; // starts at 1.0 (resting) until triggerArrival() is called
  const triggerArrival = () => {
    arrivalBurst = reducedMotion ? 1.0 : 0.0;
  };

  let smoothScroll = getScrollProgress();
  let lastScroll = smoothScroll;
  let rafId = 0;
  let prevTime = performance.now();
  let elapsed = 0;
  let lastTelemetryMs = 0;
  let paused = false;

  const onVisibility = () => {
    paused = document.hidden;
    if (!paused) {
      prevTime = performance.now();
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  const camPos = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  const shardDummy = new THREE.Object3D();

  const animate = (now) => {
    rafId = window.requestAnimationFrame(animate);
    if (paused) return;

    const dt = Math.min((now - prevTime) / 1000, 0.05);
    prevTime = now;
    elapsed += reducedMotion ? dt * 0.25 : dt;

    // 1. Damped scroll progress
    const targetScroll = Math.max(0, Math.min(1, getScrollProgress()));
    const scrollDamp = reducedMotion ? 1 : 1 - Math.exp(-dt * 6.5);
    smoothScroll += (targetScroll - smoothScroll) * scrollDamp;
    const scrollVelocity = (smoothScroll - lastScroll) / Math.max(dt, 0.008);
    lastScroll = smoothScroll;

    // 2. Portal arrival burst & responsive portrait FOV/distance compensation
    if (arrivalBurst < 1.0) {
      arrivalBurst = Math.min(1.0, arrivalBurst + dt * 0.85);
    }
    const burstEase = 1 - Math.pow(1 - arrivalBurst, 3);
    const portrait = camera.aspect < 1.0;
    const portraitFactor = portrait ? Math.min(1, 1.0 - camera.aspect) : 0;
    const baseFov = portrait ? 50 + portraitFactor * 32 : 50;
    const mobileZPull = portrait ? portraitFactor * 6.5 : 0;
    const arrivalOffsetZ = (1 - burstEase) * 18.0 + mobileZPull;
    const targetFov = baseFov + (1 - burstEase) * 24 + Math.min(Math.abs(scrollVelocity) * 18, 9);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-dt * 7));
      camera.updateProjectionMatrix();
    }

    // 3. Camera position & parallax (centered X on portrait so landmarks stay cleanly framed)
    pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-dt * 4.5));
    pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-dt * 4.5));

    cameraPath.getPointAt(smoothScroll, camPos);
    lookAtPath.getPointAt(smoothScroll, camTarget);

    if (portrait) {
      const xPull = Math.max(0.28, camera.aspect * 0.65);
      camPos.x *= xPull;
      camTarget.x *= xPull;
    }

    camPos.x += pointer.x * (portrait ? 0.45 : 1.15);
    camPos.y += pointer.y * (portrait ? 0.35 : 0.72);
    camPos.z += arrivalOffsetZ;

    camera.position.copy(camPos);
    camera.lookAt(camTarget);
    // Subtle cinematic banking during fast scroll flight
    camera.rotation.z += -pointer.x * 0.035 + Math.max(-0.08, Math.min(0.08, scrollVelocity * 0.32));

    // 4. Animate Hero Orbital Cube-Ring Core
    innerCore.rotation.y = elapsed * 0.42;
    innerCore.rotation.x = elapsed * 0.24;
    nucleus.rotation.y = -elapsed * 0.9;
    nucleus.rotation.z = elapsed * 0.65;
    const pulse = 1 + 0.08 * Math.sin(elapsed * 2.6);
    nucleus.scale.setScalar(pulse);

    heroRings.forEach((ring, i) => {
      ring.rotation.z = elapsed * (0.22 + i * 0.14) * (i % 2 === 0 ? 1 : -1);
    });

    for (let i = 0; i < DARK_SHARD_COUNT; i++) {
      const s = darkShardData[i];
      const a = s.angle + elapsed * s.speed;
      const radialBreath = s.radius + Math.sin(elapsed * 1.5 + s.phase) * 0.22;
      const expand = 0.35 + 0.65 * burstEase;
      shardDummy.position.set(
        Math.cos(a) * radialBreath * expand,
        Math.sin(a) * radialBreath * expand,
        s.zSpread + Math.cos(elapsed * 1.1 + s.phase) * 0.35
      );
      shardDummy.rotation.set(
        elapsed * s.tumble.x + s.phase,
        elapsed * s.tumble.y,
        elapsed * s.tumble.z
      );
      shardDummy.scale.setScalar(s.scale * expand);
      shardDummy.updateMatrix();
      darkShards.setMatrixAt(i, shardDummy.matrix);
    }
    darkShards.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < GLOW_SHARD_COUNT; i++) {
      const s = shardData[i];
      const a = s.angle + elapsed * s.speed;
      const radialBreath = s.radius + Math.sin(elapsed * 1.5 + s.phase) * 0.22;
      const expand = 0.35 + 0.65 * burstEase;
      shardDummy.position.set(
        Math.cos(a) * radialBreath * expand,
        Math.sin(a) * radialBreath * expand,
        s.zSpread + Math.cos(elapsed * 1.1 + s.phase) * 0.35
      );
      shardDummy.rotation.set(
        elapsed * s.tumble.x + s.phase,
        elapsed * s.tumble.y,
        elapsed * s.tumble.z
      );
      shardDummy.scale.setScalar(s.scale * expand);
      shardDummy.updateMatrix();
      heroShards.setMatrixAt(i, shardDummy.matrix);
    }
    heroShards.instanceMatrix.needsUpdate = true;

    // 5. Animate High-Speed Light Beams
    for (let i = 0; i < BEAM_COUNT; i++) {
      const b = beamData[i];
      if (b.horizontal) {
        b.x += b.dir * b.speed * dt;
        if (b.x > 26) b.x = -26;
        if (b.x < -26) b.x = 26;
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.len, 1, 1);
      } else {
        b.z += b.speed * dt;
        if (b.z > 20) b.z = -195;
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, Math.PI / 2, 0);
        dummy.scale.set(b.len * 1.4, 1, 1);
      }
      dummy.updateMatrix();
      beamsMesh.setMatrixAt(i, dummy.matrix);
    }
    beamsMesh.instanceMatrix.needsUpdate = true;

    // 6. Animate About Monolith
    monolithFrame.rotation.y = elapsed * 0.16;
    aboutSlabs.forEach((slab, idx) => {
      slab.rotation.z = elapsed * (0.35 + idx * 0.08) * (idx % 2 === 0 ? 1 : -1);
    });

    // 7. Animate Skills Twin Tech Cores
    leftCore.rotation.y = elapsed * 0.5;
    leftRingA.rotation.x = elapsed * 0.7;
    leftRingB.rotation.z = -elapsed * 0.45;
    rightCore.rotation.y = -elapsed * 0.5;
    rightRingA.rotation.x = -elapsed * 0.65;
    rightRingB.rotation.z = elapsed * 0.5;

    // 8. Animate Experience Milestones
    milestoneMeshes.forEach((m, idx) => {
      m.rotation.y = elapsed * (0.32 + idx * 0.1);
      m.position.y = milestonePositions[idx].y + Math.sin(elapsed * 1.4 + idx * 1.7) * 0.28;
    });

    // 9. Animate Projects Constellation (synced with hovered project card!)
    const hoveredIdx = getHoveredProject();
    projectsGroup.rotation.y = Math.sin(elapsed * 0.22) * 0.14;
    projectNodes.forEach((node, idx) => {
      const isHovered = hoveredIdx === idx;
      const targetScale = isHovered ? 1.65 : 1.0;
      const s = node.holder.scale.x + (targetScale - node.holder.scale.x) * (1 - Math.exp(-dt * 9));
      node.holder.scale.setScalar(s);
      node.core.rotation.y += dt * (isHovered ? 2.4 : 0.75);
      node.core.rotation.x += dt * (isHovered ? 1.8 : 0.42);
      node.orbit.rotation.x = elapsed * (isHovered ? 1.9 : 0.6) + node.phase;
      node.orbit.rotation.y = elapsed * 0.5;
      node.holder.position.y = node.baseY + Math.sin(elapsed * 1.6 + node.phase) * 0.25;
      node.nodeMat.emissiveIntensity += ((isHovered ? 2.1 : 1.0) - node.nodeMat.emissiveIntensity) * (1 - Math.exp(-dt * 8));
    });

    // 10. Animate Credentials Ascension Spire
    spireGroup.rotation.y = elapsed * 0.25;
    spireRings.forEach((r, i) => {
      r.position.y = -4.5 + ((elapsed * 1.1 + i * 2.5) % 10.0);
      const fade = 1.0 - Math.abs(r.position.y - 0.5) / 5.5;
      r.scale.setScalar(0.85 + (1 - fade) * 0.35);
    });

    // 11. Finale ring & gentle particle drift
    finaleRing.rotation.z = elapsed * 0.12;
    particles.rotation.z = Math.sin(elapsed * 0.08) * 0.06;

    composer.render();

    // Throttled telemetry callback (~12fps) for HUD depth readout
    if (now - lastTelemetryMs > 85) {
      lastTelemetryMs = now;
      onTelemetry({
        progress: smoothScroll,
        depthZ: camPos.z,
      });
    }
  };

  rafId = window.requestAnimationFrame(animate);

  return {
    triggerArrival,
    dispose() {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      composer.dispose();
      renderer.dispose();
      circuitTex.dispose();
      particleTex.dispose();
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };
}
