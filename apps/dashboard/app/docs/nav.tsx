"use client";

import { useEffect, useRef, useState } from "react";
import { Slide } from "../ui";
import { Find } from "./find";

type Groups = readonly (readonly [string, readonly (readonly [string, string])[]])[];

/** The menu at the side, or folded into a bar on a phone. It marks the section you are in. */
export function DocsNav({ groups }: { groups: Groups }) {
  const [current, setCurrent] = useState(groups[0]![1][0]![0]);
  const [open, setOpen] = useState(false);
  const side = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ids = groups.flatMap(([, sections]) => sections.map(([id]) => id));
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setCurrent(entry.target.id);
      },
      { rootMargin: "-18% 0px -72% 0px" },
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) seen.observe(el);
    }
    // The last section is too short to reach the top of the screen.
    const onScroll = () => {
      const left = document.documentElement.scrollHeight - innerHeight - scrollY;
      if (left < 4) setCurrent(ids.at(-1)!);
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      seen.disconnect();
      removeEventListener("scroll", onScroll);
    };
  }, [groups]);

  useEffect(() => {
    if (!open) return;
    const onPress = (event: PointerEvent) =>
      side.current!.contains(event.target as Node) || setOpen(false);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    addEventListener("pointerdown", onPress);
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("pointerdown", onPress);
      removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="docs-side" ref={side}>
      <button
        className="docs-here"
        aria-expanded={open}
        aria-controls="docs-menu"
        onClick={() => setOpen(!open)}
      >
        {groups.flatMap(([, sections]) => sections).find(([id]) => id === current)![1]}
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="m4 6.5 4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
      <Find />
      <Slide
        as="nav"
        id="docs-menu"
        className={open ? "docs-nav open" : "docs-nav"}
        aria-label="On this page"
      >
        {groups.map(([name, sections]) => (
          <div key={name}>
            <p>{name}</p>
            {sections.map(([id, label]) => (
              <a
                key={id}
                href={`#${id}`}
                aria-current={current === id ? "true" : undefined}
                onClick={() => setOpen(false)}
              >
                {label}
              </a>
            ))}
          </div>
        ))}
      </Slide>
    </div>
  );
}
