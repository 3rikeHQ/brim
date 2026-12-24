import { fileURLToPath } from "node:url";

/** Resolve workspace packages to source so dev and tests need no prior build. */
export const aliases = Object.fromEntries(
  [
    "contracts",
    "core",
    "stellar",
    "registry",
    "connector-walletconnect",
    "connector-injected",
    "sdk",
    "testing",
    "react",
  ].map((name) => [
    `@3rike-connect/${name}`,
    fileURLToPath(new URL(`./packages/${name}/src/index.ts`, import.meta.url)),
  ]),
);
