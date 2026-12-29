<p align="center">
  <a href="https://docs.getbrim.xyz">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/dark.svg">
      <img src="https://raw.githubusercontent.com/3rikeHQ/brim/main/docs/logo/light.svg" alt="Brim" width="174">
    </picture>
  </a>
</p>

<h1 align="center">@usebrim/stellar</h1>

<p align="center">Stellar chain adapter and signed-XDR validation for Brim.</p>

<p align="center">
  <a href="https://docs.getbrim.xyz"><strong>Documentation</strong></a> ·
  <a href="https://getbrim.xyz/dashboard">Dashboard</a> ·
  <a href="https://www.npmjs.com/org/usebrim">npm</a>
</p>

```bash
npm install @usebrim/stellar
```

Pass `stellarAdapter` to the core client when configuring Stellar manually. Use `STELLAR_TESTNET` or `STELLAR_PUBNET` for chain selection. The adapter verifies signed transactions against the requested transaction, account and network.

See the [Brim documentation](https://docs.getbrim.xyz) for the full setup and examples.

## License

MIT
