"use client";

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { BRAND } from "./brand";

/** A lowercase b whose bowl is a cup, filled. */
export function Mark() {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M9.3 18.6h16a8 8 0 0 1-16 0Z" fill="var(--accent)" />
      <path
        d="M7.5 3.5v15.3a9.8 9.8 0 1 0 9.8-9.8c-2.6 0-4.9 1-6.6 2.6"
        stroke="currentColor"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Wordmark() {
  return (
    <Link className="wordmark" href="/" aria-label={`${BRAND}, home`}>
      <Mark />
      <span>{BRAND}</span>
    </Link>
  );
}

export function Arrow() {
  return (
    <svg className="arrow" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M2.5 8h10.5M9 3.5 13.5 8 9 12.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A tick that draws itself. */
export function Check() {
  return (
    <svg className="check" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.5 8.4 6.6 11.4 12.6 4.9" pathLength={1} />
    </svg>
  );
}

export function TopBar({ children, solid = true }: { children: ReactNode; solid?: boolean }) {
  return (
    <header className={solid ? "top solid" : "top"}>
      <Wordmark />
      <nav className="top-links" aria-label="Main">
        {children}
      </nav>
    </header>
  );
}

export function Loading({ children }: { children: ReactNode }) {
  return (
    <div className="late grid justify-items-center gap-6 py-[18svh] text-muted" role="status">
      <span className="filling" />
      <p>{children}</p>
    </div>
  );
}

export function Problem({ text, onClose }: { text: string; onClose?: () => void }) {
  if (!text) return null;
  return (
    <div className="problem" role="alert">
      <svg className="mt-px size-5 text-refuse" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="8.25" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="M10 5.8v5.1M10 13.9v.2"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <p>{text}</p>
      {onClose && (
        <button className="icon-btn -my-1.5 -mr-2" onClick={onClose} aria-label="Dismiss">
          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </button>
      )}
    </div>
  );
}

/** Goes round a set of choices. A mark slides to the one that is pressed or current. */
export function Slide({
  as = "div",
  ...props
}: { as?: "div" | "nav" } & HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current!;
    const place = () => {
      const on = box.querySelector<HTMLElement>(
        '[aria-pressed="true"], [aria-selected="true"], [aria-current]',
      );
      if (!on) return;
      box.style.setProperty("--x", `${on.offsetLeft}px`);
      box.style.setProperty("--y", `${on.offsetTop}px`);
      box.style.setProperty("--w", `${on.offsetWidth}px`);
      box.style.setProperty("--h", `${on.offsetHeight}px`);
    };
    place();
    // It only slides once it has a place to slide from.
    const frame = requestAnimationFrame(() => (box.dataset.slides = ""));
    const watch = new ResizeObserver(place);
    watch.observe(box);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  });
  const Tag = as as "div";
  return <Tag ref={ref} {...props} />;
}

/** What a tab shows. It slides in from the side its tab is on. */
export function Turn({ at, children }: { at: number; children: ReactNode }) {
  const [last, setLast] = useState({ at, side: 0 });
  if (last.at !== at) setLast({ at, side: Math.sign(at - last.at) });
  return (
    <div className="turn" key={at} style={{ "--side": last.side } as CSSProperties}>
      {children}
    </div>
  );
}

/** Copies text and says so. When the browser refuses, the text is still there to select. */
export function useCopy() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  }, []);
  return { copied, copy };
}

export function CopyIcon({ text, label }: { text: string; label: string }) {
  const { copied, copy } = useCopy();
  return (
    <button
      type="button"
      className="icon-btn"
      onClick={() => void copy(text)}
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : label}
    >
      {copied ? (
        <Check />
      ) : (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
          <rect x="5.5" y="5.5" width="8" height="8" rx="1.8" />
          <path d="M10.5 3.2H4.6a1.4 1.4 0 0 0-1.4 1.4v5.9" strokeLinecap="round" />
        </svg>
      )}
    </button>
  );
}

/** A value to copy, such as an ID or a DNS record. */
export function Readout({ text, label }: { text: string; label: string }) {
  return (
    <div className="readout">
      <code>{text}</code>
      <CopyIcon text={text} label={label} />
    </div>
  );
}

/** Fills with yellow from 0 to 1. Its size follows the font size. */
export function Cup({ level, className = "" }: { level: number; className?: string }) {
  return (
    <span
      className={`cup ${className}`}
      style={{ "--cup": level } as CSSProperties}
      aria-hidden="true"
    />
  );
}

const TOKEN =
  /((?<!:)\/\/[^\n]*|#[^\n]*(?=\n|$)|\{\/\*[\s\S]*?\*\/\})|("[^"\n]*"|`[^`]*`)|\b(import|from|const|await|async|function|return|export|if|new|type|curl)\b/g;

/** Colours comments, strings and keywords. Enough for short samples, and no library. */
function paint(source: string): ReactNode[] {
  const out: ReactNode[] = [];
  let end = 0;
  for (const match of source.matchAll(TOKEN)) {
    const [text, comment, string] = match;
    // "#0a7d55" and "/#/" are not comments: a shell comment starts its line.
    const at = match.index;
    if (text.startsWith("#") && at > 0 && source[at - 1] !== "\n") continue;
    out.push(source.slice(end, at));
    out.push(
      <span key={at} className={comment ? "c" : string ? "s" : "k"}>
        {text}
      </span>,
    );
    end = at + text.length;
  }
  out.push(source.slice(end));
  return out;
}

export function Code({ children, label = "Copy code" }: { children: string; label?: string }) {
  return (
    <div className="code">
      <pre tabIndex={0}>
        <code>{paint(children)}</code>
      </pre>
      <CopyIcon text={children} label={label} />
    </div>
  );
}

const ToastContext = createContext<(text: string) => void>(() => {});
/** Says that something happened, over the page, for a few seconds. */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const say = useCallback((text: string) => setToast({ id: Date.now(), text }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <ToastContext value={say}>
      {children}
      <div role="status">
        {toast && (
          <div className="toast" key={toast.id}>
            <span className="toast-mark">
              <Check />
            </span>
            {toast.text}
          </div>
        )}
      </div>
    </ToastContext>
  );
}

/** A modal built on the browser's own <dialog>, which traps focus and closes on Escape. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => event.target === ref.current && onClose()}
    >
      <div className="grid gap-5 p-6 sm:p-7">
        <h2 id="dialog-title" className="text-2xl">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
