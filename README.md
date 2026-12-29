<p align="center">
  <a href="https://docs.getbrim.xyz">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/dark.svg">
      <img src="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/light.svg" alt="Brim" width="200">
    </picture>
  </a>
</p>

<p align="center"><strong>Open-source wallet connection and signing for Stellar web apps.</strong></p>

<p align="center">
  <a href="https://github.com/3rikeHQ/brim/actions/workflows/ci.yml"><img src="https://github.com/3rikeHQ/brim/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://www.npmjs.com/package/@usebrim/react"><img src="https://img.shields.io/npm/v/@usebrim/react?label=%40usebrim%2Freact" alt="npm version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

<p align="center">
  <a href="https://youtu.be/hRyE-UH7yl0"><strong>Watch the demo</strong></a> ·
  <a href="https://docs.getbrim.xyz"><strong>Documentation</strong></a> ·
  <a href="https://getbrim.xyz">Website</a> ·
  <a href="https://getbrim.xyz/dashboard">Dashboard</a> ·
  <a href="https://www.npmjs.com/org/usebrim">npm</a>
</p>

---

Brim adds wallet connection and transaction signing to a Stellar web app. You bring the app, your
users bring their wallet, and their keys never leave it.

This repository holds the whole platform: the SDK, the API behind it, the developer dashboard and
the documentation.

> **Early release.** Names may still change, and coverage on real devices is still limited.

## Features

- **One integration, many wallets.** Varial (formerly Freighter), LOBSTR, xBull, Albedo, Rabet,
  Hana, Klever and any WalletConnect wallet.
- **Built for phones.** Deep links, QR codes and browser extensions, with sessions that survive a
  page reload.
- **Sign transactions and messages.** Nothing is submitted unless your app submits it.
- **Ready-made UI or none.** Themeable React components, headless hooks and a framework-free client.
- **Developer dashboard.** Projects, allowed sites, secret keys, connection analytics and SDK logs.
- **Non-custodial.** Brim never receives private keys, seed phrases or signing payloads.
- **Self-hostable.** Run the API and dashboard yourself and point the SDK at them.

## Quick start

Create a project in the [dashboard](https://getbrim.xyz/dashboard), then install the React
package:

```bash
npm install @usebrim/react
```

```tsx
import { ConnectButton, ConnectProvider } from "@usebrim/react";

export function App() {
  return (
    <ConnectProvider
      options={{
        projectId: "your project ID",
        apiUrl: "https://api.getbrim.xyz",
        chains: ["stellar:testnet"],
      }}
    >
      <ConnectButton />
    </ConnectProvider>
  );
}
```

Not using React? Install `@usebrim/sdk`. Phone wallets also need your own
[WalletConnect project ID](https://docs.getbrim.xyz/phone-wallets). The
[quick start guide](https://docs.getbrim.xyz/quickstart) covers each step.

## Repository layout

| Directory                          | Contents                               |
| ---------------------------------- | -------------------------------------- |
| [`sdk`](sdk)                       | The `@usebrim/*` npm packages          |
| [`apps/api`](apps/api)             | API: projects, keys, config, analytics |
| [`apps/dashboard`](apps/dashboard) | Website and developer dashboard        |
| [`apps/demo`](apps/demo)           | Test pages for the SDK                 |
| [`docs`](docs)                     | Documentation, built with Mintlify     |
| [`notes`](notes)                   | Design decisions                       |

## Development

You need Node.js 22.13 or later, pnpm, and Podman for the API's database and cache. Each directory
installs and checks on its own.

**API**, on `http://localhost:8787`:

```bash
cd apps/api
pnpm install
pnpm services:up          # Postgres and Redis
cp .env.example .env      # set AUTH_SECRET and INTERNAL_API_SECRET
pnpm dev
```

**Dashboard**, on `http://localhost:3000`, from the repository root:

```bash
pnpm install
echo "INTERNAL_API_SECRET=<the same value as the API>" > apps/dashboard/.env.local
pnpm dev
```

**SDK:**

```bash
cd sdk
pnpm install
pnpm check                # lint, typecheck, tests, build
```

## Self-hosting

`apps/api` ships a `Dockerfile` and a Compose file that runs the API with Postgres and Redis. The
dashboard is a Next.js app. Set these, then pass your API's address to the SDK as `apiUrl`.

| Variable              | Used by   | What it is                                      |
| --------------------- | --------- | ----------------------------------------------- |
| `API_URL`             | Dashboard | Where the dashboard's server reaches the API    |
| `INTERNAL_API_SECRET` | Both      | A shared random value of at least 32 characters |
| `NEXT_PUBLIC_API_URL` | Dashboard | The public API address shown in code samples    |

The [API README](apps/api/README.md) and
[`.env.example`](apps/api/.env.example) list the rest.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## Security

Please report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). The fonts in `apps/dashboard/public/fonts` are under the SIL Open Font License.
