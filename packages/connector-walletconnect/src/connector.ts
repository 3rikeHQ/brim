import {
  namespaceOf,
  ConnectError,
  toAccountId,
  type ChainAdapter,
  type ChainId,
  type ConnectContext,
  type Connector,
  type ConnectorEvent,
  type ConnectorSession,
} from "@3rike-connect/core";
import type { SessionTypes, SignClientTypes } from "@walletconnect/types";
import { classifyRelayError, mapRequestError } from "./errors.js";
import { buildProposal, readScopes } from "./namespaces.js";

/** The subset of Sign Client the SDK uses. */
export type SignClientLike = {
  connect(params: ReturnType<typeof buildProposal>): Promise<{
    uri?: string;
    approval: () => Promise<SessionTypes.Struct>;
  }>;
  request(params: {
    topic: string;
    chainId: string;
    request: { method: string; params: unknown };
  }): Promise<unknown>;
  disconnect(params: { topic: string; reason: { code: number; message: string } }): Promise<void>;
  session: { getAll(): SessionTypes.Struct[] };
  on(event: string, listener: (args: { topic: string }) => void): unknown;
  core?: { relayer: { on(event: string, listener: (error: unknown) => void): unknown } };
};

/** Stored per topic. Secrets stay inside Sign Client. */
type Record_ = { connectionId: string; walletId: string; chains: ChainId[] };
/** A request shown to a wallet and not yet answered, by pairing topic. */
type Pending = Record_ & { expiresAt: number };
/** How long WalletConnect keeps a proposal open. */
const PROPOSAL_TTL_MS = 5 * 60_000;
type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };

export type WalletConnectOptions = {
  /** The integrating app's own WalletConnect/Reown project ID. */
  projectId: string;
  /** Reports only what has been observed. "available" means the relay issued a pairing. */
  onStatus?: (
    status: "initializing" | "configured_unverified" | "available" | "unavailable",
    reason?: ConnectError,
  ) => void;
  metadata: SignClientTypes.Metadata;
  adapters: ChainAdapter[];
  storage?: Storage;
  createSignClient?: () => Promise<SignClientLike>;
  /** How long to wait for a pairing URI before reporting the relay unreachable. */
  pairingTimeoutMs?: number;
};

