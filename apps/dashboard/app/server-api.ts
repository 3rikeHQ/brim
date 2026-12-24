import "server-only";
import type { ApiErrorBody } from "@brim/contracts";
import { headers } from "next/headers";
import { cache } from "react";

/*
 * Every call from the dashboard's server to the API. The browser never sees the /internal
 * routes: pages read them here while rendering, and saving goes through dashboard/actions.ts.
 */
const API = process.env.API_URL ?? "http://127.0.0.1:8787";

export type Result<T> =
  { data: T; error?: undefined } | { data?: undefined; error: { status: number; message: string } };

const UNREACHABLE = "The API did not answer. Try again in a moment.";

export async function request<T>(path: string, method = "GET", body?: object): Promise<Result<T>> {
  const incoming = await headers();
  const sent = new Headers({ cookie: incoming.get("cookie") ?? "" });
  const secret = process.env.INTERNAL_API_SECRET;
  if (secret) sent.set("x-brim-dashboard", secret);
  // As in proxy.ts: only Vercel's value is used, because a visitor cannot forge it there.
  const visitor = process.env.VERCEL && incoming.get("x-forwarded-for")?.split(",")[0];
  if (visitor) sent.set("x-brim-client-ip", visitor.trim());
  if (method === "GET") {
    // We are reading for our own page, which the API asks a same-origin read to say.
    sent.set("sec-fetch-site", "same-origin");
  } else {
    // A write carries the origin of the browser that asked, for the API to check.
    sent.set("origin", incoming.get("origin") ?? "");
  }
  if (body) sent.set("content-type", "application/json");

  try {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: sent,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const data = await response.json().catch(() => null);
    if (response.ok) return { data: data as T };
    const message =
      response.status >= 500
        ? UNREACHABLE
        : ((data as ApiErrorBody | null)?.error?.message ?? "Request failed");
    return { error: { status: response.status, message } };
  } catch {
    return { error: { status: 502, message: UNREACHABLE } };
  }
}

/** Who is signed in. Asked once however many parts of a page need to know. */
export const getSession = cache(() =>
  // The browser renews its own cookie, in shell.tsx. A page being rendered cannot set one.
  request<{ user: { email: string }; session: { id: string } } | null>(
    "/api/auth/get-session?disableRefresh=true",
  ),
);
