<p align="center">
  <a href="https://brim.3rike.com/docs">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/dark.svg">
      <img src="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/light.svg" alt="Brim" width="174">
    </picture>
  </a>
</p>

<h1 align="center">Brim API</h1>

<p align="center">Projects, sites, secret keys, SDK config and analytics for Brim.</p>

<p align="center">
  <a href="https://brim.3rike.com/docs"><strong>Documentation</strong></a> ·
  <a href="https://brim.3rike.com/dashboard">Dashboard</a> ·
  <a href="https://www.npmjs.com/org/usebrim">npm</a>
</p>

The dashboard lives in [brim](https://github.com/3rikeHQ/brim) and the SDK in
[brim-sdk](https://github.com/3rikeHQ/brim/tree/main/sdk).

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

To offer "Continue with Google", create an OAuth client of type "Web application" in Google Cloud,
add the redirect URI `<DASHBOARD_ORIGIN>/api/auth/callback/google`, and set `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET`. Without them the button is hidden.

Behind a proxy, set `BRIM_TRUSTED_PROXIES` to the addresses of every proxy in front of the API,
or all visitors count as one for rate limits and analytics. For Cloudflare, use
<https://www.cloudflare.com/ips/> plus whatever sits between Cloudflare and this server.

## License

[MIT](https://github.com/3rikeHQ/brim/blob/main/LICENSE).
