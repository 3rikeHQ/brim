<p align="center">
  <a href="https://docs.getbrim.xyz">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/dark.svg">
      <img src="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/light.svg" alt="Brim" width="174">
    </picture>
  </a>
</p>

<h1 align="center">@usebrim/react</h1>

<p align="center">React provider, hooks and wallet connection UI for Stellar web apps. Non-custodial: your users' keys never leave their wallet.</p>

<p align="center">
  <a href="https://docs.getbrim.xyz"><strong>Documentation</strong></a> ·
  <a href="https://getbrim.xyz/dashboard">Dashboard</a> ·
  <a href="https://www.npmjs.com/org/usebrim">npm</a>
</p>

Not using React? Install [`@usebrim/sdk`](https://www.npmjs.com/package/@usebrim/sdk).

> Brim is pre-alpha. APIs may still change.

## Install

```bash
npm install @usebrim/react
```

Needs React 18 or later.

## Before you start

1. Create a project in the [dashboard](https://getbrim.xyz/dashboard) and copy its project ID.
2. Recommended: add your site's exact address, for example `http://localhost:5173`. Until a project has a verified site, any website can use its ID.

## Quick start

```tsx
import { BrimProvider, LoginButton, networks } from "@usebrim/react";

export function App() {
  return (
    <BrimProvider
      config={{
        projectId: "your project ID",
        networks: [networks.testnet],
        loginMethods: ["passkey", "wallet"],
        appearance: { logo: "/logo.svg", accentColor: "#ffc83a" },
      }}
    >
      <LoginButton />
    </BrimProvider>
  );
}
```

In Next.js, put this in a `"use client"` component.

- `loginMethods` is in the order shown. Without it, only wallets are offered. `"passkey"` (Face ID
  or fingerprint) is testnet only.
- For your own button, call `useBrim().login()`. `logout()` disconnects.
- `<SignedIn>` and `<SignedOut>` show their children by sign-in state, and `<LoginPanel />` puts
  the sign-in screen inside your page.
- `ConnectProvider` with `options` and `appearance` still works.

### Adapters

An adapter is everything Brim needs for one blockchain. Stellar is used unless you say otherwise:
`adapters: [stellar()]`. Another chain is another adapter (see the `BrimAdapter` type).

## Read the account

Use hooks anywhere inside the provider.

```tsx
import { useActiveAccount, useBrim, useConnectModal } from "@usebrim/react";

export function Account() {
  const { status, error } = useBrim();
  const account = useActiveAccount();
  const { open, openAccount } = useConnectModal();

  if (status === "loading") return <p>Loading…</p>;
  if (error) return <p>{error.message}</p>;
  if (!account) return <button onClick={() => open()}>Sign in</button>;
  return <button onClick={() => openAccount()}>{account.address}</button>;
}
```

## Sign a transaction

Build the transaction with the Stellar SDK and pass its XDR. Brim returns the signed XDR and does not submit it.

```tsx
import { useActiveAccount, useBrim } from "@usebrim/react";

export function Pay({ xdr, submit }: { xdr: string; submit: (signed: string) => void }) {
  const { client } = useBrim();
  const account = useActiveAccount();

  async function pay() {
    if (!client || !account) return;
    try {
      const { signedTxXdr } = await client.signTransaction<{ signedTxXdr: string }>(account, xdr);
      submit(signedTxXdr);
    } catch (error) {
      const { code } = error as { code?: string };
      if (code === "USER_REJECTED") return;
      // UNKNOWN_OUTCOME: the wallet may still have signed. Check the network before retrying.
      throw error;
    }
  }

  return (
    <button onClick={pay} disabled={!account}>
      Pay
    </button>
  );
}
```

## Theme the popup

```tsx
import { BrimProvider, LoginButton, type BrimConfig } from "@usebrim/react";

export function Themed({ config }: { config: BrimConfig }) {
  return (
    <BrimProvider
      config={{
        ...config,
        appearance: {
          themeMode: "auto",
          title: "Sign in with your wallet",
          accentColor: "#ffc83a",
          cornerRadius: "6px",
          featuredWalletIds: ["lobstr", "varial"], // the first screen; the rest are under "More wallets"
          enableDiagnosticLogs: true, // users can review and send connection logs
        },
      }}
    >
      <LoginButton label="Connect" />
    </BrimProvider>
  );
}
```

See the [documentation](https://docs.getbrim.xyz) for every theme variable and option.

## Build your own picker

`useConnectFlow` gives you the wallet list and pairing state, and renders nothing.

```tsx
import { useConnectFlow } from "@usebrim/react";

export function Picker() {
  const { wallets, select, step, pairing, error, retry, back } = useConnectFlow();

  if (step === "error") return <button onClick={retry}>{error?.message} Try again</button>;
  if (step !== "select") {
    return (
      <div>
        {pairing ? <img src={pairing.qr} alt="Scan with your wallet" /> : <p>Check your wallet</p>}
        <button onClick={back}>Back</button>
      </div>
    );
  }
  return (
    <ul>
      {wallets?.map((wallet) => (
        <li key={wallet.id}>
          <button disabled={!wallet.available} onClick={() => select(wallet.id)}>
            {wallet.name}
          </button>
        </li>
      ))}
    </ul>
  );
}
```

To use the built-in screens without a dialog, place `ConnectPanel` or `AccountPanel` in your page.

## A connected address is not a login

The SDK checks that a signature matches the connected address, but connecting alone does not prove
the visitor owns it. To sign someone in, have them sign a transaction and verify it on your server.

## License

MIT