export function createWalletConnectConnector(options: WalletConnectOptions): Connector {
  const storageKey = `3rike-connect:walletconnect:${options.projectId}`;
  const listeners = new Set<(event: ConnectorEvent) => void>();
  const emit = (event: ConnectorEvent) => listeners.forEach((listener) => listener(event));
  let clientPromise: Promise<SignClientLike> | null = null;

  /** Pairings waiting on the relay, to fail at once if it refuses us. */
  const pairing = new Set<(refusal: ConnectError) => void>();

  const storage = () => options.storage ?? globalThis.localStorage;
  const records = (): Record<string, Record_> => {
    try {
      return JSON.parse(storage()?.getItem(storageKey) ?? "{}");
    } catch {
      return {};
    }
  };
  const save = (value: Record<string, Record_>) => {
    try {
      storage()?.setItem(storageKey, JSON.stringify(value));
    } catch {
      // Private browsing: sessions cannot be restored after a reload.
    }
  };
  const topicFor = (connectionId: string) =>
    Object.entries(records()).find(([, r]) => r.connectionId === connectionId)?.[0];
  const forget = (topic: string) => {
    const next = records();
    delete next[topic];
    save(next);
  };

  const toSession = (raw: SessionTypes.Struct, record: Record_): ConnectorSession => ({
    connectionId: record.connectionId,
    walletId: record.walletId,
    peerName: raw.peer.metadata.name,
    scopes: readScopes(raw, record.chains, options.adapters),
    expiresAt: raw.expiry * 1000,
  });

  const end = (topic: string, reason: "disconnected" | "expired") => {
    const record = records()[topic];
    if (!record) return;
    forget(topic);
    emit({ type: "ended", connectionId: record.connectionId, reason });
  };

  // Phones reload background tabs while the user is over in the wallet. What was
  // asked is written down first, so the answer can still be accepted afterwards.
  const pendingKey = `${storageKey}:pending`;
  const waiting = (): Record<string, Pending> => {
    try {
      const all: Record<string, Pending> = JSON.parse(storage()?.getItem(pendingKey) ?? "{}");
      return Object.fromEntries(Object.entries(all).filter(([, p]) => p.expiresAt > Date.now()));
    } catch {
      return {};
    }
  };
  const setWaiting = (topic: string, value: Pending | null) => {
    const next = waiting();
    if (value) next[topic] = value;
    else delete next[topic];
    try {
      storage()?.setItem(pendingKey, JSON.stringify(next));
    } catch {
      // Private browsing: an interrupted approval has to be repeated.
    }
  };
  /** Pairings this page is still awaiting; connect() handles those itself. */
  const live = new Set<string>();

  /** Accepts a session approved for a request made before a reload. */
  const adopt = (raw: SessionTypes.Struct) => {
    const asked = waiting()[raw.pairingTopic];
    if (!asked || live.has(raw.pairingTopic) || records()[raw.topic]) return;
    const { connectionId, walletId, chains } = asked;
    const record = { connectionId, walletId, chains };
    setWaiting(raw.pairingTopic, null);
    save({ ...records(), [raw.topic]: record });
    emit({ type: "added", session: toSession(raw, record) });
  };

  const client = () => {
    clientPromise ??= (async () => {
      options.onStatus?.("initializing");
      const signClient = options.createSignClient
        ? await options.createSignClient()
        : await createDefaultClient(options);
      signClient.on("session_connect", (args) => {
        const { session } = args as unknown as { session?: SessionTypes.Struct };
        if (session) adopt(session);
      });
      signClient.on("session_delete", ({ topic }) => end(topic, "disconnected"));
      signClient.on("session_expire", ({ topic }) => end(topic, "expired"));
      signClient.on("session_update", ({ topic }) => {
        const raw = signClient.session.getAll().find((s) => s.topic === topic);
        const record = records()[topic];
        if (raw && record) emit({ type: "updated", session: toSession(raw, record) });
      });
      signClient.core?.relayer.on("relayer_error", (error) => {
        const refusal = classifyRelayError(error);
        if (!refusal) return;
        options.onStatus?.("unavailable", refusal);
        pairing.forEach((fail) => fail(refusal));
      });
      options.onStatus?.("configured_unverified");
      return signClient;
    })().catch((error) => {
      clientPromise = null;
      options.onStatus?.("unavailable");
      throw new ConnectError("PROVIDER_UNAVAILABLE", "WalletConnect could not start", {
        cause: error,
      });
    });
    return clientPromise;
  };

  const disconnectTopic = async (topic: string) => {
    const signClient = await client();
    await signClient.disconnect({ topic, reason: { code: 6000, message: "User disconnected" } });
  };

  return {
    id: "walletconnect",
    transport: "walletconnect",

    // A web page cannot tell whether a mobile wallet is installed.
    detect: async () => "unknown",

    async connect(context: ConnectContext) {
      const signClient = await client();
      const canceled = () => new ConnectError("USER_CANCELED", "Connection canceled");
      if (context.signal?.aborted) throw canceled();

      let raw: SessionTypes.Struct;
      let onRefusal!: (refusal: ConnectError) => void;
      const refused = new Promise<never>((_, reject) => (onRefusal = reject));
      pairing.add(onRefusal);
      let pairingTopic: string | undefined;
      const abandon = () => pairingTopic && setWaiting(pairingTopic, null);
      context.signal?.addEventListener("abort", abandon, { once: true });
      try {
        const { uri, approval } = await Promise.race([
          withRelayTimeout(
            signClient.connect(buildProposal(context.chains, options.adapters)),
            options.pairingTimeoutMs ?? 20_000,
          ),
          refused,
        ]);
        pairing.delete(onRefusal);
        if (uri) {
          options.onStatus?.("available");
          pairingTopic = /^wc:([^@]+)@/.exec(uri)?.[1];
          if (pairingTopic) {
            live.add(pairingTopic);
            setWaiting(pairingTopic, {
              connectionId: crypto.randomUUID(),
              walletId: context.walletId,
              chains: context.chains,
              expiresAt: Date.now() + PROPOSAL_TTL_MS,
            });
          }
          context.onPairingUri?.(uri);
        }
        raw = await approval();
      } catch (error) {
        const mapped = mapRequestError(error);
        if (mapped.code === "PROVIDER_UNAVAILABLE") options.onStatus?.("unavailable", mapped);
        throw mapped;
      } finally {
        pairing.delete(onRefusal);
        context.signal?.removeEventListener("abort", abandon);
        // Answered one way or the other, or given up on.
        abandon();
      }

      const record = {
        connectionId: crypto.randomUUID(),
        walletId: context.walletId,
        chains: context.chains,
      };
      const session = toSession(raw, record);
      if (context.signal?.aborted || !session.scopes.length) {
        await disconnectTopic(raw.topic).catch(() => {});
        if (context.signal?.aborted) throw canceled();
        throw new ConnectError(
          "UNSUPPORTED_METHOD",
          "The wallet approved no requested chain with a signing method",
        );
      }
      save({ ...records(), [raw.topic]: record });
      return session;
    },

    async restore() {
      const known = records();
      // Nothing to restore or await, so do not contact the relay yet.
      if (!Object.keys(known).length && !Object.keys(waiting()).length) return [];
      const signClient = await client();
      const kept: Record<string, Record_> = {};
      const sessions: ConnectorSession[] = [];
      for (const raw of signClient.session.getAll()) {
        // A session we have no record of was never accepted by this app.
        const record = known[raw.topic];
        if (raw.expiry * 1000 <= Date.now()) continue;
        if (!record) {
          adopt(raw);
          continue;
        }
        kept[raw.topic] = record;
        sessions.push(toSession(raw, record));
      }
      // Reread: a session adopted just above is already saved.
      const current = records();
      for (const topic of Object.keys(known)) if (!kept[topic]) delete current[topic];
      save(current);
      return sessions;
    },

    async disconnect(connectionId) {
      const topic = topicFor(connectionId);
      if (!topic) return;
      forget(topic);
      await disconnectTopic(topic);
    },

    async request({ connectionId, chainId, address, operation, payload }) {
      const signClient = await client();
      const topic = topicFor(connectionId);
      const raw = signClient.session.getAll().find((s) => s.topic === topic);
      if (!topic || !raw) {
        throw new ConnectError("SESSION_REVOKED", "WalletConnect session is gone");
      }
      const scope = readScopes(raw, [chainId], options.adapters)[0];
      const codec = options.adapters.find((a) => a.namespace === namespaceOf(chainId))?.remote[
        operation
      ];
      if (!codec || !scope?.operations.includes(operation)) {
        throw new ConnectError("UNSUPPORTED_METHOD", `${operation} is not approved`);
      }
      if (!scope.accounts.includes(toAccountId(chainId, address))) {
        throw new ConnectError("ACCOUNT_MISMATCH", "Account is no longer approved");
      }
      try {
        const response = await signClient.request({
          topic,
          chainId,
          request: { method: codec.method, params: codec.encode(payload) },
        });
        return codec.decode(response);
      } catch (error) {
        throw mapRequestError(error);
      }
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

function withRelayTimeout<T>(work: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new ConnectError(
          "PROVIDER_UNAVAILABLE",
          "Could not reach the WalletConnect relay. Check the network and project ID.",
        ),
      );
    }, timeoutMs);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

async function createDefaultClient(options: WalletConnectOptions): Promise<SignClientLike> {
  const { SignClient } = await import("@walletconnect/sign-client");
  const client = await SignClient.init({
    projectId: options.projectId,
    // Protocol state from one project ID is never read under another.
    customStoragePrefix: options.projectId,
    metadata: options.metadata,
  });
  return client as unknown as SignClientLike;
}
