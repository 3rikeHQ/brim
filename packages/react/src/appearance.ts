import type { CSSProperties } from "react";

/** The elements of the built-in UI that can take your own class names. */
export type Part =
  | "modal"
  | "panel"
  | "header"
  | "title"
  | "walletList"
  | "wallet"
  | "primaryButton"
  | "secondaryButton"
  | "qr"
  | "error"
  | "button";

export type ThemeVariables = {
  /** The header block and highlights. */
  "--rike-accent"?: string;
  /** Text on top of the accent colour. Black or white is chosen when unset. */
  "--rike-accent-text"?: string;
  /** The network chip. */
  "--rike-highlight"?: string;
  "--rike-background"?: string;
  "--rike-text"?: string;
  /** A colour blended into the background and surfaces. */
  "--rike-color-mix"?: string;
  /** How much of it, 0 to 40 (percent). */
  "--rike-color-mix-strength"?: number;
  "--rike-font-family"?: string;
  /** Every text size scales from this. 16px by default. */
  "--rike-font-size-master"?: string;
  /** Every corner scales from this. 4px by default; "0px" squares everything. */
  "--rike-border-radius-master"?: string;
  /** A hex colour. It must stay dark: the code is always drawn on white. */
  "--rike-qr-color"?: string;
};

export type Appearance = {
  /** "auto" follows the page's colour scheme. */
  themeMode?: "light" | "dark" | "auto";
  themeVariables?: ThemeVariables;
  /** Heading above the wallet list. */
  title?: string;
  /** Your app's logo, shown above the wallet list. */
  logoUrl?: string;
  /** Wallet IDs to list first, in this order. */
  featuredWalletIds?: string[];
  /** When set, only these wallets are listed. */
  includeWalletIds?: string[];
  excludeWalletIds?: string[];
  /** Image URL by wallet ID. No wallet logos are bundled. */
  walletImages?: Record<string, string>;
  /**
   * Show the XLM balance in the account popup. On by default; it asks Stellar's
   * public Horizon server about the connected address.
   */
  enableBalance?: boolean;
  /** The "Get a wallet" screen. On by default. */
  enableWalletGuide?: boolean;
  termsConditionsUrl?: string;
  privacyPolicyUrl?: string;
  classNames?: Partial<Record<Part, string>>;
  /** Leaves out the built-in CSS. The `rike-*` class names remain. */
  unstyled?: boolean;
};

export const classFor = (appearance: Appearance, part: Part, base: string) =>
  [base, appearance.classNames?.[part]].filter(Boolean).join(" ");

export const isListed = (appearance: Appearance, walletId: string) =>
  (appearance.includeWalletIds?.includes(walletId) ?? true) &&
  !appearance.excludeWalletIds?.includes(walletId);

export function themeStyle(appearance: Appearance): CSSProperties {
  const { themeMode = "auto", themeVariables = {} } = appearance;
  const style: Record<string, string> = {};
  if (themeMode !== "auto") style.colorScheme = themeMode;
  for (const [name, value] of Object.entries(themeVariables)) {
    if (value === undefined) continue;
    style[name] = name === "--rike-color-mix-strength" ? `${value}%` : String(value);
  }
  return style as CSSProperties;
}
