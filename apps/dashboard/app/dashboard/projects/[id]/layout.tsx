"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useCallback, useMemo, type ReactNode } from "react";
import { api, RequestError } from "../../../api";
import { Loading, Problem, Slide, Turn } from "../../../ui";
import { canManage, useLoad } from "../../shell";
import { ProjectContext, type Project } from "./project";

const TABS = [
  ["", "Set up"],
  ["/analytics", "Analytics"],
  ["/logs", "SDK logs"],
  ["/keys", "Secret keys"],
  ["/activity", "Activity"],
  ["/settings", "Settings"],
] as const;

export default function ProjectLayout({ children }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const path = usePathname();
  const base = `/internal/projects/${encodeURIComponent(id)}`;
  const { data: project, error, reload } = useLoad(useCallback(() => api<Project>(base), [base]));
  const opened = useMemo(
    () =>
      project && {
        project,
        base,
        reload,
        manages: canManage(project.role, project.environment) && project.status === "active",
      },
    [project, base, reload],
  );

  if (!project) {
    if (!error) return <Loading>Opening the project</Loading>;
    const missing = error instanceof RequestError && [400, 404].includes(error.status);
    return (
      <div className="grid justify-items-start gap-5">
        <Problem
          text={
            missing ? "There is no project here, or your account cannot see it." : error.message
          }
        />
        <Link href="/dashboard" className="btn plain">
          Back to projects
        </Link>
      </div>
    );
  }

  return (
    <ProjectContext value={opened}>
      <div className="page grid gap-10">
        <header className="grid gap-3">
          <Link href="/dashboard" className="textlink justify-self-start text-muted">
            All projects
          </Link>
          <h1 className="!text-[3.25rem] break-words">{project.name}</h1>
          <p className="flex flex-wrap items-center gap-3 text-muted">
            <span className="first-letter:uppercase">
              {project.environment}, {project.networks.join(" and ")}
            </span>
            {project.status === "disabled" && <i className="stamp bad">Disabled</i>}
          </p>
          <Slide as="nav" className="tabs mt-5" aria-label="Project">
            {TABS.map(([end, name]) => {
              const href = `/dashboard/projects/${id}${end}`;
              return (
                <Link key={name} href={href} aria-current={path === href ? "page" : undefined}>
                  {name}
                </Link>
              );
            })}
          </Slide>
        </header>
        {error && <Problem text={error.message} />}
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
        <Turn at={TABS.findIndex(([end]) => path.endsWith(`${id}${end}`))}>{children}</Turn>
      </div>
    </ProjectContext>
  );
}
