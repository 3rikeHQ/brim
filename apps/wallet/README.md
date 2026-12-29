# Brim passkey wallet

The page apps open so a person can make and use a Stellar wallet with Face ID or a fingerprint.
It runs at `wallet.getbrim.xyz`. **Testnet only for now.**

- The wallet is derived on the device: passkey PRF, 24 words (BIP-39), account
  `m/44'/148'/0'` (SEP-5). Nothing is stored and Brim never receives a key.
- The address of this page, the PRF input and the derivation path are permanent. Changing any
  of them gives every person a different, empty wallet.
- `/try` is a stand-in app for testing the popup. Remove it before mainnet.
- Any site can currently ask. The approval screen shows which. Checking the project's allowed
  sites comes with the SDK connector.

```bash
pnpm install
pnpm check
pnpm dev   # http://localhost:5190
```

## In a modal

The SDK shows the wallet in a frame at `/frame` (`api/frame.ts`). The frame gets the wallet only
when the project lists the site in the dashboard. Otherwise the modal offers a window instead.
