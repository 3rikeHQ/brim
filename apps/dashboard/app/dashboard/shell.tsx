"use client";

import type { ProjectEnvironment, Role } from "@brim/contracts";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, RequestError } from "../api";
import { Dialog, Loading, Problem, ToastProvider, TopBar } from "../ui";
import { SignIn } from "./sign-in";

type Session = { email: string; expire: () => void; signOut: () => Promise<void> };
const SessionContext = createContext<Session>({
  email: "",
  expire: () => {},
  signOut: async () => {},
});
export const useSession = () => useContext(SessionContext);

/** Everything under /dashboard: the bar, the toasts, and the door. */
export function Shell({ children }: { children: ReactNode }) {
  // undefined while we ask, null when nobody is signed in.
  const [email, setEmail] = useState<string | null>();
  const [error, setError] = useState("");
  const path = usePathname();

  const load = useCallback(async () => {
    try {
      const session = await api<{ user: { email: string } } | null>("/api/auth/get-session");
      setEmail(session?.user.email ?? null);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => void load(), [load]);

  const session = useMemo(
    () =>
      email
        ? {
            email,
            expire: () => setEmail(null),
            signOut: async () => {
              await api("/api/auth/sign-out", "POST", {});
              setEmail(null);
            },
          }
        : null,
    [email],
  );

  return (
    <ToastProvider>
      <TopBar>
        <Link href="/docs">Docs</Link>
        {session && (
          <>
            <Link href="/dashboard" aria-current={path === "/dashboard" ? "page" : undefined}>
              Projects
            </Link>
            <Link
              href="/dashboard/analytics"
              aria-current={path === "/dashboard/analytics" ? "page" : undefined}
            >
              Analytics
            </Link>
            <Link
              href="/dashboard/account"
              className="me"
              aria-label="Account"
              title={session.email}
              aria-current={path === "/dashboard/account" ? "page" : undefined}
            >
              {session.email[0]!.toUpperCase()}
            </Link>
          </>
        )}
      </TopBar>
      <main className="frame">
        {error && (
          <div className="mb-8 grid justify-items-start gap-3">
            <Problem text={error} />
            {email === undefined && (
              <button className="btn plain small" onClick={() => void load()}>
                Try again
              </button>
            )}
          </div>
        )}
        {session ? (
          <SessionContext value={session}>{children}</SessionContext>
        ) : email === null ? (
          <SignIn onDone={load} />
        ) : (
          !error && <Loading>Opening your dashboard</Loading>
        )}
      </main>
    </ToastProvider>
  );
}

/** Loads something, and loads it again when you come back to the tab. */
export function useLoad<T>(fetcher: () => Promise<T>) {
  const { expire } = useSession();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const reload = useCallback(async () => {
    try {
      setData(await fetcher());
      setError(null);
    } catch (e) {
      if (e instanceof RequestError && e.status === 401) expire();
      else setError(e as Error);
    }
  }, [fetcher, expire]);
  useEffect(() => {
    void reload();
    const again = () => void reload();
    addEventListener("focus", again);
    return () => removeEventListener("focus", again);
  }, [reload]);
  return { data, error, reload };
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

/** The API's own rule, so nobody is offered a button that will be refused. */
export const canManage = (role: Role, environment: ProjectEnvironment) =>
  role === "owner" || role === "admin" || (role === "developer" && environment === "development");

const UNITS = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
] as const;

export function Ago({ at }: { at: string }) {
  const date = new Date(at);
  const seconds = (date.getTime() - Date.now()) / 1000;
  const unit = UNITS.find(([, size]) => Math.abs(seconds) >= size);
  const words = !unit
    ? "just now"
    : Math.abs(seconds) > 30 * 86_400
      ? date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
      : new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(
          Math.round(seconds / unit[1]),
          unit[0],
        );
  return (
    <time dateTime={at} title={date.toLocaleString()}>
      {words}
    </time>
  );
}
