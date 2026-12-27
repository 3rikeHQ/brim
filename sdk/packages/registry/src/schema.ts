import type { WalletDescriptor } from "@usebrim/core";

export type Verification = "pending_device_tests" | "device_verified";

export type LinkTemplate = {
  /** Contains `{uri}` exactly once; the SDK substitutes the encoded pairing URI. */
  pair: string;
  /** Brings the wallet forward for a request on an existing session. */
  open: string;
  provenance: string;
  verification: Verification;
};

export type WalletDefinition = WalletDescriptor & {
  aliases: string[];
  homePage: string;
  /** Opens in a web popup: nothing to install. */
  web?: boolean;
  /** Wallet-specific steps shown beside the QR code and copy button. */
  guide?: string;
  mobile: { android: LinkTemplate | null; ios: LinkTemplate | null };
  verification: Verification;
};

/** Reviewed allowlist. Adding a wallet link means adding its prefix here. */
export const ALLOWED_LINK_PREFIXES = ["freighterwallet://", "lobstr://", "scopuly://"];

export function validateWallets(wallets: WalletDefinition[]): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const wallet of wallets) {
    if (!/^[a-z0-9-]+$/.test(wallet.id)) problems.push(`${wallet.id}: invalid id`);
    if (ids.has(wallet.id)) problems.push(`${wallet.id}: duplicate id`);
    ids.add(wallet.id);
    if (!wallet.homePage.startsWith("https://")) problems.push(`${wallet.id}: homePage not https`);
    for (const link of [wallet.mobile.android, wallet.mobile.ios]) {
      if (!link) continue;
      if (link.pair.split("{uri}").length !== 2) {
        problems.push(`${wallet.id}: pair template needs exactly one {uri}`);
      }
      for (const template of [link.pair, link.open]) {
        if (!ALLOWED_LINK_PREFIXES.some((prefix) => template.startsWith(prefix))) {
          problems.push(`${wallet.id}: link prefix not allowlisted`);
        }
      }
    }
  }
  return problems;
}
