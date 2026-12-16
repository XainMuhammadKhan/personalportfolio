import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  PORTAL_TIMING,
  createGlyphAtlasTexture,
  glyphPortalFragmentShader,
  glyphPortalVertexShader,
} from './glyphPortalShader';
import './glyphPortal.css';

function computeZoomReadout(t) {
  const { D0, D1 } = PORTAL_TIMING;
  const ease = (x) => {
    const c = Math.max(0, Math.min(1, x));
    return c * c * (3 - 2 * c);
  };
  let Z = 1.0 + 0.14 * ease(t / D0);
  const k = Math.max(0, Math.min(1, (t - D0) / (D1 - D0)));
  if (k > 0) {
    Z *= Math.exp(Math.log(48.0) * Math.pow(k, 2.2));
  }
  return Z;
}

export default function GlyphPortalIntro({ onComplete }) {
  const canvasRef = useRef(null);
  const completedRef = useRef(false);
  const [exiting, setExiting] = useState(false);
  const [flash, setFlash] = useState(false);
  const [hudState, setHudState] = useState({
    phase: 'AWAKENING',
    zoom: '1.00',
    progress: 0,
  });

  const triggerFinish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setFlash(true);
    window.setTimeout(() => {
      setExiting(true);
    }, 160);
    window.setTimeout(() => {
      onComplete?.();
    }, 680);
  };

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        triggerFinish();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      const quickTimer = window.setTimeout(triggerFinish, 750);
      return () => {
        window.clearTimeout(quickTimer);
        window.removeEventListener('keydown', onKeyDown);
        document.body.style.overflow = prevOverflow;
      };
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        document.body.style.overflow = prevOverflow;
      };
    }

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      triggerFinish();
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        document.body.style.overflow = prevOverflow;
      };
    }

    const uniforms = {
      uAtlas: { value: null },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uD0: { value: PORTAL_TIMING.D0 },
      uD1: { value: PORTAL_TIMING.D1 },
      uDur: { value: PORTAL_TIMING.DUR },
    };

    const syncViewportSize = () => {
      const w = Math.max(1, canvas.clientWidth || window.innerWidth);
      const h = Math.max(1, canvas.clientHeight || window.innerHeight);
      const nextDpr = Math.min(window.devicePixelRatio || 1, w < 768 ? 1.5 : 1.75);
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(w, h, false);
      renderer.getDrawingBufferSize(uniforms.uResolution.value);
    };
    syncViewportSize();

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const atlasTexture = createGlyphAtlasTexture(64);
    uniforms.uAtlas.value = atlasTexture;

    const material = new THREE.ShaderMaterial({
      vertexShader: glyphPortalVertexShader,
      fragmentShader: glyphPortalFragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });

    const geometry = new THREE.PlaneGeometry(2, 2);
    const quad = new THREE.Mesh(geometry, material);
    scene.add(quad);

    const targetPointer = { x: 0, y: 0 };
    const onPointerMove = (e) => {
      targetPointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      targetPointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      syncViewportSize();
    };
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);

    let rafId = 0;
    let startMs = null;
    let lastHudMs = 0;

    const animate = (now) => {
      if (startMs === null) startMs = now;
      const elapsed = (now - startMs) / 1000;

      uniforms.uTime.value = elapsed;
      uniforms.uPointer.value.x += (targetPointer.x - uniforms.uPointer.value.x) * 0.08;
      uniforms.uPointer.value.y += (targetPointer.y - uniforms.uPointer.value.y) * 0.08;

      renderer.render(scene, camera);

      if (now - lastHudMs > 60) {
        lastHudMs = now;
        const zVal = computeZoomReadout(elapsed);
        const pct = Math.min(1, elapsed / PORTAL_TIMING.DUR);
        let phase = 'GLYPH MATRIX // AWAKENING';
        if (elapsed >= PORTAL_TIMING.D0) {
          phase = 'EVENT HORIZON // DIVING';
        } else if (elapsed >= 1.45) {
          phase = 'BINARY PORTAL // LOCKED';
        }
        setHudState({
          phase,
          zoom: zVal.toFixed(2),
          progress: pct,
        });
      }

      if (elapsed >= PORTAL_TIMING.DUR - 0.12 && !completedRef.current) {
        triggerFinish();
      }

      if (elapsed < PORTAL_TIMING.DUR + 0.65) {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      geometry.dispose();
      material.dispose();
      atlasTexture.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`glyph-portal-overlay ${exiting ? 'is-exiting' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Binary glyph portal intro animation"
    >
      <canvas ref={canvasRef} className="glyph-portal-canvas" />
      <div className={`glyph-portal-flash ${flash ? 'is-active' : ''}`} aria-hidden="true" />

      <div className="glyph-portal-hud">
        <div className="glyph-portal-top">
          <div className="glyph-portal-badge">
            <span className="glyph-portal-dot" />
            <span>XAIN.OS // {hudState.phase}</span>
          </div>

          <button
            type="button"
            className="glyph-portal-skip"
            onClick={triggerFinish}
          >
            Enter Portfolio →
          </button>
        </div>

        <div className="glyph-portal-bottom">
          <div className="glyph-portal-telemetry">
            <span>ZOOM <strong>×{hudState.zoom}</strong></span>
            <span>ENCODING <strong>01 / HALFTONE</strong></span>
            <span>TARGET <strong>3D SPACE</strong></span>
          </div>

          <div className="glyph-portal-progress-track" aria-hidden="true">
            <div
              className="glyph-portal-progress-fill"
              style={{ transform: `scaleX(${hudState.progress})` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
