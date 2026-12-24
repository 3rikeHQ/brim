# @usebrim/core

Chain-agnostic client for wallet connections, account selection and signing requests.

```bash
npm install @usebrim/core
```

Use `createClient` with your connectors and chain adapters when you are assembling the wallet stack yourself. Connectors manage wallet transport, and adapters handle chain-specific address and signing behavior. The shared exports include `ConnectError`, `ChainId` and CAIP account parsing.

See the [Brim SDK documentation](https://github.com/3rikeHQ/brim-sdk#readme) for the full setup and examples.
