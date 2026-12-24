"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/** True once the element has come into view, and from then on. */
export function useSeen<T extends Element>(
  margin = "0px 0px -22% 0px",
): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const watch = new IntersectionObserver(([entry]) => entry?.isIntersecting && setSeen(true), {
      rootMargin: margin,
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [seen, margin]);
  return [ref, seen];
}

/**
 * Calls back on scroll with how far the element has travelled, from 0 when its top reaches
 * `from` to 1 when its bottom reaches `to`. Both are shares of the screen height, from the top.
 */
export function useTravel<T extends HTMLElement>(
  onMove: (progress: number, el: T) => void,
  from = 0.85,
  to = 0.55,
) {
  const ref = useRef<T>(null);
  const callback = useRef(onMove);
  useEffect(() => {
    callback.current = onMove;
  });
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      const length = box.height + (from - to) * innerHeight;
      const progress = (from * innerHeight - box.top) / length;
      callback.current(Math.min(1, Math.max(0, progress)), el);
    };
    const queue = () => {
      frame ||= requestAnimationFrame(measure);
    };
    measure();
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", queue);
      removeEventListener("resize", queue);
    };
  }, [from, to]);
  return ref;
}

export const prefersStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
