import type { LinkTemplate, WalletDefinition } from "./schema.js";

const STELLAR: WalletDefinition["chains"] = ["stellar:pubnet", "stellar:testnet"];

const varialLink: LinkTemplate = {
  // Varial ignores any link that does not contain its own redirect, `freighterwallet://wc-redirect`.
  pair: "freighterwallet://wc-redirect/wc?uri={uri}",
  open: "freighterwallet://",
  provenance:
    "Varial's listing in the WalletConnect directory gives `freighterwallet://wc-redirect` as its " +
    "native link, and stellar/freighter-mobile's useWalletKitEventsManager drops links without it " +
    "and reads `uri=` (checked 27 December 2026).",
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
    guide:
      "Set Varial to the same network as this site. Then tap the scanner icon and scan the code, " +
      "or paste the copied link.",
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
