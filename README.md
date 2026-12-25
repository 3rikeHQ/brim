<p align="center">
  <a href="https://brim.3rike.com/docs">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/dark.svg">
      <img src="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/light.svg" alt="Brim" width="174">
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

Everything for Brim lives in this repository.

| Directory                        | Contents                                 |
| -------------------------------- | ---------------------------------------- |
| [apps/dashboard](apps/dashboard) | Landing page `/`, dashboard `/dashboard` |
| [apps/api](apps/api)             | The API                                  |
| [sdk](sdk)                       | The `@usebrim/*` npm packages            |
| [apps/demo](apps/demo)           | Test pages for the SDK                   |
| [docs](docs)                     | The documentation, built with Mintlify   |
| [notes](notes)                   | Design decisions                         |

Each directory installs and checks on its own: run `pnpm install` and `pnpm check` inside it. The
commands at the root are for the dashboard.

## Run

Needs Node 22.13+ and pnpm. Start the [API](apps/api) first; the dashboard expects it at
`http://127.0.0.1:8787`.

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm check      # lint, typecheck, tests, build
```

## Deploy

| Variable              | Used by     | What it is                                                 |
| --------------------- | ----------- | ---------------------------------------------------------- |
| `API_URL`             | `dashboard` | The API, for the dashboard's server and `/api/auth`        |
| `INTERNAL_API_SECRET` | `dashboard` | The same value the API has; server only                    |
| `NEXT_PUBLIC_API_URL` | `dashboard` | The public API address shown in code samples, set at build |

Pushes do not deploy. Run the **Deploy** workflow with **production** ticked. The docs at `/docs`
come from [docs](docs).

The API's own variables are listed in [apps/api](apps/api).

See [notes/decisions.md](notes/decisions.md).

## License

[MIT](LICENSE). The fonts in `apps/dashboard/public/fonts` are under the SIL Open Font License. See [CONTRIBUTING.md](CONTRIBUTING.md) to help.
