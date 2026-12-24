# Brim

Wallet connection and signing for Stellar apps. This repository contains the API, docs and
developer dashboard. The [SDK](../3rike-connect-sdk) lives in its own repository beside this one.

To track wallet connection outcomes, pass `analytics: true` to `createBrim` on your verified site.
Open **Analytics** in the dashboard to compare projects, or select a project there to see its own
daily totals and wallet breakdown.

Device breakdowns describe the browser running the SDK. To show approximate locations by
country, install a local GeoIP or GeoLite2 Country database and set `BRIM_GEOIP_DATABASE` to its
`.mmdb` path. The API looks up countries locally. The dashboard map uses
[Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/).

Set `analyticsIpAddresses: true` alongside `analytics: true` in the SDK and
`BRIM_CAPTURE_IP_ADDRESSES=true` in the API to retain individual IP addresses for seven days.
Only project team owners and admins can see the latest 50. Set `BRIM_TRUSTED_PROXIES` to the
addresses or CIDRs of reverse proxies that sanitize forwarded client addresses. Without this
configuration Brim uses the direct connection address.

Enable `appearance.enableDiagnosticLogs` on the React wallet popup to let users review and send
connection traces. Developers can also call `submitDiagnosticLogs()` directly or upload the
JSON array returned by `getDiagnosticLogs()` under **Projects → SDK logs**. Brim keeps up to
50 reports for 30 days, with up to 50 structured entries per report.

Brim was called 3rike Connect. The local checkout folders and development database use the old name. The
names in the site's code samples are set in `apps/dashboard/app/brand.ts`.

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
the project ID in the demo repository's `.env.local` as `VITE_BRIM_PROJECT_ID`.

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
