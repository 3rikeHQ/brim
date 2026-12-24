import type { SdkLogReport } from "@brim/contracts";
import { Problem } from "../../../../ui";
import { request } from "../../../../server-api";
import { projectPath } from "../load";
import { SdkLogs } from "./logs-view";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const base = projectPath((await params).id);
  const { data, error } = await request<{ reports: SdkLogReport[] }>(`${base}/logs`);
  return error ? <Problem text={error.message} /> : <SdkLogs reports={data.reports} />;
}
