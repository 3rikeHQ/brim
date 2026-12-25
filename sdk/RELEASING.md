# Releasing

All `@usebrim/*` packages share one version. From `sdk/`, on an up-to-date `main`:

```bash
pnpm release:version 1.2.3
pnpm check
git commit -am "Release 1.2.3"
git tag v1.2.3
git push origin main v1.2.3
```

The tag starts the **Release SDK** workflow. It checks the packages, publishes them to npm and
creates the GitHub release. A version such as `1.2.3-beta.1` goes to the `next` tag on npm.

If it fails part way, fix the cause and re-run the failed jobs: published packages are skipped.

## One-time npm setup

The workflow has no npm token. Each package trusts it instead
([trusted publishing](https://docs.npmjs.com/trusted-publishers)). Do this once for every package,
signed in as an owner. A new package must be published by hand once before it can be set up.

```bash
for name in contracts core registry stellar connector-injected connector-walletconnect sdk react; do
  npx -y npm@12 trust github "@usebrim/$name" \
    --repo 3rikeHQ/brim --file release.yml --env npm --allow-publish --yes
done
```
