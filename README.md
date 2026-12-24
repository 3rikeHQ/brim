# Brim

Wallet connection and signing for Stellar apps. This is the main repository: the API, and the site
with the landing page, docs and developer dashboard. The [SDK](../3rike-connect-sdk) lives in its
own repository beside this one.

Brim was called 3rike Connect. The repositories, the `@3rike-connect/*` packages and the SDK's
exported names still use the old name. The site's code samples show the planned names, which are
set in `apps/dashboard/app/brand.ts`.

## Run

Needs Node 22.13+, pnpm and Podman.

```bash
(cd ../3rike-connect-sdk && pnpm install && pnpm exec tsc -b) # first, and after SDK changes
pnpm install
pnpm services:up                       # Postgres and Redis on loopback
cp apps/api/.env.example apps/api/.env # set AUTH_SECRET: openssl rand -base64 32
pnpm dev:api                           # http://localhost:8787
pnpm dev:dashboard                     # http://localhost:3000
pnpm check                             # lint, typecheck, tests, build (needs services)
```

In the dashboard, create a development project and add the origin `http://localhost:5173`. Put
the project ID in the demo repository's `.env.local` as `VITE_3RIKE_PROJECT_ID`.

## Layout

| Path             | Contents                                                   |
| ---------------- | ---------------------------------------------------------- |
| `apps/api`       | Projects, sites, secret keys, SDK config, connection tests |
| `apps/dashboard` | Landing page `/`, docs `/docs`, dashboard `/dashboard`     |
| `docs`           | Internal decisions and the unsent Reown request            |

## Deploy

| Variable              | Used by     | What it is                                                 |
| --------------------- | ----------- | ---------------------------------------------------------- |
| `API_URL`             | `dashboard` | Where the site forwards `/v1` and `/api/auth`              |
| `NEXT_PUBLIC_API_URL` | `dashboard` | The public API address shown in code samples, set at build |

The API's own variables are in `apps/api/.env.example`.

See [docs/decisions.md](docs/decisions.md).
