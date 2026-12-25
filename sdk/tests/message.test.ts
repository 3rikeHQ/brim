import { Keypair } from "@stellar/stellar-sdk";
import { signMessage } from "@usebrim/testing";
import { stellarAdapter, verifySignedMessage } from "@usebrim/stellar";
import { describe, expect, it } from "vitest";

// The test cases published in SEP-53.
const seed = "SAKICEVQLYWGSOJS4WW7HZJWAHZVEEBS527LHK5V4MLJALYKICQCJXMW";
const address = "GBXFXNDLV4LSWA4VB7YIL5GBD7BVNR22SGBTDKMO2SBZZHDXSKZYCP7L";
const cases = [
  [
    "Hello, World!",
    "fO5dbYhXUhBMhe6kId/cuVq/AfEnHRHEvsP8vXh03M1uLpi5e46yO2Q8rEBzu3feXQewcQE5GArp88u6ePK6BA==",
  ],
  [
    "こんにちは、世界！",
    "CDU265Xs8y3OWbB/56H9jPgUss5G9A0qFuTqH2zs2YDgTm+++dIfmAEceFqB7bhfN3am59lCtDXrCtwH2k1GBA==",
  ],
] as const;

describe("message signatures", () => {
  it.each(cases)("verifies the standard's signature of %s", (message, signature) => {
    expect(verifySignedMessage({ message, signature, address })).toBe(true);
    expect(signMessage(message, Keypair.fromSecret(seed))).toBe(signature);
  });

  it("refuses another message, another account and junk", () => {
    const [message, signature] = cases[0];
    const other = Keypair.random().publicKey();
    expect(verifySignedMessage({ message: "Hello, World?", signature, address })).toBe(false);
    expect(verifySignedMessage({ message, signature, address: other })).toBe(false);
    for (const junk of ["", "not base64!", btoa("short")]) {
      expect(verifySignedMessage({ message, signature: junk, address })).toBe(false);
    }
  });

  it("limits what it will ask a wallet to sign", () => {
    const check = (payload: unknown) => () =>
      stellarAdapter().validatePayload("signMessage", payload, "stellar:testnet");
    expect(check("x".repeat(1024))).not.toThrow();
    for (const payload of ["", 5, "x".repeat(1025), "é".repeat(513)]) {
      expect(check(payload)).toThrow();
    }
  });
});
