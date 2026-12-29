import { hmac } from "@noble/hashes/hmac.js";
import { sha512 } from "@noble/hashes/sha2.js";
import { entropyToMnemonic, mnemonicToSeedSync } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { Keypair } from "@stellar/stellar-sdk";

/*
 * Everything here is permanent. Changing the input, the word list or the path gives every
 * person a different, empty wallet.
 */

/** The input handed to the passkey. */
export const PRF_INPUT = new TextEncoder().encode("brim-stellar-v1");

/** 32 secret bytes to the 24 words a person can back up. */
export const wordsFrom = (secret: Uint8Array) => entropyToMnemonic(secret, wordlist);

/** SEP-5: account m/44'/148'/index' (SLIP-10, ed25519). */
export function accountFrom(words: string, index = 0): Keypair {
  let node = hmac(sha512, new TextEncoder().encode("ed25519 seed"), mnemonicToSeedSync(words));
  for (const step of [44, 148, index]) {
    const data = new Uint8Array(37);
    data.set(node.subarray(0, 32), 1);
    new DataView(data.buffer).setUint32(33, (step | 0x80000000) >>> 0);
    node = hmac(sha512, node.subarray(32), data);
  }
  return Keypair.fromRawEd25519Seed(
    node.slice(0, 32) as Parameters<typeof Keypair.fromRawEd25519Seed>[0],
  );
}
