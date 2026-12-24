import "server-only";
import { cache } from "react";
import { request } from "../../../server-api";
import type { Project } from "./project";

/** Where this project lives in the API. The ID comes from the address, so it is encoded. */
export const projectPath = (id: string) => `/internal/projects/${encodeURIComponent(id)}`;

export const getProject = cache((id: string) => request<Project>(projectPath(id)));
