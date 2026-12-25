# Wallet research, 24 December 2026

Read from source and docs. None of it has been run against a real wallet.

## Dependencies

- `@stellar/freighter-api` is deprecated; the SDK uses `@stellar/varial-sdk` 7.0.0.
- Sign Client 2.26.2 moves `requiredNamespaces` into `optionalNamespaces`, so a proposal cannot
  enforce anything. The approval is validated afterwards.
- TypeScript is pinned to 6.0.3 because `typescript-eslint` does not support 7.

## The WalletConnect relay

- A refused connection closes the socket with code 3000. `Project not found` was observed.
  `Unauthorized: origin not allowed` is quoted in third-party reports and 1013 (too many
  requests) is in Reown's docs; neither was observed.
- `localhost` is always permitted by the origin allowlist, so origin refusal needs a real domain.
- Some network DNS resolvers fail to resolve `relay.walletconnect.org`. Check this first if
  every pairing times out.

## Varial Mobile (`stellar/freighter-mobile`, `main`)

| Method                     | Params                                 | Result                               |
| -------------------------- | -------------------------------------- | ------------------------------------ |
| `stellar_signXDR`          | `{ xdr }`                              | `{ signedXDR }`                      |
| `stellar_signAndSubmitXDR` | `{ xdr }`                              | `{ status: "success" }`              |
| `stellar_signMessage`      | `{ message }`, max 10240 bytes, SEP-53 | `{ signature }`                      |
| `stellar_signAuthEntry`    | `{ entryXdr }` (a `HashIdPreimage`)    | `{ signedAuthEntry, signerAddress }` |

Reown's RPC reference documents only the first two.

- **Wrong network on connect:** if the proposal does not include the wallet's active
  chain, it shows a toast and neither approves nor rejects. The dApp only times out, so
  the UI must tell the user to check the wallet's network.
- **Rejections:** every refusal, including internal signing faults, uses code 5000.
- **Pairing link:** the app registers `freighterwallet://` and pairs from a `uri=`
  parameter, but only for URLs containing a build-time prefix that is not public. Its
  mock dApp uses `freighterdev://wc?uri=…` for dev builds. The registry's
  `freighterwallet://wc?uri=…` is an inference and is the first thing to test.

## Vendor help articles

- [Varial](https://help.varialwallet.com/article/y848tzczm2-how-do-i-connect-to-dapps): the
  documented mobile-browser route is **copy the URI, open Varial, scanner icon, paste**. No link
  format is published.
- [LOBSTR](https://lobstr.freshdesk.com/support/solutions/articles/151000001589-walletconnect-how-to-log-in-and-use-your-stellar-wallet-from-lobstr-with-other-services):
  WalletConnect menu, then New connection, then scan. The WalletConnect screen must stay open to
  receive signature requests. No paste option or link format is described.

So neither wallet has a confirmed one-tap link, and LOBSTR may have no same-device route at all.
That is the first thing to test on a phone.

LOBSTR's listing in the WalletConnect directory (`explorer-api.walletconnect.com`) gives
`lobstr://` as its native link, so the registry now opens `lobstr://wc?uri=…`. A phone test is
still pending.

## LOBSTR networks

One manual check on a phone, against the demo: LOBSTR refused a `stellar:testnet` proposal ("This
service did not request a Stellar WalletConnect connection") and accepted a `stellar:pubnet` one.
The registry therefore lists it as Mainnet only. Not recorded: app version, operating system, and
whether another LOBSTR setup accepts Testnet. A full device run is still pending.
