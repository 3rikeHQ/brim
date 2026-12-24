import { createDirectConnectors, createVarialConnector } from "@usebrim/connector-injected";
import {
  createWalletConnectConnector,
  type WalletConnectOptions,
} from "@usebrim/connector-walletconnect";
import {
  ANALYTICS_WALLETS,
  type ApiErrorBody,
  type ApiErrorCode,
  type ConnectionReport,
  type DiagnosticReport,
  type ProjectNetwork,
  type SdkConfig,
} from "@usebrim/contracts";
import {
  createClient,
  ConnectError,
  type ChainId,
  type ClientOptions,
  type Connector,
} from "@usebrim/core";
import { wallets } from "@usebrim/registry";
import { STELLAR_PUBNET, STELLAR_TESTNET, stellarAdapter } from "@usebrim/stellar";
import { resolveWalletConnect, type WalletConnectStatus } from "./transport.js";

export {
  resolveWalletConnect,
  type WalletConnectSource,
  type WalletConnectStatus,
} from "./transport.js";

export class ProjectConfigError extends Error {
  constructor(
    readonly code: ApiErrorCode | "UNREACHABLE",
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ProjectConfigError";
  }
}

export type ConnectOptions = {
  projectId: string;
  chains: ChainId[];
  apiUrl: string;
  /**
   * Your own WalletConnect/Reown project ID. Overrides one saved in the dashboard.
   * With neither, only direct wallets are offered.
   */
  walletConnectProjectId?: string;
  /** Shown by wallets on the approval screen. Defaults to the project's name and origin. */
  metadata?: WalletConnectOptions["metadata"];
  serializeRemoteRequests?: ClientOptions["serializeRemoteRequests"];
  fetch?: typeof fetch;
  /** Reports the selected wallet type and connection outcome to Brim. Off by default. */
  analytics?: boolean;
  storage?: ClientOptions["storage"];
  /** Replaces the built-in connectors. For tests. */
  connectors?: Connector[];
  /** Replaces the relay client. For tests. */
  createSignClient?: WalletConnectOptions["createSignClient"];
};

const CHAIN_OF: Record<ProjectNetwork, ChainId> = {
  mainnet: STELLAR_PUBNET,
  testnet: STELLAR_TESTNET,
};

export async function fetchProjectConfig(options: ConnectOptions): Promise<SdkConfig> {
  const url = new URL(
    `/v1/sdk/projects/${encodeURIComponent(options.projectId)}/config`,
    options.apiUrl,
  );
  let response: Response;
  try {
    response = await (options.fetch ?? fetch)(url, { credentials: "omit", cache: "no-store" });
  } catch (cause) {
    throw new ProjectConfigError("UNREACHABLE", "Could not reach Brim", { cause });
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (body as ApiErrorBody | null)?.error;
    throw new ProjectConfigError(error?.code ?? "INTERNAL", error?.message ?? "Request failed");
  }
  return body as SdkConfig;
}

