'use client';

import { useEffect, useRef, useState } from 'react';
import { useApp } from './AppProvider';

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  hue: string;
  phase: number;
  speed: number;
}

// Deterministic seeded PRNG (runs strictly inside client useEffect)
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function GalaxyBackground() {
  const { theme, animatedBg } = useApp();
  const [mounted, setMounted] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef(theme);

  // Ensure server HTML and initial client render match byte-for-byte
  useEffect(() => {
    setMounted(true);
  }, []);

  // Keep latest theme accessible inside animation loop without respawning particles
  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  // Browser-only canvas particle animation (runs strictly after mount)
  useEffect(() => {
    if (!mounted || !animatedBg) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    const rand = mulberry32(42197);
    const particleCount = Math.min(72, Math.max(18, Math.floor((width * height) / 24000)));
    const particles: Particle[] = Array.from({ length: particleCount }, (_, i) => ({
      x: rand() * width,
      y: rand() * height,
      r: rand() * 1.8 + 0.5,
      vx: (rand() - 0.5) * 0.22,
      vy: (rand() - 0.5) * 0.22,
      hue: i % 3 === 0 ? '139, 92, 246' : i % 3 === 1 ? '59, 130, 246' : '34, 211, 238',
      phase: rand() * Math.PI * 2,
      speed: 0.008 + rand() * 0.015,
    }));

    const onResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
    };

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      const isDark = themeRef.current === 'dark';

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.phase += p.speed;
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
        if (p.y < -10) p.y = height + 10;
        if (p.y > height + 10) p.y = -10;

        const alpha = (Math.sin(p.phase) * 0.35 + 0.55) * (isDark ? 0.72 : 0.32);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.hue}, ${alpha})`;
        ctx.fill();
      }
      rafId = requestAnimationFrame(render);
    };

    window.addEventListener('resize', onResize, { passive: true });
    render();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [mounted, animatedBg]);

  const showMotion = mounted && animatedBg;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none"
    >
      {/* Moving aurora light blobs styled via pure CSS dark: classes (SSR-safe) */}
      <div
        className={`absolute -top-40 -left-32 h-[36rem] w-[36rem] rounded-full blur-[120px] bg-purple-400/20 dark:bg-purple-600/25${
          showMotion ? ' animate-aurora-slow' : ''
        }`}
      />
      <div
        className={`absolute top-1/4 -right-40 h-[34rem] w-[34rem] rounded-full blur-[130px] bg-cyan-300/30 dark:bg-cyan-500/20${
          showMotion ? ' animate-aurora-reverse' : ''
        }`}
      />
      <div
        className={`absolute -bottom-44 left-1/3 h-[38rem] w-[38rem] rounded-full blur-[140px] bg-blue-300/25 dark:bg-blue-600/20${
          showMotion ? ' animate-aurora-slow' : ''
        }`}
      />

      {/* Subtle nebula grid vignette */}
      <div
        className="absolute inset-0 opacity-[0.04] dark:opacity-[0.07]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(167,139,250,0.9) 1px, transparent 0)',
          backgroundSize: '42px 42px',
        }}
      />

      {/* Canvas mounts strictly client-side after hydration */}
      {showMotion && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
        />
      )}
    </div>
  );
}
