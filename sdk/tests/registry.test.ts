import { parseAccountId } from "@usebrim/core";
import {
  buildPairingLink,
  detectMobilePlatform,
  validateWallets,
  wallets,
} from "@usebrim/registry";
import { Keypair } from "@stellar/stellar-sdk";
import { expect, it } from "vitest";

const varial = wallets.find((w) => w.id === "varial")!.mobile.android!;

it("ships a valid registry", () => {
  expect(validateWallets(wallets)).toEqual([]);
});

it("rejects unreviewed link schemes", () => {
  const bad = structuredClone(wallets);
  bad[0]!.mobile.android = { ...varial, pair: "javascript:alert('{uri}')" };
  expect(validateWallets(bad)).not.toEqual([]);
  expect(buildPairingLink(bad[0]!.mobile.android, "wc:a@2")).toBeNull();
});

it("encodes the pairing URI exactly once", () => {
  const uri = "wc:abc@2?relay-protocol=irn&symKey=00ff";
  const link = buildPairingLink(varial, uri)!;
  // Mirrors how the wallet parses it.
  expect(decodeURIComponent(link.split("uri=")[1]!)).toBe(uri);
  expect(buildPairingLink(varial, "https://evil.example")).toBeNull();
});

it("gives Varial a link it accepts", () => {
  expect(buildPairingLink(varial, "wc:abc@2")).toContain("freighterwallet://wc-redirect");
});

it("parses CAIP-10 accounts without changing case", () => {
  const address = Keypair.random().publicKey();
  expect(parseAccountId(`stellar:testnet:${address}`)).toEqual({
    chainId: "stellar:testnet",
    address,
  });
  for (const bad of ["stellar:testnet", `stellar:testnet:${address}:extra`, "x:y:z"]) {
    expect(parseAccountId(bad)).toBeNull();
  }
});

it("detects mobile platforms", () => {
  expect(detectMobilePlatform("Mozilla/5.0 (Linux; Android 16)")).toBe("android");
  expect(detectMobilePlatform("Mozilla/5.0 (Macintosh)", 5)).toBe("ios");
  expect(detectMobilePlatform("Mozilla/5.0 (X11; Linux x86_64)")).toBeNull();
});
