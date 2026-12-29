import { Asset, Networks, Transaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { WalletError } from "./request";

/** One thing a transaction does, in words. `danger` marks what a person must not wave through. */
export type Step = { title: string; rows: [string, string][]; danger?: string };

export type Review = { transaction: Transaction; steps: Step[]; fee: string; memo?: string };

const assetName = (asset: Asset) =>
  asset.isNative() ? "XLM" : `${asset.getCode()} from ${asset.getIssuer()}`;

function step(operation: Transaction["operations"][number], signer: string): Step {
  const other = operation.source && operation.source !== signer;
  const from: [string, string][] = other ? [["Acting account", operation.source!]] : [];
  switch (operation.type) {
    case "payment":
      return {
        title: "Send money",
        rows: [
          ["Amount", `${operation.amount} ${assetName(operation.asset)}`],
          ["To", operation.destination],
          ...from,
        ],
      };
    case "createAccount":
      return {
        title: "Create an account and send it money",
        rows: [
          ["Amount", `${operation.startingBalance} XLM`],
          ["To", operation.destination],
          ...from,
        ],
      };
    case "changeTrust":
      return {
        title: operation.limit === "0.0000000" ? "Remove a token" : "Accept a token",
        rows: [
          [
            "Token",
            operation.line instanceof Asset ? assetName(operation.line) : "A liquidity pool share",
          ],
          ...from,
        ],
      };
    default:
      return {
        title: `Another action: ${operation.type}`,
        rows: from,
        danger:
          "Brim cannot explain this action. It may give away control of your wallet or your money. Only approve it if you trust this app completely.",
      };
  }
}

/** What the person is asked to sign. */
export function review(xdr: string, signer: string): Review {
  let transaction;
  try {
    transaction = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
  } catch {
    throw new WalletError("INVALID_PAYLOAD", "That is not a transaction Brim can read.");
  }
  if (!(transaction instanceof Transaction)) {
    throw new WalletError("INVALID_PAYLOAD", "Brim does not sign fee bump transactions.");
  }
  const steps = transaction.operations.map((operation) => step(operation, signer));
  if (transaction.source !== signer) {
    steps.unshift({ title: "Paid from another account", rows: [["Account", transaction.source]] });
  }
  const memo = transaction.memo.value;
  return {
    transaction,
    steps,
    fee: `${(Number(transaction.fee) / 1e7).toFixed(7).replace(/\.?0+$/, "")} XLM`,
    ...(memo ? { memo: String(memo) } : {}),
  };
}
