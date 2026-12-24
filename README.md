# 3rike Connect SDK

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
  const { client } = use3rikeConnect();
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
      "--rike-accent": "#0a7d55",
      "--rike-border-radius-master": "4px",
      "--rike-font-family": "Inter, sans-serif",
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
| `--rike-accent`, `--rike-accent-text`           | Buttons, highlights and the text on them             |
| `--rike-background`, `--rike-text`              | The popup and its text                               |
| `--rike-color-mix`, `--rike-color-mix-strength` | A tint blended into the background (0 to 40)         |
| `--rike-font-family`, `--rike-font-size-master` | Typeface, and the size all text scales from (16px)   |
| `--rike-border-radius-master`                   | The size all corners scale from (4px; 0px is square) |
| `--rike-qr-color`                               | The QR code (hex, keep it dark)                      |

No wallet logos are bundled: pass your own with `walletImages`. `unstyled` leaves out the built-in
CSS, and your own single-class rules override it.

**Place the parts.** `<ConnectButton />` shows the connected account with copy and disconnect.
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

## Without React

```ts
const { client, runDiagnostics } = await create3rikeConnect({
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
| `packages/sdk`                     | `create3rikeConnect` with a project ID                     |
| `packages/core`                    | Connections, scopes, per-chain selection, requests, errors |
| `packages/stellar`                 | Stellar chain adapter and signed-XDR verification          |
| `packages/connector-walletconnect` | Sign Client connector, chain-agnostic                      |
| `packages/connector-injected`      | Varial extension connector                                 |
| `packages/registry`                | Wallet definitions and allowlisted link templates          |
| `packages/contracts`               | Types shared with the platform API                         |
| `packages/testing`                 | Fake Sign Client, mock chains and signing fixtures         |

See [architecture](docs/architecture.md) and [wallet research](docs/wallet-research.md).
