import type { ChainId } from "@usebrim/core";
import type { ConnectOptions } from "@usebrim/sdk";
import type { ReactNode } from "react";
import type { Appearance, LoginMethod, ThemeVariables } from "./appearance.js";
import { ConnectProvider } from "./provider.js";

export const networks = {
  mainnet: "stellar:pubnet",
  testnet: "stellar:testnet",
} as const satisfies Record<string, ChainId>;

/** The usual settings by plain names. `themeVariables` still works, and wins. */
export type BrimAppearance = Appearance & {
  /** Your app's logo. */
  logo?: string;
  accentColor?: string;
  textColor?: string;
  background?: string;
  fieldBackground?: string;
  borderColor?: string;
  outlineColor?: string;
  fontFamily?: string;
  /** Every corner scales from this. "4px" by default. */
  cornerRadius?: string;
};

export type BrimConfig = Omit<ConnectOptions, "chains" | "passkeyWallet"> & {
  /** The first is the default. */
  networks: ChainId[];
  /** In the order to show them. Wallets only, unless set. "passkey" is testnet only. */
  loginMethods?: LoginMethod[];
  appearance?: BrimAppearance;
};

const COLOURS = {
  accentColor: "--brim-accent",
  textColor: "--brim-text",
  background: "--brim-background",
  fieldBackground: "--brim-surface",
  borderColor: "--brim-border",
  outlineColor: "--brim-outline",
  fontFamily: "--brim-font-family",
  cornerRadius: "--brim-border-radius-master",
} as const satisfies Record<string, keyof ThemeVariables>;

function toAppearance(given: BrimAppearance, loginMethods: LoginMethod[]): Appearance {
  const themeVariables: Record<string, unknown> = {};
  for (const [name, variable] of Object.entries(COLOURS)) {
    const value = given[name as keyof typeof COLOURS];
    if (value) themeVariables[variable] = value;
  }
  return {
    ...given,
    logoUrl: given.logo ?? given.logoUrl,
    themeVariables: { ...themeVariables, ...given.themeVariables },
    loginMethods,
  };
}

/** One object sets Brim up. */
export function BrimProvider({ config, children }: { config: BrimConfig; children: ReactNode }) {
  const { networks: chains, loginMethods = ["wallet"], appearance = {}, ...options } = config;
  return (
    <ConnectProvider
      options={{ ...options, chains, passkeyWallet: loginMethods.includes("passkey") }}
      appearance={toAppearance(appearance, loginMethods)}
    >
      {children}
    </ConnectProvider>
  );
}
