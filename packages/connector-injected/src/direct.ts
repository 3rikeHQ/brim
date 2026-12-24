import {
  ConnectError,
  toAccountId,
  type ChainId,
  type Connector,
  type ConnectorEvent,
  type ConnectorSession,
} from "@3rike-connect/core";
import { passphraseFor, STELLAR_PUBNET, STELLAR_TESTNET } from "@3rike-connect/stellar";

/** A wallet reached without the relay: a browser extension or its own web popup. */
export type DirectWallet = {
  walletId: string;
  chains: ChainId[];
  /** Also the moment to load code, so that connecting can open a popup at once. */
  detect(): Promise<boolean>;
  getAddress(): Promise<string>;
  /** Returns the signed XDR. */
  sign(xdr: string, context: { address: string; passphrase: string }): Promise<string>;
};

type Storage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

const DETECT_TIMEOUT_MS = 700;

export function createDirectConnector(
  wallet: DirectWallet,
  options: { storage?: Storage } = {},
): Connector {
  const listeners = new Set<(event: ConnectorEvent) => void>();
  const storage = () => options.storage ?? globalThis.localStorage;
  const connectionId = `${wallet.walletId}-direct`;
  // Only the public address is kept. Every signature is checked against it.
  const key = `3rike-connect:${wallet.walletId}`;

  const session = (address: string, chainId: ChainId): ConnectorSession => ({
    connectionId,
    walletId: wallet.walletId,
    scopes: [
      { chainId, accounts: [toAccountId(chainId, address)], operations: ["signTransaction"] },
    ],
  });

  const installed = async () => {
    if (typeof window === "undefined") return false;
    const giveUp = new Promise<false>((resolve) => setTimeout(resolve, DETECT_TIMEOUT_MS, false));
    return Promise.race([wallet.detect(), giveUp]);
  };

  return {
    id: connectionId,
    transport: "injected",

    async detect(walletId) {
      if (walletId !== wallet.walletId) return "unavailable";
      return (await installed()) ? "available" : "unavailable";
    },

    async connect(context) {
      const chainId = context.chains.find(
        (c) => (c === STELLAR_PUBNET || c === STELLAR_TESTNET) && wallet.chains.includes(c),
      );
      if (!chainId) {
        throw new ConnectError("UNSUPPORTED_CHAIN", `${wallet.walletId} does not list this chain`);
      }
      const address = await wallet.getAddress().catch((error: unknown) => {
        throw mapError(error);
      });
      if (!address) throw new ConnectError("USER_REJECTED", "The wallet shared no account");
      storage()?.setItem(key, JSON.stringify({ chainId, address }));
      return session(address, chainId);
    },

    async restore() {
      let saved: { chainId?: ChainId; address?: string };
      try {
        saved = JSON.parse(storage()?.getItem(key) ?? "{}");
      } catch {
        return [];
      }
      const { chainId, address } = saved;
      if (!chainId || !address || !(await installed())) return [];
      return [session(address, chainId)];
    },

    async disconnect() {
      storage()?.removeItem(key);
    },

    async request({ chainId, address, operation, payload }) {
      if (operation !== "signTransaction" || typeof payload !== "string") {
        throw new ConnectError("UNSUPPORTED_METHOD", `${operation} is not supported`);
      }
      try {
        const signedTxXdr = await wallet.sign(payload, {
          address,
          passphrase: passphraseFor(chainId),
        });
        return { signedTxXdr, signerAddress: address };
      } catch (error) {
        throw mapError(error);
      }
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** Each wallet words a refusal its own way. */
function mapError(error: unknown): ConnectError {
  if (error instanceof ConnectError) return error;
  const message = String((error as { message?: unknown })?.message ?? error);
  const refused = /reject|declin|cancel|denied|closed/i.test(message);
  return new ConnectError(refused ? "USER_REJECTED" : "UNKNOWN", message, { cause: error });
}
