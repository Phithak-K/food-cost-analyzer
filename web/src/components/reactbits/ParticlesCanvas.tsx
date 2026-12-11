"use client";

import React, { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  color: string;
}

interface ParticlesCanvasProps {
  count?: number;
  className?: string;
}

const COLORS = ["#B19EEF", "#7C3AED", "#00F5A0", "#38BDF8"];
const MAX_CONNECT_DIST_SQ = 12100; // 110px^2 — avoids Math.sqrt in inner O(N^2) loop
const MOUSE_REPEL_DIST_SQ = 12100;

/**
 * React Bits-style interactive floating constellation particles field.
 * Tuned for locked 60fps with minimal CPU/GPU load:
 * - Capped DPR (<= 1.5) to cut high-DPI fill-rate 2x-4x
 * - Auto-pauses requestAnimationFrame when browser tab is hidden
 * - Zero Math.sqrt calls inside the O(N^2) connection line loop
 */
export function ParticlesCanvas({
  count = 26,
  className = "",
}: ParticlesCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reducedMotion) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const mouse = { x: -9999, y: -9999 };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const particles: Particle[] = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.34,
      vy: (Math.random() - 0.5) * 0.34,
      radius: 1.1 + Math.random() * 1.5,
      alpha: 0.28 + Math.random() * 0.42,
      color: COLORS[idx % COLORS.length],
    }));

    const onMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };
    const onMouseLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };

    let rafId = 0;
    let isDisposed = false;

    const render = () => {
      if (isDisposed || document.hidden) {
        rafId = 0;
        return;
      }

      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = "#B19EEF";
      ctx.lineWidth = 0.7;

      const len = particles.length;
      for (let i = 0; i < len; i++) {
        const p = particles[i];

        // Gentle repulsion near mouse
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < MOUSE_REPEL_DIST_SQ && distSq > 1) {
          const invDist = 0.55 / Math.sqrt(distSq);
          p.x += dx * invDist;
          p.y += dy * invDist;
        }

        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = width;
        else if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        else if (p.y > height) p.y = 0;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.fill();

        // Subtle violet connection lines (linear falloff without Math.sqrt)
        for (let j = i + 1; j < len; j++) {
          const q = particles[j];
          const lx = p.x - q.x;
          const ly = p.y - q.y;
          const d2 = lx * lx + ly * ly;
          if (d2 < MAX_CONNECT_DIST_SQ) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.globalAlpha = (1 - d2 / MAX_CONNECT_DIST_SQ) * 0.15;
            ctx.stroke();
          }
        }
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(render);
    };

    const startLoop = () => {
      if (!isDisposed && !document.hidden && !rafId) {
        rafId = requestAnimationFrame(render);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mouseleave", onMouseLeave, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    startLoop();

    return () => {
      isDisposed = true;
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseleave", onMouseLeave);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [count]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 h-full w-full ${className}`}
    />
  );
}
