import {
  createDirectConnectors,
  createPasskeyConnector,
  createVarialConnector,
  PASSKEY_WALLET,
} from "@usebrim/connector-injected";
import type { ProjectNetwork } from "@usebrim/contracts";
import type { ChainAdapter, ChainId, Connector, WalletDescriptor } from "@usebrim/core";
import { wallets } from "@usebrim/registry";
import { STELLAR_PUBNET, STELLAR_TESTNET, stellarAdapter } from "@usebrim/stellar";

/** What an adapter is told about the app it is set up for. */
export type AdapterContext = {
  projectId: string;
  passkeyWallet?: boolean | { url: string };
};

/**
 * Everything Brim needs to speak one blockchain. Stellar is the first; another chain is
 * another one of these, and nothing else in the SDK changes.
 */
export type BrimAdapter = {
  /** How this chain's payloads and signatures are checked. */
  rules: ChainAdapter;
  /** The chain ID behind each of a project's networks. */
  networks: Partial<Record<ProjectNetwork, ChainId>>;
  /** The wallets people can choose. */
  wallets(context: AdapterContext): readonly WalletDescriptor[];
  /** How those wallets are reached on this page. WalletConnect is added by Brim. */
  connectors(context: AdapterContext): Connector[];
};

export function stellar(): BrimAdapter {
  return {
    rules: stellarAdapter(),
    networks: { mainnet: STELLAR_PUBNET, testnet: STELLAR_TESTNET },
    wallets: ({ passkeyWallet }) => (passkeyWallet ? [PASSKEY_WALLET, ...wallets] : wallets),
    connectors: ({ projectId, passkeyWallet }) => [
      createVarialConnector(),
      ...createDirectConnectors(),
      ...(passkeyWallet
        ? [
            createPasskeyConnector({
              projectId,
              ...(passkeyWallet === true ? {} : passkeyWallet),
            }),
          ]
        : []),
    ],
  };
}
