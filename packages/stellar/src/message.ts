import { ConnectError } from "@usebrim/core";
import { hash, Keypair } from "@stellar/stellar-sdk";

/** Varial mobile refuses anything longer. */
export const MESSAGE_LIMIT_BYTES = 1024;

const PREFIX = "Stellar Signed Message:\n";

export function messageOf(payload: unknown): string {
  if (typeof payload !== "string" || !payload) {
    throw new ConnectError("INVALID_PAYLOAD", "Expected a message to sign");
  }
  if (new TextEncoder().encode(payload).length > MESSAGE_LIMIT_BYTES) {
    throw new ConnectError("INVALID_PAYLOAD", `A message is at most ${MESSAGE_LIMIT_BYTES} bytes`);
  }
  return payload;
}

/**
 * Whether `signature` (base64) is `address` signing `message`, as SEP-53 sets out.
 * Run this on your server before you treat a signature as a login.
 */
export function verifySignedMessage(args: {
  message: string;
  signature: string;
  address: string;
}): boolean {
  try {
    const signature = Uint8Array.from(atob(args.signature), (char) => char.charCodeAt(0));
    if (signature.length !== 64) return false;
    const payload = new TextEncoder().encode(PREFIX + args.message);
    return Keypair.fromPublicKey(args.address).verify(
      hash(payload as Parameters<typeof hash>[0]),
      signature as Parameters<Keypair["verify"]>[1],
    );
  } catch {
    return false;
  }
}
