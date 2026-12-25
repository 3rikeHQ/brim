import { verifySignedMessage, type SignedStellarMessage } from "@usebrim/stellar";
import type { createClient } from "@usebrim/core";

type Client = ReturnType<typeof createClient>;
type Target = Parameters<Client["signMessage"]>[0] & { accountId: string };

/**
 * Signs a fresh message and checks the signature. A real app would check it on its server,
 * with a random value the server made and accepts only once.
 */
export async function signAndVerify(client: Client, target: Target): Promise<boolean> {
  const message = `Brim demo sign-in\nNonce: ${crypto.randomUUID()}`;
  const { signedMessage } = await client.signMessage<SignedStellarMessage>(target, message);
  const address = target.accountId.split(":")[2]!;
  return verifySignedMessage({ message, signature: signedMessage, address });
}
