import type { LinkTemplate, WalletDefinition } from "./schema.js";

const STELLAR: WalletDefinition["chains"] = ["stellar:pubnet", "stellar:testnet"];

const varialLink: LinkTemplate = {
  pair: "freighterwallet://wc?uri={uri}",
  open: "freighterwallet://",
  provenance:
    "Inferred from stellar/freighter-mobile: registered scheme `freighterwallet`, " +
    "useWalletKitEventsManager reads `uri=`, mock-dapp uses `freighterdev://wc?uri=` for dev builds. " +
    "The production redirect prefix is a build secret, so this is unconfirmed.",
  verification: "pending_device_tests",
};

const lobstrLink: LinkTemplate = {
  pair: "lobstr://wc?uri={uri}",
  open: "lobstr://",
  provenance:
    "LOBSTR's listing in the WalletConnect directory gives `lobstr://` as its native link. " +
    "The `wc?uri=` path is the directory's usual form, not one LOBSTR documents.",
  verification: "pending_device_tests",
};

export const wallets: WalletDefinition[] = [
  {
    id: "varial",
    // Freighter was renamed Varial. Many people still have it under the old name.
    name: "Varial (Freighter)",
    aliases: ["Freighter"],
    transports: ["injected", "walletconnect"],
    chains: STELLAR,
    homePage: "https://varialwallet.com/",
    guide: "In Varial, tap the scanner icon, then scan the code or paste the copied link.",
    mobile: { android: varialLink, ios: varialLink },
    verification: "pending_device_tests",
  },
  {
    id: "lobstr",
    name: "LOBSTR",
    aliases: [],
    // "injected" is the LOBSTR Signer browser extension.
    transports: ["injected", "walletconnect"],
    // On a phone it refused a Testnet proposal and accepted a Mainnet one.
    chains: ["stellar:pubnet"],
    guide:
      "In LOBSTR, open WalletConnect from the menu and choose New connection to scan. " +
      "Keep that screen open to receive signature requests.",
    homePage: "https://lobstr.co/",
    mobile: { android: lobstrLink, ios: lobstrLink },
    verification: "pending_device_tests",
  },
  {
    id: "xbull",
    name: "xBull",
    aliases: [],
    transports: ["injected"],
    chains: STELLAR,
    web: true,
    homePage: "https://xbull.app/",
    mobile: { android: null, ios: null },
    verification: "pending_device_tests",
  },
  {
    id: "albedo",
    name: "Albedo",
    aliases: [],
    transports: ["injected"],
    chains: STELLAR,
    web: true,
    homePage: "https://albedo.link/",
    mobile: { android: null, ios: null },
    verification: "pending_device_tests",
  },
  {
    id: "rabet",
    name: "Rabet",
    aliases: [],
    transports: ["injected"],
    chains: STELLAR,
    homePage: "https://rabet.io/",
    mobile: { android: null, ios: null },
    verification: "pending_device_tests",
  },
  {
    id: "hana",
    name: "Hana",
    aliases: [],
    transports: ["injected"],
    chains: STELLAR,
    homePage: "https://hanawallet.io/",
    mobile: { android: null, ios: null },
    verification: "pending_device_tests",
  },
  {
    id: "klever",
    name: "Klever",
    aliases: [],
    transports: ["injected"],
    chains: STELLAR,
    homePage: "https://klever.io/",
    mobile: { android: null, ios: null },
    verification: "pending_device_tests",
  },
  {
    id: "walletconnect",
    name: "WalletConnect",
    aliases: [],
    transports: ["walletconnect"],
    chains: STELLAR,
    homePage: "https://walletguide.walletconnect.network/",
    mobile: { android: null, ios: null },
    verification: "pending_device_tests",
  },
];
