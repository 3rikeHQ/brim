"use client";

import type { ConnectionAnalytics, ConnectionIpSample } from "@brim/contracts";
import { useEffect, useState } from "react";
import { call } from "../../../../api";
import { Problem } from "../../../../ui";
import { recentIps } from "../../../actions";
import { AnalyticsRange, AnalyticsResults } from "../../../analytics/report";
import { ConnectionSources, countryName, DEVICE_LABEL } from "../../../analytics/sources";
import { Time } from "../../../time";
import { useProject } from "../project";

export function Analytics({ data, problem }: { data?: ConnectionAnalytics; problem?: string }) {
  const { project } = useProject();
  const [showIps, setShowIps] = useState(false);
  const days = data?.days ?? 7;

  return (
    <section className="grid min-w-0 gap-6" aria-labelledby="analytics-title">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid max-w-xl gap-2">
          <h1 id="analytics-title">Analytics</h1>
          <p className="text-muted">
            As browsers reported them, by UTC day. Anyone with your project ID can send reports, so
            treat these as a guide, not proof.
          </p>
        </div>
        <AnalyticsRange days={days} />
      </header>
      <Problem text={problem ?? ""} />
      {data && <Report data={data} logs={`/dashboard/projects/${project.id}/logs`} />}
      {(project.role === "owner" || project.role === "admin") && (
        <details
          className="analytics-panel"
          onToggle={(event) => setShowIps(event.currentTarget.open)}
        >
          <summary className="cursor-pointer font-medium">Recent connection IP addresses</summary>
          <p className="my-3 text-sm text-muted">
            Up to 50 reported attempts from the last 7 days, when IP collection is enabled.
          </p>
          {showIps && <RecentIps id={project.id} />}
        </details>
      )}
    </section>
  );
}

function Report({ data, logs }: { data: ConnectionAnalytics; logs: string }) {
  if (!data.counts.length) {
    return (
      <div className="note grid gap-2">
        <h3>No connection attempts in this range</h3>
        <p className="text-muted">
          Set <code>analytics: true</code> in <code>createBrim</code> and try connecting a wallet
          from a verified site.
        </p>
      </div>
    );
  }
  return (
    <>
      <AnalyticsResults data={data} logs={logs} />
      {data.sources && <ConnectionSources sources={data.sources} />}
    </>
  );
}

function RecentIps({ id }: { id: string }) {
  const [data, setData] = useState<{ samples: ConnectionIpSample[] }>();
  const [error, setError] = useState("");
  useEffect(() => {
    call(recentIps(id)).then(setData, (e: Error) => setError(e.message));
  }, [id]);
  if (error) return <Problem text={error} />;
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
                <Time at={sample.reportedAt} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
