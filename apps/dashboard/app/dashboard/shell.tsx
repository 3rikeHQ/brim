"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { auth, RequestError } from "../api";
import { DOCS } from "../brand";
import { Dialog, Problem, ToastProvider, TopBar, Wordmark } from "../ui";
import { SignIn } from "./sign-in";
import { THEME_COOKIE, THEMES, type Theme } from "./theme";
import { useZone } from "./time";

type Session = { email: string; expire: () => void; signOut: () => Promise<void> };
const SessionContext = createContext<Session>({
  email: "",
  expire: () => {},
  signOut: async () => {},
});
export const useSession = () => useContext(SessionContext);

/** Everything under /dashboard: the bar, the toasts, and the door. */
export function Shell({
  email,
  problem,
  google,
  theme: saved,
  children,
}: {
  theme: Theme;
  email?: string;
  problem?: string;
  google?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const path = usePathname();
  const [theme, setTheme] = useState(saved);
  const pick = (next: Theme) => {
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    setTheme(next);
  };

  // Asking from the browser is what keeps the session cookie renewed. Coming back to the
  // tab also renders the page again, so it is not left showing old data.
  useEffect(() => {
    const renew = () => void auth("get-session").catch(() => {});
    const again = () => {
      renew();
      router.refresh();
    };
    renew();
    addEventListener("focus", again);
    return () => removeEventListener("focus", again);
  }, [router]);

  const session = useMemo(
    () =>
      email
        ? {
            email,
            // Renders again, and finds nobody signed in.
            expire: () => router.refresh(),
            signOut: async () => {
              await auth("sign-out", "POST", {});
              router.refresh();
            },
          }
        : null,
    [email, router],
  );

  const body = (
    <>
      {problem && (
        <div className="mb-8 grid justify-items-start gap-3">
          <Problem text={problem} />
          <button className="btn plain small" onClick={() => router.refresh()}>
            Try again
          </button>
        </div>
      )}
      {session ? (
        <SessionContext value={session}>{children}</SessionContext>
      ) : (
        !problem && <SignIn google={google} onDone={() => router.refresh()} />
      )}
    </>
  );

  return (
    <ToastProvider>
      <div className="dash" data-theme={theme}>
        {session ? (
          <div className="dash-grid">
            <SideBar email={session.email} path={path} theme={theme} onTheme={pick} />
            <main className="dash-main">{body}</main>
          </div>
        ) : (
          <>
            <TopBar>
              <a href={DOCS}>Docs</a>
            </TopBar>
            <main className="frame">{body}</main>
          </>
        )}
      </div>
    </ToastProvider>
  );
}

const PROJECT_PAGES = [
  ["", "Get started"],
  ["/analytics", "Analytics"],
  ["/logs", "SDK logs"],
  ["/keys", "Secret keys"],
  ["/activity", "Activity"],
  ["/settings", "Settings"],
] as const;

/** Where you can go. Inside a project, its pages are listed too. */
function SideBar({
  email,
  path,
  theme,
  onTheme,
}: {
  email: string;
  path: string;
  theme: Theme;
  onTheme: (theme: Theme) => void;
}) {
  const project = /^\/dashboard\/projects\/[^/]+/.exec(path)?.[0];
  const link = (href: string, name: string) => (
    <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
      {name}
    </Link>
  );
  return (
    <header className="side">
      <Wordmark />
      {project && (
        <nav aria-label="Project">
          {PROJECT_PAGES.map(([end, name]) => link(`${project}${end}`, name))}
        </nav>
      )}
      <nav aria-label="Main">
        {link("/dashboard", "Projects")}
        {link("/dashboard/analytics", "All analytics")}
        <a href={DOCS}>Docs</a>
        <Link
          href="/dashboard/account"
          title={email}
          aria-current={path === "/dashboard/account" ? "page" : undefined}
        >
          Account
        </Link>
      </nav>
      <div className="themes" role="group" aria-label="Theme">
        {THEMES.map((name) => (
          <button key={name} aria-pressed={theme === name} onClick={() => onTheme(name)}>
            {name}
          </button>
        ))}
      </div>
    </header>
  );
}

/** Runs one action at a time. `busy` names it, `error` is why the last one failed. */
export function useWork() {
  const { expire } = useSession();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const run = useCallback(
    async (name: string, work: () => Promise<unknown>) => {
      setBusy(name);
      setError("");
      try {
        await work();
      } catch (e) {
        if (e instanceof RequestError && e.status === 401) expire();
        else setError((e as Error).message);
      } finally {
        setBusy("");
      }
    },
    [expire],
  );
  return { busy, error, run, clear: useCallback(() => setError(""), []) };
}

/** Asks before something that is hard to take back. */
export function Confirm({
  title,
  action,
  work,
  onConfirm,
  onClose,
  ready = true,
  children,
}: {
  title: string;
  action: string;
  work: ReturnType<typeof useWork>;
  onConfirm: () => void;
  onClose: () => void;
  ready?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <form
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm();
        }}
      >
        <div className="grid gap-4 text-muted">{children}</div>
        <Problem text={work.error} />
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn plain" onClick={onClose}>
            Cancel
          </button>
          <button className="btn refuse" disabled={!ready || !!work.busy}>
            {action}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

const UNITS = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
] as const;

export function Ago({ at }: { at: string }) {
  const zone = useZone();
  const date = new Date(at);
  const seconds = (date.getTime() - Date.now()) / 1000;
  const unit = UNITS.find(([, size]) => Math.abs(seconds) >= size);
  // "3 minutes ago" depends on the reader's clock, so the server writes the date instead.
  const words =
    zone || Math.abs(seconds) > 30 * 86_400
      ? date.toLocaleDateString("en-US", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: zone,
        })
      : !unit
        ? "just now"
        : new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(
            Math.round(seconds / unit[1]),
            unit[0],
          );
  return (
    <time dateTime={at} title={date.toLocaleString("en-US", { timeZone: zone })}>
      {words}
    </time>
  );
}
