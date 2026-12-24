import { request } from "../../server-api";
import { Problem } from "../../ui";
import { OverviewReport, type Overview } from "./overview";
import { AnalyticsRange } from "./report";

export default async function Page({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const days = (await searchParams).days === "30" ? 30 : 7;
  const { data, error } = await request<Overview>(`/internal/analytics?days=${days}`);

  return (
    <div className="page grid gap-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-3">
          <h1 className="!text-[3.25rem]">Analytics</h1>
          <p className="text-muted">Wallet connection outcomes across your projects.</p>
        </div>
        <AnalyticsRange days={days} />
      </header>
      {error ? <Problem text={error.message} /> : <OverviewReport data={data} />}
    </div>
  );
}
