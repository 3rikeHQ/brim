# Brim SDK

Mobile-first, non-custodial wallet connectivity for Stellar web apps.

**Status: pre-alpha, not published to npm. No wallet has been verified on a real device.**

## React

```tsx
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

No wallet logos are bundled: pass your own with `walletImages`. `unstyled` leaves out the built-in
CSS, and your own single-class rules override it.

The built-in screens use a "route" layout: a coloured header that names your app, wallets as stops
down a dashed line, and your app and the wallet joined while a connection is pending. On wide
windows the header sits to the side.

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
Analytics tab. Brim receives the selected wallet type and outcome. Reports contain no addresses,
pairing URIs or signing payloads. Existing sessions restored by the SDK are excluded.

## Develop

```bash
pnpm install
pnpm check
```

Manual test pages live in a separate demo repository.

## Layout

| Path                               | Contents                                                   |
| ---------------------------------- | ---------------------------------------------------------- |
| `packages/react`                   | Provider, hooks and connect modal                          |
| `packages/sdk`                     | `createBrim` with a project ID                             |
| `packages/core`                    | Connections, scopes, per-chain selection, requests, errors |
| `packages/stellar`                 | Stellar chain adapter and signed-XDR verification          |
| `packages/connector-walletconnect` | Sign Client connector, chain-agnostic                      |
| `packages/connector-injected`      | Varial extension connector                                 |
| `packages/registry`                | Wallet definitions and allowlisted link templates          |
| `packages/contracts`               | Types shared with the platform API                         |
| `packages/testing`                 | Fake Sign Client, mock chains and signing fixtures         |

See [architecture](docs/architecture.md) and [wallet research](docs/wallet-research.md).
