"use client";

import type { ProjectEnvironment, ProjectNetwork, Role } from "@3rike-connect/contracts";
import { createContext, useContext } from "react";

export type Domain = { id: string; origin: string; status: "pending" | "verified" };
export type Project = {
  id: string;
  publicId: string;
  name: string;
  environment: ProjectEnvironment;
  status: "active" | "disabled";
  networks: ProjectNetwork[];
  role: Role;
  domains: Domain[];
};

type Opened = {
  project: Project;
  /** Where this project lives in the API. */
  base: string;
  manages: boolean;
  reload: () => Promise<void>;
};
export const ProjectContext = createContext<Opened | null>(null);

export function useProject() {
  const opened = useContext(ProjectContext);
  if (!opened) throw new Error("useProject is for pages inside a project");
  return opened;
}
