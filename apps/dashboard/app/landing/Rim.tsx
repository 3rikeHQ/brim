"use client";

import { useRef } from "react";
import { useCanvas } from "./Water";

/** The hero: a full cup from just above, with the wallets going slowly round its rim. */
export function Rim() {
  const names = useRef<HTMLDivElement>(null);
  const canvas = useCanvas((ctx, w, h, t) => {
    const narrow = w < 700;
    const rx = narrow ? w * 0.37 : Math.min(w * 0.36, 540);
    const ry = Math.min(rx * (narrow ? 0.42 : 0.235), h * 0.32);
    const cx = w / 2;
    const cy = Math.max(ry + 34, h * 0.4);
    const oval = (share: number, y = cy) => {
      ctx.beginPath();
      ctx.ellipse(cx, y, rx * share, ry * share, 0, 0, Math.PI * 2);
    };

    // The body of the cup, lost in the dark.
    const fade = ctx.createLinearGradient(0, cy, 0, Math.min(h, cy + rx));
    fade.addColorStop(0, "rgba(247, 247, 245, 0.13)");
    fade.addColorStop(0.85, "rgba(247, 247, 245, 0)");
    ctx.beginPath();
    ctx.moveTo(cx - rx, cy);
    ctx.bezierCurveTo(cx - rx, cy + rx * 0.62, cx - rx * 0.55, cy + rx, cx, cy + rx);
    ctx.bezierCurveTo(cx + rx * 0.55, cy + rx, cx + rx, cy + rx * 0.62, cx + rx, cy);
    ctx.fillStyle = fade;
    ctx.fill();

    oval(0.972);
    const light = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
    light.addColorStop(0, "#d99c12");
    light.addColorStop(0.75, "#ffc83a");
    ctx.fillStyle = light;
    ctx.fill();
    ctx.lineWidth = 1;
    for (let n = 0; n < 5; n++) {
      const spread = (n / 5 + t * 0.035) % 1;
      oval(0.06 + spread * 0.9);
      ctx.strokeStyle = `rgba(10, 10, 10, ${0.2 * Math.sin(Math.PI * spread)})`;
      ctx.stroke();
    }
    oval(1);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(247, 247, 245, 0.85)";
    ctx.stroke();

    const shown = [...(names.current?.children ?? [])].filter(
      (el) => (el as HTMLElement).offsetWidth,
    ) as HTMLElement[];
    shown.forEach((el, i) => {
      const angle = t * 0.09 + (i / shown.length) * Math.PI * 2;
      const near = (Math.sin(angle) + 1) / 2;
      const x = cx + Math.cos(angle) * rx;
      const y = cy + Math.sin(angle) * ry;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${(0.8 + 0.24 * near).toFixed(3)})`;
      el.style.zIndex = String(Math.round(near * 10));
      el.style.color = `color-mix(in srgb, var(--ink) ${Math.round(50 + 50 * near)}%, var(--bg))`;
    });
  });
  return (
    <div className="stage" aria-hidden="true">
      <canvas ref={canvas} />
      <div className="rim" ref={names}>
        <Names />
      </div>
    </div>
  );
}

export const Names = () =>
  ["Rabet", "xBull", "Varial", "WalletConnect", "LOBSTR", "Albedo", "Hana", "Klever"].map(
    (name) => (
      <span className="pill" key={name}>
        {name}
      </span>
    ),
  );
