import type { ApiErrorBody } from "@3rike-connect/contracts";

export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch(path, {
    method,
    cache: "no-store",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    // Better Auth puts `message` at the top level; our routes nest it under `error`.
    const message = (data as ApiErrorBody | null)?.error?.message ?? data?.message;
    const fallback =
      response.status >= 500 ? "The API did not answer. Try again in a moment." : "Request failed";
    throw new RequestError(response.status, message ?? fallback);
  }
  return data as T;
}
