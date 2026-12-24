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

Theme the modal with `--rike-accent`, `--rike-accent-text`, `--rike-background`, `--rike-text` and
`--rike-radius`.

## Without React

```ts
const { client, runDiagnostics } = await create3rikeConnect({
  projectId,
  apiUrl,
  chains: ["stellar:testnet"],
  walletConnectProjectId, // yours; overrides one saved in the dashboard
});
await client.initialize(); // browser only
await client.connectWallet({ walletId: "lobstr", chains: ["stellar:testnet"], onPairingUri });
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
