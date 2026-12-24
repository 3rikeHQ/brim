"use client";

import type { DiagnosticRecord, ProjectEnvironment, ProjectNetwork, Role } from "@brim/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { api } from "../api";
import { Arrow, Cup, Dialog, Loading, Problem, Slide } from "../ui";
import { Networks } from "./networks";
import { canManage, useLoad, useWork } from "./shell";
import { stepsOf } from "./steps";

type Project = {
  id: string;
  name: string;
  environment: ProjectEnvironment;
  status: string;
  networks: ProjectNetwork[];
  lastTest: DiagnosticRecord["outcome"] | null;
};
type Team = { id: string; name: string; role: Role; projects: Project[] };

const loadTeams = async () => {
  const { organizations } = await api<{ organizations: Omit<Team, "projects">[] }>(
    "/internal/organizations",
  );
  return Promise.all(
    organizations.map(async (team): Promise<Team> => {
      const { projects } = await api<{ projects: Project[] }>(
        `/internal/organizations/${team.id}/projects`,
      );
      return { ...team, projects };
    }),
  );
};

export default function Projects() {
  const { data: teams, error } = useLoad(loadTeams);
  const [creating, setCreating] = useState(() => location.hash === "#new");

  if (!teams) {
    return error ? <Problem text={error.message} /> : <Loading>Finding your projects</Loading>;
  }

  const dialog = creating && (
    <CreateProject
      teams={teams}
      onClose={() => {
        setCreating(false);
        history.replaceState(null, "", location.pathname);
      }}
    />
  );

  if (!teams.some((team) => team.projects.length)) {
    return (
      <div className="page grid justify-items-center gap-6 pt-[9svh] text-center">
        <Cup level={0.12} className="text-[104px]" />
        <h1 className="mt-3 !text-[3.25rem]">
          Nothing in here <em>yet.</em>
        </h1>
        <p className="max-w-[38ch] text-lg text-muted">
          A project gives your app an ID, and you a place to look after it.
        </p>
        <button className="btn go" onClick={() => setCreating(true)}>
          Create a project <Arrow />
        </button>
        {dialog}
      </div>
    );
  }

  return (
    <div className="page grid gap-12">
      {error && <Problem text={error.message} />}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="!text-[3.25rem]">Projects</h1>
        <button className="btn go" onClick={() => setCreating(true)}>
          Create a project
        </button>
      </div>
      {teams.map((team) => (
        <section key={team.id}>
          <h2 className="mb-3 !text-base text-muted">{team.name}</h2>
          <ul className="border-b border-line">
            {team.projects.map((project) => (
              <ProjectRow key={project.id} {...project} />
            ))}
            {!team.projects.length && (
              <li className="border-t border-line py-5 text-muted">No projects in this team.</li>
            )}
          </ul>
        </section>
      ))}
      {dialog}
    </div>
  );
}

/** Its cup fills as the project gets ready, the same one as on its Set up page. */
function ProjectRow({ id, name, environment, networks, status, ...project }: Project) {
  const steps = stepsOf(project.lastTest);
  const done = steps.filter((step) => step.done).length;
  const off = status === "disabled";
  return (
    <li>
      <Link className="project" href={`/dashboard/projects/${id}`}>
        <Cup level={off ? 0 : done / steps.length} />
        <b>{name}</b>
        <span className="first-letter:uppercase">
          {environment}, {networks.join(" and ")}
        </span>
        {off ? (
          <i className="stamp bad">Disabled</i>
        ) : (
          <small>{done === steps.length ? "Ready" : `${done} of ${steps.length} done`}</small>
        )}
        <Arrow />
      </Link>
    </li>
  );
}

const ENVIRONMENTS: Record<ProjectEnvironment, string> = {
  development: "For building. Developers in your team can manage it.",
  staging: "For trying things before your users do. Only owners and admins manage it.",
  production: "For your real users. Only owners and admins manage it.",
};

function CreateProject({ teams, onClose }: { teams: Team[]; onClose: () => void }) {
  const router = useRouter();
  const work = useWork();
  const open = teams.filter((team) => team.role !== "viewer");
  const [teamId, setTeamId] = useState(open[0]?.id ?? "");
  const [environment, setEnvironment] = useState<ProjectEnvironment>("development");
  const [networks, setNetworks] = useState<ProjectNetwork[]>(["testnet"]);
  const role = open.find((team) => team.id === teamId)?.role ?? "owner";

  const submit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      void work.run("create", async () => {
        let team = teamId;
        if (!team) {
          const made = await api<{ id: string }>("/internal/organizations", "POST", {
            name: data.get("team"),
          });
          team = made.id;
        }
        const project = await api<{ id: string }>(
          `/internal/organizations/${team}/projects`,
          "POST",
          {
            name: data.get("name"),
            environment,
            networks,
          },
        ).catch((e: unknown) => {
          // The team exists now, so a second try must not make another.
          setTeamId(team);
          throw e;
        });
        router.push(`/dashboard/projects/${project.id}`);
      });
    },
    [work, teamId, environment, networks, router],
  );

  return (
    <Dialog title="Create a project" onClose={onClose}>
      <form className="grid gap-6" onSubmit={submit}>
        <label className="field">
          <span className="label">Project name</span>
          <input className="input" name="name" maxLength={100} autoFocus required />
          <span className="hint">Your users see this name when they connect.</span>
        </label>

        {open.length > 0 && (
          <label className="field">
            <span className="label">Team</span>
            <select
              className="input"
              value={teamId}
              onChange={(event) => {
                setTeamId(event.target.value);
                setEnvironment("development");
              }}
            >
              {open.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
              <option value="">New team</option>
            </select>
          </label>
        )}
        {!teamId && (
          <label className="field">
            <span className="label">{open.length ? "New team name" : "Team name"}</span>
            <input className="input" name="team" maxLength={100} required />
            <span className="hint">Your company, or your own name. It holds your projects.</span>
          </label>
        )}

        <fieldset className="field">
          <legend className="label mb-2">Stage</legend>
          <Slide className="seg justify-self-start">
            {(Object.keys(ENVIRONMENTS) as ProjectEnvironment[]).map((value) => (
              <button
                key={value}
                type="button"
                className="capitalize"
                aria-pressed={environment === value}
                disabled={!canManage(role, value)}
                onClick={() => setEnvironment(value)}
              >
                {value}
              </button>
            ))}
          </Slide>
          <p className="hint">{ENVIRONMENTS[environment]} You cannot change this later.</p>
        </fieldset>

        <Networks value={networks} onChange={setNetworks} />

        <Problem text={work.error} />
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn plain" onClick={onClose}>
            Cancel
          </button>
          <button className="btn go" disabled={!!work.busy || !networks.length}>
            {work.busy ? "Creating" : "Create project"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
