import type { AlbedoIntent } from "@albedo-link/intent";
import type { ChainId } from "@3rike-connect/core";
import { STELLAR_PUBNET, STELLAR_TESTNET } from "@3rike-connect/stellar";
import { createDirectConnector, type DirectWallet } from "./direct.js";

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
};
const injected = () => window as unknown as Injected;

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
];

export const createDirectConnectors = () =>
  directWallets.map((wallet) => createDirectConnector(wallet));
