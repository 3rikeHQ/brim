"use client";

import type { ConnectionAnalytics, ProjectEnvironment } from "@brim/contracts";
import Link from "next/link";
import { Arrow } from "../../ui";
import { ConnectionSources } from "./sources";
import { AnalyticsResults, connectionRate, formatCount, total, type Counts } from "./report";

type Project = {
  id: string;
  name: string;
  team: string;
  environment: ProjectEnvironment;
  totals: Counts;
};
export type Overview = ConnectionAnalytics & { projects: Project[] };

export function OverviewReport({ data }: { data: Overview }) {
  return (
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
              Turn on <code>analytics: true</code> in your Brim options, then connect a wallet from
              a verified site.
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
