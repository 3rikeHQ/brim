<p align="center">
  <a href="https://brim.3rike.com/docs">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3rikeHQ/brim-docs/main/logo/dark.svg">
      <img src="https://raw.githubusercontent.com/3rikeHQ/brim-docs/main/logo/light.svg" alt="Brim" width="174">
    </picture>
  </a>
</p>

<h1 align="center">Brim</h1>

<p align="center">Wallet connection and signing for Stellar apps.</p>

<p align="center">
  <a href="https://brim.3rike.com/docs"><strong>Documentation</strong></a> ·
  <a href="https://brim.3rike.com/dashboard">Dashboard</a> ·
  <a href="https://www.npmjs.com/org/usebrim">npm</a>
</p>

This repository holds the landing page and the developer dashboard.

| Repository                                        | Contents                      |
| ------------------------------------------------- | ----------------------------- |
| [brim-api](https://github.com/3rikeHQ/brim-api)   | The API                       |
| [brim-sdk](https://github.com/3rikeHQ/brim-sdk)   | The `@usebrim/*` npm packages |
| [brim-demo](https://github.com/3rikeHQ/brim-demo) | Test pages for the SDK        |
| [brim-docs](https://github.com/3rikeHQ/brim-docs) | The documentation             |

## Run

Needs Node 22.13+ and pnpm. Start [brim-api](https://github.com/3rikeHQ/brim-api) first; the
dashboard expects it at `http://127.0.0.1:8787`.

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm check      # lint, typecheck, tests, build
```

## Layout

| Path             | Contents                                      |
| ---------------- | --------------------------------------------- |
| `apps/dashboard` | Landing page `/`, dashboard `/dashboard`      |
| `docs`           | Design decisions and a draft request to Reown |

## Deploy

| Variable              | Used by     | What it is                                                 |
| --------------------- | ----------- | ---------------------------------------------------------- |
| `API_URL`             | `dashboard` | The API, for the dashboard's server and `/api/auth`        |
| `INTERNAL_API_SECRET` | `dashboard` | The same value the API has; server only                    |
| `NEXT_PUBLIC_API_URL` | `dashboard` | The public API address shown in code samples, set at build |

Pushes do not deploy. Run the **Deploy** workflow with **production** ticked. The docs at `/docs`
come from [brim-docs](https://github.com/3rikeHQ/brim-docs).

The API's own variables are listed in the brim-api repository.

See [docs/decisions.md](docs/decisions.md).

## License

[MIT](LICENSE). The fonts in `apps/dashboard/public/fonts` are under the SIL Open Font License. See [CONTRIBUTING.md](CONTRIBUTING.md) to help.
