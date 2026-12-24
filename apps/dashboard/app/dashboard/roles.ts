import type { ProjectEnvironment, Role } from "@brim/contracts";

/** The API's own rule, so nobody is offered a button that will be refused. */
export const canManage = (role: Role, environment: ProjectEnvironment) =>
  role === "owner" || role === "admin" || (role === "developer" && environment === "development");
