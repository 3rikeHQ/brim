# 3rike Connect demo

Manual test pages for the [3rike Connect SDK](../3rike-connect-sdk), which must sit beside this
folder.

```bash
(cd ../3rike-connect-sdk && pnpm install && pnpm exec tsc -b) # first, and after SDK changes
pnpm install
cp .env.example .env.local
pnpm dev
```

| Page          | Shows                       | Needs the platform               |
| ------------- | --------------------------- | -------------------------------- |
| `/`           | The SDK without a UI layer  | No                               |
| `/react.html` | Themes and custom wallet UI | Yes: set `VITE_3RIKE_PROJECT_ID` |

For phones, set `VITE_WALLETCONNECT_PROJECT_ID` to an ID from
[dashboard.reown.com](https://dashboard.reown.com) and serve over HTTPS:
`cloudflared tunnel --url http://localhost:5173`.
