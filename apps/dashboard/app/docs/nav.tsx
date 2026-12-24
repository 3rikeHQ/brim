"use client";

import { useEffect, useState } from "react";
import { Slide } from "../ui";

/** The menu at the side. It marks the section nearest the top of the screen. */
export function DocsNav({ sections }: { sections: readonly (readonly [string, string])[] }) {
  const [current, setCurrent] = useState(sections[0]![0]);
  useEffect(() => {
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setCurrent(entry.target.id);
      },
      { rootMargin: "-18% 0px -72% 0px" },
    );
    for (const [id] of sections) {
      const el = document.getElementById(id);
      if (el) seen.observe(el);
    }
    // The last section is too short to reach the top of the screen.
    const onScroll = () => {
      const left = document.documentElement.scrollHeight - innerHeight - scrollY;
      if (left < 4) setCurrent(sections.at(-1)![0]);
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      seen.disconnect();
      removeEventListener("scroll", onScroll);
    };
  }, [sections]);

  return (
    <Slide as="nav" className="docs-nav" aria-label="On this page">
      {sections.map(([id, label]) => (
        <a key={id} href={`#${id}`} aria-current={current === id ? "true" : undefined}>
          {label}
        </a>
      ))}
    </Slide>
  );
}
