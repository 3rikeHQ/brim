# @usebrim/react

React provider, hooks and wallet connection UI for the Brim SDK. Requires React 18 or later.

```bash
npm install @usebrim/react
```

Mount `ConnectProvider` around the part of your app that needs wallet access. `ConnectButton` opens the wallet picker and shows account actions after a connection.

```tsx
import { ConnectButton, ConnectProvider } from "@usebrim/react";

function App() {
  return (
    <ConnectProvider options={{ projectId, apiUrl, chains: ["stellar:testnet"] }}>
      <ConnectButton />
    </ConnectProvider>
  );
}
```

Use `useBrim` for the underlying client and `useConnectFlow` for a custom wallet picker. Pass `appearance` to customize themes and wallet ordering.

See the [Brim SDK documentation](https://github.com/3rikeHQ/brim-sdk#readme) for the full setup and examples.
