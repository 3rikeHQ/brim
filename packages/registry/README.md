<p align="center">
  <a href="https://brim.3rike.com/docs">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3rikeHQ/brim-docs/main/logo/dark.svg">
      <img src="https://raw.githubusercontent.com/3rikeHQ/brim-docs/main/logo/light.svg" alt="Brim" width="174">
    </picture>
  </a>
</p>

<h1 align="center">@usebrim/registry</h1>

<p align="center">Wallet metadata and WalletConnect app links for the Brim wallet picker.</p>

<p align="center">
  <a href="https://brim.3rike.com/docs"><strong>Documentation</strong></a> ·
  <a href="https://brim.3rike.com/dashboard">Dashboard</a> ·
  <a href="https://www.npmjs.com/org/usebrim">npm</a>
</p>

```bash
npm install @usebrim/registry
```

Read `wallets` for wallet definitions and supported connection methods. Call `buildPairingLink` with a supported link template and a WalletConnect URI to derive a wallet launch link. Use `detectMobilePlatform` to distinguish iOS and Android in the picker.

See the [Brim documentation](https://brim.3rike.com/docs) for the full setup and examples.

## License

MIT
