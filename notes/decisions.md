# Architecture decisions

Source: consolidated plan v2, revision 2.1, 24 December 2026. It supersedes the earlier plans.

SDK decisions and its gaps are in the SDK repository, `docs/architecture.md`.

1. The SDK is a separate, publishable repository. The API and dashboard have since moved
   to their own open-source repositories. `packages/contracts` over there is the API's shared shape.
2. The backend is a modular monolith and never receives keys, pairing URIs, XDR, signatures or
   wallet addresses.
3. Login and sessions are Better Auth's, pinned past pnpm's one-day minimum release age. Tenant
   access is checked in `src/access.ts` in brim-api; outsiders get 404.
4. Connection tests are posted to `/v1/sdk/projects/:publicId/diagnostics` (the plan put them
   under the management path, which a dApp's page cannot authenticate to). They are reports from
   the developer's page, not proof.
5. Secret keys (`brim_sk_…`) let a developer's server manage one project. Only a SHA-256 hash is
   stored and the key is shown once. A key cannot list, create or revoke keys, disable the project
   or reach another project, and a bad key is refused even beside a valid session cookie. Up to 10
   are active per project. The browser SDK needs only the public project ID.

## Why there is no managed or shared Reown ID (checked 24 December 2026)

A shared ID would need Reown's written agreement. It is a later option, not part of the MVP.

| Constraint                                                                                   | Source                                                                                 |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| 10 domains per project unless agreed in writing, naming aggregator and integration partners  | [Terms §3.8](https://reown.com/terms-of-service)                                       |
| Spreading domains over several projects or accounts is a violation                           | Terms §3.8, §11                                                                        |
| Licence is for your "internal business purposes"                                             | Terms §2.2                                                                             |
| "Don't reuse a `projectId`" (best practice)                                                  | [Relay docs](https://docs.reown.com/cloud/relay)                                       |
| An empty allowlist allows all origins. This works technically but does not lift the cap      | Relay docs                                                                             |
| A Dashboard API can manage projects and allowlists; no endpoint reference found              | [Dashboard settings](https://docs.reown.com/cloud/dashboard-configuration-settings.md) |
| Domain verification covers one domain, so apps sharing an ID may show as unverified to users | [Verify docs](https://docs.reown.com/appkit/domain-verification.md)                    |

No partner or platform programme is documented. The route is a written agreement.

## Not yet built in the control plane

| Item                                                         | Current state                                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Domain verification worker                                   | Verified inside the request; no re-verification or domain expiry                |
| Team invitations                                             | Roles are enforced, but there is no way to add a member                         |
| Email verification and password reset                        | Not built: no email provider chosen                                             |
| Quotas                                                       | Per-IP rate limits only. Behind the dashboard proxy all developers share one IP |
| Config caching and signing                                   | 60 s max-age; no ETag, signature or SDK-side cache                              |
| Separate staging and production environments for one project | One environment per project                                                     |
| OpenAPI description, row-level security                      | Not built                                                                       |
