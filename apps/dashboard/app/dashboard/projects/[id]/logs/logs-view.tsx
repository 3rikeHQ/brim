"use client";

import { ANALYTICS_WALLETS, type SdkLogEntry, type SdkLogReport } from "@brim/contracts";
import { useState, type FormEvent, type ReactNode } from "react";
import { call } from "../../../../api";
import { Problem, Slide } from "../../../../ui";
import { uploadLogs } from "../../../actions";
import { useWork } from "../../../shell";
import { Time, useZone } from "../../../time";
import { useProject } from "../project";
import { ADVICE, MEANING, problems, summarize, type Kind, type Summary } from "./reports";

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
      {reports.length === 0 ? (
        <p className="note">
          No reports received in the last 30 days. With <code>analytics: true</code> in your Brim
          options, a connection that fails or is canceled is reported here.
        </p>
      ) : (
        <Reports reports={reports} />
      )}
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

const PERIODS = { "30": "Last 30 days", "7": "Last 7 days", "1": "Last 24 hours" };
const KINDS = { all: "All", problem: "Problems", canceled: "Canceled" };

const walletName = (wallet: SdkLogEntry["wallet"]) =>
  wallet ? ANALYTICS_WALLETS[wallet] : "Unknown wallet";

function Reports({ reports }: { reports: SdkLogReport[] }) {
  const zone = useZone();
  const [now] = useState(() => Date.now());
  const [kind, setKind] = useState<keyof typeof KINDS>("all");
  const [wallet, setWallet] = useState("");
  const [days, setDays] = useState<keyof typeof PERIODS>("30");

  const summaries = reports.map(summarize);
  const wallets = [...new Set(summaries.flatMap(({ main }) => main?.wallet ?? []))].sort();
  const scoped = summaries.filter(
    ({ report, main }) =>
      (!wallet || main?.wallet === wallet) &&
      (days === "30" || now - Date.parse(report.reportedAt) <= Number(days) * 86_400_000),
  );
  const count = (of: keyof typeof KINDS) =>
    of === "all" ? scoped.length : scoped.filter((summary) => summary.kind === of).length;
  const shown = scoped.filter((summary) => kind === "all" || summary.kind === kind);
  const attention = problems(scoped);

  const date = (at: string, options: Intl.DateTimeFormatOptions) =>
    new Date(at).toLocaleString("en-US", { timeZone: zone, ...options });
  const byDay = new Map<string, Summary[]>();
  for (const summary of shown) {
    const day = date(summary.report.reportedAt, { weekday: "long", month: "long", day: "numeric" });
    byDay.set(day, [...(byDay.get(day) ?? []), summary]);
  }

  return (
    <>
      <dl className="log-figures">
        <div data-bad={count("problem") > 0 || undefined}>
          <dd>{count("problem")}</dd>
          <dt>problems</dt>
        </div>
        <div>
          <dd>{count("canceled")}</dd>
          <dt>canceled by the person</dt>
        </div>
        <div>
          <dd>{attention[0] ? walletName(attention[0].wallet) : "None"}</dd>
          <dt>most common problem</dt>
        </div>
      </dl>

      {attention.length > 0 && (
        <section className="grid gap-3" aria-label="Needs attention">
          {attention.slice(0, 3).map((problem) => (
            <article className="analytics-panel log-problem" key={problem.code + problem.wallet}>
              <h2>
                {walletName(problem.wallet)}: {MEANING[problem.code]}
              </h2>
              <p className="text-sm text-muted">
                {problem.count === 1 ? "Once" : `${problem.count} times`}, last{" "}
                <Time at={problem.last} />
              </p>
              {ADVICE[problem.code] && (
                <p>
                  <strong>What to check:</strong> {ADVICE[problem.code]}
                </p>
              )}
            </article>
          ))}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Slide className="seg" role="group" aria-label="Show">
          {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => setKind(value)}
            >
              {KINDS[value]} {count(value)}
            </button>
          ))}
        </Slide>
        <select
          className="input log-select"
          aria-label="Wallet"
          value={wallet}
          onChange={(event) => setWallet(event.target.value)}
        >
          <option value="">All wallets</option>
          {wallets.map((id) => (
            <option key={id} value={id}>
              {ANALYTICS_WALLETS[id]}
            </option>
          ))}
        </select>
        <select
          className="input log-select"
          aria-label="Period"
          value={days}
          onChange={(event) => setDays(event.target.value as keyof typeof PERIODS)}
        >
          {Object.entries(PERIODS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <section className="analytics-panel log-list" aria-label="Recent SDK log reports">
        {shown.length === 0 && <p className="log-day">No reports match these filters.</p>}
        {[...byDay].map(([day, list]) => (
          <div key={day}>
            <h2 className="log-day">{day}</h2>
            {list.map(({ report, main, kind, label }) => (
              <Report key={report.id} report={report} kind={kind} label={label}>
                <span className="log-time">
                  {date(report.reportedAt, { hour: "numeric", minute: "2-digit" })}
                </span>
                <span className="min-w-0">
                  <strong>{walletName(main?.wallet)}</strong>
                  {kind === "problem" && main && (
                    <span className="log-why">{MEANING[main.code]}</span>
                  )}
                </span>
              </Report>
            ))}
          </div>
        ))}
      </section>
      {reports.length === 50 && <p className="hint">Showing the latest 50 reports.</p>}
    </>
  );
}

/** Time since the report's first entry. */
const after = (from: string, at: string) =>
  `+${((Date.parse(at) - Date.parse(from)) / 1000).toFixed(1)} s`;

function Report(props: { report: SdkLogReport; kind: Kind; label: string; children: ReactNode }) {
  const { report } = props;
  const [copied, setCopied] = useState(false);
  const start = report.entries[0]?.at ?? report.reportedAt;
  return (
    <details className="log-row" data-kind={props.kind}>
      <summary>
        {props.children}
        <span className="log-tag">{props.label}</span>
      </summary>
      <div className="log-detail">
        <ol className="events">
          {report.entries.map((entry, index) => (
            <li key={`${entry.at}:${index}`} data-level={entry.level}>
              <span>
                {MEANING[entry.code]}
                <span className="sr-only">, {entry.level}</span>
              </span>
              <small>
                <code>{entry.code}</code>
                {entry.wallet ? `, ${ANALYTICS_WALLETS[entry.wallet]}` : ""}
              </small>
              <time dateTime={entry.at}>{after(start, entry.at)}</time>
            </li>
          ))}
        </ol>
        <p className="hint break-all">
          {report.source === "sdk" ? "Wallet popup or SDK" : "Dashboard upload"}
          {report.origin ? `, ${report.origin}` : ""}. Report {report.id}
        </p>
        <button
          type="button"
          className="btn plain small justify-self-start"
          onClick={() =>
            void navigator.clipboard
              .writeText(JSON.stringify(report, null, 2))
              .then(() => setCopied(true))
          }
        >
          {copied ? "Copied" : "Copy report"}
        </button>
      </div>
    </details>
  );
}
