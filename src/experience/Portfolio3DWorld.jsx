import React, { useEffect, useRef } from 'react';
import { mountPortfolio3DWorld } from './worldScene';

export default function Portfolio3DWorld({
  arrivalSignal,
  hoveredProjectRef,
  onTelemetry,
}) {
  const canvasRef = useRef(null);
  const controllerRef = useRef(null);
  const onTelemetryRef = useRef(onTelemetry);

  useEffect(() => {
    onTelemetryRef.current = onTelemetry;
  }, [onTelemetry]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const getScrollProgress = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      return Math.max(0, Math.min(1, window.scrollY / maxScroll));
    };

    let world;
    try {
      world = mountPortfolio3DWorld(canvas, {
        getScrollProgress,
        getHoveredProject: () => hoveredProjectRef?.current ?? -1,
        onTelemetry: (data) => onTelemetryRef.current?.(data),
      });
      controllerRef.current = world;
    } catch {
      return undefined;
    }

    return () => {
      controllerRef.current = null;
      world?.dispose();
    };
  }, [hoveredProjectRef]);

  useEffect(() => {
    if (arrivalSignal > 0) {
      controllerRef.current?.triggerArrival();
    }
  }, [arrivalSignal]);

  return (
    <div className="world-3d-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="world-3d-canvas" />
      <div className="world-3d-vignette" />
    </div>
  );
}
