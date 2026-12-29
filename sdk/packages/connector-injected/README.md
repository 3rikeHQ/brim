<p align="center">
  <a href="https://docs.getbrim.xyz">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/dark.svg">
      <img src="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/light.svg" alt="Brim" width="174">
    </picture>
  </a>
</p>

<h1 align="center">@usebrim/connector-injected</h1>

<p align="center">Browser extension and direct wallet connectors for Stellar.</p>

<p align="center">
  <a href="https://docs.getbrim.xyz"><strong>Documentation</strong></a> ·
  <a href="https://getbrim.xyz/dashboard">Dashboard</a> ·
  <a href="https://www.npmjs.com/org/usebrim">npm</a>
</p>

```bash
npm install @usebrim/connector-injected
```

Call `createVarialConnector` for the Varial browser extension (formerly Freighter), or `createDirectConnectors` to add the other supported direct wallets. These factories are for custom setups with `@usebrim/core`. The Brim SDK registers them for you.

See the [Brim documentation](https://docs.getbrim.xyz) for the full setup and examples.

## License

MIT
