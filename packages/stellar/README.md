# @usebrim/stellar

Stellar chain adapter and signed-XDR validation for Brim.

```bash
npm install @usebrim/stellar
```

Pass `stellarAdapter` to the core client when configuring Stellar manually. Use `STELLAR_TESTNET` or `STELLAR_PUBNET` for chain selection. The adapter verifies signed transactions against the requested transaction, account and network.

See the [Brim SDK documentation](https://github.com/3rikeHQ/brim-sdk#readme) for the full setup and examples.
