import { isWalletConnectProjectId, type WalletConnectDescriptor } from "@3rike-connect/contracts";
import { ConnectError, type ErrorCode } from "@3rike-connect/core";

export type WalletConnectSource = "inline_customer" | "dashboard_customer" | "managed" | "none";

export type WalletConnectStatus = {
  /** Where the upstream ID came from. The ID itself is deliberately not exposed here. */
  source: WalletConnectSource;
  status:
    | "disabled"
    | "not_configured"
    | "configured_unverified"
    | "initializing"
    | "available"
    | "unavailable"
    | "requires_reinitialization";
  configRevision: number;
  reason?: { code: ErrorCode; message: string };
};

export type Resolution = {
  source: WalletConnectSource;
  projectId: string | null;
  status: "disabled" | "not_configured" | "configured_unverified" | "unavailable";
  error?: ConnectError;
};

/**
 * Project policy, then the inline option, then the dashboard ID, then a managed binding.
 * A bad ID is never replaced by the next source.
 */
export function resolveWalletConnect(
  inline: string | undefined,
  policy: WalletConnectDescriptor,
): Resolution {
  if (!policy.enabled) {
    return {
      source: "none",
      projectId: null,
      status: "disabled",
      error: new ConnectError(
        "TRANSPORT_DISABLED",
        "Mobile wallets are turned off for this project",
      ),
    };
  }
  const [source, projectId]: [WalletConnectSource, string | undefined] =
    inline !== undefined
      ? ["inline_customer", inline]
      : policy.customerProjectId !== null
        ? ["dashboard_customer", policy.customerProjectId]
        : policy.managedBinding
          ? ["managed", policy.managedBinding.projectId]
          : ["none", undefined];
  if (projectId === undefined) {
    return {
      source,
      projectId: null,
      status: "not_configured",
      error: new ConnectError(
        "TRANSPORT_NOT_CONFIGURED",
        "Mobile wallets need a WalletConnect project ID",
      ),
    };
  }
  if (!isWalletConnectProjectId(projectId)) {
    return {
      source,
      projectId: null,
      status: "unavailable",
      error: new ConnectError(
        "WALLETCONNECT_INVALID_PROJECT_ID",
        "The WalletConnect project ID is malformed",
      ),
    };
  }
  return { source, projectId, status: "configured_unverified" };
}
