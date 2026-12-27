<p align="center">
  <a href="https://brim.3rike.com/docs">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/dark.svg">
      <img src="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/light.svg" alt="Brim" width="174">
    </picture>
  </a>
</p>

<h1 align="center">@usebrim/sdk</h1>

<p align="center">Non-custodial wallet connection and transaction signing for Stellar web apps. Your users bring their wallet, and their keys never leave it.</p>

<p align="center">
  <a href="https://brim.3rike.com/docs"><strong>Documentation</strong></a> ·
  <a href="https://brim.3rike.com/dashboard">Dashboard</a> ·
  <a href="https://www.npmjs.com/org/usebrim">npm</a>
</p>

Using React? Install [`@usebrim/react`](https://www.npmjs.com/package/@usebrim/react).

> Brim is pre-alpha. APIs may still change.

## Install

```bash
npm install @usebrim/sdk
```

## Before you start

1. Create a project in the [dashboard](https://brim.3rike.com/dashboard) and copy its project ID.
2. Recommended: add your site's exact address, for example `http://localhost:5173`. Until a project has a verified site, any website can use its ID.

## Quick start

```ts
import { createBrim } from "@usebrim/sdk";

const { client } = await createBrim({
  projectId: "your project ID",
  apiUrl: "https://api-brim.3rike.com",
  chains: ["stellar:testnet"],
});
await client.initialize(); // in the browser only; restores earlier connections

await client.connectWallet({ walletId: "varial", chains: ["stellar:testnet"] });

const account = client.getActiveAccount("stellar:testnet");
console.log(account?.accountId); // "stellar:testnet:G..."
console.log(account?.accountId.split(":")[2]); // "G..."
```

For Mainnet, use `stellar:pubnet` and allow Mainnet in your project.

## Sign a transaction

Build the transaction with the Stellar SDK and pass its XDR. Brim returns the signed XDR and does not submit it.

```ts
import type { createBrim } from "@usebrim/sdk";

type Client = Awaited<ReturnType<typeof createBrim>>["client"];

export async function sign(client: Client, xdr: string) {
  const account = client.getActiveAccount("stellar:testnet");
  if (!account) throw new Error("Connect a wallet first");

  const { signedTxXdr } = await client.signTransaction<{ signedTxXdr: string }>(account, xdr);
  return signedTxXdr; // submit this yourself
}
```

## Sign a message

Not every wallet can: today the Varial extension, and phone wallets that approve
`stellar_signMessage`. Check before you offer it. Messages are up to 1024 bytes.

```ts
import type { SignedStellarMessage } from "@usebrim/stellar";

export async function signIn(client: Client, message: string) {
  const account = client.getActiveAccount("stellar:testnet")!;
  if (!client.getCapabilities(account).includes("signMessage")) return null;
  const { signedMessage } = await client.signMessage<SignedStellarMessage>(account, message);
  return signedMessage; // base64, SEP-53
}
```

On your server, check it against the address before you trust it. Put a random value in the
message that works only once, or a copied signature logs the copier in.

```ts
import { verifySignedMessage } from "@usebrim/stellar";

const ok = verifySignedMessage({ message, signature, address });
```

## Wallets on a phone

QR codes and wallet apps need a [Reown](https://dashboard.reown.com) project ID. Save it in your Brim project, or pass it as `walletConnectProjectId`.

```ts
import type { createBrim } from "@usebrim/sdk";

type Client = Awaited<ReturnType<typeof createBrim>>["client"];

export async function connectPhone(client: Client, showQrCode: (uri: string) => void) {
  await client.connectWallet({
    walletId: "lobstr", // LOBSTR is Mainnet only
    chains: ["stellar:pubnet"],
    onPairingUri: showQrCode,
  });
}
```

## Follow changes and disconnect

```ts
import type { createBrim } from "@usebrim/sdk";

type Client = Awaited<ReturnType<typeof createBrim>>["client"];

export function watch(client: Client, render: (address: string | null) => void) {
  return client.subscribe(() => {
    const account = client.getActiveAccount("stellar:testnet");
    render(account?.accountId.split(":")[2] ?? null);
  });
}

export async function signOut(client: Client) {
  await client.disconnectAll();
}
```

## Handle errors

`createBrim` throws `ProjectConfigError`. Connecting and signing throw an error with a `code`.

```ts
import { createBrim, ProjectConfigError } from "@usebrim/sdk";

try {
  await createBrim({
    projectId: "your project ID",
    apiUrl: "https://api-brim.3rike.com",
    chains: ["stellar:testnet"],
  });
} catch (error) {
  if (error instanceof ProjectConfigError) console.error(error.code, error.message);
  else throw error;
}
```

| Code                  | Meaning                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------ |
| `ORIGIN_UNVERIFIED`   | Add this site to your project                                                              |
| `UNSUPPORTED_NETWORK` | Allow the network in your project                                                          |
| `USER_REJECTED`       | The user said no in their wallet                                                           |
| `UNKNOWN_OUTCOME`     | The wallet never answered and may still have signed. Check the network before asking again |

The [full list](https://brim.3rike.com/docs) is in the documentation.

## Options

| Option                          | What it does                                                       |
| ------------------------------- | ------------------------------------------------------------------ |
| `projectId`, `apiUrl`, `chains` | Required                                                           |
| `walletConnectProjectId`        | Your Reown ID; overrides the dashboard one                         |
| `metadata`                      | What wallets show on the approval screen                           |
| `analytics`                     | Report connection outcomes and failed-attempt logs. Off by default |
| `analyticsIpAddresses`          | Also request short-lived IP retention, if your Brim API allows it  |

## Connection logs

The client keeps the last 50 connection events in memory. With `analytics: true`, a connection that fails or is canceled sends the codes of that attempt. Otherwise nothing is sent unless you call `submitDiagnosticLogs`.

```ts
import type { createBrim } from "@usebrim/sdk";

export async function report(brim: Awaited<ReturnType<typeof createBrim>>) {
  console.table(brim.getDiagnosticLogs()); // let the user review first
  const { id } = await brim.submitDiagnosticLogs();
  return id;
}
```

## A connected address is not a login

The SDK checks that a signature matches the connected address, but connecting alone does not prove
the visitor owns it. To sign someone in, have them sign a message and verify it on your server.

## License

MIT
