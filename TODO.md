# To do

- **Move the docs to `docs.brim.3rike.com`.** They are served at `brim.3rike.com/docs`, the same
  origin as the dashboard, so a script on a docs page can act as whoever is signed in. It takes one
  DNS record, the custom domain set in Mintlify, a redirect from `/docs`, and removing the rewrites
  in `apps/dashboard/next.config.ts` and their entries in `apps/dashboard/proxy.ts`.
