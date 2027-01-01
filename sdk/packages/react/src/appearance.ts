import type { CSSProperties } from "react";

/** The elements of the built-in UI that can take your own class names. */
export type Part =
  | "modal"
  | "panel"
  | "header"
  | "title"
  | "walletList"
  | "search"
  | "wallet"
  | "primaryButton"
  | "secondaryButton"
  | "qr"
  | "error"
  | "button";

export type ThemeVariables = {
  /** The header block and highlights. */
  "--brim-accent"?: string;
  /** Text on top of the accent colour. Black or white is chosen when unset. */
  "--brim-accent-text"?: string;
  /** The network chip. */
  "--brim-highlight"?: string;
  "--brim-background"?: string;
  "--brim-text"?: string;
  /** Fields and hovered rows. Blended from the text and background when unset. */
  "--brim-surface"?: string;
  /** Borders. Blended from the text and background when unset. */
  "--brim-border"?: string;
  /** The ring around a focused control. */
  "--brim-outline"?: string;
  /** A colour blended into the background and surfaces. */
  "--brim-color-mix"?: string;
  /** How much of it, 0 to 40 (percent). */
  "--brim-color-mix-strength"?: number;
  "--brim-font-family"?: string;
  /** Every text size scales from this. 16px by default. */
  "--brim-font-size-master"?: string;
  /** Every corner scales from this. 4px by default; "0px" squares everything. */
  "--brim-border-radius-master"?: string;
  /** A hex colour. It must stay dark: the code is always drawn on white. */
  "--brim-qr-color"?: string;
};

/** How people may sign in. */
export type LoginMethod = "wallet" | "passkey";

export type Appearance = {
  /**
   * Which ways in are listed, and which comes first. Without "wallet" only the passkey is
   * offered. The passkey itself is switched on by `passkeyWallet` (BrimProvider does both).
   */
  loginMethods?: LoginMethod[];
  /** "auto" follows the page's colour scheme. */
  themeMode?: "light" | "dark" | "auto";
  themeVariables?: ThemeVariables;
  /** Heading above the wallet list. */
  title?: string;
  /** Your app's logo, shown above the wallet list. */
  logoUrl?: string;
  /**
   * The wallets on the first screen, in this order. The rest are under "More wallets",
   * with a search box. A detected or last used wallet is always on the first screen.
   */
  featuredWalletIds?: string[];
  /** When set, only these wallets are listed. */
  includeWalletIds?: string[];
  excludeWalletIds?: string[];
  /** Image URL by wallet ID, in place of the bundled logo. */
  walletImages?: Record<string, string>;
  /**
   * Show the XLM balance in the account popup. On by default; it asks Stellar's
   * public Horizon server about the connected address.
   */
  enableBalance?: boolean;
  /** The "Get a wallet" screen. On by default. */
  enableWalletGuide?: boolean;
  /** Let users review and submit an SDK log report from the connect screen. Off by default. */
  enableDiagnosticLogs?: boolean;
  termsConditionsUrl?: string;
  privacyPolicyUrl?: string;
  classNames?: Partial<Record<Part, string>>;
  /** Leaves out the built-in CSS. The `brim-*` class names remain. */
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
    style[name] = name === "--brim-color-mix-strength" ? `${value}%` : String(value);
  }
  return style as CSSProperties;
}
