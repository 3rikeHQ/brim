import type { ChainAdapter } from "./adapter.js";
import { namespaceOf, parseAccountId, type ChainId } from "./caip.js";
import { ConnectError, type ErrorCode } from "./errors.js";
import type {
  AccountRef,
  ConnectContext,
  Connection,
  Connector,
  ConnectorEvent,
  ConnectorSession,
  Operation,
  SigningTarget,
  WalletDescriptor,
} from "./types.js";

export type AttemptStatus =
  "preparing" | "awaiting_approval" | "rejected" | "canceled" | "expired" | "failed";

export type RequestStatus = "awaiting_wallet" | "signed" | "rejected" | "failed" | "unknown";

export type RequestRecord = SigningTarget & {
  requestId: string;
  operation: Operation;
  revision: number;
  status: RequestStatus;
  error?: ErrorCode;
};

export type ClientState = {
  /** False until restoration finishes, to distinguish it from "no wallets". */
  ready: boolean;
  connections: Connection[];
  activeAccounts: Record<ChainId, AccountRef | null>;
  attempt: { walletId: string; status: AttemptStatus; error?: ConnectError } | null;
  requests: Record<string, RequestRecord>;
  error: ConnectError | null;
};

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };

export type ClientOptions = {
  chains: ChainId[];
  adapters: ChainAdapter[];
  connectors: Connector[];
  wallets: WalletDescriptor[];
  /** Scopes the per-chain selections, so two projects on one origin do not share them. */
  storageKey?: string;
  storage?: Storage;
  /** Why a transport has no connector, so connecting can say so. */
  unavailableTransports?: Partial<Record<Connector["transport"], ConnectError>>;
  /** Set on mobile: competing wallet app launches lose each other's prompts. */
  serializeRemoteRequests?: boolean;
  connectTimeoutMs?: number;
  requestTimeoutMs?: number;
  restoreTimeoutMs?: number;
};

export type ConnectClient = ReturnType<typeof createClient>;

