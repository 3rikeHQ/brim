"use client";

import type { SdkLogReport } from "@brim/contracts";
import { useCallback, useState, type FormEvent } from "react";
import { api } from "../../../../api";
import { Loading, Problem } from "../../../../ui";
import { useLoad, useWork } from "../../../shell";
import { useProject } from "../project";

const MAX_UPLOAD_BYTES = 16 * 1024;

export default function SdkLogs() {
  const { base, manages } = useProject();
  const work = useWork();
  const [uploaded, setUploaded] = useState("");
  const { data, error, reload } = useLoad(
    useCallback(() => api<{ reports: SdkLogReport[] }>(`${base}/logs`), [base]),
  );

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
      const report = await api<{ id: string }>(`${base}/logs`, "POST", { entries });
      form.reset();
      setUploaded(`Report ${report.id} uploaded.`);
      await reload();
    });
  }

  return (
    <div className="grid min-w-0 gap-6">
      <header className="grid gap-2">
        <h2>SDK logs</h2>
        <p className="text-muted">
          Review connection reports sent from the wallet popup or uploaded here.
        </p>
      </header>
      {manages && (
        <form className="analytics-panel grid gap-4" onSubmit={upload}>
          <h3>Upload a log report</h3>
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
      )}
      <section className="grid gap-3" aria-label="Recent SDK log reports">
        <h3>Recent reports</h3>
        {error && <Problem text={error.message} />}
        {!data && !error && <Loading>Loading SDK logs</Loading>}
        {data?.reports.length === 0 && (
          <p className="text-muted">No reports received in the last 30 days.</p>
        )}
        {data?.reports.map((report) => (
          <Report key={report.id} report={report} />
        ))}
      </section>
    </div>
  );
}

function Report({ report }: { report: SdkLogReport }) {
  return (
    <details className="analytics-panel">
      <summary className="cursor-pointer">
        <span className="font-medium">Report {report.id}</span>
        <span className="ml-3 text-sm text-muted">
          {report.source === "sdk" ? "Wallet popup or SDK" : "Dashboard upload"} ·{" "}
          <time dateTime={report.reportedAt}>{new Date(report.reportedAt).toLocaleString()}</time>
        </span>
      </summary>
      {report.origin && <p className="mt-3 text-sm break-all text-muted">{report.origin}</p>}
      <div
        className="mt-3 overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label={`Entries in report ${report.id}`}
      >
        <table className="analytics-table">
          <thead>
            <tr>
              {["Time", "Wallet", "Level", "Code"].map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.entries.map((entry, index) => (
              <tr key={`${entry.at}:${index}`}>
                <th scope="row">
                  <time dateTime={entry.at}>{new Date(entry.at).toLocaleString()}</time>
                </th>
                <td>{entry.wallet ?? "—"}</td>
                <td className="capitalize">{entry.level}</td>
                <td>
                  <code>{entry.code}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
