import { request } from "../server-api";
import { Problem } from "../ui";
import { Projects, type Team } from "./projects-view";

export default async function Page() {
  const organizations = await request<{ organizations: Omit<Team, "projects">[] }>(
    "/internal/organizations",
  );
  if (organizations.error) return <Problem text={organizations.error.message} />;
  const teams = await Promise.all(
    organizations.data.organizations.map(async (team) => {
      const listed = await request<{ projects: Team["projects"] }>(
        `/internal/organizations/${team.id}/projects`,
      );
      return { ...team, projects: listed.data?.projects ?? [], problem: listed.error?.message };
    }),
  );
  const problem = teams.find((team) => team.problem)?.problem;
  return problem ? <Problem text={problem} /> : <Projects teams={teams} />;
}
