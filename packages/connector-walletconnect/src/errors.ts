import { ConnectError, type ErrorCode } from "@3rike-connect/core";

/**
 * The relay refuses by closing its socket. Only these signals are recognised; anything
 * else stays a generic provider failure.
 *  - "Project not found": observed on relay.walletconnect.org, 24 December 2026.
 *  - "origin not allowed": quoted in third-party reports, not observed by us.
 *  - 1013 "Too many requests": listed in Reown's relay docs, not observed by us.
 */
export function classifyRelayError(error: unknown): ConnectError | null {
  const message = (error as { message?: string } | null)?.message ?? "";
  const refuse = (code: ErrorCode, text: string) => new ConnectError(code, text, { cause: error });
  if (/origin not allowed/i.test(message)) {
    return refuse(
      "WALLETCONNECT_ORIGIN_DENIED",
      "WalletConnect refused this origin. Add it to your Reown project's allowlist.",
    );
  }
  if (/project not found|invalid (project|key)/i.test(message)) {
    return refuse(
      "WALLETCONNECT_INVALID_PROJECT_ID",
      "WalletConnect does not know this project ID",
    );
  }
  if (/too many requests|code: 1013/i.test(message)) {
    return refuse("WALLETCONNECT_RATE_LIMITED", "WalletConnect is rate limiting this project");
  }
  return null;
}

/**
 * Varial answers every refusal, including its own signing faults, with code 5000,
 * so USER_REJECTED means "the wallet declined". The original stays in `cause`.
 */
export function mapRequestError(error: unknown): ConnectError {
  if (error instanceof ConnectError) return error;
  const { code, message = "Wallet request failed" } = (error ?? {}) as {
    code?: number;
    message?: string;
  };
  const options = { cause: error };
  if (code === 4001 || code === 5000 || /reject|declin/i.test(message)) {
    return new ConnectError("USER_REJECTED", message, options);
  }
  // An expired request may still have been seen and acted on.
  if (/expired/i.test(message)) {
    return new ConnectError("UNKNOWN_OUTCOME", message, options);
  }
  return new ConnectError("UNKNOWN", message, options);
}
