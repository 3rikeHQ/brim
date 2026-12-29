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
 * Face ID or a fingerprint. It is shown in a modal over the app (or in a window), asked one
 * thing, and closed. The keys never reach this page. Testnet only for now.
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

/** With a `projectId` the wallet is a modal on the page; without one, a window. */
export type PasskeyOptions = { url?: string; storage?: Storage; projectId?: string };

type Answer = {
  result?: Record<string, string>;
  error?: { code: ConnectError["code"]; message: string };
};

const CONNECTION_ID = "passkey-popup";
const STORAGE_KEY = "brim:passkey";

/**
 * The wallet over the page, in the top layer. "Open in a window" is for where a frame cannot
 * work: a site the project does not list, a strict content policy, or an older browser.
 */
function showModal(source: URL, actions: { close(): void; window(): void }) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text = "") => {
    const element = document.createElement(tag);
    // Set through the CSS object model, which a strict content policy allows.
    element.style.cssText = css;
    element.textContent = text;
    return element;
  };
  const dialog = make(
    "dialog",
    "padding:0;border:0;border-radius:16px;overflow:hidden;background:#fff;color:#14120b;" +
      "width:min(420px,calc(100vw - 24px));height:min(640px,calc(100dvh - 24px));" +
      "box-shadow:0 0 0 100vmax rgba(0,0,0,.45),0 24px 60px rgba(0,0,0,.35)",
  );
  dialog.setAttribute("aria-label", "Brim wallet");
  const column = make("div", "display:flex;flex-direction:column;height:100%");
  const bar = make(
    "div",
    "display:flex;align-items:center;gap:8px;padding:8px 12px;font:13px system-ui,sans-serif;" +
      "border-bottom:1px solid #eee",
  );
  const plain = "border:0;background:none;cursor:pointer;font:inherit;color:inherit;padding:6px";
  const other = make("button", plain + ";text-decoration:underline", "Open in a window");
  const close = make("button", plain + ";font-size:20px;line-height:1", "×");
  close.setAttribute("aria-label", "Close");
  other.type = close.type = "button";
  other.onclick = actions.window;
  close.onclick = actions.close;
  dialog.oncancel = (event) => {
    event.preventDefault();
    actions.close();
  };
  const frame = make("iframe", "flex:1;width:100%;border:0");
  frame.title = "Brim wallet";
  frame.allow = "publickey-credentials-get; publickey-credentials-create";
  frame.src = source.href;
  bar.append(make("strong", "flex:1", source.host), other, close);
  column.append(bar, frame);
  dialog.append(column);
  document.body.append(dialog);
  if (dialog.showModal) dialog.showModal();
  else dialog.setAttribute("open", "");
  /** The wallet will not load here, so all that is left is its own window. */
  function unavailable() {
    const open = make(
      "button",
      "margin:auto;padding:14px 20px;border:0;border-radius:12px;cursor:pointer;" +
        "background:#ffc83d;color:#14120b;font:600 15px system-ui,sans-serif",
      "Open the wallet",
    );
    open.type = "button";
    open.onclick = actions.window;
    other.remove();
    frame.replaceWith(open);
  }
  return { frame, unavailable, remove: () => dialog.remove() };
}

export function createPasskeyConnector(options: PasskeyOptions = {}): Connector {
  const url = new URL(options.url ?? PASSKEY_WALLET_URL);
  const storage = () => options.storage ?? globalThis.localStorage;

  const blocked = () =>
    new ConnectError(
      "PROVIDER_UNAVAILABLE",
      "The browser blocked the wallet window. Try again straight from a click.",
    );
  const openWindow = () => window.open(url.href, "brim-wallet", "popup,width=420,height=720");

  /** Shows the wallet, asks it one thing and closes it. */
  function ask(request: object, signal?: AbortSignal): Promise<Record<string, string>> {
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      let popup: Window | null = null;
      let watch: ReturnType<typeof setInterval> | undefined;
      let modal: ReturnType<typeof showModal> | undefined;
      const cancel = () => end(new ConnectError("USER_CANCELED", "Canceled"));

      function end(error: ConnectError | null, result?: Record<string, string>) {
        clearInterval(watch);
        window.removeEventListener("message", listen);
        signal?.removeEventListener("abort", cancel);
        modal?.remove();
        popup?.close();
        if (error) reject(error);
        else resolve(result!);
      }

      function listen(event: MessageEvent) {
        // Anyone can post to this page. Only what we opened, still on the wallet, counts.
        const wallet = popup ?? modal?.frame.contentWindow;
        if (!wallet || event.source !== wallet || event.origin !== url.origin) return;
        const data = event.data as ({ type?: string; id?: string } & Answer) | null;
        if (data?.type === "ready") {
          wallet.postMessage({ brim: 1, type: "request", id, ...request }, url.origin);
        } else if (data?.type === "unavailable") {
          modal?.unavailable();
        } else if (data?.type === "response" && data.id === id) {
          if (data.error) end(new ConnectError(data.error.code, data.error.message));
          else if (data.result) end(null, data.result);
          else end(new ConnectError("INVALID_RESPONSE", "The wallet sent no result"));
        }
      }

      // Browsers only open a window soon after a click, so this comes before any waiting.
      function useWindow() {
        popup = openWindow();
        modal?.remove();
        modal = undefined;
        if (!popup) return end(blocked());
        watch = setInterval(() => {
          if (popup!.closed) end(new ConnectError("USER_REJECTED", "The wallet window was closed"));
        }, 400);
      }

      window.addEventListener("message", listen);
      signal?.addEventListener("abort", cancel);
      if (signal?.aborted) return cancel();
      if (!options.projectId) return useWindow();
      const source = new URL("/frame", url);
      source.searchParams.set("project", options.projectId);
      source.searchParams.set("site", location.origin);
      modal = showModal(source, {
        close: () => end(new ConnectError("USER_REJECTED", "The wallet was closed")),
        window: useWindow,
      });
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
