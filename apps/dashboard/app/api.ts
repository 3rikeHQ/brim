import type { ApiErrorBody } from "@brim/contracts";
import type { Result } from "./server-api";

export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** Turns what a server action answered into its value, or throws why it failed. */
export async function call<T>(action: Promise<Result<T>>): Promise<T> {
  const { data, error } = await action;
  if (error) throw new RequestError(error.status, error.message);
  return data as T;
}

/** For sign-in and accounts, which the browser calls itself so that it gets the cookie. */
export async function auth<T>(path: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch(`/api/auth/${path}`, {
    method,
    cache: "no-store",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    // Better Auth puts `message` at the top level; our API nests it under `error`.
    const message = (data as ApiErrorBody | null)?.error?.message ?? data?.message;
    const fallback =
      response.status >= 500 ? "The API did not answer. Try again in a moment." : "Request failed";
    throw new RequestError(response.status, message ?? fallback, data?.code);
  }
  return data as T;
}
