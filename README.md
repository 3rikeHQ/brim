# Brim demo

Manual test pages for the [Brim SDK](https://www.npmjs.com/package/@usebrim/sdk) and
[React package](https://www.npmjs.com/package/@usebrim/react). Install the published
packages from npm with pnpm.

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

| Page          | Shows                       | Needs the platform              |
| ------------- | --------------------------- | ------------------------------- |
| `/`           | The SDK without a UI layer  | No                              |
| `/react.html` | Themes and custom wallet UI | Yes: set `VITE_BRIM_PROJECT_ID` |

For phones, set `VITE_WALLETCONNECT_PROJECT_ID` to an ID from
[dashboard.reown.com](https://dashboard.reown.com) and serve over HTTPS:
`cloudflared tunnel --url http://localhost:5173`.
