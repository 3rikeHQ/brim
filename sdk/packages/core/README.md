<p align="center">
  <a href="https://brim.3rike.com/docs">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/dark.svg">
      <img src="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/light.svg" alt="Brim" width="174">
    </picture>
  </a>
</p>

<h1 align="center">@usebrim/core</h1>

<p align="center">Chain-agnostic client for wallet connections, account selection and signing requests.</p>

<p align="center">
  <a href="https://brim.3rike.com/docs"><strong>Documentation</strong></a> ·
  <a href="https://brim.3rike.com/dashboard">Dashboard</a> ·
  <a href="https://www.npmjs.com/org/usebrim">npm</a>
</p>

```bash
npm install @usebrim/core
```

Use `createClient` with your connectors and chain adapters when you are assembling the wallet stack yourself. Connectors manage wallet transport, and adapters handle chain-specific address and signing behavior. The shared exports include `ConnectError`, `ChainId` and CAIP account parsing.

See the [Brim documentation](https://brim.3rike.com/docs) for the full setup and examples.

## License

MIT
