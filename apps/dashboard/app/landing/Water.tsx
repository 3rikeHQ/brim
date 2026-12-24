"use client";

import { useEffect, useRef } from "react";
import { prefersStill } from "./motion";

/* The page's quiet pictures: the dots behind the popup, and the rings behind the last words.
   Plain canvas, no library. */

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number, seconds: number) => void;

/** Calls `draw` every frame while the canvas is on screen, or just once for reduced motion. */
export function useCanvas(draw: Draw) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(draw);
  const repaint = useRef(() => {});
  useEffect(() => {
    latest.current = draw;
    repaint.current();
  });
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = prefersStill();
    let w = 0;
    let h = 0;
    let frame = 0;
    const paint = (now: number) => {
      ctx.clearRect(0, 0, w, h);
      latest.current(ctx, w, h, still ? 0 : now / 1000);
    };
    const loop = (now: number) => {
      paint(now);
      if (!still) frame = requestAnimationFrame(loop);
    };
    repaint.current = () => {
      if (still) paint(0);
    };
    const resized = new ResizeObserver(() => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint(performance.now());
    });
    resized.observe(canvas);
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry?.isIntersecting) frame = requestAnimationFrame(loop);
    });
    seen.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      seen.disconnect();
    };
  }, []);
  return ref;
}

/** Rings spreading slowly from the middle, like the top of a full cup seen from above. */
export function Rings() {
  const canvas = useCanvas((ctx, w, h, t) => {
    const reach = Math.hypot(w / 2 / 1.9, h / 2);
    const apart = Math.max(26, reach / 17);
    const drift = t * 0.07;
    const passed = Math.floor(drift);
    ctx.lineWidth = 1;
    for (let n = 0; n * apart < reach; n++) {
      const radius = (n + drift - passed) * apart;
      const along = radius / reach;
      const id = n - passed;
      ctx.beginPath();
      for (let step = 0; step <= 120; step++) {
        const angle = (step / 120) * Math.PI * 2;
        const wobble =
          1 +
          0.02 * Math.sin(angle * 3 + id * 0.8 + t * 0.12) +
          0.013 * Math.sin(angle * 5 - id * 0.5 - t * 0.09);
        ctx.lineTo(
          w / 2 + Math.cos(angle) * radius * 1.9 * wobble,
          h / 2 + Math.sin(angle) * radius * wobble,
        );
      }
      ctx.strokeStyle = `rgba(10, 10, 10, ${0.15 * Math.sin(Math.PI * Math.min(1, along) ** 0.7)})`;
      ctx.stroke();
    }
  });
  return <canvas ref={canvas} className="rings" aria-hidden="true" />;
}

/** Fine dots in the popup's colour, thickening towards the bottom. */
export function Halftone({ color }: { color: string }) {
  const canvas = useCanvas((ctx, w, h, t) => {
    const gap = 12;
    const row = gap * 0.866;
    ctx.beginPath();
    for (let r = 0; r * row < h + row; r++) {
      const y = r * row;
      for (let x = r % 2 ? gap / 2 : 0; x < w + gap; x += gap) {
        const swell = 0.05 * Math.sin(x * 0.0075 + t * 0.4) + 0.03 * Math.sin(x * 0.017 - t * 0.6);
        const radius = gap * 0.3 * Math.min(1, Math.max(0, (y / h + swell - 0.2) / 0.8)) ** 1.3;
        if (radius < 0.35) continue;
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, Math.PI * 2);
      }
    }
    ctx.fillStyle = color;
    ctx.fill();
  });
  return <canvas ref={canvas} className="halftone" aria-hidden="true" />;
}
