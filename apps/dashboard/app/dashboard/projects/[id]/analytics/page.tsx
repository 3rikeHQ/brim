import type { ConnectionAnalytics } from "@brim/contracts";
import { request } from "../../../../server-api";
import { projectPath } from "../load";
import { Analytics } from "./analytics-view";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ days?: string }>;
}) {
  const days = (await searchParams).days === "30" ? 30 : 7;
  const base = projectPath((await params).id);
  const { data, error } = await request<ConnectionAnalytics>(`${base}/analytics?days=${days}`);
  return <Analytics data={data} problem={error?.message} />;
}
