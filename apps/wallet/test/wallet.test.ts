import {
  Account,
  Asset,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { expect, it } from "vitest";
import { review } from "../src/describe";
import { accountFrom, wordsFrom } from "../src/keys";
import { parseRequest } from "../src/request";

// If this fails, every existing wallet has moved. Do not change the expected values.
it("derives accounts as other Stellar wallets do (SEP-5 test 1)", () => {
  const words = "illness spike retreat truth genius clock brain pass fit cave bargain toe";
  expect(accountFrom(words).publicKey()).toBe(
    "GDRXE2BQUC3AZNPVFSCEZ76NJ3WWL25FYFK6RGZGIEKWE4SOOHSUJUJ6",
  );
  expect(accountFrom(words).secret()).toBe(
    "SBGWSG6BTNCKCOB3DIFBGCVMUPQFYPA2G4O34RMTB343OYPXU5DJDVMN",
  );
  expect(wordsFrom(new Uint8Array(32).fill(7)).split(" ")).toHaveLength(24);
});

const request = { brim: 1, type: "request", id: "1", network: "testnet" };

it("refuses mainnet and anything it does not know", () => {
  expect(parseRequest({ ...request, method: "connect" }).method).toBe("connect");
  expect(() => parseRequest({ ...request, network: "mainnet", method: "connect" })).toThrow(
    "testnet only",
  );
  expect(() => parseRequest({ ...request, method: "exportKeys" })).toThrow("cannot do that");
  expect(() => parseRequest({ ...request, method: "signTransaction", address: "G" })).toThrow();
});

it("puts a transaction into words and flags what it cannot explain", () => {
  const me = Keypair.random().publicKey();
  const them = Keypair.random().publicKey();
  const xdr = new TransactionBuilder(new Account(me, "1"), {
    fee: "100",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(Operation.payment({ destination: them, asset: Asset.native(), amount: "5" }))
    .addOperation(Operation.setOptions({ signer: { ed25519PublicKey: them, weight: 1 } }))
    .setTimeout(0)
    .build()
    .toXDR();
  const { steps, fee } = review(xdr, me);
  expect(steps[0]).toEqual({
    title: "Send money",
    rows: [
      ["Amount", "5.0000000 XLM"],
      ["To", them],
    ],
  });
  expect(steps[1]?.danger).toContain("control of your wallet");
  expect(fee).toBe("0.00002 XLM");
  expect(() => review("nonsense", me)).toThrow();
});