export function createClient(options: ClientOptions) {
  const connectTimeoutMs = options.connectTimeoutMs ?? 5 * 60_000;
  const requestTimeoutMs = options.requestTimeoutMs ?? 5 * 60_000;
  const storageKey = `brim:active:${options.storageKey ?? "default"}`;
  const storage = () => options.storage ?? globalThis.localStorage;

  let state: ClientState = {
    ready: false,
    connections: [],
    activeAccounts: {},
    attempt: null,
    requests: {},
    error: null,
  };
  const listeners = new Set<() => void>();
  /** Connections with a prompt the wallet has not answered, even if we stopped waiting. */
  const pending = new Map<string, Connector["transport"]>();
  let attempt: AbortController | null = null;
  let initialized: Promise<void> | null = null;

  const setState = (patch: Partial<ClientState>) => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  };

  const adapterFor = (chainId: ChainId) => {
    const adapter = options.adapters.find((a) => a.namespace === namespaceOf(chainId));
    if (!options.chains.includes(chainId) || !adapter?.isChain(chainId)) {
      throw new ConnectError("UNSUPPORTED_CHAIN", `Chain ${chainId} is not enabled`);
    }
    return adapter;
  };

  const find = (connectionId: string) =>
    state.connections.find((c) => c.connectionId === connectionId);

  const connectorFor = (connection: Connection) =>
    options.connectors.find((c) => c.id === connection.connectorId)!;

  const scopeOf = (connectionId: string, chainId: ChainId) =>
    find(connectionId)?.scopes.find((s) => s.chainId === chainId);

  const holds = (ref: AccountRef, chainId: ChainId) =>
    scopeOf(ref.connectionId, chainId)?.accounts.includes(ref.accountId) ?? false;

  /** Keeps only scopes on enabled chains with well-formed accounts for that chain. */
  function accept(
    session: ConnectorSession,
    connector: Connector,
    revision: number,
  ): Connection | null {
    if (session.expiresAt !== undefined && session.expiresAt <= Date.now()) return null;
    const scopes = session.scopes.flatMap((scope) => {
      const adapter = options.adapters.find((a) => a.namespace === namespaceOf(scope.chainId));
      if (!options.chains.includes(scope.chainId) || !adapter?.isChain(scope.chainId)) return [];
      const accounts = scope.accounts.filter((accountId) => {
        const parsed = parseAccountId(accountId);
        return parsed?.chainId === scope.chainId && adapter.isAddress(parsed.address);
      });
      return accounts.length && scope.operations.length ? [{ ...scope, accounts }] : [];
    });
    if (!scopes.length) return null;
    return {
      ...session,
      scopes,
      revision,
      connectorId: connector.id,
      transport: connector.transport,
    };
  }

  function persist(activeAccounts: ClientState["activeAccounts"]) {
    try {
      storage()?.setItem(storageKey, JSON.stringify(activeAccounts));
    } catch {
      // Private browsing: selections last for this page only.
    }
  }

  function stored(): ClientState["activeAccounts"] {
    try {
      return JSON.parse(storage()?.getItem(storageKey) ?? "{}");
    } catch {
      return {};
    }
  }

  /** Applies new connections and drops selections that no longer exist. Never picks another. */
  function setConnections(
    connections: Connection[],
    selections = state.activeAccounts,
    save = true,
  ) {
    state = { ...state, connections };
    const activeAccounts: ClientState["activeAccounts"] = {};
    for (const chainId of options.chains) {
      const ref = selections[chainId];
      if (ref === undefined) continue;
      activeAccounts[chainId] = ref && holds(ref, chainId) ? ref : null;
    }
    if (save) persist(activeAccounts);
    setState({ activeAccounts });
  }

  const remove = (connectionId: string) =>
    setConnections(state.connections.filter((c) => c.connectionId !== connectionId));

  /** Selects a new connection only where nothing is selected. */
  function fill(current: ClientState["activeAccounts"], connection: Connection) {
    const selections = { ...current };
    for (const scope of connection.scopes) {
      selections[scope.chainId] ??= {
        connectionId: connection.connectionId,
        accountId: scope.accounts[0]!,
      };
    }
    return selections;
  }

  function onEvent(connector: Connector, event: ConnectorEvent) {
    if (event.type === "error") return setState({ error: toError(event.error) });
    if (event.type === "added") {
      const added = accept(event.session, connector, 1);
      if (!added || find(added.connectionId)) return;
      const connections = [...state.connections, added];
      // During restore the saved selections are not applied yet; restore() does it.
      if (!state.ready) return setState({ connections });
      return setConnections(connections, fill(state.activeAccounts, added));
    }
    const id = event.type === "ended" ? event.connectionId : event.session.connectionId;
    const current = find(id);
    if (!current || current.connectorId !== connector.id) return;
    if (event.type === "ended") return remove(id);
    const next = accept(event.session, connector, current.revision + 1);
    if (!next) return remove(id);
    setConnections(state.connections.map((c) => (c.connectionId === id ? next : c)));
  }

  async function restore() {
    const restored: Connection[] = [];
    let failed = false;
    await Promise.all(
      options.connectors.map(async (connector) => {
        try {
          const sessions = await raceAbort(
            connector.restore(),
            undefined,
            options.restoreTimeoutMs ?? 15_000,
            "PROVIDER_UNAVAILABLE",
          );
          for (const session of sessions) {
            const connection = accept(session, connector, 1);
            if (connection) restored.push(connection);
          }
        } catch (error) {
          failed = true;
          setState({ error: toError(error) });
        }
      }),
    );
    // Keep a session that arrived while the others were being restored.
    const selections = stored();
    for (const connection of state.connections) {
      if (restored.some((c) => c.connectionId === connection.connectionId)) continue;
      restored.push(connection);
      Object.assign(selections, fill(selections, connection));
    }
    // A transport that is only temporarily down must not erase the saved selections.
    setConnections(restored, selections, !failed);
    setState({ ready: true });
  }

  /** Browser only, after mount. Safe to call more than once. */
  function initialize() {
    initialized ??= (async () => {
      for (const connector of options.connectors) {
        connector.subscribe((event) => onEvent(connector, event));
      }
      await restore();
    })();
    return initialized;
  }

  async function disconnectWallet(connectionId: string) {
    const connection = find(connectionId);
    if (!connection) return;
    // Clear locally first: a failing relay must not leave the account able to sign.
    remove(connectionId);
    await connectorFor(connection).disconnect(connectionId);
  }

  async function execute(
    target: SigningTarget,
    operation: Operation,
    payload: unknown,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const adapter = adapterFor(target.chainId);
    const connection = find(target.connectionId);
    if (!connection) throw new ConnectError("SESSION_REVOKED", "No such connection");
    if (connection.expiresAt !== undefined && connection.expiresAt <= Date.now()) {
      remove(connection.connectionId);
      throw new ConnectError("SESSION_EXPIRED", "Session expired");
    }
    const scope = scopeOf(target.connectionId, target.chainId);
    if (!scope) throw new ConnectError("CHAIN_MISMATCH", "Chain is not approved");
    const parsed = parseAccountId(target.accountId);
    if (!parsed || !scope.accounts.includes(target.accountId)) {
      throw new ConnectError("ACCOUNT_MISMATCH", "Account is not approved on this chain");
    }
    if (!scope.operations.includes(operation)) {
      throw new ConnectError("UNSUPPORTED_METHOD", `The wallet did not approve ${operation}`);
    }
    adapter.validatePayload(operation, payload, target.chainId);
    if (signal?.aborted) throw new ConnectError("USER_CANCELED", "Canceled before sending");

    const busy =
      pending.has(connection.connectionId) ||
      (options.serializeRemoteRequests === true &&
        connection.transport === "walletconnect" &&
        [...pending.values()].includes("walletconnect"));
    if (busy) {
      throw new ConnectError("REQUEST_IN_PROGRESS", "A wallet prompt is still unanswered");
    }

    let record: RequestRecord = {
      connectionId: target.connectionId,
      accountId: target.accountId,
      chainId: target.chainId,
      requestId: crypto.randomUUID(),
      operation,
      revision: connection.revision,
      status: "awaiting_wallet",
    };
    const update = (patch: Partial<RequestRecord>) => {
      record = { ...record, ...patch };
      const requests = { ...state.requests, [record.requestId]: record };
      // Keep the history bounded; the oldest entries go first.
      setState({ requests: Object.fromEntries(Object.entries(requests).slice(-50)) });
    };

    pending.set(connection.connectionId, connection.transport);
    update({});
    const release = () => {
      pending.delete(connection.connectionId);
    };

    try {
      const request = connectorFor(connection).request({
        connectionId: connection.connectionId,
        chainId: target.chainId,
        address: parsed.address,
        operation,
        payload,
      });
      // Released when the wallet answers, not when we stop waiting.
      void request.then(release, release);
      const result = await raceAbort(request, signal, requestTimeoutMs, "UNKNOWN_OUTCOME");

      if (find(connection.connectionId)?.revision !== record.revision) {
        throw new ConnectError("SESSION_REVOKED", "Permissions changed while signing");
      }
      adapter.validateResult({
        operation,
        payload,
        result,
        chainId: target.chainId,
        address: parsed.address,
      });
      update({ status: "signed" });
      return result;
    } catch (error) {
      const mapped = toError(error);
      // Stopping the local wait says nothing about what the wallet did.
      const unknown = mapped.code === "UNKNOWN_OUTCOME" || mapped.code === "USER_CANCELED";
      update({
        status: unknown ? "unknown" : mapped.code === "USER_REJECTED" ? "rejected" : "failed",
        error: mapped.code,
      });
      throw mapped;
    }
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    initialize,

    async discoverWallets(filters: { chainId?: ChainId } = {}) {
      const chains = filters.chainId ? [filters.chainId] : options.chains;
      return Promise.all(
        options.wallets
          .filter((wallet) => wallet.chains.some((c) => chains.includes(c)))
          .map(async (wallet) => {
            const routes = await Promise.all(
              options.connectors
                .filter((c) => wallet.transports.includes(c.transport))
                .map(async (c) => ({
                  connectorId: c.id,
                  transport: c.transport,
                  availability: await c.detect(wallet.id).catch(() => "unknown" as const),
                })),
            );
            return { ...wallet, routes: routes.filter((r) => r.availability !== "unavailable") };
          }),
      );
    },

    async connectWallet(input: {
      walletId: string;
      chains: ChainId[];
      connectorId?: string;
      onPairingUri?: ConnectContext["onPairingUri"];
      signal?: AbortSignal;
    }): Promise<Connection> {
      // One attempt at a time: a new one supersedes the previous.
      attempt?.abort();
      const current = (attempt = new AbortController());
      const signal = input.signal
        ? AbortSignal.any([input.signal, current.signal])
        : current.signal;
      const report = (status: AttemptStatus, error?: ConnectError) => {
        if (attempt === current) {
          setState({ attempt: { walletId: input.walletId, status, error } });
        }
      };

      try {
        await initialize();
        report("preparing");
        if (!input.chains.length) {
          throw new ConnectError("UNSUPPORTED_CHAIN", "Request at least one chain");
        }
        input.chains.forEach(adapterFor);
        const connector = await route(options, input);
        if (signal.aborted) throw new ConnectError("USER_CANCELED", "Connection canceled");
        report("awaiting_approval");
        const session = await raceAbort(
          connector.connect({
            walletId: input.walletId,
            chains: input.chains,
            signal,
            onPairingUri: input.onPairingUri,
          }),
          signal,
          connectTimeoutMs,
          "APPROVAL_EXPIRED",
          // An approval that arrives after we gave up must not leave a live session.
          (late) => void connector.disconnect(late.connectionId).catch(() => {}),
        );
        const previous = find(session.connectionId);
        const connection = accept(session, connector, (previous?.revision ?? 0) + 1);
        if (!connection || !connection.scopes.some((s) => input.chains.includes(s.chainId))) {
          await connector.disconnect(session.connectionId).catch(() => {});
          throw new ConnectError(
            "UNSUPPORTED_CHAIN",
            "The wallet approved none of the requested chains",
          );
        }
        const connections = [
          ...state.connections.filter((c) => c.connectionId !== connection.connectionId),
          connection,
        ];
        // A new wallet never takes over an existing choice.
        const selections = fill(state.activeAccounts, connection);
        setConnections(connections, selections);
        if (attempt === current) setState({ attempt: null });
        return connection;
      } catch (error) {
        const mapped = toError(error);
        report(statusFor(mapped), mapped);
        if (attempt === current) current.abort();
        throw mapped;
      }
    },

    cancelConnection() {
      attempt?.abort();
    },

    getConnections(filters: { walletId?: string; chainId?: ChainId } = {}) {
      return state.connections.filter(
        (c) =>
          (!filters.walletId || c.walletId === filters.walletId) &&
          (!filters.chainId || c.scopes.some((s) => s.chainId === filters.chainId)),
      );
    },
    getConnection: (connectionId: string) => find(connectionId) ?? null,
    disconnectWallet,
    async disconnectAll() {
      attempt?.abort();
      await Promise.allSettled(state.connections.map((c) => disconnectWallet(c.connectionId)));
    },

    setActiveAccount(chainId: ChainId, ref: AccountRef | null) {
      adapterFor(chainId);
      if (ref && !holds(ref, chainId)) {
        throw new ConnectError("ACCOUNT_MISMATCH", "Account is not approved on this chain");
      }
      setConnections(state.connections, { ...state.activeAccounts, [chainId]: ref });
    },

    /** The selection as a full signing target, captured now. */
    getActiveAccount(chainId: ChainId): SigningTarget | null {
      const ref = state.activeAccounts[chainId];
      return ref ? { ...ref, chainId } : null;
    },

    getCapabilities(target: SigningTarget): Operation[] {
      return holds(target, target.chainId)
        ? scopeOf(target.connectionId, target.chainId)!.operations
        : [];
    },

    /** Sign only. Nothing is broadcast. */
    async signTransaction<T = unknown>(
      target: SigningTarget,
      transaction: unknown,
      request: { signal?: AbortSignal } = {},
    ): Promise<T> {
      return execute(target, "signTransaction", transaction, request.signal) as Promise<T>;
    },

    /** Proves control of the account without a transaction. Check `getCapabilities` first. */
    async signMessage<T = unknown>(
      target: SigningTarget,
      message: unknown,
      request: { signal?: AbortSignal } = {},
    ): Promise<T> {
      return execute(target, "signMessage", message, request.signal) as Promise<T>;
    },
  };
}

