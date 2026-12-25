# Brim API

Projects, allowed sites, secret keys, SDK config, connection tests and analytics for Brim.
The dashboard lives in [brim](https://github.com/3rikeHQ/brim); the SDK in
[brim-sdk](https://github.com/3rikeHQ/brim-sdk).

## Run with Docker

```bash
AUTH_SECRET=$(openssl rand -hex 32) INTERNAL_API_SECRET=$(openssl rand -hex 32) RESEND_API_KEY=re_... docker compose up --build   # http://localhost:8787
```

Migrations run when the server starts.

## Develop

Needs Node 22.13+, pnpm and Podman.

```bash
pnpm install
pnpm services:up            # Postgres and Redis on loopback
cp .env.example .env        # set AUTH_SECRET and INTERNAL_API_SECRET
pnpm dev                    # http://localhost:8787
pnpm check                  # lint, typecheck, tests, build (needs services)
```

## Deploy

Build the `Dockerfile` and set `DATABASE_URL`, `REDIS_URL`, `AUTH_SECRET`, `INTERNAL_API_SECRET` and
`DASHBOARD_ORIGIN`.
The container listens on `PORT` (8787). Optional variables are in `.env.example`.
On the dashboard's host, set `API_URL` to this server and `INTERNAL_API_SECRET` to the same
value as here. Without it the dashboard and sign-in get `403`.

New accounts prove their email with a 6-digit code, sent with [Resend](https://resend.com). Set
`RESEND_API_KEY` in production, and `EMAIL_FROM` to an address on a domain verified there.

Behind a proxy, set `BRIM_TRUSTED_PROXIES` to the addresses of every proxy in front of the API,
or all visitors count as one for rate limits and analytics. For Cloudflare, use
<https://www.cloudflare.com/ips/> plus whatever sits between Cloudflare and this server.
