# @usebrim/registry

Wallet metadata and WalletConnect app links for the Brim wallet picker.

```bash
npm install @usebrim/registry
```

Read `wallets` for wallet definitions and supported connection methods. Call `buildPairingLink` with a supported link template and a WalletConnect URI to derive a wallet launch link. Use `detectMobilePlatform` to distinguish iOS and Android in the picker.

See the [Brim SDK documentation](https://github.com/3rikeHQ/brim-sdk#readme) for the full setup and examples.
