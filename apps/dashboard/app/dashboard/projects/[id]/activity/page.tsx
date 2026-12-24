import { Problem } from "../../../../ui";
import { request } from "../../../../server-api";
import { projectPath } from "../load";
import { Activity, type Event } from "./activity-view";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const base = projectPath((await params).id);
  const { data, error } = await request<{ activity: Event[] }>(`${base}/activity`);
  return error ? <Problem text={error.message} /> : <Activity activity={data.activity} />;
}
