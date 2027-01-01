import type { AlbedoIntent } from "@albedo-link/intent";
import type { ChainId } from "@usebrim/core";
import { STELLAR_PUBNET, STELLAR_TESTNET } from "@usebrim/stellar";
import { createDirectConnector, type DirectWallet } from "./direct.js";
import { metamaskAddress, metamaskInstalled, metamaskSign } from "./metamask.js";

const BOTH: ChainId[] = [STELLAR_PUBNET, STELLAR_TESTNET];

type StellarProvider = {
  getPublicKey?: () => Promise<string>;
  getAddress?: () => Promise<{ address: string }>;
  signTransaction: (...args: unknown[]) => Promise<unknown>;
};
type Injected = {
  rabet?: {
    connect(): Promise<{ publicKey: string }>;
    sign(xdr: string, network: string): Promise<{ xdr: string }>;
  };
  hanaWallet?: { stellar?: StellarProvider };
  kleverWallet?: { stellar?: StellarProvider };
  $onekey?: {
    stellar?: {
      getPublicKey(): Promise<string>;
      signTransaction(xdr: string, options: SignOptions): Promise<{ signedTxXdr: string }>;
    };
  };
  bitkeep?: {
    stellar?: {
      connect(): Promise<string>;
      signTransaction(xdr: string, options: SignOptions): Promise<string>;
    };
  };
  FordefiProviders?: { StellarProvider?: unknown };
  noir?: { stellar?: Sep43Provider & { isNoir?: boolean } };
  cactuslink_stellar?: Sep43Provider;
  scopuly?: Sep43Provider & { isScopuly?: boolean };
};
const injected = () => window as unknown as Injected;

type SignOptions = { address: string; networkPassphrase: string };
/** SEP-43 providers answer with an `error` field instead of throwing. */
type Answer<T> = Promise<T & { error?: unknown }>;
type Sep43Provider = {
  requestAccess(): Answer<{ address?: string }>;
  getAddress(): Answer<{ address?: string }>;
  signTransaction(
    xdr: string,
    options: SignOptions,
  ): Answer<{ signedTxXdr?: string; signedXDR?: string }>;
};

async function unwrap<T>(answer: Answer<T>): Promise<T> {
  const result = await answer;
  const { error } = result;
  if (error) throw typeof error === "string" ? new Error(error) : error;
  return result;
}

function sep43(walletId: string, provider: () => Sep43Provider | undefined): DirectWallet {
  return {
    walletId,
    chains: BOTH,
    detect: async () => Boolean(provider()),
    async getAddress() {
      const access = await unwrap(provider()!.requestAccess());
      return access.address || (await unwrap(provider()!.getAddress())).address || "";
    },
    async sign(xdr, { address, passphrase }) {
      const signed = await unwrap(
        provider()!.signTransaction(xdr, { address, networkPassphrase: passphrase }),
      );
      // Scopuly names it `signedXDR` in some versions.
      const result = signed.signedTxXdr || signed.signedXDR;
      if (!result) throw new Error("The wallet returned no signed transaction");
      return result;
    },
  };
}

/**
 * Fordefi puts a marker on the page and listens for the Freighter extension's messages.
 * The marker tells it apart from Varial, which speaks the same messages.
 */
function fordefiRequest<T>(type: string, data: Record<string, unknown> = {}): Promise<T> {
  const messageId = Math.floor(Math.random() * 2 ** 31);
  return new Promise((resolve, reject) => {
    const answer = (event: MessageEvent) => {
      const reply = event.data as { source?: string; messagedId?: number; apiError?: unknown };
      if (event.source !== window || reply?.source !== "FREIGHTER_EXTERNAL_MSG_RESPONSE") return;
      // The protocol really does spell it "messagedId" in replies.
      if (reply.messagedId !== messageId) return;
      window.removeEventListener("message", answer);
      if (reply.apiError) reject(reply.apiError);
      else resolve(reply as T);
    };
    window.addEventListener("message", answer);
    window.postMessage(
      { source: "FREIGHTER_EXTERNAL_MSG_REQUEST", messageId, type, ...data },
      window.location.origin,
    );
  });
}

/** Scopuly announces its provider, which can be after the page asks. */
async function scopulyReady(): Promise<boolean> {
  if (!injected().scopuly) {
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        window.removeEventListener("scopuly#initialized", done);
        resolve();
      };
      const timer = setTimeout(done, 500);
      window.addEventListener("scopuly#initialized", done);
    });
  }
  return Boolean(injected().scopuly?.isScopuly);
}

// Its types describe the object but not how it is exported.
const albedo = async () =>
  ((await import("@albedo-link/intent")) as unknown as { default: AlbedoIntent }).default;
const xbull = async () => (await import("@creit.tech/xbull-wallet-connect")).xBullWalletConnect;
const lobstr = () => import("@lobstrco/signer-extension-api");

