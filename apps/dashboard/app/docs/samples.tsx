"use client";

import { useRef, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { Code, Slide, Turn } from "../ui";

/* React or plain JavaScript: one choice for the whole page, remembered for the next visit. */
const KEY = "brim-docs-code";
const listeners = new Set<() => void>();
let plain: boolean | undefined;

const read = () => {
  try {
    plain ??= localStorage.getItem(KEY) === "javascript";
  } catch {
    plain = false; // Storage can be blocked. The switch still works for this visit.
  }
  return plain;
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
function choose(next: boolean) {
  plain = next;
  try {
    localStorage.setItem(KEY, next ? "javascript" : "react");
  } catch {
    // Not remembered, then.
  }
  listeners.forEach((listener) => listener());
}

export function Samples({ react, javascript }: { react: string; javascript: string }) {
  const inPlain = useSyncExternalStore(subscribe, read, () => false);
  const box = useRef<HTMLDivElement>(null);
  const pick = (next: boolean) => {
    // Every sample changes, also those above. Keep this one where it was on the screen.
    const top = () => box.current!.getBoundingClientRect().top;
    const before = top();
    flushSync(() => choose(next));
    scrollBy({ top: top() - before, behavior: "instant" });
  };
  return (
    <div className="samples" ref={box}>
      <Slide className="seg" role="group" aria-label="Show code for">
        <button aria-pressed={!inPlain} onClick={() => pick(false)}>
          React
        </button>
        <button aria-pressed={inPlain} onClick={() => pick(true)}>
          JavaScript
        </button>
      </Slide>
      <Turn at={inPlain ? 1 : 0}>
        <Code>{inPlain ? javascript : react}</Code>
      </Turn>
    </div>
  );
}
