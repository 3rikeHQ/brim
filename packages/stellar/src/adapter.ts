import { ConnectError, type ChainAdapter, type ChainId } from "@usebrim/core";
import { Networks, StrKey } from "@stellar/stellar-sdk";
import { messageOf, verifySignedMessage } from "./message.js";
import { parseTransaction, verifySignedTransaction } from "./xdr.js";

export const STELLAR_PUBNET = "stellar:pubnet" satisfies ChainId;
export const STELLAR_TESTNET = "stellar:testnet" satisfies ChainId;

const PASSPHRASES: Partial<Record<ChainId, string>> = {
  [STELLAR_PUBNET]: Networks.PUBLIC,
  [STELLAR_TESTNET]: Networks.TESTNET,
};

export function passphraseFor(chainId: ChainId): string {
  const passphrase = PASSPHRASES[chainId];
  if (!passphrase) throw new ConnectError("UNSUPPORTED_CHAIN", `Unknown chain ${chainId}`);
  return passphrase;
}

export type SignedStellarTransaction = { signedTxXdr: string; signerAddress?: string };
/** `signedMessage` is the base64 signature. The message itself is what you passed in. */
export type SignedStellarMessage = { signedMessage: string; signerAddress?: string };

function xdrOf(payload: unknown): string {
  if (typeof payload !== "string" || !payload) {
    throw new ConnectError("INVALID_PAYLOAD", "Expected a base64 XDR envelope");
  }
  return payload;
}

/** Ed25519 `G...` accounts only; contract and muxed accounts are not qualified yet. */
export function stellarAdapter(): ChainAdapter {
  return {
    namespace: "stellar",
    isChain: (chainId) => chainId in PASSPHRASES,
    isAddress: (address) => StrKey.isValidEd25519PublicKey(address),

    remote: {
      signTransaction: {
        method: "stellar_signXDR",
        encode: (payload) => ({ xdr: xdrOf(payload) }),
        decode(response) {
          const signed = (response as { signedXDR?: unknown } | null)?.signedXDR;
          if (typeof signed !== "string" || !signed) {
            throw new ConnectError("INVALID_RESPONSE", "Wallet response has no signedXDR");
          }
          return { signedTxXdr: signed } satisfies SignedStellarTransaction;
        },
      },
      signMessage: {
        method: "stellar_signMessage",
        encode: (payload) => ({ message: messageOf(payload) }),
        decode(response) {
          const { signature } = (response ?? {}) as { signature?: unknown };
          if (typeof signature !== "string" || !signature) {
            throw new ConnectError("INVALID_RESPONSE", "Wallet response has no signature");
          }
          return { signedMessage: signature } satisfies SignedStellarMessage;
        },
      },
    },

    validatePayload(operation, payload, chainId) {
      if (operation === "signMessage") {
        messageOf(payload);
        return;
      }
      if (operation !== "signTransaction") {
        throw new ConnectError("UNSUPPORTED_METHOD", `${operation} is not implemented`);
      }
      parseTransaction(xdrOf(payload), passphraseFor(chainId));
    },

    validateResult({ operation, payload, result, chainId, address }) {
      if (operation === "signMessage") {
        const answer = result as SignedStellarMessage | null;
        if (typeof answer?.signedMessage !== "string") {
          throw new ConnectError("INVALID_RESPONSE", "No signature returned");
        }
        const signature = answer.signedMessage;
        const signed =
          (!answer.signerAddress || answer.signerAddress === address) &&
          verifySignedMessage({ message: messageOf(payload), signature, address });
        if (!signed) {
          throw new ConnectError(
            "SIGNATURE_VALIDATION_FAILED",
            "The signature is not the requested account signing this message",
          );
        }
        return;
      }
      const signed = result as SignedStellarTransaction | null;
      if (typeof signed?.signedTxXdr !== "string") {
        throw new ConnectError("INVALID_RESPONSE", "No signed transaction returned");
      }
      if (signed.signerAddress && signed.signerAddress !== address) {
        throw new ConnectError("SIGNATURE_VALIDATION_FAILED", "Signed by a different account");
      }
      verifySignedTransaction({
        unsignedXdr: xdrOf(payload),
        signedXdr: signed.signedTxXdr,
        passphrase: passphraseFor(chainId),
        signer: address,
      });
    },
  };
}
