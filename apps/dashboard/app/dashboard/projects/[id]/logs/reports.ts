import type { SdkLogEntry, SdkLogReport } from "@brim/contracts";

type Code = SdkLogEntry["code"];

/** What each code means to the person reading it. */
export const MEANING: Record<Code, string> = {
  CONNECT_STARTED: "Started connecting",
  CONNECTED: "Connected",
  UNKNOWN: "Something went wrong",
  TRANSPORT_NOT_CONFIGURED: "Phone wallets are not set up",
  TRANSPORT_DISABLED: "Phone wallets are switched off",
  WALLETCONNECT_INVALID_PROJECT_ID: "Reown does not accept the WalletConnect ID",
  WALLETCONNECT_ORIGIN_DENIED: "This site is not on your Reown allowlist",
  WALLETCONNECT_RATE_LIMITED: "Reown is limiting how often you connect",
  WALLETCONNECT_CONFIG_CHANGED: "The WalletConnect settings changed",
  PROVIDER_UNAVAILABLE: "The wallet did not answer",
  WALLET_NOT_AVAILABLE: "The wallet is not available here",
  USER_REJECTED: "The person declined",
  USER_CANCELED: "The person canceled",
  APPROVAL_EXPIRED: "Nobody approved in time",
  SESSION_EXPIRED: "The session expired",
  SESSION_REVOKED: "The wallet ended the session",
  UNSUPPORTED_CHAIN: "The wallet does not support this network",
  UNSUPPORTED_METHOD: "The wallet cannot do this",
  ACCOUNT_MISMATCH: "The wallet answered for another account",
  CHAIN_MISMATCH: "The wallet was on another network",
  INVALID_PAYLOAD: "The request was not valid",
  INVALID_RESPONSE: "The wallet sent an invalid answer",
  REQUEST_IN_PROGRESS: "Another request was still open",
  UNKNOWN_OUTCOME: "It is unclear whether this went through",
  SIGNATURE_VALIDATION_FAILED: "The signature did not check out",
  SUBMISSION_FAILED: "The transaction could not be sent",
};

/** Where to look, for the problems a developer can do something about. */
export const ADVICE: Partial<Record<Code, string>> = {
  APPROVAL_EXPIRED:
    "Check the wallet is on the same network as your site. On another network, some wallets show their own error and never answer.",
  PROVIDER_UNAVAILABLE: "Check the wallet is installed, unlocked and up to date.",
  WALLET_NOT_AVAILABLE: "That wallet cannot be used in this browser or on this device.",
  UNSUPPORTED_CHAIN: "Check the networks your project allows against the wallet's.",
  CHAIN_MISMATCH: "Ask the person to switch their wallet to your site's network.",
  TRANSPORT_NOT_CONFIGURED: "Set up phone wallets in your project settings.",
  TRANSPORT_DISABLED: "Switch phone wallets on in your project settings.",
  WALLETCONNECT_INVALID_PROJECT_ID: "Check the WalletConnect ID in your project settings.",
  WALLETCONNECT_ORIGIN_DENIED: "Add this site to the allowlist of your Reown project.",
  WALLETCONNECT_RATE_LIMITED: "Check your Reown project's limits.",
  SIGNATURE_VALIDATION_FAILED: "Check the wallet used the same account and network.",
  SUBMISSION_FAILED: "Check the account has enough XLM and the transaction has not expired.",
};

export type Kind = "problem" | "canceled" | "other";

export type Summary = {
  report: SdkLogReport;
  /** What went wrong, or else how it ended. */
  main: SdkLogEntry | undefined;
  kind: Kind;
  /** One or two words for the row. */
  label: string;
};

const LABELS: Partial<Record<Code, string>> = {
  USER_CANCELED: "Canceled",
  USER_REJECTED: "Declined",
  APPROVAL_EXPIRED: "Timed out",
  CONNECTED: "Connected",
  CONNECT_STARTED: "Unfinished",
};

export function summarize(report: SdkLogReport): Summary {
  const latest = [...report.entries].reverse();
  const main =
    latest.find((entry) => entry.level === "error") ??
    latest.find((entry) => entry.level === "warn") ??
    latest[0];
  const code = main?.code;
  const kind =
    code === "USER_CANCELED" || code === "USER_REJECTED"
      ? "canceled"
      : !code || code === "CONNECTED" || code === "CONNECT_STARTED"
        ? "other"
        : "problem";
  return { report, main, kind, label: (code && LABELS[code]) ?? (code ? "Failed" : "Empty") };
}

export type Problem = { code: Code; wallet: SdkLogEntry["wallet"]; count: number; last: string };

/** The same failure in the same wallet counts once, most frequent first. */
export function problems(summaries: Summary[]): Problem[] {
  const found = new Map<string, Problem>();
  for (const { report, main, kind } of summaries) {
    if (kind !== "problem" || !main) continue;
    const key = `${main.code}:${main.wallet ?? ""}`;
    const same = found.get(key);
    if (!same) {
      found.set(key, { code: main.code, wallet: main.wallet, count: 1, last: report.reportedAt });
    } else {
      same.count += 1;
      if (report.reportedAt > same.last) same.last = report.reportedAt;
    }
  }
  return [...found.values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
}
