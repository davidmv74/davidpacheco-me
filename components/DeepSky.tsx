"use client";

import { useEffect, useRef } from "react";

/**
 * A photographic night sky behind the home page: a soft band of nebula
 * across the field, a few thousand stars of different colours and sizes
 * (denser along the band, as in a real galaxy), and a handful of bright
 * stars with fine diffraction spikes. The sky is drawn once to an offscreen
 * layer; only a small set of stars twinkle on top. It pauses off-screen and
 * when the tab is hidden, and stays still under prefers-reduced-motion.
 */

type Twinkler = {
  x: number;
  y: number;
  r: number;
  color: string;
  phase: number;
  speed: number;
};

// Seeded random so the sky is the same on every visit.
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const STAR_COLORS = [
  "#cfe3ff",
  "#e8f0ff",
  "#ffffff",
  "#fff4e0",
  "#ffe2bd",
  "#bfe9ff",
];

export default function DeepSky() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let layer: HTMLCanvasElement | null = null;
    let twinklers: Twinkler[] = [];
    let width = 0;
    let height = 0;
    let dpr = 1;
    let frame = 0;
    let visible = true;
    let last = 0;

    function paint() {
      const rect = canvas!.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.round(width * dpr);
      canvas!.height = Math.round(height * dpr);

      layer = document.createElement("canvas");
      layer.width = canvas!.width;
      layer.height = canvas!.height;
      const g = layer.getContext("2d")!;
      g.scale(dpr, dpr);
      const rand = rng(20261220);

      // The galactic band runs from lower left to upper right.
      const bandAngle = -0.42;
      const cx = width * 0.55;
      const cy = height * 0.55;
      const cos = Math.cos(bandAngle);
      const sin = Math.sin(bandAngle);
      const distToBand = (x: number, y: number) =>
        Math.abs(-(x - cx) * sin + (y - cy) * cos);
      const bandWidth = Math.max(140, Math.min(width, height) * 0.22);

      // Nebula: many soft clouds along the band, teal and deep blue, with a
      // little warm dust near the core for a filmic midnight-and-tangerine contrast.
      g.globalCompositeOperation = "lighter";
      const length = Math.hypot(width, height);
      for (let i = 0; i < 70; i++) {
        const t = (rand() - 0.5) * length;
        const off = (rand() - 0.5) * bandWidth * 1.4;
        const x = cx + t * cos - off * sin;
        const y = cy + t * sin + off * cos;
        const r = bandWidth * (0.5 + rand() * 1.3);
        const warm = Math.abs(t) < length * 0.12 && rand() < 0.35;
        const hue = warm
          ? "255, 150, 80"
          : rand() < 0.55
            ? "34, 180, 210"
            : "60, 90, 190";
        const a = warm ? 0.025 : 0.018 + rand() * 0.022;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, `rgba(${hue}, ${a})`);
        grad.addColorStop(1, `rgba(${hue}, 0)`);
        g.fillStyle = grad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }

      // Dark dust lanes cut through the band.
      g.globalCompositeOperation = "source-over";
      for (let i = 0; i < 26; i++) {
        const t = (rand() - 0.5) * length * 0.8;
        const off = (rand() - 0.5) * bandWidth * 0.5;
        const x = cx + t * cos - off * sin;
        const y = cy + t * sin + off * cos;
        const r = bandWidth * (0.15 + rand() * 0.35);
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, "rgba(3, 5, 10, 0.32)");
        grad.addColorStop(1, "rgba(3, 5, 10, 0)");
        g.fillStyle = grad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }

      // Stars: most are faint, a few are bright; three in four crowd the band.
      g.globalCompositeOperation = "lighter";
      const count = Math.round((width * height) / 520);
      twinklers = [];
      for (let i = 0; i < count; i++) {
        let x = rand() * width;
        let y = rand() * height;
        if (rand() < 0.6) {
          const t = (rand() - 0.5) * length;
          const off = (rand() + rand() + rand() - 1.5) * bandWidth * 0.9;
          x = cx + t * cos - off * sin;
          y = cy + t * sin + off * cos;
          if (x < 0 || x > width || y < 0 || y > height) continue;
        }
        const m = Math.pow(rand(), 5);
        const r = 0.25 + m * 1.5;
        const near = 1 - Math.min(1, distToBand(x, y) / (bandWidth * 2));
        const alpha = 0.18 + m * 0.7 + near * 0.12;
        const color = STAR_COLORS[Math.floor(rand() * STAR_COLORS.length)];
        g.globalAlpha = Math.min(1, alpha);
        g.fillStyle = color;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
        if (r > 0.9) {
          const halo = g.createRadialGradient(x, y, 0, x, y, r * 5);
          halo.addColorStop(0, "rgba(200, 230, 255, 0.18)");
          halo.addColorStop(1, "rgba(200, 230, 255, 0)");
          g.globalAlpha = 1;
          g.fillStyle = halo;
          g.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
        }
        if (!reduced && r > 0.55 && rand() < 0.12 && twinklers.length < 160) {
          twinklers.push({
            x,
            y,
            r: r + 0.2,
            color,
            phase: rand() * Math.PI * 2,
            speed: 0.6 + rand() * 1.4,
          });
        }
      }

      // A few bright stars with telescope diffraction spikes.
      const brights = Math.max(4, Math.round((width * height) / 160000));
      for (let i = 0; i < brights; i++) {
        const x = rand() * width;
        const y = rand() * height;
        spiked(
          g,
          x,
          y,
          1.4 + rand() * 1.2,
          18 + rand() * 30,
          STAR_COLORS[Math.floor(rand() * 3)],
        );
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
      draw(0);
    }

    function draw(time: number) {
      if (!layer) return;
      ctx!.setTransform(1, 0, 0, 1, 0, 0);
      ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
      ctx!.drawImage(layer, 0, 0);
      if (!twinklers.length) return;
      ctx!.scale(dpr, dpr);
      ctx!.globalCompositeOperation = "lighter";
      for (const s of twinklers) {
        const a = 0.5 + 0.5 * Math.sin((time / 1000) * s.speed + s.phase);
        ctx!.globalAlpha = a * 0.55;
        ctx!.fillStyle = s.color;
        ctx!.beginPath();
        ctx!.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;
      ctx!.globalCompositeOperation = "source-over";
    }

    function loop(time: number) {
      frame = requestAnimationFrame(loop);
      if (!visible || document.hidden) return;
      if (time - last < 1000 / 30) return; // twinkling needs no more than 30fps
      last = time;
      draw(time);
    }

    paint();
    const resize = new ResizeObserver(() => paint());
    resize.observe(canvas);
    const seen = new IntersectionObserver(
      ([e]) => (visible = e.isIntersecting),
    );
    seen.observe(canvas);
    if (!reduced) frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{
        maskImage:
          "linear-gradient(to bottom, black 0%, black 82%, transparent 100%)",
      }}
    />
  );
}

/** A bright star with a soft bloom and four fine diffraction spikes. */
function spiked(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  spike: number,
  color: string,
) {
  g.globalAlpha = 1;
  const bloom = g.createRadialGradient(x, y, 0, x, y, r * 9);
  bloom.addColorStop(0, "rgba(210, 235, 255, 0.35)");
  bloom.addColorStop(0.25, "rgba(140, 210, 240, 0.08)");
  bloom.addColorStop(1, "rgba(140, 210, 240, 0)");
  g.fillStyle = bloom;
  g.fillRect(x - r * 9, y - r * 9, r * 18, r * 18);
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
  ]) {
    const grad = g.createLinearGradient(
      x - dx * spike,
      y - dy * spike,
      x + dx * spike,
      y + dy * spike,
    );
    grad.addColorStop(0, "rgba(220, 240, 255, 0)");
    grad.addColorStop(0.5, "rgba(220, 240, 255, 0.55)");
    grad.addColorStop(1, "rgba(220, 240, 255, 0)");
    g.strokeStyle = grad;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(x - dx * spike, y - dy * spike);
    g.lineTo(x + dx * spike, y + dy * spike);
    g.stroke();
  }
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}
