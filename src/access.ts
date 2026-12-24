import type { ProjectEnvironment, Role } from "@3rike-connect/contracts";
import type pg from "pg";
import { ApiError } from "./errors.js";

type Db = pg.Pool | pg.PoolClient;

export type ProjectRow = {
  id: string;
  organization_id: string;
  public_id: string;
  name: string;
  environment: ProjectEnvironment;
  status: string;
  networks: string[];
  config_version: number;
  created_at: Date;
};

// Outsiders get 404, not 403, so ids of other tenants cannot be probed.
export const notFound = () => new ApiError(404, "NOT_FOUND", "Not found");
const forbidden = () => new ApiError(403, "FORBIDDEN", "Your role does not allow this");

export async function requireMember(db: Db, organizationId: string, userId: string) {
  const { rows } = await db.query<{ role: Role }>(
    "select role from memberships where organization_id = $1 and user_id = $2",
    [organizationId, userId],
  );
  if (!rows[0]) throw notFound();
  return rows[0].role;
}

/** Developers manage development projects; owners and admins manage all. */
export function assertCanManage(role: Role, environment: ProjectEnvironment) {
  if (role === "owner" || role === "admin") return;
  if (role === "developer" && environment === "development") return;
  throw forbidden();
}

/** The only way routes load a project: always joined to the caller's membership. */
export async function requireProject(db: Db, projectId: string, userId: string) {
  const { rows } = await db.query<ProjectRow & { role: Role }>(
    `select p.*, m.role from projects p
     join memberships m on m.organization_id = p.organization_id and m.user_id = $2
     where p.id = $1`,
    [projectId, userId],
  );
  if (!rows[0]) throw notFound();
  return rows[0];
}

/** `actor` is a user ID, or `key:` and the ID of the secret key that made the request. */
export async function audit(
  db: Db,
  organizationId: string,
  projectId: string | null,
  actor: string,
  action: string,
) {
  await db.query(
    "insert into audit_events (organization_id, project_id, actor_user_id, action) values ($1, $2, $3, $4)",
    [organizationId, projectId, actor, action],
  );
}
