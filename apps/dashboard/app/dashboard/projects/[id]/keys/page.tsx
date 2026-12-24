import { Problem } from "../../../../ui";
import { request } from "../../../../server-api";
import { projectPath } from "../load";
import { canManage } from "../../../roles";
import { getProject } from "../load";
import { Keys, type Key } from "./keys-view";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: project } = await getProject(id);
  // The layout says why there is no project.
  if (!project) return null;
  // The API refuses to list keys for people who cannot manage them, so do not ask.
  if (!canManage(project.role, project.environment)) {
    return <p className="text-muted">Only people who can manage this project see its keys.</p>;
  }
  const { data, error } = await request<{ keys: Key[] }>(`${projectPath(id)}/keys`);
  return error ? <Problem text={error.message} /> : <Keys keys={data.keys} />;
}
