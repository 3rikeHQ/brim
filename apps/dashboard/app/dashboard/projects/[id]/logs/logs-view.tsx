"use client";

import { ANALYTICS_WALLETS, type SdkLogEntry, type SdkLogReport } from "@brim/contracts";
import { useState, type FormEvent } from "react";
import { call } from "../../../../api";
import { Problem } from "../../../../ui";
import { uploadLogs } from "../../../actions";
import { useWork } from "../../../shell";
import { Time } from "../../../time";
import { useProject } from "../project";

const MAX_UPLOAD_BYTES = 16 * 1024;

export function SdkLogs({ reports }: { reports: SdkLogReport[] }) {
  const { project, manages } = useProject();
  const work = useWork();
  const [uploaded, setUploaded] = useState("");

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("logs");
    setUploaded("");
    void work.run("upload", async () => {
      if (!(file instanceof File) || !file.size || file.size > MAX_UPLOAD_BYTES) {
        throw new Error("Choose a JSON log export up to 16 KB.");
      }
      const parsed: unknown = await file.text().then((text) => {
        try {
          return JSON.parse(text) as unknown;
        } catch {
          throw new Error("The file could not be read as JSON.");
        }
      });
      const entries = Array.isArray(parsed)
        ? parsed
        : (parsed as { entries?: unknown } | null)?.entries;
      if (!Array.isArray(entries) || !entries.length)
        throw new Error("The log export is empty or invalid.");
      const report = await call(uploadLogs(project.id, entries));
      form.reset();
      setUploaded(`Report ${report.id} uploaded.`);
    });
  }

  return (
    <div className="grid min-w-0 max-w-3xl gap-6">
      <header className="grid gap-2">
        <h1>SDK logs</h1>
        <p className="text-muted">
          Connection reports sent from the wallet popup or uploaded here. Anyone who has your
          project ID can send one, so do not trust what a report says without checking.
        </p>
      </header>
      <section className="grid gap-3" aria-label="Recent SDK log reports">
        {reports.length === 0 && (
          <p className="note">
            No reports received in the last 30 days. With <code>analytics: true</code> in your Brim
            options, a connection that fails or is canceled is reported here.
          </p>
        )}
        {reports.map((report, index) => (
          <Report key={report.id} report={report} first={index === 0} />
        ))}
      </section>
      {manages && (
        <details className="analytics-panel">
          <summary className="cursor-pointer font-medium">Upload a log report</summary>
          <form className="mt-4 grid gap-4" onSubmit={upload}>
            <label className="field">
              <span className="label">SDK log export</span>
              <input
                className="input max-w-full"
                type="file"
                name="logs"
                accept=".json,application/json"
                required
              />
              <span className="hint">
                Upload the JSON returned by <code>getDiagnosticLogs()</code>, up to 50 entries.
              </span>
            </label>
            <button className="btn go justify-self-start" disabled={Boolean(work.busy)}>
              {work.busy ? "Uploading" : "Upload logs"}
            </button>
            <Problem text={work.error} />
            {uploaded && (
              <p role="status" className="text-sm">
                {uploaded}
              </p>
            )}
          </form>
        </details>
      )}
    </div>
  );
}

/** What each code means to the person reading it. */
const MEANING: Record<SdkLogEntry["code"], string> = {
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

const WALLETS = ANALYTICS_WALLETS;

/** Time since the report's first entry. */
const after = (from: string, at: string) =>
  `+${((Date.parse(at) - Date.parse(from)) / 1000).toFixed(1)} s`;

function Report({ report, first }: { report: SdkLogReport; first: boolean }) {
  // Named after what went wrong, or else how it ended.
  const latest = [...report.entries].reverse();
  const main =
    latest.find((entry) => entry.level === "error") ??
    latest.find((entry) => entry.level === "warn") ??
    latest[0];
  const start = report.entries[0]?.at ?? report.reportedAt;
  return (
    <details className="analytics-panel report" data-level={main?.level} open={first}>
      <summary className="cursor-pointer">
        <span className="font-semibold">
          {main?.wallet ? `${WALLETS[main.wallet]}: ` : ""}
          {main ? MEANING[main.code] : "Empty report"}
        </span>
        <span className="block text-sm text-muted">
          <Time at={report.reportedAt} />,{" "}
          {report.source === "sdk" ? "wallet popup or SDK" : "dashboard upload"}
        </span>
      </summary>
      {report.origin && <p className="mt-3 text-sm break-all text-muted">{report.origin}</p>}
      <ol className="events">
        {report.entries.map((entry, index) => (
          <li key={`${entry.at}:${index}`} data-level={entry.level}>
            <span>
              {MEANING[entry.code]}
              <span className="sr-only">, {entry.level}</span>
            </span>
            <small>
              <code>{entry.code}</code>
              {entry.wallet ? `, ${WALLETS[entry.wallet]}` : ""}
            </small>
            <time dateTime={entry.at}>{after(start, entry.at)}</time>
          </li>
        ))}
      </ol>
      <p className="hint">Report {report.id}</p>
    </details>
  );
}
