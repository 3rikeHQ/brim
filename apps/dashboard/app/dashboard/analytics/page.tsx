"use client";

import type { ConnectionAnalytics, ProjectEnvironment } from "@brim/contracts";
import Link from "next/link";
import { useCallback, useState } from "react";
import { api } from "../../api";
import { Arrow, Loading, Problem } from "../../ui";
import { useLoad } from "../shell";
import { ConnectionSources } from "./sources";
import {
  AnalyticsRange,
  AnalyticsResults,
  connectionRate,
  formatCount,
  total,
  type Counts,
} from "./report";

type Project = {
  id: string;
  name: string;
  team: string;
  environment: ProjectEnvironment;
  totals: Counts;
};
type Overview = ConnectionAnalytics & { projects: Project[] };

export default function Analytics() {
  const [days, setDays] = useState<Overview["days"]>(7);

  return (
    <div className="page grid gap-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-3">
          <h1 className="!text-[3.25rem]">Analytics</h1>
          <p className="text-muted">Wallet connection outcomes across your projects.</p>
        </div>
        <AnalyticsRange days={days} onChange={setDays} />
      </header>
      <OverviewReport key={days} days={days} />
    </div>
  );
}

function OverviewReport({ days }: { days: Overview["days"] }) {
  const { data, error, reload } = useLoad(
    useCallback(() => api<Overview>(`/v1/analytics?days=${days}`), [days]),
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
      {data && (
        <>
          {data.counts.length > 0 ? (
            <AnalyticsResults data={data} />
          ) : (
            <section className="analytics-panel grid justify-items-start gap-3">
              <h2>
                {data.projects.length
                  ? "No connection attempts in this range"
                  : "Create a project to see analytics"}
              </h2>
              {data.projects.length ? (
                <p className="max-w-[56ch] text-muted">
                  Turn on <code>analytics: true</code> in your Brim options, then connect a wallet
                  from a verified site.
                </p>
              ) : (
                <Link href="/dashboard#new" className="btn go">
                  Create a project <Arrow />
                </Link>
              )}
            </section>
          )}
          {data.counts.length > 0 && data.sources && <ConnectionSources sources={data.sources} />}
          {data.projects.length > 0 && <ProjectsTable projects={data.projects} />}
        </>
      )}
    </>
  );
}

function ProjectsTable({ projects }: { projects: Project[] }) {
  const sorted = [...projects].sort(
    (a, b) =>
      total(b.totals) - total(a.totals) ||
      a.name.localeCompare(b.name) ||
      a.team.localeCompare(b.team),
  );
  return (
    <section className="analytics-panel grid gap-4" aria-labelledby="project-analytics">
      <h2 id="project-analytics">Projects</h2>
      <div
        className="overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label="Project connection totals"
      >
        <table className="analytics-table">
          <thead>
            <tr>
              <th scope="col">Project</th>
              <th scope="col">Attempts</th>
              <th scope="col">Connected</th>
              <th scope="col">Failed</th>
              <th scope="col">Connection rate</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map(({ id, name, team, environment, totals }) => (
              <tr key={id}>
                <th scope="row">
                  <Link
                    className="textlink font-medium"
                    href={`/dashboard/projects/${id}/analytics`}
                  >
                    {name}
                  </Link>
                  <span className="block text-xs font-normal text-muted">
                    {team} · <span className="capitalize">{environment}</span>
                  </span>
                </th>
                <td>{formatCount(total(totals))}</td>
                <td>{formatCount(totals.connected)}</td>
                <td>{formatCount(totals.failed)}</td>
                <td>{connectionRate(totals)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
