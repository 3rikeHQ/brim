import {
  ConnectError,
  toAccountId,
  type ChainId,
  type Connector,
  type ConnectorEvent,
  type ConnectorSession,
} from "@usebrim/core";
import { passphraseFor, STELLAR_PUBNET, STELLAR_TESTNET } from "@usebrim/stellar";

type ApiError = { code: number; message: string };

/** The subset of `@stellar/varial-sdk` the connector uses. */
export type VarialApi = {
  isConnected(): Promise<{ isConnected: boolean; error?: ApiError }>;
  isAllowed(): Promise<{ isAllowed: boolean; error?: ApiError }>;
  requestAccess(): Promise<{ address: string; error?: ApiError }>;
  getAddress(): Promise<{ address: string; error?: ApiError }>;
  getNetwork(): Promise<{ networkPassphrase: string; error?: ApiError }>;
  signTransaction(
    xdr: string,
    opts: { networkPassphrase: string; address: string },
  ): Promise<{ signedTxXdr: string; signerAddress: string; error?: ApiError }>;
  signMessage(
    message: string,
    opts: { networkPassphrase: string; address: string },
  ): Promise<{
    signedMessage: string | Uint8Array | null;
    signerAddress: string;
    error?: ApiError;
  }>;
  disconnect(): Promise<{ error?: ApiError }>;
};

type Storage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export type VarialOptions = { loadApi?: () => Promise<VarialApi>; storage?: Storage };

const CONNECTION_ID = "varial-extension";
const STORAGE_KEY = "brim:varial";
const DETECT_TIMEOUT_MS = 700;

export function createVarialConnector(options: VarialOptions = {}): Connector {
  const listeners = new Set<(event: ConnectorEvent) => void>();
  let apiPromise: Promise<VarialApi> | null = null;
  const storage = () => options.storage ?? globalThis.localStorage;

  const api = () => {
    apiPromise ??= (options.loadApi ?? loadDefaultApi)();
    return apiPromise;
  };

  // The extension exposes one account on the network it is currently set to.
  const session = (address: string, chainId: ChainId): ConnectorSession => ({
    connectionId: CONNECTION_ID,
    walletId: "varial",
    scopes: [
      {
        chainId,
        accounts: [toAccountId(chainId, address)],
        operations: ["signTransaction", "signMessage"],
      },
    ],
  });

  const currentPassphrase = async (wallet: VarialApi): Promise<string> => {
    const result = await wallet.getNetwork();
    check(result.error);
    return result.networkPassphrase;
  };

  return {
    id: "varial-extension",
    transport: "injected",

    async detect(walletId) {
      if (walletId !== "varial" || typeof window === "undefined") return "unavailable";
      // With no extension the SDK waits seconds for a reply. An installed one answers at once.
      const probe = (await api()).isConnected().then((result) => result.isConnected);
      const giveUp = new Promise<false>((resolve) => setTimeout(resolve, DETECT_TIMEOUT_MS, false));
      return (await Promise.race([probe, giveUp])) ? "available" : "unavailable";
    },

    async connect(context) {
      const wallet = await api();
      const access = await wallet.requestAccess();
      check(access.error);
      const passphrase = await currentPassphrase(wallet);
      const chainId = context.chains.find(
        (c) => c.startsWith("stellar:") && passphraseFor(c) === passphrase,
      );
      if (!chainId) {
        throw new ConnectError(
          "CHAIN_MISMATCH",
          "Switch the Varial extension to the requested network and try again",
        );
      }
      storage()?.setItem(STORAGE_KEY, chainId);
      return session(access.address, chainId);
    },

    async restore() {
      const chainId = storage()?.getItem(STORAGE_KEY);
      if (chainId !== STELLAR_TESTNET && chainId !== STELLAR_PUBNET) return [];
      const wallet = await api();
      if (!(await wallet.isConnected()).isConnected) return [];
      // Never prompts: only reads access the user already granted.
      if (!(await wallet.isAllowed()).isAllowed) return [];
      const { address, error } = await wallet.getAddress();
      if (error || !address) return [];
      return [session(address, chainId)];
    },

    async disconnect() {
      storage()?.removeItem(STORAGE_KEY);
      const { error } = await (await api()).disconnect();
      if (error) {
        throw new ConnectError(
          "UNKNOWN",
          "Disconnected here, but Varial may still list this site as allowed",
          { cause: error },
        );
      }
    },

    async request({ chainId, address, operation, payload }) {
      const supported = operation === "signTransaction" || operation === "signMessage";
      if (!supported || typeof payload !== "string") {
        throw new ConnectError("UNSUPPORTED_METHOD", `${operation} is not supported`);
      }
      const wallet = await api();
      const current = await wallet.getAddress();
      check(current.error);
      if (current.address !== address) {
        throw new ConnectError("ACCOUNT_MISMATCH", "Active Varial account changed");
      }
      if (operation === "signMessage") {
        const answer = await wallet.signMessage(payload, {
          networkPassphrase: passphraseFor(chainId),
          address,
        });
        check(answer.error);
        return {
          signedMessage: base64(answer.signedMessage),
          signerAddress: answer.signerAddress,
        };
      }
      const result = await wallet.signTransaction(payload, {
        networkPassphrase: passphraseFor(chainId),
        address,
      });
      check(result.error);
      return { signedTxXdr: result.signedTxXdr, signerAddress: result.signerAddress };
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** Older extensions answer with bytes, newer ones with base64. */
function base64(signature: string | Uint8Array | null): string {
  if (typeof signature === "string") return signature;
  return signature ? btoa(String.fromCharCode(...signature)) : "";
}

function check(error: ApiError | undefined): void {
  if (!error) return;
  const code = error.code === -4 ? "USER_REJECTED" : "UNKNOWN";
  throw new ConnectError(code, error.message, { cause: error });
}

async function loadDefaultApi(): Promise<VarialApi> {
  const module = (await import("@stellar/varial-sdk")) as unknown as VarialApi & {
    default?: VarialApi;
  };
  return module.default ?? module;
}
