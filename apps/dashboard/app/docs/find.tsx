"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Slide } from "../ui";

type Entry = { el: HTMLElement; id: string; section: string; text: string; rank: number };

/** Everything there is to find, read from the page when the search opens. */
const collect = (): Entry[] =>
  [...document.querySelectorAll<HTMLElement>(".docs-section")].flatMap((section) =>
    [...section.querySelectorAll<HTMLElement>("h2, h3, p, li, .terms > div, pre")].map((el) => ({
      el,
      id: section.id,
      section: section.querySelector("h2")!.textContent,
      text: el.innerText.replace(/\s+/g, " ").trim(),
      rank: ["h2", "h3", "*"].findIndex((kind) => el.matches(kind)),
    })),
  );

const wordsOf = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

function search(entries: Entry[], query: string) {
  const words = wordsOf(query);
  if (!words.length) return entries.filter((entry) => entry.rank === 0);
  return entries
    .filter(({ section, text }) => {
      const own = text.toLowerCase();
      const all = `${section.toLowerCase()} ${own}`;
      return words.every((word) => all.includes(word)) && words.some((word) => own.includes(word));
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 8);
}

/** The part of the text around the first match, with the matches marked. */
function excerpt(text: string, query: string): ReactNode {
  const words = wordsOf(query);
  if (!words.length) return text;
  const lower = text.toLowerCase();
  const first = Math.min(...words.map((word) => lower.indexOf(word)).filter((at) => at >= 0));
  const start = first > 50 ? text.lastIndexOf(" ", first - 30) + 1 : 0;
  const end = text.length > start + 150 ? text.lastIndexOf(" ", start + 150) : text.length;
  const part = `${start ? "… " : ""}${text.slice(start, end)}${end < text.length ? " …" : ""}`;
  const any = new RegExp(`(${words.map((w) => w.replace(/[^\w\s]/g, "\\$&")).join("|")})`, "gi");
  return part.split(any).map((piece, i) => (i % 2 ? <mark key={i}>{piece}</mark> : piece));
}

const never = () => () => {};

export function Find() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const mac = useSyncExternalStore(
    never,
    () => /Mac|iP/.test(navigator.platform),
    () => true,
  );
  const found = search(entries, query);

  const open = () => {
    if (dialog.current!.open) return;
    setEntries(collect());
    setQuery("");
    setAt(0);
    dialog.current!.showModal();
  };
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const typing = (event.target as Element).closest?.("input, textarea, select");
      const asked =
        ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") ||
        (event.key === "/" && !typing);
      if (!asked) return;
      event.preventDefault();
      open();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const go = (entry: Entry | undefined) => {
    if (!entry) return;
    dialog.current!.close();
    history.replaceState(null, "", `#${entry.id}`);
    const { el } = entry;
    if (entry.rank === 0) el.parentElement!.scrollIntoView();
    else el.scrollIntoView({ block: "center" });
    el.animate(
      { backgroundColor: ["rgb(255 200 58 / 0.3)", "rgb(255 200 58 / 0)"] },
      { duration: 2400, easing: "ease-in" },
    );
  };
  const onKeys = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && found.length) {
      event.preventDefault();
      const next = (at + step + found.length) % found.length;
      setAt(next);
      document.getElementById(`found-${next}`)?.scrollIntoView({ block: "nearest" });
    }
    if (event.key === "Enter") {
      event.preventDefault();
      go(found[at]);
    }
  };

  return (
    <>
      <button className="find-open" onClick={open} aria-label="Search the docs">
        <Glass />
        <span>Search</span>
        <kbd aria-hidden="true">{mac ? "⌘ K" : "Ctrl K"}</kbd>
      </button>
      <dialog
        ref={dialog}
        className="dialog find"
        aria-label="Search the docs"
        onMouseDown={(event) => event.target === dialog.current && dialog.current.close()}
      >
        <div className="find-ask">
          <Glass />
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setAt(0);
            }}
            onKeyDown={onKeys}
            placeholder="Search the docs"
            role="combobox"
            aria-expanded={found.length > 0}
            aria-controls="found"
            aria-activedescendant={found.length ? `found-${at}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
          />
          <button className="btn quiet small" onClick={() => dialog.current!.close()}>
            Close
          </button>
        </div>
        {found.length > 0 ? (
          <Slide className="find-list" id="found" role="listbox" aria-label="Results">
            {found.map((entry, i) => (
              <div
                key={i}
                id={`found-${i}`}
                role="option"
                aria-selected={i === at}
                onPointerMove={() => i !== at && setAt(i)}
                onClick={() => go(entry)}
              >
                {entry.rank > 0 && <small>{entry.section}</small>}
                <span>{excerpt(entry.text, query)}</span>
              </div>
            ))}
          </Slide>
        ) : (
          <p className="find-none">Nothing about &ldquo;{query.trim()}&rdquo; in these docs.</p>
        )}
      </dialog>
    </>
  );
}

const Glass = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <circle cx="7" cy="7" r="4.6" />
    <path d="m10.5 10.5 3.2 3.2" strokeLinecap="round" />
  </svg>
);
