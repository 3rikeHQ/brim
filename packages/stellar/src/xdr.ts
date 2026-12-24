import { ConnectError } from "@3rike-connect/core";
import { FeeBumpTransaction, Keypair, TransactionBuilder } from "@stellar/stellar-sdk";

export function parseTransaction(xdr: string, passphrase: string) {
  try {
    return TransactionBuilder.fromXdr(xdr, passphrase);
  } catch (cause) {
    throw new ConnectError("INVALID_PAYLOAD", "Not a valid transaction envelope", { cause });
  }
}

/**
 * Accepts a wallet's signed envelope only if the payload is identical to what was
 * requested, every existing signature is preserved, and `signer` added a signature
 * that verifies on the requested network. Other co-signatures are allowed.
 */
export function verifySignedTransaction(args: {
  unsignedXdr: string;
  signedXdr: string;
  passphrase: string;
  signer: string;
}): void {
  const before = parseTransaction(args.unsignedXdr, args.passphrase);
  let after: typeof before;
  try {
    after = parseTransaction(args.signedXdr, args.passphrase);
  } catch (cause) {
    throw new ConnectError("INVALID_RESPONSE", "Wallet returned an unreadable envelope", {
      cause,
    });
  }

  const hash = before.hash();
  const sameKind = before instanceof FeeBumpTransaction === after instanceof FeeBumpTransaction;
  if (!sameKind || !equalBytes(hash, after.hash())) {
    throw new ConnectError("INVALID_RESPONSE", "Wallet changed the transaction payload");
  }

  const encode = (tx: typeof before) => tx.signatures.map((s) => s.toXdr("base64"));
  const signed = encode(after);
  if (!encode(before).every((s) => signed.includes(s))) {
    throw new ConnectError("INVALID_RESPONSE", "Wallet dropped an existing signature");
  }

  const keypair = Keypair.fromPublicKey(args.signer);
  if (!after.signatures.some((s) => keypair.verify(hash, s.signature.value))) {
    throw new ConnectError(
      "SIGNATURE_VALIDATION_FAILED",
      "No valid signature from the requested account on the requested network",
    );
  }
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}