async function route(
  options: ClientOptions,
  input: { walletId: string; chains: ChainId[]; connectorId?: string },
) {
  const wallet = options.wallets.find((w) => w.id === input.walletId);
  if (!wallet) {
    throw new ConnectError("WALLET_NOT_AVAILABLE", `Unknown wallet: ${input.walletId}`);
  }
  if (!input.chains.some((c) => wallet.chains.includes(c))) {
    throw new ConnectError("UNSUPPORTED_CHAIN", `${wallet.name} does not list this chain`);
  }
  const candidates = options.connectors.filter(
    (c) => !input.connectorId || c.id === input.connectorId,
  );
  const usable = candidates.filter((c) => wallet.transports.includes(c.transport));
  // Prefer a detected direct provider over pairing through the relay.
  usable.sort((a, b) => Number(b.transport === "injected") - Number(a.transport === "injected"));
  for (const connector of usable) {
    if ((await connector.detect(input.walletId)) !== "unavailable") return connector;
  }
  if (
    wallet.transports.includes("walletconnect") &&
    !options.connectors.some((c) => c.transport === "walletconnect")
  ) {
    throw (
      options.unavailableTransports?.walletconnect ??
      new ConnectError("TRANSPORT_NOT_CONFIGURED", "Mobile wallets need a WalletConnect project ID")
    );
  }
  throw new ConnectError("WALLET_NOT_AVAILABLE", `No route to ${wallet.name}`);
}

