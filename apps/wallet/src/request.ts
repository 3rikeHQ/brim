/*
 * The messages between an app and the wallet popup. The wallet says "ready", the app sends one
 * request, the wallet answers it. The browser supplies the app's origin, so it cannot be faked.
 */
export type Request = { id: string; network: "testnet" } & (
  | { method: "connect" }
  | { method: "signTransaction"; address: string; xdr: string }
  | { method: "signMessage"; address: string; message: string }
);

export type ErrorCode =
  | "USER_REJECTED"
  | "UNSUPPORTED_CHAIN"
  | "UNSUPPORTED_METHOD"
  | "INVALID_PAYLOAD"
  | "ACCOUNT_MISMATCH";

export class WalletError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const text = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= max;

export function parseRequest(data: unknown): Request {
  const value = (data ?? {}) as Record<string, unknown>;
  const bad = () => new WalletError("INVALID_PAYLOAD", "The app sent a request Brim cannot read.");
  if (value.brim !== 1 || value.type !== "request" || !text(value.id, 100)) throw bad();
  if (value.network !== "testnet") {
    throw new WalletError(
      "UNSUPPORTED_CHAIN",
      "Brim passkey wallets work on testnet only for now.",
    );
  }
  const base = { id: value.id, network: "testnet" as const };
  if (value.method === "connect") return { ...base, method: "connect" };
  if (value.method !== "signTransaction" && value.method !== "signMessage") {
    throw new WalletError("UNSUPPORTED_METHOD", "Brim cannot do that.");
  }
  if (!text(value.address, 56)) throw bad();
  if (value.method === "signTransaction") {
    if (!text(value.xdr, 100_000)) throw bad();
    return { ...base, method: value.method, address: value.address, xdr: value.xdr };
  }
  if (!text(value.message, 4000)) throw bad();
  return { ...base, method: value.method, address: value.address, message: value.message };
}
