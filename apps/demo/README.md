<p align="center">
  <a href="https://brim.3rike.com/docs">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3rikeHQ/brim-docs/main/logo/dark.svg">
      <img src="https://raw.githubusercontent.com/3rikeHQ/brim-docs/main/logo/light.svg" alt="Brim" width="174">
    </picture>
  </a>
</p>

<h1 align="center">Brim demo</h1>

<p align="center">Test pages for the Brim SDK and React UI, using the packages published on npm.</p>

<p align="center">
  <a href="https://brim.3rike.com/docs"><strong>Documentation</strong></a> ·
  <a href="https://brim.3rike.com/dashboard">Dashboard</a> ·
  <a href="https://www.npmjs.com/org/usebrim">npm</a>
</p>

## Run

Needs Node 22.13+ and pnpm.

```bash
pnpm install
cp .env.example .env.local
pnpm dev                    # http://localhost:5173
```

## Pages

| Page          | Shows                       | Needs a Brim project            |
| ------------- | --------------------------- | ------------------------------- |
| `/`           | The SDK without a UI layer  | No                              |
| `/react.html` | Themes and custom wallet UI | Yes: set `VITE_BRIM_PROJECT_ID` |

Both pages can sign a message with a connected account, and `/` can sign a transaction too. Messages work with the
Varial extension and with phone wallets that allow it.

## Settings

| Variable                        | What it is                                                        |
| ------------------------------- | ----------------------------------------------------------------- |
| `VITE_BRIM_PROJECT_ID`          | Project ID from the [dashboard](https://brim.3rike.com/dashboard) |
| `VITE_BRIM_API_URL`             | The API, `http://localhost:8787` by default                       |
| `VITE_WALLETCONNECT_PROJECT_ID` | For phone wallets, from [Reown](https://dashboard.reown.com)      |
| `VITE_RPC_URL`                  | Soroban RPC, Testnet by default                                   |

To test on a phone, serve over HTTPS with `cloudflared tunnel --url http://localhost:5173`.

## License

[MIT](LICENSE). See [CONTRIBUTING.md](CONTRIBUTING.md) to help.
