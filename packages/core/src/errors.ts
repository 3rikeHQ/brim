export type ErrorCode =
  | "TRANSPORT_NOT_CONFIGURED"
  | "TRANSPORT_DISABLED"
  | "WALLETCONNECT_INVALID_PROJECT_ID"
  | "WALLETCONNECT_ORIGIN_DENIED"
  | "WALLETCONNECT_RATE_LIMITED"
  | "WALLETCONNECT_CONFIG_CHANGED"
  | "PROVIDER_UNAVAILABLE"
  | "WALLET_NOT_AVAILABLE"
  | "USER_REJECTED"
  | "USER_CANCELED"
  | "APPROVAL_EXPIRED"
  | "SESSION_EXPIRED"
  | "SESSION_REVOKED"
  | "UNSUPPORTED_CHAIN"
  | "UNSUPPORTED_METHOD"
  | "ACCOUNT_MISMATCH"
  | "CHAIN_MISMATCH"
  | "INVALID_PAYLOAD"
  | "INVALID_RESPONSE"
  | "REQUEST_IN_PROGRESS"
  /** The wallet may or may not have acted. Never treat this as a refusal. */
  | "UNKNOWN_OUTCOME"
  | "SIGNATURE_VALIDATION_FAILED"
  | "SUBMISSION_FAILED"
  | "UNKNOWN";

export class ConnectError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ConnectError";
  }
}
