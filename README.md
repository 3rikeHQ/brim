# Brim docs

The documentation for [Brim](https://brim.3rike.com), built with [Mintlify](https://mintlify.com) and served at https://brim.3rike.com/docs.

## Preview

```bash
npm i -g mint
mint dev
```

Run `mint validate` and `mint broken-links` before you push.

## Publishing

Mintlify deploys every push to `main`. The Brim dashboard app on Vercel proxies `/docs` to Mintlify when its `MINTLIFY_SUBDOMAIN` environment variable is set.
