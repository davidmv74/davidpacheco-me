"use client";

import { useEffect, useRef } from "react";

type Star = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseAlpha: number;
  phase: number;
  twinkleSpeed: number;
  cyan: boolean;
};

const POINTER_RADIUS = 132;
const LINK_RADIUS = 96;
const MAX_STARS = 140;
const SMALL_SCREEN_STARS = 80;

/**
 * A quiet starfield for the home hero. Stars drift almost imperceptibly;
 * those near the pointer brighten and link up into faint constellations.
 * Pointer-events are disabled — interaction is ambient, via window events.
 * With prefers-reduced-motion the field is drawn once, statically.
 */
export default function Starfield() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let stars: Star[] = [];
    let width = 0;
    let height = 0;
    let raf = 0;
    let running = false;
    let lastTime = 0;
    const pointer = { x: -9999, y: -9999, active: false };
    let rect: DOMRect | null = null;

    const seedStars = () => {
      const areaCount = Math.round((width * height) / 8500);
      const cap = width < 640 ? SMALL_SCREEN_STARS : MAX_STARS;
      const count = Math.max(42, Math.min(cap, areaCount));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.028,
        vy: (Math.random() - 0.5) * 0.028,
        radius: 0.4 + Math.random() * 1.1,
        baseAlpha: 0.22 + Math.random() * 0.62,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.00022 + Math.random() * 0.0005,
        cyan: Math.random() < 0.14,
      }));
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rect = canvas.getBoundingClientRect();
      seedStars();
      if (reducedMotion) drawStatic();
    };

    const drawField = (time: number, animate: boolean) => {
      ctx.clearRect(0, 0, width, height);

      // Stars close to the pointer, for constellation links.
      const near: Star[] = [];
      if (pointer.active && animate) {
        for (const star of stars) {
          const dx = star.x - pointer.x;
          const dy = star.y - pointer.y;
          if (dx * dx + dy * dy < POINTER_RADIUS * POINTER_RADIUS) {
            near.push(star);
          }
        }
      }

      if (near.length > 1) {
        ctx.lineWidth = 0.6;
        for (let i = 0; i < near.length; i++) {
          for (let j = i + 1; j < near.length; j++) {
            const a = near[i];
            const b = near[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const dist = Math.hypot(dx, dy);
            if (dist < LINK_RADIUS) {
              const alpha = (1 - dist / LINK_RADIUS) * 0.16;
              ctx.strokeStyle = `rgba(103, 232, 249, ${alpha.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          }
        }
      }

      if (near.length > 0) {
        ctx.lineWidth = 0.6;
        for (const star of near) {
          const dist = Math.hypot(star.x - pointer.x, star.y - pointer.y);
          const alpha = (1 - dist / POINTER_RADIUS) * 0.3;
          ctx.strokeStyle = `rgba(103, 232, 249, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(pointer.x, pointer.y);
          ctx.lineTo(star.x, star.y);
          ctx.stroke();
        }
      }

      for (const star of stars) {
        let alpha = star.baseAlpha;
        if (animate) {
          alpha *=
            0.78 + 0.22 * Math.sin(time * star.twinkleSpeed + star.phase);
          if (pointer.active) {
            const dist = Math.hypot(star.x - pointer.x, star.y - pointer.y);
            if (dist < POINTER_RADIUS) {
              alpha = Math.min(1, alpha + (1 - dist / POINTER_RADIUS) * 0.55);
            }
          }
        }
        ctx.fillStyle = star.cyan
          ? `rgba(103, 232, 249, ${alpha.toFixed(3)})`
          : `rgba(230, 237, 247, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawStatic = () => drawField(0, false);

    const tick = (time: number) => {
      if (!running) return;
      const dt = Math.min((time - lastTime) / 16.67, 3) || 1;
      lastTime = time;
      for (const star of stars) {
        star.x += star.vx * dt;
        star.y += star.vy * dt;
        if (star.x < -2) star.x = width + 2;
        if (star.x > width + 2) star.x = -2;
        if (star.y < -2) star.y = height + 2;
        if (star.y > height + 2) star.y = -2;
      }
      drawField(time, true);
      raf = requestAnimationFrame(tick);
    };

    const start = () => {
      if (running || reducedMotion) return;
      running = true;
      lastTime = performance.now();
      raf = requestAnimationFrame(tick);
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!rect) rect = canvas.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.active =
        pointer.x >= -POINTER_RADIUS &&
        pointer.x <= width + POINTER_RADIUS &&
        pointer.y >= -POINTER_RADIUS &&
        pointer.y <= height + POINTER_RADIUS;
    };

    const onPointerLeave = () => {
      pointer.active = false;
      pointer.x = -9999;
      pointer.y = -9999;
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };

    const onScroll = () => {
      rect = canvas.getBoundingClientRect();
    };

    resize();

    const observer = new ResizeObserver(resize);
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    if (!reducedMotion) {
      window.addEventListener("pointermove", onPointerMove, {
        passive: true,
      });
      document.documentElement.addEventListener(
        "pointerleave",
        onPointerLeave,
      );
      document.addEventListener("visibilitychange", onVisibility);
      window.addEventListener("scroll", onScroll, { passive: true });
      start();
    }

    return () => {
      stop();
      observer.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener(
        "pointerleave",
        onPointerLeave,
      );
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{
        maskImage:
          "radial-gradient(ellipse 92% 88% at 50% 42%, black 52%, transparent 100%)",
        WebkitMaskImage:
          "radial-gradient(ellipse 92% 88% at 50% 42%, black 52%, transparent 100%)",
      }}
    />
  );
}