function raceAbort<T>(
  work: Promise<T>,
  signal: AbortSignal | undefined,
  timeoutMs: number,
  timeoutCode: ErrorCode,
  onLate?: (value: T) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = () => {
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    };
    const fail = (error: ConnectError) => {
      finish();
      reject(error);
    };
    const abort = () => fail(new ConnectError("USER_CANCELED", "Canceled locally"));
    const timer = setTimeout(
      () => fail(new ConnectError(timeoutCode, "Timed out waiting for the wallet")),
      timeoutMs,
    );
    signal?.addEventListener("abort", abort);
    work.then(
      (value) => {
        if (done) return onLate?.(value);
        finish();
        resolve(value);
      },
      (error) => {
        if (done) return;
        finish();
        reject(error);
      },
    );
    if (signal?.aborted) abort();
  });
}

function toError(error: unknown): ConnectError {
  if (error instanceof ConnectError) return error;
  const message = error instanceof Error ? error.message : "Unknown wallet error";
  return new ConnectError("UNKNOWN", message, { cause: error });
}

function statusFor({ code }: ConnectError): AttemptStatus {
  if (code === "USER_REJECTED") return "rejected";
  if (code === "USER_CANCELED") return "canceled";
  if (code === "APPROVAL_EXPIRED") return "expired";
  return "failed";
}
