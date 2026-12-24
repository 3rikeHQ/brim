"use client";

import { useRef } from "react";
import { Mark } from "../ui";
import { Names } from "./Rim";
import { useCanvas } from "./Water";

const YELLOW = "255, 200, 58";

/** Threads from every wallet, drawn together into one. Not on a page yet: kept for later.
    It fills a `.stage`, as Rim does. */
export function Threads() {
  const names = useRef<HTMLDivElement>(null);
  const canvas = useCanvas((ctx, w, h, t) => {
    const row = names.current;
    if (!row) return;
    const from = ([...row.children] as HTMLElement[])
      .filter((el) => el.offsetWidth)
      .map((el) => el.offsetLeft + el.offsetWidth / 2);
    const bottom = row.offsetTop;
    const top = 76;
    const tall = bottom - top;
    const per = 7;
    const all = from.length * per;
    let arrived = 0;

    from.forEach((start, wallet) => {
      for (let s = 0; s < per; s++) {
        const k = wallet * per + s;
        const x0 = start + (s - (per - 1) / 2) * (w < 700 ? 5 : 8);
        const x3 = w / 2 + (k - (all - 1) / 2) * 0.55;
        const sway = 9 * Math.sin(t * 0.35 + k * 0.33);
        const x1 = x0 + sway;
        const x2 = x3 + sway * 0.4;
        const y1 = bottom - tall * 0.52;
        const y2 = top + tall * 0.42;
        ctx.beginPath();
        ctx.moveTo(x0, bottom);
        ctx.bezierCurveTo(x1, y1, x2, y2, x3, top);
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(247, 247, 245, 0.17)";
        ctx.stroke();
        if (s !== 3) continue;

        // One light at a time climbs from each wallet.
        const head = ((t * 0.16 + ((wallet * 3) % from.length) / from.length) % 1) * 1.25;
        if (head > 1) arrived = Math.max(arrived, 1 - (head - 1) * 4);
        const point = (q: number) => {
          const p = 1 - q;
          return [
            p ** 3 * x0 + 3 * p * p * q * x1 + 3 * p * q * q * x2 + q ** 3 * x3,
            p ** 3 * bottom + 3 * p * p * q * y1 + 3 * p * q * q * y2 + q ** 3 * top,
          ] as const;
        };
        ctx.lineWidth = 1.8;
        for (let step = 0; step < 18; step++) {
          const a = head - 0.24 * (1 - step / 18);
          if (a < 0 || a > 1) continue;
          ctx.beginPath();
          ctx.moveTo(...point(a));
          ctx.lineTo(...point(Math.min(1, a + 0.24 / 17)));
          ctx.strokeStyle = `rgba(${YELLOW}, ${(step / 18) ** 1.6})`;
          ctx.stroke();
        }
      }
    });
    ctx.beginPath();
    ctx.arc(w / 2, 47, 30 + 16 * (1 - arrived), 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = `rgba(${YELLOW}, ${0.55 * arrived})`;
    ctx.stroke();
  });
  return (
    <div className="stage" aria-hidden="true">
      <canvas ref={canvas} />
      <div className="join">
        <Mark />
      </div>
      <div className="threads" ref={names}>
        <Names />
      </div>
    </div>
  );
}