export const directWallets: DirectWallet[] = [
  {
    walletId: "lobstr",
    chains: [STELLAR_PUBNET],
    detect: async () => (await lobstr()).isConnected(),
    getAddress: async () => (await lobstr()).getPublicKey(),
    sign: async (xdr) => (await lobstr()).signTransaction(xdr),
  },
  {
    walletId: "xbull",
    chains: BOTH,
    // Opens the extension or xbull.app, so there is nothing to install.
    detect: async () => Boolean(await xbull()),
    async getAddress() {
      const Bridge = await xbull();
      const bridge = new Bridge();
      try {
        return await bridge.connect();
      } finally {
        bridge.closeConnections();
      }
    },
    async sign(xdr, { address, passphrase }) {
      const Bridge = await xbull();
      const bridge = new Bridge();
      try {
        return await bridge.sign({ xdr, publicKey: address, network: passphrase });
      } finally {
        bridge.closeConnections();
      }
    },
  },
  {
    walletId: "albedo",
    chains: BOTH,
    // A web page of its own: there is nothing to install.
    detect: async () => Boolean(await albedo()),
    getAddress: async () => (await (await albedo()).publicKey({})).pubkey,
    async sign(xdr, { address, passphrase }) {
      const network = passphrase.startsWith("Public") ? "public" : "testnet";
      return (await (await albedo()).tx({ xdr, pubkey: address, network })).signed_envelope_xdr;
    },
  },
  {
    walletId: "rabet",
    chains: BOTH,
    detect: async () => Boolean(injected().rabet),
    getAddress: async () => (await injected().rabet!.connect()).publicKey,
    async sign(xdr, { passphrase }) {
      const network = passphrase.startsWith("Public") ? "mainnet" : "testnet";
      return (await injected().rabet!.sign(xdr, network)).xdr;
    },
  },
  {
    walletId: "hana",
    chains: BOTH,
    detect: async () => Boolean(injected().hanaWallet?.stellar),
    getAddress: async () => injected().hanaWallet!.stellar!.getPublicKey!(),
    sign: async (xdr, { address, passphrase }) =>
      (await injected().hanaWallet!.stellar!.signTransaction({
        xdr,
        accountToSign: address,
        networkPassphrase: passphrase,
      })) as string,
  },
  {
    walletId: "klever",
    chains: BOTH,
    detect: async () => Boolean(injected().kleverWallet?.stellar),
    getAddress: async () => (await injected().kleverWallet!.stellar!.getAddress!()).address,
    async sign(xdr, { address, passphrase }) {
      const signed = await injected().kleverWallet!.stellar!.signTransaction(xdr, {
        address,
        networkPassphrase: passphrase,
      });
      return (signed as { signedTxXdr: string }).signedTxXdr;
    },
  },
  {
    walletId: "onekey",
    chains: BOTH,
    detect: async () => Boolean(injected().$onekey?.stellar),
    getAddress: async () => injected().$onekey!.stellar!.getPublicKey(),
    sign: async (xdr, { address, passphrase }) =>
      (
        await injected().$onekey!.stellar!.signTransaction(xdr, {
          address,
          networkPassphrase: passphrase,
        })
      ).signedTxXdr,
  },
  {
    walletId: "bitget",
    chains: BOTH,
    detect: async () => Boolean(injected().bitkeep?.stellar),
    getAddress: async () => injected().bitkeep!.stellar!.connect(),
    sign: async (xdr, { address, passphrase }) =>
      injected().bitkeep!.stellar!.signTransaction(xdr, {
        address,
        networkPassphrase: passphrase,
      }),
  },
  {
    walletId: "fordefi",
    chains: BOTH,
    detect: async () => Boolean(injected().FordefiProviders?.StellarProvider),
    getAddress: async () =>
      (await fordefiRequest<{ publicKey: string }>("REQUEST_ACCESS")).publicKey,
    async sign(xdr, { address, passphrase }) {
      const { signedTransaction } = await fordefiRequest<{ signedTransaction?: string }>(
        "SUBMIT_TRANSACTION",
        { transactionXdr: xdr, networkPassphrase: passphrase, accountToSign: address },
      );
      if (!signedTransaction) throw new Error("The wallet returned no signed transaction");
      return signedTransaction;
    },
  },
  sep43("noir", () => (injected().noir?.stellar?.isNoir ? injected().noir!.stellar : undefined)),
  sep43("cactuslink", () => injected().cactuslink_stellar),
  { ...sep43("scopuly", () => injected().scopuly), detect: scopulyReady },
  {
    walletId: "metamask",
    chains: [STELLAR_PUBNET],
    detect: metamaskInstalled,
    getAddress: metamaskAddress,
    sign: metamaskSign,
  },
];

export const createDirectConnectors = () =>
  directWallets.map((wallet) => createDirectConnector(wallet));
