# 3rike Connect

The main repository of 3rike Connect: the API and developer dashboard behind the [3rike Connect SDK](../3rike-connect-sdk), which
lives in its own repository beside this one.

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

| Path             | Contents                                        |
| ---------------- | ----------------------------------------------- |
| `apps/api`       | Projects, domains, SDK config, connection tests |
| `apps/dashboard` | Developer dashboard                             |
| `docs`           | Internal decisions and the unsent Reown request |

See [docs/decisions.md](docs/decisions.md).
