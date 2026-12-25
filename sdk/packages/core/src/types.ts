import type { AccountId, ChainId } from "./caip.js";

export type Operation =
  | "signTransaction"
  | "sendTransaction"
  | "signAndSendTransaction"
  | "signMessage"
  | "signTypedData"
  | "signAuthEntry";

export type Transport = "injected" | "walletconnect" | "custom";

/** What a wallet actually approved on one chain, never what was asked for or advertised. */
export type Scope = {
  chainId: ChainId;
  accounts: AccountId[];
  operations: Operation[];
};

export type Connection = {
  /** Local opaque id for this connection instance. Never a protocol session topic. */
  connectionId: string;
  connectorId: string;
  /** The wallet the user selected. Not proof of which wallet actually approved. */
  walletId: string;
  transport: Transport;
  /** Unverified name reported by the peer. */
  peerName?: string;
  scopes: Scope[];
  expiresAt?: number;
  /** Raised on every change to scopes, so captured requests can detect it. */
  revision: number;
};

/** The same account reached through two connections is two selectable references. */
export type AccountRef = { connectionId: string; accountId: AccountId };

/** Every request names its account and chain. There is no global current wallet. */
export type SigningTarget = AccountRef & { chainId: ChainId };

export type ConnectorSession = Omit<Connection, "revision" | "connectorId" | "transport">;

export type ConnectContext = {
  walletId: string;
  chains: ChainId[];
  onPairingUri?: (uri: string) => void;
  signal?: AbortSignal;
};

export type ConnectorRequest = {
  connectionId: string;
  chainId: ChainId;
  address: string;
  operation: Operation;
  payload: unknown;
};

export type ConnectorEvent =
  | { type: "updated"; session: ConnectorSession }
  /** Approved for a request made before the page was reloaded. */
  | { type: "added"; session: ConnectorSession }
  | { type: "ended"; connectionId: string; reason: "disconnected" | "expired" }
  | { type: "error"; error: Error };

/** A transport. It knows nothing about chain payloads beyond what an adapter gives it. */
export interface Connector {
  readonly id: string;
  readonly transport: Transport;
  detect(walletId: string): Promise<"available" | "unavailable" | "unknown">;
  connect(context: ConnectContext): Promise<ConnectorSession>;
  restore(): Promise<ConnectorSession[]>;
  disconnect(connectionId: string): Promise<void>;
  request(request: ConnectorRequest): Promise<unknown>;
  subscribe(listener: (event: ConnectorEvent) => void): () => void;
}

export type WalletDescriptor = {
  id: string;
  name: string;
  transports: Transport[];
  chains: ChainId[];
};
