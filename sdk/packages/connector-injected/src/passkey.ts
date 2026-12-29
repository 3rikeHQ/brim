import {
  ConnectError,
  toAccountId,
  type ChainId,
  type Connector,
  type ConnectorSession,
  type WalletDescriptor,
} from "@usebrim/core";
import { STELLAR_TESTNET } from "@usebrim/stellar";

/*
 * The Brim passkey wallet: a page at its own address that makes and unlocks a wallet with
 * Face ID or a fingerprint. It is opened as a popup, asked one thing, and closed. The keys
 * never reach this page. Testnet only for now.
 */
export const PASSKEY_WALLET: WalletDescriptor = {
  id: "passkey",
  name: "Passkey",
  transports: ["injected"],
  chains: [STELLAR_TESTNET],
};

export const PASSKEY_WALLET_URL = "https://wallet.getbrim.xyz";

type Storage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export type PasskeyOptions = { url?: string; storage?: Storage };

type Answer = {
  result?: Record<string, string>;
  error?: { code: ConnectError["code"]; message: string };
};

const CONNECTION_ID = "passkey-popup";
const STORAGE_KEY = "brim:passkey";

export function createPasskeyConnector(options: PasskeyOptions = {}): Connector {
  const url = new URL(options.url ?? PASSKEY_WALLET_URL);
  const storage = () => options.storage ?? globalThis.localStorage;

  /** Opens the wallet, asks it one thing and closes it. */
  function ask(request: object, signal?: AbortSignal): Promise<Record<string, string>> {
    // Browsers only open a window soon after a click, so this comes before any waiting.
    const popup = window.open(url.href, "brim-wallet", "popup,width=420,height=720");
    if (!popup) {
      return Promise.reject(
        new ConnectError(
          "PROVIDER_UNAVAILABLE",
          "The browser blocked the wallet window. Try again straight from a click.",
        ),
      );
    }
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const watch = setInterval(() => {
        if (popup.closed) end(new ConnectError("USER_REJECTED", "The wallet window was closed"));
      }, 400);
      const cancel = () => end(new ConnectError("USER_CANCELED", "Canceled"));

      function end(error: ConnectError | null, result?: Record<string, string>) {
        clearInterval(watch);
        window.removeEventListener("message", listen);
        signal?.removeEventListener("abort", cancel);
        popup!.close();
        if (error) reject(error);
        else resolve(result!);
      }

      function listen(event: MessageEvent) {
        // Anyone can post to this page. Only the window we opened, still on the wallet, counts.
        if (event.source !== popup || event.origin !== url.origin) return;
        const data = event.data as ({ type?: string; id?: string } & Answer) | null;
        if (data?.type === "ready") {
          popup!.postMessage({ brim: 1, type: "request", id, ...request }, url.origin);
        } else if (data?.type === "response" && data.id === id) {
          if (data.error) end(new ConnectError(data.error.code, data.error.message));
          else if (data.result) end(null, data.result);
          else end(new ConnectError("INVALID_RESPONSE", "The wallet sent no result"));
        }
      }

      window.addEventListener("message", listen);
      signal?.addEventListener("abort", cancel);
      if (signal?.aborted) cancel();
    });
  }

  const session = (address: string, chainId: ChainId): ConnectorSession => ({
    connectionId: CONNECTION_ID,
    walletId: PASSKEY_WALLET.id,
    scopes: [
      {
        chainId,
        accounts: [toAccountId(chainId, address)],
        operations: ["signTransaction", "signMessage"],
      },
    ],
  });

  return {
    id: CONNECTION_ID,
    transport: "injected",

    async detect(walletId) {
      const passkeys = typeof window !== "undefined" && "PublicKeyCredential" in window;
      return walletId === PASSKEY_WALLET.id && passkeys ? "available" : "unavailable";
    },

    async connect(context) {
      if (!context.chains.includes(STELLAR_TESTNET)) {
        throw new ConnectError("UNSUPPORTED_CHAIN", "Passkey wallets are testnet only for now");
      }
      const { address } = await ask({ method: "connect", network: "testnet" }, context.signal);
      if (!address) throw new ConnectError("INVALID_RESPONSE", "The wallet shared no address");
      storage()?.setItem(STORAGE_KEY, address);
      return session(address, STELLAR_TESTNET);
    },

    async restore() {
      const address = storage()?.getItem(STORAGE_KEY);
      return address ? [session(address, STELLAR_TESTNET)] : [];
    },

    async disconnect() {
      storage()?.removeItem(STORAGE_KEY);
    },

    async request({ chainId, address, operation, payload }) {
      if (chainId !== STELLAR_TESTNET) {
        throw new ConnectError("UNSUPPORTED_CHAIN", "Passkey wallets are testnet only for now");
      }
      const common = { network: "testnet", address };
      if (operation === "signTransaction") {
        const xdr = typeof payload === "string" ? payload : (payload as { xdr?: string }).xdr;
        return ask({ method: operation, xdr, ...common });
      }
      if (operation === "signMessage") {
        const message =
          typeof payload === "string" ? payload : (payload as { message?: string }).message;
        return ask({ method: operation, message, ...common });
      }
      throw new ConnectError("UNSUPPORTED_METHOD", `${operation} is not supported`);
    },

    // Nothing changes behind the app's back: the wallet only speaks when asked.
    subscribe: () => () => {},
  };
}
