"use client";

import { useMemo, type ReactNode } from "react";
import { canManage } from "../../roles";
import { ProjectContext, type Project } from "./project";

export function ProjectFrame({ project, children }: { project: Project; children: ReactNode }) {
  const opened = useMemo(
    () => ({
      project,
      manages: canManage(project.role, project.environment) && project.status === "active",
    }),
    [project],
  );

  return (
    <ProjectContext value={opened}>
      <div className="page grid gap-8">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line pb-4">
          <p className="text-lg font-semibold break-words">{project.name}</p>
          <p className="flex flex-wrap items-center gap-3 text-muted">
            <span className="first-letter:uppercase">
              {project.environment}, {project.networks.join(" and ")}
            </span>
            {project.status === "disabled" && <i className="stamp bad">Disabled</i>}
          </p>
        </header>
        {project.status === "disabled" ? (
          <p className="note">
            This project is disabled. The SDK is refused, and nothing here can be changed.
          </p>
        ) : (
          !canManage(project.role, project.environment) && (
            <p className="note">
              Your role in this team can look at this project but not change it.
            </p>
          )
        )}
        {children}
      </div>
    </ProjectContext>
  );
}
