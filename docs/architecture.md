# Architecture

1. **Two IDs.** `projectId` identifies your app to the 3rike Connect platform.
   `walletConnectProjectId` is your own Reown ID. The upstream ID resolves as the inline option,
   then the one saved in the dashboard, then a managed binding (none is offered today), then
   unavailable. A malformed or refused ID never falls back.
2. WalletConnect's Sign Client and relay carry mobile and QR connections.
3. The core is chain-agnostic. There is no current wallet or current chain: connections carry
   scopes, each chain has its own active account, and every request names both.
4. Stellar rules live in `packages/stellar`. EVM and Solana adapters do not exist; tests use mock
   adapters to check that the core does not assume Stellar.
5. Keys, pairing URIs, XDR, signatures and wallet addresses never go to the platform.

## Not built yet

| Item                                                                                    | Current state                                                  |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Physical device tests                                                                   | None                                                           |
| Typed lifecycle events                                                                  | State subscription only                                        |
| Cross-tab lock                                                                          | One prompt per connection is enforced per tab, not across tabs |
| Request queueing                                                                        | A second request is refused, not queued                        |
| `prepareConnection` / `launchConnection`, `requestScopes`, `switchNetwork`, `getSigner` | Not built                                                      |
| Message and auth-entry signing, submission, EVM and Solana adapters                     | Not built                                                      |
