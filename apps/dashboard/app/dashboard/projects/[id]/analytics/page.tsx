"use client";

import type { ConnectionAnalytics, ConnectionIpSample } from "@brim/contracts";
import { useCallback, useState } from "react";
import { api } from "../../../../api";
import { Loading, Problem } from "../../../../ui";
import { AnalyticsRange, AnalyticsResults } from "../../../analytics/report";
import { ConnectionSources, countryName, DEVICE_LABEL } from "../../../analytics/sources";
import { useLoad } from "../../../shell";
import { useProject } from "../project";

export default function Analytics() {
  const [days, setDays] = useState<ConnectionAnalytics["days"]>(7);
  const { base, project } = useProject();
  const [showIps, setShowIps] = useState(false);

  return (
    <section className="grid min-w-0 gap-6" aria-labelledby="analytics-title">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <h2 id="analytics-title">Wallet connection analytics</h2>
          <p className="text-muted">
            Reported connection attempts for this project, grouped by UTC day.
          </p>
        </div>
        <AnalyticsRange days={days} onChange={setDays} />
      </header>
      <Report key={`${base}:${days}`} base={base} days={days} />
      {(project.role === "owner" || project.role === "admin") && (
        <details
          className="analytics-panel"
          onToggle={(event) => setShowIps(event.currentTarget.open)}
        >
          <summary className="cursor-pointer font-medium">Recent connection IP addresses</summary>
          <p className="my-3 text-sm text-muted">
            Up to 50 reported attempts from the last 7 days, when IP collection is enabled.
          </p>
          {showIps && <RecentIps base={base} />}
        </details>
      )}
    </section>
  );
}

function Report({ base, days }: { base: string; days: ConnectionAnalytics["days"] }) {
  const { data, error, reload } = useLoad(
    useCallback(() => api<ConnectionAnalytics>(`${base}/analytics?days=${days}`), [base, days]),
  );

  if (!data && !error) return <Loading>Loading analytics</Loading>;

  return (
    <>
      {error && (
        <div className="grid justify-items-start gap-3">
          <Problem text={error.message} />
          <button className="btn plain small" onClick={() => void reload()}>
            Try again
          </button>
        </div>
      )}
      {data &&
        (data.counts.length ? (
          <>
            <AnalyticsResults data={data} />
            {data.sources && <ConnectionSources sources={data.sources} />}
          </>
        ) : (
          <div className="note grid gap-2">
            <h3>No connection attempts in this range</h3>
            <p className="text-muted">
              Set <code>analytics: true</code> in <code>createBrim</code> and try connecting a
              wallet from a verified site.
            </p>
          </div>
        ))}
    </>
  );
}

function RecentIps({ base }: { base: string }) {
  const { data, error } = useLoad(
    useCallback(
      () => api<{ samples: ConnectionIpSample[] }>(`${base}/analytics/ip-addresses`),
      [base],
    ),
  );
  if (error) return <Problem text={error.message} />;
  if (!data)
    return (
      <p role="status" className="text-sm text-muted">
        Loading IP addresses…
      </p>
    );
  if (!data.samples.length)
    return <p className="text-sm text-muted">No recent IP addresses recorded.</p>;
  return (
    <div
      className="overflow-x-auto"
      tabIndex={0}
      role="region"
      aria-label="Recent connection IP addresses"
    >
      <table className="analytics-table">
        <thead>
          <tr>
            {["IP address", "Device", "Country", "Wallet", "Outcome", "Reported"].map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.samples.map((sample) => (
            <tr key={sample.id}>
              <th scope="row">
                <code>{sample.ip}</code>
              </th>
              <td>{DEVICE_LABEL[sample.device]}</td>
              <td>{countryName(sample.country)}</td>
              <td>{sample.wallet}</td>
              <td className="capitalize">{sample.outcome}</td>
              <td>
                <time dateTime={sample.reportedAt}>
                  {new Date(sample.reportedAt).toLocaleString()}
                </time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
