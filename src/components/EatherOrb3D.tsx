'use client';

import { useEffect, useRef } from 'react';

interface EatherOrb3DProps {
  size?: number;
  className?: string;
}

export function EatherOrb3D({ size = 280, className = '' }: EatherOrb3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const radius = size * 0.34;

    // Fibonacci sphere points
    const count = 110;
    const pts: Array<{ x: number; y: number; z: number; hue: string }> = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const theta = golden * i;
      pts.push({
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
        hue: i % 3 === 0 ? '168, 85, 247' : i % 3 === 1 ? '59, 130, 246' : '34, 211, 238',
      });
    }

    let mouseX = 0;
    let mouseY = 0;
    let rotY = 0;
    let rotX = 0.28;
    let raf = 0;

    const onMove = (e: MouseEvent) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 0.45;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 0.35;
    };
    window.addEventListener('mousemove', onMove, { passive: true });

    const render = () => {
      ctx.clearRect(0, 0, size, size);
      rotY += 0.0055;
      const ry = rotY + mouseX;
      const rx = rotX + mouseY * 0.6;

      // Ambient glowing core
      const core = ctx.createRadialGradient(cx, cy, radius * 0.05, cx, cy, radius * 1.48);
      core.addColorStop(0, 'rgba(34, 211, 238, 0.32)');
      core.addColorStop(0.38, 'rgba(139, 92, 246, 0.28)');
      core.addColorStop(0.72, 'rgba(59, 130, 246, 0.12)');
      core.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.48, 0, Math.PI * 2);
      ctx.fill();

      // Tilted glowing orbital ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.32 + mouseX * 0.15);
      ctx.scale(1, 0.32);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.28, 0, Math.PI * 2);
      const ringGrad = ctx.createLinearGradient(-radius * 1.3, 0, radius * 1.3, 0);
      ringGrad.addColorStop(0, 'rgba(168, 85, 247, 0.72)');
      ringGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.85)');
      ringGrad.addColorStop(1, 'rgba(59, 130, 246, 0.45)');
      ctx.strokeStyle = ringGrad;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();

      // Transform points
      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);

      const projected = pts
        .map((p) => {
          const x1 = p.x * cosY - p.z * sinY;
          const z1 = p.z * cosY + p.x * sinY;
          const y2 = p.y * cosX - z1 * sinX;
          const z2 = z1 * cosX + p.y * sinX;
          const scale = 2.8 / (2.8 - z2);
          return {
            sx: cx + x1 * radius * scale,
            sy: cy + y2 * radius * scale,
            z: z2,
            scale,
            hue: p.hue,
          };
        })
        .sort((a, b) => a.z - b.z);

      // Constellation connecting arcs
      ctx.lineWidth = 0.7;
      for (let i = 0; i < projected.length; i += 2) {
        for (let j = i + 1; j < projected.length; j += 3) {
          const a = projected[i];
          const b = projected[j];
          const d = Math.hypot(a.sx - b.sx, a.sy - b.sy);
          if (d < size * 0.16 && a.z > -0.2 && b.z > -0.2) {
            const op = (1 - d / (size * 0.16)) * 0.25;
            ctx.strokeStyle = `rgba(96, 165, 250, ${op})`;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
          }
        }
      }

      // Draw glowing nodes
      for (const p of projected) {
        const depth = (p.z + 1) / 2;
        const alpha = 0.22 + depth * 0.78;
        const r = (1.1 + depth * 2.1) * (size / 280);
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.hue}, ${alpha})`;
        ctx.fill();
      }

      raf = requestAnimationFrame(render);
    };

    render();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMove);
    };
  }, [size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={`pointer-events-none select-none ${className}`}
      aria-label="EATHER AI 3D Neural Orb"
    />
  );
}

