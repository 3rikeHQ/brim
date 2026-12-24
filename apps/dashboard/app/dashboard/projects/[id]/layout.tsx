import Link from "next/link";
import type { ReactNode } from "react";
import { Problem } from "../../../ui";
import { ProjectFrame } from "./frame";
import { getProject } from "./load";

export default async function ProjectLayout({
  params,
  children,
}: {
  params: Promise<{ id: string }>;
  children: ReactNode;
}) {
  const { data: project, error } = await getProject((await params).id);
  if (error) {
    const missing = error.status === 400 || error.status === 404;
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
  return <ProjectFrame project={project}>{children}</ProjectFrame>;
}