/** Loads the project's policy and returns a client limited to what it allows. */
export async function createBrim(options: ConnectOptions) {
  const config = await fetchProjectConfig(options);
  const allowed = config.networks.map((network) => CHAIN_OF[network]);
  const unsupported = options.chains.find((chain) => !allowed.includes(chain));
  if (unsupported) {
    throw new ProjectConfigError(
      "UNSUPPORTED_NETWORK",
      `${unsupported} is not enabled for this project`,
    );
  }

  const resolved = resolveWalletConnect(options.walletConnectProjectId, config.walletConnect);
  let expiresAt = Date.now() + config.ttlSeconds * 1000;
  let observed: WalletConnectStatus["status"] = resolved.status;
  let relayProblem: ConnectError | null = null;
  /** Set once the platform's answer no longer matches what this client started with. */
  let blocked: ConnectError | null = null;
  let revision = config.configVersion;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());

  const getTransportStatus = (): WalletConnectStatus => {
    const error = blocked ?? resolved.error ?? relayProblem;
    return {
      source: resolved.source,
      status: !blocked
        ? observed
        : blocked.code === "TRANSPORT_DISABLED"
          ? "disabled"
          : "requires_reinitialization",
      configRevision: revision,
      ...(error && { reason: { code: error.code, message: error.message } }),
    };
  };

  async function refreshConfiguration() {
    let next: SdkConfig;
    try {
      next = await fetchProjectConfig(options);
    } catch (error) {
      const code = error instanceof ProjectConfigError ? error.code : null;
      if (
        code === "INVALID_PROJECT" ||
        code === "ORIGIN_UNVERIFIED" ||
        code === "PROJECT_DISABLED"
      ) {
        blocked = new ConnectError("TRANSPORT_DISABLED", (error as Error).message);
        notify();
      }
      throw error;
    }
    expiresAt = Date.now() + next.ttlSeconds * 1000;
    revision = next.configVersion;
    const now = resolveWalletConnect(options.walletConnectProjectId, next.walletConnect);
    if (now.status === "disabled") {
      blocked = now.error!;
    } else if (now.source !== resolved.source || now.projectId !== resolved.projectId) {
      blocked = new ConnectError(
        "WALLETCONNECT_CONFIG_CHANGED",
        "WalletConnect settings changed. Create a new client and reconnect.",
      );
    } else {
      blocked = null;
    }
    notify();
    return getTransportStatus();
  }

  /** Holds the relay connector to current project policy. Disconnecting is always allowed. */
  const guard = (connector: Connector): Connector => ({
    ...connector,
    async connect(context) {
      if (Date.now() >= expiresAt) {
        await refreshConfiguration().catch((cause) => {
          throw (
            blocked ??
            new ConnectError("PROVIDER_UNAVAILABLE", "Could not check project settings", {
              cause,
            })
          );
        });
      }
      if (blocked) throw blocked;
      return connector.connect(context);
    },
    async request(request) {
      if (blocked) throw blocked;
      return connector.request(request);
    },
  });

  /** Asks the relay for a pairing and throws it away. Nothing is shown to any wallet. */
  async function probeRelay(relay: Connector): Promise<DiagnosticReport["outcome"]> {
    const attempt = new AbortController();
    try {
      await new Promise<void>((resolve, reject) => {
        relay
          .connect({
            walletId: "walletconnect",
            chains: options.chains,
            signal: attempt.signal,
            onPairingUri: () => resolve(),
          })
          // After the URI, the unanswered approval expiring is expected.
          .catch(reject);
      });
      return "ok";
    } catch (error) {
      const code = (error as ConnectError).code;
      if (code === "WALLETCONNECT_INVALID_PROJECT_ID") return "invalid_project_id";
      if (code === "WALLETCONNECT_ORIGIN_DENIED") return "origin_denied";
      if (code === "WALLETCONNECT_RATE_LIMITED") return "rate_limited";
      return "relay_unreachable";
    } finally {
      attempt.abort();
    }
  }

  /**
   * Tests the relay from this page and records the outcome in your dashboard. Runs only
   * when you call it, and sends no IDs, addresses or pairing data.
   */
  async function runDiagnostics(): Promise<DiagnosticReport> {
    const outcome: DiagnosticReport["outcome"] = blocked
      ? "disabled"
      : relayConnector
        ? await probeRelay(relayConnector)
        : resolved.status === "disabled"
          ? "disabled"
          : resolved.status === "not_configured"
            ? "not_configured"
            : "invalid_project_id";
    const result = { outcome, source: resolved.source, configRevision: revision };
    const url = new URL(
      `/v1/sdk/projects/${encodeURIComponent(options.projectId)}/diagnostics`,
      options.apiUrl,
    );
    // Best effort: a failed report must not hide the result from the caller.
    await (options.fetch ?? fetch)(url, {
      method: "POST",
      credentials: "omit",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(result),
    }).catch(() => {});
    return result;
  }

  const adapters = [stellarAdapter()];
  const connectors: Connector[] = [createVarialConnector(), ...createDirectConnectors()];
  let relayConnector: Connector | null = null;
  if (resolved.projectId) {
    const relay = createWalletConnectConnector({
      projectId: resolved.projectId,
      adapters,
      storage: options.storage,
      createSignClient: options.createSignClient,
      onStatus: (status, reason) => {
        observed = status;
        relayProblem = reason ?? null;
        notify();
      },
      metadata: options.metadata ?? {
        name: config.app.name,
        description: config.app.name,
        url: config.app.origin,
        icons: [],
      },
    });
    relayConnector = guard(relay);
    connectors.push(relayConnector);
  }

  const client = createClient({
    chains: options.chains,
    adapters,
    connectors: options.connectors ?? connectors,
    unavailableTransports: resolved.error && { walletconnect: resolved.error },
    wallets,
    storage: options.storage,
    storageKey: options.projectId,
    serializeRemoteRequests: options.serializeRemoteRequests,
  });

  if (options.analytics) {
    const connectWallet = client.connectWallet;
    const url = new URL(
      `/v1/sdk/projects/${encodeURIComponent(options.projectId)}/connection-events`,
      options.apiUrl,
    );
    const send = async (wallet: string, outcome: ConnectionReport["outcome"]) => {
      if (!Object.hasOwn(ANALYTICS_WALLETS, wallet)) return;
      await (options.fetch ?? fetch)(url, {
        method: "POST",
        credentials: "omit",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet, outcome }),
      });
    };

    client.connectWallet = async (input) => {
      let outcome: ConnectionReport["outcome"] = "connected";
      try {
        return await connectWallet(input);
      } catch (error) {
        const code = (error as ConnectError).code;
        outcome = code === "USER_CANCELED" || code === "USER_REJECTED" ? "abandoned" : "failed";
        throw error;
      } finally {
        void send(input.walletId, outcome).catch(() => {});
      }
    };
  }

  return {
    config,
    client,
    getTransportStatus,
    refreshConfiguration,
    runDiagnostics,
    subscribeTransportStatus(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
