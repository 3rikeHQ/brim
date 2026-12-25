<p align="center">
  <a href="https://brim.3rike.com/docs">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/dark.svg">
      <img src="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/light.svg" alt="Brim" width="174">
    </picture>
  </a>
</p>

<h1 align="center">Brim SDK</h1>

<p align="center">Mobile-first, non-custodial wallet connection and signing for Stellar web apps.</p>

<p align="center">
  <a href="https://brim.3rike.com/docs"><strong>Documentation</strong></a> ·
  <a href="https://brim.3rike.com/dashboard">Dashboard</a> ·
  <a href="https://www.npmjs.com/org/usebrim">npm</a>
</p>

> **Early release.** Real-device wallet coverage is still limited.

Install the SDK and React UI from npm.

```bash
npm install @usebrim/sdk @usebrim/react
```

For a non-React app, install just `@usebrim/sdk`.

## React

```tsx
import {
  ConnectProvider,
  useActiveAccount,
  useBrim,
  useConnectModal,
  useTransportStatus,
} from "@usebrim/react";

<ConnectProvider
  options={{ projectId, apiUrl, chains: ["stellar:testnet"], walletConnectProjectId }}
>
  <App />
</ConnectProvider>;

function App() {
  const { open } = useConnectModal();
  const { client } = useBrim();
  const account = useActiveAccount(); // account + chain, or null
  const mobile = useTransportStatus(); // why phone wallets are or are not offered
  // open() shows the wallet list, QR code and app links
  // client.signTransaction(account, xdr) signs without submitting
}
```

## Make it yours

Use as much of the built-in UI as you like.

**Theme it.** Pass `appearance` to the provider. The options follow Reown AppKit's shape:

```tsx
<ConnectProvider
  options={options}
  appearance={{
    themeMode: "dark", // "light", "dark" or "auto"
    themeVariables: {
      "--brim-accent": "#0a7d55",
      "--brim-border-radius-master": "4px",
      "--brim-font-family": "Inter, sans-serif",
    },
    title: "Sign in with your wallet",
    logoUrl: "/logo.svg",
    featuredWalletIds: ["lobstr", "varial"], // listed first
    excludeWalletIds: ["walletconnect"], // or includeWalletIds to allow only some
    walletImages: { lobstr: "/lobstr.png" },
    enableWalletGuide: true,
    termsConditionsUrl: "https://example.com/terms",
    privacyPolicyUrl: "https://example.com/privacy",
    classNames: { wallet: "my-wallet-row" },
  }}
>
```

| Theme variable                                  | What it changes                                      |
| ----------------------------------------------- | ---------------------------------------------------- |
| `--brim-accent`, `--brim-accent-text`           | The header block and the text on it                  |
| `--brim-highlight`                              | The network chip                                     |
| `--brim-background`, `--brim-text`              | The popup and its text                               |
| `--brim-color-mix`, `--brim-color-mix-strength` | A tint blended into the background (0 to 40)         |
| `--brim-font-family`, `--brim-font-size-master` | Typeface, and the size all text scales from (16px)   |
| `--brim-border-radius-master`                   | The size all corners scale from (4px; 0px is square) |
| `--brim-qr-color`                               | The QR code (hex, keep it dark)                      |

Wallet logos are bundled, and `walletImages` replaces any of them. `unstyled` leaves out the built-in
CSS, and your own single-class rules override it.

The built-in screens have a compact coloured header naming your app, plain wallet rows, and your
app and the wallet joined by a dotted line while a connection is pending.

**Place the parts.** `<ConnectButton />` shows the connected account and opens a popup with the XLM
balance, copy, explorer link, account switching and disconnect (also `<AccountPanel />`). The
balance is read from Stellar's public Horizon server; `enableBalance: false` turns that off.
`<ConnectPanel />` is the wallet list, QR code and status without a popup.

**Draw everything.** `useConnectFlow()` renders nothing and handles the connection:

```tsx
const { wallets, select, step, pairing, error, back, retry } = useConnectFlow();
// step: "select" | "connecting" | "pairing" | "error"
// pairing: { uri, qr (image URL), deepLink }
```

**Which wallets are on the phone?** A website cannot list installed apps. The built-in screen
tags a wallet as "Detected" when it has injected itself into the page, and "Recent" when it was
used here last. On Android it also offers "Choose a wallet on this phone", which opens the
`wc:` link so the phone shows its own apps that accept it.

**Wallets.** Varial (formerly Freighter) and LOBSTR work through their browser extensions or by
QR code; xBull and Albedo open in a window; Rabet, Hana and Klever are browser extensions, offered
as a download when absent. Any other WalletConnect wallet can scan the code. Apart from the
connections noted in `docs/`, these have not been tried against the real wallets.

## Without React

```ts
import { createBrim } from "@usebrim/sdk";

const { client, runDiagnostics } = await createBrim({
  projectId,
  apiUrl,
  chains: ["stellar:testnet"],
  walletConnectProjectId, // yours; overrides one saved in the dashboard
});
await client.initialize(); // browser only
await client.connectWallet({
  walletId: "walletconnect",
  chains: ["stellar:testnet"],
  onPairingUri,
});
// LOBSTR ("lobstr") is Mainnet only.
await client.signTransaction(client.getActiveAccount("stellar:testnet")!, xdr);
```

`runDiagnostics()` tests the relay from your page and records the result in your dashboard.

Pass `analytics: true` to `createBrim` to count wallet connection outcomes in the project's
Analytics tab. The API can infer browser device and approximate country from the request. Add
`analyticsIpAddresses: true` to request IP retention if the API has enabled it. Reports contain
no wallet addresses, pairing URIs or signing payloads. Restored sessions are excluded.

The SDK keeps the last 50 connection log entries in memory. Call `getDiagnosticLogs()` to
export an array of timestamps, wallet IDs and status codes. After the user reviews the entries,
call `submitDiagnosticLogs()` to share them with the project's **SDK logs** tab, or upload the
exported array as JSON in that tab. In React, both methods are exposed by `useBrim()`. Set
`appearance={{ enableDiagnosticLogs: true }}` on `ConnectProvider` to add a log review and send
control to the built-in connect panel.

## Develop

```bash
pnpm install
pnpm check
```

Try both integrations in the [Brim demo](https://github.com/3rikeHQ/brim/tree/main/apps/demo).

## Packages

| Package                                                                          | Contents                                            |
| -------------------------------------------------------------------------------- | --------------------------------------------------- |
| [`@usebrim/react`](packages/react/README.md)                                     | React provider, hooks and wallet UI                 |
| [`@usebrim/sdk`](packages/sdk/README.md)                                         | Project-configured Stellar wallet connectivity      |
| [`@usebrim/core`](packages/core/README.md)                                       | Chain-agnostic connection state and wallet requests |
| [`@usebrim/stellar`](packages/stellar/README.md)                                 | Stellar adapter and signed transaction validation   |
| [`@usebrim/connector-walletconnect`](packages/connector-walletconnect/README.md) | WalletConnect sessions and signing requests         |
| [`@usebrim/connector-injected`](packages/connector-injected/README.md)           | Browser and direct wallet connectors                |
| [`@usebrim/registry`](packages/registry/README.md)                               | Wallet definitions and deep links                   |
| [`@usebrim/contracts`](packages/contracts/README.md)                             | Shared API contracts                                |
| [`@usebrim/testing`](packages/testing/README.md)                                 | Private workspace fixtures                          |

See [architecture](docs/architecture.md) and [wallet research](docs/wallet-research.md).

## License

[MIT](LICENSE)
