# @usebrim/sdk

Project-configured, non-custodial wallet connectivity for Stellar web apps.

```bash
npm install @usebrim/sdk
```

Import `createBrim` to create a client. Provide a Brim project ID, the platform API URL, and the Stellar chains your app supports. Initialize the client in the browser before connecting a wallet.

```ts
import { createBrim } from "@usebrim/sdk";

const { client } = await createBrim({
  projectId,
  apiUrl,
  chains: ["stellar:testnet"],
});
await client.initialize();
```

For mobile WalletConnect pairing, configure a Reown project ID in the Brim dashboard or pass it as `walletConnectProjectId`. Set `analytics: true` to report connection outcomes to your Brim project.

See the [Brim SDK documentation](https://github.com/3rikeHQ/brim-sdk#readme) for the full setup and examples.
